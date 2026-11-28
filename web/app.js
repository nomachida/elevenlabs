/**
 * Binaural Sleep Agent — Near-Field ASMR Pseudo-Binaural Engine for ElevenLabs Agents.
 *
 * Features:
 * 1. Voice switching (default / toru_v3 / akari_v2) via ElevenLabs conversation_config_override.tts.voice_id
 * 2. Native ElevenLabs ASMR Relaxation Director (breaths, sighs, kisses, yawns, hums, shushes,
 *    and soothing Japanese ASMR onomatopoeia during silence, plus 1-tap ear-close cues)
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
  const contextMoodBadge = document.getElementById("contextMoodBadge");
  const contextLinkToggle = document.getElementById("contextLinkToggle");
  const clipUploadCategory = document.getElementById("clipUploadCategory");
  const fixedClipsInput = document.getElementById("fixedClipsInput");
  const fixedClipsSummary = document.getElementById("fixedClipsSummary");
  const preferFixedClipsToggle = document.getElementById("preferFixedClipsToggle");
  const fixedLoopBtn = document.getElementById("fixedLoopBtn");
  const clearClipsBtn = document.getElementById("clearClipsBtn");
  const autoIntervalSelect = document.getElementById("autoIntervalSelect");
  const cueLengthSelect = document.getElementById("cueLengthSelect");
  const airBridgeToggle = document.getElementById("airBridgeToggle");
  const usageStateBadge = document.getElementById("usageStateBadge");
  const usageTokensTotal = document.getElementById("usageTokensTotal");
  const usageTokensSplit = document.getElementById("usageTokensSplit");
  const usageElapsed = document.getElementById("usageElapsed");
  const usageAudioSec = document.getElementById("usageAudioSec");
  const usageTtsChars = document.getElementById("usageTtsChars");
  const usageTurns = document.getElementById("usageTurns");
  const usageCostYen = document.getElementById("usageCostYen");
  const usageSavedClips = document.getElementById("usageSavedClips");
  const captureSummaryBadge = document.getElementById("captureSummaryBadge");
  const captureAiOnlyToggle = document.getElementById("captureAiOnlyToggle");
  const exportCharSlugSelect = document.getElementById("exportCharSlugSelect");
  const saveSelectedTakesBtn = document.getElementById("saveSelectedTakesBtn");
  const downloadSelectedWavBtn = document.getElementById("downloadSelectedWavBtn");
  const exportYoruNeBundleBtn = document.getElementById("exportYoruNeBundleBtn");
  const capturedTakesList = document.getElementById("capturedTakesList");
  const cueButtons = Array.from(document.querySelectorAll(".cue-btn"));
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
  const natoriVoiceInput = document.getElementById("natoriVoiceInput");
  const hochiVoiceInput = document.getElementById("hochiVoiceInput");
  const rikaVoiceInput = document.getElementById("rikaVoiceInput");
  const voiceActiveLabel = document.getElementById("voiceActiveLabel");
  const voiceSelect = document.getElementById("voiceSelect");
  const toneAppliedBadge = document.getElementById("toneAppliedBadge");
  const tonePresetButtons = Array.from(document.querySelectorAll(".tone-pill"));
  const toneWhisperSlider = document.getElementById("toneWhisperSlider");
  const toneWhisperVal = document.getElementById("toneWhisperVal");
  const toneTempoSlider = document.getElementById("toneTempoSlider");
  const toneTempoVal = document.getElementById("toneTempoVal");
  const toneWarmthSlider = document.getElementById("toneWarmthSlider");
  const toneWarmthVal = document.getElementById("toneWarmthVal");
  const customToneInput = document.getElementById("customToneInput");
  const applyToneBtn = document.getElementById("applyToneBtn");
  const toneForcePerMsgToggle = document.getElementById("toneForcePerMsgToggle");
  const ttsOverrideToggle = document.getElementById("ttsOverrideToggle");
  const promptOverrideToggle = document.getElementById("promptOverrideToggle");
  const ttsSpeedSlider = document.getElementById("ttsSpeedSlider");
  const ttsSpeedVal = document.getElementById("ttsSpeedVal");
  const ttsStabilitySlider = document.getElementById("ttsStabilitySlider");
  const ttsStabilityVal = document.getElementById("ttsStabilityVal");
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
    tonePreset: "default",
    toneWhisper: 50, // 0 (whisper) -> 100 (clear)
    toneTempo: 40, // 0 (very slow) -> 100 (brisk)
    toneWarmth: 60, // 0 (cool) -> 100 (sweet/intimate)
    customToneNote: "",
    toneForcePerMsg: true,
    ttsOverrideEnabled: false,
    promptOverrideEnabled: false,
    ttsSpeed: 0.94,
    ttsStability: 0.42,
    autoStreamEnabled: true,
    contextLinked: true,
    preferFixedClips: true,
    fixedLoopRunning: false,
    autoInterval: "seamless", // seamless | relaxed | slow
    cueLength: "sparse", // sparse | balanced | dense
    airBridgeEnabled: true,
    captureAiOnly: true,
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
  let autoStreamTimer = null;
  let lastAutoPromptIdx = -1;
  let outputSampleRate = 16000;
  let inputSampleRate = 16000;
  let nextPlayTime = 0;
  let activeSources = [];
  let activeFixedClipSource = null;
  let activeFixedClipGain = null;
  let fixedLoopTimer = null;
  let airBridgeNodes = [];
  let testNodes = [];
  let usageTicker = null;
  let awaitingTurnResponse = false;
  let toneSyncTimer = null;

  // --- Conversation Tone & Speaking Style Customizer (Live contextual_update + Optional TTS Overrides) ---
  const TONE_PRESETS = {
    default: {
      label: "標準",
      whisper: 50,
      tempo: 45,
      warmth: 60,
      audioTags: "",
      directive: "",
    },
    whisper_sleep: {
      label: "超ささやき",
      whisper: 12,
      tempo: 18,
      warmth: 75,
      audioTags: "`[whispers]`, `[softly]`, `[exhales]`, `[sighs]`",
      directive: "極小声の完全ウィスパーボイス。全ての文頭に `[whispers]` か `[softly]` を入れ、息遣い `[exhales]` と長い間（……）を多用し、語尾を吐息に溶かしてください。",
    },
    downer_calm: {
      label: "ダウナー脱力",
      whisper: 35,
      tempo: 25,
      warmth: 50,
      audioTags: "`[sighs]`, `[exhales]`, `[softly]`",
      directive: "低めで気だるい脱力ダウナー演技。テンションを落とし、`[sighs]` や短い無言（……）を挟みながらボソボソとフラットにマイペースで話してください。",
    },
    sweet_pamper: {
      label: "甘々よしよし",
      whisper: 42,
      tempo: 35,
      warmth: 95,
      audioTags: "`[softly]`, `[giggles]`, `[sighs]`",
      directive: "とろけるように甘やかす優しい演技。語尾を柔らかく伸ばし、`[giggles]` や `[softly]` を混ぜてたっぷり褒めて甘やかしてください。",
    },
    energetic_close: {
      label: "明るめ雑談",
      whisper: 88,
      tempo: 80,
      warmth: 78,
      audioTags: "`[excited]`, `[laughs]`, `[giggles]`",
      directive: "これまでの静かな寝落ち口調を完全に解除し、明るく張りのある声で元気よく話してください！`[excited]` や `[giggles]` や「！」「？」を積極的につけ、抑揚を大きく表現してください。",
    },
    cool_adult: {
      label: "落ち着き大人",
      whisper: 60,
      tempo: 32,
      warmth: 45,
      audioTags: "`[exhales]`, `[chuckles]`",
      directive: "落ち着いた大人の包容力ある低めボイス。ささやきすぎず明瞭な落ち着いた声で、`[chuckles]` や静かな相槌を交えて余裕たっぷりに話してください。",
    },
    playful_tease: {
      label: "小悪魔耳元",
      whisper: 38,
      tempo: 62,
      warmth: 85,
      audioTags: "`[giggles]`, `[chuckles]`, `[whispers]`",
      directive: "いたずらっぽく緩急をつけた小悪魔演技。普通の会話声でからかった直後に `[whispers]` で急に耳元ささやきに落とすなど、声の強弱コントラストを極端につけてください。",
    },
    storyteller: {
      label: "朗読・子守唄",
      whisper: 48,
      tempo: 28,
      warmth: 65,
      audioTags: "`[softly]`, `[sighs]`, `[exhales]`",
      directive: "情景が浮かぶ芝居がかった穏やかな朗読調。感情の抑揚と間を丁寧に使い分け、語りかけるように話してください。",
    },
  };

  function describeWhisperAxis(v) {
    if (v <= 25) return "極小ウィスパー";
    if (v <= 45) return "息多めささやき";
    if (v <= 68) return "やわらか会話声";
    return "はっきりクリア";
  }

  function describeTempoAxis(v) {
    if (v <= 25) return "超ゆっくり・間多め";
    if (v <= 48) return "ゆったり";
    if (v <= 72) return "自然";
    return "テンポよく軽快";
  }

  function describeWarmthAxis(v) {
    if (v <= 28) return "静かクール";
    if (v <= 55) return "フレンドリー";
    if (v <= 78) return "穏やか寄り添い";
    return "超親密・甘め";
  }

  const BASE_NATURAL_CONVERSATION_RULES = [
    "・相手が言った言葉をそのまま言い直すオウム返し（例：「〇〇だったんだね」「〇〇してほしいんだね」）はせず、自然なリアクションや次の展開から話し始める。",
    "・毎回の返答末尾に、キャラクター口調を強調するためだけの定型的な締めの言葉や決まり文句を付けず、その場の会話の流れと自然な余韻を最優先する。",
  ].join("\n");

  function buildConversationToneDirective() {
    const preset = TONE_PRESETS[state.tonePreset] || TONE_PRESETS.default;
    const custom = (state.customToneNote || "").trim();
    const isCustomized =
      state.tonePreset !== "default" ||
      state.toneWhisper !== 50 ||
      state.toneTempo !== 40 ||
      state.toneWarmth !== 60 ||
      Boolean(custom);

    const parts = [
      "[会話品質の基本ルール（常時適用・この指示自体には返答しない）]",
      BASE_NATURAL_CONVERSATION_RULES,
    ];

    if (!isCustomized) {
      return parts.join("\n");
    }

    const axisTags = [];
    if (state.toneWhisper <= 35) axisTags.push("`[whispers]`", "`[exhales]`");
    else if (state.toneWhisper >= 75) axisTags.push("`[excited]`（ささやき禁止・張りのある声）");
    if (state.toneWarmth >= 80) axisTags.push("`[giggles]`", "`[softly]`");

    parts.push("[会話スタイル・演技上書き指示] デフォルトの平坦な話し方を解除し、次の声質・抑揚・感情タグをハッキリ違いが分かるレベルで演技してください。");
    if (preset.directive) {
      parts.push(`・演技スタイル: ${preset.directive}`);
    }
    if (preset.audioTags || axisTags.length > 0) {
      const mergedTags = [preset.audioTags, ...axisTags].filter(Boolean).join(", ");
      parts.push(`・発話テキスト内に必ず混ぜるElevenLabs音声タグ: ${mergedTags}`);
    }
    parts.push(
      `・声量/息遣い: ${describeWhisperAxis(state.toneWhisper)} / テンポ: ${describeTempoAxis(state.toneTempo)} / 距離感: ${describeWarmthAxis(state.toneWarmth)}`
    );
    if (custom) {
      parts.push(`・追加リクエスト（最優先）: ${custom}`);
    }
    return parts.join("\n");
  }

  function buildShortInlineTonePrefix() {
    const preset = TONE_PRESETS[state.tonePreset] || TONE_PRESETS.default;
    const custom = (state.customToneNote || "").trim();
    const isCustomized =
      state.tonePreset !== "default" ||
      state.toneWhisper !== 50 ||
      state.toneTempo !== 40 ||
      state.toneWarmth !== 60 ||
      Boolean(custom);

    const bits = ["オウム返し禁止・定型的な締め言葉なし・会話の流れ重視"];
    if (isCustomized) {
      if (preset.directive) bits.push(preset.directive);
      if (preset.audioTags) bits.push(`音声タグ(${preset.audioTags})を必ず文中に使用`);
      bits.push(`${describeWhisperAxis(state.toneWhisper)}・${describeTempoAxis(state.toneTempo)}・${describeWarmthAxis(state.toneWarmth)}`);
      if (custom) bits.push(custom);
    }
    return `[会話指示: ${bits.join(" / ")}]\n`;
  }

  function saveTonePrefs() {
    try {
      localStorage.setItem(
        "binaural_tone_prefs_v1",
        JSON.stringify({
          tonePreset: state.tonePreset,
          toneWhisper: state.toneWhisper,
          toneTempo: state.toneTempo,
          toneWarmth: state.toneWarmth,
          customToneNote: state.customToneNote,
          toneForcePerMsg: state.toneForcePerMsg,
          ttsOverrideEnabled: state.ttsOverrideEnabled,
          promptOverrideEnabled: state.promptOverrideEnabled,
          ttsSpeed: state.ttsSpeed,
          ttsStability: state.ttsStability,
        })
      );
    } catch (_) {}
  }

  function loadTonePrefs() {
    try {
      const raw = localStorage.getItem("binaural_tone_prefs_v1");
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.tonePreset && TONE_PRESETS[saved.tonePreset]) state.tonePreset = saved.tonePreset;
      if (typeof saved.toneWhisper === "number") state.toneWhisper = saved.toneWhisper;
      if (typeof saved.toneTempo === "number") state.toneTempo = saved.toneTempo;
      if (typeof saved.toneWarmth === "number") state.toneWarmth = saved.toneWarmth;
      if (typeof saved.customToneNote === "string") state.customToneNote = saved.customToneNote;
      if (typeof saved.toneForcePerMsg === "boolean") state.toneForcePerMsg = saved.toneForcePerMsg;
      if (typeof saved.ttsOverrideEnabled === "boolean") state.ttsOverrideEnabled = saved.ttsOverrideEnabled;
      if (typeof saved.promptOverrideEnabled === "boolean") state.promptOverrideEnabled = saved.promptOverrideEnabled;
      if (typeof saved.ttsSpeed === "number") state.ttsSpeed = saved.ttsSpeed;
      if (typeof saved.ttsStability === "number") state.ttsStability = saved.ttsStability;
    } catch (_) {}
  }

  function updateToneUi(justSentLive = false) {
    tonePresetButtons.forEach((b) => b.classList.toggle("active", b.dataset.tone === state.tonePreset));
    if (toneWhisperSlider) toneWhisperSlider.value = String(state.toneWhisper);
    if (toneWhisperVal) toneWhisperVal.textContent = describeWhisperAxis(state.toneWhisper);
    if (toneTempoSlider) toneTempoSlider.value = String(state.toneTempo);
    if (toneTempoVal) toneTempoVal.textContent = describeTempoAxis(state.toneTempo);
    if (toneWarmthSlider) toneWarmthSlider.value = String(state.toneWarmth);
    if (toneWarmthVal) toneWarmthVal.textContent = describeWarmthAxis(state.toneWarmth);
    if (customToneInput && document.activeElement !== customToneInput) {
      customToneInput.value = state.customToneNote;
    }
    if (toneForcePerMsgToggle) toneForcePerMsgToggle.checked = state.toneForcePerMsg;
    if (ttsOverrideToggle) ttsOverrideToggle.checked = state.ttsOverrideEnabled;
    if (promptOverrideToggle) promptOverrideToggle.checked = state.promptOverrideEnabled;
    if (ttsSpeedSlider) ttsSpeedSlider.value = String(Math.round(state.ttsSpeed * 100));
    if (ttsSpeedVal) ttsSpeedVal.textContent = `${state.ttsSpeed.toFixed(2)}x`;
    if (ttsStabilitySlider) ttsStabilitySlider.value = String(Math.round(state.ttsStability * 100));
    if (ttsStabilityVal) ttsStabilityVal.textContent = state.ttsStability.toFixed(2);

    if (toneAppliedBadge) {
      const presetLabel = (TONE_PRESETS[state.tonePreset] || TONE_PRESETS.default).label;
      if (justSentLive) {
        toneAppliedBadge.textContent = `${presetLabel} · 通話中反映 ✓`;
      } else {
        toneAppliedBadge.textContent = state.customToneNote ? `${presetLabel} + カスタム` : presetLabel;
      }
    }
  }

  function pushLiveToneContext(immediate = false) {
    if (toneSyncTimer) {
      clearTimeout(toneSyncTimer);
      toneSyncTimer = null;
    }
    const sendNow = () => {
      if (!state.connected || !ws || ws.readyState !== WebSocket.OPEN) return;
      const directive = buildConversationToneDirective();
      if (!directive) return;
      ws.send(JSON.stringify({ type: "contextual_update", text: directive }));
      updateToneUi(true);
    };
    if (immediate) {
      sendNow();
    } else {
      toneSyncTimer = setTimeout(sendNow, 350);
    }
  }
  let wakeLock = null;
  let sleepInterval = null;
  let sleepEndEpoch = 0;

  // --- AES-256-GCM Encrypted Config & Passcode Lock ---
  // Plaintext Agent/Voice IDs are never stored in the public repository;
  // they are decrypted client-side via Web Crypto (PBKDF2-SHA256 + AES-256-GCM).
  const ENCRYPTED_CONFIG = {
    iterations: 250000,
    salt: "Mn0ZzaXPoj45pUQ2mwOaRA==",
    iv: "1J/RyKqCY39BgmSR",
    data: "FyvTdJxFftyjPUHPv+RfGoByKppwzjQo2qOpq/UTueM/zyJF+UaWj1/Jy4+d94aIAaj7p+04DV2sXy3QNSVLbSPQhYAUY/HMiZhcxb6Bofs7mN1HpXzs9zVK2jgduE1eonvOy6fTZcQxRXvtBxser0hUgqXiQ3XqS/lPuxE9+55E+gLUmmxtnmXGl5gbavS/KDFqqpCVo1VnX5JUxOsIv+xCtgA0AERWsPhUUd+rKC5ni6298HWLF2q5lwCYP1Arfbq5/86ywuceCnU7g7sJHodruzNAKudCfHQIaTQ8pawj8uqh+IcTO3iiCLdEE3qg8u7Ylw==",
  };
  const UNLOCK_STORAGE_KEY = "binaural_unlocked_cfg_v3";
  const VOICE_INPUTS = {
    toru_v3: { el: toruVoiceInput, param: "toru_voice", storage: "binaural_toru_voice_id" },
    akari_v2: { el: akariVoiceInput, param: "akari_voice", storage: "binaural_akari_voice_id" },
    natori_v1: { el: natoriVoiceInput, param: "natori_voice", storage: "binaural_natori_voice_id" },
    hochi_1: { el: hochiVoiceInput, param: "hochi_voice", storage: "binaural_hochi_voice_id" },
    rika_v1: { el: rikaVoiceInput, param: "rika_voice", storage: "binaural_rika_voice_id" },
  };
  const VALID_VOICE_PRESETS = ["default", ...Object.keys(VOICE_INPUTS)];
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
    agentIdInput.value = fromUrlAgent || localStorage.getItem("binaural_agent_id") || cfg.agent_id || "";

    const voiceMap = cfg.voices || {};
    for (const [key, meta] of Object.entries(VOICE_INPUTS)) {
      const fromUrl = (urlParams.get(meta.param) || "").trim();
      const fromCfg = voiceMap[key] || cfg[meta.param] || "";
      meta.el.value = fromUrl || localStorage.getItem(meta.storage) || fromCfg;
    }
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
    localStorage.removeItem("binaural_unlocked_cfg_v1");
    localStorage.removeItem("binaural_agent_id");
    agentIdInput.value = "";
    for (const meta of Object.values(VOICE_INPUTS)) {
      localStorage.removeItem(meta.storage);
      meta.el.value = "";
    }
    updateVoiceUi();
    lockOverlay.classList.remove("hidden");
    passcodeInput.focus();
  }

  agentIdInput.addEventListener("change", () => localStorage.setItem("binaural_agent_id", agentIdInput.value.trim()));
  for (const meta of Object.values(VOICE_INPUTS)) {
    meta.el.addEventListener("change", () => localStorage.setItem(meta.storage, meta.el.value.trim()));
    meta.el.addEventListener("input", updateVoiceUi);
  }

  // Auto-unlock if this device previously unlocked v2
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
  if (VALID_VOICE_PRESETS.includes(initialVoicePreset)) {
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
    const meta = VOICE_INPUTS[state.voicePreset];
    return meta ? meta.el.value.trim() : "";
  }

  function updateVoiceUi() {
    voiceSelect.value = state.voicePreset;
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
    // Gentle safety limiter only — preserve full whisper-to-expressive vocal dynamics
    compressor.threshold.value = -3;
    compressor.knee.value = 12;
    compressor.ratio.value = 2.0;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.16;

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

  // --- Prototype Call Token & Usage Monitor (web/ only) ---
  const usage = {
    active: false,
    finalized: false,
    startEpoch: 0,
    endEpoch: 0,
    elapsedSec: 0,
    agentAudioSec: 0,
    savedClips: 0,
    savedAudioSec: 0,
    cueTurns: 0,
    chatTurns: 0,
    ttsChars: 0,
    inputTokens: 0,
    outputTokens: 0,
    rollingHistoryTokens: 0,
  };

  function estimateTokensJa(text) {
    if (!text) return 0;
    const clean = String(text).trim();
    if (!clean) return 0;
    // Japanese/mixed text averages ~1.35 tokens per character
    return Math.max(1, Math.round(clean.length * 1.35));
  }

  function formatMmSs(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  function updateUsageUi() {
    if (!usageTokensTotal) return;
    const totalTok = usage.inputTokens + usage.outputTokens;
    const elapsedMin = usage.elapsedSec / 60;
    // ElevenLabs Agents standard ~$0.09/min (~13.5 JPY/min), with 95% discount during >10s silence
    const activeSec = Math.min(usage.elapsedSec, usage.agentAudioSec + (usage.cueTurns + usage.chatTurns) * 3.5);
    const quietSec = Math.max(0, usage.elapsedSec - activeSec);
    const estYen = (activeSec / 60) * 13.5 + (quietSec / 60) * 1.2;

    usageTokensTotal.textContent = `${totalTok.toLocaleString()} tok`;
    usageTokensSplit.textContent = `入 ${usage.inputTokens.toLocaleString()} / 出 ${usage.outputTokens.toLocaleString()}`;
    usageElapsed.textContent = formatMmSs(usage.elapsedSec);
    usageAudioSec.textContent = `音声 ${formatMmSs(usage.agentAudioSec)}`;
    usageTtsChars.textContent = `${usage.ttsChars.toLocaleString()} 文字`;
    usageTurns.textContent = `自動 ${usage.cueTurns} / 会話 ${usage.chatTurns}`;
    usageCostYen.textContent = `¥${estYen.toFixed(1)}`;
    usageSavedClips.textContent = `固定節約 ${usage.savedClips}回`;

    if (usageStateBadge) {
      if (usage.active) {
        usageStateBadge.textContent = `計測中 (${elapsedMin.toFixed(1)}分)`;
        usageStateBadge.className = "usage-badge live";
      } else if (usage.finalized) {
        usageStateBadge.textContent = "通話終了・確定";
        usageStateBadge.className = "usage-badge final";
      } else {
        usageStateBadge.textContent = "待機中";
        usageStateBadge.className = "usage-badge";
      }
    }
  }

  function startUsageSession() {
    stopUsageTicker();
    usage.active = true;
    usage.finalized = false;
    usage.startEpoch = Date.now();
    usage.endEpoch = 0;
    usage.elapsedSec = 0;
    usage.agentAudioSec = 0;
    usage.savedClips = 0;
    usage.savedAudioSec = 0;
    usage.cueTurns = 0;
    usage.chatTurns = 0;
    usage.ttsChars = 0;
    usage.inputTokens = 0;
    usage.outputTokens = 0;
    usage.rollingHistoryTokens = 320; // Estimated base Agent system prompt tokens
    updateUsageUi();
    usageTicker = setInterval(() => {
      if (!usage.active) return;
      usage.elapsedSec = (Date.now() - usage.startEpoch) / 1000;
      updateUsageUi();
    }, 1000);
  }

  function stopUsageTicker() {
    if (usageTicker) {
      clearInterval(usageTicker);
      usageTicker = null;
    }
  }

  function finalizeUsageSession() {
    if (!usage.active) return;
    stopUsageTicker();
    usage.active = false;
    usage.finalized = true;
    usage.endEpoch = Date.now();
    usage.elapsedSec = (usage.endEpoch - usage.startEpoch) / 1000;
    updateUsageUi();

    const totalTok = usage.inputTokens + usage.outputTokens;
    appendCaption(
      "agent",
      `[計測結果] 通話 ${formatMmSs(usage.elapsedSec)} / AI音声 ${formatMmSs(usage.agentAudioSec)} / 推定 ${totalTok.toLocaleString()} tok (TTS ${usage.ttsChars}文字)`
    );
  }

  function recordUserTurnUsage(text, isAutoCue = false) {
    if (!usage.active) return;
    const msgTok = estimateTokensJa(text);
    // LLM reads system prompt + rolling history + new message on each turn
    usage.inputTokens += Math.min(3500, usage.rollingHistoryTokens) + msgTok;
    usage.rollingHistoryTokens = Math.min(3500, usage.rollingHistoryTokens + msgTok);
    if (isAutoCue) {
      usage.cueTurns += 1;
    } else {
      usage.chatTurns += 1;
    }
    updateUsageUi();
  }

  function recordAgentTurnUsage(text) {
    if (!usage.active || !text) return;
    const outTok = estimateTokensJa(text);
    usage.outputTokens += outTok;
    usage.rollingHistoryTokens = Math.min(3500, usage.rollingHistoryTokens + outTok);
    usage.ttsChars += String(text).length;
    updateUsageUi();
  }

  function recordExactTokenUsageIfProvided(msg) {
    if (!usage.active || !msg) return;
    const u = msg.usage || msg.token_usage || msg.agent_response_event?.usage;
    if (!u) return;
    if (typeof u.input_tokens === "number") usage.inputTokens = u.input_tokens;
    if (typeof u.output_tokens === "number") usage.outputTokens = u.output_tokens;
    updateUsageUi();
  }

  // --- Ultra-Subtle Room-Air Bridge (eliminates abrupt digital silence cuts between ASMR turns) ---
  function startAirBridge() {
    stopAirBridge();
    if (!state.airBridgeEnabled || !state.connected) return;
    const ctx = ensureAudioContext();
    const sr = ctx.sampleRate;
    const buf = ctx.createBuffer(1, sr * 5, sr);
    const ch = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < ch.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.025;
      b1 = 0.985 * b1 + w * 0.028;
      b2 = 0.950 * b2 + w * 0.036;
      const swell = 0.65 + 0.35 * Math.sin((2 * Math.PI * i) / (sr * 5.0));
      ch[i] = (b0 + b1 + b2) * 0.012 * swell; // Ultra-quiet warm bedroom air (-42 to -46 dBFS)
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1100;

    const g = ctx.createGain();
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.55, now + 0.8);

    src.connect(lp);
    lp.connect(g);
    g.connect(inputBus);
    src.start(now);
    airBridgeNodes = [src, lp, g];
  }

  function stopAirBridge() {
    for (const node of airBridgeNodes) {
      try {
        if (node.stop) node.stop();
        node.disconnect();
      } catch (_) {}
    }
    airBridgeNodes = [];
  }

  // --- Native ElevenLabs ASMR Relaxation Director (45 rich non-repeating textures across 6 categories) ---
  const ASMR_TEXTURE_POOLS = {
    breath: [
      { theme: "耳元でゆっくり穏やかな寝息と温かい吐息（すぅ……、ふぅ……）", tags: "`[sighs]`, `[exhales]`" },
      { theme: "眠りを誘う深い呼吸のリズム（すぅー……、ふぅー……、息の抜け感）", tags: "`[exhales]`, `[softly]`" },
      { theme: "うとうとまどろむ静かな寝息と小さな喉の音（すぅ……、ん……、ふぅ……）", tags: "`[exhales]`, `[gulps]`" },
      { theme: "隣で一緒に深呼吸を合わせる静かな息遣い（すぅ……、ゆっくり吐いて……、ふぅ……）", tags: "`[exhales]`, `[whispers]`" },
      { theme: "枕に顔をうずめるような柔らかくくぐもった寝息（ん……、すぅ……、はぁ……）", tags: "`[softly]`, `[sighs]`" },
      { theme: "耳たぶに温かい息がそっとかかる緩やかな吐息（ふぅ……、はぁ……）", tags: "`[exhales]`, `[whispers]`" },
      { theme: "もうすぐ眠りに落ちそうな途切れ途切れの浅い寝息（すぅ……、んぅ……）", tags: "`[softly]`, `[exhales]`" },
      { theme: "肩の力がすっと抜ける長い安堵のため息（はぁ……、ふぅ……、楽にして……）", tags: "`[sighs]`, `[softly]`" },
    ],
    koshi: [
      { theme: "竹の耳かきでゆっくり優しくかく音（こし……、かりっ……、こしこし……）", tags: "`[whispers]`" },
      { theme: "ふわふわの梵天で耳の入り口をくすぐる音（ふさふさ……、ふわっ……、さわ……）", tags: "`[whispers]`, `[softly]`" },
      { theme: "柔らかい綿棒で耳の中をくるくる撫でる音（くるくる……、こし……、ぬり……）", tags: "`[whispers]`" },
      { theme: "繊細な耳元タッピングと乾いたかすれ音（かさ……、とんとん……、しゃり……）", tags: "`[whispers]`" },
      { theme: "羽根で耳の輪郭をそっとなぞるくすぐったい音（ふわぁ……、こしょ……、さらさら……）", tags: "`[whispers]`, `[exhales]`" },
      { theme: "奥の方を慎重にゆっくりかき出す落ち着いた耳掃除（かり……、ざくっ……、ゆっくりね……）", tags: "`[whispers]`, `[softly]`" },
      { theme: "耳たぶを指先で優しくこすって温める音（すりすり……、くしゅっ……、あったかいね……）", tags: "`[whispers]`, `[sighs]`" },
      { theme: "細かいブラシで耳まわりを払い落とす軽い音（さっ……、さらっ……、ふわ……）", tags: "`[whispers]`" },
    ],
    sasu: [
      { theme: "頭をゆっくり撫でる優しい労わり（なでなで……、よしよし……、えらいね……）", tags: "`[whispers]`, `[softly]`" },
      { theme: "こめかみや首筋をゆっくりほぐす音（もみもみ……、くるくる……、力抜いて……）", tags: "`[whispers]`, `[sighs]`" },
      { theme: "背中を優しくさすって寝かしつける音（さすさす……、とんとん……、ぽんぽん……）", tags: "`[whispers]`" },
      { theme: "頬をそっと包み込んで撫でる温かい音（ふわっ……、なで……、大丈夫だよ……）", tags: "`[softly]`, `[exhales]`" },
      { theme: "髪を指でゆっくり梳かす穏やかな音（さらさら……、すーっ……、いい子……）", tags: "`[whispers]`, `[softly]`" },
      { theme: "疲れた肩をそっと押して労わる静かな音（ぎゅっ……、ふぅ……、今日も頑張ったね……）", tags: "`[sighs]`, `[whispers]`" },
      { theme: "手のひらで耳を優しく覆って温める音（ぎゅー……、あったかい……、すぅ……）", tags: "`[softly]`, `[exhales]`" },
      { theme: "お布団を肩まで掛け直してとんとんする音（とんとん……、ぽん……、ぬくぬく……）", tags: "`[whispers]`, `[softly]`" },
    ],
    kiss: [
      { theme: "耳元にそっと触れるやさしいキス音と吐息（ちゅ……、ん……、ふぅ……）", tags: "`[whispers]`, `[kisses]`" },
      { theme: "耳元ではじける炭酸泡の心地よい音（しゅわ……、ぷちぷち……、ふわぁ……）", tags: "`[whispers]`" },
      { theme: "温かいオイルを耳元になじませるしっとり音（とろっ……、ぬりぬり……、ぽた……）", tags: "`[whispers]`, `[softly]`" },
      { theme: "耳のそばにぴとっと寄り添う甘い吐息（ぴとっ……、ん……、ここだよ……）", tags: "`[whispers]`, `[exhales]`" },
      { theme: "頬やおでこへの優しいおやすみキス音（ちゅっ……、おやすみ……、ふふ……）", tags: "`[kisses]`, `[softly]`" },
      { theme: "保湿クリームを耳たぶにゆっくり伸ばす柔らかな音（しっとり……、くるくる……、とろとろ……）", tags: "`[whispers]`, `[softly]`" },
      { theme: "甘く寄り添う小さなリップ音と吐息（んっ……、ちゅ……、すぅ……）", tags: "`[kisses]`, `[exhales]`" },
    ],
    hum: [
      { theme: "安心させる静かな「しーっ」と低いハミング（しー……、んん〜……）", tags: "`[shushes]`, `[hums]`" },
      { theme: "子守唄のように途切れ途切れの鼻歌と吐息（ん〜……、らら……、ふぅ……）", tags: "`[hums]`, `[sighs]`" },
      { theme: "夜の温もりを感じるごく短い単語と吐息（あったかい……、しずか……、大丈夫……）", tags: "`[whispers]`, `[exhales]`" },
      { theme: "雨音に溶けるような単調で眠いハミング（んー……、ん〜……、すぅ……）", tags: "`[hums]`, `[softly]`" },
      { theme: "心臓の鼓動をなぞるようなゆっくりした低い鼻歌（ん……、んー……、ゆっくり……）", tags: "`[hums]`, `[exhales]`" },
      { theme: "不安を静かにほどく「しーっ、もう考えなくていいよ」の短い囁き", tags: "`[shushes]`, `[whispers]`" },
      { theme: "眠りのリズムを刻むごく小さな子守唄ハミング（ら〜……、ふぅ……、ん〜……）", tags: "`[hums]`, `[softly]`" },
    ],
    yawn: [
      { theme: "眠そうな小さなあくびと力が抜ける吐息（ふぁ……、んん……、ふぅ……）", tags: "`[yawns]`, `[sighs]`" },
      { theme: "くすっと優しい小さな笑い声と柔らかい息遣い（ふふ……、んふ……、すぅ……）", tags: "`[giggles]`, `[whispers]`" },
      { theme: "隣で一緒に眠り落ちそうな穏やかなうとうと音（ん……、すぅ……、もう眠いね……）", tags: "`[softly]`, `[exhales]`" },
      { theme: "まぶたが重くなるのをそっと見守る囁き（目、閉じて……、すぅ……、そのまま……）", tags: "`[whispers]`, `[exhales]`" },
      { theme: "こっくり舟を漕ぐような小さな吐息とあくび（ふぁぁ……、ん……、あったかいね……）", tags: "`[yawns]`, `[softly]`" },
      { theme: "夢の入り口へ誘うごく静かなおやすみの声（おやすみ……、ふぅ……、すぅ……）", tags: "`[softly]`, `[sighs]`" },
      { theme: "もう何も考えず溶けていくような脱力の息音（はぁ……、んぅ……、すぅ……）", tags: "`[exhales]`, `[softly]`" },
    ],
  };

  const EAR_SPOTS = [
    { label: "左耳のすぐそば", x: -0.26, z: -0.02 },
    { label: "右耳のすぐそば", x: 0.26, z: -0.02 },
    { label: "左耳の少しうしろ", x: -0.29, z: 0.08 },
    { label: "右耳の少しうしろ", x: 0.29, z: 0.08 },
    { label: "左耳にとても近い位置", x: -0.24, z: -0.05 },
    { label: "右耳にとても近い位置", x: 0.24, z: -0.05 },
  ];

  // Context-Aware Hybrid ASMR Director (shared engine in ./asmr_director.js)
  const DirectorLib = window.YoruNeAsmrDirector;
  const RecorderLib = window.YoruNeClipRecorder;
  const asmrDirector = new DirectorLib.ContextAsmrDirector();
  const fixedClipsByCategory = {
    breath: [],
    koshi: [],
    sasu: [],
    kiss: [],
    hum: [],
    yawn: [],
  };
  let nextFixedClipId = 1;
  let earSpotIdx = 0;

  // --- AI-Only Turn Take Recorder & IndexedDB Library ---
  const capturedTakes = []; // newest first: { id, text, category, voicePreset, tonePreset, sampleRate, durationMs, wavBuffer, selected, saved, createdAt }
  let currentTurnCapture = null;
  let lastFinalizedTake = null;

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);
  }

  function registerTakeInFixedLibrary(take) {
    const cat = DirectorLib.CATEGORIES.includes(take.category) ? take.category : "breath";
    // Remove previous entry if category changed
    for (const c of DirectorLib.CATEGORIES) {
      fixedClipsByCategory[c] = fixedClipsByCategory[c].filter((item) => item.id !== take.id);
    }
    fixedClipsByCategory[cat].push({
      id: take.id,
      title: RecorderLib.buildClipTitleFromText(take.text, cat, 1),
      wavBuffer: take.wavBuffer,
      buffer: null,
      saved: true,
    });
    updateFixedClipsSummaryUi();
  }

  function removeTakeFromFixedLibrary(takeId) {
    for (const c of DirectorLib.CATEGORIES) {
      fixedClipsByCategory[c] = fixedClipsByCategory[c].filter((item) => item.id !== takeId);
    }
    updateFixedClipsSummaryUi();
  }

  function renderCapturedTakesUi() {
    if (!capturedTakesList) return;
    const savedCount = capturedTakes.filter((t) => t.saved).length;
    if (captureSummaryBadge) {
      captureSummaryBadge.textContent = `採取 ${capturedTakes.length} / 保存 ${savedCount}`;
    }

    if (capturedTakes.length === 0) {
      capturedTakesList.innerHTML =
        '<div class="hint">通話中に ElevenLabs が返答すると、AI 音声だけがここに1ターンずつ溜まります。良いセリフを選んで保存すると次回から 0 クレジットで再利用＆YoruNe へ転用できます。</div>';
      return;
    }

    capturedTakesList.innerHTML = "";
    for (const take of capturedTakes) {
      const row = document.createElement("div");
      row.className = "take-row" + (take.saved ? " is-saved" : "");

      const top = document.createElement("div");
      top.className = "take-top";

      const chk = document.createElement("input");
      chk.type = "checkbox";
      chk.checked = Boolean(take.selected);
      chk.addEventListener("change", () => {
        take.selected = chk.checked;
      });

      const textEl = document.createElement("div");
      textEl.className = "take-text";
      textEl.textContent = take.text || "(音声テイク・テキスト待機/なし)";

      top.appendChild(chk);
      top.appendChild(textEl);

      const meta = document.createElement("div");
      meta.className = "take-meta";

      const info = document.createElement("span");
      const secStr = `${(take.durationMs / 1000).toFixed(1)}s`;
      info.innerHTML = `${take.voicePreset} · ${secStr}` + (take.saved ? ' · <span class="take-saved-tag">固定保存済(0cr)</span>' : "");

      const controls = document.createElement("div");
      controls.className = "take-controls";

      const catSelect = document.createElement("select");
      catSelect.className = "mini-select";
      for (const cat of DirectorLib.CATEGORIES) {
        const opt = document.createElement("option");
        opt.value = cat;
        opt.textContent = DirectorLib.CATEGORY_META[cat].shortLabel;
        if (cat === take.category) opt.selected = true;
        catSelect.appendChild(opt);
      }
      catSelect.addEventListener("change", async () => {
        take.category = catSelect.value;
        if (take.saved) {
          registerTakeInFixedLibrary(take);
          await RecorderLib.saveClipToDb({
            id: take.id,
            text: take.text,
            category: take.category,
            voicePreset: take.voicePreset,
            tonePreset: take.tonePreset,
            sampleRate: take.sampleRate,
            durationMs: take.durationMs,
            wavBuffer: take.wavBuffer,
            createdAt: take.createdAt,
          }).catch(() => {});
        }
      });

      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "take-icon-btn";
      playBtn.textContent = "▶";
      playBtn.title = "バイノーラル試聴 (0クレジット)";
      playBtn.addEventListener("click", () => {
        playFixedClip(
          { id: take.id, title: RecorderLib.buildClipTitleFromText(take.text, take.category, 1), wavBuffer: take.wavBuffer, buffer: null },
          take.category
        ).catch((err) => showError(`試聴エラー: ${err.message || err}`));
      });

      const dlBtn = document.createElement("button");
      dlBtn.type = "button";
      dlBtn.className = "take-icon-btn";
      dlBtn.textContent = "WAV";
      dlBtn.title = "単体WAV保存";
      dlBtn.addEventListener("click", () => {
        const fname = RecorderLib.buildYoruNeFilename({
          voicePreset: take.voicePreset,
          category: take.category,
          index: 1,
          ext: "wav",
        });
        triggerBlobDownload(new Blob([take.wavBuffer], { type: "audio/wav" }), fname);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "take-icon-btn";
      delBtn.textContent = "✕";
      delBtn.title = "削除";
      delBtn.addEventListener("click", async () => {
        const idx = capturedTakes.indexOf(take);
        if (idx >= 0) capturedTakes.splice(idx, 1);
        if (take.saved) {
          removeTakeFromFixedLibrary(take.id);
          await RecorderLib.deleteClipFromDb(take.id).catch(() => {});
        }
        renderCapturedTakesUi();
      });

      controls.appendChild(catSelect);
      controls.appendChild(playBtn);
      controls.appendChild(dlBtn);
      controls.appendChild(delBtn);

      meta.appendChild(info);
      meta.appendChild(controls);

      row.appendChild(top);
      row.appendChild(meta);
      capturedTakesList.appendChild(row);
    }
  }

  function flushCurrentTurnCapture() {
    if (!currentTurnCapture) return;
    if (currentTurnCapture.finalizeTimer) {
      clearTimeout(currentTurnCapture.finalizeTimer);
      currentTurnCapture.finalizeTimer = null;
    }
    const cap = currentTurnCapture;
    currentTurnCapture = null;

    const merged = RecorderLib.concatInt16Chunks(cap.chunks);
    const durationMs = (merged.length / cap.sampleRate) * 1000;
    if (durationMs < 250) return; // Ignore tiny noise blips

    const wavBuffer = RecorderLib.encodePcm16ToWavBuffer(merged, cap.sampleRate);
    const take = {
      id: `take-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: cap.text || "",
      category: cap.category || asmrDirector.primaryCategory || "breath",
      voicePreset: cap.voicePreset || state.voicePreset,
      tonePreset: cap.tonePreset || state.tonePreset,
      sampleRate: cap.sampleRate,
      durationMs: Math.round(durationMs),
      wavBuffer,
      selected: false,
      saved: false,
      createdAt: Date.now(),
    };
    capturedTakes.unshift(take);
    lastFinalizedTake = take;

    // Keep at most 25 unsaved session takes in RAM; saved takes stay intact
    let unsavedCount = 0;
    for (let i = capturedTakes.length - 1; i >= 0; i--) {
      if (!capturedTakes[i].saved) {
        unsavedCount += 1;
        if (unsavedCount > 25) capturedTakes.splice(i, 1);
      }
    }
    renderCapturedTakesUi();
  }

  function appendAgentPcmToCapture(pcm16) {
    if (!state.captureAiOnly || !RecorderLib) return;
    if (!currentTurnCapture) {
      currentTurnCapture = {
        chunks: [],
        sampleRate: outputSampleRate,
        text: "",
        category: asmrDirector.primaryCategory || "breath",
        voicePreset: state.voicePreset,
        tonePreset: state.tonePreset,
        finalizeTimer: null,
      };
    }
    currentTurnCapture.chunks.push(pcm16);
    if (currentTurnCapture.finalizeTimer) clearTimeout(currentTurnCapture.finalizeTimer);
    currentTurnCapture.finalizeTimer = setTimeout(() => {
      flushCurrentTurnCapture();
    }, 950);
  }

  function attachTextToCapture(agentText) {
    if (!state.captureAiOnly || !agentText) return;
    if (currentTurnCapture) {
      currentTurnCapture.text = currentTurnCapture.text ? `${currentTurnCapture.text} ${agentText}` : agentText;
      return;
    }
    if (lastFinalizedTake && !lastFinalizedTake.text && Date.now() - lastFinalizedTake.createdAt < 3500) {
      lastFinalizedTake.text = agentText;
      renderCapturedTakesUi();
    }
  }

  async function loadSavedTakesFromDb() {
    if (!RecorderLib) return;
    const rows = await RecorderLib.loadAllClipsFromDb();
    rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    for (const r of rows) {
      if (!r || !r.wavBuffer) continue;
      const take = { ...r, selected: false, saved: true };
      capturedTakes.push(take);
      registerTakeInFixedLibrary(take);
    }
    renderCapturedTakesUi();
  }

  function getTotalFixedClipCount() {
    return Object.values(fixedClipsByCategory).reduce((acc, list) => acc + list.length, 0);
  }

  function updateContextBadgeUi(customLabel = null) {
    const summary = asmrDirector.getSummary();
    if (contextMoodBadge) {
      contextMoodBadge.textContent = customLabel || summary.reason || `文脈連動: ${summary.label}`;
    }
    cueButtons.forEach((btn) => {
      const cat = btn.dataset.cue;
      btn.classList.toggle("active-mood", state.contextLinked && cat === summary.primaryCategory);
      btn.classList.toggle("has-fixed", Boolean(fixedClipsByCategory[cat] && fixedClipsByCategory[cat].length > 0));
    });
  }

  function updateFixedClipsSummaryUi() {
    const total = getTotalFixedClipCount();
    if (!fixedClipsSummary) return;
    if (total === 0) {
      fixedClipsSummary.textContent = "未読込（現在は会話連動の AI 演出で自動再生します）";
    } else {
      const parts = DirectorLib.CATEGORIES
        .filter((cat) => fixedClipsByCategory[cat].length > 0)
        .map((cat) => `${DirectorLib.CATEGORY_META[cat].shortLabel}:${fixedClipsByCategory[cat].length}`);
      fixedClipsSummary.textContent = `読込済: 計${total}本 [${parts.join(" / ")}]`;
    }
    updateContextBadgeUi();
  }

  function applySpatialHint(spatialHint) {
    if (!spatialHint || !state.contextLinked) return;
    if (spatialHint.mode === "drift") {
      setMode("drift");
      return;
    }
    if (spatialHint.pos) {
      state.mode = spatialHint.mode || "manual";
      presetButtons.forEach((b) => b.classList.toggle("active", b.dataset.mode === state.mode));
      state.targetX = spatialHint.pos.x;
      state.targetZ = spatialHint.pos.z;
      return;
    }
    if (spatialHint.deltaRadius) {
      const r = Math.max(0.16, Math.hypot(state.targetX, state.targetZ));
      const nextR = Math.max(0.18, Math.min(0.95, r + spatialHint.deltaRadius));
      const scale = nextR / r;
      state.mode = "manual";
      presetButtons.forEach((b) => b.classList.remove("active"));
      state.targetX *= scale;
      state.targetZ *= scale;
    }
  }

  function handleConversationContext(role, text) {
    const result = asmrDirector.observeUtterance(role, text);
    if (result.spatialHint && state.contextLinked) {
      applySpatialHint(result.spatialHint);
      updateContextBadgeUi(`空間連動: ${result.spatialHint.label} / ${result.summary.shortLabel}`);
    } else {
      updateContextBadgeUi();
    }
  }

  function clearFixedLoopTimer() {
    if (fixedLoopTimer) {
      clearTimeout(fixedLoopTimer);
      fixedLoopTimer = null;
    }
  }

  function stopFixedClip(fadeSec = 0.16) {
    const src = activeFixedClipSource;
    const gain = activeFixedClipGain;
    activeFixedClipSource = null;
    activeFixedClipGain = null;
    if (!src) return;
    src.onended = null;
    if (audioCtx && gain && fadeSec > 0) {
      const now = audioCtx.currentTime;
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
        gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
        setTimeout(() => {
          try { src.stop(); } catch (_) {}
          try { src.disconnect(); gain.disconnect(); } catch (_) {}
        }, Math.ceil(fadeSec * 1000) + 30);
      } catch (_) {
        try { src.stop(); } catch (__) {}
      }
    } else {
      try { src.stop(); } catch (_) {}
      try { src.disconnect(); if (gain) gain.disconnect(); } catch (_) {}
    }
  }

  async function playFixedClip(clip, category, optionalPos = null) {
    if (!clip) return;
    stopBinauralTest();
    stopFixedClip(0.12);

    const ctx = ensureAudioContext();
    await ctx.resume();

    if (optionalPos && (state.mode === "per-turn" || state.mode === "drift")) {
      state.targetX = optionalPos.x;
      state.targetZ = optionalPos.z;
    }

    if (!clip.buffer) {
      const arrBuf = clip.wavBuffer ? clip.wavBuffer : await clip.file.arrayBuffer();
      clip.buffer = await ctx.decodeAudioData(arrBuf.slice(0));
    }

    const src = ctx.createBufferSource();
    src.buffer = clip.buffer;

    const clipGain = ctx.createGain();
    const now = ctx.currentTime;
    clipGain.gain.setValueAtTime(0.0001, now);
    clipGain.gain.linearRampToValueAtTime(0.95, now + 0.18);

    src.connect(clipGain);
    clipGain.connect(inputBus);

    activeFixedClipSource = src;
    activeFixedClipGain = clipGain;

    src.onended = () => {
      if (activeFixedClipSource === src) {
        activeFixedClipSource = null;
        activeFixedClipGain = null;
      }
      try {
        src.disconnect();
        clipGain.disconnect();
      } catch (_) {}

      if (state.fixedLoopRunning) {
        scheduleNextFixedLoopTurn();
      } else if (state.connected && state.autoStreamEnabled) {
        scheduleNextAutoStreamTurn();
      }
    };

    src.start(now);
    if (usage.active) {
      usage.savedClips += 1;
      usage.savedAudioSec += clip.buffer ? clip.buffer.duration : 0;
      updateUsageUi();
    }
    const meta = DirectorLib.CATEGORY_META[category] || DirectorLib.CATEGORY_META.breath;
    updateContextBadgeUi(`固定再生 (0cr): ${meta.shortLabel} - ${clip.title}`);
  }

  function getAutoDelayMs() {
    let minMs = 1200;
    let maxMs = 3200;
    if (state.autoInterval === "relaxed") {
      minMs = 3500;
      maxMs = 6500;
    } else if (state.autoInterval === "slow") {
      minMs = 7500;
      maxMs = 13000;
    }
    return minMs + Math.random() * (maxMs - minMs);
  }

  function scheduleNextFixedLoopTurn() {
    clearFixedLoopTimer();
    if (!state.fixedLoopRunning) return;
    if (getTotalFixedClipCount() === 0) {
      stopFixedLoopMode();
      return;
    }
    const delayMs = Math.max(1800, getAutoDelayMs() * 0.45);
    fixedLoopTimer = setTimeout(() => {
      if (!state.fixedLoopRunning || activeFixedClipSource) return;
      const selection = asmrDirector.selectNextTurn({
        fixedClipsByCategory,
        nativePools: ASMR_TEXTURE_POOLS,
        preferFixedClips: true,
      });
      const spot = EAR_SPOTS[earSpotIdx % EAR_SPOTS.length];
      earSpotIdx += 1;

      if (selection.source === "fixed_clip") {
        playFixedClip(selection.clip, selection.category, { x: spot.x, z: spot.z }).catch((err) => {
          showError(`固定クリップ再生エラー: ${err.message || err}`);
        });
      } else {
        // Pick from any loaded category if selected category has no clip yet
        const anyCat = DirectorLib.CATEGORIES.find((c) => fixedClipsByCategory[c].length > 0);
        if (anyCat) {
          const list = fixedClipsByCategory[anyCat];
          const clip = list[Math.floor(Math.random() * list.length)];
          playFixedClip(clip, anyCat, { x: spot.x, z: spot.z }).catch((err) => {
            showError(`固定クリップ再生エラー: ${err.message || err}`);
          });
        }
      }
    }, delayMs);
  }

  function startFixedLoopMode() {
    if (getTotalFixedClipCount() === 0) {
      showError("先に詳細設定から固定 ASMR 音声ファイル（MP3/WAV等）を 1 本以上読み込んでください。");
      return;
    }
    showError("");
    stopBinauralTest();
    clearFixedLoopTimer();
    stopFixedClip(0.12);
    state.fixedLoopRunning = true;
    fixedLoopBtn.textContent = "固定音声ループを停止";
    fixedLoopBtn.classList.add("active");
    setStatus("connected", "固定バイノーラル ASMR 再生中（0クレジット）");

    const anyCat =
      fixedClipsByCategory[asmrDirector.primaryCategory]?.length > 0
        ? asmrDirector.primaryCategory
        : DirectorLib.CATEGORIES.find((c) => fixedClipsByCategory[c].length > 0);
    if (anyCat) {
      const list = fixedClipsByCategory[anyCat];
      playFixedClip(list[0], anyCat).catch((err) => {
        showError(`固定クリップ再生エラー: ${err.message || err}`);
      });
    }
  }

  function stopFixedLoopMode() {
    state.fixedLoopRunning = false;
    clearFixedLoopTimer();
    stopFixedClip(0.16);
    if (fixedLoopBtn) {
      fixedLoopBtn.textContent = "固定音声のみで再生 (0クレジット)";
      fixedLoopBtn.classList.remove("active");
    }
    if (!state.connected) {
      setStatus("", "待機中（イヤホン推奨）");
    }
  }

  function buildAsmrCue(kind, variantIdx = null, earLabel = "耳元") {
    const pool = ASMR_TEXTURE_POOLS[kind] || ASMR_TEXTURE_POOLS.breath;
    const chosen = variantIdx !== null ? pool[variantIdx % pool.length] : pool[Math.floor(Math.random() * pool.length)];
    let paceHint;
    if (state.cueLength === "sparse") {
      paceHint =
        "言葉を詰め込まず、息を混ぜながらごく少ない2〜4拍だけをゆっくり疎めに囁いてください。拍と拍の間に長い余白（……　……）を挟み、出だしと終わりを必ず小さな吐息で自然にフェードさせてください。";
    } else if (state.cueLength === "balanced") {
      paceHint =
        "三点リーダー（……）でたっぷりと間を取りながら4〜6拍ほど、息づかいを中心に穏やかなテンポで囁き、終わりは吐息で自然に余韻を残してください。";
    } else {
      paceHint =
        "三点リーダー（……）で間と強弱をつけながら8〜10拍ほど連続で囁いてください。";
    }
    return (
      `[演出指示] ${earLabel}で、会話や挨拶・質問は入れずに「${chosen.theme}」を自然に演じてください。` +
      `使えるタグ: ${chosen.tags}。直前の発話と同じ語彙の繰り返しを避け、${paceHint}`
    );
  }

  function clearAutoStreamTimer() {
    if (autoStreamTimer) {
      clearTimeout(autoStreamTimer);
      autoStreamTimer = null;
    }
  }

  function sendAsmrCue(cueText, optionalPos = null) {
    if (!state.connected || !ws || ws.readyState !== WebSocket.OPEN) {
      showError("先に「おやすみ通話を開始」を押してください。");
      return;
    }
    stopFixedClip(0.16);
    if (optionalPos && (state.mode === "per-turn" || state.mode === "drift")) {
      state.targetX = optionalPos.x;
      state.targetZ = optionalPos.z;
    }
    clearAutoStreamTimer();
    awaitingTurnResponse = true;
    recordUserTurnUsage(cueText, true);
    ws.send(JSON.stringify({ type: "user_message", text: cueText }));
  }

  function getRemainingAgentAudioMs() {
    if (!audioCtx || activeSources.length === 0) return 0;
    return Math.max(0, (nextPlayTime - audioCtx.currentTime) * 1000);
  }

  function scheduleNextAutoStreamTurn() {
    clearAutoStreamTimer();
    if (!state.autoStreamEnabled || !state.connected) return;

    // Anchor delay to the ACTUAL end of queued audio so silence gaps stay short & seamless
    const remainingAudioMs = getRemainingAgentAudioMs();
    const delayMs = remainingAudioMs + getAutoDelayMs();

    autoStreamTimer = setTimeout(() => {
      autoStreamTimer = null;
      if (!state.autoStreamEnabled || !state.connected || !ws || ws.readyState !== WebSocket.OPEN) {
        return;
      }
      if (activeSources.length > 0 || activeFixedClipSource || state.micActive || awaitingTurnResponse) {
        scheduleNextAutoStreamTurn();
        return;
      }

      const selection = asmrDirector.selectNextTurn({
        fixedClipsByCategory,
        nativePools: ASMR_TEXTURE_POOLS,
        preferFixedClips: state.preferFixedClips,
      });
      const spot = EAR_SPOTS[earSpotIdx % EAR_SPOTS.length];
      earSpotIdx += 1;

      updateContextBadgeUi(selection.reason);

      if (selection.source === "fixed_clip") {
        playFixedClip(selection.clip, selection.category, { x: spot.x, z: spot.z }).catch((err) => {
          showError(`固定クリップ再生エラー: ${err.message || err}`);
          const fallbackCue = buildAsmrCue(selection.category, null, spot.label);
          sendAsmrCue(fallbackCue, { x: spot.x, z: spot.z });
        });
      } else {
        const cue = buildAsmrCue(selection.category, selection.variantIdx, spot.label);
        sendAsmrCue(cue, { x: spot.x, z: spot.z });
      }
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
    if (activeFixedClipSource) {
      stopFixedClip(0.16);
    }
    const pcm16 = base64ToInt16(base64Audio);
    if (pcm16.length === 0) return;

    // Record ONLY ElevenLabs AI response audio (never user mic)
    appendAgentPcmToCapture(pcm16);

    const wasIdle = activeSources.length === 0;
    const buffer = audioCtx.createBuffer(1, pcm16.length, outputSampleRate);
    const ch = buffer.getChannelData(0);
    const fadeSamples = wasIdle ? Math.min(ch.length, Math.floor(outputSampleRate * 0.032)) : 0;
    for (let i = 0; i < pcm16.length; i++) {
      let s = pcm16[i] / 32768.0;
      if (i < fadeSamples) {
        s *= i / fadeSamples;
      }
      ch[i] = s;
    }

    if (usage.active) {
      usage.agentAudioSec += buffer.duration;
      updateUsageUi();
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
      if (activeSources.length === 0 && state.connected && state.autoStreamEnabled && !state.micActive && !awaitingTurnResponse) {
        scheduleNextAutoStreamTurn();
      }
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
    stopFixedClip(0.14);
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
    stopFixedLoopMode();
    asmrDirector.reset();
    asmrDirector.setContextLinked(state.contextLinked);
    updateContextBadgeUi();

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
        // Send voice override (and optional TTS/Prompt overrides when opted in) upon handshake
        const configOverride = {};
        const ttsOverride = {};
        if (overrideVoiceId) ttsOverride.voice_id = overrideVoiceId;
        if (state.ttsOverrideEnabled) {
          ttsOverride.speed = state.ttsSpeed;
          ttsOverride.stability = state.ttsStability;
        }
        if (Object.keys(ttsOverride).length > 0) {
          configOverride.tts = ttsOverride;
        }
        if (state.promptOverrideEnabled) {
          const directive = buildConversationToneDirective() || "日本語で自然かつ表現豊かに会話してください。ElevenLabs の音声タグ（[whispers], [softly], [excited], [giggles], [sighs], [laughs] 等）を場面に応じて積極的に使い、抑揚と感情を豊かに表現してください。";
          configOverride.agent = {
            prompt: {
              prompt: `あなたは表現力豊かな日本語の音声パートナーです。以下のスタイル指示に忠実に従って発話してください。\n${directive}`,
            },
          };
        }
        if (Object.keys(configOverride).length > 0) {
          ws.send(
            JSON.stringify({
              type: "conversation_initiation_client_data",
              conversation_config_override: configOverride,
            })
          );
        }

        state.connecting = false;
        state.connected = true;
        awaitingTurnResponse = false;
        callBtn.disabled = false;
        callBtn.textContent = "通話を終了";
        callBtn.classList.add("connected");

        startUsageSession();
        startAirBridge();
        startSilenceKeepalive();
        // Inject initial conversation tone/style context right after handshake (safe, no 1008 risk)
        pushLiveToneContext(true);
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
          flushCurrentTurnCapture();
          stopQueuedAgentAudio();
        } else if (type === "agent_response" && msg.agent_response_event) {
          awaitingTurnResponse = false;
          const agentText = msg.agent_response_event.agent_response;
          appendCaption("agent", agentText);
          attachTextToCapture(agentText);
          recordAgentTurnUsage(agentText);
          recordExactTokenUsageIfProvided(msg);
          handleConversationContext("agent", agentText);
          if (state.mode === "per-turn") {
            state.perTurnSide = -state.perTurnSide;
            state.targetX = state.perTurnSide * (0.25 + Math.random() * 0.12);
            state.targetZ = -0.04 + (Math.random() - 0.5) * 0.14;
          }
          scheduleNextAutoStreamTurn();
        } else if (type === "user_transcript" && msg.user_transcription_event) {
          flushCurrentTurnCapture();
          const txt = msg.user_transcription_event.user_transcript || "";
          if (!txt.startsWith("[演出指示]")) {
            appendCaption("user", txt);
            recordUserTurnUsage(txt, false);
            handleConversationContext("user", txt);
          }
          clearAutoStreamTimer();
          stopFixedClip(0.16);
        }
      };

      ws.onerror = () => {
        showError("ElevenLabs への接続に失敗しました。Agent ID と設定を確認してください。");
      };

      ws.onclose = (ev) => {
        if (ev.code === 1008 || (ev.reason && ev.reason.toLowerCase().includes("override"))) {
          if (state.ttsOverrideEnabled || state.promptOverrideEnabled) {
            state.ttsOverrideEnabled = false;
            state.promptOverrideEnabled = false;
            saveTonePrefs();
            updateToneUi();
            showError(
              "TTS / Prompt の直接オーバーライドが Agent 側で未許可だったため自動で OFF に戻しました。そのまま再接続すると「強反映＋contextual_update」で安全に動作します。"
            );
          } else {
            showError(
              "声の切り替えが拒否されました。ElevenLabs の Agent 設定画面で「Security → Enable overrides → Voice」を ON にして Publish してください。"
            );
          }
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
    flushCurrentTurnCapture();
    clearSleepTimer();
    clearAutoStreamTimer();
    stopAirBridge();
    stopFixedClip(0.16);
    releaseWakeLock();
    stopSilenceKeepalive();
    stopQueuedAgentAudio();
    closeMicrophone();
    finalizeUsageSession();
    awaitingTurnResponse = false;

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
  voiceSelect.addEventListener("change", () => {
    const nextPreset = voiceSelect.value;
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

  autoStreamToggle.addEventListener("change", () => {
    state.autoStreamEnabled = autoStreamToggle.checked;
    if (state.autoStreamEnabled && state.connected) {
      scheduleNextAutoStreamTurn();
    } else {
      clearAutoStreamTimer();
    }
  });

  if (contextLinkToggle) {
    contextLinkToggle.addEventListener("change", () => {
      state.contextLinked = contextLinkToggle.checked;
      asmrDirector.setContextLinked(state.contextLinked);
      updateContextBadgeUi(state.contextLinked ? null : "ランダム再生モード");
    });
  }

  if (preferFixedClipsToggle) {
    preferFixedClipsToggle.addEventListener("change", () => {
      state.preferFixedClips = preferFixedClipsToggle.checked;
    });
  }

  if (fixedClipsInput) {
    fixedClipsInput.addEventListener("change", () => {
      const files = Array.from(fixedClipsInput.files || []);
      if (files.length === 0) return;
      const chosenCat = clipUploadCategory ? clipUploadCategory.value : "auto";
      for (const file of files) {
        const cat = chosenCat === "auto" ? DirectorLib.inferCategoryFromFilename(file.name) : chosenCat;
        fixedClipsByCategory[cat].push({
          id: `local-${nextFixedClipId++}`,
          title: file.name.replace(/\.[^.]+$/, ""),
          file,
          buffer: null,
        });
      }
      fixedClipsInput.value = "";
      updateFixedClipsSummaryUi();
    });
  }

  if (fixedLoopBtn) {
    fixedLoopBtn.addEventListener("click", () => {
      if (state.fixedLoopRunning) {
        stopFixedLoopMode();
      } else {
        startFixedLoopMode();
      }
    });
  }

  if (clearClipsBtn) {
    clearClipsBtn.addEventListener("click", () => {
      stopFixedLoopMode();
      for (const cat of DirectorLib.CATEGORIES) {
        fixedClipsByCategory[cat] = [];
      }
      updateFixedClipsSummaryUi();
    });
  }

  autoIntervalSelect.addEventListener("change", () => {
    state.autoInterval = autoIntervalSelect.value;
    if (state.autoStreamEnabled && state.connected) {
      scheduleNextAutoStreamTurn();
    }
  });

  cueLengthSelect.addEventListener("change", () => {
    state.cueLength = cueLengthSelect.value;
  });

  if (airBridgeToggle) {
    airBridgeToggle.addEventListener("change", () => {
      state.airBridgeEnabled = airBridgeToggle.checked;
      if (state.airBridgeEnabled && state.connected) {
        startAirBridge();
      } else {
        stopAirBridge();
      }
    });
  }

  cueButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const kind = btn.dataset.cue;
      if (!kind || !ASMR_TEXTURE_POOLS[kind]) return;
      asmrDirector.observeManualCue(kind);
      updateContextBadgeUi();

      // If fixed clips exist for this category, play immediately via Binaural DSP (0 credits, works offline too!)
      const fixedList = fixedClipsByCategory[kind] || [];
      if (state.preferFixedClips && fixedList.length > 0) {
        const clip = fixedList[Math.floor(Math.random() * fixedList.length)];
        playFixedClip(clip, kind).catch((err) => {
          showError(`固定クリップ再生エラー: ${err.message || err}`);
        });
        return;
      }

      sendAsmrCue(buildAsmrCue(kind, null, describePosition(state.x, state.z)));
    });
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
    handleConversationContext("user", text);
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      // Even without an active AI call, if fixed clips are loaded, allow testing context-matched fixed playback!
      if (state.preferFixedClips && getTotalFixedClipCount() > 0) {
        const selection = asmrDirector.selectNextTurn({
          fixedClipsByCategory,
          nativePools: ASMR_TEXTURE_POOLS,
          preferFixedClips: true,
        });
        if (selection.source === "fixed_clip") {
          appendCaption("user", text);
          playFixedClip(selection.clip, selection.category).catch((err) => {
            showError(`固定クリップ再生エラー: ${err.message || err}`);
          });
          textChatInput.value = "";
          return;
        }
      }
      showError("先に「おやすみ通話を開始」を押してください。");
      return;
    }
    stopFixedClip(0.16);
    awaitingTurnResponse = true;
    const inlinePrefix = state.toneForcePerMsg ? buildShortInlineTonePrefix() : "";
    const wireText = inlinePrefix ? `${inlinePrefix}${text}` : text;
    recordUserTurnUsage(wireText, false);
    ws.send(JSON.stringify({ type: "user_message", text: wireText }));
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

  // --- Tone & Style Customizer Events ---
  tonePresetButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.tone;
      if (!TONE_PRESETS[key]) return;
      const preset = TONE_PRESETS[key];
      state.tonePreset = key;
      state.toneWhisper = preset.whisper;
      state.toneTempo = preset.tempo;
      state.toneWarmth = preset.warmth;
      saveTonePrefs();
      updateToneUi();
      pushLiveToneContext(true);
    });
  });

  if (toneWhisperSlider) {
    toneWhisperSlider.addEventListener("input", () => {
      state.toneWhisper = parseInt(toneWhisperSlider.value, 10);
      saveTonePrefs();
      updateToneUi();
      pushLiveToneContext(false);
    });
  }
  if (toneTempoSlider) {
    toneTempoSlider.addEventListener("input", () => {
      state.toneTempo = parseInt(toneTempoSlider.value, 10);
      saveTonePrefs();
      updateToneUi();
      pushLiveToneContext(false);
    });
  }
  if (toneWarmthSlider) {
    toneWarmthSlider.addEventListener("input", () => {
      state.toneWarmth = parseInt(toneWarmthSlider.value, 10);
      saveTonePrefs();
      updateToneUi();
      pushLiveToneContext(false);
    });
  }
  if (customToneInput) {
    customToneInput.addEventListener("change", () => {
      state.customToneNote = customToneInput.value.trim();
      saveTonePrefs();
      updateToneUi();
      pushLiveToneContext(true);
    });
  }
  if (applyToneBtn) {
    applyToneBtn.addEventListener("click", () => {
      if (customToneInput) state.customToneNote = customToneInput.value.trim();
      saveTonePrefs();
      updateToneUi();
      pushLiveToneContext(true);
    });
  }
  if (toneForcePerMsgToggle) {
    toneForcePerMsgToggle.addEventListener("change", () => {
      state.toneForcePerMsg = toneForcePerMsgToggle.checked;
      saveTonePrefs();
    });
  }
  if (ttsOverrideToggle) {
    ttsOverrideToggle.addEventListener("change", () => {
      state.ttsOverrideEnabled = ttsOverrideToggle.checked;
      saveTonePrefs();
      updateToneUi();
    });
  }
  if (promptOverrideToggle) {
    promptOverrideToggle.addEventListener("change", () => {
      state.promptOverrideEnabled = promptOverrideToggle.checked;
      saveTonePrefs();
      updateToneUi();
    });
  }
  if (ttsSpeedSlider) {
    ttsSpeedSlider.addEventListener("input", () => {
      state.ttsSpeed = parseInt(ttsSpeedSlider.value, 10) / 100;
      saveTonePrefs();
      updateToneUi();
    });
  }
  if (ttsStabilitySlider) {
    ttsStabilitySlider.addEventListener("input", () => {
      state.ttsStability = parseInt(ttsStabilitySlider.value, 10) / 100;
      saveTonePrefs();
      updateToneUi();
    });
  }

  if (captureAiOnlyToggle) {
    captureAiOnlyToggle.addEventListener("change", () => {
      state.captureAiOnly = captureAiOnlyToggle.checked;
      if (!state.captureAiOnly) flushCurrentTurnCapture();
    });
  }

  if (saveSelectedTakesBtn) {
    saveSelectedTakesBtn.addEventListener("click", async () => {
      const picked = capturedTakes.filter((t) => t.selected);
      if (picked.length === 0) {
        showError("先に保存したい AI セリフにチェックを入れてください。");
        return;
      }
      showError("");
      for (const take of picked) {
        take.saved = true;
        registerTakeInFixedLibrary(take);
        await RecorderLib.saveClipToDb({
          id: take.id,
          text: take.text,
          category: take.category,
          voicePreset: take.voicePreset,
          tonePreset: take.tonePreset,
          sampleRate: take.sampleRate,
          durationMs: take.durationMs,
          wavBuffer: take.wavBuffer,
          createdAt: take.createdAt,
        }).catch(() => {});
      }
      renderCapturedTakesUi();
      appendCaption("agent", `[保存完了] ${picked.length}件をブラウザ内固定クリップへ登録しました（次回から 0 クレジット自動再利用）`);
    });
  }

  if (downloadSelectedWavBtn) {
    downloadSelectedWavBtn.addEventListener("click", () => {
      const picked = capturedTakes.filter((t) => t.selected);
      if (picked.length === 0) {
        showError("先に書き出したい AI セリフにチェックを入れてください。");
        return;
      }
      showError("");
      picked.forEach((take, idx) => {
        const fname = RecorderLib.buildYoruNeFilename({
          voicePreset: take.voicePreset,
          category: take.category,
          index: idx + 1,
          ext: "wav",
        });
        setTimeout(() => {
          triggerBlobDownload(new Blob([take.wavBuffer], { type: "audio/wav" }), fname);
        }, idx * 250);
      });
    });
  }

  if (exportYoruNeBundleBtn) {
    exportYoruNeBundleBtn.addEventListener("click", () => {
      const picked = capturedTakes.filter((t) => t.selected);
      const source = picked.length > 0 ? picked : capturedTakes.filter((t) => t.saved);
      if (source.length === 0) {
        showError("書き出すセリフを選択（または固定保存）してください。");
        return;
      }
      showError("");
      const charSlug = exportCharSlugSelect ? exportCharSlugSelect.value : "shizuku";
      const bundle = RecorderLib.buildYoruNePresetBundle(source, {
        tenantSlug: "yorune",
        characterSlug: charSlug,
      });
      triggerBlobDownload(
        new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" }),
        `yorune_${charSlug}_clips_manifest.json`
      );
      if (bundle.supabase_sql) {
        setTimeout(() => {
          triggerBlobDownload(
            new Blob([bundle.supabase_sql], { type: "text/plain; charset=utf-8" }),
            `yorune_${charSlug}_asmr_clips.sql`
          );
        }, 280);
      }
    });
  }

  loadTonePrefs();
  updateVoiceUi();
  updateToneUi();
  updateTalkButtonUi();
  updateFixedClipsSummaryUi();
  updateUsageUi();
  loadSavedTakesFromDb();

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
