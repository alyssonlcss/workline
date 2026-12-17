import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const services = [
  { name: 'backend', color: '\x1b[36m', args: ['--prefix', 'apps/backend', 'run', 'dev'] },
  { name: 'frontend', color: '\x1b[35m', args: ['--prefix', 'apps/frontend', 'start'] },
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
      target.write(`${prefix} ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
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
  const child = spawn(npmCmd, svc.args, {
    cwd: rootDir,
    shell: isWin,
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
