# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietário e confidencial. Uso não autorizado é proibido.

"""
WorkLine Desktop Portable Launcher
Abre o WorkLine em janela nativa do Windows (WebView2 via pywebview),
valida a licença RSA-2048 (quando habilitada), inicia silenciosamente
o backend Node.js + motor offline Python/Valhalla e encerra toda a
árvore de processos ao fechar a janela.
"""

import atexit
import os
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

import webview

sys.path.insert(0, str(Path(__file__).resolve().parent))
import license_guard  # noqa: E402
from embedded_routing import EmbeddedValhallaServer  # noqa: E402

CREATE_NO_WINDOW = 0x08000000

SPLASH_HTML = """<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    height: 100vh; display: flex; align-items: center; justify-content: center;
    background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
    color: #f8fafc; font-family: "Segoe UI", system-ui, sans-serif;
  }
  .card {
    text-align: center; padding: 40px 48px; border-radius: 16px;
    background: rgba(30, 41, 59, 0.82); border: 1px solid rgba(148, 163, 184, 0.2);
    box-shadow: 0 24px 48px rgba(0,0,0,0.4); max-width: 440px; width: 90%;
  }
  h1 { font-size: 26px; font-weight: 700; letter-spacing: 0.4px; margin-bottom: 10px; }
  p { color: #cbd5e1; font-size: 14px; line-height: 1.5; }
  .spinner {
    width: 40px; height: 40px; margin: 24px auto 16px;
    border: 3px solid rgba(56, 189, 248, 0.25);
    border-top-color: #38bdf8; border-radius: 50%;
    animation: spin 0.85s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
</head>
<body>
  <div class="card">
    <h1>WorkLine</h1>
    <div class="spinner"></div>
    <p id="status">Iniciando servidor local e motor offline de rotas...</p>
  </div>
</body>
</html>"""


def build_activation_html(initial_error: str = "") -> str:
    safe_err = initial_error.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    return f"""<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    height: 100vh; display: flex; align-items: center; justify-content: center;
    background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
    color: #f8fafc; font-family: "Segoe UI", system-ui, sans-serif;
  }}
  .card {{
    padding: 36px 40px; border-radius: 16px; width: 92%; max-width: 500px;
    background: rgba(30, 41, 59, 0.88); border: 1px solid rgba(148, 163, 184, 0.22);
    box-shadow: 0 24px 48px rgba(0,0,0,0.45);
  }}
  h1 {{ font-size: 24px; font-weight: 700; margin-bottom: 8px; }}
  p {{ color: #cbd5e1; font-size: 13.5px; line-height: 1.5; margin-bottom: 18px; }}
  textarea {{
    width: 100%; height: 88px; padding: 12px; border-radius: 8px; resize: none;
    background: #0f172a; color: #f8fafc; border: 1px solid #334155;
    font-family: Consolas, monospace; font-size: 12px; outline: none;
  }}
  textarea:focus {{ border-color: #38bdf8; }}
  .err {{ color: #f87171; font-size: 13px; min-height: 20px; margin: 10px 0 14px; }}
  button {{
    width: 100%; padding: 12px; border: 0; border-radius: 8px; cursor: pointer;
    background: #0284c7; color: #fff; font-size: 14px; font-weight: 600;
  }}
  button:hover {{ background: #0369a1; }}
  button:disabled {{ opacity: 0.6; cursor: default; }}
</style>
</head>
<body>
  <div class="card">
    <h1>Ativação — WorkLine</h1>
    <p>Cole abaixo a chave de licença fornecida pelo administrador para liberar o aplicativo:</p>
    <textarea id="key" placeholder="WKLN1...."></textarea>
    <div id="err" class="err">{safe_err}</div>
    <button id="btn" onclick="activate()">Desbloquear WorkLine</button>
  </div>
  <script>
    async function activate() {{
      const btn = document.getElementById('btn');
      const err = document.getElementById('err');
      const key = document.getElementById('key').value.trim();
      if (!key) {{ err.textContent = 'Informe a chave de licença.'; return; }}
      btn.disabled = true; err.textContent = '';
      const res = await window.pywebview.api.submit_license(key);
      if (!res.ok) {{
        err.textContent = res.message || 'Chave inválida.';
        btn.disabled = false;
      }}
    }}
  </script>
</body>
</html>"""


def find_free_port(preferred: int) -> int:
    for port in [preferred] + list(range(preferred + 1, preferred + 40)):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


