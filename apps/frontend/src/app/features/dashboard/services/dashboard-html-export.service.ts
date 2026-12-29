// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { Injectable } from '@angular/core';
import type { GeneratedReport, ReportKpiInsight } from '../../../core/api/scanner-api.service';
import type { OperationalDisplayOptions } from '../components/operational-display-options-dropdown.component';
import { isOperationalKpiVisible } from '../../../shared/utils/operational-display-filter.util';
import { buildOperationalSummaryView } from './operational-summary.helper';
import { buildKpiDateGroups, evaluateDayMetaHit, splitKpiDateGroups } from '../../../shared/utils/kpi-date-groups.util';
import { buildTimelineSegments, getEvidenceColor, tlFlexGrow, type TimelineSegment } from '../../../shared/utils/timeline-segment.utils';
import { resolveTimelineSegmentVisual, getScorecardRowBg, type TimelineSegmentTone } from '../../../shared/utils/timeline-color.utils';
import { computeKpiBarWidthPct, computeKpiMetaLinePct, formatKpiValue, getKpiDescription, getKpiVisualMeta } from '../../../shared/utils/kpi-descriptions.util';
import { buildIncidenceDetailUrl } from '../../../shared/utils/incidence-link.util';
import { HTML_EXPORT_CSS, HTML_EXPORT_SCRIPT } from './html-export-styles.util';

export interface HtmlExportSection {
  report: GeneratedReport;
  title: string;
  subtitle: string;
  dateRangeLabel?: string;
}

export interface HtmlExportHelpers {
  operationalDisplayOptions?: OperationalDisplayOptions;
  incidenceDetailUrlTemplate?: string;
  getAlerts: (kpi: string, ev: any) => Array<{ title: string; bodyHtml: string; isWarn?: boolean }>;
  getOciosoTotal: (ev: any) => number | null;
  getDynamicIncidenceForOrder?: (kpi: string, team: string, ev: any) => { tags?: Array<{ label: string; color?: string }>; flags?: Array<{ color?: string; html?: string; plainText?: string }> } | undefined;
  flagLabel: (kpi: string, flag: string) => string;
}

const IDLE_LABELS = new Set(['Sem OS', 'Desl. Intervalo | Sem OS', 'Partida', '1º Desloc.', 'Deslocamento p/OS', 'Antes Log Off']);

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function highlightMinHtml(raw: string): string {
  const clean = raw.replace(/<[^>]*>/g, '');
  return esc(clean).replace(/(\+?\d+(?:[.,]\d+)?\s*min\b)/gi, '<span class="hl-min">$1</span>');
}

function splitTimeDate(raw?: string): { time: string; date: string } {
  const t = (raw ?? '').trim();
  const i = t.indexOf(' ');
  return i === -1 ? { time: t, date: '' } : { time: t.slice(0, i), date: t.slice(i + 1).trim() };
}

function resolveTone(seg: TimelineSegment, ev: any): TimelineSegmentTone {
  if (seg.isInterval) {
    const alarm = (seg.flags?.length ?? 0) > 0 || ev?.flags?.includes('intervalo_por_ultimo') ||
      (ev?.fim_intervalo && (ev?.retorno_excedente_details?.from === ev?.fim_intervalo || ev?.fim_intervalo === ev?.liberada));
    return alarm ? 'interval-alarm' : 'interval';
  }
  const isIdle = (IDLE_LABELS.has(seg.label) || seg.label.startsWith('1º Desp.') || seg.label.startsWith('2º Desp.') || !!seg.isAnomaly) && seg.label !== 'Deslocamento p/OS';
  const hasFlags = (seg.flags?.length ?? 0) > 0;
  if (hasFlags && (isIdle || seg.label === 'Reparo' || seg.label === 'Log In' || seg.label === 'Retorno a base' || seg.label === 'Retorno Vazio')) return 'alarm';
  return isIdle ? 'idle' : 'normal';
}

@Injectable({ providedIn: 'root' })
export class DashboardHtmlExportService {
  private uid = 0;

  generateOperationalHtmlFile(section: HtmlExportSection, fileName: string, helpers: HtmlExportHelpers): File {
    const html = this.buildOperationalHtml(section, helpers);
    const safeName = fileName.endsWith('.html') ? fileName : `${fileName}.html`;
    return new File([html], safeName, { type: 'text/html' });
  }

  generateDespachoHtmlFile(section: HtmlExportSection, fileName: string, helpers: HtmlExportHelpers): File {
    const html = this.buildDespachoHtml(section, helpers);
    const safeName = fileName.endsWith('.html') ? fileName : `${fileName}.html`;
    return new File([html], safeName, { type: 'text/html' });
  }

