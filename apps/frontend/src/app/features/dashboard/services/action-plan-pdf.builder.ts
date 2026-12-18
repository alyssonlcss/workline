// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { EventualTeamSummary, ReportActionPlan, TaskTimeTeamAnalysis, TeamKpiScorecard } from '../../../core/api/scanner-api.service';

export interface PdfThemeColors {
  red: string;
  blue: string;
  green?: string;
  gray: string;
  dark: string;
  muted: string;
  bg: string;
}

function ownerBadgeColor(owner: string | undefined): string {
  if (!owner) return '#c0122d';
  if (owner.includes('Despacho')) return '#1d4ed8';
  if (owner.includes('Engenharia') || owner.includes('Backoffice')) return '#6d28d9';
  return '#c2410c';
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
    if (wProd > 0.5) { canvas.push({ type: 'rect', x: cursor, y: 0, w: wProd, h: 10, color: '#16a34a' }); cursor += wProd; }
    if (wTl > 0.5) { canvas.push({ type: 'rect', x: cursor, y: 0, w: wTl, h: 10, color: '#2563eb' }); cursor += wTl; }
    if (wImp > 0.5) { canvas.push({ type: 'rect', x: cursor, y: 0, w: wImp, h: 10, color: '#ea580c' }); cursor += wImp; }
    if (wIdle > 0.5) { canvas.push({ type: 'rect', x: cursor, y: 0, w: wIdle, h: 10, color: '#dc2626' }); }
    // Linha vertical marcando a meta de 50%
    canvas.push({ type: 'line', x1: barWidth * 0.5, y1: -2, x2: barWidth * 0.5, y2: 12, lineWidth: 1.2, lineColor: '#1e1a17' });

    const topCausesText = a.topImpCauses?.length
      ? ` · Principais IMP: ${a.topImpCauses.map((x) => `${x.causa} (${x.count}x)`).join(', ')}`
      : '';

    blocks.push({
      stack: [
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
            { text: `Reparo Prod.: ${a.trProdAvgMin} min (${fmt(a.prodPct, 1)}%)`, bold: true, color: '#15803d' },
            { text: '   |   ', color: c.muted },
            { text: `Desloc.: ${a.tlAvgMin} min (${fmt(a.tlPct, 1)}%)`, bold: true, color: '#1d4ed8' },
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
      ],
      margin: [0, 0, 0, 8],
      unbreakable: true,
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
  th: (text: string) => any,
  td: (text: string, opts?: any) => any,
  c: PdfThemeColors,
): any {
  const kpiCell = (val: string, status?: 'above' | 'below', pts?: number) => {
    const color = status === 'above' ? c.blue : status === 'below' ? c.red : c.dark;
    if (pts === undefined) return td(val, { color, bold: true });
    return {
      stack: [
        { text: val, color, bold: true, fontSize: 7.2, alignment: 'center' as const },
        { text: `${fmt(pts, 1)} pt`, color: c.muted, fontSize: 5.5, alignment: 'center' as const },
      ],
      margin: [1, 2, 1, 2],
    };
  };

  return {
    table: {
      headerRows: 1,
      widths: ['*', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto'],
      body: [
        [
          th('Equipe'),
          th('Rank'),
          th('Dias'),
          th('OS/Dia\n4,4 · 15pt'),
          th('Efic.\n100% · 10pt'),
          th('Util.\n85% · 10pt'),
          th('TaskT.\n50% · 15pt'),
          th('TMR Sec.\n50 · 15pt'),
          th('TME\n20 · 10pt'),
          th('Login\n8 · 10pt'),
          th('Desloc\n25 · 10pt'),
          th('Ret.\n40 · 5pt'),
          th('Score\n(100pt)'),
        ],
        ...scorecard.map((row) => [
          td(row.team, {
            bold: true,
            alignment: 'left' as const,
            fillColor: row.kpisBelowMeta >= 4 ? '#fff1f2' : row.kpisBelowMeta === 3 ? '#fffbeb' : null,
          }),
          td(row.classificacao ? `${row.classificacao}º` : '–', { color: c.gray, bold: true }),
          td(`${row.diasTrabalhados ?? '–'}`, { color: c.gray }),
          kpiCell(fmt(row.kpis.osDia, 1), row.kpiStatus.osDia, row.kpiPoints?.osDia),
          kpiCell(row.kpis.eficiencia != null ? `${fmt(row.kpis.eficiencia, 0)}%` : '–', row.kpiStatus.eficiencia, row.kpiPoints?.eficiencia),
          kpiCell(row.kpis.utilizacao != null ? `${fmt(row.kpis.utilizacao, 0)}%` : '–', row.kpiStatus.utilizacao, row.kpiPoints?.utilizacao),
          kpiCell(row.kpis.taskTime != null ? `${fmt(row.kpis.taskTime, 1)}%` : '–', row.kpiStatus.taskTime, row.kpiPoints?.taskTime),
          kpiCell(fmt(row.kpis.tmrSecundario, 1), row.kpiStatus.tmrSecundario, row.kpiPoints?.tmrSecundario),
          kpiCell(fmt(row.kpis.tmeImp, 0), row.kpiStatus.tmeImp, row.kpiPoints?.tmeImp),
          kpiCell(fmt(row.kpis.primeiroLogin, 0), row.kpiStatus.primeiroLogin, row.kpiPoints?.primeiroLogin),
          kpiCell(fmt(row.kpis.primeiroDesloc, 0), row.kpiStatus.primeiroDesloc, row.kpiPoints?.primeiroDesloc),
          kpiCell(fmt(row.kpis.retornoBase, 0), row.kpiStatus.retornoBase, row.kpiPoints?.retornoBase),
          td(`${fmt(row.score, 1)}`, {
            bold: true,
            color: row.score >= 85 ? c.blue : row.score >= 65 ? '#d97706' : c.red,
          }),
        ]),
      ],
    },
    layout: 'lightHorizontalLines',
  };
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

/**
 * Monta os cards inteligentes de Plano de Ação por Equipe no PDF (espelhando 100% a Web).
 */
export function buildActionPlansPdfBlocks(
  plans: ReportActionPlan[],
  fmt: (v: number | undefined | null, dec?: number) => string,
  c: PdfThemeColors,
): any[] {
  const blocks: any[] = [];

  for (const plan of plans) {
    const headerBadges: any[] = [{ text: plan.team, bold: true, fontSize: 9.5, color: c.red }];
    if (plan.rankPosition) {
      headerBadges.push({ text: `   #${plan.rankPosition}${plan.totalTeams ? '/' + plan.totalTeams : ''}`, bold: true, fontSize: 7.5, color: c.gray });
    }
    if (plan.currentScore != null) {
      headerBadges.push({ text: `   •   Score: ${fmt(plan.currentScore, 1)} / ${fmt(plan.targetScore ?? 100, 0)} pts`, bold: true, fontSize: 7.5, color: c.dark });
    }
    if (plan.potentialGainPts && plan.potentialGainPts > 0) {
      headerBadges.push({ text: `   (+${fmt(plan.potentialGainPts, 1)} pts até a meta)`, bold: true, fontSize: 7.5, color: '#15803d' });
    }

    const cardStack: any[] = [{ text: headerBadges, margin: [0, 0, 0, 2] }];

    if (plan.primaryBottleneck) {
      cardStack.push({
        text: [
          { text: 'Foco Principal: ', bold: true, fontSize: 7, color: c.gray },
          { text: plan.primaryBottleneck, bold: true, fontSize: 7, color: c.dark },
          ...(plan.trendLabel ? [{ text: `   •   ${plan.trendLabel.replace(/^[📈📉]\s*/, '')}`, bold: true, fontSize: 6.8, color: plan.trendStatus === 'improving' ? '#15803d' : c.red }] : []),
        ],
        margin: [0, 0, 0, 3],
      });
    }
    if (plan.quickWinSummary) {
      cardStack.push({
        text: [{ text: 'Atalho 100 pts: ', bold: true, color: '#15803d' }, { text: plan.quickWinSummary, color: c.dark }],
        fontSize: 6.7,
        margin: [0, 0, 0, 1.5],
      });
    }
    if (plan.peerBenchmark) {
      cardStack.push({
        text: [{ text: 'Referencia da Base: ', bold: true, color: c.blue }, { text: plan.peerBenchmark, color: c.dark }],
        fontSize: 6.7,
        margin: [0, 0, 0, 1.5],
      });
    }
    if (plan.weekdayPattern) {
      cardStack.push({
        text: [{ text: 'Padrao Semanal: ', bold: true, color: '#c2410c' }, { text: plan.weekdayPattern, color: c.dark }],
        fontSize: 6.7,
        margin: [0, 0, 0, 4],
      });
    }

    if (plan.items && plan.items.length > 0) {
      plan.items.forEach((item, idx) => {
        const ownerColor = ownerBadgeColor(item.owner);
        const metaLine: any[] = [
          { text: `${item.priority}. ${item.title}`, bold: true, fontSize: 7.8, color: c.dark },
          { text: `   [${item.owner}]`, bold: true, fontSize: 6.8, color: ownerColor },
        ];
        if (item.recurrence) {
          metaLine.push({ text: `   • ${item.recurrence}`, fontSize: 6.6, color: c.gray });
        }
        if (item.pointsLost > 0) {
          metaLine.push({ text: `   • -${fmt(item.pointsLost, 1)} pts (${item.impactKpis.join(', ')})`, bold: true, fontSize: 6.6, color: c.red });
        }

        cardStack.push({
          stack: [
            { text: metaLine, margin: [0, idx === 0 ? 0 : 4, 0, 1.5] },
            {
              text: [
                { text: 'Diagnóstico: ', bold: true, color: c.red },
                { text: item.diagnosis, color: c.dark },
              ],
              fontSize: 7,
              margin: [6, 0, 0, 1.5],
            },
            {
              text: [
                { text: 'Ação / Meta: ', bold: true, color: ownerColor },
                { text: item.action, color: c.dark },
              ],
              fontSize: 7,
              margin: [6, 0, 0, 2],
            },
          ],
        });
      });
    } else {
      plan.issues.forEach((iss) => cardStack.push({ text: `! ${iss}`, fontSize: 7.3, color: c.red, margin: [0, 0, 0, 2] }));
      plan.recommendations.forEach((rec) => cardStack.push({ text: `> ${rec}`, fontSize: 7, color: c.dark, margin: [4, 0, 0, 2] }));
    }

    blocks.push({
      table: {
        widths: ['*'],
        body: [[{ stack: cardStack, fillColor: '#fff8f8', margin: [8, 6, 8, 6] }]],
      },
      layout: {
        hLineWidth: () => 0.6,
        vLineWidth: () => 0.6,
        hLineColor: () => '#fecdd3',
        vLineColor: () => '#fecdd3',
      },
      margin: [0, 0, 0, 8],
      unbreakable: true,
    });
  }

  return blocks;
}
