import type { GeneratedReport, ReportKpiInsight } from '../../../core/api/scanner-api.service';
import { buildKpiDrivers, KpiDriverBadge } from './analytic-kpi-drivers.helper';
import { buildAnalyticKpiSummary, type AnalyticSummaryScope, type ResolveTeamTypeFn } from './analytic-summary.helper';

const RED = '#c0122d';
const BLUE = '#2563eb';
const GRAY = '#64748b';
const GRID = '#e2e8f0';
const AXIS = '#cbd5e1';

function escapeXml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatXLabel(label: string, totalDays: number): string {
  if (totalDays > 6 && /^\d{2}\/\d{2}\/\d{4}$/.test(label)) {
    return label.slice(0, 5);
  }
  return label;
}

function buildLegendBlock(
  trendLines: Array<{ base: string; teamType: string; color: string; averageValue?: number; dashed?: boolean }>,
  fmt: (v: number | undefined | null, dec?: number) => string,
  dec: number,
  suffix: string
): any {
  const itemsPerRow = 4;
  const rows: any[] = [];

  for (let i = 0; i < trendLines.length; i += itemsPerRow) {
    const slice = trendLines.slice(i, i + itemsPerRow);
    const cols: any[] = slice.map((tl) => {
      const lowerType = (tl.teamType || '').trim().toLowerCase();
      const typeLabel =
        lowerType === 'propria' || lowerType === 'própria'
          ? ' - Própria'
          : lowerType === 'parceira'
            ? ' - Parceira'
            : tl.teamType && tl.teamType !== 'All'
              ? ` - ${tl.teamType}`
              : '';
      const avgLabel = tl.averageValue != null && Number.isFinite(tl.averageValue)
        ? ` (${fmt(tl.averageValue, dec)}${suffix})`
        : '';
      return {
        columns: [
          {
            canvas: [
              tl.dashed
                ? { type: 'line', x1: 0, y1: 4, x2: 14, y2: 4, lineWidth: 1.5, lineColor: tl.color, dash: { length: 2.5, space: 2 } }
                : { type: 'line', x1: 0, y1: 4, x2: 14, y2: 4, lineWidth: 2.2, lineColor: tl.color },
            ],
            width: 16,
          },
          {
            text: `${tl.base}${typeLabel}${avgLabel}`,
            fontSize: 6.5,
            color: GRAY,
            width: 'auto',
          },
        ],
        columnGap: 3,
        width: 'auto',
        margin: [0, 0, 10, 2],
      };
    });
    rows.push({ columns: cols, columnGap: 4 });
  }

  return { stack: rows, margin: [0, 2, 0, 8] };
}

