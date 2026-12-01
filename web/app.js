/**
 * YoruNe Lab — Binaural Sleep Agent (Integrated 2-Screen OLED UI + Hybrid Routines)
 *
 * Features:
 * 1. YoruNe 2-Screen OLED Call UI (Profile Hub <-> Full-Bleed Call Screen with 60fps Spatial Aura,
 *    GPU edge glows, portrait rim light, swipe-to-dismiss sheets, 1-tap sleep-dim wake guard, local avatar)
 * 2. Always-Open Translucent In-Call Chat with 1-tap ★ Save directly into IndexedDB (0-credit reuse)
 * 3. 3-Mode Hybrid Bedtime Routine Engine (saved_clips [0cr] / category_auto [0cr preferred] / ai_talk with auto-disconnect)
 * 4. ElevenLabs Agents Voice Switching (default / toru_v3 / akari_v2 / natori_v1 / hochi_1 / rika_v1)
 * 5. Near-Field Dual-Ear Binaural DSP + Bluetooth A2DP Stereo-Safe Mode + 45 ASMR Cues + AI-Only Take Capture + Token Monitor
 */

(() => {
  "use strict";

  // External browser modules
  const DirectorLib = window.YoruNeAsmrDirector;
  const RecorderLib = window.YoruNeClipRecorder;
  const RoutinesLib = window.YoruNeWebRoutines;
  const SpatialVisualLib = window.YoruNeSpatialVisual;
  const AvatarStoreLib = window.YoruNeAvatarStore;
  const ReplyVarietyLib = window.YoruNeReplyVariety;
  const GrokPromptLib = window.YoruNeGrokPrompt;
  const varietyDirector = ReplyVarietyLib ? new ReplyVarietyLib.ReplyVarietyDirector() : null;
  let recentAgentReplies = [];
  let recentPlayedClipIds = [];

  // --- DOM Elements ---
  // Lock & Global
  const lockOverlay = document.getElementById("lockOverlay");
  const lockForm = document.getElementById("lockForm");
  const passcodeInput = document.getElementById("passcodeInput");
  const rememberDeviceCheck = document.getElementById("rememberDeviceCheck");
  const lockError = document.getElementById("lockError");
  const unlockBtn = document.getElementById("unlockBtn");
  const lockBtn = document.getElementById("lockBtn");
  const errorBanner = document.getElementById("errorBanner");
  const edgeGlowL = document.getElementById("edgeGlowL");
  const edgeGlowR = document.getElementById("edgeGlowR");

  // Screen 1: Profile Hub
  const profileView = document.getElementById("profileView");
  const appReloadBtn = document.getElementById("appReloadBtn");
  const sheetReloadAppBtn = document.getElementById("sheetReloadAppBtn");
  const openTestTopBtn = document.getElementById("openTestTopBtn");
  const profileAvatarTap = document.getElementById("profileAvatarTap");
  const profilePortraitDefault = document.getElementById("profilePortraitDefault");
  const profilePortraitImg = document.getElementById("profilePortraitImg");
  const profileVoiceTitle = document.getElementById("profileVoiceTitle");
  const profileStatusSub = document.getElementById("profileStatusSub");
  const callBtn = document.getElementById("callBtn");
  const openRoutineSheetBtn = document.getElementById("openRoutineSheetBtn");
  const profileAsmrBtn = document.getElementById("profileAsmrBtn");
  const openTestSheetBtn = document.getElementById("openTestSheetBtn");
  const voiceSelect = document.getElementById("voiceSelect");
  const voiceActiveLabel = document.getElementById("voiceActiveLabel");
  const profileRoutineStartRow = document.getElementById("profileRoutineStartRow");
  const profileRoutineName = document.getElementById("profileRoutineName");
  const profileRoutineMeta = document.getElementById("profileRoutineMeta");
  const profileClipsPickerBtn = document.getElementById("profileClipsPickerBtn");
  const profileClipsStatus = document.getElementById("profileClipsStatus");
  const profileVoiceClipSelect = document.getElementById("profileVoiceClipSelect");
  const profileVoiceRandomBtn = document.getElementById("profileVoiceRandomBtn");
  const profileVoiceRandomOnceBtn = document.getElementById("profileVoiceRandomOnceBtn");
  const voiceRandomStatusBadge = document.getElementById("voiceRandomStatusBadge");
  const profileUsageRow = document.getElementById("profileUsageRow");
  const profileUsageLine = document.getElementById("profileUsageLine");
  const testAudioBtn = document.getElementById("testAudioBtn");
  const avatarFileInput = document.getElementById("avatarFileInput");
  const quickFixedClipsInput = document.getElementById("quickFixedClipsInput");

  // Screen 2: Call Screen
  const callView = document.getElementById("callView");
  const backToProfileBtn = document.getElementById("backToProfileBtn");
  const callTopUsagePill = document.getElementById("callTopUsagePill");
  const callTopUsageText = document.getElementById("callTopUsageText");
  const dimToggleBtn = document.getElementById("dimToggleBtn");
  const avatarRimLight = document.getElementById("avatarRimLight");
  const portraitDefault = document.getElementById("portraitDefault");
  const portraitImg = document.getElementById("portraitImg");
  const canvas = document.getElementById("spatialCanvas");
  const callVoiceName = document.getElementById("callVoiceName");
  const signalBars = document.getElementById("signalBars");
  const statusText = document.getElementById("statusText");
  const timerBadge = document.getElementById("timerBadge");
  const inCallChatPanel = document.getElementById("inCallChatPanel");
  const closeInCallChatBtn = document.getElementById("closeInCallChatBtn");
  const captionBox = document.getElementById("captionBox");
  const textChatForm = document.getElementById("textChatForm");
  const talkBtn = document.getElementById("talkBtn");
  const textChatInput = document.getElementById("textChatInput");
  const callStatusPill = document.getElementById("callStatusPill");
  const posLabel = document.getElementById("posLabel");
  const contextMoodBadge = document.getElementById("contextMoodBadge");
  const routineNextStepBtn = document.getElementById("routineNextStepBtn");
  const activeCallDock = document.getElementById("activeCallDock");
  const cyclePosBtn = document.getElementById("cyclePosBtn");
  const cyclePosLabel = document.getElementById("cyclePosLabel");
  const openAsmrSheetBtn = document.getElementById("openAsmrSheetBtn");
  const toggleChatBtn = document.getElementById("toggleChatBtn");
  const endCallBtn = document.getElementById("endCallBtn");
  const endedCallDock = document.getElementById("endedCallDock");
  const recallBtn = document.getElementById("recallBtn");
  const endedBackBtn = document.getElementById("endedBackBtn");

  // Sheet 1: Routines
  const routineSheet = document.getElementById("routineSheet");
  const routineList = document.getElementById("routineList");
  const routineNameInput = document.getElementById("routineNameInput");
  const routineBuilderSteps = document.getElementById("routineBuilderSteps");
  const addRoutineStepBtn = document.getElementById("addRoutineStepBtn");
  const saveRoutineBtn = document.getElementById("saveRoutineBtn");

  // Sheet 2: ASMR / Ear-Close
  const asmrSheet = document.getElementById("asmrSheet");
  const presetButtons = Array.from(document.querySelectorAll(".pill"));
  const cueButtons = Array.from(document.querySelectorAll(".cue-btn"));
  const autoStreamToggle = document.getElementById("autoStreamToggle");
  const contextLinkToggle = document.getElementById("contextLinkToggle");

  // Sheet 3: Test / Capture / Tone / Details
  const testSheet = document.getElementById("testSheet");
  const usageStateBadge = document.getElementById("usageStateBadge");
  const usageTokensTotal = document.getElementById("usageTokensTotal");
  const usageTokensSplit = document.getElementById("usageTokensSplit");
  const usageElapsed = document.getElementById("usageElapsed");
  const usageAudioSec = document.getElementById("usageAudioSec");
  const usageTtsChars = document.getElementById("usageTtsChars");
  const usageTurns = document.getElementById("usageTurns");
  const usageCostYen = document.getElementById("usageCostYen");
  const usageSavedClips = document.getElementById("usageSavedClips");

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
  const freeModeToggle = document.getElementById("freeModeToggle");
  const customSceneInput = document.getElementById("customSceneInput");
  const customRelationInput = document.getElementById("customRelationInput");
  const customPersonaInput = document.getElementById("customPersonaInput");
  const userCallNameInput = document.getElementById("userCallNameInput");
  const aiFirstPersonInput = document.getElementById("aiFirstPersonInput");
  const customSetupBadge = document.getElementById("customSetupBadge");
  const grokAppearanceInput = document.getElementById("grokAppearanceInput");
  const grokStyleSelect = document.getElementById("grokStyleSelect");
  const grokFramingSelect = document.getElementById("grokFramingSelect");
  const grokAspectSelect = document.getElementById("grokAspectSelect");
  const grokPromptOutput = document.getElementById("grokPromptOutput");
  const grokPromptBadge = document.getElementById("grokPromptBadge");
  const copyGrokPromptBtn = document.getElementById("copyGrokPromptBtn");
  const quickFillChips = Array.from(document.querySelectorAll(".quick-fill-chip"));
  const scenePresetSelect = document.getElementById("scenePresetSelect");
  const replyVarietySelect = document.getElementById("replyVarietySelect");
  const clipVarietyToggle = document.getElementById("clipVarietyToggle");
  const refreshConversationBtn = document.getElementById("refreshConversationBtn");
  const chatRefreshBtn = document.getElementById("chatRefreshBtn");

  const captureSummaryBadge = document.getElementById("captureSummaryBadge");
  const captureAiOnlyToggle = document.getElementById("captureAiOnlyToggle");
  const exportCharSlugSelect = document.getElementById("exportCharSlugSelect");
  const selectAllTakesBtn = document.getElementById("selectAllTakesBtn");
  const selectSavedTakesBtn = document.getElementById("selectSavedTakesBtn");
  const clearSelectedTakesBtn = document.getElementById("clearSelectedTakesBtn");
  const deleteSelectedTakesBtn = document.getElementById("deleteSelectedTakesBtn");
  const saveSelectedTakesBtn = document.getElementById("saveSelectedTakesBtn");
  const downloadSelectedZipBtn = document.getElementById("downloadSelectedZipBtn");
  const downloadSelectedWavBtn = document.getElementById("downloadSelectedWavBtn");
  const exportYoruNeBundleBtn = document.getElementById("exportYoruNeBundleBtn");
  const capturedTakesList = document.getElementById("capturedTakesList");

  const clipUploadCategory = document.getElementById("clipUploadCategory");
  const fixedClipsInput = document.getElementById("fixedClipsInput");
  const fixedClipsSummary = document.getElementById("fixedClipsSummary");
  const preferFixedClipsToggle = document.getElementById("preferFixedClipsToggle");
  const fixedLoopBtn = document.getElementById("fixedLoopBtn");
  const clearClipsBtn = document.getElementById("clearClipsBtn");

  const stereoSafeToggle = document.getElementById("stereoSafeToggle");
  const airBridgeToggle = document.getElementById("airBridgeToggle");
  const autoIntervalSelect = document.getElementById("autoIntervalSelect");
  const cueLengthSelect = document.getElementById("cueLengthSelect");
  const sleepTimerSelect = document.getElementById("sleepTimerSelect");
  const zeroDistanceToggle = document.getElementById("zeroDistanceToggle");
  const binauralSlider = document.getElementById("binauralSlider");
  const binauralVal = document.getElementById("binauralVal");
  const spatialSwaySlider = document.getElementById("spatialSwaySlider");
  const spatialSwayVal = document.getElementById("spatialSwayVal");
  const proximitySlider = document.getElementById("proximitySlider");
  const proximityVal = document.getElementById("proximityVal");
  const reverbSlider = document.getElementById("reverbSlider");
  const reverbVal = document.getElementById("reverbVal");
  const volumeSlider = document.getElementById("volumeSlider");
  const volumeVal = document.getElementById("volumeVal");
  const ttsOverrideToggle = document.getElementById("ttsOverrideToggle");
  const promptOverrideToggle = document.getElementById("promptOverrideToggle");
  const ttsSpeedSlider = document.getElementById("ttsSpeedSlider");
  const ttsSpeedVal = document.getElementById("ttsSpeedVal");
  const ttsStabilitySlider = document.getElementById("ttsStabilitySlider");
  const ttsStabilityVal = document.getElementById("ttsStabilityVal");
  const elevenlabsApiKeyInput = document.getElementById("elevenlabsApiKeyInput");
  const syncAccountVoicesBtn = document.getElementById("syncAccountVoicesBtn");
  const voiceSyncQuickBtn = document.getElementById("voiceSyncQuickBtn");
  const accountVoicesStatus = document.getElementById("accountVoicesStatus");
  const agentIdInput = document.getElementById("agentIdInput");
  const toruVoiceInput = document.getElementById("toruVoiceInput");
  const akariVoiceInput = document.getElementById("akariVoiceInput");
  const natoriVoiceInput = document.getElementById("natoriVoiceInput");
  const hochiVoiceInput = document.getElementById("hochiVoiceInput");
  const rikaVoiceInput = document.getElementById("rikaVoiceInput");
  const sheetUploadAvatarBtn = document.getElementById("sheetUploadAvatarBtn");
  const sheetResetAvatarBtn = document.getElementById("sheetResetAvatarBtn");

  // Voice display & accent metadata
  const VOICE_META = {
    default: { label: "Agent標準", accent: "#b48cff" },
    toru_v3: { label: "toru_v3", accent: "#8ea8ff" },
    akari_v2: { label: "akari_v2", accent: "#f0a4d0" },
    natori_v1: { label: "natori_v1", accent: "#8fd4c8" },
    hochi_1: { label: "hochi_1", accent: "#eec29a" },
    rika_v1: { label: "rika_v1（しずく検証）", accent: "#c096ff" },
  };

  // Spatial & app state
  const state = {
    screen: "profile", // profile | call
    chatOpen: false,
    accentHex: "#9b87f5",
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
    testRunning: false,
    voicePreset: "default",
    tonePreset: "default",
    toneWhisper: 50,
    toneTempo: 40,
    toneWarmth: 60,
    customToneNote: "",
    freeMode: false,
    customScene: "",
    customRelation: "",
    customPersona: "",
    userCallName: "",
    aiFirstPerson: "",
    toneForcePerMsg: true,
    scenePreset: "none",
    replyVariety: "high",
    clipVarietyEnabled: true,
    ttsOverrideEnabled: false,
    promptOverrideEnabled: false,
    ttsSpeed: 0.94,
    ttsStability: 0.42,
    autoStreamEnabled: true,
    contextLinked: true,
    preferFixedClips: true,
    fixedLoopRunning: false,
    autoInterval: "seamless",
    cueLength: "sparse",
    airBridgeEnabled: true,
    captureAiOnly: true,
    binauralDepth: 0.90,
    spatialSway: 0.75,
    zeroDistanceForce: false,
    motionSeedOffset: Math.random() * 100,
    proximityAmount: 0.80,
    reverbAmount: 0.12,
    masterVolume: 0.90,
    reducedMotion: window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  };

  // Remember what kind of session to restart on "もう一度かける"
  let lastSessionLaunch = { type: "call", routine: null };

  // Spatial 60fps Aura Renderer
  const spatialRenderer = SpatialVisualLib
    ? new SpatialVisualLib.SpatialAuraRenderer(canvas, edgeGlowL, edgeGlowR, avatarRimLight)
    : null;

  // Web Audio Dual-Ear Binaural Graph nodes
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
  let analyser = null;
  let analyserBins = null;

  // WebSocket, Mic & Timers
  let ws = null;
  let micStream = null;
  let micSource = null;
  let micProcessor = null;
  let silentKeepaliveTimer = null;
  let autoStreamTimer = null;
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
  let wakeLock = null;
  let sleepInterval = null;
  let sleepEndEpoch = 0;
  let autoDimTimer = null;
  let suppressClickUntil = 0;
  let errorBannerTimer = null;

  // Hybrid Routine Runtime State
  const routineState = {
    active: false,
    routine: null,
    stepIndex: -1,
    elapsedSec: 0,
    ticker: null,
    clipCursor: 0,
    loopTimer: null,
  };

  // --- Theme Accent & Local Avatar Store ---
  function applyThemeAccent(hex, softOverride = null) {
    const cleanHex = hex || "#9b87f5";
    state.accentHex = cleanHex;
    const rgb = SpatialVisualLib ? SpatialVisualLib.hexToRgb(cleanHex) : { r: 155, g: 135, b: 245 };
    const root = document.documentElement;
    root.style.setProperty("--accent", cleanHex);
    root.style.setProperty("--accent-r", String(rgb.r));
    root.style.setProperty("--accent-g", String(rgb.g));
    root.style.setProperty("--accent-b", String(rgb.b));
    root.style.setProperty("--accent-soft", softOverride || `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.34)`);
  }

  function avatarStorageKey() {
    return `lab_${state.voicePreset}`;
  }

  function isAccountVoicePreset(presetKey) {
    return typeof presetKey === "string" && presetKey.startsWith("account:");
  }

  function findAccountVoiceByPreset(presetKey) {
    if (!isAccountVoicePreset(presetKey)) return null;
    const vid = presetKey.slice("account:".length);
    return accountVoices.find((v) => v.voice_id === vid) || null;
  }

  function getVoiceDisplayMeta(presetKey) {
    if (isAccountVoicePreset(presetKey)) {
      const found = findAccountVoiceByPreset(presetKey);
      if (found) {
        const catAccent =
          found.category === "cloned"
            ? "#c096ff"
            : found.category === "generated"
              ? "#f0a4d0"
              : "#8ea8ff";
        return {
          label: found.name || found.voice_id.slice(0, 8),
          accent: catAccent,
          category: found.category || "account",
          voiceId: found.voice_id,
        };
      }
      return {
        label: presetKey.slice("account:".length, "account:".length + 8),
        accent: "#b48cff",
        category: "account",
        voiceId: presetKey.slice("account:".length),
      };
    }
    return VOICE_META[presetKey] || VOICE_META.default;
  }

  async function syncAvatarForCurrentVoice() {
    const meta = getVoiceDisplayMeta(state.voicePreset);
    let custom = null;
    if (AvatarStoreLib) {
      custom = (await AvatarStoreLib.getCustomAvatar(avatarStorageKey())) || (await AvatarStoreLib.getCustomAvatar("lab_default"));
    }
    const imgs = [profilePortraitImg, portraitImg];
    const defaults = [profilePortraitDefault, portraitDefault];
    if (custom && custom.dataUrl) {
      imgs.forEach((img) => {
        if (!img) return;
        img.src = custom.dataUrl;
        img.classList.remove("hidden");
      });
      defaults.forEach((d) => d && d.classList.add("hidden"));
      applyThemeAccent(custom.accent || meta.accent, custom.accentSoft || null);
    } else {
      imgs.forEach((img) => {
        if (!img) return;
        img.removeAttribute("src");
        img.classList.add("hidden");
      });
      defaults.forEach((d) => d && d.classList.remove("hidden"));
      applyThemeAccent(meta.accent);
    }
  }

  // --- Screen Navigation & View Transitions ---
  function showScreen(target) {
    if (state.screen === target) return;
    const apply = () => {
      state.screen = target;
      const isCall = target === "call";
      document.body.classList.toggle("view-call", isCall);
      document.body.classList.toggle("view-profile", !isCall);
      profileView.classList.toggle("hidden", isCall);
      callView.classList.toggle("hidden", !isCall);
      if (!isCall) {
        setSleepDim(false);
        setInCallChatOpen(false);
      }
    };
    if (document.startViewTransition && !state.reducedMotion) {
      try {
        const vt = document.startViewTransition(apply);
        vt.finished.then(() => {
          if (spatialRenderer && state.screen === "call") spatialRenderer.syncCanvasSize();
        }).catch(() => {});
        return;
      } catch (_) {}
    }
    apply();
    if (spatialRenderer && state.screen === "call") {
      requestAnimationFrame(() => spatialRenderer.syncCanvasSize());
    }
  }

  function setCallUiState(phase) {
    const isEnded = phase === "ended";
    callView.classList.toggle("state-ended", isEnded);
    activeCallDock.classList.toggle("hidden", isEnded);
    endedCallDock.classList.toggle("hidden", !isEnded);
    signalBars.classList.toggle("hidden", phase !== "active");
    if (isEnded) {
      setSleepDim(false);
      routineNextStepBtn.classList.add("hidden");
    }
  }

  function setInCallChatOpen(open) {
    state.chatOpen = Boolean(open);
    callView.classList.toggle("chat-open", state.chatOpen);
    inCallChatPanel.classList.toggle("hidden", !state.chatOpen);
    toggleChatBtn.classList.toggle("active", state.chatOpen);
    if (state.chatOpen) {
      setSleepDim(false);
      captionBox.scrollTop = captionBox.scrollHeight;
    } else {
      resetAutoDimTimer();
    }
    if (spatialRenderer && state.screen === "call") {
      setTimeout(() => spatialRenderer.syncCanvasSize(), 300);
    }
  }

  // --- Sleep-Dim & 1-Tap Wake Guard ---
  function isSessionActive() {
    return state.connected || state.connecting || routineState.active || state.fixedLoopRunning || state.testRunning;
  }

  function isAnySheetOpen() {
    return [routineSheet, asmrSheet, testSheet].some((s) => s && !s.classList.contains("hidden"));
  }

  function setSleepDim(enabled) {
    const on = Boolean(enabled) && state.screen === "call" && !callView.classList.contains("state-ended");
    document.body.classList.toggle("sleep-dim", on);
    if (dimToggleBtn) dimToggleBtn.classList.toggle("active", on);
    if (on && autoDimTimer) {
      clearTimeout(autoDimTimer);
      autoDimTimer = null;
    }
  }

  function resetAutoDimTimer() {
    if (autoDimTimer) {
      clearTimeout(autoDimTimer);
      autoDimTimer = null;
    }
    if (
      state.screen === "call" &&
      isSessionActive() &&
      !state.chatOpen &&
      !isAnySheetOpen() &&
      !document.body.classList.contains("sleep-dim")
    ) {
      autoDimTimer = setTimeout(() => {
        if (state.screen === "call" && isSessionActive() && !state.chatOpen && !isAnySheetOpen()) {
          setSleepDim(true);
        }
      }, 30000);
    }
  }

  // Capture-phase 1-tap wake guard: waking from sleep-dim NEVER fires buttons underneath
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (document.body.classList.contains("sleep-dim")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setSleepDim(false);
        suppressClickUntil = Date.now() + 380;
        resetAutoDimTimer();
        return;
      }
      resetAutoDimTimer();
    },
    true
  );

  document.addEventListener(
    "click",
    (e) => {
      if (Date.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );

  // iOS Safari keyboard lift for in-call chat
  if (window.visualViewport) {
    const syncKb = () => {
      const offset = Math.max(0, window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop);
      document.documentElement.style.setProperty("--kb-offset", `${Math.round(offset)}px`);
    };
    window.visualViewport.addEventListener("resize", syncKb);
    window.visualViewport.addEventListener("scroll", syncKb);
  }

  // --- Swipe-to-Dismiss Bottom Sheets ---
  function openSheet(sheetEl) {
    if (!sheetEl) return;
    setSleepDim(false);
    const card = sheetEl.querySelector(".sheet-card");
    if (card) {
      card.style.transform = "translate3d(0, 0, 0)";
      card.classList.remove("dragging");
    }
    sheetEl.classList.remove("hidden");
  }

  function closeSheet(sheetEl) {
    if (!sheetEl) return;
    sheetEl.classList.add("hidden");
    const card = sheetEl.querySelector(".sheet-card");
    if (card) {
      card.style.transform = "";
      card.classList.remove("dragging");
    }
    resetAutoDimTimer();
  }

  function wireSwipeSheet(sheetEl) {
    if (!sheetEl) return;
    const card = sheetEl.querySelector(".sheet-card");
    const dragZone = sheetEl.querySelector(".sheet-drag-zone");
    sheetEl.addEventListener("click", (e) => {
      if (e.target === sheetEl) closeSheet(sheetEl);
    });
    if (!card || !dragZone) return;

    let startY = 0;
    let startTime = 0;
    let deltaY = 0;
    let activeId = null;

    dragZone.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      activeId = e.pointerId;
      startY = e.clientY;
      startTime = performance.now();
      deltaY = 0;
      card.classList.add("dragging");
      try {
        dragZone.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    dragZone.addEventListener("pointermove", (e) => {
      if (activeId !== e.pointerId) return;
      deltaY = Math.max(0, e.clientY - startY);
      card.style.transform = `translate3d(0, ${deltaY}px, 0)`;
    });

    const finishDrag = (e) => {
      if (activeId !== e.pointerId) return;
      activeId = null;
      card.classList.remove("dragging");
      const elapsed = Math.max(1, performance.now() - startTime);
      const velocity = deltaY / elapsed;
      if (deltaY > 92 || velocity > 0.55) {
        card.style.transform = "translate3d(0, 100%, 0)";
        setTimeout(() => closeSheet(sheetEl), 220);
      } else {
        card.style.transform = "translate3d(0, 0, 0)";
      }
    };
    dragZone.addEventListener("pointerup", finishDrag);
    dragZone.addEventListener("pointercancel", finishDrag);
  }

  [routineSheet, asmrSheet, testSheet].forEach(wireSwipeSheet);
  document.querySelectorAll("[data-close-sheet]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.closeSheet);
      closeSheet(target);
    });
  });

  // --- Conversation Tone & Speaking Style Customizer (No NSFW filters!) ---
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
      directive:
        "極小声の完全ウィスパーボイス。全ての文頭に `[whispers]` か `[softly]` を入れ、息遣い `[exhales]` と長い間（……）を多用し、語尾を吐息に溶かしてください。",
    },
    downer_calm: {
      label: "ダウナー脱力",
      whisper: 35,
      tempo: 25,
      warmth: 50,
      audioTags: "`[sighs]`, `[exhales]`, `[softly]`",
      directive:
        "低めで気だるい脱力ダウナー演技。テンションを落とし、`[sighs]` や短い無言（……）を挟みながらボソボソとフラットにマイペースで話してください。",
    },
    sweet_pamper: {
      label: "甘々よしよし",
      whisper: 42,
      tempo: 35,
      warmth: 95,
      audioTags: "`[softly]`, `[giggles]`, `[sighs]`",
      directive:
        "とろけるように甘やかす優しい演技。語尾を柔らかく伸ばし、`[giggles]` や `[softly]` を混ぜてたっぷり褒めて甘やかしてください。",
    },
    energetic_close: {
      label: "明るめ雑談",
      whisper: 88,
      tempo: 80,
      warmth: 78,
      audioTags: "`[excited]`, `[laughs]`, `[giggles]`",
      directive:
        "これまでの静かな寝落ち口調を完全に解除し、明るく張りのある声で元気よく話してください！`[excited]` や `[giggles]` や「！」「？」を積極的につけ、抑揚を大きく表現してください。",
    },
    cool_adult: {
      label: "落ち着き大人",
      whisper: 60,
      tempo: 32,
      warmth: 45,
      audioTags: "`[exhales]`, `[chuckles]`",
      directive:
        "落ち着いた大人の包容力ある低めボイス。ささやきすぎず明瞭な落ち着いた声で、`[chuckles]` や静かな相槌を交えて余裕たっぷりに話してください。",
    },
    playful_tease: {
      label: "小悪魔耳元",
      whisper: 38,
      tempo: 62,
      warmth: 85,
      audioTags: "`[giggles]`, `[chuckles]`, `[whispers]`",
      directive:
        "いたずらっぽく緩急をつけた小悪魔演技。普通の会話声でからかった直後に `[whispers]` で急に耳元ささやきに落とすなど、声の強弱コントラストを極端につけてください。",
    },
    storyteller: {
      label: "朗読・子守唄",
      whisper: 48,
      tempo: 28,
      warmth: 65,
      audioTags: "`[softly]`, `[sighs]`, `[exhales]`",
      directive:
        "情景が浮かぶ芝居がかった穏やかな朗読調。感情の抑揚と間を丁寧に使い分け、語りかけるように話してください。",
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
    if (!isCustomized) return parts.join("\n");

    const axisTags = [];
    if (state.toneWhisper <= 35) axisTags.push("`[whispers]`", "`[exhales]`");
    else if (state.toneWhisper >= 75) axisTags.push("`[excited]`（ささやき禁止・張りのある声）");
    if (state.toneWarmth >= 80) axisTags.push("`[giggles]`", "`[softly]`");

    parts.push("[会話スタイル・演技上書き指示] デフォルトの平坦な話し方を解除し、次の声質・抑揚・感情タグをハッキリ違いが分かるレベルで演技してください。");
    if (preset.directive) parts.push(`・演技スタイル: ${preset.directive}`);
    if (preset.audioTags || axisTags.length > 0) {
      const mergedTags = [preset.audioTags, ...axisTags].filter(Boolean).join(", ");
      parts.push(`・発話テキスト内に必ず混ぜるElevenLabs音声タグ: ${mergedTags}`);
    }
    parts.push(
      `・声量/息遣い: ${describeWhisperAxis(state.toneWhisper)} / テンポ: ${describeTempoAxis(state.toneTempo)} / 距離感: ${describeWarmthAxis(state.toneWarmth)}`
    );
    if (custom) parts.push(`・追加リクエスト（最優先）: ${custom}`);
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

    const presetLabel = (TONE_PRESETS[state.tonePreset] || TONE_PRESETS.default).label;
    if (toneAppliedBadge) {
      if (justSentLive) {
        toneAppliedBadge.textContent = `${presetLabel} · 反映 ✓`;
      } else {
        toneAppliedBadge.textContent = state.customToneNote ? `${presetLabel} + カスタム` : presetLabel;
      }
    }
    syncAllRangeFills();
    updateUsageUi();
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
    if (immediate) sendNow();
    else toneSyncTimer = setTimeout(sendNow, 350);
  }

  function getCurrentEarLabel() {
    if (SpatialVisualLib && SpatialVisualLib.describeSoftPosition) {
      return SpatialVisualLib.describeSoftPosition(state.x, state.z);
    }
    return state.mode === "left" ? "左耳のすぐそば" : state.mode === "right" ? "右耳のすぐそば" : "耳元";
  }

  function sendTurnVarietyUpdate() {
    if (!varietyDirector) return;
    const hasCustom = Boolean(
      state.freeMode ||
        (state.customScene || "").trim() ||
        (state.customRelation || "").trim() ||
        (state.customPersona || "").trim() ||
        (state.userCallName || "").trim() ||
        (state.aiFirstPerson || "").trim()
    );
    if (state.replyVariety === "off" && !hasCustom) return;
    if (!state.connected || !ws || ws.readyState !== WebSocket.OPEN) return;
    const directive = varietyDirector.buildTurnDirective({
      varietyLevel: state.replyVariety,
      freeMode: state.freeMode,
      sceneKey: state.scenePreset,
      customScene: state.customScene,
      customRelation: state.customRelation,
      customPersona: state.customPersona,
      userCallName: state.userCallName,
      firstPerson: state.aiFirstPerson,
      earLabel: getCurrentEarLabel(),
      isZeroDistance: isZeroDistanceActive(),
      recentReplies: recentAgentReplies,
    });
    if (directive) {
      ws.send(JSON.stringify({ type: "contextual_update", text: directive }));
    }
  }

  function refreshConversationContext() {
    recentAgentReplies = [];
    let resolvedLabel = "";
    if (varietyDirector) {
      const resolved = varietyDirector.resetSession(state.scenePreset);
      const sceneObj = ReplyVarietyLib && ReplyVarietyLib.SCENE_PRESETS[resolved];
      if (sceneObj && resolved !== "none") resolvedLabel = `（場面: ${sceneObj.label}）`;
    }
    if (state.connected && !routineState.active) {
      appendCaption("agent", `[リフレッシュ] 会話文脈を新しくしました${resolvedLabel}`, { isSystem: true });
      disconnectCall(false);
      setTimeout(() => startCall(), 260);
    } else {
      appendCaption("agent", `[リフレッシュ] 次の通話から新しい文脈で開始します${resolvedLabel}`, { isSystem: true });
    }
  }

  // --- AES-256-GCM Encrypted Config & Passcode Lock (v3 with rika_v1) ---
  const ENCRYPTED_CONFIG = {
    iterations: 250000,
    salt: "Mn0ZzaXPoj45pUQ2mwOaRA==",
    iv: "1J/RyKqCY39BgmSR",
    data: "FyvTdJxFftyjPUHPv+RfGoByKppwzjQo2qOpq/UTueM/zyJF+UaWj1/Jy4+d94aIAaj7p+04DV2sXy3QNSVLbSPQhYAUY/HMiZhcxb6Bofs7mN1HpXzs9zVK2jgduE1eonvOy6fTZcQxRXvtBxser0hUgqXiQ3XqS/lPuxE9+55E+gLUmmxtnmXGl5gbavS/KDFqqpCVo1VnX5JUxOsIv+xCtgA0AERWsPhUUd+rKC5ni6298HWLF2q5lwCYP1Arfbq5/86ywuceCnU7g7sJHodruzNAKudCfHQIaTQ8pawj8uqh+IcTO3iiCLdEE3qg8u7Ylw==",
  };
  const UNLOCK_STORAGE_KEY = "binaural_unlocked_cfg_v3";
  const EL_API_KEY_STORAGE = "binaural_el_api_key_v1";
  const ACCOUNT_VOICES_STORAGE = "binaural_account_voices_v1";
  let accountVoices = [];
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
    const baseKey = await window.crypto.subtle.importKey("raw", enc.encode(passcode), "PBKDF2", false, ["deriveKey"]);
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
    stopAllSessions(true);
    localStorage.removeItem(UNLOCK_STORAGE_KEY);
    localStorage.removeItem("binaural_unlocked_cfg_v1");
    localStorage.removeItem("binaural_agent_id");
    localStorage.removeItem(EL_API_KEY_STORAGE);
    localStorage.removeItem(ACCOUNT_VOICES_STORAGE);
    accountVoices = [];
    if (elevenlabsApiKeyInput) elevenlabsApiKeyInput.value = "";
    agentIdInput.value = "";
    for (const meta of Object.values(VOICE_INPUTS)) {
      localStorage.removeItem(meta.storage);
      meta.el.value = "";
    }
    rebuildVoiceSelectOptions();
    updateVoiceUi();
    showScreen("profile");
    lockOverlay.classList.remove("hidden");
    passcodeInput.focus();
  }

  agentIdInput.addEventListener("change", () => localStorage.setItem("binaural_agent_id", agentIdInput.value.trim()));
  for (const meta of Object.values(VOICE_INPUTS)) {
    meta.el.addEventListener("change", () => localStorage.setItem(meta.storage, meta.el.value.trim()));
    meta.el.addEventListener("input", updateVoiceUi);
  }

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

  // --- ElevenLabs Account Voices Auto-Sync ---
  const STATIC_VOICE_OPTIONS = [
    { value: "default", label: "Agent標準" },
    { value: "toru_v3", label: "toru_v3 (仮: toru_v2)" },
    { value: "akari_v2", label: "akari_v2" },
    { value: "natori_v1", label: "natori_v1" },
    { value: "hochi_1", label: "hochi_1" },
    { value: "rika_v1", label: "rika_v1" },
  ];

  function loadCachedAccountVoices() {
    try {
      const savedKey = localStorage.getItem(EL_API_KEY_STORAGE) || "";
      if (elevenlabsApiKeyInput && savedKey) {
        elevenlabsApiKeyInput.value = savedKey;
      }
      const raw = localStorage.getItem(ACCOUNT_VOICES_STORAGE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          accountVoices = parsed.filter((v) => v && v.voice_id && v.name);
        }
      }
    } catch (_) {
      accountVoices = [];
    }
    rebuildVoiceSelectOptions();
  }

  function rebuildVoiceSelectOptions() {
    if (!voiceSelect) return;
    const prevValue =
      state.voicePreset ||
      localStorage.getItem("binaural_voice_preset") ||
      voiceSelect.value ||
      "default";
    voiceSelect.innerHTML = "";

    if (accountVoices.length === 0) {
      for (const opt of STATIC_VOICE_OPTIONS) {
        const el = document.createElement("option");
        el.value = opt.value;
        el.textContent = opt.label;
        voiceSelect.appendChild(el);
      }
      voiceSelect.value = VALID_VOICE_PRESETS.includes(prevValue) ? prevValue : "default";
      return;
    }

    const customList = accountVoices.filter((v) => v.category !== "premade");
    const premadeList = accountVoices.filter((v) => v.category === "premade");

    const defOpt = document.createElement("option");
    defOpt.value = "default";
    defOpt.textContent = "Agent標準";
    voiceSelect.appendChild(defOpt);

    if (customList.length > 0) {
      const grp = document.createElement("optgroup");
      grp.label = `アカウントのマイボイス (${customList.length}件)`;
      for (const v of customList) {
        const el = document.createElement("option");
        el.value = `account:${v.voice_id}`;
        const tag = v.category === "generated" ? "生成" : v.category === "cloned" ? "クローン" : v.category || "";
        el.textContent = tag ? `${v.name} [${tag}]` : v.name;
        grp.appendChild(el);
      }
      voiceSelect.appendChild(grp);
    }

    if (premadeList.length > 0) {
      const grp = document.createElement("optgroup");
      grp.label = `アカウント内プリセット (${premadeList.length}件)`;
      for (const v of premadeList) {
        const el = document.createElement("option");
        el.value = `account:${v.voice_id}`;
        el.textContent = v.name;
        grp.appendChild(el);
      }
      voiceSelect.appendChild(grp);
    }

    const manualGrp = document.createElement("optgroup");
    manualGrp.label = "手動設定プリセット";
    for (const opt of STATIC_VOICE_OPTIONS.slice(1)) {
      const el = document.createElement("option");
      el.value = opt.value;
      el.textContent = opt.label;
      manualGrp.appendChild(el);
    }
    voiceSelect.appendChild(manualGrp);

    if (Array.from(voiceSelect.options).some((o) => o.value === prevValue)) {
      voiceSelect.value = prevValue;
    } else {
      voiceSelect.value = "default";
      state.voicePreset = "default";
    }
    if (accountVoicesStatus) {
      accountVoicesStatus.textContent = `取得済み: 計 ${accountVoices.length} 件（マイボイス ${customList.length} 件）`;
    }
  }

  async function syncAccountVoices({ silent = false } = {}) {
    const apiKey = (elevenlabsApiKeyInput ? elevenlabsApiKeyInput.value.trim() : "") ||
      (localStorage.getItem(EL_API_KEY_STORAGE) || "").trim();
    if (!apiKey) {
      if (!silent) {
        openSheet(settingsSheet);
        const subDetails = settingsSheet ? settingsSheet.querySelector(".sub-details") : null;
        if (subDetails) subDetails.open = true;
        if (elevenlabsApiKeyInput) {
          setTimeout(() => {
            elevenlabsApiKeyInput.scrollIntoView({ behavior: "smooth", block: "center" });
            elevenlabsApiKeyInput.focus();
          }, 220);
        }
        showError("詳細設定の「ElevenLabs API Key（voices_read 権限付き）」を入力して取得を押してください。");
      }
      return false;
    }

    localStorage.setItem(EL_API_KEY_STORAGE, apiKey);
    if (syncAccountVoicesBtn) syncAccountVoicesBtn.disabled = true;
    if (voiceSyncQuickBtn) voiceSyncQuickBtn.disabled = true;
    if (accountVoicesStatus && !silent) {
      accountVoicesStatus.textContent = "ElevenLabs アカウントから全ボイスを取得中…";
    }

    try {
      const res = await fetch("https://api.elevenlabs.io/v1/voices", {
        method: "GET",
        headers: { "xi-api-key": apiKey },
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        const rawMsg = errBody?.detail?.message || `HTTP ${res.status}`;
        if (String(rawMsg).includes("voices_read") || res.status === 401) {
          throw new Error("APIキーに voices_read 権限がないか無効です（Voices: Read 有効キーを使用してください）");
        }
        throw new Error(rawMsg);
      }
      const data = await res.json();
      const list = Array.isArray(data?.voices) ? data.voices : [];
      const catRank = (c) => (c === "generated" ? 0 : c === "cloned" ? 1 : c === "professional" ? 2 : c === "premade" ? 4 : 3);
      accountVoices = list
        .filter((v) => v && v.voice_id && v.name)
        .map((v) => ({
          voice_id: v.voice_id,
          name: v.name,
          category: v.category || "other",
          language: v.labels?.language || "",
        }))
        .sort((a, b) => catRank(a.category) - catRank(b.category) || a.name.localeCompare(b.name, "ja"));

      localStorage.setItem(ACCOUNT_VOICES_STORAGE, JSON.stringify(accountVoices));
      rebuildVoiceSelectOptions();
      updateVoiceUi();
      const customCount = accountVoices.filter((v) => v.category !== "premade").length;
      if (!silent) {
        showError("");
        if (accountVoicesStatus) {
          accountVoicesStatus.textContent = `✓ ${accountVoices.length} 件のボイスを同期しました（マイボイス ${customCount} 件）`;
        }
      }
      return true;
    } catch (err) {
      if (!silent) {
        showError(`ボイス一覧の取得に失敗しました: ${err.message || err}`);
        if (accountVoicesStatus) {
          accountVoicesStatus.textContent = `取得エラー: ${err.message || err}`;
        }
      }
      return false;
    } finally {
      if (syncAccountVoicesBtn) syncAccountVoicesBtn.disabled = false;
      if (voiceSyncQuickBtn) voiceSyncQuickBtn.disabled = false;
    }
  }

  if (elevenlabsApiKeyInput) {
    const persistApiKey = () => {
      const k = elevenlabsApiKeyInput.value.trim();
      if (k) localStorage.setItem(EL_API_KEY_STORAGE, k);
      else localStorage.removeItem(EL_API_KEY_STORAGE);
    };
    elevenlabsApiKeyInput.addEventListener("change", persistApiKey);
    elevenlabsApiKeyInput.addEventListener("input", persistApiKey);
  }
  if (syncAccountVoicesBtn) {
    syncAccountVoicesBtn.addEventListener("click", () => syncAccountVoices({ silent: false }));
  }
  if (voiceSyncQuickBtn) {
    voiceSyncQuickBtn.addEventListener("click", () => syncAccountVoices({ silent: false }));
  }

  const initialVoicePreset = urlParams.get("voice") || localStorage.getItem("binaural_voice_preset") || "default";
  if (VALID_VOICE_PRESETS.includes(initialVoicePreset) || isAccountVoicePreset(initialVoicePreset)) {
    state.voicePreset = initialVoicePreset;
  }
  loadCachedAccountVoices();

  function showError(msg) {
    if (errorBannerTimer) {
      clearTimeout(errorBannerTimer);
      errorBannerTimer = null;
    }
    if (!msg) {
      errorBanner.textContent = "";
      errorBanner.classList.remove("show");
      return;
    }
    errorBanner.textContent = msg;
    errorBanner.classList.add("show");
    errorBannerTimer = setTimeout(() => {
      errorBanner.classList.remove("show");
    }, 6500);
  }

  function setStatus(kind, text) {
    if (statusText) statusText.textContent = text;
    if (profileStatusSub && !isSessionActive()) {
      profileStatusSub.textContent = "イヤホン推奨 · 3D耳元バイノーラル待機中";
    }
    if (signalBars) {
      signalBars.classList.toggle("hidden", kind !== "connected");
    }
  }

  function getSelectedVoiceId() {
    if (isAccountVoicePreset(state.voicePreset)) {
      return state.voicePreset.slice("account:".length).trim();
    }
    const meta = VOICE_INPUTS[state.voicePreset];
    return meta ? meta.el.value.trim() : "";
  }

  function updateVoiceUi() {
    if (voiceSelect && Array.from(voiceSelect.options).some((o) => o.value === state.voicePreset)) {
      voiceSelect.value = state.voicePreset;
    }
    const meta = getVoiceDisplayMeta(state.voicePreset);
    if (profileVoiceTitle) profileVoiceTitle.textContent = meta.label;
    if (callVoiceName) callVoiceName.textContent = meta.label;
    if (state.voicePreset === "default") {
      voiceActiveLabel.textContent = "Agent標準";
    } else if (isAccountVoicePreset(state.voicePreset)) {
      const tag = meta.category === "generated" ? "生成" : meta.category === "cloned" ? "クローン" : "アカウント";
      voiceActiveLabel.textContent = `${tag} · 選択中`;
    } else {
      const vid = getSelectedVoiceId();
      voiceActiveLabel.textContent = vid ? `${state.voicePreset} 設定済` : `${state.voicePreset} (ID未入力)`;
    }
    syncAvatarForCurrentVoice();
  }

  function syncRangeFill(el) {
    if (!el) return;
    const min = parseFloat(el.min || "0");
    const max = parseFloat(el.max || "100");
    const val = parseFloat(el.value || "0");
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    el.style.setProperty("--val-pct", `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`);
  }

  function syncAllRangeFills() {
    document.querySelectorAll(".dream-range").forEach(syncRangeFill);
  }

  function updateTalkButtonUi() {
    if (!talkBtn) return;
    if (!state.connected) {
      talkBtn.title = "AI通話接続中にマイク入力可能";
      talkBtn.setAttribute("aria-label", "マイク待機");
      talkBtn.classList.remove("talking");
      return;
    }
    if (state.micActive) {
      talkBtn.title = "マイクON（タップでOFF・Bluetoothステレオ復帰）";
      talkBtn.setAttribute("aria-label", "マイク入力中");
      talkBtn.classList.add("talking");
    } else {
      talkBtn.title = "マイクOFF（タップして話す）";
      talkBtn.setAttribute("aria-label", "マイクOFF");
      talkBtn.classList.remove("talking");
    }
  }

  // --- Always-Open In-Call Chat & 1-Tap ★ Save ---
  function bindStarButtonToTake(btn, take) {
    if (!btn || !take) return;
    btn.dataset.takeId = take.id;
    const refresh = () => {
      btn.classList.toggle("saved", Boolean(take.saved));
      btn.textContent = take.saved ? "★" : "☆";
      btn.title = take.saved ? "0cr固定ライブラリに保存済み" : "タップして0cr固定ライブラリへ保存";
    };
    refresh();
    btn.onclick = async () => {
      if (take.saved) return;
      await saveTakeToLibrary(take);
      refresh();
    };
  }

  function refreshAllStarButtons() {
    const buttons = captionBox.querySelectorAll(".star-save-btn[data-take-id]");
    buttons.forEach((btn) => {
      const take = capturedTakes.find((t) => t.id === btn.dataset.takeId);
      if (take) {
        btn.classList.toggle("saved", Boolean(take.saved));
        btn.textContent = take.saved ? "★" : "☆";
      }
    });
  }

  function appendCaption(role, text, opts = {}) {
    if (!text) return null;
    const hint = captionBox.querySelector(".chat-hint");
    if (hint) hint.remove();

    const row = document.createElement("div");
    row.className = `chat-bubble-row ${role === "agent" ? "agent" : "user"}`;

    const bubble = document.createElement("div");
    bubble.className = `chat-bubble ${role === "agent" ? "agent" : "user"}`;
    if (role === "agent" && !opts.isSystem && /\[[a-z_ -]{2,20}\]/i.test(text)) {
      const parts = String(text).split(/(\[[a-z_ -]{2,20}\])/gi);
      for (const part of parts) {
        if (!part) continue;
        if (/^\[[a-z_ -]{2,20}\]$/i.test(part)) {
          const chip = document.createElement("span");
          chip.className = "tag-chip";
          chip.textContent = part;
          bubble.appendChild(chip);
        } else {
          bubble.appendChild(document.createTextNode(part));
        }
      }
    } else {
      bubble.textContent = text;
    }
    row.appendChild(bubble);

    let starBtn = null;
    if (role === "agent" && !opts.isSystem) {
      starBtn = document.createElement("button");
      starBtn.type = "button";
      starBtn.className = "star-save-btn";
      starBtn.textContent = "☆";
      starBtn.title = "タップして0cr固定ライブラリへ保存";
      row.appendChild(starBtn);

      if (currentTurnCapture) {
        currentTurnCapture.starBtns.push(starBtn);
        starBtn.onclick = () => {
          currentTurnCapture.autoSaveOnFlush = true;
          starBtn.classList.add("saved");
          starBtn.textContent = "★";
        };
      } else if (lastFinalizedTake && Date.now() - lastFinalizedTake.createdAt < 4500) {
        bindStarButtonToTake(starBtn, lastFinalizedTake);
      } else {
        starBtn.onclick = () => {
          showError("この返答の音声データがまだ採取されていないか、テキストのみの通知です。");
        };
      }
    }

    captionBox.appendChild(row);
    while (captionBox.children.length > 36) {
      captionBox.removeChild(captionBox.firstChild);
    }
    captionBox.scrollTop = captionBox.scrollHeight;
    return starBtn;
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
    reverbSend.gain.value = state.reverbAmount;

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
    masterGain.gain.value = state.masterVolume;

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyserBins = new Uint8Array(analyser.frequencyBinCount);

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
    masterGain.connect(analyser);
    analyser.connect(audioCtx.destination);

    applySpatialToAudio(true);
    return audioCtx;
  }

  function isZeroDistanceActive() {
    return state.mode === "zero-drift" || Boolean(state.zeroDistanceForce);
  }

  function computeBinauralParams(x, z) {
    const zeroDist = isZeroDistanceActive();
    const dist = Math.max(0.16, Math.hypot(x, z));
    const sinAz = Math.max(-1, Math.min(1, x / dist));
    const panMag = Math.abs(sinAz);
    const closeness = Math.max(0, Math.min(1, (0.95 - dist) / 0.78));
    const depth = state.binauralDepth;

    // Zero-distance mode intensifies ILD (up to 34dB far-ear attenuation), far-ear head shadow (down to 580Hz),
    // near-ear-only 8.5kHz breath air, warmth (+7.8dB), mid intimacy dip (-2.6dB), and collapses room reverb (~1.5%).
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
    const farCutoff = Math.max(shadowFloor, baseCutoff * Math.pow((zeroDist ? 620 : 950) / Math.max(baseCutoff, 1000), shadowStrength));

    const cutL = sinAz > 0 ? farCutoff : baseCutoff;
    const cutR = sinAz < 0 ? farCutoff : baseCutoff;

    // Per-ear air shelf (8.5kHz) boosts airy breath ONLY on the near ear in zero-distance mode
    const nearAirBoost = zeroDist ? (2.4 + 2.6 * closeness) * state.proximityAmount : 0.0;
    const airGainL = sinAz <= 0 ? nearAirBoost * (0.35 + 0.65 * panMag) : nearAirBoost * (1 - panMag) * 0.35;
    const airGainR = sinAz >= 0 ? nearAirBoost * (0.35 + 0.65 * panMag) : nearAirBoost * (1 - panMag) * 0.35;

    const lowBoost = closeness * (zeroDist ? 7.8 : 5.0) * state.proximityAmount;
    const highBoost = zeroDist
      ? 0.6 * state.proximityAmount
      : (closeness * 3.5 - (1 - closeness) * 1.5) * state.proximityAmount;

    const reverbLevel = zeroDist
      ? Math.min(state.reverbAmount, 0.018 + (1 - closeness) * 0.04)
      : state.reverbAmount;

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

  let bgSpatialScheduledUntil = 0;

  function getMotionTimeSec() {
    return audioCtx ? audioCtx.currentTime : performance.now() / 1000;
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
      airL ? airL.gain : null,
      airR ? airR.gain : null,
      lowShelf.gain,
      highShelf.gain,
      reverbSend ? reverbSend.gain : null,
    ].filter(Boolean);
    for (const p of params) {
      try {
        if (typeof p.cancelAndHoldAtTime === "function") p.cancelAndHoldAtTime(now);
        else p.cancelScheduledValues(now);
      } catch (_) {}
    }
  }

  /**
   * Pre-schedule smooth 3D binaural trajectories directly onto native Web Audio AudioParams
   * so ear-to-ear drift & micro-sway keep moving inside iOS's native audio thread even when
   * the iPhone screen locks/sleeps and pauses requestAnimationFrame!
   */
  function scheduleBackgroundSpatialAutomation(horizonSec = 180, stepSec = 0.4) {
    if (!audioCtx || !gainL || !gainR || !SpatialVisualLib || !SpatialVisualLib.computeOrganicPosition) return;
    if (audioCtx.state !== "running") return;

    const now = audioCtx.currentTime;
    cancelBackgroundSpatialAutomation();

    const startPos = SpatialVisualLib.computeOrganicPosition({
      mode: state.mode,
      baseX: state.targetX,
      baseZ: state.targetZ,
      timeSec: now,
      swayAmount: state.spatialSway,
      isDragging: false,
      seedOffset: state.motionSeedOffset,
    });
    const p0 = computeBinauralParams(startPos.x, startPos.z);
    gainL.gain.setValueAtTime(p0.gL, now);
    gainR.gain.setValueAtTime(p0.gR, now);
    delayL.delayTime.setValueAtTime(p0.dL, now);
    delayR.delayTime.setValueAtTime(p0.dR, now);
    shadowL.frequency.setValueAtTime(p0.cutL, now);
    shadowR.frequency.setValueAtTime(p0.cutR, now);
    if (airL) airL.gain.setValueAtTime(p0.airGainL, now);
    if (airR) airR.gain.setValueAtTime(p0.airGainR, now);
    lowShelf.gain.setValueAtTime(p0.lowBoost, now);
    highShelf.gain.setValueAtTime(p0.highBoost, now);
    if (reverbSend) reverbSend.gain.setValueAtTime(p0.reverbLevel, now);

    const steps = Math.ceil(horizonSec / stepSec);
    for (let i = 1; i <= steps; i++) {
      const t = now + i * stepSec;
      const pos = SpatialVisualLib.computeOrganicPosition({
        mode: state.mode,
        baseX: state.targetX,
        baseZ: state.targetZ,
        timeSec: t,
        swayAmount: state.spatialSway,
        isDragging: false,
        seedOffset: state.motionSeedOffset,
      });
      const p = computeBinauralParams(pos.x, pos.z);
      gainL.gain.linearRampToValueAtTime(p.gL, t);
      gainR.gain.linearRampToValueAtTime(p.gR, t);
      delayL.delayTime.linearRampToValueAtTime(p.dL, t);
      delayR.delayTime.linearRampToValueAtTime(p.dR, t);
      shadowL.frequency.linearRampToValueAtTime(p.cutL, t);
      shadowR.frequency.linearRampToValueAtTime(p.cutR, t);
      if (airL) airL.gain.linearRampToValueAtTime(p.airGainL, t);
      if (airR) airR.gain.linearRampToValueAtTime(p.airGainR, t);
      lowShelf.gain.linearRampToValueAtTime(p.lowBoost, t);
      highShelf.gain.linearRampToValueAtTime(p.highBoost, t);
      if (reverbSend) reverbSend.gain.linearRampToValueAtTime(p.reverbLevel, t);
    }
    bgSpatialScheduledUntil = now + horizonSec;
  }

  function applySpatialToAudio(immediate = false) {
    if (!audioCtx || !gainL || !gainR) return;
    if (bgSpatialScheduledUntil > 0 && document.hidden) return;
    const now = audioCtx.currentTime;
    const tc = immediate ? 0.005 : 0.05;
    const p = computeBinauralParams(state.x, state.z);

    gainL.gain.setTargetAtTime(p.gL, now, tc);
    gainR.gain.setTargetAtTime(p.gR, now, tc);
    delayL.delayTime.setTargetAtTime(p.dL, now, tc);
    delayR.delayTime.setTargetAtTime(p.dR, now, tc);
    shadowL.frequency.setTargetAtTime(p.cutL, now, tc);
    shadowR.frequency.setTargetAtTime(p.cutR, now, tc);
    if (airL) airL.gain.setTargetAtTime(p.airGainL, now, tc);
    if (airR) airR.gain.setTargetAtTime(p.airGainR, now, tc);

    if (subCutFilter) subCutFilter.frequency.setTargetAtTime(p.zeroDist ? 62 : 28, now, 0.12);
    if (intimacyDip) intimacyDip.gain.setTargetAtTime(p.zeroDist ? -2.6 : 0.0, now, 0.12);
    if (deEsser) deEsser.gain.setTargetAtTime(p.zeroDist ? -2.8 : 0.0, now, 0.12);
    if (compressor) {
      compressor.threshold.setTargetAtTime(p.zeroDist ? -16 : -3, now, 0.15);
      compressor.ratio.setTargetAtTime(p.zeroDist ? 3.1 : 2.0, now, 0.15);
      compressor.attack.setTargetAtTime(p.zeroDist ? 0.004 : 0.008, now, 0.15);
    }

    lowShelf.gain.setTargetAtTime(p.lowBoost, now, 0.08);
    highShelf.gain.setTargetAtTime(p.highBoost, now, 0.08);
    reverbSend.gain.setTargetAtTime(p.reverbLevel, now, 0.10);
    masterGain.gain.setTargetAtTime(state.masterVolume, now, 0.05);
  }

  // --- Prototype Call Token & Usage Monitor ---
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
    return Math.max(1, Math.round(clean.length * 1.35));
  }

  function formatMmSs(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  function updateUsageUi() {
    const totalTok = usage.inputTokens + usage.outputTokens;
    const elapsedMin = usage.elapsedSec / 60;
    const activeSec = Math.min(usage.elapsedSec, usage.agentAudioSec + (usage.cueTurns + usage.chatTurns) * 3.5);
    const quietSec = Math.max(0, usage.elapsedSec - activeSec);
    const estYen = (activeSec / 60) * 13.5 + (quietSec / 60) * 1.2;
    const presetLabel = (TONE_PRESETS[state.tonePreset] || TONE_PRESETS.default).label;

    if (usageTokensTotal) usageTokensTotal.textContent = `${totalTok.toLocaleString()} tok`;
    if (usageTokensSplit) usageTokensSplit.textContent = `入 ${usage.inputTokens.toLocaleString()} / 出 ${usage.outputTokens.toLocaleString()}`;
    if (usageElapsed) usageElapsed.textContent = formatMmSs(usage.elapsedSec);
    if (usageAudioSec) usageAudioSec.textContent = `音声 ${formatMmSs(usage.agentAudioSec)}`;
    if (usageTtsChars) usageTtsChars.textContent = `${usage.ttsChars.toLocaleString()} 文字`;
    if (usageTurns) usageTurns.textContent = `自動 ${usage.cueTurns} / 会話 ${usage.chatTurns}`;
    if (usageCostYen) usageCostYen.textContent = `¥${estYen.toFixed(1)}`;
    if (usageSavedClips) usageSavedClips.textContent = `固定節約 ${usage.savedClips}回`;

    if (usageStateBadge) {
      if (usage.active) {
        usageStateBadge.textContent = `計測中 (${elapsedMin.toFixed(1)}分)`;
        usageStateBadge.className = "tiny-badge live";
      } else if (usage.finalized) {
        usageStateBadge.textContent = "通話終了・確定";
        usageStateBadge.className = "tiny-badge final";
      } else {
        usageStateBadge.textContent = "待機中";
        usageStateBadge.className = "tiny-badge";
      }
    }

    if (callTopUsageText) {
      if (state.connected) {
        callTopUsageText.textContent = `AI ¥${estYen.toFixed(1)} · ${totalTok.toLocaleString()}tok`;
      } else if (routineState.active || state.fixedLoopRunning) {
        callTopUsageText.textContent = `0cr 固定再生中`;
      } else if (usage.finalized) {
        callTopUsageText.textContent = `前回 ¥${estYen.toFixed(1)}`;
      } else {
        callTopUsageText.textContent = `0cr 待機`;
      }
    }

    if (profileUsageLine) {
      if (usage.finalized || totalTok > 0) {
        profileUsageLine.textContent = `前回 ¥${estYen.toFixed(1)} (${totalTok.toLocaleString()}tok) · トーン: ${presetLabel}`;
      } else {
        profileUsageLine.textContent = `待機中 · トーン: ${presetLabel}`;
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
    usage.rollingHistoryTokens = 320;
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
      `[計測結果] 通話 ${formatMmSs(usage.elapsedSec)} / AI音声 ${formatMmSs(usage.agentAudioSec)} / 推定 ${totalTok.toLocaleString()} tok (TTS ${usage.ttsChars}文字)`,
      { isSystem: true }
    );
  }

  function recordUserTurnUsage(text, isAutoCue = false) {
    if (!usage.active) return;
    const msgTok = estimateTokensJa(text);
    usage.inputTokens += Math.min(3500, usage.rollingHistoryTokens) + msgTok;
    usage.rollingHistoryTokens = Math.min(3500, usage.rollingHistoryTokens + msgTok);
    if (isAutoCue) usage.cueTurns += 1;
    else usage.chatTurns += 1;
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

  // --- Room-Air Bridge ---
  function startAirBridge() {
    stopAirBridge();
    if (!state.airBridgeEnabled) return;
    if (!state.connected && !routineState.active && !state.fixedLoopRunning) return;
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
      ch[i] = (b0 + b1 + b2) * 0.012 * swell;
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

  // --- 45 Native ElevenLabs ASMR Textures ---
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

  // Context-Aware Director & Fixed Clips Library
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
  const capturedTakes = [];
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

  function getClipCountsByCategory() {
    const counts = {};
    for (const cat of DirectorLib.CATEGORIES) {
      counts[cat] = fixedClipsByCategory[cat].length;
    }
    return counts;
  }

  function getAllSelectableClips() {
    const list = [];
    for (const cat of DirectorLib.CATEGORIES) {
      for (const clip of fixedClipsByCategory[cat]) {
        list.push({
          id: clip.id,
          title: clip.title,
          category: cat,
          categoryLabel: DirectorLib.CATEGORY_META[cat]?.shortLabel || cat,
          saved: Boolean(clip.saved),
          clip,
        });
      }
    }
    return list;
  }

  function findClipById(id) {
    for (const cat of DirectorLib.CATEGORIES) {
      const found = fixedClipsByCategory[cat].find((c) => c.id === id);
      if (found) return { clip: found, category: cat };
    }
    return null;
  }

  function registerTakeInFixedLibrary(take) {
    const cat = DirectorLib.CATEGORIES.includes(take.category) ? take.category : "breath";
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
    renderRoutineBuilderSteps();
    renderRoutineList();
  }

  function removeTakeFromFixedLibrary(takeId) {
    for (const c of DirectorLib.CATEGORIES) {
      fixedClipsByCategory[c] = fixedClipsByCategory[c].filter((item) => item.id !== takeId);
    }
    updateFixedClipsSummaryUi();
    renderRoutineBuilderSteps();
    renderRoutineList();
  }

  async function saveTakeToLibrary(take) {
    if (!take) return;
    take.saved = true;
    registerTakeInFixedLibrary(take);
    await RecorderLib.saveClipToDb({
      id: take.id,
      text: take.text,
      category: take.category,
      voicePreset: take.voicePreset,
      voiceName: take.voiceName || getVoiceDisplayMeta(take.voicePreset).label,
      tonePreset: take.tonePreset,
      sampleRate: take.sampleRate,
      durationMs: take.durationMs,
      wavBuffer: take.wavBuffer,
      createdAt: take.createdAt,
    }).catch(() => {});
    renderCapturedTakesUi();
    refreshAllStarButtons();
  }

  function updateCaptureSelectionSummary() {
    const savedCount = capturedTakes.filter((t) => t.saved).length;
    const selectedCount = capturedTakes.filter((t) => t.selected).length;
    if (captureSummaryBadge) {
      captureSummaryBadge.textContent =
        selectedCount > 0
          ? `採取 ${capturedTakes.length} / 保存 ${savedCount} / 選択 ${selectedCount}`
          : `採取 ${capturedTakes.length} / 保存 ${savedCount}`;
    }
    if (selectAllTakesBtn) {
      const allSelected = capturedTakes.length > 0 && selectedCount === capturedTakes.length;
      selectAllTakesBtn.textContent = allSelected ? "すべて解除" : "すべて選択";
    }
    if (downloadSelectedZipBtn) {
      const targetCount = selectedCount > 0 ? selectedCount : savedCount;
      downloadSelectedZipBtn.textContent =
        selectedCount > 0
          ? `選択${selectedCount}件をZIP保存（iPhone）`
          : targetCount > 0
            ? `保存済${targetCount}件をZIP保存（iPhone）`
            : "ZIP一括保存（iPhoneファイル）";
    }
  }

  function renderCapturedTakesUi() {
    if (!capturedTakesList) return;
    updateCaptureSelectionSummary();
    syncVoiceClipFilterOptions();

    if (capturedTakes.length === 0) {
      capturedTakesList.innerHTML =
        '<div class="hint">通話中の AI 返答が自動で溜まります。通話チャットの ★ または下のチェックから 0cr 固定保存できます。</div>';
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
        updateCaptureSelectionSummary();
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
      const voiceLabel = take.voiceName || getVoiceDisplayMeta(take.voicePreset).label || take.voicePreset;
      info.innerHTML = `${voiceLabel} · ${secStr}` + (take.saved ? ' · <span class="take-saved-tag">保存済(0cr)</span>' : "");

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
          await saveTakeToLibrary(take);
        }
      });

      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "take-icon-btn";
      playBtn.textContent = "▶";
      playBtn.title = "バイノーラル試聴 (0cr)";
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
      delBtn.addEventListener("click", async () => {
        const idx = capturedTakes.indexOf(take);
        if (idx >= 0) capturedTakes.splice(idx, 1);
        if (take.saved) {
          removeTakeFromFixedLibrary(take.id);
          await RecorderLib.deleteClipFromDb(take.id).catch(() => {});
        }
        renderCapturedTakesUi();
        refreshAllStarButtons();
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
    if (durationMs < 250) return;

    const wavBuffer = RecorderLib.encodePcm16ToWavBuffer(merged, cap.sampleRate);
    const take = {
      id: `take-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: cap.text || "",
      category: cap.category || asmrDirector.primaryCategory || "breath",
      voicePreset: cap.voicePreset || state.voicePreset,
      voiceName: getVoiceDisplayMeta(cap.voicePreset || state.voicePreset).label,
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

    for (const btn of cap.starBtns || []) {
      bindStarButtonToTake(btn, take);
    }
    if (cap.autoSaveOnFlush) {
      saveTakeToLibrary(take);
    }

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
        starBtns: [],
        autoSaveOnFlush: false,
      };
    }
    currentTurnCapture.chunks.push(pcm16);
    if (currentTurnCapture.finalizeTimer) clearTimeout(currentTurnCapture.finalizeTimer);
    currentTurnCapture.finalizeTimer = setTimeout(() => flushCurrentTurnCapture(), 950);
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
    updateFixedClipsSummaryUi();
    renderRoutineBuilderSteps();
    renderRoutineList();
  }

  function getTotalFixedClipCount() {
    return Object.values(fixedClipsByCategory).reduce((acc, list) => acc + list.length, 0);
  }

  function updateContextBadgeUi(customLabel = null) {
    const summary = asmrDirector.getSummary();
    if (contextMoodBadge) {
      contextMoodBadge.textContent = customLabel || summary.shortLabel || summary.label;
    }
    cueButtons.forEach((btn) => {
      const cat = btn.dataset.cue;
      btn.classList.toggle("active-mood", state.contextLinked && cat === summary.primaryCategory);
      btn.classList.toggle("has-fixed", Boolean(fixedClipsByCategory[cat] && fixedClipsByCategory[cat].length > 0));
    });
  }

  function updateFixedClipsSummaryUi() {
    const total = getTotalFixedClipCount();
    const parts = DirectorLib.CATEGORIES
      .filter((cat) => fixedClipsByCategory[cat].length > 0)
      .map((cat) => `${DirectorLib.CATEGORY_META[cat].shortLabel}:${fixedClipsByCategory[cat].length}`);

    if (fixedClipsSummary) {
      fixedClipsSummary.textContent =
        total === 0 ? "未読込（通話チャットの ★ 保存か MP3 読込で 0cr 再生できます）" : `計${total}本 [${parts.join(" / ")}]`;
    }
    if (profileClipsStatus) {
      profileClipsStatus.textContent =
        total === 0 ? "0本（MP3読込 or 通話から★保存）" : `計${total}本 準備OK [${parts.join(" / ")}]`;
    }
    updateContextBadgeUi();
    updateProfileRoutineCard();
  }

  function handleLocalFilesSelected(files, categoryOverride = "auto") {
    const list = Array.from(files || []);
    if (list.length === 0) return;
    for (const file of list) {
      const cat = categoryOverride === "auto" ? DirectorLib.inferCategoryFromFilename(file.name) : categoryOverride;
      fixedClipsByCategory[cat].push({
        id: `local-${nextFixedClipId++}`,
        title: file.name.replace(/\.[^.]+$/, ""),
        file,
        buffer: null,
        saved: false,
      });
    }
    updateFixedClipsSummaryUi();
    renderRoutineBuilderSteps();
    renderRoutineList();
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
      if (!routineState.active) {
        updateContextBadgeUi(`${result.spatialHint.label} · ${result.summary.shortLabel}`);
      }
    } else if (!routineState.active) {
      updateContextBadgeUi();
    }
  }

  // --- Fixed Clip Playback & Loop ---
  function clearFixedLoopTimer() {
    if (fixedLoopTimer) {
      clearTimeout(fixedLoopTimer);
      fixedLoopTimer = null;
    }
  }

  function clearRoutineLoopTimer() {
    if (routineState.loopTimer) {
      clearTimeout(routineState.loopTimer);
      routineState.loopTimer = null;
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
    if (ReplyVarietyLib && state.clipVarietyEnabled) {
      src.playbackRate.value = ReplyVarietyLib.computeSubtlePlaybackRate(true, 0.022);
    }
    if (clip.id) {
      recentPlayedClipIds.push(clip.id);
      if (recentPlayedClipIds.length > 8) recentPlayedClipIds.shift();
    }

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

      if (routineState.active) {
        scheduleNextRoutineClipTurn();
      } else if (voiceRandomLoop.active) {
        scheduleNextVoiceRandomTurn();
      } else if (state.fixedLoopRunning) {
        scheduleNextFixedLoopTurn();
      } else if (state.connected && state.autoStreamEnabled && !state.freeMode) {
        scheduleNextAutoStreamTurn();
      }
    };

    src.start(now);
    if (usage.active) {
      usage.savedClips += 1;
      usage.savedAudioSec += clip.buffer ? clip.buffer.duration : 0;
      updateUsageUi();
    }
    if (!routineState.active) {
      const meta = DirectorLib.CATEGORY_META[category] || DirectorLib.CATEGORY_META.breath;
      updateContextBadgeUi(`0cr再生: ${meta.shortLabel}`);
    }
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
    const delayMs = Math.max(1500, getAutoDelayMs() * 0.55);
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
        const anyCat = DirectorLib.CATEGORIES.find((c) => fixedClipsByCategory[c].length > 0);
        if (anyCat) {
          const list = fixedClipsByCategory[anyCat];
          const deck = state.clipVarietyEnabled ? getShuffleDeck(categoryShuffleDecks, anyCat) : null;
          const draw = deck ? deck.next(list) : null;
          const clip = draw ? draw.item : list[Math.floor(Math.random() * list.length)];
          playFixedClip(clip, anyCat, { x: spot.x, z: spot.z }).catch((err) => {
            showError(`固定クリップ再生エラー: ${err.message || err}`);
          });
        }
      }
    }, delayMs);
  }

  function startFixedLoopMode() {
    if (getTotalFixedClipCount() === 0) {
      showError("先に MP3 ファイルを読み込むか、通話から AI セリフを ★ 保存してください。");
      return;
    }
    showError("");
    stopAllSessions(false);
    lastSessionLaunch = { type: "fixed_loop", routine: null };
    showScreen("call");
    setCallUiState("active");
    closeSheet(testSheet);

    state.fixedLoopRunning = true;
    if (fixedLoopBtn) {
      fixedLoopBtn.textContent = "固定音声ループを停止";
      fixedLoopBtn.classList.add("active");
    }
    setStatus("connected", "固定バイノーラル再生中 (0cr)");
    updateUsageUi();
    startAirBridge();
    requestWakeLock();
    startSleepTimer();
    resetAutoDimTimer();

    const anyCat =
      fixedClipsByCategory[asmrDirector.primaryCategory]?.length > 0
        ? asmrDirector.primaryCategory
        : DirectorLib.CATEGORIES.find((c) => fixedClipsByCategory[c].length > 0);
    if (anyCat) {
      playFixedClip(fixedClipsByCategory[anyCat][0], anyCat).catch((err) => {
        showError(`固定クリップ再生エラー: ${err.message || err}`);
      });
    }
  }

  // --- Per-Voice Saved Clips Random Playback (0cr, Fisher-Yates Playlist Shuffle) ---
  const voiceRandomDecks = new Map();
  const categoryShuffleDecks = new Map();

  function getShuffleDeck(map, key) {
    if (!ReplyVarietyLib || !ReplyVarietyLib.ShuffleDeck) return null;
    if (!map.has(key)) map.set(key, new ReplyVarietyLib.ShuffleDeck());
    return map.get(key);
  }

  const voiceRandomLoop = {
    active: false,
    voiceKey: "__all__",
    voiceLabel: "全ボイス",
    timer: null,
  };

  function clearVoiceRandomTimer() {
    if (voiceRandomLoop.timer) {
      clearTimeout(voiceRandomLoop.timer);
      voiceRandomLoop.timer = null;
    }
  }

  function syncVoiceClipFilterOptions() {
    if (!profileVoiceClipSelect || !ReplyVarietyLib) return;
    const prev = profileVoiceClipSelect.value || "__all__";
    const groups = ReplyVarietyLib.groupSavedClipsByVoice(capturedTakes, (k) => getVoiceDisplayMeta(k).label);
    const totalSaved = groups.reduce((acc, g) => acc + g.count, 0);

    profileVoiceClipSelect.innerHTML = "";
    const allOpt = document.createElement("option");
    allOpt.value = "__all__";
    allOpt.textContent = `全ボイス（保存済 ${totalSaved}本）`;
    profileVoiceClipSelect.appendChild(allOpt);

    for (const g of groups) {
      const opt = document.createElement("option");
      opt.value = g.key;
      opt.textContent = `${g.label}（${g.count}本）`;
      profileVoiceClipSelect.appendChild(opt);
    }

    if (Array.from(profileVoiceClipSelect.options).some((o) => o.value === prev)) {
      profileVoiceClipSelect.value = prev;
    } else {
      profileVoiceClipSelect.value = "__all__";
    }
  }

  function updateVoiceRandomUi() {
    if (profileVoiceRandomBtn) {
      profileVoiceRandomBtn.textContent = voiceRandomLoop.active ? "■ 停止" : "▶ ランダム";
    }
    if (voiceRandomStatusBadge) {
      voiceRandomStatusBadge.textContent = voiceRandomLoop.active
        ? `再生中: ${voiceRandomLoop.voiceLabel}`
        : "待機中";
    }
  }

  function stopVoiceRandomLoop() {
    voiceRandomLoop.active = false;
    clearVoiceRandomTimer();
    updateVoiceRandomUi();
  }

  function pickAndPlayVoiceRandomClip(voiceKey, { keepLooping = false } = {}) {
    if (!ReplyVarietyLib) return false;
    const pool = ReplyVarietyLib.filterClipsByVoiceKey(capturedTakes, voiceKey);
    if (pool.length === 0) {
      showError("このボイスの保存済み（★）クリップがまだありません。");
      if (keepLooping) stopVoiceRandomLoop();
      return false;
    }
    const deck = getShuffleDeck(voiceRandomDecks, voiceKey || "__all__");
    const draw = deck ? deck.next(pool) : { item: pool[0], index: 1, total: pool.length, lap: 1 };
    if (!draw || !draw.item) return false;
    const chosen = draw.item;

    const spot = EAR_SPOTS[earSpotIdx % EAR_SPOTS.length];
    earSpotIdx += 1;
    const clipObj = {
      id: chosen.id,
      title: RecorderLib.buildClipTitleFromText(chosen.text, chosen.category, 1),
      wavBuffer: chosen.wavBuffer,
      buffer: null,
    };
    const vLabel = chosen.voiceName || getVoiceDisplayMeta(chosen.voicePreset).label || "保存ボイス";
    playFixedClip(clipObj, chosen.category, { x: spot.x, z: spot.z })
      .then(() => {
        if (voiceRandomLoop.active) {
          updateContextBadgeUi(`🎲 ${vLabel} (${draw.index}/${draw.total}): ${clipObj.title}`);
        }
      })
      .catch((err) => showError(`ランダム再生エラー: ${err.message || err}`));
    return true;
  }

  function scheduleNextVoiceRandomTurn() {
    clearVoiceRandomTimer();
    if (!voiceRandomLoop.active) return;
    const delayMs = Math.max(900, getAutoDelayMs() * 0.55);
    voiceRandomLoop.timer = setTimeout(() => {
      voiceRandomLoop.timer = null;
      if (!voiceRandomLoop.active || activeFixedClipSource) return;
      pickAndPlayVoiceRandomClip(voiceRandomLoop.voiceKey, { keepLooping: true });
    }, delayMs);
  }

  function startVoiceRandomLoop(voiceKey) {
    const pool = ReplyVarietyLib ? ReplyVarietyLib.filterClipsByVoiceKey(capturedTakes, voiceKey) : [];
    if (pool.length === 0) {
      showError("選択したボイスの保存済み（★）クリップがありません。先に通話で ★ 保存してください。");
      return;
    }
    showError("");
    stopAllSessions(false);

    const optEl = profileVoiceClipSelect ? profileVoiceClipSelect.selectedOptions[0] : null;
    voiceRandomLoop.active = true;
    voiceRandomLoop.voiceKey = voiceKey || "__all__";
    voiceRandomLoop.voiceLabel =
      voiceKey === "__all__"
        ? "全ボイス"
        : (pool[0].voiceName || getVoiceDisplayMeta(voiceKey).label || (optEl ? optEl.textContent : voiceKey));
    const deck = getShuffleDeck(voiceRandomDecks, voiceRandomLoop.voiceKey);
    if (deck) deck.reset();

    showScreen("call");
    setCallUiState("active");
    ensureAudioContext().resume();
    requestWakeLock();
    setStatus("connected", `ランダム再生中 (${voiceRandomLoop.voiceLabel} · 0cr)`);
    updateVoiceRandomUi();
    pickAndPlayVoiceRandomClip(voiceRandomLoop.voiceKey, { keepLooping: true });
  }

  function stopFixedLoopMode() {
    state.fixedLoopRunning = false;
    clearFixedLoopTimer();
    stopFixedClip(0.16);
    if (fixedLoopBtn) {
      fixedLoopBtn.textContent = "固定音声のみで再生 (0cr)";
      fixedLoopBtn.classList.remove("active");
    }
    if (!state.connected && !routineState.active) {
      stopAirBridge();
      setStatus("", "待機中");
      updateUsageUi();
    }
  }

  // --- 3-Mode Hybrid Bedtime Routine Engine ---
  let builderSteps = [
    { mode: "category_auto", category: "sasu", move: "left", minutes: 5, clipIds: [] },
    { mode: "category_auto", category: "breath", move: "drift", minutes: 10, clipIds: [] },
  ];

  function getSelectedRoutine() {
    if (!RoutinesLib) return null;
    const all = RoutinesLib.listAllRoutines();
    const selId = RoutinesLib.getSelectedRoutineId();
    return all.find((r) => r.id === selId) || all[0] || null;
  }

  function updateProfileRoutineCard() {
    const r = getSelectedRoutine();
    if (!r || !RoutinesLib) return;
    const totalMin = RoutinesLib.getTotalMinutes(r);
    const usesAi = RoutinesLib.routineUsesAnyAi(r, getClipCountsByCategory());
    if (profileRoutineName) profileRoutineName.textContent = r.name;
    if (profileRoutineMeta) {
      profileRoutineMeta.textContent = `${totalMin}分 · ${usesAi ? "AI会話＋固定ハイブリッド" : "完全0クレジット固定再生"}`;
    }
  }

  function renderRoutineList() {
    if (!routineList || !RoutinesLib) return;
    const all = RoutinesLib.listAllRoutines();
    const selId = RoutinesLib.getSelectedRoutineId();
    const counts = getClipCountsByCategory();
    routineList.innerHTML = "";

    for (const r of all) {
      const card = document.createElement("div");
      card.className = "routine-item" + (r.id === selId ? " selected" : "");

      const top = document.createElement("div");
      top.className = "routine-item-top";

      const title = document.createElement("div");
      title.className = "routine-item-title";
      title.textContent = r.name;

      const badge = document.createElement("span");
      const usesAi = RoutinesLib.routineUsesAnyAi(r, counts);
      badge.className = "tiny-badge" + (usesAi ? "" : " live");
      badge.textContent = `${RoutinesLib.getTotalMinutes(r)}分 · ${usesAi ? "AI併用" : "0cr"}`;

      top.appendChild(title);
      top.appendChild(badge);

      const desc = document.createElement("div");
      desc.className = "routine-item-desc";
      desc.textContent = RoutinesLib.formatRoutineStepsShort(r.steps);

      const actions = document.createElement("div");
      actions.className = "routine-item-actions";

      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "mini-btn";
      playBtn.textContent = "▶ 今すぐ開始";
      playBtn.addEventListener("click", () => {
        RoutinesLib.setSelectedRoutineId(r.id);
        updateProfileRoutineCard();
        renderRoutineList();
        closeSheet(routineSheet);
        startRoutine(r);
      });

      const selectBtn = document.createElement("button");
      selectBtn.type = "button";
      selectBtn.className = "mini-btn";
      selectBtn.textContent = r.id === selId ? "今夜に設定中 ✓" : "今夜に設定";
      selectBtn.addEventListener("click", () => {
        RoutinesLib.setSelectedRoutineId(r.id);
        updateProfileRoutineCard();
        renderRoutineList();
      });

      actions.appendChild(playBtn);
      actions.appendChild(selectBtn);

      if (!r.isPreset) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "mini-btn";
        delBtn.textContent = "削除";
        delBtn.addEventListener("click", () => {
          RoutinesLib.deleteCustomRoutine(r.id);
          updateProfileRoutineCard();
          renderRoutineList();
        });
        actions.appendChild(delBtn);
      }

      card.appendChild(top);
      card.appendChild(desc);
      card.appendChild(actions);
      routineList.appendChild(card);
    }
  }

  function renderRoutineBuilderSteps() {
    if (!routineBuilderSteps || !RoutinesLib) return;
    const allClips = getAllSelectableClips();
    routineBuilderSteps.innerHTML = "";

    builderSteps.forEach((step, idx) => {
      const card = document.createElement("div");
      card.className = "builder-step-card";

      const head = document.createElement("div");
      head.className = "group-row-head";
      const label = document.createElement("span");
      label.className = "group-label";
      label.textContent = `ステップ ${idx + 1}`;
      head.appendChild(label);

      if (builderSteps.length > 1) {
        const rmBtn = document.createElement("button");
        rmBtn.type = "button";
        rmBtn.className = "take-icon-btn";
        rmBtn.textContent = "削除";
        rmBtn.addEventListener("click", () => {
          builderSteps.splice(idx, 1);
          renderRoutineBuilderSteps();
        });
        head.appendChild(rmBtn);
      }
      card.appendChild(head);

      const grid = document.createElement("div");
      grid.className = "builder-step-grid";

      // Mode select
      const modeSel = document.createElement("select");
      modeSel.className = "mini-select";
      for (const m of RoutinesLib.VALID_MODES) {
        const opt = document.createElement("option");
        opt.value = m;
        opt.textContent = RoutinesLib.MODE_LABELS[m];
        if (m === step.mode) opt.selected = true;
        modeSel.appendChild(opt);
      }
      modeSel.addEventListener("change", () => {
        step.mode = modeSel.value;
        renderRoutineBuilderSteps();
      });

      // Minutes select
      const minSel = document.createElement("select");
      minSel.className = "mini-select";
      for (const m of RoutinesLib.VALID_MINUTES) {
        const opt = document.createElement("option");
        opt.value = String(m);
        opt.textContent = `${m}分`;
        if (m === step.minutes) opt.selected = true;
        minSel.appendChild(opt);
      }
      minSel.addEventListener("change", () => {
        step.minutes = parseInt(minSel.value, 10) || 5;
      });

      // Move select
      const moveSel = document.createElement("select");
      moveSel.className = "mini-select";
      for (const mv of RoutinesLib.VALID_MOVES) {
        const opt = document.createElement("option");
        opt.value = mv;
        opt.textContent = `動き: ${RoutinesLib.MOVE_LABELS[mv]}`;
        if (mv === step.move) opt.selected = true;
        moveSel.appendChild(opt);
      }
      moveSel.addEventListener("change", () => {
        step.move = moveSel.value;
      });

      grid.appendChild(modeSel);
      grid.appendChild(minSel);
      grid.appendChild(moveSel);

      // Category select (when category_auto)
      if (step.mode === "category_auto") {
        const catSel = document.createElement("select");
        catSel.className = "mini-select";
        for (const cat of RoutinesLib.VALID_CATEGORIES) {
          const opt = document.createElement("option");
          opt.value = cat;
          const cnt = fixedClipsByCategory[cat]?.length || 0;
          opt.textContent = `${RoutinesLib.CATEGORY_LABELS[cat]} (${cnt}本)`;
          if (cat === step.category) opt.selected = true;
          catSel.appendChild(opt);
        }
        catSel.addEventListener("change", () => {
          step.category = catSel.value;
        });
        grid.appendChild(catSel);
      }

      card.appendChild(grid);

      // Clip multi-select checklist (when saved_clips)
      if (step.mode === "saved_clips") {
        const box = document.createElement("div");
        box.className = "clip-checklist";
        if (allClips.length === 0) {
          box.innerHTML = '<div class="hint">保存テイクまたは MP3 を読み込むとここから選べます。</div>';
        } else {
          for (const item of allClips) {
            const lbl = document.createElement("label");
            lbl.className = "clip-check-item";
            const chk = document.createElement("input");
            chk.type = "checkbox";
            chk.checked = Array.isArray(step.clipIds) && step.clipIds.includes(item.id);
            chk.addEventListener("change", () => {
              if (!Array.isArray(step.clipIds)) step.clipIds = [];
              if (chk.checked) {
                if (!step.clipIds.includes(item.id)) step.clipIds.push(item.id);
              } else {
                step.clipIds = step.clipIds.filter((id) => id !== item.id);
              }
            });
            const txt = document.createElement("span");
            txt.textContent = `[${item.categoryLabel}] ${item.title}`;
            lbl.appendChild(chk);
            lbl.appendChild(txt);
            box.appendChild(lbl);
          }
        }
        card.appendChild(box);
      }

      routineBuilderSteps.appendChild(card);
    });

    if (addRoutineStepBtn) {
      addRoutineStepBtn.disabled = builderSteps.length >= 4;
    }
  }

  function resolveClipsForRoutineStep(step) {
    if (!step) return [];
    if (step.mode === "saved_clips") {
      const picked = [];
      for (const id of step.clipIds || []) {
        const found = findClipById(id);
        if (found) picked.push(found);
      }
      if (picked.length > 0) return picked;
    }
    if (step.mode === "category_auto" || step.mode === "saved_clips") {
      const catList = fixedClipsByCategory[step.category] || [];
      if (catList.length > 0) {
        return catList.map((clip) => ({ clip, category: step.category }));
      }
      // Fallback to any loaded clip when running 0cr step
      const all = getAllSelectableClips().map((item) => ({ clip: item.clip, category: item.category }));
      if (all.length > 0) return all;
    }
    return [];
  }

  function scheduleNextRoutineClipTurn() {
    clearRoutineLoopTimer();
    if (!routineState.active || !routineState.routine) return;
    const step = routineState.routine.steps[routineState.stepIndex];
    if (!step || step.mode === "ai_talk") return;

    const pool = resolveClipsForRoutineStep(step);
    if (pool.length === 0) return;

    const delayMs = Math.max(1200, getAutoDelayMs() * 0.65);
    routineState.loopTimer = setTimeout(() => {
      if (!routineState.active || activeFixedClipSource) return;
      const curStep = routineState.routine.steps[routineState.stepIndex];
      if (!curStep || curStep.mode === "ai_talk") return;
      const curPool = resolveClipsForRoutineStep(curStep);
      if (curPool.length === 0) return;

      const entry = curPool[routineState.clipCursor % curPool.length];
      routineState.clipCursor += 1;
      const spot = curStep.move === "drift" ? EAR_SPOTS[earSpotIdx % EAR_SPOTS.length] : null;
      earSpotIdx += 1;
      playFixedClip(entry.clip, entry.category, spot ? { x: spot.x, z: spot.z } : null).catch((err) => {
        showError(`ルーティン再生エラー: ${err.message || err}`);
      });
    }, delayMs);
  }

  function disconnectWsOnlyForRoutine() {
    flushCurrentTurnCapture();
    clearAutoStreamTimer();
    stopSilenceKeepalive();
    stopQueuedAgentAudio();
    closeMicrophone();
    finalizeUsageSession();
    awaitingTurnResponse = false;
    if (ws) {
      try {
        ws.onclose = null;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      } catch (_) {}
      ws = null;
    }
    state.connecting = false;
    state.connected = false;
    updateTalkButtonUi();
    updateUsageUi();
  }

  async function applyRoutineStep(step, idx) {
    if (!routineState.active || !routineState.routine || !step) return;
    routineState.stepIndex = idx;
    routineState.clipCursor = 0;
    clearRoutineLoopTimer();
    stopFixedClip(0.14);

    setMode(step.move || "drift");
    const totalSteps = routineState.routine.steps.length;
    updateContextBadgeUi(`Step ${idx + 1}/${totalSteps}: ${RoutinesLib.formatStepLabel(step)}`);

    const clips = resolveClipsForRoutineStep(step);
    const needsAi = step.mode === "ai_talk" || (step.mode === "category_auto" && clips.length === 0);

    if (needsAi) {
      asmrDirector.observeManualCue(step.category || "sasu");
      setStatus("connected", step.mode === "ai_talk" ? "ルーティン中 (AI会話・終了後自動切断)" : "ルーティン中 (AI自動演出)");
      if (!state.connected && !state.connecting) {
        await connectWebSocketInternal({ forRoutine: true });
      } else if (state.connected) {
        pushLiveToneContext(true);
        scheduleNextAutoStreamTurn();
      }
      return;
    }

    // 0-credit Fixed / Saved step -> auto-disconnect AI WebSocket immediately!
    if (state.connected || state.connecting) {
      disconnectWsOnlyForRoutine();
      appendCaption("agent", `[ルーティン] Step ${idx + 1} へ移行したため AI 通話を自動切断しました（以降は 0 クレジット再生）`, {
        isSystem: true,
      });
    }
    setStatus("connected", `ルーティン再生中 (0cr · Step ${idx + 1}/${totalSteps})`);
    startAirBridge();
    updateUsageUi();

    if (clips.length > 0) {
      const first = clips[0];
      routineState.clipCursor = 1;
      playFixedClip(first.clip, first.category).catch((err) => {
        showError(`ルーティン再生エラー: ${err.message || err}`);
      });
    } else {
      showError("このステップで再生できる保存テイクがありません。先に MP3 読込か ★ 保存を行ってください。");
    }
  }

  function tickRoutine() {
    if (!routineState.active || !routineState.routine) return;
    const progress = RoutinesLib.resolveRoutineProgress(routineState.routine, routineState.elapsedSec);
    if (progress.finished) {
      finishRoutineSmoothly();
      return;
    }
    if (timerBadge) {
      timerBadge.textContent = `· 残 ${formatMmSs(progress.totalRemainingSec)}`;
    }
    if (progress.stepIndex !== routineState.stepIndex) {
      applyRoutineStep(progress.step, progress.stepIndex);
    }
  }

  function startRoutine(routine) {
    if (!routine || !RoutinesLib) return;
    showError("");
    stopAllSessions(false);
    lastSessionLaunch = { type: "routine", routine };

    showScreen("call");
    setCallUiState("active");
    ensureAudioContext().resume();
    requestWakeLock();

    routineState.active = true;
    routineState.routine = routine;
    routineState.stepIndex = -1;
    routineState.elapsedSec = 0;
    routineState.clipCursor = 0;

    if (routineNextStepBtn) {
      routineNextStepBtn.classList.toggle("hidden", (routine.steps || []).length <= 1);
    }

    appendCaption("agent", `[ルーティン開始] ${routine.name}`, { isSystem: true });
    tickRoutine();
    routineState.ticker = setInterval(() => {
      if (!routineState.active) return;
      routineState.elapsedSec += 1;
      tickRoutine();
    }, 1000);
    resetAutoDimTimer();
  }

  function skipToNextRoutineStep() {
    if (!routineState.active || !routineState.routine) return;
    const steps = routineState.routine.steps || [];
    const nextIdx = routineState.stepIndex + 1;
    if (nextIdx >= steps.length) {
      finishRoutineSmoothly();
      return;
    }
    let accSec = 0;
    for (let i = 0; i < nextIdx; i++) {
      accSec += (Number(steps[i].minutes) || 0) * 60;
    }
    routineState.elapsedSec = accSec;
    tickRoutine();
  }

  function stopRoutineState() {
    if (routineState.ticker) {
      clearInterval(routineState.ticker);
      routineState.ticker = null;
    }
    clearRoutineLoopTimer();
    routineState.active = false;
    routineState.routine = null;
    routineState.stepIndex = -1;
    routineState.elapsedSec = 0;
    if (routineNextStepBtn) routineNextStepBtn.classList.add("hidden");
    if (timerBadge) timerBadge.textContent = "";
  }

  function finishRoutineSmoothly() {
    if (audioCtx && masterGain) {
      masterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.9);
      setTimeout(() => {
        stopAllSessions(true);
        if (audioCtx && masterGain) masterGain.gain.value = state.masterVolume;
        setStatus("", "おやすみルーティン完了");
        setCallUiState("ended");
      }, 2400);
    } else {
      stopAllSessions(true);
      setStatus("", "おやすみルーティン完了");
      setCallUiState("ended");
    }
  }

  // --- Native ASMR Cue Scheduling ---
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
      paceHint = "三点リーダー（……）で間と強弱をつけながら8〜10拍ほど連続で囁いてください。";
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
      showError("先に「通話」を開始してください（固定音声があるカテゴリは0crで再生できます）。");
      return;
    }
    stopFixedClip(0.16);
    if (optionalPos && (state.mode === "per-turn" || state.mode === "drift")) {
      state.targetX = optionalPos.x;
      state.targetZ = optionalPos.z;
    }
    clearAutoStreamTimer();
    sendTurnVarietyUpdate();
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
    if (state.freeMode || !state.autoStreamEnabled || !state.connected) return;
    // During an ai_talk routine step, don't force ASMR cues if user is just chatting unless autoStream is enabled
    const remainingAudioMs = getRemainingAgentAudioMs();
    const delayMs = remainingAudioMs + getAutoDelayMs();

    autoStreamTimer = setTimeout(() => {
      autoStreamTimer = null;
      if (state.freeMode || !state.autoStreamEnabled || !state.connected || !ws || ws.readyState !== WebSocket.OPEN) return;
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

      if (!routineState.active) updateContextBadgeUi(selection.reason);

      if (selection.source === "fixed_clip") {
        playFixedClip(selection.clip, selection.category, { x: spot.x, z: spot.z }).catch((err) => {
          showError(`固定クリップ再生エラー: ${err.message || err}`);
          sendAsmrCue(buildAsmrCue(selection.category, null, spot.label), { x: spot.x, z: spot.z });
        });
      } else {
        sendAsmrCue(buildAsmrCue(selection.category, selection.variantIdx, spot.label), { x: spot.x, z: spot.z });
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
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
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
    if (activeFixedClipSource) stopFixedClip(0.16);
    const pcm16 = base64ToInt16(base64Audio);
    if (pcm16.length === 0) return;

    appendAgentPcmToCapture(pcm16);

    const wasIdle = activeSources.length === 0;
    const buffer = audioCtx.createBuffer(1, pcm16.length, outputSampleRate);
    const ch = buffer.getChannelData(0);
    const fadeSamples = wasIdle ? Math.min(ch.length, Math.floor(outputSampleRate * 0.032)) : 0;
    for (let i = 0; i < pcm16.length; i++) {
      let s = pcm16[i] / 32768.0;
      if (i < fadeSamples) s *= i / fadeSamples;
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
    if (nextPlayTime < now + 0.02) nextPlayTime = now + 0.045;
    src.start(nextPlayTime);
    nextPlayTime += buffer.duration;

    activeSources.push(src);
    src.onended = () => {
      const idx = activeSources.indexOf(src);
      if (idx >= 0) activeSources.splice(idx, 1);
      if (
        activeSources.length === 0 &&
        state.connected &&
        state.autoStreamEnabled &&
        !state.freeMode &&
        !state.micActive &&
        !awaitingTurnResponse
      ) {
        scheduleNextAutoStreamTurn();
      }
    };
  }

  function stopQueuedAgentAudio() {
    for (const src of activeSources) {
      try { src.stop(); } catch (_) {}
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
    if (routineState.active) return; // Routine uses its own step timer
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
        fadeOutAndEndSession();
        return;
      }
      const remMin = Math.ceil(remMs / 60000);
      timerBadge.textContent = `· 残${remMin}分`;
    };
    updateBadge();
    sleepInterval = setInterval(updateBadge, 5000);
  }

  function clearSleepTimer() {
    if (sleepInterval) {
      clearInterval(sleepInterval);
      sleepInterval = null;
    }
    if (!routineState.active) timerBadge.textContent = "";
  }

  function fadeOutAndEndSession() {
    if (audioCtx && masterGain) {
      masterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 1.2);
      setTimeout(() => {
        stopAllSessions(true);
        if (audioCtx && masterGain) masterGain.gain.value = state.masterVolume;
        setCallUiState("ended");
        setStatus("", "おやすみタイマー終了");
      }, 3500);
    } else {
      stopAllSessions(true);
      setCallUiState("ended");
      setStatus("", "おやすみタイマー終了");
    }
  }

  // --- Mic Open / Close (Bluetooth A2DP Stereo-Safe) ---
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
      setStatus("connected", "マイク入力中（OFFでステレオ復帰）");
    }
  }

  function closeMicrophone() {
    const wasActive = state.micActive;
    state.micActive = false;
    if (micProcessor) {
      try { micProcessor.disconnect(); } catch (_) {}
      micProcessor = null;
    }
    if (micSource) {
      try { micSource.disconnect(); } catch (_) {}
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
      setStatus("connected", routineState.active ? "ルーティン中 (AI会話)" : "通話中 (ステレオ維持)");
    }
  }

  // --- ElevenLabs Agents WebSocket Call ---
  async function resolveWebSocketUrl(agentId) {
    if (urlParams.get("signed_url_proxy") === "1" && window.location.protocol.startsWith("http")) {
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

  async function connectWebSocketInternal({ forRoutine = false } = {}) {
    const agentId = agentIdInput.value.trim();
    if (!agentId) {
      showError("テスト/設定シートから ElevenLabs Agent ID を入力（またはパスコード解除）してください。");
      if (!forRoutine) setCallUiState("ended");
      return;
    }
    localStorage.setItem("binaural_agent_id", agentId);

    const overrideVoiceId = getSelectedVoiceId();
    if (state.voicePreset !== "default" && !overrideVoiceId) {
      showError(`テスト/設定シートで ${state.voicePreset} の Voice ID を入力するか、「Agent標準」を選んでください。`);
      if (!forRoutine) setCallUiState("ended");
      return;
    }

    state.connecting = true;
    setStatus("connecting", "接続中…");

    try {
      const ctx = ensureAudioContext();
      await ctx.resume();

      const wsUrl = await resolveWebSocketUrl(agentId);
      ws = new WebSocket(wsUrl);

      ws.onopen = async () => {
        const configOverride = {};
        const ttsOverride = {};
        if (overrideVoiceId) ttsOverride.voice_id = overrideVoiceId;
        if (state.ttsOverrideEnabled) {
          ttsOverride.speed = state.ttsSpeed;
          ttsOverride.stability =
            state.replyVariety === "high" ? Math.min(state.ttsStability, 0.36) : state.ttsStability;
        }
        if (Object.keys(ttsOverride).length > 0) configOverride.tts = ttsOverride;
        const customOverride = ReplyVarietyLib
          ? ReplyVarietyLib.buildCallStartOverride({
              freeMode: state.freeMode,
              customScene: state.customScene,
              customRelation: state.customRelation,
              customPersona: state.customPersona,
              userCallName: state.userCallName,
              firstPerson: state.aiFirstPerson,
              baseToneDirective: state.freeMode ? "" : buildConversationToneDirective(),
            })
          : { active: false };

        if (customOverride.active) {
          configOverride.agent = {
            prompt: { prompt: customOverride.systemPrompt },
            first_message: customOverride.firstMessage,
          };
        } else if (state.promptOverrideEnabled) {
          const directive =
            buildConversationToneDirective() ||
            "日本語で自然かつ表現豊かに会話してください。ElevenLabs の音声タグ（[whispers], [softly], [excited], [giggles], [sighs] 等）を場面に応じて使い、自然な流れで話してください。";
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
        setCallUiState("active");

        startUsageSession();
        if (!state.freeMode) {
          startAirBridge();
        }
        startSilenceKeepalive();
        if (!state.freeMode) {
          pushLiveToneContext(true);
        }
        if (customOverride.active && customOverride.contextDirective) {
          ws.send(JSON.stringify({ type: "contextual_update", text: customOverride.contextDirective }));
        }
        if (!state.freeMode) {
          scheduleNextAutoStreamTurn();
        }

        if (!state.stereoSafeMode) {
          try {
            await openMicrophone();
          } catch (micErr) {
            showError(`マイク起動エラー: ${micErr.message || micErr}`);
          }
        } else {
          setStatus("connected", forRoutine ? "ルーティン中 (AI会話・自動切断あり)" : "通話中 (ステレオ維持)");
          updateTalkButtonUi();
        }
        requestWakeLock();
        if (!forRoutine) startSleepTimer();
        resetAutoDimTimer();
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
          if (agentText) {
            recentAgentReplies.push(agentText);
            if (recentAgentReplies.length > 8) recentAgentReplies.shift();
          }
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
          if (!txt.startsWith("[演出指示]") && !txt.startsWith("[会話指示:")) {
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
            showError("TTS / Prompt の直接オーバーライドが未許可だったため自動で OFF に戻しました。そのまま再接続できます。");
          } else {
            showError("声の切り替えが拒否されました。Agent 設定で「Enable overrides → Voice」を ON にしてください。");
          }
        } else if (state.connecting) {
          showError(`接続できませんでした (code=${ev.code})。Agent 設定を確認してください。`);
        }
        if (routineState.active) {
          disconnectWsOnlyForRoutine();
        } else {
          disconnectCall(true);
        }
      };
    } catch (err) {
      showError(`起動エラー: ${err.message || err}`);
      if (!forRoutine) disconnectCall(true);
    }
  }

  async function startCall() {
    showError("");
    stopAllSessions(false);
    lastSessionLaunch = { type: "call", routine: null };
    asmrDirector.reset();
    asmrDirector.setContextLinked(state.contextLinked);
    updateContextBadgeUi();

    showScreen("call");
    setCallUiState("connecting");
    await connectWebSocketInternal({ forRoutine: false });
  }

  function disconnectCall(showEnded = false) {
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
        ws.onclose = null;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      } catch (_) {}
      ws = null;
    }

    state.connecting = false;
    state.connected = false;
    updateTalkButtonUi();
    updateUsageUi();
    setStatus("", showEnded ? "通話終了" : "待機中");
    if (showEnded && state.screen === "call") {
      setCallUiState("ended");
    }
  }

  function stopAllSessions(markEnded = false) {
    stopRoutineState();
    stopVoiceRandomLoop();
    stopFixedLoopMode();
    stopBinauralTest();
    disconnectCall(markEnded);
  }

  // --- Free Offline Binaural Test Sound (0 credits) ---
  function startBinauralTest() {
    showError("");
    stopAllSessions(false);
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
    testAudioBtn.textContent = "立体音響テスト停止";
    testAudioBtn.classList.add("active");
    if (state.mode !== "drift") setMode("drift");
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
    if (testAudioBtn) {
      testAudioBtn.textContent = "✦ 立体音響テスト（無料・0クレジット）";
      testAudioBtn.classList.remove("active");
    }
  }

  // --- Spatial Presets, Cycle Button & Drag Pad ---
  const CYCLE_MODES = [
    { mode: "left", label: "左耳" },
    { mode: "right", label: "右耳" },
    { mode: "behind", label: "うしろ" },
    { mode: "drift", label: "ゆらぎ" },
    { mode: "zero-drift", label: "ゼロ距離" },
  ];

  function setMode(mode) {
    state.mode = mode;
    presetButtons.forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
    const found = CYCLE_MODES.find((c) => c.mode === mode);
    if (cyclePosLabel) {
      cyclePosLabel.textContent = found ? found.label : mode === "center" ? "正面" : mode === "per-turn" ? "交互" : "自由";
    }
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
    if (document.hidden) {
      scheduleBackgroundSpatialAutomation(180, 0.4);
    }
  }

  presetButtons.forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
  });

  if (cyclePosBtn) {
    cyclePosBtn.addEventListener("click", () => {
      const idx = CYCLE_MODES.findIndex((c) => c.mode === state.mode);
      const next = CYCLE_MODES[(idx + 1) % CYCLE_MODES.length];
      setMode(next.mode);
    });
  }

  function updateFromPointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
    const maxR = 1.05;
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
    if (cyclePosLabel) cyclePosLabel.textContent = "自由";
    state.targetX = x;
    state.targetZ = z;
  }

  canvas.addEventListener("pointerdown", (e) => {
    state.isDragging = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    updateFromPointer(e.clientX, e.clientY);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!state.isDragging) return;
    updateFromPointer(e.clientX, e.clientY);
  });
  canvas.addEventListener("pointerup", () => { state.isDragging = false; });
  canvas.addEventListener("pointercancel", () => { state.isDragging = false; });

  // --- Wire Screen 1 & Screen 2 UI Controls ---
  callBtn.addEventListener("click", () => startCall());
  openRoutineSheetBtn.addEventListener("click", () => {
    renderRoutineList();
    renderRoutineBuilderSteps();
    openSheet(routineSheet);
  });
  profileAsmrBtn.addEventListener("click", () => openSheet(asmrSheet));
  openTestSheetBtn.addEventListener("click", () => openSheet(testSheet));
  openTestTopBtn.addEventListener("click", () => openSheet(testSheet));
  profileUsageRow.addEventListener("click", () => openSheet(testSheet));
  callTopUsagePill.addEventListener("click", () => openSheet(testSheet));

  profileRoutineStartRow.addEventListener("click", () => {
    const r = getSelectedRoutine();
    if (r) startRoutine(r);
  });

  profileClipsPickerBtn.addEventListener("click", () => quickFixedClipsInput.click());
  quickFixedClipsInput.addEventListener("change", () => {
    handleLocalFilesSelected(quickFixedClipsInput.files, "auto");
    quickFixedClipsInput.value = "";
  });

  profileAvatarTap.addEventListener("click", () => avatarFileInput.click());
  if (sheetUploadAvatarBtn) sheetUploadAvatarBtn.addEventListener("click", () => avatarFileInput.click());
  avatarFileInput.addEventListener("change", async () => {
    const file = avatarFileInput.files && avatarFileInput.files[0];
    avatarFileInput.value = "";
    if (!file || !AvatarStoreLib) return;
    try {
      await AvatarStoreLib.saveCustomAvatar(avatarStorageKey(), file);
      await syncAvatarForCurrentVoice();
    } catch (err) {
      showError(`画像保存エラー: ${err.message || err}`);
    }
  });
  if (sheetResetAvatarBtn) {
    sheetResetAvatarBtn.addEventListener("click", async () => {
      if (!AvatarStoreLib) return;
      await AvatarStoreLib.deleteCustomAvatar(avatarStorageKey()).catch(() => {});
      await syncAvatarForCurrentVoice();
    });
  }

  backToProfileBtn.addEventListener("click", () => {
    stopAllSessions(false);
    showScreen("profile");
  });
  endedBackBtn.addEventListener("click", () => {
    stopAllSessions(false);
    showScreen("profile");
  });
  endCallBtn.addEventListener("click", () => {
    stopAllSessions(true);
    setCallUiState("ended");
    setStatus("", "通話終了");
  });
  recallBtn.addEventListener("click", () => {
    if (lastSessionLaunch.type === "routine" && lastSessionLaunch.routine) {
      startRoutine(lastSessionLaunch.routine);
    } else if (lastSessionLaunch.type === "fixed_loop") {
      startFixedLoopMode();
    } else {
      startCall();
    }
  });

  dimToggleBtn.addEventListener("click", () => {
    setSleepDim(!document.body.classList.contains("sleep-dim"));
  });
  openAsmrSheetBtn.addEventListener("click", () => openSheet(asmrSheet));
  callStatusPill.addEventListener("click", () => openSheet(asmrSheet));
  toggleChatBtn.addEventListener("click", () => setInCallChatOpen(!state.chatOpen));
  closeInCallChatBtn.addEventListener("click", () => setInCallChatOpen(false));
  routineNextStepBtn.addEventListener("click", () => skipToNextRoutineStep());

  // Routine Builder Buttons
  addRoutineStepBtn.addEventListener("click", () => {
    if (builderSteps.length >= 4) return;
    builderSteps.push({ mode: "category_auto", category: "breath", move: "drift", minutes: 10, clipIds: [] });
    renderRoutineBuilderSteps();
  });

  saveRoutineBtn.addEventListener("click", () => {
    if (!RoutinesLib) return;
    const name = (routineNameInput.value || "").trim() || "マイおやすみルーティン";
    const saved = RoutinesLib.saveCustomRoutine({
      name,
      steps: builderSteps.map((s) => ({ ...s, clipIds: [...(s.clipIds || [])] })),
    });
    RoutinesLib.setSelectedRoutineId(saved.id);
    routineNameInput.value = "";
    updateProfileRoutineCard();
    renderRoutineList();
  });

  // Voice Select
  voiceSelect.addEventListener("change", () => {
    const nextPreset = voiceSelect.value;
    if (state.voicePreset === nextPreset) return;
    state.voicePreset = nextPreset;
    localStorage.setItem("binaural_voice_preset", nextPreset);
    updateVoiceUi();
    if (state.connected && !routineState.active) {
      disconnectCall(false);
      setTimeout(() => startCall(), 250);
    }
  });

  // ASMR & Fixed Clip Controls
  if (autoStreamToggle) {
    const savedAutoStream = localStorage.getItem("binaural_auto_stream_v1");
    if (savedAutoStream === "0" || savedAutoStream === "1") {
      state.autoStreamEnabled = savedAutoStream === "1";
      autoStreamToggle.checked = state.autoStreamEnabled;
    }
    autoStreamToggle.addEventListener("change", () => {
      state.autoStreamEnabled = autoStreamToggle.checked;
      localStorage.setItem("binaural_auto_stream_v1", state.autoStreamEnabled ? "1" : "0");
      if (state.autoStreamEnabled && !state.freeMode && state.connected) scheduleNextAutoStreamTurn();
      else clearAutoStreamTimer();
    });
  }

  contextLinkToggle.addEventListener("change", () => {
    state.contextLinked = contextLinkToggle.checked;
    asmrDirector.setContextLinked(state.contextLinked);
    if (!routineState.active) updateContextBadgeUi(state.contextLinked ? null : "ランダム再生");
  });

  preferFixedClipsToggle.addEventListener("change", () => {
    state.preferFixedClips = preferFixedClipsToggle.checked;
  });

  fixedClipsInput.addEventListener("change", () => {
    const chosenCat = clipUploadCategory ? clipUploadCategory.value : "auto";
    handleLocalFilesSelected(fixedClipsInput.files, chosenCat);
    fixedClipsInput.value = "";
  });

  fixedLoopBtn.addEventListener("click", () => {
    if (state.fixedLoopRunning) stopFixedLoopMode();
    else startFixedLoopMode();
  });

  clearClipsBtn.addEventListener("click", () => {
    stopFixedLoopMode();
    for (const cat of DirectorLib.CATEGORIES) {
      fixedClipsByCategory[cat] = fixedClipsByCategory[cat].filter((c) => c.saved);
    }
    updateFixedClipsSummaryUi();
    renderRoutineBuilderSteps();
    renderRoutineList();
  });

  autoIntervalSelect.addEventListener("change", () => {
    state.autoInterval = autoIntervalSelect.value;
    if (state.autoStreamEnabled && !state.freeMode && state.connected) scheduleNextAutoStreamTurn();
  });
  cueLengthSelect.addEventListener("change", () => {
    state.cueLength = cueLengthSelect.value;
  });
  airBridgeToggle.addEventListener("change", () => {
    state.airBridgeEnabled = airBridgeToggle.checked;
    if (state.airBridgeEnabled && isSessionActive()) startAirBridge();
    else stopAirBridge();
  });

  cueButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const kind = btn.dataset.cue;
      if (!kind || !ASMR_TEXTURE_POOLS[kind]) return;
      asmrDirector.observeManualCue(kind);
      updateContextBadgeUi();

      const fixedList = fixedClipsByCategory[kind] || [];
      if (state.preferFixedClips && fixedList.length > 0) {
        const deck = state.clipVarietyEnabled ? getShuffleDeck(categoryShuffleDecks, kind) : null;
        const draw = deck ? deck.next(fixedList) : null;
        const clip = draw ? draw.item : fixedList[Math.floor(Math.random() * fixedList.length)];
        playFixedClip(clip, kind).catch((err) => showError(`固定クリップ再生エラー: ${err.message || err}`));
        closeSheet(asmrSheet);
        return;
      }
      sendAsmrCue(buildAsmrCue(kind, null, SpatialVisualLib ? SpatialVisualLib.describeSoftPosition(state.x, state.z) : "耳元"));
      closeSheet(asmrSheet);
    });
  });

  stereoSafeToggle.addEventListener("change", async () => {
    state.stereoSafeMode = stereoSafeToggle.checked;
    if (state.connected) {
      if (state.stereoSafeMode) closeMicrophone();
      else {
        try { await openMicrophone(); } catch (err) { showError(`マイク起動エラー: ${err.message || err}`); }
      }
    } else {
      updateTalkButtonUi();
    }
  });

  talkBtn.addEventListener("click", async () => {
    if (!state.connected) {
      showError("AI通話が接続されているときにマイクを使えます（固定0cr再生中はチャットか耳元メニューをご利用ください）。");
      return;
    }
    if (state.micActive) closeMicrophone();
    else {
      try { await openMicrophone(); } catch (err) { showError(`マイク起動エラー: ${err.message || err}`); }
    }
  });

  testAudioBtn.addEventListener("click", () => {
    if (state.testRunning) stopBinauralTest();
    else startBinauralTest();
  });

  // Always-open in-call chat submit (does NOT close chat!)
  textChatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = textChatInput.value.trim();
    if (!text) return;
    handleConversationContext("user", text);

    if (!ws || ws.readyState !== WebSocket.OPEN) {
      if (state.preferFixedClips && getTotalFixedClipCount() > 0) {
        const selection = asmrDirector.selectNextTurn({
          fixedClipsByCategory,
          nativePools: ASMR_TEXTURE_POOLS,
          preferFixedClips: true,
        });
        if (selection.source === "fixed_clip") {
          appendCaption("user", text);
          playFixedClip(selection.clip, selection.category).catch((err) => showError(`固定クリップ再生エラー: ${err.message || err}`));
          textChatInput.value = "";
          return;
        }
      }
      showError("AI会話が接続されていません（固定音声再生中です）。");
      return;
    }

    stopFixedClip(0.16);
    sendTurnVarietyUpdate();
    awaitingTurnResponse = true;
    const inlinePrefix = !state.freeMode && state.toneForcePerMsg ? buildShortInlineTonePrefix() : "";
    const wireText = inlinePrefix ? `${inlinePrefix}${text}` : text;
    recordUserTurnUsage(wireText, false);
    ws.send(JSON.stringify({ type: "user_message", text: wireText }));
    appendCaption("user", text);
    textChatInput.value = "";
  });

  // DSP Sliders
  binauralSlider.addEventListener("input", () => {
    state.binauralDepth = parseInt(binauralSlider.value, 10) / 100;
    binauralVal.textContent = `${binauralSlider.value}%`;
    syncRangeFill(binauralSlider);
    applySpatialToAudio();
  });
  proximitySlider.addEventListener("input", () => {
    state.proximityAmount = parseInt(proximitySlider.value, 10) / 100;
    proximityVal.textContent = `${proximitySlider.value}%`;
    syncRangeFill(proximitySlider);
    applySpatialToAudio();
  });
  reverbSlider.addEventListener("input", () => {
    state.reverbAmount = parseInt(reverbSlider.value, 10) / 100;
    reverbVal.textContent = `${reverbSlider.value}%`;
    syncRangeFill(reverbSlider);
    applySpatialToAudio();
  });
  volumeSlider.addEventListener("input", () => {
    state.masterVolume = parseInt(volumeSlider.value, 10) / 100;
    volumeVal.textContent = `${volumeSlider.value}%`;
    syncRangeFill(volumeSlider);
    applySpatialToAudio();
  });

  // Tone Customizer Events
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

  toneWhisperSlider.addEventListener("input", () => {
    state.toneWhisper = parseInt(toneWhisperSlider.value, 10);
    saveTonePrefs();
    updateToneUi();
    pushLiveToneContext(false);
  });
  toneTempoSlider.addEventListener("input", () => {
    state.toneTempo = parseInt(toneTempoSlider.value, 10);
    saveTonePrefs();
    updateToneUi();
    pushLiveToneContext(false);
  });
  toneWarmthSlider.addEventListener("input", () => {
    state.toneWarmth = parseInt(toneWarmthSlider.value, 10);
    saveTonePrefs();
    updateToneUi();
    pushLiveToneContext(false);
  });
  customToneInput.addEventListener("change", () => {
    state.customToneNote = customToneInput.value.trim();
    saveTonePrefs();
    updateToneUi();
    pushLiveToneContext(true);
  });
  applyToneBtn.addEventListener("click", () => {
    state.customToneNote = customToneInput.value.trim();
    saveTonePrefs();
    updateToneUi();
    pushLiveToneContext(true);
  });
  toneForcePerMsgToggle.addEventListener("change", () => {
    state.toneForcePerMsg = toneForcePerMsgToggle.checked;
    saveTonePrefs();
  });
  ttsOverrideToggle.addEventListener("change", () => {
    state.ttsOverrideEnabled = ttsOverrideToggle.checked;
    saveTonePrefs();
    updateToneUi();
  });
  promptOverrideToggle.addEventListener("change", () => {
    state.promptOverrideEnabled = promptOverrideToggle.checked;
    saveTonePrefs();
    updateToneUi();
  });
  ttsSpeedSlider.addEventListener("input", () => {
    state.ttsSpeed = parseInt(ttsSpeedSlider.value, 10) / 100;
    saveTonePrefs();
    updateToneUi();
  });
  ttsStabilitySlider.addEventListener("input", () => {
    state.ttsStability = parseInt(ttsStabilitySlider.value, 10) / 100;
    saveTonePrefs();
    updateToneUi();
  });

  // AI-Only Take Capture Actions
  captureAiOnlyToggle.addEventListener("change", () => {
    state.captureAiOnly = captureAiOnlyToggle.checked;
    if (!state.captureAiOnly) flushCurrentTurnCapture();
  });

  saveSelectedTakesBtn.addEventListener("click", async () => {
    const picked = capturedTakes.filter((t) => t.selected);
    if (picked.length === 0) {
      showError("先に保存したい AI セリフにチェックを入れてください。");
      return;
    }
    showError("");
    for (const take of picked) {
      await saveTakeToLibrary(take);
    }
    appendCaption("agent", `[保存完了] ${picked.length}件を 0cr 固定ライブラリへ登録しました（ルーティンでも使えます）`, {
      isSystem: true,
    });
  });

  if (selectAllTakesBtn) {
    selectAllTakesBtn.addEventListener("click", () => {
      if (capturedTakes.length === 0) {
        showError("選択できるクリップがまだありません。");
        return;
      }
      const allSelected = capturedTakes.every((t) => t.selected);
      for (const take of capturedTakes) {
        take.selected = !allSelected;
      }
      renderCapturedTakesUi();
    });
  }

  if (selectSavedTakesBtn) {
    selectSavedTakesBtn.addEventListener("click", () => {
      const savedCount = capturedTakes.filter((t) => t.saved).length;
      if (savedCount === 0) {
        showError("保存済み（0cr）のクリップがまだありません。");
        return;
      }
      for (const take of capturedTakes) {
        take.selected = Boolean(take.saved);
      }
      showError("");
      renderCapturedTakesUi();
    });
  }

  if (clearSelectedTakesBtn) {
    clearSelectedTakesBtn.addEventListener("click", () => {
      for (const take of capturedTakes) {
        take.selected = false;
      }
      renderCapturedTakesUi();
    });
  }

  if (deleteSelectedTakesBtn) {
    deleteSelectedTakesBtn.addEventListener("click", async () => {
      const picked = capturedTakes.filter((t) => t.selected);
      if (picked.length === 0) {
        showError("削除したいクリップにチェックを入れてください。");
        return;
      }
      const savedInPicked = picked.filter((t) => t.saved).length;
      const msg =
        savedInPicked > 0
          ? `選択中の ${picked.length} 件を削除しますか？（うち保存済み ${savedInPicked} 件も端末から完全に削除されます）`
          : `選択中の ${picked.length} 件を削除しますか？`;
      if (typeof window !== "undefined" && typeof window.confirm === "function" && !window.confirm(msg)) {
        return;
      }
      showError("");
      const pickedSet = new Set(picked.map((t) => t.id));
      for (const take of picked) {
        if (take.saved) {
          removeTakeFromFixedLibrary(take.id);
          await RecorderLib.deleteClipFromDb(take.id).catch(() => {});
        }
      }
      for (let i = capturedTakes.length - 1; i >= 0; i--) {
        if (pickedSet.has(capturedTakes[i].id)) {
          capturedTakes.splice(i, 1);
        }
      }
      renderCapturedTakesUi();
      refreshAllStarButtons();
    });
  }

  if (downloadSelectedZipBtn) {
    downloadSelectedZipBtn.addEventListener("click", async () => {
      const picked = capturedTakes.filter((t) => t.selected && t.wavBuffer);
      const target = picked.length > 0 ? picked : capturedTakes.filter((t) => t.saved && t.wavBuffer);
      if (target.length === 0) {
        showError("書き出すクリップがありません（★で保存するか、チェックを入れてください）。");
        return;
      }
      showError("");
      const charSlug = exportCharSlugSelect ? exportCharSlugSelect.value : "shizuku";
      const packed = RecorderLib.buildSavedClipsZipBundle(target, {
        tenantSlug: "yorune",
        characterSlug: charSlug,
      });
      const zipBlob = new Blob([packed.zipBuffer], { type: "application/zip" });

      // Prefer iOS / mobile native Share Sheet ("ファイル"に保存) when file sharing is supported
      try {
        if (typeof File !== "undefined" && navigator.share && navigator.canShare) {
          const zipFile = new File([zipBlob], packed.filename, { type: "application/zip" });
          if (navigator.canShare({ files: [zipFile] })) {
            await navigator.share({
              files: [zipFile],
              title: `YoruNe 保存クリップ (${packed.count}件)`,
              text: "「\"ファイル\"に保存」を選ぶと、iPhone のファイルアプリへ一括保存できます。",
            });
            return;
          }
        }
      } catch (err) {
        if (err && err.name === "AbortError") {
          return; // User closed Share Sheet intentionally
        }
      }

      // Standard 1-file ZIP download fallback (also works cleanly on iOS Safari -> ファイル/ダウンロード)
      triggerBlobDownload(zipBlob, packed.filename);
    });
  }

  downloadSelectedWavBtn.addEventListener("click", () => {
    const picked = capturedTakes.filter((t) => t.selected);
    if (picked.length === 0) {
      showError("先に書き出したい AI セリフにチェックを入れてください。");
      return;
    }
    showError("");
    picked.forEach((take, idx) => {
      const fname = RecorderLib.buildYoruNeFilename({
        voicePreset: take.voiceName || take.voicePreset,
        category: take.category,
        index: idx + 1,
        ext: "wav",
      });
      setTimeout(() => triggerBlobDownload(new Blob([take.wavBuffer], { type: "audio/wav" }), fname), idx * 250);
    });
  });

  exportYoruNeBundleBtn.addEventListener("click", () => {
    const picked = capturedTakes.filter((t) => t.selected);
    const source = picked.length > 0 ? picked : capturedTakes.filter((t) => t.saved);
    if (source.length === 0) {
      showError("書き出すセリフを選択（または保存）してください。");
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

  // Resize handler for crisp canvas DPR
  window.addEventListener("resize", () => {
    if (spatialRenderer && state.screen === "call") spatialRenderer.syncCanvasSize();
  });

  // --- Initial Boot ---
  loadTonePrefs();
  setMode("left");
  updateVoiceUi();
  updateToneUi();
  updateTalkButtonUi();
  updateFixedClipsSummaryUi();
  updateProfileRoutineCard();
  renderRoutineList();
  renderRoutineBuilderSteps();
  updateUsageUi();
  loadSavedTakesFromDb();
  if (localStorage.getItem(EL_API_KEY_STORAGE)) {
    syncAccountVoices({ silent: true });
  }

  // --- 60fps Spatial Visual & Binaural Update Loop + iOS Sleep-Safe Background Automation ---
  if (zeroDistanceToggle) {
    state.zeroDistanceForce = localStorage.getItem("binaural_zero_dist_v1") === "1";
    zeroDistanceToggle.checked = state.zeroDistanceForce;
    zeroDistanceToggle.addEventListener("change", () => {
      state.zeroDistanceForce = zeroDistanceToggle.checked;
      localStorage.setItem("binaural_zero_dist_v1", state.zeroDistanceForce ? "1" : "0");
      applySpatialToAudio();
    });
  }

  // Free-text Custom Situation, Relation, Persona, Naming & Free Mode Override
  function updateGrokImaginePromptUi() {
    if (!grokPromptOutput || !GrokPromptLib) return;
    const result = GrokPromptLib.buildGrokImaginePrompt({
      freeMode: state.freeMode,
      customScene: state.customScene,
      customRelation: state.customRelation,
      customPersona: state.customPersona,
      customAppearance: grokAppearanceInput ? grokAppearanceInput.value.trim() : "",
      firstPerson: state.aiFirstPerson,
      style: grokStyleSelect ? grokStyleSelect.value : "anime",
      framing: grokFramingSelect ? grokFramingSelect.value : "bust_up",
      aspect: grokAspectSelect ? grokAspectSelect.value : "1:1",
    });
    grokPromptOutput.value = result.prompt;
    if (grokPromptBadge) {
      grokPromptBadge.textContent = result.sanitizedCount > 0 ? "SFW調整済" : "アニメSFW";
    }
  }

  function updateCustomSetupBadge() {
    if (customSetupBadge) {
      const tags = [];
      if (state.freeMode) tags.push("自由モード");
      if ((state.customScene || "").trim()) tags.push("場面");
      if ((state.customRelation || "").trim()) tags.push("関係");
      if ((state.customPersona || "").trim()) tags.push("性格");
      if ((state.userCallName || "").trim() || (state.aiFirstPerson || "").trim()) tags.push("呼称");
      customSetupBadge.textContent = tags.length > 0 ? tags.join("·") : "既定";
    }
    updateGrokImaginePromptUi();
  }

  if (freeModeToggle) {
    state.freeMode = localStorage.getItem("binaural_free_mode_v1") === "1";
    freeModeToggle.checked = state.freeMode;
    freeModeToggle.addEventListener("change", () => {
      state.freeMode = freeModeToggle.checked;
      localStorage.setItem("binaural_free_mode_v1", state.freeMode ? "1" : "0");
      if (state.freeMode) {
        clearAutoStreamTimer();
        stopFixedLoopMode();
        stopAirBridge();
      } else if (state.connected && state.autoStreamEnabled) {
        startAirBridge();
        scheduleNextAutoStreamTurn();
      }
      updateCustomSetupBadge();
    });
  }

  if (userCallNameInput) {
    state.userCallName = localStorage.getItem("binaural_user_call_name_v1") || "";
    userCallNameInput.value = state.userCallName;
    userCallNameInput.addEventListener("input", () => {
      state.userCallName = userCallNameInput.value.trim();
      localStorage.setItem("binaural_user_call_name_v1", state.userCallName);
      updateCustomSetupBadge();
    });
  }

  if (aiFirstPersonInput) {
    state.aiFirstPerson = localStorage.getItem("binaural_ai_first_person_v1") || "";
    aiFirstPersonInput.value = state.aiFirstPerson;
    aiFirstPersonInput.addEventListener("input", () => {
      state.aiFirstPerson = aiFirstPersonInput.value.trim();
      localStorage.setItem("binaural_ai_first_person_v1", state.aiFirstPerson);
      updateCustomSetupBadge();
    });
  }

  if (customSceneInput) {
    state.customScene = localStorage.getItem("binaural_custom_scene_v1") || "";
    customSceneInput.value = state.customScene;
    customSceneInput.addEventListener("input", () => {
      state.customScene = customSceneInput.value.trim();
      localStorage.setItem("binaural_custom_scene_v1", state.customScene);
      updateCustomSetupBadge();
    });
  }

  if (customRelationInput) {
    state.customRelation = localStorage.getItem("binaural_custom_relation_v1") || "";
    customRelationInput.value = state.customRelation;
    customRelationInput.addEventListener("input", () => {
      state.customRelation = customRelationInput.value.trim();
      localStorage.setItem("binaural_custom_relation_v1", state.customRelation);
      updateCustomSetupBadge();
    });
  }

  if (customPersonaInput) {
    state.customPersona = localStorage.getItem("binaural_custom_persona_v1") || "";
    customPersonaInput.value = state.customPersona;
    customPersonaInput.addEventListener("input", () => {
      state.customPersona = customPersonaInput.value.trim();
      localStorage.setItem("binaural_custom_persona_v1", state.customPersona);
      updateCustomSetupBadge();
    });
  }

  quickFillChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const target = chip.dataset.fillTarget;
      const val = chip.dataset.fillVal || "";
      if (target === "scene" && customSceneInput) {
        customSceneInput.value = val;
        state.customScene = val;
        localStorage.setItem("binaural_custom_scene_v1", val);
      } else if (target === "relation" && customRelationInput) {
        customRelationInput.value = val;
        state.customRelation = val;
        localStorage.setItem("binaural_custom_relation_v1", val);
      } else if (target === "persona" && customPersonaInput) {
        customPersonaInput.value = val;
        state.customPersona = val;
        localStorage.setItem("binaural_custom_persona_v1", val);
      }
      updateCustomSetupBadge();
    });
  });

  if (grokAppearanceInput) {
    grokAppearanceInput.value = localStorage.getItem("binaural_grok_appearance_v1") || "";
    grokAppearanceInput.addEventListener("input", () => {
      localStorage.setItem("binaural_grok_appearance_v1", grokAppearanceInput.value.trim());
      updateGrokImaginePromptUi();
    });
  }
  if (grokStyleSelect) {
    const savedStyle = localStorage.getItem("binaural_grok_style_v1");
    if (savedStyle) grokStyleSelect.value = savedStyle;
    grokStyleSelect.addEventListener("change", () => {
      localStorage.setItem("binaural_grok_style_v1", grokStyleSelect.value);
      updateGrokImaginePromptUi();
    });
  }
  if (grokFramingSelect) {
    const savedFraming = localStorage.getItem("binaural_grok_framing_v1");
    if (savedFraming) grokFramingSelect.value = savedFraming;
    grokFramingSelect.addEventListener("change", () => {
      localStorage.setItem("binaural_grok_framing_v1", grokFramingSelect.value);
      updateGrokImaginePromptUi();
    });
  }
  if (grokAspectSelect) {
    const savedAspect = localStorage.getItem("binaural_grok_aspect_v1");
    if (savedAspect) grokAspectSelect.value = savedAspect;
    grokAspectSelect.addEventListener("change", () => {
      localStorage.setItem("binaural_grok_aspect_v1", grokAspectSelect.value);
      updateGrokImaginePromptUi();
    });
  }
  if (copyGrokPromptBtn && grokPromptOutput) {
    copyGrokPromptBtn.addEventListener("click", async () => {
      const text = grokPromptOutput.value || "";
      if (!text) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          grokPromptOutput.focus();
          grokPromptOutput.select();
          document.execCommand("copy");
        }
        const orig = copyGrokPromptBtn.textContent;
        copyGrokPromptBtn.textContent = "✓ コピーしました";
        setTimeout(() => {
          copyGrokPromptBtn.textContent = orig;
        }, 1600);
      } catch (_) {
        grokPromptOutput.focus();
        grokPromptOutput.select();
        showError("自動コピーに失敗しました。テキスト欄を選択してコピーしてください。");
      }
    });
  }

  updateCustomSetupBadge();

  // Reply Variety (Plans A + B + C + D) UI bindings & persistence
  if (scenePresetSelect) {
    const savedScene = localStorage.getItem("binaural_scene_preset_v1") || "none";
    state.scenePreset = savedScene;
    scenePresetSelect.value = savedScene;
    if (varietyDirector) varietyDirector.setScene(savedScene);
    scenePresetSelect.addEventListener("change", () => {
      state.scenePreset = scenePresetSelect.value;
      localStorage.setItem("binaural_scene_preset_v1", state.scenePreset);
      if (varietyDirector) {
        const resolved = varietyDirector.setScene(state.scenePreset);
        if (state.connected) sendTurnVarietyUpdate();
        const sceneObj = ReplyVarietyLib && ReplyVarietyLib.SCENE_PRESETS[resolved];
        if (sceneObj && resolved !== "none") {
          appendCaption("agent", `[場面切替] ${sceneObj.label}`, { isSystem: true });
        }
      }
    });
  }

  if (replyVarietySelect) {
    const savedVariety = localStorage.getItem("binaural_reply_variety_v1") || "high";
    state.replyVariety = savedVariety;
    replyVarietySelect.value = savedVariety;
    replyVarietySelect.addEventListener("change", () => {
      state.replyVariety = replyVarietySelect.value;
      localStorage.setItem("binaural_reply_variety_v1", state.replyVariety);
    });
  }

  if (clipVarietyToggle) {
    const savedClipVar = localStorage.getItem("binaural_clip_variety_v1");
    state.clipVarietyEnabled = savedClipVar === null ? true : savedClipVar === "1";
    clipVarietyToggle.checked = state.clipVarietyEnabled;
    clipVarietyToggle.addEventListener("change", () => {
      state.clipVarietyEnabled = clipVarietyToggle.checked;
      localStorage.setItem("binaural_clip_variety_v1", state.clipVarietyEnabled ? "1" : "0");
    });
  }

  if (refreshConversationBtn) {
    refreshConversationBtn.addEventListener("click", () => {
      closeSheet(settingsSheet);
      refreshConversationContext();
    });
  }

  if (chatRefreshBtn) {
    chatRefreshBtn.addEventListener("click", () => {
      refreshConversationContext();
    });
  }

  if (profileVoiceRandomBtn) {
    profileVoiceRandomBtn.addEventListener("click", () => {
      if (voiceRandomLoop.active) {
        stopAllSessions(false);
        return;
      }
      const key = profileVoiceClipSelect ? profileVoiceClipSelect.value : "__all__";
      startVoiceRandomLoop(key);
    });
  }

  if (profileVoiceRandomOnceBtn) {
    profileVoiceRandomOnceBtn.addEventListener("click", () => {
      const key = profileVoiceClipSelect ? profileVoiceClipSelect.value : "__all__";
      showError("");
      ensureAudioContext().resume();
      pickAndPlayVoiceRandomClip(key, { keepLooping: false });
    });
  }

  // iOS Home Screen PWA cache-busting reload (preserves IndexedDB clips & localStorage)
  async function hardReloadLatestApp() {
    try {
      stopAllSessions(false);
    } catch (_) {}
    if (appReloadBtn) appReloadBtn.disabled = true;
    if (sheetReloadAppBtn) sheetReloadAppBtn.textContent = "再読み込み中…";
    try {
      if (typeof caches !== "undefined" && caches.keys) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => {})));
      }
    } catch (_) {}
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set("_r", String(Date.now()));
    window.location.replace(nextUrl.toString());
  }

  if (appReloadBtn) {
    appReloadBtn.addEventListener("click", () => hardReloadLatestApp());
  }
  if (sheetReloadAppBtn) {
    sheetReloadAppBtn.addEventListener("click", () => hardReloadLatestApp());
  }

  if (spatialSwaySlider) {
    const savedSway = parseFloat(localStorage.getItem("binaural_spatial_sway_v1") || "");
    if (Number.isFinite(savedSway) && savedSway >= 0 && savedSway <= 1.5) {
      state.spatialSway = savedSway;
      spatialSwaySlider.value = String(Math.round(savedSway * 100));
    }
    if (spatialSwayVal) spatialSwayVal.textContent = `${Math.round(state.spatialSway * 100)}%`;
    syncRangeFill(spatialSwaySlider);
    spatialSwaySlider.addEventListener("input", () => {
      state.spatialSway = Number(spatialSwaySlider.value) / 100;
      if (spatialSwayVal) spatialSwayVal.textContent = `${spatialSwaySlider.value}%`;
      syncRangeFill(spatialSwaySlider);
      localStorage.setItem("binaural_spatial_sway_v1", String(state.spatialSway));
    });
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      scheduleBackgroundSpatialAutomation(180, 0.4);
    } else {
      cancelBackgroundSpatialAutomation();
      if (SpatialVisualLib && SpatialVisualLib.computeOrganicPosition) {
        const synced = SpatialVisualLib.computeOrganicPosition({
          mode: state.mode,
          baseX: state.targetX,
          baseZ: state.targetZ,
          timeSec: getMotionTimeSec(),
          swayAmount: state.spatialSway,
          isDragging: state.isDragging,
          seedOffset: state.motionSeedOffset,
        });
        state.x = synced.x;
        state.z = synced.z;
      }
      applySpatialToAudio(true);
    }
  });

  window.addEventListener("pagehide", () => {
    scheduleBackgroundSpatialAutomation(180, 0.4);
  });

  // Top up background AudioParam automation every 30s if iOS keeps AudioContext running while locked
  setInterval(() => {
    if (document.hidden && audioCtx && audioCtx.state === "running") {
      if (bgSpatialScheduledUntil - audioCtx.currentTime < 90) {
        scheduleBackgroundSpatialAutomation(180, 0.4);
      }
    }
  }, 30_000);

  let lastFrameTs = performance.now();

  function renderLoop(ts) {
    const dt = Math.min(0.1, (ts - lastFrameTs) / 1000);
    lastFrameTs = ts;

    let desiredX = state.targetX;
    let desiredZ = state.targetZ;
    const motionTime = getMotionTimeSec();

    if (SpatialVisualLib && SpatialVisualLib.computeOrganicPosition) {
      const organic = SpatialVisualLib.computeOrganicPosition({
        mode: state.mode,
        baseX: state.targetX,
        baseZ: state.targetZ,
        timeSec: motionTime,
        swayAmount: state.spatialSway,
        isDragging: state.isDragging,
        seedOffset: state.motionSeedOffset,
      });
      desiredX = organic.x;
      desiredZ = organic.z;
    } else if (state.mode === "drift") {
      state.driftPhase += dt * 0.42;
      desiredX = Math.sin(state.driftPhase) * 0.42;
      desiredZ = -0.06 + Math.cos(state.driftPhase * 2) * 0.10;
    }

    const lerp = Math.min(1, dt * 5.0);
    state.x += (desiredX - state.x) * lerp;
    state.z += (desiredZ - state.z) * lerp;

    applySpatialToAudio();

    if (posLabel && SpatialVisualLib) {
      posLabel.textContent = SpatialVisualLib.describeSoftPosition(state.x, state.z);
    }

    let energy = 0;
    if (analyser && analyserBins) {
      analyser.getByteFrequencyData(analyserBins);
      let sum = 0;
      for (let i = 0; i < 32; i++) sum += analyserBins[i];
      energy = sum / (32 * 255);
    }

    if (spatialRenderer && state.screen === "call") {
      const isPlaying = activeSources.length > 0 || Boolean(activeFixedClipSource) || state.testRunning;
      const isDimmed = document.body.classList.contains("sleep-dim");
      spatialRenderer.render({
        x: state.x,
        z: state.z,
        energy,
        timeSec: ts / 1000,
        dt,
        accentHex: state.accentHex,
        isPlaying,
        isDimmed,
        isDragging: state.isDragging,
        reducedMotion: state.reducedMotion,
      });
    }

    requestAnimationFrame(renderLoop);
  }

  requestAnimationFrame(renderLoop);
})();
