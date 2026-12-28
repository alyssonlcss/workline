// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { WindowsNativeShareService } from '../../infrastructure/runtime/windows-native-share.service.js';

const nativeShareSchema = z.object({
  title: z.string().trim().max(200).optional().default('Relatórios de Campo'),
  text: z.string().max(500_000).optional(),
  files: z.array(z.object({
    name: z.string().trim().min(1).max(240),
    contentBase64: z.string().min(1),
  })).min(1).max(20),
});

function isLocalNetworkIp(ip: string | undefined): boolean {
  if (!ip) return true;
  const clean = ip.replace(/^::ffff:/, '');
  return clean === '127.0.0.1' || clean === '::1' || clean === 'localhost'
    || clean.startsWith('10.') || clean.startsWith('192.168.')
    || /^172\.(1[6-9]|2\d|3[01])\./.test(clean);
}

export function registerNativeShareRoutes(server: FastifyInstance): void {
  const shareService = new WindowsNativeShareService();

  server.addHook('onSend', async (request, reply, payload) => {
    if (request.url.startsWith('/api/reports/native-share') && request.headers['access-control-request-private-network']) {
      reply.header('Access-Control-Allow-Private-Network', 'true');
    }
    return payload;
  });

  server.post('/api/reports/native-share', {
    bodyLimit: 50 * 1024 * 1024,
  }, async (request, reply) => {
    if (!isLocalNetworkIp(request.ip)) {
      return reply.code(403).send({ ok: false, error: 'Compartilhamento nativo restrito à rede local.' });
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
