import type { GeneratedReport, ReportKpiInsight } from '../../../core/api/scanner-api.service';

export interface KpiDriverBadge {
  emoji: string;
  label: string;
  detail: string;
}

const KPI_TO_WARNING_NAMES: Record<string, string[]> = {
  'OS Dia': ['Partida', 'Desl. Intervalo', 'Calendário Errado'],
  'Utilização': ['Partida', 'Desl. Intervalo', 'Calendário Errado'],
  'TME IMP': ['TME IMP'],
  '1º Login': ['1º Login'],
  '1º Desloc.': ['1º Desloc.'],
  'Retorno Base': ['Retorno a Base'],
};

const WARNING_EMOJI: Record<string, string> = {
  'Partida': '🏁',
  'Desl. Intervalo': '⏸️',
  'Calendário Errado': '📅',
  'TME IMP': '⏱️',
  '1º Login': '📱',
  '1º Desloc.': '🚐',
  'Retorno a Base': '🏠',
};

const OS_BASED_WARNINGS = new Set(['Partida', 'Desl. Intervalo', 'TME IMP']);

function buildEficienciaDrivers(kpi: ReportKpiInsight, report: GeneratedReport): KpiDriverBadge[] {
  const analysis = kpi.evidenceAnalysis ?? [];
  if (analysis.length === 0) return [];

  const flagCounts = new Map<string, number>();
  for (const teamEntry of analysis) {
    for (const order of teamEntry.flaggedOrders ?? []) {
      for (const flag of order.flags ?? []) {
        flagCounts.set(flag, (flagCounts.get(flag) ?? 0) + 1);
      }
    }
  }

  const labels = report.flagMeta?.labels ?? {};
  return Array.from(flagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([flag, count]) => ({
      emoji: '⚠️',
      label: labels[flag] ?? flag,
      detail: `${count} ${count === 1 ? 'OS' : 'OSs'}`,
    }));
}

function getTopTmeCause(kpi: ReportKpiInsight): string | null {
  const analysis = kpi.tmeImpAnalysis ?? [];
  const causeCounts = new Map<string, number>();
  for (const teamEntry of analysis) {
    for (const order of teamEntry.flaggedOrders ?? []) {
      const cause = (order.causa || '').trim();
      if (cause) causeCounts.set(cause, (causeCounts.get(cause) ?? 0) + 1);
    }
  }
  const top = Array.from(causeCounts.entries()).sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : null;
}

export function buildKpiDrivers(kpi: ReportKpiInsight, report: GeneratedReport | null): KpiDriverBadge[] {
  if (!report) return [];

  if (kpi.kpi === 'Eficiência') {
    return buildEficienciaDrivers(kpi, report);
  }

  const allowedNames = KPI_TO_WARNING_NAMES[kpi.kpi];
  if (!allowedNames) return [];

  const kpiTeams = new Set((kpi.scores ?? []).map((s) => s.team));
  const warnings = (report.recurrentWarnings ?? []).filter((w) => kpiTeams.size === 0 || kpiTeams.has(w.team));
  if (warnings.length === 0) return [];

  const agg = new Map<string, { count: number; weightedAvgSum: number; totalOrders: number; diasTrab: number; limitMin?: number }>();
  let totalOrdersAll = 0;
  let totalDiasAll = 0;

  let semOsCount = 0;
  let semOsWeightedAvg = 0;
  let semOsDays = 0;
  let semOsLimit: number | undefined;

  for (const w of warnings) {
    totalOrdersAll += w.totalOrders || 0;
    totalDiasAll += w.diasTrab || 0;

    for (const d of w.desvios ?? []) {
      if (!allowedNames.includes(d.name)) continue;
      const cur = agg.get(d.name) ?? { count: 0, weightedAvgSum: 0, totalOrders: 0, diasTrab: 0, limitMin: d.limitMin };
      cur.count += d.count;
      cur.weightedAvgSum += d.avgMin * d.count;
      cur.totalOrders += w.totalOrders || 0;
      cur.diasTrab += w.diasTrab || 0;
      if (d.limitMin !== undefined) cur.limitMin = d.limitMin;
      agg.set(d.name, cur);
    }

    if ((kpi.kpi === 'OS Dia' || kpi.kpi === 'Utilização') && w.entreOs && w.entreOs.count > 0) {
      semOsCount += w.entreOs.count;
      semOsWeightedAvg += w.entreOs.avgMin * w.entreOs.count;
      semOsDays += w.entreOs.distinctDaysCount || 0;
      if (w.entreOs.limitMin !== undefined) semOsLimit = w.entreOs.limitMin;
    }
  }

  const badges: Array<KpiDriverBadge & { sortScore: number }> = [];

  for (const [name, data] of agg.entries()) {
    const avgMin = data.count > 0 ? Math.round(data.weightedAvgSum / data.count) : 0;
    const isOs = OS_BASED_WARNINGS.has(name);
    const denom = isOs ? (data.totalOrders || totalOrdersAll) : (data.diasTrab || totalDiasAll);
    const unit = isOs ? 'OS' : 'dias';

    let detail = name === 'Calendário Errado'
      ? `${data.count}x`
      : name === 'Retorno a Base' && data.limitMin !== undefined
        ? `${data.count}x > ${data.limitMin}m em ${denom} ${unit} · méd. ${avgMin}m`
        : `${data.count}x em ${denom} ${unit} · méd. ${avgMin}m`;

    if (name === 'TME IMP') {
      const topCause = getTopTmeCause(kpi);
      if (topCause) detail += ` · ${topCause}`;
    }

    badges.push({
      emoji: WARNING_EMOJI[name] ?? '⚠️',
      label: name,
      detail,
      sortScore: data.count,
    });
  }

  if (semOsCount > 0) {
    const avgMin = Math.round(semOsWeightedAvg / semOsCount);
    const limit = semOsLimit ?? 15;
    badges.push({
      emoji: '🔄',
      label: 'Sem OS',
      detail: `${semOsCount}x > ${limit}m em ${semOsDays} de ${totalDiasAll} dias · méd. ${avgMin}m`,
      sortScore: semOsCount,
    });
  }

  return badges
    .sort((a, b) => b.sortScore - a.sortScore)
    .slice(0, 3)
    .map(({ emoji, label, detail }) => ({ emoji, label, detail }));
}
