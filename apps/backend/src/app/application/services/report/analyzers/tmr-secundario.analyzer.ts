// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { CsvRow } from '../csv-utils.js';
import type { KpiInsight } from '../types.js';
import { createAccessor, normalizeToken, parseDateTimeBr, parseNumber, round1 } from '../csv-utils.js';
import { isRowImprodutiva } from './improdutiva-tagger.js';

export type TmrSecundarioFlag =
  | 'estouro_padrao'
  | 'tr_critico'
  | 'possivel_apontamento'
  | 'improdutiva_bt'
  | 'intervalo_no_reparo'
  | 'multi_equipe';

export interface TmrSecundarioCauseSummary {
  causa: string;
  count: number;
  avgTrMin: number;
  avgTempoPadraoMin?: number;
}

export interface TmrSecundarioOrderEvidence {
  nr_ordem: string;
  date_ref: string;
  classe: string;
  causa: string;
  tr_sec_min: number;
  tl_ordem_min?: number;
  tempo_padrao_min?: number;
  no_local?: string;
  liberada?: string;
  a_caminho?: string;
  inicio_intervalo?: string;
  fim_intervalo?: string;
  qtd_equipes?: number;
  is_improdutiva?: boolean;
  flags: TmrSecundarioFlag[];
  alertTexts: Partial<Record<TmrSecundarioFlag, string>>;
}

export interface TmrSecundarioTeamAnalysis {
  team: string;
  tmrSecundarioValue: number;
  medianMin: number;
  metaTarget: number;
  gap: number;
  profile: 'outlier' | 'cronico';
  workedDays: number;
  totalSecondaryOrders: number;
  ordersAboveMeta: number;
  pctAboveMeta: number;
  outliersCount: number;
  outliersPct: number;
  topCauses: TmrSecundarioCauseSummary[];
  flaggedOrders: TmrSecundarioOrderEvidence[];
  marginalOrders?: TmrSecundarioOrderEvidence[];
  summary: {
    countEstouroPadrao: number;
    countTrCritico: number;
    countPossivelApontamento: number;
    countImprodutivaBt: number;
    countIntervaloNoReparo: number;
    countMultiEquipe: number;
  };
}

const TMR_SEC_META = 50;
const TMR_SEC_MARGINAL_TOLERANCE = 5;
const TMR_SEC_CRITICO = 100;

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function formatTimeOnly(raw: string): string {
  const m = raw.match(/\b(\d{2}:\d{2})/);
  return m ? m[1] : raw;
}

function hasIntervalOverlap(noLocalStr: string, liberadaStr: string, iniIntStr: string, fimIntStr: string): boolean {
  const nl = parseDateTimeBr(noLocalStr);
  const lb = parseDateTimeBr(liberadaStr);
  const ii = parseDateTimeBr(iniIntStr);
  const fi = parseDateTimeBr(fimIntStr);
  if (!nl || !lb || !ii || !fi) return false;
  return ii.getTime() < lb.getTime() && fi.getTime() > nl.getTime();
}

