// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { CsvRow } from '../csv-utils.js';
import type { DailyTrendPoint, KpiInsight, PerTeamDailyPoint } from '../types.js';
import { createAccessor, normalizeToken, parseNumber, round1 } from '../csv-utils.js';
import { aggregateDailyTrends, type TrendInput } from './trend-aggregator.js';
import { analyzeTmrSecundario, type TmrSecundarioTeamAnalysis } from '../analyzers/tmr-secundario.analyzer.js';

export interface TeamTmrSecundarioStats {
  sum: number;
  count: number;
  avg: number;
}

export interface TmrSecundarioAnalytics {
  byTeam: Map<string, TeamTmrSecundarioStats>;
  globalAvg?: number;
  globalTrend: DailyTrendPoint[];
  trendByBase: Array<{ base: string; teamType: string; trend: DailyTrendPoint[] }>;
  perTeamDailyData: Array<{ team: string; dailyPoints: PerTeamDailyPoint[] }>;
}

const TMR_SEC_COL_ALIASES = [
  'TR Ordem Secundário',
  'TR Ordem Secundario',
  'TR Ordem Sencundário equipe',
  'TR Ordem Secundário equipe',
  'TR Ordem Secundario equipe',
];

function parseDateOrder(dateStr: string): number {
  const parts = dateStr.split('/');
  const d = parseInt(parts[0] ?? '0', 10);
  const m = parseInt(parts[1] ?? '1', 10);
  const y = parseInt(parts[2] ?? '2000', 10);
  return y * 10000 + m * 100 + d;
}

export function computeTmrSecundarioAnalytics(
  deslocRows: CsvRow[],
  resolvedTeams?: Map<string, { base: string; teamType: 'propria' | 'parceira' }>,
): TmrSecundarioAnalytics {
  const empty: TmrSecundarioAnalytics = {
    byTeam: new Map(),
    globalAvg: undefined,
    globalTrend: [],
    trendByBase: [],
    perTeamDailyData: [],
  };
  if (deslocRows.length === 0) return empty;

  const acc = createAccessor(deslocRows[0]);
  const teamCol = acc.resolve(['Equipe', 'Team', 'Equipe Nome']);
  const dateCol = acc.resolve(['Data Referência', 'Data Referencia']);
  const secCol = acc.resolve(TMR_SEC_COL_ALIASES);
  if (!teamCol || !dateCol || !secCol) return empty;

  const teamTotals = new Map<string, { sum: number; count: number }>();
  const teamDayTotals = new Map<string, Map<string, { sum: number; count: number }>>();
  let globalSum = 0;
  let globalCount = 0;

  for (const row of deslocRows) {
    const team = String(row[teamCol] ?? '').trim();
    const date = String(row[dateCol] ?? '').trim();
    if (!team || !date) continue;

    const raw = String(row[secCol] ?? '').trim();
    if (!raw) continue;
    const val = parseNumber(raw);
    if (val === null || !Number.isFinite(val) || val < 0) continue;

    globalSum += val;
    globalCount += 1;

    const cur = teamTotals.get(team) ?? { sum: 0, count: 0 };
    cur.sum += val;
    cur.count += 1;
    teamTotals.set(team, cur);

    const teamDays = teamDayTotals.get(team) ?? new Map<string, { sum: number; count: number }>();
    const dayAcc = teamDays.get(date) ?? { sum: 0, count: 0 };
    dayAcc.sum += val;
    dayAcc.count += 1;
    teamDays.set(date, dayAcc);
    teamDayTotals.set(team, teamDays);
  }

  const byTeam = new Map<string, TeamTmrSecundarioStats>();
  for (const [team, t] of teamTotals.entries()) {
    if (t.count > 0) {
      byTeam.set(team, { sum: t.sum, count: t.count, avg: t.sum / t.count });
    }
  }

  const trendInputs: TrendInput[] = [];
  const perTeamDailyData: Array<{ team: string; dailyPoints: PerTeamDailyPoint[] }> = [];

  for (const [team, teamDays] of teamDayTotals.entries()) {
    const sortedDates = [...teamDays.keys()].sort((a, b) => parseDateOrder(a) - parseDateOrder(b));
    const dailyPoints: PerTeamDailyPoint[] = [];

    for (const fullDate of sortedDates) {
      const t = teamDays.get(fullDate)!;
      if (t.count <= 0) continue;
      const [dd = '', mm = ''] = fullDate.split('/');
      const shortDate = dd && mm ? `${dd}/${mm}` : fullDate;
      const avg = round1(t.sum / t.count);
      dailyPoints.push({ date: shortDate, value: avg });
      trendInputs.push({ fullDate, team, value: avg });
    }

    if (dailyPoints.length > 0) {
      perTeamDailyData.push({ team, dailyPoints });
    }
  }

  const { globalTrend, trendByBase } = aggregateDailyTrends(trendInputs, resolvedTeams);
  return {
    byTeam,
    globalAvg: globalCount > 0 ? globalSum / globalCount : undefined,
    globalTrend,
    trendByBase,
    perTeamDailyData,
  };
}

export function attachTmrSecundarioTrends(
  kpis: KpiInsight[],
  deslocRows: CsvRow[],
  resolvedTeams?: Map<string, { base: string; teamType: 'propria' | 'parceira' }>,
): TmrSecundarioTeamAnalysis[] {
  const kpi = kpis.find((k) => normalizeToken(k.kpi) === normalizeToken('TMR Secundário'));
  if (!kpi) return [];
  const analytics = computeTmrSecundarioAnalytics(deslocRows, resolvedTeams);
  if (analytics.globalTrend.length > 0) kpi.dailyTrend = analytics.globalTrend;
  if (analytics.trendByBase.length > 0) kpi.dailyTrendByBase = analytics.trendByBase;
  if (analytics.perTeamDailyData.length > 0) kpi.perTeamDailyData = analytics.perTeamDailyData;
  const detailedAll = analyzeTmrSecundario(deslocRows, kpis);
  if (detailedAll.length > 0) kpi.tmrSecundarioAnalysis = detailedAll.slice(0, 3);
  return detailedAll;
}
