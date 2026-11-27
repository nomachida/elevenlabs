"""End-to-end tests for ElevenLabs client, pipeline orchestration, and CLI commands."""

from __future__ import annotations

import json
from pathlib import Path
from unittest.mock import patch

import httpx
import numpy as np

from binaural_vc.audio_io import load_mono, load_stereo, save_audio
from binaural_vc.cli import main as cli_main
from binaural_vc.dsp.binaural_transfer import apply_time_varying_itd
from binaural_vc.elevenlabs_client import ElevenLabsClient, VoiceSettings


def _create_binaural_wav(path: Path, sr: int = 44100, duration: float = 2.0) -> Path:
    rng = np.random.default_rng(7)
    n = int(sr * duration)
    t = np.arange(n, dtype=np.float64) / sr
    syllables = 0.5 * (1.0 + np.sin(2.0 * np.pi * 3.0 * t))
    sig = (0.5 * np.sin(2.0 * np.pi * 220.0 * t) + 0.3 * np.sin(2.0 * np.pi * 660.0 * t) + 0.2 * rng.standard_normal(n)) * syllables
    sig = (sig / (np.max(np.abs(sig)) + 1e-8) * 0.5).astype(np.float32)

    # Pan Left -> Right smoothly with ITD +0.4ms -> -0.4ms
    pos = np.linspace(0.0, 1.0, n)
    raw_l = (sig * (1.0 - 0.8 * pos)).astype(np.float32)
    raw_r = (sig * (0.2 + 0.8 * pos)).astype(np.float32)
    itd = ((1.0 - 2.0 * pos) * 0.0004 * sr).astype(np.float64)
    l_ch, r_ch = apply_time_varying_itd(raw_l, raw_r, itd)
    stereo = np.stack([l_ch, r_ch], axis=1)
    return save_audio(path, stereo, sr)


def test_cli_convert_mock_and_intermediates(tmp_path: Path, capsys) -> None:
    in_wav = _create_binaural_wav(tmp_path / "binaural_in.wav")
    out_wav = tmp_path / "binaural_out.wav"
    inter_dir = tmp_path / "intermediates"

    rc = cli_main(
        [
            "convert",
            str(in_wav),
            str(out_wav),
            "--voice-id",
            "test_voice_123",
            "--mock-vc",
            "--save-intermediates",
            str(inter_dir),
            "--json",
        ]
    )
    assert rc == 0
    captured = capsys.readouterr()
    payload = json.loads(captured.out)
    assert payload["num_chunks"] == 1
    assert abs(payload["chunk_shifts_ms"][0] - 25.0) < 3.0  # MockVoiceConverter adds 25ms delay
    assert out_wav.exists()
    assert (inter_dir / "01_extracted_mono.wav").exists()
    assert (inter_dir / "02_preprocessed_mono.wav").exists()
    assert (inter_dir / "03_converted_aligned_mono.wav").exists()
    assert (inter_dir / "04_binaural_vocals.wav").exists()

    out_stereo, sr = load_stereo(out_wav)
    assert sr == 44100
    assert out_stereo.shape[1] == 2


def test_cli_webui_extract_and_transfer_with_residual(tmp_path: Path) -> None:
    orig_wav = _create_binaural_wav(tmp_path / "orig.wav")
    mono_for_web = tmp_path / "for_webui.wav"
    out_mp3 = tmp_path / "final_binaural.mp3"

    # Step 1: extract-mono
    assert cli_main(["extract-mono", str(orig_wav), str(mono_for_web)]) == 0
    mono_audio, sr = load_mono(mono_for_web)
    assert sr == 44100

    # Simulate ElevenLabs Web UI output with 30ms extra leading silence
    pad = int(0.03 * sr)
    web_out = np.concatenate([np.zeros(pad, dtype=np.float32), mono_audio * 0.8])
    web_out_path = save_audio(tmp_path / "from_webui.wav", web_out, sr)

    # Create a subtle stereo ambient residual track
    orig_stereo, _ = load_stereo(orig_wav)
    residual = np.zeros_like(orig_stereo)
    residual[:, 0] = 0.01 * np.sin(2.0 * np.pi * 1000.0 * np.arange(len(orig_stereo)) / sr)
    residual_path = save_audio(tmp_path / "residual.wav", residual, sr)

    # Step 2: transfer + residual mixback + MP3 encode via FFmpeg
    rc = cli_main(
        [
            "transfer",
            str(orig_wav),
            str(web_out_path),
            str(out_mp3),
            "--residual",
            str(residual_path),
            "--residual-gain",
            "0.8",
        ]
    )
    assert rc == 0
    assert out_mp3.exists()
    final_stereo, final_sr = load_stereo(out_mp3)
    assert final_sr == 44100
    assert final_stereo.shape[1] == 2


