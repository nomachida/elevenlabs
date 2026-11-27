"""End-to-end binaural voice conversion and Web-UI helper pipelines."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

import numpy as np

from .audio_io import load_mono, load_stereo, resample_audio, save_audio, soft_limit
from .dsp import (
    BinauralAnalysis,
    BinauralTransferConfig,
    PreprocessConfig,
    align_converted_to_reference,
    analyze_binaural,
    extract_mono,
    preprocess_mono,
    split_audio_chunks,
    stitch_audio_chunks,
    transfer_binaural_cues,
)
from .elevenlabs_client import (
    DEFAULT_OUTPUT_FORMAT,
    DEFAULT_STS_MODEL,
    ElevenLabsClient,
    MockVoiceConverter,
    VoiceSettings,
)


class VoiceConverterProtocol(Protocol):
    def speech_to_speech(
        self,
        audio_mono: np.ndarray,
        sr: int,
        voice_id: str,
        model_id: str = ...,
        output_format: str = ...,
        voice_settings: VoiceSettings | None = ...,
        remove_background_noise: bool = ...,
        seed: int | None = ...,
    ) -> tuple[np.ndarray, int]: ...


@dataclass
class ConvertConfig:
    """Full pipeline configuration for binaural voice conversion."""

    voice_id: str
    model_id: str = DEFAULT_STS_MODEL
    output_format: str = DEFAULT_OUTPUT_FORMAT
    voice_settings: VoiceSettings = field(
        default_factory=lambda: VoiceSettings(stability=0.65, similarity_boost=0.88, style=0.05)
    )
    remove_background_noise: bool = False
    seed: int | None = 42

    mono_method: str = "aligned"
    preprocess: PreprocessConfig = field(default_factory=PreprocessConfig)
    chunk_sec: float = 25.0
    max_chunk_sec: float = 40.0
    overlap_sec: float = 0.15
    max_align_shift_ms: float = 500.0

    start_sec: float = 0.0
    duration_sec: float | None = None

    transfer: BinauralTransferConfig = field(default_factory=BinauralTransferConfig)
    residual_gain: float = 1.0
    ceiling_db: float = -1.0
    mock_vc: bool = False


@dataclass
class PipelineReport:
    """Summary metrics produced by convert or transfer pipelines."""

    output_path: Path
    sample_rate: int
    duration_sec: float
    num_chunks: int
    chunk_shifts_ms: list[float]
    chunk_correlations: list[float]
    itd_ms_p5: float
    itd_ms_p95: float
    ild_db_p5: float
    ild_db_p95: float
    mono_correlation: float
    intermediates_dir: Path | None = None


def _slice_audio(audio: np.ndarray, sr: int, start_sec: float = 0.0, duration_sec: float | None = None) -> np.ndarray:
    """Slice 1D or 2D audio by start_sec and optional duration_sec."""
    start_idx = max(0, int(round(start_sec * sr)))
    if start_idx >= len(audio):
        raise ValueError(f"--start ({start_sec}s) が音声の長さ ({len(audio) / sr:.2f}s) を超えています。")
    if duration_sec is not None:
        end_idx = min(len(audio), start_idx + max(1, int(round(duration_sec * sr))))
        return audio[start_idx:end_idx]
    return audio[start_idx:]


def extract_mono_for_vc(
    input_path: str | Path,
    output_path: str | Path,
    mono_method: str = "aligned",
    preprocess_cfg: PreprocessConfig | None = None,
    skip_preprocess: bool = False,
    start_sec: float = 0.0,
    duration_sec: float | None = None,
) -> tuple[Path, int, float]:
    """Extract a phase-safe, conditioned mono WAV ready for ElevenLabs Web UI upload."""
    stereo, sr = load_stereo(input_path)
    if start_sec > 0.0 or duration_sec is not None:
        stereo = _slice_audio(stereo, sr, start_sec=start_sec, duration_sec=duration_sec)
    mono = extract_mono(stereo, sr, method=mono_method)
    if not skip_preprocess:
        mono = preprocess_mono(mono, sr, config=preprocess_cfg)
    saved = save_audio(output_path, mono, sr, subtype="PCM_24")
    return saved, sr, float(len(mono) / sr)


def transfer_binaural_spatialization(
    orig_binaural_path: str | Path,
    converted_mono_path: str | Path,
    output_path: str | Path,
    residual_path: str | Path | None = None,
    residual_gain: float = 1.0,
    mono_method: str = "aligned",
    max_align_shift_ms: float = 500.0,
    transfer_cfg: BinauralTransferConfig | None = None,
    ceiling_db: float = -1.0,
    start_sec: float = 0.0,
    duration_sec: float | None = None,
) -> PipelineReport:
    """Align a mono converted vocal (e.g. from ElevenLabs Web UI) and re-apply binaural cues."""
    orig_stereo, sr = load_stereo(orig_binaural_path)
    if start_sec > 0.0 or duration_sec is not None:
        orig_stereo = _slice_audio(orig_stereo, sr, start_sec=start_sec, duration_sec=duration_sec)

    conv_mono, _ = load_mono(converted_mono_path, target_sr=sr)

    ref_mono = extract_mono(orig_stereo, sr, method=mono_method)
    align_res = align_converted_to_reference(
        ref_mono=ref_mono,
        conv_mono=conv_mono,
        sr=sr,
        max_shift_ms=max_align_shift_ms,
    )

    transfer_res = transfer_binaural_cues(
        orig_stereo=orig_stereo,
        conv_mono=align_res.audio,
        sr=sr,
        config=transfer_cfg,
    )

    final_audio = transfer_res.audio
    if residual_path is not None:
        residual_stereo, _ = load_stereo(residual_path, target_sr=sr)
        if start_sec > 0.0 or duration_sec is not None:
            residual_stereo = _slice_audio(residual_stereo, sr, start_sec=start_sec, duration_sec=duration_sec)
        n = min(len(final_audio), len(residual_stereo))
        final_audio = final_audio[:n] + residual_stereo[:n] * float(residual_gain)

    final_audio = soft_limit(final_audio, ceiling_db=ceiling_db)
    saved = save_audio(output_path, final_audio, sr)

    return PipelineReport(
        output_path=saved,
        sample_rate=sr,
        duration_sec=float(len(final_audio) / sr),
        num_chunks=1,
        chunk_shifts_ms=[align_res.shift_ms],
        chunk_correlations=[align_res.correlation],
        itd_ms_p5=transfer_res.itd_ms_p5,
        itd_ms_p95=transfer_res.itd_ms_p95,
        ild_db_p5=transfer_res.ild_db_p5,
        ild_db_p95=transfer_res.ild_db_p95,
        mono_correlation=transfer_res.mono_correlation,
    )


def convert_binaural_audio(
    input_path: str | Path,
    output_path: str | Path,
    config: ConvertConfig,
    residual_path: str | Path | None = None,
    api_key: str | None = None,
    save_intermediates_dir: str | Path | None = None,
    converter: VoiceConverterProtocol | None = None,
) -> PipelineReport:
    """Run full binaural voice conversion pipeline end-to-end."""
    orig_stereo, sr = load_stereo(input_path)
    if config.start_sec > 0.0 or config.duration_sec is not None:
        orig_stereo = _slice_audio(orig_stereo, sr, start_sec=config.start_sec, duration_sec=config.duration_sec)

    inter_dir = Path(save_intermediates_dir) if save_intermediates_dir else None
    if inter_dir is not None:
        inter_dir.mkdir(parents=True, exist_ok=True)

    # 1. Phase-safe mono extraction
    extracted_mono = extract_mono(orig_stereo, sr, method=config.mono_method)
    if inter_dir is not None:
        save_audio(inter_dir / "01_extracted_mono.wav", extracted_mono, sr)

    # 2. Conditioning for ElevenLabs STS (HPF, clarity EQ, whisper leveling, active RMS norm, optional pitch shift)
    conditioned_mono = preprocess_mono(extracted_mono, sr, config=config.preprocess)
    if inter_dir is not None:
        save_audio(inter_dir / "02_preprocessed_mono.wav", conditioned_mono, sr)

    # 3. Silence-aware chunking
    max_chunk = max(config.max_chunk_sec, config.chunk_sec * 1.4)
    chunks = split_audio_chunks(
        conditioned_mono,
        sr=sr,
        target_chunk_sec=config.chunk_sec,
        max_chunk_sec=max_chunk,
        overlap_sec=config.overlap_sec,
    )

    if converter is None:
        if config.mock_vc:
            converter = MockVoiceConverter()
        else:
            converter = ElevenLabsClient(api_key=api_key)

    # 4. Voice conversion + per-chunk envelope alignment
    aligned_chunks: list[tuple[object, np.ndarray]] = []
    shifts_ms: list[float] = []
    correlations: list[float] = []

    for chunk in chunks:
        conv_audio, conv_sr = converter.speech_to_speech(
            audio_mono=chunk.audio,
            sr=sr,
            voice_id=config.voice_id,
            model_id=config.model_id,
            output_format=config.output_format,
            voice_settings=config.voice_settings,
            remove_background_noise=config.remove_background_noise,
            seed=config.seed,
        )
        if conv_sr != sr:
            conv_audio = resample_audio(conv_audio, conv_sr, sr)

        align_res = align_converted_to_reference(
            ref_mono=chunk.audio,
            conv_mono=conv_audio,
            sr=sr,
            max_shift_ms=config.max_align_shift_ms,
        )
        aligned_chunks.append((chunk, align_res.audio))
        shifts_ms.append(align_res.shift_ms)
        correlations.append(align_res.correlation)

    # 5. Seamless overlap-add stitch
    stitched_mono = stitch_audio_chunks(aligned_chunks, total_len=len(conditioned_mono))
    if inter_dir is not None:
        save_audio(inter_dir / "03_converted_aligned_mono.wav", stitched_mono, sr)

    # 6. Binaural spatial cue transfer (ERB-band ILD + GCC-PHAT ITD + dynamics)
    transfer_res = transfer_binaural_cues(
        orig_stereo=orig_stereo,
        conv_mono=stitched_mono,
        sr=sr,
        config=config.transfer,
    )
    binaural_vocals = transfer_res.audio
    if inter_dir is not None:
        save_audio(inter_dir / "04_binaural_vocals.wav", binaural_vocals, sr)

    # 7. Optional stereo residual / ASMR trigger mixback
    final_audio = binaural_vocals
    if residual_path is not None:
        residual_stereo, _ = load_stereo(residual_path, target_sr=sr)
        if config.start_sec > 0.0 or config.duration_sec is not None:
            residual_stereo = _slice_audio(residual_stereo, sr, start_sec=config.start_sec, duration_sec=config.duration_sec)
        n = min(len(final_audio), len(residual_stereo))
        final_audio = final_audio[:n] + residual_stereo[:n] * float(config.residual_gain)

    final_audio = soft_limit(final_audio, ceiling_db=config.ceiling_db)
    saved_path = save_audio(output_path, final_audio, sr)

    return PipelineReport(
        output_path=saved_path,
        sample_rate=sr,
        duration_sec=float(len(final_audio) / sr),
        num_chunks=len(chunks),
        chunk_shifts_ms=shifts_ms,
        chunk_correlations=correlations,
        itd_ms_p5=transfer_res.itd_ms_p5,
        itd_ms_p95=transfer_res.itd_ms_p95,
        ild_db_p5=transfer_res.ild_db_p5,
        ild_db_p95=transfer_res.ild_db_p95,
        mono_correlation=transfer_res.mono_correlation,
        intermediates_dir=inter_dir,
    )


def analyze_binaural_audio(input_path: str | Path) -> BinauralAnalysis:
    """Load stereo binaural recording and compute spatial diagnostics."""
    stereo, sr = load_stereo(input_path)
    return analyze_binaural(stereo, sr)
