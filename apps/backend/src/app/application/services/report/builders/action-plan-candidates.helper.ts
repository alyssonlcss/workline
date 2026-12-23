// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { ActionPlanOwner } from '../types.js';
import { round1, round2 } from '../csv-utils.js';
import {
  type CandidatePlanItem,
  type TeamPlanContext,
  formatRecurrence,
  lostPts,
} from './action-plan-intelligence.helper.js';
import { classifyGapTier } from './action-plan-enrichment.helper.js';

function hasFlag(flags: readonly string[] | undefined, flag: string): boolean {
  return Array.isArray(flags) && flags.includes(flag);
}

function fmtBr(n: number, dec = 1): string {
  return n.toFixed(dec).replace('.', ',');
}

const COI_SEM_OS_DAILY_LIMIT_MIN = 40;

function computeDailySemOsMetrics(
  orders: Array<{ nr_ordem?: string; date_ref?: string; sem_os_details?: Array<{ type: string; min: number }>; sem_os_total_min?: number; flags?: readonly string[] }>,
  workedDays: number,
): { avgPerDay: number; totalMin: number; occurrences: number; peakMin: number; daysEvaluated: number } {
  const seen = new Set<string>();
  const uniqueDates = new Set<string>();
  let totalMin = 0;
  let occurrences = 0;
  let peakMin = 0;

  for (const o of orders) {
    const key = `${o.date_ref ?? ''}|${o.nr_ordem ?? ''}`;
    if (key !== '|' && seen.has(key)) continue;
    if (key !== '|') seen.add(key);
    if (o.date_ref) uniqueDates.add(o.date_ref);

    const coiDetails = (o.sem_os_details ?? []).filter(
      (d) => (d.type === 'entre_ordens' || d.type === 'inicio_jornada') && d.min > 0,
    );
    if (coiDetails.length > 0) {
      for (const d of coiDetails) {
        totalMin += d.min;
        occurrences += 1;
        if (d.min > peakMin) peakMin = d.min;
      }
    } else if (hasFlag(o.flags, 'sem_os_alto') && (o.sem_os_total_min ?? 0) > 0) {
      const m = o.sem_os_total_min ?? 0;
      totalMin += m;
      occurrences += 1;
      if (m > peakMin) peakMin = m;
    }
  }

  const daysEvaluated = Math.max(1, workedDays || uniqueDates.size || 1);
  return {
    avgPerDay: round1(totalMin / daysEvaluated),
    totalMin: round1(totalMin),
    occurrences,
    peakMin: Math.round(peakMin),
    daysEvaluated,
  };
}

