# ElevenLabs Binaural Voice Changer & Tips

バイノーラル録音（KU100 / 3Dio 等の 2ch 立体音響）の空間定位（**ITD / ILD / 距離感**）を壊さずに、**ElevenLabs Voice Changer（Speech-to-Speech）** で別の声へ変換するための実践ツール＆Tips プロジェクトです。

## ドキュメント

- [バイノーラル録音音源を ElevenLabs で別の声に変換するための先行事例と Tips](./tips/binaural-voice-conversion.md)

---

## ツール：`binaural-vc`

ElevenLabs STS はモノラル処理前提のため、バイノーラル音源をそのまま通すと立体感が消えたり、L/R 個別変換で位相崩壊が起きたりします。`binaural-vc` は以下のパイプラインを自動化します：

1. **位相干渉を避けたモノラル抽出**（フレーム別 GCC-PHAT 時間アライメント加算 / 優勢チャンネル選択）
2. **STS 向け前処理**（近接効果を抑えるゼロ位相 HPF、ささやき声のソフトレベル補正、無音区間での自動チャンク分割）
3. **ElevenLabs Voice Changer API 変換**（`eleven_multilingual_sts_v2`、リトライ対応、ローカル `--mock-vc` 動作確認モード付き）
4. **エンベロープ相互相関による精密タイミング同期**（API 出力の前後無音や数 ms〜数十 ms ズレを自動補正）
5. **バイノーラル空間情報の自動再転写**（28 帯域 ERB 周波数別 ILD + GCC-PHAT 動的 ITD 時間領域 3 次補間遅延 + 遠近ダイナミクス復元 + 事前分離済みステレオ環境音ミックスバック）

### セットアップ

Python 3.10+（MP3 / M4A 入出力を使う場合は FFmpeg）が必要です。

```powershell
# 仮想環境を作成・有効化
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# インストール
pip install -e ".[dev]"

# API キーを設定（.env.example をコピーして編集）
Copy-Item .env.example .env
```

---

### 使い方

#### 1. まずはバイノーラル音源を解析する（API クレジット消費なし）

```powershell
binaural-vc analyze input_binaural.wav
```

左右の RMS・動的 ITD / ILD 範囲・単純モノラル化時の高域コムフィルタ損失リスクを表示します。

#### 2. 利用可能な ElevenLabs ボイスを検索する

```powershell
binaural-vc voices --query whisper
```

#### 3. フル自動変換（API 連携）

```powershell
# まずは 25 秒だけお試し変換して声質・日本語精度を確認（約 400 クレジット）
binaural-vc convert input_binaural.wav test_25s.wav `
  --voice-id YOUR_VOICE_ID `
  --start 10 --duration 25 `
  --mono-method dominant `
  --pitch-shift 2.5 `
  --stability 0.70 --similarity 0.92 --style 0.10 `
  --remove-bg-noise

# 本番（全体）変換
binaural-vc convert input_binaural.wav output_binaural.wav `
  --voice-id YOUR_VOICE_ID `
  --model-id eleven_multilingual_sts_v2 `
  --output-format mp3_44100_128 `
  --chunk-sec 25 `
  --stability 0.70 --similarity 0.92 --style 0.10 `
  --seed 42
```

- **日本語の明瞭度・声色寄せのポイント**:
  - デフォルトで**発話区間のアクティブ RMS 正規化（`-18 dBFS`）＋ソフトリミッタ＋3kHz 子音明瞭化 EQ**を行い、リップノイズ等に引っ張られて入力が小さくなりすぎるのを防ぎます。
  - 元話者とターゲットボイスの声の高さが違う場合は `--pitch-shift +2.5`（半音単位）で事前ピッチ合わせをすると、ターゲットの声色にぐっと近づきます。
  - `--chunk-sec 25` の短めチャンク分割と `--stability 0.65〜0.75` が日本語の発音崩れ抑制に有効です。

- **Pro プラン以上で高音質 WAV 取得する場合**: `--output-format pcm_44100`（Creator 以上は `mp3_44100_192`）
- **UVR5 等で事前に分離した背景・耳かき音（ステレオ）を戻す場合**:
  ```powershell
  binaural-vc convert vocal_binaural.wav final_mix.wav `
    --voice-id YOUR_VOICE_ID `
    --residual bg_triggers_binaural.wav `
    --residual-gain 1.0 `
    --save-intermediates ./work_stems
  ```
- **クレジットを使わずローカルでパイプライン全体を試す場合**:
  ```powershell
  binaural-vc convert input_binaural.wav test_out.wav --voice-id mock --mock-vc
  ```

#### 4. ElevenLabs Web UI と併用する 2 ステップ方式

Web UI で試聴・リテイクしながら声質変換したい場合にも使えます。

```powershell
# Step 1: 位相干渉を避けた前処理済みモノラル WAV を抽出（これを Web UI にアップロード）
binaural-vc extract-mono input_binaural.wav for_webui_mono.wav

# Step 2: Web UI からダウンロードした変換済み音声に、元のバイノーラル空間情報を転写
binaural-vc transfer input_binaural.wav downloaded_from_webui.mp3 output_binaural.wav
```

---

#### 5. iPhone Safari 向け「疑似バイノーラル（HRTF）寝落ち通話 Web アプリ」

`web/` に ElevenLabs Agents（Conversational AI）のリアルタイム音声を Web Audio API の **HRTF 立体音響（`PannerNode`）＋近接 EQ＋部屋の響き** で疑似バイノーラル再生する iPhone Safari 向けダーク UI アプリを同梱しています。

- **ローカル（PC）で動作確認する場合**：
  ```powershell
  binaural-vc web --port 8765
  # ブラウザで http://localhost:8765/ を開く（「立体音響テスト（無料）」でまず HRTF を体感可能）
  ```
- **iPhone の Safari から使う場合（HTTPS 必須）**：
  - `web/` フォルダごと **Netlify Drop / Cloudflare Pages / GitHub Pages** などの無料静的 HTTPS ホスティングに置くだけで、PC を起動せず iPhone 単体で使えます（`agent_id` は画面内または `?agent_id=...` で変更可能）。
  - Safari で開いて共有メニュー → **「ホーム画面に追加」** すると専用アプリのように使えます。

---

### テスト実行

```powershell
pytest -v
```

### ディレクトリ構成

```text
├── README.md
├── pyproject.toml
├── .env.example
├── tips/
│   └── binaural-voice-conversion.md   # 先行事例と Tips まとめ
├── src/binaural_vc/
│   ├── audio_io.py                    # WAV/FLAC/MP3 入出力・リサンプル・ソフトリミッタ
│   ├── elevenlabs_client.py           # ElevenLabs STS / Voices クライアント + Mock
│   ├── pipeline.py                    # 自動変換・Web UI 補助パイプライン
│   ├── cli.py                         # CLI (convert / extract-mono / transfer / analyze / voices)
│   └── dsp/
│       ├── mono_extract.py            # 位相干渉回避モノラル抽出・GCC-PHAT ITD 推定
│       ├── preprocess.py              # HPF・ささやきレベル補正・無音分割チャンク＆結合
│       ├── align.py                   # エンベロープ相互相関タイミング同期
│       └── binaural_transfer.py       # ERB帯域 ILD + 動的 ITD 転写・バイノーラル解析
└── tests/
    ├── test_dsp.py
    └── test_pipeline_and_cli.py
```
