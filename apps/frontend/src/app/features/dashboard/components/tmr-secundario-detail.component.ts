// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { CommonModule } from '@angular/common';
import { Component, Input, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import type { EnrichedIncidence, IncidenceTag, TmrSecundarioFlag, TmrSecundarioOrderEvidence, TmrSecundarioTeamAnalysis } from '../../../core/api/scanner-api.service';
import { TimelineVisualComponent } from '../../../shared/components/timeline-visual/timeline-visual.component';
import { UiIconComponent } from '../../../shared/components/ui-icon/ui-icon.component';
import { buildIncidenceDetailUrl } from '../../../shared/utils/incidence-link.util';
import { parseDateRefSortable } from '../../../shared/utils/kpi-date-groups.util';

interface TmrDateGroup {
  dateRef: string;
  dayTmrMin?: number;
  dayOrdersCount?: number;
  items: TmrSecundarioOrderEvidence[];
}

@Component({
  selector: 'app-tmr-secundario-detail',
  standalone: true,
  imports: [CommonModule, TimelineVisualComponent, UiIconComponent],
  template: `
    <div class="tmr-sec-wrap" *ngIf="analyses && analyses.length > 0">
      <div class="tmr-sec-drill-head"><app-ui-icon name="search" [size]="14" /> Análise Detalhada — Equipes Acima da Meta Diária de TMR Secundário (≤50 min/dia)</div>
      <div class="tmr-sec-grid">
        <div class="tmr-sec-card" [class.tmr-sec-card--complex]="a.profile === 'complexidade'" *ngFor="let a of analyses">
          <div class="tmr-sec-head">
            <span class="tmr-sec-team">{{ a.team }}</span>
            <span class="tmr-badge tmr-badge--danger">TMR Sec. {{ a.tmrSecundarioValue | number:'1.1-1' }} min (+{{ a.gap | number:'1.1-1' }}m)</span>
            <span class="tmr-badge"
                  [class.tmr-badge--info]="a.profile === 'complexidade'"
                  [class.tmr-badge--warn]="a.profile === 'outlier'"
                  [class.tmr-badge--danger]="a.profile === 'cronico'"
                  title="Classificação do comportamento diário de TMR Secundário considerando o Tempo Padrão das atividades">
              <ng-container *ngIf="a.profile === 'complexidade'"><app-ui-icon name="layers" [size]="12" /> Carteira Complexa (dentro do T. Padrão)</ng-container>
              <ng-container *ngIf="a.profile === 'outlier'"><app-ui-icon name="zap" [size]="12" /> Picos Isolados</ng-container>
              <ng-container *ngIf="a.profile === 'cronico'"><app-ui-icon name="repeat" [size]="12" /> Execução Lenta Contínua</ng-container>
              · Mediana diária {{ a.medianMin | number:'1.1-1' }}m
            </span>
            <span class="tmr-badge tmr-badge--info">
              <app-ui-icon name="calendar" [size]="12" /> {{ a.daysAboveMeta ?? a.workedDays }}/{{ a.workedDays }} dias &gt;{{ a.metaTarget }}m ({{ a.pctDaysAboveMeta ?? a.pctAboveMeta | number:'1.0-0' }}%)
            </span>
            <span class="tmr-badge tmr-badge--std" *ngIf="(a.ordersAboveTempoPadrao ?? 0) > 0">
              {{ a.ordersAboveTempoPadrao }} OS &gt; T. Padrão
            </span>
          </div>

          <div class="tmr-sec-causes" *ngIf="a.topCauses && a.topCauses.length > 0">
            <span class="tmr-sec-causes-title"><app-ui-icon name="pin" [size]="12" /> Principais Causas Ofensoras (BT):</span>
            <span class="tmr-sec-cause-chip" *ngFor="let c of a.topCauses">
              <strong>{{ c.causa }}</strong> · {{ c.count }} OS · méd. {{ c.avgTrMin | number:'1.1-1' }}m
            </span>
          </div>

          <div class="tmr-sec-orders" *ngIf="a.flaggedOrders && a.flaggedOrders.length > 0">
            <ng-container *ngFor="let grp of groupOrdersByDate(a.flaggedOrders)">
              <div class="ev-date-group-header" [class.ev-date-group-header--clean]="grp.dayTmrMin != null && grp.dayTmrMin <= a.metaTarget">
                <span class="ev-date-left">
                  <span class="ev-date-label"><app-ui-icon name="calendar" [size]="13" /> {{ grp.dateRef }}</span>
                  <span class="ev-date-count" [class.ev-date-count--clean]="grp.dayTmrMin != null && grp.dayTmrMin <= a.metaTarget">{{ grp.dayOrdersCount ?? grp.items.length }} {{ (grp.dayOrdersCount ?? grp.items.length) === 1 ? 'OS' : 'OSs' }}</span>
                </span>
                <span class="tmr-day-pill"
                      *ngIf="grp.dayTmrMin != null"
                      [class.tmr-day-pill--danger]="grp.dayTmrMin > a.metaTarget + 5"
                      [class.tmr-day-pill--warn]="grp.dayTmrMin > a.metaTarget && grp.dayTmrMin <= a.metaTarget + 5"
                      [class.tmr-day-pill--ok]="grp.dayTmrMin <= a.metaTarget">
                  TMR do dia: {{ grp.dayTmrMin | number:'1.1-1' }}m (meta ≤{{ a.metaTarget }}m)
                </span>
              </div>
              <div class="tmr-sec-order" [class.tmr-sec-order--ok]="isOrderWithinStandard(o)" *ngFor="let o of grp.items">
                <div class="tmr-sec-order-head">
                  <a *ngIf="osUrl(o.nr_ordem) as url; else plainTmrOs" class="tmr-sec-os tmr-sec-os--link" [href]="url" target="_blank" rel="noopener noreferrer">OS {{ o.nr_ordem }}</a><ng-template #plainTmrOs><span class="tmr-sec-os">OS {{ o.nr_ordem }}</span></ng-template>
                  <span class="tmr-badge tmr-badge--ok" *ngIf="o.within_tempo_padrao" title="Ordem executada dentro do Tempo Padrão da atividade">
                    ✓ Dentro do T. Padrão
                  </span>
                  <span class="tmr-badge tmr-badge--info" *ngIf="o.no_local && o.liberada"><app-ui-icon name="clock" [size]="11" /> {{ shortTime(o.no_local) }}→{{ shortTime(o.liberada) }}</span>
                  <ng-container *ngFor="let t of openviewTags(a.team, o)">
                    <span class="tmr-badge" [ngClass]="tagClass(t)">{{ t.label }}</span>
                  </ng-container>
                  <span *ngFor="let f of o.flags" class="tmr-badge" [ngClass]="flagClass(f)" [title]="flagTitle(f, o)">{{ flagLabel(f, o) }}</span>
                </div>
                <p class="osdia-ev-causa" *ngIf="o.classe || o.causa">
                  <span *ngIf="o.classe"><strong>Classe:</strong> {{ o.classe }}</span>
                  <span class="osdia-ev-causa-sep" *ngIf="o.classe && o.causa"> · </span>
                  <span *ngIf="o.causa"><strong>Causa:</strong> {{ o.causa }}</span>
                </p>
                <app-timeline-visual *ngIf="o.a_caminho || (o.no_local && o.liberada)" [ev]="o" [hidePartida]="true" [trimToACaminho]="true"></app-timeline-visual>
                <ul class="osdia-ev-alerts" *ngIf="o.flags.length > 0 || (o.within_tempo_padrao && o.tr_sec_min > a.metaTarget) || openviewFlags(a.team, o).length > 0">
                  <li class="osdia-ev-alert osdia-ev-alert--info" *ngIf="o.within_tempo_padrao && o.tr_sec_min > a.metaTarget && o.flags.length === 0">
                    <strong>Atividade complexa dentro do Tempo Padrão:</strong> reparo de {{ o.tr_sec_min | number:'1.0-0' }} min respeitou a referência da atividade, mas elevou a média diária do TMR Secundário pela complexidade da ocorrência.
                  </li>
                  <li class="osdia-ev-alert" [class.osdia-ev-alert--warn]="isWarnFlag(f)" *ngFor="let f of o.flags">
                    <strong>{{ alertTitle(f) }}</strong> <span [innerHTML]="highlightMin(o.alertTexts[f] || '')"></span>
                  </li>
                  <li *ngFor="let flag of openviewFlags(a.team, o)" class="osdia-ev-alert" [class.osdia-ev-alert--info]="flag.color === 'blue'">
                    <span [innerHTML]="sanitizeHtml(flag.html)"></span>
                  </li>
                </ul>
              </div>
            </ng-container>
          </div>

          <!-- Bloco recolhido para dias marginais (51–55 min) ou OS ≤50 min (mesmo acima do T. Padrão) -->
          <div class="tmr-marginal-block" [class.tmr-marginal-block--expanded]="isMarginalExpanded(a.team)" *ngIf="a.marginalOrders && a.marginalOrders.length > 0">
            <button type="button" class="tmr-marginal-header" [attr.aria-expanded]="isMarginalExpanded(a.team)" (click)="toggleMarginal(a.team)">
              <span class="tmr-marginal-title">
                <span>{{ isMarginalExpanded(a.team) ? '▾' : '▸' }}</span>
                ✓ Recolhidos (dias marginais ≤{{ a.metaTarget + 5 }}m ou OS ≤{{ a.metaTarget }}m)
              </span>
              <span class="tmr-marginal-count">{{ a.marginalOrders.length }} OS</span>
            </button>
            <div class="tmr-sec-orders" *ngIf="isMarginalExpanded(a.team)">
              <ng-container *ngFor="let grp of groupOrdersByDate(a.marginalOrders)">
                <div class="ev-date-group-header" [class.ev-date-group-header--clean]="grp.dayTmrMin == null || grp.dayTmrMin <= a.metaTarget">
                  <span class="ev-date-left">
                    <span class="ev-date-label"><app-ui-icon name="calendar" [size]="13" /> {{ grp.dateRef }}</span>
                    <span class="ev-date-count" [class.ev-date-count--clean]="grp.dayTmrMin == null || grp.dayTmrMin <= a.metaTarget">{{ grp.dayOrdersCount ?? grp.items.length }} {{ (grp.dayOrdersCount ?? grp.items.length) === 1 ? 'OS' : 'OSs' }}</span>
                  </span>
                  <span class="tmr-day-pill tmr-day-pill--ok" *ngIf="grp.dayTmrMin != null">
                    TMR do dia: {{ grp.dayTmrMin | number:'1.1-1' }}m
                  </span>
                </div>
                <div class="tmr-sec-order tmr-sec-order--marginal" *ngFor="let o of grp.items">
                  <div class="tmr-sec-order-head">
                    <a *ngIf="osUrl(o.nr_ordem) as url; else plainMargOs" class="tmr-sec-os tmr-sec-os--link" [href]="url" target="_blank" rel="noopener noreferrer">OS {{ o.nr_ordem }}</a><ng-template #plainMargOs><span class="tmr-sec-os">OS {{ o.nr_ordem }}</span></ng-template>
                    <span class="tmr-badge tmr-badge--ok" *ngIf="o.within_tempo_padrao">✓ Dentro do T. Padrão</span>
                    <span class="tmr-badge tmr-badge--info" *ngIf="o.no_local && o.liberada"><app-ui-icon name="clock" [size]="11" /> {{ shortTime(o.no_local) }}→{{ shortTime(o.liberada) }}</span>
                    <ng-container *ngFor="let t of openviewTags(a.team, o)">
                      <span class="tmr-badge" [ngClass]="tagClass(t)">{{ t.label }}</span>
                    </ng-container>
                    <span *ngFor="let f of o.flags" class="tmr-badge" [ngClass]="flagClass(f)" [title]="flagTitle(f, o)">{{ flagLabel(f, o) }}</span>
                  </div>
                  <p class="osdia-ev-causa" *ngIf="o.classe || o.causa">
                    <span *ngIf="o.classe"><strong>Classe:</strong> {{ o.classe }}</span>
                    <span class="osdia-ev-causa-sep" *ngIf="o.classe && o.causa"> · </span>
                    <span *ngIf="o.causa"><strong>Causa:</strong> {{ o.causa }}</span>
                  </p>
                  <app-timeline-visual *ngIf="o.a_caminho || (o.no_local && o.liberada)" [ev]="o" [hidePartida]="true" [trimToACaminho]="true"></app-timeline-visual>
                  <ul class="osdia-ev-alerts" *ngIf="o.flags.length > 0 || openviewFlags(a.team, o).length > 0">
                    <li class="osdia-ev-alert" [class.osdia-ev-alert--warn]="isWarnFlag(f)" *ngFor="let f of o.flags">
                      <strong>{{ alertTitle(f) }}</strong> <span [innerHTML]="highlightMin(o.alertTexts[f] || '')"></span>
                    </li>
                    <li *ngFor="let flag of openviewFlags(a.team, o)" class="osdia-ev-alert" [class.osdia-ev-alert--info]="flag.color === 'blue'">
                      <span [innerHTML]="sanitizeHtml(flag.html)"></span>
                    </li>
                  </ul>
                </div>
              </ng-container>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .tmr-sec-wrap { margin-top: 12px; }
    .tmr-sec-drill-head { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: #1e293b; margin-bottom: 8px; }
    .tmr-sec-grid { display: flex; flex-direction: column; gap: 10px; }
    .tmr-sec-card { background: transparent; border: none; border-top: 1px solid rgba(148, 163, 184, 0.38); border-radius: 0; padding: 14px 0 4px; }
    .tmr-sec-card:first-child { border-top: none; padding-top: 4px; }
    .tmr-sec-card--complex { border-top-color: rgba(37, 99, 235, 0.35); }
    .tmr-sec-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 8px; }
    .tmr-sec-team { font-size: 13px; font-weight: 800; color: #0f172a; margin-right: 2px; }
    .tmr-badge { display: inline-flex; align-items: center; gap: 4px; font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; border: 1px solid transparent; }
    .tmr-badge--danger { background: #fef2f2; color: #b91c1c; border-color: #fecaca; }
    .tmr-badge--std { background: #f5f3ff; color: #6d28d9; border-color: #ddd6fe; }
    .tmr-badge--warn { background: #fff7ed; color: #c2410c; border-color: #fed7aa; }
    .tmr-badge--info { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
    .tmr-badge--ok { background: #dbeafe; color: #1e40af; border-color: #bfdbfe; }
    .tmr-sec-causes { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 4px 0 8px; background: transparent; border-bottom: 1px dashed #e2e8f0; border-radius: 0; margin-bottom: 6px; }
    .tmr-sec-causes-title { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 800; color: #1e293b; }
    .tmr-sec-cause-chip { font-size: 10.5px; font-weight: 600; color: #0f172a; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 999px; padding: 2px 8px; }
    .tmr-sec-orders { display: flex; flex-direction: column; gap: 6px; }
    .ev-date-group-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 6px 10px; margin-top: 10px; margin-bottom: 2px; border-radius: 8px; background: linear-gradient(90deg, rgba(192, 18, 45, 0.095) 0%, rgba(192, 18, 45, 0.02) 70%, transparent 100%); border-left: 3.5px solid #c0122d; font-variant-numeric: tabular-nums; }
    .ev-date-group-header--clean { margin-top: 4px; background: linear-gradient(90deg, rgba(37, 99, 235, 0.1) 0%, rgba(37, 99, 235, 0.02) 70%, transparent 100%); border-left-color: #2563eb; }
    .ev-date-left { display: inline-flex; align-items: center; gap: 8px; }
    .ev-date-label { display: inline-flex; align-items: center; gap: 5px; font-size: 0.8rem; font-weight: 800; color: #9f1239; letter-spacing: 0.02em; }
    .ev-date-group-header--clean .ev-date-label { color: #1e3a8a; }
    .ev-date-count { display: inline-flex; align-items: center; font-size: 0.68rem; font-weight: 800; color: #9f1239; background: #fff1f2; border: 1px solid rgba(192, 18, 45, 0.28); border-radius: 999px; padding: 1px 8px; }
    .ev-date-count--clean { color: #1e40af; border-color: rgba(37, 99, 235, 0.3); background: #eff6ff; }
    .tmr-day-pill { text-transform: none; letter-spacing: 0; font-size: 10.5px; font-weight: 800; padding: 2px 8px; border-radius: 999px; border: 1px solid transparent; }
    .tmr-day-pill--danger { background: #fee2e2; color: #991b1b; border-color: #fecaca; }
    .tmr-day-pill--warn { background: #fff7ed; color: #c2410c; border-color: #fed7aa; }
    .tmr-day-pill--ok { background: #dbeafe; color: #1e40af; border-color: #bfdbfe; }
    .tmr-sec-order { background: transparent; border: none; border-bottom: 1px solid rgba(148, 163, 184, 0.22); border-left: 3.5px solid #c0122d; border-radius: 8px 0 0 8px; padding: 8px 4px 10px 12px; display: grid; gap: 6px; }
    .tmr-sec-order--ok { background: transparent; border-left-color: #2563eb; }
    .tmr-sec-order--marginal { background: transparent; border-left-color: #2563eb; }
    .tmr-sec-order-head { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
    .tmr-sec-os { font-size: 0.85rem; font-weight: 700; color: var(--text, #0f172a); }
    .tmr-sec-os--link { color: #1d4ed8; text-decoration: underline; text-underline-offset: 2px; }
    .tmr-sec-os--link:hover { color: #1e40af; }
    .osdia-ev-causa { margin: 0; font-size: 0.74rem; color: var(--muted-strong, #475569); line-height: 1.4; }
    .osdia-ev-causa strong { color: var(--text, #0f172a); font-weight: 600; }
    .osdia-ev-causa-sep { opacity: 0.55; }
    .osdia-ev-alerts { margin: 4px 0 0; padding: 0; list-style: none; display: grid; gap: 4px; }
    .osdia-ev-alert { font-size: 0.76rem; color: var(--text, #1e293b); line-height: 1.5; padding-left: 16px; position: relative; }
    .osdia-ev-alert::before { content: ''; width: 12px; height: 12px; position: absolute; left: 0; top: 3px; background-image: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="%23b91c3a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'); background-size: contain; background-repeat: no-repeat; }
    .osdia-ev-alert strong { color: #b91c3a; }
    .osdia-ev-alert--warn::before { background-image: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="%23d97706" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'); }
    .osdia-ev-alert--warn strong { color: #d97706; }
    .osdia-ev-alert--info::before { content: ''; width: 12px; height: 12px; position: absolute; left: 0; top: 3px; background-image: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="%231d4ed8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>'); background-size: contain; background-repeat: no-repeat; }
    ::ng-deep .osdia-ev-alert--info { color: inherit; }
    ::ng-deep .osdia-ev-alert--info b, ::ng-deep .osdia-ev-alert--info strong { color: #1d4ed8 !important; }
    ::ng-deep .hl-min { font-weight: 700; color: #b91c3a; }
    .tmr-marginal-block { background: radial-gradient(ellipse 95% 115% at 0% 0%, rgba(37, 99, 235, 0.14) 0%, rgba(37, 99, 235, 0.04) 45%, rgba(255, 255, 255, 0) 90%), rgba(248, 250, 252, 0.9); border: 1px solid #bfdbfe; border-left: 3.5px solid #2563eb; border-radius: 10px; padding: 8px 12px; margin-top: 8px; display: grid; gap: 8px; }
    .tmr-marginal-header { width: 100%; background: transparent; border: none; padding: 2px 0; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 8px; text-align: left; }
    .tmr-marginal-block--expanded .tmr-marginal-header { padding-bottom: 6px; border-bottom: 1px solid rgba(37, 99, 235, 0.25); }
    .tmr-marginal-title { display: inline-flex; align-items: center; gap: 6px; font-size: 0.78rem; font-weight: 800; color: #1e40af; }
    .tmr-marginal-count { font-size: 0.7rem; font-weight: 800; color: #fff; background: #2563eb; border-radius: 999px; padding: 2px 8px; }
  `],
})
export class TmrSecundarioDetailComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly expandedMarginalTeams = new Set<string>();

  @Input() analyses?: TmrSecundarioTeamAnalysis[];
  @Input() getIncidence?: (team: string, ev: TmrSecundarioOrderEvidence) => EnrichedIncidence | undefined;
  @Input() incidenceUrlTemplate?: string;

  isMarginalExpanded(team: string): boolean {
    return this.expandedMarginalTeams.has(team);
  }

  toggleMarginal(team: string): void {
    if (this.expandedMarginalTeams.has(team)) this.expandedMarginalTeams.delete(team);
    else this.expandedMarginalTeams.add(team);
  }

  hasTimeRedFlag(o: TmrSecundarioOrderEvidence): boolean {
    return o.flags.includes('estouro_padrao') || o.flags.includes('tr_critico');
  }

  isOrderWithinStandard(o: TmrSecundarioOrderEvidence): boolean {
    return Boolean(o.within_tempo_padrao) && !this.hasTimeRedFlag(o);
  }

  osUrl(nrOrdem: string): string | null {
    return buildIncidenceDetailUrl(this.incidenceUrlTemplate, nrOrdem);
  }

  groupOrdersByDate(orders: TmrSecundarioOrderEvidence[]): TmrDateGroup[] {
    const map = new Map<string, TmrSecundarioOrderEvidence[]>();
    for (const o of orders ?? []) {
      const key = (o.date_ref ?? '').trim() || '—';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(o);
    }
    return Array.from(map.entries())
      .map(([dateRef, items]) => ({
        dateRef,
        dayTmrMin: items[0]?.day_tmr_min,
        dayOrdersCount: items[0]?.day_orders_count,
        items: [...items].sort((a, b) => {
          const aRed = this.hasTimeRedFlag(a) ? 1 : 0;
          const bRed = this.hasTimeRedFlag(b) ? 1 : 0;
          if (aRed !== bRed) return bRed - aRed;
          return (b.tr_sec_min ?? 0) - (a.tr_sec_min ?? 0);
        }),
      }))
      .sort((a, b) => parseDateRefSortable(a.dateRef) - parseDateRefSortable(b.dateRef));
  }

  shortTime(raw?: string): string {
    if (!raw) return '';
    const m = raw.match(/\b(\d{2}:\d{2})/);
    return m ? m[1] : raw;
  }

  sanitizeHtml(html: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(html);
  }

  highlightMin(text: string): SafeHtml {
    const escaped = (text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const highlighted = escaped.replace(/(\+?\d+(?:[.,]\d+)?\s*min\b)/gi, '<span class="hl-min">$1</span>');
    return this.sanitizer.bypassSecurityTrustHtml(highlighted);
  }

  isWarnFlag(flag: TmrSecundarioFlag): boolean {
    return flag === 'possivel_apontamento' || flag === 'improdutiva_bt' || flag === 'intervalo_no_reparo' || flag === 'multi_equipe';
  }

  alertTitle(flag: TmrSecundarioFlag): string {
    switch (flag) {
      case 'estouro_padrao': return 'Tempo de Reparo acima do Tempo Padrão:';
      case 'tr_critico': return 'Tempo de Reparo elevado (sem T. Padrão):';
      case 'possivel_apontamento': return 'Possível Apontamento tardio:';
      case 'improdutiva_bt': return 'OS Improdutiva em BT:';
      case 'intervalo_no_reparo': return 'Intervalo durante o Reparo:';
      case 'multi_equipe': return 'Atendimento Multi-equipe:';
    }
  }

  openviewTags(team: string, order: TmrSecundarioOrderEvidence): IncidenceTag[] {
    const inc = this.getIncidence?.(team, order);
    if (!inc?.tags?.length) return [];
    const hasImpFlag = order.flags.includes('improdutiva_bt');
    return inc.tags.filter((t) => !(hasImpFlag && t.label === 'IMP'));
  }

  openviewFlags(team: string, order: TmrSecundarioOrderEvidence): Array<{ color?: string; html: string }> {
    const inc = this.getIncidence?.(team, order);
    if (!inc?.flags?.length) return [];
    return inc.flags.filter((f: any) => f?.html);
  }

  tagClass(tag: IncidenceTag): string {
    if (tag.color === 'blue') return 'tmr-badge--info';
    if (tag.color === 'orange') return 'tmr-badge--warn';
    return 'tmr-badge--danger';
  }

  flagClass(flag: TmrSecundarioFlag): string {
    if (flag === 'estouro_padrao') return 'tmr-badge--std';
    if (flag === 'improdutiva_bt' || flag === 'possivel_apontamento') return 'tmr-badge--warn';
    if (flag === 'intervalo_no_reparo' || flag === 'multi_equipe') return 'tmr-badge--info';
    return 'tmr-badge--danger';
  }

  flagLabel(flag: TmrSecundarioFlag, order: TmrSecundarioOrderEvidence): string {
    switch (flag) {
      case 'estouro_padrao': {
        if (order.tempo_padrao_min != null && order.tempo_padrao_min > 0) {
          const ratio = order.tr_sec_min / order.tempo_padrao_min;
          if (ratio > 2) return '> T. Padrão (Muito Alto)';
          if (ratio >= 1.5) return '> T. Padrão (Alto)';
          return '> T. Padrão (Moderado)';
        }
        return '> T. Padrão';
      }
      case 'tr_critico': return 'TR Elevado (sem T. Padrão)';
      case 'possivel_apontamento': return 'Possível Apontamento';
      case 'improdutiva_bt': return 'IMP';
      case 'intervalo_no_reparo': return 'Intervalo no Reparo';
      case 'multi_equipe': return `Multi-equipe (${order.qtd_equipes ?? 2})`;
    }
  }

  flagTitle(flag: TmrSecundarioFlag, order: TmrSecundarioOrderEvidence): string {
    switch (flag) {
      case 'estouro_padrao':
        return 'Tempo de Reparo superou o Tempo Padrão cadastrado para esta atividade (nível calculado proporcionalmente à referência histórica)';
      case 'tr_critico':
        return 'Tempo de Reparo elevado em OS sem Tempo Padrão cadastrado';
      case 'possivel_apontamento':
        return 'Deslocamento muito curto (≤1 min) — possível marcação tardia de A Caminho/No Local';
      case 'improdutiva_bt':
        return 'OS improdutiva em BT contabilizada no TMR Secundário';
      case 'intervalo_no_reparo':
        return 'Intervalo de refeição ocorreu durante o reparo';
      case 'multi_equipe':
        return `Atendimento com ${order.qtd_equipes ?? 2} equipes`;
    }
  }
}