export function analyzeTmrSecundario(deslocRows: CsvRow[], kpis: KpiInsight[], limit?: number): TmrSecundarioTeamAnalysis[] {
  if (deslocRows.length === 0) return [];

  const kpi = kpis.find((k) => normalizeToken(k.kpi) === normalizeToken('TMR Secundário'));
  if (!kpi) return [];

  const meta = kpi.metaTarget || TMR_SEC_META;
  const sortedFailing = [...kpi.scores]
    .filter((s) => s.rawValue > meta)
    .sort((a, b) => b.rawValue - a.rawValue);
  const failing = limit ? sortedFailing.slice(0, limit) : sortedFailing;
  if (failing.length === 0) return [];

  const acc = createAccessor(deslocRows[0]);
  const teamCol = acc.resolve(['Equipe', 'Team', 'Equipe Nome']);
  const dateCol = acc.resolve(['Data Referência', 'Data Referencia']);
  const nrOrdemCol = acc.resolve(['Nr_Ordem', 'Nr Ordem', 'Numero Ordem']);
  const classeCol = acc.resolve(['CLASSE', 'Classe']);
  const causaCol = acc.resolve(['CAUSA', 'Causa']);
  const statusCol = acc.resolve(['status', 'Status']);
  const secCol = acc.resolve(['TR Ordem Secundário', 'TR Ordem Secundario', 'TR Ordem Sencundário equipe']);
  const tlCol = acc.resolve(['TL Ordem', 'TL_Ordem']);
  const tpCol = acc.resolve(['tempo_padrao', 'Tempo Padrão', 'Tempo Padrao']);
  const aCaminhoCol = acc.resolve(['A_Caminho', 'A Caminho']);
  const noLocalCol = acc.resolve(['No_Local', 'No Local']);
  const liberadaCol = acc.resolve(['Liberada']);
  const iniIntCol = acc.resolve(['Inicio Intervalo', 'Início Intervalo']);
  const fimIntCol = acc.resolve(['Fim Intervalo']);
  const qtdEqCol = acc.resolve(['Qtd Equipes OS', 'Qtd_Equipes_OS']);

  if (!teamCol || !secCol) return [];

  const results: TmrSecundarioTeamAnalysis[] = [];

  for (const target of failing) {
    const teamNorm = normalizeToken(target.team);
    const teamRows = deslocRows.filter((r) => normalizeToken(String(r[teamCol] ?? '').trim()) === teamNorm);
    if (teamRows.length === 0) continue;

    const dates = new Set<string>();
    const allTrValues: number[] = [];
    const causeMap = new Map<string, { count: number; sumTr: number; sumTp: number; countTp: number; excessMin: number }>();
    const flagged: TmrSecundarioOrderEvidence[] = [];
    const marginal: TmrSecundarioOrderEvidence[] = [];

    let ordersAboveMeta = 0;
    let countEstouroPadrao = 0;
    let countTrCritico = 0;
    let countPossivelApontamento = 0;
    let countImprodutivaBt = 0;
    let countIntervaloNoReparo = 0;
    let countMultiEquipe = 0;

    for (const row of teamRows) {
      const dateStr = dateCol ? String(row[dateCol] ?? '').trim() : '';
      if (dateStr) dates.add(dateStr);

      const rawSec = String(row[secCol] ?? '').trim();
      if (!rawSec) continue;
      const trSec = parseNumber(rawSec);
      if (trSec === null || !Number.isFinite(trSec) || trSec < 0) continue;

      allTrValues.push(trSec);
      if (trSec <= meta) continue;

      ordersAboveMeta += 1;
      const nrOrdem = nrOrdemCol ? String(row[nrOrdemCol] ?? '').trim() : '—';
      const classe = classeCol ? String(row[classeCol] ?? '').trim() : '';
      const causa = (causaCol ? String(row[causaCol] ?? '').trim() : '') || 'Não informada';
      const status = statusCol ? String(row[statusCol] ?? '').trim() : '';
      const tlVal = tlCol ? parseNumber(String(row[tlCol] ?? '')) : null;
      const tpVal = tpCol ? parseNumber(String(row[tpCol] ?? '')) : null;
      const qtdEqVal = qtdEqCol ? parseNumber(String(row[qtdEqCol] ?? '')) : null;
      const aCaminhoRaw = aCaminhoCol ? String(row[aCaminhoCol] ?? '').trim() : '';
      const noLocalRaw = noLocalCol ? String(row[noLocalCol] ?? '').trim() : '';
      const liberadaRaw = liberadaCol ? String(row[liberadaCol] ?? '').trim() : '';
      const iniIntRaw = iniIntCol ? String(row[iniIntCol] ?? '').trim() : '';
      const fimIntRaw = fimIntCol ? String(row[fimIntCol] ?? '').trim() : '';

      const cEntry = causeMap.get(causa) ?? { count: 0, sumTr: 0, sumTp: 0, countTp: 0, excessMin: 0 };
      cEntry.count += 1;
      cEntry.sumTr += trSec;
      cEntry.excessMin += trSec - meta;
      if (tpVal !== null && Number.isFinite(tpVal) && tpVal > 0) {
        cEntry.sumTp += tpVal;
        cEntry.countTp += 1;
      }
      causeMap.set(causa, cEntry);

      const flags: TmrSecundarioFlag[] = [];
      const alertTexts: Partial<Record<TmrSecundarioFlag, string>> = {};
      const isImp = isRowImprodutiva(status, causa);

      if (tpVal !== null && Number.isFinite(tpVal) && tpVal > 0 && trSec > tpVal) {
        flags.push('estouro_padrao');
        countEstouroPadrao += 1;
        alertTexts.estouro_padrao = `Tempo registrado (${round1(trSec)} min) acima da referência histórica da atividade — verificar logística/material, apoio ou demora na liberação no E-order (preservando sempre a execução segura).`;
      }
      if (trSec > TMR_SEC_CRITICO) {
        flags.push('tr_critico');
        countTrCritico += 1;
        alertTexts.tr_critico = `TR crítico de ${round1(trSec)} min (>2× a meta de ${meta} min), puxando fortemente a média da equipe.`;
      }
      if (tlVal !== null && Number.isFinite(tlVal) && tlVal <= 1) {
        flags.push('possivel_apontamento');
        countPossivelApontamento += 1;
        alertTexts.possivel_apontamento = `Deslocamento de apenas ${round1(tlVal)} min sugere marcação tardia de "A Caminho"/"No Local", podendo distorcer o TR.`;
      }
      if (isImp) {
        flags.push('improdutiva_bt');
        countImprodutivaBt += 1;
        alertTexts.improdutiva_bt = `OS improdutiva em BT contabilizada no TMR Secundário — penalizou simultaneamente TMR Secundário e TME IMP.`;
      }
      if (hasIntervalOverlap(noLocalRaw, liberadaRaw, iniIntRaw, fimIntRaw)) {
        flags.push('intervalo_no_reparo');
        countIntervaloNoReparo += 1;
        alertTexts.intervalo_no_reparo = `Intervalo de refeição (${formatTimeOnly(iniIntRaw)}–${formatTimeOnly(fimIntRaw)}) ocorreu dentro da janela No Local → Liberada, inflando o TR.`;
      }
      if (qtdEqVal !== null && Number.isFinite(qtdEqVal) && qtdEqVal > 1) {
        flags.push('multi_equipe');
        countMultiEquipe += 1;
        alertTexts.multi_equipe = `Ocorrência atendida por ${Math.round(qtdEqVal)} equipes (maior complexidade operacional).`;
      }

      const evidence: TmrSecundarioOrderEvidence = {
        nr_ordem: nrOrdem,
        date_ref: dateStr,
        classe,
        causa,
        tr_sec_min: round1(trSec),
        tl_ordem_min: tlVal !== null && Number.isFinite(tlVal) ? round1(tlVal) : undefined,
        tempo_padrao_min: tpVal !== null && Number.isFinite(tpVal) && tpVal > 0 ? round1(tpVal) : undefined,
        a_caminho: aCaminhoRaw || undefined,
        no_local: noLocalRaw || undefined,
        liberada: liberadaRaw || undefined,
        inicio_intervalo: hasIntervalOverlap(noLocalRaw, liberadaRaw, iniIntRaw, fimIntRaw) ? (iniIntRaw || undefined) : undefined,
        fim_intervalo: hasIntervalOverlap(noLocalRaw, liberadaRaw, iniIntRaw, fimIntRaw) ? (fimIntRaw || undefined) : undefined,
        qtd_equipes: qtdEqVal !== null && Number.isFinite(qtdEqVal) && qtdEqVal > 1 ? Math.round(qtdEqVal) : undefined,
        is_improdutiva: isImp || undefined,
        flags,
        alertTexts,
      };
      if (trSec <= meta + TMR_SEC_MARGINAL_TOLERANCE && flags.length === 0) {
        marginal.push(evidence);
      } else {
        flagged.push(evidence);
      }
    }

    if (allTrValues.length === 0) continue;

    const medianMin = round1(computeMedian(allTrValues));
    const outlierCutoff = Math.max(meta, medianMin * 2);
    const outliersCount = allTrValues.filter((v) => v > outlierCutoff).length;
    const topCauses: TmrSecundarioCauseSummary[] = [...causeMap.entries()]
      .sort((a, b) => b[1].excessMin - a[1].excessMin)
      .slice(0, 3)
      .map(([causa, c]) => ({
        causa,
        count: c.count,
        avgTrMin: round1(c.sumTr / c.count),
        avgTempoPadraoMin: c.countTp > 0 ? round1(c.sumTp / c.countTp) : undefined,
      }));

    flagged.sort((a, b) => b.tr_sec_min - a.tr_sec_min);
    marginal.sort((a, b) => b.tr_sec_min - a.tr_sec_min);

    results.push({
      team: target.team,
      tmrSecundarioValue: round1(target.rawValue),
      medianMin,
      metaTarget: meta,
      gap: round1(Math.max(0, target.rawValue - meta)),
      profile: medianMin <= meta ? 'outlier' : 'cronico',
      workedDays: dates.size,
      totalSecondaryOrders: allTrValues.length,
      ordersAboveMeta,
      pctAboveMeta: round1((ordersAboveMeta / allTrValues.length) * 100),
      outliersCount,
      outliersPct: round1((outliersCount / allTrValues.length) * 100),
      topCauses,
      flaggedOrders: flagged.slice(0, 8),
      marginalOrders: marginal.length > 0 ? marginal : undefined,
      summary: {
        countEstouroPadrao,
        countTrCritico,
        countPossivelApontamento,
        countImprodutivaBt,
        countIntervaloNoReparo,
        countMultiEquipe,
      },
    });
  }

  return results;
}
