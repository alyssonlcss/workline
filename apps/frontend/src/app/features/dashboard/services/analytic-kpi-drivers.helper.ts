import type { GeneratedReport, ReportKpiInsight } from '../../../core/api/scanner-api.service';

export interface KpiDriverBadge {
  emoji: string;
  label: string;
  detail: string;
}

export interface KpiDriverContext {
  selectedTrendLine?: string | null;
  selectedDay?: string | null;
  resolveTeamInfo?: (team: string) => { base: string; teamType: 'propria' | 'parceira' | null } | null;
}

const KPI_TO_WARNING_NAMES: Record<string, string[]> = {
  'OS Dia': ['Partida', 'Desl. Intervalo', 'Calendário Errado'],
  'Utilização': ['Partida', 'Desl. Intervalo', 'Calendário Errado'],
  'TaskTime': ['Partida', 'Desl. Intervalo', 'TME IMP', 'Retorno a Base'],
  'TME IMP': ['TME IMP'],
  '1º Login': ['1º Login'],
  '1º Desloc.': ['1º Desloc.'],
  'Retorno Base': ['Retorno a Base'],
};

const WARNING_EMOJI: Record<string, string> = {
  'Partida': '🏁',
  'Desl. Intervalo': '⏸️',
  'Calendário Errado': '📅',
  'TME IMP': '⏱️',
  '1º Login': '📱',
  '1º Desloc.': '🚐',
  'Retorno a Base': '🏠',
};

const OS_BASED_WARNINGS = new Set(['Partida', 'Desl. Intervalo', 'TME IMP']);

function matchesDate(dateRef: string | undefined, selectedDay: string): boolean {
  if (!dateRef) return false;
  const d = dateRef.trim();
  const s = selectedDay.trim();
  return d === s || d.startsWith(`${s}/`) || s.startsWith(`${d}/`);
}

function buildTeamMatcher(ctx?: KpiDriverContext): (team: string) => boolean {
  const selected = ctx?.selectedTrendLine;
  if (!selected) return () => true;

  const [selBase, rawType] = selected.split('|');
  const lowerType = (rawType || '').trim().toLowerCase();
  const normType = lowerType === 'própria' || lowerType === 'propria'
    ? 'propria'
    : lowerType === 'parceira'
      ? 'parceira'
      : 'All';

  return (team: string) => {
    if (team === selBase) return true;
    if (selBase === 'Média Global') return true;
    const info = ctx?.resolveTeamInfo?.(team);
    if (selBase === 'Média Própria') return info?.teamType === 'propria';
    if (selBase === 'Média Parceira') return info?.teamType === 'parceira';
    if (!info) return false;
    if (info.base !== selBase) return false;
    return normType === 'All' || info.teamType === normType;
  };
}

export function formatDriversHeading(ctx?: KpiDriverContext): string {
  const parts: string[] = [];
  if (ctx?.selectedTrendLine) {
    const [base, type] = ctx.selectedTrendLine.split('|');
    parts.push(type && type !== 'All' ? `${base} - ${type}` : base);
  }
  if (ctx?.selectedDay) {
    parts.push(`Dia ${ctx.selectedDay}`);
  }
  return parts.length > 0 ? `Ofensores (${parts.join(' · ')}):` : 'Ofensores:';
}

function buildEficienciaDrivers(
  kpi: ReportKpiInsight,
  report: GeneratedReport,
  matchesTeam: (team: string) => boolean,
  selectedDay?: string | null
): KpiDriverBadge[] {
  const analysis = (kpi.evidenceAnalysis ?? []).filter((a) => matchesTeam(a.team));
  if (analysis.length === 0) return [];

  const flagCounts = new Map<string, number>();
  for (const teamEntry of analysis) {
    for (const order of teamEntry.flaggedOrders ?? []) {
      if (selectedDay && !matchesDate(order.date_ref, selectedDay)) continue;
      for (const flag of order.flags ?? []) {
        flagCounts.set(flag, (flagCounts.get(flag) ?? 0) + 1);
      }
    }
  }

  const labels = report.flagMeta?.labels ?? {};
  return Array.from(flagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([flag, count]) => ({
      emoji: '⚠️',
      label: labels[flag] ?? flag,
      detail: `${count} OS`,
    }));
}

