// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { KpiInsight, TeamKpiScorecard } from '../types.js';
import { KPI_THRESHOLDS } from '../constants.js';
import { round1 } from '../csv-utils.js';

export interface ActionPlanEnrichment {
  quickWinSummary?: string;
  peerBenchmark?: string;
  trendStatus?: 'improving' | 'worsening' | 'stable';
  trendLabel?: string;
  weekdayPattern?: string;
}

type KpiKey = keyof TeamKpiScorecard['kpis'];

const KPI_META_LIST: Array<{ key: KpiKey; label: string; unit: string; dec: number; processPriority: number; metaPts: number }> = [
  { key: 'primeiroLogin',  label: '1º Login',       unit: 'm', dec: 0, processPriority: 1.25, metaPts: 10 },
  { key: 'primeiroDesloc', label: '1º Desloc.',     unit: 'm', dec: 0, processPriority: 1.25, metaPts: 10 },
  { key: 'retornoBase',    label: 'Retorno Base',   unit: 'm', dec: 0, processPriority: 1.20, metaPts: 5  },
  { key: 'tmeImp',         label: 'TME IMP',        unit: 'm', dec: 0, processPriority: 1.15, metaPts: 10 },
  { key: 'utilizacao',     label: 'Utilização',     unit: '%', dec: 0, processPriority: 1.10, metaPts: 10 },
  { key: 'taskTime',       label: 'TaskTime',       unit: '%', dec: 1, processPriority: 1.05, metaPts: 15 },
  { key: 'osDia',          label: 'OS Dia',         unit: '',  dec: 1, processPriority: 1.00, metaPts: 15 },
  { key: 'tmrSecundario',  label: 'TMR Secundário', unit: 'm', dec: 1, processPriority: 0.95, metaPts: 15 },
  { key: 'eficiencia',     label: 'Eficiência',     unit: '%', dec: 0, processPriority: 0.90, metaPts: 10 },
];

const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function fmtBr(n: number, dec = 1): string {
  return n.toFixed(dec).replace('.', ',');
}

export function classifyGapTier(actual: number, meta: number, direction: 'higher-is-better' | 'lower-is-better'): 'ajuste_fino' | 'direcionado' | 'intervencao' {
  if (meta <= 0) return 'direcionado';
  const ratio = direction === 'higher-is-better' ? (meta - actual) / meta : (actual - meta) / meta;
  if (ratio <= 0.05) return 'ajuste_fino';
  if (ratio <= 0.20) return 'direcionado';
  return 'intervencao';
}

