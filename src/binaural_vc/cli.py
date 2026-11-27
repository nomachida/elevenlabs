"""Command-line interface for elevenlabs-binaural-vc."""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict

from .dsp import BinauralTransferConfig, PreprocessConfig
from .elevenlabs_client import (
    DEFAULT_OUTPUT_FORMAT,
    DEFAULT_STS_MODEL,
    ElevenLabsClient,
    ElevenLabsError,
    VoiceSettings,
)
from .pipeline import (
    ConvertConfig,
    PipelineReport,
    analyze_binaural_audio,
    convert_binaural_audio,
    extract_mono_for_vc,
    transfer_binaural_spatialization,
)
from .web_server import run_web_server


def _print_report(report: PipelineReport, as_json: bool = False) -> None:
    if as_json:
        data = asdict(report)
        data["output_path"] = str(report.output_path)
        data["intermediates_dir"] = str(report.intermediates_dir) if report.intermediates_dir else None
        print(json.dumps(data, ensure_ascii=False, indent=2))
        return

    print("=== 変換完了 ===")
    print(f"出力ファイル   : {report.output_path}")
    print(f"長さ / SR      : {report.duration_sec:.2f}s / {report.sample_rate} Hz")
    print(f"チャンク数     : {report.num_chunks}")
    shifts_str = ", ".join(f"{s:+.1f}ms" for s in report.chunk_shifts_ms)
    print(f"タイミング補正 : {shifts_str}")
    print(f"転写 ITD 範囲  : {report.itd_ms_p5:+.3f} ms 〜 {report.itd_ms_p95:+.3f} ms (5%–95%)")
    print(f"転写 ILD 範囲  : {report.ild_db_p5:+.1f} dB 〜 {report.ild_db_p95:+.1f} dB (5%–95%)")
    print(f"出力 L/R 相関  : {report.mono_correlation:+.3f}")
    if report.intermediates_dir:
        print(f"中間ファイル   : {report.intermediates_dir}")


