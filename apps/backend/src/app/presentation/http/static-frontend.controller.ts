// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

import { createReadStream } from 'node:fs';
import { access, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import type { FastifyInstance } from 'fastify';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
};

async function exists(targetPath: string): Promise<boolean> {
  try {
    await access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function resolveFrontendDir(): Promise<string | null> {
  const candidates = [
    process.env.WORKLINE_FRONTEND_DIR,
    resolve(process.cwd(), '..', 'frontend'),
    resolve(process.cwd(), '..', 'frontend', 'dist', 'workline-frontend', 'browser'),
    resolve(process.cwd(), 'apps', 'frontend', 'dist', 'workline-frontend', 'browser'),
  ].filter((p): p is string => Boolean(p && p.trim().length > 0));

  for (const dir of candidates) {
    if (await exists(join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

export async function registerStaticFrontendRoutes(server: FastifyInstance): Promise<void> {
  const frontendDir = await resolveFrontendDir();
  if (!frontendDir) {
    return;
  }

  const resolvedRoot = resolve(frontendDir);
  const indexHtmlPath = join(resolvedRoot, 'index.html');
  server.log.info(`Serving static frontend from ${resolvedRoot}`);

  server.setNotFoundHandler(async (request, reply) => {
    const rawUrl = request.url.split('?')[0] || '/';
    if (rawUrl.startsWith('/api/')) {
      return reply.code(404).send({ message: `Route ${request.method}:${request.url} not found` });
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return reply.code(404).send({ message: 'Not found' });
    }

    const safeRel = normalize(decodeURIComponent(rawUrl)).replace(/^([/\\])+/, '');
    const candidatePath = resolve(resolvedRoot, safeRel);

    if (candidatePath.startsWith(resolvedRoot)) {
      try {
        const info = await stat(candidatePath);
        if (info.isFile()) {
          const ext = extname(candidatePath).toLowerCase();
          const mime = MIME_TYPES[ext] || 'application/octet-stream';
          reply.header('Content-Type', mime);
          if (ext === '.html') {
            reply.header('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            reply.header('Pragma', 'no-cache');
            reply.header('Expires', '0');
          } else {
            reply.header('Cache-Control', 'no-cache');
          }
          return reply.send(createReadStream(candidatePath));
        }
      } catch {
        // fall through to SPA index.html
      }
    }

    reply.header('Content-Type', 'text/html; charset=utf-8');
    reply.header('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    reply.header('Pragma', 'no-cache');
    reply.header('Expires', '0');
    return reply.send(createReadStream(indexHtmlPath));
  });
}
