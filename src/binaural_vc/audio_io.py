"""Audio I/O helpers supporting WAV/FLAC via soundfile and MP3/M4A via FFmpeg."""

from __future__ import annotations

import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

LOSSLESS_EXTENSIONS = {".wav", ".flac", ".ogg", ".aiff", ".aif"}


def _require_ffmpeg() -> str:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError(
            "FFmpeg が見つかりません。MP3/M4A 等の入出力には FFmpeg のインストールが必要です。"
        )
    return ffmpeg


def load_audio(path: str | Path, target_sr: int | None = None) -> tuple[np.ndarray, int]:
    """Load an audio file as float32 numpy array of shape (samples,) or (samples, channels).

    Uses soundfile natively for WAV/FLAC/OGG/AIFF and falls back to FFmpeg for MP3/M4A/etc.
    """
    file_path = Path(path)
    if not file_path.exists():
        raise FileNotFoundError(f"Audio file not found: {file_path}")

    data: np.ndarray
    sr: int

    try:
        data, sr = sf.read(str(file_path), dtype="float32", always_2d=False)
    except Exception:
        ffmpeg = _require_ffmpeg()
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            tmp_path = Path(tmp.name)
        try:
            cmd = [
                ffmpeg,
                "-y",
                "-v",
                "error",
                "-i",
                str(file_path),
                "-c:a",
                "pcm_f32le",
                str(tmp_path),
            ]
            subprocess.run(cmd, check=True, capture_output=True)
            data, sr = sf.read(str(tmp_path), dtype="float32", always_2d=False)
        finally:
            tmp_path.unlink(missing_ok=True)

    data = np.asarray(data, dtype=np.float32)

    if target_sr is not None and sr != target_sr:
        data = resample_audio(data, sr, target_sr)
        sr = target_sr

    return data, sr


def load_stereo(path: str | Path, target_sr: int | None = None) -> tuple[np.ndarray, int]:
    """Load an audio file and ensure it is 2-channel stereo float32 with shape (N, 2)."""
    data, sr = load_audio(path, target_sr=target_sr)
    if data.ndim == 1:
        raise ValueError(
            f"入力ファイル {path} はモノラル (1ch) です。バイノーラル音源 (2ch ステレオ) を指定してください。"
        )
    if data.shape[1] != 2:
        raise ValueError(
            f"入力ファイル {path} は {data.shape[1]}ch です。2ch ステレオのバイノーラル音源を指定してください。"
        )
    return data, sr


def load_mono(path: str | Path, target_sr: int | None = None) -> tuple[np.ndarray, int]:
    """Load an audio file as 1D float32 mono array. Downmixes if stereo."""
    data, sr = load_audio(path, target_sr=target_sr)
    if data.ndim == 2:
        data = np.mean(data, axis=1, dtype=np.float32)
    return data.astype(np.float32, copy=False), sr


def save_audio(
    path: str | Path,
    audio: np.ndarray,
    sr: int,
    subtype: str = "PCM_24",
    mp3_bitrate: str = "320k",
) -> Path:
    """Save float32 audio to WAV/FLAC (via soundfile) or MP3/M4A (via FFmpeg)."""
    out_path = Path(path)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    audio = np.asarray(audio, dtype=np.float32)
    ext = out_path.suffix.lower()

    if ext in LOSSLESS_EXTENSIONS or ext == "":
        if ext == "":
            out_path = out_path.with_suffix(".wav")
        sf.write(str(out_path), audio, sr, subtype=subtype if out_path.suffix.lower() == ".wav" else None)
        return out_path

    # Encode via FFmpeg for MP3 / M4A / AAC etc.
    ffmpeg = _require_ffmpeg()
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_path = Path(tmp.name)
    try:
        sf.write(str(tmp_path), audio, sr, subtype="PCM_24")
        cmd = [ffmpeg, "-y", "-v", "error", "-i", str(tmp_path)]
        if ext == ".mp3":
            cmd += ["-c:a", "libmp3lame", "-b:a", mp3_bitrate]
        elif ext in {".m4a", ".aac"}:
            cmd += ["-c:a", "aac", "-b:a", mp3_bitrate]
        cmd.append(str(out_path))
        subprocess.run(cmd, check=True, capture_output=True)
    finally:
        tmp_path.unlink(missing_ok=True)

    return out_path


def decode_audio_bytes(raw_bytes: bytes, output_format: str) -> tuple[np.ndarray, int]:
    """Decode raw bytes returned by ElevenLabs API (either raw PCM or encoded MP3/WAV)."""
    if output_format.startswith("pcm_"):
        sr = int(output_format.split("_")[1])
        # ElevenLabs pcm_* returns signed 16-bit little-endian mono PCM without header
        usable_len = len(raw_bytes) - (len(raw_bytes) % 2)
        samples = np.frombuffer(raw_bytes[:usable_len], dtype="<i2").astype(np.float32) / 32768.0
        return samples, sr

    suffix = ".mp3" if output_format.startswith("mp3_") else ".wav"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(raw_bytes)
        tmp_path = Path(tmp.name)
    try:
        return load_mono(tmp_path)
    finally:
        tmp_path.unlink(missing_ok=True)


def encode_wav_bytes(audio_mono: np.ndarray, sr: int) -> bytes:
    """Encode 1D float32 mono audio to in-memory 16-bit WAV bytes for API upload."""
    import io

    buf = io.BytesIO()
    sf.write(buf, np.asarray(audio_mono, dtype=np.float32), sr, format="WAV", subtype="PCM_16")
    return buf.getvalue()


def resample_audio(audio: np.ndarray, orig_sr: int, target_sr: int) -> np.ndarray:
    """High-quality polyphase resampling for 1D or 2D (N, C) arrays."""
    if orig_sr == target_sr:
        return audio.astype(np.float32, copy=False)
    from math import gcd

    g = gcd(orig_sr, target_sr)
    up = target_sr // g
    down = orig_sr // g
    if audio.ndim == 1:
        return resample_poly(audio, up, down).astype(np.float32)
    channels = [resample_poly(audio[:, c], up, down) for c in range(audio.shape[1])]
    return np.stack(channels, axis=1).astype(np.float32)


def soft_limit(audio: np.ndarray, ceiling_db: float = -1.0) -> np.ndarray:
    """Apply smooth tanh soft limiting above threshold to prevent digital clipping."""
    ceiling = float(10.0 ** (ceiling_db / 20.0))
    peak = float(np.max(np.abs(audio))) if audio.size else 0.0
    if peak <= ceiling:
        return audio.astype(np.float32, copy=False)

    threshold = ceiling * 0.85
    headroom = ceiling - threshold
    abs_x = np.abs(audio)
    sign_x = np.sign(audio)
    over = np.maximum(abs_x - threshold, 0.0)
    limited = np.where(
        abs_x > threshold,
        sign_x * (threshold + headroom * np.tanh(over / max(headroom, 1e-6))),
        audio,
    )
    return np.clip(limited, -ceiling, ceiling).astype(np.float32)
