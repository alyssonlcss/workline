import type { CsvRow } from '../csv-utils.js';
import type { RetornoBaseTeamAnalysis, RetornoBaseDayEvidence, KpiInsight, GlobalAveragesMap } from '../types.js';
import { createAccessor, parseNumber, normalizeToken, round2, parseDateTimeBr, minutesBetween } from '../csv-utils.js';
import { enrichRetornoEvidence } from './domain-enrichers.js';
import { countDistinctDates } from './os-dia.analyzer.js';

export function analyzeRetornoBase(deslocRows: CsvRow[], kpis: KpiInsight[], globalAverages?: GlobalAveragesMap): RetornoBaseTeamAnalysis[] {
    if (deslocRows.length === 0) return [];

    const retornoKpi = kpis.find((k) => normalizeToken(k.kpi) === normalizeToken('Retorno Base'));
    if (!retornoKpi) return [];

    const teamsToAnalyze = new Map<string, { value: number }>();
    for (const s of retornoKpi.scores) {
      if (retornoKpi.direction === 'higher-is-better' ? s.rawValue < retornoKpi.metaTarget : s.rawValue > retornoKpi.metaTarget) {
        teamsToAnalyze.set(s.team, { value: s.rawValue });
      }
    }
    if (teamsToAnalyze.size === 0) return [];

    const deslocAcc = createAccessor(deslocRows[0]);
    const teamCol          = deslocAcc.resolve(['Equipe']);
    const dateCol          = deslocAcc.resolve(['Data Referência', 'Data Referencia']);
    const retornoBaseCol   = deslocAcc.resolve(['Retorno a base', 'Retorno a Base', 'Retorno Base']);
    const horaUltimaCol    = deslocAcc.resolve(['Hora Ultima Ordem', 'Hora Última Ordem']);
    const logOffCorCol     = deslocAcc.resolve(['Log Off Corrigido', 'LogOff Corrigido', 'Log Off', 'LogOff']);
    const fimCalCol        = deslocAcc.resolve(['Fim Calendario', 'Fim Calendário', 'Fim do Calendario', 'Fim do Calendário']);
    const inicioIntervaloCol = deslocAcc.resolve(['Inicio Intervalo', 'Início Intervalo', 'Inicio do Intervalo']);
    const fimIntervaloCol  = deslocAcc.resolve(['Fim Intervalo', 'Fim do Intervalo']);
    const nrOrdemCol       = deslocAcc.resolve(['Nr_Ordem', 'Nr Ordem', 'NR_ORDEM', 'Numero Ordem', 'Numero OS', 'Número OS']);
    const classeCol        = deslocAcc.resolve(['CLASSE', 'Classe']);
    const causaCol         = deslocAcc.resolve(['CAUSA', 'Causa']);
    const noLocalCol       = deslocAcc.resolve(['No_Local', 'No Local']);
    const liberadaCol      = deslocAcc.resolve(['Liberada']);

    if (!teamCol) return [];

    const distinctDates = dateCol ? countDistinctDates(deslocRows, dateCol) : 0;

    // Global average
    const globalRetornoValues: number[] = [];
    const seenGlobal = new Set<string>();
    for (const row of deslocRows) {
      const team = teamCol ? String(row[teamCol] ?? '').trim() : '';
      const date = dateCol ? String(row[dateCol] ?? '').trim() : '';
      const key = `${team}|${date}`;
      if (seenGlobal.has(key)) continue;
      seenGlobal.add(key);
      const v = retornoBaseCol ? parseNumber(String(row[retornoBaseCol] ?? '')) : null;
      if (v !== null && Number.isFinite(v) && v > 0) globalRetornoValues.push(v);
    }
    const globalAvgRetorno = globalRetornoValues.length > 0
      ? globalRetornoValues.reduce((s, x) => s + x, 0) / globalRetornoValues.length : 0;

    const result: RetornoBaseTeamAnalysis[] = [];

    for (const [team, { value: retornoValue }] of teamsToAnalyze.entries()) {
      const teamNorm = normalizeToken(team);
      let teamRows = deslocRows.filter((r) => String(r[teamCol] ?? '').trim() === team);
      if (teamRows.length === 0) {
        teamRows = deslocRows.filter((r) => normalizeToken(String(r[teamCol] ?? '').trim()) === teamNorm);
      }
      if (teamRows.length === 0) continue;

      const RETORNO_META = 40;
      const RETORNO_MARGINAL_TOLERANCE = 10; // +1 a +10 min (41–50 min) recolhidos sem Red Flag
      const redFlagLimitMin = RETORNO_META + RETORNO_MARGINAL_TOLERANCE; // 50 min

      // Deduplicate by date + identifica a última OS liberada de cada dia (com No Local e Liberada)
      const seenDates = new Set<string>();
      const jornadaRows: CsvRow[] = [];
      const lastOrderByDate = new Map<string, { nr?: string; classe?: string; causa?: string; no_local?: string; liberada?: string; inicio_intervalo?: string; fim_intervalo?: string; ts: number }>();
      for (const row of teamRows) {
        const date = dateCol ? String(row[dateCol] ?? '').trim() : '';
        if (!seenDates.has(date)) { seenDates.add(date); jornadaRows.push(row); }
        if (date) {
          const nr = nrOrdemCol ? String(row[nrOrdemCol] ?? '').trim() : '';
          const libStr = liberadaCol ? String(row[liberadaCol] ?? '').trim() : '';
          const libDt = libStr ? parseDateTimeBr(libStr) : null;
          const ts = libDt ? libDt.getTime() : 0;
          const prev = lastOrderByDate.get(date);
          if (!prev || ts >= prev.ts) {
            lastOrderByDate.set(date, {
              nr: nr || prev?.nr,
              classe: classeCol ? String(row[classeCol] ?? '').trim() || undefined : undefined,
              causa: causaCol ? String(row[causaCol] ?? '').trim() || undefined : undefined,
              no_local: noLocalCol ? String(row[noLocalCol] ?? '').trim() || undefined : undefined,
              liberada: libStr || undefined,
              inicio_intervalo: inicioIntervaloCol ? String(row[inicioIntervaloCol] ?? '').trim() || undefined : undefined,
              fim_intervalo: fimIntervaloCol ? String(row[fimIntervaloCol] ?? '').trim() || undefined : undefined,
              ts,
            });
          }
        }
      }

      const teamRetornoValues: number[] = [];
      const rowEvaluations = jornadaRows.map((row) => {
        const rawRetornoMin = retornoBaseCol ? parseNumber(String(row[retornoBaseCol] ?? '')) : null;
        let trueRetornoMin: number | undefined;

        if (rawRetornoMin !== null && Number.isFinite(rawRetornoMin) && rawRetornoMin > 0 && fimIntervaloCol && logOffCorCol) {
          const logOffStr = String(row[logOffCorCol] ?? '').trim();
          const fimIntervaloStr = String(row[fimIntervaloCol] ?? '').trim();
          const logOffDt = parseDateTimeBr(logOffStr);
          const fimIntervaloDt = parseDateTimeBr(fimIntervaloStr);
          if (logOffDt && fimIntervaloDt) {
            const diff = minutesBetween(logOffDt, fimIntervaloDt);
            if (diff > 0 && diff < rawRetornoMin) {
              trueRetornoMin = diff;
            }
          }
        }
        
        const officialRetorno = rawRetornoMin;
        if (officialRetorno !== null && Number.isFinite(officialRetorno) && officialRetorno > 0) {
          teamRetornoValues.push(officialRetorno);
        }

        return { row, rawRetornoMin, trueRetornoMin, officialRetorno };
      });

      const teamAvgRetorno = teamRetornoValues.length > 0
        ? teamRetornoValues.reduce((s, x) => s + x, 0) / teamRetornoValues.length : 0;

      const valuesAboveLimit = teamRetornoValues.filter((v) => v > RETORNO_META);
      const diasAcimaMetaCount = valuesAboveLimit.length;

      const flaggedDays: RetornoBaseDayEvidence[] = [];
      const marginalDays: RetornoBaseDayEvidence[] = [];
      let countRetornoAlto = 0;
      let countRetornoMuitoAlto = 0;

      for (const evalObj of rowEvaluations) {
        const { row, rawRetornoMin, trueRetornoMin, officialRetorno } = evalObj;
        if (officialRetorno === null || !Number.isFinite(officialRetorno) || officialRetorno <= 0) continue;

        const flags: RetornoBaseDayEvidence['flags'] = [];

        if (officialRetorno > RETORNO_META * 1.5) { flags.push('retorno_muito_alto'); countRetornoMuitoAlto++; }
        else if (officialRetorno > redFlagLimitMin) { flags.push('retorno_alto'); countRetornoAlto++; }

        const dateStr = dateCol ? String(row[dateCol] ?? '').trim() : '';
        const lastOrd = lastOrderByDate.get(dateStr);
        const horaUltStr = horaUltimaCol ? String(row[horaUltimaCol] ?? '').trim() : '';
        const logOffStr = logOffCorCol ? String(row[logOffCorCol] ?? '').trim() : '';
        const libForTl = lastOrd?.liberada || horaUltStr;
        const noLocalForTl = lastOrd?.no_local;
        const libTs = libForTl ? (parseDateTimeBr(libForTl)?.getTime() ?? 0) : 0;
        const winStartTs = (noLocalForTl ? parseDateTimeBr(noLocalForTl)?.getTime() : undefined) ?? (libTs || 0);
        const winEndTs = logOffStr ? (parseDateTimeBr(logOffStr)?.getTime() ?? 0) : 0;
        const iniIntTs = lastOrd?.inicio_intervalo ? (parseDateTimeBr(lastOrd.inicio_intervalo)?.getTime() ?? 0) : 0;
        const fimIntTs = lastOrd?.fim_intervalo ? (parseDateTimeBr(lastOrd.fim_intervalo)?.getTime() ?? 0) : 0;
        const intInWindow = winStartTs > 0 && winEndTs > winStartTs && iniIntTs >= winStartTs && (fimIntTs === 0 || fimIntTs <= winEndTs);
        const isEndInterval = libTs > 0 && winEndTs > libTs && (
          (iniIntTs >= libTs && (fimIntTs === 0 || fimIntTs <= winEndTs)) ||
          (fimIntTs > libTs && fimIntTs <= winEndTs)
        );
        if (isEndInterval) {
          flags.push('intervalo_por_ultimo');
        }

        const isMarginal = flags.length === 0 && officialRetorno > RETORNO_META;
        if (flags.length === 0 && !isMarginal) continue;

        const dayEvidence: RetornoBaseDayEvidence = {
          date_ref: dateStr,
          nr_ordem: lastOrd?.nr,
          classe: lastOrd?.classe,
          causa: lastOrd?.causa,
          retorno_base_min: round2(rawRetornoMin ?? 0),
          true_retorno_min: trueRetornoMin ? round2(trueRetornoMin) : undefined,
          team_avg_retorno_min: round2(teamAvgRetorno),
          global_avg_retorno_min: round2(globalAvgRetorno),
          no_local: noLocalForTl,
          liberada: libForTl || undefined,
          hora_ultima_ordem: horaUltStr,
          log_off_corrigido: logOffStr,
          fim_calendario: fimCalCol ? String(row[fimCalCol] ?? '').trim() || undefined : undefined,
          inicio_intervalo: (intInWindow || isEndInterval) ? lastOrd?.inicio_intervalo : undefined,
          fim_intervalo: (intInWindow || isEndInterval) ? lastOrd?.fim_intervalo : undefined,
          flags,
        };
        if (isMarginal) marginalDays.push(dayEvidence);
        else flaggedDays.push(dayEvidence);
      }

      flaggedDays.sort((a, b) => b.retorno_base_min - a.retorno_base_min);
      marginalDays.sort((a, b) => b.retorno_base_min - a.retorno_base_min);
      const extraDays = [...flaggedDays.slice(10), ...marginalDays];

      const enrichedFlagged = enrichRetornoEvidence(flaggedDays.slice(0, 10), RETORNO_META, team, globalAverages);
      const extraFlagged = extraDays.length > 0
        ? enrichRetornoEvidence(extraDays, RETORNO_META, team, globalAverages)
        : [];

      result.push({
        team,
        retornoBaseValue: retornoValue,
        metaTarget: RETORNO_META,
        gap: round2(retornoValue - RETORNO_META),
        avgRetornoMin: round2(teamAvgRetorno),
        globalAvgRetornoMin: round2(globalAvgRetorno),
        limitMin: redFlagLimitMin,
        totalDays: jornadaRows.length,
        diasAcimaMetaCount,
        flaggedDays: enrichedFlagged,
        extraFlaggedDays: extraFlagged,
        summary: { countRetornoAlto, countRetornoMuitoAlto },
      });
    }

    return result.sort((a, b) => b.retornoBaseValue - a.retornoBaseValue);
  }

