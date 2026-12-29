// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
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
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="asum-card" [class.asum-card--embedded]="embedded" *ngIf="summary as s">
      <div class="asum-head">
        <div class="asum-head-left">
          <h2 class="asum-title">
            <svg class="asum-title-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
            Resumo Gerencial — Metas por KPI
          </h2>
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

      <!-- Corpo lado a lado: totais empilhados à esquerda + grid 3x3 de KPIs à direita -->
      <div class="asum-body">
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
            <span class="asum-kpi-delta">{{ item.deltaLabel }}</span>
          </div>

          <!-- Barra de progresso visual vs Meta -->
          <div class="asum-bar-wrap" *ngIf="item.value !== null">
            <div class="asum-bar-track">
              <div class="asum-bar-fill"
                   [class.asum-bar-fill--hit]="item.hitMeta === true"
                   [class.asum-bar-fill--miss]="item.hitMeta === false"
                   [style.width.%]="item.barPct"></div>
              <div class="asum-bar-meta" [style.left.%]="item.metaLinePct" [title]="'Meta ' + item.metaLabel"></div>
            </div>
          </div>

          <!-- Tendência, Equipes na Meta e Peso -->
          <div class="asum-kpi-chips">
            <span class="asum-mini-chip" *ngIf="item.teamsTotalKpiCount > 0"
                  [class.asum-mini-chip--hit]="item.teamsHitKpiPct >= 50"
                  [class.asum-mini-chip--miss]="item.teamsHitKpiPct < 50">
              {{ item.teamsHitKpiCount }}/{{ item.teamsTotalKpiCount }} eqp. ({{ item.teamsHitKpiPct }}%)
            </span>
            <span class="asum-mini-chip asum-mini-chip--neutral" *ngIf="item.metaPts">
              Peso {{ item.metaPts }} pts
            </span>
            <span class="asum-mini-chip" *ngIf="item.trendLabel"
                  [class.asum-mini-chip--hit]="item.trendDirection === 'improving'"
                  [class.asum-mini-chip--miss]="item.trendDirection === 'worsening'"
                  [class.asum-mini-chip--neutral]="item.trendDirection === 'stable'">
              <svg *ngIf="item.trendDirection === 'improving'" class="asum-mini-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline><polyline points="17 6 23 6 23 12"></polyline></svg>
              <svg *ngIf="item.trendDirection === 'worsening'" class="asum-mini-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 18 13.5 8.5 8.5 13.5 1 6"></polyline><polyline points="17 18 23 18 23 12"></polyline></svg>
              <svg *ngIf="item.trendDirection === 'stable'" class="asum-mini-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              {{ item.trendLabel }}
            </span>
          </div>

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
    .asum-card--embedded {
      border: none; border-radius: 0 0 17px 17px; box-shadow: none; background: transparent; margin-bottom: 0; padding: 16px 22px 20px;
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
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 1.02rem;
      font-weight: 800;
      color: var(--text, #0f172a);
    }

    .asum-title-ico {
      width: 18px;
      height: 18px;
      color: #2563eb;
      flex-shrink: 0;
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

    .asum-body {
      display: grid;
      grid-template-columns: 205px minmax(0, 1fr);
      gap: 12px;
      align-items: stretch;
    }

    .asum-metrics {
      display: grid;
      grid-template-columns: 1fr;
      gap: 10px;
    }

    .asum-metric {
      background: var(--bg-2, #f8fafc);
      border: 1px solid var(--border, #e2e8f0);
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: 3px;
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
      align-items: stretch;
      gap: 10px;
    }

    @media (max-width: 1080px) {
      .asum-body { grid-template-columns: 1fr; }
      .asum-metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }

    @media (max-width: 900px) {
      .asum-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }

    @media (max-width: 580px) {
      .asum-grid { grid-template-columns: 1fr; }
      .asum-metrics { grid-template-columns: 1fr; }
    }

    .asum-kpi {
      position: relative;
      overflow: hidden;
      text-align: left;
      font: inherit;
      cursor: pointer;
      background: var(--bg-2, #ffffff);
      border: 1px solid var(--border, #e2e8f0);
      border-radius: 10px;
      padding: 9px 11px 9px 14px;
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      align-items: stretch;
      gap: 5px;
      transition: transform 0.12s ease, box-shadow 0.12s ease;
    }

    /* Borda curva nas duas arestas (topo + direita) sobrepondo a borda do card e afinando até 0px */
    .asum-kpi::before {
      content: '';
      position: absolute;
      inset: -1px;
      border-top: 3.5px solid #94a3b8;
      border-right: 3.5px solid #94a3b8;
      border-left: 0 solid transparent;
      border-bottom: 0 solid transparent;
      border-top-right-radius: 10px;
      clip-path: polygon(100% 0, 0 0, 86% 3.5px, calc(100% - 3.5px) 14%, 100% 100%);
      -webkit-mask-image: radial-gradient(ellipse 115% 115% at 100% 0%, #000 0%, rgba(0, 0, 0, 0.72) 52%, rgba(0, 0, 0, 0.22) 82%, transparent 100%);
      mask-image: radial-gradient(ellipse 115% 115% at 100% 0%, #000 0%, rgba(0, 0, 0, 0.72) 52%, rgba(0, 0, 0, 0.22) 82%, transparent 100%);
      pointer-events: none;
    }

    .asum-kpi:hover {
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
    }

    .asum-kpi--hit {
      border-color: #bfdbfe;
      background:
        radial-gradient(
          ellipse 95% 115% at 100% 0%,
          rgba(37, 99, 235, 0.24) 0%,
          rgba(37, 99, 235, 0.11) 28%,
          rgba(37, 99, 235, 0.03) 62%,
          rgba(255, 255, 255, 0) 100%
        ),
        rgba(255, 255, 255, 0.96);
    }

    .asum-kpi--hit::before {
      border-top-color: #2563eb;
      border-right-color: #2563eb;
    }

    .asum-kpi--miss {
      border-color: #fecdd3;
      background:
        radial-gradient(
          ellipse 95% 115% at 100% 0%,
          rgba(192, 18, 45, 0.24) 0%,
          rgba(192, 18, 45, 0.11) 28%,
          rgba(192, 18, 45, 0.03) 62%,
          rgba(255, 255, 255, 0) 100%
        ),
        rgba(255, 255, 255, 0.96);
    }

    .asum-kpi--miss::before {
      border-top-color: #c0122d;
      border-right-color: #c0122d;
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
      font-size: 0.84rem;
      font-weight: 800;
      color: #0f172a;
    }

    .asum-status {
      font-size: 0.68rem;
      font-weight: 800;
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
    }

    .asum-status--hit { background: #dbeafe; color: #1e40af; }
    .asum-status--miss { background: #fee2e2; color: #991b1b; }
    .asum-status--empty { background: #e2e8f0; color: #334155; }

    .asum-kpi-mid {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 6px 8px;
    }

    .asum-kpi-val {
      font-size: 1.2rem;
      font-weight: 900;
      line-height: 1.1;
      color: #0f172a;
    }

    .asum-kpi--hit .asum-kpi-val { color: #1e40af; }
    .asum-kpi--miss .asum-kpi-val { color: #9f1239; }

    .asum-kpi-meta {
      font-size: 0.72rem;
      font-weight: 800;
      color: #1e293b;
    }

    .asum-kpi-delta {
      font-size: 0.69rem;
      font-weight: 700;
      color: #334155;
      margin-left: auto;
    }

    .asum-bar-wrap {
      padding: 2px 0;
    }

    .asum-bar-track {
      position: relative;
      height: 6px;
      border-radius: 999px;
      background: rgba(148, 163, 184, 0.22);
      overflow: visible;
    }

    .asum-bar-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.25s ease;
    }

    .asum-bar-fill--hit { background: #2563eb; }
    .asum-bar-fill--miss { background: #c0122d; }

    .asum-bar-meta {
      position: absolute;
      top: -3px;
      width: 2px;
      height: 12px;
      background: #0f172a;
      border-radius: 2px;
      transform: translateX(-1px);
    }

    .asum-kpi-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .asum-mini-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.66rem;
      font-weight: 800;
      padding: 2px 7px;
      border-radius: 999px;
      white-space: nowrap;
    }

    .asum-mini-ico {
      width: 11px;
      height: 11px;
      flex-shrink: 0;
    }

    .asum-mini-chip--hit { background: rgba(37, 99, 235, 0.14); color: #1e40af; }
    .asum-mini-chip--miss { background: rgba(192, 18, 45, 0.14); color: #9f1239; }
    .asum-mini-chip--neutral { background: rgba(100, 116, 139, 0.16); color: #1e293b; }

    .asum-kpi-ranks {
      margin-top: 4px;
      padding-top: 6px;
      border-top: 1px solid rgba(148, 163, 184, 0.25);
      display: grid;
      gap: 4px;
    }

    .asum-rank-line {
      font-size: 0.7rem;
      line-height: 1.38;
      color: #0f172a;
    }

    .asum-rank-label {
      font-weight: 800;
      margin-right: 4px;
      white-space: nowrap;
    }

    .asum-rank-more {
      font-weight: 700;
      opacity: 0.85;
    }

    .asum-rank-item {
      font-weight: 700;
      color: #0f172a;
    }

    .asum-rank-item strong {
      font-weight: 800;
    }

    .asum-rank-line--hit .asum-rank-label,
    .asum-rank-line--hit .asum-rank-item strong { color: #1e40af; }

    .asum-rank-line--miss .asum-rank-label,
    .asum-rank-line--miss .asum-rank-item strong { color: #9f1239; }
  `],
})
export class AnalyticExecutiveSummaryComponent {
  @Input({ required: true }) report!: GeneratedReport;
  @Input() scope: AnalyticSummaryScope = 'all';
  @Input() resolveTeamType?: ResolveTeamTypeFn;
  @Input() embedded = false;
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
