"""ElevenLabs Speech-to-Speech (Voice Changer) HTTP client."""

from __future__ import annotations

import json
import os
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import httpx
import numpy as np
from scipy.signal import resample_poly

from .audio_io import decode_audio_bytes, encode_wav_bytes

DEFAULT_BASE_URL = "https://api.elevenlabs.io"
DEFAULT_STS_MODEL = "eleven_multilingual_sts_v2"
DEFAULT_OUTPUT_FORMAT = "mp3_44100_128"


@dataclass
class VoiceSettings:
    """ElevenLabs voice_settings JSON payload for Speech-to-Speech."""

    stability: float = 0.45
    similarity_boost: float = 0.78
    style: float = 0.0
    use_speaker_boost: bool = True

    def to_json(self) -> str:
        return json.dumps(asdict(self))


@dataclass
class VoiceInfo:
    """Summary of an ElevenLabs voice entry."""

    voice_id: str
    name: str
    category: str
    labels: dict[str, str]
    description: str


class ElevenLabsError(RuntimeError):
    """Error returned by the ElevenLabs API."""


def load_api_key(explicit_key: str | None = None, env_file: str | Path = ".env") -> str:
    """Resolve ELEVENLABS_API_KEY from argument, environment, or local .env file."""
    if explicit_key:
        return explicit_key.strip()

    env_val = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if env_val:
        return env_val

    path = Path(env_file)
    if path.exists():
        for raw_line in path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            if key.strip() == "ELEVENLABS_API_KEY":
                cleaned = value.strip().strip('"').strip("'")
                if cleaned and cleaned != "your_api_key_here":
                    return cleaned

    raise ElevenLabsError(
        "ELEVENLABS_API_KEY が設定されていません。"
        "環境変数に設定するか、.env ファイルを作成するか、--api-key オプションで指定してください。"
    )


class ElevenLabsClient:
    """Minimal, transparent HTTP client for ElevenLabs Voice Changer & Voices endpoints."""

    def __init__(
        self,
        api_key: str | None = None,
        base_url: str = DEFAULT_BASE_URL,
        timeout_sec: float = 180.0,
        max_retries: int = 3,
    ) -> None:
        self.api_key = load_api_key(api_key)
        self.base_url = base_url.rstrip("/")
        self.timeout_sec = timeout_sec
        self.max_retries = max_retries

    def _headers(self) -> dict[str, str]:
        return {"xi-api-key": self.api_key}

    def list_voices(self, query: str | None = None) -> list[VoiceInfo]:
        """List available voices from GET /v1/voices, optionally filtered by keyword."""
        url = f"{self.base_url}/v1/voices"
        with httpx.Client(timeout=self.timeout_sec) as client:
            resp = client.get(url, headers=self._headers())
        if resp.status_code >= 400:
            raise ElevenLabsError(f"GET /v1/voices failed ({resp.status_code}): {resp.text[:300]}")

        payload = resp.json()
        voices: list[VoiceInfo] = []
        q = query.lower().strip() if query else None

        for item in payload.get("voices", []):
            info = VoiceInfo(
                voice_id=str(item.get("voice_id", "")),
                name=str(item.get("name", "")),
                category=str(item.get("category", "")),
                labels={str(k): str(v) for k, v in (item.get("labels") or {}).items()},
                description=str(item.get("description") or ""),
            )
            if q:
                haystack = " ".join(
                    [info.name, info.category, info.description, " ".join(info.labels.values())]
                ).lower()
                if q not in haystack:
                    continue
            voices.append(info)

        return voices

    def speech_to_speech(
        self,
        audio_mono: np.ndarray,
        sr: int,
        voice_id: str,
        model_id: str = DEFAULT_STS_MODEL,
        output_format: str = DEFAULT_OUTPUT_FORMAT,
        voice_settings: VoiceSettings | None = None,
        remove_background_noise: bool = False,
        seed: int | None = 42,
    ) -> tuple[np.ndarray, int]:
        """Convert mono float32 audio via POST /v1/speech-to-speech/{voice_id}."""
        wav_bytes = encode_wav_bytes(audio_mono, sr)
        url = f"{self.base_url}/v1/speech-to-speech/{voice_id}"
        params = {"output_format": output_format}

        data: dict[str, Any] = {
            "model_id": model_id,
            "remove_background_noise": "true" if remove_background_noise else "false",
            "file_format": "other",
        }
        if voice_settings is not None:
            data["voice_settings"] = voice_settings.to_json()
        if seed is not None:
            data["seed"] = str(int(seed))

        files = {"audio": ("input.wav", wav_bytes, "audio/wav")}

        last_err: Exception | None = None
        for attempt in range(1, self.max_retries + 1):
            try:
                with httpx.Client(timeout=self.timeout_sec) as client:
                    resp = client.post(
                        url,
                        headers=self._headers(),
                        params=params,
                        data=data,
                        files=files,
                    )

                if resp.status_code == 200:
                    return decode_audio_bytes(resp.content, output_format=output_format)

                if resp.status_code in {429, 500, 502, 503, 504} and attempt < self.max_retries:
                    time.sleep(1.5 * (2 ** (attempt - 1)))
                    continue

                hint = ""
                if resp.status_code in {402, 403} and output_format != "mp3_44100_128":
                    hint = (
                        "\nヒント: pcm_44100 は Pro プラン以上、mp3_44100_192 は Creator プラン以上が必要です。"
                        " --output-format mp3_44100_128 を試してください。"
                    )
                raise ElevenLabsError(
                    f"ElevenLabs STS API error ({resp.status_code}): {resp.text[:400]}{hint}"
                )
            except httpx.HTTPError as exc:
                last_err = exc
                if attempt < self.max_retries:
                    time.sleep(1.5 * (2 ** (attempt - 1)))
                    continue
                raise ElevenLabsError(f"Network error calling ElevenLabs API: {exc}") from exc

        raise ElevenLabsError(f"ElevenLabs STS API failed after retries: {last_err}")


class MockVoiceConverter:
    """Local offline mock voice converter for dry-runs and testing without API credits.

    Simulates a different voice timbre (subtle spectral tilt / pitch perturbation) and
    adds a realistic 25ms leading silence offset to exercise the alignment pipeline.
    """

    def __init__(self, simulated_delay_ms: float = 25.0, pitch_ratio: float = 1.08) -> None:
        self.simulated_delay_ms = simulated_delay_ms
        self.pitch_ratio = pitch_ratio

    def speech_to_speech(
        self,
        audio_mono: np.ndarray,
        sr: int,
        voice_id: str = "mock",
        **_: Any,
    ) -> tuple[np.ndarray, int]:
        n = len(audio_mono)
        # Apply gentle pitch/timbre change while keeping duration intact via STFT phase/bin warp
        # Keep it lightweight: slight high-shelf brightness + micro formant-like warp
        spec = np.fft.rfft(audio_mono.astype(np.float64))
        freqs = np.fft.rfftfreq(n, d=1.0 / sr)
        tilt = 1.0 + 0.25 * np.tanh((freqs - 1500.0) / 1200.0)
        warped = np.fft.irfft(spec * tilt, n=n).astype(np.float32)

        # Simulate API leading padding (e.g. 25ms)
        pad_samples = max(0, int(round(self.simulated_delay_ms * 1e-3 * sr)))
        if pad_samples > 0:
            warped = np.concatenate([np.zeros(pad_samples, dtype=np.float32), warped])

        # Normalize slight gain change as APIs often output at a different loudness
        peak = float(np.max(np.abs(warped))) + 1e-12
        if peak > 1e-6:
            warped = warped * (0.7 / peak)
        return warped.astype(np.float32), sr
