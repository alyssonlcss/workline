// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

/**
 * Gera a base 100% offline de localidades do Ceará (municípios + polígonos IBGE +
 * distritos/subdistritos IBGE + bairros/vilas/povoados do OpenStreetMap + cache local).
 *
 * Uso: npm run geo:build (ou node apps/backend/scripts/build-offline-geo.mjs)
 * Saída: data/geo/ceara-localities.json
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', '..', '..', 'data');
const OUT_PATH = join(DATA_DIR, 'geo', 'ceara-localities.json');
const NOMINATIM_CACHE_PATH = join(DATA_DIR, 'nominatim-cache.json');

const CEARA_STATE_ID = '23';
const IBGE_MUNICIPIOS_URL = `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${CEARA_STATE_ID}/municipios`;
const IBGE_MALHA_URL = `https://servicodados.ibge.gov.br/api/v3/malhas/estados/${CEARA_STATE_ID}?formato=application/vnd.geo+json&qualidade=intermediaria&intrarregiao=municipio`;
const OVERPASS_URLS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

function normalizeName(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function roundCoord(n, decimals = 4) {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

function extractPolygons(geometry) {
  if (!geometry) return [];
  const rawPolygons =
    geometry.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates
        : [];

  const rings = [];
  for (const poly of rawPolygons) {
    if (!Array.isArray(poly) || poly.length === 0) continue;
    // Outer ring only (sufficient for municipality containment)
    const outer = poly[0];
    if (!Array.isArray(outer) || outer.length < 3) continue;
    const simplified = outer.map(([lon, lat]) => [roundCoord(lon, 4), roundCoord(lat, 4)]);
    rings.push(simplified);
  }
  return rings;
}

function computeBboxAndCentroid(rings) {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  let sumLat = 0;
  let sumLon = 0;
  let count = 0;

  for (const ring of rings) {
    for (const [lon, lat] of ring) {
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      sumLat += lat;
      sumLon += lon;
      count++;
    }
  }

  const centroidLat = count > 0 ? roundCoord(sumLat / count, 5) : 0;
  const centroidLon = count > 0 ? roundCoord(sumLon / count, 5) : 0;
  const marginKm =
    count > 0 ? roundCoord(haversineKm(centroidLat, centroidLon, maxLat, maxLon), 2) : 10;

  return {
    bbox: [roundCoord(minLat, 4), roundCoord(minLon, 4), roundCoord(maxLat, 4), roundCoord(maxLon, 4)],
    centroid: [centroidLat, centroidLon],
    marginKm,
  };
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': 'WorkLine-OfflineGeoBuilder/1.0',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

async function fetchOsmPlacesCeara() {
  // Bounding box covering Ceará: south=-7.9, west=-41.5, north=-2.7, east=-37.2
  const query = `[out:json][timeout:60];
(
  node["place"~"^(suburb|neighbourhood|quarter|village|hamlet|town|city|isolated_dwelling|locality)$"](-7.9,-41.5,-2.7,-37.2);
);
out body;`;

  for (const url of OVERPASS_URLS) {
    try {
      console.log(`[OfflineGeo] Consultando Overpass OSM (${url}) para bairros/vilas/localidades do Ceará...`);
      const data = await fetchJson(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
      });

      const places = [];
      for (const el of data.elements || []) {
        const name = el.tags?.name?.trim();
        if (!name || typeof el.lat !== 'number' || typeof el.lon !== 'number') continue;
        places.push({
          lat: roundCoord(el.lat, 4),
          lon: roundCoord(el.lon, 4),
          name,
          type: el.tags.place || 'locality',
        });
      }
      console.log(`[OfflineGeo] OSM retornou ${places.length} localidades no Ceará.`);
      return places;
    } catch (err) {
      console.warn(`[OfflineGeo] Mirror falhou (${url}): ${err.message}`);
    }
  }
  console.warn('[OfflineGeo] Aviso: todos os mirrors Overpass falharam, seguindo com IBGE + cache local.');
  return [];
}

async function loadExistingNominatimPlaces() {
  try {
    const raw = await readFile(NOMINATIM_CACHE_PATH, 'utf-8');
    const cache = JSON.parse(raw);
    const places = [];
    for (const [key, val] of Object.entries(cache)) {
      if (key.startsWith('search:') || !val || !val.bairro) continue;
      const parts = key.split(',');
      if (parts.length !== 2) continue;
      const lat = parseFloat(parts[0]);
      const lon = parseFloat(parts[1]);
      if (Number.isNaN(lat) || Number.isNaN(lon)) continue;
      places.push({
        lat: roundCoord(lat, 4),
        lon: roundCoord(lon, 4),
        name: String(val.bairro).trim(),
        type: 'cached',
      });
    }
    console.log(`[OfflineGeo] Incorporados ${places.length} pontos do nominatim-cache.json.`);
    return places;
  } catch {
    return [];
  }
}

async function main() {
  console.log('[OfflineGeo] Baixando lista de municípios do Ceará (IBGE)...');
  const ibgeList = await fetchJson(IBGE_MUNICIPIOS_URL);
  const nameById = new Map();
  for (const m of ibgeList) {
    nameById.set(String(m.id), m.nome);
  }
  console.log(`[OfflineGeo] ${nameById.size} municípios encontrados.`);

  console.log('[OfflineGeo] Baixando malha geográfica (polígonos) dos municípios do Ceará (IBGE)...');
  const geojson = await fetchJson(IBGE_MALHA_URL);

  const municipalities = [];
  for (const feature of geojson.features || []) {
    const codarea = String(feature.properties?.codarea || '');
    const name = nameById.get(codarea);
    if (!name) continue;
    const rings = extractPolygons(feature.geometry);
    if (rings.length === 0) continue;
    const { bbox, centroid, marginKm } = computeBboxAndCentroid(rings);
    municipalities.push({
      id: codarea,
      name,
      norm: normalizeName(name),
      centroid,
      bbox,
      marginKm,
      rings,
    });
  }
  console.log(`[OfflineGeo] ${municipalities.length} polígonos de municípios processados.`);

  const [osmPlaces, cachedPlaces] = await Promise.all([
    fetchOsmPlacesCeara(),
    loadExistingNominatimPlaces(),
  ]);

  // Deduplicate places by rounded cell + normalized name
  const seen = new Set();
  const compactPlaces = [];
  for (const p of [...osmPlaces, ...cachedPlaces]) {
    const key = `${p.lat.toFixed(3)},${p.lon.toFixed(3)}|${normalizeName(p.name)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // Compact tuple: [lat, lon, name, priority]
    // priority: 1=suburb/neighbourhood/quarter, 2=village/town/city, 3=hamlet/locality/cached
    const prio =
      p.type === 'suburb' || p.type === 'neighbourhood' || p.type === 'quarter'
        ? 1
        : p.type === 'village' || p.type === 'town' || p.type === 'city'
          ? 2
          : 3;
    compactPlaces.push([p.lat, p.lon, p.name, prio]);
  }

  const dataset = {
    version: 1,
    generatedAt: new Date().toISOString(),
    state: 'CE',
    municipalities,
    places: compactPlaces,
  };

  await mkdir(dirname(OUT_PATH), { recursive: true });
  const serialized = JSON.stringify(dataset);
  await writeFile(OUT_PATH, serialized, 'utf-8');
  const sizeMb = (Buffer.byteLength(serialized, 'utf-8') / (1024 * 1024)).toFixed(2);
  console.log(`[OfflineGeo] Base salva com sucesso em ${OUT_PATH} (${sizeMb} MB, ${municipalities.length} municípios, ${compactPlaces.length} localidades).`);
}

main().catch((err) => {
  console.error('[OfflineGeo] Erro fatal:', err);
  process.exit(1);
});
