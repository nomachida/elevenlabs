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

  // Neutral angle pool used strictly in Free Mode (zero bedtime / co-sleeping / relationship bias)
  const FREE_MODE_ANGLE_POOL = Object.freeze([
    {
      id: "free_natural",
      label: "自然な会話の流れ",
      instruction: "直前の話題から自然に一歩だけ広げ、テンプレート感のない素の言葉で返す。",
    },
    {
      id: "free_concise",
      label: "短め・余白重視",
      instruction: "言葉を詰め込まず、短いフレーズと自然な間で返す。",
    },
    {
      id: "free_reaction",
      label: "素直なリアクション",
      instruction: "相手の発言に対する率直な感想や小さな表情の変化を添えて返す。",
    },
    {
      id: "free_scene_detail",
      label: "場面の描写をひとこと",
      instruction: "指定されたシチュエーションに沿ったさりげない空気感を一言だけ織り込む。",
    },
    {
      id: "free_question",
      label: "軽い問いかけ",
      instruction: "会話が自然に続くよう、押しつけない軽い問いかけや相槌を混ぜる。",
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
      freeMode = false,
      sceneKey = null,
      customScene = "",
      customRelation = "",
      customPersona = "",
      userCallName = "",
      firstPerson = "",
      earLabel = "耳元",
      isZeroDistance = false,
      recentReplies = [],
    } = {}) {
      const cleanCustomScene = String(customScene || "").trim();
      const cleanCustomRelation = String(customRelation || "").trim();
      const cleanCustomPersona = String(customPersona || "").trim();
      const cleanCallName = String(userCallName || "").trim();
      const cleanFirstPerson = String(firstPerson || "").trim();
      const hasCustom = Boolean(
        freeMode || cleanCustomScene || cleanCustomRelation || cleanCustomPersona || cleanCallName || cleanFirstPerson
      );
      if (varietyLevel === "off" && !hasCustom) return "";

      if (!freeMode && !cleanCustomScene) {
        if (sceneKey && sceneKey !== "random") {
          this.activeResolvedScene = resolveSceneKey(sceneKey, this.rng);
        } else if (sceneKey === "random" && this.activeResolvedScene === "none") {
          this.activeResolvedScene = resolveSceneKey("random", this.rng);
        }
      }

      const lines = [
        "[今回の返答・設定指示（この指示自体には触れず自然に反映）]",
      ];

      if (freeMode) {
        lines.push(
          "- 自由モード有効：ユーザーへの好意・恋愛感情・甘やかし・従順さ・添い寝前提はデフォルトでゼロ。指定されたシチュエーション・関係性・性格だけを厳守し、勝手な親密さや癒やし口調を補完しない。"
        );
      } else {
        lines.push(`- 現在の位置・距離：${earLabel}${isZeroDistance ? "（ゼロ距離・超密着ささやき中）" : ""}`);
      }

      if (cleanCustomScene) {
        lines.push(`- 現在のシチュエーション（最優先）：${cleanCustomScene}`);
      } else if (!freeMode) {
        const sceneObj = SCENE_PRESETS[this.activeResolvedScene];
        if (sceneObj && sceneObj.hint) {
          lines.push(`- 今夜の場面（${sceneObj.label}）：${sceneObj.hint}`);
        }
      }

      if (cleanCustomRelation) {
        lines.push(`- ユーザーとの関係性・距離感（最優先）：${cleanCustomRelation}`);
      }
      if (cleanCustomPersona) {
        lines.push(`- キャラクターの性格・口調（最優先）：${cleanCustomPersona}`);
      }
      if (cleanCallName) {
        lines.push(`- 相手の呼び方：必要時に「${cleanCallName}」と呼ぶ。`);
      }
      if (cleanFirstPerson) {
        lines.push(`- 自分の一人称：一人称を使うときは必ず「${cleanFirstPerson}」を使う。`);
      }

      if (varietyLevel !== "off") {
        const pool = freeMode ? FREE_MODE_ANGLE_POOL : ANGLE_POOL;
        const angle = pickNonRepeating(pool, this.recentAngleIds, 3, this.rng);
        if (angle) {
          this.recentAngleIds.push(angle.id);
          if (this.recentAngleIds.length > 6) this.recentAngleIds.shift();
          lines.push(`- 今回の切り口（${angle.label}）：${angle.instruction}`);
        }

        if (!freeMode) {
          const tagIndices = TAG_PAIR_POOL.map((_, i) => String(i));
          const pickedTagIdxStr = pickNonRepeating(tagIndices, this.recentTagPairIdx, 3, this.rng);
          const pickedTagIdx = Number(pickedTagIdxStr || 0);
          this.recentTagPairIdx.push(String(pickedTagIdx));
          if (this.recentTagPairIdx.length > 6) this.recentTagPairIdx.shift();
          const tagPair = TAG_PAIR_POOL[pickedTagIdx] || TAG_PAIR_POOL[0];
          lines.push(`- 今回のおすすめ音声タグ（最大1〜2個）：${tagPair.join(" ")}`);
        }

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
          lines.push("- 語尾・文の長さ・間の置き方を前回から少し変え、毎回自然な返答にする。");
        }
      }

      return lines.join("\n");
    }
  }

  /**
   * Build call-start prompt & first_message override when Free Mode is ON or the user enters
   * custom situation / personality / user call-name / first-person pronoun.
   */
  function buildCallStartOverride({
    freeMode = false,
    customScene = "",
    customRelation = "",
    customPersona = "",
    userCallName = "",
    firstPerson = "",
    baseToneDirective = "",
  } = {}) {
    const scene = String(customScene || "").trim();
    const relation = String(customRelation || "").trim();
    const persona = String(customPersona || "").trim();
    const callName = String(userCallName || "").trim();
    const fp = String(firstPerson || "").trim();
    if (!freeMode && !scene && !relation && !persona && !callName && !fp) {
      return { active: false, systemPrompt: "", firstMessage: "", contextDirective: "" };
    }

    const promptParts = [];
    if (freeMode) {
      promptParts.push(
        "あなたは指定された設定に忠実に演じる日本語の会話キャラクターです。",
        [
          "【自由モード・絶対ルール（事前設定の完全リセット）】",
          "1. 添い寝・就寝導入・寝かしつけ・ASMR癒やし・恋人関係などの事前設定はすべて完全に無効。",
          "2. ユーザーへの好意・恋愛感情・甘やかし・従順さ・過度な気遣いはデフォルトでゼロとする。以下に明記されたシチュエーション・関係性・性格に書かれていない親密さ、甘い声色、勝手なタメ口や褒め言葉は一切補完しないこと。",
          "3. 指定された場面・関係性・性格のキャラクター本人として、自然な日本語の台詞で一貫して演じ切ること。設定のメタ説明、オウム返し、定型の締め言葉は禁止。",
        ].join("\n")
      );
    } else {
      promptParts.push(
        "あなたは日本語の耳元ささやき音声パートナーです。",
        "【絶対前提：耳元ささやき】どのようなシチュエーション・性格であっても、常に相手の耳元1〜5cmの至近距離で静かにささやく声量と柔らかい息遣いを保ち、急に大声を出さないこと。ElevenLabs の音声タグ（[whispers], [softly], [exhales], [sighs], [chuckles] 等）を1ターン1〜2個まで自然に混ぜ、オウム返しや定型締め言葉を禁止して自然な会話の流れを保つこと。"
      );
    }

    if (scene) {
      promptParts.push(
        `【最優先シチュエーション】\n${scene}\nこの場面の空気感・状況・制約に忠実に従って会話すること。`
      );
    }
    if (relation) {
      promptParts.push(
        `【最優先：ユーザーとの関係性・距離感】\n${relation}\nこの関係性と距離感を厳守し、設定を超える親密さや馴れ馴れしさを勝手に出さないこと。`
      );
    }
    if (persona) {
      promptParts.push(
        `【最優先キャラクター性格・口調】\n${persona}\nこの性格・口調・態度を一貫して自然に演じること。`
      );
    }
    if (callName || fp) {
      const naming = [];
      if (callName) naming.push(`- ユーザーの呼び方：「${callName}」（自然なタイミングで呼ぶ）`);
      if (fp) naming.push(`- あなた自身の一人称：「${fp}」（一人称を使う場合は必ずこれで統一する）`);
      promptParts.push(`【呼称・一人称ルール】\n${naming.join("\n")}`);
    }
    if (!freeMode && baseToneDirective) {
      promptParts.push(baseToneDirective);
    }

    // In Free Mode, use an empty first_message so the agent waits silently for the user
    // without breaking character or speaking unprompted on connect.
    const firstMessage = freeMode
      ? ""
      : scene
        ? callName
          ? `[whispers] ……ねえ、${callName}。聞こえてる？ ……すぐそばにいるから、このまま静かに話そ……`
          : "[whispers] ……ねえ、聞こえてる？ ……すぐそばにいるから、このまま静かに話そ……"
        : callName
          ? `[whispers] ……ん、${callName}。来てくれたんだ……すぐ耳元で話してるから、ゆっくりでいいよ……`
          : "[whispers] ……ん、来てくれたんだ。……すぐ耳元で話してるから、ゆっくりでいいよ……";

    const ctxLines = [
      "[通話開始時の設定上書き（この指示自体には返答せず、直後から完全にこの設定で振る舞う）]",
    ];
    if (freeMode) {
      ctxLines.push(
        "- 自由モード：ユーザーへの好意・恋愛感情・甘やかし・従順さ・添い寝前提はすべてゼロ。以下の指定のみを厳守する。"
      );
    } else {
      ctxLines.push("- 前提：常に耳元1〜5cmの静かなささやき声・息遣いを維持する。");
    }
    if (scene) ctxLines.push(`- 最優先シチュエーション：${scene}`);
    if (relation) ctxLines.push(`- 最優先関係性・距離感：${relation}`);
    if (persona) ctxLines.push(`- 最優先キャラクター性格・口調：${persona}`);
    if (callName) ctxLines.push(`- ユーザーの呼び方：「${callName}」`);
    if (fp) ctxLines.push(`- 自分の一人称：「${fp}」`);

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

  /**
   * Group saved clips by voice profile (`voicePreset`) so users can play random clips
   * per voice profile at 0 credits.
   */
  function groupSavedClipsByVoice(takes = [], labelResolver = null) {
    const map = new Map();
    for (const t of takes || []) {
      if (!t || !t.saved || !t.wavBuffer) continue;
      const key = String(t.voicePreset || "default");
      const label =
        (t.voiceName && String(t.voiceName).trim()) ||
        (typeof labelResolver === "function" ? labelResolver(key) : "") ||
        key;
      if (!map.has(key)) {
        map.set(key, { key, label, count: 0, clips: [] });
      }
      const entry = map.get(key);
      entry.count += 1;
      entry.clips.push(t);
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "ja"));
  }

  function filterClipsByVoiceKey(takes = [], voiceKey = "__all__") {
    const saved = (takes || []).filter((t) => t && t.saved && t.wavBuffer);
    if (!voiceKey || voiceKey === "__all__") return saved;
    return saved.filter((t) => String(t.voicePreset || "default") === String(voiceKey));
  }

  /**
   * True Playlist Shuffle Deck (Fisher-Yates Shuffle Bag):
   * - Guarantees every item in the playlist plays ONCE before any item repeats.
   * - On reshuffle for the next lap, prevents the first item of the new lap from
   *   matching the last item of the previous lap (zero back-to-back repeats).
   * - Adapts seamlessly if items are added or deleted mid-session.
   */
  class ShuffleDeck {
    constructor(rng = Math.random) {
      this.rng = rng;
      this.queueIds = [];
      this.lastId = null;
      this.lap = 0;
      this.playedInLap = 0;
      this.lapTotal = 0;
    }

    reset() {
      this.queueIds = [];
      this.lastId = null;
      this.lap = 0;
      this.playedInLap = 0;
      this.lapTotal = 0;
    }

    _refill(items) {
      const ids = items.map((it) => it.id);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1)) % (i + 1);
        const tmp = ids[i];
        ids[i] = ids[j];
        ids[j] = tmp;
      }
      // Prevent back-to-back repeat across lap boundary when > 1 item
      if (ids.length > 1 && this.lastId !== null && ids[0] === this.lastId) {
        const swapIdx = 1 + (Math.floor(this.rng() * (ids.length - 1)) % (ids.length - 1));
        const tmp = ids[0];
        ids[0] = ids[swapIdx];
        ids[swapIdx] = tmp;
      }
      this.queueIds = ids;
      this.lap += 1;
      this.playedInLap = 0;
      this.lapTotal = ids.length;
    }

    next(items) {
      const valid = (items || []).filter((it) => it && it.id != null);
      if (valid.length === 0) return null;
      if (valid.length === 1) {
        this.lastId = valid[0].id;
        this.lap = Math.max(1, this.lap);
        this.playedInLap = 1;
        this.lapTotal = 1;
        return { item: valid[0], index: 1, total: 1, lap: this.lap };
      }

      const byId = new Map(valid.map((it) => [it.id, it]));
      // Prune any deleted IDs from current queue
      this.queueIds = this.queueIds.filter((id) => byId.has(id));

      if (this.queueIds.length === 0) {
        this._refill(valid);
      }

      const nextId = this.queueIds.shift();
      const item = byId.get(nextId) || valid[0];
      this.lastId = item.id;
      this.playedInLap += 1;
      return {
        item,
        index: this.playedInLap,
        total: Math.max(this.lapTotal, this.playedInLap),
        lap: this.lap,
      };
    }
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
    groupSavedClipsByVoice,
    filterClipsByVoiceKey,
    ShuffleDeck,
  };
});
