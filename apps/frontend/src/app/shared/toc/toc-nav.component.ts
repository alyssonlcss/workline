// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import {
  ChangeDetectionStrategy,
  Component,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';

interface TocEntry {
  id: string;
  label: string;
  kind: 'top' | 'kpi' | 'bottom';
  groupBreakBefore?: boolean;
  groupBreakAfter?: boolean;
}

const TOP_SECTION = { id: 'rpt-exec-summary', label: 'Painel Gerencial' };

const BOTTOM_SECTIONS: Array<{ id: string; label: string }> = [
  { id: 'rpt-scorecard', label: 'Ranking' },
  { id: 'rpt-deviations', label: 'Desvios' },
  { id: 'rpt-action-plan', label: 'Plano de Ação' },
];

@Component({
  selector: 'app-toc-nav',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="ds-toc" aria-label="Navegação inteligente por KPIs" *ngIf="entries().length > 0">
      <div class="ds-toc-track">
        <div class="ds-toc-progress" [style.height.%]="progressPct()"></div>
        <button
          *ngFor="let entry of entries(); let i = index"
          type="button"
          class="ds-toc-item"
          [class.ds-toc-active]="activeId() === entry.id"
          [class.ds-toc-clicked]="clickedId() === entry.id"
          [class.ds-toc-aux]="entry.kind !== 'kpi'"
          [class.ds-toc-gap-before]="entry.groupBreakBefore"
          [class.ds-toc-gap-after]="entry.groupBreakAfter"
          [attr.aria-label]="entry.label"
          [attr.aria-current]="activeId() === entry.id ? 'true' : null"
          (click)="scrollTo(entry.id)">
          <span class="ds-toc-dot"></span>
          <span class="ds-toc-tooltip">{{ entry.label }}</span>
        </button>
      </div>
    </nav>
  `,
  styles: [`
    .ds-toc {
      position: fixed;
      right: 16px;
      top: 50%;
      transform: translateY(-50%);
      z-index: 200;
    }

    .ds-toc-track {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0;
      position: relative;
    }

    .ds-toc-track::before {
      content: '';
      position: absolute;
      left: 50%;
      top: 14px;
      bottom: 14px;
      transform: translateX(-50%);
      width: 2px;
      background: rgba(15, 23, 42, 0.14);
      border-radius: 2px;
      z-index: 0;
    }

    .ds-toc-progress {
      position: absolute;
      left: 50%;
      top: 14px;
      transform: translateX(-50%);
      width: 2px;
      max-height: calc(100% - 28px);
      background: linear-gradient(180deg, #3b82f6, #1e40af);
      border-radius: 2px;
      z-index: 0;
      transition: height 180ms ease-out;
      pointer-events: none;
    }

    .ds-toc-item {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      background: transparent;
      border: none;
      cursor: pointer;
      padding: 12px 4px;
      z-index: 1;
    }

    /* KPIs em destaque: círculos maiores e nítidos */
    .ds-toc-dot {
      display: block;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #94a3b8;
      border: 2px solid #ffffff;
      box-shadow: 0 0 0 1.5px rgba(37, 99, 235, 0.28);
      transition: background 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
      flex-shrink: 0;
    }

    /* Seções auxiliares (Painel Gerencial, Ranking, Desvios, Plano de Ação):
       traço horizontal discreto para deixar os KPIs em maior destaque */
    .ds-toc-aux {
      padding: 13px 4px;
    }

    .ds-toc-aux .ds-toc-dot {
      width: 11px;
      height: 4px;
      border-radius: 999px;
      background: #cbd5e1;
      border: 1px solid #ffffff;
      box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.14);
    }

    .ds-toc-gap-before { margin-top: 12px; }
    .ds-toc-gap-after { margin-bottom: 12px; }

    .ds-toc-item:hover .ds-toc-dot {
      background: #1d4ed8;
      transform: scale(1.3);
      box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.24);
    }

    .ds-toc-aux:hover .ds-toc-dot {
      background: #475569;
      transform: scale(1.25);
      box-shadow: 0 0 0 2px rgba(71, 85, 105, 0.2);
    }

    .ds-toc-active .ds-toc-dot {
      background: #2563eb;
      transform: scale(1.45);
      box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.25);
    }

    .ds-toc-aux.ds-toc-active .ds-toc-dot {
      background: #334155;
      transform: scaleX(1.35) scaleY(1.25);
      box-shadow: 0 0 0 3px rgba(51, 65, 85, 0.22);
    }

    .ds-toc-clicked .ds-toc-dot {
      animation: tocPulse 520ms ease-out;
    }

    @keyframes tocPulse {
      0% { box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.55); transform: scale(1.6); }
      70% { box-shadow: 0 0 0 10px rgba(37, 99, 235, 0); transform: scale(1.45); }
      100% { box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.22); transform: scale(1.45); }
    }

    .ds-toc-tooltip {
      position: absolute;
      right: calc(100% + 10px);
      top: 50%;
      transform: translateY(-50%) translateX(6px);
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(8px);
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 4px 10px;
      font-size: 11.5px;
      font-weight: 700;
      color: #1e293b;
      white-space: nowrap;
      box-shadow: 0 3px 12px rgba(15, 23, 42, 0.1);
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.18s ease, transform 0.18s ease, background 0.18s ease, border-color 0.18s ease;
    }

    .ds-toc-tooltip::after {
      content: '';
      position: absolute;
      left: 100%;
      top: 50%;
      transform: translateY(-50%);
      border: 5px solid transparent;
      border-left-color: rgba(255, 255, 255, 0.96);
    }

    .ds-toc-tooltip::before {
      content: '';
      position: absolute;
      left: 100%;
      top: 50%;
      transform: translateY(-50%);
      border: 6px solid transparent;
      border-left-color: #cbd5e1;
      margin-left: 1px;
    }

    /* Balãozinho do KPI ativo sempre visível durante o scroll */
    .ds-toc-active .ds-toc-tooltip {
      opacity: 1;
      transform: translateY(-50%) translateX(0);
      background: #1e40af;
      border-color: #1e40af;
      color: #ffffff;
      box-shadow: 0 4px 14px rgba(30, 64, 175, 0.28);
    }

    .ds-toc-active .ds-toc-tooltip::after {
      border-left-color: #1e40af;
    }

    .ds-toc-active .ds-toc-tooltip::before {
      border-left-color: #1e40af;
    }

    /* Seções auxiliares ativas usam tom grafite mais discreto que o azul dos KPIs */
    .ds-toc-aux.ds-toc-active .ds-toc-tooltip {
      background: #334155;
      border-color: #334155;
      box-shadow: 0 3px 10px rgba(15, 23, 42, 0.22);
    }

    .ds-toc-aux.ds-toc-active .ds-toc-tooltip::after,
    .ds-toc-aux.ds-toc-active .ds-toc-tooltip::before {
      border-left-color: #334155;
    }

    /* Ao passar o mouse na barra, revela suavemente os demais balões para navegação rápida */
    .ds-toc-track:hover .ds-toc-tooltip {
      opacity: 0.42;
      transform: translateY(-50%) translateX(0);
    }

    .ds-toc-track:hover .ds-toc-active .ds-toc-tooltip,
    .ds-toc-item:hover .ds-toc-tooltip {
      opacity: 1;
      transform: translateY(-50%) translateX(0);
    }
  `],
})
export class TocNavComponent implements OnChanges, OnDestroy {
  @Input() kpis: Array<{ kpi: string }> = [];

  protected readonly entries = signal<TocEntry[]>([]);
  protected readonly activeId = signal<string>('');
  protected readonly clickedId = signal<string>('');
  protected readonly progressPct = signal<number>(0);

  private rafId: number | null = null;
  private lockUntil = 0;
  private clickPulseTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly timers: Array<ReturnType<typeof setTimeout>> = [];
  private scrollBound = false;

  private readonly onScroll = () => {
    if (this.rafId !== null) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.updateActiveFromScroll();
    });
  };

  constructor(private readonly zone: NgZone) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['kpis']) {
      this.scheduleScan();
    }
  }

  private scheduleScan(): void {
    this.clearTimers();
    const scan = () => this.rebuildEntries();
    scan();
    for (const delay of [150, 500, 1200]) {
      this.timers.push(setTimeout(scan, delay));
    }
    this.bindScroll();
  }

  private rebuildEntries(): void {
    const list: TocEntry[] = [];
    if (document.getElementById(TOP_SECTION.id)) {
      list.push({ id: TOP_SECTION.id, label: TOP_SECTION.label, kind: 'top', groupBreakAfter: true });
    }
    this.kpis.forEach((k, i) => list.push({ id: `kpi-${i}`, label: k.kpi, kind: 'kpi' }));
    let firstBottom = true;
    for (const extra of BOTTOM_SECTIONS) {
      if (document.getElementById(extra.id)) {
        list.push({ id: extra.id, label: extra.label, kind: 'bottom', groupBreakBefore: firstBottom });
        firstBottom = false;
      }
    }
    this.entries.set(list);
    this.updateActiveFromScroll();
  }

  private bindScroll(): void {
    if (this.scrollBound) return;
    this.scrollBound = true;
    this.zone.runOutsideAngular(() => {
      window.addEventListener('scroll', this.onScroll, { passive: true });
      window.addEventListener('resize', this.onScroll, { passive: true });
    });
  }

  private updateActiveFromScroll(): void {
    const list = this.entries();
    if (list.length === 0) return;

    const now = Date.now();
    const focalY = window.innerHeight * 0.28;
    let foundIdx = -1;

    for (let i = 0; i < list.length; i++) {
      const el = document.getElementById(list[i].id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top <= focalY) {
        foundIdx = i;
      } else {
        break;
      }
    }

    // Se ainda estamos acima da primeira seção, só destaca quando a primeira seção entra na tela
    let nextId = '';
    if (foundIdx >= 0) {
      nextId = list[foundIdx].id;
    } else {
      const firstEl = document.getElementById(list[0].id);
      if (firstEl && firstEl.getBoundingClientRect().top < window.innerHeight * 0.85) {
        nextId = list[0].id;
        foundIdx = 0;
      }
    }

    const pct = list.length > 1 && foundIdx >= 0 ? (foundIdx / (list.length - 1)) * 100 : 0;

    if (now >= this.lockUntil && nextId !== this.activeId()) {
      this.zone.run(() => this.activeId.set(nextId));
    }
    if (Math.abs(pct - this.progressPct()) >= 0.5) {
      this.zone.run(() => this.progressPct.set(pct));
    }
  }

  scrollTo(id: string): void {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    this.lockUntil = Date.now() + 700;
    this.activeId.set(id);
    const idx = this.entries().findIndex((e) => e.id === id);
    if (idx >= 0 && this.entries().length > 1) {
      this.progressPct.set((idx / (this.entries().length - 1)) * 100);
    }
    this.clickedId.set('');
    if (this.clickPulseTimer) clearTimeout(this.clickPulseTimer);
    requestAnimationFrame(() => {
      this.clickedId.set(id);
      this.clickPulseTimer = setTimeout(() => this.clickedId.set(''), 560);
    });
  }

  private clearTimers(): void {
    while (this.timers.length) clearTimeout(this.timers.pop()!);
  }

  ngOnDestroy(): void {
    this.clearTimers();
    if (this.clickPulseTimer) clearTimeout(this.clickPulseTimer);
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.scrollBound) {
      window.removeEventListener('scroll', this.onScroll);
      window.removeEventListener('resize', this.onScroll);
      this.scrollBound = false;
    }
  }
}
