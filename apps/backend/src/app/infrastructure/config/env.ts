// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { config as loadEnvironment } from 'dotenv';
import { z } from 'zod';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

loadEnvironment();

const booleanFromEnvironment = z
  .union([z.boolean(), z.string().trim().toLowerCase()])
  .transform((value, context) => {
    if (typeof value === 'boolean') {
      return value;
    }

    if (['true', '1', 'yes', 'y', 'on'].includes(value)) {
      return true;
    }

    if (['false', '0', 'no', 'n', 'off'].includes(value)) {
      return false;
    }

    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Expected a boolean-like environment value.',
    });

    return z.NEVER;
  });

export function resolveDefaultDataDir(): string {
  if (process.env.WORKLINE_DATA_DIR && process.env.WORKLINE_DATA_DIR.trim().length > 0) {
    return process.env.WORKLINE_DATA_DIR.trim();
  }
  const cwd = process.cwd();
  const normalized = cwd.replace(/\\/g, '/');
  if (
    normalized.endsWith('/apps/backend') ||
    normalized.endsWith('/apps/frontend') ||
    normalized.endsWith('/apps/desktop')
  ) {
    return join(cwd, '..', '..', 'data');
  }
  if (normalized.endsWith('/apps')) {
    return join(cwd, '..', 'data');
  }
  return join(cwd, 'data');
}

const environmentSchema = z.object({
  PORT: z.coerce.number().default(3001),
  SPOTFIRE_ANALYSIS_URL: z.string().min(1).optional(),
  SPOTFIRE_REPORT_URL: z.string().min(1).optional(),
  SPOTFIRE_USERNAME: z.string().optional().default(''),
  SPOTFIRE_PASSWORD: z.string().optional().default(''),
  SPOTFIRE_BROWSER_PATH: z.string().optional().default(''),
  SPOTFIRE_BROWSER_WS_ENDPOINT: z.string().optional().transform(v => v && v.trim().length > 0 ? v : undefined),
  SPOTFIRE_USER_DATA_DIR: z.string().optional().default(''),
  SPOTFIRE_PROFILE_DIRECTORY: z.string().optional().default(''),

  SPOTFIRE_FILTER_PANEL_LABEL: z.string().optional().default('Filters').transform(v => v && v.trim().length > 0 ? v : 'Filters'),
  SPOTFIRE_EXPORT_MENU_LABEL: z.string().optional().default('Export table').transform(v => v && v.trim().length > 0 ? v : 'Export table'),
  SPOTFIRE_EXPORT_PARENT_MENU_LABEL: z.string().optional().default('Export').transform(v => v && v.trim().length > 0 ? v : 'Export'),
  SPOTFIRE_OUTPUT_DIR: z.string().optional().default(''),
  SPOTFIRE_DOWNLOAD_TABLES: z.string().default('Tab_Completa-Deslocamentos,Desvios-Relatório_Geral:Desvios'),
  SPOTFIRE_DEBUG: booleanFromEnvironment.default(false),
  REPORT_OUTPUT_FILE_NAME: z.string().default('workline-report.json'),

  // External Incidence Integration (isolated from Spotfire/M300)
  EXTERNAL_INCIDENCE_WEB_URL: z.string().optional().default(''),
  EXTERNAL_INCIDENCE_API_URL: z.string().optional().default(''),
  INCIDENCE_DETAIL_URL_TEMPLATE: z.string().optional().default(''),
  MAPS_URL_TEMPLATE: z.string().optional().default('https://www.google.com/maps/place/'),

  // Offline Portable Routing Engine (GraphHopper local)
  ROUTING_ENGINE_PORT: z.coerce.number().default(8989),
  ROUTING_TIME_FACTOR: z.coerce.number().default(1.0),
});

