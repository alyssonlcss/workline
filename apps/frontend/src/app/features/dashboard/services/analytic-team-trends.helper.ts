import type { GeneratedReport } from '../../../core/api/scanner-api.service';
import type { AnalyticDisplayOptions } from '../components/display-options-dropdown.component';

export interface AnalyticTrendLine {
  base: string;
  teamType: string;
  color: string;
  isPartner: boolean;
  polyline: string;
  points: Array<{ x: number; y: number; cx?: number; cy?: number; label: string; value: number }>;
  averageValue: number;
}

const ALL_SENTINELS = new Set(['All', '(All)', 'Todos', '(Todos)', '']);

export function getSelectedFilterTeams(report: GeneratedReport | null, uiSelectedTeams?: string[]): string[] {
  const fromReport = (report?.filtersApplied?.teams || []).filter((t) => typeof t === 'string' && !ALL_SENTINELS.has(t.trim()));
  if (fromReport.length > 0) return fromReport;
  const fromUi = (uiSelectedTeams || []).filter((t) => typeof t === 'string' && !ALL_SENTINELS.has(t.trim()));
  if (fromUi.length > 0) return fromUi;
  if (report?.teamScorecard && report.teamScorecard.length === 1 && report.teamScorecard[0]?.team) {
    return [report.teamScorecard[0].team];
  }
  return [];
}

export function collectTeamTrendValues(
  selectedTeams: string[],
  kpi: GeneratedReport['kpis'][number],
  perTeamDailyMap: Map<string, Map<string, number>>
): number[] {
  const values: number[] = [];
  const teamSet = new Set(selectedTeams);

  for (const team of selectedTeams) {
    const dailyMap = perTeamDailyMap.get(team);
    if (dailyMap) {
      for (const v of dailyMap.values()) {
        values.push(v);
      }
    }
  }

  for (const s of kpi.scores || []) {
    if (teamSet.has(s.team)) {
      values.push(s.rawValue);
    }
  }

  return values;
}

export function normalizeTeamTypeLabel(raw?: string | null): string {
  if (!raw) return 'All';
  const lower = raw.trim().toLowerCase();
  if (lower === 'propria' || lower === 'própria') return 'Própria';
  if (lower === 'parceira') return 'Parceira';
  return raw;
}

export function buildPerTeamTrendLines(
  selectedTeams: string[],
  kpi: GeneratedReport['kpis'][number],
  sortedDays: string[],
  perTeamDailyMap: Map<string, Map<string, number>>,
  toX: (i: number) => number,
  toY: (v: number) => number,
  colors: string[],
  resolveTeamType?: (team: string) => 'propria' | 'parceira' | null,
  fallbackTeamType?: string
): AnalyticTrendLine[] {
  const scoreMap = new Map<string, number>();
  for (const s of kpi.scores || []) {
    scoreMap.set(s.team, s.rawValue);
  }

  const targetTeams = selectedTeams.filter((t) => perTeamDailyMap.has(t) || scoreMap.has(t));
  const teamsToRender = targetTeams.length > 0 ? targetTeams : (kpi.scores || []).map((s) => s.team);
  const trendLines: AnalyticTrendLine[] = [];

  teamsToRender.forEach((team, idx) => {
    const color = colors[idx % colors.length];
    const dailyMap = perTeamDailyMap.get(team);
    const pts: Array<{ x: number; y: number; cx?: number; cy?: number; label: string; value: number }> = [];

    if (dailyMap && dailyMap.size > 0) {
      sortedDays.forEach((day, di) => {
        if (!dailyMap.has(day)) return;
        const val = dailyMap.get(day)!;
        pts.push({
          x: Math.round(toX(di) * 10) / 10,
          y: Math.round(toY(val) * 10) / 10,
          label: day,
          value: val,
        });
      });
    }

    const scoreVal = scoreMap.get(team);
    if (pts.length === 0 && scoreVal !== undefined) {
      sortedDays.forEach((day, di) => {
        pts.push({
          x: Math.round(toX(di) * 10) / 10,
          y: Math.round(toY(scoreVal) * 10) / 10,
          label: day,
          value: scoreVal,
        });
      });
    }

    if (pts.length === 0) return;

    const avgValue = scoreVal !== undefined
      ? scoreVal
      : pts.reduce((sum, p) => sum + p.value, 0) / pts.length;

    const resolvedType = normalizeTeamTypeLabel(resolveTeamType?.(team) ?? fallbackTeamType);

    trendLines.push({
      base: team,
      teamType: resolvedType,
      color,
      isPartner: resolvedType === 'Parceira',
      polyline: pts.map((p) => `${p.x},${p.y}`).join(' '),
      points: pts,
      averageValue: Math.round(avgValue * 10) / 10,
    });
  });

  return trendLines;
}

