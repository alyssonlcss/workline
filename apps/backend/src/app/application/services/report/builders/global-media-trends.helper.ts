import type { CsvRow } from '../csv-utils.js';
import type { KpiInsight } from '../types.js';
import { normalizeToken } from '../csv-utils.js';
import { buildKpiDailyTrend, buildPerTeamDailyTmeImp } from './kpi-insights.builder.js';

/**
 * Ensures every KPI's `dailyTrendByBase` contains true all-teams global media series
 * (`Média Global|All`, `Média Global|propria`, `Média Global|parceira`) computed across
 * all teams in the selected date period, regardless of team/base/type filters.
 */
export function attachGlobalMediaTrends(
  kpis: KpiInsight[],
  allTeamsDeslocamentos: CsvRow[],
  allResolvedTeams: Map<string, { base: string; teamType: 'propria' | 'parceira' }>
): void {
  if (allTeamsDeslocamentos.length === 0) return;

  const tmeGlobal = buildPerTeamDailyTmeImp(allTeamsDeslocamentos, allResolvedTeams);
  const tmeGlobalSeries = tmeGlobal.trendByBase.filter((tb) => tb.base === 'Média Global');

  for (const kpi of kpis) {
    const isTme = normalizeToken(kpi.kpi) === normalizeToken('TME IMP');
    const globalSeries = isTme
      ? tmeGlobalSeries
      : buildKpiDailyTrend(allTeamsDeslocamentos, kpi.kpi, allResolvedTeams)
          .trendByBase.filter((tb) => tb.base === 'Média Global');

    if (globalSeries.length === 0) continue;

    const nonGlobal = (kpi.dailyTrendByBase ?? []).filter((tb) => tb.base !== 'Média Global');
    kpi.dailyTrendByBase = [...nonGlobal, ...globalSeries];
  }
}
