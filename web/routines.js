/**
 * Hybrid Bedtime Routine Engine for `web/` (0-credit saved clips + category auto + AI talk with auto-disconnect)
 *
 * Step modes:
 * - 'saved_clips'   : Play 1+ specific saved/loaded clips (`clipIds`) -> 0 credits, no ElevenLabs WS needed
 * - 'category_auto' : Prefer saved/loaded clips in `category` (0 credits); falls back to AI cue only if WS connected
 * - 'ai_talk'       : Connect ElevenLabs Agents WS for live talk, then auto-disconnect when moving to a fixed step!
 */

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.YoruNeWebRoutines = api;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const CUSTOM_KEY = "binaural_web_routines_custom_v1";
  const SELECTED_KEY = "binaural_web_routine_selected_v1";

  const VALID_MODES = ["saved_clips", "category_auto", "ai_talk"];
  const VALID_CATEGORIES = ["breath", "koshi", "sasu", "kiss", "hum", "yawn"];
  const VALID_MOVES = ["left", "right", "behind", "drift"];
  const VALID_MINUTES = [1, 3, 5, 8, 10, 12, 15];

  const MODE_LABELS = {
    saved_clips: "保存テイク指定 (0cr)",
    category_auto: "カテゴリ固定 (0cr優先)",
    ai_talk: "AI会話 (終了後自動切断)",
  };

  const CATEGORY_LABELS = {
    breath: "寝息・吐息",
    koshi: "耳かき",
    sasu: "なでなで",
    kiss: "ちゅ・甘え",
    hum: "しー・鼻歌",
    yawn: "寝落ち導入",
  };

  const MOVE_LABELS = {
    left: "左耳",
    right: "右耳",
    behind: "うしろ",
    drift: "ゆらゆら",
  };

  const PRESET_ROUTINES = [
    {
      id: "preset_zero_credit_relax",
      name: "仕事おつかれ・0円寝落ちコース",
      desc: "保存クリップだけで労わり→耳かき→寝息へ（完全0クレジット）",
      isPreset: true,
      steps: [
        { mode: "category_auto", category: "sasu", move: "left", minutes: 5, clipIds: [] },
        { mode: "category_auto", category: "koshi", move: "drift", minutes: 10, clipIds: [] },
        { mode: "category_auto", category: "breath", move: "drift", minutes: 15, clipIds: [] },
      ],
    },
    {
      id: "preset_talk_then_sleep",
      name: "3分だけ会話 → そのまま0円寝落ち",
      desc: "最初の3分だけAIとお話し→自動切断して保存クリップで寝落ち",
      isPreset: true,
      steps: [
        { mode: "ai_talk", category: "sasu", move: "left", minutes: 3, clipIds: [] },
        { mode: "category_auto", category: "koshi", move: "drift", minutes: 8, clipIds: [] },
        { mode: "category_auto", category: "breath", move: "drift", minutes: 12, clipIds: [] },
      ],
    },
    {
      id: "preset_dual_ear_care",
      name: "じっくり両耳かき → 寝息コース",
      desc: "左耳10分→右耳10分→静かな寝息10分で自動フェードアウト",
      isPreset: true,
      steps: [
        { mode: "category_auto", category: "koshi", move: "left", minutes: 10, clipIds: [] },
        { mode: "category_auto", category: "koshi", move: "right", minutes: 10, clipIds: [] },
        { mode: "category_auto", category: "breath", move: "drift", minutes: 10, clipIds: [] },
      ],
    },
  ];

  function sanitizeStep(raw) {
    const mode = VALID_MODES.includes(raw?.mode) ? raw.mode : "category_auto";
    const category = VALID_CATEGORIES.includes(raw?.category) ? raw.category : "breath";
    const move = VALID_MOVES.includes(raw?.move) ? raw.move : "drift";
    const minsNum = Number(raw?.minutes);
    const minutes = VALID_MINUTES.includes(minsNum) ? minsNum : 5;
    const clipIds = Array.isArray(raw?.clipIds)
      ? raw.clipIds.filter((id) => typeof id === "string" && id.trim().length > 0).slice(0, 20)
      : [];
    return { mode, category, move, minutes, clipIds };
  }

  function sanitizeRoutine(raw) {
    const name = String(raw?.name || "").trim().slice(0, 32) || "マイおやすみルーティン";
    const steps = Array.isArray(raw?.steps) && raw.steps.length > 0
      ? raw.steps.slice(0, 4).map(sanitizeStep)
      : [sanitizeStep({ mode: "category_auto", category: "breath", move: "drift", minutes: 10 })];
    return {
      id: typeof raw?.id === "string" && raw.id.trim() ? raw.id.trim() : `custom_${Date.now()}`,
      name,
      desc: String(raw?.desc || "").trim() || formatRoutineStepsShort(steps),
      isPreset: Boolean(raw?.isPreset),
      steps,
    };
  }

  function getTotalMinutes(routine) {
    if (!routine || !Array.isArray(routine.steps)) return 0;
    return routine.steps.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
  }

  function formatStepLabel(step) {
    if (!step) return "";
    if (step.mode === "ai_talk") return `AI会話(${MOVE_LABELS[step.move] || ""})`;
    if (step.mode === "saved_clips") {
      const cnt = step.clipIds?.length || 0;
      return `保存${cnt}本(${MOVE_LABELS[step.move] || ""})`;
    }
    return `${CATEGORY_LABELS[step.category] || step.category}(${MOVE_LABELS[step.move] || ""})`;
  }

  function formatRoutineStepsShort(steps) {
    return (steps || []).map((s) => `${formatStepLabel(s)} ${s.minutes}分`).join(" → ");
  }

  /**
   * Determine if a single step requires an active ElevenLabs WebSocket connection.
   * - 'ai_talk': always true
   * - 'saved_clips': always false (0 credits)
   * - 'category_auto': false if at least 1 clip exists in that category (or any clip when fallback allowed)
   */
  function stepRequiresAi(step, clipCountsByCategory = {}) {
    if (!step) return false;
    if (step.mode === "ai_talk") return true;
    if (step.mode === "saved_clips") return false;
    const count = Number(clipCountsByCategory[step.category] || 0);
    return count === 0;
  }

  function routineUsesAnyAi(routine, clipCountsByCategory = {}) {
    if (!routine || !Array.isArray(routine.steps)) return false;
    return routine.steps.some((s) => stepRequiresAi(s, clipCountsByCategory));
  }

  function resolveRoutineProgress(routine, elapsedSec) {
    if (!routine || !Array.isArray(routine.steps) || routine.steps.length === 0) {
      return { finished: true, stepIndex: -1, step: null, stepRemainingSec: 0, totalRemainingSec: 0 };
    }
    const totalSec = getTotalMinutes(routine) * 60;
    const clamped = Math.max(0, Number(elapsedSec) || 0);
    if (clamped >= totalSec) {
      return {
        finished: true,
        stepIndex: routine.steps.length - 1,
        step: routine.steps[routine.steps.length - 1],
        stepRemainingSec: 0,
        totalRemainingSec: 0,
      };
    }
    let acc = 0;
    for (let i = 0; i < routine.steps.length; i++) {
      const dur = (Number(routine.steps[i].minutes) || 0) * 60;
      if (clamped < acc + dur) {
        return {
          finished: false,
          stepIndex: i,
          step: routine.steps[i],
          stepRemainingSec: Math.ceil(acc + dur - clamped),
          totalRemainingSec: Math.ceil(totalSec - clamped),
        };
      }
      acc += dur;
    }
    return { finished: true, stepIndex: routine.steps.length - 1, step: routine.steps[routine.steps.length - 1], stepRemainingSec: 0, totalRemainingSec: 0 };
  }

  function loadCustomRoutines(storage = typeof localStorage !== "undefined" ? localStorage : null) {
    if (!storage) return [];
    try {
      const raw = storage.getItem(CUSTOM_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map((r) => sanitizeRoutine({ ...r, isPreset: false })) : [];
    } catch (_) {
      return [];
    }
  }

  function listAllRoutines(storage = typeof localStorage !== "undefined" ? localStorage : null) {
    return [...PRESET_ROUTINES, ...loadCustomRoutines(storage)];
  }

  function saveCustomRoutine(routineInput, storage = typeof localStorage !== "undefined" ? localStorage : null) {
    const clean = sanitizeRoutine({ ...routineInput, isPreset: false });
    const list = loadCustomRoutines(storage).filter((r) => r.id !== clean.id);
    list.unshift(clean);
    if (storage) {
      try { storage.setItem(CUSTOM_KEY, JSON.stringify(list)); } catch (_) {}
    }
    return clean;
  }

  function deleteCustomRoutine(id, storage = typeof localStorage !== "undefined" ? localStorage : null) {
    const list = loadCustomRoutines(storage).filter((r) => r.id !== id);
    if (storage) {
      try { storage.setItem(CUSTOM_KEY, JSON.stringify(list)); } catch (_) {}
    }
    return list;
  }

  function getSelectedRoutineId(storage = typeof localStorage !== "undefined" ? localStorage : null) {
    try {
      const id = storage && storage.getItem(SELECTED_KEY);
      const all = listAllRoutines(storage);
      if (id && all.some((r) => r.id === id)) return id;
    } catch (_) {}
    return PRESET_ROUTINES[0].id;
  }

  function setSelectedRoutineId(id, storage = typeof localStorage !== "undefined" ? localStorage : null) {
    if (storage) {
      try { storage.setItem(SELECTED_KEY, id); } catch (_) {}
    }
  }

  return {
    VALID_MODES,
    VALID_CATEGORIES,
    VALID_MOVES,
    VALID_MINUTES,
    MODE_LABELS,
    CATEGORY_LABELS,
    MOVE_LABELS,
    PRESET_ROUTINES,
    sanitizeStep,
    sanitizeRoutine,
    getTotalMinutes,
    formatStepLabel,
    formatRoutineStepsShort,
    stepRequiresAi,
    routineUsesAnyAi,
    resolveRoutineProgress,
    loadCustomRoutines,
    listAllRoutines,
    saveCustomRoutine,
    deleteCustomRoutine,
    getSelectedRoutineId,
    setSelectedRoutineId,
  };
});
