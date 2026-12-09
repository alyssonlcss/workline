# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietário e confidencial. Uso não autorizado é proibido.

"""
Thread HTTP embutida no processo do launcher desktop para servir rotas offline
via Valhalla (pyvalhalla) sem precisar subir um segundo processo Python.
"""

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class EmbeddedValhallaServer:
    def __init__(self, host: str, port: int, config_path: Path):
        self.host = host
        self.port = port
        self.config_path = config_path
        self._server: ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None

    def start(self) -> bool:
        if not self.config_path.exists():
            return False

        try:
            from valhalla import Actor
        except Exception:
            return False

        prev_cwd = Path.cwd()
        try:
            import os
            os.chdir(str(self.config_path.parent))
            actor = Actor(str(self.config_path))
        except Exception:
            return False
        finally:
            try:
                import os
                os.chdir(str(prev_cwd))
            except Exception:
                pass

        actor_lock = threading.Lock()

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, format, *args):
                return

            def _send_json(self, code: int, payload: dict):
                body = json.dumps(payload).encode("utf-8")
                self.send_response(code)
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
                    length = int(self.headers.get("Content-Length", "0"))
                    data = json.loads(self.rfile.read(length).decode("utf-8"))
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
                                durations[key] = int(max(1, round((seconds / 60.0) * time_factor)))
                            else:
                                durations[key] = None
                        except Exception:
                            durations[key] = None

                    self._send_json(200, {"durations": durations})
                except Exception as exc:
                    self._send_json(400, {"error": str(exc)})

        self._server = ThreadingHTTPServer((self.host, self.port), Handler)
        self._thread = threading.Thread(target=self._server.serve_forever, daemon=True)
        self._thread.start()
        return True

    def stop(self) -> None:
        if self._server:
            try:
                self._server.shutdown()
                self._server.server_close()
            except Exception:
                pass
            self._server = None
