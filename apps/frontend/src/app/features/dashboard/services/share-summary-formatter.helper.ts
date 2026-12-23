// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type {
  ExcessiveImpWarning,
  GeneratedReport,
  ReportActionPlan,
  ReportActionPlanItem,
  TeamKpiScorecard,
  TeamRecurrentWarning,
} from '../../../core/api/scanner-api.service';
import { getScoreStatusEmoji, type LastOrderDistanceFn } from './warning-message-formatter.helper';

export interface ShareSummarySection {
  report: GeneratedReport;
  title: string;
}

export interface ShareSummaryOptions {
  periodLabel?: string;
  isMultiDay?: boolean;
  fileFormat?: 'pdf' | 'html';
  getDist?: LastOrderDistanceFn;
}

interface KpiDescriptor {
  key: keyof TeamKpiScorecard['kpis'];
  label: string;
  metaPts: number;
  fmt: (v: number) => string;
}

const KPI_DESCRIPTORS: KpiDescriptor[] = [
  { key: 'osDia', label: 'OS/Dia', metaPts: 15, fmt: (v) => fmtBr(v, 1) },
  { key: 'taskTime', label: 'TaskTime', metaPts: 15, fmt: (v) => `${fmtBr(v, 1)}%` },
  { key: 'tmrSecundario', label: 'TMR Sec.', metaPts: 15, fmt: (v) => `${fmtBr(v, 1)}m` },
  { key: 'eficiencia', label: 'Eficiência', metaPts: 10, fmt: (v) => `${fmtBr(v, 0)}%` },
  { key: 'utilizacao', label: 'Utilização', metaPts: 10, fmt: (v) => `${fmtBr(v, 0)}%` },
  { key: 'tmeImp', label: 'TME IMP', metaPts: 10, fmt: (v) => `${fmtBr(v, 0)}m` },
  { key: 'primeiroLogin', label: '1º Login', metaPts: 10, fmt: (v) => `${fmtBr(v, 0)}m` },
  { key: 'primeiroDesloc', label: '1º Desloc.', metaPts: 10, fmt: (v) => `${fmtBr(v, 0)}m` },
  { key: 'retornoBase', label: 'Ret. Base', metaPts: 5, fmt: (v) => `${fmtBr(v, 0)}m` },
];

const L3 = '   ';
const COI_SEM_OS_DAILY_LIMIT_MIN = 40;

interface DailySemOsStats {
  avgMinPerDay: number;
  daysCount: number;
  occurrences: number;
  peakMin: number;
}

function computeDailySemOsStats(
  utilAnalysis: GeneratedReport['specialAnalysis']['utilizacaoAnalysis'][number] | undefined,
  osDiaAnalysis: GeneratedReport['specialAnalysis']['osDiaAnalysis'][number] | undefined,
  daysWorked?: number,
): DailySemOsStats {
  const ref = osDiaAnalysis ?? utilAnalysis;
  const allOrders = [...(ref?.flaggedOrders ?? []), ...(ref?.extraFlaggedOrders ?? [])];
  const seen = new Set<string>();
  const dates = new Set<string>();
  let totalMin = 0;
  let occurrences = 0;
  let peakMin = 0;

  for (const o of allOrders) {
    const key = `${o.date_ref ?? ''}|${o.nr_ordem ?? ''}`;
    if (key !== '|' && seen.has(key)) continue;
    if (key !== '|') seen.add(key);
    if (o.date_ref) dates.add(o.date_ref);

    const coiDetails = (o.sem_os_details ?? []).filter(
      (d) => (d.type === 'entre_ordens' || d.type === 'inicio_jornada') && d.min > 0,
    );
    if (coiDetails.length > 0) {
      for (const d of coiDetails) {
        totalMin += d.min;
        occurrences += 1;
        if (d.min > peakMin) peakMin = d.min;
      }
    } else if (o.flags?.includes('sem_os_alto') && (o.sem_os_total_min ?? 0) > 0) {
      const m = o.sem_os_total_min ?? 0;
      totalMin += m;
      occurrences += 1;
      if (m > peakMin) peakMin = m;
    }
  }

  const daysCount = Math.max(1, daysWorked || dates.size || 1);
  return {
    avgMinPerDay: Math.round((totalMin / daysCount) * 10) / 10,
    daysCount,
    occurrences,
    peakMin: Math.round(peakMin),
  };
}

