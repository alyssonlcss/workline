// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { GeneratedReport, ReportKpiInsight } from '../../../core/api/scanner-api.service';
import { computeKpiBarWidthPct, computeKpiMetaLinePct, getKpiVisualMeta } from '../../../shared/utils/kpi-descriptions.util';

export type AnalyticSummaryScope = 'all' | 'propria' | 'parceira';
export type ResolveTeamTypeFn = (team: string) => 'propria' | 'parceira' | null | undefined;

export interface AnalyticKpiRankEntry {
  name: string;
  value: number;
  valueLabel: string;
}

export interface AnalyticKpiSummaryItem {
  index: number;
  kpi: string;
  direction: 'higher-is-better' | 'lower-is-better';
  value: number | null;
  valueLabel: string;
  metaTarget: number;
  metaLabel: string;
  deltaLabel: string;
  hitMeta: boolean | null;
  metaPts?: number;
  barPct: number;
  metaLinePct: number;
  trendDirection: 'improving' | 'worsening' | 'stable' | null;
  trendLabel: string | null;
  teamsHitKpiCount: number;
  teamsTotalKpiCount: number;
  teamsHitKpiPct: number;
  rankKind: 'base' | 'team';
  onMetaList: AnalyticKpiRankEntry[];
  onMetaTotal: number;
  offMetaList: AnalyticKpiRankEntry[];
  offMetaTotal: number;
}

export interface AnalyticKpiSummaryData {
  scope: AnalyticSummaryScope;
  scopeLabel: string;
  totalKpis: number;
  evaluatedKpis: number;
  kpisHitCount: number;
  kpisMissCount: number;
  hitPct: number;
  teamsAllMetasCount: number;
  scopedTeamsCount: number;
  teamsAllMetasPct: number;
  periodDays: number;
  totalTeams: number;
  hasPropriaData: boolean;
  hasParceiraData: boolean;
  items: AnalyticKpiSummaryItem[];
}

function fmtNum(v: number, dec: number): string {
  return Number.isFinite(v) ? v.toFixed(dec).replace('.', ',') : '—';
}

function matchesScopeType(teamType: string, scope: 'propria' | 'parceira'): boolean {
  const low = (teamType ?? '').trim().toLowerCase();
  if (scope === 'propria') return low === 'propria' || low === 'própria';
  return low === 'parceira';
}

function avgTrend(trend: Array<{ avgValue: number }>): number | null {
  const valid = trend.map((pt) => pt.avgValue).filter((v) => Number.isFinite(v) && v > 0);
  if (valid.length === 0) return null;
  return valid.reduce((s, v) => s + v, 0) / valid.length;
}

function resolveScopeValue(
  kpi: ReportKpiInsight,
  scope: AnalyticSummaryScope,
  selectedBases: string[],
): number | null {
  const isBaseFiltered = selectedBases.length > 0 && !selectedBases.includes('All');
  const byBase = kpi.dailyTrendByBase ?? [];

  if (scope === 'all') {
    if (Number.isFinite(kpi.average)) return kpi.average;
    const globalAll = byBase.find((e) => e.base === 'Média Global' && e.teamType === 'All');
    return globalAll ? avgTrend(globalAll.trend) : null;
  }

  if (!isBaseFiltered) {
    const directGlobal = byBase.find((e) => e.base === 'Média Global' && matchesScopeType(e.teamType, scope));
    if (directGlobal) {
      const avg = avgTrend(directGlobal.trend);
      if (avg !== null) return avg;
    }
  }

  const baseEntries = byBase.filter((e) => {
    if (e.base === 'Média Global') return false;
    if (isBaseFiltered && !selectedBases.includes(e.base)) return false;
    return matchesScopeType(e.teamType, scope);
  });

  const baseVals = baseEntries
    .map((e) => avgTrend(e.trend))
    .filter((v): v is number => v !== null && Number.isFinite(v));

  if (baseVals.length > 0) {
    return baseVals.reduce((s, v) => s + v, 0) / baseVals.length;
  }

  return null;
}

