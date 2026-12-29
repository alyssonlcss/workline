// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { readdir, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export class FileGarbageCollector {
  private timer?: NodeJS.Timeout;

  public constructor(
    private readonly baseDataDir: string,
    private readonly maxAgeMs: number = 24 * 60 * 60 * 1000, // 24 hours TTL
    private readonly intervalMs: number = 5 * 60 * 1000, // Check every 5 min
  ) {}

  public start(): void {
    // Desativado: o ultimo dataset extraido permanece persistido em disco ate que o usuario gere uma nova extracao
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  public async runCleanup(): Promise<void> {
    // Mantido como no-op para preservar os dados baixados sem expiracao de 24 horas
  }
}
