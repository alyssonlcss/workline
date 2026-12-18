// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { CsvRow } from '../csv-utils.js';
import type { DailyTrendPoint, PerTeamDailyPoint } from '../types.js';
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
