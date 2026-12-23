// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { EnrichedIncidence, TmrSecundarioFlag, TmrSecundarioOrderEvidence, TmrSecundarioTeamAnalysis } from '../../../core/api/scanner-api.service';
import type { PdfThemeColors } from './action-plan-pdf.builder';
import { IncidencePdfFormatter } from '../utils/incidence-pdf-formatter.util';
import { buildPdfOsRun } from '../../../shared/utils/incidence-link.util';
import { parseDateRefSortable } from '../../../shared/utils/kpi-date-groups.util';

function flagBadgeStyle(flag: TmrSecundarioFlag, o: TmrSecundarioOrderEvidence, metaTarget = 50): { label: string; color: string; bg: string } {
  switch (flag) {
    case 'estouro_padrao': {
      let label = '> T. Padrao';
      if (o.tempo_padrao_min != null && o.tempo_padrao_min > 0) {
        const ratio = o.tr_sec_min / o.tempo_padrao_min;
        label = ratio > 2 ? '> T. Padrao (Muito Alto)' : ratio >= 1.5 ? '> T. Padrao (Alto)' : '> T. Padrao (Moderado)';
      }
      return { label, color: '#6d28d9', bg: '#f5f3ff' };
    }
    case 'tr_critico':
      return { label: 'TR Elevado (sem T. Padrao)', color: '#b91c1c', bg: '#fef2f2' };
    case 'possivel_apontamento':
      return { label: 'Possivel Apontamento', color: '#c2410c', bg: '#fff7ed' };
    case 'improdutiva_bt':
      return { label: 'IMP', color: '#c2410c', bg: '#fff7ed' };
    case 'intervalo_no_reparo':
      return { label: 'Intervalo no Reparo', color: '#1d4ed8', bg: '#eff6ff' };
    case 'multi_equipe':
      return { label: `Multi-equipe (${o.qtd_equipes ?? 2})`, color: '#1d4ed8', bg: '#eff6ff' };
  }
}

export function buildRoundedBox(
  innerStack: any[],
  width: number,
  fillColor: string,
  borderColor: string,
  r = 6,
  leftAccentColor?: string,
  unbreakable = false,
): any {
  const leftW = leftAccentColor ? 2.4 : 0.6;
  const rightW = 0.6;
  const lx = leftW / 2;
  const rx = width - rightW / 2;
  const topSvg = leftAccentColor
    ? `<svg width="${width}" height="${r}" viewBox="0 0 ${width} ${r}"><path d="M${lx},${r} Q${lx},${rightW / 2} ${r},${rightW / 2} L${width - r},${rightW / 2} Q${rx},${rightW / 2} ${rx},${r} Z" fill="${fillColor}"/><path d="M${r},${rightW / 2} L${width - r},${rightW / 2} Q${rx},${rightW / 2} ${rx},${r}" fill="none" stroke="${borderColor}" stroke-width="${rightW}"/><path d="M${lx},${r} Q${lx},${lx} ${r},${lx}" fill="none" stroke="${leftAccentColor}" stroke-width="${leftW}"/></svg>`
    : `<svg width="${width}" height="${r}" viewBox="0 0 ${width} ${r}"><path d="M${lx},${r} Q${lx},${rightW / 2} ${r},${rightW / 2} L${width - r},${rightW / 2} Q${rx},${rightW / 2} ${rx},${r} Z" fill="${fillColor}"/><path d="M${lx},${r} Q${lx},${rightW / 2} ${r},${rightW / 2} L${width - r},${rightW / 2} Q${rx},${rightW / 2} ${rx},${r}" fill="none" stroke="${borderColor}" stroke-width="${rightW}"/></svg>`;
  const botSvg = leftAccentColor
    ? `<svg width="${width}" height="${r}" viewBox="0 0 ${width} ${r}"><path d="M${lx},0 Q${lx},${r - rightW / 2} ${r},${r - rightW / 2} L${width - r},${r - rightW / 2} Q${rx},${r - rightW / 2} ${rx},0 Z" fill="${fillColor}"/><path d="M${r},${r - rightW / 2} L${width - r},${r - rightW / 2} Q${rx},${r - rightW / 2} ${rx},0" fill="none" stroke="${borderColor}" stroke-width="${rightW}"/><path d="M${lx},0 Q${lx},${r - lx} ${r},${r - lx}" fill="none" stroke="${leftAccentColor}" stroke-width="${leftW}"/></svg>`
    : `<svg width="${width}" height="${r}" viewBox="0 0 ${width} ${r}"><path d="M${lx},0 Q${lx},${r - rightW / 2} ${r},${r - rightW / 2} L${width - r},${r - rightW / 2} Q${rx},${r - rightW / 2} ${rx},0 Z" fill="${fillColor}"/><path d="M${lx},0 Q${lx},${r - rightW / 2} ${r},${r - rightW / 2} L${width - r},${r - rightW / 2} Q${rx},${r - rightW / 2} ${rx},0" fill="none" stroke="${borderColor}" stroke-width="${rightW}"/></svg>`;

  return {
    stack: [
      { svg: topSvg, width, height: r, margin: [0, 0, 0, -0.5] },
      {
        table: {
          widths: [width - leftW - rightW],
          body: [[{ stack: innerStack, ...(fillColor && fillColor.toLowerCase() !== '#ffffff' ? { fillColor } : {}), margin: [leftAccentColor ? 8 : 6, 1.5, 6, 1.5] }]],
        },
        layout: {
          hLineWidth: () => 0,
          vLineWidth: (i: number) => (i === 0 ? leftW : rightW),
          vLineColor: (i: number) => (i === 0 && leftAccentColor ? leftAccentColor : borderColor),
          paddingTop: () => 0,
          paddingBottom: () => 0,
          paddingLeft: () => 0,
          paddingRight: () => 0,
        },
      },
      { svg: botSvg, width, height: r, margin: [0, -0.5, 0, 0] },
    ],
    ...(unbreakable ? { unbreakable: true } : {}),
  };
}

