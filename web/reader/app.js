/**
 * YoruNe Reader — Simple ElevenLabs TTS + History + Playlist Player
 * with Near-Field Dual-Ear Binaural & Zero-Distance DSP for iPhone Safari PWA.
 */
(() => {
  "use strict";

  const SpatialVisualLib = window.YoruNeSpatialVisual || null;
  const LocalFilesLib = window.YoruNeLocalFiles || null;

  // --- Storage Keys ---
  const KEY_API = "yorune_reader_api_key_v1";
  const KEY_API_FALLBACK = "binaural_el_api_key_v1";
  const KEY_VOICES = "yorune_reader_voices_v1";
  const KEY_VOICES_FALLBACK = "binaural_account_voices_v1";
  const KEY_TTS_PREFS = "yorune_reader_tts_prefs_v2";
  const KEY_BINAURAL = "yorune_reader_binaural_v1";
  const KEY_PLAYLISTS = "yorune_reader_playlists_v1";
  const KEY_LOCAL_TRACKS = "yorune_reader_local_tracks_v1";

  // --- IndexedDB Audio Cache & Local Audio Storage ---
  const IDB_NAME = "yorune_reader_audio_v1";
  const IDB_VERSION = 2;
  const IDB_STORE = "audio_blobs";
  const IDB_LOCAL_STORE = "local_audio_blobs";
  let idbPromise = null;

  function openAudioDb() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(IDB_LOCAL_STORE)) {
          db.createObjectStore(IDB_LOCAL_STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch(() => null);
    return idbPromise;
  }

  async function getCachedAudio(id) {
    const db = await openAudioDb();
    if (!db || !id) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(id);
        req.onsuccess = () => resolve(req.result ? req.result.buffer : null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function putCachedAudio(id, arrayBuffer) {
    const db = await openAudioDb();
    if (!db || !id || !arrayBuffer) return;
    const copy = arrayBuffer.slice(0);
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put({
          id,
          buffer: copy,
          bytes: copy.byteLength,
          savedAt: Date.now(),
        });
        tx.oncomplete = () => {
          cachedAudioIds.add(id);
          resolve();
        };
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  async function getLocalAudio(id) {
    const db = await openAudioDb();
    if (!db || !id || !db.objectStoreNames.contains(IDB_LOCAL_STORE)) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_LOCAL_STORE, "readonly");
        const req = tx.objectStore(IDB_LOCAL_STORE).get(id);
        req.onsuccess = () => resolve(req.result ? req.result.buffer : null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function putLocalAudio(id, arrayBuffer) {
    const db = await openAudioDb();
    if (!db || !id || !arrayBuffer) {
      throw new Error("ブラウザのローカル保存領域 (IndexedDB) を利用できません");
    }
    const copy = arrayBuffer.slice(0);
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(IDB_LOCAL_STORE, "readwrite");
        tx.objectStore(IDB_LOCAL_STORE).put({
          id,
          buffer: copy,
          bytes: copy.byteLength,
          savedAt: Date.now(),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error("保存に失敗しました"));
        tx.onabort = () => reject(tx.error || new Error("保存が中断されました"));
      } catch (err) {
        reject(err);
      }
    });
  }

  async function deleteLocalAudio(id) {
    const db = await openAudioDb();
    if (!db || !id || !db.objectStoreNames.contains(IDB_LOCAL_STORE)) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_LOCAL_STORE, "readwrite");
        tx.objectStore(IDB_LOCAL_STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  async function clearAllLocalAudio() {
    const db = await openAudioDb();
    if (db && db.objectStoreNames.contains(IDB_LOCAL_STORE)) {
      await new Promise((resolve) => {
        try {
          const tx = db.transaction(IDB_LOCAL_STORE, "readwrite");
          tx.objectStore(IDB_LOCAL_STORE).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (_) {
          resolve();
        }
      });
    }
    localTracks = [];
    saveLocalTracks();
    await refreshCacheStats();
    renderLocalList();
  }

  async function refreshCacheStats() {
    const db = await openAudioDb();
    cachedAudioIds.clear();
    let totalBytes = 0;
    let count = 0;
    let localBytes = 0;
    let localCount = 0;
    if (db) {
      await new Promise((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE, "readonly");
          const req = tx.objectStore(IDB_STORE).openCursor();
          req.onsuccess = (e) => {
            const cursor = e.target.result;
            if (cursor) {
              cachedAudioIds.add(cursor.value.id);
              totalBytes += cursor.value.bytes || (cursor.value.buffer ? cursor.value.buffer.byteLength : 0);
              count += 1;
              cursor.continue();
            } else {
              resolve();
            }
          };
          req.onerror = () => resolve();
        } catch (_) {
          resolve();
        }
      });

      if (db.objectStoreNames.contains(IDB_LOCAL_STORE)) {
        await new Promise((resolve) => {
          try {
            const tx = db.transaction(IDB_LOCAL_STORE, "readonly");
            const req = tx.objectStore(IDB_LOCAL_STORE).openCursor();
            req.onsuccess = (e) => {
              const cursor = e.target.result;
              if (cursor) {
                localBytes += cursor.value.bytes || (cursor.value.buffer ? cursor.value.buffer.byteLength : 0);
                localCount += 1;
                cursor.continue();
              } else {
                resolve();
              }
            };
            req.onerror = () => resolve();
          } catch (_) {
            resolve();
          }
        });
      }
    }
    if (cacheInfoLabel) {
      const mb = (totalBytes / (1024 * 1024)).toFixed(1);
      cacheInfoLabel.textContent = `${count} 件 / ${mb} MB`;
    }
    if (localStorageInfoLabel) {
      const mb = (localBytes / (1024 * 1024)).toFixed(1);
      localStorageInfoLabel.textContent = `${localCount} 件 / ${mb} MB`;
    }
  }

  async function clearAudioCache() {
    const db = await openAudioDb();
    if (!db) return;
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
    cachedAudioIds.clear();
    await refreshCacheStats();
    renderHistoryList();
  }

  // --- DOM References ---
  const statusBanner = document.getElementById("statusBanner");
  const zeroQuickBadge = document.getElementById("zeroQuickBadge");
  const openSettingsBtn = document.getElementById("openSettingsBtn");
  const closeSettingsBtn = document.getElementById("closeSettingsBtn");
  const settingsModal = document.getElementById("settingsModal");
  const apiKeyInput = document.getElementById("apiKeyInput");
  const saveApiKeyBtn = document.getElementById("saveApiKeyBtn");
  const cacheInfoLabel = document.getElementById("cacheInfoLabel");
  const clearCacheBtn = document.getElementById("clearCacheBtn");
  const localStorageInfoLabel = document.getElementById("localStorageInfoLabel");
  const clearLocalAudioBtn = document.getElementById("clearLocalAudioBtn");

  // Generate Tab
  const voiceSelect = document.getElementById("voiceSelect");
  const syncVoicesInlineBtn = document.getElementById("syncVoicesInlineBtn");
  const ttsTextInput = document.getElementById("ttsTextInput");
  const charCountLabel = document.getElementById("charCountLabel");
  const clearTextBtn = document.getElementById("clearTextBtn");
  const generatePlayBtn = document.getElementById("generatePlayBtn");
  const modelSelect = document.getElementById("modelSelect");
  const stabilitySlider = document.getElementById("stabilitySlider");
  const stabilityVal = document.getElementById("stabilityVal");
  const similaritySlider = document.getElementById("similaritySlider");
  const similarityVal = document.getElementById("similarityVal");
  const styleSlider = document.getElementById("styleSlider");
  const styleVal = document.getElementById("styleVal");
  const speedSlider = document.getElementById("speedSlider");
  const speedVal = document.getElementById("speedVal");

  // History Tab
  const playAllHistoryBtn = document.getElementById("playAllHistoryBtn");
  const refreshHistoryBtn = document.getElementById("refreshHistoryBtn");
  const historySearchInput = document.getElementById("historySearchInput");
  const historyVoiceFilter = document.getElementById("historyVoiceFilter");
  const historyMeta = document.getElementById("historyMeta");
  const historyList = document.getElementById("historyList");
  const loadMoreHistoryBtn = document.getElementById("loadMoreHistoryBtn");

  // Local Files Tab
  const localFileInput = document.getElementById("localFileInput");
  const playAllLocalBtn = document.getElementById("playAllLocalBtn");
  const localSearchInput = document.getElementById("localSearchInput");
  const localMeta = document.getElementById("localMeta");
  const localList = document.getElementById("localList");

  // Playlist Tab
  const newPlaylistNameInput = document.getElementById("newPlaylistNameInput");
  const createPlaylistBtn = document.getElementById("createPlaylistBtn");
  const playlistContainer = document.getElementById("playlistContainer");

  // Add to Playlist Modal
  const addToPlaylistModal = document.getElementById("addToPlaylistModal");
  const closeAddPlBtn = document.getElementById("closeAddPlBtn");
  const addPlTrackPreview = document.getElementById("addPlTrackPreview");
  const addPlList = document.getElementById("addPlList");
  const quickNewPlInput = document.getElementById("quickNewPlInput");
  const quickCreateAddPlBtn = document.getElementById("quickCreateAddPlBtn");

  // Player & Spatial Controls
  const spatialDrawer = document.getElementById("spatialDrawer");
  const toggleSpatialBtn = document.getElementById("toggleSpatialBtn");
  const spatialPad = document.getElementById("spatialPad");
  const spatialOrb = document.getElementById("spatialOrb");
  const spatialPosLabel = document.getElementById("spatialPosLabel");
  const modeChips = Array.from(document.querySelectorAll(".mode-chip"));
  const zeroDistanceToggle = document.getElementById("zeroDistanceToggle");
  const binauralDepthSlider = document.getElementById("binauralDepthSlider");
  const binauralDepthVal = document.getElementById("binauralDepthVal");
  const proximitySlider = document.getElementById("proximitySlider");
  const proximityVal = document.getElementById("proximityVal");
  const reverbSlider = document.getElementById("reverbSlider");
  const reverbVal = document.getElementById("reverbVal");
  const volumeSlider = document.getElementById("volumeSlider");
  const volumeVal = document.getElementById("volumeVal");

  const nowPlayingTitle = document.getElementById("nowPlayingTitle");
  const nowPlayingSub = document.getElementById("nowPlayingSub");
  const currentTimeLabel = document.getElementById("currentTimeLabel");
  const durationLabel = document.getElementById("durationLabel");
  const seekSlider = document.getElementById("seekSlider");
  const repeatModeBtn = document.getElementById("repeatModeBtn");
  const prevTrackBtn = document.getElementById("prevTrackBtn");
  const playPauseBtn = document.getElementById("playPauseBtn");
  const nextTrackBtn = document.getElementById("nextTrackBtn");
  const queueCounter = document.getElementById("queueCounter");
  const iosKeepAliveAudio = document.getElementById("iosKeepAliveAudio");

  const navBtns = Array.from(document.querySelectorAll(".nav-btn"));
  const tabPanels = Array.from(document.querySelectorAll(".tab-panel"));

  // --- App State ---
  let apiKey = "";
  let voices = [];
  let historyItems = [];
  let historyHasMore = false;
  let historyLastId = null;
  let historyLoadedOnce = false;
  let localTracks = [];
  let playlists = [];
  let expandedPlaylistId = null;
  let pendingAddTrack = null;
  const cachedAudioIds = new Set();

  // Playback Queue State
  const player = {
    queue: [],        // Array of track objects { history_item_id, text, voice_name, voice_id, date_unix }
    index: -1,
    repeatMode: "off", // "off" | "all" | "one"
    isPlaying: false,
    isLoading: false,
    buffer: null,
    sourceNode: null,
    startedAtCtxTime: 0,
    pauseOffsetSec: 0,
    durationSec: 0,
    playToken: 0,
    isSeeking: false,
  };

  // Binaural Spatial State (YoruNe compatible)
  const spatial = {
    mode: "zero-drift", // "zero-drift" | "left" | "right" | "drift" | "behind" | "center" | "custom"
    x: -0.22,
    z: -0.02,
    targetX: -0.22,
    targetZ: -0.02,
    zeroDistanceForce: true,
    binauralDepth: 0.90,
    proximityAmount: 0.95,
    reverbAmount: 0.08,
    masterVolume: 1.0,
    spatialSway: 0.75,
    motionSeedOffset: Math.random() * 100,
    isDragging: false,
  };

  // --- Status Banner Helper ---
  let statusTimer = null;
  function showStatus(msg, type = "info", autoHideMs = 0) {
    if (statusTimer) {
      clearTimeout(statusTimer);
      statusTimer = null;
    }
    if (!msg) {
      statusBanner.classList.add("hidden");
      statusBanner.textContent = "";
      statusBanner.className = "status-banner hidden";
      return;
    }
    statusBanner.textContent = msg;
    statusBanner.className = `status-banner ${type}`;
    if (autoHideMs > 0) {
      statusTimer = setTimeout(() => showStatus(""), autoHideMs);
    }
  }

  // --- Formatters ---
  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "0:00";
    const s = Math.floor(sec);
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? "0" : ""}${rem}`;
  }

  function formatDateUnix(unixSec) {
    if (!unixSec) return "";
    const d = new Date(unixSec * 1000);
    const mm = d.getMonth() + 1;
    const dd = d.getDate();
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${mm}/${dd} ${hh}:${mi}`;
  }

  function shortTitle(text, maxLen = 42) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return "(無題の音声)";
    return clean.length > maxLen ? clean.slice(0, maxLen) + "…" : clean;
  }

  // --- Silent Keep-Alive WAV for iOS Safari ---
  function createSilentWavDataUrl() {
    // 1 second of silent 8kHz 8-bit mono PCM WAV
    const sampleRate = 8000;
    const numSamples = sampleRate;
    const buffer = new ArrayBuffer(44 + numSamples);
    const view = new DataView(buffer);
    const writeStr = (off, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
    };
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + numSamples, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate, true);
    view.setUint16(32, 1, true);
    view.setUint16(34, 8, true);
    writeStr(36, "data");
    view.setUint32(40, numSamples, true);
    for (let i = 0; i < numSamples; i++) view.setUint8(44 + i, 128); // 8-bit silence = 128
    const bytes = new Uint8Array(buffer);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return "data:audio/wav;base64," + btoa(bin);
  }

  let keepAliveInitialized = false;
  function setIosKeepAlive(active) {
    if (!iosKeepAliveAudio) return;
    if (!keepAliveInitialized) {
      iosKeepAliveAudio.src = createSilentWavDataUrl();
      iosKeepAliveAudio.volume = 0.01;
      keepAliveInitialized = true;
    }
    if (active) {
      iosKeepAliveAudio.play().catch(() => {});
    } else {
      try {
        iosKeepAliveAudio.pause();
      } catch (_) {}
    }
  }

  // =========================================================================
  // Near-Field Dual-Ear Binaural Engine (Ported from YoruNe web/app.js)
  // =========================================================================
  let audioCtx = null;
  let inputBus = null;
  let subCutFilter = null;
  let lowShelf = null;
  let intimacyDip = null;
  let deEsser = null;
  let highShelf = null;
  let delayL = null;
  let delayR = null;
  let shadowL = null;
  let shadowR = null;
  let airL = null;
  let airR = null;
  let gainL = null;
  let gainR = null;
  let merger = null;
  let dryGain = null;
  let reverbSend = null;
  let convolver = null;
  let compressor = null;
  let safetyLimiter = null;
  let masterGain = null;
  let bgSpatialScheduledUntil = 0;

  function setIosAudioSession(mode) {
    try {
      if (navigator.audioSession && "type" in navigator.audioSession) {
        navigator.audioSession.type = mode;
      }
    } catch (_) {}
  }

  function createBedroomImpulse(ctx, durationSec = 0.28) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * durationSec);
    const buffer = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 3.6) * (i < sr * 0.008 ? i / (sr * 0.008) : 1.0);
        const white = (Math.random() * 2 - 1) * env;
        lp = lp * 0.76 + white * 0.24;
        data[i] = lp * 0.35;
      }
    }
    return buffer;
  }

  function ensureAudioContext() {
    setIosAudioSession("playback");
    if (audioCtx) {
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    }

    const AudioContextCls = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextCls();

    inputBus = audioCtx.createGain();
    inputBus.gain.value = 1.0;

    subCutFilter = audioCtx.createBiquadFilter();
    subCutFilter.type = "highpass";
    subCutFilter.frequency.value = 28;
    subCutFilter.Q.value = 0.7;

    lowShelf = audioCtx.createBiquadFilter();
    lowShelf.type = "lowshelf";
    lowShelf.frequency.value = 150;
    lowShelf.gain.value = 2.5;

    intimacyDip = audioCtx.createBiquadFilter();
    intimacyDip.type = "peaking";
    intimacyDip.frequency.value = 2800;
    intimacyDip.Q.value = 1.1;
    intimacyDip.gain.value = 0.0;

    deEsser = audioCtx.createBiquadFilter();
    deEsser.type = "peaking";
    deEsser.frequency.value = 6400;
    deEsser.Q.value = 2.4;
    deEsser.gain.value = 0.0;

    highShelf = audioCtx.createBiquadFilter();
    highShelf.type = "highshelf";
    highShelf.frequency.value = 6500;
    highShelf.gain.value = 2.0;

    delayL = audioCtx.createDelay(0.01);
    delayR = audioCtx.createDelay(0.01);

    shadowL = audioCtx.createBiquadFilter();
    shadowL.type = "lowpass";
    shadowL.frequency.value = 18000;
    shadowL.Q.value = 0.65;

    shadowR = audioCtx.createBiquadFilter();
    shadowR.type = "lowpass";
    shadowR.frequency.value = 18000;
    shadowR.Q.value = 0.65;

    airL = audioCtx.createBiquadFilter();
    airL.type = "highshelf";
    airL.frequency.value = 8500;
    airL.gain.value = 0.0;

    airR = audioCtx.createBiquadFilter();
    airR.type = "highshelf";
    airR.frequency.value = 8500;
    airR.gain.value = 0.0;

    gainL = audioCtx.createGain();
    gainR = audioCtx.createGain();
    merger = audioCtx.createChannelMerger(2);

    dryGain = audioCtx.createGain();
    dryGain.gain.value = 1.0;

    reverbSend = audioCtx.createGain();
    reverbSend.gain.value = spatial.reverbAmount;

    convolver = audioCtx.createConvolver();
    convolver.buffer = createBedroomImpulse(audioCtx);

    compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -3;
    compressor.knee.value = 12;
    compressor.ratio.value = 2.0;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.16;

    safetyLimiter = audioCtx.createDynamicsCompressor();
    safetyLimiter.threshold.value = -1.5;
    safetyLimiter.knee.value = 3;
    safetyLimiter.ratio.value = 12.0;
    safetyLimiter.attack.value = 0.001;
    safetyLimiter.release.value = 0.06;

    masterGain = audioCtx.createGain();
    masterGain.gain.value = spatial.masterVolume;

    inputBus.connect(subCutFilter);
    subCutFilter.connect(lowShelf);
    lowShelf.connect(intimacyDip);
    intimacyDip.connect(deEsser);
    deEsser.connect(highShelf);

    highShelf.connect(delayL);
    delayL.connect(shadowL);
    shadowL.connect(airL);
    airL.connect(gainL);
    gainL.connect(merger, 0, 0);

    highShelf.connect(delayR);
    delayR.connect(shadowR);
    shadowR.connect(airR);
    airR.connect(gainR);
    gainR.connect(merger, 0, 1);

    merger.connect(dryGain);
    merger.connect(reverbSend);
    reverbSend.connect(convolver);

    dryGain.connect(compressor);
    convolver.connect(compressor);
    compressor.connect(safetyLimiter);
    safetyLimiter.connect(masterGain);
    masterGain.connect(audioCtx.destination);

    applySpatialToAudio(true);
    return audioCtx;
  }

  function isZeroDistanceActive() {
    return spatial.mode === "zero-drift" || Boolean(spatial.zeroDistanceForce);
  }

  function computeBinauralParams(x, z) {
    const zeroDist = isZeroDistanceActive();
    const dist = Math.max(0.16, Math.hypot(x, z));
    const sinAz = Math.max(-1, Math.min(1, x / dist));
    const panMag = Math.abs(sinAz);
    const closeness = Math.max(0, Math.min(1, (0.95 - dist) / 0.78));
    const depth = spatial.binauralDepth;

    const maxAttenDb = (zeroDist ? 14.0 + 20.0 * closeness : 8.0 + 16.0 * closeness) * depth;
    const farGain = Math.pow(10, -(maxAttenDb * panMag) / 20);
    const distAtten = (zeroDist ? 1.08 : 1.0) / (0.68 + 0.55 * dist);

    let gL = distAtten;
    let gR = distAtten;
    if (sinAz <= 0) gR = distAtten * farGain;
    else gL = distAtten * farGain;

    const itdSec = panMag * (zeroDist ? 0.00072 : 0.00068) * depth;
    const dL = sinAz > 0 ? itdSec : 0.0;
    const dR = sinAz < 0 ? itdSec : 0.0;

    const backFactor = Math.max(0, Math.min(1, z / dist));
    const baseCutoff = 18000 - backFactor * 11500 * depth;
    const shadowStrength = panMag * (zeroDist ? 0.62 + 0.38 * closeness : 0.45 + 0.55 * closeness) * depth;
    const shadowFloor = zeroDist ? 580 : 850;
    const farCutoff = Math.max(
      shadowFloor,
      baseCutoff * Math.pow((zeroDist ? 620 : 950) / Math.max(baseCutoff, 1000), shadowStrength)
    );

    const cutL = sinAz > 0 ? farCutoff : baseCutoff;
    const cutR = sinAz < 0 ? farCutoff : baseCutoff;

    const nearAirBoost = zeroDist ? (2.4 + 2.6 * closeness) * spatial.proximityAmount : 0.0;
    const airGainL = sinAz <= 0 ? nearAirBoost * (0.35 + 0.65 * panMag) : nearAirBoost * (1 - panMag) * 0.35;
    const airGainR = sinAz >= 0 ? nearAirBoost * (0.35 + 0.65 * panMag) : nearAirBoost * (1 - panMag) * 0.35;

    const lowBoost = closeness * (zeroDist ? 7.8 : 5.0) * spatial.proximityAmount;
    const highBoost = zeroDist
      ? 0.6 * spatial.proximityAmount
      : (closeness * 3.5 - (1 - closeness) * 1.5) * spatial.proximityAmount;

    const reverbLevel = zeroDist
      ? Math.min(spatial.reverbAmount, 0.018 + (1 - closeness) * 0.04)
      : spatial.reverbAmount;

    return {
      zeroDist,
      gL,
      gR,
      dL,
      dR,
      cutL,
      cutR,
      airGainL,
      airGainR,
      lowBoost,
      highBoost,
      reverbLevel,
    };
  }

  function cancelBackgroundSpatialAutomation() {
    bgSpatialScheduledUntil = 0;
    if (!audioCtx || !gainL || !gainR) return;
    const now = audioCtx.currentTime;
    const params = [
      gainL.gain,
      gainR.gain,
      delayL.delayTime,
      delayR.delayTime,
      shadowL.frequency,
      shadowR.frequency,
      airL.gain,
      airR.gain,
      lowShelf.gain,
      highShelf.gain,
      reverbSend.gain,
    ];
    for (const p of params) {
      try {
        if (typeof p.cancelAndHoldAtTime === "function") p.cancelAndHoldAtTime(now);
        else p.cancelScheduledValues(now);
      } catch (_) {}
    }
  }

  function scheduleBackgroundSpatialAutomation(horizonSec = 180, stepSec = 0.4) {
    if (!audioCtx || !gainL || !gainR || !SpatialVisualLib || !SpatialVisualLib.computeOrganicPosition) return;
    if (audioCtx.state !== "running") return;

    const now = audioCtx.currentTime;
    cancelBackgroundSpatialAutomation();

    const startPos = SpatialVisualLib.computeOrganicPosition({
      mode: spatial.mode,
      baseX: spatial.targetX,
      baseZ: spatial.targetZ,
      timeSec: now,
      swayAmount: spatial.spatialSway,
      isDragging: false,
      seedOffset: spatial.motionSeedOffset,
    });
    const p0 = computeBinauralParams(startPos.x, startPos.z);
    gainL.gain.setValueAtTime(p0.gL, now);
    gainR.gain.setValueAtTime(p0.gR, now);
    delayL.delayTime.setValueAtTime(p0.dL, now);
    delayR.delayTime.setValueAtTime(p0.dR, now);
    shadowL.frequency.setValueAtTime(p0.cutL, now);
    shadowR.frequency.setValueAtTime(p0.cutR, now);
    airL.gain.setValueAtTime(p0.airGainL, now);
    airR.gain.setValueAtTime(p0.airGainR, now);
    lowShelf.gain.setValueAtTime(p0.lowBoost, now);
    highShelf.gain.setValueAtTime(p0.highBoost, now);
    reverbSend.gain.setValueAtTime(p0.reverbLevel, now);

    const steps = Math.ceil(horizonSec / stepSec);
    for (let i = 1; i <= steps; i++) {
      const t = now + i * stepSec;
      const pos = SpatialVisualLib.computeOrganicPosition({
        mode: spatial.mode,
        baseX: spatial.targetX,
        baseZ: spatial.targetZ,
        timeSec: t,
        swayAmount: spatial.spatialSway,
        isDragging: false,
        seedOffset: spatial.motionSeedOffset,
      });
      const p = computeBinauralParams(pos.x, pos.z);
      gainL.gain.linearRampToValueAtTime(p.gL, t);
      gainR.gain.linearRampToValueAtTime(p.gR, t);
      delayL.delayTime.linearRampToValueAtTime(p.dL, t);
      delayR.delayTime.linearRampToValueAtTime(p.dR, t);
      shadowL.frequency.linearRampToValueAtTime(p.cutL, t);
      shadowR.frequency.linearRampToValueAtTime(p.cutR, t);
      airL.gain.linearRampToValueAtTime(p.airGainL, t);
      airR.gain.linearRampToValueAtTime(p.airGainR, t);
      lowShelf.gain.linearRampToValueAtTime(p.lowBoost, t);
      highShelf.gain.linearRampToValueAtTime(p.highBoost, t);
      reverbSend.gain.linearRampToValueAtTime(p.reverbLevel, t);
    }
    bgSpatialScheduledUntil = now + horizonSec;
  }

  function applySpatialToAudio(immediate = false) {
    if (!audioCtx || !gainL || !gainR) return;
    if (bgSpatialScheduledUntil > 0 && document.hidden) return;
    const now = audioCtx.currentTime;
    const tc = immediate ? 0.005 : 0.05;
    const p = computeBinauralParams(spatial.x, spatial.z);

    gainL.gain.setTargetAtTime(p.gL, now, tc);
    gainR.gain.setTargetAtTime(p.gR, now, tc);
    delayL.delayTime.setTargetAtTime(p.dL, now, tc);
    delayR.delayTime.setTargetAtTime(p.dR, now, tc);
    shadowL.frequency.setTargetAtTime(p.cutL, now, tc);
    shadowR.frequency.setTargetAtTime(p.cutR, now, tc);
    airL.gain.setTargetAtTime(p.airGainL, now, tc);
    airR.gain.setTargetAtTime(p.airGainR, now, tc);

    subCutFilter.frequency.setTargetAtTime(p.zeroDist ? 62 : 28, now, 0.12);
    intimacyDip.gain.setTargetAtTime(p.zeroDist ? -2.6 : 0.0, now, 0.12);
    deEsser.gain.setTargetAtTime(p.zeroDist ? -2.8 : 0.0, now, 0.12);
    compressor.threshold.setTargetAtTime(p.zeroDist ? -16 : -3, now, 0.15);
    compressor.ratio.setTargetAtTime(p.zeroDist ? 3.1 : 2.0, now, 0.15);
    compressor.attack.setTargetAtTime(p.zeroDist ? 0.004 : 0.008, now, 0.15);

    lowShelf.gain.setTargetAtTime(p.lowBoost, now, 0.08);
    highShelf.gain.setTargetAtTime(p.highBoost, now, 0.08);
    reverbSend.gain.setTargetAtTime(p.reverbLevel, now, 0.10);
    masterGain.gain.setTargetAtTime(spatial.masterVolume, now, 0.05);
  }

  // --- Spatial Mode Presets & Pad UI ---
  const MODE_ANCHORS = {
    "zero-drift": { x: -0.20, z: -0.01 },
    left: { x: -0.28, z: -0.02 },
    right: { x: 0.28, z: -0.02 },
    drift: { x: 0.0, z: -0.06 },
    behind: { x: 0.0, z: 0.34 },
    center: { x: 0.0, z: -0.28 },
  };

  function setSpatialMode(mode) {
    spatial.mode = mode;
    if (MODE_ANCHORS[mode]) {
      spatial.targetX = MODE_ANCHORS[mode].x;
      spatial.targetZ = MODE_ANCHORS[mode].z;
      spatial.x = spatial.targetX;
      spatial.z = spatial.targetZ;
    }
    if (mode === "zero-drift") {
      spatial.zeroDistanceForce = true;
    }
    saveBinauralPrefs();
    syncSpatialUi();
    applySpatialToAudio(false);
  }

  function updateSpatialOrbUi() {
    if (!spatialOrb) return;
    // Map x,z in [-0.95, 0.95] to pad percentages [8%, 92%]
    const px = 50 + (spatial.x / 0.95) * 42;
    const py = 50 + (spatial.z / 0.95) * 42;
    spatialOrb.style.left = `${Math.max(8, Math.min(92, px))}%`;
    spatialOrb.style.top = `${Math.max(8, Math.min(92, py))}%`;
    if (spatialPosLabel && SpatialVisualLib && SpatialVisualLib.describeSoftPosition) {
      const zTag = isZeroDistanceActive() ? "・ゼロ距離" : "";
      spatialPosLabel.textContent = SpatialVisualLib.describeSoftPosition(spatial.x, spatial.z) + zTag;
    }
  }

  function syncSpatialUi() {
    const zeroOn = isZeroDistanceActive();
    zeroQuickBadge.classList.toggle("active", zeroOn);
    zeroQuickBadge.textContent = zeroOn ? "ゼロ距離 ON" : "ゼロ距離 OFF";
    zeroDistanceToggle.checked = Boolean(spatial.zeroDistanceForce);

    binauralDepthSlider.value = String(spatial.binauralDepth);
    binauralDepthVal.textContent = `${Math.round(spatial.binauralDepth * 100)}%`;

    proximitySlider.value = String(spatial.proximityAmount);
    proximityVal.textContent = `${Math.round(spatial.proximityAmount * 100)}%`;

    reverbSlider.value = String(spatial.reverbAmount);
    reverbVal.textContent = `${Math.round(spatial.reverbAmount * 100)}%`;

    volumeSlider.value = String(spatial.masterVolume);
    volumeVal.textContent = `${Math.round(spatial.masterVolume * 100)}%`;

    for (const chip of modeChips) {
      chip.classList.toggle("active", chip.dataset.mode === spatial.mode);
    }
    updateSpatialOrbUi();
  }

  function saveBinauralPrefs() {
    try {
      localStorage.setItem(
        KEY_BINAURAL,
        JSON.stringify({
          mode: spatial.mode,
          targetX: spatial.targetX,
          targetZ: spatial.targetZ,
          zeroDistanceForce: spatial.zeroDistanceForce,
          binauralDepth: spatial.binauralDepth,
          proximityAmount: spatial.proximityAmount,
          reverbAmount: spatial.reverbAmount,
          masterVolume: spatial.masterVolume,
        })
      );
    } catch (_) {}
  }

  function loadBinauralPrefs() {
    try {
      const raw = localStorage.getItem(KEY_BINAURAL);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p.mode) spatial.mode = p.mode;
      if (Number.isFinite(p.targetX)) spatial.targetX = spatial.x = p.targetX;
      if (Number.isFinite(p.targetZ)) spatial.targetZ = spatial.z = p.targetZ;
      if (typeof p.zeroDistanceForce === "boolean") spatial.zeroDistanceForce = p.zeroDistanceForce;
      if (Number.isFinite(p.binauralDepth)) spatial.binauralDepth = p.binauralDepth;
      if (Number.isFinite(p.proximityAmount)) spatial.proximityAmount = p.proximityAmount;
      if (Number.isFinite(p.reverbAmount)) spatial.reverbAmount = p.reverbAmount;
      if (Number.isFinite(p.masterVolume)) spatial.masterVolume = p.masterVolume;
    } catch (_) {}
  }

  // --- Animation Loop (Spatial Motion + Seek Bar Progress) ---
  function tickLoop() {
    const timeSec = audioCtx ? audioCtx.currentTime : performance.now() / 1000;

    if (!document.hidden && SpatialVisualLib && SpatialVisualLib.computeOrganicPosition) {
      const pos = SpatialVisualLib.computeOrganicPosition({
        mode: spatial.mode,
        baseX: spatial.targetX,
        baseZ: spatial.targetZ,
        timeSec,
        swayAmount: spatial.spatialSway,
        isDragging: spatial.isDragging,
        seedOffset: spatial.motionSeedOffset,
      });
      spatial.x = pos.x;
      spatial.z = pos.z;
      if (player.isPlaying) {
        applySpatialToAudio(false);
      }
      if (!spatialDrawer.classList.contains("hidden")) {
        updateSpatialOrbUi();
      }
    }

    if (player.isPlaying && audioCtx && !player.isSeeking) {
      const elapsed = Math.min(player.durationSec, Math.max(0, audioCtx.currentTime - player.startedAtCtxTime));
      currentTimeLabel.textContent = formatTime(elapsed);
      if (player.durationSec > 0) {
        seekSlider.value = String(elapsed);
      }
    }

    requestAnimationFrame(tickLoop);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (player.isPlaying) {
        scheduleBackgroundSpatialAutomation(180, 0.4);
      }
    } else {
      cancelBackgroundSpatialAutomation();
      if (audioCtx && audioCtx.state === "suspended" && player.isPlaying) {
        audioCtx.resume().catch(() => {});
      }
      applySpatialToAudio(false);
    }
  });

  // =========================================================================
  // Audio Playback Engine (Queue + Seek + MediaSession)
  // =========================================================================
  function stopCurrentSourceNode() {
    if (player.sourceNode) {
      try {
        player.sourceNode.onended = null;
        player.sourceNode.stop();
        player.sourceNode.disconnect();
      } catch (_) {}
      player.sourceNode = null;
    }
  }

  function updateMediaSession(track) {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: shortTitle(track?.text, 60),
        artist: track?.voice_name || "YoruNe Reader",
        album: isZeroDistanceActive() ? "ゼロ距離バイノーラル" : "疑似バイノーラル",
      });
      navigator.mediaSession.playbackState = player.isPlaying ? "playing" : "paused";
    } catch (_) {}
  }

  function setupMediaSessionHandlers() {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler("play", () => {
        if (!player.isPlaying) togglePlayPause();
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        if (player.isPlaying) togglePlayPause();
      });
      navigator.mediaSession.setActionHandler("previoustrack", () => playPrevTrack());
      navigator.mediaSession.setActionHandler("nexttrack", () => playNextTrack());
    } catch (_) {}
  }

  function updatePlayerUi() {
    const track = player.queue[player.index] || null;
    if (track) {
      nowPlayingTitle.textContent = shortTitle(track.text, 48);
      if (player.isLoading) {
        nowPlayingSub.textContent = "音声を読み込み中…";
      } else if (isLocalTrack(track)) {
        const sizeLabel = track.bytes ? ` ・ ${formatBytes(track.bytes)}` : "";
        nowPlayingSub.textContent = `${track.voice_name || "ローカル音声"}${sizeLabel}`;
      } else {
        nowPlayingSub.textContent = `${track.voice_name || "ElevenLabs"} ${track.date_unix ? "・" + formatDateUnix(track.date_unix) : ""}`;
      }
    } else {
      nowPlayingTitle.textContent = "再生中の音声はありません";
      nowPlayingSub.textContent = "履歴・ローカル・テキストから再生";
    }

    playPauseBtn.textContent = player.isLoading ? "…" : player.isPlaying ? "⏸" : "▶";
    durationLabel.textContent = formatTime(player.durationSec);
    seekSlider.max = String(player.durationSec || 100);
    seekSlider.disabled = !player.buffer;
    if (!player.isPlaying) {
      currentTimeLabel.textContent = formatTime(player.pauseOffsetSec);
      seekSlider.value = String(player.pauseOffsetSec || 0);
    }

    queueCounter.textContent =
      player.queue.length > 0 && player.index >= 0
        ? `${player.index + 1}/${player.queue.length}`
        : "- / -";

    const repeatIcons = { off: "🔁", all: "🔁全", one: "🔂1" };
    repeatModeBtn.textContent = repeatIcons[player.repeatMode] || "🔁";
    repeatModeBtn.style.borderColor = player.repeatMode === "off" ? "" : "var(--accent)";

    highlightPlayingTrackInLists();
  }

  function startBufferAt(offsetSec) {
    if (!player.buffer) return;
    const ctx = ensureAudioContext();
    stopCurrentSourceNode();

    const safeOffset = Math.max(0, Math.min(offsetSec, Math.max(0, player.buffer.duration - 0.05)));
    const src = ctx.createBufferSource();
    src.buffer = player.buffer;
    src.connect(inputBus);

    const token = player.playToken;
    src.onended = () => {
      if (token !== player.playToken || !player.isPlaying) return;
      player.isPlaying = false;
      player.pauseOffsetSec = 0;
      handleTrackEnded();
    };

    player.sourceNode = src;
    player.startedAtCtxTime = ctx.currentTime - safeOffset;
    player.pauseOffsetSec = safeOffset;
    player.isPlaying = true;
    setIosKeepAlive(true);
    applySpatialToAudio(true);
    src.start(0, safeOffset);

    if (document.hidden) {
      scheduleBackgroundSpatialAutomation(180, 0.4);
    }

    updateMediaSession(player.queue[player.index]);
    updatePlayerUi();
  }

  function handleTrackEnded() {
    if (player.repeatMode === "one") {
      startBufferAt(0);
      return;
    }
    if (player.index + 1 < player.queue.length) {
      playQueueIndex(player.index + 1);
      return;
    }
    if (player.repeatMode === "all" && player.queue.length > 0) {
      playQueueIndex(0);
      return;
    }
    setIosKeepAlive(false);
    updateMediaSession(player.queue[player.index]);
    updatePlayerUi();
  }

  async function playQueueIndex(index, preloadedArrayBuffer = null) {
    if (index < 0 || index >= player.queue.length) return;

    // Must unlock AudioContext synchronously inside user gesture whenever possible
    const ctx = ensureAudioContext();
    stopCurrentSourceNode();

    player.playToken += 1;
    const token = player.playToken;
    player.index = index;
    player.isPlaying = false;
    player.isLoading = true;
    player.buffer = null;
    player.pauseOffsetSec = 0;
    player.durationSec = 0;
    updatePlayerUi();

    const track = player.queue[index];
    try {
      let arrayBuf = preloadedArrayBuffer;
      if (!arrayBuf) {
        arrayBuf = await resolveTrackAudioBuffer(track);
      }
      if (token !== player.playToken) return;

      // decodeAudioData detaches the ArrayBuffer on Safari, so pass a copy
      let decoded;
      try {
        decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      } catch (_) {
        throw new Error(
          isLocalTrack(track)
            ? "この音声形式はブラウザでデコードできませんでした（MP3 / M4A / WAV をお試しください）"
            : "音声データのデコードに失敗しました"
        );
      }
      if (token !== player.playToken) return;

      player.buffer = decoded;
      player.durationSec = decoded.duration;
      player.isLoading = false;
      startBufferAt(0);
      renderHistoryList(); // update cached badge
    } catch (err) {
      if (token !== player.playToken) return;
      player.isLoading = false;
      setIosKeepAlive(false);
      updatePlayerUi();
      showStatus(`再生エラー: ${err.message || err}`, "error", 5000);
    }
  }

  function startQueue(tracks, startIndex = 0, preloadedArrayBuffer = null) {
    if (!tracks || tracks.length === 0) {
      showStatus("再生する音声がありません", "error", 3000);
      return;
    }
    player.queue = tracks.map((t) => ({ ...t }));
    playQueueIndex(startIndex, preloadedArrayBuffer);
  }

  function togglePlayPause() {
    if (player.isLoading) return;
    if (!player.buffer) {
      if (player.queue.length > 0 && player.index >= 0) {
        playQueueIndex(player.index);
      }
      return;
    }
    if (player.isPlaying) {
      const elapsed = audioCtx ? Math.max(0, audioCtx.currentTime - player.startedAtCtxTime) : player.pauseOffsetSec;
      player.pauseOffsetSec = Math.min(player.durationSec, elapsed);
      player.isPlaying = false;
      stopCurrentSourceNode();
      setIosKeepAlive(false);
      updateMediaSession(player.queue[player.index]);
      updatePlayerUi();
    } else {
      startBufferAt(player.pauseOffsetSec);
    }
  }

  function playNextTrack() {
    if (player.queue.length === 0) return;
    if (player.index + 1 < player.queue.length) {
      playQueueIndex(player.index + 1);
    } else if (player.repeatMode === "all") {
      playQueueIndex(0);
    }
  }

  function playPrevTrack() {
    if (player.queue.length === 0) return;
    const elapsed = player.isPlaying && audioCtx
      ? audioCtx.currentTime - player.startedAtCtxTime
      : player.pauseOffsetSec;
    if (elapsed > 3 && player.buffer) {
      startBufferAt(0);
      return;
    }
    if (player.index > 0) {
      playQueueIndex(player.index - 1);
    } else if (player.repeatMode === "all") {
      playQueueIndex(player.queue.length - 1);
    } else if (player.buffer) {
      startBufferAt(0);
    }
  }

  // =========================================================================
  // ElevenLabs API Client
  // =========================================================================
  function requireApiKey() {
    if (!apiKey) {
      openSettingsModal();
      showStatus("まず設定から ElevenLabs API Key を入力してください", "error", 4000);
      return false;
    }
    return true;
  }

  async function syncVoices(silent = false) {
    if (!apiKey) return false;
    if (!silent) showStatus("ボイス一覧を同期中…", "info");
    try {
      const res = await fetch("https://api.elevenlabs.io/v1/voices", {
        method: "GET",
        headers: { "xi-api-key": apiKey },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.detail?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const rawList = Array.isArray(data?.voices) ? data.voices : [];
      const catRank = (c) => (c === "generated" ? 0 : c === "cloned" ? 1 : c === "professional" ? 2 : c === "premade" ? 4 : 3);
      voices = rawList
        .filter((v) => v && v.voice_id && v.name)
        .map((v) => ({
          voice_id: v.voice_id,
          name: v.name,
          category: v.category || "other",
        }))
        .sort((a, b) => catRank(a.category) - catRank(b.category) || a.name.localeCompare(b.name, "ja"));

      localStorage.setItem(KEY_VOICES, JSON.stringify(voices));
      renderVoiceSelect();
      if (!silent) showStatus(`✓ ${voices.length} 件のボイスを同期しました`, "ok", 2600);
      return true;
    } catch (err) {
      if (!silent) showStatus(`ボイス同期エラー: ${err.message || err}`, "error", 5000);
      return false;
    }
  }

  async function fetchHistory(append = false) {
    if (!requireApiKey()) return;
    if (!append) {
      historyLastId = null;
      showStatus("ElevenLabs の生成履歴を取得中…", "info");
    } else {
      loadMoreHistoryBtn.disabled = true;
      loadMoreHistoryBtn.textContent = "読み込み中…";
    }

    try {
      const params = new URLSearchParams({ page_size: "50" });
      if (append && historyLastId) {
        params.set("start_after_history_item_id", historyLastId);
      }
      const res = await fetch(`https://api.elevenlabs.io/v1/history?${params.toString()}`, {
        method: "GET",
        headers: { "xi-api-key": apiKey },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.detail?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const incoming = Array.isArray(data?.history) ? data.history : [];
      const normalized = incoming
        .filter((h) => h && h.history_item_id)
        .map((h) => ({
          history_item_id: h.history_item_id,
          text: h.text || "",
          voice_id: h.voice_id || "",
          voice_name: h.voice_name || "Unknown",
          date_unix: h.date_unix || 0,
          character_count: h.character_count_change_to && h.character_count_change_from
            ? Math.max(0, h.character_count_change_to - h.character_count_change_from)
            : (h.text ? h.text.length : 0),
        }));

      if (append) {
        const existingIds = new Set(historyItems.map((x) => x.history_item_id));
        for (const item of normalized) {
          if (!existingIds.has(item.history_item_id)) {
            historyItems.push(item);
          }
        }
      } else {
        historyItems = normalized;
      }

      historyHasMore = Boolean(data?.has_more);
      historyLastId = data?.last_history_item_id || (normalized.length > 0 ? normalized[normalized.length - 1].history_item_id : null);
      historyLoadedOnce = true;

      rebuildHistoryVoiceFilter();
      renderHistoryList();
      if (!append) showStatus(`✓ ${historyItems.length} 件の履歴を取得しました`, "ok", 2200);
    } catch (err) {
      showStatus(`履歴取得エラー: ${err.message || err}`, "error", 5000);
    } finally {
      loadMoreHistoryBtn.disabled = false;
      loadMoreHistoryBtn.textContent = "さらに履歴を読み込む";
    }
  }

  function isLocalTrack(trackOrId) {
    if (LocalFilesLib && LocalFilesLib.isLocalTrack) {
      return LocalFilesLib.isLocalTrack(trackOrId);
    }
    if (!trackOrId) return false;
    if (typeof trackOrId === "string") return trackOrId.startsWith("local_file_");
    return trackOrId.source === "local" || String(trackOrId.history_item_id || "").startsWith("local_file_");
  }

  function formatBytes(bytes) {
    if (LocalFilesLib && LocalFilesLib.formatBytes) {
      return LocalFilesLib.formatBytes(bytes);
    }
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  async function resolveTrackAudioBuffer(track) {
    if (!track || !track.history_item_id) {
      throw new Error("トラック情報が不正です");
    }
    if (isLocalTrack(track)) {
      const localBuf = await getLocalAudio(track.history_item_id);
      if (!localBuf) {
        throw new Error("ローカル音声データが見つかりません（削除済みの可能性があります）");
      }
      return localBuf;
    }
    return fetchHistoryAudio(track.history_item_id);
  }

  async function fetchHistoryAudio(historyItemId) {
    const cached = await getCachedAudio(historyItemId);
    if (cached) return cached;

    if (!apiKey) throw new Error("APIキーが未設定です");
    const res = await fetch(`https://api.elevenlabs.io/v1/history/${encodeURIComponent(historyItemId)}/audio`, {
      method: "GET",
      headers: { "xi-api-key": apiKey },
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body?.detail?.message || `HTTP ${res.status}`);
    }
    const buf = await res.arrayBuffer();
    await putCachedAudio(historyItemId, buf);
    refreshCacheStats();
    return buf;
  }

  async function generateAndPlayTTS() {
    if (!requireApiKey()) return;
    const voiceId = voiceSelect.value;
    const text = ttsTextInput.value.trim();
    if (!voiceId) {
      showStatus("ボイスを選択してください", "error", 3000);
      return;
    }
    if (!text) {
      showStatus("読み上げるテキストを入力してください", "error", 3000);
      return;
    }

    // Unlock AudioContext immediately on tap so iOS Safari allows playback after async fetch!
    ensureAudioContext();
    setIosKeepAlive(true);

    generatePlayBtn.disabled = true;
    generatePlayBtn.textContent = "音声を生成中…";
    showStatus("ElevenLabs で音声を生成しています…", "info");

    const modelId = modelSelect.value || "eleven_v4";
    const isV4OrV3 = modelId.startsWith("eleven_v4") || modelId.startsWith("eleven_v3");
    const voiceSettings = isV4OrV3
      ? {
          stability: parseFloat(stabilitySlider.value),
          similarity_boost: parseFloat(similaritySlider.value),
        }
      : {
          stability: parseFloat(stabilitySlider.value),
          similarity_boost: parseFloat(similaritySlider.value),
          style: parseFloat(styleSlider.value),
          use_speaker_boost: true,
        };
    if (!isV4OrV3) {
      const speed = parseFloat(speedSlider.value);
      if (Number.isFinite(speed) && speed !== 1.0) {
        voiceSettings.speed = speed;
      }
    }

    try {
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
        {
          method: "POST",
          headers: {
            "xi-api-key": apiKey,
            "Content-Type": "application/json",
            Accept: "audio/mpeg",
          },
          body: JSON.stringify({
            text,
            model_id: modelId,
            voice_settings: voiceSettings,
          }),
        }
      );

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.detail?.message || `HTTP ${res.status}`);
      }

      const historyItemId = res.headers.get("history-item-id") || `local_${Date.now()}`;
      const audioBuf = await res.arrayBuffer();

      const voiceObj = voices.find((v) => v.voice_id === voiceId);
      const newTrack = {
        history_item_id: historyItemId,
        text,
        voice_id: voiceId,
        voice_name: voiceObj ? voiceObj.name : "ElevenLabs",
        date_unix: Math.floor(Date.now() / 1000),
        character_count: text.length,
      };

      await putCachedAudio(historyItemId, audioBuf);
      refreshCacheStats();

      // Prepend to in-memory history list
      historyItems = [newTrack, ...historyItems.filter((h) => h.history_item_id !== historyItemId)];
      rebuildHistoryVoiceFilter();
      renderHistoryList();

      showStatus("✓ 生成完了・バイノーラル再生を開始します", "ok", 2600);
      startQueue([newTrack], 0, audioBuf);
    } catch (err) {
      setIosKeepAlive(false);
      showStatus(`生成エラー: ${err.message || err}`, "error", 6000);
    } finally {
      generatePlayBtn.disabled = false;
      generatePlayBtn.textContent = "生成して再生";
    }
  }

  async function downloadTrackAudio(track) {
    try {
      showStatus("ダウンロード準備中…", "info");
      const buf = await fetchHistoryAudio(track.history_item_id);
      const blob = new Blob([buf], { type: "audio/mpeg" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeName = shortTitle(track.text, 24).replace(/[\\/:*?"<>|]/g, "_");
      a.download = `${safeName || track.history_item_id}.mp3`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showStatus("✓ ダウンロードを開始しました", "ok", 2200);
    } catch (err) {
      showStatus(`ダウンロード失敗: ${err.message || err}`, "error", 4000);
    }
  }

  // =========================================================================
  // UI Rendering (Voices, History, Playlists)
  // =========================================================================
  function renderVoiceSelect() {
    const savedPrefs = loadTtsPrefs();
    const prevSelected = voiceSelect.value || savedPrefs.voiceId || "";
    voiceSelect.innerHTML = "";

    if (voices.length === 0) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "設定からAPIキーを保存しボイスを同期してください";
      voiceSelect.appendChild(opt);
      return;
    }

    const custom = voices.filter((v) => v.category !== "premade");
    const premade = voices.filter((v) => v.category === "premade");

    const appendGroup = (label, list) => {
      if (list.length === 0) return;
      const grp = document.createElement("optgroup");
      grp.label = label;
      for (const v of list) {
        const opt = document.createElement("option");
        opt.value = v.voice_id;
        opt.textContent = v.name;
        grp.appendChild(opt);
      }
      voiceSelect.appendChild(grp);
    };

    appendGroup("マイボイス", custom);
    appendGroup("プリセットボイス", premade);

    if (prevSelected && voices.some((v) => v.voice_id === prevSelected)) {
      voiceSelect.value = prevSelected;
    } else if (voices.length > 0) {
      voiceSelect.value = voices[0].voice_id;
    }
  }

  function rebuildHistoryVoiceFilter() {
    const prev = historyVoiceFilter.value;
    const names = Array.from(new Set(historyItems.map((h) => h.voice_name).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, "ja")
    );
    historyVoiceFilter.innerHTML = '<option value="">全ボイス</option>';
    for (const n of names) {
      const opt = document.createElement("option");
      opt.value = n;
      opt.textContent = n;
      historyVoiceFilter.appendChild(opt);
    }
    if (prev && names.includes(prev)) {
      historyVoiceFilter.value = prev;
    }
  }

  function getFilteredHistory() {
    const q = (historySearchInput.value || "").trim().toLowerCase();
    const voiceFilter = historyVoiceFilter.value;
    return historyItems.filter((item) => {
      if (voiceFilter && item.voice_name !== voiceFilter) return false;
      if (q) {
        const hay = `${item.text} ${item.voice_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderHistoryList() {
    const filtered = getFilteredHistory();
    historyMeta.textContent =
      historyItems.length > 0
        ? `表示中: ${filtered.length} 件 / 取得済み: ${historyItems.length} 件`
        : "";

    historyList.innerHTML = "";
    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = historyLoadedOnce
        ? "該当する生成履歴がありません"
        : "「更新」を押して ElevenLabs の履歴を読み込んでください";
      historyList.appendChild(empty);
    } else {
      const activeId = player.queue[player.index]?.history_item_id || "";
      filtered.forEach((item, idx) => {
        const card = document.createElement("div");
        card.className = "track-card" + (item.history_item_id === activeId ? " playing" : "");
        card.dataset.id = item.history_item_id;

        const mainBtn = document.createElement("button");
        mainBtn.type = "button";
        mainBtn.className = "track-main";
        mainBtn.onclick = () => startQueue(filtered, idx);

        const textEl = document.createElement("div");
        textEl.className = "track-text";
        textEl.textContent = item.text || "(テキストなし)";

        const metaEl = document.createElement("div");
        metaEl.className = "track-meta";
        const voiceBadge = document.createElement("span");
        voiceBadge.className = "badge";
        voiceBadge.textContent = item.voice_name || "Voice";
        metaEl.appendChild(voiceBadge);

        if (cachedAudioIds.has(item.history_item_id)) {
          const cBadge = document.createElement("span");
          cBadge.className = "badge cached";
          cBadge.textContent = "キャッシュ済";
          metaEl.appendChild(cBadge);
        }

        const dateSpan = document.createElement("span");
        dateSpan.textContent = `${formatDateUnix(item.date_unix)} ・ ${item.character_count || item.text.length}字`;
        metaEl.appendChild(dateSpan);

        mainBtn.appendChild(textEl);
        mainBtn.appendChild(metaEl);

        const actions = document.createElement("div");
        actions.className = "track-actions";

        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "mini-action-btn";
        addBtn.textContent = "＋";
        addBtn.title = "プレイリストに追加";
        addBtn.onclick = () => openAddToPlaylistModal(item);

        const dlBtn = document.createElement("button");
        dlBtn.type = "button";
        dlBtn.className = "mini-action-btn";
        dlBtn.textContent = "↓";
        dlBtn.title = "MP3保存";
        dlBtn.onclick = () => downloadTrackAudio(item);

        actions.appendChild(addBtn);
        actions.appendChild(dlBtn);

        card.appendChild(mainBtn);
        card.appendChild(actions);
        historyList.appendChild(card);
      });
    }

    loadMoreHistoryBtn.classList.toggle("hidden", !historyHasMore);
  }

  function highlightPlayingTrackInLists() {
    const activeId = player.queue[player.index]?.history_item_id || "";
    document.querySelectorAll(".track-card").forEach((el) => {
      el.classList.toggle("playing", Boolean(activeId && el.dataset.id === activeId));
    });
  }

  // --- Local Audio Files ---
  function loadLocalTracks() {
    try {
      const raw = localStorage.getItem(KEY_LOCAL_TRACKS);
      const parsed = raw ? JSON.parse(raw) : [];
      localTracks =
        LocalFilesLib && LocalFilesLib.normalizeStoredLocalTracks
          ? LocalFilesLib.normalizeStoredLocalTracks(parsed)
          : Array.isArray(parsed)
            ? parsed
            : [];
    } catch (_) {
      localTracks = [];
    }
  }

  function saveLocalTracks() {
    try {
      localStorage.setItem(KEY_LOCAL_TRACKS, JSON.stringify(localTracks));
    } catch (_) {}
  }

  function getFilteredLocalTracks() {
    const q = (localSearchInput?.value || "").trim().toLowerCase();
    if (!q) return localTracks;
    return localTracks.filter((item) => {
      const hay = `${item.text} ${item.file_name || ""} ${item.format_label || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }

  async function importLocalFiles(fileList) {
    if (!fileList || fileList.length === 0) return;

    // Unlock AudioContext during file selection gesture where possible
    ensureAudioContext();

    const sorted =
      LocalFilesLib && LocalFilesLib.sortFilesNaturally
        ? LocalFilesLib.sortFilesNaturally(fileList)
        : Array.from(fileList);

    showStatus(`${sorted.length} 件のファイルを読み込み中…`, "info");

    const imported = [];
    let skipped = 0;
    let quotaError = false;

    for (let i = 0; i < sorted.length; i++) {
      const file = sorted[i];
      const supported =
        LocalFilesLib && LocalFilesLib.isSupportedAudioFile
          ? LocalFilesLib.isSupportedAudioFile(file)
          : Boolean(file && file.size > 0);
      if (!supported) {
        skipped += 1;
        continue;
      }

      try {
        const arrayBuf = await file.arrayBuffer();
        if (!arrayBuf || arrayBuf.byteLength === 0) {
          skipped += 1;
          continue;
        }
        const meta =
          LocalFilesLib && LocalFilesLib.createLocalTrackMeta
            ? LocalFilesLib.createLocalTrackMeta(file, { nowMs: Date.now() + i })
            : {
                history_item_id: `local_file_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
                source: "local",
                text: file.name || "ローカル音声",
                file_name: file.name || "",
                mime_type: file.type || "",
                format_label: "AUDIO",
                voice_id: "local",
                voice_name: "ローカル音声",
                bytes: arrayBuf.byteLength,
                date_unix: Math.floor(Date.now() / 1000),
              };
        meta.bytes = arrayBuf.byteLength;
        await putLocalAudio(meta.history_item_id, arrayBuf);
        imported.push(meta);
      } catch (err) {
        if (err && (err.name === "QuotaExceededError" || /quota/i.test(String(err.message || "")))) {
          quotaError = true;
          break;
        }
        skipped += 1;
      }
    }

    if (imported.length > 0) {
      localTracks = [...imported, ...localTracks];
      saveLocalTracks();
      await refreshCacheStats();
      renderLocalList();
    }

    if (quotaError) {
      showStatus(
        imported.length > 0
          ? `${imported.length} 件を読み込みましたが、端末の保存容量が不足して残りを保存できませんでした`
          : "端末の保存容量が不足しているため保存できませんでした",
        "error",
        6000
      );
    } else if (imported.length > 0) {
      const skipMsg = skipped > 0 ? `（${skipped}件は未対応形式のためスキップ）` : "";
      showStatus(`✓ ${imported.length} 件のローカル音声を読み込みました${skipMsg}`, "ok", 3200);
    } else {
      showStatus("読み込める音声ファイルがありませんでした（MP3 / M4A / WAV 等を選択してください）", "error", 4500);
    }
  }

  async function removeLocalTrack(trackId) {
    const target = localTracks.find((t) => t.history_item_id === trackId);
    if (!target) return;
    if (!confirm(`ローカル音声「${target.text}」を削除しますか？`)) return;
    await deleteLocalAudio(trackId);
    localTracks = localTracks.filter((t) => t.history_item_id !== trackId);
    saveLocalTracks();
    await refreshCacheStats();
    renderLocalList();
    showStatus("✓ ローカル音声を削除しました", "ok", 2200);
  }

  function renderLocalList() {
    if (!localList) return;
    const filtered = getFilteredLocalTracks();
    const totalBytes = localTracks.reduce((sum, t) => sum + (t.bytes || 0), 0);

    if (localMeta) {
      localMeta.textContent =
        localTracks.length > 0
          ? `表示中: ${filtered.length} 件 / 合計: ${localTracks.length} 件 (${formatBytes(totalBytes)})`
          : "";
    }

    localList.innerHTML = "";
    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent =
        localTracks.length === 0
          ? "ローカル音声はまだありません。上の「＋ ファイルから読み込む」から iPhone の「ファイル」内の MP3 / M4A / WAV 等を選択できます。"
          : "検索条件に一致するローカル音声がありません";
      localList.appendChild(empty);
      return;
    }

    const activeId = player.queue[player.index]?.history_item_id || "";
    filtered.forEach((item, idx) => {
      const card = document.createElement("div");
      card.className = "track-card" + (item.history_item_id === activeId ? " playing" : "");
      card.dataset.id = item.history_item_id;

      const mainBtn = document.createElement("button");
      mainBtn.type = "button";
      mainBtn.className = "track-main";
      mainBtn.onclick = () => startQueue(filtered, idx);

      const textEl = document.createElement("div");
      textEl.className = "track-text";
      textEl.textContent = item.text || item.file_name || "(無題のローカル音声)";

      const metaEl = document.createElement("div");
      metaEl.className = "track-meta";

      const localBadge = document.createElement("span");
      localBadge.className = "badge local";
      localBadge.textContent = item.format_label || "LOCAL";
      metaEl.appendChild(localBadge);

      const infoSpan = document.createElement("span");
      const parts = [];
      if (item.bytes) parts.push(formatBytes(item.bytes));
      if (item.date_unix) parts.push(formatDateUnix(item.date_unix));
      infoSpan.textContent = parts.join(" ・ ");
      metaEl.appendChild(infoSpan);

      mainBtn.appendChild(textEl);
      mainBtn.appendChild(metaEl);

      const actions = document.createElement("div");
      actions.className = "track-actions";

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "mini-action-btn";
      addBtn.textContent = "＋";
      addBtn.title = "プレイリストに追加";
      addBtn.onclick = () => openAddToPlaylistModal(item);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "mini-action-btn danger";
      delBtn.textContent = "✕";
      delBtn.title = "削除";
      delBtn.onclick = () => removeLocalTrack(item.history_item_id);

      actions.appendChild(addBtn);
      actions.appendChild(delBtn);

      card.appendChild(mainBtn);
      card.appendChild(actions);
      localList.appendChild(card);
    });
  }

  // --- Playlists ---
  function loadPlaylists() {
    try {
      const raw = localStorage.getItem(KEY_PLAYLISTS);
      const parsed = raw ? JSON.parse(raw) : [];
      playlists = Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      playlists = [];
    }
  }

  function savePlaylists() {
    try {
      localStorage.setItem(KEY_PLAYLISTS, JSON.stringify(playlists));
    } catch (_) {}
  }

  function createPlaylist(name) {
    const clean = String(name || "").trim();
    if (!clean) return null;
    const pl = {
      id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      items: [],
    };
    playlists.unshift(pl);
    expandedPlaylistId = pl.id;
    savePlaylists();
    renderPlaylists();
    return pl;
  }

  function addTrackToPlaylist(playlistId, track) {
    const pl = playlists.find((p) => p.id === playlistId);
    if (!pl || !track) return false;
    pl.items.push({
      history_item_id: track.history_item_id,
      source: isLocalTrack(track) ? "local" : "elevenlabs",
      text: track.text || "",
      voice_name: track.voice_name || "",
      voice_id: track.voice_id || "",
      date_unix: track.date_unix || 0,
      file_name: track.file_name || "",
      format_label: track.format_label || "",
      bytes: track.bytes || 0,
    });
    savePlaylists();
    renderPlaylists();
    return true;
  }

  function renderPlaylists() {
    playlistContainer.innerHTML = "";
    if (playlists.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "プレイリストがまだありません。上の入力欄から作成するか、履歴の「＋」ボタンから追加できます。";
      playlistContainer.appendChild(empty);
      return;
    }

    const activeId = player.queue[player.index]?.history_item_id || "";

    playlists.forEach((pl) => {
      const card = document.createElement("div");
      card.className = "playlist-card";

      const header = document.createElement("div");
      header.className = "playlist-header";

      const titleBtn = document.createElement("button");
      titleBtn.type = "button";
      titleBtn.className = "playlist-title-btn";
      titleBtn.onclick = () => {
        expandedPlaylistId = expandedPlaylistId === pl.id ? null : pl.id;
        renderPlaylists();
      };

      const nameEl = document.createElement("div");
      nameEl.className = "playlist-name";
      nameEl.textContent = `${expandedPlaylistId === pl.id ? "▾" : "▸"} ${pl.name}`;

      const subEl = document.createElement("div");
      subEl.className = "playlist-sub";
      subEl.textContent = `${pl.items.length} トラック`;

      titleBtn.appendChild(nameEl);
      titleBtn.appendChild(subEl);

      const headerActions = document.createElement("div");
      headerActions.className = "track-actions";

      const playAllBtn = document.createElement("button");
      playAllBtn.type = "button";
      playAllBtn.className = "btn-primary btn-sm";
      playAllBtn.textContent = "▶ 再生";
      playAllBtn.disabled = pl.items.length === 0;
      playAllBtn.onclick = () => startQueue(pl.items, 0);

      const delPlBtn = document.createElement("button");
      delPlBtn.type = "button";
      delPlBtn.className = "mini-action-btn danger";
      delPlBtn.textContent = "✕";
      delPlBtn.title = "プレイリスト削除";
      delPlBtn.onclick = () => {
        if (!confirm(`プレイリスト「${pl.name}」を削除しますか？`)) return;
        playlists = playlists.filter((p) => p.id !== pl.id);
        if (expandedPlaylistId === pl.id) expandedPlaylistId = null;
        savePlaylists();
        renderPlaylists();
      };

      headerActions.appendChild(playAllBtn);
      headerActions.appendChild(delPlBtn);

      header.appendChild(titleBtn);
      header.appendChild(headerActions);
      card.appendChild(header);

      if (expandedPlaylistId === pl.id) {
        const body = document.createElement("div");
        body.className = "playlist-body";

        if (pl.items.length === 0) {
          const empty = document.createElement("div");
          empty.className = "muted-meta";
          empty.style.padding = "8px 4px";
          empty.textContent = "履歴・ローカルタブの「＋」ボタンから音声を追加してください。";
          body.appendChild(empty);
        } else {
          pl.items.forEach((item, idx) => {
            const row = document.createElement("div");
            row.className = "track-card" + (item.history_item_id === activeId ? " playing" : "");
            row.dataset.id = item.history_item_id;

            const mainBtn = document.createElement("button");
            mainBtn.type = "button";
            mainBtn.className = "track-main";
            mainBtn.onclick = () => startQueue(pl.items, idx);

            const tEl = document.createElement("div");
            tEl.className = "track-text";
            tEl.textContent = `${idx + 1}. ${item.text || "(テキストなし)"}`;

            const mEl = document.createElement("div");
            mEl.className = "track-meta";
            if (isLocalTrack(item)) {
              const lBadge = document.createElement("span");
              lBadge.className = "badge local";
              lBadge.textContent = item.format_label || "ローカル";
              mEl.appendChild(lBadge);
            }
            const mText = document.createElement("span");
            mText.textContent = isLocalTrack(item)
              ? `${item.bytes ? formatBytes(item.bytes) : "ローカル音声"}${item.date_unix ? " ・ " + formatDateUnix(item.date_unix) : ""}`
              : `${item.voice_name || "Voice"} ${item.date_unix ? "・" + formatDateUnix(item.date_unix) : ""}`;
            mEl.appendChild(mText);

            mainBtn.appendChild(tEl);
            mainBtn.appendChild(mEl);

            const acts = document.createElement("div");
            acts.className = "track-actions";

            const upBtn = document.createElement("button");
            upBtn.type = "button";
            upBtn.className = "mini-action-btn";
            upBtn.textContent = "↑";
            upBtn.disabled = idx === 0;
            upBtn.onclick = () => {
              if (idx === 0) return;
              [pl.items[idx - 1], pl.items[idx]] = [pl.items[idx], pl.items[idx - 1]];
              savePlaylists();
              renderPlaylists();
            };

            const downBtn = document.createElement("button");
            downBtn.type = "button";
            downBtn.className = "mini-action-btn";
            downBtn.textContent = "↓";
            downBtn.disabled = idx === pl.items.length - 1;
            downBtn.onclick = () => {
              if (idx >= pl.items.length - 1) return;
              [pl.items[idx + 1], pl.items[idx]] = [pl.items[idx], pl.items[idx + 1]];
              savePlaylists();
              renderPlaylists();
            };

            const remBtn = document.createElement("button");
            remBtn.type = "button";
            remBtn.className = "mini-action-btn danger";
            remBtn.textContent = "−";
            remBtn.title = "リストから除外";
            remBtn.onclick = () => {
              pl.items.splice(idx, 1);
              savePlaylists();
              renderPlaylists();
            };

            acts.appendChild(upBtn);
            acts.appendChild(downBtn);
            acts.appendChild(remBtn);

            row.appendChild(mainBtn);
            row.appendChild(acts);
            body.appendChild(row);
          });
        }
        card.appendChild(body);
      }

      playlistContainer.appendChild(card);
    });
  }

  // --- Modals ---
  function openSettingsModal() {
    apiKeyInput.value = apiKey;
    refreshCacheStats();
    settingsModal.classList.remove("hidden");
  }

  function closeSettingsModal() {
    settingsModal.classList.add("hidden");
  }

  function openAddToPlaylistModal(track) {
    pendingAddTrack = track;
    addPlTrackPreview.textContent = `${track.voice_name || ""}: ${shortTitle(track.text, 70)}`;
    addPlList.innerHTML = "";
    quickNewPlInput.value = "";

    if (playlists.length === 0) {
      const p = document.createElement("div");
      p.className = "muted-meta";
      p.textContent = "下の入力欄から新しいプレイリストを作成して追加できます。";
      addPlList.appendChild(p);
    } else {
      playlists.forEach((pl) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "add-pl-item";
        btn.innerHTML = `<span>${escapeHtml(pl.name)}</span><span class="muted-meta">${pl.items.length} 件</span>`;
        btn.onclick = () => {
          addTrackToPlaylist(pl.id, pendingAddTrack);
          closeAddToPlaylistModal();
          showStatus(`✓ 「${pl.name}」に追加しました`, "ok", 2200);
        };
        addPlList.appendChild(btn);
      });
    }

    addToPlaylistModal.classList.remove("hidden");
  }

  function closeAddToPlaylistModal() {
    pendingAddTrack = null;
    addToPlaylistModal.classList.add("hidden");
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // --- TTS Prefs Persistence ---
  function loadTtsPrefs() {
    try {
      const raw = localStorage.getItem(KEY_TTS_PREFS);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveTtsPrefs() {
    try {
      localStorage.setItem(
        KEY_TTS_PREFS,
        JSON.stringify({
          voiceId: voiceSelect.value,
          modelId: modelSelect.value,
          stability: stabilitySlider.value,
          similarity: similaritySlider.value,
          style: styleSlider.value,
          speed: speedSlider.value,
        })
      );
    } catch (_) {}
  }

  function applyTtsPrefsToUi() {
    const p = loadTtsPrefs();
    if (p.modelId) modelSelect.value = p.modelId;
    if (p.stability != null) stabilitySlider.value = p.stability;
    if (p.similarity != null) similaritySlider.value = p.similarity;
    if (p.style != null) styleSlider.value = p.style;
    if (p.speed != null) speedSlider.value = p.speed;
    stabilityVal.textContent = Number(stabilitySlider.value).toFixed(2);
    similarityVal.textContent = Number(similaritySlider.value).toFixed(2);
    styleVal.textContent = Number(styleSlider.value).toFixed(2);
    speedVal.textContent = `${Number(speedSlider.value).toFixed(2)}x`;
  }

  // --- Event Bindings ---
  navBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      navBtns.forEach((b) => b.classList.toggle("active", b === btn));
      tabPanels.forEach((p) => p.classList.toggle("active", p.id === target));
      if (target === "tabHistory" && !historyLoadedOnce && apiKey) {
        fetchHistory(false);
      }
    });
  });

  // Top bar & Settings
  zeroQuickBadge.addEventListener("click", () => {
    const next = !isZeroDistanceActive();
    spatial.zeroDistanceForce = next;
    if (!next && spatial.mode === "zero-drift") {
      spatial.mode = "left";
      spatial.targetX = MODE_ANCHORS.left.x;
      spatial.targetZ = MODE_ANCHORS.left.z;
    }
    saveBinauralPrefs();
    syncSpatialUi();
    applySpatialToAudio(false);
  });

  openSettingsBtn.addEventListener("click", openSettingsModal);
  closeSettingsBtn.addEventListener("click", closeSettingsModal);
  settingsModal.addEventListener("click", (e) => {
    if (e.target === settingsModal) closeSettingsModal();
  });

  saveApiKeyBtn.addEventListener("click", async () => {
    apiKey = apiKeyInput.value.trim();
    localStorage.setItem(KEY_API, apiKey);
    closeSettingsModal();
    if (apiKey) {
      await syncVoices(false);
      await fetchHistory(false);
    }
  });

  clearCacheBtn.addEventListener("click", async () => {
    await clearAudioCache();
    showStatus("✓ 音声キャッシュをクリアしました", "ok", 2200);
  });

  if (clearLocalAudioBtn) {
    clearLocalAudioBtn.addEventListener("click", async () => {
      if (localTracks.length === 0) {
        showStatus("削除するローカル音声はありません", "info", 2000);
        return;
      }
      if (!confirm(`保存されているローカル音声（${localTracks.length}件）をすべて削除しますか？`)) {
        return;
      }
      await clearAllLocalAudio();
      showStatus("✓ ローカル音声をすべて削除しました", "ok", 2400);
    });
  }

  // Local Files Tab
  if (localFileInput) {
    localFileInput.addEventListener("change", async (e) => {
      const files = e.target.files;
      if (files && files.length > 0) {
        await importLocalFiles(files);
      }
      localFileInput.value = "";
    });
  }

  if (localSearchInput) {
    localSearchInput.addEventListener("input", renderLocalList);
  }

  if (playAllLocalBtn) {
    playAllLocalBtn.addEventListener("click", () => {
      const filtered = getFilteredLocalTracks();
      if (filtered.length === 0) {
        showStatus("再生できるローカル音声がありません", "error", 2500);
        return;
      }
      startQueue(filtered, 0);
    });
  }

  // Generate Tab
  ttsTextInput.addEventListener("input", () => {
    charCountLabel.textContent = `${ttsTextInput.value.length} 文字`;
  });

  clearTextBtn.addEventListener("click", () => {
    ttsTextInput.value = "";
    charCountLabel.textContent = "0 文字";
    ttsTextInput.focus();
  });

  syncVoicesInlineBtn.addEventListener("click", () => {
    if (!requireApiKey()) return;
    syncVoices(false);
  });

  generatePlayBtn.addEventListener("click", generateAndPlayTTS);

  [voiceSelect, modelSelect].forEach((el) => el.addEventListener("change", saveTtsPrefs));
  stabilitySlider.addEventListener("input", () => {
    stabilityVal.textContent = Number(stabilitySlider.value).toFixed(2);
    saveTtsPrefs();
  });
  similaritySlider.addEventListener("input", () => {
    similarityVal.textContent = Number(similaritySlider.value).toFixed(2);
    saveTtsPrefs();
  });
  styleSlider.addEventListener("input", () => {
    styleVal.textContent = Number(styleSlider.value).toFixed(2);
    saveTtsPrefs();
  });
  speedSlider.addEventListener("input", () => {
    speedVal.textContent = `${Number(speedSlider.value).toFixed(2)}x`;
    saveTtsPrefs();
  });

  // History Tab
  refreshHistoryBtn.addEventListener("click", () => fetchHistory(false));
  loadMoreHistoryBtn.addEventListener("click", () => fetchHistory(true));
  historySearchInput.addEventListener("input", renderHistoryList);
  historyVoiceFilter.addEventListener("change", renderHistoryList);

  playAllHistoryBtn.addEventListener("click", () => {
    const filtered = getFilteredHistory();
    if (filtered.length === 0) {
      showStatus("再生できる履歴がありません", "error", 2500);
      return;
    }
    startQueue(filtered, 0);
  });

  // Playlist Tab & Modal
  createPlaylistBtn.addEventListener("click", () => {
    const name = newPlaylistNameInput.value.trim();
    if (!name) return;
    createPlaylist(name);
    newPlaylistNameInput.value = "";
    showStatus(`✓ プレイリスト「${name}」を作成しました`, "ok", 2200);
  });

  closeAddPlBtn.addEventListener("click", closeAddToPlaylistModal);
  addToPlaylistModal.addEventListener("click", (e) => {
    if (e.target === addToPlaylistModal) closeAddToPlaylistModal();
  });

  quickCreateAddPlBtn.addEventListener("click", () => {
    const name = quickNewPlInput.value.trim();
    if (!name || !pendingAddTrack) return;
    const pl = createPlaylist(name);
    if (pl) {
      addTrackToPlaylist(pl.id, pendingAddTrack);
      closeAddToPlaylistModal();
      showStatus(`✓ 「${pl.name}」を作成して追加しました`, "ok", 2200);
    }
  });

  // Player Controls
  playPauseBtn.addEventListener("click", togglePlayPause);
  nextTrackBtn.addEventListener("click", playNextTrack);
  prevTrackBtn.addEventListener("click", playPrevTrack);

  repeatModeBtn.addEventListener("click", () => {
    const order = ["off", "all", "one"];
    player.repeatMode = order[(order.indexOf(player.repeatMode) + 1) % order.length];
    updatePlayerUi();
  });

  seekSlider.addEventListener("pointerdown", () => {
    player.isSeeking = true;
  });
  seekSlider.addEventListener("input", () => {
    currentTimeLabel.textContent = formatTime(parseFloat(seekSlider.value));
  });
  seekSlider.addEventListener("change", () => {
    const targetSec = parseFloat(seekSlider.value);
    player.isSeeking = false;
    if (!player.buffer) return;
    if (player.isPlaying) {
      startBufferAt(targetSec);
    } else {
      player.pauseOffsetSec = targetSec;
      updatePlayerUi();
    }
  });

  // Spatial Drawer Controls
  toggleSpatialBtn.addEventListener("click", () => {
    const opening = spatialDrawer.classList.contains("hidden");
    spatialDrawer.classList.toggle("hidden", !opening);
    toggleSpatialBtn.classList.toggle("active", opening);
    toggleSpatialBtn.setAttribute("aria-expanded", String(opening));
    if (opening) updateSpatialOrbUi();
  });

  modeChips.forEach((chip) => {
    chip.addEventListener("click", () => setSpatialMode(chip.dataset.mode));
  });

  zeroDistanceToggle.addEventListener("change", () => {
    spatial.zeroDistanceForce = zeroDistanceToggle.checked;
    if (!spatial.zeroDistanceForce && spatial.mode === "zero-drift") {
      spatial.mode = "left";
      spatial.targetX = MODE_ANCHORS.left.x;
      spatial.targetZ = MODE_ANCHORS.left.z;
    }
    saveBinauralPrefs();
    syncSpatialUi();
    applySpatialToAudio(false);
  });

  binauralDepthSlider.addEventListener("input", () => {
    spatial.binauralDepth = parseFloat(binauralDepthSlider.value);
    saveBinauralPrefs();
    syncSpatialUi();
    applySpatialToAudio(false);
  });

  proximitySlider.addEventListener("input", () => {
    spatial.proximityAmount = parseFloat(proximitySlider.value);
    saveBinauralPrefs();
    syncSpatialUi();
    applySpatialToAudio(false);
  });

  reverbSlider.addEventListener("input", () => {
    spatial.reverbAmount = parseFloat(reverbSlider.value);
    saveBinauralPrefs();
    syncSpatialUi();
    applySpatialToAudio(false);
  });

  volumeSlider.addEventListener("input", () => {
    spatial.masterVolume = parseFloat(volumeSlider.value);
    saveBinauralPrefs();
    syncSpatialUi();
    applySpatialToAudio(false);
  });

  // 2D Spatial Pad Pointer Drag
  function updatePadFromPointer(e) {
    const rect = spatialPad.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const nz = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    const mag = Math.hypot(nx, nz);
    const scale = mag > 1 ? 1 / mag : 1;
    spatial.mode = "custom";
    spatial.targetX = nx * scale * 0.92;
    spatial.targetZ = nz * scale * 0.92;
    spatial.x = spatial.targetX;
    spatial.z = spatial.targetZ;
    syncSpatialUi();
    applySpatialToAudio(false);
  }

  spatialPad.addEventListener("pointerdown", (e) => {
    spatial.isDragging = true;
    spatialPad.setPointerCapture(e.pointerId);
    updatePadFromPointer(e);
  });
  spatialPad.addEventListener("pointermove", (e) => {
    if (!spatial.isDragging) return;
    updatePadFromPointer(e);
  });
  const endPadDrag = () => {
    if (!spatial.isDragging) return;
    spatial.isDragging = false;
    saveBinauralPrefs();
  };
  spatialPad.addEventListener("pointerup", endPadDrag);
  spatialPad.addEventListener("pointercancel", endPadDrag);

  // =========================================================================
  // Initialization
  // =========================================================================
  async function init() {
    apiKey = localStorage.getItem(KEY_API) || localStorage.getItem(KEY_API_FALLBACK) || "";
    loadBinauralPrefs();
    loadLocalTracks();
    loadPlaylists();
    applyTtsPrefsToUi();
    syncSpatialUi();
    setupMediaSessionHandlers();

    try {
      const cachedVoicesRaw = localStorage.getItem(KEY_VOICES) || localStorage.getItem(KEY_VOICES_FALLBACK);
      if (cachedVoicesRaw) {
        const parsed = JSON.parse(cachedVoicesRaw);
        if (Array.isArray(parsed)) voices = parsed;
      }
    } catch (_) {}

    renderVoiceSelect();
    renderLocalList();
    renderPlaylists();
    await refreshCacheStats();
    renderHistoryList();
    updatePlayerUi();

    if (apiKey && voices.length === 0) {
      syncVoices(true);
    }

    requestAnimationFrame(tickLoop);
  }

  init();
})();