  private renderTimeline(ev: any, hidePartida = false, trimToACaminho = false, startAt?: 'a_caminho' | 'no_local', endAt?: 'despachada' | 'liberada'): string {
    const segs = buildTimelineSegments(ev, hidePartida, trimToACaminho, startAt, endAt);
    if (!segs.length) return '';
    const grows = segs.map((s) => tlFlexGrow(s.durationMin));
    const totalGrow = grows.reduce((acc, g) => acc + g, 0) || 1;
    const spanPx = Math.max(260, segs.length * 95);
    const parts = segs.map((s, idx) => {
      const isLast = idx === segs.length - 1;
      const vis = resolveTimelineSegmentVisual(s, ev, resolveTone(s, ev));
      const grow = grows[idx];
      const dur = s.overrideDuration ?? `${s.durationMin} min`;
      const st = splitTimeDate(s.startTime);
      const et = splitTimeDate(s.endTime);
      const labelMinPx = Math.round(Math.max(82, (s.label.length + dur.length) * 5.8 + 26));
      const propMinPx = Math.round(76 + (grow / totalGrow) * spanPx);
      const segMinPx = segs.length > 1 ? Math.max(labelMinPx, propMinPx) : 0;
      const flexStyle = segs.length > 1
        ? `flex:${grow.toFixed(2)} 1 0%;min-width:${segMinPx}px`
        : 'flex:1 1 100%';
      return `<div class="tl-seg" style="${flexStyle}" title="${esc(s.label)}: ${esc(dur)} (${esc(s.startTime)} → ${esc(s.endTime)})">` +
        `<div class="tl-top" style="color:${vis.textHex}"><span>${esc(s.label)}</span>` +
        `<span class="tl-dur" style="background:${vis.pillBg};color:${vis.textHex}">${esc(dur)}</span>` +
        `${s.subtitle ? `<span style="font-size:.6rem;opacity:.85">${esc(s.subtitle)}</span>` : ''}</div>` +
        `<div class="tl-track" style="background:${vis.trackCss}">` +
        `<span class="tl-node tl-node--s" style="border-color:${vis.nodeHex}"></span>` +
        `${isLast ? `<span class="tl-node tl-node--e" style="border-color:${vis.nodeHex}"></span>` : ''}</div>` +
        `<div class="tl-mk tl-mk--s"><span class="tl-mk-l">${esc(s.startLabel)}</span><span><span class="tl-mk-t">${esc(st.time)}</span>${st.date ? `<span class="tl-mk-d">${esc(st.date)}</span>` : ''}</span></div>` +
        `${isLast ? `<div class="tl-mk tl-mk--e"><span class="tl-mk-l">${esc(s.endLabel)}</span><span><span class="tl-mk-t">${esc(et.time)}</span>${et.date ? `<span class="tl-mk-d">${esc(et.date)}</span>` : ''}</span></div>` : ''}` +
        `</div>`;
    }).join('');
    return `<div class="tl-wrap"><div class="tl-bar">${parts}</div></div>`;
  }

  private renderOrder(kpiKey: string, team: string, ev: any, helpers: HtmlExportHelpers, tlOpts: { hidePartida?: boolean; trim?: boolean; startAt?: 'a_caminho' | 'no_local'; endAt?: 'despachada' | 'liberada' }): string {
    const col = getEvidenceColor(ev);
    const cls = col === 'green' ? 'ev-item ev-item--green' : col === 'yellow' ? 'ev-item ev-item--yellow' : 'ev-item';
    const osPrefix = ev.seq_index ? `${ev.seq_index}ª OS ` : 'OS ';
    const osUrl = ev.nr_ordem ? buildIncidenceDetailUrl(helpers.incidenceDetailUrlTemplate, ev.nr_ordem) : null;
    const osTitle = ev.nr_ordem
      ? (osUrl ? `<a href="${esc(osUrl)}" target="_blank" rel="noopener">${esc(osPrefix + ev.nr_ordem)}</a>` : esc(osPrefix + ev.nr_ordem))
      : esc(ev.date_ref || '—');
    const dateSuffix = !ev.seq_index && ev.nr_ordem && (kpiKey === '1º Login' || kpiKey === '1º Desloc.' || kpiKey === 'Retorno Base') ? ` · ${esc(ev.date_ref || '')}` : '';

    const inc = helpers.getDynamicIncidenceForOrder?.(kpiKey, team, ev);
    const tagPills = (inc?.tags ?? []).map((t) => `<span class="wl-pill ${t.color === 'orange' ? 'wl-pill--warn' : 'wl-pill--blue'}">${esc(t.label)}</span>`).join('');
    const flagPills = (ev.flags ?? []).map((f: string) => `<span class="wl-pill wl-pill--red">${esc(helpers.flagLabel(kpiKey, f))}</span>`).join('');
    const metaParts = [
      ev.classe ? `<strong>Classe:</strong> ${esc(ev.classe)}` : '',
      ev.causa ? `<strong>Causa:</strong> ${esc(ev.causa)}` : '',
      ev.fim_calendario ? `<strong>Fim do Calendário:</strong> ${esc(ev.fim_calendario)}` : '',
    ].filter(Boolean);

    const alerts = helpers.getAlerts(kpiKey, ev);
    const alertLis = alerts.map((a) => `<li class="ev-alert ${a.isWarn ? 'ev-alert--warn' : ''}"><strong>${esc(a.title)}</strong> ${highlightMinHtml(a.bodyHtml)}</li>`).join('');
    const blueLis = (inc?.flags ?? []).filter((f) => f.html || f.plainText).map((f) => `<li class="ev-alert ev-alert--blue">${f.html ?? esc(f.plainText)}</li>`).join('');

    return `<div class="${cls}">` +
      `<div class="ev-head"><span class="ev-os">${osTitle}${dateSuffix}</span>${tagPills}${flagPills}</div>` +
      `${metaParts.length ? `<p class="ev-causa">${metaParts.join(' · ')}</p>` : ''}` +
      `${this.renderTimeline(ev, !!tlOpts.hidePartida, !!tlOpts.trim, tlOpts.startAt, tlOpts.endAt)}` +
      `${alertLis || blueLis ? `<ul class="ev-alerts">${alertLis}${blueLis}</ul>` : ''}` +
      `</div>`;
  }