export function buildDispatchAndRoutingCandidate(ctx: TeamPlanContext): CandidatePlanItem | null {
  const { scorecard: sc, osDia, util, desloc, retorno, workedDays } = ctx;
  const idleRef = osDia ?? util;
  const orders = idleRef?.flaggedOrders ?? [];
  const allOrders = [...orders, ...(idleRef?.extraFlaggedOrders ?? [])];

  const semOsDaily = computeDailySemOsMetrics(allOrders, workedDays);
  const highDailySemOs = semOsDaily.avgPerDay > COI_SEM_OS_DAILY_LIMIT_MIN;
  const semOsOrders = orders.filter((o) => hasFlag(o.flags, 'sem_os_alto'));
  const tlLongOrders = orders.filter((o) => hasFlag(o.flags, 'tl_excede_hd'));
  const lateFirstDispatch = desloc?.summary.countDespachoTardio ?? 0;
  const geoRetornoDays = (retorno?.summary.countRetornoMuitoAlto ?? 0) === 0 ? (retorno?.summary.countRetornoAlto ?? 0) : 0;

  if (!highDailySemOs && semOsOrders.length === 0 && tlLongOrders.length === 0 && lateFirstDispatch === 0 && geoRetornoDays === 0) {
    return null;
  }

  const pts = round1(
    ((highDailySemOs || semOsOrders.length > 0) ? lostPts(sc, 'utilizacao') * 0.6 : 0) +
    (tlLongOrders.length > 0 ? lostPts(sc, 'taskTime') * 0.4 : 0) +
    (geoRetornoDays > 0 ? lostPts(sc, 'retornoBase') : 0),
  );

  const parts: string[] = [];
  let wastedMin = 0;

  if (highDailySemOs) {
    wastedMin += semOsDaily.avgPerDay;
    parts.push(
      `média de ${fmtBr(semOsDaily.avgPerDay)} min/dia sem OS (acima de ${COI_SEM_OS_DAILY_LIMIT_MIN} min/dia em ${semOsDaily.daysEvaluated} dia(s); ${semOsDaily.occurrences} janela(s), pico ${semOsDaily.peakMin} min)`,
    );
  } else if (semOsOrders.length > 0) {
    const avgSemOs = round2(semOsOrders.reduce((s, o) => s + (o.sem_os_total_min ?? 0), 0) / semOsOrders.length);
    wastedMin += avgSemOs;
    parts.push(`${semOsOrders.length} janela(s) sem ordem entre atendimentos (média ${avgSemOs} min aguardando próximo despacho)`);
  }
  if (lateFirstDispatch > 0 && desloc) {
    const tardios = desloc.flaggedDays.filter((d) => d.flags.includes('despacho_tardio'));
    const avgWait = tardios.length > 0 ? round2(tardios.reduce((s, d) => s + d.despacho_apos_inicio_min, 0) / tardios.length) : 15;
    wastedMin += avgWait;
    parts.push(`${lateFirstDispatch} dia(s) com vácuo matinal aguardando a 1ª OS cair na tela (média ${avgWait} min)`);
  }
  if (tlLongOrders.length > 0) {
    const worstTl = [...tlLongOrders].sort((a, b) => b.tl_ordem_min - a.tl_ordem_min)[0];
    wastedMin += Math.round(worstTl.tl_ordem_min * 0.4);
    parts.push(`${tlLongOrders.length} OS com deslocamento acima da referência (pico OS ${worstTl.nr_ordem} com ${round2(worstTl.tl_ordem_min)} min de TL)`);
  }
  if (geoRetornoDays > 0 && retorno) {
    parts.push(`${geoRetornoDays} dia(s) com retorno longo à base (${round2(retorno.retornoBaseValue)} min méd., meta ≤40 min)`);
  }

  const impactKpis = ['Utilização', 'TaskTime', ...(geoRetornoDays > 0 ? ['Retorno Base'] : [])];

  return {
    title: highDailySemOs
      ? `Tempo Sem OS Elevado (${fmtBr(semOsDaily.avgPerDay)} min/dia) — Despacho (COI)`
      : 'Vácuo de Despacho e Dispersão de Rota (COI)',
    owner: 'Despacho (COI)',
    severity: highDailySemOs || pts >= 8 || wastedMin >= 45 ? 'critico' : 'alto',
    recurrence: formatRecurrence(
      Math.max(highDailySemOs ? semOsDaily.daysEvaluated : 0, lateFirstDispatch + geoRetornoDays, Math.min(workedDays, semOsOrders.length)),
      workedDays,
    ),
    pointsLost: pts,
    impactKpis,
    diagnosis: `${parts.join('; ')}.`,
    action: `Alinhar com o COI o pré-despacho da próxima OS logo após a liberação da anterior, clusterizar atendimentos por micro-região e direcionar a última OS da tarde no sentido da base.`,
    weightScore: pts * 11 + wastedMin + (highDailySemOs ? 45 : 0),
    bottleneckLabel: 'Despacho & Roteirização (COI)',
  };
}

