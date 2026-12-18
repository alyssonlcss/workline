// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type {
  ActionPlanItem,
  ActionPlanOwner,
  EficienciaTeamAnalysis,
  OsDiaTeamAnalysis,
  PrimeiroDeslocTeamAnalysis,
  PrimeiroLoginTeamAnalysis,
  RetornoBaseTeamAnalysis,
  TeamKpiScorecard,
  TmeImpTeamAnalysis,
  TmrSecundarioTeamAnalysis,
  UtilizacaoTeamAnalysis,
} from '../types.js';
import type { TeamTaskTimeBreakdown } from './tasktime.helper.js';
import { KPI_THRESHOLDS } from '../constants.js';
import { round1, round2 } from '../csv-utils.js';

export interface TeamPlanContext {
  team: string;
  workedDays: number;
  scorecard?: TeamKpiScorecard;
  taskTime?: TeamTaskTimeBreakdown;
  deviations: string[];
  osDia?: OsDiaTeamAnalysis;
  util?: UtilizacaoTeamAnalysis;
  efic?: EficienciaTeamAnalysis;
  eficAny?: EficienciaTeamAnalysis;
  tme?: TmeImpTeamAnalysis;
  login?: PrimeiroLoginTeamAnalysis;
  desloc?: PrimeiroDeslocTeamAnalysis;
  retorno?: RetornoBaseTeamAnalysis;
  tmrSec?: TmrSecundarioTeamAnalysis;
}

export interface CandidatePlanItem extends Omit<ActionPlanItem, 'priority'> {
  weightScore: number;
  bottleneckLabel: string;
}

const META_BY_KEY: Record<keyof TeamKpiScorecard['kpis'], number> = {
  osDia: KPI_THRESHOLDS.find((t) => t.kpi === 'OS Dia')?.metaScore ?? 15,
  eficiencia: KPI_THRESHOLDS.find((t) => t.kpi === 'Eficiência')?.metaScore ?? 10,
  utilizacao: KPI_THRESHOLDS.find((t) => t.kpi === 'Utilização')?.metaScore ?? 10,
  taskTime: KPI_THRESHOLDS.find((t) => t.kpi === 'TaskTime')?.metaScore ?? 15,
  tmrSecundario: KPI_THRESHOLDS.find((t) => t.kpi === 'TMR Secundário')?.metaScore ?? 15,
  tmeImp: KPI_THRESHOLDS.find((t) => t.kpi === 'TME IMP')?.metaScore ?? 10,
  primeiroLogin: KPI_THRESHOLDS.find((t) => t.kpi === '1º Login')?.metaScore ?? 10,
  primeiroDesloc: KPI_THRESHOLDS.find((t) => t.kpi === '1º Desloc.')?.metaScore ?? 10,
  retornoBase: KPI_THRESHOLDS.find((t) => t.kpi === 'Retorno Base')?.metaScore ?? 5,
};

export function lostPts(sc: TeamKpiScorecard | undefined, key: keyof TeamKpiScorecard['kpis']): number {
  if (!sc || sc.kpiStatus[key] !== 'below') return 0;
  const earned = sc.kpiPoints?.[key] ?? 0;
  return round1(Math.max(0, META_BY_KEY[key] - earned));
}

export function formatRecurrence(affectedDays: number, workedDays: number, unit: 'dias' | 'OS' = 'dias'): string {
  if (affectedDays <= 0) return '';
  if (unit === 'OS') return `${affectedDays} OS`;
  if (workedDays <= 0) return `${affectedDays} dia(s)`;
  const ratio = affectedDays / workedDays;
  const tag = affectedDays >= 2 && ratio >= 0.5 ? 'Crônico' : affectedDays >= 2 ? 'Recorrente' : 'Pontual';
  return `${tag} (${affectedDays}/${workedDays} dias)`;
}

function fmtBr(n: number, dec = 1): string {
  return n.toFixed(dec).replace('.', ',');
}

