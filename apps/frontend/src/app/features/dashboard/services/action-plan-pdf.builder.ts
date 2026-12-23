// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { EventualTeamSummary, ReportActionPlan, TaskTimeTeamAnalysis, TeamKpiScorecard } from '../../../core/api/scanner-api.service';
import { buildRoundedBox } from './tmr-secundario-pdf.builder';
import { buildPdfPillSvg } from './pdf-visual.util';
import { getScorecardRowBg } from '../../../shared/utils/timeline-color.utils';

export interface PdfThemeColors {
  red: string;
  blue: string;
  green?: string;
  gray: string;
  dark: string;
  muted: string;
  bg: string;
}

function ownerBadgeStyle(owner: string | undefined): { color: string; bg: string; border: string } {
  if (!owner) return { color: '#c0122d', bg: '#fef2f2', border: '#fda4af' };
  if (owner.includes('Despacho')) return { color: '#1d4ed8', bg: '#eff6ff', border: '#93c5fd' };
  if (owner.includes('Engenharia') || owner.includes('Backoffice')) return { color: '#6d28d9', bg: '#f5f3ff', border: '#c4b5fd' };
  return { color: '#c2410c', bg: '#fff7ed', border: '#fdba74' };
}

/**
 * Monta o drill-down visual de composição da jornada (HD Total) do TaskTime no PDF.
 */
export function buildTaskTimeDrilldownPdfBlocks(
  analyses: TaskTimeTeamAnalysis[],
  fmt: (v: number | undefined | null, dec?: number) => string,
  c: PdfThemeColors,
): any[] {
  if (!analyses || analyses.length === 0) return [];
  const barWidth = 490;
  const blocks: any[] = [
    { text: 'Composicao da Jornada — Equipes Abaixo da Meta de TaskTime (50%)', bold: true, fontSize: 8.5, color: c.dark, margin: [0, 8, 0, 6] },
  ];

  for (const a of analyses) {
    const wProd = (Math.max(0, a.prodPct) / 100) * barWidth;
    const wTl = (Math.max(0, a.tlPct) / 100) * barWidth;
    const wImp = (Math.max(0, a.impPct) / 100) * barWidth;
    const wIdle = Math.max(0, barWidth - wProd - wTl - wImp);
    const deficitMin = Math.max(0, Math.round(a.hdAvgMin * 0.5 - a.trProdAvgMin));

    const canvas: any[] = [];
    let cursor = 0;
    if (wProd > 0.5) { canvas.push({ type: 'rect', x: cursor, y: 0, w: wProd, h: 10, color: '#2563eb' }); cursor += wProd; }
    if (wTl > 0.5) { canvas.push({ type: 'rect', x: cursor, y: 0, w: wTl, h: 10, color: '#eab308' }); cursor += wTl; }
    if (wImp > 0.5) { canvas.push({ type: 'rect', x: cursor, y: 0, w: wImp, h: 10, color: '#ea580c' }); cursor += wImp; }
    if (wIdle > 0.5) { canvas.push({ type: 'rect', x: cursor, y: 0, w: wIdle, h: 10, color: '#dc2626' }); }
    // Linha vertical marcando a meta de 50%
    canvas.push({ type: 'line', x1: barWidth * 0.5, y1: -2, x2: barWidth * 0.5, y2: 12, lineWidth: 1.2, lineColor: '#1e1a17' });

    const topCausesText = a.topImpCauses?.length
      ? ` · Principais IMP: ${a.topImpCauses.map((x) => `${x.causa} (${x.count}x)`).join(', ')}`
      : '';

    blocks.push({
      ...buildRoundedBox([
        {
          text: [
            { text: a.team, bold: true, fontSize: 8.5, color: c.dark },
            { text: `   TaskTime ${fmt(a.taskTimePct, 1)}% (-${fmt(a.gap, 1)} pp)`, bold: true, fontSize: 7.5, color: c.red },
            { text: `   •   ${a.workedDays} ${a.workedDays === 1 ? 'dia trabalhado' : 'dias trabalhados'}`, bold: true, fontSize: 7.2, color: c.blue },
            { text: `   •   HD méd: ${a.hdAvgMin} min/dia   •   OS: ${a.prodOrders} prod / ${a.impOrders} IMP`, fontSize: 7, color: c.gray },
          ],
          margin: [0, 0, 0, 4],
        },
        { canvas, margin: [0, 0, 0, 4] },
        {
          text: [
            { text: `Reparo Prod.: ${a.trProdAvgMin} min (${fmt(a.prodPct, 1)}%)`, bold: true, color: '#1d4ed8' },
            { text: '   |   ', color: c.muted },
            { text: `Desloc.: ${a.tlAvgMin} min (${fmt(a.tlPct, 1)}%)`, bold: true, color: '#a16207' },
            { text: '   |   ', color: c.muted },
            { text: `IMP: ${a.trImpAvgMin} min (${fmt(a.impPct, 1)}%)`, bold: true, color: '#c2410c' },
            { text: '   |   ', color: c.muted },
            { text: `Ociosidade: ${a.idleAvgMin} min (${fmt(a.idlePct, 1)}%)`, bold: true, color: c.red },
          ],
          fontSize: 6.8,
          margin: [0, 0, 0, 2],
        },
        ...(a.idleBreakdown && a.idleBreakdown.length > 0 ? [{
          text: [
            { text: `Causas da Ociosidade (${a.idleAvgMin} min/dia = 100%): `, bold: true, color: c.red },
            { text: a.idleBreakdown.map((ib) => `${ib.label}: ${fmt(ib.pctOfIdle, 1)}% (${ib.minPerDay} min/dia)`).join('  ·  '), color: c.dark },
          ],
          fontSize: 6.7,
          margin: [0, 0, 0, 2],
        }] : []),
        {
          text: `Faltam +${deficitMin} min/dia em reparo produtivo para atingir 50% de TaskTime${topCausesText}.`,
          fontSize: 6.8,
          color: c.gray,
          italics: true,
        },
      ], 535, '#ffffff', '#fecdd3', 7, '#dc2626', true),
      margin: [0, 0, 0, 8],
    });
  }
  return blocks;
}