function getTopTmeCause(
  kpi: ReportKpiInsight,
  matchesTeam: (team: string) => boolean,
  selectedDay?: string | null
): string | null {
  const analysis = (kpi.tmeImpAnalysis ?? []).filter((a) => matchesTeam(a.team));
  const causeCounts = new Map<string, number>();
  for (const teamEntry of analysis) {
    for (const order of teamEntry.flaggedOrders ?? []) {
      if (selectedDay && !matchesDate(order.date_ref, selectedDay)) continue;
      const cause = (order.causa || '').trim();
      if (cause) causeCounts.set(cause, (causeCounts.get(cause) ?? 0) + 1);
    }
  }
  const top = Array.from(causeCounts.entries()).sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : null;
}

function buildSelectedDayDrivers(
  kpi: ReportKpiInsight,
  report: GeneratedReport,
  matchesTeam: (team: string) => boolean,
  selectedDay: string
): KpiDriverBadge[] {
  const badges: Array<KpiDriverBadge & { sortScore: number }> = [];

  if (kpi.kpi === 'OS Dia' || kpi.kpi === 'Utilização') {
    const utilList = (report.specialAnalysis?.utilizacaoAnalysis ?? []).filter((u) => matchesTeam(u.team));
    let partidaCount = 0, partidaSum = 0;
    let intervCount = 0, intervSum = 0;
    let semOsCount = 0, semOsSum = 0;
    let calCount = 0;
    const pTeams = new Set<string>(), iTeams = new Set<string>(), sTeams = new Set<string>(), cTeams = new Set<string>();

    for (const u of utilList) {
      for (const o of u.flaggedOrders ?? []) {
        if (!matchesDate(o.date_ref, selectedDay)) continue;
        if (o.flags?.includes('temp_prep_alto')) {
          partidaCount++; partidaSum += o.temp_prep_os_min || 0; pTeams.add(u.team);
        }
        if (o.flags?.includes('desloc_intervalo_alto')) {
          const vals = o.sem_os_details?.filter((d) => d.type === 'intervalo_deslocamento' && d.min > 0) ?? [];
          intervCount++; intervSum += vals.reduce((s, v) => s + v.min, 0) / Math.max(vals.length, 1); iTeams.add(u.team);
        }
        if (o.flags?.includes('calendario_errado')) {
          calCount++; cTeams.add(u.team);
        }
        const overSemOs = o.sem_os_details?.filter((d) => d.type === 'entre_ordens' && d.min > 15) ?? [];
        if (overSemOs.length > 0) {
          semOsCount += overSemOs.length;
          semOsSum += overSemOs.reduce((s, v) => s + v.min, 0);
          sTeams.add(u.team);
        }
      }
    }

    if (partidaCount > 0) badges.push({ emoji: '🏁', label: 'Partida', detail: `${partidaCount}x (${pTeams.size} eq.) · méd. ${Math.round(partidaSum / partidaCount)}m`, sortScore: partidaCount });
    if (intervCount > 0) badges.push({ emoji: '⏸️', label: 'Desl. Intervalo', detail: `${intervCount}x (${iTeams.size} eq.) · méd. ${Math.round(intervSum / intervCount)}m`, sortScore: intervCount });
    if (semOsCount > 0) badges.push({ emoji: '🔄', label: 'Sem OS', detail: `${semOsCount}x > 15m (${sTeams.size} eq.) · méd. ${Math.round(semOsSum / semOsCount)}m`, sortScore: semOsCount });
    if (calCount > 0) badges.push({ emoji: '📅', label: 'Calendário Errado', detail: `${calCount}x (${cTeams.size} eq.)`, sortScore: calCount });
  } else if (kpi.kpi === 'TME IMP') {
    const list = (kpi.tmeImpAnalysis ?? []).filter((a) => matchesTeam(a.team));
    let count = 0, sum = 0;
    const teams = new Set<string>();
    for (const a of list) {
      for (const o of a.flaggedOrders ?? []) {
        if (!matchesDate(o.date_ref, selectedDay)) continue;
        count++; sum += o.tr_ordem_min || o.tme_imp_min || 0; teams.add(a.team);
      }
    }
    if (count > 0) {
      const topCause = getTopTmeCause(kpi, matchesTeam, selectedDay);
      badges.push({
        emoji: '⏱️',
        label: 'TME IMP',
        detail: `${count}x (${teams.size} eq.) · méd. ${Math.round(sum / count)}m${topCause ? ` · ${topCause}` : ''}`,
        sortScore: count,
      });
    }
  } else if (kpi.kpi === '1º Login' || kpi.kpi === '1º Desloc.' || kpi.kpi === 'Retorno Base') {
    const source = kpi.kpi === '1º Login'
      ? (kpi.primeiroLoginAnalysis ?? [])
      : kpi.kpi === '1º Desloc.'
        ? (kpi.primeiroDeslocAnalysis ?? [])
        : (kpi.retornoBaseAnalysis ?? []);
    let count = 0, sum = 0;
    const teams = new Set<string>();
    for (const a of source.filter((entry) => matchesTeam(entry.team))) {
      for (const d of a.flaggedDays ?? []) {
        if (!matchesDate(d.date_ref, selectedDay)) continue;
        count++;
        sum += (d as any).login_min ?? (d as any).desloc_min ?? (d as any).retorno_min ?? 0;
        teams.add(a.team);
      }
    }
    if (count > 0) {
      const label = kpi.kpi === 'Retorno Base' ? 'Retorno a Base' : kpi.kpi;
      badges.push({
        emoji: WARNING_EMOJI[label] ?? '⚠️',
        label,
        detail: `${count} ${count === 1 ? 'equipe' : 'equipes'} fora do padrão · méd. ${Math.round(sum / count)}m`,
        sortScore: count,
      });
    }
  }

  return badges.sort((a, b) => b.sortScore - a.sortScore).slice(0, 3).map(({ emoji, label, detail }) => ({ emoji, label, detail }));
}

