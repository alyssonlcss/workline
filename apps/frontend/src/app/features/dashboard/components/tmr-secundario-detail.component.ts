// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { CommonModule } from '@angular/common';
import { Component, Input, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import type { EnrichedIncidence, IncidenceTag, TmrSecundarioFlag, TmrSecundarioOrderEvidence, TmrSecundarioTeamAnalysis } from '../../../core/api/scanner-api.service';
import { TimelineVisualComponent } from '../../../shared/components/timeline-visual/timeline-visual.component';
import { buildIncidenceDetailUrl } from '../../../shared/utils/incidence-link.util';
import { parseDateRefSortable } from '../../../shared/utils/kpi-date-groups.util';

@Component({
  selector: 'app-tmr-secundario-detail',
  standalone: true,
  imports: [CommonModule, TimelineVisualComponent],
  template: `
    <div class="tmr-sec-wrap" *ngIf="analyses && analyses.length > 0">
      <div class="tmr-sec-drill-head">🔍 Análise Detalhada — Equipes Acima da Meta de TMR Secundário (50 min)</div>
      <div class="tmr-sec-grid">
        <div class="tmr-sec-card" *ngFor="let a of analyses">
          <div class="tmr-sec-head">
            <span class="tmr-sec-team">{{ a.team }}</span>
            <span class="tmr-badge tmr-badge--danger">TMR Sec. {{ a.tmrSecundarioValue | number:'1.1-1' }} min (+{{ a.gap | number:'1.1-1' }}m)</span>
            <span class="tmr-badge" [class.tmr-badge--warn]="a.profile === 'outlier'" [class.tmr-badge--danger]="a.profile === 'cronico'"
                  title="OS acima do dobro da mediana da equipe (picos fora da curva que distorcem a média)">
              {{ a.profile === 'outlier' ? '⚡ Picos Isolados' : '🔁 Execução Lenta Contínua' }}<ng-container *ngIf="a.outliersCount != null && a.outliersCount > 0"> ({{ a.outliersCount }}/{{ a.totalSecondaryOrders }} OS &gt;2× med. · {{ a.outliersPct ?? 0 | number:'1.0-0' }}%)</ng-container> · Mediana {{ a.medianMin | number:'1.1-1' }}m
            </span>
            <span class="tmr-badge tmr-badge--info">📅 {{ a.workedDays }}d · {{ a.ordersAboveMeta }}/{{ a.totalSecondaryOrders }} OS &gt;50m ({{ a.pctAboveMeta | number:'1.0-0' }}%)</span>
          </div>

          <div class="tmr-sec-causes" *ngIf="a.topCauses && a.topCauses.length > 0">
            <span class="tmr-sec-causes-title">📌 Principais Causas Ofensoras (BT):</span>
            <span class="tmr-sec-cause-chip" *ngFor="let c of a.topCauses">
              <strong>{{ c.causa }}</strong> · {{ c.count }} OS · méd. {{ c.avgTrMin | number:'1.1-1' }}m
            </span>
          </div>

          <div class="tmr-sec-orders" *ngIf="a.flaggedOrders && a.flaggedOrders.length > 0">
            <ng-container *ngFor="let grp of groupOrdersByDate(a.flaggedOrders)">
              <div class="ev-date-group-header">{{ grp.dateRef }}</div>
              <div class="tmr-sec-order" *ngFor="let o of grp.items">
                <div class="tmr-sec-order-head">
                  <a *ngIf="osUrl(o.nr_ordem) as url; else plainTmrOs" class="tmr-sec-os tmr-sec-os--link" [href]="url" target="_blank" rel="noopener noreferrer">OS {{ o.nr_ordem }}</a><ng-template #plainTmrOs><span class="tmr-sec-os">OS {{ o.nr_ordem }}</span></ng-template>
                  <span class="tmr-badge tmr-badge--danger">TR {{ o.tr_sec_min | number:'1.0-0' }} min</span>
                  <span class="tmr-badge tmr-badge--info" *ngIf="o.no_local && o.liberada">🕒 {{ shortTime(o.no_local) }}→{{ shortTime(o.liberada) }}</span>
                  <ng-container *ngFor="let t of openviewTags(a.team, o)">
                    <span class="tmr-badge" [ngClass]="tagClass(t)">{{ t.label }}</span>
                  </ng-container>
                  <span *ngFor="let f of o.flags" class="tmr-badge" [ngClass]="flagClass(f)">{{ flagLabel(f, o) }}</span>
                </div>
                <p class="osdia-ev-causa" *ngIf="o.classe || o.causa">
                  <span *ngIf="o.classe"><strong>Classe:</strong> {{ o.classe }}</span>
                  <span class="osdia-ev-causa-sep" *ngIf="o.classe && o.causa"> · </span>
                  <span *ngIf="o.causa"><strong>Causa:</strong> {{ o.causa }}</span>
                </p>
                <app-timeline-visual *ngIf="o.a_caminho || (o.no_local && o.liberada)" [ev]="o" [hidePartida]="true" [trimToACaminho]="true"></app-timeline-visual>
                <ul class="osdia-ev-alerts" *ngIf="o.flags.length > 0 || openviewFlags(a.team, o).length > 0">
                  <li class="osdia-ev-alert" *ngFor="let f of o.flags">{{ o.alertTexts[f] }}</li>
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
  `,
  styles: [`
    .tmr-sec-wrap { margin-top: 12px; }
    .tmr-sec-drill-head { font-size: 12px; font-weight: 700; color: #1e293b; margin-bottom: 8px; }
    .tmr-sec-grid { display: flex; flex-direction: column; gap: 10px; }
    .tmr-sec-card { background: #fff; border: 1px solid #fecdd3; border-left: 3px solid #dc2626; border-radius: 8px; padding: 10px 12px; }
    .tmr-sec-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 8px; }
    .tmr-sec-team { font-size: 13px; font-weight: 800; color: #0f172a; margin-right: 2px; }
    .tmr-badge { display: inline-flex; align-items: center; font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; border: 1px solid transparent; }
    .tmr-badge--danger { background: #fef2f2; color: #b91c1c; border-color: #fecaca; }
    .tmr-badge--warn { background: #fff7ed; color: #c2410c; border-color: #fed7aa; }
    .tmr-badge--info { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
    .tmr-sec-causes { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 6px 8px; background: #f8fafc; border-radius: 6px; margin-bottom: 8px; }
    .tmr-sec-causes-title { font-size: 11px; font-weight: 700; color: #334155; }
    .tmr-sec-cause-chip { font-size: 10.5px; color: #1e293b; background: #fff; border: 1px solid #e2e8f0; border-radius: 5px; padding: 2px 6px; }
    .tmr-sec-orders { display: flex; flex-direction: column; gap: 6px; }
    .ev-date-group-header { font-size: 0.72rem; font-weight: 700; color: var(--muted-strong, #6b7280); text-transform: uppercase; letter-spacing: 0.05em; padding: 6px 8px 2px; border-top: 1px solid var(--border, #e5e7eb); margin-top: 4px; }
    .tmr-sec-order { background: #fffafa; border: 1px solid #fee2e2; border-radius: 6px; padding: 8px 10px; display: grid; gap: 6px; }
    .tmr-sec-order-head { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
    .tmr-sec-os { font-size: 0.85rem; font-weight: 700; color: var(--text, #0f172a); }
    .tmr-sec-os--link { color: #1d4ed8; text-decoration: underline; text-underline-offset: 2px; }
    .tmr-sec-os--link:hover { color: #1e40af; }
    .osdia-ev-causa { margin: 0; font-size: 0.74rem; color: var(--muted-strong, #475569); line-height: 1.4; }
    .osdia-ev-causa strong { color: var(--text, #0f172a); font-weight: 600; }
    .osdia-ev-causa-sep { opacity: 0.55; }
    .osdia-ev-alerts { margin: 4px 0 0; padding: 0; list-style: none; display: grid; gap: 4px; }
    .osdia-ev-alert { font-size: 0.76rem; color: var(--text, #1e293b); line-height: 1.5; padding-left: 14px; position: relative; }
    .osdia-ev-alert::before { content: '⚠'; position: absolute; left: 0; color: #b91c3a; font-size: 0.7rem; top: 2px; }
    .osdia-ev-alert--info::before { content: ''; width: 12px; height: 12px; position: absolute; left: 0; top: 3px; background-image: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="%231d4ed8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>'); background-size: contain; background-repeat: no-repeat; }
    ::ng-deep .osdia-ev-alert--info { color: inherit; }
    ::ng-deep .osdia-ev-alert--info b, ::ng-deep .osdia-ev-alert--info strong { color: #1d4ed8 !important; }
  `],
})
export class TmrSecundarioDetailComponent {
  private readonly sanitizer = inject(DomSanitizer);

  @Input() analyses?: TmrSecundarioTeamAnalysis[];
  @Input() getIncidence?: (team: string, ev: TmrSecundarioOrderEvidence) => EnrichedIncidence | undefined;
  @Input() incidenceUrlTemplate?: string;

  osUrl(nrOrdem: string): string | null {
    return buildIncidenceDetailUrl(this.incidenceUrlTemplate, nrOrdem);
  }

  groupOrdersByDate(orders: TmrSecundarioOrderEvidence[]): Array<{ dateRef: string; items: TmrSecundarioOrderEvidence[] }> {
    const map = new Map<string, TmrSecundarioOrderEvidence[]>();
    for (const o of orders ?? []) {
      const key = (o.date_ref ?? '').trim() || '—';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(o);
    }
    return Array.from(map.entries())
      .map(([dateRef, items]) => ({
        dateRef,
        items: [...items].sort((a, b) => (b.tr_sec_min ?? 0) - (a.tr_sec_min ?? 0)),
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
    if (flag === 'improdutiva_bt') return 'tmr-badge--warn';
    if (flag === 'intervalo_no_reparo' || flag === 'multi_equipe') return 'tmr-badge--info';
    return 'tmr-badge--danger';
  }

  flagLabel(flag: TmrSecundarioFlag, order: TmrSecundarioOrderEvidence): string {
    switch (flag) {
      case 'estouro_padrao': return 'Acima da Ref.';
      case 'tr_critico': return 'TR > 2× Meta';
      case 'possivel_apontamento': return 'Possível Apontamento';
      case 'improdutiva_bt': return 'IMP';
      case 'intervalo_no_reparo': return 'Intervalo no Reparo';
      case 'multi_equipe': return `Multi-equipe (${order.qtd_equipes ?? 2})`;
    }
  }
}
