// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { GeneratedReport, ReportKpiInsight } from '../../../core/api/scanner-api.service';
import { computeKpiBarWidthPct, computeKpiMetaLinePct, formatKpiValue } from '../../../shared/utils/kpi-descriptions.util';

export interface OperationalSummaryKpiCard {
  kpi: string;
  index: number;
  averageText: string;
  metaText: string;
  hitMeta: boolean;
  onMetaCount: number;
  offMetaCount: number;
  totalCount: number;
  onMetaPct: number;
  resultBarPct: number;
  metaLinePct: number;
  worstLabel: string | null;
}

export interface OperationalSummaryView {
  totalTeams: number;
  periodDays: number;
  teamsOnScoreMeta: number;
  scoreAdherencePct: number;
  avgScore: number;
  kpisHitCount: number;
  kpisTotalCount: number;
  criticalTeamsCount: number;
  kpiCards: OperationalSummaryKpiCard[];
  alerts: Array<{ kind: 'warn' | 'danger'; text: string }>;
  recurrentIssues: string[];
}

export function buildOperationalSummaryView(
  report: GeneratedReport,
  visibleKpis: ReportKpiInsight[],
): OperationalSummaryView | null {
  const es = report.executiveSummary;
  if (!es) return null;

  const scorecard = report.teamScorecard ?? [];
  const totalTeams = scorecard.length || es.totalTeams || 0;
  const teamsOnScoreMeta = scorecard.filter((s) => (s.score ?? 0) >= 85).length;
  const scoreAdherencePct = totalTeams > 0 ? Math.round((teamsOnScoreMeta / totalTeams) * 100) : 0;
  const avgScore = scorecard.length > 0
    ? scorecard.reduce((sum, s) => sum + (s.score ?? 0), 0) / scorecard.length
    : 0;

  const kpiCards: OperationalSummaryKpiCard[] = visibleKpis.map((kpi, idx) => {
    const dirUp = kpi.direction === 'higher-is-better';
    const hitMeta = dirUp ? kpi.average >= kpi.metaTarget : kpi.average <= kpi.metaTarget;
    const scores = kpi.scores ?? [];
    const onMeta = scores.filter((s) => (dirUp ? s.rawValue >= kpi.metaTarget : s.rawValue <= kpi.metaTarget));
    const offMeta = scores.filter((s) => (dirUp ? s.rawValue < kpi.metaTarget : s.rawValue > kpi.metaTarget));
    const totalCount = scores.length || totalTeams;
    const onMetaPct = totalCount > 0 ? Math.round((onMeta.length / totalCount) * 100) : (hitMeta ? 100 : 0);
    const resultBarPct = computeKpiBarWidthPct(kpi.average, kpi);
    const metaLinePct = computeKpiMetaLinePct(kpi.metaTarget, kpi);

    let worstLabel: string | null = null;
    if (offMeta.length > 0) {
      const worst = dirUp
        ? offMeta.reduce((a, b) => (a.rawValue < b.rawValue ? a : b))
        : offMeta.reduce((a, b) => (a.rawValue > b.rawValue ? a : b));
      worstLabel = `${worst.team} (${formatKpiValue(worst.rawValue, kpi.kpi)})`;
    }

    return {
      kpi: kpi.kpi,
      index: idx,
      averageText: formatKpiValue(kpi.average, kpi.kpi),
      metaText: `${dirUp ? '≥' : '≤'} ${formatKpiValue(kpi.metaTarget, kpi.kpi)}`,
      hitMeta,
      onMetaCount: onMeta.length,
      offMetaCount: offMeta.length,
      totalCount,
      onMetaPct,
      resultBarPct,
      metaLinePct,
      worstLabel,
    };
  });

  const kpisHitCount = kpiCards.filter((c) => c.hitMeta).length;
  const alerts: Array<{ kind: 'warn' | 'danger'; text: string }> = [];
  if (es.idleHighlight) alerts.push({ kind: 'warn', text: es.idleHighlight });
  if (es.retornoBaseAlertCount > 0) alerts.push({ kind: 'danger', text: `${es.retornoBaseAlertCount} eq. Retorno Base > meta` });
  if (es.tmeImpAlertCount > 0) alerts.push({ kind: 'danger', text: `${es.tmeImpAlertCount} eq. TME IMP > meta` });

  const recurrentIssues = (es.topActionIssues ?? []).map((s) => s.split(':')[0].trim()).filter(Boolean);

  return {
    totalTeams,
    periodDays: es.periodDays ?? 0,
    teamsOnScoreMeta,
    scoreAdherencePct,
    avgScore,
    kpisHitCount,
    kpisTotalCount: kpiCards.length,
    criticalTeamsCount: es.teamsBelowMetaCount ?? 0,
    kpiCards,
    alerts,
    recurrentIssues,
  };
}
