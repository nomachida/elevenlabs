/**
 * Pure helper utilities for YoruNe Reader local audio file import & metadata.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.YoruNeLocalFiles = api;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const LOCAL_ID_PREFIX = "local_file_";
  const AUDIO_EXTENSIONS = new Set([
    "mp3",
    "m4a",
    "wav",
    "aac",
    "ogg",
    "oga",
    "opus",
    "flac",
    "webm",
    "caf",
    "aiff",
    "aif",
    "mp4",
  ]);

  function isLocalTrack(trackOrId) {
    if (!trackOrId) return false;
    if (typeof trackOrId === "string") {
      return trackOrId.startsWith(LOCAL_ID_PREFIX);
    }
    return (
      trackOrId.source === "local" ||
      (typeof trackOrId.history_item_id === "string" &&
        trackOrId.history_item_id.startsWith(LOCAL_ID_PREFIX))
    );
  }

  function extractExtension(fileName) {
    const clean = String(fileName || "").trim();
    const dot = clean.lastIndexOf(".");
    if (dot <= 0 || dot === clean.length - 1) return "";
    return clean.slice(dot + 1).toLowerCase();
  }

  function stripExtension(fileName) {
    const clean = String(fileName || "").trim();
    if (!clean) return "ローカル音声";
    const dot = clean.lastIndexOf(".");
    if (dot <= 0) return clean;
    const base = clean.slice(0, dot).trim();
    return base || clean;
  }

  function inferFormatLabel(fileName, mimeType) {
    const ext = extractExtension(fileName);
    if (ext) return ext.toUpperCase();
    const mime = String(mimeType || "").toLowerCase();
    if (mime.includes("mpeg") || mime.includes("mp3")) return "MP3";
    if (mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac")) return "M4A";
    if (mime.includes("wav")) return "WAV";
    if (mime.includes("ogg") || mime.includes("opus")) return "OGG";
    if (mime.includes("flac")) return "FLAC";
    if (mime.includes("webm")) return "WEBM";
    return "AUDIO";
  }

  function isSupportedAudioFile(file) {
    if (!file) return false;
    const size = typeof file.size === "number" ? file.size : 1;
    if (size <= 0) return false;
    const mime = String(file.type || "").toLowerCase();
    if (mime.startsWith("audio/")) return true;
    // iOS Files / iCloud Drive sometimes reports empty or application/octet-stream MIME type
    const ext = extractExtension(file.name);
    if (ext && AUDIO_EXTENSIONS.has(ext)) return true;
    return false;
  }

  function sortFilesNaturally(fileList) {
    return Array.from(fileList || []).sort((a, b) =>
      String(a?.name || "").localeCompare(String(b?.name || ""), "ja", {
        numeric: true,
        sensitivity: "base",
      })
    );
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
    if (bytes < 1024 * 1024) {
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function createLocalTrackMeta(file, opts = {}) {
    const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
    const rand = opts.randSuffix || Math.random().toString(36).slice(2, 7);
    const id = opts.id || `${LOCAL_ID_PREFIX}${nowMs}_${rand}`;
    const fileName = String(file?.name || "audio").trim() || "audio";
    const formatLabel = inferFormatLabel(fileName, file?.type);
    return {
      history_item_id: id,
      source: "local",
      text: stripExtension(fileName),
      file_name: fileName,
      mime_type: String(file?.type || ""),
      format_label: formatLabel,
      voice_id: "local",
      voice_name: `ローカル · ${formatLabel}`,
      bytes: Number.isFinite(file?.size) ? file.size : 0,
      date_unix: Math.floor(nowMs / 1000),
    };
  }

  function normalizeStoredLocalTracks(rawList) {
    if (!Array.isArray(rawList)) return [];
    return rawList
      .filter((t) => t && typeof t.history_item_id === "string" && t.history_item_id.length > 0)
      .map((t) => {
        const formatLabel = t.format_label || inferFormatLabel(t.file_name || t.text, t.mime_type);
        return {
          history_item_id: t.history_item_id,
          source: "local",
          text: String(t.text || stripExtension(t.file_name) || "ローカル音声"),
          file_name: String(t.file_name || ""),
          mime_type: String(t.mime_type || ""),
          format_label: formatLabel,
          voice_id: "local",
          voice_name: String(t.voice_name || `ローカル · ${formatLabel}`),
          bytes: Number.isFinite(t.bytes) ? t.bytes : 0,
          date_unix: Number.isFinite(t.date_unix) ? t.date_unix : 0,
        };
      });
  }

  return {
    LOCAL_ID_PREFIX,
    AUDIO_EXTENSIONS,
    isLocalTrack,
    extractExtension,
    stripExtension,
    inferFormatLabel,
    isSupportedAudioFile,
    sortFilesNaturally,
    formatBytes,
    createLocalTrackMeta,
    normalizeStoredLocalTracks,
  };
});
