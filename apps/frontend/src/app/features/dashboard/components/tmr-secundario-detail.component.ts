// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import type { EnrichedIncidence, IncidenceTag, TmrSecundarioFlag, TmrSecundarioOrderEvidence, TmrSecundarioTeamAnalysis } from '../../../core/api/scanner-api.service';
import { buildIncidenceDetailUrl } from '../../../shared/utils/incidence-link.util';

@Component({
  selector: 'app-tmr-secundario-detail',
  standalone: true,
  imports: [CommonModule],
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
            <div class="tmr-sec-order" *ngFor="let o of a.flaggedOrders">
              <div class="tmr-sec-order-head">
                <a *ngIf="osUrl(o.nr_ordem) as url; else plainTmrOs" class="tmr-sec-os tmr-sec-os--link" [href]="url" target="_blank" rel="noopener noreferrer">OS {{ o.nr_ordem }}</a><ng-template #plainTmrOs><span class="tmr-sec-os">OS {{ o.nr_ordem }}</span></ng-template>
                <span class="tmr-sec-date">{{ o.date_ref }}</span>
                <span class="tmr-sec-causa">{{ o.causa }}</span>
                <span class="tmr-badge tmr-badge--danger">TR {{ o.tr_sec_min | number:'1.0-0' }} min</span>
                <span class="tmr-badge tmr-badge--info" *ngIf="o.no_local && o.liberada">🕒 {{ o.no_local }}→{{ o.liberada }}</span>
                <ng-container *ngFor="let t of openviewTags(a.team, o)">
                  <span class="tmr-badge" [ngClass]="tagClass(t)">{{ t.label }}</span>
                </ng-container>
                <span *ngFor="let f of o.flags" class="tmr-badge" [ngClass]="flagClass(f)">{{ flagLabel(f, o) }}</span>
              </div>
              <div class="tmr-sec-alerts" *ngIf="o.flags.length > 0 || openviewBlueNotes(a.team, o).length > 0">
                <div class="tmr-sec-alert-line" *ngFor="let f of o.flags">{{ o.alertTexts[f] }}</div>
                <div class="tmr-sec-alert-line tmr-sec-alert-line--info" *ngFor="let note of openviewBlueNotes(a.team, o)">{{ note }}</div>
              </div>
            </div>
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
    .tmr-sec-order { background: #fffafa; border: 1px solid #fee2e2; border-radius: 6px; padding: 6px 8px; }
    .tmr-sec-order-head { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
    .tmr-sec-os { font-size: 11.5px; font-weight: 800; color: #0f172a; }
    .tmr-sec-os--link { color: #1d4ed8; text-decoration: underline; text-underline-offset: 2px; }
    .tmr-sec-os--link:hover { color: #1e40af; }
    .tmr-sec-date { font-size: 10.5px; color: #64748b; }
    .tmr-sec-causa { font-size: 11px; font-weight: 600; color: #334155; }
    .tmr-sec-alerts { margin-top: 4px; padding-left: 8px; border-left: 2px solid #fca5a5; display: flex; flex-direction: column; gap: 2px; }
    .tmr-sec-alert-line { font-size: 10.5px; color: #475569; line-height: 1.35; }
    .tmr-sec-alert-line--info { color: #1d4ed8; font-weight: 500; }
  `],
})
export class TmrSecundarioDetailComponent {
  @Input() analyses?: TmrSecundarioTeamAnalysis[];
  @Input() getIncidence?: (team: string, ev: TmrSecundarioOrderEvidence) => EnrichedIncidence | undefined;
  @Input() incidenceUrlTemplate?: string;

  osUrl(nrOrdem: string): string | null {
    return buildIncidenceDetailUrl(this.incidenceUrlTemplate, nrOrdem);
  }

  openviewTags(team: string, order: TmrSecundarioOrderEvidence): IncidenceTag[] {
    const inc = this.getIncidence?.(team, order);
    if (!inc?.tags?.length) return [];
    const hasImpFlag = order.flags.includes('improdutiva_bt');
    return inc.tags.filter((t) => !(hasImpFlag && t.label === 'IMP'));
  }

  openviewBlueNotes(team: string, order: TmrSecundarioOrderEvidence): string[] {
    const inc = this.getIncidence?.(team, order);
    if (!inc?.flags?.length) return [];
    return inc.flags.filter((f: any) => f.color === 'blue' && f.plainText).map((f: any) => String(f.plainText));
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