function pdfAlertTitle(flag: TmrSecundarioFlag): { title: string; isWarn: boolean } {
  switch (flag) {
    case 'tr_critico': return { title: 'Tempo de Reparo elevado (sem T. Padrao): ', isWarn: false };
    case 'estouro_padrao': return { title: 'Tempo de Reparo acima do Tempo Padrao: ', isWarn: false };
    case 'possivel_apontamento': return { title: 'Possivel Apontamento tardio: ', isWarn: true };
    case 'improdutiva_bt': return { title: 'OS Improdutiva em BT: ', isWarn: true };
    case 'intervalo_no_reparo': return { title: 'Intervalo durante o Reparo: ', isWarn: true };
    case 'multi_equipe': return { title: 'Atendimento Multi-equipe: ', isWarn: true };
  }
}

function buildPdfAlertRuns(title: string, body: string, isWarn: boolean): any {
  const titleColor = isWarn ? '#92400e' : '#b91c3a';
  const parts = body.split(/(\+?\d+(?:[.,]\d+)?\s*min\b)/gi);
  const bodyRuns = parts.flatMap((p, i) =>
    p ? [i % 2 === 1 ? { text: p, bold: true, color: titleColor } : { text: p, color: '#334155' }] : [],
  );
  return {
    text: [{ text: '! ', bold: true, color: titleColor }, { text: title, bold: true, color: titleColor }, ...bodyRuns],
    fontSize: 6.4,
    lineHeight: 1.25,
    margin: [0, 0, 0, 1.5],
  };
}

function shortTimePdf(raw?: string): string {
  if (!raw) return '';
  const m = raw.match(/\b(\d{2}:\d{2})/);
  return m ? m[1] : raw;
}

/**
 * Monta o drill-down detalhado de TMR Secundário no PDF com paridade visual fiel à Web.
 */
