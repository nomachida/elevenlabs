/**
 * YoruNe Reply Variety & Anti-Repetition Director (Plans A + B + C + D)
 *
 * Pure, zero-dependency UMD module for breaking LLM & fixed-clip monotony:
 * - Plan A: Extracts concrete recently used openers & cliché words from recent AI turns
 *           and rotates non-repeating response angles + current ear-position awareness.
 * - Plan B: Nighttime Situation / Scene Cards (rainy 2AM, after-work unwind, 3AM chat, etc.)
 *           including automatic random scene selection.
 * - Plan C: Fresh ElevenLabs v3/v4 audio-tag pair rotation + expressive variety intensity.
 * - Plan D: Smart non-repeating shuffle for 0-credit fixed clips + subtle ±2% playback-rate
 *           organic micro-variation.
 */

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.YoruNeReplyVariety = api;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const SCENE_PRESETS = Object.freeze({
    none: {
      label: "指定なし（フリートーク）",
      hint: "",
    },
    rainy_2am: {
      label: "雨の深夜2時",
      hint: "窓の外に静かな雨が降る深夜2時。少し肌寒い部屋で、温かい布団にくるまりながら耳元で寄り添っている情景。",
    },
    after_work: {
      label: "残業帰りの脱力",
      hint: "長い仕事を終えて帰宅し、ようやく横になって力が抜けた直後の時間。何も考えず労わってもらう情景。",
    },
    sleepless_3am: {
      label: "眠れない午前3時の雑談",
      hint: "頭が冴えてなかなか眠れない午前3時。無理に寝かせようとせず、とりとめのない優しい小さな会話で心をほどく情景。",
    },
    cozy_blanket: {
      label: "毛布の中で添い寝",
      hint: "灯りを落とした寝室で、同じ毛布のすぐ隣に顔を寄せて温もりを分け合っている極近接の情景。",
    },
    dawn_doze: {
      label: "朝方のうとうと・二度寝",
      hint: "カーテン越しに淡い朝の気配がにじむ時間帯。まだ起きなくていい安心感の中でとろけるようにまどろむ情景。",
    },
    random: {
      label: "🎲 おまかせランダム",
      hint: "",
    },
  });

  const CONCRETE_SCENE_KEYS = Object.freeze(
    Object.keys(SCENE_PRESETS).filter((k) => k !== "none" && k !== "random")
  );

  const ANGLE_POOL = Object.freeze([
    {
      id: "sensory",
      label: "五感・空気感",
      instruction: "布団の重み・部屋の静けさ・温もりなど、五感の小さな描写をひとことだけ混ぜて答える。",
    },
    {
      id: "gesture",
      label: "そっと寄り添う仕草",
      instruction: "髪をなでる・毛布を掛け直す・少し顔を寄せるなど、穏やかな仕草の気配を自然に添える。",
    },
    {
      id: "murmur",
      label: "力の抜けた独り言・微笑み",
      instruction: "少しくだけた小さな独り言や穏やかな微笑みを交え、テンプレート感のない素の距離感で返す。",
    },
    {
      id: "minimal_breath",
      label: "言葉少なめ・息と余白",
      instruction: "語数をぐっと絞り、三点リーダーの間と優しい吐息を中心に静かな余韻で返す。",
    },
    {
      id: "affirmation_fresh",
      label: "具体的な肯定",
      instruction: "ありきたりな定型句を避け、相手の言葉や空気感をさりげなく受け止める別の言い回しで肯定する。",
    },
    {
      id: "ear_awareness",
      label: "耳元の距離感",
      instruction: "今の耳元の位置や近さを自然に意識した一言をさりげなく織り込む（位置ワードのオウム返しはしない）。",
    },
    {
      id: "rhythm_soft",
      label: "呼吸・まどろみリズム",
      instruction: "ゆっくりした呼吸のペースや、まぶたが重くなる感覚にそっと合わせる穏やかなリズムで返す。",
    },
    {
      id: "curious_soft",
      label: "答えなくてもいい優しい一言",
      instruction: "負担にならない軽い相槌や、頷くだけでもいい優しい一言で会話に自然な変化をつける。",
    },
  ]);

  const TAG_PAIR_POOL = Object.freeze([
    ["[whispers]", "[exhales]"],
    ["[softly]", "[sighs]"],
    ["[whispers]", "[softly]"],
    ["[exhales]", "[chuckles]"],
    ["[softly]", "[hums]"],
    ["[whispers]", "[yawns]"],
    ["[shushes]", "[whispers]"],
    ["[softly]", "[giggles]"],
  ]);

  const WATCH_CLICHES = Object.freeze([
    "大丈夫",
    "肩の力",
    "おつかれ",
    "お疲れ",
    "ゆっくり",
    "そのまま",
    "あったかい",
    "目を閉じて",
    "力抜いて",
    "力を抜いて",
    "よしよし",
    "なでなで",
    "おやすみ",
    "ここにいるよ",
    "そばにいるよ",
    "頑張ったね",
    "がんばったね",
    "無理しないで",
    "考えなくていい",
    "何もしなくていい",
    "深呼吸",
    "すぅ",
    "ふぅ",
    "はぁ",
  ]);

  function stripAudioTags(text) {
    return String(text || "")
      .replace(/\[[^\]]+\]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * Extract concrete opening phrases and recurring clichés from recent AI replies
   * so the LLM receives explicit "do not reuse these exact phrases" guidance.
   */
  function extractRecentOpenersAndCliches(recentReplies = [], maxTurns = 5) {
    const slice = (recentReplies || []).slice(-maxTurns).map(stripAudioTags).filter(Boolean);
    const bannedOpeners = [];
    const openerSeen = new Set();
    const wordCounts = new Map();

    for (const raw of slice) {
      const cleaned = raw.replace(/^[…・、。,.!！?？\s　]+/, "");
      if (cleaned.length >= 2) {
        const chunk = cleaned.split(/[。！？!?\n…、,]/)[0].trim().slice(0, 8);
        if (chunk.length >= 2 && !openerSeen.has(chunk)) {
          openerSeen.add(chunk);
          bannedOpeners.push(chunk);
        }
      }
      for (const word of WATCH_CLICHES) {
        if (raw.includes(word)) {
          wordCounts.set(word, (wordCounts.get(word) || 0) + 1);
        }
      }
    }

    // Prioritize words that appeared in the last turns (especially repeated ones)
    const bannedWords = [...wordCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([w]) => w);

    return {
      bannedOpeners: bannedOpeners.slice(-4),
      bannedWords,
    };
  }

  function resolveSceneKey(sceneKey, rng = Math.random) {
    if (sceneKey === "random") {
      const idx = Math.floor(rng() * CONCRETE_SCENE_KEYS.length) % CONCRETE_SCENE_KEYS.length;
      return CONCRETE_SCENE_KEYS[idx];
    }
    return SCENE_PRESETS[sceneKey] ? sceneKey : "none";
  }

  function pickNonRepeating(pool, recentIds = [], maxAvoid = 2, rng = Math.random) {
    if (!Array.isArray(pool) || pool.length === 0) return null;
    if (pool.length === 1) return pool[0];
    const avoidCount = Math.min(maxAvoid, pool.length - 1);
    const avoidSet = new Set(recentIds.slice(-avoidCount));
    const candidates = pool.filter((item, idx) => {
      const key = typeof item === "object" && item !== null ? (item.id || String(idx)) : String(item);
      return !avoidSet.has(key);
    });
    const list = candidates.length > 0 ? candidates : pool;
    return list[Math.floor(rng() * list.length) % list.length];
  }

  /**
   * Stateful turn director that tracks recently used angles & tag pairs
   * to maximize natural variety across a session.
   */
  class ReplyVarietyDirector {
    constructor(rng = Math.random) {
      this.rng = rng;
      this.recentAngleIds = [];
      this.recentTagPairIdx = [];
      this.activeResolvedScene = "none";
    }

    setScene(sceneKey) {
      this.activeResolvedScene = resolveSceneKey(sceneKey, this.rng);
      return this.activeResolvedScene;
    }

    resetSession(sceneKey = "none") {
      this.recentAngleIds = [];
      this.recentTagPairIdx = [];
      return this.setScene(sceneKey);
    }

    buildTurnDirective({
      varietyLevel = "high",
      sceneKey = null,
      customScene = "",
      customPersona = "",
      earLabel = "耳元",
      isZeroDistance = false,
      recentReplies = [],
    } = {}) {
      const cleanCustomScene = String(customScene || "").trim();
      const cleanCustomPersona = String(customPersona || "").trim();
      const hasCustom = Boolean(cleanCustomScene || cleanCustomPersona);
      if (varietyLevel === "off" && !hasCustom) return "";

      if (!cleanCustomScene) {
        if (sceneKey && sceneKey !== "random") {
          this.activeResolvedScene = resolveSceneKey(sceneKey, this.rng);
        } else if (sceneKey === "random" && this.activeResolvedScene === "none") {
          this.activeResolvedScene = resolveSceneKey("random", this.rng);
        }
      }

      const lines = [
        "[今回の返答・設定指示（この指示自体には触れず自然に反映）]",
        `- 現在の位置・距離：${earLabel}${isZeroDistance ? "（ゼロ距離・超密着ささやき中）" : ""}`,
      ];

      if (cleanCustomScene) {
        lines.push(`- 現在のシチュエーション（最優先・既定の添い寝設定を上書き）：${cleanCustomScene}`);
      } else {
        const sceneObj = SCENE_PRESETS[this.activeResolvedScene];
        if (sceneObj && sceneObj.hint) {
          lines.push(`- 今夜の場面（${sceneObj.label}）：${sceneObj.hint}`);
        }
      }

      if (cleanCustomPersona) {
        lines.push(`- キャラクターの性格・口調（最優先で上書き）：${cleanCustomPersona}`);
      }

      if (varietyLevel !== "off") {
        const angle = pickNonRepeating(ANGLE_POOL, this.recentAngleIds, 3, this.rng);
        if (angle) {
          this.recentAngleIds.push(angle.id);
          if (this.recentAngleIds.length > 6) this.recentAngleIds.shift();
          lines.push(`- 今回の切り口（${angle.label}）：${angle.instruction}`);
        }

        const tagIndices = TAG_PAIR_POOL.map((_, i) => String(i));
        const pickedTagIdxStr = pickNonRepeating(tagIndices, this.recentTagPairIdx, 3, this.rng);
        const pickedTagIdx = Number(pickedTagIdxStr || 0);
        this.recentTagPairIdx.push(String(pickedTagIdx));
        if (this.recentTagPairIdx.length > 6) this.recentTagPairIdx.shift();
        const tagPair = TAG_PAIR_POOL[pickedTagIdx] || TAG_PAIR_POOL[0];
        lines.push(`- 今回のおすすめ音声タグ（最大1〜2個）：${tagPair.join(" ")}`);

        const { bannedOpeners, bannedWords } = extractRecentOpenersAndCliches(
          recentReplies,
          varietyLevel === "high" ? 5 : 3
        );
        if (bannedOpeners.length > 0) {
          lines.push(`- 直前と被る冒頭表現は今回禁止：「${bannedOpeners.join("」「")}」とは違う入り方にする。`);
        }
        if (bannedWords.length > 0) {
          lines.push(`- 直近で頻出した語彙を今回避ける：「${bannedWords.join("」「")}」は別の自然な言い回しに変える。`);
        }
        if (varietyLevel === "high") {
          lines.push("- 語尾・文の長さ・呼吸の置き方を前回から少し変え、毎回新鮮な生きた返答にする。");
        }
      }

      return lines.join("\n");
    }
  }

  /**
   * Build call-start prompt & first_message override when the user enters a custom
   * situation and/or custom character personality. Always preserves the close-ear
   * whisper foundation while overriding default co-sleeping / character traits.
   */
  function buildCallStartOverride({
    customScene = "",
    customPersona = "",
    baseToneDirective = "",
  } = {}) {
    const scene = String(customScene || "").trim();
    const persona = String(customPersona || "").trim();
    if (!scene && !persona) {
      return { active: false, systemPrompt: "", firstMessage: "", contextDirective: "" };
    }

    const promptParts = [
      "あなたは日本語の耳元ささやき音声パートナーです。",
      "【絶対前提：耳元ささやき】どのようなシチュエーション・性格であっても、常に相手の耳元1〜5cmの至近距離で静かにささやく声量と柔らかい息遣いを保ち、急に大声を出さないこと。ElevenLabs の音声タグ（[whispers], [softly], [exhales], [sighs], [chuckles] 等）を1ターン1〜2個まで自然に混ぜ、オウム返しや定型締め言葉を禁止して自然な会話の流れを保つこと。",
    ];
    if (scene) {
      promptParts.push(
        `【最優先シチュエーション（既定の添い寝・就寝設定は完全に上書き）】\n${scene}\nこの場面にふさわしい空気感・理由で耳元から静かに語りかけること（場面に合わない布団・就寝表現は出さない）。`
      );
    }
    if (persona) {
      promptParts.push(
        `【最優先キャラクター性格・口調（既定の性格設定は完全に上書き）】\n${persona}\nこの性格・口調・距離感を一貫して自然に演じること。`
      );
    }
    if (baseToneDirective) {
      promptParts.push(baseToneDirective);
    }

    const firstMessage = scene
      ? "[whispers] ……ねえ、聞こえてる？ ……すぐそばにいるから、このまま静かに話そ……"
      : "[whispers] ……ん、来てくれたんだ。……すぐ耳元で話してるから、ゆっくりでいいよ……";

    const ctxLines = [
      "[通話開始時の設定上書き（この指示自体には返答せず、直後から完全にこの設定で振る舞う）]",
      "- 前提：常に耳元1〜5cmの静かなささやき声・息遣いを維持する。",
    ];
    if (scene) {
      ctxLines.push(`- 最優先シチュエーション（既定の添い寝設定を上書き）：${scene}`);
    }
    if (persona) {
      ctxLines.push(`- 最優先キャラクター性格・口調（既定の性格を上書き）：${persona}`);
    }

    return {
      active: true,
      systemPrompt: promptParts.join("\n\n"),
      firstMessage,
      contextDirective: ctxLines.join("\n"),
    };
  }

  /**
   * Plan D: Smart non-repeating clip picker for 0-credit fixed clips.
   */
  function pickSmartClip(clips, recentIds = [], maxAvoid = 3, rng = Math.random) {
    if (!Array.isArray(clips) || clips.length === 0) return null;
    if (clips.length === 1) return clips[0];
    const avoidCount = Math.min(maxAvoid, clips.length - 1);
    const avoidSet = new Set((recentIds || []).slice(-avoidCount));
    const candidates = clips.filter((c) => c && !avoidSet.has(c.id));
    const pool = candidates.length > 0 ? candidates : clips;
    return pool[Math.floor(rng() * pool.length) % pool.length];
  }

  /**
   * Plan D: Subtle organic playback-rate micro-variation (±2.2%) so fixed recordings
   * feel slightly different on repeated listens without sounding pitched/unnatural.
   */
  function computeSubtlePlaybackRate(enabled = true, maxJitter = 0.022, rng = Math.random) {
    if (!enabled) return 1.0;
    const j = Math.max(0, Math.min(0.05, Number(maxJitter) || 0.022));
    return Number((1.0 + (rng() * 2 - 1) * j).toFixed(4));
  }

  return {
    SCENE_PRESETS,
    CONCRETE_SCENE_KEYS,
    ANGLE_POOL,
    TAG_PAIR_POOL,
    extractRecentOpenersAndCliches,
    resolveSceneKey,
    ReplyVarietyDirector,
    buildCallStartOverride,
    pickSmartClip,
    computeSubtlePlaybackRate,
  };
});
