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

test('buildSavedClipsZipBundle packs multiple WAV clips + manifest.json into a valid PKZIP archive', () => {
  const wav1 = Rec.encodePcm16ToWavBuffer(new Int16Array([0, 1200, -1200, 400]), 16000);
  const wav2 = Rec.encodePcm16ToWavBuffer(new Int16Array([50, -50, 200, -200]), 16000);

  const packed = Rec.buildSavedClipsZipBundle(
    [
      {
        category: 'breath',
        text: 'すぅ……ふぅ……',
        voicePreset: 'account:QQ2k2RIlSmRpKF0iJrH2',
        voiceName: 'akari_v3',
        tonePreset: 'whisper_sleep',
        durationMs: 1200,
        sampleRate: 16000,
        wavBuffer: wav1,
      },
      {
        category: 'koshi',
        text: 'こしこし……',
        voicePreset: 'rika_v1',
        tonePreset: 'sweet_pamper',
        durationMs: 900,
        sampleRate: 16000,
        wavBuffer: wav2,
      },
    ],
    { characterSlug: 'shizuku', now: new Date(2026, 10, 29, 20, 45, 0) }
  );

  assert.equal(packed.count, 2);
  assert.equal(packed.filename, 'yorune_clips_20261129_2045.zip');
  const bytes = new Uint8Array(packed.zipBuffer);
  const view = new DataView(packed.zipBuffer);
  // PKZIP local file header signature (PK\x03\x04)
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // EOCD signature at end - 22 (PK\x05\x06)
  assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50);
  // Total entries = 2 WAVs + 1 manifest.json = 3
  assert.equal(view.getUint16(bytes.length - 12, true), 3);
  // Contains filenames inside archive
  const asText = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  assert.ok(asText.includes('akari_v3_breath_001.wav'));
  assert.ok(asText.includes('rika_v1_ear_cleaning_002.wav'));
  assert.ok(asText.includes('manifest.json'));
});
