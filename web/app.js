/**
 * Binaural Sleep Agent — Near-Field ASMR Pseudo-Binaural Engine for ElevenLabs Agents.
 *
 * Features:
 * 1. Voice switching (default / toru_v3 / akari_v2) via ElevenLabs conversation_config_override.tts.voice_id
 * 2. Procedural Binaural ASMR Mouth Sound Synthesizer (6 varied sounds: lip smack, tongue click,
 *    soft flutter mouth sounds, warm exhale sigh, airy whisper breath, soft swallow) routed through
 *    the same real-time near-field dual-ear binaural DSP during quiet pauses.
 * 3. Near-Field Dual-Ear Binaural DSP (ILD up to -24dB + far-ear head-shadow LP + ITD DelayNode + Proximity EQ)
 * 4. iOS Bluetooth A2DP Stereo-Safe Mode using navigator.audioSession.type = "playback"
 */

(() => {
  "use strict";

  // DOM Elements
  const canvas = document.getElementById("spatialCanvas");
  const ctx2d = canvas.getContext("2d");
  const statusDot = document.getElementById("statusDot");
  const statusText = document.getElementById("statusText");
  const timerBadge = document.getElementById("timerBadge");
  const errorBanner = document.getElementById("errorBanner");
  const posLabel = document.getElementById("posLabel");
  const distLabel = document.getElementById("distLabel");
  const callBtn = document.getElementById("callBtn");
  const talkBtn = document.getElementById("talkBtn");
  const stereoSafeToggle = document.getElementById("stereoSafeToggle");
  const autoStreamToggle = document.getElementById("autoStreamToggle");
  const asmrToggle = document.getElementById("asmrToggle");
  const asmrPreviewBtn = document.getElementById("asmrPreviewBtn");
  const asmrLastLabel = document.getElementById("asmrLastLabel");
  const asmrFreqSelect = document.getElementById("asmrFreqSelect");
  const asmrVolSlider = document.getElementById("asmrVolSlider");
  const asmrVolVal = document.getElementById("asmrVolVal");
  const testAudioBtn = document.getElementById("testAudioBtn");
  const toggleCaptionBtn = document.getElementById("toggleCaptionBtn");
  const textChatForm = document.getElementById("textChatForm");
  const textChatInput = document.getElementById("textChatInput");
  const captionBox = document.getElementById("captionBox");
  const dimBtn = document.getElementById("dimBtn");
  const lockBtn = document.getElementById("lockBtn");
  const lockOverlay = document.getElementById("lockOverlay");
  const lockForm = document.getElementById("lockForm");
  const passcodeInput = document.getElementById("passcodeInput");
  const rememberDeviceCheck = document.getElementById("rememberDeviceCheck");
  const lockError = document.getElementById("lockError");
  const unlockBtn = document.getElementById("unlockBtn");
  const agentIdInput = document.getElementById("agentIdInput");
  const toruVoiceInput = document.getElementById("toruVoiceInput");
  const akariVoiceInput = document.getElementById("akariVoiceInput");
  const voiceActiveLabel = document.getElementById("voiceActiveLabel");
  const voiceButtons = Array.from(document.querySelectorAll(".voice-pill"));
  const sleepTimerSelect = document.getElementById("sleepTimerSelect");
  const binauralSlider = document.getElementById("binauralSlider");
  const binauralVal = document.getElementById("binauralVal");
  const proximitySlider = document.getElementById("proximitySlider");
  const proximityVal = document.getElementById("proximityVal");
  const reverbSlider = document.getElementById("reverbSlider");
  const reverbVal = document.getElementById("reverbVal");
  const volumeSlider = document.getElementById("volumeSlider");
  const volumeVal = document.getElementById("volumeVal");
  const presetButtons = Array.from(document.querySelectorAll(".pill"));

  // Spatial & app state
  const state = {
    x: -0.28,
    z: -0.02,
    targetX: -0.28,
    targetZ: -0.02,
    mode: "left",
    perTurnSide: -1,
    driftPhase: 0,
    isDragging: false,
    connected: false,
    connecting: false,
    stereoSafeMode: true,
    micActive: false,
    showCaptions: true,
    testRunning: false,
    voicePreset: "default", // default | toru_v3 | akari_v2
    autoStreamEnabled: true,
    asmrEnabled: true,
    asmrVolume: 0.55,
    asmrFreq: "mid", // low | mid | high
    binauralDepth: 0.90,
    proximityAmount: 0.80,
    reverbAmount: 0.12,
    masterVolume: 0.90,
  };

  // Web Audio Dual-Ear Binaural Graph nodes
  let audioCtx = null;
  let inputBus = null;
  let lowShelf = null;
  let highShelf = null;
  let delayL = null;
  let delayR = null;
  let shadowL = null;
  let shadowR = null;
  let gainL = null;
  let gainR = null;
  let merger = null;
  let dryGain = null;
  let reverbSend = null;
  let convolver = null;
  let compressor = null;
  let masterGain = null;
  let analyser = null;
  let analyserBins = null;

  // WebSocket, Mic & Timers
  let ws = null;
  let micStream = null;
  let micSource = null;
  let micProcessor = null;
  let silentKeepaliveTimer = null;
  let asmrTimer = null;
  let autoStreamTimer = null;
  let lastAutoPromptIdx = -1;
  let lastAsmrKind = "";
  let outputSampleRate = 16000;
  let inputSampleRate = 16000;
  let nextPlayTime = 0;
  let activeSources = [];
  let testNodes = [];
  let wakeLock = null;
  let sleepInterval = null;
  let sleepEndEpoch = 0;

  // --- AES-256-GCM Encrypted Config & Passcode Lock ---
  // Plaintext Agent/Voice IDs are never stored in the public repository;
  // they are decrypted client-side via Web Crypto (PBKDF2-SHA256 + AES-256-GCM).
  const ENCRYPTED_CONFIG = {
    iterations: 250000,
    salt: "WOlyiGCkpgfk9H7MdULqRw==",
    iv: "n78GcH5Xcnq/f1O/",
    data: "wRqeL4a/tsYc+doEH9KzVb27ob6y0uIRbCTj2DTYpEuQjBkUcK4N/sZPVXCFh4U2kn433+nsQ9uwrhjHUNV1ngs/g4vcXoxQpmG2gm8z6lsQ8hd0cwY31gJNQOjbgXnYl7SORXcY4wxp3rVlFmqHMgNbADmkjYRw04ho096wzEtzxzd1jffUKPAA",
  };
  const UNLOCK_STORAGE_KEY = "binaural_unlocked_cfg_v1";
  const urlParams = new URLSearchParams(window.location.search);

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function decryptConfig(passcode) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error("HTTPS 環境（Web Crypto API）で開いてください。");
    }
    const enc = new TextEncoder();
    const baseKey = await window.crypto.subtle.importKey(
      "raw",
      enc.encode(passcode),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    const aesKey = await window.crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: b64ToBytes(ENCRYPTED_CONFIG.salt),
        iterations: ENCRYPTED_CONFIG.iterations,
        hash: "SHA-256",
      },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64ToBytes(ENCRYPTED_CONFIG.iv) },
      aesKey,
      b64ToBytes(ENCRYPTED_CONFIG.data)
    );
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }

  function applyDecryptedIds(cfg) {
    const fromUrlAgent = (urlParams.get("agent_id") || "").trim();
    const fromUrlToru = (urlParams.get("toru_voice") || "").trim();
    const fromUrlAkari = (urlParams.get("akari_voice") || "").trim();

    agentIdInput.value = fromUrlAgent || localStorage.getItem("binaural_agent_id") || cfg.agent_id || "";
    toruVoiceInput.value = fromUrlToru || localStorage.getItem("binaural_toru_voice_id") || cfg.toru_voice || "";
    akariVoiceInput.value = fromUrlAkari || localStorage.getItem("binaural_akari_voice_id") || cfg.akari_voice || "";
    updateVoiceUi();
  }

  function unlockWithConfig(cfg, remember) {
    applyDecryptedIds(cfg);
    if (remember) {
      localStorage.setItem(UNLOCK_STORAGE_KEY, JSON.stringify(cfg));
    }
    lockOverlay.classList.add("hidden");
    passcodeInput.value = "";
    lockError.textContent = "";
  }

  function lockApp() {
    disconnectCall();
    stopBinauralTest();
    localStorage.removeItem(UNLOCK_STORAGE_KEY);
    localStorage.removeItem("binaural_agent_id");
    localStorage.removeItem("binaural_toru_voice_id");
    localStorage.removeItem("binaural_akari_voice_id");
    agentIdInput.value = "";
    toruVoiceInput.value = "";
    akariVoiceInput.value = "";
    updateVoiceUi();
    lockOverlay.classList.remove("hidden");
    passcodeInput.focus();
  }

  agentIdInput.addEventListener("change", () => localStorage.setItem("binaural_agent_id", agentIdInput.value.trim()));
  toruVoiceInput.addEventListener("change", () => localStorage.setItem("binaural_toru_voice_id", toruVoiceInput.value.trim()));
  akariVoiceInput.addEventListener("change", () => localStorage.setItem("binaural_akari_voice_id", akariVoiceInput.value.trim()));

  // Auto-unlock if this device previously unlocked
  try {
    const savedRaw = localStorage.getItem(UNLOCK_STORAGE_KEY);
    if (savedRaw) {
      const savedCfg = JSON.parse(savedRaw);
      if (savedCfg && savedCfg.agent_id) {
        unlockWithConfig(savedCfg, false);
      }
    }
  } catch (_) {
    localStorage.removeItem(UNLOCK_STORAGE_KEY);
  }

  lockForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = passcodeInput.value.trim();
    if (!code) return;
    unlockBtn.disabled = true;
    unlockBtn.textContent = "確認中…";
    lockError.textContent = "";
    try {
      const cfg = await decryptConfig(code);
      unlockWithConfig(cfg, rememberDeviceCheck.checked);
    } catch (_) {
      lockError.textContent = "パスコードが違います";
      passcodeInput.select();
    } finally {
      unlockBtn.disabled = false;
      unlockBtn.textContent = "ロック解除";
    }
  });

  lockBtn.addEventListener("click", lockApp);

  const initialVoicePreset = urlParams.get("voice") || localStorage.getItem("binaural_voice_preset") || "default";
  if (["default", "toru_v3", "akari_v2"].includes(initialVoicePreset)) {
    state.voicePreset = initialVoicePreset;
  }

  function showError(msg) {
    if (!msg) {
      errorBanner.textContent = "";
      errorBanner.classList.remove("show");
      return;
    }
    errorBanner.textContent = msg;
    errorBanner.classList.add("show");
  }

  function setStatus(kind, text) {
    statusDot.className = "dot" + (kind ? ` ${kind}` : "");
    statusText.textContent = text;
  }

  function getSelectedVoiceId() {
    if (state.voicePreset === "toru_v3") return toruVoiceInput.value.trim();
    if (state.voicePreset === "akari_v2") return akariVoiceInput.value.trim();
    return "";
  }

  function updateVoiceUi() {
    voiceButtons.forEach((b) => b.classList.toggle("active", b.dataset.voice === state.voicePreset));
    if (state.voicePreset === "default") {
      voiceActiveLabel.textContent = "Agent標準";
    } else {
      const vid = getSelectedVoiceId();
      voiceActiveLabel.textContent = vid ? `${state.voicePreset} 設定済` : `${state.voicePreset} (ID未入力)`;
    }
  }

  function updateTalkButtonUi() {
    if (!state.connected) {
      talkBtn.textContent = state.stereoSafeMode ? "話す (待機)" : "常時マイク";
      talkBtn.classList.remove("talking", "muted");
      return;
    }
    if (state.micActive) {
      talkBtn.textContent = state.stereoSafeMode ? "話し中 (タップで終了)" : "マイク ON";
      talkBtn.classList.add("talking");
      talkBtn.classList.remove("muted");
    } else {
      talkBtn.textContent = state.stereoSafeMode ? "話す (タップでON)" : "ミュート中";
      talkBtn.classList.remove("talking");
      talkBtn.classList.add("muted");
    }
  }

  function appendCaption(role, text) {
    if (!text) return;
    if (captionBox.children.length === 1 && !captionBox.children[0].className) {
      captionBox.innerHTML = "";
    }
    const div = document.createElement("div");
    div.className = role === "agent" ? "agent-msg" : "user-msg";
    div.textContent = (role === "agent" ? "🌙 " : "あなた: ") + text;
    captionBox.appendChild(div);
    while (captionBox.children.length > 24) {
      captionBox.removeChild(captionBox.firstChild);
    }
    captionBox.scrollTop = captionBox.scrollHeight;
  }

  // --- Near-Field Dual-Ear Binaural Engine ---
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
    if (!state.micActive) {
      setIosAudioSession("playback");
    }
    if (audioCtx) {
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      return audioCtx;
    }

    const AudioContextCls = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextCls();

    inputBus = audioCtx.createGain();
    inputBus.gain.value = 1.0;

    lowShelf = audioCtx.createBiquadFilter();
    lowShelf.type = "lowshelf";
    lowShelf.frequency.value = 160;
    lowShelf.gain.value = 2.5;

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

    gainL = audioCtx.createGain();
    gainR = audioCtx.createGain();

    merger = audioCtx.createChannelMerger(2);

    dryGain = audioCtx.createGain();
    dryGain.gain.value = 1.0;

    reverbSend = audioCtx.createGain();
    reverbSend.gain.value = state.reverbAmount;

    convolver = audioCtx.createConvolver();
    convolver.buffer = createBedroomImpulse(audioCtx);

    compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -9;
    compressor.knee.value = 16;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.14;

    masterGain = audioCtx.createGain();
    masterGain.gain.value = state.masterVolume;

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyserBins = new Uint8Array(analyser.frequencyBinCount);

    inputBus.connect(lowShelf);
    lowShelf.connect(highShelf);

    highShelf.connect(delayL);
    delayL.connect(shadowL);
    shadowL.connect(gainL);
    gainL.connect(merger, 0, 0);

    highShelf.connect(delayR);
    delayR.connect(shadowR);
    shadowR.connect(gainR);
    gainR.connect(merger, 0, 1);

    merger.connect(dryGain);
    merger.connect(reverbSend);
    reverbSend.connect(convolver);

    dryGain.connect(compressor);
    convolver.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(audioCtx.destination);

    applySpatialToAudio(true);
    return audioCtx;
  }

  function applySpatialToAudio(immediate = false) {
    if (!audioCtx || !gainL || !gainR) return;
    const now = audioCtx.currentTime;
    const tc = immediate ? 0.005 : 0.05;

    const dist = Math.max(0.16, Math.hypot(state.x, state.z));
    const sinAz = Math.max(-1, Math.min(1, state.x / dist));
    const panMag = Math.abs(sinAz);
    const closeness = Math.max(0, Math.min(1, (0.95 - dist) / 0.78));
    const depth = state.binauralDepth;

    const maxAttenDb = (8.0 + 16.0 * closeness) * depth;
    const farGain = Math.pow(10, -(maxAttenDb * panMag) / 20);
    const distAtten = 1.0 / (0.68 + 0.55 * dist);

    let gL = distAtten;
    let gR = distAtten;
    if (sinAz <= 0) {
      gR = distAtten * farGain;
    } else {
      gL = distAtten * farGain;
    }

    const itdSec = panMag * 0.00068 * depth;
    const dL = sinAz > 0 ? itdSec : 0.0;
    const dR = sinAz < 0 ? itdSec : 0.0;

    const backFactor = Math.max(0, Math.min(1, state.z / dist));
    const baseCutoff = 18000 - backFactor * 11500 * depth;
    const shadowStrength = panMag * (0.45 + 0.55 * closeness) * depth;
    const farCutoff = Math.max(850, baseCutoff * Math.pow(950 / Math.max(baseCutoff, 1000), shadowStrength));

    const cutL = sinAz > 0 ? farCutoff : baseCutoff;
    const cutR = sinAz < 0 ? farCutoff : baseCutoff;

    const lowBoost = closeness * 5.0 * state.proximityAmount;
    const highBoost = (closeness * 3.5 - (1 - closeness) * 1.5) * state.proximityAmount;

    gainL.gain.setTargetAtTime(gL, now, tc);
    gainR.gain.setTargetAtTime(gR, now, tc);
    delayL.delayTime.setTargetAtTime(dL, now, tc);
    delayR.delayTime.setTargetAtTime(dR, now, tc);
    shadowL.frequency.setTargetAtTime(cutL, now, tc);
    shadowR.frequency.setTargetAtTime(cutR, now, tc);

    lowShelf.gain.setTargetAtTime(lowBoost, now, 0.08);
    highShelf.gain.setTargetAtTime(highBoost, now, 0.08);
    reverbSend.gain.setTargetAtTime(state.reverbAmount, now, 0.08);
    masterGain.gain.setTargetAtTime(state.masterVolume, now, 0.05);
  }

  // --- Procedural ASMR Mouth & Breath Sound Synthesizer (0 extra credits, full 48kHz binaural!) ---
  function createPinkNoiseBuffer(ctx, durSec) {
    const sr = ctx.sampleRate;
    const len = Math.max(64, Math.floor(sr * durSec));
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      b3 = 0.850 * b3 + w * 0.095;
      d[i] = (b0 + b1 + b2 + b3) * 0.45;
    }
    return buf;
  }

  function triggerLipPop(ctx, dest, startTime, gainScale = 1.0, pitchMul = 1.0) {
    // 1. Resonant wet mouth-cavity pop (fast upward pitch chirp)
    const osc = ctx.createOscillator();
    osc.type = "sine";
    const fStart = (580 + Math.random() * 240) * pitchMul;
    const fEnd = (1650 + Math.random() * 600) * pitchMul;
    osc.frequency.setValueAtTime(fStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(fEnd, startTime + 0.018);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, startTime);
    oscGain.gain.linearRampToValueAtTime(0.16 * gainScale, startTime + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.024);

    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + 0.028);

    // 2. Crisp wet transient noise burst
    const nBuf = createPinkNoiseBuffer(ctx, 0.045);
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = nBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = (2600 + Math.random() * 1400) * pitchMul;
    bp.Q.value = 2.4;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, startTime);
    nGain.gain.linearRampToValueAtTime(0.28 * gainScale, startTime + 0.003);
    nGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.032);

    nSrc.connect(bp);
    bp.connect(nGain);
    nGain.connect(dest);
    nSrc.start(startTime);
    nSrc.stop(startTime + 0.042);
  }

  function triggerTongueClick(ctx, dest, startTime, gainScale = 1.0) {
    // Soft ASMR "tk-tk" double/triple palatal clicks
    const count = 2 + (Math.random() < 0.45 ? 1 : 0);
    let t = startTime;
    for (let i = 0; i < count; i++) {
      const nBuf = createPinkNoiseBuffer(ctx, 0.025);
      const src = ctx.createBufferSource();
      src.buffer = nBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 3100 + Math.random() * 1900;
      bp.Q.value = 3.8;

      const g = ctx.createGain();
      const vel = (0.24 + Math.random() * 0.14) * gainScale;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vel, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.016);

      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.start(t);
      src.stop(t + 0.022);

      // Tiny resonant body click
      const body = ctx.createOscillator();
      body.type = "triangle";
      body.frequency.setValueAtTime(1400 + Math.random() * 600, t);
      body.frequency.exponentialRampToValueAtTime(480, t + 0.012);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.linearRampToValueAtTime(0.09 * gainScale, t + 0.002);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.015);
      body.connect(bg);
      bg.connect(dest);
      body.start(t);
      body.stop(t + 0.018);

      t += 0.095 + Math.random() * 0.075;
    }
  }

  function triggerMouthFlutter(ctx, dest, startTime, gainScale = 1.0) {
    // Gentle cluster of 3-5 soft ASMR wet mouth sounds (sk / chupa texture)
    const count = 3 + Math.floor(Math.random() * 3);
    let t = startTime;
    for (let i = 0; i < count; i++) {
      const env = Math.sin(((i + 0.5) / count) * Math.PI); // softer at edges
      triggerLipPop(ctx, dest, t, gainScale * (0.45 + 0.45 * env), 0.85 + Math.random() * 0.45);
      t += 0.065 + Math.random() * 0.065;
    }
  }

  function triggerSoftExhale(ctx, dest, startTime, gainScale = 1.0) {
    // Warm, close-ear vocal-tract shaped sigh/exhale (1.0 - 1.6s)
    const dur = 1.05 + Math.random() * 0.55;
    const src = ctx.createBufferSource();
    src.buffer = createPinkNoiseBuffer(ctx, dur + 0.1);

    // Two parallel vocal-tract formants (F1 ~ 620Hz warm, F2 ~ 2050Hz breathy)
    const f1 = ctx.createBiquadFilter();
    f1.type = "bandpass";
    f1.frequency.setValueAtTime(680, startTime);
    f1.frequency.exponentialRampToValueAtTime(480, startTime + dur);
    f1.Q.value = 1.8;

    const f2 = ctx.createBiquadFilter();
    f2.type = "bandpass";
    f2.frequency.setValueAtTime(2200, startTime);
    f2.frequency.exponentialRampToValueAtTime(1650, startTime + dur);
    f2.Q.value = 1.5;

    const g1 = ctx.createGain();
    g1.gain.value = 0.7;
    const g2 = ctx.createGain();
    g2.gain.value = 0.45;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.32 * gainScale, startTime + dur * 0.25);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    src.connect(f1);
    src.connect(f2);
    f1.connect(g1);
    f2.connect(g2);
    g1.connect(env);
    g2.connect(env);
    env.connect(dest);

    src.start(startTime);
    src.stop(startTime + dur + 0.05);
  }

  function triggerAiryWhisperBreath(ctx, dest, startTime, gainScale = 1.0) {
    // Delicate high-frequency "suuu / shhh" airy whisper breeze beside the ear
    const dur = 0.75 + Math.random() * 0.5;
    const src = ctx.createBufferSource();
    src.buffer = createPinkNoiseBuffer(ctx, dur + 0.1);

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(3400 + Math.random() * 1200, startTime);
    bp.frequency.exponentialRampToValueAtTime(2400 + Math.random() * 600, startTime + dur);
    bp.Q.value = 2.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.22 * gainScale, startTime + dur * 0.3);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    src.connect(bp);
    bp.connect(env);
    env.connect(dest);

    src.start(startTime);
    src.stop(startTime + dur + 0.05);
  }

  function triggerSoftSwallow(ctx, dest, startTime, gainScale = 1.0) {
    // Subtle two-stage organic throat/mouth swallow sound
    const pulses = [
      { offset: 0.0, freq: 420, dur: 0.065, amp: 0.14 },
      { offset: 0.095, freq: 310, dur: 0.09, amp: 0.11 },
    ];
    for (const p of pulses) {
      const t = startTime + p.offset;
      const src = ctx.createBufferSource();
      src.buffer = createPinkNoiseBuffer(ctx, p.dur + 0.03);

      const lp = ctx.createBiquadFilter();
      lp.type = "bandpass";
      lp.frequency.setValueAtTime(p.freq * 1.3, t);
      lp.frequency.exponentialRampToValueAtTime(p.freq * 0.75, t + p.dur);
      lp.Q.value = 2.2;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(p.amp * gainScale, t + p.dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p.dur);

      src.connect(lp);
      lp.connect(g);
      g.connect(dest);
      src.start(t);
      src.stop(t + p.dur + 0.02);
    }
  }

  const ASMR_SOUNDS = [
    { id: "lip_smack", label: "リップノイズ", fn: (c, d, t, g) => triggerLipPop(c, d, t, g) },
    { id: "tongue_click", label: "タングクリック", fn: triggerTongueClick },
    { id: "mouth_flutter", label: "小刻みマウス音", fn: triggerMouthFlutter },
    { id: "soft_exhale", label: "耳元の吐息", fn: triggerSoftExhale },
    { id: "whisper_breath", label: "ささやき息", fn: triggerAiryWhisperBreath },
    { id: "soft_swallow", label: "ごくん（喉音）", fn: triggerSoftSwallow },
  ];

  function playRandomAsmrSound(force = false) {
    if (!force && (!state.asmrEnabled || !state.connected || state.micActive)) return;
    // Do not overlap loudly while the agent is actively speaking
    if (!force && activeSources.length > 0) return;

    const ctx = ensureAudioContext();
    ctx.resume();

    // Avoid playing the exact same sound twice in a row
    const pool = ASMR_SOUNDS.filter((s) => s.id !== lastAsmrKind);
    const picked = pool[Math.floor(Math.random() * pool.length)];
    lastAsmrKind = picked.id;

    // Subtle organic micro-shift around current position (2-3 cm)
    if (state.mode !== "manual" && !state.isDragging) {
      state.targetX = Math.max(-0.55, Math.min(0.55, state.targetX + (Math.random() - 0.5) * 0.05));
    }

    const now = ctx.currentTime + 0.02;
    picked.fn(ctx, inputBus, now, state.asmrVolume);
    asmrLastLabel.textContent = `直近: ${picked.label}（${describePosition(state.x, state.z)}）`;
  }

  function scheduleNextAsmrSound() {
    clearAsmrTimer();
    if (!state.asmrEnabled || !state.connected) return;

    let minMs = 4200;
    let maxMs = 10000;
    if (state.asmrFreq === "low") {
      minMs = 8000;
      maxMs = 16000;
    } else if (state.asmrFreq === "high") {
      minMs = 2200;
      maxMs = 5800;
    }
    const waitMs = minMs + Math.random() * (maxMs - minMs);
    asmrTimer = setTimeout(() => {
      playRandomAsmrSound(false);
      scheduleNextAsmrSound();
    }, waitMs);
  }

  function clearAsmrTimer() {
    if (asmrTimer) {
      clearTimeout(asmrTimer);
      asmrTimer = null;
    }
  }

  // --- Autonomous ASMR Whisper Stream Director (syncs ear positioning with whispered topics) ---
  const AUTO_STREAM_SCENES = [
    {
      side: "left",
      x: -0.27,
      z: -0.02,
      cue: "[演出指示] リスナーは目を閉じて静かに聴いています。左耳のすぐそばで、今夜の静かな空気や眠りにつく前のまったりした雑談を、質問せず1〜2文だけ小さく囁いてください。",
    },
    {
      side: "right",
      x: 0.27,
      z: -0.02,
      cue: "[演出指示] 右耳のすぐそばへそっと移動しました。リスナーの今日一日を優しく労わる言葉を、質問せず1〜2文だけ耳元で囁いてください。",
    },
    {
      side: "left",
      x: -0.30,
      z: 0.08,
      cue: "[演出指示] 左耳の少し後ろに寄り添っています。ASMR囁き配信のように、肩の力を抜いてゆっくり深呼吸したくなるような落ち着いた独り言を1〜2文だけ囁いてください。",
    },
    {
      side: "right",
      x: 0.30,
      z: 0.08,
      cue: "[演出指示] 右耳の少し後ろからそっと囁いています。雨音や夜の静けさ、あったかいお布団など心地よい情景を思い浮かべる独り言を1〜2文だけ囁いてください。",
    },
    {
      side: "left",
      x: -0.25,
      z: -0.05,
      cue: "[演出指示] 左耳にとても近い距離です。少し眠そうに、ゆるくて可愛い深夜トークや何気ない独り言を、相手へ質問せずに1〜2文だけ囁いてください。",
    },
    {
      side: "right",
      x: 0.25,
      z: -0.05,
      cue: "[演出指示] 右耳にとても近い距離です。耳元でそっと寄り添うように、安心感があってこのまま眠ってしまいそうな優しいフレーズを1〜2文だけ囁いてください。",
    },
  ];

  function clearAutoStreamTimer() {
    if (autoStreamTimer) {
      clearTimeout(autoStreamTimer);
      autoStreamTimer = null;
    }
  }

  function scheduleNextAutoStreamTurn() {
    clearAutoStreamTimer();
    if (!state.autoStreamEnabled || !state.connected) return;

    // Wait 9-16 seconds of quiet after the previous turn before starting the next whispered segment
    const delayMs = 9000 + Math.random() * 7000;
    autoStreamTimer = setTimeout(() => {
      if (!state.autoStreamEnabled || !state.connected || !ws || ws.readyState !== WebSocket.OPEN) {
        return;
      }
      // If agent is still playing audio or user is speaking, check again shortly
      if (activeSources.length > 0 || state.micActive) {
        scheduleNextAutoStreamTurn();
        return;
      }

      // Pick a scene alternating/varying from the last one
      let idx = Math.floor(Math.random() * AUTO_STREAM_SCENES.length);
      if (idx === lastAutoPromptIdx) {
        idx = (idx + 1) % AUTO_STREAM_SCENES.length;
      }
      lastAutoPromptIdx = idx;
      const scene = AUTO_STREAM_SCENES[idx];

      // Move binaural ear position smoothly to match the whispered scene (unless user pinned manual/fixed ear)
      if (state.mode === "per-turn" || state.mode === "drift") {
        state.targetX = scene.x;
        state.targetZ = scene.z;
      }

      ws.send(JSON.stringify({ type: "user_message", text: scene.cue }));
    }, delayMs);
  }

  // --- PCM Helpers ---
  function parseSampleRate(fmt, fallback = 16000) {
    if (!fmt || typeof fmt !== "string") return fallback;
    const match = fmt.match(/(\d{4,5})/);
    return match ? parseInt(match[1], 10) : fallback;
  }

  function base64ToInt16(base64) {
    const bin = atob(base64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new Int16Array(bytes.buffer, 0, Math.floor(bytes.byteLength / 2));
  }

  function int16ToBase64(int16Arr) {
    const bytes = new Uint8Array(int16Arr.buffer, int16Arr.byteOffset, int16Arr.byteLength);
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function downsampleToInt16(float32, fromSr, toSr) {
    if (fromSr === toSr) {
      const out = new Int16Array(float32.length);
      for (let i = 0; i < float32.length; i++) {
        const s = Math.max(-1, Math.min(1, float32[i]));
        out[i] = s < 0 ? s * 32768 : s * 32767;
      }
      return out;
    }
    const ratio = fromSr / toSr;
    const outLen = Math.floor(float32.length / ratio);
    const out = new Int16Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const srcPos = i * ratio;
      const idx = Math.floor(srcPos);
      const frac = srcPos - idx;
      const s0 = float32[idx] || 0;
      const s1 = float32[Math.min(idx + 1, float32.length - 1)] || s0;
      const sample = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));
      out[i] = sample < 0 ? sample * 32768 : sample * 32767;
    }
    return out;
  }

  function enqueueAgentPcm(base64Audio) {
    if (!audioCtx || !inputBus) return;
    const pcm16 = base64ToInt16(base64Audio);
    if (pcm16.length === 0) return;

    const buffer = audioCtx.createBuffer(1, pcm16.length, outputSampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < pcm16.length; i++) {
      ch[i] = pcm16[i] / 32768.0;
    }

    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(inputBus);

    const now = audioCtx.currentTime;
    if (nextPlayTime < now + 0.02) {
      nextPlayTime = now + 0.045;
    }
    src.start(nextPlayTime);
    nextPlayTime += buffer.duration;

    activeSources.push(src);
    src.onended = () => {
      const idx = activeSources.indexOf(src);
      if (idx >= 0) activeSources.splice(idx, 1);
    };
  }

  function stopQueuedAgentAudio() {
    for (const src of activeSources) {
      try {
        src.stop();
      } catch (_) {}
    }
    activeSources = [];
    nextPlayTime = 0;
  }

  // --- Wake Lock & Sleep Timer ---
  async function requestWakeLock() {
    try {
      if ("wakeLock" in navigator && !wakeLock) {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => {
          wakeLock = null;
        });
      }
    } catch (_) {}
  }

  function releaseWakeLock() {
    if (wakeLock) {
      wakeLock.release().catch(() => {});
      wakeLock = null;
    }
  }

  function startSleepTimer() {
    clearSleepTimer();
    const mins = parseInt(sleepTimerSelect.value, 10) || 0;
    if (mins <= 0) {
      timerBadge.textContent = "";
      return;
    }
    sleepEndEpoch = Date.now() + mins * 60 * 1000;
    const updateBadge = () => {
      const remMs = sleepEndEpoch - Date.now();
      if (remMs <= 0) {
        timerBadge.textContent = "";
        fadeOutAndDisconnect();
        return;
      }
      const remMin = Math.ceil(remMs / 60000);
      timerBadge.textContent = `・残${remMin}分`;
    };
    updateBadge();
    sleepInterval = setInterval(updateBadge, 5000);
  }

  function clearSleepTimer() {
    if (sleepInterval) {
      clearInterval(sleepInterval);
      sleepInterval = null;
    }
    timerBadge.textContent = "";
  }

  function fadeOutAndDisconnect() {
    if (audioCtx && masterGain) {
      masterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 1.2);
      setTimeout(() => {
        disconnectCall();
        if (audioCtx && masterGain) {
          masterGain.gain.value = state.masterVolume;
        }
      }, 3500);
    } else {
      disconnectCall();
    }
  }

  // --- Mic Open / Close ---
  function startSilenceKeepalive() {
    stopSilenceKeepalive();
    const samplesPerChunk = Math.floor(inputSampleRate * 0.1);
    const silentB64 = int16ToBase64(new Int16Array(samplesPerChunk));
    silentKeepaliveTimer = setInterval(() => {
      if (ws && ws.readyState === WebSocket.OPEN && !state.micActive) {
        ws.send(JSON.stringify({ user_audio_chunk: silentB64 }));
      }
    }, 100);
  }

  function stopSilenceKeepalive() {
    if (silentKeepaliveTimer) {
      clearInterval(silentKeepaliveTimer);
      silentKeepaliveTimer = null;
    }
  }

  async function openMicrophone() {
    if (state.micActive) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showError("マイクが利用できません。HTTPS の Safari で開いているか確認してください。");
      return;
    }
    setIosAudioSession("play-and-record");
    const ctx = ensureAudioContext();
    await ctx.resume();

    micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });

    micSource = ctx.createMediaStreamSource(micStream);
    micProcessor = ctx.createScriptProcessor(4096, 1, 1);

    const silentSink = ctx.createGain();
    silentSink.gain.value = 0.0;

    micProcessor.onaudioprocess = (ev) => {
      if (!ws || ws.readyState !== WebSocket.OPEN || !state.micActive) return;
      const inputData = ev.inputBuffer.getChannelData(0);
      const pcm16 = downsampleToInt16(inputData, ctx.sampleRate, inputSampleRate);
      ws.send(JSON.stringify({ user_audio_chunk: int16ToBase64(pcm16) }));
    };

    micSource.connect(micProcessor);
    micProcessor.connect(silentSink);
    silentSink.connect(ctx.destination);

    state.micActive = true;
    updateTalkButtonUi();
    if (state.connected) {
      setStatus("connected", "マイク入力中（OFF で Bluetooth ステレオ復帰）");
    }
  }

  function closeMicrophone() {
    const wasActive = state.micActive;
    state.micActive = false;
    if (micProcessor) {
      try {
        micProcessor.disconnect();
      } catch (_) {}
      micProcessor = null;
    }
    if (micSource) {
      try {
        micSource.disconnect();
      } catch (_) {}
      micSource = null;
    }
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      micStream = null;
    }
    setIosAudioSession("playback");
    if (wasActive && audioCtx && audioCtx.state === "running") {
      audioCtx.suspend().then(() => audioCtx && audioCtx.resume()).catch(() => {});
    }
    updateTalkButtonUi();
    if (state.connected) {
      setStatus("connected", "通話中（高音質バイノーラル・ステレオ維持）");
    }
  }

  // --- ElevenLabs Agents WebSocket Call ---
  async function resolveWebSocketUrl(agentId) {
    if (window.location.protocol.startsWith("http") && window.location.hostname) {
      try {
        const res = await fetch(`./api/signed-url?agent_id=${encodeURIComponent(agentId)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.signed_url) return data.signed_url;
        }
      } catch (_) {}
    }
    return `wss://api.elevenlabs.io/v1/convai/conversation?agent_id=${encodeURIComponent(agentId)}`;
  }

  async function startCall() {
    showError("");
    stopBinauralTest();

    const agentId = agentIdInput.value.trim();
    if (!agentId) {
      showError("詳細設定から ElevenLabs Agent ID を入力してください。");
      return;
    }
    localStorage.setItem("binaural_agent_id", agentId);

    const overrideVoiceId = getSelectedVoiceId();
    if (state.voicePreset !== "default" && !overrideVoiceId) {
      showError(`詳細設定で ${state.voicePreset} の Voice ID を入力するか、「Agent標準」を選んでください。`);
      return;
    }

    state.connecting = true;
    callBtn.disabled = true;
    setStatus("connecting", "接続中…");

    try {
      const ctx = ensureAudioContext();
      await ctx.resume();

      const wsUrl = await resolveWebSocketUrl(agentId);
      ws = new WebSocket(wsUrl);

      ws.onopen = async () => {
        // Send voice override immediately upon handshake if a specific voice preset is selected
        if (overrideVoiceId) {
          ws.send(
            JSON.stringify({
              type: "conversation_initiation_client_data",
              conversation_config_override: {
                tts: {
                  voice_id: overrideVoiceId,
                },
              },
            })
          );
        }

        state.connecting = false;
        state.connected = true;
        callBtn.disabled = false;
        callBtn.textContent = "通話を終了";
        callBtn.classList.add("connected");

        startSilenceKeepalive();
        scheduleNextAsmrSound();
        scheduleNextAutoStreamTurn();

        if (!state.stereoSafeMode) {
          try {
            await openMicrophone();
          } catch (micErr) {
            showError(`マイク起動エラー: ${micErr.message || micErr}`);
          }
        } else {
          setStatus("connected", `通話中（${state.voicePreset}・ステレオ維持）`);
          updateTalkButtonUi();
        }
        requestWakeLock();
        startSleepTimer();
      };

      ws.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch (_) {
          return;
        }

        const type = msg.type;
        if (type === "conversation_initiation_metadata" && msg.conversation_initiation_metadata_event) {
          const meta = msg.conversation_initiation_metadata_event;
          outputSampleRate = parseSampleRate(meta.agent_output_audio_format, 16000);
          inputSampleRate = parseSampleRate(meta.user_input_audio_format, 16000);
          startSilenceKeepalive();
        } else if (type === "ping" && msg.ping_event) {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "pong", event_id: msg.ping_event.event_id }));
          }
        } else if (type === "audio" && msg.audio_event && msg.audio_event.audio_base_64) {
          enqueueAgentPcm(msg.audio_event.audio_base_64);
        } else if (type === "interruption") {
          stopQueuedAgentAudio();
        } else if (type === "agent_response" && msg.agent_response_event) {
          appendCaption("agent", msg.agent_response_event.agent_response);
          if (state.mode === "per-turn") {
            state.perTurnSide = -state.perTurnSide;
            state.targetX = state.perTurnSide * (0.25 + Math.random() * 0.12);
            state.targetZ = -0.04 + (Math.random() - 0.5) * 0.14;
          }
          scheduleNextAutoStreamTurn();
        } else if (type === "user_transcript" && msg.user_transcription_event) {
          const txt = msg.user_transcription_event.user_transcript || "";
          if (!txt.startsWith("[演出指示]")) {
            appendCaption("user", txt);
          }
          clearAutoStreamTimer();
        }
      };

      ws.onerror = () => {
        showError("ElevenLabs への接続に失敗しました。Agent ID と設定を確認してください。");
      };

      ws.onclose = (ev) => {
        if (ev.code === 1008 || (ev.reason && ev.reason.toLowerCase().includes("override"))) {
          showError(
            "声の切り替えが拒否されました。ElevenLabs の Agent 設定画面で「Security → Enable overrides → Voice」を ON にして Publish してください。"
          );
        } else if (state.connecting) {
          showError(`接続できませんでした (code=${ev.code})。Agent が非公開（認証必須）になっていないか確認してください。`);
        }
        disconnectCall();
      };
    } catch (err) {
      showError(`起動エラー: ${err.message || err}`);
      disconnectCall();
    }
  }

  function disconnectCall() {
    clearSleepTimer();
    clearAsmrTimer();
    clearAutoStreamTimer();
    releaseWakeLock();
    stopSilenceKeepalive();
    stopQueuedAgentAudio();
    closeMicrophone();

    if (ws) {
      try {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      } catch (_) {}
      ws = null;
    }

    state.connecting = false;
    state.connected = false;
    callBtn.disabled = false;
    callBtn.textContent = "おやすみ通話を開始";
    callBtn.classList.remove("connected");
    updateTalkButtonUi();
    setStatus("", "待機中（イヤホン推奨）");
  }

  // --- Free Offline Binaural Test Sound (0 credits) ---
  function startBinauralTest() {
    showError("");
    const ctx = ensureAudioContext();
    ctx.resume();

    const sr = ctx.sampleRate;
    const buf = ctx.createBuffer(1, sr * 2, sr);
    const ch = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < ch.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      const pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin((2 * Math.PI * i) / (sr * 1.4)), 2);
      ch[i] = (b0 + b1 + b2) * 0.32 * pulse;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.value = 1800;
    bandpass.Q.value = 0.6;

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = 290;
    const oscGain = ctx.createGain();
    oscGain.gain.value = 0.05;

    const testGain = ctx.createGain();
    testGain.gain.value = 0.85;

    noise.connect(bandpass);
    bandpass.connect(testGain);
    osc.connect(oscGain);
    oscGain.connect(testGain);
    testGain.connect(inputBus);

    noise.start();
    osc.start();
    testNodes = [noise, osc, bandpass, oscGain, testGain];

    state.testRunning = true;
    testAudioBtn.textContent = "テスト停止";
    testAudioBtn.classList.add("active");
    if (state.mode !== "drift") {
      setMode("drift");
    }
  }

  function stopBinauralTest() {
    for (const node of testNodes) {
      try {
        if (node.stop) node.stop();
        node.disconnect();
      } catch (_) {}
    }
    testNodes = [];
    state.testRunning = false;
    testAudioBtn.textContent = "立体音響テスト（無料）";
    testAudioBtn.classList.remove("active");
  }

  // --- Spatial Presets & Drag Pad ---
  function setMode(mode) {
    state.mode = mode;
    presetButtons.forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
    if (mode === "left") {
      state.targetX = -0.28;
      state.targetZ = -0.02;
    } else if (mode === "right") {
      state.targetX = 0.28;
      state.targetZ = -0.02;
    } else if (mode === "center") {
      state.targetX = 0.0;
      state.targetZ = -0.34;
    } else if (mode === "behind") {
      state.targetX = -0.24;
      state.targetZ = 0.26;
    }
  }

  presetButtons.forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
  });

  function updateFromPointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
    const maxR = 1.15;
    let x = nx * maxR;
    let z = ny * maxR;
    const r = Math.hypot(x, z);
    if (r > maxR) {
      x = (x / r) * maxR;
      z = (z / r) * maxR;
    }
    if (r < 0.16) {
      const safeR = Math.max(r, 0.001);
      x = (x / safeR) * 0.16;
      z = (z / safeR) * 0.16;
    }
    state.mode = "manual";
    presetButtons.forEach((b) => b.classList.remove("active"));
    state.targetX = x;
    state.targetZ = z;
  }

  canvas.addEventListener("pointerdown", (e) => {
    state.isDragging = true;
    canvas.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!state.isDragging) return;
    updateFromPointer(e.clientX, e.clientY);
  });

  canvas.addEventListener("pointerup", () => {
    state.isDragging = false;
  });
  canvas.addEventListener("pointercancel", () => {
    state.isDragging = false;
  });

  // --- Controls ---
  voiceButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextPreset = btn.dataset.voice;
      if (state.voicePreset === nextPreset) return;
      state.voicePreset = nextPreset;
      localStorage.setItem("binaural_voice_preset", nextPreset);
      updateVoiceUi();
      // If currently connected, seamlessly reconnect with the newly selected voice
      if (state.connected) {
        disconnectCall();
        setTimeout(() => startCall(), 250);
      }
    });
  });

  toruVoiceInput.addEventListener("input", updateVoiceUi);
  akariVoiceInput.addEventListener("input", updateVoiceUi);

  asmrToggle.addEventListener("change", () => {
    state.asmrEnabled = asmrToggle.checked;
    if (state.asmrEnabled && state.connected) {
      scheduleNextAsmrSound();
    } else {
      clearAsmrTimer();
    }
  });

  autoStreamToggle.addEventListener("change", () => {
    state.autoStreamEnabled = autoStreamToggle.checked;
    if (state.autoStreamEnabled && state.connected) {
      scheduleNextAutoStreamTurn();
    } else {
      clearAutoStreamTimer();
    }
  });

  asmrPreviewBtn.addEventListener("click", () => {
    playRandomAsmrSound(true);
  });

  asmrFreqSelect.addEventListener("change", () => {
    state.asmrFreq = asmrFreqSelect.value;
    if (state.asmrEnabled && state.connected) {
      scheduleNextAsmrSound();
    }
  });

  asmrVolSlider.addEventListener("input", () => {
    state.asmrVolume = parseInt(asmrVolSlider.value, 10) / 100;
    asmrVolVal.textContent = `${asmrVolSlider.value}%`;
  });

  stereoSafeToggle.addEventListener("change", async () => {
    state.stereoSafeMode = stereoSafeToggle.checked;
    if (state.connected) {
      if (state.stereoSafeMode) {
        closeMicrophone();
      } else {
        try {
          await openMicrophone();
        } catch (err) {
          showError(`マイク起動エラー: ${err.message || err}`);
        }
      }
    } else {
      updateTalkButtonUi();
    }
  });

  callBtn.addEventListener("click", () => {
    if (state.connected || state.connecting) {
      disconnectCall();
    } else {
      startCall();
    }
  });

  talkBtn.addEventListener("click", async () => {
    if (!state.connected) return;
    if (state.micActive) {
      closeMicrophone();
    } else {
      try {
        await openMicrophone();
      } catch (err) {
        showError(`マイク起動エラー: ${err.message || err}`);
      }
    }
  });

  testAudioBtn.addEventListener("click", () => {
    if (state.testRunning) {
      stopBinauralTest();
    } else {
      startBinauralTest();
    }
  });

  toggleCaptionBtn.addEventListener("click", () => {
    state.showCaptions = !state.showCaptions;
    captionBox.style.display = state.showCaptions ? "block" : "none";
    toggleCaptionBtn.textContent = state.showCaptions ? "字幕: 表示" : "字幕: 非表示";
  });

  textChatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = textChatInput.value.trim();
    if (!text) return;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      showError("先に「おやすみ通話を開始」を押してください。");
      return;
    }
    ws.send(JSON.stringify({ type: "user_message", text }));
    appendCaption("user", text);
    textChatInput.value = "";
  });

  dimBtn.addEventListener("click", () => {
    const isDim = document.body.classList.toggle("dim-mode");
    dimBtn.classList.toggle("active", isDim);
    dimBtn.textContent = isDim ? "戻す" : "暗くする";
  });

  binauralSlider.addEventListener("input", () => {
    state.binauralDepth = parseInt(binauralSlider.value, 10) / 100;
    binauralVal.textContent = `${binauralSlider.value}%`;
    applySpatialToAudio();
  });

  proximitySlider.addEventListener("input", () => {
    state.proximityAmount = parseInt(proximitySlider.value, 10) / 100;
    proximityVal.textContent = `${proximitySlider.value}%`;
    applySpatialToAudio();
  });

  reverbSlider.addEventListener("input", () => {
    state.reverbAmount = parseInt(reverbSlider.value, 10) / 100;
    reverbVal.textContent = `${reverbSlider.value}%`;
    applySpatialToAudio();
  });

  volumeSlider.addEventListener("input", () => {
    state.masterVolume = parseInt(volumeSlider.value, 10) / 100;
    volumeVal.textContent = `${volumeSlider.value}%`;
    applySpatialToAudio();
  });

  updateVoiceUi();
  updateTalkButtonUi();

  // --- Animation & Spatial Update Loop ---
  function describePosition(x, z) {
    const side = Math.abs(x) < 0.08 ? "中央" : x < 0 ? "左耳側" : "右耳側";
    const fb = z < -0.18 ? "やや前" : z > 0.16 ? "やや後ろ" : "真横";
    return `${side}・${fb}`;
  }

  let lastFrameTs = performance.now();

  function renderLoop(ts) {
    const dt = Math.min(0.1, (ts - lastFrameTs) / 1000);
    lastFrameTs = ts;

    if (state.mode === "drift") {
      state.driftPhase += dt * 0.42;
      state.targetX = Math.sin(state.driftPhase) * 0.42;
      state.targetZ = -0.06 + Math.cos(state.driftPhase * 2) * 0.10;
    }

    const lerp = Math.min(1, dt * 5.0);
    state.x += (state.targetX - state.x) * lerp;
    state.z += (state.targetZ - state.z) * lerp;

    applySpatialToAudio();

    const dist = Math.hypot(state.x, state.z);
    posLabel.textContent = `位置: ${describePosition(state.x, state.z)}`;
    distLabel.textContent = `距離: ${dist.toFixed(2)}m`;

    let energy = 0;
    if (analyser && analyserBins) {
      analyser.getByteFrequencyData(analyserBins);
      let sum = 0;
      for (let i = 0; i < 32; i++) sum += analyserBins[i];
      energy = sum / (32 * 255);
    }

    drawSpatialPad(energy);
    requestAnimationFrame(renderLoop);
  }

  function drawSpatialPad(energy) {
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const maxR = 1.15;
    const scale = (w * 0.45) / maxR;

    ctx2d.clearRect(0, 0, w, h);

    const bgGrad = ctx2d.createRadialGradient(cx, cy, 20, cx, cy, w * 0.5);
    bgGrad.addColorStop(0, "#14192b");
    bgGrad.addColorStop(1, "#090b12");
    ctx2d.fillStyle = bgGrad;
    ctx2d.fillRect(0, 0, w, h);

    ctx2d.strokeStyle = "rgba(255, 255, 255, 0.06)";
    ctx2d.lineWidth = 2;
    for (const rMeters of [0.32, 0.68, 1.05]) {
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, rMeters * scale, 0, Math.PI * 2);
      ctx2d.stroke();
    }

    ctx2d.beginPath();
    ctx2d.moveTo(cx, 24);
    ctx2d.lineTo(cx, h - 24);
    ctx2d.moveTo(24, cy);
    ctx2d.lineTo(w - 24, cy);
    ctx2d.stroke();

    ctx2d.fillStyle = "rgba(180, 192, 224, 0.45)";
    ctx2d.font = "600 22px -apple-system, sans-serif";
    ctx2d.textAlign = "center";
    ctx2d.fillText("L", 34, cy + 8);
    ctx2d.fillText("R", w - 34, cy + 8);
    ctx2d.font = "500 18px -apple-system, sans-serif";
    ctx2d.fillText("前", cx, 36);
    ctx2d.fillText("後ろ", cx, h - 18);

    // Listener head silhouette
    ctx2d.fillStyle = "#1b2136";
    ctx2d.strokeStyle = "rgba(139, 156, 246, 0.35)";
    ctx2d.lineWidth = 3;
    ctx2d.beginPath();
    ctx2d.moveTo(cx - 10, cy - 34);
    ctx2d.lineTo(cx, cy - 48);
    ctx2d.lineTo(cx + 10, cy - 34);
    ctx2d.closePath();
    ctx2d.fill();
    ctx2d.beginPath();
    ctx2d.ellipse(cx - 38, cy, 8, 15, 0, 0, Math.PI * 2);
    ctx2d.ellipse(cx + 38, cy, 8, 15, 0, 0, Math.PI * 2);
    ctx2d.fill();
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, 36, 0, Math.PI * 2);
    ctx2d.fill();
    ctx2d.stroke();

    const ox = cx + state.x * scale;
    const oy = cy + state.z * scale;
    const pulse = 26 + energy * 48;

    const orbGlow = ctx2d.createRadialGradient(ox, oy, 4, ox, oy, pulse * 2.2);
    orbGlow.addColorStop(0, "rgba(154, 171, 255, 0.85)");
    orbGlow.addColorStop(0.45, "rgba(139, 156, 246, 0.28)");
    orbGlow.addColorStop(1, "rgba(139, 156, 246, 0)");
    ctx2d.fillStyle = orbGlow;
    ctx2d.beginPath();
    ctx2d.arc(ox, oy, pulse * 2.2, 0, Math.PI * 2);
    ctx2d.fill();

    ctx2d.save();
    ctx2d.setLineDash([6, 6]);
    ctx2d.strokeStyle = "rgba(154, 171, 255, 0.35)";
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    ctx2d.moveTo(cx, cy);
    ctx2d.lineTo(ox, oy);
    ctx2d.stroke();
    ctx2d.restore();

    ctx2d.fillStyle = state.connected ? "#b9c7ff" : "#8b9cf6";
    ctx2d.beginPath();
    ctx2d.arc(ox, oy, 18 + energy * 10, 0, Math.PI * 2);
    ctx2d.fill();
  }

  requestAnimationFrame(renderLoop);
})();