export function buildFieldDisciplineCandidate(ctx: TeamPlanContext): CandidatePlanItem | null {
  const { scorecard: sc, osDia, util, retorno, deviations, workedDays } = ctx;
  const idleRef = osDia ?? util;
  const orders = idleRef?.flaggedOrders ?? [];

  const tempPrepOrders = orders.filter((o) => hasFlag(o.flags, 'temp_prep_alto'));
  const preIntervalOrders = orders.filter((o) => o.sem_os_details?.some((d) => d.type === 'intervalo_deslocamento'));
  const intEndFromOrders = orders.filter((o) => hasFlag(o.flags, 'intervalo_por_ultimo')).length;
  const intEndFromRetorno = (retorno?.flaggedDays ?? []).filter((d) => hasFlag(d.flags, 'intervalo_por_ultimo')).length;
  const intEndCount = Math.max(intEndFromOrders, intEndFromRetorno);
  const beforeLogoffOrders = orders.filter((o) => hasFlag(o.flags, 'antes_log_off_alto'));
  const extremeRetornoDays = retorno?.summary.countRetornoMuitoAlto ?? 0;
  const ia = idleRef?.idleAnalysis;
  const heWithIdle = Boolean(ia && ia.horasExtras > 0 && ia.idlePct >= 15);
  const devLogoffOrInt = deviations.filter((d) => {
    const l = d.toLowerCase();
    return l.includes('sem intervalo') || l.includes('logoff antecipado') || l.includes('sem fim turno') || l.includes('intervalo < 30') || l.includes('retorno a base < 8');
  });

  if (
    tempPrepOrders.length === 0 &&
    preIntervalOrders.length === 0 &&
    intEndCount === 0 &&
    beforeLogoffOrders.length === 0 &&
    extremeRetornoDays === 0 &&
    !heWithIdle &&
    devLogoffOrInt.length === 0
  ) {
    return null;
  }

  const pts = round1(lostPts(sc, 'utilizacao') + ((extremeRetornoDays > 0 || intEndCount > 0) ? lostPts(sc, 'retornoBase') : 0));
  const parts: string[] = [];
  let wastedMin = 0;

  if (tempPrepOrders.length > 0) {
    const avgTp = round2(tempPrepOrders.reduce((s, o) => s + (o.temp_prep_os_min ?? 0), 0) / tempPrepOrders.length);
    wastedMin += avgTp;
    parts.push(`${tempPrepOrders.length} OS com partida lenta após despacho (média ${avgTp} min até "A Caminho")`);
  }
  if (preIntervalOrders.length > 0) {
    parts.push(`${preIntervalOrders.length} ocorrência(s) de deslocamento longo pré-almoço`);
    wastedMin += 20;
  }
  if (intEndCount > 0) {
    parts.push(`${intEndCount} dia(s) com intervalo no fim do turno (poluindo o Retorno à Base oficial ao contabilizar a pausa entre a última Liberada e o Log Off)`);
  }
  if (extremeRetornoDays > 0 && retorno) {
    const worstRet = [...retorno.flaggedDays].sort((a, b) => (b.true_retorno_min ?? b.retorno_base_min) - (a.true_retorno_min ?? a.retorno_base_min))[0];
    wastedMin += round2(worstRet?.true_retorno_min ?? worstRet?.retorno_base_min ?? 45);
    parts.push(`${extremeRetornoDays} dia(s) com ociosidade crítica no retorno/fim de turno (${worstRet ? `${round2(worstRet.true_retorno_min ?? worstRet.retorno_base_min)} min em ${worstRet.date_ref}` : ''})`);
  } else if (beforeLogoffOrders.length > 0) {
    parts.push(`${beforeLogoffOrders.length} ocorrência(s) de ociosidade antes do Log Off`);
    wastedMin += 20;
  }
  if (heWithIdle && ia) {
    parts.push(`${round2(ia.horasExtras)} min/dia de HE concomitante com ${fmtBr(ia.idlePct)}% de ociosidade`);
  }
  if (devLogoffOrInt.length > 0 && parts.length < 3) {
    parts.push(`desvios recorrentes: ${devLogoffOrInt.slice(0, 2).join(', ')}`);
  }

  const impactKpis = ['Utilização', ...(extremeRetornoDays > 0 || intEndCount > 0 ? ['Retorno Base'] : [])];

  return {
    title: 'Vazamento de Ociosidade e Disciplina de Jornada em Campo',
    owner: 'Supervisor / Equipe',
    severity: pts >= 7 || extremeRetornoDays > 0 || heWithIdle ? 'critico' : 'alto',
    recurrence: formatRecurrence(Math.min(workedDays, Math.max(1, tempPrepOrders.length + extremeRetornoDays)), workedDays),
    pointsLost: pts,
    impactKpis,
    diagnosis: `${parts.join('; ')}.`,
    action: `Exigir "A Caminho" em ≤10 min pós-despacho, pausa de almoço apontada em tempo real próxima ao último atendimento e Log Off imediato ao encerrar na base${pts > 0 ? ` (+${fmtBr(pts)} pts no Score)` : ''}.`,
    weightScore: pts * 11 + wastedMin,
    bottleneckLabel: 'Disciplina & Ociosidade em Campo',
  };
}