function fmtBr(n: number, dec = 1): string {
  return Number.isFinite(n) ? n.toFixed(dec).replace('.', ',') : '0';
}

function condenseDiagnosis(raw: string): string {
  return raw
    .replace(/\s*Ordens IMP não somam no TaskTime e consomem disponibilidade da equipe\.?/gi, '')
    .replace(/\s*\(que zeram TaskTime\)/gi, '')
    .replace(/,\s*que zeram TaskTime\)/gi, ')')
    .replace(/O restante da jornada foi consumido por\s+/gi, 'Demais tempos: ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function normalizeOwnerLabel(owner?: string): 'Supervisor / Equipe' | 'Despacho (COI)' | 'Backoffice' {
  if (!owner) return 'Supervisor / Equipe';
  const low = owner.toLowerCase();
  if (low.includes('coi') || low.includes('despacho')) return 'Despacho (COI)';
  if (low.includes('backoffice') || low.includes('engenharia')) return 'Backoffice';
  return 'Supervisor / Equipe';
}

function summarizeRetornoDistance(rw: TeamRecurrentWarning | undefined, getDist?: LastOrderDistanceFn): string | null {
  if (!rw || !getDist || !rw.highRetornoLastOrders?.length) return null;
  const samples = rw.highRetornoLastOrders
    .map((nr) => getDist(rw.team, nr))
    .filter((x): x is { km: number; estMin: number } => x !== null && Number.isFinite(x.km));
  if (samples.length === 0) return null;

  const avgKm = Math.round(samples.reduce((s, x) => s + x.km, 0) / samples.length);
  const avgEstMin = Math.round(samples.reduce((s, x) => s + x.estMin, 0) / samples.length);
  const farCount = samples.filter((x) => x.km >= 25).length;

  if (avgKm >= 25 || farCount >= Math.ceil(samples.length / 2)) {
    return `últimas OS distantes da base (méd. ~${avgKm} km / ~${avgEstMin}m)`;
  }
  if (avgKm <= 12) {
    return `últimas OS próximas da base (méd. ~${avgKm} km / ~${avgEstMin}m — indica retenção ou Log Off tardio)`;
  }
  return `últimas OS a distância moderada (méd. ~${avgKm} km / ~${avgEstMin}m)`;
}

function formatImpactedKpis(team: TeamKpiScorecard): string {
  const below = KPI_DESCRIPTORS
    .filter((k) => team.kpiStatus[k.key] === 'below' && team.kpis[k.key] != null)
    .map((k) => {
      const earned = team.kpiPoints?.[k.key] ?? 0;
      const lost = Math.max(0, k.metaPts - earned);
      return { k, val: team.kpis[k.key] as number, lost };
    })
    .sort((a, b) => b.lost - a.lost);

  if (below.length === 0) return '';
  const shown = below.slice(0, 4).map(({ k, val, lost }) => {
    const ptsStr = lost > 0.2 ? ` (-${fmtBr(lost)})` : '';
    return `${k.label} *${k.fmt(val)}*${ptsStr}`;
  });
  const extra = below.length > 4 ? ` (+${below.length - 4})` : '';
  return shown.join(' · ') + extra;
}