function renderSvgFromAnalyticData(cd: any, suffix: string): string {
  const viewBox = typeof cd.viewBox === 'string' ? cd.viewBox : '0 0 680 230';
  const vbParts = viewBox.split(/\s+/).map(Number);
  const svgW = vbParts[2] || 680;
  const svgH = vbParts[3] || 230;
  const padLeft = Number.isFinite(cd.padLeft) ? cd.padLeft : 46;
  const chartRight = Number.isFinite(cd.chartRight) ? cd.chartRight : svgW - 52;
  const labelBaseY = Number.isFinite(cd.labelBaseY) ? cd.labelBaseY : svgH - 30;
  const yTicks: Array<{ y: number; label: string }> = Array.isArray(cd.yTicks) ? cd.yTicks : [];
  const days: Array<{ x: number; label: string }> = Array.isArray(cd.days) ? cd.days : [];
  const trendLines: Array<{ color: string; polyline: string; dashed?: boolean; endLabel?: string; endLabelY?: number; points: Array<{ x: number; y: number; cx?: number; cy?: number }> }> =
    Array.isArray(cd.trendLines) ? cd.trendLines : [];

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}">`,
  ];

  // Gridlines + Y-axis labels
  for (const tick of yTicks) {
    const yLabel = `${tick.label}${suffix}`;
    parts.push(
      `<line x1="${padLeft}" y1="${tick.y}" x2="${chartRight}" y2="${tick.y}" stroke="${GRID}" stroke-width="1"/>`,
      `<text x="${padLeft - 6}" y="${tick.y + 3.5}" font-family="Roboto" font-size="9.5" fill="${GRAY}" text-anchor="end">${escapeXml(yLabel)}</text>`
    );
  }

  // Left Y-axis & bottom X-axis lines
  if (yTicks.length >= 2) {
    const topY = Math.min(...yTicks.map((t) => t.y));
    const botY = Math.max(...yTicks.map((t) => t.y));
    parts.push(
      `<line x1="${padLeft}" y1="${topY}" x2="${padLeft}" y2="${botY}" stroke="${AXIS}" stroke-width="1"/>`,
      `<line x1="${padLeft}" y1="${botY}" x2="${chartRight}" y2="${botY}" stroke="${AXIS}" stroke-width="1"/>`
    );
  }

  // X-axis day labels + subtle ticks
  const maxXLabels = 14;
  const xStep = days.length <= maxXLabels ? 1 : Math.ceil(days.length / maxXLabels);
  const baseLineY = yTicks.length > 0 ? Math.max(...yTicks.map((t) => t.y)) : labelBaseY - 14;
  days.forEach((day, idx) => {
    if (idx % xStep !== 0 && idx !== days.length - 1) return;
    const xText = formatXLabel(day.label, days.length);
    parts.push(
      `<line x1="${day.x}" y1="${baseLineY}" x2="${day.x}" y2="${baseLineY + 4}" stroke="${AXIS}" stroke-width="1"/>`,
      `<text x="${day.x}" y="${labelBaseY + 2}" font-family="Roboto" font-size="9" fill="${GRAY}" text-anchor="middle">${escapeXml(xText)}</text>`
    );
  });

  // Meta reference line
  if (Number.isFinite(cd.metaY)) {
    parts.push(
      `<line x1="${padLeft}" y1="${cd.metaY}" x2="${chartRight}" y2="${cd.metaY}" stroke="${RED}" stroke-width="1.2" stroke-dasharray="4 3"/>`,
      `<text x="${chartRight + 5}" y="${cd.metaY + 3.5}" font-family="Roboto" font-size="9" font-weight="bold" fill="${RED}">Meta</text>`
    );
  }

  // Trend lines + point markers + dynamic reference end labels
  for (const tl of trendLines) {
    if (tl.polyline) {
      const dashAttr = tl.dashed ? ' stroke-dasharray="3 3"' : '';
      const strokeW = tl.dashed ? '1.6' : '2.2';
      parts.push(
        `<polyline points="${escapeXml(tl.polyline)}" fill="none" stroke="${escapeXml(tl.color)}" stroke-width="${strokeW}"${dashAttr}/>`
      );
    }
    if (tl.endLabel && Number.isFinite(tl.endLabelY)) {
      parts.push(
        `<text x="${chartRight + 5}" y="${tl.endLabelY! + 3.5}" font-family="Roboto" font-size="8.5" font-weight="bold" fill="${escapeXml(tl.color)}">${escapeXml(tl.endLabel)}</text>`
      );
    }
    for (const pt of tl.points || []) {
      const cx = pt.cx ?? pt.x;
      const cy = pt.cy ?? pt.y;
      parts.push(`<circle cx="${cx}" cy="${cy}" r="2.6" fill="${escapeXml(tl.color)}"/>`);
    }
  }

  parts.push('</svg>');
  return parts.join('');
}

