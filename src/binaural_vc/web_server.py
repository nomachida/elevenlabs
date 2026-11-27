"""Lightweight HTTP/HTTPS server for the pseudo-binaural ElevenLabs Agents web client."""

from __future__ import annotations

import json
import ssl
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import httpx

from .elevenlabs_client import DEFAULT_BASE_URL, ElevenLabsError, load_api_key


def default_web_dir() -> Path:
    """Locate the repository `web/` directory relative to the package or CWD."""
    candidates = [
        Path.cwd() / "web",
        Path(__file__).resolve().parents[2] / "web",
    ]
    for path in candidates:
        if (path / "index.html").exists():
            return path
    raise FileNotFoundError("web/index.html が見つかりません。")


class BinauralWebHandler(SimpleHTTPRequestHandler):
    """Serves static `web/` assets and optional `/api/signed-url` for private agents."""

    def __init__(self, *args, directory: str, api_key: str | None = None, **kwargs) -> None:
        self._explicit_api_key = api_key
        super().__init__(*args, directory=directory, **kwargs)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/signed-url":
            self._handle_signed_url(parsed.query)
            return
        super().do_GET()

    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _handle_signed_url(self, query_string: str) -> None:
        params = parse_qs(query_string)
        agent_id = (params.get("agent_id") or [""])[0].strip()
        if not agent_id:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "agent_id is required"})
            return

        try:
            api_key = load_api_key(self._explicit_api_key)
        except ElevenLabsError:
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "No API key configured; use public agent WebSocket"})
            return

        url = f"{DEFAULT_BASE_URL}/v1/convai/conversation/get-signed-url"
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.get(url, params={"agent_id": agent_id}, headers={"xi-api-key": api_key})
            if resp.status_code == 200:
                self._send_json(HTTPStatus.OK, resp.json())
            else:
                self._send_json(
                    HTTPStatus.BAD_GATEWAY,
                    {"error": f"ElevenLabs returned {resp.status_code}", "detail": resp.text[:300]},
                )
        except httpx.HTTPError as exc:
            self._send_json(HTTPStatus.BAD_GATEWAY, {"error": str(exc)})


def create_server(
    host: str = "0.0.0.0",
    port: int = 8765,
    web_dir: str | Path | None = None,
    api_key: str | None = None,
    cert_file: str | Path | None = None,
    key_file: str | Path | None = None,
) -> ThreadingHTTPServer:
    """Create a ThreadingHTTPServer serving the pseudo-binaural web app."""
    directory = str(Path(web_dir) if web_dir else default_web_dir())
    handler = partial(BinauralWebHandler, directory=directory, api_key=api_key)
    server = ThreadingHTTPServer((host, port), handler)

    if cert_file and key_file:
        ssl_ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ssl_ctx.load_cert_chain(certfile=str(cert_file), keyfile=str(key_file))
        server.socket = ssl_ctx.wrap_socket(server.socket, server_side=True)

    return server


def run_web_server(
    host: str = "0.0.0.0",
    port: int = 8765,
    web_dir: str | Path | None = None,
    api_key: str | None = None,
    cert_file: str | Path | None = None,
    key_file: str | Path | None = None,
) -> None:
    """Run the pseudo-binaural web server until interrupted."""
    server = create_server(
        host=host,
        port=port,
        web_dir=web_dir,
        api_key=api_key,
        cert_file=cert_file,
        key_file=key_file,
    )
    scheme = "https" if (cert_file and key_file) else "http"
    print(f"=== Binaural Sleep Agent Web Server ===")
    print(f"PC ローカル確認 : {scheme}://localhost:{port}/")
    print(f"配信フォルダ    : {Path(web_dir) if web_dir else default_web_dir()}")
    if scheme == "http":
        print("※ iPhone Safari でマイクを使うには、web/ を GitHub Pages / Cloudflare Pages / Netlify 等の HTTPS に置くか、")
        print("   Cloudflare Tunnel / HTTPS 証明書 (--cert, --key) 経由で開いてください。")
    print("終了するには Ctrl+C を押してください。")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nサーバーを停止しました。")
    finally:
        server.server_close()
