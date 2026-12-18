// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { CsvRow } from '../csv-utils.js';
import type { ExcessiveImpWarning } from '../types.js';
import { createAccessor, parseNumber, round1, round2 } from '../csv-utils.js';
import { isRowImprodutiva } from './improdutiva-tagger.js';

const COI_TRIAGE_KEYWORDS = [
  'CASA FECHADA',
  'UC FECHADA',
  'ENDERECO',
  'REGISTRO INDEVIDO',
  'CANCELADO',
  'LUZ CORTADA',
  'DEFEITO INTERNO',
  'ESTAVA NORMAL',
  'DIFICIL ACESSO',
  'SEM AFETACAO',
  'TENSAO NORMAL',
];

function isCoiTriageCausa(causa: string): boolean {
  const norm = causa
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  return COI_TRIAGE_KEYWORDS.some((kw) => norm.includes(kw));
}

export function analyzeExcessiveImp(
  deslocRows: CsvRow[],
  resolvedTeams: Map<string, { base: string; teamType: 'propria' | 'parceira'; polo?: string | null }>,
): ExcessiveImpWarning[] {
  if (deslocRows.length === 0) return [];

  const acc = createAccessor(deslocRows[0]);
  const teamCol = acc.resolve(['Equipe']);
  const dateCol = acc.resolve(['Data Referência', 'Data Referencia']);
  const statusCol = acc.resolve(['status', 'Status']);
  const trImpCol = acc.resolve(['TR Ordem Imp SS', 'TR Ordem Imp SS equipe', 'TR Ordem', 'TR_Ordem']);
  const tlCol = acc.resolve(['TL Ordem', 'TL_Ordem']);
  const causaCol = acc.resolve(['CAUSA', 'Causa']);

  if (!teamCol || !causaCol || !trImpCol) return [];

  const teamStats = new Map<string, {
    dates: Set<string>;
    totalOrders: number;
    impOrders: number;
    coiImpOrders: number;
    totalTmeImp: number;
    totalTlImp: number;
    causes: Map<string, { count: number; totalTmeImp: number }>;
  }>();

  const baseStats = new Map<string, { totalOrders: number; impOrders: number }>();
  const poloStats = new Map<string, { totalOrders: number; impOrders: number }>();

  for (const row of deslocRows) {
    const team = String(row[teamCol] ?? '').trim();
    if (!team) continue;

    const teamInfo = resolvedTeams.get(team);
    const base = teamInfo?.base || 'Outros';
    const polo = teamInfo?.polo || 'Outros';

    const bStats = baseStats.get(base) ?? { totalOrders: 0, impOrders: 0 };
    bStats.totalOrders += 1;
    baseStats.set(base, bStats);

    const pStats = poloStats.get(polo) ?? { totalOrders: 0, impOrders: 0 };
    pStats.totalOrders += 1;
    poloStats.set(polo, pStats);

    const stats = teamStats.get(team) ?? {
      dates: new Set<string>(),
      totalOrders: 0,
      impOrders: 0,
      coiImpOrders: 0,
      totalTmeImp: 0,
      totalTlImp: 0,
      causes: new Map(),
    };
    stats.totalOrders += 1;
    const dateRef = dateCol ? String(row[dateCol] ?? '').trim() : '';
    if (dateRef) stats.dates.add(dateRef);

    const status = statusCol ? String(row[statusCol] ?? '').trim() : '';
    const causa = String(row[causaCol] ?? '').trim() || 'N/D';

    if (isRowImprodutiva(status, causa)) {
      stats.impOrders += 1;
      bStats.impOrders += 1;
      pStats.impOrders += 1;
      if (isCoiTriageCausa(causa)) stats.coiImpOrders += 1;

      const trRaw = parseNumber(String(row[trImpCol] ?? ''));
      const tme = trRaw !== null && Number.isFinite(trRaw) && trRaw > 0 ? trRaw : 0;
      const tlRaw = tlCol ? parseNumber(String(row[tlCol] ?? '')) : null;
      const tl = tlRaw !== null && Number.isFinite(tlRaw) && tlRaw > 0 ? tlRaw : 0;

      stats.totalTmeImp += tme;
      stats.totalTlImp += tl;

      const causeStats = stats.causes.get(causa) ?? { count: 0, totalTmeImp: 0 };
      causeStats.count += 1;
      causeStats.totalTmeImp += tme;
      stats.causes.set(causa, causeStats);
    }

    teamStats.set(team, stats);
  }

  const warnings: ExcessiveImpWarning[] = [];

  for (const [team, stats] of teamStats.entries()) {
    // Filtro anti-ruído: exige volume mínimo representativo (>= 5 OS e >= 2 IMP)
    if (stats.totalOrders < 5 || stats.impOrders < 2) continue;

    const pctImp = stats.impOrders / stats.totalOrders;
    if (pctImp <= 0.05) continue;

    const teamInfo = resolvedTeams.get(team);
    const base = teamInfo?.base || 'Outros';
    const polo = teamInfo?.polo || 'Outros';
    const teamType = teamInfo?.teamType || 'propria';

    const avgTmeImp = stats.impOrders > 0 ? round2(stats.totalTmeImp / stats.impOrders) : 0;
    const topCauses = Array.from(stats.causes.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 3)
      .map(([causa, causeStats]) => ({
        causa,
        count: causeStats.count,
        avgTmeImp: causeStats.count > 0 ? round2(causeStats.totalTmeImp / causeStats.count) : 0,
      }));

    const bStats = baseStats.get(base);
    const basePctImp = bStats && bStats.totalOrders > 0 ? bStats.impOrders / bStats.totalOrders : 0;
    const pStats = poloStats.get(polo);
    const poloPctImp = pStats && pStats.totalOrders > 0 ? pStats.impOrders / pStats.totalOrders : 0;

    const workedDays = Math.max(1, stats.dates.size);
    const wastedTotalMin = Math.round(stats.totalTmeImp + stats.totalTlImp);
    const wastedMinPerDay = Math.round(wastedTotalMin / workedDays);
    const deltaBasePp = round1((pctImp - basePctImp) * 100);
    const coiShare = stats.coiImpOrders / Math.max(1, stats.impOrders);

    let originProfile: 'triagem_coi' | 'liberacao_campo' | 'misto' = 'triagem_coi';
    let originLabel = '🧭 Triagem / Pré-contato COI';
    let directAction = `Acionar COI para pré-triagem/contato telefônico antes do despacho em "${topCauses[0]?.causa ?? 'causas recorrentes'}".`;

    if (avgTmeImp > 20 && coiShare >= 0.55) {
      originProfile = 'misto';
      originLabel = '⚠️ Misto (Triagem COI + Liberação em Campo)';
      directAction = `COI reforçar triagem prévia em "${topCauses[0]?.causa ?? 'causas recorrentes'}" e supervisão cobrar liberação imediata no E-order (meta TME IMP ≤20m).`;
    } else if (avgTmeImp > 20) {
      originProfile = 'liberacao_campo';
      originLabel = '⏱️ Liberação em Campo (TME IMP > 20m)';
      directAction = `Supervisão alinhar liberação imediata da OS improdutiva assim que constatada em campo (TME atual ${avgTmeImp}m vs meta ≤20m).`;
    }

    warnings.push({
      team,
      polo,
      base,
      teamType,
      totalOrders: stats.totalOrders,
      impOrders: stats.impOrders,
      pctImp,
      basePctImp,
      poloPctImp,
      avgTmeImp,
      topCauses,
      wastedTotalMin,
      wastedMinPerDay,
      deltaBasePp,
      originProfile,
      originLabel,
      directAction,
    });
  }

  return warnings;
}