function renderSvgFromDailyTrend(
  kpi: ReportKpiInsight,
  fmt: (v: number | undefined | null, dec?: number) => string,
  dec: number,
  suffix: string
): string {
  const trendPts = kpi.dailyTrend || [];
  const svgW = 680;
  const svgH = 210;
  const padLeft = 46;
  const padRight = 52;
  const padTop = 20;
  const padBottom = 38;
  const chartW = svgW - padLeft - padRight;
  const chartH = svgH - padTop - padBottom;
  const chartRight = padLeft + chartW;
  const baseLineY = padTop + chartH;
  const innerPadX = 20;

  const vals = [...trendPts.map((t) => t.avgValue), kpi.metaTarget].filter(Number.isFinite);
  let minVal = Math.min(...vals);
  let maxVal = Math.max(...vals);
  const buf = Math.max((maxVal - minVal) * 0.1, 1);
  minVal = Math.floor(Math.max(0, minVal - buf));
  maxVal = Math.ceil(maxVal + buf);
  let range = maxVal - minVal;
  if (range < 4) {
    maxVal = minVal + 4;
    range = 4;
  }
  const rem = range % 4;
  if (rem !== 0) maxVal += 4 - rem;

  const toX = (i: number) =>
    trendPts.length > 1 ? padLeft + innerPadX + (i / (trendPts.length - 1)) * (chartW - 2 * innerPadX) : padLeft + chartW / 2;
  const toY = (v: number) => padTop + chartH * (1 - (v - minVal) / (maxVal - minVal));

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}">`,
  ];

  // Y ticks
  for (let i = 0; i <= 4; i++) {
    const v = minVal + ((maxVal - minVal) / 4) * i;
    const y = Math.round(toY(v) * 10) / 10;
    const label = `${fmt(v, dec)}${suffix}`;
    parts.push(
      `<line x1="${padLeft}" y1="${y}" x2="${chartRight}" y2="${y}" stroke="${GRID}" stroke-width="1"/>`,
      `<text x="${padLeft - 6}" y="${y + 3.5}" font-family="Roboto" font-size="9.5" fill="${GRAY}" text-anchor="end">${escapeXml(label)}</text>`
    );
  }

  parts.push(
    `<line x1="${padLeft}" y1="${padTop}" x2="${padLeft}" y2="${baseLineY}" stroke="${AXIS}" stroke-width="1"/>`,
    `<line x1="${padLeft}" y1="${baseLineY}" x2="${chartRight}" y2="${baseLineY}" stroke="${AXIS}" stroke-width="1"/>`
  );

  // X labels
  const maxXLabels = 14;
  const xStep = trendPts.length <= maxXLabels ? 1 : Math.ceil(trendPts.length / maxXLabels);
  trendPts.forEach((pt, idx) => {
    if (idx % xStep !== 0 && idx !== trendPts.length - 1) return;
    const x = Math.round(toX(idx) * 10) / 10;
    const xText = formatXLabel(pt.date, trendPts.length);
    parts.push(
      `<line x1="${x}" y1="${baseLineY}" x2="${x}" y2="${baseLineY + 4}" stroke="${AXIS}" stroke-width="1"/>`,
      `<text x="${x}" y="${baseLineY + 16}" font-family="Roboto" font-size="9" fill="${GRAY}" text-anchor="middle">${escapeXml(xText)}</text>`
    );
  });

  // Meta line
  const metaY = Math.round(toY(kpi.metaTarget) * 10) / 10;
  parts.push(
    `<line x1="${padLeft}" y1="${metaY}" x2="${chartRight}" y2="${metaY}" stroke="${RED}" stroke-width="1.2" stroke-dasharray="4 3"/>`,
    `<text x="${chartRight + 5}" y="${metaY + 3.5}" font-family="Roboto" font-size="9" font-weight="bold" fill="${RED}">Meta</text>`
  );

  const pts = trendPts.map((t, i) => ({
    x: Math.round(toX(i) * 10) / 10,
    y: Math.round(toY(t.avgValue) * 10) / 10,
  }));
  const polyStr = pts.map((p) => `${p.x},${p.y}`).join(' ');

  if (pts.length > 1) {
    const areaStr = `${polyStr} ${pts[pts.length - 1].x},${baseLineY} ${pts[0].x},${baseLineY}`;
    parts.push(`<polygon points="${areaStr}" fill="#e0e7ff" fill-opacity="0.55"/>`);
  }

  parts.push(`<polyline points="${polyStr}" fill="none" stroke="${BLUE}" stroke-width="2.2"/>`);
  for (const p of pts) {
    parts.push(`<circle cx="${p.x}" cy="${p.y}" r="2.6" fill="${BLUE}"/>`);
  }

  parts.push('</svg>');
  return parts.join('');
}

