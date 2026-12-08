// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { haversineDistanceKm, isPointInRing, normalizeGeoName } from './geo-math.js';

export interface OfflineGeoResult {
  bairro: string;
  municipio: string;
  isEstimated: boolean;
  source?: string;
  lat?: number;
  lon?: number;
  locMarginKm?: number;
}

export interface BatchGeocodingRequestItem {
  key: string;
  lat?: number | null;
  lon?: number | null;
  search?: string | null;
  source?: string | null;
  fallbackMunicipio?: string | null;
}

interface MunicipalityEntry {
  id: string;
  name: string;
  norm: string;
  centroid: [number, number];
  bbox: [number, number, number, number]; // [minLat, minLon, maxLat, maxLon]
  marginKm: number;
  rings: Array<Array<[number, number]>>;
}

// Compact tuple: [lat, lon, name, priority]
type PlaceTuple = [number, number, string, number];

interface CearaDataset {
  version: number;
  generatedAt: string;
  state: string;
  municipalities: MunicipalityEntry[];
  places: PlaceTuple[];
}

const GRID_CELL_DEG = 0.05; // ~5.5 km per spatial cell

export class OfflineGeocodingService {
  private municipalities: MunicipalityEntry[] = [];
  private municipalitiesByNorm = new Map<string, MunicipalityEntry>();
  private placesGrid = new Map<string, PlaceTuple[]>();
  private placesByNorm = new Map<string, PlaceTuple>();
  private legacyCache: Record<string, OfflineGeoResult> = {};
  private legacyCachePath = '';
  private datasetLoaded = false;
  private placesCount = 0;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  public async init(dataDir: string): Promise<void> {
    this.legacyCachePath = join(dataDir, 'nominatim-cache.json');
    const datasetPath = join(dataDir, 'geo', 'ceara-localities.json');

    try {
      const raw = await readFile(this.legacyCachePath, 'utf-8');
      this.legacyCache = JSON.parse(raw);
    } catch {
      this.legacyCache = {};
    }

    try {
      const raw = await readFile(datasetPath, 'utf-8');
      const dataset: CearaDataset = JSON.parse(raw);
      this.loadDataset(dataset);
      this.datasetLoaded = true;
    } catch (err) {
      this.datasetLoaded = false;
      console.warn('[OfflineGeocoding] Base ceara-localities.json não encontrada:', (err as Error).message);
    }
  }

  private loadDataset(dataset: CearaDataset): void {
    this.municipalities = dataset.municipalities || [];
    this.municipalitiesByNorm.clear();
    for (const m of this.municipalities) {
      this.municipalitiesByNorm.set(m.norm, m);
    }

    this.placesGrid.clear();
    this.placesByNorm.clear();
    const places = dataset.places || [];
    this.placesCount = places.length;

    for (const place of places) {
      const cellKey = this.gridKey(place[0], place[1]);
      let bucket = this.placesGrid.get(cellKey);
      if (!bucket) {
        bucket = [];
        this.placesGrid.set(cellKey, bucket);
      }
      bucket.push(place);

      const norm = normalizeGeoName(place[2]);
      if (norm && !this.placesByNorm.has(norm)) {
        this.placesByNorm.set(norm, place);
      }
    }
  }

  private gridKey(lat: number, lon: number): string {
    return `${Math.floor(lat / GRID_CELL_DEG)},${Math.floor(lon / GRID_CELL_DEG)}`;
  }

  public getStatus() {
    return {
      datasetLoaded: this.datasetLoaded,
      municipalitiesCount: this.municipalities.length,
      placesCount: this.placesCount,
      cachedEntriesCount: Object.keys(this.legacyCache).length,
    };
  }

  public getLegacyCache(): Record<string, OfflineGeoResult> {
    return this.legacyCache;
  }

  public setLegacyCacheEntry(key: string, value: OfflineGeoResult): void {
    this.legacyCache[key] = value;
    this.scheduleSave();
  }

