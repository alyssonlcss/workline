// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { ReportActionPlan, TeamKpiScorecard } from '../../../core/api/scanner-api.service';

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
 * Monta a tabela de Scorecard Operacional no PDF (incluindo TaskTime e Score ponderado oficial).
 */
export function buildOperationalScorecardPdfTable(
  scorecard: TeamKpiScorecard[],
  fmt: (v: number | undefined | null, dec?: number) => string,
  th: (text: string) => any,
  td: (text: string, opts?: any) => any,
  c: PdfThemeColors,
): any {
  const kpiCell = (val: string, status?: 'above' | 'below') =>
    td(val, { color: status === 'above' ? c.blue : status === 'below' ? c.red : c.dark, bold: true });

  return {
    table: {
      headerRows: 1,
      widths: ['*', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto'],
      body: [
        [
          th('Equipe'),
          th('Rank'),
          th('Dias'),
          th('OS/Dia\n4,4'),
          th('Efic.\n100%'),
          th('Util.\n85%'),
          th('TaskT.\n50%'),
          th('TME\n20'),
          th('Login\n8'),
          th('Desloc\n25'),
          th('Ret.\n40'),
          th('Score\n(pts)'),
        ],
        ...scorecard.map((row) => [
          td(row.team, {
            bold: true,
            alignment: 'left' as const,
            fillColor: row.kpisBelowMeta >= 4 ? '#fff1f2' : row.kpisBelowMeta === 3 ? '#fffbeb' : null,
          }),
          td(row.classificacao ? `${row.classificacao}º` : '–', { color: c.gray, bold: true }),
          td(`${row.diasTrabalhados ?? '–'}`, { color: c.gray }),
          kpiCell(fmt(row.kpis.osDia, 1), row.kpiStatus.osDia),
          kpiCell(row.kpis.eficiencia != null ? `${fmt(row.kpis.eficiencia, 0)}%` : '–', row.kpiStatus.eficiencia),
          kpiCell(row.kpis.utilizacao != null ? `${fmt(row.kpis.utilizacao, 0)}%` : '–', row.kpiStatus.utilizacao),
          kpiCell(row.kpis.taskTime != null ? `${fmt(row.kpis.taskTime, 1)}%` : '–', row.kpiStatus.taskTime),
          kpiCell(fmt(row.kpis.tmeImp, 0), row.kpiStatus.tmeImp),
          kpiCell(fmt(row.kpis.primeiroLogin, 0), row.kpiStatus.primeiroLogin),
          kpiCell(fmt(row.kpis.primeiroDesloc, 0), row.kpiStatus.primeiroDesloc),
          kpiCell(fmt(row.kpis.retornoBase, 0), row.kpiStatus.retornoBase),
          td(`${fmt(row.score, 1)}`, {
            bold: true,
            color: row.score >= 75 ? c.blue : row.score >= 55 ? '#d97706' : c.red,
          }),
        ]),
      ],
    },
    layout: 'lightHorizontalLines',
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
      headerBadges.push({ text: `   •   Score: ${fmt(plan.currentScore, 1)} / ${fmt(plan.targetScore ?? 85, 0)} pts`, bold: true, fontSize: 7.5, color: c.dark });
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
        ],
        margin: [0, 0, 0, 5],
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
