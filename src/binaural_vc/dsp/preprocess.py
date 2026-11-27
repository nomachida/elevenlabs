"""Preprocessing, active-RMS leveling, presence EQ, pitch matching, and chunking for ElevenLabs STS."""

from __future__ import annotations

import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.ndimage import uniform_filter1d
from scipy.signal import butter, sosfiltfilt

from ..audio_io import soft_limit


@dataclass
class PreprocessConfig:
    """Configuration for mono vocal conditioning before ElevenLabs Speech-to-Speech."""

    hpf_hz: float = 95.0
    clarity_boost_db: float = 2.0      # Gentle presence boost at 3kHz for consonant intelligibility
    level_whispers: bool = True
    whisper_target_db: float = -18.0
    whisper_max_boost_db: float = 10.0
    whisper_floor_db: float = -55.0
    target_rms_db: float = -18.0       # Active-speech RMS target (matches ElevenLabs voice loudness)
    ceiling_db: float = -1.5           # Soft limiter ceiling to tame transient pops without crushing RMS
    pitch_shift_semitones: float = 0.0 # Optional pre-STS pitch shift to match target speaker register


@dataclass
class AudioChunk:
    """A slice of a longer audio track with overlap margins for seamless stitching."""

    index: int
    start: int          # Inclusive start sample (including left overlap)
    end: int            # Exclusive end sample (including right overlap)
    core_start: int     # Logical start sample without left overlap
    core_end: int       # Logical end sample without right overlap
    audio: np.ndarray


def apply_highpass(audio: np.ndarray, sr: int, cutoff_hz: float, order: int = 4) -> np.ndarray:
    """Zero-phase Butterworth high-pass filter to tame dummy-head proximity boom."""
    if cutoff_hz <= 0.0 or cutoff_hz >= sr * 0.45 or len(audio) < 32:
        return audio.astype(np.float32, copy=False)
    sos = butter(order, cutoff_hz / (0.5 * sr), btype="highpass", output="sos")
    return sosfiltfilt(sos, audio.astype(np.float64)).astype(np.float32)


def apply_presence_eq(
    audio: np.ndarray,
    sr: int,
    gain_db: float = 2.0,
    center_hz: float = 3000.0,
    q: float = 1.0,
) -> np.ndarray:
    """Apply a gentle zero-phase peaking EQ around 3 kHz to clarify Japanese consonants."""
    if abs(gain_db) < 0.05 or center_hz >= sr * 0.45 or len(audio) < 32:
        return audio.astype(np.float32, copy=False)

    # RBJ peaking biquad designed for half gain since sosfiltfilt applies it twice (zero-phase)
    a_amp = 10.0 ** ((gain_db * 0.5) / 40.0)
    w0 = 2.0 * np.pi * center_hz / sr
    alpha = np.sin(w0) / (2.0 * q)
    cos_w0 = np.cos(w0)

    b0 = 1.0 + alpha * a_amp
    b1 = -2.0 * cos_w0
    b2 = 1.0 - alpha * a_amp
    a0 = 1.0 + alpha / a_amp
    a1 = -2.0 * cos_w0
    a2 = 1.0 - alpha / a_amp

    sos = np.array([[b0 / a0, b1 / a0, b2 / a0, 1.0, a1 / a0, a2 / a0]], dtype=np.float64)
    return sosfiltfilt(sos, audio.astype(np.float64)).astype(np.float32)


def apply_pitch_shift(audio: np.ndarray, sr: int, semitones: float) -> np.ndarray:
    """Pitch-shift mono audio while preserving exact duration/timing using FFmpeg rubberband."""
    if abs(semitones) < 1e-3 or len(audio) < 64:
        return audio.astype(np.float32, copy=False)

    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("ピッチシフト (--pitch-shift) には FFmpeg が必要です。")

    ratio = float(2.0 ** (semitones / 12.0))
    n_orig = len(audio)

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f_in:
        in_path = Path(f_in.name)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f_out:
        out_path = Path(f_out.name)

    try:
        sf.write(str(in_path), audio.astype(np.float32), sr, subtype="PCM_24")
        # rubberband preserves timing cleanly; formant=preserved keeps articulation crisp
        af = f"rubberband=pitch={ratio:.6f}:formant=preserved"
        cmd = [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-i",
            str(in_path),
            "-af",
            af,
            "-ar",
            str(sr),
            "-ac",
            "1",
            "-c:a",
            "pcm_f32le",
            str(out_path),
        ]
        subprocess.run(cmd, check=True, capture_output=True)
        shifted, _ = sf.read(str(out_path), dtype="float32", always_2d=False)
    finally:
        in_path.unlink(missing_ok=True)
        out_path.unlink(missing_ok=True)

    # Guarantee exact length match so downstream spatial transfer stays sample-aligned
    if len(shifted) > n_orig:
        shifted = shifted[:n_orig]
    elif len(shifted) < n_orig:
        shifted = np.pad(shifted, (0, n_orig - len(shifted)))
    return shifted.astype(np.float32)


