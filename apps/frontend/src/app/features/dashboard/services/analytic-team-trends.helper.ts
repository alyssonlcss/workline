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
  dashed?: boolean;
  endLabel?: string;
  endLabelY?: number;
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
  endLabel: string;
  matchType: (teamType: string) => boolean;
  color: string;
  isPartner: boolean;
}> = [
  {
    key: 'mediaGlobal',
    label: 'Média Global',
    endLabel: 'Méd. Global',
    matchType: (t) => t === 'All',
    color: '#1e293b',
    isPartner: false,
  },
  {
    key: 'mediaParceira',
    label: 'Média Parceira',
    endLabel: 'Méd. Parceira',
    matchType: (t) => t.toLowerCase() === 'parceira',
    color: '#9333ea',
    isPartner: true,
  },
  {
    key: 'mediaPropria',
    label: 'Média Própria',
    endLabel: 'Méd. Própria',
    matchType: (t) => t.toLowerCase() === 'propria' || t.toLowerCase() === 'própria',
    color: '#0284c7',
    isPartner: false,
  },
];

function resolveDisplayMediaAvg(
  spec: (typeof DISPLAY_MEDIA_SPECS)[number],
  kpi: GeneratedReport['kpis'][number]
): number | null {
  if (spec.key === 'mediaGlobal' && Number.isFinite(kpi.average)) {
    return kpi.average;
  }
  const direct = kpi.dailyTrendByBase?.find((entry) => entry.base === 'Média Global' && spec.matchType(entry.teamType));
  if (direct && direct.trend.length > 0) {
    const validPts = direct.trend.filter((pt) => Number.isFinite(pt.avgValue) && pt.avgValue > 0);
    if (validPts.length > 0) {
      return validPts.reduce((sum, pt) => sum + pt.avgValue, 0) / validPts.length;
    }
  }
  const fallbackEntries = (kpi.dailyTrendByBase ?? []).filter((entry) => entry.base !== 'Média Global' && spec.matchType(entry.teamType));
  const fallbackVals = fallbackEntries.flatMap((e) => e.trend.map((pt) => pt.avgValue)).filter((v) => Number.isFinite(v) && v > 0);
  if (fallbackVals.length === 0) return null;
  return fallbackVals.reduce((sum, v) => sum + v, 0) / fallbackVals.length;
}

/**
 * Seleciona as séries de `dailyTrendByBase` conforme filtros de escopo (bases, teamTypes)
 * e opções de quebra do menu Exibição (contrastarTipo, detalharBases).
 *
 * Regras:
 * - Base = Todas/Nenhuma e !detalharBases -> usa série Global:
 *     * contrastarTipo -> 2 linhas (Própria x Parceira globais)
 *     * Tipo = Todas -> 1 linha global (Global)
 *     * Tipo = Própria ou Parceira -> 1 linha global daquele tipo
 * - Bases específicas selecionadas OU detalharBases = true -> 1 linha por base (ou 2 por base se contrastarTipo).
 */
export function selectAnalyticBaseTrendEntries(
  kpi: GeneratedReport['kpis'][number],
  bases: string[],
  teamTypes: string[],
  displayOptions?: AnalyticDisplayOptions,
): Array<{ base: string; teamType: string; trend: Array<{ date: string; avgValue: number }> }> {
  const entries = kpi.dailyTrendByBase ?? [];
  if (entries.length === 0) return [];

  const isBaseAll = bases.includes('All') || bases.length === 0;
  const wantsPropria = teamTypes.includes('Própria') || teamTypes.includes('propria');
  const wantsParceira = teamTypes.includes('Parceira') || teamTypes.includes('parceira');
  const wantsContrast = Boolean(displayOptions?.contrastarTipo) || teamTypes.includes('Contrastar');
  const wantsCombinedType = teamTypes.includes('All') || teamTypes.length === 0 || (wantsPropria && wantsParceira);
  const wantsPerBase = !isBaseAll || Boolean(displayOptions?.detalharBases);

  const isPropriaType = (t: string) => t === 'propria' || t === 'Própria';
  const isParceiraType = (t: string) => t === 'parceira' || t === 'Parceira';

  const matchesType = (t: string): boolean => {
    if (wantsContrast) return isPropriaType(t) || isParceiraType(t);
    if (wantsCombinedType) return t === 'All';
    if (wantsPropria && !wantsParceira) return isPropriaType(t);
    if (wantsParceira && !wantsPropria) return isParceiraType(t);
    return t === 'All';
  };

  if (!wantsPerBase) {
    const globalEntries = entries.filter((tb) => tb.base === 'Média Global' && matchesType(tb.teamType));
    if (globalEntries.length > 0) {
      return globalEntries.map((tb) => ({
        ...tb,
        base: wantsContrast ? (isPropriaType(tb.teamType) ? 'Global' : 'Global') : 'Global',
      }));
    }
    // Fallback caso dailyTrendByBase não possua 'Média Global'
    if (kpi.dailyTrend && kpi.dailyTrend.length > 0 && wantsCombinedType && !wantsContrast) {
      return [{ base: 'Global', teamType: 'All', trend: kpi.dailyTrend }];
    }
    return [];
  }

  return entries.filter((tb) => {
    if (tb.base === 'Média Global') return false;
    if (!isBaseAll && !bases.includes(tb.base)) return false;
    return matchesType(tb.teamType);
  });
}

