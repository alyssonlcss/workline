// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { TimelineSegment, buildTimelineSegments, tlFlexGrow } from '../../../shared/utils/timeline-segment.utils';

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

  if (s.isInterval) {
    if (isIntervalAlarm(s, ev)) {
      return { track: '#e11d48', hatch: '#fda4af', node: '#c0122d', text: '#9f1239', pillBg: '#ffe4e6' };
    }
    return { track: '#22c55e', hatch: '#86efac', node: '#16a34a', text: '#166534', pillBg: '#dcfce7' };
  }

  if (isRepairAlarm || isDeslocAlarm || isRetornoAlarm || (isIdleLabel && s.label !== 'Deslocamento p/OS' && (s.flags?.length ?? 0) > 0)) {
    return { track: '#c0122d', node: '#c0122d', text: '#9f1239', pillBg: '#ffe4e6' };
  }

  if (isIdleLabel && s.label !== 'Deslocamento p/OS') {
    return { track: '#f59e0b', node: '#d97706', text: '#92400e', pillBg: '#fef3c7' };
  }

  return { track: '#2563eb', node: '#2563eb', text: '#1e3a8a', pillBg: '#dbeafe' };
}

function splitTimeDate(raw?: string): { time: string; date: string } {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return { time: '', date: '' };
  const idx = trimmed.indexOf(' ');
  if (idx === -1) return { time: trimmed, date: '' };
  return { time: trimmed.slice(0, idx), date: trimmed.slice(idx + 1).trim() };
}

function buildMarkerBlock(label: string, rawTime: string, align: 'left' | 'right'): any {
  const { time, date } = splitTimeDate(rawTime);
  const dtRuns: any[] = [{ text: time, fontSize: 5.1, bold: true, color: '#0f172a' }];
  if (date) dtRuns.push({ text: ` ${date}`, fontSize: 4.5, color: '#94a3b8' });

  return {
    stack: [
      { text: label, fontSize: 4.6, bold: true, color: '#64748b', alignment: align },
      { text: dtRuns, alignment: align },
    ],
    lineHeight: 1.15,
  };
}

/**
 * Monta o bloco visual da timeline no estilo "Trilha Slim Conectada" para pdfMake,
 * espelhando fielmente o TimelineVisualComponent da Web.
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

  const CHAR_W = 3.7;
  const TOTAL_W = 495;
  const MAX_PAGE_W = 510;
  const grows = segs.map((s) => tlFlexGrow(s.durationMin));
  const totalGrow = grows.reduce((a, b) => a + b, 0);
  const rawWidths = grows.map((g) => (g / totalGrow) * TOTAL_W);

  const minWidths = segs.map((s) => {
    const durStr = s.overrideDuration ?? `${s.durationMin} min`;
    const combinedLen = s.label.length + durStr.length + 2;
    const textWidth = Math.ceil(Math.max(combinedLen * CHAR_W * 0.72, s.label.length * CHAR_W + 6));
    return Math.max(46, textWidth);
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
    if (totalW > MAX_PAGE_W) {
      const hardExcess = totalW - MAX_PAGE_W;
      widths = widths.map((w) => Math.max(24, Math.round(w - (w / totalW) * hardExcess)));
      totalW = widths.reduce((a, b) => a + b, 0);
    }
  }

  const palettes = segs.map((s) => resolveSegmentPalette(s, ev));

  // 1. Linha superior: rótulo + pílula de duração acima de cada trecho
  const topRow = segs.map((s, i) => {
    const pal = palettes[i];
    const durStr = s.overrideDuration ?? `${s.durationMin} min`;
    const cleanLabel = stripEmoji(s.label);
    const lines: any[] = [
      {
        text: [
          { text: `${cleanLabel} `, fontSize: 5.5, bold: true, color: pal.text },
          { text: ` ${durStr} `, fontSize: 5.0, bold: true, color: pal.text, background: pal.pillBg },
        ],
        alignment: 'center' as const,
      },
    ];
    if (s.subtitle) {
      lines.push({ text: s.subtitle, fontSize: 4.8, bold: true, color: pal.text, alignment: 'center' as const });
    }
    return { stack: lines, margin: [2, 0, 2, 2] };
  });

  // 2. Canvas central: trilha contínua slim + hachura sutil no intervalo + nós circulares + ticks
  const TRACK_Y = 3.5;
  const TRACK_H = 5.5;
  const NODE_CY = TRACK_Y + TRACK_H / 2;
  const NODE_R = 3.1;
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
      r: isFirst || isLast ? 2.5 : 0,
      color: pal.track,
    });

    if (pal.hatch && w > 8) {
      for (let hx = cursor + 4; hx < cursor + w - 2; hx += 6) {
        canvas.push({
          type: 'line',
          x1: hx,
          y1: TRACK_Y + TRACK_H,
          x2: Math.min(cursor + w, hx + 4),
          y2: TRACK_Y,
          lineWidth: 1.2,
          lineColor: pal.hatch,
        });
      }
    }

    cursor += w;
  });

  // Nós circulares + tracinho finíssimo abaixo de cada marco
  const drawNode = (cx: number, color: string) => {
    canvas.push({ type: 'line', x1: cx, y1: NODE_CY + NODE_R, x2: cx, y2: NODE_CY + NODE_R + 4.5, lineWidth: 0.6, lineColor: '#cbd5e1' });
    canvas.push({ type: 'ellipse', x: cx, y: NODE_CY, r1: NODE_R + 1.1, r2: NODE_R + 1.1, color: '#ffffff' });
    canvas.push({ type: 'ellipse', x: cx, y: NODE_CY, r1: NODE_R, r2: NODE_R, color: '#ffffff', lineWidth: 1.5, lineColor: color });
  };

  cursor = 0;
  segs.forEach((_, i) => {
    const cx = i === 0 ? NODE_R + 1 : cursor;
    drawNode(cx, palettes[i].node);
    cursor += widths[i];
  });
  drawNode(totalW - NODE_R - 1, palettes[palettes.length - 1].node);

  // 3. Linha inferior: marcos temporais hierárquicos
  const timeRow = segs.map((s, i) => {
    const isLast = i === segs.length - 1;
    if (isLast) {
      return {
        columns: [
          { ...buildMarkerBlock(s.startLabel ?? '', s.startTime ?? '', 'left'), width: 'auto' },
          { width: '*', text: '' },
          { ...buildMarkerBlock(s.endLabel ?? '', s.endTime ?? '', 'right'), width: 'auto' },
        ],
      };
    }
    return buildMarkerBlock(s.startLabel ?? '', s.startTime ?? '', 'left');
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
      { canvas, margin: [0, 0, 0, 1.5] },
      { table: { widths, body: [timeRow] }, layout: cleanTableLayout },
    ],
    margin: [0, 4, 0, 8],
  };
}