export function buildTaskTimeAndVolumeCandidate(ctx: TeamPlanContext): CandidatePlanItem | null {
  const { scorecard: sc, taskTime: tt, osDia, util } = ctx;
  const ttBelow = sc?.kpiStatus.taskTime === 'below';
  const osBelow = sc?.kpiStatus.osDia === 'below';
  if (!ttBelow && !osBelow) return null;

  const pts = round1(lostPts(sc, 'taskTime') + lostPts(sc, 'osDia'));
  const days = Math.max(1, tt?.workedDays ?? ctx.workedDays ?? 1);
  const hdDia = tt ? Math.round(tt.hdTotalMin / days) : 480;
  const trProdDia = tt ? Math.round(tt.trProdMin / days) : 0;
  const tlDia = tt ? Math.round(tt.tlTotalMin / days) : 0;
  const metaTrDia = Math.round(hdDia * 0.5);
  const deficitMinDia = Math.max(0, metaTrDia - trProdDia);
  const avgTrProdOrder = tt && tt.prodOrders > 0 ? Math.max(15, Math.round(tt.trProdMin / tt.prodOrders)) : 45;
  const extraOsNeeded = deficitMinDia > 0 ? Math.max(1, Math.ceil(deficitMinDia / avgTrProdOrder)) : 1;

  const idleRef = osDia ?? util;
  const idleMinDia = idleRef?.idleAnalysis?.idleMin ? Math.round(idleRef.idleAnalysis.idleMin) : 0;
  const semOsCount = idleRef?.summary.countSemOsAlto ?? 0;

  const leaks: string[] = [];
  if (tlDia > 0) leaks.push(`${tlDia} min/dia em deslocamentos`);
  if (idleMinDia > 0) leaks.push(`${idleMinDia} min/dia ociosos`);
  if (tt && tt.impOrders > 0) leaks.push(`${tt.impOrders} OS improdutivas (${fmtBr(tt.pctImpOrders)}% do volume, que zeram TaskTime)`);

  const impactKpis: string[] = [];
  if (ttBelow) impactKpis.push('TaskTime');
  if (osBelow) impactKpis.push('OS Dia');

  const dispatchDriven = semOsCount >= 3 && (idleRef?.semOrdemTotalMin ?? 0) > (idleRef?.tempPrepTotalMin ?? 0) * 1.5;
  const owner: ActionPlanOwner = dispatchDriven ? 'Despacho (COI)' : 'Supervisor / Equipe';

  const ttText = tt ? `TaskTime em ${fmtBr(tt.taskTimePct)}% (meta 50% — apenas ${trProdDia} de ${hdDia} min/dia em reparo produtivo)` : '';
  const osText = sc?.kpis.osDia != null ? `Volume de ${fmtBr(sc.kpis.osDia)} OS/dia (meta 4,4)` : '';
  const headParts = [ttBelow ? ttText : '', osBelow ? osText : ''].filter(Boolean).join('; ');
  const leakText = leaks.length > 0 ? `. O restante da jornada foi consumido por ${leaks.join(', ')}` : '';

  return {
    title: ttBelow && osBelow
      ? `Baixa Conversão em Reparo Produtivo (TaskTime ${fmtBr(tt?.taskTimePct ?? 0)}% · ${fmtBr(sc?.kpis.osDia ?? 0)} OS/dia)`
      : ttBelow
        ? `TaskTime Abaixo da Meta (${fmtBr(tt?.taskTimePct ?? 0)}% vs 50%)`
        : `Baixa Produtividade Diária (${fmtBr(sc?.kpis.osDia ?? 0)} vs 4,4 OS/dia)`,
    owner,
    severity: pts >= 12 ? 'critico' : pts >= 6 ? 'alto' : 'moderado',
    recurrence: `${days} dia(s) avaliados`,
    pointsLost: pts,
    impactKpis,
    diagnosis: `${headParts}${leakText}.`,
    action: ttBelow
      ? `Converter +${deficitMinDia} min/dia em execução produtiva (~+${extraOsNeeded} OS produtiva/dia, reduzindo janelas sem ordem e deslocamentos improdutivos) para atingir 50% de TaskTime (+${fmtBr(pts)} pts no Score).`
      : `Elevar entregas em +${fmtBr(Math.max(0.5, 4.4 - (sc?.kpis.osDia ?? 0)))} OS/dia atacando tempos mortos entre atendimentos (+${fmtBr(pts)} pts no Score).`,
    weightScore: pts * 12 + deficitMinDia,
    bottleneckLabel: 'Execução Produtiva (TaskTime / Volume)',
  };
}