function formatFallbackRawDeviations(
  utilAnalysis: GeneratedReport['specialAnalysis']['utilizacaoAnalysis'][number] | undefined,
  osDiaAnalysis: GeneratedReport['specialAnalysis']['osDiaAnalysis'][number] | undefined,
): string | null {
  const orders = utilAnalysis?.flaggedOrders ?? osDiaAnalysis?.flaggedOrders ?? [];
  if (orders.length === 0) return null;

  let maxPrep = 0;
  let maxSemOs = 0;
  let maxRetorno = 0;
  for (const o of orders) {
    if (o.flags?.includes('temp_prep_alto') && (o.temp_prep_os_min ?? 0) > maxPrep) maxPrep = o.temp_prep_os_min ?? 0;
    if (o.flags?.includes('sem_os_alto') && (o.sem_os_total_min ?? 0) > maxSemOs) maxSemOs = o.sem_os_total_min ?? 0;
    if (o.flags?.includes('retorno_excedente') && (o.retorno_excedente_min ?? 0) > maxRetorno) maxRetorno = o.retorno_excedente_min ?? 0;
  }

  const parts: string[] = [];
  if (maxPrep > 15) parts.push(`Partida pico *${Math.round(maxPrep)}m*`);
  if (maxSemOs > 15) parts.push(`Sem OS pico *${Math.round(maxSemOs)}m*`);
  if (maxRetorno > 15) parts.push(`Retorno excedente pico *${Math.round(maxRetorno)}m*`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

function buildTeamAttentionBlock(
  team: TeamKpiScorecard,
  actionPlan: ReportActionPlan | undefined,
  rw: TeamRecurrentWarning | undefined,
  impWarning: ExcessiveImpWarning | undefined,
  idlePct: number,
  semOsStats: DailySemOsStats,
  utilAnalysis: GeneratedReport['specialAnalysis']['utilizacaoAnalysis'][number] | undefined,
  osDiaAnalysis: GeneratedReport['specialAnalysis']['osDiaAnalysis'][number] | undefined,
  getDist?: LastOrderDistanceFn,
): { lines: string[]; owners: Set<string>; coiNotes: string[] } {
  const owners = new Set<string>();
  const coiNotes: string[] = [];
  const targetScore = actionPlan?.targetScore ?? rw?.targetScore ?? 85;
  const score = team.score ?? actionPlan?.currentScore ?? rw?.score ?? 0;
  const lostTotal = rw?.pointsLostTotal ?? actionPlan?.potentialGainPts ?? Math.max(0, targetScore - score);
  const highSemOsCoi = semOsStats.avgMinPerDay > COI_SEM_OS_DAILY_LIMIT_MIN;

  const sevEmoji = getScoreStatusEmoji(score, targetScore);

  const metaChips: string[] = [];
  if (team.kpisBelowMeta > 0) metaChips.push(`${team.kpisBelowMeta}/${team.totalKpis ?? 9} KPIs abaixo`);
  if (idlePct >= 15) metaChips.push(`Ociosidade ${fmtBr(idlePct)}%`);
  if (highSemOsCoi) metaChips.push(`Sem OS ${fmtBr(semOsStats.avgMinPerDay)}m/dia [COI]`);
  const trendLabel = actionPlan?.trendLabel ?? rw?.trendLabel;
  if (trendLabel) metaChips.push(trendLabel);

  const lostTag = lostTotal > 0.2 ? ` (-${fmtBr(lostTotal)} pts)` : '';
  const lines: string[] = [];
  lines.push(`${sevEmoji} *${team.team}* · Score *${fmtBr(score)} / ${targetScore} pts*${lostTag}`);
  if (metaChips.length > 0) {
    lines.push(`${L3}_${metaChips.join(' · ')}_`);
  }

  const kpisStr = formatImpactedKpis(team);
  if (kpisStr) {
    lines.push(`${L3}📉 *KPIs:* ${kpisStr}`);
  }

  // Top 2 gargalos priorizados do Plano de Ação (inteligência por impacto em pontos + dono)
  const planItems: ReportActionPlanItem[] = [...(actionPlan?.items ?? [])].sort(
    (a, b) => (b.pointsLost - a.pointsLost) || (a.priority - b.priority),
  );
  const topPlanItems = planItems.slice(0, 2);
  let hasExplicitSemOsCoiItem = false;

  if (topPlanItems.length > 0) {
    for (const item of topPlanItems) {
      const owner = normalizeOwnerLabel(item.owner);
      const isCoi = owner === 'Despacho (COI)';
      owners.add(owner);
      if (isCoi) {
        if (/sem os/i.test(item.title) || /sem os/i.test(item.diagnosis ?? '')) hasExplicitSemOsCoiItem = true;
        coiNotes.push(item.title.replace(/\s*—\s*Despacho \(COI\)/i, '').trim());
      }
      const ptsTag = item.pointsLost > 0 ? ` (-${fmtBr(item.pointsLost)} pts)` : '';
      const recTag = item.recurrence ? ` · ${item.recurrence}` : '';
      const prefix = isCoi ? '📡 *DESPACHO (COI):* ' : '🎯 ';
      const ownerBadge = isCoi ? '' : ` · [${owner}]`;
      lines.push(`${L3}${prefix}*${item.title}*${ptsTag}${ownerBadge}${recTag}`);
      if (item.diagnosis) {
        lines.push(`${L3}   ↳ ${condenseDiagnosis(item.diagnosis)}`);
      }
    }
  } else if (rw && rw.desvios?.length > 0) {
    const topDesvios = [...rw.desvios]
      .sort((a, b) => ((b.pointsLost ?? 0) - (a.pointsLost ?? 0)) || (a.priority - b.priority))
      .slice(0, 2);

    for (const d of topDesvios) {
      const owner = normalizeOwnerLabel(d.owner);
      const isCoi = owner === 'Despacho (COI)';
      owners.add(owner);
      if (isCoi) {
        if (/sem os/i.test(d.name)) hasExplicitSemOsCoiItem = true;
        coiNotes.push(d.name);
      }
      const ptsTag = d.pointsLost && d.pointsLost > 0 ? ` (-${fmtBr(d.pointsLost)} pts)` : '';
      const detail = d.detailTag ? d.detailTag : `${d.count}x (méd. ${d.avgMin}m)`;
      const prefix = isCoi ? '📡 *DESPACHO (COI):* ' : '⚠️ ';
      const ownerBadge = isCoi ? '' : ` · [${owner}]`;
      lines.push(`${L3}${prefix}*${d.name}:* ${detail}${ptsTag}${ownerBadge}`);
      const distNote = d.name === 'Retorno a Base' ? summarizeRetornoDistance(rw, getDist) : null;
      const cause = [d.probableCause, distNote].filter(Boolean).join(' + ');
      if (cause) lines.push(`${L3}   ↳ ${cause}`);
    }
  } else {
    const fallback = formatFallbackRawDeviations(utilAnalysis, osDiaAnalysis);
    if (fallback) lines.push(`${L3}⚠️ *Desvios:* ${fallback}`);
  }

  // Desvio dedicado do Despacho (COI) quando média Sem OS > 40 min/dia (1 dia ou mais)
  if (highSemOsCoi && !hasExplicitSemOsCoiItem) {
    owners.add('Despacho (COI)');
    coiNotes.unshift(`Sem OS ${fmtBr(semOsStats.avgMinPerDay)}m/dia`);
    lines.push(
      `${L3}📡 *DESPACHO (COI): Tempo Sem OS Elevado (${fmtBr(semOsStats.avgMinPerDay)} min/dia)*`,
    );
    lines.push(
      `${L3}   ↳ Média de ${fmtBr(semOsStats.avgMinPerDay)} min/dia sem OS (acima de ${COI_SEM_OS_DAILY_LIMIT_MIN} min/dia em ${semOsStats.daysCount} dia(s); ${semOsStats.occurrences} janela(s), pico ${semOsStats.peakMin} min). Atuação direta do COI na fila de despacho.`,
    );
  }

  // Alerta de improdutividade excessiva (se não coberto explicitamente no topo)
  if (impWarning && impWarning.pctImp >= 0.10) {
    const wasteStr = impWarning.wastedMinPerDay ? ` · -${impWarning.wastedMinPerDay}m/dia` : '';
    const originStr = impWarning.originLabel ? ` · ${impWarning.originLabel}` : '';
    lines.push(`${L3}⏳ *Improdutivas:* ${fmtBr(impWarning.pctImp * 100)}% (${impWarning.impOrders}/${impWarning.totalOrders} OS)${wasteStr}${originStr}`);
  }

  const weekdayPattern = actionPlan?.weekdayPattern ?? rw?.weekdayPattern;
  if (weekdayPattern) {
    lines.push(`${L3}📅 _${weekdayPattern}_`);
  }

  const directAction = actionPlan?.quickWinSummary || topPlanItems[0]?.action || rw?.directAction || impWarning?.directAction;
  if (directAction) {
    lines.push(`${L3}➡️ *Ação:* ${directAction}`);
  }

  return { lines, owners, coiNotes };
}

/**
 * Gera o Resumo Analítico executivo para envio junto aos relatórios PDF,
 * reutilizando a mesma inteligência de Score, Plano de Ação e Análises Recorrentes.
 */
export function buildPdfShareSummaryText(
  sections: ShareSummarySection[],
  options: ShareSummaryOptions = {},
): string {
  const attachmentLabel = options.fileFormat === 'html' ? 'relatório HTML interativo em anexo' : 'PDF em anexo';
  const periodInfo = options.periodLabel ? `📅 *Período:* ${options.periodLabel}\n` : '';
  const header =
    `📊 *Resumo Analítico Operacional*\n` +
    `${periodInfo}` +
    `Panorama executivo com os principais gargalos priorizados por impacto no Score. O detalhamento completo por equipe e evidências está no ${attachmentLabel}.\n\n`;

  const bodyParts: string[] = [];
  let totalAttentionTeams = 0;

  for (const s of sections) {
    const scorecard = s.report.teamScorecard ?? [];
    const actionPlanMap = new Map((s.report.specialAnalysis?.actionPlan ?? []).map((ap) => [ap.team, ap]));
    const rwMap = new Map((s.report.recurrentWarnings ?? []).map((rw) => [rw.team, rw]));
    const impMap = new Map((s.report.excessiveImpWarnings ?? []).map((w) => [w.team, w]));
    const osDiaMap = new Map((s.report.specialAnalysis?.osDiaAnalysis ?? []).map((a) => [a.team, a]));
    const utilMap = new Map((s.report.specialAnalysis?.utilizacaoAnalysis ?? []).map((a) => [a.team, a]));

    const avgScore = scorecard.length > 0
      ? scorecard.reduce((sum, t) => sum + (t.score ?? 0), 0) / scorecard.length
      : 0;
    const criticalCount = scorecard.filter((t) => (t.score ?? 0) < 65).length;
    const belowMetaCount = scorecard.filter((t) => (t.score ?? 0) < 85).length;

    const scoredCandidates = scorecard
      .map((team) => {
        const ap = actionPlanMap.get(team.team);
        const rw = rwMap.get(team.team);
        const idlePct = osDiaMap.get(team.team)?.idleAnalysis?.idlePct
          ?? utilMap.get(team.team)?.idleAnalysis?.idlePct
          ?? 0;
        const semOsStats = computeDailySemOsStats(utilMap.get(team.team), osDiaMap.get(team.team), team.diasTrabalhados);
        const highSemOsCoi = semOsStats.avgMinPerDay > COI_SEM_OS_DAILY_LIMIT_MIN;
        const utilVal = team.kpis?.utilizacao ?? 100;
        const score = team.score ?? ap?.currentScore ?? rw?.score ?? 100;
        const hasSeverePlan = (ap?.items ?? []).some((i) => i.severity === 'critico' || i.severity === 'alto');
        const hasSevereRw = rw?.severity === 'critico' || rw?.severity === 'alto';

        const needsAttention =
          highSemOsCoi ||
          score < 65 ||
          utilVal < 50 ||
          idlePct >= 15 ||
          team.kpisBelowMeta >= 4 ||
          (score < 85 && (team.kpisBelowMeta >= 3 || hasSeverePlan || hasSevereRw));

        const ptsLost = rw?.pointsLostTotal ?? ap?.potentialGainPts ?? Math.max(0, 85 - score);
        const rankWeight =
          (score < 65 ? 1000 : 0) +
          (highSemOsCoi ? 250 + semOsStats.avgMinPerDay : 0) +
          ptsLost * 10 +
          (idlePct >= 15 ? 40 : 0) +
          (utilVal < 50 ? 60 : 0) +
          team.kpisBelowMeta * 5;

        return { team, ap, rw, idlePct, semOsStats, needsAttention, rankWeight };
      })
      .filter((c) => c.needsAttention)
      .sort((a, b) => b.rankWeight - a.rankWeight);

    const kpiAlerts = [...(s.report.executiveSummary?.kpiAlerts ?? [])]
      .sort((a, b) => b.teamsBelowMeta - a.teamsBelowMeta)
      .slice(0, 3);

    const divider = '━━━━━━━━━━━━━━━━━━━━';
    let baseText = `${divider}\n📍 *Base ${s.title}*\n`;
    if (scorecard.length > 0) {
      baseText += `📈 Score médio: *${fmtBr(avgScore)} pts* · ${scorecard.length} equipe(s) (${criticalCount} crítica(s) <65 · ${belowMetaCount} abaixo de 85)\n`;
    }
    if (kpiAlerts.length > 0) {
      const kpiList = kpiAlerts.map((a) => `${a.kpi} (${a.teamsBelowMeta})`).join(' · ');
      baseText += `📌 KPIs em alerta: ${kpiList}\n`;
    }

    if (scoredCandidates.length === 0) {
      baseText += `\n✅ Nenhuma equipe em faixa crítica ou atenção prioritária neste período.\n`;
      bodyParts.push(baseText.trimEnd());
      continue;
    }

    totalAttentionTeams += scoredCandidates.length;
    const topTeams = scoredCandidates.slice(0, 3);
    baseText += `\n⚠️ *Prioridades de Atenção (Top ${topTeams.length}${scoredCandidates.length > 3 ? ` de ${scoredCandidates.length}` : ''}):*\n\n`;

    const ownerCounts = new Map<string, number>();
    const coiTeamSummaries: string[] = [];
    const teamBlocks: string[] = [];
    for (const c of topTeams) {
      const { lines, owners, coiNotes } = buildTeamAttentionBlock(
        c.team,
        c.ap,
        c.rw,
        impMap.get(c.team.team),
        c.idlePct,
        c.semOsStats,
        utilMap.get(c.team.team),
        osDiaMap.get(c.team.team),
        options.getDist,
      );
      for (const o of owners) ownerCounts.set(o, (ownerCounts.get(o) ?? 0) + 1);
      if (coiNotes.length > 0) coiTeamSummaries.push(`${c.team.team} (${coiNotes[0]})`);
      teamBlocks.push(lines.join('\n'));
    }
    baseText += `${teamBlocks.join('\n\n')}\n`;

    if (coiTeamSummaries.length > 0) {
      baseText += `\n📡 *Atenção Despacho (COI):* ${coiTeamSummaries.join(' · ')}\n`;
    }
    if (ownerCounts.size > 1 || ownerCounts.has('Despacho (COI)') || ownerCounts.has('Backoffice')) {
      const ownerSummary = Array.from(ownerCounts.entries())
        .map(([owner, count]) => `${owner} (${count})`)
        .join(' · ');
      baseText += `${coiTeamSummaries.length > 0 ? '' : '\n'}🧭 _Frentes envolvidas:_ ${ownerSummary}\n`;
    }

    bodyParts.push(baseText.trimEnd());
  }

  if (bodyParts.length === 0) {
    return `${header.trim()}\n\n✅ Nenhuma equipe com desvios críticos nos relatórios selecionados.`;
  }

  const footer = totalAttentionTeams > 0
    ? `\n\n_Obs.: Itens marcados com 📡 *DESPACHO (COI)* ou [Backoffice] são de responsabilidade conjunta fora da equipe de campo; valide os detalhes no ${attachmentLabel} antes da tratativa._`
    : '';

  return `${header}${bodyParts.join('\n\n')}${footer}`.trim();
}
