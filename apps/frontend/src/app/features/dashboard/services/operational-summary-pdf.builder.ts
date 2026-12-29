// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { GeneratedReport, ReportKpiInsight } from '../../../core/api/scanner-api.service';
import { buildOperationalSummaryView, type OperationalSummaryKpiCard } from './operational-summary.helper';
import { buildRoundedBox } from './tmr-secundario-pdf.builder';
import { buildPdfPillSvg } from './pdf-visual.util';

function buildSplitBarCanvas(onMetaPct: number, width: number, height = 4.5): any {
  const blueW = Math.max(0, Math.min(width, (onMetaPct / 100) * width));
  const redW = Math.max(0, width - blueW);
  const canvas: any[] = [];
  if (blueW > 0.5) {
    canvas.push({ type: 'rect', x: 0, y: 0, w: blueW, h: height, r: height / 2, color: '#2563eb' });
  }
  if (redW > 0.5) {
    const rx = blueW > 0.5 ? blueW + 1 : 0;
    const rw = Math.max(1, width - rx);
    canvas.push({ type: 'rect', x: rx, y: 0, w: rw, h: height, r: height / 2, color: '#c0122d' });
  }
  return { canvas };
}

function buildKpiResultBarCanvas(resultBarPct: number, metaLinePct: number, hitMeta: boolean, width: number, height = 4): any {
  const fillW = Math.max(0, Math.min(width, (resultBarPct / 100) * width));
  const metaX = Math.max(1, Math.min(width - 1, (metaLinePct / 100) * width));
  const canvas: any[] = [
    { type: 'rect', x: 0, y: 1, w: width, h: height, r: height / 2, color: '#e2e8f0' },
  ];
  if (fillW > 0.5) {
    canvas.push({ type: 'rect', x: 0, y: 1, w: fillW, h: height, r: height / 2, color: hitMeta ? '#2563eb' : '#c0122d' });
  }
  canvas.push({ type: 'rect', x: metaX - 0.7, y: 0, w: 1.4, h: height + 2, r: 0.7, color: '#0f172a' });
  return { canvas };
}

function buildKpiSummaryCard(card: OperationalSummaryKpiCard, cardW: number): any {
  const statusPill = buildPdfPillSvg(
    card.hitMeta ? 'Na Meta' : 'Fora',
    card.hitMeta ? '#1e40af' : '#9f1239',
    card.hitMeta ? '#dbeafe' : '#ffe4e6',
    card.hitMeta ? '#93c5fd' : '#fda4af',
    5.2,
    4.5,
    9.5,
  );
  const innerW = cardW - 14;
  const fill = card.hitMeta ? '#f8fbff' : '#fff8f9';
  const border = card.hitMeta ? '#bfdbfe' : '#fecdd3';
  const accent = card.hitMeta ? '#2563eb' : '#c0122d';

  return buildRoundedBox(
    [
      {
        columns: [
          { text: card.kpi, bold: true, fontSize: 7.2, color: '#0f172a', width: '*', margin: [0, 1, 2, 0] },
          { svg: statusPill.svg, width: statusPill.width, height: statusPill.height },
        ],
        margin: [0, 0, 0, 3],
      },
      {
        columns: [
          { text: card.averageText, bold: true, fontSize: 11.5, color: card.hitMeta ? '#1e40af' : '#9f1239', width: 'auto' },
          { text: `Meta ${card.metaText}`, fontSize: 6.2, color: '#64748b', alignment: 'right' as const, width: '*', margin: [0, 4, 0, 0] },
        ],
        margin: [0, 0, 0, 3],
      },
      { ...buildKpiResultBarCanvas(card.resultBarPct, card.metaLinePct, card.hitMeta, innerW, 4), margin: [0, 0, 0, 2] },
      {
        columns: [
          { text: card.onMetaCount > 0 ? `${card.onMetaCount} ${card.onMetaCount === 1 ? 'equipe' : 'equipes'} na meta` : '', bold: true, fontSize: 5.8, color: '#1d4ed8', width: '*' },
          {
            text: card.offMetaCount > 0
              ? `${card.offMetaCount} ${card.offMetaCount === 1 ? 'equipe' : 'equipes'} fora da meta`
              : '',
            bold: true,
            fontSize: 5.8,
            color: '#be123c',
            alignment: 'right' as const,
            width: 'auto',
          },
        ],
        margin: [0, 0, 0, 3],
      },
      card.worstLabel
        ? {
            text: [
              { text: 'Critico: ', bold: true, color: '#9f1239' },
              { text: card.worstLabel, color: '#334155', bold: true },
            ],
            fontSize: 5.8,
            noWrap: true,
          }
        : { text: '100% das equipes na meta', bold: true, fontSize: 5.8, color: '#1d4ed8' },
    ],
    cardW,
    fill,
    border,
    6,
    accent,
    true,
  );
}

