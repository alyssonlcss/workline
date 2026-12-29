// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, TemplateRef } from '@angular/core';
import { type KpiDateGroup, evaluateDayMetaHit, splitKpiDateGroups } from '../../../shared/utils/kpi-date-groups.util';
import { getEvidenceColor } from '../../../shared/utils/timeline-segment.utils';
import { UiIconComponent } from '../../../shared/components/ui-icon/ui-icon.component';

@Component({
  selector: 'app-kpi-date-groups-list',
  standalone: true,
  imports: [CommonModule, UiIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Dias com red flags / desvios sempre acima -->
    <ng-container *ngFor="let grp of flaggedGroups; trackBy: trackByDateRef">
      <div class="ev-date-group-header" [class.ev-date-group-header--clean]="hitDayMeta(grp)">
        <span class="ev-date-label"><app-ui-icon name="calendar" [size]="13" /> {{ grp.dateRef }}</span>
        <span class="ev-date-count" [class.ev-date-count--clean]="hitDayMeta(grp)">{{ totalOrders(grp) }} {{ totalOrders(grp) === 1 ? 'OS' : 'OSs' }}</span>
      </div>
      <div class="osdia-ev-item"
           [class.osdia-ev-item--yellow]="evidenceColor(ev) === 'yellow'"
           [class.osdia-ev-item--green]="evidenceColor(ev) === 'green'"
           *ngFor="let ev of renderItems(grp); trackBy: trackByOrder">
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
          <div class="ev-date-group-header" [class.ev-date-group-header--clean]="hitDayMeta(grp)">
            <span class="ev-date-label"><app-ui-icon name="calendar" [size]="13" /> {{ grp.dateRef }}</span>
            <span class="ev-date-count" [class.ev-date-count--clean]="hitDayMeta(grp)">{{ totalOrders(grp) }} {{ totalOrders(grp) === 1 ? 'OS' : 'OSs' }}</span>
          </div>
          <div class="osdia-ev-item"
               [class.osdia-ev-item--yellow]="evidenceColor(ev) === 'yellow'"
               [class.osdia-ev-item--green]="evidenceColor(ev) === 'green'"
               *ngFor="let ev of renderItems(grp); trackBy: trackByOrder">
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
      background: transparent;
      border: none;
      border-bottom: 1px solid rgba(148, 163, 184, 0.22);
      border-left: 3.5px solid #c0122d;
      border-radius: 8px 0 0 8px;
      padding: 8px 4px 10px 12px;
      display: grid;
      gap: 6px;
    }

    .osdia-ev-item--yellow {
      border-left-color: #eab308;
    }

    .osdia-ev-item--green {
      border-left-color: #2563eb;
    }

    .ev-date-group-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      margin-top: 10px;
      margin-bottom: 2px;
      border-radius: 8px;
      background: linear-gradient(90deg, rgba(192, 18, 45, 0.095) 0%, rgba(192, 18, 45, 0.02) 70%, transparent 100%);
      border-left: 3.5px solid #c0122d;
      font-variant-numeric: tabular-nums;
    }

    .ev-date-group-header--clean {
      margin-top: 4px;
      background: linear-gradient(90deg, rgba(37, 99, 235, 0.1) 0%, rgba(37, 99, 235, 0.02) 70%, transparent 100%);
      border-left-color: #2563eb;
    }

    .ev-date-label {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.8rem;
      font-weight: 800;
      color: #9f1239;
      letter-spacing: 0.02em;
    }

    .ev-date-group-header--clean .ev-date-label {
      color: #1e3a8a;
    }

    .ev-date-count {
      display: inline-flex;
      align-items: center;
      font-size: 0.68rem;
      font-weight: 800;
      color: #9f1239;
      background: #fff1f2;
      border: 1px solid rgba(192, 18, 45, 0.28);
      border-radius: 999px;
      padding: 1px 8px;
    }

    .ev-date-count--clean {
      color: #1e40af;
      border-color: rgba(37, 99, 235, 0.3);
      background: #eff6ff;
    }

    .team-ver-mais {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      justify-self: center;
      gap: 6px;
      width: auto;
      min-width: 240px;
      border: 1px solid rgba(15, 23, 42, 0.14);
      padding: 6px 24px;
      border-radius: 999px;
      cursor: pointer;
      margin-top: 6px;
      font-size: 0.75rem;
      font-weight: 700;
      color: #0f172a;
      box-shadow: 0 1px 4px rgba(15, 23, 42, 0.07);
      transition: transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease;
    }

    .team-ver-mais:hover {
      transform: translateY(-1px);
      box-shadow: 0 3px 8px rgba(15, 23, 42, 0.1);
      filter: brightness(0.97);
    }

    .ev-ver-menos-btn.team-ver-mais {
      background: #f1f5f9;
      border-color: #cbd5e1;
      color: #334155;
    }

    .ev-clean-days-block {
      background: radial-gradient(ellipse 95% 115% at 0% 0%, rgba(37, 99, 235, 0.14) 0%, rgba(37, 99, 235, 0.04) 45%, rgba(255, 255, 255, 0) 90%), rgba(248, 250, 252, 0.9);
      border: 1px solid #bfdbfe;
      border-left: 3.5px solid #2563eb;
      border-radius: 10px;
      padding: 10px 14px;
      margin-top: 8px;
      display: grid;
      gap: 10px;
      transition: background 0.15s ease, border-color 0.15s ease;
    }

    .ev-clean-days-block:not(.ev-clean-days-block--expanded):hover {
      border-color: #93c5fd;
    }

    .ev-clean-days-header {
      width: 100%;
      background: transparent;
      border: none;
      padding: 2px 0;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      text-align: left;
    }

    .ev-clean-days-header:hover .ev-clean-days-title {
      opacity: 0.88;
    }

    .ev-clean-days-block--expanded .ev-clean-days-header {
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(37, 99, 235, 0.25);
    }

    .ev-clean-days-title {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.8rem;
      font-weight: 800;
      color: #1e40af;
      letter-spacing: 0.02em;
    }

    .ev-clean-days-chevron {
      font-size: 0.9rem;
      line-height: 1;
    }

    .ev-clean-days-count {
      font-size: 0.72rem;
      font-weight: 800;
      color: #ffffff;
      background: #2563eb;
      border-radius: 999px;
      padding: 2px 9px;
    }

    .ev-clean-days-list {
      display: grid;
      gap: 8px;
    }

    .ev-clean-day-item {
      background: transparent;
      border: none;
      border-top: 1px solid rgba(37, 99, 235, 0.18);
      border-radius: 0;
      padding: 8px 2px 2px;
      display: grid;
      gap: 6px;
    }

    .ev-clean-day-item:first-child {
      border-top: none;
      padding-top: 2px;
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

  protected trackByOrder(idx: number, ev: any): string {
    return ev?.nr_ordem ? `${ev.nr_ordem}_${ev.seq_index ?? idx}` : String(idx);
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

  protected totalOrders(grp: KpiDateGroup<any>): number {
    return (grp.visibleItems?.length ?? 0) + (grp.hiddenItems?.length ?? 0);
  }

  protected hitDayMeta(grp: KpiDateGroup<any>): boolean {
    return evaluateDayMetaHit(this.kpiKey, [...(grp.visibleItems ?? []), ...(grp.hiddenItems ?? [])]);
  }

  protected verMaisGradient(hiddenItems: any[]): string {
    return this.getVerMaisGradientFn ? this.getVerMaisGradientFn(hiddenItems) : '';
  }
}
