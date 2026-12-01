import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const Variety = require('../web/reply_variety.js');

test('extractRecentOpenersAndCliches captures recent openings and repeated Japanese clichés', () => {
  const res = Variety.extractRecentOpenersAndCliches([
    '[whispers] すぅ……大丈夫だよ、肩の力抜いてね。',
    '[softly] ん……おつかれさま。大丈夫、ゆっくり休もう。',
    '[exhales] ふぅ……そのまま目を閉じて、肩の力抜いていいよ。',
  ]);

  assert.ok(res.bannedOpeners.length >= 2, 'should extract recent openers');
  assert.ok(res.bannedWords.includes('大丈夫'), 'should detect repeated cliché 大丈夫');
  assert.ok(res.bannedWords.includes('肩の力'), 'should detect repeated cliché 肩の力');
});

test('ReplyVarietyDirector rotates non-repeating angles, resolves random scene, and embeds ear & ban guidance', () => {
  let seed = 1;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const dir = new Variety.ReplyVarietyDirector(rng);
  const resolved = dir.setScene('random');
  assert.ok(Variety.CONCRETE_SCENE_KEYS.includes(resolved), `random scene resolved cleanly: ${resolved}`);

  const d1 = dir.buildTurnDirective({
    varietyLevel: 'high',
    sceneKey: 'rainy_2am',
    earLabel: '左耳のすぐそば',
    isZeroDistance: true,
    recentReplies: ['[whispers] 大丈夫、肩の力抜いてゆっくりしてね'],
  });
  const d2 = dir.buildTurnDirective({
    varietyLevel: 'high',
    sceneKey: 'rainy_2am',
    earLabel: '右耳のすぐそば',
    isZeroDistance: false,
    recentReplies: ['[whispers] 大丈夫、肩の力抜いてゆっくりしてね'],
  });

  assert.ok(d1.includes('雨の深夜2時'));
  assert.ok(d1.includes('ゼロ距離・超密着ささやき中'));
  assert.ok(d1.includes('大丈夫'));
  assert.notEqual(dir.recentAngleIds[0], dir.recentAngleIds[1], 'consecutive turns should not repeat same angle');
  assert.equal(dir.buildTurnDirective({ varietyLevel: 'off' }), '');
});

test('pickSmartClip avoids recently played clips and computeSubtlePlaybackRate stays within natural bounds', () => {
  const clips = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  const picked = Variety.pickSmartClip(clips, ['a', 'b', 'c'], 3);
  assert.equal(picked.id, 'd', 'should avoid last 3 recently played clips');

  for (let i = 0; i < 20; i++) {
    const rate = Variety.computeSubtlePlaybackRate(true, 0.022);
    assert.ok(rate >= 0.978 && rate <= 1.022, `rate out of safe range: ${rate}`);
  }
  assert.equal(Variety.computeSubtlePlaybackRate(false), 1.0);
});

test('buildCallStartOverride and buildTurnDirective prioritize custom free-text scene & persona over default bedtime presets', () => {
  const empty = Variety.buildCallStartOverride({ customScene: '   ', customPersona: '' });
  assert.equal(empty.active, false);

  const over = Variety.buildCallStartOverride({
    customScene: '静かな図書館の隣席で内緒話',
    customPersona: '少し意地悪な小悪魔系',
  });
  assert.equal(over.active, true);
  assert.ok(over.systemPrompt.includes('耳元1〜5cm'));
  assert.ok(over.systemPrompt.includes('静かな図書館の隣席で内緒話'));
  assert.ok(over.systemPrompt.includes('少し意地悪な小悪魔系'));
  assert.ok(!over.firstMessage.includes('布団'), 'custom scene first_message must not hardcode bedtime futon');

  const dir = new Variety.ReplyVarietyDirector();
  const turn = dir.buildTurnDirective({
    varietyLevel: 'off',
    sceneKey: 'cozy_blanket',
    customScene: '静かな図書館の隣席で内緒話',
    customPersona: '少し意地悪な小悪魔系',
    earLabel: '左耳のすぐそば',
  });
  assert.ok(turn.includes('静かな図書館の隣席で内緒話'));
  assert.ok(turn.includes('少し意地悪な小悪魔系'));
  assert.ok(!turn.includes('毛布の中で添い寝'), 'customScene should override scenePreset');
});

