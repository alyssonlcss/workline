// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { EnrichedIncidence, TmrSecundarioFlag, TmrSecundarioOrderEvidence, TmrSecundarioTeamAnalysis } from '../../../core/api/scanner-api.service';
import type { PdfThemeColors } from './action-plan-pdf.builder';
import { IncidencePdfFormatter } from '../utils/incidence-pdf-formatter.util';

function flagBadgeStyle(flag: TmrSecundarioFlag, o: TmrSecundarioOrderEvidence): { label: string; color: string; bg: string } {
  switch (flag) {
    case 'improdutiva_bt':
      return { label: 'IMP', color: '#c2410c', bg: '#fff7ed' };
    case 'intervalo_no_reparo':
      return { label: 'Intervalo no Reparo', color: '#1d4ed8', bg: '#eff6ff' };
    case 'multi_equipe':
      return { label: `Multi-equipe (${o.qtd_equipes ?? 2})`, color: '#1d4ed8', bg: '#eff6ff' };
    case 'tr_critico':
      return { label: 'TR > 2x Meta', color: '#b91c1c', bg: '#fef2f2' };
    case 'possivel_apontamento':
      return { label: 'Possivel Apontamento', color: '#b91c1c', bg: '#fef2f2' };
    case 'estouro_padrao':
      return { label: 'Estouro vs Padrao', color: '#b91c1c', bg: '#fef2f2' };
  }
}

/**
 * Monta o drill-down detalhado de TMR Secundário no PDF (paridade 100% com a Web).
 */
export function buildTmrSecundarioDrilldownPdfBlocks(
  analyses: TmrSecundarioTeamAnalysis[],
  fmt: (v: number | undefined | null, dec?: number) => string,
  c: PdfThemeColors,
  getDynamicIncidenceForOrder?: (kpi: string, team: string, ev: any) => EnrichedIncidence | undefined,
): any[] {
  if (!analyses || analyses.length === 0) return [];

  const blocks: any[] = [
    { text: 'Analise Detalhada — Equipes Acima da Meta de TMR Secundario (50 min)', bold: true, fontSize: 8.5, color: c.dark, margin: [0, 8, 0, 6] },
  ];

  for (const a of analyses) {
    const profileLabel = a.profile === 'outlier' ? 'Picos Isolados' : 'Execucao Lenta Continua';
    const outliersSuffix = a.outliersCount && a.outliersCount > 0
      ? ` (${a.outliersCount}/${a.totalSecondaryOrders} OS >2x med. · ${fmt(a.outliersPct ?? 0, 0)}%)`
      : '';
    const profileColor = a.profile === 'outlier' ? '#c2410c' : c.red;

    const stack: any[] = [
      {
        text: [
          { text: a.team, bold: true, fontSize: 8.5, color: c.dark },
          { text: `   TMR Sec. ${fmt(a.tmrSecundarioValue, 1)} min (+${fmt(a.gap, 1)}m)`, bold: true, fontSize: 7.5, color: c.red },
          { text: `   •   ${profileLabel}${outliersSuffix} · Mediana ${fmt(a.medianMin, 1)}m`, bold: true, fontSize: 7.2, color: profileColor },
          { text: `   •   ${a.workedDays}d · ${a.ordersAboveMeta}/${a.totalSecondaryOrders} OS >50m (${fmt(a.pctAboveMeta, 0)}%)`, fontSize: 7, color: c.blue },
        ],
        margin: [0, 0, 0, 4],
      },
    ];

    if (a.topCauses && a.topCauses.length > 0) {
      stack.push({
        text: [
          { text: 'Principais Causas Ofensoras (BT): ', bold: true, color: c.dark },
          {
            text: a.topCauses
              .map((cs) => `${cs.causa} (${cs.count} OS · med. ${fmt(cs.avgTrMin, 1)}m${cs.avgTempoPadraoMin ? ` / padrao ${fmt(cs.avgTempoPadraoMin, 0)}m` : ''})`)
              .join('  ·  '),
            color: c.gray,
          },
        ],
        fontSize: 6.8,
        margin: [0, 0, 0, 4],
      });
    }

    for (const o of a.flaggedOrders ?? []) {
      const headerRuns: any[] = [
        { text: `OS ${o.nr_ordem}`, bold: true, color: c.dark },
        { text: ` (${o.date_ref})`, color: c.gray },
        { text: ` — ${o.causa}`, bold: true, color: c.dark },
        { text: `   [TR ${fmt(o.tr_sec_min, 0)} min${o.tempo_padrao_min ? ` / padrao ${fmt(o.tempo_padrao_min, 0)}m` : ''}]`, bold: true, color: c.red },
      ];
      if (o.no_local && o.liberada) {
        headerRuns.push({ text: `   ${o.no_local}->${o.liberada}`, color: c.blue });
      }
      const inc = getDynamicIncidenceForOrder?.('TMR Secundário', a.team, o);
      const hasImpFlag = o.flags.includes('improdutiva_bt');
      for (const tag of inc?.tags ?? []) {
        if (hasImpFlag && tag.label === 'IMP') continue;
        const tColor = tag.color === 'blue' ? '#1d4ed8' : tag.color === 'orange' ? '#c2410c' : '#b91c1c';
        const tBg = tag.color === 'blue' ? '#eff6ff' : tag.color === 'orange' ? '#fff7ed' : '#fef2f2';
        headerRuns.push({ text: `  [${tag.label}]`, bold: true, color: tColor, background: tBg });
      }
      for (const f of o.flags) {
        const st = flagBadgeStyle(f, o);
        headerRuns.push({ text: `  [${st.label}]`, bold: true, color: st.color, background: st.bg });
      }

      stack.push({ text: headerRuns, fontSize: 6.8, margin: [4, 2, 0, 1] });
      for (const f of o.flags) {
        const txt = o.alertTexts[f];
        if (txt) {
          stack.push({ text: `• ${txt}`, fontSize: 6.4, color: c.gray, margin: [10, 0, 0, 1] });
        }
      }
      if (inc?.flags?.length) {
        stack.push(...IncidencePdfFormatter.extractBlueFlags(inc.flags));
      }
    }

    blocks.push({
      table: {
        widths: ['*'],
        body: [[{ stack, fillColor: '#fffafa', margin: [7, 5, 7, 5] }]],
      },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
        hLineColor: () => '#fecdd3',
        vLineColor: () => '#fecdd3',
      },
      margin: [0, 0, 0, 7],
      unbreakable: true,
    });
  }

  return blocks;
}
