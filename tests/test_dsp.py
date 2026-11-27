"""Unit tests for binaural DSP modules (ITD, mono extraction, preprocessing, alignment, transfer)."""

from __future__ import annotations

import numpy as np
from scipy.signal import butter, sosfilt

from binaural_vc.dsp import (
    BinauralTransferConfig,
    PreprocessConfig,
    align_converted_to_reference,
    analyze_binaural,
    estimate_itd_gcc_phat,
    extract_mono,
    preprocess_mono,
    split_audio_chunks,
    stitch_audio_chunks,
    transfer_binaural_cues,
)
from binaural_vc.dsp.binaural_transfer import apply_time_varying_itd


def _synth_voice(sr: int, duration: float, f0: float = 190.0, seed: int = 0) -> np.ndarray:
    """Synthesize a speech-like modulated harmonic + breathy broadband test signal."""
    rng = np.random.default_rng(seed)
    n = int(sr * duration)
    t = np.arange(n, dtype=np.float64) / sr

    # Syllable-like amplitude modulation (3.5 Hz)
    syllables = 0.5 * (1.0 + np.sin(2.0 * np.pi * 3.5 * t - 0.5)) ** 1.5
    voiced = np.zeros(n, dtype=np.float64)
    for k in range(1, 14):
        voiced += (1.0 / k) * np.sin(2.0 * np.pi * (f0 * k) * t + 0.3 * k)

    # Breathy fricative noise shaped 150Hz..8kHz (clamped safely below Nyquist)
    noise = rng.standard_normal(n)
    hi_hz = min(8000.0, 0.45 * sr)
    sos = butter(2, [150.0 / (0.5 * sr), hi_hz / (0.5 * sr)], btype="bandpass", output="sos")
    breath = sosfilt(sos, noise)

    sig = (0.65 * voiced / (np.std(voiced) + 1e-8) + 0.35 * breath / (np.std(breath) + 1e-8)) * syllables
    sig = sig / (np.max(np.abs(sig)) + 1e-8) * 0.6
    return sig.astype(np.float32)


def test_gcc_phat_itd_sign_and_accuracy() -> None:
    sr = 44100
    mono = _synth_voice(sr, duration=0.5, seed=1)
    # Delay Right by +20 samples (~0.454 ms) => sound on Left => positive ITD
    left = mono.copy()
    right = np.concatenate([np.zeros(20, dtype=np.float32), mono[:-20]])
    lag, conf = estimate_itd_gcc_phat(left[2000:4048], right[2000:4048], sr=sr)
    assert conf > 2.0
    assert abs(lag - 20.0) < 0.6

    # Delay Left by +15 samples (~0.340 ms) => sound on Right => negative ITD
    left2 = np.concatenate([np.zeros(15, dtype=np.float32), mono[:-15]])
    right2 = mono.copy()
    lag2, conf2 = estimate_itd_gcc_phat(left2[2000:4048], right2[2000:4048], sr=sr)
    assert conf2 > 2.0
    assert abs(lag2 - (-15.0)) < 0.6


def test_aligned_mono_avoids_comb_filtering() -> None:
    sr = 44100
    mono = _synth_voice(sr, duration=1.0, seed=2)
    # 0.5ms delay (~22 samples) produces deep comb notches at 1kHz, 3kHz, 5kHz under naive (L+R)/2
    delay = int(round(0.0005 * sr))
    left = mono
    right = np.concatenate([np.zeros(delay, dtype=np.float32), mono[:-delay]])
    stereo = np.stack([left, right], axis=1)

    naive = extract_mono(stereo, sr, method="average")
    aligned = extract_mono(stereo, sr, method="aligned")

    # Compare high-frequency energy (>1500Hz): aligned must retain much more than naive sum
    def hf_energy(x: np.ndarray) -> float:
        spec = np.abs(np.fft.rfft(x)) ** 2
        freqs = np.fft.rfftfreq(len(x), d=1.0 / sr)
        return float(np.mean(spec[freqs >= 1500.0]))

    assert hf_energy(aligned) > hf_energy(naive) * 1.4


def test_preprocess_hpf_whisper_leveling_and_active_rms() -> None:
    sr = 44100
    t = np.arange(sr * 2, dtype=np.float64) / sr
    # Low 40Hz rumble + quiet whisper (first half) + normal speech (second half) + a single sharp pop spike
    rumble = 0.2 * np.sin(2.0 * np.pi * 40.0 * t)
    speech = _synth_voice(sr, duration=2.0, seed=3)
    env = np.where(t < 1.0, 0.04, 0.3)
    raw = (rumble + speech * env).astype(np.float32)
    raw[1000] = 0.95  # single transient lip-smack spike

    out = preprocess_mono(
        raw,
        sr,
        config=PreprocessConfig(hpf_hz=100.0, level_whispers=True, target_rms_db=-18.0, ceiling_db=-1.5),
    )
    # Single spike must NOT crush overall active speech RMS down to -30dB
    rms_active_db = 20.0 * np.log10(np.sqrt(np.mean(out[sr:] ** 2)) + 1e-12)
    assert rms_active_db > -23.0
    # Peak safely limited below -1.4 dBFS
    assert 20.0 * np.log10(np.max(np.abs(out)) + 1e-12) <= -1.4
    # Quiet first half should gain relative loudness compared to second half
    ratio_before = float(np.sqrt(np.mean((speech * env)[:sr] ** 2)) / np.sqrt(np.mean((speech * env)[sr:] ** 2)))
    ratio_after = float(np.sqrt(np.mean(out[:sr] ** 2)) / np.sqrt(np.mean(out[sr:] ** 2)))
    assert ratio_after > ratio_before * 1.25


