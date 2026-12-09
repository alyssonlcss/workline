# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietário e confidencial. Uso não autorizado é proibido.

"""
Servidor HTTP local 100% offline de rotas reais usando Valhalla (pyvalhalla).
Usa apenas a biblioteca padrão do Python + pyvalhalla (C++ nativo, sem Java/Docker).

Uso:
  python routing-server.py --port 8989 --config <caminho/valhalla-config.json>
"""

import argparse
import json
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from valhalla import Actor


def create_handler(actor: Actor, actor_lock: threading.Lock):
    class RoutingHandler(BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            # Silencia logs por requisição para manter o stdout limpo
            return

        def _send_json(self, status_code: int, payload: dict):
            body = json.dumps(payload).encode("utf-8")
            self.send_response(status_code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/health":
                self._send_json(200, {"status": "ok", "engine": "valhalla-python"})
                return
            self._send_json(404, {"error": "Not found"})

        def do_POST(self):
            if self.path != "/route-batch":
                self._send_json(404, {"error": "Not found"})
                return

            try:
                content_length = int(self.headers.get("Content-Length", "0"))
                raw_body = self.rfile.read(content_length)
                data = json.loads(raw_body.decode("utf-8"))
                pairs = data.get("pairs", [])
                time_factor = float(data.get("timeFactor", 1.0))
                if time_factor <= 0:
                    time_factor = 1.0

                durations = {}
                for pair in pairs:
                    key = pair.get("key")
                    if not key:
                        continue
                    try:
                        req = {
                            "locations": [
                                {"lat": float(pair["lat1"]), "lon": float(pair["lon1"])},
                                {"lat": float(pair["lat2"]), "lon": float(pair["lon2"])},
                            ],
                            "costing": "auto",
                            "directions_type": "none",
                        }
                        with actor_lock:
                            result = actor.route(req)
                        seconds = result.get("trip", {}).get("summary", {}).get("time")
                        if isinstance(seconds, (int, float)) and seconds >= 0:
                            mins = max(1, round((seconds / 60.0) * time_factor))
                            durations[key] = int(mins)
                        else:
                            durations[key] = None
                    except Exception:
                        durations[key] = None

                self._send_json(200, {"durations": durations})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})

    return RoutingHandler


def main():
    parser = argparse.ArgumentParser(description="WorkLine Offline Python Routing Server")
    parser.add_argument("--port", type=int, default=8989)
    parser.add_argument("--host", type=str, default="127.0.0.1")
    parser.add_argument("--config", type=str, required=True)
    args = parser.parse_args()

    config_path = Path(args.config).resolve()
    if not config_path.exists():
        print(f"[RoutingServer] Configuração não encontrada: {config_path}", file=sys.stderr)
        sys.exit(1)

    actor = Actor(str(config_path))
    actor_lock = threading.Lock()
    server = ThreadingHTTPServer((args.host, args.port), create_handler(actor, actor_lock))
    print(f"[RoutingServer] Valhalla Python pronto em http://{args.host}:{args.port}", flush=True)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