export function buildImprodutivaCandidate(ctx: TeamPlanContext): CandidatePlanItem | null {
  const { scorecard: sc, tme, taskTime: tt } = ctx;
  const tmeBelow = sc?.kpiStatus.tmeImp === 'below';
  const highImpShare = Boolean(tt && tt.impOrders >= 3 && tt.pctImpOrders >= 25);
  if (!tmeBelow && !highImpShare) return null;

  const pts = round1(lostPts(sc, 'tmeImp') + (highImpShare ? lostPts(sc, 'taskTime') * 0.35 : 0));
  const parts: string[] = [];

  if (tt && tt.impOrders > 0) {
    const topCauses = tt.topImpCauses.map((c) => `${c.causa} (${c.count}x)`).join(', ');
    parts.push(`${tt.impOrders}/${tt.totalOrders} OS improdutivas (${fmtBr(tt.pctImpOrders)}%${topCauses ? ` — principais: ${topCauses}` : ''})`);
  }
  if (tme && tmeBelow) {
    const worst = [...tme.flaggedOrders].sort((a, b) => b.tme_imp_min - a.tme_imp_min)[0];
    parts.push(`TMR Improd. médio em ${round2(tme.tmeImpValue)} min vs meta ≤20 min${worst ? ` (pico OS ${worst.nr_ordem} com ${round2(worst.tme_imp_min)} min)` : ''}`);
    if (tme.summary.countSemDeslocamento > 0) {
      parts.push(`${tme.summary.countSemDeslocamento} OS IMP sem "A Caminho" inflando o tempo`);
    }
  }

  const owner: ActionPlanOwner = highImpShare && !tmeBelow ? 'Despacho (COI)' : 'Supervisor / Equipe';
  const impactKpis = [...(tmeBelow ? ['TME IMP'] : []), ...(highImpShare ? ['TaskTime'] : [])];

  return {
    title: tmeBelow
      ? `Tempo Elevado em Ordens Improdutivas (TMR Improd. ${sc?.kpis.tmeImp ?? '—'} min)`
      : `Alto Volume de Ordens Improdutivas (${fmtBr(tt?.pctImpOrders ?? 0)}% IMP)`,
    owner,
    severity: pts >= 8 ? 'critico' : 'alto',
    recurrence: tt ? `${tt.impOrders} OS IMP` : undefined,
    pointsLost: pts,
    impactKpis: impactKpis.length > 0 ? impactKpis : ['TME IMP'],
    diagnosis: `${parts.join('; ')}. Ordens IMP não somam no TaskTime e consomem disponibilidade da equipe.`,
    action: `Liberar OS improdutivas imediatamente após constatação no local (meta ≤20 min, sempre com "A Caminho" registrado) e acionar triagem/contato prévio do COI nas causas recorrentes (${tt?.topImpCauses[0]?.causa ?? 'impedimentos de acesso'}).`,
    weightScore: pts * 12 + (tme?.tmeImpValue ?? 0),
    bottleneckLabel: 'Ordens Improdutivas (IMP)',
  };
}

