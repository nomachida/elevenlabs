/**
 * AI-Only Turn Clip Recorder, Lossless PCM16->WAV Encoder, IndexedDB Library,
 * and YoruNe R2 / Supabase `asmr_clips` Preset Exporter.
 *
 * - Captures ONLY ElevenLabs agent PCM output (never captures user microphone).
 * - Persists user-selected takes in local IndexedDB so they auto-load into
 *   fixedClipsByCategory for 0-credit silence reuse.
 * - Exports clean WAV files + YoruNe R2 manifest JSON ready for production presets.
 */

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.YoruNeClipRecorder = api;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const DB_NAME = "yorune_web_saved_clips_v1";
  const STORE_NAME = "clips";

  // Map prototype category keys to YoruNe DB `asmr_clips.category` enum
  const PROTO_TO_YORUNE_CATEGORY = {
    breath: "breath",
    koshi: "ear_cleaning",
    sasu: "patting",
    kiss: "kiss",
    hum: "whisper",
    yawn: "goodnight",
  };

  function concatInt16Chunks(chunks) {
    let totalSamples = 0;
    for (const c of chunks) {
      if (c && c.length) totalSamples += c.length;
    }
    const merged = new Int16Array(totalSamples);
    let offset = 0;
    for (const c of chunks) {
      if (!c || !c.length) continue;
      merged.set(c, offset);
      offset += c.length;
    }
    return merged;
  }

  /**
   * Encode mono 16-bit PCM Int16Array chunks into a standard 44-byte-header RIFF/WAVE ArrayBuffer.
   */
  function encodePcm16ToWavBuffer(chunks, sampleRate = 16000) {
    const pcm = Array.isArray(chunks) ? concatInt16Chunks(chunks) : chunks;
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
    const blockAlign = numChannels * (bitsPerSample / 8);
    const dataByteLength = pcm.length * 2;
    const buffer = new ArrayBuffer(44 + dataByteLength);
    const view = new DataView(buffer);

    function writeAscii(offset, str) {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    }

    writeAscii(0, "RIFF");
    view.setUint32(4, 36 + dataByteLength, true);
    writeAscii(8, "WAVE");
    writeAscii(12, "fmt ");
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeAscii(36, "data");
    view.setUint32(40, dataByteLength, true);

    // Copy PCM samples little-endian
    let pos = 44;
    for (let i = 0; i < pcm.length; i++) {
      view.setInt16(pos, pcm[i], true);
      pos += 2;
    }
    return buffer;
  }

  function sanitizeSlug(str, fallback = "clip") {
    const cleaned = String(str || "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "");
    return cleaned || fallback;
  }

  function buildYoruNeFilename({ voicePreset = "default", category = "breath", index = 1, ext = "wav" } = {}) {
    const v = sanitizeSlug(voicePreset, "voice");
    const c = sanitizeSlug(PROTO_TO_YORUNE_CATEGORY[category] || category, "breath");
    const num = String(index).padStart(3, "0");
    return `${v}_${c}_${num}.${ext}`;
  }

  function buildClipTitleFromText(text, category = "breath", index = 1) {
    const cleaned = String(text || "")
      .replace(/\[[^\]]+\]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) return `${category}_${String(index).padStart(2, "0")}`;
    return cleaned.length > 26 ? `${cleaned.slice(0, 26)}…` : cleaned;
  }

  /**
   * Build YoruNe R2 manifest JSON (+ ready-to-run Supabase seed SQL) for selected takes.
   */
  function buildYoruNePresetBundle(clips, { tenantSlug = "yorune", characterSlug = "shizuku" } = {}) {
    const tSlug = sanitizeSlug(tenantSlug, "yorune");
    const cSlug = sanitizeSlug(characterSlug, "shizuku");

    const items = clips.map((clip, i) => {
      const yoruneCat = PROTO_TO_YORUNE_CATEGORY[clip.category] || "breath";
      const filename = clip.filename || buildYoruNeFilename({
        voicePreset: clip.voicePreset || cSlug,
        category: clip.category,
        index: i + 1,
        ext: "wav",
      });
      const r2Key = `clips/${tSlug}/${cSlug}/${filename}`;
      const title = clip.title || buildClipTitleFromText(clip.text, clip.category, i + 1);
      return {
        index: i + 1,
        filename,
        r2_key: r2Key,
        proto_category: clip.category,
        yorune_category: yoruneCat,
        title,
        transcript_memo: clip.text || "",
        voice_preset: clip.voicePreset || "default",
        duration_ms: Math.max(200, Math.round(clip.durationMs || 0)),
        sample_rate: clip.sampleRate || 16000,
        is_free_tier: true,
        tags: [yoruneCat, clip.tonePreset || "default"],
      };
    });

    const sqlLines = items.map((item) => {
      const esc = (s) => String(s || "").replace(/'/g, "''");
      const tagsSql = `array[${item.tags.map((t) => `'${esc(t)}'`).join(", ")}]`;
      return (
        `insert into public.asmr_clips (character_id, category, title, r2_key, duration_ms, is_free_tier, tags, sort_order)\n` +
        `select id, '${esc(item.yorune_category)}', '${esc(item.title)}', '${esc(item.r2_key)}', ${item.duration_ms}, true, ${tagsSql}, ${item.index}\n` +
        `from public.characters where slug = '${esc(cSlug)}' limit 1\n` +
        `on conflict (r2_key) do nothing;`
      );
    });

    return {
      schema_version: "yorune-clips-v1",
      exported_at: new Date().toISOString(),
      tenant_slug: tSlug,
      character_slug: cSlug,
      count: items.length,
      clips: items,
      supabase_sql: sqlLines.join("\n\n"),
    };
  }

  // --- IndexedDB Persistence (Browser Local Library) ---
  function openDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new Error("IndexedDB unavailable"));
        return;
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveClipToDb(record) {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return record;
  }

  async function loadAllClipsFromDb() {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      return [];
    }
  }

  async function deleteClipFromDb(id) {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function clearClipsFromDb() {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  return {
    PROTO_TO_YORUNE_CATEGORY,
    concatInt16Chunks,
    encodePcm16ToWavBuffer,
    buildYoruNeFilename,
    buildClipTitleFromText,
    buildYoruNePresetBundle,
    saveClipToDb,
    loadAllClipsFromDb,
    deleteClipFromDb,
    clearClipsFromDb,
  };
});