def test_cli_analyze(tmp_path: Path, capsys) -> None:
    in_wav = _create_binaural_wav(tmp_path / "analyze_in.wav")
    rc = cli_main(["analyze", str(in_wav), "--json"])
    assert rc == 0
    data = json.loads(capsys.readouterr().out)
    assert data["sample_rate"] == 44100
    assert data["itd_ms_p95"] > 0.1
    assert data["itd_ms_p5"] < -0.1


def test_cli_subclip_slicing(tmp_path: Path, capsys) -> None:
    in_wav = _create_binaural_wav(tmp_path / "slice_in.wav", duration=3.0)
    out_wav = tmp_path / "slice_out.wav"
    rc = cli_main(
        [
            "convert",
            str(in_wav),
            str(out_wav),
            "--voice-id",
            "mock",
            "--mock-vc",
            "--start",
            "0.5",
            "--duration",
            "1.0",
            "--json",
        ]
    )
    assert rc == 0
    payload = json.loads(capsys.readouterr().out)
    assert abs(payload["duration_sec"] - 1.0) < 0.02


def test_elevenlabs_client_pcm_and_request_params() -> None:
    sr = 44100
    fake_pcm = (np.sin(2.0 * np.pi * 440.0 * np.arange(4410) / sr) * 16000).astype("<i2").tobytes()
    captured_requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(request)
        if request.url.path.endswith("/v1/voices"):
            return httpx.Response(
                200,
                json={
                    "voices": [
                        {
                            "voice_id": "v_whisper",
                            "name": "Soft Whisper JP",
                            "category": "premade",
                            "labels": {"style": "whisper", "accent": "japanese"},
                            "description": "ASMR soft voice",
                        },
                        {
                            "voice_id": "v_loud",
                            "name": "Trailer Announcer",
                            "category": "premade",
                            "labels": {"style": "epic"},
                            "description": "Loud announcer",
                        },
                    ]
                },
            )
        return httpx.Response(200, content=fake_pcm, headers={"content-type": "application/octet-stream"})

    transport = httpx.MockTransport(handler)
    real_client_cls = httpx.Client

    def patched_client(*args, **kwargs):
        kwargs["transport"] = transport
        return real_client_cls(*args, **kwargs)

    with patch("binaural_vc.elevenlabs_client.httpx.Client", side_effect=patched_client):
        client = ElevenLabsClient(api_key="sk_test_dummy")

        # 1. Voices search
        voices = client.list_voices(query="whisper")
        assert len(voices) == 1
        assert voices[0].voice_id == "v_whisper"

        # 2. Speech-to-Speech request + raw PCM decoding
        mono_in = np.zeros(4410, dtype=np.float32)
        out_audio, out_sr = client.speech_to_speech(
            audio_mono=mono_in,
            sr=sr,
            voice_id="v_whisper",
            model_id="eleven_multilingual_sts_v2",
            output_format="pcm_44100",
            voice_settings=VoiceSettings(stability=0.4, similarity_boost=0.8),
            remove_background_noise=False,
            seed=123,
        )
        assert out_sr == 44100
        assert len(out_audio) == 4410
        assert float(np.max(np.abs(out_audio))) > 0.4

        sts_req = captured_requests[-1]
        assert sts_req.headers["xi-api-key"] == "sk_test_dummy"
        assert sts_req.url.params["output_format"] == "pcm_44100"
        body_text = sts_req.content.decode("latin1")
        assert "eleven_multilingual_sts_v2" in body_text
        assert "remove_background_noise" in body_text
        assert "123" in body_text


def test_web_server_serves_binaural_app() -> None:
    import threading

    from binaural_vc.web_server import create_server

    server = create_server(host="127.0.0.1", port=0)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        r_html = httpx.get(f"http://127.0.0.1:{port}/index.html", timeout=5.0)
        assert r_html.status_code == 200
        assert "Binaural Sleep Agent" in r_html.text
        assert "agentIdInput" in r_html.text

        r_js = httpx.get(f"http://127.0.0.1:{port}/app.js", timeout=5.0)
        assert r_js.status_code == 200
        assert "createChannelMerger(2)" in r_js.text
    finally:
        server.shutdown()
        server.server_close()
