// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  buildRoundedRouteKey,
  estimateFallbackMinutes,
  haversineDistanceKm,
} from './geo-math.js';
import type { RoutingProcessManager } from './routing-process.manager.js';

export interface RouteBatchPair {
  key: string;
  lat1: number;
  lon1: number;
  lat2: number;
  lon2: number;
}

export interface RouteBatchResult {
  durations: Record<string, number | null>;
  engine: 'valhalla-python' | 'fallback';
  cacheHits: number;
  computed: number;
}

export class OfflineRoutingService {
  private cache: Record<string, number | null> = {};
  private cachePath = '';
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly timeFactor: number;

  public constructor(
    private readonly routingEngine: RoutingProcessManager,
    timeFactor = 1.0,
  ) {
    this.timeFactor = Number.isFinite(timeFactor) && timeFactor > 0 ? timeFactor : 1.0;
  }

  public async init(dataDir: string): Promise<void> {
    this.cachePath = join(dataDir, 'osrm-cache.json');
    try {
      const raw = await readFile(this.cachePath, 'utf-8');
      this.cache = JSON.parse(raw);
    } catch {
      this.cache = {};
    }
  }

  public getLegacyCache(): Record<string, number | null> {
    return this.cache;
  }

  public setLegacyCacheEntry(key: string, value: number | null): void {
    this.cache[key] = value;
    this.scheduleSave();
  }

  public getStatus() {
    return {
      cachedRoutesCount: Object.keys(this.cache).length,
      timeFactor: this.timeFactor,
      engine: this.routingEngine.getStatus(),
    };
  }

  private scheduleSave(): void {
    if (!this.cachePath || this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      writeFile(this.cachePath, JSON.stringify(this.cache, null, 2), 'utf-8').catch((err) => {
        console.error('[OfflineRouting] Falha ao persistir cache de rotas:', err);
      });
    }, 2000);
  }

  private async queryValhallaBatch(
    pairs: RouteBatchPair[],
  ): Promise<Record<string, number | null> | null> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const res = await fetch(`${this.routingEngine.getBaseUrl()}/route-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairs, timeFactor: this.timeFactor }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return null;

      const data = (await res.json()) as { durations?: Record<string, number | null> };
      return data.durations ?? null;
    } catch {
      return null;
    }
  }

  public async resolveBatch(pairs: RouteBatchPair[]): Promise<RouteBatchResult> {
    const durations: Record<string, number | null> = {};
    const pendingByRoundedKey = new Map<string, RouteBatchPair[]>();
    let cacheHits = 0;
    let computed = 0;

    for (const pair of pairs) {
      if (!pair.key) continue;

      const roundedKey = buildRoundedRouteKey(pair.lat1, pair.lon1, pair.lat2, pair.lon2, 3);

      const cachedExact = this.cache[pair.key];
      if (cachedExact !== undefined && cachedExact !== null && cachedExact !== -1) {
        durations[pair.key] = cachedExact;
        cacheHits++;
        continue;
      }

      const cachedRounded = this.cache[roundedKey];
      if (cachedRounded !== undefined && cachedRounded !== null && cachedRounded !== -1) {
        durations[pair.key] = cachedRounded;
        cacheHits++;
        continue;
      }

      const straightKm = haversineDistanceKm(pair.lat1, pair.lon1, pair.lat2, pair.lon2);
      if (straightKm < 0.4) {
        durations[pair.key] = 1;
        this.cache[roundedKey] = 1;
        cacheHits++;
        continue;
      }

      let group = pendingByRoundedKey.get(roundedKey);
      if (!group) {
        group = [];
        pendingByRoundedKey.set(roundedKey, group);
      }
      group.push(pair);
    }

    const useValhalla = this.routingEngine.isReady();
    let cacheDirty = false;

    if (pendingByRoundedKey.size > 0) {
      let batchDurations: Record<string, number | null> | null = null;

      if (useValhalla) {
        const repPairs: RouteBatchPair[] = Array.from(pendingByRoundedKey.entries()).map(
          ([roundedKey, group]) => ({
            key: roundedKey,
            lat1: group[0].lat1,
            lon1: group[0].lon1,
            lat2: group[0].lat2,
            lon2: group[0].lon2,
          }),
        );
        batchDurations = await this.queryValhallaBatch(repPairs);
      }

      for (const [roundedKey, group] of pendingByRoundedKey.entries()) {
        const rep = group[0];
        const mins = batchDurations?.[roundedKey] ?? null;

        if (mins !== null && mins > 0) {
          this.cache[roundedKey] = mins;
          cacheDirty = true;
          computed++;
          for (const p of group) {
            durations[p.key] = mins;
          }
        } else {
          const fallback = estimateFallbackMinutes(rep.lat1, rep.lon1, rep.lat2, rep.lon2);
          if (useValhalla && batchDurations !== null) {
            this.cache[roundedKey] = fallback;
            cacheDirty = true;
          }
          for (const p of group) {
            durations[p.key] = fallback;
          }
        }
      }
    }

    if (cacheDirty) {
      this.scheduleSave();
    }

    return {
      durations,
      engine: useValhalla ? 'valhalla-python' : 'fallback',
      cacheHits,
      computed,
    };
  }
}