function computeQuickWinSummary(sc: TeamKpiScorecard | undefined): string | undefined {
  if (!sc) return undefined;
  const target = sc.targetScore ?? 100;
  const gapToTarget = round1(Math.max(0, target - sc.score));

  const lostItems = KPI_META_LIST
    .map((m) => {
      if (sc.kpiStatus[m.key] !== 'below') return null;
      const earned = sc.kpiPoints?.[m.key] ?? 0;
      const lost = round1(Math.max(0, m.metaPts - earned));
      return lost >= 0.3 ? { ...m, lost, rankScore: lost * m.processPriority } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.rankScore - a.rankScore);

  if (lostItems.length === 0) return undefined;

  if (gapToTarget <= 0) {
    const top = lostItems[0];
    return `Score já acima de ${target} pts — ajuste em ${top.label} (+${fmtBr(top.lost)} pts) amplia a liderança no ranking.`;
  }

  const picked: typeof lostItems = [];
  let acc = 0;
  for (const item of lostItems) {
    picked.push(item);
    acc = round1(acc + item.lost);
    if (acc >= gapToTarget || picked.length >= 2) break;
  }

  const combo = picked.map((p) => `${p.label} (+${fmtBr(p.lost)} pts)`).join(' + ');
  return `Faltam +${fmtBr(gapToTarget)} pts para ${target} pts → atalho seguro: ${combo}.`;
}

function computePeerBenchmark(
  team: string,
  sc: TeamKpiScorecard | undefined,
  allScorecard: TeamKpiScorecard[],
  resolvedTeams?: Map<string, { base: string; teamType: 'propria' | 'parceira' }>,
): string | undefined {
  if (!sc || allScorecard.length < 3) return undefined;

  const info = resolvedTeams?.get(team);
  let peers = allScorecard.filter((other) => {
    if (other.team === team) return false;
    if (!info || !resolvedTeams) return true;
    const oInfo = resolvedTeams.get(other.team);
    return oInfo?.base === info.base && oInfo?.teamType === info.teamType;
  });
  if (peers.length === 0) {
    peers = allScorecard.filter((o) => o.team !== team);
  }

  const target = sc.targetScore ?? 100;
  let refPeers = peers.filter((p) => p.score >= target);
  if (refPeers.length === 0) {
    const topCount = Math.max(1, Math.ceil(peers.length * 0.3));
    refPeers = [...peers].sort((a, b) => b.score - a.score).slice(0, topCount);
  }
  if (refPeers.length === 0) return undefined;

  const belowKeys = KPI_META_LIST
    .filter((m) => sc.kpiStatus[m.key] === 'below' && sc.kpis[m.key] != null && m.key !== 'eficiencia')
    .sort((a, b) => ((b.metaPts - (sc.kpiPoints?.[b.key] ?? 0)) - (a.metaPts - (sc.kpiPoints?.[a.key] ?? 0))))
    .slice(0, 2);

  const comparisons: string[] = [];
  for (const m of belowKeys) {
    const peerVals = refPeers.map((p) => p.kpis[m.key]).filter((v): v is number => v != null && Number.isFinite(v));
    if (peerVals.length === 0) continue;
    const peerAvg = peerVals.reduce((s, v) => s + v, 0) / peerVals.length;
    const teamVal = sc.kpis[m.key]!;
    comparisons.push(`${m.label}: pares ${fmtBr(peerAvg, m.dec)}${m.unit} vs ${fmtBr(teamVal, m.dec)}${m.unit}`);
  }
  if (comparisons.length === 0) return undefined;

  const scopeLabel = info ? `mesma base (${info.teamType === 'propria' ? 'Própria' : 'Parceira'})` : 'pares de referência';
  return `Espelho da ${scopeLabel}: ${comparisons.join(' · ')}.`;
}

function computeTeamTrend(team: string, kpis: KpiInsight[]): { status: 'improving' | 'worsening' | 'stable'; label?: string } {
  const improved: string[] = [];
  const worsened: string[] = [];

  for (const kpi of kpis) {
    const entry = kpi.perTeamDailyData?.find((p) => p.team === team);
    const pts = entry?.dailyPoints ?? [];
    if (pts.length < 4) continue;

    const mid = Math.floor(pts.length / 2);
    const firstAvg = pts.slice(0, mid).reduce((s, p) => s + p.value, 0) / mid;
    const secondAvg = pts.slice(mid).reduce((s, p) => s + p.value, 0) / (pts.length - mid);
    if (!Number.isFinite(firstAvg) || !Number.isFinite(secondAvg) || firstAvg === 0) continue;

    const thr = KPI_THRESHOLDS.find((t) => t.kpi === kpi.kpi);
    const higherBetter = (thr?.direction ?? kpi.direction) === 'higher-is-better';
    const relDelta = (secondAvg - firstAvg) / Math.abs(firstAvg);

    if ((higherBetter && relDelta >= 0.08) || (!higherBetter && relDelta <= -0.08)) {
      improved.push(kpi.kpi);
    } else if ((higherBetter && relDelta <= -0.08) || (!higherBetter && relDelta >= 0.08)) {
      worsened.push(kpi.kpi);
    }
  }

  if (improved.length > worsened.length && improved.length > 0) {
    return { status: 'improving', label: `📈 Em Recuperação (melhora recente em ${improved.slice(0, 2).join(', ')})` };
  }
  if (worsened.length > improved.length && worsened.length > 0) {
    return { status: 'worsening', label: `📉 Em Queda (piora na 2ª metade em ${worsened.slice(0, 2).join(', ')})` };
  }
  return { status: 'stable' };
}

function computeWeekdayPattern(dateRefs: string[]): string | undefined {
  const counts = new Map<number, number>();
  let total = 0;

  for (const raw of dateRefs) {
    const m = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (!m) continue;
    const dt = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (Number.isNaN(dt.getTime())) continue;
    const wd = dt.getDay();
    counts.set(wd, (counts.get(wd) ?? 0) + 1);
    total += 1;
  }

  if (total < 3) return undefined;
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const top1 = sorted[0];
  const top2 = sorted[1];

  if (top1 && top1[1] / total >= 0.45) {
    return `Desvios concentrados às ${WEEKDAYS_PT[top1[0]]} (${Math.round((top1[1] / total) * 100)}% das ocorrências)`;
  }
  if (top1 && top2 && (top1[1] + top2[1]) / total >= 0.65) {
    return `Desvios concentrados em ${WEEKDAYS_PT[top1[0]]} e ${WEEKDAYS_PT[top2[0]]} (${Math.round(((top1[1] + top2[1]) / total) * 100)}%)`;
  }
  return undefined;
}

export function computeActionPlanEnrichment(
  team: string,
  sc: TeamKpiScorecard | undefined,
  allScorecard: TeamKpiScorecard[],
  kpis: KpiInsight[],
  offendingDates: string[],
  resolvedTeams?: Map<string, { base: string; teamType: 'propria' | 'parceira' }>,
): ActionPlanEnrichment {
  const trend = computeTeamTrend(team, kpis);
  return {
    quickWinSummary: computeQuickWinSummary(sc),
    peerBenchmark: computePeerBenchmark(team, sc, allScorecard, resolvedTeams),
    trendStatus: trend.status,
    trendLabel: trend.label,
    weekdayPattern: computeWeekdayPattern(offendingDates),
  };
}
