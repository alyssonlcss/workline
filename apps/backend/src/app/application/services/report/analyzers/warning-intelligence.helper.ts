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
import { type TeamHabitProfile, fmtClockFromMin } from './team-habit-profiler.helper.js';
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
  habit?: TeamHabitProfile;
}

export function inferProbableCauseForDesvio(d: EnrichedDesvioItem, ctx: ProbableCauseContext): string | undefined {
  const { sc, util, tmeAna, deslocAna, loginAna, taskTime, tmrSecAna, habit: h } = ctx;

  switch (d.name) {
    case 'TaskTime': {
      if (!taskTime) return undefined;
      const days = Math.max(1, taskTime.workedDays);
      const hd = Math.max(1, taskTime.hdTotalMin);
      const tlPct = Math.round((taskTime.tlTotalMin / hd) * 100);
      const impPct = Math.round((taskTime.trImpMin / hd) * 100);
      const idleMinTotal = Math.max(0, taskTime.hdTotalMin - taskTime.trProdMin - taskTime.tlTotalMin - taskTime.trImpMin);
      const idlePct = Math.round((idleMinTotal / hd) * 100);
      const idleDay = Math.round(idleMinTotal / days);
      const tlDay = Math.round(taskTime.tlTotalMin / days);
      const reasons: string[] = [];
      if (idlePct >= tlPct && idlePct >= 15) {
        const semOs = Math.round((util?.semOrdemTotalMin ?? 0) / days);
        const prep = Math.round((util?.tempPrepTotalMin ?? 0) / days);
        if (semOs > prep * 1.3 && semOs >= 15) {
          reasons.push(`perde ~${semOs}m/dia aguardando despacho sem OS [COI] (${idlePct}% do turno ocioso)`);
        } else {
          reasons.push(`perde ~${idleDay}m/dia em tempo parado (${idlePct}% da jornada${h && h.daysWaitedFimCalToLogOff >= 2 ? `, encerrando cedo em ${h.daysWaitedFimCalToLogOff}/${h.workedDays}d` : ''})`);
        }
      } else if (tlPct >= 25) {
        reasons.push(`gasta ~${tlDay}m/dia em deslocamento (${tlPct}% do turno)`);
      }
      if (taskTime.pctImpOrders >= 12 || impPct >= 6) {
        reasons.push(`${taskTime.impOrders} OS IMP (${Math.round(taskTime.pctImpOrders)}% do volume, que zeram TaskTime)`);
      }
      return reasons.length > 0 ? reasons.join(' + ') : `deslocamento (~${tlDay}m/dia) + ociosidade (~${idleDay}m/dia) consomem ${tlPct + idlePct}% do turno`;
    }
    case 'TMR Secundário': {
      if (!tmrSecAna) return undefined;
      const parts: string[] = [];
      if (tmrSecAna.summary.countIntervaloNoReparo > 0) {
        parts.push(`hábito de abrir intervalo dentro do atendimento (${tmrSecAna.summary.countIntervaloNoReparo} OS infladas)`);
      }
      if (tmrSecAna.summary.countPossivelApontamento > 0) {
        parts.push(`marcação tardia de status com TL ≤1m em ${tmrSecAna.summary.countPossivelApontamento} OS`);
      }
      if (tmrSecAna.summary.countImprodutivaBt > 0) {
        parts.push(`${tmrSecAna.summary.countImprodutivaBt} OS improdutivas BT entrando na média`);
      }
      if (parts.length > 0) return parts.join(' + ');
      const topC = tmrSecAna.topCauses[0];
      return tmrSecAna.profile === 'outlier'
        ? `${tmrSecAna.outliersCount}/${tmrSecAna.totalSecondaryOrders} OS muito longas puxaram a média (ex.: OS ${tmrSecAna.flaggedOrders[0]?.nr_ordem ?? '—'} com ${tmrSecAna.flaggedOrders[0]?.tr_sec_min ?? 0}m em ${topC?.causa ?? 'BT'})`
        : `concentrado em ${topC ? `${topC.causa} (${topC.count} OS · méd. ${topC.avgTrMin}m)` : 'serviços BT'} — revisar logística/material e liberação no E-order`;
    }
    case '1º Login': {
      if (h && h.earlyLoginBeforeCalDays >= 2) {
        return `equipe loga antes da escala em ${h.earlyLoginBeforeCalDays}/${h.workedDays} dias — grade M300 desalinhada [Backoffice]`;
      }
      if (h && h.lateLoginDays <= 2 && h.maxLoginMin >= 25) {
        return `entra no horário na maioria dos dias, mas ${h.lateLoginDays} pico(s) isolado(s) (até ${h.maxLoginMin}m em ${h.maxLoginDate}) distorceram a média`;
      }
      const worst = [...(loginAna?.flaggedDays ?? [])].sort((a, b) => b.primeiro_login_min - a.primeiro_login_min)[0];
      if (h && h.lateLoginDays > 0) {
        return `hábito recorrente de atrasar o login (${h.lateLoginDays}/${h.workedDays} dias >8m; pico ${h.maxLoginMin}m em ${h.maxLoginDate})`;
      }
      return worst ? `atraso recorrente no início do turno (pico ${Math.round(worst.primeiro_login_min)}m em ${worst.date_ref})` : undefined;
    }
    case '1º Desloc.': {
      const semDesloc = deslocAna?.summary.countSemDeslocRegistrado ?? 0;
      if (semDesloc > 0) {
        return `hábito de não marcar "A Caminho" na 1ª OS (${semDesloc}/${h?.workedDays ?? d.count} dias)`;
      }
      if (h && h.daysCoIDelayedFirstDesp > h.daysTeamHeldAfterDesp && h.avgPrimeiroDespachoMin >= 12) {
        d.owner = 'COI';
        return `gargalo no 1º despacho do COI (méd. ${h.avgPrimeiroDespachoMin}m em ${h.daysCoIDelayedFirstDesp}/${h.workedDays}d) — equipe saiu em ~${h.avgGapDespToDeslocMin}m após receber a OS`;
      }
      if (h && h.avgPrimeiroDespachoMin >= 0 && h.avgGapDespToDeslocMin >= 10) {
        return `COI despachou em ~${h.avgPrimeiroDespachoMin}m, mas equipe reteve a saída na base por ~${h.avgGapDespToDeslocMin}m em ${h.daysTeamHeldAfterDesp}/${h.workedDays} dias`;
      }
      if (sc.kpiStatus.primeiroLogin === 'below' && h) {
        return `efeito cascata do 1º Login (méd. ${h.avgLoginMin}m) atrasando a 1ª saída`;
      }
      return h ? `1º despacho médio ${h.avgPrimeiroDespachoMin}m + saída total ${h.avgPrimeiroDeslocMin}m (${d.count}/${h.workedDays} dias acima da meta)` : undefined;
    }
    case 'Retorno a Base': {
      const habits: string[] = [];
      if (h && h.highRetornoDays >= 2 && h.highRetornoLastIsIncidenciaDays > h.highRetornoLastIsDtDays) {
        habits.push(`fechou o turno com Incidência em ${h.highRetornoLastIsIncidenciaDays}/${h.highRetornoDays} dias de retorno alto (apenas ${h.highRetornoLastIsDtDays} DT no fim do turno)`);
      } else if (h && h.highRetornoDays >= 2 && h.highRetornoLastIsDtDays >= h.highRetornoLastIsIncidenciaDays) {
        habits.push(`fechou com DT em ${h.highRetornoLastIsDtDays}/${h.highRetornoDays} dias de retorno alto (avaliar distância da DT ou demora no Log Off)`);
      }
      if (h && h.daysIntAfterLastOs >= 2) {
        habits.push(`hábito de tirar intervalo após a última OS (${h.daysIntAfterLastOs}/${h.workedDays} dias)`);
      }
      if (h && h.daysWaitedFimCalToLogOff >= 2) {
        habits.push(`encerra última OS cedo (méd. ${fmtClockFromMin(h.avgLastOsHourMin)}) e aguarda Fim Calendário (${fmtClockFromMin(h.avgFimCalHourMin)}) para Log Off em ${h.daysWaitedFimCalToLogOff}/${h.workedDays}d`);
      }
      if (h && h.daysForgotLogOffLate >= 2) {
        habits.push(`esquece Log Off pós-expediente/23:59 em ${h.daysForgotLogOffLate}/${h.workedDays} dias`);
      }
      if (habits.length > 0) return habits.join(' + ');
      return h && h.avgLastOsHourMin > 0
        ? `encerra última OS em média às ${fmtClockFromMin(h.avgLastOsHourMin)} (fim turno ${fmtClockFromMin(h.avgFimCalHourMin)}) com ${d.avgMin}m até Log Off`
        : undefined;
    }
    case 'TME IMP': {
      const semDesl = tmeAna?.summary.countSemDeslocamento ?? 0;
      const causeStats = new Map<string, { count: number; sum: number }>();
      for (const o of tmeAna?.flaggedOrders ?? []) {
        const c = (o.causa || '').trim();
        if (!c) continue;
        const cur = causeStats.get(c) ?? { count: 0, sum: 0 };
        cur.count += 1;
        cur.sum += o.tme_imp_min || 0;
        causeStats.set(c, cur);
      }
      const top = [...causeStats.entries()].sort((a, b) => b[1].sum - a[1].sum)[0];
      const topStr = top ? `concentrado em ${top[0]} (${top[1].count} OS · méd. ${Math.round(top[1].sum / top[1].count)}m)` : '';
      if (semDesl > 0) {
        return `não marcou "A Caminho" em ${semDesl} OS IMP (deslocamento somado no TME)${topStr ? ` · ${topStr}` : ''}`;
      }
      return topStr || undefined;
    }
    case 'Partida': {
      if (h && h.avgPartidaFirstOsMin >= h.avgPartidaOtherOsMin + 6 && h.countPartidaFirstOs > 0) {
        return `concentrado na 1ª saída do turno (méd. ${h.avgPartidaFirstOsMin}m na 1ª OS vs ${h.avgPartidaOtherOsMin}m nas demais)`;
      }
      if (h && h.avgPartidaPostIntMin >= h.avgPartidaOtherOsMin + 6 && h.countPartidaPostInt > 0) {
        return `concentrado na retomada pós-intervalo (méd. ${h.avgPartidaPostIntMin}m após almoço vs ${h.avgPartidaOtherOsMin}m nas demais OS)`;
      }
      return h ? `hábito ao longo do turno inteiro (méd. ${h.avgPartidaOtherOsMin}m entre despacho e "A Caminho")` : undefined;
    }
    case 'Desl. Intervalo': {
      if (h && h.daysLongIntervalo >= 2) {
        return `intervalos acima de 70m em ${h.daysLongIntervalo}/${h.workedDays} dias (méd. ${h.avgIntervaloMin}m) alongando o retorno às OS`;
      }
      if (h && h.daysIntAfterLastOs >= 2) {
        return `intervalo deslocado para o final do turno em ${h.daysIntAfterLastOs}/${h.workedDays} dias`;
      }
      return h && h.avgPartidaPostIntMin > 0 ? `retomada lenta pós-intervalo (méd. ${h.avgPartidaPostIntMin}m até "A Caminho")` : undefined;
    }
    case 'Calendário Errado':
      return h && h.earlyLoginBeforeCalDays > 0
        ? `equipe inicia operação antes da escala cadastrada em ${h.earlyLoginBeforeCalDays}/${h.workedDays} dias — atualizar grade no M300 [Backoffice]`
        : 'escala cadastrada no M300 diverge do turno real da equipe [Backoffice]';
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

export function buildDirectRecurrentAction(
  top: EnrichedDesvioItem | undefined,
  tmrSec?: TmrSecundarioTeamAnalysis,
  habit?: TeamHabitProfile,
): string | undefined {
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
      if (habit && habit.highRetornoDays >= 2 && habit.highRetornoLastIsIncidenciaDays > habit.highRetornoLastIsDtDays) {
        return `No fim do turno, priorizar incidências de baixa complexidade na rota de retorno ou, na ausência delas, DTs próximas à base (em ${habit.highRetornoLastIsIncidenciaDays}/${habit.highRetornoDays} dias de retorno alto fechou com Incidência) e efetuar Log Off ao chegar (meta ≤40m).`;
      }
      return 'Encerrar a jornada (Log Off) imediatamente ao chegar na base e, no fim do turno, priorizar incidências de baixa complexidade na rota de retorno (ou DTs próximas à base quando não houver) — meta ≤40 min.';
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
  habit?: TeamHabitProfile,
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
    directAction: buildDirectRecurrentAction(desvios[0], tmrSec, habit),
  };
}
