// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { WindowsNativeShareService } from '../../infrastructure/runtime/windows-native-share.service.js';

const nativeShareSchema = z.object({
  title: z.string().trim().max(200).optional().default('Relatórios de Campo'),
  text: z.string().max(100_000).optional(),
  files: z.array(z.object({
    name: z.string().trim().min(1).max(240),
    contentBase64: z.string().min(1),
  })).min(1).max(20),
});

function isLoopbackIp(ip: string | undefined): boolean {
  if (!ip) return false;
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function applyPrivateNetworkCors(request: FastifyRequest, reply: FastifyReply): void {
  const origin = request.headers.origin;
  reply.header('Access-Control-Allow-Origin', origin ?? '*');
  reply.header('Access-Control-Allow-Methods', 'POST, OPTIONS');
  reply.header('Access-Control-Allow-Headers', 'Content-Type');
  if (request.headers['access-control-request-private-network']) {
    reply.header('Access-Control-Allow-Private-Network', 'true');
  }
}

export function registerNativeShareRoutes(server: FastifyInstance): void {
  const shareService = new WindowsNativeShareService();

  server.addHook('onSend', async (request, reply, payload) => {
    if (request.url.startsWith('/api/reports/native-share') && request.headers['access-control-request-private-network']) {
      reply.header('Access-Control-Allow-Private-Network', 'true');
    }
    return payload;
  });

  server.options('/api/reports/native-share', async (request, reply) => {
    applyPrivateNetworkCors(request, reply);
    return reply.code(204).send();
  });

  server.post('/api/reports/native-share', {
    bodyLimit: 50 * 1024 * 1024,
  }, async (request, reply) => {
    applyPrivateNetworkCors(request, reply);
    if (!isLoopbackIp(request.ip)) {
      return reply.code(403).send({ ok: false, error: 'Compartilhamento nativo restrito à máquina local.' });
    }

    let rawBody: unknown = request.body;
    if (typeof rawBody === 'string') {
      try {
        rawBody = JSON.parse(rawBody);
      } catch {
        return reply.code(400).send({ ok: false, error: 'JSON inválido.' });
      }
    }

    const parsed = nativeShareSchema.safeParse(rawBody);
    if (!parsed.success) {
      return reply.code(400).send({ ok: false, error: 'Payload de compartilhamento inválido.' });
    }

    try {
      await shareService.share(parsed.data);
      return reply.send({ ok: true });
    } catch (err: any) {
      server.log.error({ err }, '[NativeShare] Falha ao abrir Windows Share nativo');
      return reply.code(500).send({
        ok: false,
        error: err?.message || 'Falha ao abrir janela nativa de compartilhamento.',
      });
    }
  });
}
