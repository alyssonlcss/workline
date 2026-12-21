// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, TemplateRef } from '@angular/core';
import { type KpiDateGroup, splitKpiDateGroups } from '../../../shared/utils/kpi-date-groups.util';
import { getEvidenceColor } from '../../../shared/utils/timeline-segment.utils';

@Component({
  selector: 'app-kpi-date-groups-list',
  standalone: true,
  imports: [CommonModule],
  template: `
    <!-- Dias com red flags / desvios sempre acima -->
    <ng-container *ngFor="let grp of flaggedGroups; trackBy: trackByDateRef">
      <div class="ev-date-group-header">{{ grp.dateRef }}</div>
      <div class="osdia-ev-item"
           [class.osdia-ev-item--yellow]="evidenceColor(ev) === 'yellow'"
           [class.osdia-ev-item--green]="evidenceColor(ev) === 'green'"
           *ngFor="let ev of renderItems(grp)">
        <ng-container *ngTemplateOutlet="itemTemplate; context: { $implicit: ev }"></ng-container>
      </div>
      <ng-container *ngIf="grp.hiddenItems && grp.hiddenItems.length > 0">
        <button class="ev-ver-mais-btn team-ver-mais"
                *ngIf="!isExpanded(grp.dateRef)"
                [style.background]="verMaisGradient(grp.hiddenItems)"
                (click)="toggleDate.emit(grp.dateRef)">
          ▼ Ver mais {{ grp.hiddenItems.length }} OS
        </button>
        <button class="ev-ver-menos-btn team-ver-mais"
                *ngIf="isExpanded(grp.dateRef)"
                (click)="toggleDate.emit(grp.dateRef)">
          ▲ Mostrar menos
        </button>
      </ng-container>
    </ng-container>

    <!-- Bloco agrupador dos dias sem red flags / sem desvios (encolhido por padrão) -->
    <div class="ev-clean-days-block" [class.ev-clean-days-block--expanded]="cleanBlockExpanded" *ngIf="cleanGroups.length > 0">
      <button type="button"
              class="ev-clean-days-header"
              [attr.aria-expanded]="cleanBlockExpanded"
              (click)="toggleCleanBlock()">
        <span class="ev-clean-days-title">
          <span class="ev-clean-days-chevron">{{ cleanBlockExpanded ? '▾' : '▸' }}</span>
          ✓ Dias sem red flags / sem desvios
        </span>
        <span class="ev-clean-days-count">{{ cleanGroups.length }} {{ cleanGroups.length === 1 ? 'dia' : 'dias' }}</span>
      </button>
      <div class="ev-clean-days-list" *ngIf="cleanBlockExpanded">
        <div class="ev-clean-day-item" *ngFor="let grp of cleanGroups; trackBy: trackByDateRef">
          <div class="ev-date-group-header ev-date-group-header--clean">{{ grp.dateRef }}</div>
          <div class="osdia-ev-item"
               [class.osdia-ev-item--yellow]="evidenceColor(ev) === 'yellow'"
               [class.osdia-ev-item--green]="evidenceColor(ev) === 'green'"
               *ngFor="let ev of renderItems(grp)">
            <ng-container *ngTemplateOutlet="itemTemplate; context: { $implicit: ev }"></ng-container>
          </div>
          <ng-container *ngIf="grp.hiddenItems && grp.hiddenItems.length > 0">
            <button class="ev-ver-mais-btn team-ver-mais"
                    *ngIf="!isExpanded(grp.dateRef)"
                    [style.background]="verMaisGradient(grp.hiddenItems)"
                    (click)="toggleDate.emit(grp.dateRef)">
              ▼ Ver mais {{ grp.hiddenItems.length }} OS
            </button>
            <button class="ev-ver-menos-btn team-ver-mais"
                    *ngIf="isExpanded(grp.dateRef)"
                    (click)="toggleDate.emit(grp.dateRef)">
              ▲ Mostrar menos
            </button>
          </ng-container>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: contents;
    }

    .osdia-ev-item {
      background: var(--bg-2);
      border: 1px solid var(--border);
      border-left: 3px solid #b91c3a;
      border-radius: 8px;
      padding: 10px 14px;
      display: grid;
      gap: 6px;
    }

    .osdia-ev-item--yellow {
      border-left-color: #eab308;
    }

    .osdia-ev-item--green {
      border-left-color: #22c55e;
    }

    .ev-date-group-header {
      font-size: 0.72rem;
      font-weight: 700;
      color: var(--muted-strong, #6b7280);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      padding: 6px 8px 2px;
      border-top: 1px solid var(--border, #e5e7eb);
      margin-top: 4px;
    }

    .ev-date-group-header--clean {
      border-top: none;
      margin-top: 0;
      padding: 0 2px 2px;
    }

    .team-ver-mais {
      display: block;
      width: 100%;
      border: none;
      padding: 8px 16px;
      border-radius: 4px;
      cursor: pointer;
      margin-top: 10px;
      text-align: center;
      font-size: 0.75rem;
      font-weight: 700;
      color: #1f2937;
    }

    .ev-ver-menos-btn.team-ver-mais {
      background-color: #e5e7eb;
      color: #374151;
    }

    .ev-clean-days-block {
      background: var(--bg-2);
      border: 1px solid var(--border);
      border-left: 3px solid #22c55e;
      border-radius: 8px;
      padding: 10px 12px;
      margin-top: 6px;
      display: grid;
      gap: 10px;
    }

    .ev-clean-days-header {
      width: 100%;
      background: transparent;
      border: none;
      padding: 0;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      text-align: left;
    }

    .ev-clean-days-header:hover .ev-clean-days-title {
      opacity: 0.85;
    }

    .ev-clean-days-block--expanded .ev-clean-days-header {
      padding-bottom: 6px;
      border-bottom: 1px solid var(--border);
    }

    .ev-clean-days-title {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.76rem;
      font-weight: 700;
      color: #15803d;
      letter-spacing: 0.02em;
    }

    .ev-clean-days-chevron {
      font-size: 0.85rem;
      line-height: 1;
    }

    .ev-clean-days-count {
      font-size: 0.7rem;
      font-weight: 700;
      color: #166534;
      background: #dcfce7;
      border: 1px solid #bbf7d0;
      border-radius: 999px;
      padding: 1px 8px;
    }

    .ev-clean-days-list {
      display: grid;
      gap: 8px;
    }

    .ev-clean-day-item {
      background: var(--bg-1, #ffffff);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 8px 10px;
      display: grid;
      gap: 8px;
    }

    .ev-clean-day-item .team-ver-mais {
      margin-top: 2px;
    }
  `],
})
export class KpiDateGroupsListComponent {
  @Input() set groups(value: KpiDateGroup<any>[] | null | undefined) {
    const split = splitKpiDateGroups(value ?? []);
    this.flaggedGroups = split.flaggedGroups;
    this.cleanGroups = split.cleanGroups;
  }

