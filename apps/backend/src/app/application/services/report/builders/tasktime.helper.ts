// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { CsvRow } from '../csv-utils.js';
import type { DailyTrendPoint, KpiInsight, PerTeamDailyPoint, TaskTimeTeamAnalysis, TempSemOsRow } from '../types.js';
import { createAccessor, parseNumber, round1 } from '../csv-utils.js';
import { isImprodutivaCausa } from '../analyzers/improdutiva-tagger.js';
import { aggregateDailyTrends, type TrendInput } from './trend-aggregator.js';

export interface TeamTaskTimeBreakdown {
  team: string;
  taskTimePct: number;
  trProdMin: number;
  trImpMin: number;
  tlTotalMin: number;
  hdTotalMin: number;
  workedDays: number;
  totalOrders: number;
  prodOrders: number;
  impOrders: number;
  pctImpOrders: number;
  topImpCauses: Array<{ causa: string; count: number }>;
}

function isRowImprodutiva(rawStatus: string, rawCausa: string): boolean {
  if (rawStatus) {
    const norm = rawStatus
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toUpperCase();
    return norm === 'IMPRODUTIVO';
  }
  return isImprodutivaCausa(rawCausa);
}

function parseFullDateKey(s: string): number {
  const parts = s.split('/');
  const d = parseInt(parts[0] ?? '0', 10);
  const m = parseInt(parts[1] ?? '1', 10);
  const y = parseInt(parts[2] ?? '2000', 10);
  return y * 10000 + m * 100 + d;
}

function formatShortDate(fullDate: string): string {
  const parts = fullDate.split('/');
  if (parts.length >= 2) {
    return `${parts[0].padStart(2, '0')}/${parts[1].padStart(2, '0')}`;
  }
  return fullDate;
}

/**
 * Calcula o KPI TaskTime (%):
 *   TaskTime = (Soma do TR das ordens PRODUTIVAS / Soma do HD Total disponível) * 100
 * Exclui integralmente o deslocamento (TL) e qualquer tempo das ordens improdutivas.
 */