def level_quiet_whispers(
    audio: np.ndarray,
    sr: int,
    target_db: float = -18.0,
    max_boost_db: float = 10.0,
    floor_db: float = -55.0,
) -> np.ndarray:
    """Gently boost quiet whispers without amplifying room noise floor.

    Keeps ElevenLabs Voice Changer from gating or dropping ultra-soft ASMR whispers.
    Original near/far dynamics can be restored post-conversion via binaural_transfer.
    """
    if audio.size == 0:
        return audio.astype(np.float32, copy=False)

    win = max(32, int(0.12 * sr))  # 120ms smooth RMS window
    rms = np.sqrt(uniform_filter1d(audio.astype(np.float64) ** 2, size=win) + 1e-12)
    rms_db = 20.0 * np.log10(rms + 1e-12)

    # Smooth gate: 0 below floor_db, ramps smoothly to 1 by floor_db + 12 dB
    gate = np.clip((rms_db - floor_db) / 12.0, 0.0, 1.0)
    gate = gate * gate * (3.0 - 2.0 * gate)  # smoothstep

    # Upward-only gentle compression (ratio ~2:1 below target_db, capped at max_boost_db)
    deficit_db = np.maximum(target_db - rms_db, 0.0)
    boost_db = np.minimum(0.5 * deficit_db, max_boost_db) * gate

    # Smooth gain curve to prevent pumping
    smooth_win = max(32, int(0.08 * sr))
    boost_db = uniform_filter1d(boost_db, size=smooth_win)
    gain = 10.0 ** (boost_db / 20.0)

    return (audio * gain).astype(np.float32)


def normalize_active_rms(
    audio: np.ndarray,
    sr: int,
    target_rms_db: float = -18.0,
    ceiling_db: float = -1.5,
    max_gain_db: float = 24.0,
) -> np.ndarray:
    """Normalize active-speech RMS loudness and soft-limit transient spikes.

    Avoids the classic peak-normalization trap where a single lip-smack or plosive pop
    crushes the entire speech level down to -30..-35 dBFS before ElevenLabs STS.
    """
    if audio.size == 0:
        return audio.astype(np.float32, copy=False)

    win = max(32, int(0.05 * sr))  # 50ms RMS frames
    rms_env = np.sqrt(uniform_filter1d(audio.astype(np.float64) ** 2, size=win) + 1e-12)
    peak_env = float(np.max(rms_env))
    if peak_env < 1e-7:
        return audio.astype(np.float32, copy=False)

    # Measure RMS over active speech frames (top 35% of frames above -30 dB relative to peak_env)
    active_mask = rms_env >= max(peak_env * 0.03, float(np.percentile(rms_env, 65)))
    active_rms = float(np.sqrt(np.mean(rms_env[active_mask] ** 2))) if np.any(active_mask) else peak_env
    active_rms_db = 20.0 * np.log10(active_rms + 1e-12)

    gain_db = float(np.clip(target_rms_db - active_rms_db, -max_gain_db, max_gain_db))
    y = (audio * (10.0 ** (gain_db / 20.0))).astype(np.float32)
    return soft_limit(y, ceiling_db=ceiling_db)


def preprocess_mono(audio: np.ndarray, sr: int, config: PreprocessConfig | None = None) -> np.ndarray:
    """Apply full mono conditioning chain prior to ElevenLabs Speech-to-Speech."""
    cfg = config or PreprocessConfig()
    y = audio.astype(np.float32, copy=True)

    if cfg.hpf_hz > 0.0:
        y = apply_highpass(y, sr, cfg.hpf_hz)

    if abs(cfg.clarity_boost_db) >= 0.05:
        y = apply_presence_eq(y, sr, gain_db=cfg.clarity_boost_db)

    if cfg.level_whispers:
        y = level_quiet_whispers(
            y,
            sr,
            target_db=cfg.whisper_target_db,
            max_boost_db=cfg.whisper_max_boost_db,
            floor_db=cfg.whisper_floor_db,
        )

    y = normalize_active_rms(y, sr, target_rms_db=cfg.target_rms_db, ceiling_db=cfg.ceiling_db)

    if abs(cfg.pitch_shift_semitones) >= 1e-3:
        y = apply_pitch_shift(y, sr, semitones=cfg.pitch_shift_semitones)
        y = soft_limit(y, ceiling_db=cfg.ceiling_db)

    return y


