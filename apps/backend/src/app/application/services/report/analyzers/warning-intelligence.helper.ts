// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type {
  KpiInsight,
  PrimeiroDeslocTeamAnalysis,
  PrimeiroLoginTeamAnalysis,
  RetornoBaseTeamAnalysis,
  TeamKpiScorecard,
  TmeImpTeamAnalysis,
  UtilizacaoTeamAnalysis,
} from '../types.js';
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
  probableCause?: string;
}

export interface ProbableCauseContext {
  sc: TeamKpiScorecard;
  util?: UtilizacaoTeamAnalysis;
  retornoAna?: RetornoBaseTeamAnalysis;
  tmeAna?: TmeImpTeamAnalysis;
  deslocAna?: PrimeiroDeslocTeamAnalysis;
  loginAna?: PrimeiroLoginTeamAnalysis;
  taskTime?: TeamTaskTimeBreakdown;
  tmrSecAna?: TmrSecundarioTeamAnalysis;
}

export function inferProbableCauseForDesvio(d: EnrichedDesvioItem, ctx: ProbableCauseContext): string | undefined {
  const { sc, util, retornoAna, tmeAna, deslocAna, loginAna, taskTime, tmrSecAna } = ctx;

  switch (d.name) {
    case 'TaskTime': {
      if (!taskTime) return 'baixa conversão da jornada em reparo produtivo (ociosidade, deslocamento ou OS IMP).';
      const days = Math.max(1, taskTime.workedDays);
      const hd = Math.max(1, taskTime.hdTotalMin);
      const tlPct = Math.round((taskTime.tlTotalMin / hd) * 100);
      const impPct = Math.round((taskTime.trImpMin / hd) * 100);
      const idleMinTotal = Math.max(0, taskTime.hdTotalMin - taskTime.trProdMin - taskTime.tlTotalMin - taskTime.trImpMin);
      const idlePct = Math.round((idleMinTotal / hd) * 100);
      const reasons: string[] = [];
      if (idlePct >= tlPct && idlePct >= 15) {
        const coiDriven = (util?.semOrdemTotalMin ?? 0) > (util?.tempPrepTotalMin ?? 0) * 1.4;
        reasons.push(coiDriven ? `ociosidade (${idlePct}% da jornada, puxada por espera sem OS [COI])` : `ociosidade elevada (${idlePct}% da jornada, ~${Math.round(idleMinTotal / days)}m/dia parados)`);
      } else if (tlPct >= 25) {
        reasons.push(`alto tempo em deslocamento (${tlPct}% da jornada — possível dispersão de rotas)`);
      }
      if (taskTime.pctImpOrders >= 12 || impPct >= 6) {
        reasons.push(`${taskTime.impOrders} OS improdutivas (${Math.round(taskTime.pctImpOrders)}% do volume, que zeram TaskTime)`);
      }
      return reasons.length > 0 ? reasons.join(' + ') : `deslocamento (${tlPct}%) e ociosidade (${idlePct}%) comprimindo o tempo produtivo`;
    }
    case 'TMR Secundário': {
      if (!tmrSecAna) return 'demora em logística/material ou encerramento tardio no E-order nas ordens BT.';
      const parts: string[] = [];
      if (tmrSecAna.summary.countIntervaloNoReparo > 0) {
        parts.push(`intervalo de refeição aberto durante o atendimento em ${tmrSecAna.summary.countIntervaloNoReparo} OS`);
      }
      if (tmrSecAna.summary.countPossivelApontamento > 0) {
        parts.push(`apontamento tardio de status (TL ≤1m em ${tmrSecAna.summary.countPossivelApontamento} OS)`);
      }
      if (tmrSecAna.summary.countImprodutivaBt > 0) {
        parts.push(`${tmrSecAna.summary.countImprodutivaBt} OS improdutivas BT puxando a média`);
      }
      if (parts.length > 0) return parts.join(' + ');
      const topC = tmrSecAna.topCauses[0];
      return tmrSecAna.profile === 'outlier'
        ? `picos isolados (ex.: ${topC?.causa ?? 'OS críticas'}) — provável espera por material/apoio ou liberação tardia no E-order`
        : `demora recorrente em ${topC ? `${topC.causa} (${topC.count} OS)` : 'serviços BT'} — revisar kit de viatura, apoio e liberação imediata após conclusão segura`;
    }
    case '1º Login': {
      const hasCalErr = util?.flaggedOrders?.some((o) => o.flags?.includes('calendario_errado'));
      const worst = [...(loginAna?.flaggedDays ?? [])].sort((a, b) => b.primeiro_login_min - a.primeiro_login_min)[0];
      if (hasCalErr) return 'divergência na grade de Início Calendário no M300 [Backoffice] ou abertura tardia real do E-order';
      if (worst && worst.primeiro_login_min >= 30) return `picos severos (até ${Math.round(worst.primeiro_login_min)}m em ${worst.date_ref}) indicando esquecimento de login ou falha no coletor`;
      return `abertura tardia do E-order após o Início Calendário${worst ? ` (pico ${Math.round(worst.primeiro_login_min)}m em ${worst.date_ref})` : ''}`;
    }
    case '1º Desloc.': {
      const semDesloc = deslocAna?.summary.countSemDeslocRegistrado ?? 0;
      if (semDesloc > 0) return `${semDesloc} dia(s) sem marcação de "A Caminho" na 1ª OS + retenção na saída da base`;
      if (sc.kpiStatus.primeiroLogin === 'below') return 'efeito cascata do atraso no 1º Login somado à retenção matinal na base (checklist/material)';
      return 'retenção matinal na base após 1º despacho (separação de material/checklist ou demora para acionar "A Caminho")';
    }
    case 'Retorno a Base': {
      const hasIntUlt = util?.flaggedOrders?.some((o) => o.flags?.includes('intervalo_por_ultimo'));
      if (hasIntUlt) return 'intervalo de refeição realizado no fim do turno após a última OS (alonga o retorno em ~60m)';
      if (d.avgMin >= 80) return 'provável esquecimento de efetuar Log Off ao chegar na base ou última OS muito distante';
      return 'demora para realizar Log Off na chegada à base ou deslocamento final prolongado';
    }
    case 'TME IMP': {
      const semDesl = tmeAna?.summary.countSemDeslocamento ?? 0;
      const causeCounts = new Map<string, number>();
      for (const o of tmeAna?.flaggedOrders ?? []) {
        const c = (o.causa || '').trim();
        if (c) causeCounts.set(c, (causeCounts.get(c) ?? 0) + 1);
      }
      const topCause = [...causeCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (semDesl > 0) return `${semDesl} OS IMP sem "A Caminho" registrado (deslocamento somado no reparo)${topCause ? ` · causa: ${topCause}` : ''}`;
      return `demora para liberar a OS após constatar improdutividade em campo${topCause ? ` (causa frequente: ${topCause})` : ''}`;
    }
    case 'Partida': {
      const partidas = util?.flaggedOrders?.filter((o) => o.flags?.includes('temp_prep_alto')) ?? [];
      const firstOsCount = partidas.filter((o) => o.is_primeira_os_jornada).length;
      if (partidas.length > 0 && firstOsCount / partidas.length >= 0.5) {
        return 'retenção na saída inicial da base entre o 1º despacho e o acionamento de "A Caminho"';
      }
      return 'espera prolongada após receber despacho para iniciar deslocamento (ou marcação tardia de "A Caminho")';
    }
    case 'Desl. Intervalo':
      return 'tempo ocioso elevado antes ou após o intervalo de refeição até retomar o deslocamento para a próxima OS';
    case 'Calendário Errado':
      return 'horário real de operação divergente da escala cadastrada no M300 — ajustar grade com Backoffice';
    default:
      return undefined;
  }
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
  const targetScore = 85;
  const pointsLostTotal = round1(
    lostPts(sc, 'osDia') + lostPts(sc, 'eficiencia') + lostPts(sc, 'utilizacao') +
    lostPts(sc, 'taskTime') + lostPts(sc, 'tmrSecundario') + lostPts(sc, 'tmeImp') +
    lostPts(sc, 'primeiroLogin') + lostPts(sc, 'primeiroDesloc') + lostPts(sc, 'retornoBase'),
  );
  const severity = sc.score < 65 || pointsLostTotal >= 20 ? 'critico' : sc.score < 85 || pointsLostTotal >= 8 ? 'alto' : 'ajuste_fino';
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
