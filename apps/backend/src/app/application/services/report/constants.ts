export const KPI_DEDUP_BY_DATE = new Set(['1º Login', '1º Desloc.', 'Retorno Base']);

export const KPI_DIRECTIONS: Record<string, 'higher-is-better' | 'lower-is-better'> = {
  'OS Dia': 'higher-is-better',
  'Eficiência': 'higher-is-better',
  'Utilização': 'higher-is-better',
  'TaskTime': 'higher-is-better',
  'TMR Secundário': 'lower-is-better',
  'TME IMP': 'lower-is-better',
  '1º Login': 'lower-is-better',
  '1º Desloc.': 'lower-is-better',
  'Retorno Base': 'lower-is-better',
};

export const KPI_ALIASES: Record<string, string[]> = {
  'OS Dia': ['Ativ/Equipe/Dia', 'OS Dia', 'OS/Dia', 'OS_Dia'],
  'Eficiência': ['Eficiencia', 'Eficiência'],
  'Utilização': ['Utilização', 'Utilizacao'],
  'TaskTime': ['Tasktime', 'TaskTime', 'Task Time', 'TASKTIME'],
  'TMR Secundário': ['TMR Secundário', 'TMR Secundario', 'TMR Secund.', 'TR Ordem Secundário', 'TR Ordem Sencundário equipe'],
  'TME IMP': ['TMR Improd.', 'TMR Improd', 'TME IMP', 'TME_IMP'],
  '1º Login': ['1º Login Corrigido', '1o Login Corrigido', '1º Login', '1o Login', 'Primeiro Login'],
  '1º Desloc.': ['1º Desloc', '1º Desloc.', '1o Desloc'],
  'Retorno Base': ['Retorno a Base', 'Retorno Base', 'Retorno à Base'],
};

export interface KpiThreshold {
  kpi: string;
  direction: 'higher-is-better' | 'lower-is-better';
  worst: number;
  meta: number;
  metaScore: number;
  best: number;
  maxScore: number;
}

/**
 * Tabela oficial de pesos e metas de Produtividade:
 * - Eficiência:      Meta 100% (10 pts) | Máx 115% (11,7 pts)  | Mín 80% (0)
 * - Utilização:      Meta 85%  (10 pts) | Máx 88%  (11,2 pts)  | Mín 60% (0)
 * - Ativ/Equipe/Dia: Meta 4,4  (15 pts) | Máx 5,5  (16,5 pts)  | Mín 1,0 (0)
 * - TMR Secundário:  Meta 50   (15 pts) | Máx 45   (18,41 pts) | Mín 72  (0)
 * - TaskTime:        Meta 50%  (15 pts) | Máx 65%  (23,34 pts) | Mín 40% (0)
 * - TMR Improd.:     Meta 20   (10 pts) | Máx 17   (13,8 pts)  | Mín 28  (0)
 * - 1º Login:        Meta 8    (10 pts) | Máx 7    (13,6 pts)  | Mín 12  (0)
 * - 1º Desloc:       Meta 25   (10 pts) | Máx 20   (13,6 pts)  | Mín 30  (0)
 * - Retorno a Base:  Meta 40   (5 pts)  | Máx 35   (7,5 pts)   | Mín 50  (0)
 * (Total oficial: 9 KPIs somando 100 pts na Meta e 129,65 ≈ 130 pts no Máximo.)
 */
export const KPI_THRESHOLDS: KpiThreshold[] = [
  { kpi: 'OS Dia',         direction: 'higher-is-better', worst: 1.0, meta: 4.4, metaScore: 15, best: 5.5, maxScore: 16.5  },
  { kpi: 'Eficiência',     direction: 'higher-is-better', worst: 80,  meta: 100, metaScore: 10, best: 115, maxScore: 11.7  },
  { kpi: 'Utilização',     direction: 'higher-is-better', worst: 60,  meta: 85,  metaScore: 10, best: 88,  maxScore: 11.2  },
  { kpi: 'TaskTime',       direction: 'higher-is-better', worst: 40,  meta: 50,  metaScore: 15, best: 65,  maxScore: 23.34 },
  { kpi: 'TMR Secundário', direction: 'lower-is-better',  worst: 72,  meta: 50,  metaScore: 15, best: 45,  maxScore: 18.41 },
  { kpi: 'TME IMP',        direction: 'lower-is-better',  worst: 28,  meta: 20,  metaScore: 10, best: 17,  maxScore: 13.8  },
  { kpi: '1º Login',       direction: 'lower-is-better',  worst: 12,  meta: 8,   metaScore: 10, best: 7,   maxScore: 13.6  },
  { kpi: '1º Desloc.',     direction: 'lower-is-better',  worst: 30,  meta: 25,  metaScore: 10, best: 20,  maxScore: 13.6  },
  { kpi: 'Retorno Base',   direction: 'lower-is-better',  worst: 50,  meta: 40,  metaScore: 5,  best: 35,  maxScore: 7.5   },
];

/** Meta oficial do Scorecard de Produtividade (85 pts; soma dos 9 KPIs na meta = 100 pts; teto máximo = 129,65 pts). */
export const SCORECARD_TARGET_POINTS = 85;
export const SCORECARD_MAX_POINTS = Math.round(KPI_THRESHOLDS.reduce((s, t) => s + t.maxScore, 0) * 100) / 100; // 129.65

/** Column config for computing per-day KPI averages from the desloc (Tab_Completa) CSV. */
export const KPI_DESLOC_DAILY_CONFIG: Record<string, {
  aliases: string[];
  aliases2?: string[];
  scale?: number;
  countBy?: string[];
  dedup?: boolean;
  ratioMode?: 'sum_divided_by_sum' | 'avg_of_ratios';
}> = {
  'OS Dia':       { aliases: [], countBy: ['Nr_Ordem', 'Nr Ordem', 'NR_ORDEM', 'Numero OS', 'Número OS'] },
  '1º Login':     { aliases: ['1º Login Corrigido', '1o Login Corrigido', '1º Login', '1o Login'] },
  '1º Desloc.':   { aliases: ['1º Desloc', '1o Desloc'] },
  'Retorno Base': { aliases: ['Retorno a base', 'Retorno a Base', 'Retorno Base'] },
  'TME IMP':      { aliases: ['TR Ordem Imp SS equipe', 'TR Ordem Imp SS'] },
  'Eficiência':   { aliases: ['TEMPO_PADRAO_TOTAL_CAL'], aliases2: ['TR_TOTAL_CAL'], scale: 100 },
  'Utilização':   { aliases: ['HT total', 'HT Total'], aliases2: ['HD Total'], scale: 100, dedup: true },
};
