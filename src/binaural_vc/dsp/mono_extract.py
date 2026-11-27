"""Phase-safe mono extraction and GCC-PHAT ITD estimation for binaural recordings."""

from __future__ import annotations

import numpy as np
from scipy.ndimage import uniform_filter1d


def estimate_itd_gcc_phat(
    left_frame: np.ndarray,
    right_frame: np.ndarray,
    sr: int,
    max_itd_ms: float = 0.85,
    fmin: float = 100.0,
    fmax: float = 2000.0,
    reg_beta: float = 0.02,
) -> tuple[float, float]:
    """Estimate Interaural Time Difference (ITD) in samples using regularized GCC-PHAT.

    Sign convention:
      - Positive ITD (> 0): Right channel lags Left channel (sound source is on the Left).
      - Negative ITD (< 0): Left channel lags Right channel (sound source is on the Right).

    Returns:
        (itd_samples, confidence) where confidence is peak-to-RMS ratio of correlation.
    """
    n = len(left_frame)
    n_fft = 1 << int(np.ceil(np.log2(2 * n)))
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)

    x_l = np.fft.rfft(left_frame, n=n_fft)
    x_r = np.fft.rfft(right_frame, n=n_fft)
    cross = x_r * np.conj(x_l)

    mag = np.abs(cross)
    max_mag = float(np.max(mag))
    if max_mag < 1e-12:
        return 0.0, 0.0

    # Band-limit to frequencies where human ITD cues are unambiguous (100Hz - 2kHz)
    band_mask = (freqs >= fmin) & (freqs <= fmax)
    weighted = np.zeros_like(cross)
    weighted[band_mask] = cross[band_mask] / (mag[band_mask] + reg_beta * max_mag + 1e-12)

    cc = np.fft.irfft(weighted, n=n_fft)
    max_lag = max(1, int(np.ceil(max_itd_ms * 1e-3 * sr)))
    max_lag = min(max_lag, n_fft // 2 - 1)

    # Assemble lag vector from -max_lag .. +max_lag
    cc_window = np.concatenate([cc[-max_lag:], cc[: max_lag + 1]])
    peak_idx = int(np.argmax(cc_window))
    peak_val = float(cc_window[peak_idx])

    rms_cc = float(np.sqrt(np.mean(cc_window**2)) + 1e-12)
    confidence = max(0.0, peak_val / rms_cc)

    # Sub-sample parabolic interpolation around peak
    delta = 0.0
    if 0 < peak_idx < len(cc_window) - 1:
        y0 = float(cc_window[peak_idx - 1])
        y1 = float(cc_window[peak_idx])
        y2 = float(cc_window[peak_idx + 1])
        denom = y0 - 2.0 * y1 + y2
        if abs(denom) > 1e-12:
            delta = float(np.clip(0.5 * (y0 - y2) / denom, -0.5, 0.5))

    lag_samples = (peak_idx - max_lag) + delta
    return float(lag_samples), float(confidence)


def estimate_itd_batch(
    left: np.ndarray,
    right: np.ndarray,
    sr: int,
    frame_len: int = 2048,
    hop_len: int = 512,
    max_itd_ms: float = 0.85,
    fmin: float = 100.0,
    fmax: float = 2000.0,
    reg_beta: float = 0.02,
    batch_size: int = 512,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Vectorized frame-wise GCC-PHAT ITD estimation for long audio files.

    Returns:
        (lags_samples, confidences, frame_energies) each of shape (n_frames,).
    """
    n = len(left)
    if n < frame_len:
        pad = frame_len - n
        l_arr = np.pad(left.astype(np.float32, copy=False), (0, pad))
        r_arr = np.pad(right.astype(np.float32, copy=False), (0, pad))
    else:
        l_arr = left.astype(np.float32, copy=False)
        r_arr = right.astype(np.float32, copy=False)

    n_frames = 1 + (len(l_arr) - frame_len) // hop_len
    window = np.hanning(frame_len).astype(np.float32)
    n_fft = 1 << int(np.ceil(np.log2(2 * frame_len)))
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)
    band_mask = (freqs >= fmin) & (freqs <= fmax)

    max_lag = max(1, int(np.ceil(max_itd_ms * 1e-3 * sr)))
    max_lag = min(max_lag, n_fft // 2 - 1)
    win_len = 2 * max_lag + 1

    lags = np.zeros(n_frames, dtype=np.float64)
    confs = np.zeros(n_frames, dtype=np.float64)
    e_left = np.zeros(n_frames, dtype=np.float64)
    e_right = np.zeros(n_frames, dtype=np.float64)

    offsets = np.arange(frame_len, dtype=np.int64)[None, :]

    for b_start in range(0, n_frames, batch_size):
        b_end = min(n_frames, b_start + batch_size)
        starts = (np.arange(b_start, b_end, dtype=np.int64) * hop_len)[:, None]
        idx = starts + offsets

        fl = l_arr[idx] * window
        fr = r_arr[idx] * window

        el_b = np.mean(fl**2, axis=1)
        er_b = np.mean(fr**2, axis=1)
        e_batch = el_b + er_b
        e_left[b_start:b_end] = el_b
        e_right[b_start:b_end] = er_b

        x_l = np.fft.rfft(fl, n=n_fft, axis=1)
        x_r = np.fft.rfft(fr, n=n_fft, axis=1)
        cross = x_r * np.conj(x_l)
        mag = np.abs(cross)
        max_mag = np.max(mag, axis=1, keepdims=True)

        weighted = np.zeros_like(cross)
        weighted[:, band_mask] = cross[:, band_mask] / (mag[:, band_mask] + reg_beta * max_mag + 1e-12)

        cc = np.fft.irfft(weighted, n=n_fft, axis=1)
        cc_win = np.concatenate([cc[:, -max_lag:], cc[:, : max_lag + 1]], axis=1)

        rows = np.arange(b_end - b_start)
        peak_idx = np.argmax(cc_win, axis=1)
        peak_val = cc_win[rows, peak_idx]
        rms_cc = np.sqrt(np.mean(cc_win**2, axis=1)) + 1e-12
        conf_batch = np.maximum(0.0, peak_val / rms_cc)

        interior = (peak_idx > 0) & (peak_idx < win_len - 1)
        safe_idx = np.clip(peak_idx, 1, win_len - 2)
        y0 = cc_win[rows, safe_idx - 1]
        y1 = cc_win[rows, safe_idx]
        y2 = cc_win[rows, safe_idx + 1]
        denom = y0 - 2.0 * y1 + y2
        safe_denom = np.where(np.abs(denom) > 1e-12, denom, 1.0)
        delta = np.where(
            interior & (np.abs(denom) > 1e-12),
            np.clip(0.5 * (y0 - y2) / safe_denom, -0.5, 0.5),
            0.0,
        )

        valid = (max_mag[:, 0] >= 1e-12) & (e_batch > 1e-10)
        lags[b_start:b_end] = np.where(valid, (peak_idx - max_lag) + delta, 0.0)
        confs[b_start:b_end] = np.where(valid, conf_batch, 0.0)

    return lags, confs, e_left, e_right


def extract_mono(
    stereo: np.ndarray,
    sr: int,
    method: str = "aligned",
    frame_len: int = 2048,
    hop_len: int = 512,
    max_itd_ms: float = 0.85,
) -> np.ndarray:
    """Extract a clean mono vocal signal from a 2ch binaural recording without comb filtering.

    Methods:
      - 'aligned' (recommended): Frame-wise GCC-PHAT time alignment of L/R + energy-weighted mix.
        Avoids high-frequency phase cancellation while gaining SNR when centered and favoring
        the clearer leading ear when panned.
      - 'dominant': Smoothly crossfades to the higher-energy channel per frame (zero phase mixing).
      - 'left': Use Left channel only.
      - 'right': Use Right channel only.
      - 'average': Naive (L + R) / 2 (useful as baseline comparison).
    """
    if stereo.ndim != 2 or stereo.shape[1] != 2:
        raise ValueError("stereo must have shape (N, 2)")

    left = stereo[:, 0].astype(np.float32, copy=False)
    right = stereo[:, 1].astype(np.float32, copy=False)
    n_samples = len(left)

    if method == "left":
        return left.copy()
    if method == "right":
        return right.copy()
    if method == "average":
        return (0.5 * (left + right)).astype(np.float32)

    if method == "dominant":
        win = max(16, int(0.03 * sr))  # 30ms RMS smoothing
        e_l = uniform_filter1d(left**2, size=win) + 1e-12
        e_r = uniform_filter1d(right**2, size=win) + 1e-12
        # Soft-max style weighting (power 2 favors dominant ear cleanly without clicks)
        w_l = (e_l**2) / (e_l**2 + e_r**2)
        w_r = 1.0 - w_l
        return (w_l * left + w_r * right).astype(np.float32)

    if method != "aligned":
        raise ValueError(f"Unknown mono extraction method: {method}")

    if n_samples < frame_len:
        return (0.5 * (left + right)).astype(np.float32)

    window = np.hanning(frame_len).astype(np.float32)
    n_fft = frame_len
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)
    omega = 2.0 * np.pi * freqs

    pad = frame_len
    l_pad = np.pad(left, (pad, pad), mode="reflect")
    r_pad = np.pad(right, (pad, pad), mode="reflect")

    raw_itds, confs, e_left, e_right = estimate_itd_batch(
        l_pad, r_pad, sr=sr, frame_len=frame_len, hop_len=hop_len, max_itd_ms=max_itd_ms
    )
    n_frames = len(raw_itds)

    # Smooth ITD trajectory sequentially (negligible cost: pure scalar loop over n_frames)
    itds = np.zeros(n_frames, dtype=np.float64)
    prev_itd = 0.0
    e_tot = e_left + e_right
    for idx in range(n_frames):
        if e_tot[idx] > 1e-10:
            alpha = float(np.clip((confs[idx] - 1.5) / 4.0, 0.0, 0.5))
            prev_itd = (1.0 - alpha) * prev_itd + alpha * raw_itds[idx]
        itds[idx] = prev_itd

    # Batched phase alignment + energy-weighted synthesis + WOLA reconstruction
    out_pad = np.zeros_like(l_pad, dtype=np.float64)
    norm_pad = np.zeros_like(l_pad, dtype=np.float64)
    win_sq = (window**2).astype(np.float64)
    offsets = np.arange(frame_len, dtype=np.int64)[None, :]
    batch_size = 512

    for b_start in range(0, n_frames, batch_size):
        b_end = min(n_frames, b_start + batch_size)
        starts = (np.arange(b_start, b_end, dtype=np.int64) * hop_len)[:, None]
        idx_mat = starts + offsets

        fl = l_pad[idx_mat] * window
        fr = r_pad[idx_mat] * window

        spec_l = np.fft.rfft(fl, n=n_fft, axis=1)
        spec_r = np.fft.rfft(fr, n=n_fft, axis=1)

        tau_sec = (itds[b_start:b_end] / sr)[:, None]
        adv_r = np.maximum(tau_sec, 0.0)
        adv_l = np.maximum(-tau_sec, 0.0)

        spec_l_aligned = spec_l * np.exp(1j * omega[None, :] * adv_l)
        spec_r_aligned = spec_r * np.exp(1j * omega[None, :] * adv_r)

        p_l = ((e_left[b_start:b_end] + 1e-12) ** 1.5)[:, None]
        p_r = ((e_right[b_start:b_end] + 1e-12) ** 1.5)[:, None]
        w_l = p_l / (p_l + p_r)
        w_r = 1.0 - w_l

        spec_mono = w_l * spec_l_aligned + w_r * spec_r_aligned
        frames_mono = np.fft.irfft(spec_mono, n=n_fft, axis=1) * window

        for local_i, f_idx in enumerate(range(b_start, b_end)):
            s = f_idx * hop_len
            out_pad[s : s + frame_len] += frames_mono[local_i]
            norm_pad[s : s + frame_len] += win_sq

    valid = norm_pad > 1e-8
    out_pad[valid] /= norm_pad[valid]
    return out_pad[pad : pad + n_samples].astype(np.float32)
