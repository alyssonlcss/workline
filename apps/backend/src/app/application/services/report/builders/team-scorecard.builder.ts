import type { CsvRow } from '../csv-utils.js';
import type { TeamKpiScorecard, KpiInsight } from '../types.js';
import { createAccessor, normalizeToken, round1, roundScore, scoreKpi } from '../csv-utils.js';
import { KPI_THRESHOLDS, SCORECARD_TARGET_POINTS, SCORECARD_MAX_POINTS } from '../constants.js';

export function buildTeamScorecard(deslocRows: CsvRow[], kpis: KpiInsight[]): TeamKpiScorecard[] {
  if (deslocRows.length === 0) return [];

  const acc = createAccessor(deslocRows[0]);
  const teamCol = acc.resolve(['Equipe', 'Team', 'Equipe Nome']);
  const dateCol = acc.resolve(['Data Referência', 'Data Referencia', 'Data', 'Data Conclusao']);
  if (!teamCol || !dateCol) return [];

  const teamDates = new Map<string, Set<string>>();
  for (const row of deslocRows) {
    const team = String(row[teamCol] ?? '').trim();
    const date = String(row[dateCol] ?? '').trim();
    if (!team || !date) continue;
    let dates = teamDates.get(team);
    if (!dates) {
      dates = new Set<string>();
      teamDates.set(team, dates);
    }
    dates.add(date);
  }

  const kpiValueMap = new Map<string, Map<string, number>>();
  for (const insight of kpis) {
    const m = new Map<string, number>();
    for (const s of insight.scores) m.set(s.team, s.rawValue);
    kpiValueMap.set(insight.kpi, m);
  }

  const KPI_KEY_MAP: Array<{ key: keyof TeamKpiScorecard['kpis']; kpiName: string }> = [
    { key: 'osDia',          kpiName: 'OS Dia'         },
    { key: 'eficiencia',     kpiName: 'Eficiência'     },
    { key: 'utilizacao',     kpiName: 'Utilização'     },
    { key: 'taskTime',       kpiName: 'TaskTime'       },
    { key: 'tmrSecundario',  kpiName: 'TMR Secundário' },
    { key: 'tmeImp',         kpiName: 'TME IMP'        },
    { key: 'primeiroLogin',  kpiName: '1º Login'       },
    { key: 'primeiroDesloc', kpiName: '1º Desloc.'     },
    { key: 'retornoBase',    kpiName: 'Retorno Base'   },
  ];

  const allTeams = new Set<string>(teamDates.keys());
  for (const insight of kpis) {
    for (const s of insight.scores) allTeams.add(s.team);
  }

  const result: TeamKpiScorecard[] = [];

  for (const team of allTeams) {
    const dates = teamDates.get(team);
    const kpiValues: TeamKpiScorecard['kpis'] = {};
    const kpiStatus: TeamKpiScorecard['kpiStatus'] = {};
    const kpiPoints: NonNullable<TeamKpiScorecard['kpiPoints']> = {};
    let totalPoints = 0;
    let kpisHit = 0;
    let kpisBelowMeta = 0;

    for (const { key, kpiName } of KPI_KEY_MAP) {
      const threshold = KPI_THRESHOLDS.find((t) => normalizeToken(t.kpi) === normalizeToken(kpiName));
      const val = kpiValueMap.get(kpiName)?.get(team);

      if (val === undefined) {
        // Equipe sem ordens improdutivas no período atinge a meta de TME IMP (10 pts)
        if (kpiName === 'TME IMP' && threshold) {
          kpiStatus[key] = 'above';
          kpiPoints[key] = threshold.metaScore;
          totalPoints += threshold.metaScore;
          kpisHit += 1;
        }
        continue;
      }

      kpiValues[key] = val;
      if (!threshold) continue;

      const isAbove = threshold.direction === 'higher-is-better' ? val >= threshold.meta : val <= threshold.meta;
      const pts = roundScore(scoreKpi(val, threshold));
      kpiStatus[key] = isAbove ? 'above' : 'below';
      kpiPoints[key] = pts;
      totalPoints += pts;
      if (isAbove) kpisHit += 1;
      else kpisBelowMeta += 1;
    }

    result.push({
      team,
      classificacao: undefined,
      diasTrabalhados: dates?.size ?? 0,
      kpis: kpiValues,
      kpiStatus,
      kpiPoints,
      score: round1(totalPoints),
      targetScore: SCORECARD_TARGET_POINTS,
      maxScore: SCORECARD_MAX_POINTS,
      kpisHit,
      totalKpis: KPI_KEY_MAP.length,
      kpisBelowMeta,
    });
  }

  result.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.kpisBelowMeta !== b.kpisBelowMeta) return a.kpisBelowMeta - b.kpisBelowMeta;
    const ttDiff = (b.kpis.taskTime ?? 0) - (a.kpis.taskTime ?? 0);
    if (ttDiff !== 0) return ttDiff;
    return (b.kpis.osDia ?? 0) - (a.kpis.osDia ?? 0);
  });

  result.forEach((row, idx) => {
    row.classificacao = idx + 1;
  });

  return result;
}