  private renderDateGroups(kpiKey: string, team: string, top: any[], extra: any[], helpers: HtmlExportHelpers, tlOpts: { hidePartida?: boolean; trim?: boolean }): string {
    const mode = helpers.operationalDisplayOptions?.osExpansionMode ?? 'default';
    const groups = buildKpiDateGroups(top, extra, mode, (ev) => helpers.getOciosoTotal(ev));
    const { flaggedGroups, cleanGroups } = splitKpiDateGroups(groups);

    const renderMoreBtn = (hiddenItems: any[], labelOpen: string, labelClose: string) => {
      const hidId = `hid-${++this.uid}`;
      const colors = hiddenItems.map((e) => getEvidenceColor(e));
      const bg = colors.includes('red')
        ? 'linear-gradient(90deg,#ffe4e6,#fecdd3)'
        : colors.includes('yellow')
          ? 'linear-gradient(90deg,#fef9c3,#fde68a)'
          : 'linear-gradient(90deg,#eff6ff,#dbeafe)';
      return { hidId, btn: `<button type="button" class="btn-more" style="background:${bg};color:#0f172a" data-toggle-target="${hidId}" data-open-label="${esc(labelOpen)}" data-close-label="${esc(labelClose)}">${esc(labelOpen)}</button>` };
    };

    const renderGroup = (grp: any) => {
      const all = [...(grp.visibleItems ?? []), ...(grp.hiddenItems ?? [])];
      const hit = evaluateDayMetaHit(kpiKey, all);
      const visHtml = (grp.visibleItems ?? []).map((ev: any) => this.renderOrder(kpiKey, team, ev, helpers, tlOpts)).join('');
      let hidHtml = '';
      if ((grp.hiddenItems ?? []).length > 0) {
        const itemsHtml = grp.hiddenItems.map((ev: any) => this.renderOrder(kpiKey, team, ev, helpers, tlOpts)).join('');
        const { hidId, btn } = renderMoreBtn(grp.hiddenItems, `▼ Ver mais ${grp.hiddenItems.length} OS`, '▲ Mostrar menos');
        hidHtml = `<div id="${hidId}" class="is-hidden" style="display:grid;gap:6px">${itemsHtml}</div>${btn}`;
      }
      return `<div class="date-strip ${hit ? 'date-strip--hit' : ''}"><span class="date-strip-lbl">${esc(grp.dateRef)}</span><span class="wl-pill ${hit ? 'wl-pill--blue' : 'wl-pill--red'}">${all.length} ${all.length === 1 ? 'OS' : 'OSs'}</span></div>${visHtml}${hidHtml}`;
    };

    let html = flaggedGroups.map(renderGroup).join('');
    if (cleanGroups.length > 0) {
      const cid = `clean-${++this.uid}`;
      html += `<div class="clean-box"><button type="button" class="clean-btn" data-toggle-target="${cid}" data-open-label="▸ Dias sem red flags / sem desvios (${cleanGroups.length})" data-close-label="▾ Dias sem red flags / sem desvios (${cleanGroups.length})">▸ Dias sem red flags / sem desvios (${cleanGroups.length})</button>` +
        `<div id="${cid}" class="is-hidden" style="display:grid;gap:6px;margin-top:8px">${cleanGroups.map(renderGroup).join('')}</div></div>`;
    }
    return html;
  }

  private renderExecutiveSummary(report: GeneratedReport, visibleKpis: ReportKpiInsight[]): string {
    const v = buildOperationalSummaryView(report, visibleKpis);
    if (!v) return '';
    const hitAdh = v.scoreAdherencePct >= 50;
    const pills = [
      ...v.alerts.map((a) => `<span class="wl-pill ${a.kind === 'warn' ? 'wl-pill--warn' : 'wl-pill--red'}" title="${esc(a.text)}">${esc(a.text)}</span>`),
      ...(report.executiveSummary?.topActionIssues ?? []).map((raw) => `<span class="wl-pill wl-pill--muted" title="${esc(raw)}">${esc(raw.split(':')[0].trim())}</span>`),
    ].join('');

    const cards = v.kpiCards.map((c) => `
      <a href="#kpi-${c.index}" class="opsum-kpi ${c.hitMeta ? '' : 'opsum-kpi--miss'}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <strong style="font-size:.76rem">${esc(c.kpi)}</strong>
          <span class="wl-pill ${c.hitMeta ? 'wl-pill--blue' : 'wl-pill--red'}">${c.hitMeta ? 'Na Meta' : 'Fora'}</span>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:6px">
          <strong style="font-size:1.15rem" class="${c.hitMeta ? 'is-hit' : 'is-miss'}">${esc(c.averageText)}</strong>
          <span style="font-size:.66rem;color:#64748b;font-weight:700">Meta ${esc(c.metaText)}</span>
        </div>
        <div>
          <div class="opsum-res-track"><div class="${c.hitMeta ? 'opsum-bar-b' : 'opsum-bar-r'} opsum-res-fill" style="width:${c.resultBarPct}%"></div><span class="opsum-res-meta" style="left:${c.metaLinePct}%"></span></div>
          <div style="display:flex;justify-content:space-between;font-size:.63rem;font-weight:700;margin-top:3px">
            <span class="is-hit">${c.onMetaCount > 0 ? `${c.onMetaCount} ${c.onMetaCount === 1 ? 'equipe' : 'equipes'} na meta` : ''}</span>
            <span class="is-miss">${c.offMetaCount > 0 ? `${c.offMetaCount} ${c.offMetaCount === 1 ? 'equipe' : 'equipes'} fora da meta` : ''}</span>
          </div>
        </div>
        <div style="font-size:.64rem;color:#475569;padding-top:4px;border-top:1px dashed rgba(148,163,184,0.35)">
          ${c.worstLabel ? `<span class="is-miss" style="font-weight:700">Crítico:</span> <strong>${esc(c.worstLabel)}</strong>` : '<span class="is-hit" style="font-weight:700">100% das equipes na meta</span>'}
        </div>
      </a>`).join('');

    return `<section class="wl-card" id="rpt-exec-summary" data-supervisor-only="true">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding-bottom:8px;border-bottom:1px solid #f1f5f9">
        <div><strong style="font-size:.92rem">Painel Gerencial Operacional</strong> <span style="font-size:.73rem;color:#64748b;margin-left:8px">${v.totalTeams} equipes · ${v.periodDays} ${v.periodDays === 1 ? 'dia' : 'dias'}</span></div>
        <div style="display:flex;flex-wrap:wrap;gap:5px">${pills}</div>
      </div>
      <div class="opsum-body">
        <div class="opsum-side">
          <div class="opsum-hero ${hitAdh ? '' : 'opsum-hero--miss'}">
            <span class="opsum-lbl">Equipes na Meta (≥85 pts)</span>
            <div style="display:flex;justify-content:space-between;align-items:baseline"><span class="opsum-big">${v.scoreAdherencePct}%</span><span style="font-size:.78rem;font-weight:700;color:#475569">${v.teamsOnScoreMeta}/${v.totalTeams}</span></div>
            <div class="opsum-bar" style="height:7px"><div class="opsum-bar-b" style="width:${v.scoreAdherencePct}%"></div><div class="opsum-bar-r" style="width:${100 - v.scoreAdherencePct}%"></div></div>
          </div>
          <div class="opsum-mini-grid">
            <div class="opsum-mini"><span class="opsum-lbl">Score Médio</span><strong class="${v.avgScore >= 85 ? 'is-hit' : 'is-miss'}">${v.avgScore.toFixed(1).replace('.', ',')} pts</strong></div>
            <div class="opsum-mini"><span class="opsum-lbl">KPIs na Meta</span><strong class="${v.kpisHitCount >= v.kpisTotalCount / 2 ? 'is-hit' : 'is-miss'}">${v.kpisHitCount}/${v.kpisTotalCount}</strong></div>
            <div class="opsum-mini opsum-mini--full"><span class="opsum-lbl">Equipes Críticas (≥3 KPIs fora)</span><strong class="${v.criticalTeamsCount === 0 ? 'is-hit' : 'is-miss'}">${v.criticalTeamsCount} de ${v.totalTeams} equipes</strong></div>
          </div>
        </div>
        <div class="opsum-grid">${cards}</div>
      </div>
    </section>`;
  }