function buildDriversPdfBlock(drivers: KpiDriverBadge[]): any | null {
  if (!drivers || drivers.length === 0) return null;
  const spans: any[] = [{ text: 'Ofensores: ', bold: true, color: '#475569' }];
  drivers.forEach((d, idx) => {
    if (idx > 0) spans.push({ text: '  |  ', color: '#cbd5e1' });
    spans.push({ text: `${d.label}: `, bold: true, color: '#1e1a17' });
    spans.push({ text: d.detail, color: GRAY });
  });
  return { text: spans, fontSize: 6.5, margin: [0, 0, 0, 8] };
}

export function buildAnalyticTrendChartPdfBlock(
  kpi: ReportKpiInsight,
  cd: any,
  fmt: (v: number | undefined | null, dec?: number) => string,
  dec: number,
  suffix: string,
  report?: GeneratedReport | null
): any | null {
  const driversBlock = buildDriversPdfBlock(buildKpiDrivers(kpi, report ?? null));

  if (cd && Array.isArray(cd.trendLines) && cd.trendLines.length > 0) {
    const svg = renderSvgFromAnalyticData(cd, suffix);
    const legendEntries = [
      { base: 'Meta', teamType: 'All', color: RED, averageValue: kpi.metaTarget, dashed: true },
      ...cd.trendLines,
    ];
    return {
      stack: [
        { text: 'Tendência Diária', fontSize: 7.5, color: GRAY, margin: [0, 0, 0, 4] },
        { svg, width: 535, margin: [0, 0, 0, 4] },
        buildLegendBlock(legendEntries, fmt, dec, suffix),
        ...(driversBlock ? [driversBlock] : []),
      ],
    };
  }

  if (kpi.dailyTrend && kpi.dailyTrend.length > 0) {
    const svg = renderSvgFromDailyTrend(kpi, fmt, dec, suffix);
    return {
      stack: [
        { text: 'Tendência Diária Global', fontSize: 7.5, color: GRAY, margin: [0, 0, 0, 4] },
        { svg, width: 535, margin: [0, 0, 0, 6] },
        ...(driversBlock ? [driversBlock] : []),
      ],
    };
  }

  return null;
}

/**
 * Monta o Resumo Gerencial Analítico (por KPI e Meta, em Azul/Vermelho) no topo do PDF Analítico.
 */