export interface OperationalPdfHeaderMeta {
  title: string;
  subtitle?: string;
  generatedAt: string;
  dateRangeLabel?: string;
}

/**
 * Monta o Resumo Executivo Operacional no PDF em paridade direta com a Web e HTML:
 * cabeçalho WorkLine integrado ao Painel Gerencial + indicadores macro + grid 3x3 de KPIs.
 */
export function buildOperationalSummaryPdfBlocks(
  report: GeneratedReport,
  visibleKpis: ReportKpiInsight[],
  headerMeta?: OperationalPdfHeaderMeta,
): any[] {
  const v = buildOperationalSummaryView(report, visibleKpis);
  if (!v) return [];

  const blocks: any[] = [];
  const hitAdh = v.scoreAdherencePct >= 50;

  if (headerMeta) {
    const typePill = buildPdfPillSvg('Relatorio Operacional', '#1d4ed8', '#dbeafe', '#93c5fd', 6.4, 7, 13);
    const metaParts = [
      `Gerado em ${headerMeta.generatedAt}`,
      headerMeta.dateRangeLabel ? `Periodo: ${headerMeta.dateRangeLabel}` : '',
      'Alysson Pinheiro — Analista de Dados',
    ].filter(Boolean).join('   ·   ');
    const heroBox = buildRoundedBox(
      [
        {
          columns: [
            { text: 'WorkLine', fontSize: 18, bold: true, color: '#0f172a', width: 'auto', margin: [0, 0, 8, 0] },
            { svg: typePill.svg, width: typePill.width, height: typePill.height, margin: [0, 4, 0, 0] },
            { text: `${headerMeta.title}${headerMeta.subtitle ? ' · ' + headerMeta.subtitle : ''}`, fontSize: 8.5, bold: true, color: '#334155', alignment: 'right' as const, width: '*', margin: [6, 5, 0, 0] },
          ],
          margin: [0, 0, 0, 4],
        },
        { text: metaParts, fontSize: 7, color: '#64748b' },
      ],
      535,
      '#f8fbff',
      '#bfdbfe',
      8,
      '#2563eb',
      true,
    );
    blocks.push({ ...heroBox, margin: [0, 0, 0, 10] });
  }

  blocks.push({
    columns: [
      { text: 'Painel Gerencial Operacional', bold: true, fontSize: 11, color: '#0f172a', width: '*' },
      {
        text: `${v.totalTeams} equipes  ·  ${v.periodDays} ${v.periodDays === 1 ? 'dia analisado' : 'dias analisados'}`,
        fontSize: 7.5,
        color: '#64748b',
        alignment: 'right' as const,
        width: 'auto',
        margin: [0, 2.5, 0, 0],
      },
    ],
    margin: [0, 0, 0, 7],
  });

  // Faixa de 4 indicadores macro em caixas arredondadas
  const metricW = 128;
  const metricCards = [
    buildRoundedBox([
      { text: 'EQUIPES NA META (>=85)', fontSize: 5.6, bold: true, color: '#64748b', margin: [0, 0, 0, 2] },
      {
        columns: [
          { text: `${v.scoreAdherencePct}%`, fontSize: 14, bold: true, color: hitAdh ? '#1e40af' : '#9f1239', width: 'auto' },
          { text: `${v.teamsOnScoreMeta}/${v.totalTeams}`, fontSize: 7.5, bold: true, color: '#475569', alignment: 'right' as const, width: '*', margin: [0, 5, 0, 0] },
        ],
        margin: [0, 0, 0, 3],
      },
      buildSplitBarCanvas(v.scoreAdherencePct, metricW - 14, 4),
    ], metricW, hitAdh ? '#f8fbff' : '#fff8f9', hitAdh ? '#bfdbfe' : '#fecdd3', 6, hitAdh ? '#2563eb' : '#c0122d', true),
    buildRoundedBox([
      { text: 'SCORE MEDIO DA BASE', fontSize: 5.6, bold: true, color: '#64748b', margin: [0, 0, 0, 2] },
      { text: `${v.avgScore.toFixed(1).replace('.', ',')} pts`, fontSize: 14, bold: true, color: v.avgScore >= 85 ? '#1e40af' : '#9f1239' },
      { text: 'Meta oficial: 85,0 pts', fontSize: 5.8, color: '#64748b', margin: [0, 2, 0, 0] },
    ], metricW, '#f8fafc', '#e2e8f0', 6, undefined, true),
    buildRoundedBox([
      { text: 'KPIS NA META', fontSize: 5.6, bold: true, color: '#64748b', margin: [0, 0, 0, 2] },
      { text: `${v.kpisHitCount}/${v.kpisTotalCount}`, fontSize: 14, bold: true, color: v.kpisHitCount >= v.kpisTotalCount / 2 ? '#1e40af' : '#9f1239' },
      { text: `${v.kpisTotalCount - v.kpisHitCount} em alerta`, fontSize: 5.8, color: '#64748b', margin: [0, 2, 0, 0] },
    ], metricW, '#f8fafc', '#e2e8f0', 6, undefined, true),
    buildRoundedBox([
      { text: 'EQUIPES CRITICAS', fontSize: 5.6, bold: true, color: '#64748b', margin: [0, 0, 0, 2] },
      { text: `${v.criticalTeamsCount}`, fontSize: 14, bold: true, color: v.criticalTeamsCount === 0 ? '#1e40af' : '#9f1239' },
      { text: '>= 3 KPIs fora da meta', fontSize: 5.8, color: '#64748b', margin: [0, 2, 0, 0] },
    ], metricW, '#f8fafc', '#e2e8f0', 6, undefined, true),
  ];

  blocks.push({ columns: metricCards, columnGap: 7.5, margin: [0, 0, 0, 9] });

  // Grid 3x3 de cartões por KPI (535pt = 3 * 173 + 2 * 8)
  const cardW = 173;
  for (let i = 0; i < v.kpiCards.length; i += 3) {
    const slice = v.kpiCards.slice(i, i + 3);
    const cols: any[] = slice.map((c) => buildKpiSummaryCard(c, cardW));
    while (cols.length < 3) cols.push({ text: '', width: cardW });
    blocks.push({ columns: cols, columnGap: 8, margin: [0, 0, 0, 7] });
  }

  // Rodapé com pílulas arredondadas de alertas e recorrentes
  const pillItems: any[] = [];
  for (const al of v.alerts) {
    const p = buildPdfPillSvg(
      al.text,
      al.kind === 'warn' ? '#92400e' : '#9f1239',
      al.kind === 'warn' ? '#fffbeb' : '#fff1f2',
      al.kind === 'warn' ? '#fde68a' : '#fecdd3',
      5.8,
      6,
      12,
    );
    pillItems.push({ svg: p.svg, width: p.width, height: p.height });
  }
  for (const iss of v.recurrentIssues) {
    const p = buildPdfPillSvg(iss, '#475569', '#f8fafc', '#cbd5e1', 5.8, 6, 12);
    pillItems.push({ svg: p.svg, width: p.width, height: p.height });
  }
  if (pillItems.length > 0) {
    blocks.push({ columns: pillItems, columnGap: 5, margin: [0, 3, 0, 0] });
  }

  blocks.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: 535, y2: 0, lineWidth: 0.6, lineColor: '#cbd5e1' }], margin: [0, 12, 0, 0], pageBreak: 'after' });
  return blocks;
}
