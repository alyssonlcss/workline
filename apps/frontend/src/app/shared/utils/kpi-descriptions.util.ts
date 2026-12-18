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
    description: 'Representa o TME, corresponde ao tempo médio de reparo das ordens secundárias (BT).',
    metaPts: 15,
    maxPts: 18.41,
    unit: ' min',
    dec: 1,
  },
  tmrsecund: {
    description: 'Representa o TME, corresponde ao tempo médio de reparo das ordens secundárias (BT).',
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
