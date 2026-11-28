/**
 * Context-Aware Hybrid ASMR Director (Shared core for prototype `web/` and YoruNe)
 *
 * - Runs 100% client-side in memory (Zero-PII: never transmits or persists transcripts).
 * - Tracks conversation flow (user & AI utterances) to weight ASMR categories naturally:
 *     breath | koshi | sasu | kiss | hum | yawn
 * - Detects spatial intent ("左耳", "右耳", "後ろ", "もっと近く", etc.) so the binaural
 *   position glides in sync with the conversation.
 * - Gradually winds down active moods into calm `breath` / `yawn` as silent turns pass.
 * - Bridges fixed pre-generated binaural clips (local or R2 manifest) with native
 *   ElevenLabs ASMR cues without abrupt disconnects.
 */

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.YoruNeAsmrDirector = api;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const CATEGORIES = ["breath", "koshi", "sasu", "kiss", "hum", "yawn"];

  const CATEGORY_META = {
    breath: { label: "寝息・吐息", shortLabel: "寝息", badgeColor: "#8b9cf6" },
    koshi: { label: "耳かき・こしこし", shortLabel: "耳かき", badgeColor: "#e6b88a" },
    sasu: { label: "なでなで・労わり", shortLabel: "労わり", badgeColor: "#7bc69a" },
    kiss: { label: "耳元甘え・ちゅ", shortLabel: "甘え", badgeColor: "#e298b6" },
    hum: { label: "しーっ・鼻歌・安心", shortLabel: "安心", badgeColor: "#89c4e1" },
    yawn: { label: "まどろみ・寝落ち導入", shortLabel: "寝落ち", badgeColor: "#a898e6" },
  };

  // Weighted keyword rules for conversation flow analysis (Japanese + English)
  const MOOD_RULES = [
    {
      category: "koshi",
      weight: 4.5,
      pattern: /(耳かき|みみかき|こしこし|かりかり|ざくざく|梵天|ぼんてん|綿棒|羽根|くすぐ|こしょこしょ|耳そうじ|耳掃除|タッピング|ear\s*clean)/i,
    },
    {
      category: "sasu",
      weight: 4.0,
      pattern: /(なでなで|撫で|よしよし|さすさす|頭ぽんぽん|ぽんぽん|とんとん|もみもみ|マッサージ|疲れ|つかれ|しんど|大変|頑張っ|がんばっ|褒め|ほめ|労わ|いたわ|慰め|つらい|辛い|仕事|残業|学校|勉強)/i,
    },
    {
      category: "kiss",
      weight: 4.0,
      pattern: /(キス|きす|ちゅ|チュ|甘え|あまえ|ぎゅっ|ハグ|好き|すき|大好き|そばにいて|くっつ|ぴとっ|炭酸|しゅわしゅわ|オイル|とろとろ)/i,
    },
    {
      category: "hum",
      weight: 3.8,
      pattern: /(しーっ|シーッ|鼻歌|はなうた|子守唄|こもりうた|歌って|うたって|落ち着|おちつ|安心|あんしん|不安|ふあん|怖い|こわい|大丈夫|だいじょうぶ|静か|しずか|ハミング|hum)/i,
    },
    {
      category: "yawn",
      weight: 4.2,
      pattern: /(眠い|ねむい|ねむた|おやすみ|寝落ち|ねおち|もう寝|寝る|うとうと|まどろ|あくび|ふぁ|限界|目.{0,2}閉じ|目を閉|sleepy|good\s*night)/i,
      entersWinddown: true,
    },
    {
      category: "breath",
      weight: 3.5,
      pattern: /(寝息|ねいき|吐息|といき|深呼吸|しんこきゅう|呼吸|こきゅう|息遣い|すぅ|ふぅ|ゆっくり息|リラックス|breath|sigh)/i,
      entersWinddown: true,
    },
  ];

  // Spatial intent rules (explicit ear / direction / closeness requests)
  const SPATIAL_RULES = [
    {
      id: "left_behind",
      pattern: /(左耳?.{0,3}(後ろ|うしろ)|左うしろ)/i,
      pos: { x: -0.28, z: 0.14 },
      mode: "manual",
      label: "左耳のうしろ",
    },
    {
      id: "right_behind",
      pattern: /(右耳?.{0,3}(後ろ|うしろ)|右うしろ)/i,
      pos: { x: 0.28, z: 0.14 },
      mode: "manual",
      label: "右耳のうしろ",
    },
    {
      id: "left",
      pattern: /(左耳|左側|ひだりみみ|ひだり側|左から|left\s*ear)/i,
      pos: { x: -0.26, z: -0.02 },
      mode: "left",
      label: "左耳のすぐそば",
    },
    {
      id: "right",
      pattern: /(右耳|右側|みぎみみ|みぎ側|右から|right\s*ear)/i,
      pos: { x: 0.26, z: -0.02 },
      mode: "right",
      label: "右耳のすぐそば",
    },
    {
      id: "behind",
      pattern: /(耳の(後ろ|うしろ)|後ろから|うしろから|首筋|うなじ|behind)/i,
      pos: { x: -0.24, z: 0.24 },
      mode: "behind",
      label: "耳のうしろ",
    },
    {
      id: "drift",
      pattern: /(ゆらゆら|両耳|交互に|左右に|移動して|行ったり来たり)/i,
      pos: null,
      mode: "drift",
      label: "枕元ゆらぎ",
    },
    {
      id: "closer",
      pattern: /(もっと近く|耳元で|超近|近づいて|ちかくで|近くで囁)/i,
      deltaRadius: -0.09,
      label: "さらに耳元へ",
    },
    {
      id: "farther",
      pattern: /(少し離れ|ちょっと離れ|遠め|距離をと)/i,
      deltaRadius: 0.14,
      label: "少しゆったり距離へ",
    },
  ];

  // Filename / tag auto-classifier for locally loaded fixed audio clips
  const FILENAME_CATEGORY_RULES = [
    { category: "koshi", pattern: /(koshi|ear[_-]?clean|mimikaki|bonten|耳かき|こしこし|かりかり|梵天)/i },
    { category: "sasu", pattern: /(sasu|pat|nade|yoshi|comfort|なで|さす|よしよし|ぽんぽん)/i },
    { category: "kiss", pattern: /(kiss|chu|lip|tansan|oil|キス|ちゅ|炭酸|オイル)/i },
    { category: "hum", pattern: /(hum|shush|lullaby|しー|鼻歌|子守)/i },
    { category: "yawn", pattern: /(yawn|goodnight|sleep|oyasumi|あくび|おやすみ|うとうと)/i },
    { category: "breath", pattern: /(breath|sigh|exhale|neiki|toiki|寝息|吐息|呼吸)/i },
  ];

  function inferCategoryFromFilename(filename) {
    const name = String(filename || "");
    for (const rule of FILENAME_CATEGORY_RULES) {
      if (rule.pattern.test(name)) return rule.category;
    }
    return "breath";
  }

  function createBaseWeights() {
    return {
      breath: 1.4,
      koshi: 1.0,
      sasu: 1.0,
      kiss: 0.7,
      hum: 1.0,
      yawn: 1.1,
    };
  }

  class ContextAsmrDirector {
    constructor(options = {}) {
      this.rng = typeof options.rng === "function" ? options.rng : Math.random;
      this.reset();
    }

    reset() {
      this.weights = createBaseWeights();
      this.primaryCategory = "breath";
      this.focusCategory = null;
      this.focusRemainingTurns = 0;
      this.winddownLevel = 0; // 0.0 -> 1.0 (sleep convergence)
      this.silentTurns = 0;
      this.recentHistory = []; // last 5 played keys (`category:id`)
      this.lastReason = "待機中（標準リラックス）";
      this.lastSpatialHint = null;
      this.contextLinked = true;
    }

    setContextLinked(enabled) {
      this.contextLinked = Boolean(enabled);
    }

    /**
     * Ingest a user or agent utterance (strictly in-memory).
     * Returns any detected spatial adjustment and updated mood summary.
     */
    observeUtterance(role, rawText) {
      if (!rawText || typeof rawText !== "string") {
        return { matchedCategories: [], spatialHint: null, summary: this.getSummary() };
      }
      const text = rawText.normalize("NFKC").trim();
      if (!text || text.startsWith("[演出指示]")) {
        return { matchedCategories: [], spatialHint: null, summary: this.getSummary() };
      }

      // User utterances carry stronger intent than agent replies
      const roleMultiplier = role === "user" ? 1.0 : 0.65;
      const matchedCategories = [];

      // Gentle decay of previous spike so conversation can naturally shift topics
      for (const cat of CATEGORIES) {
        this.weights[cat] = Math.max(0.4, this.weights[cat] * 0.78 + 0.22);
      }

      let triggeredWinddown = false;
      for (const rule of MOOD_RULES) {
        if (rule.pattern.test(text)) {
          this.weights[rule.category] += rule.weight * roleMultiplier;
          matchedCategories.push(rule.category);
          if (rule.entersWinddown) {
            triggeredWinddown = true;
          }
        }
      }

      if (triggeredWinddown) {
        this.winddownLevel = Math.min(1.0, this.winddownLevel + (role === "user" ? 0.45 : 0.25));
      } else if (role === "user" && matchedCategories.length > 0) {
        // Explicit playful/active request temporarily eases deep winddown
        this.winddownLevel = Math.max(0, this.winddownLevel - 0.2);
      }

      if (role === "user") {
        this.silentTurns = 0;
      }

      // Detect spatial direction hint
      let spatialHint = null;
      for (const sRule of SPATIAL_RULES) {
        if (sRule.pattern.test(text)) {
          spatialHint = {
            id: sRule.id,
            mode: sRule.mode || null,
            pos: sRule.pos ? { ...sRule.pos } : null,
            deltaRadius: sRule.deltaRadius || 0,
            label: sRule.label,
          };
          this.lastSpatialHint = spatialHint;
          break;
        }
      }

      // Recompute dominant category & set short conversation focus so next silence turn feels coherent
      this.primaryCategory = this._getTopCategory();
      if (matchedCategories.length > 0) {
        this.focusCategory = matchedCategories[0];
        this.focusRemainingTurns = role === "user" ? 2 : 1;
        const meta = CATEGORY_META[this.focusCategory];
        const sourceLabel = role === "user" ? "会話リクエスト" : "会話の流れ";
        this.lastReason = `${sourceLabel} → ${meta.label}`;
      }

      return {
        matchedCategories,
        spatialHint,
        summary: this.getSummary(),
      };
    }

    /**
     * Explicit manual button click (e.g., user taps "こしこし" or "吐息・寝息")
     * also reinforces the active context so subsequent silent turns stay coherent.
     */
    observeManualCue(category) {
      if (!CATEGORIES.includes(category)) return;
      for (const cat of CATEGORIES) {
        this.weights[cat] = Math.max(0.4, this.weights[cat] * 0.7 + 0.2);
      }
      this.weights[category] += 4.5;
      this.silentTurns = 0;
      this.primaryCategory = category;
      this.focusCategory = category;
      this.focusRemainingTurns = 1;
      this.lastReason = `手動選択 → ${CATEGORY_META[category].label}`;
    }

    /**
     * Select the next ASMR category & clip/variant for a silence turn.
     *
     * @param {Object} params
     * @param {Object} params.fixedClipsByCategory - map of category -> Array<{id, title, ...}>
     * @param {Object} params.nativePools - map of category -> Array<variant>
     * @param {boolean} params.preferFixedClips - prefer fixed clips when available
     */
    selectNextTurn({ fixedClipsByCategory = {}, nativePools = {}, preferFixedClips = true } = {}) {
      this.silentTurns += 1;

      // Progressive sleep convergence after 3+ silent turns without user input
      if (this.silentTurns >= 3) {
        this.winddownLevel = Math.min(1.0, this.winddownLevel + 0.18);
      }

      const effectiveWeights = {};
      for (const cat of CATEGORIES) {
        let w = this.contextLinked ? this.weights[cat] : 1.0;

        // As winddown grows, smoothly guide choices toward quiet breath / yawn / hum
        if (this.contextLinked && this.winddownLevel > 0.15) {
          if (cat === "breath") w *= 1 + this.winddownLevel * 2.2;
          else if (cat === "yawn") w *= 1 + this.winddownLevel * 1.4;
          else if (cat === "hum") w *= 1 + this.winddownLevel * 0.6;
          else w *= Math.max(0.18, 1 - this.winddownLevel * 0.72);
        }

        // Mild anti-repeat penalty if same category played immediately before
        const lastKey = this.recentHistory[this.recentHistory.length - 1] || "";
        if (lastKey.startsWith(`${cat}:`) && this.winddownLevel < 0.75) {
          w *= 0.65;
        }

        effectiveWeights[cat] = Math.max(0.05, w);
      }

      let category;
      if (this.contextLinked && this.focusCategory && this.focusRemainingTurns > 0) {
        category = this.focusCategory;
        this.focusRemainingTurns -= 1;
        if (this.focusRemainingTurns <= 0) {
          this.focusCategory = null;
        }
      } else {
        category = this._weightedPick(effectiveWeights);
      }

      // Gentle decay of spike after playing so mood doesn't stay stuck forever
      if (this.contextLinked) {
        this.weights[category] = Math.max(0.7, this.weights[category] * 0.84 + 0.15);
        this.primaryCategory = this._getTopCategory();
      }

      // Check fixed clips first when enabled
      const fixedList = Array.isArray(fixedClipsByCategory[category]) ? fixedClipsByCategory[category] : [];
      if (preferFixedClips && fixedList.length > 0) {
        const clip = this._pickNonRepeating(fixedList, (c) => `${category}:fixed:${c.id}`);
        this._recordHistory(`${category}:fixed:${clip.id}`);
        return {
          source: "fixed_clip",
          category,
          clip,
          winddownLevel: this.winddownLevel,
          reason: this._buildSelectionReason(category, "fixed_clip"),
        };
      }

      // Fallback to native ElevenLabs texture pool
      const pool = Array.isArray(nativePools[category]) ? nativePools[category] : [];
      const variantIdx = pool.length > 0
        ? this._pickIndexNonRepeating(pool.length, (i) => `${category}:native:${i}`)
        : 0;
      this._recordHistory(`${category}:native:${variantIdx}`);

      return {
        source: "native_cue",
        category,
        variantIdx,
        winddownLevel: this.winddownLevel,
        reason: this._buildSelectionReason(category, "native_cue"),
      };
    }

    getSummary() {
      const top = this._getTopCategory();
      const meta = CATEGORY_META[top] || CATEGORY_META.breath;
      return {
        primaryCategory: top,
        label: meta.label,
        shortLabel: meta.shortLabel,
        badgeColor: meta.badgeColor,
        winddownLevel: Number(this.winddownLevel.toFixed(2)),
        silentTurns: this.silentTurns,
        contextLinked: this.contextLinked,
        reason: this.lastReason,
        weights: { ...this.weights },
      };
    }

    _buildSelectionReason(category, source) {
      const meta = CATEGORY_META[category];
      const modeTag = source === "fixed_clip" ? "固定バイノーラル" : "AI演出";
      if (!this.contextLinked) {
        return `ランダム (${modeTag}) → ${meta.label}`;
      }
      if (this.winddownLevel >= 0.65 && (category === "breath" || category === "yawn")) {
        return `寝落ち収束 (${modeTag}) → ${meta.label}`;
      }
      return `文脈連動 (${modeTag}) → ${meta.label}`;
    }

    _getTopCategory() {
      let best = "breath";
      let bestVal = -1;
      for (const cat of CATEGORIES) {
        const score =
          this.winddownLevel >= 0.7 && cat === "breath"
            ? this.weights[cat] * 1.8
            : this.weights[cat];
        if (score > bestVal) {
          bestVal = score;
          best = cat;
        }
      }
      return best;
    }

    _weightedPick(weightMap) {
      let total = 0;
      for (const cat of CATEGORIES) total += weightMap[cat] || 0;
      let r = this.rng() * total;
      for (const cat of CATEGORIES) {
        r -= weightMap[cat] || 0;
        if (r <= 0) return cat;
      }
      return "breath";
    }

    _pickNonRepeating(items, keyFn) {
      if (items.length <= 1) return items[0];
      const fresh = items.filter((item) => !this.recentHistory.includes(keyFn(item)));
      const candidates = fresh.length > 0 ? fresh : items;
      return candidates[Math.floor(this.rng() * candidates.length) % candidates.length];
    }

    _pickIndexNonRepeating(length, keyFn) {
      if (length <= 1) return 0;
      const all = Array.from({ length }, (_, i) => i);
      const fresh = all.filter((i) => !this.recentHistory.includes(keyFn(i)));
      const candidates = fresh.length > 0 ? fresh : all;
      return candidates[Math.floor(this.rng() * candidates.length) % candidates.length];
    }

    _recordHistory(key) {
      this.recentHistory.push(key);
      if (this.recentHistory.length > 10) {
        this.recentHistory.shift();
      }
    }
  }

  return {
    CATEGORIES,
    CATEGORY_META,
    ContextAsmrDirector,
    inferCategoryFromFilename,
  };
});