const DISPLAY_MEDIA_SPECS: Array<{
  key: keyof AnalyticDisplayOptions;
  label: string;
  matchType: (teamType: string) => boolean;
  color: string;
  isPartner: boolean;
}> = [
  {
    key: 'mediaGlobal',
    label: 'Média Global',
    matchType: (t) => t === 'All',
    color: '#1e293b',
    isPartner: false,
  },
  {
    key: 'mediaParceira',
    label: 'Média Parceira',
    matchType: (t) => t.toLowerCase() === 'parceira',
    color: '#9333ea',
    isPartner: true,
  },
  {
    key: 'mediaPropria',
    label: 'Média Própria',
    matchType: (t) => t.toLowerCase() === 'propria' || t.toLowerCase() === 'própria',
    color: '#0284c7',
    isPartner: false,
  },
];

export function collectDisplayMediaValues(
  displayOptions: AnalyticDisplayOptions | undefined,
  kpi: GeneratedReport['kpis'][number]
): number[] {
  if (!displayOptions || !kpi.dailyTrendByBase?.length) return [];
  const values: number[] = [];
  for (const spec of DISPLAY_MEDIA_SPECS) {
    if (!displayOptions[spec.key]) continue;
    const tb = kpi.dailyTrendByBase.find((entry) => entry.base === 'Média Global' && spec.matchType(entry.teamType));
    if (!tb) continue;
    for (const pt of tb.trend) {
      values.push(pt.avgValue);
    }
  }
  return values;
}

export function buildDisplayMediaLines(
  displayOptions: AnalyticDisplayOptions | undefined,
  kpi: GeneratedReport['kpis'][number],
  sortedDays: string[],
  toX: (i: number) => number,
  toY: (v: number) => number
): AnalyticTrendLine[] {
  if (!displayOptions || !kpi.dailyTrendByBase?.length) return [];
  const lines: AnalyticTrendLine[] = [];

  for (const spec of DISPLAY_MEDIA_SPECS) {
    if (!displayOptions[spec.key]) continue;
    const tb = kpi.dailyTrendByBase.find((entry) => entry.base === 'Média Global' && spec.matchType(entry.teamType));
    if (!tb || tb.trend.length === 0) continue;

    const pts = tb.trend.map((pt) => {
      const di = sortedDays.indexOf(pt.date);
      const x = Math.round(toX(di >= 0 ? di : 0) * 10) / 10;
      return {
        x,
        y: Math.round(toY(pt.avgValue) * 10) / 10,
        label: pt.date,
        value: pt.avgValue,
      };
    });

    const validPts = pts.filter((p) => p.value > 0);
    const avgValue = validPts.length > 0 ? validPts.reduce((sum, p) => sum + p.value, 0) / validPts.length : 0;

    lines.push({
      base: spec.label,
      teamType: 'All',
      color: spec.color,
      isPartner: spec.isPartner,
      polyline: pts.map((p) => `${p.x},${p.y}`).join(' '),
      points: pts,
      averageValue: Math.round(avgValue * 10) / 10,
    });
  }

  return lines;
}
