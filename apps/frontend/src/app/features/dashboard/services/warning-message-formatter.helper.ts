// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { ExcessiveImpWarning, TeamRecurrentWarning } from '../../../core/api/scanner-api.service';

const L3 = '   ';

function fmtBr(n: number, dec = 1): string {
  return n.toFixed(dec).replace('.', ',');
}

export type LastOrderDistanceFn = (team: string, nrOrdem: string) => { km: number; estMin: number } | null;

/** Bolinha de status padronizada conforme a meta oficial do Score (85 pts; Azul = Na Meta). */
export function getScoreStatusEmoji(score: number, targetScore = 85): string {
  if (score >= targetScore) return '🔵';
  if (score >= targetScore - 5) return '🟡';
  if (score >= 65) return '🟠';
  return '🔴';
}

function summarizeLastOrdersDistance(rw: TeamRecurrentWarning, getDist?: LastOrderDistanceFn): string | null {
  if (!getDist || !rw.highRetornoLastOrders?.length) return null;
  const samples = rw.highRetornoLastOrders
    .map((nr) => getDist(rw.team, nr))
    .filter((x): x is { km: number; estMin: number } => x !== null && Number.isFinite(x.km));
  if (samples.length === 0) return null;

  const avgKm = Math.round(samples.reduce((s, x) => s + x.km, 0) / samples.length);
  const avgEstMin = Math.round(samples.reduce((s, x) => s + x.estMin, 0) / samples.length);
  const farCount = samples.filter((x) => x.km >= 25).length;

  if (avgKm >= 25 || farCount >= Math.ceil(samples.length / 2)) {
    return `últimas OS distantes da base (méd. ~${avgKm} km / ~${avgEstMin}m de volta em ${farCount}/${samples.length} dias)`;
  }
  if (avgKm <= 12) {
    return `últimas OS próximas da base (méd. ~${avgKm} km / ~${avgEstMin}m de trajeto em ${samples.length}d) — descarta distância longa, indica retenção ou Log Off tardio`;
  }
  return `distância moderada na última OS (méd. ~${avgKm} km / ~${avgEstMin}m de volta em ${samples.length}d)`;
}

export function formatRecurrentDesvioLines(rw: TeamRecurrentWarning, getDist?: LastOrderDistanceFn): { problemStr: string; rankWeight: number } {
  const sorted = [...(rw.desvios ?? [])].sort(
    (a, b) => ((b.pointsLost ?? 0) - (a.pointsLost ?? 0)) || (a.priority - b.priority),
  );
  const top3 = sorted.slice(0, 3);

  const lines: string[] = [];
  if (rw.score != null) {
    const target = rw.targetScore ?? 85;
    const sevEmoji = getScoreStatusEmoji(rw.score, target);
    const trendTxt = rw.trendLabel ? ` | ${rw.trendLabel}` : '';
    const lostTxt = rw.pointsLostTotal && rw.pointsLostTotal > 0 ? ` (-${fmtBr(rw.pointsLostTotal)} pts)` : '';
    lines.push(`${L3}${sevEmoji} Score: *${fmtBr(rw.score)} / ${target} pts*${lostTxt}${trendTxt}`);
  }

  for (const d of top3) {
    let emoji = '⚠️';
    if (d.name === 'TaskTime') emoji = '⚡';
    else if (d.name === 'TMR Secundário') emoji = '🔧';
    else if (d.name === 'Partida') emoji = '🏁';
    else if (d.name === 'Desl. Intervalo') emoji = '⏸️';
    else if (d.name === 'Retorno a Base') emoji = '🏠';
    else if (d.name === 'TME IMP') emoji = '⏱️';
    else if (d.name === '1º Login') emoji = '📱';
    else if (d.name === '1º Desloc.') emoji = '🚐';
    else if (d.name === 'Calendário Errado') emoji = '📅';

    const ownerTag = d.owner && d.owner !== 'Supervisor' ? ` [${d.owner}]` : '';
    const ptsTag = d.pointsLost && d.pointsLost > 0 ? ` (-${fmtBr(d.pointsLost)} pts)` : '';

    if (d.detailTag) {
      lines.push(`${L3}${emoji} *${d.name}:* ${d.detailTag}${ptsTag}${ownerTag}`);
      if (d.probableCause) lines.push(`${L3}   ↳ _Motivo provável:_ ${d.probableCause}`);
      continue;
    }

    const showOS = ['Partida', 'Desl. Intervalo', '2º Desp.', 'TME IMP'].includes(d.name);
    let timesStr = showOS
      ? `${d.count}x em ${rw.totalOrders} OS (${rw.diasTrab} dias)`
      : (d.name === 'Retorno a Base' && d.limitMin !== undefined)
        ? `${d.count}x em ${rw.diasTrab} dias acima de ${d.limitMin}min`
        : `${d.count}x em ${rw.diasTrab} dias`;
    if (['Partida', 'Desl. Intervalo'].includes(d.name)) timesStr += ' (Tempo Elevado)';

    const aboveAvg = d.globalAvg > 0 ? d.avgMin - d.globalAvg : 0;
    const aboveAvgStr = aboveAvg > 0 ? ` (+${aboveAvg}m base)` : '';
    const avgPart = d.avgMin > 0 ? ` | ⏱️ Média: ${d.avgMin}m${aboveAvgStr}` : '';
    lines.push(`${L3}${emoji} *${d.name}:* ${timesStr}${avgPart}${ptsTag}${ownerTag}`);
    const distNote = d.name === 'Retorno a Base' ? summarizeLastOrdersDistance(rw, getDist) : null;
    const causeCombined = [d.probableCause, distNote].filter(Boolean).join(' + ');
    if (causeCombined) lines.push(`${L3}   ↳ _Motivo provável:_ ${causeCombined}`);
  }

  if (rw.weekdayPattern) {
    lines.push(`${L3}📅 _${rw.weekdayPattern}_`);
  }
  if (rw.directAction) {
    lines.push(`${L3}➡️ *Ação:* ${rw.directAction}`);
  }

  const ptsWeight = (rw.pointsLostTotal ?? 0) * 10;
  const countWeight = (rw.desvios ?? []).reduce((s, d) => s + d.count * Math.max(1, 10 - d.priority), 0);
  return { problemStr: lines.join('\n'), rankWeight: ptsWeight > 0 ? ptsWeight + countWeight * 0.1 : countWeight };
}