export function buildKpiDrivers(
  kpi: ReportKpiInsight,
  report: GeneratedReport | null,
  ctx?: KpiDriverContext
): KpiDriverBadge[] {
  if (!report) return [];

  const matchesTeam = buildTeamMatcher(ctx);

  if (kpi.kpi === 'Eficiência') {
    return buildEficienciaDrivers(kpi, report, matchesTeam, ctx?.selectedDay);
  }

  if (ctx?.selectedDay) {
    return buildSelectedDayDrivers(kpi, report, matchesTeam, ctx.selectedDay);
  }

  const allowedNames = KPI_TO_WARNING_NAMES[kpi.kpi];
  if (!allowedNames) return [];

  const kpiTeams = (kpi.scores ?? []).map((s) => s.team).filter(matchesTeam);
  const kpiTeamSet = new Set(kpiTeams);
  const totalTeams = ctx?.selectedTrendLine
    ? kpiTeamSet.size
    : (report.executiveSummary?.totalTeams ?? report.teamScorecard?.length ?? kpiTeamSet.size);
  const isSingleTeam = totalTeams <= 1 || kpiTeamSet.size === 1;

  const warnings = (report.recurrentWarnings ?? []).filter(
    (w) => (kpiTeamSet.size === 0 ? matchesTeam(w.team) : kpiTeamSet.has(w.team))
  );
  if (warnings.length === 0) return [];

  const agg = new Map<string, {
    count: number;
    weightedAvgSum: number;
    totalOrders: number;
    diasTrab: number;
    teams: Set<string>;
    limitMin?: number;
  }>();

  let semOsCount = 0;
  let semOsWeightedAvg = 0;
  let semOsJornadas = 0;
  let semOsSingleTeamDias = 0;
  let semOsLimit: number | undefined;
  const semOsTeams = new Set<string>();

  for (const w of warnings) {
    for (const d of w.desvios ?? []) {
      if (!allowedNames.includes(d.name)) continue;
      const cur = agg.get(d.name) ?? {
        count: 0,
        weightedAvgSum: 0,
        totalOrders: 0,
        diasTrab: 0,
        teams: new Set<string>(),
        limitMin: d.limitMin,
      };
      cur.count += d.count;
      cur.weightedAvgSum += d.avgMin * d.count;
      cur.totalOrders += w.totalOrders || 0;
      cur.diasTrab += w.diasTrab || 0;
      cur.teams.add(w.team);
      if (d.limitMin !== undefined) cur.limitMin = d.limitMin;
      agg.set(d.name, cur);
    }

    if ((kpi.kpi === 'OS Dia' || kpi.kpi === 'Utilização') && w.entreOs && w.entreOs.count > 0) {
      semOsCount += w.entreOs.count;
      semOsWeightedAvg += w.entreOs.avgMin * w.entreOs.count;
      semOsJornadas += w.entreOs.distinctDaysCount || 0;
      semOsSingleTeamDias = w.diasTrab || 0;
      semOsTeams.add(w.team);
      if (w.entreOs.limitMin !== undefined) semOsLimit = w.entreOs.limitMin;
    }
  }

  const badges: Array<KpiDriverBadge & { sortScore: number }> = [];

  for (const [name, data] of agg.entries()) {
    const avgMin = data.count > 0 ? Math.round(data.weightedAvgSum / data.count) : 0;
    const isOs = OS_BASED_WARNINGS.has(name);
    const eqLabel = `${data.teams.size} eq.`;

    let detail: string;
    if (name === 'Calendário Errado') {
      detail = isSingleTeam ? `${data.count}x` : `${data.count}x (${eqLabel})`;
    } else if (isSingleTeam) {
      const denom = isOs ? data.totalOrders : data.diasTrab;
      const unit = isOs ? 'OS' : (denom === 1 ? 'dia' : 'dias');
      detail = name === 'Retorno a Base' && data.limitMin !== undefined
        ? `${data.count}x > ${data.limitMin}m em ${denom} ${unit} · méd. ${avgMin}m`
        : `${data.count}x em ${denom} ${unit} · méd. ${avgMin}m`;
    } else if (isOs) {
      detail = `${data.count}x (${eqLabel}) · méd. ${avgMin}m`;
    } else {
      const jornLabel = data.count === 1 ? 'jornada' : 'jornadas';
      detail = name === 'Retorno a Base' && data.limitMin !== undefined
        ? `${data.count} ${jornLabel} > ${data.limitMin}m (${eqLabel}) · méd. ${avgMin}m`
        : `${data.count} ${jornLabel} (${eqLabel}) · méd. ${avgMin}m`;
    }

    if (name === 'TME IMP') {
      const topCause = getTopTmeCause(kpi, matchesTeam);
      if (topCause) detail += ` · ${topCause}`;
    }

    badges.push({
      emoji: WARNING_EMOJI[name] ?? '⚠️',
      label: name,
      detail,
      sortScore: data.count,
    });
  }

  if (semOsCount > 0) {
    const avgMin = Math.round(semOsWeightedAvg / semOsCount);
    const limit = semOsLimit ?? 15;
    let detail: string;
    if (isSingleTeam) {
      const dias = semOsSingleTeamDias || report.executiveSummary?.periodDays || 1;
      detail = `${semOsCount}x > ${limit}m em ${semOsJornadas} de ${dias} dias · méd. ${avgMin}m`;
    } else {
      const jornLabel = semOsJornadas === 1 ? 'jornada' : 'jornadas';
      detail = `${semOsCount}x > ${limit}m (${semOsTeams.size} eq. · ${semOsJornadas} ${jornLabel}) · méd. ${avgMin}m`;
    }
    badges.push({
      emoji: '🔄',
      label: 'Sem OS',
      detail,
      sortScore: semOsCount,
    });
  }

  return badges
    .sort((a, b) => b.sortScore - a.sortScore)
    .slice(0, 3)
    .map(({ emoji, label, detail }) => ({ emoji, label, detail }));
}