  private scheduleSave(): void {
    if (!this.legacyCachePath || this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      writeFile(this.legacyCachePath, JSON.stringify(this.legacyCache, null, 2), 'utf-8').catch((err) => {
        console.error('[OfflineGeocoding] Falha ao persistir cache:', err);
      });
    }, 2000);
  }

  private findMunicipalityForPoint(lat: number, lon: number): MunicipalityEntry | null {
    // 1. Exact point-in-polygon with bounding-box pre-filter
    for (const m of this.municipalities) {
      const [minLat, minLon, maxLat, maxLon] = m.bbox;
      if (lat < minLat || lat > maxLat || lon < minLon || lon > maxLon) continue;
      for (const ring of m.rings) {
        if (isPointInRing(lat, lon, ring)) {
          return m;
        }
      }
    }

    // 2. Fallback: nearest municipality centroid within 35 km (handles coastal/border rounding)
    let best: MunicipalityEntry | null = null;
    let bestDist = 35;
    for (const m of this.municipalities) {
      const d = haversineDistanceKm(lat, lon, m.centroid[0], m.centroid[1]);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
    return best;
  }

  private findNearestPlace(lat: number, lon: number, maxRadiusKm = 6): string {
    const baseLatCell = Math.floor(lat / GRID_CELL_DEG);
    const baseLonCell = Math.floor(lon / GRID_CELL_DEG);

    let bestName = '';
    let bestScore = Infinity;

    for (let dLat = -1; dLat <= 1; dLat++) {
      for (let dLon = -1; dLon <= 1; dLon++) {
        const bucket = this.placesGrid.get(`${baseLatCell + dLat},${baseLonCell + dLon}`);
        if (!bucket) continue;

        for (const [pLat, pLon, pName, prio] of bucket) {
          const dist = haversineDistanceKm(lat, lon, pLat, pLon);
          if (dist > maxRadiusKm) continue;
          // Slight preference for suburb/neighbourhood (prio 1) over hamlet/locality (prio 3)
          const score = dist + (prio - 1) * 0.25;
          if (score < bestScore) {
            bestScore = score;
            bestName = pName;
          }
        }
      }
    }

    return bestName;
  }

  public reverseGeocode(lat: number, lon: number, fallbackMunicipio?: string | null): OfflineGeoResult | null {
    const cacheKey = `${lat.toFixed(3)},${lon.toFixed(3)}`;
    const cached = this.legacyCache[cacheKey];
    if (cached && !cached.isEstimated && (cached.bairro || cached.municipio)) {
      return cached;
    }

    const mun = this.findMunicipalityForPoint(lat, lon);
    const municipio = mun?.name || (fallbackMunicipio ? String(fallbackMunicipio).trim() : '');
    const bairro = this.findNearestPlace(lat, lon, 6);

    if (!municipio && !bairro) return null;

    return {
      bairro: normalizeGeoName(bairro) === normalizeGeoName(municipio) ? '' : bairro,
      municipio,
      isEstimated: false,
    };
  }

  public searchLocation(query: string, source = 'Municipio'): OfflineGeoResult | null {
    const trimmed = String(query || '').trim();
    if (!trimmed) return null;

    const cacheKey = `search:${trimmed}`;
    const cached = this.legacyCache[cacheKey];
    if (cached && cached.lat != null && cached.lon != null) {
      return cached;
    }

    const norm = normalizeGeoName(trimmed);

    // 1. Exact municipality match
    let mun = this.municipalitiesByNorm.get(norm);

    // 2. Partial match against municipality names
    if (!mun) {
      for (const m of this.municipalities) {
        if (m.norm.includes(norm) || norm.includes(m.norm)) {
          mun = m;
          break;
        }
      }
    }

    if (mun) {
      return {
        bairro: '',
        municipio: mun.name,
        isEstimated: true,
        source,
        lat: mun.centroid[0],
        lon: mun.centroid[1],
        locMarginKm: mun.marginKm,
      };
    }

    // 3. Fallback: match against known districts/places
    const place = this.placesByNorm.get(norm);
    if (place) {
      const parentMun = this.findMunicipalityForPoint(place[0], place[1]);
      return {
        bairro: place[2],
        municipio: parentMun?.name || trimmed,
        isEstimated: true,
        source,
        lat: place[0],
        lon: place[1],
        locMarginKm: 5,
      };
    }

    return null;
  }

  public resolveBatch(items: BatchGeocodingRequestItem[]): Record<string, OfflineGeoResult> {
    const results: Record<string, OfflineGeoResult> = {};

    for (const item of items) {
      if (!item.key) continue;

      if (item.lat != null && item.lon != null && Number.isFinite(item.lat) && Number.isFinite(item.lon)) {
        const res = this.reverseGeocode(item.lat, item.lon, item.fallbackMunicipio);
        if (res) results[item.key] = res;
      } else if (item.search) {
        const res = this.searchLocation(item.search, item.source || 'Municipio');
        if (res) results[item.key] = res;
      }
    }

    return results;
  }
}
