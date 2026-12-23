// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import type { GeneratedReport } from '../../../core/api/scanner-api.service';
import {
  buildAnalyticKpiSummary,
  type AnalyticKpiSummaryData,
  type AnalyticSummaryScope,
  type ResolveTeamTypeFn,
} from '../services/analytic-summary.helper';

@Component({
  selector: 'app-analytic-executive-summary',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="asum-card" *ngIf="summary as s">
      <div class="asum-head">
        <div class="asum-head-left">
          <h2 class="asum-title">📊 Resumo Gerencial — Metas por KPI</h2>
          <p class="asum-sub">
            Acompanhamento consolidado das metas do período
            <ng-container *ngIf="s.periodDays > 0"> · <strong>{{ s.periodDays }}</strong> dia(s)</ng-container>
            <ng-container *ngIf="s.totalTeams > 0"> · <strong>{{ s.totalTeams }}</strong> equipe(s)</ng-container>
          </p>
        </div>

        <div class="asum-toggle-wrap" role="group" aria-label="Alternar escopo do resumo">
          <button type="button" class="asum-toggle-btn" [class.asum-toggle-btn--active]="scope === 'all'" (click)="setScope('all')">
            Todas
          </button>
          <button type="button" class="asum-toggle-btn" [class.asum-toggle-btn--active]="scope === 'propria'" [disabled]="!s.hasPropriaData" (click)="setScope('propria')">
            Próprias
          </button>
          <button type="button" class="asum-toggle-btn" [class.asum-toggle-btn--active]="scope === 'parceira'" [disabled]="!s.hasParceiraData" (click)="setScope('parceira')">
            Parceiras
          </button>
        </div>
      </div>

      <!-- Strip de totais -->
      <div class="asum-metrics">
        <div class="asum-metric asum-metric--hit">
          <span class="asum-metric-val">{{ s.kpisHitCount }}/{{ s.evaluatedKpis }}</span>
          <span class="asum-metric-lbl">KPIs na Meta</span>
        </div>
        <div class="asum-metric asum-metric--miss">
          <span class="asum-metric-val">{{ s.kpisMissCount }}/{{ s.evaluatedKpis }}</span>
          <span class="asum-metric-lbl">KPIs Fora da Meta</span>
        </div>
        <div class="asum-metric" [class.asum-metric--hit]="s.teamsAllMetasPct >= 50" [class.asum-metric--miss]="s.teamsAllMetasPct < 50">
          <span class="asum-metric-val">{{ s.teamsAllMetasPct }}%</span>
          <span class="asum-metric-lbl">Equipes na Meta ≥85 pts ({{ s.teamsAllMetasCount }}/{{ s.scopedTeamsCount }})</span>
        </div>
      </div>

      <!-- Grid por KPI: Azul = Na Meta | Vermelho = Fora da Meta -->
      <div class="asum-grid">
        <button
          type="button"
          class="asum-kpi"
          *ngFor="let item of s.items"
          [class.asum-kpi--hit]="item.hitMeta === true"
          [class.asum-kpi--miss]="item.hitMeta === false"
          [class.asum-kpi--empty]="item.hitMeta === null"
          (click)="scrollToKpi(item.index)"
          [title]="'Ir para o gráfico de ' + item.kpi">
          <div class="asum-kpi-top">
            <span class="asum-kpi-name">{{ item.kpi }}</span>
            <span class="asum-status"
                  [class.asum-status--hit]="item.hitMeta === true"
                  [class.asum-status--miss]="item.hitMeta === false"
                  [class.asum-status--empty]="item.hitMeta === null">
              {{ item.hitMeta === true ? '✓ Na Meta' : item.hitMeta === false ? '✕ Fora da Meta' : 'Sem dados' }}
            </span>
          </div>
          <div class="asum-kpi-mid">
            <span class="asum-kpi-val">{{ item.valueLabel }}</span>
            <span class="asum-kpi-meta">Meta {{ item.metaLabel }}</span>
          </div>
          <div class="asum-kpi-delta">{{ item.deltaLabel }}</div>
          <div class="asum-kpi-ranks" *ngIf="item.onMetaList.length > 0 || item.offMetaList.length > 0">
            <div class="asum-rank-line asum-rank-line--hit" *ngIf="item.onMetaList.length > 0">
              <span class="asum-rank-label">✓ Na Meta<span class="asum-rank-more" *ngIf="item.onMetaTotal > item.onMetaList.length"> ({{ item.onMetaList.length }}/{{ item.onMetaTotal }})</span>:</span>
              <span class="asum-rank-items">
                <ng-container *ngFor="let entry of item.onMetaList; let last = last">
                  <span class="asum-rank-item">{{ entry.name }} <strong>({{ entry.valueLabel }})</strong></span><ng-container *ngIf="!last">, </ng-container>
                </ng-container>
              </span>
            </div>
            <div class="asum-rank-line asum-rank-line--miss" *ngIf="item.offMetaList.length > 0">
              <span class="asum-rank-label">✕ Fora da Meta<span class="asum-rank-more" *ngIf="item.offMetaTotal > item.offMetaList.length"> ({{ item.offMetaList.length }}/{{ item.offMetaTotal }})</span>:</span>
              <span class="asum-rank-items">
                <ng-container *ngFor="let entry of item.offMetaList; let last = last">
                  <span class="asum-rank-item">{{ entry.name }} <strong>({{ entry.valueLabel }})</strong></span><ng-container *ngIf="!last">, </ng-container>
                </ng-container>
              </span>
            </div>
          </div>
        </button>
      </div>
    </section>
  `,
  styles: [`
    .asum-card {
      background: var(--glass, rgba(255, 255, 255, 0.92));
      border: 1px solid var(--border, #e2e8f0);
      border-radius: 14px;
      padding: 16px 18px;
      margin-bottom: 18px;
      display: grid;
      gap: 14px;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
    }

    .asum-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
    }

    .asum-title {
      margin: 0;
      font-size: 1.02rem;
      font-weight: 800;
      color: var(--text, #0f172a);
    }

    .asum-sub {
      margin: 2px 0 0;
      font-size: 0.78rem;
      color: var(--muted-strong, #64748b);
    }

    .asum-toggle-wrap {
      display: inline-flex;
      background: var(--bg-2, #f1f5f9);
      border: 1px solid var(--border, #e2e8f0);
      border-radius: 999px;
      padding: 3px;
      gap: 2px;
    }

    .asum-toggle-btn {
      border: none;
      background: transparent;
      color: var(--muted-strong, #475569);
      font: inherit;
      font-size: 0.76rem;
      font-weight: 700;
      padding: 5px 14px;
      border-radius: 999px;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .asum-toggle-btn:hover:not(:disabled):not(.asum-toggle-btn--active) {
      color: var(--text, #0f172a);
      background: rgba(15, 23, 42, 0.05);
    }

    .asum-toggle-btn--active {
      background: #2563eb;
      color: #ffffff;
      box-shadow: 0 1px 4px rgba(37, 99, 235, 0.3);
    }

    .asum-toggle-btn:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    .asum-metrics {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }

    .asum-metric {
      background: var(--bg-2, #f8fafc);
      border: 1px solid var(--border, #e2e8f0);
      border-radius: 10px;
      padding: 10px 14px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
    }

    .asum-metric--hit {
      border-color: #bfdbfe;
      background: rgba(37, 99, 235, 0.06);
    }
    .asum-metric--hit .asum-metric-val { color: #2563eb; }

    .asum-metric--miss {
      border-color: #fecdd3;
      background: rgba(192, 18, 45, 0.06);
    }
    .asum-metric--miss .asum-metric-val { color: #c0122d; }

    .asum-metric-val {
      font-size: 1.35rem;
      font-weight: 800;
      line-height: 1.15;
    }

    .asum-metric-lbl {
      font-size: 0.72rem;
      font-weight: 600;
      color: var(--muted-strong, #64748b);
    }

    .asum-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }

    @media (max-width: 900px) {
      .asum-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }

    @media (max-width: 580px) {
      .asum-grid { grid-template-columns: 1fr; }
      .asum-metrics { grid-template-columns: 1fr; }
    }

    .asum-kpi {
      text-align: left;
      font: inherit;
      cursor: pointer;
      background: var(--bg-2, #ffffff);
      border: 1px solid var(--border, #e2e8f0);
      border-left: 4px solid #94a3b8;
      border-radius: 10px;
      padding: 10px 12px;
      display: grid;
      gap: 5px;
      transition: transform 0.12s ease, box-shadow 0.12s ease;
    }

    .asum-kpi:hover {
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
    }

    .asum-kpi--hit {
      border-color: #bfdbfe;
      border-left-color: #2563eb;
      background: linear-gradient(135deg, rgba(37, 99, 235, 0.07), rgba(255, 255, 255, 0.92));
    }

    .asum-kpi--miss {
      border-color: #fecdd3;
      border-left-color: #c0122d;
      background: linear-gradient(135deg, rgba(192, 18, 45, 0.07), rgba(255, 255, 255, 0.92));
    }

    .asum-kpi--empty {
      opacity: 0.65;
    }

    .asum-kpi-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .asum-kpi-name {
      font-size: 0.8rem;
      font-weight: 800;
      color: var(--text, #0f172a);
    }

    .asum-status {
      font-size: 0.66rem;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      white-space: nowrap;
    }

    .asum-status--hit { background: #dbeafe; color: #1d4ed8; }
    .asum-status--miss { background: #fee2e2; color: #b91c1c; }
    .asum-status--empty { background: #e2e8f0; color: #475569; }

    .asum-kpi-mid {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
    }

    .asum-kpi-val {
      font-size: 1.15rem;
      font-weight: 800;
      color: var(--text, #0f172a);
    }

    .asum-kpi--hit .asum-kpi-val { color: #1d4ed8; }
    .asum-kpi--miss .asum-kpi-val { color: #c0122d; }

    .asum-kpi-meta {
      font-size: 0.7rem;
      font-weight: 600;
      color: var(--muted-strong, #64748b);
    }

    .asum-kpi-delta {
      font-size: 0.69rem;
      color: var(--muted-strong, #64748b);
    }

    .asum-kpi-ranks {
      margin-top: 4px;
      padding-top: 6px;
      border-top: 1px solid rgba(148, 163, 184, 0.25);
      display: grid;
      gap: 4px;
    }

    .asum-rank-line {
      font-size: 0.68rem;
      line-height: 1.35;
      color: var(--text, #1e293b);
    }

    .asum-rank-label {
      font-weight: 800;
      margin-right: 4px;
      white-space: nowrap;
    }

    .asum-rank-more {
      font-weight: 600;
      opacity: 0.8;
    }

    .asum-rank-item {
      font-weight: 600;
    }

    .asum-rank-item strong {
      font-weight: 800;
    }

    .asum-rank-line--hit .asum-rank-label,
    .asum-rank-line--hit .asum-rank-item strong { color: #1d4ed8; }

    .asum-rank-line--miss .asum-rank-label,
    .asum-rank-line--miss .asum-rank-item strong { color: #b91c1c; }
  `],
})
export class AnalyticExecutiveSummaryComponent {
  @Input({ required: true }) report!: GeneratedReport;
  @Input() scope: AnalyticSummaryScope = 'all';
  @Input() resolveTeamType?: ResolveTeamTypeFn;
  @Output() readonly scopeChange = new EventEmitter<AnalyticSummaryScope>();

  protected get summary(): AnalyticKpiSummaryData | null {
    if (!this.report?.kpis?.length) return null;
    return buildAnalyticKpiSummary(this.report, this.scope, this.resolveTeamType);
  }

  protected setScope(next: AnalyticSummaryScope): void {
    if (next === this.scope) return;
    this.scope = next;
    this.scopeChange.emit(next);
  }

  protected scrollToKpi(index: number): void {
    const el = document.getElementById(`kpi-${index}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