export function buildExecutionAndStatusCandidate(ctx: TeamPlanContext): CandidatePlanItem | null {
  const { scorecard: sc, osDia, efic, eficAny, tmrSec } = ctx;
  const eficBelow = sc?.kpiStatus.eficiencia === 'below';
  const tmrSecBelow = sc?.kpiStatus.tmrSecundario === 'below';

  const trExcedeMap = new Map<string, { nr_ordem?: string; tr_ordem_min?: number; tempo_padrao_min?: number; tl_ordem_min?: number }>();
  for (const o of osDia?.flaggedOrders ?? []) {
    if (o.flags.includes('tr_excede_hd')) trExcedeMap.set(o.nr_ordem, o);
  }
  for (const o of efic?.flaggedOrders ?? []) {
    if (o.flags.includes('tr_excede_hd')) trExcedeMap.set(o.nr_ordem, o);
  }
  const trExcede = [...trExcedeMap.values()];
  const trBaixo = eficAny?.flaggedOrders.filter((o) => o.flags.includes('tr_muito_baixo')) ?? [];
  const tlCurto = efic?.flaggedOrders.filter((o) => o.flags.includes('deslocamento_curto')) ?? [];

  if (!eficBelow && !tmrSecBelow && trExcede.length === 0 && trBaixo.length === 0 && tlCurto.length === 0) return null;

  const pts = round1(lostPts(sc, 'eficiencia') + lostPts(sc, 'tmrSecundario'));
  const parts: string[] = [];
  if (tmrSecBelow && sc?.kpis.tmrSecundario != null) {
    const profileLabel = tmrSec?.profile === 'complexidade'
      ? 'Carteira Complexa (OS executadas dentro do Tempo Padrão)'
      : tmrSec?.profile === 'outlier'
        ? 'Picos Isolados'
        : 'Execução Lenta Contínua';
    const profileTag = tmrSec
      ? ` — perfil ${profileLabel} (mediana diária ${fmtBr(tmrSec.medianMin)} min; ${tmrSec.daysAboveMeta}/${tmrSec.workedDays} dias com TMR >50m${tmrSec.ordersAboveTempoPadrao > 0 ? `; ${tmrSec.ordersAboveTempoPadrao} OS acima do T. Padrão` : ''})`
      : '';
    const topCause = tmrSec?.topCauses[0]
      ? `; principal causa: ${tmrSec.topCauses[0].causa} (${tmrSec.topCauses[0].count} OS, méd. ${fmtBr(tmrSec.topCauses[0].avgTrMin)} min)`
      : '';
    const worstSec = tmrSec?.flaggedOrders[0]
      ? `; destaque OS ${tmrSec.flaggedOrders[0].nr_ordem} (${fmtBr(tmrSec.flaggedOrders[0].tr_sec_min)} min)`
      : '';
    parts.push(`TMR Secundário em ${fmtBr(sc.kpis.tmrSecundario)} min (meta diária ≤50 min${profileTag}${topCause}${worstSec})`);
  }
  if (eficBelow && sc?.kpis.eficiencia != null) {
    parts.push(`Eficiência em ${fmtBr(sc.kpis.eficiencia)}% (meta ≥100%)`);
  }
  if (trExcede.length > 0) {
    const worst = [...trExcede].sort((a, b) => (b.tr_ordem_min ?? 0) - (a.tr_ordem_min ?? 0))[0];
    parts.push(
      `${trExcede.length} OS com atendimento acima de 20% da jornada (crítica OS ${worst.nr_ordem ?? '—'}: ${round2(worst.tr_ordem_min ?? 0)} min)`,
    );
  }
  if (trBaixo.length > 0 || tlCurto.length > 0) {
    parts.push(`${trBaixo.length + tlCurto.length} OS com compressão artificial de TR/TL (apontamento tardio de "A Caminho"/"No Local")`);
  }

  const impactKpis: string[] = [];
  if (tmrSecBelow) impactKpis.push('TMR Secundário');
  if (eficBelow || trExcede.length > 0 || trBaixo.length > 0 || tlCurto.length > 0) impactKpis.push('Eficiência');
  if (trExcede.length > 0 && sc?.kpiStatus.osDia === 'below') impactKpis.push('OS Dia');

  const profileSuffix = tmrSec
    ? ` · ${tmrSec.profile === 'complexidade' ? 'Carteira Complexa' : tmrSec.profile === 'outlier' ? 'Picos Isolados' : 'Execução Lenta'}`
    : '';
  const gapTier = tmrSecBelow && sc?.kpis.tmrSecundario != null
    ? classifyGapTier(sc.kpis.tmrSecundario, 50, 'lower-is-better')
    : 'direcionado';
  const title = tmrSecBelow && eficBelow
    ? `Gestão de Atendimento em Campo (TMR Sec. ${fmtBr(sc?.kpis.tmrSecundario ?? 0)} min · Efic. ${fmtBr(sc?.kpis.eficiencia ?? 0)}%)`
    : tmrSecBelow
      ? `${tmrSec?.profile === 'complexidade' ? 'TMR Secundário Impactado por Complexidade' : gapTier === 'ajuste_fino' ? 'Ajuste Fino no TMR Secundário' : 'TMR Secundário Acima da Meta'} (${fmtBr(sc?.kpis.tmrSecundario ?? 0)} vs ≤50 min${profileSuffix})`
      : eficBelow
        ? `Eficiência Operacional Abaixo da Meta (${fmtBr(sc?.kpis.eficiencia ?? 0)}% vs 100%)`
        : 'Distorção de Apontamento de Status (TR/TL)';

  const gapMin = sc?.kpis.tmrSecundario != null ? round1(Math.max(0.1, sc.kpis.tmrSecundario - 50)) : 0;
  const tmrActionLead = tmrSec?.profile === 'complexidade'
    ? `Média diária elevada por OS BT complexas executadas dentro do Tempo Padrão (${tmrSec.daysAboveMeta}/${tmrSec.workedDays} dias >50m, 0 OS acima do T. Padrão): não cobrar redução artificial de execução segura — balancear a carteira diária de despacho com serviços BT mais rápidos e validar liberações no E-order`
    : gapTier === 'ajuste_fino'
      ? `Ajuste fino de processo (falta apenas ${fmtBr(gapMin)} min/OS): eliminar demoras pós-reparo na liberação do E-order e revisar preparação de material na viatura, mantendo 100% da execução segura`
      : tmrSec?.profile === 'outlier'
        ? `Auditar os dias acima de 50 min e as OS acima do Tempo Padrão (em especial OS ${tmrSec.flaggedOrders[0]?.nr_ordem ?? 'críticas'}${tmrSec.summary.countIntervaloNoReparo > 0 ? ' e intervalos abertos durante atendimento' : ''}) para identificar gargalos de logística, material ou apoio (sem apressar a execução segura)`
        : `Atacar gargalos de logística, preparação de material, apoio em campo e liberação imediata no E-order nas causas recorrentes (${tmrSec?.topCauses[0]?.causa ?? 'serviços BT'}) para reduzir ${fmtBr(gapMin)} min/OS preservando integralmente a segurança`;

  return {
    title,
    owner: tmrSec?.profile === 'complexidade' && !eficBelow ? 'Despacho (COI)' : 'Supervisor / Equipe',
    severity: (tmrSec?.profile === 'complexidade' || gapTier === 'ajuste_fino') && pts < 8 ? 'moderado' : pts >= 10 ? 'critico' : pts >= 5 ? 'alto' : 'moderado',
    recurrence: tmrSec ? `${tmrSec.daysAboveMeta}/${tmrSec.workedDays} dias >50m` : trExcede.length + trBaixo.length + tlCurto.length > 0 ? `${trExcede.length + trBaixo.length + tlCurto.length} OS flagadas` : `${ctx.workedDays} dia(s)`,
    pointsLost: pts,
    impactKpis,
    diagnosis: `${parts.join('; ')}.`,
    action: `${tmrSecBelow ? tmrActionLead : 'Auditar gargalos de material/apoio nas OS mais longas'} e garantir marcação em tempo real de "A Caminho" → "No Local" → "Liberada" assim que concluir o serviço com segurança${pts > 0 ? ` (+${fmtBr(pts)} pts no Score)` : ''}.`,
    weightScore: pts * 12 + trExcede.length * 6,
    bottleneckLabel: tmrSecBelow ? 'Logística & Liberação (TMR Secundário)' : 'Eficiência & Apontamento de Status',
  };
}

