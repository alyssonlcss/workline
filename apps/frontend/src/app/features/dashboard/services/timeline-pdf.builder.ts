// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { TimelineSegment, buildTimelineSegments, tlFlexGrow } from '../../../shared/utils/timeline-segment.utils';
import { TimelineSegmentTone, resolveTimelineSegmentVisual } from '../../../shared/utils/timeline-color.utils';
import { buildPdfPillSvg, estimatePdfTextWidth } from './pdf-visual.util';

const TIMELINE_IDLE_LABELS = new Set([
  'Sem OS', 'Desl. Intervalo | Sem OS', 'Partida', '1º Desloc.', 'Deslocamento p/OS', 'Retorno Vazio', 'Antes Log Off',
]);

interface SegmentPalette {
  track: string;
  hatch?: string;
  node: string;
  text: string;
  pillBg: string;
}

function isIntervalAlarm(seg: TimelineSegment, ev: any): boolean {
  if (!seg.isInterval) return false;
  if (seg.flags && seg.flags.length > 0) return true;
  if (ev?.flags?.includes('intervalo_por_ultimo')) return true;
  if (
    ev?.fim_intervalo &&
    (ev?.retorno_excedente_details?.from === ev?.fim_intervalo || ev?.fim_intervalo === ev?.liberada)
  ) {
    return true;
  }
  return false;
}

function resolveSegmentPalette(s: TimelineSegment, ev: any): SegmentPalette {
  const isRepairAlarm = (s.label === 'Reparo' || s.label === 'Log In') && (s.flags?.length ?? 0) > 0;
  const isDeslocAlarm = s.label === 'Deslocamento p/OS' && (s.flags?.length ?? 0) > 0;
  const isRetornoAlarm = (s.label === 'Retorno a base' || s.label === 'Retorno Vazio') && (s.flags?.length ?? 0) > 0;
  const isIdleLabel =
    TIMELINE_IDLE_LABELS.has(s.label) ||
    s.label.startsWith('1º Desp.') ||
    s.label.startsWith('2º Desp.') ||
    !!s.isAnomaly;

  let tone: TimelineSegmentTone = 'normal';
  if (s.isInterval) {
    tone = isIntervalAlarm(s, ev) ? 'interval-alarm' : 'interval';
  } else if (isRepairAlarm || isDeslocAlarm || isRetornoAlarm || (isIdleLabel && s.label !== 'Deslocamento p/OS' && (s.flags?.length ?? 0) > 0)) {
    tone = 'alarm';
  } else if (isIdleLabel && s.label !== 'Deslocamento p/OS') {
    tone = 'idle';
  }

  const vis = resolveTimelineSegmentVisual(s, ev, tone);
  return { track: vis.trackHex, hatch: vis.hatchHex, node: vis.nodeHex, text: vis.textHex, pillBg: vis.pillBg };
}

function splitTimeDate(raw?: string): { time: string; date: string } {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return { time: '', date: '' };
  const idx = trimmed.indexOf(' ');
  if (idx === -1) return { time: trimmed, date: '' };
  return { time: trimmed.slice(0, idx), date: trimmed.slice(idx + 1).trim() };
}

function compactSegLabel(label: string, segCount: number): string {
  if (segCount < 5) return label;
  return label
    .replace(/^Deslocamento p\/OS$/i, 'Desl. p/OS')
    .replace(/^Desl\. Intervalo \| Sem OS$/i, 'Desl. Int.')
    .replace(/^Intervalo no fim$/i, 'Int. no fim')
    .replace(/^Retorno a base$/i, 'Ret. Base')
    .replace(/^Retorno Vazio$/i, 'Ret. Vazio');
}

function buildMarkerBlock(label: string, rawTime: string, align: 'left' | 'right', fontScale = 1): any {
  const { time, date } = splitTimeDate(rawTime);
  const dtRuns: any[] = [{ text: time, fontSize: +(5.0 * fontScale).toFixed(1), bold: true, color: '#0f172a' }];
  if (date) dtRuns.push({ text: ` ${date}`, fontSize: +(4.3 * fontScale).toFixed(1), color: '#94a3b8' });

  return {
    stack: [
      { text: label, fontSize: +(4.4 * fontScale).toFixed(1), bold: true, color: '#64748b', alignment: align, noWrap: true },
      { text: dtRuns, alignment: align, noWrap: true },
    ],
    lineHeight: 1.15,
  };
}