class DesktopRuntime:
    def __init__(self, root_dir: Path):
        self.root_dir = root_dir
        self.backend_proc: subprocess.Popen | None = None
        self.routing_server: EmbeddedValhallaServer | None = None
        self.log_file = None
        self.port = find_free_port(3001)
        self.routing_port = find_free_port(8989)

    def start_backend(self) -> None:
        node_exe = self.root_dir / "runtime" / "node" / "node.exe"
        python_exe = self.root_dir / "runtime" / "python" / "python.exe"
        backend_dir = self.root_dir / "app" / "backend"
        frontend_dir = self.root_dir / "app" / "frontend"
        data_dir = self.root_dir / "data"
        protected_entry = backend_dir / "dist" / "entry.cjs"
        main_js = protected_entry if protected_entry.exists() else (backend_dir / "dist" / "main.js")

        data_dir.mkdir(parents=True, exist_ok=True)

        # Sobe Valhalla em thread interna no mesmo processo Python (economiza 1 processo e ~100 MB RAM)
        valhalla_cfg = data_dir / "runtime" / "valhalla-config.json"
        if valhalla_cfg.exists():
            self.routing_server = EmbeddedValhallaServer("127.0.0.1", self.routing_port, valhalla_cfg)
            self.routing_server.start()

        # Permite colocar .env direto na raiz da pasta do app (ao lado do Iniciar-WorkLine.bat)
        root_env = self.root_dir / ".env"
        env_file = backend_dir / ".env"
        env_example = backend_dir / ".env.example"
        if root_env.exists():
            env_file.write_text(root_env.read_text(encoding="utf-8"), encoding="utf-8")
        elif not env_file.exists() and env_example.exists():
            env_file.write_text(env_example.read_text(encoding="utf-8"), encoding="utf-8")

        self.log_file = open(data_dir / "workline-desktop.log", "w", encoding="utf-8", errors="replace")

        env = os.environ.copy()
        env["PORT"] = str(self.port)
        env["ROUTING_ENGINE_PORT"] = str(self.routing_port)
        env["WORKLINE_DATA_DIR"] = str(data_dir)
        env["WORKLINE_FRONTEND_DIR"] = str(frontend_dir)
        if python_exe.exists():
            env["WORKLINE_PYTHON_BIN"] = str(python_exe)

        cmd = [str(node_exe if node_exe.exists() else "node"), str(main_js)]
        self.backend_proc = subprocess.Popen(
            cmd,
            cwd=str(backend_dir),
            env=env,
            stdout=self.log_file,
            stderr=subprocess.STDOUT,
            creationflags=CREATE_NO_WINDOW if os.name == "nt" else 0,
        )

    def wait_for_backend(self, timeout_s: float = 35.0) -> bool:
        url = f"http://127.0.0.1:{self.port}/api/geo/status"
        deadline = time.time() + timeout_s
        while time.time() < deadline:
            if self.backend_proc and self.backend_proc.poll() is not None:
                return False
            try:
                with urllib.request.urlopen(url, timeout=1.5) as resp:
                    if resp.status == 200:
                        return True
            except Exception:
                pass
            time.sleep(0.3)
        return False

    def stop(self) -> None:
        if self.routing_server:
            self.routing_server.stop()
            self.routing_server = None
        proc = self.backend_proc
        self.backend_proc = None
        if proc and proc.poll() is None:
            try:
                if os.name == "nt":
                    subprocess.run(
                        ["taskkill", "/PID", str(proc.pid), "/T", "/F"],
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                        creationflags=CREATE_NO_WINDOW,
                        timeout=5,
                    )
                else:
                    proc.terminate()
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
        if self.log_file:
            try:
                self.log_file.close()
            except Exception:
                pass
            self.log_file = None


def main() -> None:
    app_dir = Path(__file__).resolve().parent
    root_dir = app_dir.parent
    data_dir = root_dir / "data"

    runtime = DesktopRuntime(root_dir)
    atexit.register(runtime.stop)

    licensed, lic_msg = license_guard.load_saved_license(data_dir)
    initial_html = SPLASH_HTML if licensed else build_activation_html(lic_msg)

    window_holder = {"window": None}

    def start_app_background():
        win = window_holder["window"]
        try:
            runtime.start_backend()
            if runtime.wait_for_backend(35.0):
                win.load_url(f"http://127.0.0.1:{runtime.port}/")
            else:
                log_path = data_dir / "workline-desktop.log"
                win.load_html(
                    "<html><body style='font-family:Segoe UI;background:#0f172a;color:#f8fafc;padding:40px'>"
                    "<h2>Falha ao iniciar o WorkLine</h2>"
                    "<p>Verifique o arquivo <code>app/backend/.env</code> e o log em:</p>"
                    f"<pre style='color:#f87171'>{log_path}</pre></body></html>"
                )
        except Exception as exc:
            win.load_html(
                f"<html><body style='font-family:Segoe UI;background:#0f172a;color:#f8fafc;padding:40px'>"
                f"<h2>Erro ao iniciar</h2><pre style='color:#f87171'>{exc}</pre></body></html>"
            )

    class BridgeApi:
        def submit_license(self, key: str):
            ok, msg = license_guard.verify_license_key(key)
            if not ok:
                return {"ok": False, "message": msg}
            license_guard.save_license_key(data_dir, key)
            win = window_holder["window"]
            win.load_html(SPLASH_HTML)
            threading.Thread(target=start_app_background, daemon=True).start()
            return {"ok": True}

    window = webview.create_window(
        title="WorkLine",
        html=initial_html,
        js_api=BridgeApi(),
        width=1366,
        height=840,
        min_size=(1024, 640),
        background_color="#0f172a",
    )
    window_holder["window"] = window
    window.events.closed += lambda: runtime.stop()

    if licensed:
        threading.Thread(target=start_app_background, daemon=True).start()

    webview.start(gui="edgechromium", private_mode=False)
    runtime.stop()


if __name__ == "__main__":
    main()