export interface DriverDayStat {
  count: number;
  avgMin?: number;
  summary: string;
}

export interface DriverHighlightState {
  driverLabel: string;
  affectedDays: Set<string>;
  affectedSeries: Set<string>;
  bySeriesDay: Map<string, DriverDayStat>;
}

function toDdMmKey(dateStr: string | undefined): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  return trimmed.length >= 5 ? trimmed.slice(0, 5) : trimmed;
}

function matchSeriesKeysForTeam(
  team: string,
  trendLines: Array<{ base: string; teamType: string; dashed?: boolean }>,
  resolveTeamInfo?: (team: string) => { base: string; teamType: 'propria' | 'parceira' | null } | null
): string[] {
  const keys: string[] = [];
  const info = resolveTeamInfo?.(team);
  for (const tl of trendLines) {
    if (tl.dashed) continue;
    const key = `${tl.base}|${tl.teamType}`;
    if (tl.base === team) {
      keys.push(key);
      continue;
    }
    if (info && tl.base === info.base) {
      const lower = (tl.teamType || '').trim().toLowerCase();
      const norm = lower === 'própria' || lower === 'propria' ? 'propria' : lower === 'parceira' ? 'parceira' : 'All';
      if (norm === 'All' || norm === info.teamType) {
        keys.push(key);
      }
    }
  }
  return keys;
}

