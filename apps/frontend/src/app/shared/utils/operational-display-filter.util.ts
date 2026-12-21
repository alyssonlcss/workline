// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { OperationalDisplayOptions, OperationalOsExpansionMode } from '../../features/dashboard/components/operational-display-options-dropdown.component';
import { getEvidenceColor, parseDt } from './timeline-segment.utils';

function getOrderStartTs(ev: any): number {
  return parseDt(ev?.a_caminho || ev?.despachada || ev?.no_local || ev?.liberada || '') || Number.MAX_SAFE_INTEGER;
}

function getOrderEndTs(ev: any): number {
  return parseDt(ev?.liberada || ev?.no_local || ev?.a_caminho || ev?.despachada || '') || 0;
}

/**
 * Garante que, se houver intervalo de refeição imediatamente antes ou depois da OS selecionada
 * (1ª ou última do dia), os timestamps do intervalo estejam presentes no evento para aparecerem na timeline.
 */
function ensureAdjacentInterval<T extends Record<string, any>>(target: T, dayOrders: T[], mode: 'first_only' | 'last_only'): T {
  const intervalSource = target['inicio_intervalo'] || target['fim_intervalo']
    ? target
    : dayOrders.find((o) => o?.['inicio_intervalo'] || o?.['fim_intervalo']);
  if (!intervalSource) return target;

  const iniStr = intervalSource['inicio_intervalo'];
  const fimStr = intervalSource['fim_intervalo'];
  const iniTs = iniStr ? parseDt(iniStr) : 0;
  const fimTs = fimStr ? parseDt(fimStr) : 0;
  if (!iniTs && !fimTs) return target;

  const startTs = getOrderStartTs(target);
  const endTs = getOrderEndTs(target);
  const ADJACENT_MS = 90 * 60 * 1000; // até 90 min antes ou depois da OS

  const isBefore = (fimTs > 0 && startTs < Number.MAX_SAFE_INTEGER && fimTs <= startTs && (startTs - fimTs) <= ADJACENT_MS)
    || (iniTs > 0 && fimTs === 0 && iniTs <= startTs && (startTs - iniTs) <= ADJACENT_MS);
  const isAfter = (iniTs > 0 && endTs > 0 && iniTs >= endTs - 5 * 60000 && (iniTs - endTs) <= ADJACENT_MS);
  const overlaps = iniTs > 0 && fimTs > 0 && startTs < Number.MAX_SAFE_INTEGER && endTs > 0 && iniTs < endTs && fimTs > startTs;

  if (isBefore || isAfter || overlaps) {
    return {
      ...target,
      inicio_intervalo: iniStr,
      fim_intervalo: fimStr,
      _keepAdjacentInterval: true,
      _adjacentMode: mode,
    };
  }
  return target;
}

/**
 * Aplica o modo de exibição de OS para um dia (fonte única para Web e PDF).
 */
export function filterDayOrdersByMode<T extends Record<string, any>>(
  allItems: T[],
  mode: OperationalOsExpansionMode,
): { visibleItems: T[]; hiddenItems: T[] } {
  if (allItems.length === 0) return { visibleItems: [], hiddenItems: [] };

  if (mode === 'all') {
    return { visibleItems: allItems, hiddenItems: [] };
  }

  if (mode === 'red_flags') {
    const nonGreen = allItems.filter((ev) => getEvidenceColor(ev) !== 'green');
    const green = allItems.filter((ev) => getEvidenceColor(ev) === 'green');
    return { visibleItems: nonGreen, hiddenItems: green };
  }

  if (mode === 'first_only') {
    const flaggedFirst = allItems.find((o) => o['is_primeira_os_jornada']);
    const chosen = flaggedFirst ?? [...allItems].sort((a, b) => {
      if (a['seq_index'] != null && b['seq_index'] != null && a['seq_index'] !== b['seq_index']) {
        return Number(a['seq_index']) - Number(b['seq_index']);
      }
      return getOrderStartTs(a) - getOrderStartTs(b);
    })[0];
    return { visibleItems: [ensureAdjacentInterval(chosen, allItems, 'first_only')], hiddenItems: [] };
  }

  if (mode === 'last_only') {
    const chosen = [...allItems].sort((a, b) => {
      if (a['seq_index'] != null && b['seq_index'] != null && a['seq_index'] !== b['seq_index']) {
        return Number(b['seq_index']) - Number(a['seq_index']);
      }
      return getOrderEndTs(b) - getOrderEndTs(a);
    })[0];
    return { visibleItems: [ensureAdjacentInterval(chosen, allItems, 'last_only')], hiddenItems: [] };
  }

  // 'default': Top 3 com alertas
  const nonGreen = allItems.filter((ev) => getEvidenceColor(ev) !== 'green');
  const green = allItems.filter((ev) => getEvidenceColor(ev) === 'green');
  return {
    visibleItems: nonGreen.slice(0, 3),
    hiddenItems: [...nonGreen.slice(3), ...green],
  };
}

export function isOperationalKpiVisible(kpiName: string, opts?: OperationalDisplayOptions): boolean {
  if (!opts || !opts.hiddenKpis?.length) return true;
  return !opts.hiddenKpis.includes(kpiName);
}
