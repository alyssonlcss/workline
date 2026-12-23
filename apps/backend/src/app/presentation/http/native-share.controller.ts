// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { FastifyInstance } from 'fastify';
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

export function registerNativeShareRoutes(server: FastifyInstance): void {
  const shareService = new WindowsNativeShareService();

  server.post('/api/reports/native-share', {
    bodyLimit: 50 * 1024 * 1024,
  }, async (request, reply) => {
    const parsed = nativeShareSchema.safeParse(request.body);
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
