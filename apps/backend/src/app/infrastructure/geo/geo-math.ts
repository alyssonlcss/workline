// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

export function normalizeGeoName(value: string | null | undefined): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Ray-casting point-in-polygon check.
 * Ring coordinates are stored in GeoJSON order: [lon, lat].
 */
export function isPointInRing(
  lat: number,
  lon: number,
  ring: ReadonlyArray<readonly [number, number]>,
): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    const intersects =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function buildRoundedRouteKey(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  decimals = 3,
): string {
  return `${lat1.toFixed(decimals)},${lon1.toFixed(decimals)}|${lat2.toFixed(decimals)},${lon2.toFixed(decimals)}`;
}

export function estimateFallbackMinutes(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  sinuosityFactor = 1.35,
  avgSpeedKmh = 35,
): number {
  const straightKm = haversineDistanceKm(lat1, lon1, lat2, lon2);
  if (straightKm < 0.05) return 1;
  const roadKm = straightKm * sinuosityFactor;
  return Math.max(1, Math.round((roadKm / avgSpeedKmh) * 60));
}
