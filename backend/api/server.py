from __future__ import annotations

import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from backend.services.simulation_service import default_payload, run_experiment, simulate
from backend.simulation.ofdm import run_snr_sweep


ROOT = Path(__file__).resolve().parents[2]
FRONTEND = ROOT / "frontend"


class OfdmRequestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(FRONTEND), **kwargs)

    def _send_json(self, payload, status=200):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_body(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length == 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw) if raw else {}

    def do_OPTIONS(self):
        self._send_json({"ok": True})

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/defaults":
            self._send_json(default_payload())
            return
        if parsed.path == "/api/steps":
            self._send_json(default_payload()["steps"])
            return
        if parsed.path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        try:
            body = self._read_body()
            if parsed.path == "/api/simulate":
                self._send_json(simulate(body.get("params", body)))
                return
            if parsed.path == "/api/experiment":
                self._send_json(run_experiment(body.get("experiment", "snr"), body.get("params", {})))
                return
            if parsed.path == "/api/sweep":
                params = body.get("params", {})
                points = body.get("points")
                self._send_json({"curve": run_snr_sweep(params, points)})
                return
            self._send_json({"error": "Unknown endpoint"}, 404)
        except Exception as exc:
            self._send_json({"error": str(exc)}, 500)


def run(host="127.0.0.1", port=5173):
    server = ThreadingHTTPServer((host, port), OfdmRequestHandler)
    print(f"OFDM platform running at http://{host}:{port}")
    print("API: /api/defaults, /api/simulate, /api/experiment, /api/sweep")
    server.serve_forever()