  @Input({ required: true }) kpiKey!: string;
  @Input({ required: true }) team!: string;
  @Input({ required: true }) itemTemplate!: TemplateRef<{ $implicit: any }>;
  @Input({ required: true }) isDateExpandedFn!: (kpiKey: string, team: string, dateRef: string) => boolean;
  @Input({ required: true }) getVerMaisGradientFn!: (hiddenItems: any[]) => string;

  @Output() readonly toggleDate = new EventEmitter<string>();

  protected flaggedGroups: KpiDateGroup<any>[] = [];
  protected cleanGroups: KpiDateGroup<any>[] = [];
  protected cleanBlockExpanded = false;

  protected toggleCleanBlock(): void {
    this.cleanBlockExpanded = !this.cleanBlockExpanded;
  }

  protected trackByDateRef(_: number, grp: KpiDateGroup<any>): string {
    return grp.dateRef;
  }

  protected evidenceColor(ev: any): 'red' | 'yellow' | 'green' {
    return getEvidenceColor(ev);
  }

  protected isExpanded(dateRef: string): boolean {
    return this.isDateExpandedFn ? this.isDateExpandedFn(this.kpiKey, this.team, dateRef) : false;
  }

  protected renderItems(grp: KpiDateGroup<any>): any[] {
    if (this.isExpanded(grp.dateRef)) {
      return [...grp.visibleItems, ...grp.hiddenItems];
    }
    return grp.visibleItems;
  }

  protected verMaisGradient(hiddenItems: any[]): string {
    return this.getVerMaisGradientFn ? this.getVerMaisGradientFn(hiddenItems) : '';
  }
}