export function buildM300ConfigCandidate(ctx: TeamPlanContext): CandidatePlanItem | null {
  const { scorecard: sc, osDia, util, efic, deviations } = ctx;
  const countTpVazio = Math.max(
    efic?.flaggedOrders.filter((o) => o.flags.includes('tempo_padrao_vazio')).length ?? 0,
    efic?.summary.countTempoPadraoVazio ?? 0,
  );
  const calErradoCount = ((osDia ?? util)?.flaggedOrders ?? []).filter((o) => o.flags.includes('calendario_errado')).length;
  const hasCalDev = deviations.some((d) => d.toLowerCase().includes('calendario errado'));

  if (countTpVazio === 0 && calErradoCount === 0 && !hasCalDev) return null;

  const pts = round1(countTpVazio > 0 ? lostPts(sc, 'eficiencia') * 0.5 : 0);
  const parts: string[] = [];
  if (countTpVazio > 0) {
    parts.push(`${countTpVazio} OS executadas sem Tempo Padrão cadastrado no M300 (computam eficiência zero)`);
  }
  if (calErradoCount > 0 || hasCalDev) {
    parts.push(`divergência entre Início Calendário parametrizado e horário real de operação (${Math.max(1, calErradoCount)} ocorrência(s))`);
  }

  return {
    title: 'Ajuste de Cadastro e Parametrização M300',
    owner: 'Engenharia / Backoffice',
    severity: countTpVazio >= 3 ? 'alto' : 'moderado',
    recurrence: `${countTpVazio + Math.max(calErradoCount, hasCalDev ? 1 : 0)} reg.`,
    pointsLost: pts,
    impactKpis: [...(countTpVazio > 0 ? ['Eficiência'] : []), ...(calErradoCount > 0 || hasCalDev ? ['Utilização', '1º Login'] : [])],
    diagnosis: `${parts.join('; ')}.`,
    action: `Solicitar à Engenharia/Backoffice o cadastro do Tempo Padrão das classes/causas pendentes e a atualização da grade de turno da equipe no M300 para eliminar penalização indevida.`,
    weightScore: pts * 10 + countTpVazio * 5 + 4,
    bottleneckLabel: 'Cadastro & Parametrização M300',
  };
}
