/**
 * Binaural Sleep Agent — Real-time Pseudo-Binaural (HRTF) Web Client for ElevenLabs Agents.
 *
 * Uses Web Audio API PannerNode (panningModel = 'HRTF') + distance-coupled Proximity EQ
 * + procedural bedroom early-reflection ConvolverNode on top of ElevenLabs Conversational AI
 * WebSocket PCM streaming, ensuring reliable HRTF spatialization on iPhone Safari.
 */

(() => {
  "use strict";

  const DEFAULT_AGENT_ID = "";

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
  const muteBtn = document.getElementById("muteBtn");
  const testAudioBtn = document.getElementById("testAudioBtn");
  const toggleCaptionBtn = document.getElementById("toggleCaptionBtn");
  const captionBox = document.getElementById("captionBox");
  const dimBtn = document.getElementById("dimBtn");
  const agentIdInput = document.getElementById("agentIdInput");
  const sleepTimerSelect = document.getElementById("sleepTimerSelect");
  const proximitySlider = document.getElementById("proximitySlider");
  const proximityVal = document.getElementById("proximityVal");
  const reverbSlider = document.getElementById("reverbSlider");
  const reverbVal = document.getElementById("reverbVal");
  const volumeSlider = document.getElementById("volumeSlider");
  const volumeVal = document.getElementById("volumeVal");
  const presetButtons = Array.from(document.querySelectorAll(".pill"));

  // Spatial state (meters in Web Audio listener coords: x=right+, z=back+, y=up+)
  const state = {
    x: -0.32,
    z: -0.04,
    targetX: -0.32,
    targetZ: -0.04,
    mode: "left", // left | right | center | drift | per-turn | behind | manual
    perTurnSide: -1,
    driftPhase: 0,
    isDragging: false,
    connected: false,
    connecting: false,
    micMuted: false,
    showCaptions: true,
    testRunning: false,
    proximityAmount: 0.75,
    reverbAmount: 0.20,
    masterVolume: 0.85,
  };

  // Web Audio & WebSocket state
  let audioCtx = null;
  let inputBus = null;
  let lowShelf = null;
  let highShelf = null;
  let panner = null;
  let dryGain = null;
  let reverbSend = null;
  let convolver = null;
  let masterGain = null;
  let compressor = null;
  let analyser = null;
  let analyserBins = null;

  let ws = null;
  let micStream = null;
  let micSource = null;
  let micProcessor = null;
  let outputSampleRate = 16000;
  let inputSampleRate = 16000;
  let nextPlayTime = 0;
  let activeSources = [];
  let testNodes = [];
  let wakeLock = null;
  let sleepInterval = null;
  let sleepEndEpoch = 0;

  // --- Initialization ---
  const urlParams = new URLSearchParams(window.location.search);
  const queryAgentId = (urlParams.get("agent_id") || "").trim();
  if (queryAgentId) {
    localStorage.setItem("binaural_agent_id", queryAgentId);
  }
  const initialAgentId =
    queryAgentId ||
    localStorage.getItem("binaural_agent_id") ||
    DEFAULT_AGENT_ID;
  agentIdInput.value = initialAgentId;

  agentIdInput.addEventListener("change", () => {
    const val = agentIdInput.value.trim();
    if (val) localStorage.setItem("binaural_agent_id", val);
  });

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

  function appendCaption(role, text) {
    if (!text) return;
    if (captionBox.children.length === 1 && captionBox.children[0].tagName === "DIV" && !captionBox.children[0].className) {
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

  // --- Web Audio HRTF Engine ---
  function createBedroomImpulse(ctx, durationSec = 0.34) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * durationSec);
    const buffer = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // Soft exponential bedroom reflection tail, low-passed for warmth
        const env = Math.pow(1 - t, 3.2) * (i < sr * 0.008 ? i / (sr * 0.008) : 1.0);
        const white = (Math.random() * 2 - 1) * env;
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * 0.45;
      }
    }
    return buffer;
  }

  function ensureAudioContext() {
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

    // Proximity EQ: subtle warmth (160Hz) + whisper airiness (7.5kHz) modulated by distance
    lowShelf = audioCtx.createBiquadFilter();
    lowShelf.type = "lowshelf";
    lowShelf.frequency.value = 160;
    lowShelf.gain.value = 2.0;

    highShelf = audioCtx.createBiquadFilter();
    highShelf.type = "highshelf";
    highShelf.frequency.value = 7500;
    highShelf.gain.value = 1.5;

    // Core HRTF Binaural Panner
    panner = audioCtx.createPanner();
    panner.panningModel = "HRTF";
    panner.distanceModel = "inverse";
    panner.refDistance = 0.32;
    panner.maxDistance = 4.0;
    panner.rolloffFactor = 0.85;
    panner.coneInnerAngle = 360;
    panner.coneOuterAngle = 360;

    // Listener faces -Z (top of pad), head up +Y
    const listener = audioCtx.listener;
    if (listener.positionX) {
      listener.positionX.value = 0;
      listener.positionY.value = 0;
      listener.positionZ.value = 0;
      listener.forwardX.value = 0;
      listener.forwardY.value = 0;
      listener.forwardZ.value = -1;
      listener.upX.value = 0;
      listener.upY.value = 1;
      listener.upZ.value = 0;
    } else if (listener.setOrientation) {
      listener.setPosition(0, 0, 0);
      listener.setOrientation(0, 0, -1, 0, 1, 0);
    }

    dryGain = audioCtx.createGain();
    dryGain.gain.value = 1.0;

    reverbSend = audioCtx.createGain();
    reverbSend.gain.value = state.reverbAmount;

    convolver = audioCtx.createConvolver();
    convolver.buffer = createBedroomImpulse(audioCtx);

    compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.15;

    masterGain = audioCtx.createGain();
    masterGain.gain.value = state.masterVolume;

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyserBins = new Uint8Array(analyser.frequencyBinCount);

    // Wiring
    inputBus.connect(lowShelf);
    lowShelf.connect(highShelf);
    highShelf.connect(panner);

    panner.connect(dryGain);
    panner.connect(reverbSend);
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
    if (!audioCtx || !panner) return;
    const now = audioCtx.currentTime;
    const tc = immediate ? 0.005 : 0.06;

    // Slight ear-height offset (y = -0.02)
    if (panner.positionX) {
      panner.positionX.setTargetAtTime(state.x, now, tc);
      panner.positionY.setTargetAtTime(-0.02, now, tc);
      panner.positionZ.setTargetAtTime(state.z, now, tc);
    } else if (panner.setPosition) {
      panner.setPosition(state.x, -0.02, state.z);
    }

    // Distance-coupled proximity EQ (closer than 0.65m => warmer low end + airy whisper highs)
    const dist = Math.hypot(state.x, state.z);
    const closeness = Math.max(0, Math.min(1, (0.85 - dist) / 0.65));
    const lowBoost = closeness * 4.5 * state.proximityAmount;
    const highBoost = (closeness * 3.0 - (1 - closeness) * 1.2) * state.proximityAmount;

    lowShelf.gain.setTargetAtTime(lowBoost, now, 0.08);
    highShelf.gain.setTargetAtTime(highBoost, now, 0.08);
    reverbSend.gain.setTargetAtTime(state.reverbAmount, now, 0.08);
    masterGain.gain.setTargetAtTime(state.masterVolume, now, 0.05);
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
    } catch (_) {
      // Optional enhancement; ignore if browser denies
    }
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

  // --- ElevenLabs Agents WebSocket Call ---
  async function resolveWebSocketUrl(agentId) {
    // If hosted via local `binaural-vc web`, check if private signed-url endpoint is available
    if (window.location.protocol.startsWith("http") && window.location.hostname) {
      try {
        const res = await fetch(`./api/signed-url?agent_id=${encodeURIComponent(agentId)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.signed_url) return data.signed_url;
        }
      } catch (_) {
        // Static hosting (GitHub Pages / Cloudflare Pages etc.) -> direct public WS
      }
    }
    return `wss://api.elevenlabs.io/v1/convai/conversation?agent_id=${encodeURIComponent(agentId)}`;
  }

  async function startCall() {
    showError("");
    stopBinauralTest();

    const agentId = agentIdInput.value.trim();
    if (!agentId) {
      showError("Agent ID を入力してください。");
      return;
    }
    localStorage.setItem("binaural_agent_id", agentId);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showError("マイクが利用できません。iPhone の Safari から HTTPS の URL で開いているか確認してください。");
      return;
    }

    state.connecting = true;
    callBtn.disabled = true;
    setStatus("connecting", "マイクと接続を準備中…");

    try {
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

      const wsUrl = await resolveWebSocketUrl(agentId);
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        state.connecting = false;
        state.connected = true;
        callBtn.disabled = false;
        callBtn.textContent = "通話を終了";
        callBtn.classList.add("connected");
        setStatus("connected", "通話中（HRTF バイノーラル）");
        startMicStreaming();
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
            state.targetX = state.perTurnSide * (0.28 + Math.random() * 0.14);
            state.targetZ = -0.06 + (Math.random() - 0.5) * 0.16;
          }
        } else if (type === "user_transcript" && msg.user_transcription_event) {
          appendCaption("user", msg.user_transcription_event.user_transcript);
        }
      };

      ws.onerror = () => {
        showError("ElevenLabs への接続に失敗しました。Agent ID と公開設定（Authentication）を確認してください。");
      };

      ws.onclose = (ev) => {
        if (state.connecting) {
          showError(`接続できませんでした (code=${ev.code})。Agent が非公開（認証必須）になっていないか確認してください。`);
        }
        disconnectCall();
      };
    } catch (err) {
      showError(`起動エラー: ${err.message || err}`);
      disconnectCall();
    }
  }

  function startMicStreaming() {
    if (!audioCtx || !micStream) return;
    micSource = audioCtx.createMediaStreamSource(micStream);

    // 4096 samples at 48kHz ≈ 85ms chunks — reliable on all iOS Safari versions
    const bufferSize = 4096;
    micProcessor = audioCtx.createScriptProcessor(bufferSize, 1, 1);

    // Connect through silent gain so iOS Safari keeps processing without echoing mic to earphones
    const silentSink = audioCtx.createGain();
    silentSink.gain.value = 0.0;

    micProcessor.onaudioprocess = (ev) => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const inputData = ev.inputBuffer.getChannelData(0);
      let pcm16;
      if (state.micMuted) {
        const outLen = Math.floor(inputData.length / (audioCtx.sampleRate / inputSampleRate));
        pcm16 = new Int16Array(outLen);
      } else {
        pcm16 = downsampleToInt16(inputData, audioCtx.sampleRate, inputSampleRate);
      }
      ws.send(JSON.stringify({ user_audio_chunk: int16ToBase64(pcm16) }));
    };

    micSource.connect(micProcessor);
    micProcessor.connect(silentSink);
    silentSink.connect(audioCtx.destination);
  }

  function disconnectCall() {
    clearSleepTimer();
    releaseWakeLock();
    stopQueuedAgentAudio();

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
    setStatus("", "待機中（イヤホン推奨）");
  }

  // --- Free Offline HRTF Binaural Test Sound (0 credits) ---
  function startBinauralTest() {
    showError("");
    const ctx = ensureAudioContext();
    ctx.resume();

    // Soft breathy pink-noise + gentle warm harmonic pad to preview HRTF panning
    const sr = ctx.sampleRate;
    const buf = ctx.createBuffer(1, sr * 2, sr);
    const ch = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < ch.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      // Soft breathing LFO envelope
      const breath = 0.55 + 0.45 * Math.sin((2 * Math.PI * i) / (sr * 2));
      ch[i] = (b0 + b1 + b2) * 0.25 * breath;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.value = 1400;
    bandpass.Q.value = 0.7;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 280;
    const oscGain = ctx.createGain();
    oscGain.gain.value = 0.04;

    const testGain = ctx.createGain();
    testGain.gain.value = 0.65;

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
      state.targetX = -0.32;
      state.targetZ = -0.04;
    } else if (mode === "right") {
      state.targetX = 0.32;
      state.targetZ = -0.04;
    } else if (mode === "center") {
      state.targetX = 0.0;
      state.targetZ = -0.36;
    } else if (mode === "behind") {
      state.targetX = -0.26;
      state.targetZ = 0.24;
    }
  }

  presetButtons.forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
  });

  function updateFromPointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1; // -1..+1
    const ny = ((clientY - rect.top) / rect.height) * 2 - 1; // -1 (top/front) .. +1 (bottom/back)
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
  callBtn.addEventListener("click", () => {
    if (state.connected || state.connecting) {
      disconnectCall();
    } else {
      startCall();
    }
  });

  muteBtn.addEventListener("click", () => {
    state.micMuted = !state.micMuted;
    muteBtn.textContent = state.micMuted ? "ミュート中" : "マイクON";
    muteBtn.classList.toggle("muted", state.micMuted);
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

  dimBtn.addEventListener("click", () => {
    const isDim = document.body.classList.toggle("dim-mode");
    dimBtn.classList.toggle("active", isDim);
    dimBtn.textContent = isDim ? "戻す" : "暗くする";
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

    // Slow organic ear-to-ear drift around pillow when in drift mode
    if (state.mode === "drift") {
      state.driftPhase += dt * 0.28; // ~22s full calm cycle
      state.targetX = Math.sin(state.driftPhase) * 0.42;
      state.targetZ = -0.12 + Math.cos(state.driftPhase * 2) * 0.12;
    }

    // Smoothly glide position
    const lerp = Math.min(1, dt * 4.5);
    state.x += (state.targetX - state.x) * lerp;
    state.z += (state.targetZ - state.z) * lerp;

    applySpatialToAudio();

    // Update labels
    const dist = Math.hypot(state.x, state.z);
    posLabel.textContent = `位置: ${describePosition(state.x, state.z)}`;
    distLabel.textContent = `距離: ${dist.toFixed(2)}m`;

    // Measure live audio level for visual breathing orb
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

    // Soft radial backdrop
    const bgGrad = ctx2d.createRadialGradient(cx, cy, 20, cx, cy, w * 0.5);
    bgGrad.addColorStop(0, "#14192b");
    bgGrad.addColorStop(1, "#090b12");
    ctx2d.fillStyle = bgGrad;
    ctx2d.fillRect(0, 0, w, h);

    // Distance rings (0.35m ear-close, 0.7m, 1.05m)
    ctx2d.strokeStyle = "rgba(255, 255, 255, 0.06)";
    ctx2d.lineWidth = 2;
    for (const rMeters of [0.35, 0.7, 1.05]) {
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, rMeters * scale, 0, Math.PI * 2);
      ctx2d.stroke();
    }

    // Crosshairs
    ctx2d.beginPath();
    ctx2d.moveTo(cx, 24);
    ctx2d.lineTo(cx, h - 24);
    ctx2d.moveTo(24, cy);
    ctx2d.lineTo(w - 24, cy);
    ctx2d.stroke();

    // L / R labels
    ctx2d.fillStyle = "rgba(180, 192, 224, 0.45)";
    ctx2d.font = "600 22px -apple-system, sans-serif";
    ctx2d.textAlign = "center";
    ctx2d.fillText("L", 34, cy + 8);
    ctx2d.fillText("R", w - 34, cy + 8);
    ctx2d.font = "500 18px -apple-system, sans-serif";
    ctx2d.fillText("前", cx, 36);
    ctx2d.fillText("後ろ", cx, h - 18);

    // Listener head silhouette at center
    ctx2d.fillStyle = "#1b2136";
    ctx2d.strokeStyle = "rgba(139, 156, 246, 0.35)";
    ctx2d.lineWidth = 3;
    // Nose indicator (pointing up / front)
    ctx2d.beginPath();
    ctx2d.moveTo(cx - 10, cy - 34);
    ctx2d.lineTo(cx, cy - 48);
    ctx2d.lineTo(cx + 10, cy - 34);
    ctx2d.closePath();
    ctx2d.fill();
    // Ears
    ctx2d.beginPath();
    ctx2d.ellipse(cx - 38, cy, 8, 15, 0, 0, Math.PI * 2);
    ctx2d.ellipse(cx + 38, cy, 8, 15, 0, 0, Math.PI * 2);
    ctx2d.fill();
    // Head circle
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, 36, 0, Math.PI * 2);
    ctx2d.fill();
    ctx2d.stroke();

    // Voice orb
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

    // Dashed line from head to voice
    ctx2d.save();
    ctx2d.setLineDash([6, 6]);
    ctx2d.strokeStyle = "rgba(154, 171, 255, 0.35)";
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    ctx2d.moveTo(cx, cy);
    ctx2d.lineTo(ox, oy);
    ctx2d.stroke();
    ctx2d.restore();

    // Solid core orb
    ctx2d.fillStyle = state.connected ? "#b9c7ff" : "#8b9cf6";
    ctx2d.beginPath();
    ctx2d.arc(ox, oy, 18 + energy * 10, 0, Math.PI * 2);
    ctx2d.fill();
  }

  requestAnimationFrame(renderLoop);
})();