export function buildTmrSecundarioDrilldownPdfBlocks(
  analyses: TmrSecundarioTeamAnalysis[],
  fmt: (v: number | undefined | null, dec?: number) => string,
  c: PdfThemeColors,
  getDynamicIncidenceForOrder?: (kpi: string, team: string, ev: any) => EnrichedIncidence | undefined,
  incidenceUrlTemplate?: string,
  buildTimelinePdf?: (ev: any) => any,
): any[] {
  if (!analyses || analyses.length === 0) return [];

  const blocks: any[] = [
    { text: 'Analise Detalhada — Equipes Acima da Meta Diaria de TMR Secundario (<=50 min/dia)', bold: true, fontSize: 8.5, color: '#1e293b', margin: [0, 8, 0, 6] },
  ];

  for (const a of analyses) {
    const isComplex = a.profile === 'complexidade';
    const isOutlier = a.profile === 'outlier';
    const profileLabel = isComplex ? 'Carteira Complexa (dentro do T. Padrao)' : isOutlier ? 'Picos Isolados' : 'Execucao Lenta Continua';

    const cardStack: any[] = [
      {
        text: [
          { text: `${a.team}  `, bold: true, fontSize: 9, color: '#0f172a' },
          { text: ` TMR Sec. ${fmt(a.tmrSecundarioValue, 1)} min (+${fmt(a.gap, 1)}m) `, bold: true, fontSize: 6.8, color: '#b91c1c', background: '#fef2f2' },
          { text: '  ', fontSize: 6.5 },
          {
            text: ` ${profileLabel} · Mediana diaria ${fmt(a.medianMin, 1)}m `,
            bold: true,
            fontSize: 6.8,
            color: isComplex ? '#1d4ed8' : isOutlier ? '#c2410c' : '#b91c1c',
            background: isComplex ? '#eff6ff' : isOutlier ? '#fff7ed' : '#fef2f2',
          },
          { text: '  ', fontSize: 6.5 },
          {
            text: ` ${a.daysAboveMeta ?? a.workedDays}/${a.workedDays} dias >${a.metaTarget}m (${fmt(a.pctDaysAboveMeta ?? a.pctAboveMeta, 0)}%) `,
            bold: true,
            fontSize: 6.8,
            color: '#1d4ed8',
            background: '#eff6ff',
          },
          ...((a.ordersAboveTempoPadrao ?? 0) > 0
            ? [{ text: '  ', fontSize: 6.5 }, { text: ` ${a.ordersAboveTempoPadrao} OS > T. Padrao `, bold: true, fontSize: 6.8, color: '#6d28d9', background: '#f5f3ff' }]
            : []),
        ],
        margin: [0, 0, 0, 5],
      },
    ];

    // Caixa de Principais Causas Ofensoras (BT) — espelho de .tmr-sec-causes
    if (a.topCauses && a.topCauses.length > 0) {
      const causeRuns: any[] = [{ text: 'Principais Causas Ofensoras (BT):  ', bold: true, fontSize: 6.8, color: '#334155' }];
      a.topCauses.forEach((cs, idx) => {
        if (idx > 0) causeRuns.push({ text: '   ', fontSize: 6.5 });
        causeRuns.push({
          text: ` ${cs.causa} · ${cs.count} OS · med. ${fmt(cs.avgTrMin, 1)}m `,
          fontSize: 6.6,
          color: '#1e293b',
          background: '#ffffff',
        });
      });

      cardStack.push({
        ...buildRoundedBox([{ text: causeRuns }], 519, '#f8fafc', '#e2e8f0', 5),
        margin: [0, 0, 0, 6],
      });
    }

    // Sub-cards de OS Críticas agrupados por Data Referência (mesmo padrão dos demais KPIs)
    const sortedOrders = [...(a.flaggedOrders ?? [])].sort((x, y) => {
      const dateDiff = parseDateRefSortable(x.date_ref) - parseDateRefSortable(y.date_ref);
      return dateDiff !== 0 ? dateDiff : (y.tr_sec_min ?? 0) - (x.tr_sec_min ?? 0);
    });
    let lastDateRef = '';
    sortedOrders.forEach((o) => {
      const curDateRef = (o.date_ref ?? '').trim() || 'Sem data';
      const isNewDate = curDateRef !== lastDateRef;
      if (isNewDate) {
        const dayCount = o.day_orders_count ?? sortedOrders.filter((x) => ((x.date_ref ?? '').trim() || 'Sem data') === curDateRef).length;
        const hitDayMeta = o.day_tmr_min != null && o.day_tmr_min <= a.metaTarget;
        const dayBadge = o.day_tmr_min != null ? `   ·   TMR do dia: ${fmt(o.day_tmr_min, 1)}m (meta <=${a.metaTarget}m)` : '';
        cardStack.push({
          table: {
            widths: ['*'],
            body: [[{
              text: [
                { text: curDateRef, fontSize: 8.5, bold: true, color: hitDayMeta ? '#1e3a8a' : '#9f1239' },
                { text: `   ·   ${dayCount} ${dayCount === 1 ? 'OS' : 'OSs'}`, fontSize: 7.2, bold: true, color: hitDayMeta ? '#1d4ed8' : '#b91c1c' },
                ...(dayBadge ? [{ text: dayBadge, fontSize: 7.2, bold: true, color: hitDayMeta ? '#1e40af' : '#991b1b' }] : []),
              ],
              fillColor: hitDayMeta ? '#eff6ff' : '#fff1f2',
              margin: [6, 3, 6, 3],
            }]],
          },
          layout: {
            hLineWidth: () => 0,
            vLineWidth: (i: number) => (i === 0 ? 2.5 : 0),
            vLineColor: () => (hitDayMeta ? '#2563eb' : '#c0122d'),
            paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0,
          },
          margin: [0, 6, 0, 3],
        });
        lastDateRef = curDateRef;
      }
      const headerRuns: any[] = [
        buildPdfOsRun('OS ', o.nr_ordem, incidenceUrlTemplate, { bold: true, fontSize: 7.5, color: '#0f172a' }),
      ];
      if (o.within_tempo_padrao) {
        headerRuns.push({ text: '  ', fontSize: 6.5 });
        headerRuns.push({ text: ' Dentro do T. Padrao ', bold: true, fontSize: 6.4, color: '#1d4ed8', background: '#eff6ff' });
      }
      if (o.no_local && o.liberada) {
        headerRuns.push({ text: ' ', fontSize: 6.5 });
        headerRuns.push({ text: ` ${shortTimePdf(o.no_local)}->${shortTimePdf(o.liberada)} `, bold: true, fontSize: 6.5, color: '#1d4ed8', background: '#eff6ff' });
      }

      const inc = getDynamicIncidenceForOrder?.('TMR Secundário', a.team, o);
      const hasImpFlag = o.flags.includes('improdutiva_bt');
      for (const tag of inc?.tags ?? []) {
        if (hasImpFlag && tag.label === 'IMP') continue;
        const tColor = tag.color === 'blue' ? '#1d4ed8' : tag.color === 'orange' ? '#c2410c' : '#b91c1c';
        const tBg = tag.color === 'blue' ? '#eff6ff' : tag.color === 'orange' ? '#fff7ed' : '#fef2f2';
        headerRuns.push({ text: ' ', fontSize: 6.5 });
        headerRuns.push({ text: ` ${tag.label} `, bold: true, fontSize: 6.4, color: tColor, background: tBg });
      }
      for (const f of o.flags) {
        const st = flagBadgeStyle(f, o, a.metaTarget);
        headerRuns.push({ text: ' ', fontSize: 6.5 });
        headerRuns.push({ text: ` ${st.label} `, bold: true, fontSize: 6.4, color: st.color, background: st.bg });
      }

      const alertStack: any[] = [];
      if (o.within_tempo_padrao && o.tr_sec_min > a.metaTarget && o.flags.length === 0) {
        alertStack.push({
          text: [
            { text: 'Atividade complexa dentro do Tempo Padrao: ', bold: true, color: '#1d4ed8' },
            { text: `reparo de ${Math.round(o.tr_sec_min)} min respeitou a referencia da atividade, mas elevou a media diaria do TMR Secundario pela complexidade da ocorrencia.`, color: '#334155' },
          ],
          fontSize: 6.4,
          lineHeight: 1.25,
          margin: [0, 0, 0, 1.5],
        });
      }
      for (const f of o.flags) {
        const txt = o.alertTexts[f];
        if (txt) {
          const meta = pdfAlertTitle(f);
          alertStack.push(buildPdfAlertRuns(meta.title, txt, meta.isWarn));
        }
      }
      if (inc?.flags?.length) {
        for (const bf of IncidencePdfFormatter.extractBlueFlags(inc.flags)) {
          alertStack.push({ ...bf, margin: [0, 1, 0, 1] });
        }
      }

      const ccParts: string[] = [];
      if (o.classe) ccParts.push(`Classe: ${o.classe}`);
      if (o.classe && o.causa) ccParts.push('  \u00b7  ');
      if (o.causa) ccParts.push(`Causa: ${o.causa}`);

      const tlBlock = buildTimelinePdf && (o.a_caminho || (o.no_local && o.liberada)) ? buildTimelinePdf(o) : null;
      const orderInner: any[] = [{ text: headerRuns, margin: [0, 0, 0, ccParts.length > 0 || tlBlock || alertStack.length > 0 ? 2 : 0] }];
      if (ccParts.length > 0) orderInner.push({ text: ccParts.join(''), fontSize: 7, color: c.gray, margin: [0, 0, 0, 2] });
      if (tlBlock) orderInner.push(tlBlock);
      if (alertStack.length > 0) {
        orderInner.push({
          table: {
            widths: ['*'],
            body: [[{ stack: alertStack, margin: [5, 1, 2, 1] }]],
          },
          layout: {
            hLineWidth: () => 0,
            vLineWidth: (i: number) => (i === 0 ? 1.8 : 0),
            vLineColor: () => '#fca5a5',
            paddingTop: () => 0,
            paddingBottom: () => 0,
            paddingLeft: () => 0,
            paddingRight: () => 0,
          },
        });
      }

      cardStack.push({
        ...buildRoundedBox(orderInner, 519, '#fffafa', '#fee2e2', 5, undefined, true),
        margin: [0, isNewDate ? 2 : 4, 0, 0],
      });
    });

    // Card principal da equipe — espelho de .tmr-sec-card (arredondado, fundo branco, borda esquerda #dc2626)
    blocks.push({
      ...buildRoundedBox(cardStack, 535, '#ffffff', '#fecdd3', 7, '#dc2626'),
      margin: [0, 0, 0, 8],
    });
  }

  return blocks;
}
