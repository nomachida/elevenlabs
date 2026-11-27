#!/usr/bin/env node
/**
 * Helper to generate a Web Crypto-compatible PBKDF2-SHA256 + AES-256-GCM blob
 * for web/app.js ENCRYPTED_CONFIG without storing plaintext IDs in git.
 *
 * Usage:
 *   node scripts/encrypt_config.mjs <passcode> <agent_id> [name=voice_id ...]
 * Example:
 *   node scripts/encrypt_config.mjs 003300 agent_xxx toru_v3=AAA akari_v2=BBB natori_v1=CCC hochi_1=DDD
 */
import crypto from "node:crypto";

const [passcode, agent_id, ...voiceArgs] = process.argv.slice(2);
if (!passcode || !agent_id) {
  console.error("Usage: node scripts/encrypt_config.mjs <passcode> <agent_id> [name=voice_id ...]");
  process.exit(1);
}

const voices = {};
for (const entry of voiceArgs) {
  const idx = entry.indexOf("=");
  if (idx > 0) {
    voices[entry.slice(0, idx)] = entry.slice(idx + 1);
  }
}

const payload = JSON.stringify({ agent_id, voices });
const salt = crypto.randomBytes(16);
const iv = crypto.randomBytes(12);
const iterations = 250000;
const key = crypto.pbkdf2Sync(passcode, salt, iterations, 32, "sha256");
const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
const enc = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
const combined = Buffer.concat([enc, cipher.getAuthTag()]);

console.log(
  JSON.stringify(
    {
      iterations,
      salt: salt.toString("base64"),
      iv: iv.toString("base64"),
      data: combined.toString("base64"),
    },
    null,
    2
  )
);
