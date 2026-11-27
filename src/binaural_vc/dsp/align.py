"""Envelope cross-correlation time alignment between original and voice-converted audio."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.ndimage import uniform_filter1d


@dataclass
class AlignmentResult:
    """Result of aligning a converted mono clip to its reference mono clip."""

    audio: np.ndarray
    shift_samples: int
    shift_ms: float
    correlation: float


def _amplitude_envelope(audio: np.ndarray, sr: int, env_sr: int, smooth_ms: float) -> np.ndarray:
    """Compute a normalized amplitude envelope downsampled to env_sr Hz."""
    step = max(1, sr // env_sr)
    win = max(1, int(smooth_ms * 1e-3 * sr))
    rms = np.sqrt(uniform_filter1d(audio.astype(np.float64) ** 2, size=win) + 1e-12)
    # Log compression makes consonants/whispers contribute alongside loud vowels
    env = np.log1p(rms * 50.0)[::step]
    env = env - np.mean(env)
    std = float(np.std(env))
    if std > 1e-10:
        env = env / std
    return env


def _best_lag(env_ref: np.ndarray, env_conv: np.ndarray, max_lag: int) -> tuple[int, float]:
    """Find integer lag `d` maximizing correlation between env_conv[n + d] and env_ref[n]."""
    n_ref = len(env_ref)
    n_conv = len(env_conv)
    n_fft = 1 << int(np.ceil(np.log2(n_ref + n_conv)))

    x_ref = np.fft.rfft(env_ref, n=n_fft)
    x_conv = np.fft.rfft(env_conv, n=n_fft)
    # Positive lag d means env_conv is delayed relative to env_ref (extra leading silence in conv)
    cc = np.fft.irfft(x_conv * np.conj(x_ref), n=n_fft)

    max_lag = max(0, min(max_lag, min(n_ref, n_conv) - 1, n_fft // 2 - 1))
    if max_lag == 0:
        return 0, float(cc[0] / max(1, min(n_ref, n_conv)))

    window = np.concatenate([cc[-max_lag:], cc[: max_lag + 1]])
    idx = int(np.argmax(window))
    lag = idx - max_lag
    norm_corr = float(window[idx] / max(1, min(n_ref, n_conv)))
    return lag, norm_corr


def align_converted_to_reference(
    ref_mono: np.ndarray,
    conv_mono: np.ndarray,
    sr: int,
    max_shift_ms: float = 500.0,
) -> AlignmentResult:
    """Align voice-converted mono audio to the original reference timing.

    ElevenLabs STS can introduce slight leading/trailing silence padding or ms-scale latency.
    Because the voice timbre changes, raw waveform correlation is unreliable; instead we run
    a coarse-to-fine log-RMS envelope cross-correlation (200Hz -> 1000Hz).
    """
    n_ref = len(ref_mono)
    n_conv = len(conv_mono)
    if n_ref == 0 or n_conv == 0:
        return AlignmentResult(
            audio=np.zeros(n_ref, dtype=np.float32),
            shift_samples=0,
            shift_ms=0.0,
            correlation=0.0,
        )

    # Coarse pass at 200 Hz (5 ms resolution)
    coarse_sr = 200
    env_ref_c = _amplitude_envelope(ref_mono, sr, env_sr=coarse_sr, smooth_ms=15.0)
    env_conv_c = _amplitude_envelope(conv_mono, sr, env_sr=coarse_sr, smooth_ms=15.0)
    coarse_step = max(1, sr // coarse_sr)
    max_lag_c = int(round(max_shift_ms * 1e-3 * sr / coarse_step))
    coarse_lag, _ = _best_lag(env_ref_c, env_conv_c, max_lag=max_lag_c)
    coarse_shift = coarse_lag * coarse_step

    # Fine pass at 1000 Hz (1 ms resolution) around coarse_shift +/- 25ms
    fine_sr = 1000
    fine_step = max(1, sr // fine_sr)
    env_ref_f = _amplitude_envelope(ref_mono, sr, env_sr=fine_sr, smooth_ms=6.0)
    env_conv_f = _amplitude_envelope(conv_mono, sr, env_sr=fine_sr, smooth_ms=6.0)

    # Pre-shift conv envelope by coarse estimate before refining
    coarse_lag_f = int(round(coarse_shift / fine_step))
    if coarse_lag_f > 0:
        shifted_env_conv = env_conv_f[coarse_lag_f:]
    elif coarse_lag_f < 0:
        shifted_env_conv = np.pad(env_conv_f, (-coarse_lag_f, 0))
    else:
        shifted_env_conv = env_conv_f

    refine_max = int(round(0.025 * sr / fine_step))
    if len(shifted_env_conv) > 8:
        fine_delta, corr = _best_lag(env_ref_f, shifted_env_conv, max_lag=refine_max)
    else:
        fine_delta, corr = 0, 0.0

    shift_samples = int((coarse_lag_f + fine_delta) * fine_step)

    # Shift conv_mono so that aligned[n] corresponds to ref_mono[n]
    # shift_samples > 0 => conv starts later => skip first `shift_samples` of conv
    # shift_samples < 0 => conv starts earlier => pad `-shift_samples` zeros at start
    aligned = np.zeros(n_ref, dtype=np.float32)
    if shift_samples >= 0:
        src_start = shift_samples
        dst_start = 0
    else:
        src_start = 0
        dst_start = -shift_samples

    copy_len = min(n_conv - src_start, n_ref - dst_start)
    if copy_len > 0:
        aligned[dst_start : dst_start + copy_len] = conv_mono[src_start : src_start + copy_len]

    return AlignmentResult(
        audio=aligned,
        shift_samples=shift_samples,
        shift_ms=float(shift_samples * 1000.0 / sr),
        correlation=float(corr),
    )