  private renderKpiSection(kpi: ReportKpiInsight, idx: number, report: GeneratedReport, helpers: HtmlExportHelpers): string {
    const dirUp = kpi.direction === 'higher-is-better';
    const hit = dirUp ? kpi.average >= kpi.metaTarget : kpi.average <= kpi.metaTarget;
    const desc = getKpiDescription(kpi.kpi);
    const metaInfo = getKpiVisualMeta(kpi.kpi);
    const metaLinePct = computeKpiMetaLinePct(kpi.metaTarget, kpi);

    const barRow = (pos: string, name: string, val: number, cls: string, teamAttr?: string) =>
      `<div class="bar-row"${teamAttr ? ` data-team="${esc(teamAttr)}"` : ''}><span style="color:#64748b;font-weight:700">${esc(pos)}</span><strong style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(name)}</strong>` +
      `<div class="bar-track"><div class="bar-fill ${cls}" style="width:${computeKpiBarWidthPct(val, kpi)}%"></div><div class="bar-meta-line" style="left:${metaLinePct}%"></div></div>` +
      `<strong style="text-align:right">${esc(formatKpiValue(val, kpi.kpi))}</strong></div>`;

    const barsHtml = [
      ...(kpi.topTeams ?? []).map((t, i) => barRow(`${i + 1}`, t.team, t.value, 'bar-fill--good', t.team)),
      barRow('—', 'Média geral', kpi.average, 'bar-fill--avg'),
      ...(kpi.opportunityTeams ?? []).map((t, i) => barRow(`${i + 1}`, t.team, t.value, 'bar-fill--bad', t.team)),
    ].join('');

    let drillHtml = '';
    if (kpi.kpi === 'TaskTime' && kpi.taskTimeAnalysis?.length) {
      drillHtml = kpi.taskTimeAnalysis.map((a) => `
        <div class="team-block" data-team="${esc(a.team)}">
          <div class="team-head"><span class="team-name">${esc(a.team)}</span><span class="wl-pill wl-pill--red">TaskTime ${a.taskTimePct.toFixed(1)}% (-${a.gap.toFixed(1)} pp)</span><span class="wl-pill wl-pill--blue">${a.workedDays} ${a.workedDays === 1 ? 'dia' : 'dias'}</span><span style="font-size:.72rem;color:#64748b;margin-left:auto">HD méd: ${a.hdAvgMin} min/dia · OS: ${a.prodOrders} prod / ${a.impOrders} IMP</span></div>
          <div class="tt-bar" title="Linha preta = Meta 50% de Reparo Produtivo">
            <div style="width:${a.prodPct}%;background:#2563eb" title="Reparo Produtivo: ${a.trProdAvgMin} min/dia (${a.prodPct.toFixed(1)}%)"></div>
            <div style="width:${a.tlPct}%;background:#eab308" title="Deslocamento: ${a.tlAvgMin} min/dia (${a.tlPct.toFixed(1)}%)"></div>
            <div style="width:${a.impPct}%;background:#ea580c" title="Improdutivas (IMP): ${a.trImpAvgMin} min/dia (${a.impPct.toFixed(1)}%)"></div>
            <div style="width:${a.idlePct}%;background:#dc2626" title="Ociosidade / Sem OS: ${a.idleAvgMin} min/dia (${a.idlePct.toFixed(1)}%)"></div>
            <div class="tt-meta"></div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;font-size:.71rem;font-weight:700">
            <span style="color:#1d4ed8">● Reparo Prod.: ${a.trProdAvgMin}m (${a.prodPct.toFixed(1)}%)</span>
            <span style="color:#a16207">● Desloc.: ${a.tlAvgMin}m (${a.tlPct.toFixed(1)}%)</span>
            <span style="color:#c2410c">● IMP: ${a.trImpAvgMin}m (${a.impPct.toFixed(1)}%)</span>
            <span style="color:#b91c3a">● Ociosidade: ${a.idleAvgMin}m (${a.idlePct.toFixed(1)}%)</span>
          </div>
        </div>`).join('');
    } else if (kpi.kpi === 'OS Dia' && report.specialAnalysis.osDiaAnalysis?.length) {
      drillHtml = report.specialAnalysis.osDiaAnalysis.filter((a) => a.flaggedOrders.length > 0).map((a) =>
        `<div class="team-block" data-team="${esc(a.team)}"><div class="team-head"><span class="team-name">${esc(a.team)}</span><span class="wl-pill wl-pill--red">Gap ${a.gap.toFixed(1)} OS/dia</span></div>${this.renderDateGroups('OS Dia', a.team, a.flaggedOrders, a.extraFlaggedOrders ?? [], helpers, {})}</div>`
      ).join('');
    } else if (kpi.kpi === 'Eficiência' && kpi.evidenceAnalysis?.length) {
      drillHtml = kpi.evidenceAnalysis.filter((a) => a.flaggedOrders.length > 0).map((a) =>
        `<div class="team-block" data-team="${esc(a.team)}"><div class="team-head"><span class="team-name">${esc(a.team)}</span><span class="wl-pill ${a.analysisType === 'top_performer' ? 'wl-pill--blue' : 'wl-pill--red'}">${a.eficienciaValue}% efic.</span></div>${this.renderDateGroups('Eficiência', a.team, a.flaggedOrders, a.extraFlaggedOrders ?? [], helpers, { hidePartida: true, trim: true })}</div>`
      ).join('');
    } else if (kpi.kpi === 'Utilização' && report.specialAnalysis.utilizacaoAnalysis?.length) {
      drillHtml = report.specialAnalysis.utilizacaoAnalysis.filter((a) => a.flaggedOrders.length > 0).map((a) =>
        `<div class="team-block" data-team="${esc(a.team)}"><div class="team-head"><span class="team-name">${esc(a.team)}</span><span class="wl-pill wl-pill--red">${a.utilizacaoValue}% util.</span></div>${this.renderDateGroups('Utilização', a.team, a.flaggedOrders, a.extraFlaggedOrders ?? [], helpers, {})}</div>`
      ).join('');
    } else if (kpi.kpi === 'TMR Secundário' && kpi.tmrSecundarioAnalysis?.length) {
      drillHtml = kpi.tmrSecundarioAnalysis.map((a) => {
        const causesHtml = a.topCauses?.length ? `<div style="display:flex;flex-wrap:wrap;gap:5px;font-size:.69rem;align-items:center"><strong>Principais Causas (BT):</strong>${a.topCauses.map((c) => `<span class="wl-pill wl-pill--muted">${esc(c.causa)} · ${c.count} OS · méd. ${c.avgTrMin.toFixed(1)}m</span>`).join('')}</div>` : '';
        const renderTmrList = (list: any[]) => {
          const byDate = new Map<string, any[]>();
          for (const o of list) { const d = o.date_ref || '—'; byDate.set(d, [...(byDate.get(d) ?? []), o]); }
          return Array.from(byDate.entries()).map(([d, items]) => {
            const dayTmr = items[0]?.day_tmr_min;
            const hitDay = dayTmr != null && dayTmr <= a.metaTarget;
            const cnt = items[0]?.day_orders_count ?? items.length;
            return `<div class="date-strip ${hitDay ? 'date-strip--hit' : ''}"><span class="date-strip-lbl">${esc(d)}</span><div style="display:flex;gap:6px;align-items:center"><span class="wl-pill ${hitDay ? 'wl-pill--blue' : 'wl-pill--red'}">${cnt} ${cnt === 1 ? 'OS' : 'OSs'}</span>${dayTmr != null ? `<span class="wl-pill ${hitDay ? 'wl-pill--blue' : 'wl-pill--red'}">TMR do dia: ${dayTmr.toFixed(1)}m</span>` : ''}</div></div>` +
              items.map((o) => this.renderOrder('TMR Secundário', a.team, o, helpers, { hidePartida: true, trim: true })).join('');
          }).join('');
        };
        const margId = `tmr-marg-${++this.uid}`;
        const margHtml = a.marginalOrders?.length
          ? `<div class="clean-box"><button type="button" class="clean-btn" data-toggle-target="${margId}" data-open-label="▸ Recolhidos (${a.marginalOrders.length} OS)" data-close-label="▾ Recolhidos (${a.marginalOrders.length} OS)">▸ Recolhidos (${a.marginalOrders.length} OS)</button><div id="${margId}" class="is-hidden" style="display:grid;gap:6px;margin-top:8px">${renderTmrList(a.marginalOrders)}</div></div>`
          : '';
        return `<div class="team-block" data-team="${esc(a.team)}"><div class="team-head"><span class="team-name">${esc(a.team)}</span><span class="wl-pill wl-pill--red">TMR Sec. ${a.tmrSecundarioValue.toFixed(1)} min (+${a.gap.toFixed(1)}m)</span><span class="wl-pill wl-pill--blue" title="Dias acima da meta diária de ${a.metaTarget} min">${a.daysAboveMeta}/${a.workedDays} dias >${a.metaTarget}m</span></div>${causesHtml}${renderTmrList(a.flaggedOrders ?? [])}${margHtml}</div>`;
      }).join('');
    } else if (kpi.kpi === 'TME IMP' && kpi.tmeImpAnalysis?.length) {
      drillHtml = kpi.tmeImpAnalysis.filter((a) => a.flaggedOrders.length > 0).map((a) =>
        `<div class="team-block" data-team="${esc(a.team)}"><div class="team-head"><span class="team-name">${esc(a.team)}</span><span class="wl-pill wl-pill--red">+${a.gap.toFixed(1)} min s/meta</span></div>${this.renderDateGroups('TME IMP', a.team, a.flaggedOrders, a.extraFlaggedOrders ?? [], helpers, { hidePartida: true, trim: true })}</div>`
      ).join('');
    } else if (kpi.kpi === '1º Login' && kpi.primeiroLoginAnalysis?.length) {
      drillHtml = kpi.primeiroLoginAnalysis.filter((a) => a.flaggedDays.length > 0).map((a) => this.renderDayListBlock('1º Login', a.team, a.gap, a.flaggedDays, a.extraFlaggedDays ?? [], helpers, { endAt: 'despachada' })).join('');
    } else if (kpi.kpi === '1º Desloc.' && kpi.primeiroDeslocAnalysis?.length) {
      drillHtml = kpi.primeiroDeslocAnalysis.filter((a) => a.flaggedDays.length > 0).map((a) => this.renderDayListBlock('1º Desloc.', a.team, a.gap, a.flaggedDays, a.extraFlaggedDays ?? [], helpers, {})).join('');
    } else if (kpi.kpi === 'Retorno Base' && kpi.retornoBaseAnalysis?.length) {
      drillHtml = kpi.retornoBaseAnalysis.filter((a) => a.flaggedDays.length > 0).map((a) => this.renderDayListBlock('Retorno Base', a.team, a.gap, a.flaggedDays, a.extraFlaggedDays ?? [], helpers, { startAt: 'no_local' })).join('');
    }

    return `<section class="wl-card ${hit ? 'wl-card--hit' : 'wl-card--miss'}" id="kpi-${idx}">
      <div class="kpi-head">
        <div><h2 class="kpi-title">${esc(kpi.kpi)}</h2>${desc ? `<p class="kpi-desc">${esc(desc)}</p>` : ''}</div>
        <div class="kpi-chips">
          ${metaInfo ? `<span class="wl-pill wl-pill--muted">Peso ${metaInfo.metaPts} pts</span>` : ''}
          <span class="wl-pill wl-pill--muted">Meta ${esc(formatKpiValue(kpi.metaTarget, kpi.kpi))}</span>
          <span class="wl-pill wl-pill--muted">Média ${esc(formatKpiValue(kpi.average, kpi.kpi))}</span>
          <span class="wl-pill ${hit ? 'wl-pill--blue' : 'wl-pill--red'}">${hit ? 'Na Meta' : 'Fora da Meta'}</span>
        </div>
      </div>
      <div>${barsHtml}</div>
      ${drillHtml ? `<div style="display:grid;gap:12px;margin-top:6px">${drillHtml}</div>` : ''}
    </section>`;
  }