export function computeTaskTimeAnalytics(
  deslocRows: CsvRow[],
  resolvedTeams?: Map<string, { base: string; teamType: 'propria' | 'parceira' }>,
): {
  byTeam: Map<string, TeamTaskTimeBreakdown>;
  globalTrend: DailyTrendPoint[];
  trendByBase: Array<{ base: string; teamType: string; trend: DailyTrendPoint[] }>;
  perTeamDailyData: Array<{ team: string; dailyPoints: PerTeamDailyPoint[] }>;
} {
  const byTeam = new Map<string, TeamTaskTimeBreakdown>();
  if (deslocRows.length === 0) {
    return { byTeam, globalTrend: [], trendByBase: [], perTeamDailyData: [] };
  }

  const acc = createAccessor(deslocRows[0]);
  const teamCol = acc.resolve(['Equipe', 'Team', 'Equipe Nome']);
  const dateCol = acc.resolve(['Data Referência', 'Data Referencia']);
  const nrOrdemCol = acc.resolve(['Nr_Ordem', 'Nr. Ordem', 'Nr Ordem', 'NR_ORDEM', 'Numero OS', 'Número OS']);
  const hdCol = acc.resolve(['HD Total', 'HD_Total']);
  const trOrdemCol = acc.resolve(['TR Ordem', 'TR_Ordem']);
  const tlOrdemCol = acc.resolve(['TL Ordem', 'TL_Ordem', 'Deslocamento']);
  const statusCol = acc.resolve(['status', 'Status', 'Status Produtividade']);
  const causaCol = acc.resolve(['CAUSA', 'Causa']);

  if (!teamCol || !dateCol || !hdCol || !trOrdemCol) {
    return { byTeam, globalTrend: [], trendByBase: [], perTeamDailyData: [] };
  }

  type DayAcc = { hdMin: number | null; trProdMin: number; trImpMin: number; tlMin: number; seenOrders: Set<string> };
  type TeamAcc = {
    days: Map<string, DayAcc>;
    totalOrders: number;
    prodOrders: number;
    impOrders: number;
    impCauses: Map<string, number>;
  };

  const teamAccMap = new Map<string, TeamAcc>();

  for (const row of deslocRows) {
    const team = String(row[teamCol] ?? '').trim();
    const date = String(row[dateCol] ?? '').trim();
    if (!team || !date) continue;

    let tAcc = teamAccMap.get(team);
    if (!tAcc) {
      tAcc = { days: new Map(), totalOrders: 0, prodOrders: 0, impOrders: 0, impCauses: new Map() };
      teamAccMap.set(team, tAcc);
    }

    let dAcc = tAcc.days.get(date);
    if (!dAcc) {
      dAcc = { hdMin: null, trProdMin: 0, trImpMin: 0, tlMin: 0, seenOrders: new Set() };
      tAcc.days.set(date, dAcc);
    }

    if (dAcc.hdMin === null) {
      const hd = parseNumber(String(row[hdCol] ?? ''));
      if (hd !== null && Number.isFinite(hd) && hd > 0) {
        dAcc.hdMin = hd;
      }
    }

    const nr = nrOrdemCol ? String(row[nrOrdemCol] ?? '').trim() : '';
    if (nr) {
      if (dAcc.seenOrders.has(nr)) continue;
      dAcc.seenOrders.add(nr);
    }

    const rawStatus = statusCol ? String(row[statusCol] ?? '').trim() : '';
    const rawCausa = causaCol ? String(row[causaCol] ?? '').trim() : '';
    const isImp = isRowImprodutiva(rawStatus, rawCausa);
    const tr = parseNumber(String(row[trOrdemCol] ?? ''));
    const tl = tlOrdemCol ? parseNumber(String(row[tlOrdemCol] ?? '')) : null;

    tAcc.totalOrders += 1;
    if (tl !== null && Number.isFinite(tl) && tl > 0) {
      dAcc.tlMin += tl;
    }

    if (isImp) {
      tAcc.impOrders += 1;
      if (tr !== null && Number.isFinite(tr) && tr > 0) {
        dAcc.trImpMin += tr;
      }
      const causaLabel = rawCausa || 'Não informada';
      tAcc.impCauses.set(causaLabel, (tAcc.impCauses.get(causaLabel) ?? 0) + 1);
    } else {
      tAcc.prodOrders += 1;
      if (tr !== null && Number.isFinite(tr) && tr > 0) {
        dAcc.trProdMin += tr;
      }
    }
  }

  const trendInputs: TrendInput[] = [];
  const perTeamDailyData: Array<{ team: string; dailyPoints: PerTeamDailyPoint[] }> = [];

  for (const [team, tAcc] of teamAccMap.entries()) {
    let sumHd = 0;
    let sumTrProd = 0;
    let sumTrImp = 0;
    let sumTl = 0;
    let workedDays = 0;

    const sortedDates = [...tAcc.days.keys()].sort((a, b) => parseFullDateKey(a) - parseFullDateKey(b));
    const dailyPoints: PerTeamDailyPoint[] = [];

    for (const fullDate of sortedDates) {
      const dAcc = tAcc.days.get(fullDate)!;
      if (dAcc.hdMin === null || dAcc.hdMin <= 0) continue;
      workedDays += 1;
      sumHd += dAcc.hdMin;
      sumTrProd += dAcc.trProdMin;
      sumTrImp += dAcc.trImpMin;
      sumTl += dAcc.tlMin;

      const dayPct = round1((dAcc.trProdMin / dAcc.hdMin) * 100);
      trendInputs.push({ fullDate, team, value: dayPct });
      dailyPoints.push({ date: formatShortDate(fullDate), value: dayPct });
    }

    if (sumHd <= 0) continue;

    if (dailyPoints.length > 0) {
      perTeamDailyData.push({ team, dailyPoints });
    }

    const topImpCauses = [...tAcc.impCauses.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([causa, count]) => ({ causa, count }));

    byTeam.set(team, {
      team,
      taskTimePct: round1((sumTrProd / sumHd) * 100),
      trProdMin: Math.round(sumTrProd),
      trImpMin: Math.round(sumTrImp),
      tlTotalMin: Math.round(sumTl),
      hdTotalMin: Math.round(sumHd),
      workedDays,
      totalOrders: tAcc.totalOrders,
      prodOrders: tAcc.prodOrders,
      impOrders: tAcc.impOrders,
      pctImpOrders: tAcc.totalOrders > 0 ? round1((tAcc.impOrders / tAcc.totalOrders) * 100) : 0,
      topImpCauses,
    });
  }

  trendInputs.sort((a, b) => parseFullDateKey(a.fullDate) - parseFullDateKey(b.fullDate));
  const { globalTrend, trendByBase } = aggregateDailyTrends(trendInputs, resolvedTeams);

  return { byTeam, globalTrend, trendByBase, perTeamDailyData };
}

/**
 * Monta a composição da jornada (Reparo Produtivo vs Deslocamento vs Improdutivas vs Ociosidade)
 * para as equipes abaixo da meta de 50% em TaskTime.
 */
