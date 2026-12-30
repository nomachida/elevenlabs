import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const LF = require('../web/reader/local_files.js');

test('isSupportedAudioFile accepts audio MIME types and extension fallback (iOS Files quirk)', () => {
  assert.equal(LF.isSupportedAudioFile({ name: 'chapter1.mp3', type: 'audio/mpeg', size: 12000 }), true);
  // iOS Files / iCloud Drive sometimes passes empty or octet-stream MIME type
  assert.equal(LF.isSupportedAudioFile({ name: 'whisper.m4a', type: '', size: 45000 }), true);
  assert.equal(LF.isSupportedAudioFile({ name: 'track.WAV', type: 'application/octet-stream', size: 8000 }), true);
  assert.equal(LF.isSupportedAudioFile({ name: 'empty.mp3', type: 'audio/mpeg', size: 0 }), false);
  assert.equal(LF.isSupportedAudioFile({ name: 'notes.txt', type: 'text/plain', size: 512 }), false);
});

test('sortFilesNaturally orders numbered chapter files naturally', () => {
  const files = [
    { name: 'chapter10.mp3' },
    { name: 'chapter2.mp3' },
    { name: 'chapter1.mp3' },
    { name: 'chapter20.mp3' },
  ];
  const sorted = LF.sortFilesNaturally(files);
  assert.deepEqual(
    sorted.map((f) => f.name),
    ['chapter1.mp3', 'chapter2.mp3', 'chapter10.mp3', 'chapter20.mp3']
  );
});

test('createLocalTrackMeta strips extension, infers format, and marks local source', () => {
  const meta = LF.createLocalTrackMeta(
    { name: '第1話_夜の読書.m4a', type: '', size: 2_621_440 },
    { nowMs: 1_700_000_000_000, randSuffix: 'abcde' }
  );

  assert.equal(meta.history_item_id, 'local_file_1700000000000_abcde');
  assert.equal(meta.source, 'local');
  assert.equal(meta.text, '第1話_夜の読書');
  assert.equal(meta.format_label, 'M4A');
  assert.equal(meta.voice_name, 'ローカル · M4A');
  assert.equal(meta.bytes, 2_621_440);
  assert.equal(LF.isLocalTrack(meta), true);
  assert.equal(LF.isLocalTrack(meta.history_item_id), true);
  assert.equal(LF.isLocalTrack({ history_item_id: 'hist_12345', text: 'hello' }), false);
});

test('formatBytes formats KB and MB cleanly', () => {
  assert.equal(LF.formatBytes(0), '0 KB');
  assert.equal(LF.formatBytes(512), '1 KB');
  assert.equal(LF.formatBytes(256 * 1024), '256 KB');
  assert.equal(LF.formatBytes(3.5 * 1024 * 1024), '3.5 MB');
});

test('normalizeStoredLocalTracks filters invalid entries and preserves metadata', () => {
  const normalized = LF.normalizeStoredLocalTracks([
    null,
    {},
    { history_item_id: 'local_file_1', file_name: 'sleep.mp3', bytes: 102400 },
  ]);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].source, 'local');
  assert.equal(normalized[0].text, 'sleep');
  assert.equal(normalized[0].format_label, 'MP3');
  assert.equal(normalized[0].voice_name, 'ローカル · MP3');
});
