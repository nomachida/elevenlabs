import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const Rec = require('../web/clip_recorder.js');

test('encodePcm16ToWavBuffer writes a valid 44-byte RIFF/WAVE PCM16 header and payload', () => {
  const c1 = new Int16Array([0, 1000, -1000, 32767]);
  const c2 = new Int16Array([-32768, 500]);
  const wavBuf = Rec.encodePcm16ToWavBuffer([c1, c2], 16000);
  const view = new DataView(wavBuf);

  assert.equal(wavBuf.byteLength, 44 + 6 * 2);
  const ascii = (start, len) =>
    String.fromCharCode(...new Uint8Array(wavBuf, start, len));
  assert.equal(ascii(0, 4), 'RIFF');
  assert.equal(ascii(8, 4), 'WAVE');
  assert.equal(ascii(12, 4), 'fmt ');
  assert.equal(ascii(36, 4), 'data');
  assert.equal(view.getUint16(20, true), 1); // PCM
  assert.equal(view.getUint16(22, true), 1); // Mono
  assert.equal(view.getUint32(24, true), 16000);
  assert.equal(view.getUint32(40, true), 12);
  assert.equal(view.getInt16(44 + 6, true), 32767);
  assert.equal(view.getInt16(44 + 8, true), -32768);
});

test('buildYoruNePresetBundle maps prototype categories to YoruNe DB enum and generates valid R2/SQL bundle', () => {
  const bundle = Rec.buildYoruNePresetBundle(
    [
      {
        category: 'koshi',
        text: '[whispers] こしこし……ゆっくりかくね',
        voicePreset: 'rika_v1',
        tonePreset: 'whisper_sleep',
        durationMs: 4820,
        sampleRate: 16000,
      },
      {
        category: 'sasu',
        text: 'よしよし、今日も頑張ったね',
        voicePreset: 'akari_v2',
        tonePreset: 'sweet_pamper',
        durationMs: 3200,
        sampleRate: 16000,
      },
    ],
    { tenantSlug: 'yorune', characterSlug: 'shizuku' }
  );

  assert.equal(bundle.count, 2);
  assert.equal(bundle.clips[0].yorune_category, 'ear_cleaning');
  assert.equal(bundle.clips[0].filename, 'rika_v1_ear_cleaning_001.wav');
  assert.equal(bundle.clips[0].r2_key, 'clips/yorune/shizuku/rika_v1_ear_cleaning_001.wav');
  assert.equal(bundle.clips[0].title, 'こしこし……ゆっくりかくね');
  assert.equal(bundle.clips[1].yorune_category, 'patting');
  assert.ok(bundle.supabase_sql.includes("insert into public.asmr_clips"));
  assert.ok(bundle.supabase_sql.includes("'ear_cleaning'"));
  assert.ok(bundle.supabase_sql.includes("'patting'"));
});
