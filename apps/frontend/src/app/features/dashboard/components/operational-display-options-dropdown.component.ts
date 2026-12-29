// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, HostListener, Input, Output, signal } from '@angular/core';

export type OperationalOsExpansionMode = 'default' | 'red_flags' | 'all' | 'first_only' | 'last_only';

export interface OperationalDisplayOptions {
  hiddenKpis: string[];
  osExpansionMode: OperationalOsExpansionMode;
  showExecutiveSummary: boolean;
  showScorecard: boolean;
  showActionPlan: boolean;
}

export function createDefaultOperationalDisplayOptions(): OperationalDisplayOptions {
  return {
    hiddenKpis: [],
    osExpansionMode: 'default',
    showExecutiveSummary: true,
    showScorecard: true,
    showActionPlan: true,
  };
}

@Component({
  selector: 'app-operational-display-options-dropdown',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="rf-dd-wrap">
      <button type="button" class="rf-green-btn" [class.rf-green-btn--active]="activeCustomCount > 0" (click)="toggleOpen($event)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>
        <span>Exibição</span>
        <span class="rf-count-badge" *ngIf="activeCustomCount > 0">{{ activeCustomCount }}</span>
        <svg class="rf-chip-arrow" [class.rf-chip-arrow--open]="open()" viewBox="0 0 12 12" fill="none">
          <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>

      <div class="rf-dropdown" *ngIf="open()" (click)="$event.stopPropagation()">
        <div class="rf-dropdown-list">
          <!-- Bloco 1: KPIs Visíveis -->
          <div class="rf-group-header">
            <button type="button" class="rf-expand-btn" (click)="kpisExpanded.set(!kpisExpanded())" [attr.aria-expanded]="kpisExpanded()" title="Expandir/Encolher KPIs">
              <svg class="rf-expand-arrow" [class.rf-expand-arrow--open]="kpisExpanded()" viewBox="0 0 12 12" fill="none">
                <path d="M4.5 2.5L8 6L4.5 9.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </button>
            <button type="button" class="rf-dropdown-option rf-group-option"
              [class.rf-dropdown-option-active]="allKpisSelected"
              [class.rf-dropdown-option-partial]="someKpisSelected"
              (click)="toggleAllKpis(!allKpisSelected)">
              <span class="rf-opt-check">
                <svg *ngIf="allKpisSelected" viewBox="0 0 12 12" fill="none"><path d="M2.5 6.2L5 8.7L9.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
                <svg *ngIf="someKpisSelected" viewBox="0 0 12 12" fill="none"><path d="M3 6H9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
              </span>
              <span>KPIs ({{ visibleKpiCount }}/{{ availableKpis.length }})</span>
            </button>
          </div>
          <div class="rf-group-children" *ngIf="kpisExpanded()">
            <button type="button" class="rf-dropdown-option" *ngFor="let kpi of availableKpis"
              [class.rf-dropdown-option-active]="isKpiVisible(kpi)"
              (click)="toggleKpi(kpi)">
              <span class="rf-opt-check">
                <svg *ngIf="isKpiVisible(kpi)" viewBox="0 0 12 12" fill="none"><path d="M2.5 6.2L5 8.7L9.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </span>
              <span>{{ kpi }}</span>
            </button>
          </div>

          <div class="rf-sep"></div>

          <!-- Bloco 2: Exibição de OS nas Evidências -->
          <div class="rf-sec-label">Evidências de OS</div>
          <button type="button" class="rf-dropdown-option" *ngFor="let m of osModes"
            [class.rf-dropdown-option-active]="options.osExpansionMode === m.value"
            (click)="setOsMode(m.value)">
            <span class="rf-opt-radio"><span class="rf-opt-radio-dot" *ngIf="options.osExpansionMode === m.value"></span></span>
            <span class="rf-opt-text">
              <span>{{ m.label }}</span>
              <small class="rf-opt-hint" *ngIf="m.hint">{{ m.hint }}</small>
            </span>
          </button>

          <div class="rf-sep"></div>

          <!-- Bloco 3: Seções do Relatório -->
          <div class="rf-sec-label">Seções do Relatório</div>
          <button type="button" class="rf-dropdown-option" [class.rf-dropdown-option-active]="options.showExecutiveSummary" (click)="toggleSection('showExecutiveSummary')">
            <span class="rf-opt-check"><svg *ngIf="options.showExecutiveSummary" viewBox="0 0 12 12" fill="none"><path d="M2.5 6.2L5 8.7L9.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
            <span>Resumo Executivo</span>
          </button>
          <button type="button" class="rf-dropdown-option" [class.rf-dropdown-option-active]="options.showScorecard" (click)="toggleSection('showScorecard')">
            <span class="rf-opt-check"><svg *ngIf="options.showScorecard" viewBox="0 0 12 12" fill="none"><path d="M2.5 6.2L5 8.7L9.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
            <span>Scorecard / Ranking</span>
          </button>
          <button type="button" class="rf-dropdown-option" [class.rf-dropdown-option-active]="options.showActionPlan" (click)="toggleSection('showActionPlan')">
            <span class="rf-opt-check"><svg *ngIf="options.showActionPlan" viewBox="0 0 12 12" fill="none"><path d="M2.5 6.2L5 8.7L9.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
            <span>Plano de Ação</span>
          </button>

          <ng-container *ngIf="activeCustomCount > 0">
            <div class="rf-sep"></div>
            <button type="button" class="rf-reset-btn" (click)="resetDefaults()">↺ Restaurar padrão</button>
          </ng-container>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .rf-dd-wrap { position: relative; display: inline-block; }
    .rf-green-btn {
      display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 14px; border-radius: 10px;
      border: 1px solid #cbd5e1; background: #ffffff; color: #1e293b;
      font-family: inherit; font-size: 0.8rem; font-weight: 600; cursor: pointer;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
      transition: background 140ms ease, border-color 140ms ease, color 140ms ease; white-space: nowrap;
    }
    .rf-green-btn:hover { background: #f8fafc; border-color: #94a3b8; color: #0f172a; }
    .rf-green-btn--active { border-color: #93c5fd; background: #f8fbff; color: #1d4ed8; }
    .rf-count-badge {
      display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px;
      padding: 0 5px; border-radius: 999px; background: #dbeafe; color: #1d4ed8; font-size: 0.7rem; font-weight: 700;
    }
    .rf-chip-arrow { width: 10px; height: 10px; color: currentColor; transition: transform 0.18s; flex-shrink: 0; }
    .rf-chip-arrow--open { transform: rotate(180deg); }
    .rf-dropdown {
      position: absolute; top: calc(100% + 6px); right: 0; min-width: 265px; max-height: 440px;
      display: flex; flex-direction: column; background: rgba(255, 255, 255, 0.98);
      backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.14), 0 2px 8px rgba(0, 0, 0, 0.06);
      padding: 6px; z-index: 1200; animation: rfDropIn 0.14s ease;
    }
    @keyframes rfDropIn { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }
    .rf-dropdown-list { display: flex; flex-direction: column; gap: 2px; overflow-y: auto; }
    .rf-group-header { display: flex; align-items: center; gap: 2px; }
    .rf-expand-btn {
      width: 22px; height: 26px; display: inline-flex; align-items: center; justify-content: center;
      border: none; background: transparent; color: #64748b; border-radius: 6px; cursor: pointer; padding: 0; flex-shrink: 0;
    }
    .rf-expand-btn:hover { background: rgba(15, 23, 42, 0.06); color: #0f172a; }
    .rf-expand-arrow { width: 11px; height: 11px; transition: transform 0.16s ease; }
    .rf-expand-arrow--open { transform: rotate(90deg); }
    .rf-group-option { flex: 1; font-weight: 600; }
    .rf-group-children { display: flex; flex-direction: column; gap: 2px; padding-left: 20px; }
    .rf-dropdown-option {
      display: flex; align-items: center; gap: 8px; width: 100%; border: none; background: transparent;
      color: #1e293b; font: inherit; font-size: 0.77rem; text-align: left; padding: 6px 8px;
      border-radius: 7px; cursor: pointer; transition: background 0.12s ease;
    }
    .rf-dropdown-option:hover { background: rgba(15, 23, 42, 0.05); }
    .rf-dropdown-option-active { color: #0f172a; font-weight: 600; }
    .rf-opt-check {
      width: 14px; height: 14px; border-radius: 4px; border: 1.5px solid #cbd5e1;
      display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
      background: #fff; color: #fff;
    }
    .rf-dropdown-option-active .rf-opt-check, .rf-dropdown-option-partial .rf-opt-check {
      background: #15803d; border-color: #15803d;
    }
    .rf-opt-check svg { width: 10px; height: 10px; }
    .rf-opt-radio {
      width: 14px; height: 14px; border-radius: 999px; border: 1.5px solid #cbd5e1;
      display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; background: #fff;
    }
    .rf-dropdown-option-active .rf-opt-radio { border-color: #15803d; }
    .rf-opt-radio-dot { width: 7px; height: 7px; border-radius: 999px; background: #15803d; }
    .rf-opt-text { display: flex; flex-direction: column; line-height: 1.25; }
    .rf-opt-hint { font-size: 0.66rem; font-weight: 400; color: #64748b; }
    .rf-sec-label { font-size: 0.67rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; padding: 4px 8px 2px; }
    .rf-sep { height: 1px; background: #e2e8f0; margin: 4px 4px; }
    .rf-reset-btn {
      width: 100%; border: none; background: rgba(192, 18, 45, 0.07); color: #b91c1c;
      font: inherit; font-size: 0.74rem; font-weight: 600; padding: 6px 8px; border-radius: 7px; cursor: pointer;
    }
    .rf-reset-btn:hover { background: rgba(192, 18, 45, 0.14); }
  `],
})
export class OperationalDisplayOptionsDropdownComponent {
  @Input() availableKpis: string[] = [];
  @Input() options: OperationalDisplayOptions = createDefaultOperationalDisplayOptions();
  @Output() optionsChange = new EventEmitter<OperationalDisplayOptions>();

  protected readonly open = signal(false);
  protected readonly kpisExpanded = signal(true);

  protected readonly osModes: Array<{ value: OperationalOsExpansionMode; label: string; hint?: string }> = [
    { value: 'default', label: 'Padrão (Top 3 com alertas)' },
    { value: 'red_flags', label: 'Expandir todas com Red Flags' },
    { value: 'all', label: 'Expandir todas as OS', hint: 'Inclui OS normais (PDF maior)' },
    { value: 'first_only', label: 'Apenas as 1ªs OS do dia', hint: 'Com intervalo na timeline se houver' },
    { value: 'last_only', label: 'Apenas as últimas OS do dia', hint: 'Com intervalo na timeline se houver' },
  ];

  constructor(private readonly elRef: ElementRef<HTMLElement>) {}

  protected get visibleKpiCount(): number {
    return this.availableKpis.filter((k) => !this.options.hiddenKpis.includes(k)).length;
  }

  protected get allKpisSelected(): boolean {
    return this.availableKpis.length > 0 && this.visibleKpiCount === this.availableKpis.length;
  }

  protected get someKpisSelected(): boolean {
    return this.visibleKpiCount > 0 && this.visibleKpiCount < this.availableKpis.length;
  }

  protected get activeCustomCount(): number {
    let n = this.options.hiddenKpis.length;
    if (this.options.osExpansionMode !== 'default') n += 1;
    if (!this.options.showExecutiveSummary) n += 1;
    if (!this.options.showScorecard) n += 1;
    if (!this.options.showActionPlan) n += 1;
    return n;
  }

  protected isKpiVisible(kpi: string): boolean {
    return !this.options.hiddenKpis.includes(kpi);
  }

  protected toggleOpen(event: MouseEvent): void {
    event.stopPropagation();
    this.open.set(!this.open());
  }

  protected toggleAllKpis(selectAll: boolean): void {
    this.optionsChange.emit({
      ...this.options,
      hiddenKpis: selectAll ? [] : [...this.availableKpis],
    });
  }

  protected toggleKpi(kpi: string): void {
    const hidden = new Set(this.options.hiddenKpis);
    if (hidden.has(kpi)) hidden.delete(kpi);
    else hidden.add(kpi);
    this.optionsChange.emit({ ...this.options, hiddenKpis: [...hidden] });
  }

  protected setOsMode(mode: OperationalOsExpansionMode): void {
    this.optionsChange.emit({ ...this.options, osExpansionMode: mode });
  }

  protected toggleSection(key: 'showExecutiveSummary' | 'showScorecard' | 'showActionPlan'): void {
    this.optionsChange.emit({ ...this.options, [key]: !this.options[key] });
  }

  protected resetDefaults(): void {
    this.optionsChange.emit(createDefaultOperationalDisplayOptions());
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.open()) return;
    if (!this.elRef.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }
}
