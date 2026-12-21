// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { CsvRow } from '../csv-utils.js';
import { createAccessor, minutesBetween, normalizeToken, parseDateTimeBr, parseNumber } from '../csv-utils.js';

export interface TeamHabitProfile {
  workedDays: number;
  // 1º Login
  avgLoginMin: number;
  lateLoginDays: number;
  earlyLoginBeforeCalDays: number;
  maxLoginMin: number;
  maxLoginDate: string;
  // 1º Deslocamento: separa espera pelo COI (1º Despacho) vs retenção da equipe (Despacho -> A Caminho)
  avgPrimeiroDespachoMin: number;
  avgPrimeiroDeslocMin: number;
  avgGapDespToDeslocMin: number;
  daysCoIDelayedFirstDesp: number;
  daysTeamHeldAfterDesp: number;
  // Retorno à Base: separa 4 hábitos distintos
  daysIntAfterLastOs: number;
  daysWaitedFimCalToLogOff: number;
  daysForgotLogOffLate: number;
  avgLastOsHourMin: number; // minutos desde 00:00
  avgFimCalHourMin: number;
  avgLogOffAfterFimCalMin: number;
  // Tipo da última OS nos dias com Retorno a Base alto (>40m): DT vs Incidência
  highRetornoDays: number;
  highRetornoLastIsDtDays: number;
  highRetornoLastIsIncidenciaDays: number;
  highRetornoLastOrders: string[];
  // Partida / Preparação
  avgPartidaFirstOsMin: number;
  avgPartidaOtherOsMin: number;
  avgPartidaPostIntMin: number;
  countPartidaFirstOs: number;
  countPartidaOtherOs: number;
  countPartidaPostInt: number;
  // Intervalo
  avgIntervaloMin: number;
  daysLongIntervalo: number;
  daysNoIntervalo: number;
}

function clockMinOfDay(dt: Date): number {
  return dt.getHours() * 60 + dt.getMinutes();
}

