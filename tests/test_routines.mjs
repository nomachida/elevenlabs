import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const R = require('../web/routines.js');

function createMemoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

test('saved_clips step always runs at 0 credits without requiring ElevenLabs WS', () => {
  const step = R.sanitizeStep({
    mode: 'saved_clips',
    move: 'left',
    minutes: 5,
    clipIds: ['take-1', 'take-2'],
  });
  assert.equal(step.mode, 'saved_clips');
  assert.deepEqual(step.clipIds, ['take-1', 'take-2']);
  assert.equal(R.stepRequiresAi(step, {}), false);
});

test('hybrid routine distinguishes AI talk step from 0-credit saved/category steps', () => {
  const talkThenSleep = R.PRESET_ROUTINES.find((r) => r.id === 'preset_talk_then_sleep');
  assert.equal(R.getTotalMinutes(talkThenSleep), 23);

  const counts = { koshi: 2, breath: 5 };
  assert.equal(R.stepRequiresAi(talkThenSleep.steps[0], counts), true);
  assert.equal(R.stepRequiresAi(talkThenSleep.steps[1], counts), false);
  assert.equal(R.stepRequiresAi(talkThenSleep.steps[2], counts), false);
  assert.equal(R.routineUsesAnyAi(talkThenSleep, counts), true);

  const zeroCreditPreset = R.PRESET_ROUTINES.find((r) => r.id === 'preset_zero_credit_relax');
  assert.equal(R.routineUsesAnyAi(zeroCreditPreset, { sasu: 2, koshi: 2, breath: 4 }), false);
});

test('resolveRoutineProgress advances through steps and finishes cleanly', () => {
  const routine = R.sanitizeRoutine({
    name: 'テスト',
    steps: [
      { mode: 'ai_talk', move: 'left', minutes: 1 },
      { mode: 'saved_clips', move: 'right', minutes: 3, clipIds: ['c1'] },
    ],
  });
  const p0 = R.resolveRoutineProgress(routine, 30);
  assert.equal(p0.finished, false);
  assert.equal(p0.stepIndex, 0);
  assert.equal(p0.step.mode, 'ai_talk');

  const p1 = R.resolveRoutineProgress(routine, 65);
  assert.equal(p1.finished, false);
  assert.equal(p1.stepIndex, 1);
  assert.equal(p1.step.mode, 'saved_clips');

  const pEnd = R.resolveRoutineProgress(routine, 240);
  assert.equal(pEnd.finished, true);
});

test('custom routines save, persist clipIds, clamp to 4 steps, and delete cleanly', () => {
  const storage = createMemoryStorage();
  const saved = R.saveCustomRoutine(
    {
      name: 'しずく神テイク順再生',
      steps: [
        { mode: 'saved_clips', move: 'left', minutes: 3, clipIds: ['clip-a', 'clip-b'] },
        { mode: 'saved_clips', move: 'right', minutes: 5, clipIds: ['clip-c'] },
        { mode: 'category_auto', category: 'breath', move: 'drift', minutes: 10 },
        { mode: 'ai_talk', move: 'behind', minutes: 3 },
        { mode: 'category_auto', category: 'yawn', move: 'drift', minutes: 5 },
      ],
    },
    storage
  );

  assert.equal(saved.steps.length, 4);
  assert.deepEqual(saved.steps[0].clipIds, ['clip-a', 'clip-b']);
  assert.equal(R.loadCustomRoutines(storage).length, 1);

  R.deleteCustomRoutine(saved.id, storage);
  assert.equal(R.loadCustomRoutines(storage).length, 0);
});