export function collectDisplayMediaValues(
  displayOptions: AnalyticDisplayOptions | undefined,
  kpi: GeneratedReport['kpis'][number]
): number[] {
  if (!displayOptions) return [];
  const values: number[] = [];
  for (const spec of DISPLAY_MEDIA_SPECS) {
    if (!displayOptions[spec.key]) continue;
    const avg = resolveDisplayMediaAvg(spec, kpi);
    if (avg !== null && Number.isFinite(avg)) {
      values.push(avg);
    }
  }
  return values;
}

export function buildDisplayMediaLines(
  displayOptions: AnalyticDisplayOptions | undefined,
  kpi: GeneratedReport['kpis'][number],
  padLeft: number,
  chartRight: number,
  toY: (v: number) => number,
  metaY?: number
): AnalyticTrendLine[] {
  if (!displayOptions) return [];
  const lines: AnalyticTrendLine[] = [];

  for (const spec of DISPLAY_MEDIA_SPECS) {
    if (!displayOptions[spec.key]) continue;
    const avgValue = resolveDisplayMediaAvg(spec, kpi);
    if (avgValue === null || !Number.isFinite(avgValue)) continue;

    const y = Math.round(toY(avgValue) * 10) / 10;

    lines.push({
      base: spec.label,
      teamType: 'All',
      color: spec.color,
      isPartner: spec.isPartner,
      polyline: `${padLeft},${y} ${chartRight},${y}`,
      points: [],
      averageValue: Math.round(avgValue * 10) / 10,
      dashed: true,
      endLabel: spec.endLabel,
      endLabelY: y,
    });
  }

  // Spread right-end labels vertically if any collide with Meta or with each other
  const occupiedYs: number[] = Number.isFinite(metaY) ? [metaY!] : [];
  const sortedByY = [...lines].sort((a, b) => (a.endLabelY ?? 0) - (b.endLabelY ?? 0));
  for (const line of sortedByY) {
    let ly = line.endLabelY ?? 0;
    for (let guard = 0; guard < 10; guard++) {
      const clash = occupiedYs.find((oy) => Math.abs(oy - ly) < 11);
      if (clash === undefined) break;
      ly = clash + 11;
    }
    line.endLabelY = Math.round(ly * 10) / 10;
    occupiedYs.push(line.endLabelY);
  }

  return lines;
}

export interface ChartHoverPoint {
  kpi: string;
  label: string;
  series: string;
  value: number;
  color: string;
  x: number;
  y: number;
  driverNote?: string;
}

export interface ChartTooltipLayout {
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  dotX: number;
  dotY: number;
  line1X: number;
  line1Y: number;
  line2X: number;
  line2Y: number;
  line3X: number;
  line3Y: number;
  seriesText: string;
  detailText: string;
  driverNote?: string;
  color: string;
}

export function computeChartTooltipLayout(tip: ChartHoverPoint, svgW = 680): ChartTooltipLayout {
  const valStr = Number.isFinite(tip.value)
    ? (tip.value % 1 === 0 ? String(Math.round(tip.value)) : tip.value.toFixed(1).replace('.', ','))
    : '–';
  const seriesText = tip.series;
  const detailText = `Dia ${tip.label} · ${valStr}`;
  const driverNote = tip.driverNote;
  const maxChars = Math.max(seriesText.length, detailText.length, driverNote ? driverNote.length : 0);
  const boxW = Math.max(108, Math.min(240, maxChars * 5.6 + 24));
  const boxH = driverNote ? 47 : 34;

  let boxX = tip.x - boxW / 2;
  if (boxX < 8) boxX = 8;
  if (boxX + boxW > svgW - 8) boxX = svgW - 8 - boxW;

  const placeBelow = tip.y < boxH + 12;
  const boxY = placeBelow ? tip.y + 10 : tip.y - boxH - 10;

  return {
    boxX: Math.round(boxX * 10) / 10,
    boxY: Math.round(boxY * 10) / 10,
    boxW: Math.round(boxW * 10) / 10,
    boxH,
    dotX: Math.round((boxX + 10) * 10) / 10,
    dotY: Math.round((boxY + 12) * 10) / 10,
    line1X: Math.round((boxX + 17) * 10) / 10,
    line1Y: Math.round((boxY + 14.5) * 10) / 10,
    line2X: Math.round((boxX + 10) * 10) / 10,
    line2Y: Math.round((boxY + 27) * 10) / 10,
    line3X: Math.round((boxX + 10) * 10) / 10,
    line3Y: Math.round((boxY + 40) * 10) / 10,
    seriesText,
    detailText,
    driverNote,
    color: tip.color,
  };
}
