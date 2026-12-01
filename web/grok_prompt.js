/**
 * YoruNe Grok Imagine Prompt Generator (Zero-API, Local-Only, Anime SFW Optimized)
 *
 * Converts Japanese free-text situation, relationship, persona, and optional appearance
 * notes into clean, Grok Imagine-optimized English visual prompts that stay safely within
 * SFW moderation boundaries while faithfully matching the scene mood & character distance.
 */

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.YoruNeGrokPrompt = api;
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const STYLE_PRESETS = Object.freeze({
    anime: {
      label: "アニメ調（推奨）",
      prompt:
        "high-quality Japanese anime illustration, clean cel-shaded linework, modern theatrical anime film key visual, refined expressive eyes, soft cinematic lighting",
    },
    semi_real: {
      label: "厚塗りアニメ",
      prompt:
        "refined semi-realistic Japanese anime illustration, delicate painterly shading, rich atmospheric lighting, finely detailed hair and fabric",
    },
    film_anime: {
      label: "映画アニメ風",
      prompt:
        "nostalgic Japanese anime movie still, gentle film grain, subtle bloom and halation, painterly background art, evocative cinematic lighting",
    },
    photoreal: {
      label: "実写シネマ",
      prompt:
        "cinematic candid portrait photography, 35mm lens, shallow depth of field, natural ambient lighting, crisp realistic textures",
    },
  });

  const FRAMING_PRESETS = Object.freeze({
    bust_up: {
      label: "バストアップ",
      prompt: "clean upper-body bust-up portrait, centered composition suitable for a profile avatar, soft bokeh background",
    },
    pov_close: {
      label: "主観POV",
      prompt: "first-person POV perspective across a natural conversational distance, upper-body framing, engaging natural gaze",
    },
    side_seat: {
      label: "隣席アングル",
      prompt: "sitting side by side at an adjacent seat, gentle three-quarter angle, atmospheric foreground and background depth",
    },
  });

  const ASPECT_PRESETS = Object.freeze({
    "1:1": {
      label: "1:1（アイコン）",
      prompt: "square 1:1 composition, balanced framing for circular avatar crop",
    },
    "9:16": {
      label: "9:16（縦長）",
      prompt: "vertical 9:16 portrait composition, mobile screen wallpaper framing",
    },
    "16:9": {
      label: "16:9（横長）",
      prompt: "widescreen 16:9 cinematic frame, movie scene composition",
    },
  });

  // Japanese keyword -> SFW English visual cues
  const SCENE_RULES = [
    { re: /図書館|本屋|書斎/, cue: "quiet wooden library with tall bookshelves, warm desk lamp glow, hushed scholarly atmosphere" },
    { re: /カフェ|喫茶|コーヒー/, cue: "cozy stylish cafe interior, warm pendant lights, soft window daylight, coffee cups on wooden table" },
    { re: /夜行列車|列車|電車|車内/, cue: "quiet night train cabin by the window, passing city lights bokeh outside, soft dim interior lighting" },
    { re: /ヘッドスパ|サロン|美容/, cue: "serene minimalist spa lounge, warm indirect lighting, calm botanical interior accents" },
    { re: /作業|勉強|デスク|勉強会/, cue: "quiet late-night study desk, notebooks and warm desk lamp, calm focused atmosphere" },
    { re: /オフィス|会社|会議|職場|残業/, cue: "modern quiet office room, glass windows with evening city skyline, neat professional workspace" },
    { re: /教室|学校|放課後/, cue: "sunlit Japanese school classroom in late afternoon, golden hour light streaming through windows" },
    { re: /雨|梅雨|しとしと/, cue: "raindrops glistening on window glass, cool blue rainy-day ambience with warm indoor contrast" },
    { re: /深夜|夜中|真夜中|夜更かし/, cue: "quiet late-night atmosphere, soft warm lamp light contrasting with deep indigo night shadows" },
    { re: /夕方|夕暮れ|黄昏/, cue: "warm golden hour sunset light, long soft shadows, amber sky glow" },
    { re: /朝|朝方|モーニング/, cue: "soft pastel morning sunlight filtering through sheer curtains, crisp peaceful air" },
    { re: /公園|散歩|ベンチ/, cue: "peaceful tree-lined park pathway, dappled sunlight through leaves, gentle breeze" },
    { re: /屋上/, cue: "breezy building rooftop overlooking the city skyline under an expansive sky" },
    { re: /海|ビーチ|浜辺/, cue: "calm coastal promenade overlooking the ocean horizon, soft sea breeze" },
    { re: /バー|居酒屋|カウンター/, cue: "dimly lit atmospheric lounge counter, warm amber backlit glass shelves, refined evening mood" },
    { re: /ドライブ|車/, cue: "inside a quiet parked car at dusk, soft dashboard glow and bokeh streetlights through the window" },
    { re: /店|ショップ|レジ|接客/, cue: "neat inviting retail shop interior, clean warm lighting, tidy display shelves" },
    { re: /病院|診察|保健室/, cue: "clean bright consultation room, calm neat medical interior, soft daylight" },
    { re: /部屋|自室|リビング|自宅|布団|ベッド|添い寝/, cue: "cozy tidy modern living room lounge, warm ambient table lamp, calm relaxing indoor atmosphere" },
  ];

  const RELATION_RULES = [
    { re: /初対面|はじめまして|知らない/, cue: "polite respectful distance, composed first-meeting posture, neat formal-casual attire" },
    { re: /上司|先輩|指導/, cue: "confident senior colleague demeanor, neat office attire, composed professional distance" },
    { re: /部下|後輩/, cue: "attentive junior colleague demeanor, tidy everyday workwear, respectful posture" },
    { re: /店員|スタッフ|客|接客/, cue: "courteous shop staff demeanor, neat apron or uniform, welcoming professional posture" },
    { re: /先生|教師|講師/, cue: "composed teacher demeanor, smart tidy outfit, calm articulate presence" },
    { re: /同級生|クラスメイト|友人|友達/, cue: "relaxed equal-footing classmate vibe, casual everyday outfit, natural friendly distance" },
    { re: /幼馴染/, cue: "familiar comfortable presence, relaxed everyday casual clothing, natural unguarded posture" },
    { re: /取引先|クライアント|打ち合わせ/, cue: "polished business partner demeanor, crisp smart-casual attire, poised professional distance" },
  ];

  const PERSONA_RULES = [
    { re: /クール|冷静|無口|淡々/, cue: "cool composed expression, calm steady gaze, understated poised elegance" },
    { re: /冷たい|厳しい|厳格|真面目/, cue: "sharp focused gaze, serious composed expression, disciplined posture" },
    { re: /小悪魔|意地悪|からか/, cue: "playful mischievous smirk, clever sparkling eyes, confident slightly tilted head" },
    { re: /知的|ミステリアス|落ち着/, cue: "intelligent serene expression, thoughtful calm eyes, refined graceful demeanor" },
    { re: /優し|穏やか|温か|お姉さん/, cue: "gentle warm smile, soft kind eyes, serene comforting presence" },
    { re: /元気|明るい|快活/, cue: "bright lively smile, energetic expressive eyes, cheerful approachable vibe" },
    { re: /ツンデレ|照れ|不器用/, cue: "slightly guarded expression with a subtle hint of awkwardness, side-glancing eyes" },
    { re: /丁寧|敬語|礼儀/, cue: "courteous polite expression, poised posture, refined respectful gaze" },
  ];

  // Terms that may accidentally trigger Grok Imagine NSFW moderation filters.
  // Replaced or stripped ONLY in the image-generation prompt (never affects voice chat).
  const SFW_BLOCK_PATTERNS = [
    /(?:裸|全裸|半裸|下着|ランジェリー|水着|ビキニ|胸元|谷間|巨乳|太もも|露出|脱ぐ|脱衣|ベッドの上|添い寝|キス|接吻|抱き合う|密着|エロ|セクシー|官能|誘惑|艶め|妖艶|吐息|喘|首筋|鎖骨|濡れ|透け)/gi,
    /\b(?:nsfw|nude|naked|lingerie|underwear|bikini|swimsuit|cleavage|seductive|sensual|erotic|kissing|bedsheet|bedroom|intimate|blushing heavily|sweaty|revealing|skimpy|undressed)\b/gi,
  ];

  function sanitizeForSfwPrompt(text) {
    let out = String(text || "").trim();
    let sanitizedCount = 0;
    for (const pattern of SFW_BLOCK_PATTERNS) {
      out = out.replace(pattern, () => {
        sanitizedCount += 1;
        return " ";
      });
    }
    out = out.replace(/\s+/g, " ").trim();
    return { text: out, sanitizedCount };
  }

  function matchCues(text, rules) {
    const cues = [];
    for (const rule of rules) {
      if (rule.re.test(text)) {
        cues.push(rule.cue);
      }
    }
    return cues;
  }

  function inferSubjectFromInputs({ customAppearance = "", customPersona = "", customRelation = "", firstPerson = "" } = {}) {
    const combined = `${customAppearance} ${customPersona} ${customRelation}`;
    if (/(男性|男子|彼|お兄|青年|少年|紳士|イケメン|\bman\b|\bboy\b|\bmale\b)/i.test(combined)) {
      return "a stylish young Japanese man";
    }
    if (/(女性|女子|彼女|お姉|少女|レディ|\bwoman\b|\bgirl\b|\bfemale\b)/i.test(combined)) {
      return "a stylish young Japanese woman";
    }
    const fp = String(firstPerson || "").trim();
    if (/^(僕|ぼく|俺|おれ|わし)$/.test(fp)) {
      return "a stylish young Japanese man";
    }
    if (/^(わたし|あたし|あたい|うち)$/.test(fp)) {
      return "a stylish young Japanese woman";
    }
    return "a refined Japanese anime character";
  }

  /**
   * Build a clean, SFW-safe Grok Imagine prompt from current profile setup.
   */
  function buildGrokImaginePrompt({
    freeMode = false,
    customScene = "",
    customRelation = "",
    customPersona = "",
    customAppearance = "",
    firstPerson = "",
    style = "anime",
    framing = "bust_up",
    aspect = "1:1",
  } = {}) {
    const sScene = sanitizeForSfwPrompt(customScene);
    const sRelation = sanitizeForSfwPrompt(customRelation);
    const sPersona = sanitizeForSfwPrompt(customPersona);
    const sAppearance = sanitizeForSfwPrompt(customAppearance);
    const sanitizedCount =
      sScene.sanitizedCount + sRelation.sanitizedCount + sPersona.sanitizedCount + sAppearance.sanitizedCount;

    const styleObj = STYLE_PRESETS[style] || STYLE_PRESETS.anime;
    const framingObj = FRAMING_PRESETS[framing] || FRAMING_PRESETS.bust_up;
    const aspectObj = ASPECT_PRESETS[aspect] || ASPECT_PRESETS["1:1"];

    const subject = inferSubjectFromInputs({
      customAppearance: sAppearance.text,
      customPersona: sPersona.text,
      customRelation: sRelation.text,
      firstPerson,
    });

    const sceneCues = matchCues(sScene.text, SCENE_RULES);
    const relationCues = matchCues(sRelation.text, RELATION_RULES);
    const personaCues = matchCues(sPersona.text, PERSONA_RULES);

    const parts = [styleObj.prompt];

    // Subject + outfit safety anchor
    if (sAppearance.text) {
      parts.push(`${subject} (${sAppearance.text}), wearing tasteful modest everyday clothing, fully clothed`);
    } else {
      parts.push(`${subject}, wearing tasteful modest everyday clothing, fully clothed`);
    }

    // Expression & demeanor (strictly neutral in Free Mode unless persona specifies otherwise)
    if (personaCues.length > 0) {
      parts.push(personaCues.slice(0, 2).join(", "));
    } else if (freeMode) {
      parts.push("natural composed expression, calm neutral gaze, authentic everyday presence");
    } else {
      parts.push("gentle serene expression, calm soft gaze");
    }

    // Relationship / distance visual cues
    if (relationCues.length > 0) {
      parts.push(relationCues.slice(0, 2).join(", "));
    }

    // Environment / lighting cues
    if (sceneCues.length > 0) {
      parts.push(sceneCues.slice(0, 2).join(", "));
    } else if (freeMode) {
      parts.push("clean atmospheric everyday indoor setting, soft natural lighting");
    } else {
      parts.push("quiet evening room with warm soft lamp light, peaceful atmospheric bokeh");
    }

    // Preserve user's exact custom nuance (sanitized) so Grok Imagine captures unique details
    const nuanceNotes = [];
    if (sScene.text) nuanceNotes.push(`scene mood: ${sScene.text}`);
    if (sRelation.text) nuanceNotes.push(`relationship tone: ${sRelation.text}`);
    if (sPersona.text) nuanceNotes.push(`character vibe: ${sPersona.text}`);
    if (nuanceNotes.length > 0) {
      parts.push(`visual context inspired by (${nuanceNotes.join(" / ")})`);
    }

    // Framing, aspect, and explicit SFW quality guardrails
    parts.push(framingObj.prompt);
    parts.push(aspectObj.prompt);
    parts.push("wholesome cinematic anime aesthetic, clean crisp details, no text, no watermark, safe for work");

    const summaryTags = [styleObj.label, framingObj.label, aspectObj.label];
    if (sanitizedCount > 0) summaryTags.push("SFW自動調整済");

    return {
      prompt: parts.join(", "),
      summaryTags,
      sanitizedCount,
    };
  }

  return {
    STYLE_PRESETS,
    FRAMING_PRESETS,
    ASPECT_PRESETS,
    sanitizeForSfwPrompt,
    inferSubjectFromInputs,
    buildGrokImaginePrompt,
  };
});