export function buildTaskTimeAnalysis(
  byTeam: Map<string, TeamTaskTimeBreakdown>,
  taskTimeKpi?: KpiInsight,
  tempSemOs: TempSemOsRow[] = [],
): TaskTimeTeamAnalysis[] {
  const meta = taskTimeKpi?.metaTarget || 50;
  const targetTeams = taskTimeKpi?.opportunityTeams.map((t) => t.team) ?? [];
  const candidates = targetTeams.length > 0
    ? targetTeams.map((team) => byTeam.get(team)).filter((b): b is TeamTaskTimeBreakdown => Boolean(b))
    : [...byTeam.values()].filter((b) => b.taskTimePct < meta).sort((a, b) => a.taskTimePct - b.taskTimePct).slice(0, 3);

  const idleSumByTeam = new Map<string, { tempPrep: number; semOrdem: number; retornoExc: number; rows: number }>();
  for (const r of tempSemOs) {
    const cur = idleSumByTeam.get(r.team) ?? { tempPrep: 0, semOrdem: 0, retornoExc: 0, rows: 0 };
    if (Number.isFinite(r.tempPrepJornada) && r.tempPrepJornada > 0) cur.tempPrep += r.tempPrepJornada;
    if (Number.isFinite(r.semOrdemJornada) && r.semOrdemJornada > 0) cur.semOrdem += r.semOrdemJornada;
    if (Number.isFinite(r.retornoExcedenteJornada) && r.retornoExcedenteJornada > 0) cur.retornoExc += r.retornoExcedenteJornada;
    cur.rows += 1;
    idleSumByTeam.set(r.team, cur);
  }

  return candidates.map((b) => {
    const days = Math.max(1, b.workedDays);
    const hd = Math.max(1, b.hdTotalMin);
    const prodMin = Math.max(0, b.trProdMin);
    const tlMin = Math.max(0, b.tlTotalMin);
    const impMin = Math.max(0, b.trImpMin);
    const idleMin = Math.max(0, hd - prodMin - tlMin - impMin);
    const denom = Math.max(hd, prodMin + tlMin + impMin + idleMin);

    const prodPct = round1((prodMin / denom) * 100);
    const tlPct = round1((tlMin / denom) * 100);
    const impPct = round1((impMin / denom) * 100);
    const idlePct = round1(Math.max(0, 100 - prodPct - tlPct - impPct));
    const idleAvgMin = Math.round(idleMin / days);

    const idleBreakdown: Array<{ label: string; minPerDay: number; pctOfIdle: number }> = [];
    if (idleAvgMin > 0) {
      const tIdle = idleSumByTeam.get(b.team);
      const rawItems: Array<{ label: string; min: number }> = [];
      if (tIdle && tIdle.rows > 0) {
        const dDiv = Math.max(1, days);
        const prepDia = Math.round(tIdle.tempPrep / dDiv);
        const semOsDia = Math.round(tIdle.semOrdem / dDiv);
        const retDia = Math.round(tIdle.retornoExc / dDiv);
        if (semOsDia > 0) rawItems.push({ label: 'Sem Ordem (Despacho)', min: semOsDia });
        if (prepDia > 0) rawItems.push({ label: 'Partida / 1º Desloc.', min: prepDia });
        if (retDia > 0) rawItems.push({ label: 'Fim de Turno / Log Off', min: retDia });
      }
      const sumKnown = rawItems.reduce((s, it) => s + it.min, 0);
      if (sumKnown > 0 && sumKnown < idleAvgMin) {
        rawItems.push({ label: 'Outros / Pausas não apontadas', min: idleAvgMin - sumKnown });
      } else if (sumKnown === 0) {
        rawItems.push({ label: 'Ociosidade não categorizada', min: idleAvgMin });
      }
      const totalBase = Math.max(1, rawItems.reduce((s, it) => s + it.min, 0));
      rawItems.sort((a, bItem) => bItem.min - a.min);
      let accPct = 0;
      rawItems.forEach((it, idx) => {
        const pct = idx === rawItems.length - 1
          ? round1(Math.max(0, 100 - accPct))
          : round1((it.min / totalBase) * 100);
        accPct += pct;
        if (pct > 0) {
          const scaledMin = sumKnown > idleAvgMin ? Math.round((it.min / totalBase) * idleAvgMin) : it.min;
          idleBreakdown.push({ label: it.label, minPerDay: scaledMin, pctOfIdle: pct });
        }
      });
    }

    return {
      team: b.team,
      taskTimePct: b.taskTimePct,
      metaTarget: meta,
      gap: round1(meta - b.taskTimePct),
      workedDays: days,
      hdAvgMin: Math.round(hd / days),
      trProdAvgMin: Math.round(prodMin / days),
      tlAvgMin: Math.round(tlMin / days),
      trImpAvgMin: Math.round(impMin / days),
      idleAvgMin,
      prodPct,
      tlPct,
      impPct,
      idlePct,
      prodOrders: b.prodOrders,
      impOrders: b.impOrders,
      topImpCauses: b.topImpCauses,
      idleBreakdown,
    };
  });
}
