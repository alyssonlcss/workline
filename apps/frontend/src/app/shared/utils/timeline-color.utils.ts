// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { TimelineSegment } from './timeline-segment.utils';

export type TimelineSegmentTone = 'normal' | 'idle' | 'alarm' | 'interval' | 'interval-alarm';

export interface TimelineSegmentVisual {
  trackCss: string;
  trackHex: string;
  hatchHex?: string;
  nodeHex: string;
  textHex: string;
  pillBg: string;
  /** Intensidade normalizada [0..1] para referência/debug. */
  intensity: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const k = clamp01(t);
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return rgbToHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}

/** Determina a meta/referência em minutos para calcular a intensidade cromática do segmento. */
export function resolveSegmentMetaRefMin(seg: TimelineSegment, ev: any): number {
  const lbl = seg.label;
  if (seg.isInterval || lbl === 'Intervalo' || lbl === 'Intervalo no fim') return 60;
  if (lbl === 'Reparo') {
    if (ev?.tempo_padrao_min > 0) return Number(ev.tempo_padrao_min);
    if (ev?.tr_sec_min != null) return 50;
    if (ev?.tme_imp_min != null) return 20;
    if (ev?.hd_total_min > 0) return Math.max(20, Number(ev.hd_total_min) * 0.2);
    return 45;
  }
  if (lbl === 'Deslocamento p/OS') return ev?.global_avg_tl_min > 0 ? Number(ev.global_avg_tl_min) : 25;
  if (lbl === 'Log In') return 8;
  if (lbl === '1º Desloc.') return 25;
  if (lbl === 'Retorno a base' || lbl === 'Retorno Vazio') return 40;
  if (lbl === 'Sem OS') return 15;
  if (lbl === 'Partida' || lbl === 'Desl. Intervalo | Sem OS' || lbl.startsWith('1º Desp.') || lbl.startsWith('2º Desp.')) return 10;
  return 20;
}

/**
 * Calcula cores e gradiente proporcionais ao quanto o segmento passou (ou se aproximou) da meta:
 * - Vermelho (alarm / interval-alarm): evolui do vermelho suave (1× meta) até vermelho profundo (≥ 2× meta).
 * - Âmbar (idle): evolui de amarelo suave até âmbar intenso conforme se aproxima do limite.
 * - Azul (normal): evolui de azul-celeste leve (muito rápido) até azul-royal (próximo à referência).
 * - Verde (interval): evolui de verde claro (≤ 60m) até verde mais denso (> 60m), mantendo a hachura.
 */
