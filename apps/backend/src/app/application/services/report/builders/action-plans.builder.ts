// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type {
  ActionPlanItem,
  DeviationByTeam,
  EficienciaTeamAnalysis,
  KpiInsight,
  OsDiaTeamAnalysis,
  PrimeiroDeslocTeamAnalysis,
  PrimeiroLoginTeamAnalysis,
  RetornoBaseTeamAnalysis,
  TeamActionPlan,
  TeamKpiScorecard,
  TeamMetricSummary,
  TmeImpTeamAnalysis,
  TmrSecundarioTeamAnalysis,
  UtilizacaoTeamAnalysis,
} from '../types.js';
import type { TeamTaskTimeBreakdown } from './tasktime.helper.js';
import { SCORECARD_TARGET_POINTS } from '../constants.js';
import { round1 } from '../csv-utils.js';
import {
  type CandidatePlanItem,
  type TeamPlanContext,
  buildMorningCascadeCandidate,
  buildTaskTimeAndVolumeCandidate,
  lostPts,
} from './action-plan-intelligence.helper.js';
import {
  buildDispatchAndRoutingCandidate,
  buildExecutionAndStatusCandidate,
  buildFieldDisciplineCandidate,
  buildImprodutivaCandidate,
  buildM300ConfigCandidate,
} from './action-plan-candidates.helper.js';
import { computeActionPlanEnrichment } from './action-plan-enrichment.helper.js';