export function fmtClockFromMin(minOfDay: number): string {
  const clamped = ((Math.round(minOfDay) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function buildTeamHabitProfiles(deslocRows: CsvRow[]): Map<string, TeamHabitProfile> {
  const result = new Map<string, TeamHabitProfile>();
  if (deslocRows.length === 0) return result;

  const acc = createAccessor(deslocRows[0]);
  const teamCol = acc.resolve(['Equipe', 'Team', 'Equipe Nome']);
  const dateCol = acc.resolve(['Data Referência', 'Data Referencia']);
  const iniCalCol = acc.resolve(['Inicio Calendario', 'Início Calendário']);
  const fimCalCol = acc.resolve(['Fim Calendario', 'Fim Calendário']);
  const logInCol = acc.resolve(['Log In Corrigido', 'Log In']);
  const logOffCol = acc.resolve(['Log Off Corrigido', 'Log Off']);
  const rawLogOffCol = acc.resolve(['Log Off']);
  const loginMinCol = acc.resolve(['1º Login Corrigido', '1o Login Corrigido', '1º Login', '1o Login']);
  const despMinCol = acc.resolve(['1º Despacho', '1o Despacho']);
  const deslocMinCol = acc.resolve(['1º Desloc', '1o Desloc']);
  const iniIntCol = acc.resolve(['Inicio Intervalo', 'Início Intervalo']);
  const fimIntCol = acc.resolve(['Fim Intervalo']);
  const intDurCol = acc.resolve(['Intervalo']);
  const ultOsCol = acc.resolve(['Hora Ultima Ordem', 'Hora Última Ordem']);
  const retornoCol = acc.resolve(['Retorno a base', 'Retorno a Base', 'Retorno Base']);
  const nrOrdemCol = acc.resolve(['Nr_Ordem', 'Nr Ordem', 'NR_ORDEM', 'Numero OS', 'Número OS']);
  const libCol = acc.resolve(['Liberada']);
  const despCol = acc.resolve(['Despachada']);
  const aCamCol = acc.resolve(['A_Caminho', 'A Caminho']);

  if (!teamCol || !dateCol) return result;

  interface DayRec {
    date: string;
    rows: CsvRow[];
  }
  const byTeam = new Map<string, Map<string, DayRec>>();

  for (const row of deslocRows) {
    const team = String(row[teamCol] ?? '').trim();
    const date = String(row[dateCol] ?? '').trim();
    if (!team || !date) continue;
    const tMap = byTeam.get(team) ?? new Map<string, DayRec>();
    const dRec = tMap.get(date) ?? { date, rows: [] };
    dRec.rows.push(row);
    tMap.set(date, dRec);
    byTeam.set(team, tMap);
  }

  for (const [team, dayMap] of byTeam.entries()) {
    let sumLogin = 0, cntLogin = 0, lateLoginDays = 0, earlyLoginBeforeCalDays = 0;
    let maxLoginMin = 0, maxLoginDate = '';
    let sumDesp = 0, cntDesp = 0, sumDesloc = 0, cntDesloc = 0, sumGap = 0, cntGap = 0;
    let daysCoIDelayedFirstDesp = 0, daysTeamHeldAfterDesp = 0;
    let daysIntAfterLastOs = 0, daysWaitedFimCalToLogOff = 0, daysForgotLogOffLate = 0;
    let highRetornoDays = 0, highRetornoLastIsDtDays = 0, highRetornoLastIsIncidenciaDays = 0;
    const highRetornoLastOrders: string[] = [];
    let sumLastOsClock = 0, cntLastOsClock = 0, sumFimCalClock = 0, cntFimCalClock = 0;
    let sumLogOffAfterFimCal = 0, cntLogOffAfterFimCal = 0;
    let sumPartFirst = 0, countPartidaFirstOs = 0;
    let sumPartOther = 0, countPartidaOtherOs = 0;
    let sumPartPostInt = 0, countPartidaPostInt = 0;
    let sumInt = 0, cntInt = 0, daysLongIntervalo = 0, daysNoIntervalo = 0;

    for (const [date, { rows }] of dayMap.entries()) {
      const first = rows[0];
      const iniCal = iniCalCol ? parseDateTimeBr(String(first[iniCalCol] ?? '')) : null;
      const fimCal = fimCalCol ? parseDateTimeBr(String(first[fimCalCol] ?? '')) : null;
      const logIn = logInCol ? parseDateTimeBr(String(first[logInCol] ?? '')) : null;
      const logOff = logOffCol ? parseDateTimeBr(String(first[logOffCol] ?? '')) : null;
      const rawLogOffStr = rawLogOffCol ? String(first[rawLogOffCol] ?? '').trim() : '';
      const iniInt = iniIntCol ? parseDateTimeBr(String(first[iniIntCol] ?? '')) : null;
      const fimInt = fimIntCol ? parseDateTimeBr(String(first[fimIntCol] ?? '')) : null;
      const ultOs = ultOsCol ? parseDateTimeBr(String(first[ultOsCol] ?? '')) : null;

      // 1º Login
      const lMin = loginMinCol ? parseNumber(String(first[loginMinCol] ?? '')) : null;
      if (lMin !== null && Number.isFinite(lMin) && lMin >= 0) {
        sumLogin += lMin;
        cntLogin += 1;
        if (lMin > 8) lateLoginDays += 1;
        if (lMin > maxLoginMin) { maxLoginMin = lMin; maxLoginDate = date; }
      }
      if (iniCal && logIn && minutesBetween(logIn, iniCal) > 25) {
        earlyLoginBeforeCalDays += 1;
      }

      // 1º Despacho vs 1º Deslocamento
      const dDesp = despMinCol ? parseNumber(String(first[despMinCol] ?? '')) : null;
      const dDesloc = deslocMinCol ? parseNumber(String(first[deslocMinCol] ?? '')) : null;
      if (dDesp !== null && Number.isFinite(dDesp) && dDesp >= 0) {
        sumDesp += dDesp;
        cntDesp += 1;
      }
      if (dDesloc !== null && Number.isFinite(dDesloc) && dDesloc >= 0) {
        sumDesloc += dDesloc;
        cntDesloc += 1;
      }
      if (dDesp !== null && dDesloc !== null && dDesloc > 25) {
        const teamGap = Math.max(0, dDesloc - dDesp);
        sumGap += teamGap;
        cntGap += 1;
        if (dDesp >= dDesloc * 0.6 && dDesp >= 15) daysCoIDelayedFirstDesp += 1;
        else if (teamGap >= 12) daysTeamHeldAfterDesp += 1;
      }

      // Retorno à Base — hábitos reais
      if (ultOs) {
        sumLastOsClock += clockMinOfDay(ultOs);
        cntLastOsClock += 1;
      }
      if (fimCal) {
        sumFimCalClock += clockMinOfDay(fimCal);
        cntFimCalClock += 1;
      }
      if (ultOs && iniInt && iniInt.getTime() >= ultOs.getTime() - 5 * 60000) {
        daysIntAfterLastOs += 1;
      }
      if (ultOs && fimCal && logOff) {
        const gapUltToFim = minutesBetween(ultOs, fimCal);
        const gapFimToLogOff = Math.abs(minutesBetween(fimCal, logOff));
        const afterFim = minutesBetween(fimCal, logOff);
        sumLogOffAfterFimCal += afterFim;
        cntLogOffAfterFimCal += 1;
        if (gapUltToFim >= 40 && gapFimToLogOff <= 15) {
          daysWaitedFimCalToLogOff += 1;
        }
        if (afterFim >= 60 || rawLogOffStr.includes('23:59')) {
          daysForgotLogOffLate += 1;
        }
      } else if (rawLogOffStr.includes('23:59')) {
        daysForgotLogOffLate += 1;
      }

      // Verifica se nos dias de Retorno a Base alto (>40m) a última OS foi DT ou Incidência
      const retMin = retornoCol ? parseNumber(String(first[retornoCol] ?? '')) : null;
      if (retMin !== null && Number.isFinite(retMin) && retMin > 40 && nrOrdemCol) {
        let lastNr = '';
        let lastLibTs = -1;
        for (const r of rows) {
          const nr = String(r[nrOrdemCol] ?? '').trim();
          if (!nr) continue;
          const libDt = libCol ? parseDateTimeBr(String(r[libCol] ?? '')) : null;
          const ts = libDt ? libDt.getTime() : 0;
          if (ts >= lastLibTs) {
            lastLibTs = ts;
            lastNr = nr;
          }
        }
        if (lastNr) {
          highRetornoDays += 1;
          highRetornoLastOrders.push(lastNr);
          if (/^DT/i.test(lastNr)) highRetornoLastIsDtDays += 1;
          else highRetornoLastIsIncidenciaDays += 1;
        }
      }

      // Intervalo
      const intDur = intDurCol ? parseNumber(String(first[intDurCol] ?? '')) : null;
      if (intDur !== null && Number.isFinite(intDur)) {
        if (intDur === 0) daysNoIntervalo += 1;
        else {
          sumInt += intDur;
          cntInt += 1;
          if (intDur > 70) daysLongIntervalo += 1;
        }
      }

      // Partida por momento do turno (1ª OS vs pós-intervalo vs demais)
      const sortedOrders = [...rows]
        .map((r) => ({
          desp: despCol ? parseDateTimeBr(String(r[despCol] ?? '')) : null,
          aCam: aCamCol ? parseDateTimeBr(String(r[aCamCol] ?? '')) : null,
        }))
        .filter((x) => x.desp && x.aCam)
        .sort((a, b) => a.aCam!.getTime() - b.aCam!.getTime());

      sortedOrders.forEach((o, idx) => {
        const wait = minutesBetween(o.desp!, o.aCam!);
        if (wait < 0 || wait > 240) return;
        const isPostInt = Boolean(fimInt && o.aCam!.getTime() >= fimInt.getTime() && minutesBetween(fimInt, o.aCam!) <= 45);
        if (idx === 0) {
          sumPartFirst += wait;
          countPartidaFirstOs += 1;
        } else if (isPostInt) {
          sumPartPostInt += wait;
          countPartidaPostInt += 1;
        } else {
          sumPartOther += wait;
          countPartidaOtherOs += 1;
        }
      });
    }

    const profile: TeamHabitProfile = {
      workedDays: dayMap.size,
      avgLoginMin: cntLogin > 0 ? Math.round(sumLogin / cntLogin) : 0,
      lateLoginDays,
      earlyLoginBeforeCalDays,
      maxLoginMin: Math.round(maxLoginMin),
      maxLoginDate,
      avgPrimeiroDespachoMin: cntDesp > 0 ? Math.round(sumDesp / cntDesp) : 0,
      avgPrimeiroDeslocMin: cntDesloc > 0 ? Math.round(sumDesloc / cntDesloc) : 0,
      avgGapDespToDeslocMin: cntGap > 0 ? Math.round(sumGap / cntGap) : 0,
      daysCoIDelayedFirstDesp,
      daysTeamHeldAfterDesp,
      daysIntAfterLastOs,
      daysWaitedFimCalToLogOff,
      daysForgotLogOffLate,
      avgLastOsHourMin: cntLastOsClock > 0 ? Math.round(sumLastOsClock / cntLastOsClock) : 0,
      avgFimCalHourMin: cntFimCalClock > 0 ? Math.round(sumFimCalClock / cntFimCalClock) : 0,
      avgLogOffAfterFimCalMin: cntLogOffAfterFimCal > 0 ? Math.round(sumLogOffAfterFimCal / cntLogOffAfterFimCal) : 0,
      highRetornoDays,
      highRetornoLastIsDtDays,
      highRetornoLastIsIncidenciaDays,
      highRetornoLastOrders,
      avgPartidaFirstOsMin: countPartidaFirstOs > 0 ? Math.round(sumPartFirst / countPartidaFirstOs) : 0,
      avgPartidaOtherOsMin: countPartidaOtherOs > 0 ? Math.round(sumPartOther / countPartidaOtherOs) : 0,
      avgPartidaPostIntMin: countPartidaPostInt > 0 ? Math.round(sumPartPostInt / countPartidaPostInt) : 0,
      countPartidaFirstOs,
      countPartidaOtherOs,
      countPartidaPostInt,
      avgIntervaloMin: cntInt > 0 ? Math.round(sumInt / cntInt) : 0,
      daysLongIntervalo,
      daysNoIntervalo,
    };

    result.set(team, profile);
    result.set(normalizeToken(team), profile);
  }

  return result;
}