/**
 * Monta a tabela de Scorecard Operacional no PDF (incluindo TaskTime, pontos por KPI e Score ponderado oficial).
 */
export function buildOperationalScorecardPdfTable(
  scorecard: TeamKpiScorecard[],
  fmt: (v: number | undefined | null, dec?: number) => string,
  _th: (text: string) => any,
  _td: (text: string, opts?: any) => any,
  c: PdfThemeColors,
): any {
  const hdr = (title: string, sub?: string) => ({
    stack: [
      { text: title, bold: true, fontSize: 6.1, color: c.dark, alignment: 'center' as const, noWrap: true },
      ...(sub ? [{ text: sub, fontSize: 5.0, color: c.muted, alignment: 'center' as const, noWrap: true }] : []),
    ],
    fillColor: c.bg,
    margin: [0, 2, 0, 2],
  });

  const kpiCell = (val: string, status?: 'above' | 'below', pts?: number) => {
    const color = status === 'above' ? c.blue : status === 'below' ? c.red : c.dark;
    if (pts === undefined) {
      return { text: val, color, bold: true, fontSize: 6.5, alignment: 'center' as const, noWrap: true, margin: [0, 3, 0, 3] };
    }
    return {
      stack: [
        { text: val, color, bold: true, fontSize: 6.5, alignment: 'center' as const, noWrap: true },
        { text: `${fmt(pts, 1)}p`, color: c.muted, fontSize: 5.1, alignment: 'center' as const, noWrap: true },
      ],
      margin: [0, 1.5, 0, 1.5],
    };
  };

  // Calcula largura justa e dinâmica de cada uma das 13 colunas pelo maior conteúdo/label real
  const colTextSamples: string[][] = [
    ['Equipe', ...scorecard.map((r) => r.team)],
    ['#', ...scorecard.map((r) => (r.classificacao ? `${r.classificacao}º` : '–'))],
    ['Score', '100p', ...scorecard.map((r) => fmt(r.score, 1))],
    ['Dias', ...scorecard.map((r) => `${r.diasTrabalhados ?? '–'}`)],
    ['OS/Dia', '4,4·15p', ...scorecard.map((r) => fmt(r.kpis.osDia, 1))],
    ['Eficiência', '100%·10p', ...scorecard.map((r) => (r.kpis.eficiencia != null ? `${fmt(r.kpis.eficiencia, 0)}%` : '–'))],
    ['Utilização', '85%·10p', ...scorecard.map((r) => (r.kpis.utilizacao != null ? `${fmt(r.kpis.utilizacao, 0)}%` : '–'))],
    ['TaskTime', '50%·15p', ...scorecard.map((r) => (r.kpis.taskTime != null ? `${fmt(r.kpis.taskTime, 1)}%` : '–'))],
    ['TMR Secund.', '50m·15p', ...scorecard.map((r) => fmt(r.kpis.tmrSecundario, 1))],
    ['TME IMP', '20m·10p', ...scorecard.map((r) => fmt(r.kpis.tmeImp, 0))],
    ['1º Login', '8m·10p', ...scorecard.map((r) => fmt(r.kpis.primeiroLogin, 0))],
    ['1º Desloc.', '25m·10p', ...scorecard.map((r) => fmt(r.kpis.primeiroDesloc, 0))],
    ['Ret. Base', '40m·5p', ...scorecard.map((r) => fmt(r.kpis.retornoBase, 0))],
  ];

  const minWidths = colTextSamples.map((samples, idx) => {
    const maxLen = samples.reduce((mx, s) => Math.max(mx, String(s ?? '').length), 1);
    const charW = idx === 0 ? 4.1 : 3.45;
    return Math.max(idx === 1 ? 14 : 18, Math.ceil(maxLen * charW) + (idx === 0 ? 5 : 3));
  });

  const padX = 0.8;
  const usablePdfWidth = 521 - colTextSamples.length * (padX * 2); // Largura interna do wrapper arredondado (535pt)
  const rawSum = minWidths.reduce((s, w) => s + w, 0);
  const widths = minWidths.map((w, idx) => {
    if (rawSum <= 0) return 'auto';
    if (rawSum > usablePdfWidth) {
      return Math.max(14, Math.floor((w / rawSum) * usablePdfWidth));
    }
    // Mantém Equipe/# /Dias bem justos e distribui o espaço livre principalmente nas colunas de KPI/Score
    const extra = usablePdfWidth - rawSum;
    const isFixedTight = idx === 0 || idx === 1 || idx === 3;
    const flexCount = colTextSamples.length - 3;
    return isFixedTight ? w : Math.floor((w + extra / flexCount) * 10) / 10;
  });

  const scorecardTable = {
    table: {
      headerRows: 1,
      widths,
      body: [
        [
          { text: 'Equipe', bold: true, fontSize: 6.3, color: c.dark, fillColor: c.bg, alignment: 'left' as const, margin: [2, 4, 0, 2] },
          hdr('#'),
          hdr('Score', '100p'),
          hdr('Dias'),
          hdr('OS/Dia', '4,4·15p'),
          hdr('Eficiência', '100%·10p'),
          hdr('Utilização', '85%·10p'),
          hdr('TaskTime', '50%·15p'),
          hdr('TMR Secund.', '50m·15p'),
          hdr('TME IMP', '20m·10p'),
          hdr('1º Login', '8m·10p'),
          hdr('1º Desloc.', '25m·10p'),
          hdr('Ret. Base', '40m·5p'),
        ],
        ...scorecard.map((row) => {
          const rowBg = getScorecardRowBg(row.score);
          const withBg = (cell: any) => ({ ...cell, fillColor: rowBg });
          return [
            {
              text: row.team,
              bold: true,
              fontSize: 6.5,
              color: c.dark,
              alignment: 'left' as const,
              noWrap: true,
              fillColor: rowBg,
              margin: [2, 3, 1, 3],
            },
            { text: row.classificacao ? `${row.classificacao}º` : '–', color: c.gray, bold: true, fontSize: 6.4, alignment: 'center' as const, noWrap: true, fillColor: rowBg, margin: [0, 3, 0, 3] },
            {
              text: fmt(row.score, 1),
              bold: true,
              fontSize: 6.8,
              alignment: 'center' as const,
              noWrap: true,
              color: row.score >= 85 ? c.blue : row.score >= 65 ? '#d97706' : c.red,
              fillColor: rowBg,
              margin: [0, 3, 0, 3],
            },
            { text: `${row.diasTrabalhados ?? '–'}`, color: c.gray, fontSize: 6.4, alignment: 'center' as const, noWrap: true, fillColor: rowBg, margin: [0, 3, 0, 3] },
            withBg(kpiCell(fmt(row.kpis.osDia, 1), row.kpiStatus.osDia, row.kpiPoints?.osDia)),
            withBg(kpiCell(row.kpis.eficiencia != null ? `${fmt(row.kpis.eficiencia, 0)}%` : '–', row.kpiStatus.eficiencia, row.kpiPoints?.eficiencia)),
            withBg(kpiCell(row.kpis.utilizacao != null ? `${fmt(row.kpis.utilizacao, 0)}%` : '–', row.kpiStatus.utilizacao, row.kpiPoints?.utilizacao)),
            withBg(kpiCell(row.kpis.taskTime != null ? `${fmt(row.kpis.taskTime, 1)}%` : '–', row.kpiStatus.taskTime, row.kpiPoints?.taskTime)),
            withBg(kpiCell(fmt(row.kpis.tmrSecundario, 1), row.kpiStatus.tmrSecundario, row.kpiPoints?.tmrSecundario)),
            withBg(kpiCell(fmt(row.kpis.tmeImp, 0), row.kpiStatus.tmeImp, row.kpiPoints?.tmeImp)),
            withBg(kpiCell(fmt(row.kpis.primeiroLogin, 0), row.kpiStatus.primeiroLogin, row.kpiPoints?.primeiroLogin)),
            withBg(kpiCell(fmt(row.kpis.primeiroDesloc, 0), row.kpiStatus.primeiroDesloc, row.kpiPoints?.primeiroDesloc)),
            withBg(kpiCell(fmt(row.kpis.retornoBase, 0), row.kpiStatus.retornoBase, row.kpiPoints?.retornoBase)),
          ];
        }),
      ],
    },
    layout: {
      hLineWidth: (i: number) => (i === 1 ? 0.9 : 0.4),
      vLineWidth: () => 0,
      hLineColor: (i: number) => (i === 1 ? '#cbd5e1' : '#e2e8f0'),
      paddingLeft: () => padX,
      paddingRight: () => padX,
      paddingTop: () => 1,
      paddingBottom: () => 1,
    },
  };
  return buildRoundedBox([scorecardTable], 535, '#ffffff', '#cbd5e1', 8, undefined, false);
}