function parseCsvList(raw: string): string[] {
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function parseDownloadTargets(raw: string): Array<{ analysisTab: string; tableTitle: string; fileAlias?: string }> {
  const results: Array<{ analysisTab: string; tableTitle: string; fileAlias?: string }> = [];

  const entries = raw.split(',').map(e => e.trim()).filter(e => e.length > 0);

  for (const entry of entries) {
    const segments = entry.split('-');
    if (segments.length < 2) {
      throw new Error(`Invalid SPOTFIRE_DOWNLOAD_TABLES entry "${entry}": expected "Aba-Tabela" format (use - to separate tab from tables)`);
    }

    const analysisTab = segments[0].replace(/_/g, ' ');

    for (let i = 1; i < segments.length; i++) {
      const [tableRaw, aliasRaw] = segments[i].split(':');
      const tableTitle = tableRaw.replace(/_/g, ' ');
      const fileAlias = aliasRaw?.trim().replace(/_/g, ' ') || undefined;
      results.push({ analysisTab, tableTitle, ...(fileAlias ? { fileAlias } : {}) });
    }
  }

  return results;
}

const parsedEnvironment = environmentSchema.parse(process.env);
const resolvedAnalysisUrl = parsedEnvironment.SPOTFIRE_ANALYSIS_URL ?? parsedEnvironment.SPOTFIRE_REPORT_URL ?? '';

if (!resolvedAnalysisUrl) {
  console.warn('[Config] SPOTFIRE_ANALYSIS_URL não definido no .env — visualização offline funcionará normalmente, mas extração do Spotfire exigirá configuração.');
}

export type BasesConfig = {
  extraTeamTags?: string[];
  limits?: Record<string, number>;
  polos: Array<{
    name: string;
    matchType: 'direct_prefix' | 'infix_type_with_base_prefix';
    ignoreTeamTags?: string[];
    limits?: Record<string, number>;
    typeIdentifiers?: { propria: string[]; parceira: string[] };
    bases: Array<{
      name: string;
      propria?: { prefixes?: string[]; localBase?: { city?: string; place?: string[] } };
      parceira?: { prefixes?: string[]; localBase?: { city?: string; place?: string[] } };
      prefixes?: string[];
    }>;
  }>;
};

let basesConfig: BasesConfig = { polos: [] };
try {
  const basesConfigPath = join(process.cwd(), 'polos.json');
  basesConfig = JSON.parse(readFileSync(basesConfigPath, 'utf-8'));
} catch (err) {
  console.warn('Failed to load polos.json, bases filtering might not work properly.', err);
}

export const environment = {
  port: parsedEnvironment.PORT,
  spotfire: {
    analysisUrl: resolvedAnalysisUrl,
    username: parsedEnvironment.SPOTFIRE_USERNAME,
    password: parsedEnvironment.SPOTFIRE_PASSWORD,
    headless: true,
    browserPath: parsedEnvironment.SPOTFIRE_BROWSER_PATH,
    browserWSEndpoint: parsedEnvironment.SPOTFIRE_BROWSER_WS_ENDPOINT,
    userDataDir: parsedEnvironment.SPOTFIRE_USER_DATA_DIR,
    profileDirectory: parsedEnvironment.SPOTFIRE_PROFILE_DIRECTORY,

    filterPanelLabel: parsedEnvironment.SPOTFIRE_FILTER_PANEL_LABEL,
    exportMenuLabel: parsedEnvironment.SPOTFIRE_EXPORT_MENU_LABEL,
    exportParentMenuLabel: parsedEnvironment.SPOTFIRE_EXPORT_PARENT_MENU_LABEL,
    outputDirectory: parsedEnvironment.SPOTFIRE_OUTPUT_DIR && parsedEnvironment.SPOTFIRE_OUTPUT_DIR.trim().length > 0
      ? parsedEnvironment.SPOTFIRE_OUTPUT_DIR
      : resolveDefaultDataDir(),
    downloadTargets: parseDownloadTargets(parsedEnvironment.SPOTFIRE_DOWNLOAD_TABLES),
    debug: parsedEnvironment.SPOTFIRE_DEBUG,
  },
  report: {
    outputFileName: parsedEnvironment.REPORT_OUTPUT_FILE_NAME,
    basesConfig,
    extraTeamTags: basesConfig.extraTeamTags || [],
  },
  externalIncidence: {
    webUrl: parsedEnvironment.EXTERNAL_INCIDENCE_WEB_URL,
    apiUrl: parsedEnvironment.EXTERNAL_INCIDENCE_API_URL,
    detailUrlTemplate: parsedEnvironment.INCIDENCE_DETAIL_URL_TEMPLATE,
    mapsUrlTemplate: parsedEnvironment.MAPS_URL_TEMPLATE,
  },
  routing: {
    enginePort: parsedEnvironment.ROUTING_ENGINE_PORT,
    timeFactor: parsedEnvironment.ROUTING_TIME_FACTOR,
  },
} as const;

export function getLimit(key: string, poloName?: string, fallback: number = 0): number {
  if (poloName) {
    const poloConfig = basesConfig.polos.find(p => p.name === poloName);
    if (poloConfig?.limits && typeof poloConfig.limits[key] === 'number') {
      return poloConfig.limits[key];
    }
  }
  if (basesConfig.limits && typeof basesConfig.limits[key] === 'number') {
    return basesConfig.limits[key];
  }
  return fallback;
}

export type Environment = typeof environment;