export function buildActionPlans(
  teamMetrics: TeamMetricSummary[],
  kpis: KpiInsight[],
  teamDeviations: DeviationByTeam[],
  osDiaAnalysis: OsDiaTeamAnalysis[] = [],
  utilizacaoAnalysis: UtilizacaoTeamAnalysis[] = [],
  eficienciaAnalysis: EficienciaTeamAnalysis[] = [],
  tmeImpAnalysis: TmeImpTeamAnalysis[] = [],
  primeiroLoginAnalysis: PrimeiroLoginTeamAnalysis[] = [],
  primeiroDeslocAnalysis: PrimeiroDeslocTeamAnalysis[] = [],
  retornoBaseAnalysis: RetornoBaseTeamAnalysis[] = [],
  teamScorecard: TeamKpiScorecard[] = [],
  taskTimeByTeam: Map<string, TeamTaskTimeBreakdown> = new Map(),
  tmrSecAnalysis: TmrSecundarioTeamAnalysis[] = [],
  resolvedTeams?: Map<string, { base: string; teamType: 'propria' | 'parceira' }>,
): TeamActionPlan[] {
  const deviationMap = new Map(teamDeviations.map((item) => [item.team, item.deviations]));
  const osDiaMap = new Map(osDiaAnalysis.map((a) => [a.team, a]));
  const utilizacaoMap = new Map(utilizacaoAnalysis.map((a) => [a.team, a]));
  const eficienciaUnderMap = new Map(
    eficienciaAnalysis.filter((a) => a.analysisType === 'underperformer').map((a) => [a.team, a]),
  );
  const eficienciaAnyMap = new Map(eficienciaAnalysis.map((a) => [a.team, a]));
  const tmeImpMap = new Map(tmeImpAnalysis.map((a) => [a.team, a]));
  const loginMap = new Map(primeiroLoginAnalysis.map((a) => [a.team, a]));
  const deslocMap = new Map(primeiroDeslocAnalysis.map((a) => [a.team, a]));
  const retornoMap = new Map(retornoBaseAnalysis.map((a) => [a.team, a]));
  const tmrSecMap = new Map(tmrSecAnalysis.map((a) => [a.team, a]));
  const scorecardMap = new Map(teamScorecard.map((s) => [s.team, s]));
  const metricsMap = new Map(teamMetrics.map((m) => [m.team, m]));

  const targetTeams = new Set<string>();
  for (const insight of kpis) {
    for (const t of insight.opportunityTeams) {
      targetTeams.add(t.team);
    }
  }
  for (const sc of teamScorecard) {
    if (sc.kpisBelowMeta >= 3 || (teamScorecard.length <= 12 && sc.kpisBelowMeta >= 1)) {
      targetTeams.add(sc.team);
    }
  }

  const orderedTeams = [...targetTeams].sort((a, b) => {
    const scA = scorecardMap.get(a);
    const scB = scorecardMap.get(b);
    if (scA && scB && scA.score !== scB.score) return scA.score - scB.score;
    return (scB?.kpisBelowMeta ?? 0) - (scA?.kpisBelowMeta ?? 0);
  });

  const totalTeams = teamScorecard.length || teamMetrics.length;
  const plans: TeamActionPlan[] = [];

  for (const team of orderedTeams) {
    const sc = scorecardMap.get(team);
    const tt = taskTimeByTeam.get(team);
    const tm = metricsMap.get(team);
    const workedDays = sc?.diasTrabalhados ?? tt?.workedDays ?? tm?.records ?? 1;

    const ctx: TeamPlanContext = {
      team,
      workedDays,
      scorecard: sc,
      taskTime: tt,
      deviations: deviationMap.get(team) ?? [],
      osDia: osDiaMap.get(team),
      util: utilizacaoMap.get(team),
      efic: eficienciaUnderMap.get(team),
      eficAny: eficienciaAnyMap.get(team),
      tme: tmeImpMap.get(team),
      login: loginMap.get(team),
      desloc: deslocMap.get(team),
      retorno: retornoMap.get(team),
      tmrSec: tmrSecMap.get(team),
    };

    const candidates = [
      buildTaskTimeAndVolumeCandidate(ctx),
      buildMorningCascadeCandidate(ctx),
      buildDispatchAndRoutingCandidate(ctx),
      buildFieldDisciplineCandidate(ctx),
      buildImprodutivaCandidate(ctx),
      buildExecutionAndStatusCandidate(ctx),
      buildM300ConfigCandidate(ctx),
    ].filter((item): item is CandidatePlanItem => item !== null);

    // Fallback para KPIs abaixo da meta sem evidência granular detalhada
    if (candidates.length === 0 && sc && sc.kpisBelowMeta > 0) {
      const missingKpis: string[] = [];
      let fallbackPts = 0;
      const labels: Array<[keyof TeamKpiScorecard['kpis'], string]> = [
        ['taskTime', 'TaskTime'],
        ['tmrSecundario', 'TMR Secundário'],
        ['osDia', 'OS Dia'],
        ['eficiencia', 'Eficiência'],
        ['utilizacao', 'Utilização'],
        ['tmeImp', 'TME IMP'],
        ['primeiroLogin', '1º Login'],
        ['primeiroDesloc', '1º Desloc.'],
        ['retornoBase', 'Retorno Base'],
      ];
      for (const [k, label] of labels) {
        if (sc.kpiStatus[k] === 'below') {
          missingKpis.push(label);
          fallbackPts += lostPts(sc, k);
        }
      }
      if (missingKpis.length > 0) {
        candidates.push({
          title: `Indicadores Abaixo da Meta (${missingKpis.join(', ')})`,
          owner: 'Supervisor / Equipe',
          severity: fallbackPts >= 10 ? 'alto' : 'moderado',
          recurrence: `${workedDays} dia(s)`,
          pointsLost: round1(fallbackPts),
          impactKpis: missingKpis,
          diagnosis: `Desempenho médio do período abaixo da referência nos indicadores: ${missingKpis.join(', ')}.`,
          action: `Revisar rotina diária e distribuição de ordens nos dias de pior resultado para recuperar +${round1(fallbackPts).toFixed(1).replace('.', ',')} pts até a meta.`,
          weightScore: fallbackPts * 10,
          bottleneckLabel: missingKpis[0],
        });
      }
    }

    if (candidates.length === 0) continue;

    candidates.sort((a, b) => b.weightScore - a.weightScore);
    const topCandidates = candidates.slice(0, 4);

    const items: ActionPlanItem[] = topCandidates.map((c, idx) => ({
      priority: idx + 1,
      title: c.title,
      owner: c.owner,
      severity: c.severity,
      recurrence: c.recurrence,
      pointsLost: c.pointsLost,
      impactKpis: c.impactKpis,
      diagnosis: c.diagnosis,
      action: c.action,
    }));

    const totalRecoverable = sc
      ? round1(
          lostPts(sc, 'osDia') +
          lostPts(sc, 'eficiencia') +
          lostPts(sc, 'utilizacao') +
          lostPts(sc, 'taskTime') +
          lostPts(sc, 'tmrSecundario') +
          lostPts(sc, 'tmeImp') +
          lostPts(sc, 'primeiroLogin') +
          lostPts(sc, 'primeiroDesloc') +
          lostPts(sc, 'retornoBase'),
        )
      : round1(items.reduce((s, it) => s + it.pointsLost, 0));

    const offendingDates: string[] = [
      ...(ctx.osDia?.flaggedOrders ?? []).map((o) => o.date_ref),
      ...(ctx.util?.flaggedOrders ?? []).map((o) => o.date_ref),
      ...(ctx.tme?.flaggedOrders ?? []).map((o) => o.date_ref),
      ...(ctx.tmrSec?.flaggedOrders ?? []).map((o) => o.date_ref),
      ...(ctx.login?.flaggedDays ?? []).map((d) => d.date_ref),
      ...(ctx.desloc?.flaggedDays ?? []).map((d) => d.date_ref),
      ...(ctx.retorno?.flaggedDays ?? []).map((d) => d.date_ref),
    ].filter((d): d is string => Boolean(d));

    const enrichment = computeActionPlanEnrichment(team, sc, teamScorecard, kpis, offendingDates, resolvedTeams);

    plans.push({
      team,
      currentScore: sc?.score,
      targetScore: sc?.targetScore ?? SCORECARD_TARGET_POINTS,
      potentialGainPts: totalRecoverable,
      rankPosition: sc?.classificacao,
      totalTeams,
      primaryBottleneck: topCandidates[0].bottleneckLabel,
      ...enrichment,
      items,
      issues: items.map((it) => `${it.title}: ${it.diagnosis}`),
      recommendations: items.map((it) => `[${it.owner}] ${it.action}`),
    });
  }

  return plans;
}
