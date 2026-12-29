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
import base64
import ctypes
import json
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
from windows_shortcut import ensure_portable_shortcuts  # noqa: E402

CREATE_NO_WINDOW = 0x08000000

def load_logo_data_uri(app_dir: Path) -> str:
    for candidate in [
        app_dir / "assets" / "workline-logo.png",
        app_dir.parent / "app" / "assets" / "workline-logo.png",
    ]:
        if candidate.exists():
            b64 = base64.b64encode(candidate.read_bytes()).decode("ascii")
            return f"data:image/png;base64,{b64}"
    return ""


def apply_windows_app_id() -> None:
    if os.name != "nt":
        return
    try:
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("WorkLine.Desktop.App")
    except Exception:
        pass


def apply_windows_window_icon(ico_path: Path, title: str = "WorkLine") -> None:
    if os.name != "nt" or not ico_path.exists():
        return
    try:
        user32 = ctypes.windll.user32
        IMAGE_ICON = 1
        LR_LOADFROMFILE = 0x0010
        LR_DEFAULTSIZE = 0x0040
        WM_SETICON = 0x0080
        ICON_SMALL = 0
        ICON_BIG = 1

        hicon_big = user32.LoadImageW(None, str(ico_path), IMAGE_ICON, 48, 48, LR_LOADFROMFILE)
        hicon_small = user32.LoadImageW(None, str(ico_path), IMAGE_ICON, 16, 16, LR_LOADFROMFILE)
        if not hicon_big:
            hicon_big = user32.LoadImageW(None, str(ico_path), IMAGE_ICON, 0, 0, LR_LOADFROMFILE | LR_DEFAULTSIZE)

        for _ in range(30):
            hwnd = user32.FindWindowW(None, title)
            if hwnd:
                if hicon_big:
                    user32.SendMessageW(hwnd, WM_SETICON, ICON_BIG, hicon_big)
                if hicon_small:
                    user32.SendMessageW(hwnd, WM_SETICON, ICON_SMALL, hicon_small)
                break
            time.sleep(0.15)
    except Exception:
        pass