test('Free Mode strips co-sleeping/affection defaults completely, enforces relation/naming, and uses silent firstMessage', () => {
  const over = Variety.buildCallStartOverride({
    freeMode: true,
    customScene: '昼下がりのカフェで打ち合わせ',
    customRelation: '初対面の取引先担当者',
    customPersona: '落ち着いたビジネス口調',
    userCallName: 'たろうさん',
    firstPerson: '僕',
    baseToneDirective: '布団で寝落ち',
  });
  assert.equal(over.active, true);
  assert.ok(over.systemPrompt.includes('自由モード'));
  assert.ok(over.systemPrompt.includes('好意・恋愛感情・甘やかし・従順さ'));
  assert.ok(over.systemPrompt.includes('昼下がりのカフェで打ち合わせ'));
  assert.ok(over.systemPrompt.includes('初対面の取引先担当者'));
  assert.ok(over.systemPrompt.includes('たろうさん'));
  assert.ok(over.systemPrompt.includes('僕'));
  assert.ok(!over.systemPrompt.includes('布団で寝落ち'), 'Free Mode must omit baseToneDirective');
  assert.equal(over.firstMessage, '', 'Free Mode firstMessage must be empty to wait silently for user');

  const dir = new Variety.ReplyVarietyDirector();
  const turn = dir.buildTurnDirective({
    varietyLevel: 'high',
    freeMode: true,
    sceneKey: 'cozy_blanket',
    customScene: '',
    customRelation: '初対面の取引先担当者',
    userCallName: 'たろうさん',
    firstPerson: '僕',
    recentReplies: [],
  });
  assert.ok(turn.includes('自由モード有効'));
  assert.ok(turn.includes('初対面の取引先担当者'));
  assert.ok(turn.includes('たろうさん'));
  assert.ok(turn.includes('僕'));
  assert.ok(!turn.includes('毛布の中で添い寝'), 'Free Mode must ignore bedtime scenePreset');
});

test('groupSavedClipsByVoice and filterClipsByVoiceKey partition saved clips cleanly per voice profile', () => {
  const buf = new ArrayBuffer(8);
  const takes = [
    { id: 't1', saved: true, wavBuffer: buf, voicePreset: 'account:v1', voiceName: 'akari_v3' },
    { id: 't2', saved: true, wavBuffer: buf, voicePreset: 'account:v1', voiceName: 'akari_v3' },
    { id: 't3', saved: true, wavBuffer: buf, voicePreset: 'rika_v1', voiceName: 'rika_v1' },
    { id: 't4', saved: false, wavBuffer: buf, voicePreset: 'rika_v1', voiceName: 'rika_v1' },
  ];

  const groups = Variety.groupSavedClipsByVoice(takes);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].key, 'account:v1');
  assert.equal(groups[0].label, 'akari_v3');
  assert.equal(groups[0].count, 2);
  assert.equal(groups[1].key, 'rika_v1');
  assert.equal(groups[1].count, 1);

  assert.equal(Variety.filterClipsByVoiceKey(takes, '__all__').length, 3);
  assert.equal(Variety.filterClipsByVoiceKey(takes, 'account:v1').length, 2);
  assert.equal(Variety.filterClipsByVoiceKey(takes, 'rika_v1').length, 1);
  assert.equal(Variety.filterClipsByVoiceKey(takes, 'unknown').length, 0);
});

test('ShuffleDeck plays every item once per lap without repeats and avoids back-to-back seam repeats', () => {
  const items = [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }, { id: 'c4' }, { id: 'c5' }];
  const deck = new Variety.ShuffleDeck();
  let prevId = null;

  for (let lap = 1; lap <= 5; lap++) {
    const seen = new Set();
    for (let i = 1; i <= items.length; i++) {
      const draw = deck.next(items);
      assert.equal(draw.lap, lap);
      assert.equal(draw.index, i);
      assert.equal(draw.total, items.length);
      assert.notEqual(draw.item.id, prevId, `back-to-back repeat detected at lap ${lap} step ${i}`);
      assert.ok(!seen.has(draw.item.id), `duplicate within lap ${lap}: ${draw.item.id}`);
      seen.add(draw.item.id);
      prevId = draw.item.id;
    }
    assert.equal(seen.size, items.length);
  }
});