export function buildMorningCascadeCandidate(ctx: TeamPlanContext): CandidatePlanItem | null {
  const { scorecard: sc, login, desloc, osDia, util, deviations, workedDays } = ctx;
  const loginBelow = sc?.kpiStatus.primeiroLogin === 'below';
  const deslocBelow = sc?.kpiStatus.primeiroDesloc === 'below';

  const idleOrders = (osDia ?? util)?.flaggedOrders ?? [];
  const flagLoginCount = idleOrders.filter((o) => o.flags.includes('login_atrasado')).length;
  const flagDeslocCount = idleOrders.filter((o) => o.flags.includes('primeiro_desloc_alto')).length;
  const hasMorningDev = deviations.some((d) => {
    const low = d.toLowerCase();
    return low.includes('inicio turno') || low.includes('1o deslocamento');
  });

  const lateLoginDays = (login?.summary.countLoginMuitoTardio ?? 0) + (login?.summary.countLoginTardio ?? 0);
  const slowExitDays = (desloc?.summary.countDeslocMuitoLento ?? 0) + (desloc?.summary.countDeslocLento ?? 0);
  const missingACaminho = desloc?.summary.countSemDeslocRegistrado ?? 0;

  if (!loginBelow && !deslocBelow && lateLoginDays === 0 && slowExitDays === 0 && missingACaminho === 0 && flagLoginCount === 0 && flagDeslocCount === 0 && !hasMorningDev) {
    return null;
  }

  const pts = round1(lostPts(sc, 'primeiroLogin') + lostPts(sc, 'primeiroDesloc'));
  const affectedDays = Math.max(lateLoginDays, slowExitDays, missingACaminho, flagLoginCount, flagDeslocCount, 1);
  const impactKpis: string[] = [];
  if (loginBelow || lateLoginDays > 0) impactKpis.push('1º Login');
  if (deslocBelow || slowExitDays > 0 || missingACaminho > 0) impactKpis.push('1º Desloc.');
  if (sc?.kpiStatus.utilizacao === 'below') impactKpis.push('Utilização');

  const details: string[] = [];
  if (login && (loginBelow || lateLoginDays > 0)) {
    const worstLogin = [...login.flaggedDays].sort((a, b) => b.primeiro_login_min - a.primeiro_login_min)[0];
    details.push(
      `1º Login médio em ${round2(login.primeiroLoginValue)} min (meta ≤8 min${worstLogin ? `, pico de ${round2(worstLogin.primeiro_login_min)} min em ${worstLogin.date_ref}` : ''})`,
    );
  }
  if (desloc && (deslocBelow || slowExitDays > 0)) {
    const worstDesloc = [...desloc.flaggedDays].sort((a, b) => b.primeiro_desloc_min - a.primeiro_desloc_min)[0];
    details.push(
      `1º Deslocamento médio em ${round2(desloc.primeiroDeslocValue)} min após despacho (meta ≤25 min${worstDesloc ? `, pico de ${round2(worstDesloc.primeiro_desloc_min)} min em ${worstDesloc.date_ref}` : ''})`,
    );
  }
  if (missingACaminho > 0) {
    details.push(`${missingACaminho} dia(s) sem marcação de "A Caminho" na 1ª OS`);
  }
  if (details.length === 0) {
    details.push(`Atrasos recorrentes na abertura de turno e saída da base comprimindo a janela útil da manhã`);
  }

  const isCascade = (loginBelow || lateLoginDays > 0) && (deslocBelow || slowExitDays > 0);
  return {
    title: isCascade
      ? 'Efeito Dominó na Abertura de Turno (Login + Saída da Base)'
      : loginBelow || lateLoginDays > 0
        ? `Atraso no 1º Login (${sc?.kpis.primeiroLogin ?? '—'} min vs meta ≤8 min)`
        : `Retenção Matinal na Base (1º Desloc. ${sc?.kpis.primeiroDesloc ?? '—'} min vs meta ≤25 min)`,
    owner: 'Supervisor / Equipe',
    severity: pts >= 10 ? 'critico' : pts >= 4 ? 'alto' : 'moderado',
    recurrence: formatRecurrence(affectedDays, workedDays),
    pointsLost: pts,
    impactKpis: impactKpis.length > 0 ? impactKpis : ['1º Login', '1º Desloc.'],
    diagnosis: `${details.join('; ')}.`,
    action: `Antecipar checklist/separação de materiais e exigir Log In imediato no Início Calendário (≤8 min) com saída do veículo em até 25 min após o 1º despacho${missingACaminho > 0 ? ', acionando obrigatoriamente "A Caminho" na saída' : ''}${pts > 0 ? ` (+${fmtBr(pts)} pts recuperáveis)` : ''}.`,
    weightScore: pts * 12 + affectedDays * 8,
    bottleneckLabel: 'Rotina Matinal (Login / Saída)',
  };
}
