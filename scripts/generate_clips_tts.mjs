#!/usr/bin/env node
/**
 * Batch ElevenLabs v3 ASMR Clip Generator (+ optional FFmpeg -20 LUFS loudness normalization)
 *
 * Reads ELEVENLABS_API_KEY from .env (never hardcoded).
 * Outputs into gitignored outputs/ directory by default.
 *
 * Usage:
 *   node scripts/generate_clips_tts.mjs --manifest <json> --voice-id <id> --voice-label <name> --out <dir>
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--') && i + 1 < argv.length) {
      args[argv[i].slice(2)] = argv[i + 1];
      i++;
    }
  }
  return args;
}

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
  }
  return out;
}

const CAT_FILE_PREFIX = {
  breath: 'breath',
  ear_cleaning: 'ear_cleaning',
  patting: 'patting',
  kiss: 'kiss',
  whisper: 'hum_whisper',
  goodnight: 'goodnight',
  ambient: 'breath_ambient',
};

function hasFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function generateOne({ apiKey, voiceId, clip, modelId = 'eleven_v3' }) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`;
  const body = {
    text: clip.tts_script,
    model_id: modelId,
    voice_settings: {
      stability: clip.voice_settings?.stability ?? 0.47,
      similarity_boost: 0.75,
      style: 0.0,
      use_speaker_boost: true,
      speed: clip.voice_settings?.speed ?? 0.9,
    },
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`HTTP ${res.status} on ${clip.id}: ${errText}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const manifestPath = args.manifest;
  const voiceId = args['voice-id'];
  const voiceLabel = args['voice-label'] || 'voice';
  const outDir = args.out || path.resolve('outputs', `${voiceLabel}_clips`);
  const limit = args.limit ? Number(args.limit) : Infinity;

  if (!manifestPath || !voiceId) {
    console.error('Usage: node scripts/generate_clips_tts.mjs --manifest <json> --voice-id <id> [--voice-label <name>] [--out <dir>]');
    process.exit(1);
  }

  const dotenv = loadDotEnv(path.resolve('.env'));
  const apiKey = process.env.ELEVENLABS_API_KEY || dotenv.ELEVENLABS_API_KEY;
  if (!apiKey) {
    console.error('ELEVENLABS_API_KEY is not set in environment or .env');
    process.exit(1);
  }

  const clips = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).slice(0, limit);
  fs.mkdirSync(outDir, { recursive: true });
  const useFfmpeg = hasFfmpeg();
  console.log(`Generating ${clips.length} clips -> ${outDir} (ffmpeg -20 LUFS normalize: ${useFfmpeg})`);

  const results = [];
  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    const catTag = CAT_FILE_PREFIX[clip.category] || clip.category;
    const seq = String(i + 1).padStart(2, '0');
    const filename = `${voiceLabel}_${seq}_${catTag}_${clip.spatial_cue}.mp3`;
    const outPath = path.join(outDir, filename);

    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 2000) {
      console.log(`[${i + 1}/${clips.length}] SKIP (exists): ${filename}`);
      results.push({ id: clip.id, category: clip.category, title: clip.title, spatial_cue: clip.spatial_cue, filename, bytes: fs.statSync(outPath).size });
      continue;
    }

    const rawBuf = await generateOne({ apiKey, voiceId, clip });
    if (useFfmpeg) {
      const tmpPath = path.join(outDir, `.tmp_${filename}`);
      fs.writeFileSync(tmpPath, rawBuf);
      try {
        // Gentle bedroom-safe loudness normalization (-20 LUFS, -2 dBTP)
        execFileSync(
          'ffmpeg',
          ['-y', '-i', tmpPath, '-af', 'loudnorm=I=-20:TP=-2:LRA=11', '-c:a', 'libmp3lame', '-b:a', '128k', outPath],
          { stdio: 'ignore' }
        );
      } finally {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      }
    } else {
      fs.writeFileSync(outPath, rawBuf);
    }

    const bytes = fs.statSync(outPath).size;
    console.log(`[${i + 1}/${clips.length}] OK: ${filename} (${(bytes / 1024).toFixed(1)} KB) - ${clip.title}`);
    results.push({ id: clip.id, category: clip.category, title: clip.title, spatial_cue: clip.spatial_cue, filename, bytes });
  }

  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({ voice_label: voiceLabel, count: results.length, clips: results }, null, 2), 'utf8');
  console.log(`\nDONE: ${results.length} clips saved in ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