/**
 * Monta o bloco discreto de equipes com atuação eventual (< 30% dos dias) fora do Ranking Oficial no PDF.
 */
export function buildEventualTeamsPdfBlock(
  eventualTeams: EventualTeamSummary[] | undefined,
  meta: { minPct: number; minDaysRequired: number; periodDays: number } | undefined,
  c: PdfThemeColors,
): any | null {
  if (!eventualTeams || eventualTeams.length === 0) return null;
  const ruleText = meta
    ? `Corte de elegibilidade: mínimo ${meta.minDaysRequired} de ${meta.periodDays} dias (${meta.minPct}%). `
    : '';
  return {
    stack: [
      {
        text: [
          { text: `Equipes com Atuação Eventual (${eventualTeams.length}) — fora do Ranking Oficial e Médias: `, bold: true, color: c.gray },
          { text: ruleText, italics: true, color: c.muted },
        ],
        fontSize: 7,
        margin: [0, 6, 0, 2],
      },
      {
        text: eventualTeams.map((t) => `${t.team} (${t.diasTrabalhados}d · ${t.totalOrders} OS)`).join('   ·   '),
        fontSize: 6.8,
        color: c.gray,
      },
    ],
    margin: [0, 4, 0, 6],
  };
}

function buildRoundedCardWrapper(innerStack: any[], cardWidth: number, fillColor: string, borderColor: string): any {
  const r = 7;
  const w = cardWidth;
  const bw = 0.45;
  const h = bw / 2;
  const topSvg = `<svg width="${w}" height="${r}" viewBox="0 0 ${w} ${r}"><path d="M${h},${r} Q${h},${h} ${r},${h} L${w - r},${h} Q${w - h},${h} ${w - h},${r} Z" fill="${fillColor}"/><path d="M${h},${r} Q${h},${h} ${r},${h} L${w - r},${h} Q${w - h},${h} ${w - h},${r}" fill="none" stroke="${borderColor}" stroke-width="${bw}"/></svg>`;
  const botSvg = `<svg width="${w}" height="${r}" viewBox="0 0 ${w} ${r}"><path d="M${h},0 Q${h},${r - h} ${r},${r - h} L${w - r},${r - h} Q${w - h},${r - h} ${w - h},0 Z" fill="${fillColor}"/><path d="M${h},0 Q${h},${r - h} ${r},${r - h} L${w - r},${r - h} Q${w - h},${r - h} ${w - h},0" fill="none" stroke="${borderColor}" stroke-width="${bw}"/></svg>`;

  return {
    stack: [
      { svg: topSvg, width: w, height: r, margin: [0, 0, 0, -0.5] },
      {
        table: {
          widths: [w - bw * 2],
          body: [[{ stack: innerStack, fillColor, margin: [7, 2, 7, 2] }]],
        },
        layout: {
          hLineWidth: () => 0,
          vLineWidth: () => bw,
          vLineColor: () => borderColor,
          paddingTop: () => 0,
          paddingBottom: () => 0,
          paddingLeft: () => 0,
          paddingRight: () => 0,
        },
      },
      { svg: botSvg, width: w, height: r, margin: [0, -0.5, 0, 0] },
    ],
    unbreakable: true,
  };
}