  private renderDayListBlock(kpiKey: string, team: string, gap: number, flagged: any[], extra: any[], helpers: HtmlExportHelpers, tlOpts: { startAt?: 'a_caminho' | 'no_local'; endAt?: 'despachada' | 'liberada' }): string {
    const mainHtml = flagged.map((d) => this.renderOrder(kpiKey, team, d, helpers, tlOpts)).join('');
    let extraHtml = '';
    if (extra.length > 0) {
      const eid = `extra-day-${++this.uid}`;
      extraHtml = `<div id="${eid}" class="is-hidden" style="display:grid;gap:6px">${extra.map((d) => this.renderOrder(kpiKey, team, d, helpers, tlOpts)).join('')}</div>` +
        `<button type="button" class="btn-more" data-toggle-target="${eid}" data-open-label="▼ Ver mais ${extra.length} dia(s)..." data-close-label="▲ Ver menos">▼ Ver mais ${extra.length} dia(s)...</button>`;
    }
    return `<div class="team-block" data-team="${esc(team)}"><div class="team-head"><span class="team-name">${esc(team)}</span><span class="wl-pill wl-pill--red">${gap > 0 ? '+' : ''}${gap.toFixed(1)} min s/meta</span></div>${mainHtml}${extraHtml}</div>`;
  }