export function resolveTimelineSegmentVisual(
  seg: TimelineSegment,
  ev: any,
  tone: TimelineSegmentTone,
): TimelineSegmentVisual {
  const refMin = Math.max(1, resolveSegmentMetaRefMin(seg, ev));
  const dur = Math.max(0, Number(seg.durationMin) || 0);
  const ratio = dur / refMin;

  if (tone === 'alarm') {
    // 1.0x -> 0.0 (vermelho suave) | >= 2.0x -> 1.0 (vermelho muito intenso/profundo)
    const t = clamp01((ratio - 1.0) / 1.0);
    const cStart = lerpHex('#fb7185', '#dc2626', t);
    const cEnd = lerpHex('#f43f5e', '#7f1d1d', t);
    const nodeHex = lerpHex('#e11d48', '#7f1d1d', t);
    const textHex = lerpHex('#be123c', '#7f1d1d', t);
    const pillBg = lerpHex('#ffe4e6', '#fecaca', t);
    return {
      trackCss: `linear-gradient(90deg, ${cStart}, ${cEnd})`,
      trackHex: lerpHex(cStart, cEnd, 0.55),
      nodeHex,
      textHex,
      pillBg,
      intensity: t,
    };
  }

  if (tone === 'interval-alarm') {
    // Escala vermelha hachurada proporcional ao retorno oficial (quando houver) ou duração do intervalo
    const effRatio = ev?.retorno_base_min > 0 ? Number(ev.retorno_base_min) / 40 : ratio;
    const t = clamp01((effRatio - 1.0) / 1.0);
    const cMain = lerpHex('#f43f5e', '#991b1b', t);
    const cHatch = lerpHex('#fecdd3', '#f87171', t);
    const nodeHex = lerpHex('#e11d48', '#7f1d1d', t);
    const textHex = lerpHex('#be123c', '#7f1d1d', t);
    const pillBg = lerpHex('#ffe4e6', '#fecaca', t);
    return {
      trackCss: `repeating-linear-gradient(-45deg, ${cMain}, ${cMain} 4px, ${cHatch} 4px, ${cHatch} 8px)`,
      trackHex: cMain,
      hatchHex: cHatch,
      nodeHex,
      textHex,
      pillBg,
      intensity: t,
    };
  }

  if (tone === 'idle') {
    // 0 -> 1.5x da referência: amarelo-mel suave -> âmbar intenso
    const t = clamp01(ratio / 1.5);
    const cStart = lerpHex('#fde047', '#f59e0b', t);
    const cEnd = lerpHex('#facc15', '#b45309', t);
    const nodeHex = lerpHex('#eab308', '#b45309', t);
    const textHex = lerpHex('#a16207', '#78350f', t);
    const pillBg = lerpHex('#fef9c3', '#fde68a', t);
    return {
      trackCss: `linear-gradient(90deg, ${cStart}, ${cEnd})`,
      trackHex: lerpHex(cStart, cEnd, 0.55),
      nodeHex,
      textHex,
      pillBg,
      intensity: t,
    };
  }

  if (tone === 'interval') {
    // <= 60m -> verde claro; > 60m -> verde mais denso (hachurado)
    const t = clamp01((ratio - 0.5) / 0.8);
    const cMain = lerpHex('#4ade80', '#15803d', t);
    const cHatch = lerpHex('#bbf7d0', '#86efac', t);
    const nodeHex = lerpHex('#22c55e', '#15803d', t);
    const textHex = lerpHex('#15803d', '#14532d', t);
    const pillBg = lerpHex('#f0fdf4', '#dcfce7', t);
    return {
      trackCss: `repeating-linear-gradient(-45deg, ${cMain}, ${cMain} 4px, ${cHatch} 4px, ${cHatch} 8px)`,
      trackHex: cMain,
      hatchHex: cHatch,
      nodeHex,
      textHex,
      pillBg,
      intensity: t,
    };
  }

  // 'normal' (Azul positivo): mais rápido = azul celeste leve, próximo à referência = azul royal mais firme
  const t = clamp01(ratio);
  const cStart = lerpHex('#60a5fa', '#2563eb', t);
  const cEnd = lerpHex('#3b82f6', '#1e40af', t);
  const nodeHex = lerpHex('#3b82f6', '#1e40af', t);
  const textHex = lerpHex('#1d4ed8', '#1e3a8a', t);
  const pillBg = lerpHex('#eff6ff', '#dbeafe', t);
  return {
    trackCss: `linear-gradient(90deg, ${cStart}, ${cEnd})`,
    trackHex: lerpHex(cStart, cEnd, 0.55),
    nodeHex,
    textHex,
    pillBg,
    intensity: t,
  };
}

/**
 * Calcula a cor de fundo suave da linha do Ranking/Scorecard em gradiente contínuo:
 * - Score ≥ 85 pts: gradiente Azul claro (85 pts) → Azul mais presente no topo (≥ 107 pts).
 * - 80 ≤ Score < 85 pts: azulzinho bem claro (mais leve que os ≥ 85 pts).
 * - Score < 80 pts: gradiente Rosado suave (79 pts) → Vermelho claro mais intenso na base (≤ 45 pts).
 */
export function getScorecardRowBg(score: number | null | undefined, metaScore = 85): string {
  if (score == null || !Number.isFinite(score)) return '#ffffff';
  if (score >= metaScore) {
    const t = clamp01((score - metaScore) / 22);
    return lerpHex('#e8f1ff', '#dbeafe', t);
  }
  const softBlueFloor = metaScore - 5; // 80 pts
  if (score >= softBlueFloor) {
    const t = clamp01((score - softBlueFloor) / 5);
    return lerpHex('#f8fbff', '#f0f6ff', t);
  }
  const t = clamp01((softBlueFloor - score) / 35);
  return lerpHex('#fff5f6', '#fecdd3', t);
}