function buildSingleActionPlanCard(
  plan: ReportActionPlan,
  fmt: (v: number | undefined | null, dec?: number) => string,
  c: PdfThemeColors,
  cardWidth: number,
): any {
  const innerWidth = cardWidth - 16;
  const headerCols: any[] = [{ text: plan.team, bold: true, fontSize: 8.8, color: c.red, width: 'auto', margin: [0, 1, 2, 0] }];
  if (plan.rankPosition) {
    const rankPill = buildPdfPillSvg(`#${plan.rankPosition}${plan.totalTeams ? '/' + plan.totalTeams : ''}`, '#334155', '#f1f5f9', '#cbd5e1', 5.6, 4.5, 10.5);
    headerCols.push({ svg: rankPill.svg, width: rankPill.width, height: rankPill.height });
  }
  if (plan.currentScore != null) {
    const scPill = buildPdfPillSvg(`${fmt(plan.currentScore, 1)}/${fmt(plan.targetScore ?? 100, 0)} pts`, '#1d4ed8', '#eff6ff', '#93c5fd', 5.6, 4.5, 10.5);
    headerCols.push({ svg: scPill.svg, width: scPill.width, height: scPill.height });
  }
  headerCols.push({ text: '', width: '*' });
  if (plan.potentialGainPts && plan.potentialGainPts > 0) {
    const gainPill = buildPdfPillSvg(`+${fmt(plan.potentialGainPts, 1)} pts`, '#1e40af', '#dbeafe', '#93c5fd', 5.6, 4.5, 10.5);
    headerCols.push({ svg: gainPill.svg, width: gainPill.width, height: gainPill.height });
  }

  const headerRow: any = {
    columns: headerCols,
    columnGap: 3,
    margin: [0, 0, 0, 3],
  };

  const cardStack: any[] = [headerRow];

  if (plan.primaryBottleneck || plan.trendLabel) {
    const focusRuns: any[] = [];
    if (plan.primaryBottleneck) {
      focusRuns.push({ text: 'Foco: ', bold: true, fontSize: 6.5, color: c.gray });
      focusRuns.push({ text: plan.primaryBottleneck, bold: true, fontSize: 6.5, color: c.dark });
    }
    if (plan.trendLabel) {
      const cleanTrend = plan.trendLabel.replace(/^[📈📉]\s*/, '');
      const isUp = plan.trendStatus === 'improving';
      focusRuns.push({ text: '  ', fontSize: 6 });
      focusRuns.push({
        text: ` ${isUp ? '(+) ' : '(-) '}${cleanTrend} `,
        bold: true,
        fontSize: 6,
        color: isUp ? '#1e40af' : '#b91c1c',
        background: isUp ? '#dbeafe' : '#fef2f2',
      });
    }
    cardStack.push({ text: focusRuns, margin: [0, 0, 0, 4] });
  }

  const intelLines: any[] = [];
  if (plan.quickWinSummary) {
    intelLines.push({ text: [{ text: 'Atalho: ', bold: true, color: '#1d4ed8' }, { text: plan.quickWinSummary, color: '#334155' }], fontSize: 6.2, margin: [0, 0, 0, 1] });
  }
  if (plan.peerBenchmark) {
    intelLines.push({ text: [{ text: 'Base: ', bold: true, color: '#1d4ed8' }, { text: plan.peerBenchmark, color: '#334155' }], fontSize: 6.2, margin: [0, 0, 0, 1] });
  }
  if (plan.weekdayPattern) {
    intelLines.push({ text: [{ text: 'Padrao: ', bold: true, color: '#c2410c' }, { text: plan.weekdayPattern, color: '#334155' }], fontSize: 6.2 });
  }
  if (intelLines.length > 0) {
    cardStack.push({
      table: { widths: ['*'], body: [[{ stack: intelLines, fillColor: '#f8fafc', margin: [5, 3, 5, 3] }]] },
      layout: { hLineWidth: () => 0.4, vLineWidth: () => 0.4, hLineColor: () => '#e2e8f0', vLineColor: () => '#e2e8f0' },
      margin: [0, 0, 0, 4],
    });
  }

  cardStack.push({
    canvas: [{ type: 'line', x1: 0, y1: 0, x2: innerWidth, y2: 0, lineWidth: 0.5, lineColor: '#f3d0d6' }],
    margin: [0, 0, 0, 4],
  });

  if (plan.items && plan.items.length > 0) {
    plan.items.forEach((item, idx) => {
      const isCrit = item.severity === 'critico';
      const leftBorderColor = isCrit ? '#c0122d' : '#d97706';
      const itemFill = isCrit ? '#fff5f6' : '#ffffff';
      const ownerStyle = ownerBadgeStyle(item.owner);

      const prioPill = buildPdfPillSvg(`${item.priority}º`, '#b91c3a', '#fee2e2', '#fda4af', 5.5, 4, 10);
      const ownerPill = buildPdfPillSvg(item.owner, ownerStyle.color, ownerStyle.bg, ownerStyle.border, 5.4, 4.5, 10);
      const topCols: any[] = [
        { svg: prioPill.svg, width: prioPill.width, height: prioPill.height },
        { text: item.title, bold: true, fontSize: 6.7, color: c.dark, width: '*', margin: [1, 1, 1, 0] },
      ];
      const subCols: any[] = [
        { svg: ownerPill.svg, width: ownerPill.width, height: ownerPill.height },
        ...(item.pointsLost > 0 ? [{ text: `-${fmt(item.pointsLost, 1)} pt`, bold: true, fontSize: 5.9, color: '#b91c3a', width: 'auto', margin: [2, 1.5, 0, 0] }] : []),
      ];

      const actionBox: any = {
        table: {
          widths: ['*'],
          body: [[{
            text: [{ text: '-> Acao: ', bold: true, color: '#0f172a' }, { text: item.action, color: '#1e293b' }],
            fontSize: 6.1,
            fillColor: '#f1f5f9',
            margin: [4, 2.5, 4, 2.5],
          }]],
        },
        layout: 'noBorders',
        margin: [0, 2, 0, 0],
      };

      cardStack.push({
        ...buildRoundedBox([
          { columns: topCols, columnGap: 3, margin: [0, 0, 0, 2] },
          { columns: subCols, columnGap: 3, margin: [0, 0, 0, 2] },
          {
            text: [{ text: 'Diag.: ', bold: true, color: c.dark }, { text: item.diagnosis, color: '#334155' }],
            fontSize: 6.1,
            lineHeight: 1.2,
          },
          actionBox,
        ], innerWidth, itemFill, '#e2d9d5', 5, leftBorderColor, false),
        margin: [0, idx === 0 ? 0 : 4, 0, 0],
      });
    });
  } else {
    plan.issues.forEach((iss) => cardStack.push({ text: `! ${iss}`, fontSize: 6.5, color: c.red, margin: [0, 0, 0, 1.5] }));
    plan.recommendations.forEach((rec) => cardStack.push({ text: `> ${rec}`, fontSize: 6.3, color: c.dark, margin: [3, 0, 0, 1.5] }));
  }

  return buildRoundedCardWrapper(cardStack, cardWidth, '#fffcfc', '#f3c6ce');
}

/**
 * Monta os cards inteligentes de Plano de Ação por Equipe no PDF em grid 2 colunas com cantos arredondados.
 */
export function buildActionPlansPdfBlocks(
  plans: ReportActionPlan[],
  fmt: (v: number | undefined | null, dec?: number) => string,
  c: PdfThemeColors,
): any[] {
  const blocks: any[] = [];
  const colWidth = 263; // A4 útil (535pt) = 263 + 9 (gap) + 263

  for (let i = 0; i < plans.length; i += 2) {
    const leftCard = buildSingleActionPlanCard(plans[i], fmt, c, colWidth);
    const rightCard = plans[i + 1]
      ? buildSingleActionPlanCard(plans[i + 1], fmt, c, colWidth)
      : { text: '', width: colWidth };

    blocks.push({
      columns: [
        { ...leftCard, width: colWidth },
        { ...rightCard, width: colWidth },
      ],
      columnGap: 9,
      margin: [0, 0, 0, 8],
    });
  }

  return blocks;
}