export function buildAnalyticSummaryPdfBlock(
  report: GeneratedReport,
  scope: AnalyticSummaryScope = 'all',
  resolveTeamType?: ResolveTeamTypeFn,
): any[] {
  const s = buildAnalyticKpiSummary(report, scope, resolveTeamType);
  if (s.items.length === 0) return [];

  const rows: any[] = [
    [
      { text: 'KPI', bold: true, fontSize: 7, color: '#ffffff', fillColor: '#1e293b', margin: [4, 3, 4, 3] },
      { text: 'Resultado', bold: true, fontSize: 7, color: '#ffffff', fillColor: '#1e293b', alignment: 'center' as const, margin: [4, 3, 4, 3] },
      { text: 'Meta', bold: true, fontSize: 7, color: '#ffffff', fillColor: '#1e293b', alignment: 'center' as const, margin: [4, 3, 4, 3] },
      { text: 'Status', bold: true, fontSize: 7, color: '#ffffff', fillColor: '#1e293b', alignment: 'center' as const, margin: [4, 3, 4, 3] },
      { text: 'Na Meta / Fora da Meta', bold: true, fontSize: 7, color: '#ffffff', fillColor: '#1e293b', margin: [4, 3, 4, 3] },
    ],
  ];

  for (const item of s.items) {
    const isHit = item.hitMeta === true;
    const isMiss = item.hitMeta === false;
    const statusColor = isHit ? BLUE : isMiss ? RED : GRAY;
    const rowFill = isHit ? '#eff6ff' : isMiss ? '#fef2f2' : '#f8fafc';
    const statusText = isHit ? 'Na Meta' : isMiss ? 'Fora da Meta' : 'Sem dados';

    const rankLines: any[] = [];
    if (item.onMetaList.length > 0) {
      const listTxt = item.onMetaList.map((e) => `${e.name} (${e.valueLabel})`).join(', ');
      rankLines.push({
        text: [
          { text: 'Na Meta: ', bold: true, color: BLUE },
          { text: listTxt, color: '#0f172a' },
        ],
        fontSize: 6.2,
      });
    }
    if (item.offMetaList.length > 0) {
      const listTxt = item.offMetaList.map((e) => `${e.name} (${e.valueLabel})`).join(', ');
      rankLines.push({
        text: [
          { text: 'Fora: ', bold: true, color: RED },
          { text: listTxt, color: '#0f172a' },
        ],
        fontSize: 6.2,
      });
    }

    const kpiSubParts: string[] = [];
    if (item.teamsTotalKpiCount > 0) kpiSubParts.push(`${item.teamsHitKpiCount}/${item.teamsTotalKpiCount} eqp. (${item.teamsHitKpiPct}%)`);
    if (item.metaPts) kpiSubParts.push(`${item.metaPts} pts`);
    if (item.trendLabel) kpiSubParts.push(item.trendLabel.replace(/^[📈📉→]\s*/, ''));

    rows.push([
      {
        stack: [
          { text: item.kpi, bold: true, fontSize: 7.2, color: '#0f172a' },
          ...(kpiSubParts.length > 0 ? [{ text: kpiSubParts.join(' · '), fontSize: 5.8, color: GRAY }] : []),
        ],
        fillColor: rowFill,
        margin: [4, 2, 4, 2],
      },
      { text: item.valueLabel, bold: true, fontSize: 7.5, color: statusColor, fillColor: rowFill, alignment: 'center' as const, margin: [4, 2.5, 4, 2.5] },
      { text: item.metaLabel, fontSize: 7, color: GRAY, fillColor: rowFill, alignment: 'center' as const, margin: [4, 2.5, 4, 2.5] },
      { text: statusText, bold: true, fontSize: 7, color: statusColor, fillColor: rowFill, alignment: 'center' as const, margin: [4, 2.5, 4, 2.5] },
      rankLines.length > 0
        ? { stack: rankLines, fillColor: rowFill, margin: [4, 2, 4, 2] }
        : { text: item.deltaLabel, fontSize: 6.6, color: GRAY, fillColor: rowFill, margin: [4, 2.5, 4, 2.5] },
    ]);
  }

  return [
    { text: `Resumo Gerencial — Metas por KPI (${s.scopeLabel})`, style: 'sectionHeader', margin: [0, 0, 0, 6] },
    {
      columns: [
        { stack: [{ text: `${s.kpisHitCount}/${s.evaluatedKpis}`, fontSize: 16, bold: true, color: BLUE }, { text: 'KPIs na Meta', fontSize: 7, color: GRAY }], alignment: 'center' as const },
        { stack: [{ text: `${s.kpisMissCount}/${s.evaluatedKpis}`, fontSize: 16, bold: true, color: RED }, { text: 'KPIs Fora da Meta', fontSize: 7, color: GRAY }], alignment: 'center' as const },
        { stack: [{ text: `${s.teamsAllMetasPct}%`, fontSize: 16, bold: true, color: s.teamsAllMetasPct >= 50 ? BLUE : RED }, { text: `Equipes na Meta >=85 pts (${s.teamsAllMetasCount}/${s.scopedTeamsCount})`, fontSize: 7, color: GRAY }], alignment: 'center' as const },
        ...(s.periodDays > 0 ? [{ stack: [{ text: `${s.periodDays}`, fontSize: 16, bold: true, color: '#0f172a' }, { text: 'Dias analisados', fontSize: 7, color: GRAY }], alignment: 'center' as const }] : []),
      ],
      columnGap: 10,
      margin: [0, 0, 0, 10],
    },
    {
      table: {
        headerRows: 1,
        widths: ['*', 58, 58, 60, 150],
        body: rows,
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 14],
    },
    { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.8, lineColor: '#cbd5e1' }], margin: [0, 0, 0, 14] },
  ];
}
