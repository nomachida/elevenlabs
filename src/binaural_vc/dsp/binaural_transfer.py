"""Binaural spatial cue analysis and transfer (ERB-band ILD + GCC-PHAT ITD + dynamics)."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.ndimage import gaussian_filter1d, map_coordinates, median_filter, uniform_filter1d
from scipy.signal import istft, stft

from .mono_extract import estimate_itd_batch, estimate_itd_gcc_phat


@dataclass
class BinauralTransferConfig:
    """Parameters controlling how spatial cues are transferred to the converted mono voice."""

    n_fft: int = 2048
    hop_length: int = 512
    n_erb_bands: int = 28
    max_itd_ms: float = 0.85
    ild_strength: float = 1.0          # 0.0 (mono center) .. 1.0 (full original ERB-band ILD)
    itd_strength: float = 1.0          # 0.0 (no ITD delay) .. 1.0 (full original ITD)
    ild_smooth_ms: float = 45.0        # Temporal smoothing for band ILD
    itd_smooth_ms: float = 45.0        # Temporal smoothing for ITD trajectory
    restore_dynamics: float = 0.7      # 0.0 .. 1.0 blend of original distance/loudness envelope
    dynamics_max_db: float = 12.0      # Clamp envelope restoration gain (+/- dB)


@dataclass
class BinauralTransferResult:
    """Output of binaural cue transfer along with diagnostic measurements."""

    audio: np.ndarray                  # Shape (N, 2) float32
    itd_ms_p5: float
    itd_ms_p95: float
    ild_db_p5: float
    ild_db_p95: float
    mono_correlation: float


@dataclass
class BinauralAnalysis:
    """Diagnostic spatial metrics for a binaural stereo recording."""

    duration_sec: float
    sample_rate: int
    rms_left_db: float
    rms_right_db: float
    overall_ild_db: float
    ild_db_p5: float
    ild_db_p95: float
    itd_ms_p5: float
    itd_ms_p95: float
    lr_correlation: float
    hf_mono_comb_loss_db: float


def _hz_to_erb(hz: np.ndarray | float) -> np.ndarray:
    return 21.4 * np.log10(0.00437 * np.asarray(hz, dtype=np.float64) + 1.0)


def _erb_to_hz(erb: np.ndarray | float) -> np.ndarray:
    return (10.0 ** (np.asarray(erb, dtype=np.float64) / 21.4) - 1.0) / 0.00437


def build_erb_filterbank(sr: int, n_fft: int, n_bands: int = 28, fmin: float = 50.0) -> tuple[np.ndarray, np.ndarray]:
    """Build triangular ERB auditory filterbank and normalized bin-interpolation matrix.

    Returns:
        (fb_analysis, fb_interp):
          - fb_analysis: shape (n_bands, n_freqs), maps power spectra -> band power
          - fb_interp: shape (n_freqs, n_bands), rows sum to 1, smoothly interpolates band gains -> bins
    """
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)
    n_freqs = len(freqs)
    fmax = min(float(sr) * 0.5, 20000.0)

    erb_points = np.linspace(float(_hz_to_erb(fmin)), float(_hz_to_erb(fmax)), n_bands + 2)
    hz_points = _erb_to_hz(erb_points)

    fb = np.zeros((n_bands, n_freqs), dtype=np.float64)
    for b in range(n_bands):
        f_lo, f_mid, f_hi = hz_points[b], hz_points[b + 1], hz_points[b + 2]
        if b == 0:
            # Extend lowest band smoothly down to DC
            up = np.where(freqs <= f_mid, 1.0, 0.0)
        else:
            up = np.clip((freqs - f_lo) / max(f_mid - f_lo, 1e-6), 0.0, 1.0)

        if b == n_bands - 1:
            # Extend highest band smoothly up to Nyquist
            down = np.where(freqs >= f_mid, 1.0, 0.0)
        else:
            down = np.clip((f_hi - freqs) / max(f_hi - f_mid, 1e-6), 0.0, 1.0)

        fb[b] = np.minimum(up, down)

    # Guarantee every frequency bin is covered
    col_sum = np.sum(fb, axis=0, keepdims=True)
    zero_cols = col_sum[0] < 1e-12
    if np.any(zero_cols):
        fb[0, zero_cols] = 1.0
        col_sum = np.sum(fb, axis=0, keepdims=True)

    fb_interp = (fb / col_sum).T  # (n_freqs, n_bands)
    return fb, fb_interp


def _estimate_itd_trajectory(
    orig_l: np.ndarray,
    orig_r: np.ndarray,
    sr: int,
    frame_len: int,
    hop_len: int,
    max_itd_ms: float,
    smooth_ms: float,
) -> tuple[np.ndarray, np.ndarray]:
    """Estimate smooth frame-wise ITD (in samples) and frame activity mask."""
    raw_itd, confs, e_left, e_right = estimate_itd_batch(
        orig_l,
        orig_r,
        sr=sr,
        frame_len=frame_len,
        hop_len=hop_len,
        max_itd_ms=max_itd_ms,
    )
    n_frames = len(raw_itd)
    energies = e_left + e_right

    max_e = float(np.max(energies)) if energies.size else 0.0
    e_thresh = max(1e-10, max_e * 1e-5)  # -50 dB relative to peak frame energy
    # When one ear is in extreme head shadow (>22 dB quieter, e.g. close ear-whisper),
    # the far ear mainly contains room reflections rather than direct wave arrival.
    ear_ratio = np.minimum(e_left, e_right) / (np.maximum(e_left, e_right) + 1e-12)
    not_single_ear_noise = ear_ratio > 0.006  # within ~22 dB between ears
    active = (energies > e_thresh) & (confs > 1.8) & not_single_ear_noise

    # Also enforce physical sign consistency when ILD is strong (> 6 dB):
    # Left louder => ITD >= 0; Right louder => ITD <= 0.
    ild_db = 10.0 * np.log10((e_left + 1e-12) / (e_right + 1e-12))
    sign_conflict = ((ild_db > 6.0) & (raw_itd < -2.0)) | ((ild_db < -6.0) & (raw_itd > 2.0))
    active = active & (~sign_conflict)

    # Hold last valid ITD across silent/low-confidence frames (bidirectional fill for leading silence)
    filled = raw_itd.copy()
    if np.any(active):
        first_valid = int(np.argmax(active))
        filled[:first_valid] = raw_itd[first_valid]
        last_val = raw_itd[first_valid]
        for i in range(first_valid, n_frames):
            if active[i]:
                last_val = raw_itd[i]
            else:
                filled[i] = last_val
    else:
        filled[:] = 0.0

    # Reject single-frame outliers with median filter, then smooth with Gaussian
    if n_frames >= 5:
        filled = median_filter(filled, size=5, mode="nearest")

    frame_rate = sr / float(hop_len)
    sigma_frames = max(0.5, (smooth_ms * 1e-3) * frame_rate)
    smoothed = gaussian_filter1d(filled, sigma=sigma_frames, mode="nearest")

    max_lag = max_itd_ms * 1e-3 * sr
    smoothed = np.clip(smoothed, -max_lag, max_lag)
    return smoothed, active


def apply_time_varying_itd(
    left: np.ndarray,
    right: np.ndarray,
    itd_samples_per_sample: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    """Apply smooth time-varying fractional ITD delay to the lagging ear via cubic interpolation.

    Sign convention:
      - itd > 0: Right lags Left -> delay Right by +itd, keep Left un-delayed.
      - itd < 0: Left lags Right -> delay Left by +|itd|, keep Right un-delayed.
    """
    n = len(left)
    idx = np.arange(n, dtype=np.float64)

    delay_r = np.maximum(itd_samples_per_sample, 0.0)
    delay_l = np.maximum(-itd_samples_per_sample, 0.0)

    out_l = map_coordinates(left.astype(np.float64), [idx - delay_l], order=3, mode="nearest")
    out_r = map_coordinates(right.astype(np.float64), [idx - delay_r], order=3, mode="nearest")
    return out_l.astype(np.float32), out_r.astype(np.float32)


def transfer_binaural_cues(
    orig_stereo: np.ndarray,
    conv_mono: np.ndarray,
    sr: int,
    config: BinauralTransferConfig | None = None,
) -> BinauralTransferResult:
    """Transfer binaural spatial cues (ERB-band ILD, ITD, and optional dynamics) onto mono audio.

    Args:
        orig_stereo: Reference binaural audio of shape (N, 2).
        conv_mono: Time-aligned voice-converted mono audio of shape (N,).
        sr: Sample rate in Hz.
        config: Optional BinauralTransferConfig.
    """
    cfg = config or BinauralTransferConfig()
    if orig_stereo.ndim != 2 or orig_stereo.shape[1] != 2:
        raise ValueError("orig_stereo must have shape (N, 2)")

    n = min(len(orig_stereo), len(conv_mono))
    orig_l = orig_stereo[:n, 0].astype(np.float32, copy=False)
    orig_r = orig_stereo[:n, 1].astype(np.float32, copy=False)
    conv = conv_mono[:n].astype(np.float32, copy=False)

    n_fft = cfg.n_fft
    hop = cfg.hop_length
    noverlap = n_fft - hop

    # 1. STFT analysis
    _, _, s_orig_l = stft(orig_l, fs=sr, nperseg=n_fft, noverlap=noverlap, window="hann")
    _, _, s_orig_r = stft(orig_r, fs=sr, nperseg=n_fft, noverlap=noverlap, window="hann")
    _, _, s_conv = stft(conv, fs=sr, nperseg=n_fft, noverlap=noverlap, window="hann")

    # 2. ERB-band frequency-dependent ILD transfer
    fb_analysis, fb_interp = build_erb_filterbank(sr=sr, n_fft=n_fft, n_bands=cfg.n_erb_bands)
    p_l = fb_analysis @ (np.abs(s_orig_l) ** 2)  # (n_bands, n_frames)
    p_r = fb_analysis @ (np.abs(s_orig_r) ** 2)

    frame_rate = sr / float(hop)
    sigma_ild = max(0.5, (cfg.ild_smooth_ms * 1e-3) * frame_rate)
    p_l_s = gaussian_filter1d(p_l, sigma=sigma_ild, axis=1, mode="nearest")
    p_r_s = gaussian_filter1d(p_r, sigma=sigma_ild, axis=1, mode="nearest")

    p_tot = p_l_s + p_r_s
    frame_energy = np.sum(p_tot, axis=0)
    max_frame_e = float(np.max(frame_energy)) if frame_energy.size else 0.0
    floor_e = max(1e-12, max_frame_e * 1e-6)

    # Energy fraction on Left channel per ERB band
    r_l = p_l_s / (p_tot + floor_e * 1e-2)

    # Carry forward active spatial state during deep silence so noise floor doesn't pan wildly
    active_mask = frame_energy > floor_e * 5.0
    if np.any(active_mask):
        first_act = int(np.argmax(active_mask))
        last_r = r_l[:, first_act].copy()
        r_l[:, :first_act] = last_r[:, None]
        for t in range(first_act, r_l.shape[1]):
            if active_mask[t]:
                last_r = r_l[:, t].copy()
            else:
                r_l[:, t] = last_r
    else:
        r_l[:, :] = 0.5

    # Apply configurable ILD strength (0 = centered mono, 1 = full original ILD)
    ild_s = float(np.clip(cfg.ild_strength, 0.0, 1.25))
    r_l_eff = np.clip(0.5 + ild_s * (r_l - 0.5), 0.0, 1.0)
    r_r_eff = 1.0 - r_l_eff

    # Constant-power band gains (sqrt(r_L)^2 + sqrt(r_R)^2 = 1)
    g_l_band = np.sqrt(r_l_eff)
    g_r_band = np.sqrt(r_r_eff)

    # Smoothly project back to FFT bins
    g_l_bin = fb_interp @ g_l_band
    g_r_bin = fb_interp @ g_r_band

    s_out_l = s_conv * g_l_bin
    s_out_r = s_conv * g_r_bin

    _, out_l = istft(s_out_l, fs=sr, nperseg=n_fft, noverlap=noverlap, window="hann")
    _, out_r = istft(s_out_r, fs=sr, nperseg=n_fft, noverlap=noverlap, window="hann")
    out_l = out_l[:n].astype(np.float32)
    out_r = out_r[:n].astype(np.float32)

    # 3. Dynamic ITD estimation (GCC-PHAT) and time-domain fractional delay
    itd_frames, itd_active = _estimate_itd_trajectory(
        orig_l,
        orig_r,
        sr=sr,
        frame_len=n_fft,
        hop_len=hop,
        max_itd_ms=cfg.max_itd_ms,
        smooth_ms=cfg.itd_smooth_ms,
    )
    itd_frames_scaled = itd_frames * float(np.clip(cfg.itd_strength, 0.0, 1.25))

    frame_centers = np.arange(len(itd_frames_scaled), dtype=np.float64) * hop + (n_fft * 0.5)
    sample_positions = np.arange(n, dtype=np.float64)
    itd_per_sample = np.interp(sample_positions, frame_centers, itd_frames_scaled)

    if cfg.itd_strength > 0.0:
        out_l, out_r = apply_time_varying_itd(out_l, out_r, itd_per_sample)

    # 4. Optional distance / loudness envelope restoration
    if cfg.restore_dynamics > 0.0:
        dyn_win = max(64, int(0.06 * sr))  # 60ms RMS window
        env_orig = np.sqrt(uniform_filter1d(0.5 * (orig_l.astype(np.float64) ** 2 + orig_r.astype(np.float64) ** 2), size=dyn_win) + 1e-12)
        env_out = np.sqrt(uniform_filter1d(0.5 * (out_l.astype(np.float64) ** 2 + out_r.astype(np.float64) ** 2), size=dyn_win) + 1e-12)

        peak_orig = float(np.max(env_orig)) + 1e-12
        gate = np.clip((env_orig / peak_orig - 0.005) / 0.03, 0.0, 1.0)
        gate = gate * gate * (3.0 - 2.0 * gate)

        raw_ratio = (env_orig + 1e-8) / (env_out + 1e-8)
        max_gain = 10.0 ** (cfg.dynamics_max_db / 20.0)
        clamped_ratio = np.clip(raw_ratio, 1.0 / max_gain, max_gain)
        target_gain = (clamped_ratio ** float(np.clip(cfg.restore_dynamics, 0.0, 1.0))) * gate + (1.0 - gate)
        smooth_gain = uniform_filter1d(target_gain, size=max(32, int(0.04 * sr)))

        out_l = (out_l * smooth_gain).astype(np.float32)
        out_r = (out_r * smooth_gain).astype(np.float32)

    out_stereo = np.stack([out_l, out_r], axis=1)

    # Diagnostics
    active_itd_ms = (itd_frames_scaled[itd_active] * 1000.0 / sr) if np.any(itd_active) else np.array([0.0])
    broadband_ild_db = 10.0 * np.log10((np.sum(p_l_s, axis=0) + 1e-12) / (np.sum(p_r_s, axis=0) + 1e-12))
    active_ild_db = broadband_ild_db[active_mask] if np.any(active_mask) else np.array([0.0])

    denom = float(np.sqrt(np.sum(out_l.astype(np.float64) ** 2) * np.sum(out_r.astype(np.float64) ** 2)) + 1e-12)
    corr = float(np.sum(out_l.astype(np.float64) * out_r.astype(np.float64)) / denom)

    return BinauralTransferResult(
        audio=out_stereo,
        itd_ms_p5=float(np.percentile(active_itd_ms, 5)),
        itd_ms_p95=float(np.percentile(active_itd_ms, 95)),
        ild_db_p5=float(np.percentile(active_ild_db, 5)),
        ild_db_p95=float(np.percentile(active_ild_db, 95)),
        mono_correlation=corr,
    )


def analyze_binaural(stereo: np.ndarray, sr: int) -> BinauralAnalysis:
    """Inspect a stereo binaural recording and report spatial metrics & comb-filtering risk."""
    if stereo.ndim != 2 or stereo.shape[1] != 2:
        raise ValueError("stereo must have shape (N, 2)")

    left = stereo[:, 0].astype(np.float64)
    right = stereo[:, 1].astype(np.float64)
    n = len(left)

    rms_l = float(np.sqrt(np.mean(left**2) + 1e-12))
    rms_r = float(np.sqrt(np.mean(right**2) + 1e-12))
    rms_l_db = 20.0 * np.log10(rms_l + 1e-12)
    rms_r_db = 20.0 * np.log10(rms_r + 1e-12)
    overall_ild = rms_l_db - rms_r_db

    denom = float(np.sqrt(np.sum(left**2) * np.sum(right**2)) + 1e-12)
    corr = float(np.sum(left * right) / denom)

    # Frame-wise ILD and ITD
    n_fft = 2048
    hop = 512
    _, _, sl = stft(left, fs=sr, nperseg=n_fft, noverlap=n_fft - hop)
    _, _, sr_stft = stft(right, fs=sr, nperseg=n_fft, noverlap=n_fft - hop)
    el = np.sum(np.abs(sl) ** 2, axis=0)
    er = np.sum(np.abs(sr_stft) ** 2, axis=0)
    etot = el + er
    act = etot > max(1e-12, float(np.max(etot)) * 1e-5)

    ild_frames = 10.0 * np.log10((el + 1e-12) / (er + 1e-12))
    act_ild = ild_frames[act] if np.any(act) else np.array([0.0])

    itd_frames, itd_act = _estimate_itd_trajectory(
        stereo[:, 0], stereo[:, 1], sr=sr, frame_len=n_fft, hop_len=hop, max_itd_ms=0.85, smooth_ms=30.0
    )
    act_itd_ms = (itd_frames[itd_act] * 1000.0 / sr) if np.any(itd_act) else np.array([0.0])

    # Estimate high-frequency (>2kHz) comb-filtering loss when naively summed as (L+R)/2
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)
    hf = freqs >= 2000.0
    hf_indiv = float(np.mean(0.5 * (np.abs(sl[hf]) ** 2 + np.abs(sr_stft[hf]) ** 2)) + 1e-12)
    hf_sum = float(np.mean(np.abs(0.5 * (sl[hf] + sr_stft[hf])) ** 2) + 1e-12)
    # Note: incoherent stereo drops 3dB on naive sum; phase cancellation drops even more
    hf_loss_db = float(10.0 * np.log10(hf_indiv / hf_sum))

    return BinauralAnalysis(
        duration_sec=float(n / sr),
        sample_rate=sr,
        rms_left_db=float(rms_l_db),
        rms_right_db=float(rms_r_db),
        overall_ild_db=float(overall_ild),
        ild_db_p5=float(np.percentile(act_ild, 5)),
        ild_db_p95=float(np.percentile(act_ild, 95)),
        itd_ms_p5=float(np.percentile(act_itd_ms, 5)),
        itd_ms_p95=float(np.percentile(act_itd_ms, 95)),
        lr_correlation=corr,
        hf_mono_comb_loss_db=hf_loss_db,
    )