function resolveScopedTrendSeries(
  kpi: ReportKpiInsight,
  scope: AnalyticSummaryScope,
  selectedBases: string[],
): number[] {
  const isBaseFiltered = selectedBases.length > 0 && !selectedBases.includes('All');
  const byBase = kpi.dailyTrendByBase ?? [];

  if (scope === 'all' && !isBaseFiltered) {
    if (kpi.dailyTrend && kpi.dailyTrend.length > 0) {
      return kpi.dailyTrend.map((pt) => pt.avgValue).filter((v) => Number.isFinite(v) && v > 0);
    }
    const g = byBase.find((e) => e.base === 'Média Global' && e.teamType === 'All');
    if (g) return g.trend.map((pt) => pt.avgValue).filter((v) => Number.isFinite(v) && v > 0);
  }

  if (scope !== 'all' && !isBaseFiltered) {
    const g = byBase.find((e) => e.base === 'Média Global' && matchesScopeType(e.teamType, scope));
    if (g) return g.trend.map((pt) => pt.avgValue).filter((v) => Number.isFinite(v) && v > 0);
  }

  const matching = byBase.filter((e) => {
    if (e.base === 'Média Global') return false;
    if (isBaseFiltered && !selectedBases.includes(e.base)) return false;
    return scope === 'all' ? e.teamType === 'All' : matchesScopeType(e.teamType, scope);
  });
  if (matching.length === 0) return [];
  const len = matching[0].trend.length;
  const series: number[] = [];
  for (let i = 0; i < len; i++) {
    const vals = matching.map((m) => m.trend[i]?.avgValue).filter((v): v is number => Number.isFinite(v) && v > 0);
    if (vals.length > 0) series.push(vals.reduce((s, v) => s + v, 0) / vals.length);
  }
  return series;
}

function computeKpiTrendInfo(
  kpi: ReportKpiInsight,
  scope: AnalyticSummaryScope,
  selectedBases: string[],
  dec: number,
  unit: string,
): { trendDirection: 'improving' | 'worsening' | 'stable' | null; trendLabel: string | null } {
  const vals = resolveScopedTrendSeries(kpi, scope, selectedBases);
  if (vals.length < 2) return { trendDirection: null, trendLabel: null };

  const mid = Math.floor(vals.length / 2);
  const firstHalf = vals.slice(0, mid);
  const secondHalf = vals.slice(mid);
  const avg1 = firstHalf.reduce((s, v) => s + v, 0) / firstHalf.length;
  const avg2 = secondHalf.reduce((s, v) => s + v, 0) / secondHalf.length;
  if (!Number.isFinite(avg1) || !Number.isFinite(avg2) || avg1 === 0) return { trendDirection: null, trendLabel: null };

  const diff = avg2 - avg1;
  const relPct = Math.abs(diff / avg1);
  if (relPct < 0.03) return { trendDirection: 'stable', trendLabel: '→ Estável' };

  const dirUp = kpi.direction === 'higher-is-better';
  const improving = dirUp ? diff > 0 : diff < 0;
  const sign = diff > 0 ? '+' : '-';
  const deltaStr = `${sign}${fmtNum(Math.abs(diff), dec)}${unit}`;
  return {
    trendDirection: improving ? 'improving' : 'worsening',
    trendLabel: improving ? `📈 Melhorando (${deltaStr})` : `📉 Piorando (${deltaStr})`,
  };
}

