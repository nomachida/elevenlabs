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

  // --- Zero-Dependency Standard PKZIP (STORE / UTF-8) Builder for iPhone Files & Desktop ---
  const CRC32_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      tbl[i] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function toDosDateTime(date = new Date()) {
    const year = Math.max(1980, date.getFullYear());
    const dosTime =
      ((date.getHours() & 0x1f) << 11) |
      ((date.getMinutes() & 0x3f) << 5) |
      ((date.getSeconds() >> 1) & 0x1f);
    const dosDate =
      (((year - 1980) & 0x7f) << 9) |
      (((date.getMonth() + 1) & 0x0f) << 5) |
      (date.getDate() & 0x1f);
    return { dosTime, dosDate };
  }

  /**
   * Build a valid standard PKZIP (STORE, UTF-8) ArrayBuffer from `{ name, data }` entries.
   * Extracts natively in 1 tap on iOS Files app, macOS Archive Utility, and Windows Explorer.
   */
  function buildZipBuffer(entries, now = new Date()) {
    const encoder = new TextEncoder();
    const { dosTime, dosDate } = toDosDateTime(now);
    const prepared = [];
    let localTotal = 0;
    let centralTotal = 0;

    for (const entry of entries || []) {
      const nameBytes = encoder.encode(String(entry.name || "file.bin"));
      const raw =
        entry.data instanceof Uint8Array
          ? entry.data
          : entry.data instanceof ArrayBuffer
            ? new Uint8Array(entry.data)
            : typeof entry.data === "string"
              ? encoder.encode(entry.data)
              : new Uint8Array(entry.data || 0);
      const checksum = crc32(raw);
      prepared.push({
        nameBytes,
        data: raw,
        crc: checksum,
        offset: localTotal,
      });
      localTotal += 30 + nameBytes.length + raw.length;
      centralTotal += 46 + nameBytes.length;
    }

    const totalSize = localTotal + centralTotal + 22;
    const out = new Uint8Array(totalSize);
    const view = new DataView(out.buffer);
    let pos = 0;

    // 1. Local file headers + file data
    for (const item of prepared) {
      view.setUint32(pos, 0x04034b50, true); // Local file header signature
      view.setUint16(pos + 4, 20, true); // Version needed (2.0)
      view.setUint16(pos + 6, 0x0800, true); // UTF-8 filename flag
      view.setUint16(pos + 8, 0, true); // Compression: STORE (0)
      view.setUint16(pos + 10, dosTime, true);
      view.setUint16(pos + 12, dosDate, true);
      view.setUint32(pos + 14, item.crc, true);
      view.setUint32(pos + 18, item.data.length, true);
      view.setUint32(pos + 22, item.data.length, true);
      view.setUint16(pos + 26, item.nameBytes.length, true);
      view.setUint16(pos + 28, 0, true); // Extra field length
      out.set(item.nameBytes, pos + 30);
      pos += 30 + item.nameBytes.length;
      out.set(item.data, pos);
      pos += item.data.length;
    }

    // 2. Central directory headers
    const centralStart = pos;
    for (const item of prepared) {
      view.setUint32(pos, 0x02014b50, true); // Central file header signature
      view.setUint16(pos + 4, 20, true); // Version made by
      view.setUint16(pos + 6, 20, true); // Version needed
      view.setUint16(pos + 8, 0x0800, true); // UTF-8 filename flag
      view.setUint16(pos + 10, 0, true); // Compression: STORE
      view.setUint16(pos + 12, dosTime, true);
      view.setUint16(pos + 14, dosDate, true);
      view.setUint32(pos + 16, item.crc, true);
      view.setUint32(pos + 20, item.data.length, true);
      view.setUint32(pos + 24, item.data.length, true);
      view.setUint16(pos + 28, item.nameBytes.length, true);
      view.setUint16(pos + 30, 0, true); // Extra length
      view.setUint16(pos + 32, 0, true); // Comment length
      view.setUint16(pos + 34, 0, true); // Disk number
      view.setUint16(pos + 36, 0, true); // Internal attrs
      view.setUint32(pos + 38, 0, true); // External attrs
      view.setUint32(pos + 42, item.offset, true); // Relative offset of local header
      out.set(item.nameBytes, pos + 46);
      pos += 46 + item.nameBytes.length;
    }

    // 3. End of central directory record (EOCD)
    view.setUint32(pos, 0x06054b50, true);
    view.setUint16(pos + 4, 0, true); // Disk number
    view.setUint16(pos + 6, 0, true); // Start disk
    view.setUint16(pos + 8, prepared.length, true);
    view.setUint16(pos + 10, prepared.length, true);
    view.setUint32(pos + 12, centralTotal, true);
    view.setUint32(pos + 16, centralStart, true);
    view.setUint16(pos + 20, 0, true); // Comment length

    return out.buffer;
  }

  /**
   * Pack selected/saved clips (WAV + manifest.json) into a single .zip ArrayBuffer
   * for reliable 1-tap export to iPhone Files app or desktop.
   */
  function buildSavedClipsZipBundle(
    clips,
    { tenantSlug = "yorune", characterSlug = "shizuku", now = new Date() } = {}
  ) {
    const validClips = (clips || []).filter((c) => c && c.wavBuffer);
    const pad2 = (n) => String(n).padStart(2, "0");
    const stamp =
      `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}_` +
      `${pad2(now.getHours())}${pad2(now.getMinutes())}`;
    const folder = `yorune_clips_${stamp}`;
    const usedNames = new Set();
    const entries = [];
    const normalizedClips = [];

    validClips.forEach((clip, idx) => {
      let fname = buildYoruNeFilename({
        voicePreset: clip.voiceName || clip.voicePreset || characterSlug,
        category: clip.category,
        index: idx + 1,
        ext: "wav",
      });
      if (usedNames.has(fname)) {
        fname = `${String(idx + 1).padStart(3, "0")}_${fname}`;
      }
      usedNames.add(fname);
      entries.push({
        name: `${folder}/${fname}`,
        data: clip.wavBuffer,
      });
      normalizedClips.push({ ...clip, filename: fname });
    });

    const manifest = buildYoruNePresetBundle(normalizedClips, { tenantSlug, characterSlug });
    entries.push({
      name: `${folder}/manifest.json`,
      data: JSON.stringify(manifest, null, 2),
    });

    return {
      zipBuffer: buildZipBuffer(entries, now),
      filename: `${folder}.zip`,
      count: validClips.length,
      manifest,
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
    crc32,
    buildZipBuffer,
    buildSavedClipsZipBundle,
    saveClipToDb,
    loadAllClipsFromDb,
    deleteClipFromDb,
    clearClipsFromDb,
  };
});
