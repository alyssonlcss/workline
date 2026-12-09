// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface OfflineGeoResult {
  bairro: string;
  municipio: string;
  isEstimated: boolean;
  source?: string;
  lat?: number;
  lon?: number;
  locMarginKm?: number;
}

export interface BatchGeocodingItem {
  key: string;
  lat?: number | null;
  lon?: number | null;
  search?: string | null;
  source?: string | null;
  fallbackMunicipio?: string | null;
}

export interface BatchRoutePair {
  key: string;
  lat1: number;
  lon1: number;
  lat2: number;
  lon2: number;
}

export interface BatchRouteResponse {
  durations: Record<string, number | null>;
  engine: 'valhalla-python' | 'fallback';
  cacheHits: number;
  computed: number;
}

@Injectable({ providedIn: 'root' })
export class OfflineGeoApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  public resolveGeocodingBatch(
    items: BatchGeocodingItem[],
  ): Observable<{ results: Record<string, OfflineGeoResult> }> {
    return this.http.post<{ results: Record<string, OfflineGeoResult> }>(
      `${this.baseUrl}/geocoding/batch`,
      { items },
    );
  }

  public resolveRoutingBatch(pairs: BatchRoutePair[]): Observable<BatchRouteResponse> {
    return this.http.post<BatchRouteResponse>(`${this.baseUrl}/routing/batch`, { pairs });
  }

  public applyGeoDataToIncidence(inc: any, geoData: OfflineGeoResult): any {
    const locLabel = geoData.bairro
      ? `${geoData.bairro}, ${geoData.municipio || inc.raw?.municipio || ''}`
      : geoData.municipio || inc.raw?.municipio || 'Localização não informada';

    let targetLat = inc.lat;
    let targetLon = inc.lon;
    let isEstimatedLoc = false;
    let estimatedSource = '';
    let locMarginKm = 0;

    if (geoData.isEstimated) {
      targetLat = geoData.lat;
      targetLon = geoData.lon;
      isEstimatedLoc = true;
      estimatedSource = geoData.source || 'Municipio';
      locMarginKm = geoData.locMarginKm ?? 10;
    }

    const flags = [...(inc.flags || [])];
    const locIndex = flags.findIndex((f: any) => f.type === 'localizacao');
    if (locIndex !== -1 && targetLat != null && targetLon != null) {
      const locFlag = { ...flags[locIndex] };
      const prefix = isEstimatedLoc
        ? `Localização (${estimatedSource}, Estimado):`
        : 'Localização (Nativa):';
      const mapsUrl = `https://www.google.com/maps/place/${targetLat},${targetLon}`;
      locFlag.html = `<b><span style="color:${isEstimatedLoc ? '#8b5cf6' : '#1d4ed8'};">${prefix}</span></b> <a href="${mapsUrl}" target="_blank">${locLabel}</a>`;
      locFlag.plainText = `${prefix} ${locLabel}`;
      flags[locIndex] = locFlag;
    }

    return {
      ...inc,
      locationLabel: locLabel,
      flags,
      lat: targetLat,
      lon: targetLon,
      isEstimatedLoc,
      locMarginKm,
    };
  }
}
