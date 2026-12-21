import {
  KpiInsight,
  TeamKpiScorecard,
  TeamRecurrentWarning,
  UtilizacaoTeamAnalysis,
  RetornoBaseTeamAnalysis,
  TmeImpTeamAnalysis,
  PrimeiroDeslocTeamAnalysis,
  PrimeiroLoginTeamAnalysis,
} from '../types.js';
import type { CsvRow } from '../csv-utils.js';
import type { TeamTaskTimeBreakdown } from '../builders/tasktime.helper.js';
import type { TmrSecundarioTeamAnalysis } from './tmr-secundario.analyzer.js';
import { getLimit } from '../../../../infrastructure/config/env.js';
import { lostPts } from '../builders/action-plan-intelligence.helper.js';
import { buildTeamHabitProfiles } from './team-habit-profiler.helper.js';
import {
  type EnrichedDesvioItem,
  buildExtraKpiDesvios,
  buildRecurrentWarningIntelligence,
  inferProbableCauseForDesvio,
  resolveDesvioOwner,
} from './warning-intelligence.helper.js';

export function buildRecurrentWarnings(
  teamScorecard: TeamKpiScorecard[],
  utilizacaoAnalysis: UtilizacaoTeamAnalysis[],
  retornoBaseAnalysis: RetornoBaseTeamAnalysis[],
  tmeImpAnalysis: TmeImpTeamAnalysis[],
  primeiroDeslocAnalysis: PrimeiroDeslocTeamAnalysis[],
  primeiroLoginAnalysis: PrimeiroLoginTeamAnalysis[],
  kpis: KpiInsight[] = [],
  taskTimeByTeam: Map<string, TeamTaskTimeBreakdown> = new Map(),
  tmrSecAnalysis: TmrSecundarioTeamAnalysis[] = [],
  deslocRows: CsvRow[] = [],
): TeamRecurrentWarning[] {
  const warnings: TeamRecurrentWarning[] = [];

  const getSemOsLimit = (polo?: string) => getLimit('LIMIT_SEM_OS_MIN', polo, 10);
  const getCciSemOsLimit = (polo?: string) => getLimit('LIMIT_CCI_SEM_OS_MIN', polo, 15);
  const tmrSecMap = new Map(tmrSecAnalysis.map((a) => [a.team, a]));
  const habitProfiles = buildTeamHabitProfiles(deslocRows);

  for (const sc of teamScorecard) {
    const teamDesvios: EnrichedDesvioItem[] = [];
    const util = utilizacaoAnalysis.find((u) => u.team === sc.team);
    const retornoAna = retornoBaseAnalysis.find((a) => a.team === sc.team);
    const tmeAna = tmeImpAnalysis.find((a) => a.team === sc.team);
    const deslocAna = primeiroDeslocAnalysis.find((a) => a.team === sc.team);
    const loginAna = primeiroLoginAnalysis.find((a) => a.team === sc.team);
    const tmrSecAna = tmrSecMap.get(sc.team);
    const taskTime = taskTimeByTeam.get(sc.team);
    const diasTrab = sc.diasTrabalhados || util?.totalJornadas || retornoAna?.totalDays || deslocAna?.totalDays || 1;
    const totalOrders = util?.totalOrders || tmeAna?.totalOrders || taskTime?.totalOrders || 0;
    const polo = util?.polo;

    let entreOsData: TeamRecurrentWarning['entreOs'] = undefined;

    if (util && util.flaggedOrders) {
      // 1. Partida (temp_prep_alto)
      const partidasOverLimit = util.flaggedOrders.filter(o => o.flags?.includes('temp_prep_alto'));
      if (partidasOverLimit.length > 0) {
        const avg = Math.round(partidasOverLimit.reduce((acc, val) => acc + (val.temp_prep_os_min || 0), 0) / (partidasOverLimit.length || 1));
        teamDesvios.push({ name: 'Partida', priority: 1, avgMin: avg, count: partidasOverLimit.length, globalAvg: 0 });
      }

      // 2. Desl. Intervalo (desloc_intervalo_alto)
      const intervalosOverLimit = util.flaggedOrders.filter(o => o.flags?.includes('desloc_intervalo_alto'));
      if (intervalosOverLimit.length > 0) {
        const SEM_OS_LIMIT = getSemOsLimit(polo);
        const badIntervalos = intervalosOverLimit.flatMap(o => o.sem_os_details?.filter(d => d.type === 'intervalo_deslocamento' && d.min >= SEM_OS_LIMIT) || []);
        const avg = Math.round(badIntervalos.reduce((acc, val) => acc + val.min, 0) / (badIntervalos.length || 1));
        const globalAvg = Math.round(badIntervalos.reduce((acc, val) => acc + (val.global_avg_min || 0), 0) / (badIntervalos.length || 1));
        teamDesvios.push({ name: 'Desl. Intervalo', priority: 2, avgMin: avg, count: intervalosOverLimit.length, globalAvg });
      }

      // 3. Sem OS (entre_ordens) -> Apenas para CCI (exige >= 2 ocorrências acima do limite no mesmo dia)
      const entreOsAll = util.flaggedOrders.flatMap(o => o.sem_os_details?.filter(d => d.type === 'entre_ordens' && d.min > 0) || []);
      const CCI_SEM_OS_LIMIT = getCciSemOsLimit(polo);
      const MIN_CCI_OCCURRENCES_PER_DAY = 2;

      const overByDate = new Map<string, typeof entreOsAll>();
      for (const o of util.flaggedOrders) {
        const orderOver = o.sem_os_details?.filter(d => d.type === 'entre_ordens' && d.min > CCI_SEM_OS_LIMIT) || [];
        if (orderOver.length > 0 && o.date_ref) {
          const existing = overByDate.get(o.date_ref) || [];
          existing.push(...orderOver);
          overByDate.set(o.date_ref, existing);
        }
      }

      const qualifyingDays = Array.from(overByDate.values()).filter(list => list.length >= MIN_CCI_OCCURRENCES_PER_DAY);
      const entreOsOverCCI = qualifyingDays.flat();

      if (entreOsOverCCI.length > 0) {
        const avg = Math.round(entreOsAll.reduce((acc, val) => acc + val.min, 0) / (entreOsAll.length || 1));
        const globalAvg = Math.round(entreOsAll.reduce((acc, val) => acc + (val.global_avg_min || 0), 0) / (entreOsAll.length || 1));
        const sumOver15Min = entreOsOverCCI.reduce((acc, val) => acc + val.min, 0);

        entreOsData = {
          count: entreOsOverCCI.length,
          distinctDaysCount: qualifyingDays.length,
          avgMin: avg,
          globalAvg,
          sumOver15Min,
          limitMin: CCI_SEM_OS_LIMIT
        };
      }
      
      // 4. Calendário Errado (calendario_errado)
      const calendarioErradoOverLimit = util.flaggedOrders.filter(o => o.flags?.includes('calendario_errado'));
      if (calendarioErradoOverLimit.length > 0) {
        teamDesvios.push({ name: 'Calendário Errado', priority: 1.9, avgMin: 0, count: calendarioErradoOverLimit.length, globalAvg: 0 });
      }
    }

    const habit = habitProfiles.get(sc.team);
    if (sc.kpiStatus.retornoBase === 'below' && sc.kpis.retornoBase !== undefined) {
      if (retornoAna && retornoAna.flaggedDays && retornoAna.flaggedDays.length > 0) {
        const retCount = habit && habit.highRetornoDays > 0 ? habit.highRetornoDays : retornoAna.flaggedDays.length;
        teamDesvios.push({ name: 'Retorno a Base', priority: 4, avgMin: Math.round(sc.kpis.retornoBase), count: retCount, globalAvg: Math.round(retornoAna.globalAvgRetornoMin || 0), limitMin: retornoAna.limitMin, pointsLost: lostPts(sc, 'retornoBase') });
      }
    }
    if (sc.kpiStatus.tmeImp === 'below' && sc.kpis.tmeImp !== undefined) {
      if (tmeAna && tmeAna.flaggedOrders && tmeAna.flaggedOrders.length > 0) {
        teamDesvios.push({ name: 'TME IMP', priority: 5, avgMin: Math.round(sc.kpis.tmeImp), count: tmeAna.flaggedOrders.length, globalAvg: Math.round(tmeAna.globalAvgTmeImpMin || 0), pointsLost: lostPts(sc, 'tmeImp') });
      }
    }
    if (sc.kpiStatus.primeiroDesloc === 'below' && sc.kpis.primeiroDesloc !== undefined) {
      if (deslocAna && deslocAna.flaggedDays && deslocAna.flaggedDays.length > 0) {
        teamDesvios.push({ name: '1º Desloc.', priority: 6, avgMin: Math.round(sc.kpis.primeiroDesloc), count: deslocAna.flaggedDays.length, globalAvg: Math.round(deslocAna.globalAvgDeslocMin || 0), pointsLost: lostPts(sc, 'primeiroDesloc') });
      }
    }
    if (sc.kpiStatus.primeiroLogin === 'below' && sc.kpis.primeiroLogin !== undefined) {
      if (loginAna && loginAna.flaggedDays && loginAna.flaggedDays.length > 0) {
        teamDesvios.push({ name: '1º Login', priority: 7, avgMin: Math.round(sc.kpis.primeiroLogin), count: loginAna.flaggedDays.length, globalAvg: Math.round(loginAna.globalAvgLoginMin || 0), pointsLost: lostPts(sc, 'primeiroLogin') });
      }
    }

    // Filter recurrent desvios + attach TaskTime / TMR Secundário (KPIs de alto peso)
    const recurrentDesvios: EnrichedDesvioItem[] = teamDesvios
      .filter((d) => {
        const isOSBased = ['Partida', 'TME IMP'].includes(d.name);
        const baseCount = isOSBased ? totalOrders : diasTrab;
        if (baseCount === 0) return false;
        return (d.count / baseCount) >= 0.20;
      })
      .map((d) => ({ ...d, owner: d.owner ?? resolveDesvioOwner(d.name) }));

    recurrentDesvios.push(...buildExtraKpiDesvios(sc, taskTime, tmrSecAna, diasTrab));
    const causeCtx = { sc, util, retornoAna, tmeAna, deslocAna, loginAna, taskTime, tmrSecAna, habit };
    for (const d of recurrentDesvios) {
      d.probableCause = inferProbableCauseForDesvio(d, causeCtx);
    }
    recurrentDesvios.sort((a, b) => ((b.pointsLost ?? 0) - (a.pointsLost ?? 0)) || (a.priority - b.priority));

    if (recurrentDesvios.length > 0 || entreOsData) {
      const offendingDates = [
        ...(util?.flaggedOrders ?? []).map((o) => o.date_ref),
        ...(tmeAna?.flaggedOrders ?? []).map((o) => o.date_ref),
        ...(tmrSecAna?.flaggedOrders ?? []).map((o) => o.date_ref),
        ...(loginAna?.flaggedDays ?? []).map((d) => d.date_ref),
        ...(deslocAna?.flaggedDays ?? []).map((d) => d.date_ref),
        ...(retornoAna?.flaggedDays ?? []).map((d) => d.date_ref),
      ].filter((d): d is string => Boolean(d));

      const intel = buildRecurrentWarningIntelligence(sc, teamScorecard, kpis, offendingDates, recurrentDesvios, tmrSecAna, habit, taskTime);
      warnings.push({
        team: sc.team,
        diasTrab,
        totalOrders,
        desvios: recurrentDesvios,
        entreOs: entreOsData,
        highRetornoLastOrders: habit && habit.highRetornoLastOrders.length > 0 ? habit.highRetornoLastOrders : undefined,
        ...intel,
      });
    }
  }

  return warnings;
}