export function buildDriverHighlightState(
  kpi: ReportKpiInsight,
  report: GeneratedReport | null,
  driverLabel: string | null | undefined,
  trendLines: Array<{ base: string; teamType: string; dashed?: boolean }>,
  resolveTeamInfo?: (team: string) => { base: string; teamType: 'propria' | 'parceira' | null } | null
): DriverHighlightState | null {
  if (!report || !driverLabel || !trendLines.length) return null;

  const affectedDays = new Set<string>();
  const affectedSeries = new Set<string>();
  const rawAgg = new Map<string, { count: number; sumMin: number; hasMin: boolean }>();

  const record = (team: string, dateRef: string | undefined, countInc: number, minVal?: number) => {
    const ddMm = toDdMmKey(dateRef);
    if (!ddMm || countInc <= 0) return;
    const seriesKeys = matchSeriesKeysForTeam(team, trendLines, resolveTeamInfo);
    if (seriesKeys.length === 0) return;

    affectedDays.add(ddMm);
    for (const sk of seriesKeys) {
      affectedSeries.add(sk);
      const mapKey = `${sk}|${ddMm}`;
      const cur = rawAgg.get(mapKey) ?? { count: 0, sumMin: 0, hasMin: false };
      cur.count += countInc;
      if (minVal !== undefined && Number.isFinite(minVal) && minVal > 0) {
        cur.sumMin += minVal;
        cur.hasMin = true;
      }
      rawAgg.set(mapKey, cur);
    }
  };

  if (kpi.kpi === 'Eficiência') {
    const labels = report.flagMeta?.labels ?? {};
    for (const teamEntry of kpi.evidenceAnalysis ?? []) {
      for (const order of teamEntry.flaggedOrders ?? []) {
        const hit = (order.flags ?? []).some((f) => (labels[f] ?? f) === driverLabel);
        if (hit) record(teamEntry.team, order.date_ref, 1);
      }
    }
  } else if (driverLabel === 'Partida' || driverLabel === 'Desl. Intervalo' || driverLabel === 'Sem OS' || driverLabel === 'Calendário Errado') {
    for (const u of report.specialAnalysis?.utilizacaoAnalysis ?? []) {
      for (const o of u.flaggedOrders ?? []) {
        if (driverLabel === 'Partida' && o.flags?.includes('temp_prep_alto')) {
          record(u.team, o.date_ref, 1, o.temp_prep_os_min || 0);
        } else if (driverLabel === 'Desl. Intervalo' && o.flags?.includes('desloc_intervalo_alto')) {
          const vals = o.sem_os_details?.filter((d) => d.type === 'intervalo_deslocamento' && d.min > 0) ?? [];
          const avg = vals.length > 0 ? vals.reduce((s, v) => s + v.min, 0) / vals.length : 0;
          record(u.team, o.date_ref, 1, avg);
        } else if (driverLabel === 'Sem OS') {
          const over = o.sem_os_details?.filter((d) => d.type === 'entre_ordens' && d.min > 15) ?? [];
          if (over.length > 0) {
            record(u.team, o.date_ref, over.length, over.reduce((s, v) => s + v.min, 0));
          }
        } else if (driverLabel === 'Calendário Errado' && o.flags?.includes('calendario_errado')) {
          record(u.team, o.date_ref, 1);
        }
      }
    }
  } else if (driverLabel === 'TME IMP') {
    for (const a of kpi.tmeImpAnalysis ?? []) {
      for (const o of a.flaggedOrders ?? []) {
        record(a.team, o.date_ref, 1, o.tr_ordem_min || o.tme_imp_min || 0);
      }
    }
  } else if (driverLabel === '1º Login' || driverLabel === '1º Desloc.' || driverLabel === 'Retorno a Base') {
    const source = driverLabel === '1º Login'
      ? (kpi.primeiroLoginAnalysis ?? [])
      : driverLabel === '1º Desloc.'
        ? (kpi.primeiroDeslocAnalysis ?? [])
        : (kpi.retornoBaseAnalysis ?? []);
    for (const a of source) {
      for (const d of a.flaggedDays ?? []) {
        const minVal = (d as any).login_min ?? (d as any).desloc_min ?? (d as any).retorno_min ?? 0;
        record(a.team, d.date_ref, 1, minVal);
      }
    }
  }

  const bySeriesDay = new Map<string, DriverDayStat>();
  for (const [k, v] of rawAgg.entries()) {
    const avgMin = v.hasMin && v.count > 0 ? Math.round(v.sumMin / v.count) : undefined;
    const summary = avgMin !== undefined
      ? `${driverLabel}: ${v.count}x · méd. ${avgMin}m`
      : `${driverLabel}: ${v.count}x`;
    bySeriesDay.set(k, { count: v.count, avgMin, summary });
  }

  return { driverLabel, affectedDays, affectedSeries, bySeriesDay };
}