  private renderScorecard(report: GeneratedReport): string {
    const rows = report.teamScorecard ?? [];
    if (!rows.length) return '';
    const cell = (val: string, st?: 'above' | 'below', pts?: number, maxPts?: number) =>
      `<td style="color:${st === 'above' ? '#1d4ed8' : st === 'below' ? '#c0122d' : '#0f172a'};font-weight:700" title="${pts != null && maxPts ? `${pts.toFixed(1)} / ${maxPts} pts` : ''}">${esc(val)}${pts != null ? `<span class="sc-pts">${pts.toFixed(1)}p</span>` : ''}</td>`;
    const body = rows.map((r) => `
      <tr data-team="${esc(r.team)}" style="background:${getScorecardRowBg(r.score)}">
        <td>${esc(r.team)}</td><td><strong>${r.classificacao ? `${r.classificacao}º` : '—'}</strong></td>
        <td style="font-weight:800;color:${r.score >= 85 ? '#1e40af' : '#c0122d'}" title="${r.kpisHit ?? 0}/${r.totalKpis ?? 9} metas batidas">${r.score.toFixed(1)} pts</td>
        <td>${r.diasTrabalhados ?? '—'}</td>
        ${cell(r.kpis.osDia != null ? r.kpis.osDia.toFixed(1) : '—', r.kpiStatus.osDia, r.kpiPoints?.osDia, 15)}
        ${cell(r.kpis.eficiencia != null ? `${Math.round(r.kpis.eficiencia)}%` : '—', r.kpiStatus.eficiencia, r.kpiPoints?.eficiencia, 10)}
        ${cell(r.kpis.utilizacao != null ? `${Math.round(r.kpis.utilizacao)}%` : '—', r.kpiStatus.utilizacao, r.kpiPoints?.utilizacao, 10)}
        ${cell(r.kpis.taskTime != null ? `${r.kpis.taskTime.toFixed(1)}%` : '—', r.kpiStatus.taskTime, r.kpiPoints?.taskTime, 15)}
        ${cell(r.kpis.tmrSecundario != null ? r.kpis.tmrSecundario.toFixed(1) : '—', r.kpiStatus.tmrSecundario, r.kpiPoints?.tmrSecundario, 15)}
        ${cell(r.kpis.tmeImp != null ? `${Math.round(r.kpis.tmeImp)}` : '—', r.kpiStatus.tmeImp, r.kpiPoints?.tmeImp, 10)}
        ${cell(r.kpis.primeiroLogin != null ? `${Math.round(r.kpis.primeiroLogin)}` : '—', r.kpiStatus.primeiroLogin, r.kpiPoints?.primeiroLogin, 10)}
        ${cell(r.kpis.primeiroDesloc != null ? `${Math.round(r.kpis.primeiroDesloc)}` : '—', r.kpiStatus.primeiroDesloc, r.kpiPoints?.primeiroDesloc, 10)}
        ${cell(r.kpis.retornoBase != null ? `${Math.round(r.kpis.retornoBase)}` : '—', r.kpiStatus.retornoBase, r.kpiPoints?.retornoBase, 5)}
      </tr>`).join('');
    return `<section class="wl-card" id="rpt-scorecard"><h2 class="kpi-title">Scorecard & Ranking Ponderado por Equipe</h2><div class="sc-wrap"><table class="sc-table"><thead><tr><th>Equipe</th><th>#</th><th>Score</th><th>Dias</th><th>OS/Dia</th><th>Eficiência</th><th>Utilização</th><th>TaskTime</th><th>TMR Sec.</th><th>TME IMP</th><th>1º Login</th><th>1º Desloc.</th><th>Ret. Base</th></tr></thead><tbody>${body}</tbody></table></div></section>`;
  }

