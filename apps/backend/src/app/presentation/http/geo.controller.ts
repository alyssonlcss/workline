// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { OfflineGeocodingService } from '../../infrastructure/geo/offline-geocoding.service.js';
import type { OfflineRoutingService } from '../../infrastructure/geo/offline-routing.service.js';

const geocodingBatchSchema = z.object({
  items: z
    .array(
      z.object({
        key: z.string().min(1),
        lat: z.number().nullable().optional(),
        lon: z.number().nullable().optional(),
        search: z.string().nullable().optional(),
        source: z.string().nullable().optional(),
        fallbackMunicipio: z.string().nullable().optional(),
      }),
    )
    .max(5000),
});

const routingBatchSchema = z.object({
  pairs: z
    .array(
      z.object({
        key: z.string().min(1),
        lat1: z.number(),
        lon1: z.number(),
        lat2: z.number(),
        lon2: z.number(),
      }),
    )
    .max(5000),
});

export function registerGeoRoutes(
  server: FastifyInstance,
  geocodingService: OfflineGeocodingService,
  routingService: OfflineRoutingService,
): void {
  server.get('/api/geo/status', async () => {
    return {
      geocoding: geocodingService.getStatus(),
      routing: routingService.getStatus(),
    };
  });

  server.post('/api/geocoding/batch', async (request) => {
    const payload = geocodingBatchSchema.parse(request.body);
    const results = geocodingService.resolveBatch(payload.items);
    return { results };
  });

  server.post('/api/routing/batch', async (request) => {
    const payload = routingBatchSchema.parse(request.body);
    return routingService.resolveBatch(payload.pairs);
  });

  // Legacy cache endpoints preserved with debounced persistence
  server.get('/api/geocoding/database-nominatim-openstreetmap', async () => {
    return geocodingService.getLegacyCache();
  });

  server.post('/api/geocoding/database-nominatim-openstreetmap', async (request) => {
    const payload = z.object({ key: z.string(), value: z.any() }).parse(request.body);
    geocodingService.setLegacyCacheEntry(payload.key, payload.value);
    return { success: true };
  });

  server.get('/api/geocoding/database-router-osrm', async () => {
    return routingService.getLegacyCache();
  });

  server.post('/api/geocoding/database-router-osrm', async (request) => {
    const payload = z.object({ key: z.string(), value: z.number().nullable() }).parse(request.body);
    routingService.setLegacyCacheEntry(payload.key, payload.value);
    return { success: true };
  });
}