def _add_slice_args(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--start", type=float, default=0.0, help="処理開始位置（秒）(default: 0.0)")
    parser.add_argument("--duration", type=float, default=None, help="処理する長さ（秒、テスト切り出し用）")


def _add_preprocess_args(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--hpf-hz", type=float, default=95.0, help="近接効果低減 HPF カットオフ Hz (0で無効, default: 95)")
    parser.add_argument("--clarity-db", type=float, default=2.0, help="3kHz 日本語子音明瞭化 EQ ブースト dB (default: 2.0)")
    parser.add_argument("--target-rms-db", type=float, default=-18.0, help="発話区間の目標 RMS 音量 dBFS (default: -18.0)")
    parser.add_argument(
        "--pitch-shift",
        type=float,
        default=0.0,
        help="STS 投入前の事前ピッチシフト（半音単位、例: +2.5 でターゲットの高い声域に寄せる）",
    )
    parser.add_argument("--no-whisper-level", action="store_true", help="ささやき声の事前レベル補正を無効化")


def _add_transfer_args(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--ild-strength",
        type=float,
        default=1.0,
        help="ERB帯域別 ILD（左右音量・頭部陰影差）の転写強度 0.0〜1.0 (default: 1.0)",
    )
    parser.add_argument(
        "--itd-strength",
        type=float,
        default=1.0,
        help="GCC-PHAT ITD（両耳間時間差）の転写強度 0.0〜1.0 (default: 1.0)",
    )
    parser.add_argument(
        "--restore-dynamics",
        type=float,
        default=0.7,
        help="元音源の遠近・音量エンベロープ復元強度 0.0〜1.0 (default: 0.7)",
    )
    parser.add_argument(
        "--residual",
        type=str,
        default=None,
        help="事前に UVR5 等で分離したステレオ背景音・トリガー音ファイル（最後にミックスバック）",
    )
    parser.add_argument(
        "--residual-gain",
        type=float,
        default=1.0,
        help="--residual ミックス時の音量倍率 (default: 1.0)",
    )
    parser.add_argument(
        "--max-align-ms",
        type=float,
        default=500.0,
        help="変換後タイミング同期の最大探索幅 ms (default: 500)",
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="binaural-vc",
        description="ElevenLabs Voice Changer (STS) 向けバイノーラル音声変換ツール",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    # 1. convert
    p_conv = sub.add_parser(
        "convert",
        help="バイノーラル音源を位相干渉なしでモノラル抽出 → ElevenLabs STS 変換 → ITD/ILD 再バイノーラル化",
    )
    p_conv.add_argument("input", help="入力バイノーラル音声 (2ch WAV/FLAC/MP3/M4A)")
    p_conv.add_argument("output", help="出力バイノーラル音声 (.wav / .flac / .mp3)")
    p_conv.add_argument("--voice-id", required=True, help="ElevenLabs のターゲット voice_id")
    p_conv.add_argument("--api-key", default=None, help="ElevenLabs API キー（省略時は環境変数 / .env）")
    p_conv.add_argument("--model-id", default=DEFAULT_STS_MODEL, help=f"STS モデル (default: {DEFAULT_STS_MODEL})")
    p_conv.add_argument(
        "--output-format",
        default=DEFAULT_OUTPUT_FORMAT,
        help=f"ElevenLabs API 出力形式 (例: mp3_44100_128, mp3_44100_192, pcm_44100; default: {DEFAULT_OUTPUT_FORMAT})",
    )
    p_conv.add_argument("--stability", type=float, default=0.65, help="voice_settings.stability (日本語安定推奨 0.65〜0.80, default: 0.65)")
    p_conv.add_argument("--similarity", type=float, default=0.88, help="voice_settings.similarity_boost (声色重視 0.85〜0.95, default: 0.88)")
    p_conv.add_argument("--style", type=float, default=0.05, help="voice_settings.style (0.0〜0.15 推奨, default: 0.05)")
    p_conv.add_argument("--no-speaker-boost", action="store_true", help="use_speaker_boost を無効化")
    p_conv.add_argument(
        "--remove-bg-noise",
        action="store_true",
        help="ElevenLabs 内蔵ノイズ除去を有効化（微細ノイズによる日本語誤認識を減らす）",
    )
    p_conv.add_argument("--seed", type=int, default=42, help="再現性シード値 (default: 42)")
    p_conv.add_argument(
        "--mono-method",
        choices=["aligned", "dominant", "left", "right", "average"],
        default="aligned",
        help="モノラル抽出方式 (default: aligned)",
    )
    p_conv.add_argument("--chunk-sec", type=float, default=25.0, help="目標チャンク分割長 秒 (default: 25)")
    p_conv.add_argument("--save-intermediates", default=None, help="中間 WAV ファイルを保存するディレクトリ")
    p_conv.add_argument("--mock-vc", action="store_true", help="APIを呼ばずローカル擬似変換で動作確認する")
    p_conv.add_argument("--json", action="store_true", help="結果を JSON 形式で出力")
    _add_slice_args(p_conv)
    _add_preprocess_args(p_conv)
    _add_transfer_args(p_conv)

    # 2. extract-mono (Web UI helper step 1)
    p_ext = sub.add_parser(
        "extract-mono",
        help="[Web UI 併用] 位相干渉を抑えた前処理済みモノラル WAV を抽出する",
    )
    p_ext.add_argument("input", help="入力バイノーラル音声 (2ch)")
    p_ext.add_argument("output", help="出力モノラル WAV")
    p_ext.add_argument(
        "--mono-method",
        choices=["aligned", "dominant", "left", "right", "average"],
        default="aligned",
        help="モノラル抽出方式 (default: aligned)",
    )
    p_ext.add_argument("--skip-preprocess", action="store_true", help="HPF・レベル補正・正規化をすべてスキップ")
    _add_slice_args(p_ext)
    _add_preprocess_args(p_ext)

    # 3. transfer (Web UI helper step 2)
    p_tr = sub.add_parser(
        "transfer",
        help="[Web UI 併用] 変換済みモノラル音声に元のバイノーラル空間情報 (ITD/ILD) を転写する",
    )
    p_tr.add_argument("orig_binaural", help="元のバイノーラル音声 (2ch)")
    p_tr.add_argument("converted_mono", help="ElevenLabs Web UI 等で声質変換したモノラル音声")
    p_tr.add_argument("output", help="出力バイノーラル音声 (.wav / .flac / .mp3)")
    p_tr.add_argument(
        "--mono-method",
        choices=["aligned", "dominant", "left", "right", "average"],
        default="aligned",
        help="タイミング照合用リファレンス抽出方式 (default: aligned)",
    )
    p_tr.add_argument("--json", action="store_true", help="結果を JSON 形式で出力")
    _add_slice_args(p_tr)
    _add_transfer_args(p_tr)

    # 4. analyze
    p_an = sub.add_parser(
        "analyze",
        help="バイノーラル音源の ITD / ILD / モノラル合算時の位相干渉リスクを解析する",
    )
    p_an.add_argument("input", help="解析する 2ch バイノーラル音声")
    p_an.add_argument("--json", action="store_true", help="結果を JSON 形式で出力")

    # 5. voices
    p_vo = sub.add_parser(
        "voices",
        help="ElevenLabs の利用可能ボイス一覧を検索表示する (例: --query whisper)",
    )
    p_vo.add_argument("--query", default=None, help="名前・タグ・説明の絞り込みキーワード")
    p_vo.add_argument("--api-key", default=None, help="ElevenLabs API キー")
    p_vo.add_argument("--json", action="store_true", help="JSON 形式で出力")

    # 6. web (iPhone Safari pseudo-binaural sleep agent UI)
    p_web = sub.add_parser(
        "web",
        help="iPhone Safari 向け疑似バイノーラル (HRTF) 寝落ち通話 Web アプリを起動する",
    )
    p_web.add_argument("--host", default="0.0.0.0", help="バインドアドレス (default: 0.0.0.0)")
    p_web.add_argument("--port", type=int, default=8765, help="ポート番号 (default: 8765)")
    p_web.add_argument("--cert", default=None, help="HTTPS 証明書ファイル (PEM)")
    p_web.add_argument("--key", default=None, help="HTTPS 秘密鍵ファイル (PEM)")
    p_web.add_argument("--api-key", default=None, help="Private Agent 用 signed-url 発行 API キー")

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        if args.command == "convert":
            cfg = ConvertConfig(
                voice_id=args.voice_id,
                model_id=args.model_id,
                output_format=args.output_format,
                voice_settings=VoiceSettings(
                    stability=args.stability,
                    similarity_boost=args.similarity,
                    style=args.style,
                    use_speaker_boost=not args.no_speaker_boost,
                ),
                remove_background_noise=args.remove_bg_noise,
                seed=args.seed,
                mono_method=args.mono_method,
                preprocess=PreprocessConfig(
                    hpf_hz=args.hpf_hz,
                    clarity_boost_db=args.clarity_db,
                    level_whispers=not args.no_whisper_level,
                    target_rms_db=args.target_rms_db,
                    pitch_shift_semitones=args.pitch_shift,
                ),
                chunk_sec=args.chunk_sec,
                max_chunk_sec=max(40.0, args.chunk_sec * 1.5),
                max_align_shift_ms=args.max_align_ms,
                start_sec=args.start,
                duration_sec=args.duration,
                transfer=BinauralTransferConfig(
                    ild_strength=args.ild_strength,
                    itd_strength=args.itd_strength,
                    restore_dynamics=args.restore_dynamics,
                ),
                residual_gain=args.residual_gain,
                mock_vc=args.mock_vc,
            )
            report = convert_binaural_audio(
                input_path=args.input,
                output_path=args.output,
                config=cfg,
                residual_path=args.residual,
                api_key=args.api_key,
                save_intermediates_dir=args.save_intermediates,
            )
            _print_report(report, as_json=args.json)
            return 0

        if args.command == "extract-mono":
            saved, sr, dur = extract_mono_for_vc(
                input_path=args.input,
                output_path=args.output,
                mono_method=args.mono_method,
                preprocess_cfg=PreprocessConfig(
                    hpf_hz=args.hpf_hz,
                    clarity_boost_db=args.clarity_db,
                    level_whispers=not args.no_whisper_level,
                    target_rms_db=args.target_rms_db,
                    pitch_shift_semitones=args.pitch_shift,
                ),
                skip_preprocess=args.skip_preprocess,
                start_sec=args.start,
                duration_sec=args.duration,
            )
            print(f"モノラル抽出完了: {saved} ({dur:.2f}s / {sr} Hz, method={args.mono_method})")
            return 0

        if args.command == "transfer":
            report = transfer_binaural_spatialization(
                orig_binaural_path=args.orig_binaural,
                converted_mono_path=args.converted_mono,
                output_path=args.output,
                residual_path=args.residual,
                residual_gain=args.residual_gain,
                mono_method=args.mono_method,
                max_align_shift_ms=args.max_align_ms,
                transfer_cfg=BinauralTransferConfig(
                    ild_strength=args.ild_strength,
                    itd_strength=args.itd_strength,
                    restore_dynamics=args.restore_dynamics,
                ),
                start_sec=args.start,
                duration_sec=args.duration,
            )
            _print_report(report, as_json=args.json)
            return 0

        if args.command == "analyze":
            res = analyze_binaural_audio(args.input)
            if args.json:
                print(json.dumps(asdict(res), ensure_ascii=False, indent=2))
            else:
                print("=== バイノーラル解析レポート ===")
                print(f"長さ / SR            : {res.duration_sec:.2f}s / {res.sample_rate} Hz")
                print(f"RMS (L / R)          : {res.rms_left_db:.1f} dBFS / {res.rms_right_db:.1f} dBFS")
                print(f"全体 ILD (L - R)     : {res.overall_ild_db:+.1f} dB")
                print(f"動的 ILD 範囲 (5-95%): {res.ild_db_p5:+.1f} dB 〜 {res.ild_db_p95:+.1f} dB")
                print(f"動的 ITD 範囲 (5-95%): {res.itd_ms_p5:+.3f} ms 〜 {res.itd_ms_p95:+.3f} ms")
                print(f"L/R 相関係数         : {res.lr_correlation:+.3f}")
                print(f"単純モノ化高域損失   : {res.hf_mono_comb_loss_db:+.2f} dB (>2kHz)")
                if res.hf_mono_comb_loss_db > 2.5:
                    print("推奨                 : 位相干渉リスクが高いため --mono-method aligned または dominant を推奨")
                else:
                    print("推奨                 : --mono-method aligned で安定して抽出可能です")
            return 0

        if args.command == "voices":
            client = ElevenLabsClient(api_key=args.api_key)
            voices = client.list_voices(query=args.query)
            if args.json:
                print(json.dumps([asdict(v) for v in voices], ensure_ascii=False, indent=2))
            else:
                if not voices:
                    print("該当するボイスが見つかりませんでした。")
                    return 0
                for v in voices:
                    labels = ", ".join(f"{k}={val}" for k, val in v.labels.items())
                    print(f"{v.voice_id}  |  {v.name} ({v.category})  [{labels}]")
            return 0

        if args.command == "web":
            run_web_server(
                host=args.host,
                port=args.port,
                api_key=args.api_key,
                cert_file=args.cert,
                key_file=args.key,
            )
            return 0

    except (ElevenLabsError, FileNotFoundError, ValueError, RuntimeError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
