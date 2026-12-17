import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const binExt = isWin ? '.cmd' : '';

const backendDir = path.join(rootDir, 'apps', 'backend');
const frontendDir = path.join(rootDir, 'apps', 'frontend');
const tscBin = path.join(backendDir, 'node_modules', '.bin', `tsc${binExt}`);
const ngBin = path.join(frontendDir, 'node_modules', '.bin', `ng${binExt}`);

const reset = '\x1b[0m';
const children = [];
let shuttingDown = false;

function pipePrefixed(stream, prefix, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.trim().length > 0) {
        target.write(`${prefix} ${line}\n`);
      }
    }
  });
  stream.on('end', () => {
    if (buffer.trim().length > 0) {
      target.write(`${prefix} ${buffer}\n`);
    }
  });
}

function killTree(child) {
  if (!child || child.killed || !child.pid) return;
  if (isWin) {
    spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    try {
      child.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    killTree(child);
  }
  setTimeout(() => process.exit(exitCode), 300);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

console.log('\x1b[32m[WorkLine]\x1b[0m Iniciando ambiente de desenvolvimento unificado (Ctrl+C encerra tudo)...');

// Compilação incremental rápida do backend via tsc (evita __name do tsx/esbuild dentro de page.evaluate do Puppeteer)
const initialCompile = spawnSync(tscBin, ['-p', 'tsconfig.json'], {
  cwd: backendDir,
  shell: isWin,
  stdio: 'inherit',
});
if (initialCompile.status !== 0) {
  console.error('\x1b[31m[backend]\x1b[0m Falha na compilação TypeScript inicial.');
  process.exit(initialCompile.status ?? 1);
}

const services = [
  {
    name: 'backend:tsc',
    color: '\x1b[90m',
    cmd: tscBin,
    args: ['-p', 'tsconfig.json', '--watch', '--preserveWatchOutput'],
    cwd: backendDir,
  },
  {
    name: 'backend',
    color: '\x1b[36m',
    cmd: process.execPath,
    args: ['--watch', 'dist/main.js'],
    cwd: backendDir,
  },
  {
    name: 'frontend',
    color: '\x1b[35m',
    cmd: ngBin,
    args: ['serve', '--host', '0.0.0.0', '--port', '4200'],
    cwd: frontendDir,
  },
];

for (const svc of services) {
  const child = spawn(svc.cmd, svc.args, {
    cwd: svc.cwd,
    shell: isWin && svc.cmd !== process.execPath,
    env: { ...process.env, FORCE_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const prefix = `${svc.color}[${svc.name}]${reset}`;
  pipePrefixed(child.stdout, prefix, process.stdout);
  pipePrefixed(child.stderr, prefix, process.stderr);

  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`${prefix} encerrado (exit ${code ?? 0}). Encerrando os demais processos...`);
      shutdown(code ?? 1);
    }
  });

  children.push(child);
}
