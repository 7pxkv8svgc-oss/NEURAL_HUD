#!/usr/bin/env python3
"""Optional stdlib-only HTTP + SSE relay for Connectome HUD.

Serves static files from ../src, accepts JSON messages via POST /event
(also accepts /state and /topology), and broadcasts them to connected
browser clients over GET /events (Server-Sent Events).

Usage:
    python examples/server.py --port 8080
Then open:
    http://localhost:8080/?sse=http://localhost:8080/events
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import queue
import threading
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT_DIR / "src"

_lock = threading.Lock()
_clients: list[queue.Queue[str]] = []
_last_topology: str | None = None


def _broadcast(payload: dict[str, Any]) -> int:
    global _last_topology
    raw = json.dumps(payload, separators=(",", ":"))
    with _lock:
        if payload.get("type") == "topology":
            _last_topology = raw
        dead: list[queue.Queue[str]] = []
        for q in _clients:
            try:
                q.put_nowait(raw)
            except queue.Full:
                dead.append(q)
        for q in dead:
            _clients.remove(q)
        return len(_clients)


class ConnectomeHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(SRC_DIR), **kwargs)

    def log_message(self, format: str, *args: Any) -> None:
        print(f"[connectome-server] {format % args}")

    def _send_cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self._send_cors()
        self.end_headers()

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0]
        if path == "/events":
            self._handle_sse()
            return
        if path == "/health":
            body = b'{"ok":true}'
            self.send_response(HTTPStatus.OK)
            self._send_cors()
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def do_POST(self) -> None:
        path = self.path.split("?", 1)[0]
        if path not in ("/event", "/state", "/topology"):
            self.send_error(HTTPStatus.NOT_FOUND, "Unknown endpoint")
            return
        length = int(self.headers.get("Content-Length", "0"))
        raw_body = self.rfile.read(length) if length > 0 else b"{}"
        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        if not isinstance(payload, dict):
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "JSON body must be an object"})
            return

        if "type" not in payload:
            payload["type"] = path.lstrip("/")

        if payload["type"] not in ("topology", "state", "event"):
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "type must be topology, state, or event"})
            return

        count = _broadcast(payload)
        self._send_json(HTTPStatus.OK, {"ok": True, "type": payload["type"], "clients": count})

    def _send_json(self, status: HTTPStatus, data: dict[str, Any]) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self._send_cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _handle_sse(self) -> None:
        self.send_response(HTTPStatus.OK)
        self._send_cors()
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.end_headers()

        q: queue.Queue[str] = queue.Queue(maxsize=128)
        with _lock:
            _clients.append(q)
            initial = _last_topology

        try:
            if initial:
                self.wfile.write(f"data: {initial}\n\n".encode("utf-8"))
                self.wfile.flush()
            while True:
                try:
                    msg = q.get(timeout=15.0)
                    self.wfile.write(f"data: {msg}\n\n".encode("utf-8"))
                    self.wfile.flush()
                except queue.Empty:
                    self.wfile.write(b": keepalive\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            with _lock:
                if q in _clients:
                    _clients.remove(q)


def main() -> None:
    mimetypes.add_type("application/javascript", ".js")
    parser = argparse.ArgumentParser(description="Connectome HUD SSE relay server (stdlib only)")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), ConnectomeHandler)
    print(f"Serving {SRC_DIR} at http://{args.host}:{args.port}/")
    print(f"Live SSE viewer: http://{args.host}:{args.port}/?sse=http://{args.host}:{args.port}/events")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down.")


if __name__ == "__main__":
    main()
