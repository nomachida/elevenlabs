import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const {
  ContextAsmrDirector,
  inferCategoryFromFilename,
} = require('../web/asmr_director.js');

test('conversation mentioning ear cleaning and left ear shifts mood to koshi and spatial target to left', () => {
  const director = new ContextAsmrDirector({ rng: () => 0.1 });
  const res = director.observeUtterance('user', '左耳でゆっくり耳かきしてほしいな');

  assert.ok(res.matchedCategories.includes('koshi'));
  assert.equal(res.summary.primaryCategory, 'koshi');
  assert.equal(res.spatialHint.mode, 'left');
  assert.ok(res.spatialHint.pos.x < 0);

  const fixedClips = {
    koshi: [{ id: 'k1', title: '竹耳かき01' }, { id: 'k2', title: '梵天02' }],
    breath: [{ id: 'b1', title: '寝息01' }],
  };
  const turn = director.selectNextTurn({
    fixedClipsByCategory: fixedClips,
    nativePools: { koshi: [0, 1], breath: [0] },
    preferFixedClips: true,
  });

  assert.equal(turn.source, 'fixed_clip');
  assert.equal(turn.category, 'koshi');
});

test('tired / comfort conversation prioritizes sasu (patting/comfort) and falls back to native cue when no fixed clip', () => {
  const director = new ContextAsmrDirector({ rng: () => 0.2 });
  const res = director.observeUtterance('user', '今日は残業ですごく疲れた…よしよしして');

  assert.ok(res.matchedCategories.includes('sasu'));
  assert.equal(res.summary.primaryCategory, 'sasu');

  const turn = director.selectNextTurn({
    fixedClipsByCategory: {},
    nativePools: { sasu: [{}, {}, {}], breath: [{}] },
    preferFixedClips: true,
  });

  assert.equal(turn.source, 'native_cue');
  assert.equal(turn.category, 'sasu');
});

test('sleepy / goodnight conversation increases winddown and converges to breath/yawn', () => {
  const director = new ContextAsmrDirector({ rng: () => 0.1 });
  director.observeUtterance('user', 'もう眠いよ…おやすみ');
  director.observeUtterance('agent', 'おやすみ、目を閉じてゆっくり深呼吸してね');

  assert.ok(director.getSummary().winddownLevel >= 0.6);

  // Advance several silent turns
  const picked = [];
  for (let i = 0; i < 4; i += 1) {
    const turn = director.selectNextTurn({
      fixedClipsByCategory: { breath: [{ id: 'b1', title: '寝息' }] },
      nativePools: { breath: [0], yawn: [0], koshi: [0] },
      preferFixedClips: true,
    });
    picked.push(turn.category);
  }
  assert.ok(picked.includes('breath'));
});

test('filename classifier maps Japanese and English ASMR filenames accurately', () => {
  assert.equal(inferCategoryFromFilename('shizuku_ear_cleaning_01.mp3'), 'koshi');
  assert.equal(inferCategoryFromFilename('耳かき_梵天.wav'), 'koshi');
  assert.equal(inferCategoryFromFilename('yoshiyoshi_nade_02.mp3'), 'sasu');
  assert.equal(inferCategoryFromFilename('kiss_whisper_01.mp3'), 'kiss');
  assert.equal(inferCategoryFromFilename('lullaby_hum_03.mp3'), 'hum');
  assert.equal(inferCategoryFromFilename('oyasumi_yawn.mp3'), 'yawn');
  assert.equal(inferCategoryFromFilename('unknown_file.mp3'), 'breath');
});
