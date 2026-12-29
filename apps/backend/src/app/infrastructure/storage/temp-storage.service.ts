// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { resolveDefaultDataDir } from '../config/env.js';

export class TempStorageService {
  private readonly baseDataDir: string;

  public constructor(baseDir?: string) {
    this.baseDataDir = baseDir ?? resolveDefaultDataDir();
  }

  public getSessionDirectory(sessionId: string): string {
    return join(this.baseDataDir, 'sessions', sessionId);
  }

  private async findLatestJobInDir(sessionDir: string): Promise<{ dir: string; mtimeMs: number } | undefined> {
    if (!existsSync(sessionDir)) return undefined;
    const { readdir, stat } = await import('node:fs/promises');
    const entries = await readdir(sessionDir, { withFileTypes: true });
    let best: { dir: string; mtimeMs: number } | undefined;
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const full = join(sessionDir, entry.name);
      try {
        const files = await readdir(full);
        if (files.length === 0) continue;
        const info = await stat(full);
        if (!best || info.mtimeMs > best.mtimeMs) {
          best = { dir: full, mtimeMs: info.mtimeMs };
        }
      } catch {
        continue;
      }
    }
    return best;
  }

  public async getActiveJobDirectory(sessionId: string): Promise<string | undefined> {
    // 1. Tenta o job mais recente da sessao atual
    const own = await this.findLatestJobInDir(this.getSessionDirectory(sessionId));
    if (own) return own.dir;

    // 2. Fallback: se a sessao mudou (ex.: app fechado/reaberto), recupera o ultimo dataset extraido em disco
    const sessionsRoot = join(this.baseDataDir, 'sessions');
    if (!existsSync(sessionsRoot)) return undefined;
    const { readdir } = await import('node:fs/promises');
    const sessionDirs = await readdir(sessionsRoot, { withFileTypes: true });
    let latest: { dir: string; mtimeMs: number } | undefined;
    for (const sd of sessionDirs) {
      if (!sd.isDirectory()) continue;
      const candidate = await this.findLatestJobInDir(join(sessionsRoot, sd.name));
      if (candidate && (!latest || candidate.mtimeMs > latest.mtimeMs)) {
        latest = candidate;
      }
    }
    return latest?.dir;
  }

  public getJobDirectory(sessionId: string, jobId: string): string {
    return join(this.getSessionDirectory(sessionId), jobId);
  }

  public async cleanupSessionDirectory(sessionId: string): Promise<void> {
    const dir = this.getSessionDirectory(sessionId);
    if (existsSync(dir)) {
      await rm(dir, { recursive: true, force: true });
    }
  }

  public async prepareJobDirectory(sessionId: string, jobId: string): Promise<string> {
    const dir = this.getJobDirectory(sessionId, jobId);
    await mkdir(dir, { recursive: true });
    return dir;
  }

  public async cleanupJobDirectory(sessionId: string, jobId: string): Promise<void> {
    const dir = this.getJobDirectory(sessionId, jobId);
    if (existsSync(dir)) {
      await rm(dir, { recursive: true, force: true });
    }
  }

  public getBaseDataDir(): string {
    return this.baseDataDir;
  }
}
