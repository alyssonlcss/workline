// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

import { spawn, type ChildProcess } from 'node:child_process';
import { access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface RoutingEngineStatus {
  enabled: boolean;
  ready: boolean;
  engine: 'valhalla-python';
  baseUrl: string;
  reason?: string;
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await access(targetPath);
    return true;
  } catch {
    return false;
  }
}

export class RoutingProcessManager {
  private child: ChildProcess | null = null;
  private ready = false;
  private enabled = false;
  private reason: string | undefined;
  private readonly port: number;
  private readonly baseUrl: string;

  public constructor(port = 8989) {
    this.port = port;
    this.baseUrl = `http://127.0.0.1:${this.port}`;
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public isReady(): boolean {
    return this.ready;
  }

  public getStatus(): RoutingEngineStatus {
    return {
      enabled: this.enabled,
      ready: this.ready,
      engine: 'valhalla-python',
      baseUrl: this.baseUrl,
      ...(this.reason ? { reason: this.reason } : {}),
    };
  }

  private async resolveScriptPath(dataDir: string): Promise<string | null> {
    let currentDir = process.cwd();
    try {
      if (typeof import.meta?.url === 'string' && import.meta.url.startsWith('file:')) {
        currentDir = dirname(fileURLToPath(import.meta.url));
      }
    } catch {
      // CJS / bytecode bundle fallback
    }
    const candidates = [
      join(dataDir, 'runtime', 'routing-server.pyc'),
      join(dataDir, 'runtime', 'routing-server.py'),
      join(currentDir, '..', '..', '..', '..', 'scripts', 'routing-server.py'),
      join(process.cwd(), 'scripts', 'routing-server.py'),
      join(process.cwd(), 'src', 'backend', 'scripts', 'routing-server.py'),
    ];
    for (const candidate of candidates) {
      if (await pathExists(candidate)) return candidate;
    }
    return null;
  }

  private async resolvePythonBin(dataDir: string): Promise<string> {
    const candidates = [
      process.env.WORKLINE_PYTHON_BIN,
      join(dataDir, '..', 'runtime', 'python', 'python.exe'),
      join(dataDir, 'runtime', 'python-routing', 'Scripts', 'python.exe'),
      join(dataDir, 'runtime', 'python', 'python.exe'),
    ].filter((p): p is string => Boolean(p && p.trim().length > 0));
    for (const candidate of candidates) {
      if (await pathExists(candidate)) return candidate;
    }
    return 'python';
  }

  public async start(dataDir: string): Promise<void> {
    if (await this.checkHealth()) {
      this.enabled = true;
      this.ready = true;
      console.log(`[OfflineRouting] Motor Python/Valhalla já ativo em ${this.baseUrl}`);
      return;
    }

    const runtimeDir = join(dataDir, 'runtime');
    const configPath = join(runtimeDir, 'valhalla-config.json');
    const tilesDir = join(dataDir, 'geo', 'ceara-valhalla-tiles');
    const scriptPath = await this.resolveScriptPath(dataDir);

    const [hasConfig, hasTiles] = await Promise.all([
      pathExists(configPath),
      pathExists(tilesDir),
    ]);

    if (!scriptPath || !hasConfig || !hasTiles) {
      this.enabled = false;
      this.ready = false;
      this.reason =
        'Pacote offline de rotas Python/Valhalla não inicializado. Execute "npm --prefix src/backend run routing:setup" para gerar os tiles do Ceará.';
      console.warn(`[OfflineRouting] ${this.reason}`);
      return;
    }

    const pythonBin = await this.resolvePythonBin(dataDir);
    this.enabled = true;

    const args = [
      scriptPath,
      '--host',
      '127.0.0.1',
      '--port',
      String(this.port),
      '--config',
      configPath,
    ];

    console.log(`[OfflineRouting] Iniciando motor Python/Valhalla portável na porta ${this.port}...`);
    this.child = spawn(pythonBin, args, {
      cwd: runtimeDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    this.child.stderr?.on('data', (chunk: Buffer) => {
      const msg = chunk.toString('utf-8').trim();
      if (msg) console.warn(`[OfflineRouting:py] ${msg}`);
    });

    this.child.on('error', (err) => {
      this.ready = false;
      this.reason = `Falha ao iniciar Python/Valhalla: ${err.message}`;
      console.error(`[OfflineRouting] ${this.reason}`);
    });

    this.child.on('exit', (code) => {
      this.ready = false;
      if (code !== 0 && code !== null) {
        this.reason = `Motor Python/Valhalla encerrou inesperadamente (código ${code}).`;
        console.warn(`[OfflineRouting] ${this.reason}`);
      }
      this.child = null;
    });

    this.registerShutdownHooks();
    void this.waitUntilReady(20000);
  }

  private async waitUntilReady(timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline && this.child !== null) {
      if (await this.checkHealth()) {
        this.ready = true;
        this.reason = undefined;
        console.log(`[OfflineRouting] Motor Python/Valhalla pronto em ${this.baseUrl}`);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    if (!this.ready) {
      this.reason = 'Timeout aguardando inicialização do motor Python/Valhalla local.';
      console.warn(`[OfflineRouting] ${this.reason}`);
    }
  }

  private async checkHealth(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1000);
      const res = await fetch(`${this.baseUrl}/health`, { signal: controller.signal });
      clearTimeout(timer);
      return res.ok;
    } catch {
      return false;
    }
  }

  public stop(): void {
    if (this.child) {
      try {
        this.child.kill('SIGTERM');
      } catch {
        // ignore
      }
      this.child = null;
      this.ready = false;
    }
  }

  private registerShutdownHooks(): void {
    const cleanup = () => this.stop();
    process.once('exit', cleanup);
    process.once('SIGINT', cleanup);
    process.once('SIGTERM', cleanup);
  }
}
