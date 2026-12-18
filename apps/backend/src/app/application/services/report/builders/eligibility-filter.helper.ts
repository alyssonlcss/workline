// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { CsvRow } from '../csv-utils.js';
import type { EventualTeamSummary } from '../types.js';
import { createAccessor } from '../csv-utils.js';

export interface EligibilityFilterResult {
  deslocamentos: CsvRow[];
  desvios: CsvRow[];
  eventualTeams: EventualTeamSummary[];
  eligibilityMeta?: { minPct: number; minDaysRequired: number; periodDays: number };
}

/**
 * Filtra equipes com atuação eventual (< 30% dos dias do período) quando o período
 * tem >= 4 dias e nenhuma equipe específica foi filtrada manualmente pelo usuário.
 * Evita que equipes de apoio/não-emergência contaminem médias, Top 3 e Plano de Ação,
 * mantendo transparência via `eventualTeams`.
 */
export function applyEligibilityFilter(
  deslocamentos: CsvRow[],
  desvios: CsvRow[],
  explicitTeamsSelected: boolean,
  minPct: number = 30,
): EligibilityFilterResult {
  if (deslocamentos.length === 0 || explicitTeamsSelected) {
    return { deslocamentos, desvios, eventualTeams: [] };
  }

  const acc = createAccessor(deslocamentos[0]);
  const teamCol = acc.resolve(['Equipe', 'Team', 'Equipe Nome']);
  const dateCol = acc.resolve(['Data Referência', 'Data Referencia', 'Data', 'Data Conclusao']);
  const nrOrdemCol = acc.resolve(['Nr_Ordem', 'Nr. Ordem', 'Nr Ordem', 'NR_ORDEM', 'Numero OS', 'Número OS']);
  if (!teamCol || !dateCol) {
    return { deslocamentos, desvios, eventualTeams: [] };
  }

  const allDates = new Set<string>();
  const teamDays = new Map<string, Set<string>>();
  const teamOrders = new Map<string, Set<string>>();

  for (const row of deslocamentos) {
    const team = String(row[teamCol] ?? '').trim();
    const date = String(row[dateCol] ?? '').trim();
    if (!team || !date) continue;
    allDates.add(date);

    let dSet = teamDays.get(team);
    if (!dSet) { dSet = new Set(); teamDays.set(team, dSet); }
    dSet.add(date);

    if (nrOrdemCol) {
      const nr = String(row[nrOrdemCol] ?? '').trim();
      if (nr) {
        let oSet = teamOrders.get(team);
        if (!oSet) { oSet = new Set(); teamOrders.set(team, oSet); }
        oSet.add(nr);
      }
    }
  }

  const periodDays = allDates.size;
  if (periodDays < 4) {
    return { deslocamentos, desvios, eventualTeams: [] };
  }

  const minDaysRequired = Math.ceil(periodDays * (minPct / 100));
  const eligibleTeams = new Set<string>();
  const eventualTeams: EventualTeamSummary[] = [];

  for (const [team, dSet] of teamDays.entries()) {
    if (dSet.size >= minDaysRequired) {
      eligibleTeams.add(team);
    } else {
      eventualTeams.push({
        team,
        diasTrabalhados: dSet.size,
        totalOrders: teamOrders.get(team)?.size ?? 0,
      });
    }
  }

  // Salvaguarda: se nenhuma equipe atingir o mínimo, não esvazia o relatório
  if (eligibleTeams.size === 0 || eventualTeams.length === 0) {
    return {
      deslocamentos,
      desvios,
      eventualTeams: [],
      eligibilityMeta: { minPct, minDaysRequired, periodDays },
    };
  }

  eventualTeams.sort((a, b) => b.diasTrabalhados - a.diasTrabalhados || b.totalOrders - a.totalOrders || a.team.localeCompare(b.team));

  const filteredDesloc = deslocamentos.filter((row) => eligibleTeams.has(String(row[teamCol] ?? '').trim()));
  let filteredDesvios = desvios;
  if (desvios.length > 0) {
    const devAcc = createAccessor(desvios[0]);
    const devTeamCol = devAcc.resolve(['Equipe', 'Team', 'Equipe Nome']);
    if (devTeamCol) {
      filteredDesvios = desvios.filter((row) => eligibleTeams.has(String(row[devTeamCol] ?? '').trim()));
    }
  }

  return {
    deslocamentos: filteredDesloc,
    desvios: filteredDesvios,
    eventualTeams,
    eligibilityMeta: { minPct, minDaysRequired, periodDays },
  };
}