function resolveOnAndOffMeta(
  kpi: ReportKpiInsight,
  scope: AnalyticSummaryScope,
  selectedBases: string[],
  selectedTeams: string[],
  dec: number,
  unit: string,
  resolveTeamType?: ResolveTeamTypeFn,
): {
  rankKind: 'base' | 'team';
  onMetaList: AnalyticKpiRankEntry[];
  onMetaTotal: number;
  offMetaList: AnalyticKpiRankEntry[];
  offMetaTotal: number;
} {
  const dirUp = kpi.direction === 'higher-is-better';
  const isBaseFiltered = selectedBases.length > 0 && !selectedBases.includes('All');
  const isTeamFiltered = selectedTeams.length > 0 && !selectedTeams.includes('All');
  const isHit = (v: number) => (dirUp ? v >= kpi.metaTarget : v <= kpi.metaTarget);

  const sortBestFirst = (a: { value: number }, b: { value: number }) => (dirUp ? b.value - a.value : a.value - b.value);
  const sortWorstFirst = (a: { value: number }, b: { value: number }) => (dirUp ? a.value - b.value : b.value - a.value);
  const toEntry = (x: { name: string; value: number }): AnalyticKpiRankEntry => ({
    name: x.name,
    value: x.value,
    valueLabel: `${fmtNum(x.value, dec)}${unit}`,
  });

  // Sem filtro de base/equipe: lista TODAS as bases (Na Meta / Fora da Meta)
  if (!isBaseFiltered && !isTeamFiltered) {
    const baseEntries = (kpi.dailyTrendByBase ?? [])
      .filter((e) => {
        if (e.base === 'Média Global') return false;
        if (scope === 'all') return e.teamType === 'All';
        return matchesScopeType(e.teamType, scope);
      })
      .map((e) => ({ name: e.base, value: avgTrend(e.trend) }))
      .filter((x): x is { name: string; value: number } => x.value !== null && Number.isFinite(x.value));

    if (baseEntries.length >= 2) {
      const onMeta = baseEntries.filter((x) => isHit(x.value)).sort(sortBestFirst).map(toEntry);
      const offMeta = baseEntries.filter((x) => !isHit(x.value)).sort(sortWorstFirst).map(toEntry);
      return {
        rankKind: 'base',
        onMetaList: onMeta,
        onMetaTotal: onMeta.length,
        offMetaList: offMeta,
        offMetaTotal: offMeta.length,
      };
    }
  }

  // Com filtro de base ou equipe (ou base única): Top 3 equipes Na Meta e Top 3 Fora da Meta
  const teamEntries = (kpi.scores ?? [])
    .filter((s) => {
      if (!Number.isFinite(s.rawValue)) return false;
      if (scope !== 'all' && resolveTeamType && resolveTeamType(s.team) !== scope) return false;
      return true;
    })
    .map((s) => ({ name: s.team, value: s.rawValue }));

  const onMetaAll = teamEntries.filter((x) => isHit(x.value)).sort(sortBestFirst).map(toEntry);
  const offMetaAll = teamEntries.filter((x) => !isHit(x.value)).sort(sortWorstFirst).map(toEntry);
  return {
    rankKind: 'team',
    onMetaList: onMetaAll.slice(0, 3),
    onMetaTotal: onMetaAll.length,
    offMetaList: offMetaAll.slice(0, 3),
    offMetaTotal: offMetaAll.length,
  };
}