export function formatExcessiveImpTeamBlock(t: ExcessiveImpWarning): string {
  const pctFmt = (t.pctImp * 100).toFixed(1).replace('.', ',');
  let teamEmoji = '🟢';
  if (t.pctImp > 0.15) teamEmoji = '🔴';
  else if (t.pctImp > 0.10) teamEmoji = '🟠';
  else if (t.pctImp > 0.05) teamEmoji = '🟡';

  const deltaStr = t.deltaBasePp != null && t.deltaBasePp > 0 ? ` (+${fmtBr(t.deltaBasePp)} pp vs base)` : '';
  let out = `🚐 *${t.team}* | ${teamEmoji}\n`;
  out += `${L3}Total de OS: ${t.totalOrders} | Improdutivas: ${t.impOrders} (*${pctFmt}%*)${deltaStr}\n`;
  if (t.wastedMinPerDay != null && t.wastedMinPerDay > 0) {
    out += `${L3}⏱️ TME IMP: ${t.avgTmeImp} min | ⏳ Perda na jornada (TL+TR): *${t.wastedMinPerDay} min/dia* (${t.wastedTotalMin ?? 0}m total)\n`;
  } else {
    out += `${L3}⏱️ TME Geral IMP: ${t.avgTmeImp} min\n`;
  }
  if (t.originLabel) {
    out += `${L3}🎯 *Origem:* ${t.originLabel}\n`;
  }
  out += `${L3}*Principais Causas:*\n`;
  for (const cause of t.topCauses) {
    out += `      ↳ ${cause.causa}: ${cause.count}x (⏱️ TME: ${cause.avgTmeImp} min)\n`;
  }
  if (t.directAction) {
    out += `${L3}➡️ *Ação:* ${t.directAction}\n`;
  }
  out += `\n`;
  return out;
}

export function buildRecurrentWarningLegend(divider: string): string {
  return (
    `${divider}\n💡 *Legenda dos Indicadores e Desvios:*\n` +
    `  ⚡ *TaskTime:* % da jornada em reparo produtivo (meta ≥ 50%; exclui deslocamento e IMP)\n` +
    `  🔧 *TMR Secundário:* Média diária de reparo em ordens secundárias BT (meta ≤ 50 min/dia; avaliado junto ao Tempo Padrão)\n` +
    `  🏁 *Partida:* Saída para OS (A Caminho) / preparação com tempo elevado\n` +
    `  📱 *1º Login:* Atraso no 1º login do dia no E-order (meta ≤ 8 min)\n` +
    `  🚐 *1º Desloc.:* Atraso para sinalizar o 1º deslocamento (meta ≤ 25 min)\n` +
    `  ⏸️ *Desl. Intervalo:* Parada prolongada vinculada ao intervalo\n` +
    `  🔄 *Sem OS:* Ociosidade prolongada entre ordens\n` +
    `  🏠 *Retorno a Base:* Tempo elevado entre última OS e Log Off (meta ≤ 40 min)\n` +
    `  ⏱️ *TME IMP:* Tempo de reparo em ordens improdutivas acima da meta (≤ 20 min)\n` +
    `  📅 *Calendário Errado:* Divergência na grade de turno da equipe no M300 [Backoffice]\n` +
    `  📈/📉 *Tendência:* Comparativo da 2ª metade vs 1ª metade do período\n`
  );
}

export function buildExcessiveImpWarningLegend(divider: string): string {
  return (
    `${divider}\n💡 *Legenda:*\n` +
    `  ⏳ *Perda na jornada (TL+TR):* Soma do deslocamento + tempo no local gastos em OS improdutivas (derruba o TaskTime)\n` +
    `  ⏱️ *TME IMP:* Tempo médio de reparo em ordens improdutivas (meta ≤ 20 min)\n` +
    `  🧭 *Triagem COI:* Maioria das causas é de acesso/cadastro/contato prévio\n` +
    `  ⏱️ *Liberação em Campo:* Demora para liberar a OS no E-order após constatar improdutividade\n`
  );
}
