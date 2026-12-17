import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const binExt = isWin ? '.cmd' : '';

const services = [
  {
    name: 'backend',
    color: '\x1b[36m',
    cmd: path.join(rootDir, 'apps', 'backend', 'node_modules', '.bin', `tsx${binExt}`),
    args: ['watch', 'src/main.ts'],
    cwd: path.join(rootDir, 'apps', 'backend'),
  },
  {
    name: 'frontend',
    color: '\x1b[35m',
    cmd: path.join(rootDir, 'apps', 'frontend', 'node_modules', '.bin', `ng${binExt}`),
    args: ['serve', '--host', '0.0.0.0', '--port', '4200'],
    cwd: path.join(rootDir, 'apps', 'frontend'),
  },
];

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

for (const svc of services) {
  const child = spawn(svc.cmd, svc.args, {
    cwd: svc.cwd,
    shell: isWin,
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