def test_preprocess_pitch_shift_preserves_length() -> None:
    sr = 44100
    raw = _synth_voice(sr, duration=0.8, f0=220.0, seed=11)
    shifted = preprocess_mono(raw, sr, config=PreprocessConfig(pitch_shift_semitones=3.0))
    assert shifted.shape == raw.shape
    assert np.isfinite(shifted).all()
    assert float(np.sqrt(np.mean(shifted**2))) > 0.05


def test_chunk_split_and_stitch_identity() -> None:
    sr = 16000
    sig = _synth_voice(sr, duration=30.0, seed=4)
    chunks = split_audio_chunks(sig, sr=sr, target_chunk_sec=10.0, max_chunk_sec=14.0, overlap_sec=0.15)
    assert len(chunks) >= 3
    reconstructed = stitch_audio_chunks([(c, c.audio) for c in chunks], total_len=len(sig))
    assert reconstructed.shape == sig.shape
    max_err = float(np.max(np.abs(reconstructed - sig)))
    assert max_err < 1e-5


def test_envelope_alignment_across_different_voices() -> None:
    sr = 44100
    ref = _synth_voice(sr, duration=2.0, f0=150.0, seed=10)
    # Different voice pitch/timbre sharing the same syllable timing envelope
    conv_base = _synth_voice(sr, duration=2.0, f0=275.0, seed=99)

    # Case 1: conv delayed by +42ms (extra leading silence)
    delay_samples = int(round(0.042 * sr))
    conv_delayed = np.concatenate([np.zeros(delay_samples, dtype=np.float32), conv_base])
    res = align_converted_to_reference(ref, conv_delayed, sr=sr)
    assert abs(res.shift_ms - 42.0) < 3.0
    assert len(res.audio) == len(ref)

    # Case 2: conv starts 28ms early
    early_samples = int(round(0.028 * sr))
    conv_early = conv_base[early_samples:]
    res2 = align_converted_to_reference(ref, conv_early, sr=sr)
    assert abs(res2.shift_ms - (-28.0)) < 3.0
    assert len(res2.audio) == len(ref)


def test_binaural_transfer_preserves_dynamic_ild_and_itd() -> None:
    sr = 44100
    dur = 3.0
    n = int(sr * dur)
    src_voice = _synth_voice(sr, duration=dur, f0=160.0, seed=5)
    target_voice = _synth_voice(sr, duration=dur, f0=260.0, seed=6)

    # Create moving binaural reference:
    # First half: Left ear (L loud, R attenuated -10dB & low-passed head shadow, ITD = +0.5ms)
    # Second half: Right ear (R loud, L attenuated -10dB & low-passed head shadow, ITD = -0.5ms)
    half = n // 2
    t_blend = np.linspace(0.0, 1.0, n)
    # Smooth sigmoid transition at midpoint
    pos = 1.0 / (1.0 + np.exp(-16.0 * (t_blend - 0.5)))  # 0 => Left, 1 => Right

    sos_shadow = butter(2, 1800.0 / (0.5 * sr), btype="lowpass", output="sos")
    shadowed = sosfilt(sos_shadow, src_voice).astype(np.float32)

    raw_l = ((1.0 - pos) * src_voice + pos * 0.25 * shadowed).astype(np.float32)
    raw_r = (pos * src_voice + (1.0 - pos) * 0.25 * shadowed).astype(np.float32)

    itd_samples = ((1.0 - 2.0 * pos) * (0.0005 * sr)).astype(np.float64)  # +0.5ms -> -0.5ms
    orig_l, orig_r = apply_time_varying_itd(raw_l, raw_r, itd_samples)
    orig_stereo = np.stack([orig_l, orig_r], axis=1)

    res = transfer_binaural_cues(
        orig_stereo=orig_stereo,
        conv_mono=target_voice,
        sr=sr,
        config=BinauralTransferConfig(ild_strength=1.0, itd_strength=1.0, restore_dynamics=0.5),
    )

    out_l = res.audio[:, 0]
    out_r = res.audio[:, 1]

    # First segment (Left): L must be significantly louder than R, and ITD > 0
    seg1 = slice(int(0.25 * sr), int(1.1 * sr))
    ild1_db = 20.0 * np.log10((np.sqrt(np.mean(out_l[seg1] ** 2)) + 1e-8) / (np.sqrt(np.mean(out_r[seg1] ** 2)) + 1e-8))
    lag1, _ = estimate_itd_gcc_phat(out_l[seg1][:4096], out_r[seg1][:4096], sr=sr)
    assert ild1_db > 6.0
    assert lag1 > 10.0  # ~ +22 samples (+0.5ms)

    # Second segment (Right): R must be significantly louder than L, and ITD < 0
    seg2 = slice(int(1.9 * sr), int(2.75 * sr))
    ild2_db = 20.0 * np.log10((np.sqrt(np.mean(out_l[seg2] ** 2)) + 1e-8) / (np.sqrt(np.mean(out_r[seg2] ** 2)) + 1e-8))
    lag2, _ = estimate_itd_gcc_phat(out_l[seg2][:4096], out_r[seg2][:4096], sr=sr)
    assert ild2_db < -6.0
    assert lag2 < -10.0  # ~ -22 samples (-0.5ms)

    # Check analyzer metrics agree
    analysis = analyze_binaural(res.audio, sr)
    assert analysis.ild_db_p95 > 5.0
    assert analysis.ild_db_p5 < -5.0
    assert analysis.itd_ms_p95 > 0.25
    assert analysis.itd_ms_p5 < -0.25