  private renderDeviations(report: GeneratedReport): string {
    const devs = report.deviations?.mostRecurring ?? [];
    if (!devs.length) return '';
    const left = devs.map((d) => `<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid #f1f5f9;font-size:.76rem"><span>${esc(d.category)}</span><strong style="color:#c0122d">${d.occurrences}</strong></div>`).join('');
    const right = (report.deviations?.teamBreakdown ?? []).map((t) => `<div data-team="${esc(t.team)}" style="padding:4px 0;border-bottom:1px solid #f1f5f9;font-size:.74rem"><strong>${esc(t.team)}:</strong> <span style="color:#475569">${esc(t.deviations.join(' · '))}</span></div>`).join('');
    return `<section class="wl-card" id="rpt-deviations"><h2 class="kpi-title">Desvios de Padrão Operacional</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px"><div data-supervisor-only="true"><strong style="font-size:.76rem;color:#64748b">Mais Recorrentes</strong>${left}</div>${right ? `<div><strong style="font-size:.76rem;color:#64748b">Por Equipe</strong>${right}</div>` : ''}</div></section>`;
  }

  private renderActionPlans(report: GeneratedReport): string {
    const plans = report.specialAnalysis?.actionPlan ?? [];
    if (!plans.length) return '';
    const cards = plans.map((p) => {
      const items = (p.items ?? []).map((it) => `
        <div class="ap-item ${it.severity === 'critico' ? 'ap-item--crit' : ''}">
          <div style="display:flex;flex-wrap:wrap;gap:5px;align-items:center">
            <span class="wl-pill wl-pill--red">${it.priority}º</span><strong>${esc(it.title)}</strong>
            <span class="wl-pill wl-pill--blue">${esc(it.owner)}</span>
            ${it.pointsLost > 0 ? `<span style="margin-left:auto;font-weight:700;color:#b91c3a">-${it.pointsLost.toFixed(1)} pts</span>` : ''}
          </div>
          <div><strong>Diagnóstico:</strong> ${esc(it.diagnosis)}</div>
          <div style="background:#f1f5f9;padding:4px 7px;border-radius:6px"><strong>→ Ação:</strong> ${esc(it.action)}</div>
        </div>`).join('');
      return `<div class="wl-card wl-card--miss" data-team="${esc(p.team)}" style="padding:14px 16px">
        <div class="team-head"><span class="team-name" style="color:#c0122d">${esc(p.team)}</span>${p.rankPosition ? `<span class="wl-pill wl-pill--muted">#${p.rankPosition}</span>` : ''}${p.currentScore != null ? `<span class="wl-pill wl-pill--blue">${p.currentScore.toFixed(1)} pts</span>` : ''}${p.potentialGainPts ? `<span class="wl-pill wl-pill--blue" style="margin-left:auto">+${p.potentialGainPts.toFixed(1)} pts</span>` : ''}</div>
        ${p.primaryBottleneck ? `<div style="font-size:.73rem;color:#334155"><strong>Foco nº 1:</strong> ${esc(p.primaryBottleneck)}</div>` : ''}
        <div style="display:grid;gap:6px">${items}</div>
      </div>`;
    }).join('');
    return `<section class="wl-card" id="rpt-action-plan"><h2 class="kpi-title">Plano de Ação Inteligente por Equipe</h2><div class="ap-grid">${cards}</div></section>`;
  }

  private renderSupervisorExportBar(teams: string[]): string {
    if (teams.length <= 1) return '';
    const localPort = (typeof window !== 'undefined' && window.location.port && window.location.port !== '4200') ? window.location.port : '3001';
    const opts = teams.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
    const shareSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>';
    const dlSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
    return `<div class="sup-bar" data-supervisor-only="true" data-local-port="${esc(localPort)}"><div class="sup-bar-info"><strong>Filtrar e Compartilhar por Equipe</strong><span>Selecione uma equipe para visualizar apenas os dados dela e compartilhar o HTML individual</span></div><div class="sup-bar-ctrl"><select id="wlTeamSelect" class="sup-select" aria-label="Selecionar equipe"><option value="">Todas as equipes (visão geral)</option>${opts}</select><button type="button" id="wlTeamShareBtn" class="sup-btn" disabled>${shareSvg}<span>Compartilhar</span></button><button type="button" id="wlTeamExportBtn" class="sup-btn sup-btn--ghost" disabled title="Baixar HTML individual">${dlSvg}<span>Baixar</span></button></div></div>`;
  }

  private collectReportTeams(report: GeneratedReport, visibleKpis: ReportKpiInsight[]): string[] {
    const set = new Set<string>();
    (report.teamScorecard ?? []).forEach((r) => set.add(r.team));
    visibleKpis.forEach((k) => {
      (k.topTeams ?? []).forEach((t) => set.add(t.team));
      (k.opportunityTeams ?? []).forEach((t) => set.add(t.team));
    });
    (report.specialAnalysis?.actionPlan ?? []).forEach((p) => set.add(p.team));
    (report.specialAnalysis?.osDiaAnalysis ?? []).forEach((a) => set.add(a.team));
    return Array.from(set).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }

  private buildPerTeamSummaryMap(report: GeneratedReport, visibleKpis: ReportKpiInsight[]): Record<string, any> {
    const kpiToField: Record<string, keyof NonNullable<GeneratedReport['teamScorecard']>[number]['kpis']> = {
      'OS Dia': 'osDia', 'Eficiência': 'eficiencia', 'Utilização': 'utilizacao',
      'TaskTime': 'taskTime', 'TMR Secundário': 'tmrSecundario', 'TME IMP': 'tmeImp',
      '1º Login': 'primeiroLogin', '1º Desloc.': 'primeiroDesloc', 'Retorno Base': 'retornoBase',
    };
    const out: Record<string, any> = {};
    for (const r of report.teamScorecard ?? []) {
      const kpis = visibleKpis.map((k, idx) => {
        const field = kpiToField[k.kpi];
        const raw = field ? r.kpis?.[field] : undefined;
        if (raw == null) return null;
        const hit = field && r.kpiStatus?.[field]
          ? r.kpiStatus[field] === 'above'
          : (k.direction === 'higher-is-better' ? raw >= k.metaTarget : raw <= k.metaTarget);
        const pts = field ? r.kpiPoints?.[field] : undefined;
        const metaInfo = getKpiVisualMeta(k.kpi);
        return {
          index: idx,
          kpi: k.kpi,
          valueText: formatKpiValue(raw, k.kpi),
          metaText: formatKpiValue(k.metaTarget, k.kpi),
          hit,
          resultBarPct: computeKpiBarWidthPct(raw, k),
          metaLinePct: computeKpiMetaLinePct(k.metaTarget, k),
          ptsText: pts != null && metaInfo ? `${pts.toFixed(1).replace('.', ',')} / ${metaInfo.metaPts} pts` : '',
        };
      }).filter(Boolean);
      const hitCount = kpis.filter((x: any) => x.hit).length;
      out[r.team] = {
        team: r.team,
        score: r.score ?? 0,
        rank: r.classificacao ?? null,
        days: r.diasTrabalhados ?? null,
        kpisHit: r.kpisHit ?? hitCount,
        totalKpis: r.totalKpis ?? kpis.length,
        kpis,
      };
    }
    return out;
  }

  private buildOperationalHtml(section: HtmlExportSection, helpers: HtmlExportHelpers): string {
    this.uid = 0;
    const { report, title, subtitle, dateRangeLabel } = section;
    const opOpts = helpers.operationalDisplayOptions;
    const visibleKpis = report.kpis.filter((k) => isOperationalKpiVisible(k.kpi, opOpts));
    const allTeams = this.collectReportTeams(report, visibleKpis);
    const teamSummariesJson = allTeams.length > 1
      ? JSON.stringify(this.buildPerTeamSummaryMap(report, visibleKpis)).replace(/</g, '\\u003c')
      : '';

    const tocLinks = [
      ...(opOpts?.showExecutiveSummary !== false ? [`<a href="#rpt-exec-summary" class="aux"><span class="toc-dot"></span><span class="toc-tip">Painel Gerencial</span></a>`] : []),
      ...visibleKpis.map((k, i) => `<a href="#kpi-${i}"><span class="toc-dot"></span><span class="toc-tip">${esc(k.kpi)}</span></a>`),
      ...(opOpts?.showScorecard !== false && report.teamScorecard?.length ? [`<a href="#rpt-scorecard" class="aux"><span class="toc-dot"></span><span class="toc-tip">Ranking</span></a>`] : []),
      ...(report.deviations?.mostRecurring?.length ? [`<a href="#rpt-deviations" class="aux"><span class="toc-dot"></span><span class="toc-tip">Desvios</span></a>`] : []),
      ...(opOpts?.showActionPlan !== false && report.specialAnalysis?.actionPlan?.length ? [`<a href="#rpt-action-plan" class="aux"><span class="toc-dot"></span><span class="toc-tip">Plano de Ação</span></a>`] : []),
    ].join('');

    const heroHtml = `<header class="wl-hero"><div><div class="wl-hero-brand"><h1 class="wl-hero-title">WorkLine</h1><span class="wl-hero-badge">Relatório Operacional</span></div><div class="wl-hero-sub">${esc(title)}${subtitle ? ` · ${esc(subtitle)}` : ''}${dateRangeLabel ? ` · Período: <strong>${esc(dateRangeLabel)}</strong>` : ''}</div></div><span class="wl-hero-tag">Relatório Interativo</span></header>`;
    const summaryHtml = opOpts?.showExecutiveSummary !== false ? this.renderExecutiveSummary(report, visibleKpis) : '';
    const unifiedTopHtml = `<div class="wl-unified-card">${heroHtml}${summaryHtml}</div>`;

    const body = [
      unifiedTopHtml,
      this.renderSupervisorExportBar(allTeams),
      ...visibleKpis.map((k, i) => this.renderKpiSection(k, i, report, helpers)),
      opOpts?.showScorecard !== false ? this.renderScorecard(report) : '',
      this.renderDeviations(report),
      opOpts?.showActionPlan !== false ? this.renderActionPlans(report) : '',
    ].filter(Boolean).join('\n');

    const summariesTag = teamSummariesJson
      ? `<script type="application/json" id="wl-team-summaries" data-supervisor-only="true">${teamSummariesJson}</script>`
      : '';
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} — WorkLine</title><style>${HTML_EXPORT_CSS}</style></head><body><nav class="toc">${tocLinks}</nav><main class="wl-page">${body}</main>${summariesTag}<script>${HTML_EXPORT_SCRIPT}</script></body></html>`;
  }

  private buildDespachoHtml(section: HtmlExportSection, helpers: HtmlExportHelpers): string {
    this.uid = 0;
    const { report, title, subtitle, dateRangeLabel } = section;
    const osDia = report.specialAnalysis?.osDiaAnalysis ?? [];
    const teamsWithSemOs: string[] = [];
    const blocks = osDia.map((a) => {
      const semOsOrders = [...a.flaggedOrders, ...(a.extraFlaggedOrders ?? [])].filter((o) => (o.sem_os_total_min ?? 0) > 0 || o.flags?.includes('sem_os_alto') || o.flags?.includes('inicio_jornada_alto'));
      if (!semOsOrders.length) return '';
      teamsWithSemOs.push(a.team);
      return `<div class="team-block" data-team="${esc(a.team)}"><div class="team-head"><span class="team-name">${esc(a.team)}</span><span class="wl-pill wl-pill--red">${semOsOrders.length} ocorrência(s) Sem Ordem</span></div>${semOsOrders.slice(0, 15).map((o) => this.renderOrder('OS Dia', a.team, o, helpers, {})).join('')}</div>`;
    }).filter(Boolean).join('');

    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} — WorkLine</title><style>${HTML_EXPORT_CSS}</style></head><body><main class="wl-page"><header class="wl-hero"><div><h1 class="wl-hero-title">${esc(title)}</h1><div class="wl-hero-sub">${esc(subtitle)}${dateRangeLabel ? ` · ${esc(dateRangeLabel)}` : ''}</div></div><span class="wl-hero-badge">WorkLine · Despacho Interativo</span></header>${this.renderSupervisorExportBar(teamsWithSemOs.sort((a, b) => a.localeCompare(b)))}<section class="wl-card">${blocks || '<p>Nenhuma ocorrência Sem Ordem encontrada no período.</p>'}</section></main><script>${HTML_EXPORT_SCRIPT}</script></body></html>`;
  }
}