/**
 * Monta o bloco visual da timeline no estilo "Trilha Slim Conectada" para pdfMake:
 * - Trilha fina (3.2pt) com nós circulares delicados (2.2pt)
 * - Títulos sem quebra de linha + pílula vetorial SVG arredondada para a minutagem
 * - Escala adaptativa para evitar estouro quando há muitos segmentos na mesma OS
 */
export function buildSlimTimelinePdfBlock(
  ev: any,
  stripEmoji: (text: string) => string,
  hidePartida = false,
  trimToACaminho = false,
  startAtKey?: 'a_caminho' | 'no_local',
  endAtKey?: 'despachada' | 'liberada',
): any | null {
  const segs = buildTimelineSegments(ev, hidePartida, trimToACaminho, startAtKey, endAtKey);
  if (!segs.length) return null;

  const TOTAL_W = 486;
  const labelFont = segs.length >= 6 ? 4.2 : segs.length >= 5 ? 4.6 : 5.1;
  const durFont = segs.length >= 6 ? 4.0 : segs.length >= 5 ? 4.3 : 4.7;
  const pillH = segs.length >= 6 ? 7.8 : 8.6;
  const mkScale = segs.length >= 6 ? 0.88 : 1;

  const displayLabels = segs.map((s) => compactSegLabel(stripEmoji(s.label), segs.length));
  const durStrings = segs.map((s) => s.overrideDuration ?? `${s.durationMin}m`);

  const grows = segs.map((s) => tlFlexGrow(s.durationMin));
  const totalGrow = grows.reduce((a, b) => a + b, 0);
  const rawWidths = grows.map((g) => (g / totalGrow) * TOTAL_W);

  const minWidths = segs.map((_, i) => {
    const lblW = estimatePdfTextWidth(displayLabels[i], labelFont) + 6;
    const pillW = Math.max(16, estimatePdfTextWidth(durStrings[i], durFont) + 8);
    return Math.max(38, Math.ceil(Math.max(lblW, pillW)));
  });

  let widths = segs.map((_, i) => Math.max(minWidths[i], Math.round(rawWidths[i])));
  let totalW = widths.reduce((a, b) => a + b, 0);

  if (totalW > TOTAL_W) {
    const excess = totalW - TOTAL_W;
    const slack = widths.map((w, i) => Math.max(0, w - minWidths[i]));
    const totalSlack = slack.reduce((a, b) => a + b, 0);
    if (totalSlack > 0) {
      const safeReduction = Math.min(1, excess / totalSlack);
      widths = widths.map((w, i) => Math.round(w - slack[i] * safeReduction));
    }
    totalW = widths.reduce((a, b) => a + b, 0);
    if (totalW > TOTAL_W) {
      const scale = TOTAL_W / totalW;
      widths = widths.map((w) => Math.max(26, Math.floor(w * scale)));
      totalW = widths.reduce((a, b) => a + b, 0);
    }
  }

  const palettes = segs.map((s) => resolveSegmentPalette(s, ev));

  // 1. Linha superior: título sem quebra de linha + pílula SVG arredondada da minutagem
  const topRow = segs.map((s, i) => {
    const pal = palettes[i];
    const pill = buildPdfPillSvg(durStrings[i], pal.text, pal.pillBg, pal.node, durFont, 3.6, pillH);
    const cellW = widths[i];
    const lblW = estimatePdfTextWidth(displayLabels[i], labelFont);
    const fitsInline = lblW + pill.width + 6 <= cellW;

    const stack: any[] = [];
    if (fitsInline) {
      stack.push({
        columns: [
          { width: '*', text: '' },
          { text: displayLabels[i], fontSize: labelFont, bold: true, color: pal.text, noWrap: true, width: 'auto', margin: [0, 1.3, 2.5, 0] },
          { svg: pill.svg, width: pill.width, height: pill.height },
          { width: '*', text: '' },
        ],
      });
    } else {
      stack.push({ text: displayLabels[i], fontSize: labelFont, bold: true, color: pal.text, alignment: 'center' as const, noWrap: true, margin: [0, 0, 0, 1] });
      stack.push({ svg: pill.svg, width: pill.width, height: pill.height, alignment: 'center' as const });
    }
    if (s.subtitle) {
      stack.push({ text: s.subtitle, fontSize: +(durFont * 0.92).toFixed(1), bold: true, color: pal.text, alignment: 'center' as const, noWrap: true, margin: [0, 1, 0, 0] });
    }
    return { stack, margin: [1, 0, 1, 2] };
  });

  // 2. Canvas central: trilha slim (3.2pt) + hachura sutil no intervalo + nós delicados (2.2pt)
  const TRACK_Y = 2.6;
  const TRACK_H = 3.2;
  const NODE_CY = TRACK_Y + TRACK_H / 2;
  const NODE_R = 2.2;
  const canvas: any[] = [];

  let cursor = 0;
  segs.forEach((_, i) => {
    const w = widths[i];
    const pal = palettes[i];
    const isFirst = i === 0;
    const isLast = i === segs.length - 1;

    canvas.push({
      type: 'rect',
      x: cursor,
      y: TRACK_Y,
      w,
      h: TRACK_H,
      r: isFirst || isLast ? 1.6 : 0,
      color: pal.track,
    });

    if (pal.hatch && w > 8) {
      for (let hx = cursor + 3; hx < cursor + w - 2; hx += 5) {
        canvas.push({
          type: 'line',
          x1: hx,
          y1: TRACK_Y + TRACK_H,
          x2: Math.min(cursor + w, hx + 3),
          y2: TRACK_Y,
          lineWidth: 0.9,
          lineColor: pal.hatch,
        });
      }
    }

    cursor += w;
  });

  const drawNode = (cx: number, color: string) => {
    canvas.push({ type: 'line', x1: cx, y1: NODE_CY + NODE_R, x2: cx, y2: NODE_CY + NODE_R + 3.5, lineWidth: 0.55, lineColor: '#cbd5e1' });
    canvas.push({ type: 'ellipse', x: cx, y: NODE_CY, r1: NODE_R + 0.9, r2: NODE_R + 0.9, color: '#ffffff' });
    canvas.push({ type: 'ellipse', x: cx, y: NODE_CY, r1: NODE_R, r2: NODE_R, color: '#ffffff', lineWidth: 1.25, lineColor: color });
  };

  cursor = 0;
  segs.forEach((_, i) => {
    const cx = i === 0 ? NODE_R + 0.8 : cursor;
    drawNode(cx, palettes[i].node);
    cursor += widths[i];
  });
  drawNode(totalW - NODE_R - 0.8, palettes[palettes.length - 1].node);

  // 3. Linha inferior: marcos temporais hierárquicos sem quebra
  const timeRow = segs.map((s, i) => {
    const isLast = i === segs.length - 1;
    if (isLast) {
      return {
        columns: [
          { ...buildMarkerBlock(s.startLabel ?? '', s.startTime ?? '', 'left', mkScale), width: 'auto' },
          { width: '*', text: '' },
          { ...buildMarkerBlock(s.endLabel ?? '', s.endTime ?? '', 'right', mkScale), width: 'auto' },
        ],
      };
    }
    return buildMarkerBlock(s.startLabel ?? '', s.startTime ?? '', 'left', mkScale);
  });

  const cleanTableLayout = {
    hLineWidth: () => 0,
    vLineWidth: () => 0,
    paddingLeft: () => 0,
    paddingRight: () => 0,
    paddingTop: () => 0,
    paddingBottom: () => 0,
  };

  return {
    stack: [
      { table: { widths, body: [topRow] }, layout: cleanTableLayout },
      { canvas, margin: [0, 0, 0, 1] },
      { table: { widths, body: [timeRow] }, layout: cleanTableLayout },
    ],
    margin: [0, 3, 0, 6],
  };
}
