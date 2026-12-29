import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, HostListener, Input, Output, signal } from '@angular/core';

export interface AnalyticDisplayOptions {
  contrastarTipo?: boolean;
  detalharBases?: boolean;
  mediaGlobal: boolean;
  mediaParceira: boolean;
  mediaPropria: boolean;
}

@Component({
  selector: 'app-display-options-dropdown',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="rf-dd-wrap">
      <button type="button" class="rf-green-btn" [class.rf-green-btn--active]="activeCount > 0" (click)="toggleOpen($event)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>
        <span>Exibição</span>
        <span class="rf-count-badge" *ngIf="activeCount > 0">{{ activeCount }}</span>
        <svg class="rf-chip-arrow" [class.rf-chip-arrow--open]="open()" viewBox="0 0 12 12" fill="none">
          <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>

      <div class="rf-dropdown" *ngIf="open()" (click)="$event.stopPropagation()">
        <div class="rf-dropdown-list">
          <div class="rf-section-label">Quebra das Linhas</div>
          <button
            type="button"
            class="rf-dropdown-option"
            [class.rf-dropdown-option-active]="!!options.contrastarTipo"
            (click)="toggleOption('contrastarTipo', !options.contrastarTipo)">
            <span class="rf-opt-check">
              <svg *ngIf="options.contrastarTipo" viewBox="0 0 12 12" fill="none">
                <path d="M2.5 6.2L5 8.7L9.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </span>
            <span>Contrastar Própria × Parceira</span>
          </button>

          <button
            type="button"
            class="rf-dropdown-option"
            [class.rf-dropdown-option-active]="!!options.detalharBases"
            (click)="toggleOption('detalharBases', !options.detalharBases)">
            <span class="rf-opt-check">
              <svg *ngIf="options.detalharBases" viewBox="0 0 12 12" fill="none">
                <path d="M2.5 6.2L5 8.7L9.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </span>
            <span>Detalhar por Base</span>
          </button>

          <div class="rf-section-divider"></div>
          <div class="rf-section-label">Linhas de Referência</div>

          <div class="rf-group-header">
            <button
              type="button"
              class="rf-expand-btn"
              (click)="mediasExpanded.set(!mediasExpanded())"
              [attr.aria-expanded]="mediasExpanded()"
              title="Expandir/Encolher Médias">
              <svg class="rf-expand-arrow" [class.rf-expand-arrow--open]="mediasExpanded()" viewBox="0 0 12 12" fill="none">
                <path d="M4.5 2.5L8 6L4.5 9.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </button>

            <button
              type="button"
              class="rf-dropdown-option rf-group-option"
              [class.rf-dropdown-option-active]="allMediasSelected"
              [class.rf-dropdown-option-partial]="someMediasSelected"
              (click)="toggleAllMedias(!allMediasSelected)">
              <span class="rf-opt-check">
                <svg *ngIf="allMediasSelected" viewBox="0 0 12 12" fill="none">
                  <path d="M2.5 6.2L5 8.7L9.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <svg *ngIf="someMediasSelected" viewBox="0 0 12 12" fill="none">
                  <path d="M3 6H9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
                </svg>
              </span>
              <span>Médias</span>
            </button>
          </div>

          <div class="rf-group-children" *ngIf="mediasExpanded()">
            <button
              type="button"
              class="rf-dropdown-option"
              [class.rf-dropdown-option-active]="options.mediaGlobal"
              (click)="toggleOption('mediaGlobal', !options.mediaGlobal)">
              <span class="rf-opt-check">
                <svg *ngIf="options.mediaGlobal" viewBox="0 0 12 12" fill="none">
                  <path d="M2.5 6.2L5 8.7L9.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </span>
              <span class="rf-opt-dot" style="background: #1e293b"></span>
              <span>Média Global</span>
            </button>

            <button
              type="button"
              class="rf-dropdown-option"
              [class.rf-dropdown-option-active]="options.mediaParceira"
              (click)="toggleOption('mediaParceira', !options.mediaParceira)">
              <span class="rf-opt-check">
                <svg *ngIf="options.mediaParceira" viewBox="0 0 12 12" fill="none">
                  <path d="M2.5 6.2L5 8.7L9.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </span>
              <span class="rf-opt-dot" style="background: #9333ea"></span>
              <span>Média Parceira</span>
            </button>

            <button
              type="button"
              class="rf-dropdown-option"
              [class.rf-dropdown-option-active]="options.mediaPropria"
              (click)="toggleOption('mediaPropria', !options.mediaPropria)">
              <span class="rf-opt-check">
                <svg *ngIf="options.mediaPropria" viewBox="0 0 12 12" fill="none">
                  <path d="M2.5 6.2L5 8.7L9.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </span>
              <span class="rf-opt-dot" style="background: #0284c7"></span>
              <span>Média Própria</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .rf-dd-wrap {
      position: relative;
      display: inline-block;
    }
    .rf-green-btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      height: 36px;
      padding: 0 14px;
      border-radius: 10px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #1e293b;
      font-family: inherit;
      font-size: 0.8rem;
      font-weight: 600;
      letter-spacing: normal;
      text-transform: none;
      cursor: pointer;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
      transition: background 140ms ease, border-color 140ms ease, color 140ms ease;
      white-space: nowrap;
    }
    .rf-green-btn:hover {
      background: #f8fafc;
      border-color: #94a3b8;
      color: #0f172a;
    }
    .rf-green-btn--active {
      border-color: #93c5fd;
      background: #f8fbff;
      color: #1d4ed8;
    }
    .rf-count-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      border-radius: 999px;
      background: #dbeafe;
      color: #1d4ed8;
      font-size: 0.7rem;
      font-weight: 700;
    }
    .rf-chip-arrow {
      width: 10px;
      height: 10px;
      color: currentColor;
      transition: transform 0.18s;
      flex-shrink: 0;
    }
    .rf-chip-arrow--open {
      transform: rotate(180deg);
    }
    .rf-dropdown {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      min-width: 215px;
      max-height: 320px;
      display: flex;
      flex-direction: column;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: none;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.06);
      padding: 6px;
      z-index: 1200;
      animation: rfDropIn 0.14s ease;
    }
    @keyframes rfDropIn {
      from { opacity: 0; transform: translateY(-6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    .rf-dropdown-list {
      overflow-y: auto;
      overscroll-behavior: contain;
      flex: 1;
    }
    .rf-group-header {
      display: flex;
      align-items: center;
      gap: 2px;
    }
    .rf-expand-btn {
      width: 24px;
      height: 24px;
      border: none;
      background: transparent;
      color: var(--muted-strong, #64748b);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 6px;
      padding: 0;
      flex-shrink: 0;
      transition: background 0.1s;
    }
    .rf-expand-btn:hover {
      background: rgba(60, 40, 30, 0.06);
    }
    .rf-expand-arrow {
      width: 11px;
      height: 11px;
      transition: transform 0.16s;
    }
    .rf-expand-arrow--open {
      transform: rotate(90deg);
    }
    .rf-group-option {
      flex: 1;
      padding-left: 6px !important;
      font-weight: 600;
    }
    .rf-group-children {
      padding-left: 22px;
    }
    .rf-dropdown-option {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      border: none;
      background: transparent;
      padding: 7px 10px;
      font: inherit;
      font-size: 0.82rem;
      color: var(--text, #1e1a17);
      cursor: pointer;
      border-radius: 8px;
      transition: background 0.1s;
      text-align: left;
    }
    .rf-dropdown-option:hover {
      background: rgba(60, 40, 30, 0.06);
    }
    .rf-dropdown-option-active {
      font-weight: 700;
      color: var(--accent, #c0122d);
    }
    .rf-opt-check {
      display: inline-flex;
      width: 14px;
      height: 14px;
      color: transparent;
      flex-shrink: 0;
      border: 1px solid var(--border, #d8d0c7);
      border-radius: 3px;
      align-items: center;
      justify-content: center;
      transition: all 0.2s;
    }
    .rf-dropdown-option-active .rf-opt-check,
    .rf-dropdown-option-partial .rf-opt-check {
      background: var(--accent, #c0122d);
      border-color: var(--accent, #c0122d);
      color: white;
    }
    .rf-opt-check svg {
      width: 11px;
      height: 11px;
    }
    .rf-opt-dot {
      width: 7px;
      height: 7px;
      border-radius: 2px;
      display: inline-block;
      flex-shrink: 0;
    }
    .rf-section-label {
      font-size: 0.68rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted-strong, #64748b);
      padding: 4px 10px 2px;
    }
    .rf-section-divider {
      height: 1px;
      background: var(--border, #e5e7eb);
      margin: 5px 8px;
    }
  `],
})
export class DisplayOptionsDropdownComponent {
  @Input() options: AnalyticDisplayOptions = {
    contrastarTipo: false,
    detalharBases: false,
    mediaGlobal: false,
    mediaParceira: false,
    mediaPropria: false,
  };
  @Output() optionsChange = new EventEmitter<AnalyticDisplayOptions>();

  protected readonly open = signal(false);
  protected readonly mediasExpanded = signal(true);

  constructor(private readonly elRef: ElementRef<HTMLElement>) {}

  protected get mediaActiveCount(): number {
    return (this.options.mediaGlobal ? 1 : 0)
      + (this.options.mediaParceira ? 1 : 0)
      + (this.options.mediaPropria ? 1 : 0);
  }

  protected get activeCount(): number {
    return this.mediaActiveCount
      + (this.options.contrastarTipo ? 1 : 0)
      + (this.options.detalharBases ? 1 : 0);
  }

  protected get allMediasSelected(): boolean {
    return this.options.mediaGlobal && this.options.mediaParceira && this.options.mediaPropria;
  }

  protected get someMediasSelected(): boolean {
    return this.mediaActiveCount > 0 && !this.allMediasSelected;
  }

  protected toggleOpen(event: MouseEvent): void {
    event.stopPropagation();
    this.open.set(!this.open());
  }

  protected toggleAllMedias(checked: boolean): void {
    this.optionsChange.emit({
      ...this.options,
      mediaGlobal: checked,
      mediaParceira: checked,
      mediaPropria: checked,
    });
  }

  protected toggleOption(key: keyof AnalyticDisplayOptions, checked: boolean): void {
    this.optionsChange.emit({
      ...this.options,
      [key]: checked,
    });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.elRef.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }
}
