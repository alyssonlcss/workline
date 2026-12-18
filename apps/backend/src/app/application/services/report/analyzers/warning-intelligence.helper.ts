// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { KpiInsight, TeamKpiScorecard } from '../types.js';
import type { TeamTaskTimeBreakdown } from '../builders/tasktime.helper.js';
import type { TmrSecundarioTeamAnalysis } from './tmr-secundario.analyzer.js';
import { computeActionPlanEnrichment } from '../builders/action-plan-enrichment.helper.js';
import { lostPts } from '../builders/action-plan-intelligence.helper.js';
import { round1 } from '../csv-utils.js';

export type WarningOwner = 'Supervisor' | 'COI' | 'Backoffice';

export interface EnrichedDesvioItem {
  name: string;
  priority: number;
  avgMin: number;
  count: number;
  globalAvg: number;
  limitMin?: number;
  owner?: WarningOwner;
  pointsLost?: number;
  detailTag?: string;
}

export function resolveDesvioOwner(name: string): WarningOwner {
  if (name === 'Calendário Errado') return 'Backoffice';
  if (name === 'Sem OS') return 'COI';
  return 'Supervisor';
}

export function buildExtraKpiDesvios(
  sc: TeamKpiScorecard,
  taskTime: TeamTaskTimeBreakdown | undefined,
  tmrSec: TmrSecundarioTeamAnalysis | undefined,
  diasTrab: number,
): EnrichedDesvioItem[] {
  const extras: EnrichedDesvioItem[] = [];

  if (sc.kpiStatus.taskTime === 'below' && taskTime) {
    const pts = lostPts(sc, 'taskTime');
    const hdDia = Math.round(taskTime.hdTotalMin / Math.max(1, taskTime.workedDays));
    const trProdDia = Math.round(taskTime.trProdMin / Math.max(1, taskTime.workedDays));
    const deficitMin = Math.max(1, Math.round(hdDia * 0.5 - trProdDia));
    extras.push({
      name: 'TaskTime',
      priority: 1.5,
      avgMin: Math.round(taskTime.taskTimePct),
      count: diasTrab,
      globalAvg: 50,
      owner: 'Supervisor',
      pointsLost: pts,
      detailTag: `${taskTime.taskTimePct.toFixed(1).replace('.', ',')}% (faltam +${deficitMin}m/dia prod.)`,
    });
  }

  if (sc.kpiStatus.tmrSecundario === 'below' && sc.kpis.tmrSecundario != null) {
    const pts = lostPts(sc, 'tmrSecundario');
    const profileTag = tmrSec
      ? tmrSec.profile === 'outlier'
        ? `Picos Isolados (${tmrSec.outliersCount}/${tmrSec.totalSecondaryOrders} OS >2× med.)`
        : `Execução Lenta (mediana ${tmrSec.medianMin.toFixed(1).replace('.', ',')}m)`
      : 'Acima da meta (≤50m)';
    extras.push({
      name: 'TMR Secundário',
      priority: 2.5,
      avgMin: Math.round(sc.kpis.tmrSecundario),
      count: tmrSec?.ordersAboveMeta ?? diasTrab,
      globalAvg: 50,
      owner: 'Supervisor',
      pointsLost: pts,
      detailTag: `${sc.kpis.tmrSecundario.toFixed(1).replace('.', ',')}m · ${profileTag}`,
    });
  }

  return extras;
}

export function buildDirectRecurrentAction(top: EnrichedDesvioItem | undefined, tmrSec?: TmrSecundarioTeamAnalysis): string | undefined {
  if (!top) return undefined;
  switch (top.name) {
    case 'TaskTime':
      return 'Reduzir janelas sem ordem, deslocamentos improdutivos e tempo parado para elevar tempo produtivo a 50% da jornada.';
    case 'TMR Secundário':
      return tmrSec?.profile === 'outlier'
        ? `Auditar picos isolados (ex.: OS ${tmrSec.flaggedOrders[0]?.nr_ordem ?? 'críticas'}) — foco em logística/material e liberação imediata no E-order após conclusão segura.`
        : `Atacar gargalos de logística, material, apoio e liberação no E-order em ${tmrSec?.topCauses[0]?.causa ?? 'serviços BT'} (preservando sempre a segurança).`;
    case '1º Login':
      return 'Garantir Log In no E-order até o horário do Início Calendário (meta ≤8 min).';
    case '1º Desloc.':
      return 'Antecipar checklist/separação de materiais para sair da base em até 25 min após o 1º despacho.';
    case 'Retorno a Base':
      return 'Encerrar a jornada (Log Off) imediatamente ao chegar na base (meta ≤40 min após última OS).';
    case 'TME IMP':
      return 'Liberar OS improdutivas imediatamente após constatação em campo (meta ≤20 min) com "A Caminho" registrado.';
    case 'Partida':
    case 'Desl. Intervalo':
      return 'Eliminar espera entre despacho/intervalo e início do deslocamento ("A Caminho").';
    case 'Calendário Errado':
      return 'Acionar Backoffice para ajustar a grade de Início/Fim Calendário da equipe no M300.';
    default:
      return undefined;
  }
}

export function buildRecurrentWarningIntelligence(
  sc: TeamKpiScorecard,
  allScorecard: TeamKpiScorecard[],
  kpis: KpiInsight[],
  offendingDates: string[],
  desvios: EnrichedDesvioItem[],
  tmrSec?: TmrSecundarioTeamAnalysis,
): {
  score: number;
  targetScore: number;
  pointsLostTotal: number;
  severity: 'critico' | 'alto' | 'ajuste_fino';
  trendStatus?: 'improving' | 'worsening' | 'stable';
  trendLabel?: string;
  weekdayPattern?: string;
  directAction?: string;
} {
  const targetScore = sc.targetScore ?? 100;
  const pointsLostTotal = round1(
    lostPts(sc, 'osDia') + lostPts(sc, 'eficiencia') + lostPts(sc, 'utilizacao') +
    lostPts(sc, 'taskTime') + lostPts(sc, 'tmrSecundario') + lostPts(sc, 'tmeImp') +
    lostPts(sc, 'primeiroLogin') + lostPts(sc, 'primeiroDesloc') + lostPts(sc, 'retornoBase'),
  );
  const severity = sc.score < 70 || pointsLostTotal >= 20 ? 'critico' : sc.score < 90 || pointsLostTotal >= 8 ? 'alto' : 'ajuste_fino';
  const enrich = computeActionPlanEnrichment(sc.team, sc, allScorecard, kpis, offendingDates);

  return {
    score: sc.score,
    targetScore,
    pointsLostTotal,
    severity,
    trendStatus: enrich.trendStatus,
    trendLabel: enrich.trendLabel,
    weekdayPattern: enrich.weekdayPattern,
    directAction: buildDirectRecurrentAction(desvios[0], tmrSec),
  };
}
