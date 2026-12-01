import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const GrokPrompt = require('../web/grok_prompt.js');

test('buildGrokImaginePrompt defaults to anime SFW style and translates Japanese scene/relation/persona', () => {
  const res = GrokPrompt.buildGrokImaginePrompt({
    freeMode: true,
    customScene: '静かな図書館の隣席',
    customRelation: '初対面で丁寧な敬語',
    customPersona: '知的で落ち着いた雰囲気',
    customAppearance: '黒髪ロング、メガネ、白シャツ',
    firstPerson: 'わたし',
  });

  assert.ok(res.prompt.includes('Japanese anime illustration'));
  assert.ok(res.prompt.includes('quiet wooden library'));
  assert.ok(res.prompt.includes('polite respectful distance'));
  assert.ok(res.prompt.includes('intelligent serene expression'));
  assert.ok(res.prompt.includes('young Japanese woman'));
  assert.ok(res.prompt.includes('fully clothed'));
  assert.ok(res.prompt.includes('safe for work'));
  assert.equal(res.sanitizedCount, 0);
});

test('buildGrokImaginePrompt keeps Free Mode expression neutral when persona is empty', () => {
  const res = GrokPrompt.buildGrokImaginePrompt({
    freeMode: true,
    customScene: '午後のカフェで打ち合わせ',
    firstPerson: '僕',
  });

  assert.ok(res.prompt.includes('young Japanese man'));
  assert.ok(res.prompt.includes('natural composed expression'));
  assert.ok(!res.prompt.includes('blushing'));
});

test('buildGrokImaginePrompt sanitizes NSFW/suggestive trigger words to pass Grok Imagine moderation', () => {
  const res = GrokPrompt.buildGrokImaginePrompt({
    freeMode: true,
    customScene: '深夜のベッドの上で添い寝して密着',
    customPersona: 'セクシーで誘惑的な下着姿',
    customAppearance: 'bikini nsfw',
  });

  assert.ok(res.sanitizedCount >= 4);
  assert.ok(!/下着|セクシー|誘惑|密着|添い寝|bikini|nsfw/i.test(res.prompt));
  assert.ok(res.prompt.includes('fully clothed'));
  assert.ok(res.prompt.includes('safe for work'));
  assert.ok(res.summaryTags.includes('SFW自動調整済'));
});