def build_splash_html(logo_uri: str = "") -> str:
    logo_tag = f'<img src="{logo_uri}" alt="WorkLine" class="logo" />' if logo_uri else ""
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
    text-align: center; padding: 40px 48px; border-radius: 18px;
    background: rgba(30, 41, 59, 0.84); border: 1px solid rgba(148, 163, 184, 0.2);
    box-shadow: 0 24px 48px rgba(0,0,0,0.45); max-width: 440px; width: 90%;
  }}
  .logo {{ width: 76px; height: 76px; margin-bottom: 14px; border-radius: 16px; box-shadow: 0 8px 24px rgba(56,189,248,0.28); }}
  h1 {{ font-size: 26px; font-weight: 700; letter-spacing: 0.4px; margin-bottom: 10px; }}
  p {{ color: #cbd5e1; font-size: 14px; line-height: 1.5; }}
  .spinner {{
    width: 36px; height: 36px; margin: 22px auto 14px;
    border: 3px solid rgba(56, 189, 248, 0.25);
    border-top-color: #38bdf8; border-radius: 50%;
    animation: spin 0.85s linear infinite;
  }}
  @keyframes spin {{ to {{ transform: rotate(360deg); }} }}
</style>
</head>
<body>
  <div class="card">
    {logo_tag}
    <h1>WorkLine</h1>
    <div class="spinner"></div>
    <p id="status">Iniciando servidor local e motor offline de rotas...</p>
  </div>
</body>
</html>"""


def build_activation_html(initial_error: str = "", logo_uri: str = "", machine_mac: str = "") -> str:
    safe_err = initial_error.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    safe_mac = (machine_mac or license_guard.get_primary_machine_mac()).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    logo_tag = f'<img src="{logo_uri}" alt="WorkLine" class="logo" />' if logo_uri else ""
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
    padding: 36px 40px; border-radius: 18px; width: 92%; max-width: 500px;
    background: rgba(30, 41, 59, 0.88); border: 1px solid rgba(148, 163, 184, 0.22);
    box-shadow: 0 24px 48px rgba(0,0,0,0.45);
  }}
  .header {{ display: flex; align-items: center; gap: 14px; margin-bottom: 14px; }}
  .logo {{ width: 52px; height: 52px; border-radius: 12px; }}
  h1 {{ font-size: 22px; font-weight: 700; }}
  p {{ color: #cbd5e1; font-size: 13.5px; line-height: 1.5; margin-bottom: 18px; }}
  textarea {{
    width: 100%; height: 88px; padding: 12px; border-radius: 8px; resize: none;
    background: #0f172a; color: #f8fafc; border: 1px solid #334155;
    font-family: Consolas, monospace; font-size: 12px; outline: none;
  }}
  textarea:focus {{ border-color: #38bdf8; }}
  .mac-box {{
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 10px 12px; border-radius: 8px; margin-bottom: 14px;
    background: rgba(15, 23, 42, 0.9); border: 1px solid rgba(56, 189, 248, 0.35);
  }}
  .mac-meta {{ display: flex; flex-direction: column; gap: 2px; }}
  .mac-lbl {{ font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; font-weight: 600; }}
  .mac-val {{ font-family: Consolas, monospace; font-size: 14px; font-weight: 700; color: #38bdf8; letter-spacing: 0.04em; }}
  .mac-copy {{
    width: auto; padding: 7px 12px; font-size: 12px; border-radius: 6px;
    background: rgba(56, 189, 248, 0.16); color: #e0f2fe; border: 1px solid rgba(56, 189, 248, 0.4);
  }}
  .mac-copy:hover {{ background: rgba(56, 189, 248, 0.28); }}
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
    <div class="header">{logo_tag}<h1>Ativação — WorkLine</h1></div>
    <p>Envie o código desta máquina ao administrador para receber sua chave de licença e cole-a abaixo:</p>
    <div class="mac-box">
      <div class="mac-meta">
        <span class="mac-lbl">Código desta máquina (MAC)</span>
        <span class="mac-val" id="macVal">{safe_mac}</span>
      </div>
      <button type="button" class="mac-copy" id="copyMacBtn" onclick="copyMac()">Copiar</button>
    </div>
    <textarea id="key" placeholder="WKLN1...."></textarea>
    <div id="err" class="err">{safe_err}</div>
    <button id="btn" onclick="activate()">Desbloquear WorkLine</button>
  </div>
  <script>
    function copyMac() {{
      const val = document.getElementById('macVal').textContent.trim();
      const b = document.getElementById('copyMacBtn');
      const done = () => {{ b.textContent = 'Copiado!'; setTimeout(() => {{ b.textContent = 'Copiar'; }}, 2000); }};
      if (navigator.clipboard && navigator.clipboard.writeText) {{
        navigator.clipboard.writeText(val).then(done).catch(() => fallbackCopy(val, done));
      }} else {{
        fallbackCopy(val, done);
      }}
    }}
    function fallbackCopy(val, cb) {{
      const ta = document.createElement('textarea');
      ta.value = val; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try {{ document.execCommand('copy'); }} catch (e) {{}}
      document.body.removeChild(ta); cb();
    }}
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


def _is_port_in_use(port: int) -> bool:
    for family, host in ((socket.AF_INET, "127.0.0.1"), (socket.AF_INET6, "::1")):
        try:
            with socket.socket(family, socket.SOCK_STREAM) as probe:
                probe.settimeout(0.15)
                if probe.connect_ex((host, port)) == 0:
                    return True
        except OSError:
            continue
    return False


def find_free_port(preferred: int) -> int:
    for port in [preferred] + list(range(preferred + 1, preferred + 40)):
        if _is_port_in_use(port):
            continue
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
                    s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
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
    apply_windows_app_id()
    app_dir = Path(__file__).resolve().parent
    root_dir = app_dir.parent
    data_dir = root_dir / "data"
    logo_uri = load_logo_data_uri(app_dir)
    ico_path = app_dir / "assets" / "workline.ico"
    splash_html = build_splash_html(logo_uri)

    threading.Thread(
        target=ensure_portable_shortcuts,
        args=(root_dir, Path(__file__).resolve(), ico_path, data_dir),
        daemon=True,
    ).start()

    runtime = DesktopRuntime(root_dir)
    atexit.register(runtime.stop)

    licensed, lic_msg = license_guard.load_saved_license(data_dir)
    machine_mac = "" if licensed else license_guard.get_primary_machine_mac()
    initial_html = splash_html if licensed else build_activation_html(lic_msg, logo_uri, machine_mac)

    window_holder = {"window": None}

    def _read_cache_buster() -> str:
        try:
            ver_file = app_dir / "version.json"
            if ver_file.exists():
                meta = json.loads(ver_file.read_text(encoding="utf-8"))
                v = str(meta.get("version", "")).strip()
                b = str(meta.get("builtAt", "")).strip().replace(":", "").replace("-", "")
                if v:
                    return f"{v}-{b}" if b else v
        except Exception:
            pass
        return str(int(time.time()))

    def start_app_background():
        win = window_holder["window"]
        try:
            runtime.start_backend()
            if runtime.wait_for_backend(35.0):
                cb = _read_cache_buster()
                win.load_url(f"http://127.0.0.1:{runtime.port}/?v={cb}")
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
            win.load_html(splash_html)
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

    threading.Thread(target=apply_windows_window_icon, args=(ico_path, "WorkLine"), daemon=True).start()
    if licensed:
        threading.Thread(target=start_app_background, daemon=True).start()

    webview_profile = data_dir / "webview-profile"
    webview_profile.mkdir(parents=True, exist_ok=True)
    webview.start(gui="edgechromium", private_mode=False, storage_path=str(webview_profile))
    runtime.stop()


if __name__ == "__main__":
    main()
