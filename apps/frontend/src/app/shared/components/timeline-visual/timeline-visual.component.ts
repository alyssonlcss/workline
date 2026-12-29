// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { ChangeDetectionStrategy, Component, Input, OnChanges, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TimelineSegment, buildTimelineSegments, tlFlexGrow } from '../../utils/timeline-segment.utils';
import { TimelineSegmentTone, TimelineSegmentVisual, resolveTimelineSegmentVisual } from '../../utils/timeline-color.utils';

@Component({
  selector: 'app-timeline-visual',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tl-container" *ngIf="segments.length > 0">
      <div class="tl-bar">
        <div
          *ngFor="let seg of segments; let i = index; let isFirst = first; let isLast = last"
          class="tl-seg"
          [style.--tl-track]="visuals[i]?.trackCss"
          [style.--tl-node]="visuals[i]?.nodeHex"
          [style.--tl-text]="visuals[i]?.textHex"
          [style.--tl-pill-bg]="visuals[i]?.pillBg"
          [style.flex-grow]="getFlexGrow(seg.durationMin)"
          [title]="seg.startTime + ' → ' + seg.endTime">

          <!-- Rótulo + duração acima da trilha -->
          <div class="tl-top">
            <span class="tl-name">{{ seg.label }}</span>
            <span class="tl-dur">{{ seg.overrideDuration ?? (seg.durationMin + ' min') }}</span>
            <span class="tl-sub" *ngIf="seg.subtitle">{{ seg.subtitle }}</span>
          </div>

          <!-- Trilha slim contínua + nós de transição -->
          <div class="tl-track">
            <span class="tl-node tl-node--start" [class.tl-node--first]="isFirst"></span>
            <span *ngIf="isLast" class="tl-node tl-node--end"></span>
          </div>

          <!-- Espaçadores invisíveis para garantir largura mínima e evitar sobreposição dos marcos -->
          <div class="tl-spacers" aria-hidden="true">
            <div class="tl-mk-spacer">{{ seg.startLabel }}<br>{{ seg.startTime }}</div>
            <div *ngIf="isLast" class="tl-mk-spacer tl-mk-spacer--end">{{ seg.endLabel }}<br>{{ seg.endTime }}</div>
          </div>

          <!-- Marco de início -->
          <div class="tl-marker tl-marker--start" [class.tl-marker--first]="isFirst">
            <span class="tl-mk-lbl">{{ seg.startLabel }}</span>
            <span class="tl-mk-dt">
              <span class="tl-mk-time">{{ splitTimeDate(seg.startTime).time }}</span>
              <span class="tl-mk-date" *ngIf="splitTimeDate(seg.startTime).date">{{ splitTimeDate(seg.startTime).date }}</span>
            </span>
          </div>

          <!-- Marco de fim (apenas no último segmento) -->
          <div *ngIf="isLast" class="tl-marker tl-marker--end">
            <span class="tl-mk-lbl">{{ seg.endLabel }}</span>
            <span class="tl-mk-dt">
              <span class="tl-mk-time">{{ splitTimeDate(seg.endTime).time }}</span>
              <span class="tl-mk-date" *ngIf="splitTimeDate(seg.endTime).date">{{ splitTimeDate(seg.endTime).date }}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .tl-container {
      margin: 0.45rem 0 2.55rem;
      padding: 0 2px;
      position: relative;
      font-family: inherit;
    }
    .tl-bar {
      display: flex;
      width: 100%;
      align-items: flex-end;
    }
    .tl-seg {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 7px;
      min-width: max(84px, max-content);
      font-variant-numeric: tabular-nums;
      --tl-text: #1e3a8a;
      --tl-node: #2563eb;
      --tl-pill-bg: rgba(37, 99, 235, 0.09);
      --tl-track: linear-gradient(90deg, #3b82f6, #2563eb);
    }
    .tl-seg--interval {
      --tl-text: #166534;
      --tl-node: #16a34a;
      --tl-pill-bg: rgba(22, 163, 74, 0.11);
      --tl-track: repeating-linear-gradient(-45deg, #22c55e, #22c55e 4px, #86efac 4px, #86efac 8px);
    }
    .tl-seg--interval-alarm {
      --tl-text: #9f1239;
      --tl-node: #c0122d;
      --tl-pill-bg: rgba(192, 18, 45, 0.1);
      --tl-track: repeating-linear-gradient(-45deg, #e11d48, #e11d48 4px, #fda4af 4px, #fda4af 8px);
    }
    .tl-seg--idle {
      --tl-text: #92400e;
      --tl-node: #d97706;
      --tl-pill-bg: rgba(217, 119, 6, 0.12);
      --tl-track: linear-gradient(90deg, #f59e0b, #d97706);
    }
    .tl-seg--alarm {
      --tl-text: #9f1239;
      --tl-node: #c0122d;
      --tl-pill-bg: rgba(192, 18, 45, 0.1);
      --tl-track: linear-gradient(90deg, #e11d48, #c0122d);
    }

    .tl-top {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-wrap: wrap;
      gap: 4px;
      padding: 0 8px;
      color: var(--tl-text);
      white-space: nowrap;
      line-height: 1.15;
    }
    .tl-name {
      font-size: 0.72rem;
      font-weight: 700;
    }
    .tl-dur {
      font-size: 0.66rem;
      font-weight: 800;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--tl-pill-bg);
      color: var(--tl-text);
    }
    .tl-sub {
      font-size: 0.62rem;
      font-weight: 700;
      opacity: 0.85;
    }

    .tl-track {
      position: relative;
      height: 8px;
      width: 100%;
      background: var(--tl-track);
      transition: filter 150ms ease, transform 150ms ease;
    }
    .tl-seg:first-child .tl-track {
      border-top-left-radius: 999px;
      border-bottom-left-radius: 999px;
    }
    .tl-seg:last-child .tl-track {
      border-top-right-radius: 999px;
      border-bottom-right-radius: 999px;
    }
    .tl-seg:hover .tl-track {
      filter: brightness(1.08);
    }

    .tl-node {
      position: absolute;
      top: 50%;
      transform: translateY(-50%);
      width: 10px;
      height: 10px;
      border-radius: 999px;
      background: #ffffff;
      border: 2.5px solid var(--tl-node);
      box-shadow: 0 0 0 2px #ffffff;
      z-index: 4;
    }
    .tl-node--start { left: -5px; }
    .tl-node--first { left: 0; }
    .tl-node--end { right: 0; }

    .tl-spacers {
      display: flex;
      width: 100%;
      justify-content: space-between;
      height: 0;
      visibility: hidden;
      overflow: hidden;
    }
    .tl-mk-spacer {
      font-size: 0.64rem;
      font-weight: 700;
      line-height: 1.25;
      white-space: nowrap;
      padding-right: 10px;
    }
    .tl-mk-spacer--end {
      padding-right: 0;
      padding-left: 18px;
    }

    .tl-marker {
      position: absolute;
      top: 100%;
      margin-top: 8px;
      display: flex;
      flex-direction: column;
      line-height: 1.2;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .tl-marker::before {
      content: '';
      position: absolute;
      top: -8px;
      left: 4px;
      width: 1px;
      height: 6px;
      background: #cbd5e1;
    }
    .tl-marker--start { left: -5px; }
    .tl-marker--first { left: 0; }
    .tl-marker--end {
      right: 0;
      align-items: flex-end;
      text-align: right;
    }
    .tl-marker--end::before {
      left: auto;
      right: 4px;
    }
    .tl-mk-lbl {
      font-size: 0.62rem;
      font-weight: 600;
      color: #64748b;
    }
    .tl-mk-dt {
      display: inline-flex;
      align-items: baseline;
      gap: 3px;
    }
    .tl-mk-time {
      font-size: 0.67rem;
      font-weight: 800;
      color: #0f172a;
    }
    .tl-mk-date {
      font-size: 0.59rem;
      font-weight: 500;
      color: #94a3b8;
    }
  `],
})
export class TimelineVisualComponent implements OnInit, OnChanges {
  @Input() ev: any;
  @Input() hidePartida = false;
  @Input() trimToACaminho = false;
  @Input() startAt?: 'a_caminho' | 'no_local';
  @Input() endAt?: 'despachada' | 'liberada';

  segments: TimelineSegment[] = [];
  visuals: TimelineSegmentVisual[] = [];

  private static readonly IDLE_LABELS = new Set([
    'Sem OS', 'Desl. Intervalo | Sem OS', 'Partida', '1º Desloc.', 'Deslocamento p/OS', 'Antes Log Off',
  ]);

  ngOnInit(): void {
    this.rebuild();
  }

  ngOnChanges(): void {
    this.rebuild();
  }

  private rebuild(): void {
    if (!this.ev) { this.segments = []; this.visuals = []; return; }
    this.segments = buildTimelineSegments(this.ev, this.hidePartida ?? false, this.trimToACaminho ?? false, this.startAt, this.endAt);
    this.visuals = this.segments.map((seg) => resolveTimelineSegmentVisual(seg, this.ev, this.resolveTone(seg)));
  }

  private resolveTone(seg: TimelineSegment): TimelineSegmentTone {
    if (seg.isInterval) return this.isIntervalAlarm(seg) ? 'interval-alarm' : 'interval';
    if (this.isIdleHighSegment(seg) || this.isRepairAlarmSegment(seg) || this.isLoginAlarmSegment(seg)) return 'alarm';
    if (this.isIdleSegment(seg)) return 'idle';
    return 'normal';
  }

  getFlexGrow(durationMin: number): number {
    return tlFlexGrow(durationMin);
  }

  splitTimeDate(raw?: string): { time: string; date: string } {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) return { time: '', date: '' };
    const idx = trimmed.indexOf(' ');
    if (idx === -1) return { time: trimmed, date: '' };
    return { time: trimmed.slice(0, idx), date: trimmed.slice(idx + 1).trim() };
  }

  segmentToneClass(seg: TimelineSegment): string {
    if (seg.isInterval) {
      return this.isIntervalAlarm(seg) ? 'tl-seg--interval-alarm' : 'tl-seg--interval';
    }
    if (this.isIdleHighSegment(seg) || this.isRepairAlarmSegment(seg) || this.isLoginAlarmSegment(seg)) {
      return 'tl-seg--alarm';
    }
    if (this.isIdleSegment(seg)) {
      return 'tl-seg--idle';
    }
    return '';
  }

  isIdleSegment(seg: TimelineSegment): boolean {
    return (
      TimelineVisualComponent.IDLE_LABELS.has(seg.label) ||
      seg.label.startsWith('1º Desp.') ||
      seg.label.startsWith('2º Desp.') ||
      !!seg.isAnomaly
    ) && seg.label !== 'Deslocamento p/OS';
  }

  isIdleHighSegment(seg: TimelineSegment): boolean {
    return (
      ((TimelineVisualComponent.IDLE_LABELS.has(seg.label) ||
        seg.label.startsWith('1º Desp.') ||
        seg.label.startsWith('2º Desp.') ||
        !!seg.isAnomaly) &&
        (seg.flags?.length ?? 0) > 0) ||
      ((seg.label === 'Retorno a base' || seg.label === 'Retorno Vazio' || seg.label === 'Log In') &&
        (seg.flags?.length ?? 0) > 0)
    );
  }

  isRepairAlarmSegment(seg: TimelineSegment): boolean {
    return seg.label === 'Reparo' && (seg.flags?.length ?? 0) > 0;
  }

  isLoginAlarmSegment(seg: TimelineSegment): boolean {
    return seg.label === 'Log In' && (seg.flags?.length ?? 0) > 0;
  }

  isIntervalAlarm(seg: TimelineSegment): boolean {
    if (!seg.isInterval) return false;
    if (seg.flags && seg.flags.length > 0) return true;
    if (this.ev?.flags?.includes('intervalo_por_ultimo')) return true;
    if (
      this.ev?.fim_intervalo &&
      (this.ev?.retorno_excedente_details?.from === this.ev?.fim_intervalo ||
        this.ev?.fim_intervalo === this.ev?.liberada)
    ) {
      return true;
    }
    return false;
  }
}
