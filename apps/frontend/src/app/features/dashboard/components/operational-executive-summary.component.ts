// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import type { GeneratedReport, ReportKpiInsight } from '../../../core/api/scanner-api.service';
import { UiIconComponent } from '../../../shared/components/ui-icon/ui-icon.component';
import { buildOperationalSummaryView, type OperationalSummaryView } from '../services/operational-summary.helper';

@Component({
  selector: 'app-operational-executive-summary',
  standalone: true,
  imports: [CommonModule, UiIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="opsum" [class.opsum--embedded]="embedded" *ngIf="view as v">
      <div class="opsum-head">
        <div class="opsum-title-group">
          <span class="opsum-eyebrow">Painel Gerencial Operacional</span>
          <span class="opsum-sub" *ngIf="v.periodDays > 0">{{ v.totalTeams }} equipes · {{ v.periodDays }} {{ v.periodDays === 1 ? 'dia analisado' : 'dias analisados' }}</span>
        </div>
        <div class="opsum-head-pills" *ngIf="v.alerts.length > 0 || v.recurrentIssues.length > 0">
          <span class="opsum-pill" [class.opsum-pill--warn]="al.kind === 'warn'" [class.opsum-pill--danger]="al.kind === 'danger'" *ngFor="let al of v.alerts">
            <app-ui-icon [name]="al.kind === 'warn' ? 'hourglass' : 'alert-triangle'" [size]="12" /> {{ al.text }}
          </span>
          <span class="opsum-pill opsum-pill--muted" *ngFor="let iss of v.recurrentIssues">
            <app-ui-icon name="repeat" [size]="11" /> {{ iss }}
          </span>
        </div>
      </div>

      <div class="opsum-body">
        <!-- Coluna esquerda: indicadores macro -->
        <aside class="opsum-side">
          <div class="opsum-hero-metric" [class.opsum-hero-metric--hit]="v.scoreAdherencePct >= 50" [class.opsum-hero-metric--miss]="v.scoreAdherencePct < 50">
            <span class="opsum-metric-lbl">Equipes na Meta (≥85 pts)</span>
            <div class="opsum-hero-val-row">
              <strong class="opsum-hero-val">{{ v.scoreAdherencePct }}%</strong>
              <span class="opsum-hero-frac">{{ v.teamsOnScoreMeta }}/{{ v.totalTeams }}</span>
            </div>
            <div class="opsum-bar-track">
              <div class="opsum-bar-blue" [style.width.%]="v.scoreAdherencePct"></div>
              <div class="opsum-bar-red" [style.width.%]="100 - v.scoreAdherencePct"></div>
            </div>
          </div>

          <div class="opsum-mini-grid">
            <div class="opsum-mini">
              <span class="opsum-metric-lbl">Score Médio</span>
              <strong class="opsum-mini-val" [class.is-hit]="v.avgScore >= 85" [class.is-miss]="v.avgScore < 85">{{ v.avgScore | number:'1.1-1' }} <small>pts</small></strong>
            </div>
            <div class="opsum-mini">
              <span class="opsum-metric-lbl">KPIs na Meta</span>
              <strong class="opsum-mini-val" [class.is-hit]="v.kpisHitCount >= v.kpisTotalCount / 2" [class.is-miss]="v.kpisHitCount < v.kpisTotalCount / 2">{{ v.kpisHitCount }}/{{ v.kpisTotalCount }}</strong>
            </div>
            <div class="opsum-mini opsum-mini--full">
              <span class="opsum-metric-lbl">Equipes Críticas (≥3 KPIs fora)</span>
              <strong class="opsum-mini-val" [class.is-hit]="v.criticalTeamsCount === 0" [class.is-miss]="v.criticalTeamsCount > 0">
                {{ v.criticalTeamsCount }} <small>de {{ v.totalTeams }} equipes</small>
              </strong>
            </div>
          </div>
        </aside>

        <!-- Grid 3x3: cartões por KPI com aderência Azul × Vermelho -->
        <div class="opsum-grid">
          <button
            type="button"
            class="opsum-kpi"
            *ngFor="let card of v.kpiCards"
            [class.opsum-kpi--hit]="card.hitMeta"
            [class.opsum-kpi--miss]="!card.hitMeta"
            (click)="selectKpi.emit(card.index)">
            <div class="opsum-kpi-top">
              <span class="opsum-kpi-name">{{ card.kpi }}</span>
              <span class="opsum-kpi-status" [class.is-hit]="card.hitMeta" [class.is-miss]="!card.hitMeta">
                {{ card.hitMeta ? 'Na Meta' : 'Fora' }}
              </span>
            </div>

            <div class="opsum-kpi-val-row">
              <strong class="opsum-kpi-val">{{ card.averageText }}</strong>
              <span class="opsum-kpi-meta">Meta {{ card.metaText }}</span>
            </div>

            <div class="opsum-kpi-bar">
              <div class="opsum-result-track">
                <div class="opsum-result-fill" [class.opsum-bar-blue]="card.hitMeta" [class.opsum-bar-red]="!card.hitMeta" [style.width.%]="card.resultBarPct"></div>
                <span class="opsum-meta-tick" [style.left.%]="card.metaLinePct"></span>
              </div>
              <div class="opsum-kpi-counts">
                <span class="c-hit" *ngIf="card.onMetaCount > 0">{{ card.onMetaCount }} {{ card.onMetaCount === 1 ? 'equipe' : 'equipes' }} na meta</span>
                <span class="c-miss" *ngIf="card.offMetaCount > 0" [style.margin-left]="card.onMetaCount === 0 ? 'auto' : null">
                  {{ card.offMetaCount }} {{ card.offMetaCount === 1 ? 'equipe' : 'equipes' }} fora da meta
                </span>
              </div>
            </div>

            <div class="opsum-kpi-foot" *ngIf="card.worstLabel; else allOnMetaTpl">
              <span class="opsum-foot-lbl">Crítico:</span>
              <strong class="opsum-foot-val">{{ card.worstLabel }}</strong>
            </div>
            <ng-template #allOnMetaTpl>
              <div class="opsum-kpi-foot opsum-kpi-foot--ok">100% das equipes na meta</div>
            </ng-template>
          </button>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .opsum {
      position: relative;
      padding: 16px 18px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.96);
      border: 1px solid #e2e8f0;
      box-shadow: 0 2px 12px rgba(15, 23, 42, 0.04);
      display: grid;
      gap: 14px;
      font-variant-numeric: tabular-nums;
    }
    .opsum--embedded {
      border: none; border-radius: 0 0 17px 17px; box-shadow: none; background: transparent; padding: 16px 22px 20px;
    }
    .opsum-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px 14px;
      padding-bottom: 10px;
      border-bottom: 1px solid #f1f5f9;
    }
    .opsum-title-group { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
    .opsum-eyebrow { font-size: 0.88rem; font-weight: 800; color: #0f172a; letter-spacing: -0.01em; }
    .opsum-sub { font-size: 0.72rem; font-weight: 600; color: #64748b; }
    .opsum-head-pills { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
    .opsum-pill {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 2px 9px; border-radius: 999px; font-size: 0.68rem; font-weight: 700; border: 1px solid transparent;
    }
    .opsum-pill--warn { background: #fffbeb; color: #92400e; border-color: #fde68a; }
    .opsum-pill--danger { background: #fff1f2; color: #9f1239; border-color: #fecdd3; }
    .opsum-pill--muted { background: #f8fafc; color: #475569; border-color: #e2e8f0; }

    .opsum-body {
      display: grid;
      grid-template-columns: 205px minmax(0, 1fr);
      gap: 14px;
      align-items: stretch;
    }
    .opsum-side {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .opsum-hero-metric {
      position: relative;
      overflow: hidden;
      padding: 13px 14px;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
      display: grid;
      gap: 6px;
    }
    .opsum-hero-metric::before,
    .opsum-kpi::before {
      content: '';
      position: absolute;
      inset: -1px;
      border-top: 3.5px solid #94a3b8;
      border-right: 3.5px solid #94a3b8;
      border-left: 0 solid transparent;
      border-bottom: 0 solid transparent;
      border-top-right-radius: 11px;
      clip-path: polygon(100% 0, 0 0, 86% 3.5px, calc(100% - 3.5px) 14%, 100% 100%);
      -webkit-mask-image: radial-gradient(ellipse 115% 115% at 100% 0%, #000 0%, rgba(0, 0, 0, 0.72) 52%, rgba(0, 0, 0, 0.22) 82%, transparent 100%);
      mask-image: radial-gradient(ellipse 115% 115% at 100% 0%, #000 0%, rgba(0, 0, 0, 0.72) 52%, rgba(0, 0, 0, 0.22) 82%, transparent 100%);
      pointer-events: none;
    }
    .opsum-hero-metric--hit {
      border-color: #bfdbfe;
      background: radial-gradient(ellipse 95% 115% at 100% 0%, rgba(37, 99, 235, 0.22) 0%, rgba(37, 99, 235, 0.09) 30%, rgba(37, 99, 235, 0.025) 62%, #ffffff 100%);
    }
    .opsum-hero-metric--hit::before, .opsum-kpi--hit::before { border-top-color: #2563eb; border-right-color: #2563eb; }
    .opsum-hero-metric--miss {
      border-color: #fecdd3;
      background: radial-gradient(ellipse 95% 115% at 100% 0%, rgba(192, 18, 45, 0.22) 0%, rgba(192, 18, 45, 0.09) 30%, rgba(192, 18, 45, 0.025) 62%, #ffffff 100%);
    }
    .opsum-hero-metric--miss::before, .opsum-kpi--miss::before { border-top-color: #c0122d; border-right-color: #c0122d; }
    .opsum-metric-lbl { font-size: 0.66rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; }
    .opsum-hero-val-row { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; }
    .opsum-hero-val { font-size: 1.75rem; font-weight: 800; line-height: 1.05; letter-spacing: -0.02em; color: #0f172a; }
    .opsum-hero-metric--hit .opsum-hero-val { color: #1e40af; }
    .opsum-hero-metric--miss .opsum-hero-val { color: #9f1239; }
    .opsum-hero-frac { font-size: 0.78rem; font-weight: 700; color: #475569; }

    .opsum-mini-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; flex: 1; }
    .opsum-mini {
      padding: 10px 11px; border-radius: 10px; background: #f8fafc; border: 1px solid #e2e8f0;
      display: flex; flex-direction: column; justify-content: center; gap: 3px;
    }
    .opsum-mini--full { grid-column: 1 / -1; }
    .opsum-mini-val { font-size: 1.05rem; font-weight: 800; color: #0f172a; line-height: 1.1; }
    .opsum-mini-val small { font-size: 0.68rem; font-weight: 600; color: #64748b; }
    .is-hit { color: #1e40af !important; }
    .is-miss { color: #be123c !important; }

    .opsum-bar-track {
      display: flex; width: 100%; height: 7px; border-radius: 999px; overflow: hidden; background: #e2e8f0; gap: 1.5px;
    }
    .opsum-bar-track--thin { height: 5px; }
    .opsum-bar-blue { background: linear-gradient(90deg, #3b82f6, #2563eb); height: 100%; transition: width 0.25s ease; }
    .opsum-bar-red { background: linear-gradient(90deg, #f43f5e, #c0122d); height: 100%; transition: width 0.25s ease; }
    .opsum-result-track { position: relative; width: 100%; height: 6px; border-radius: 999px; background: rgba(15, 23, 42, 0.08); }
    .opsum-result-fill { height: 100%; border-radius: 999px; }
    .opsum-meta-tick { position: absolute; top: -2px; bottom: -2px; width: 2px; border-radius: 1px; background: #0f172a; transform: translateX(-1px); }

    .opsum-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }
    .opsum-kpi {
      position: relative;
      overflow: hidden;
      text-align: left;
      cursor: pointer;
      padding: 10px 12px;
      border-radius: 11px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 6px;
      transition: transform 0.14s ease, box-shadow 0.14s ease, border-color 0.14s ease;
    }
    .opsum-kpi:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08); }
    .opsum-kpi--hit {
      border-color: #bfdbfe;
      background: radial-gradient(ellipse 95% 115% at 100% 0%, rgba(37, 99, 235, 0.22) 0%, rgba(37, 99, 235, 0.09) 30%, rgba(37, 99, 235, 0.025) 62%, #ffffff 100%);
    }
    .opsum-kpi--miss {
      border-color: #fecdd3;
      background: radial-gradient(ellipse 95% 115% at 100% 0%, rgba(192, 18, 45, 0.22) 0%, rgba(192, 18, 45, 0.09) 30%, rgba(192, 18, 45, 0.025) 62%, #ffffff 100%);
    }
    .opsum-kpi-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .opsum-kpi-name { font-size: 0.76rem; font-weight: 800; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .opsum-kpi-status {
      font-size: 0.62rem; font-weight: 800; padding: 1px 7px; border-radius: 999px; border: 1px solid transparent; white-space: nowrap;
    }
    .opsum-kpi-status.is-hit { background: #dbeafe; border-color: #93c5fd; }
    .opsum-kpi-status.is-miss { background: #ffe4e6; border-color: #fda4af; }

    .opsum-kpi-val-row { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; }
    .opsum-kpi-val { font-size: 1.18rem; font-weight: 800; color: #0f172a; line-height: 1.1; }
    .opsum-kpi--hit .opsum-kpi-val { color: #1e40af; }
    .opsum-kpi--miss .opsum-kpi-val { color: #9f1239; }
    .opsum-kpi-meta { font-size: 0.66rem; font-weight: 700; color: #64748b; }

    .opsum-kpi-bar { display: grid; gap: 3px; }
    .opsum-kpi-counts { display: flex; justify-content: space-between; font-size: 0.64rem; font-weight: 700; }
    .c-hit { color: #1d4ed8; }
    .c-miss { color: #be123c; }

    .opsum-kpi-foot {
      font-size: 0.65rem; color: #475569; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      padding-top: 4px; border-top: 1px dashed rgba(148, 163, 184, 0.35);
    }
    .opsum-foot-lbl { color: #9f1239; font-weight: 700; margin-right: 3px; }
    .opsum-foot-val { color: #0f172a; font-weight: 700; }
    .opsum-kpi-foot--ok { color: #1d4ed8; font-weight: 700; }

    @media (max-width: 1020px) {
      .opsum-body { grid-template-columns: 1fr; }
      .opsum-side { display: grid; grid-template-columns: 1fr 1fr; }
    }
    @media (max-width: 720px) {
      .opsum-side { grid-template-columns: 1fr; }
      .opsum-grid { grid-template-columns: 1fr 1fr; }
    }
  `],
})
export class OperationalExecutiveSummaryComponent implements OnChanges {
  @Input({ required: true }) report!: GeneratedReport;
  @Input({ required: true }) visibleKpis: ReportKpiInsight[] = [];
  @Input() embedded = false;
  @Output() readonly selectKpi = new EventEmitter<number>();

  protected view: OperationalSummaryView | null = null;

  ngOnChanges(): void {
    this.view = this.report ? buildOperationalSummaryView(this.report, this.visibleKpis ?? []) : null;
  }
}