export function buildAnalyticKpiSummary(
  report: GeneratedReport,
  scope: AnalyticSummaryScope = 'all',
  resolveTeamType?: ResolveTeamTypeFn,
): AnalyticKpiSummaryData {
  const selectedBases = report.filtersApplied?.bases ?? [];
  const selectedTeams = report.filtersApplied?.teams ?? [];
  const kpis = report.kpis ?? [];

  let hasPropriaData = false;
  let hasParceiraData = false;
  for (const kpi of kpis) {
    if (!hasPropriaData && resolveScopeValue(kpi, 'propria', selectedBases) !== null) hasPropriaData = true;
    if (!hasParceiraData && resolveScopeValue(kpi, 'parceira', selectedBases) !== null) hasParceiraData = true;
  }

  const items: AnalyticKpiSummaryItem[] = kpis.map((kpi, index) => {
    const visual = getKpiVisualMeta(kpi.kpi);
    const dec = visual?.dec ?? (['OS Dia', 'Eficiência', 'Utilização', 'TaskTime', 'TMR Secundário'].includes(kpi.kpi) ? 1 : 0);
    const unit = visual?.unit ?? (['Eficiência', 'Utilização', 'TaskTime'].includes(kpi.kpi) ? '%' : '');
    const dirUp = kpi.direction === 'higher-is-better';

    const value = resolveScopeValue(kpi, scope, selectedBases);
    const hitMeta = value === null
      ? null
      : (dirUp ? value >= kpi.metaTarget : value <= kpi.metaTarget);

    let deltaLabel = 'Sem dados no escopo';
    if (value !== null) {
      const diff = value - kpi.metaTarget;
      const absStr = `${fmtNum(Math.abs(diff), dec)}${unit}`;
      if (Math.abs(diff) < 0.05) {
        deltaLabel = 'Exatamente na meta';
      } else if (dirUp) {
        deltaLabel = diff >= 0 ? `+${absStr} acima da meta` : `-${absStr} abaixo da meta`;
      } else {
        deltaLabel = diff <= 0 ? `-${absStr} abaixo da meta` : `+${absStr} acima da meta`;
      }
    }

    const { rankKind, onMetaList, onMetaTotal, offMetaList, offMetaTotal } = resolveOnAndOffMeta(
      kpi,
      scope,
      selectedBases,
      selectedTeams,
      dec,
      unit,
      resolveTeamType,
    );

    const scopedScores = (kpi.scores ?? []).filter((s) => {
      if (!Number.isFinite(s.rawValue)) return false;
      if (scope !== 'all' && resolveTeamType && resolveTeamType(s.team) !== scope) return false;
      return true;
    });
    const teamsTotalKpiCount = scopedScores.length;
    const teamsHitKpiCount = scopedScores.filter((s) => (dirUp ? s.rawValue >= kpi.metaTarget : s.rawValue <= kpi.metaTarget)).length;
    const teamsHitKpiPct = teamsTotalKpiCount > 0 ? Math.round((teamsHitKpiCount / teamsTotalKpiCount) * 100) : 0;
    const { trendDirection, trendLabel } = computeKpiTrendInfo(kpi, scope, selectedBases, dec, unit);
    const barPct = value !== null ? computeKpiBarWidthPct(value, kpi) : 0;
    const metaLinePct = computeKpiMetaLinePct(kpi.metaTarget, kpi);

    return {
      index,
      kpi: kpi.kpi,
      direction: kpi.direction,
      value,
      valueLabel: value !== null ? `${fmtNum(value, dec)}${unit}` : '—',
      metaTarget: kpi.metaTarget,
      metaLabel: `${dirUp ? '≥' : '≤'} ${fmtNum(kpi.metaTarget, dec)}${unit}`,
      deltaLabel,
      hitMeta,
      metaPts: visual?.metaPts,
      barPct,
      metaLinePct,
      trendDirection,
      trendLabel,
      teamsHitKpiCount,
      teamsTotalKpiCount,
      teamsHitKpiPct,
      rankKind,
      onMetaList,
      onMetaTotal,
      offMetaList,
      offMetaTotal,
    };
  });

  const evaluated = items.filter((i) => i.hitMeta !== null);
  const kpisHitCount = evaluated.filter((i) => i.hitMeta === true).length;
  const kpisMissCount = evaluated.filter((i) => i.hitMeta === false).length;
  const hitPct = evaluated.length > 0 ? Math.round((kpisHitCount / evaluated.length) * 100) : 0;

  const allScorecard = report.teamScorecard ?? [];
  const scopedScorecard = scope === 'all' || !resolveTeamType
    ? allScorecard
    : allScorecard.filter((t) => resolveTeamType(t.team) === scope);
  const scopedTeamsCount = scopedScorecard.length;
  const teamsAllMetasCount = scopedScorecard.filter((t) => (t.score ?? 0) >= (t.targetScore ?? 85)).length;
  const teamsAllMetasPct = scopedTeamsCount > 0 ? Math.round((teamsAllMetasCount / scopedTeamsCount) * 100) : 0;

  const scopeLabel = scope === 'propria' ? 'Próprias' : scope === 'parceira' ? 'Parceiras' : 'Todas';

  return {
    scope,
    scopeLabel,
    totalKpis: items.length,
    evaluatedKpis: evaluated.length,
    kpisHitCount,
    kpisMissCount,
    hitPct,
    teamsAllMetasCount,
    scopedTeamsCount,
    teamsAllMetasPct,
    periodDays: report.executiveSummary?.periodDays ?? 0,
    totalTeams: scopedTeamsCount || report.executiveSummary?.totalTeams || report.totals?.teams || 0,
    hasPropriaData,
    hasParceiraData,
    items,
  };
}