def split_audio_chunks(
    audio: np.ndarray,
    sr: int,
    target_chunk_sec: float = 25.0,
    max_chunk_sec: float = 40.0,
    overlap_sec: float = 0.15,
) -> list[AudioChunk]:
    """Split mono audio into chunks at low-energy (silence/breath) valleys.

    Shorter phrase-length chunks (~20-35s) dramatically reduce Japanese pronunciation drift
    in ElevenLabs multilingual STS while staying seamless across crossfaded overlaps.
    """
    n_samples = len(audio)
    max_samples = int(max_chunk_sec * sr)
    target_samples = int(target_chunk_sec * sr)
    overlap_samples = int(overlap_sec * sr)

    if n_samples <= max_samples or target_chunk_sec <= 0:
        return [
            AudioChunk(
                index=0,
                start=0,
                end=n_samples,
                core_start=0,
                core_end=n_samples,
                audio=audio.copy(),
            )
        ]

    # Compute 100ms RMS envelope for silence valley search
    rms_win = max(64, int(0.10 * sr))
    rms = np.sqrt(uniform_filter1d(audio.astype(np.float64) ** 2, size=rms_win) + 1e-12)

    boundaries = [0]
    pos = 0
    search_back = int(min(8.0, target_chunk_sec * 0.3) * sr)

    while n_samples - pos > max_samples:
        ideal = pos + target_samples
        lo = max(pos + int(5.0 * sr), ideal - search_back)
        hi = min(n_samples - int(5.0 * sr), pos + max_samples)
        if lo >= hi:
            cut = min(pos + max_samples, n_samples)
        else:
            local_rms = rms[lo:hi]
            cut = lo + int(np.argmin(local_rms))
        boundaries.append(cut)
        pos = cut

    boundaries.append(n_samples)

    chunks: list[AudioChunk] = []
    for idx in range(len(boundaries) - 1):
        core_start = boundaries[idx]
        core_end = boundaries[idx + 1]
        start = max(0, core_start - overlap_samples)
        end = min(n_samples, core_end + overlap_samples)
        chunks.append(
            AudioChunk(
                index=idx,
                start=start,
                end=end,
                core_start=core_start,
                core_end=core_end,
                audio=audio[start:end].copy(),
            )
        )

    return chunks


def stitch_audio_chunks(chunks: list[tuple[AudioChunk, np.ndarray]], total_len: int) -> np.ndarray:
    """Stitch aligned chunk outputs back into a single array using raised-cosine crossfades."""
    if len(chunks) == 1:
        chunk_meta, chunk_audio = chunks[0]
        out = np.zeros(total_len, dtype=np.float32)
        n = min(len(chunk_audio), total_len - chunk_meta.start)
        if n > 0:
            out[chunk_meta.start : chunk_meta.start + n] = chunk_audio[:n]
        return out

    out = np.zeros(total_len, dtype=np.float64)
    weight = np.zeros(total_len, dtype=np.float64)

    for chunk_meta, chunk_audio in chunks:
        n = min(len(chunk_audio), chunk_meta.end - chunk_meta.start)
        if n <= 0:
            continue
        seg = chunk_audio[:n].astype(np.float64)
        w = np.ones(n, dtype=np.float64)

        left_fade = chunk_meta.core_start - chunk_meta.start
        if left_fade > 0 and left_fade < n:
            ramp = 0.5 * (1.0 - np.cos(np.pi * np.linspace(0.0, 1.0, left_fade)))
            w[:left_fade] = ramp

        right_fade = chunk_meta.end - chunk_meta.core_end
        if right_fade > 0 and right_fade < n:
            ramp = 0.5 * (1.0 + np.cos(np.pi * np.linspace(0.0, 1.0, right_fade)))
            w[n - right_fade :] = ramp

        s = chunk_meta.start
        out[s : s + n] += seg * w
        weight[s : s + n] += w

    valid = weight > 1e-8
    out[valid] /= weight[valid]
    return out.astype(np.float32)
