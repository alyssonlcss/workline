// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

export interface KpiVisualMeta {
  description: string;
  metaPts: number;
  maxPts: number;
  unit: '%' | ' min' | '';
  dec: number;
}

const KPI_META: Record<string, KpiVisualMeta> = {
  osdia: {
    description: 'Ativ/Equipe/Dia — Representa a quantidade de Ordens atendidas.',
    metaPts: 15,
    maxPts: 16.5,
    unit: '',
    dec: 1,
  },
  eficiencia: {
    description: 'Corresponde ao comparativo do tempo de execução com o tempo de execução padrão.',
    metaPts: 10,
    maxPts: 11.7,
    unit: '%',
    dec: 1,
  },
  tasktime: {
    description: 'Corresponde ao percentual do tempo das ordens em reparo em relação ao tempo disponível. (Obs.: não considera o deslocamento ou o "reparo" das ordens improdutivas.)',
    metaPts: 15,
    maxPts: 23.34,
    unit: '%',
    dec: 1,
  },
  utilizacao: {
    description: 'Corresponde ao valor de hora trabalhada / hora disponível.',
    metaPts: 10,
    maxPts: 11.2,
    unit: '%',
    dec: 1,
  },
  tmrsecundario: {
    description: 'Tempo médio de reparo das ordens secundárias (BT). A meta de ≤ 50 min é avaliada sobre a média diária de todas as ordens secundárias da equipe — não por ordem isolada. Na análise detalhada, o Tempo Padrão da atividade ajuda a distinguir desvios reais de execução de ocorrências BT complexas executadas dentro do padrão.',
    metaPts: 15,
    maxPts: 18.41,
    unit: ' min',
    dec: 1,
  },
  tmrsecund: {
    description: 'Tempo médio de reparo das ordens secundárias (BT). A meta de ≤ 50 min é avaliada sobre a média diária de todas as ordens secundárias da equipe — não por ordem isolada. Na análise detalhada, o Tempo Padrão da atividade ajuda a distinguir desvios reais de execução de ocorrências BT complexas executadas dentro do padrão.',
    metaPts: 15,
    maxPts: 18.41,
    unit: ' min',
    dec: 1,
  },
  tmeimp: {
    description: 'Corresponde ao tempo do reparo das ordens improdutivas.',
    metaPts: 10,
    maxPts: 13.8,
    unit: ' min',
    dec: 0,
  },
  tmeimprodutivo: {
    description: 'Corresponde ao tempo do reparo das ordens improdutivas.',
    metaPts: 10,
    maxPts: 13.8,
    unit: ' min',
    dec: 0,
  },
  '1login': {
    description: 'Corresponde ao tempo que a equipe levou para fazer o 1º login no E-order.',
    metaPts: 10,
    maxPts: 13.6,
    unit: ' min',
    dec: 0,
  },
  '1desloc': {
    description: 'Corresponde ao tempo que a equipe levou para sinalizar o 1º deslocamento no E-order.',
    metaPts: 10,
    maxPts: 13.6,
    unit: ' min',
    dec: 0,
  },
  '1deslocamento': {
    description: 'Corresponde ao tempo que a equipe levou para sinalizar o 1º deslocamento no E-order.',
    metaPts: 10,
    maxPts: 13.6,
    unit: ' min',
    dec: 0,
  },
  retornobase: {
    description: 'Corresponde ao tempo entre a finalização da última ordem até o horário de logoff. (Obs.: por regra, a equipe só deve fazer o logoff ao chegar na base.)',
    metaPts: 5,
    maxPts: 7.5,
    unit: ' min',
    dec: 0,
  },
  retornoabase: {
    description: 'Corresponde ao tempo entre a finalização da última ordem até o horário de logoff. (Obs.: por regra, a equipe só deve fazer o logoff ao chegar na base.)',
    metaPts: 5,
    maxPts: 7.5,
    unit: ' min',
    dec: 0,
  },
};

function normalizeKpiKey(name: string): string {
  return (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
}

export function getKpiVisualMeta(kpiName: string): KpiVisualMeta | undefined {
  return KPI_META[normalizeKpiKey(kpiName)];
}

export function getKpiDescription(kpiName: string): string {
  return getKpiVisualMeta(kpiName)?.description ?? '';
}

export function formatKpiValue(value: number | null | undefined, kpiName: string): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const meta = getKpiVisualMeta(kpiName);
  const dec = meta?.dec ?? 0;
  const formatted = value.toFixed(dec).replace('.', ',');
  return `${formatted}${meta?.unit ?? ''}`;
}

export interface KpiBarScaleInput {
  kpi?: string;
  direction?: string;
  metaTarget?: number;
  average?: number;
  topTeams?: Array<{ value: number }>;
  opportunityTeams?: Array<{ value: number }>;
  chartConfig?: { worst: number; best: number; direction: 'h' | 'l'; meta?: number };
}

function getNaturalScaleMax(kpi?: KpiBarScaleInput): number {
  const cfg = kpi?.chartConfig;
  const meta = cfg?.meta ?? kpi?.metaTarget ?? 0;
  const isLower = cfg?.direction === 'l' || kpi?.direction === 'lower-is-better';
  const visualMeta = kpi?.kpi ? getKpiVisualMeta(kpi.kpi) : undefined;
  const isPct = visualMeta?.unit === '%';

  const vals = [
    cfg?.worst ?? 0,
    cfg?.best ?? 0,
    isLower ? meta * 1.35 : meta * 1.2,
    kpi?.average ?? 0,
    ...(kpi?.topTeams ?? []).map((t) => t.value),
    ...(kpi?.opportunityTeams ?? []).map((t) => t.value),
  ].filter((v) => Number.isFinite(v) && v >= 0);

  const peak = vals.length > 0 ? Math.max(...vals) : 100;

  // KPIs percentuais com meta <= 85% (ex.: TaskTime 50%, Utilização 85%): escala 0..100% exata
  if (isPct && !isLower && meta > 0 && meta <= 85) {
    return Math.max(100, peak);
  }
  return Math.max(peak * 1.08, 1);
}

/**
 * Calcula largura da barra (2..100%) em escala natural proporcional partindo do zero (0 -> max):
 * - TaskTime (meta 50%) e Utilização (meta 85%): escala 0..100%, deixando 50% exatamente na metade.
 * - Demais KPIs (maior ou menor é melhor): escala natural 0..max, sempre proporcional ao valor real.
 */
export function computeKpiBarWidthPct(value: number, kpi?: KpiBarScaleInput): number {
  if (!Number.isFinite(value)) return 2;
  const maxScale = getNaturalScaleMax(kpi);
  const pct = (Math.max(0, value) / maxScale) * 100;
  return Math.max(2, Math.min(100, pct));
}

export function computeKpiMetaLinePct(metaTarget: number, kpi?: KpiBarScaleInput): number {
  const target = kpi?.chartConfig?.meta ?? metaTarget;
  return computeKpiBarWidthPct(target, kpi);
}
