// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { OperationalOsExpansionMode } from '../../features/dashboard/components/operational-display-options-dropdown.component';
import { filterDayOrdersByMode } from './operational-display-filter.util';
import { getEvidenceColor } from './timeline-segment.utils';

export interface KpiDateGroup<T extends { date_ref?: string } = any> {
  dateRef: string;
  items: T[];
  extraItems: T[];
  visibleItems: T[];
  hiddenItems: T[];
  /** True quando o dia possui ao menos uma OS com red flag ou desvio (cor !== 'green'). */
  hasRedFlags: boolean;
}

/** Converte 'DD/MM/YYYY' (ou 'DD/MM/YY') em inteiro YYYYMMDD para ordenação cronológica. */
export function parseDateRefSortable(dateRef: string): number {
  const parts = (dateRef ?? '').trim().split('/');
  if (parts.length < 3) return 0;
  const day = Number(parts[0]) || 0;
  const month = Number(parts[1]) || 0;
  let year = Number(parts[2]) || 0;
  if (year > 0 && year < 100) year += 2000;
  return year * 10000 + month * 100 + day;
}

/**
 * Ordena chaves de data colocando primeiro os dias com red flags/desvios (em ordem cronológica)
 * e, abaixo, os dias sem red flags/sem desvios (em ordem cronológica).
 */
export function sortDateRefsFlaggedFirst(groupsByDate: Record<string, any[]>): string[] {
  return Object.keys(groupsByDate).sort((a, b) => {
    const aHasFlags = (groupsByDate[a] ?? []).some((ev) => getEvidenceColor(ev) !== 'green');
    const bHasFlags = (groupsByDate[b] ?? []).some((ev) => getEvidenceColor(ev) !== 'green');
    if (aHasFlags !== bHasFlags) return aHasFlags ? -1 : 1;
    return parseDateRefSortable(a) - parseDateRefSortable(b);
  });
}

/**
 * Agrupa evidências por data de referência, aplica o modo de exibição e ordena:
 * 1) Dias com red flags / desvios (cronológico)
 * 2) Dias sem red flags / sem desvios (cronológico)
 */
export function buildKpiDateGroups<T extends { date_ref?: string }>(
  top: T[],
  extra: T[] | undefined,
  osMode: OperationalOsExpansionMode,
  getOciosoTotal: (ev: T) => number | null,
): KpiDateGroup<T>[] {
  const topMap = new Map<string, T[]>();
  const extraMap = new Map<string, T[]>();
  const allDates = new Set<string>();

  for (const item of top ?? []) {
    const key = (item.date_ref ?? '').trim() || '—';
    if (!topMap.has(key)) topMap.set(key, []);
    topMap.get(key)!.push(item);
    allDates.add(key);
  }

  for (const item of extra ?? []) {
    const key = (item.date_ref ?? '').trim() || '—';
    if (!extraMap.has(key)) extraMap.set(key, []);
    extraMap.get(key)!.push(item);
    allDates.add(key);
  }

  const sortByOcioso = (arr: T[]): T[] =>
    [...arr].sort((a, b) => (getOciosoTotal(b) ?? 0) - (getOciosoTotal(a) ?? 0));

  const result: KpiDateGroup<T>[] = Array.from(allDates).map((dateRef) => {
    const items = sortByOcioso(topMap.get(dateRef) ?? []);
    const extraItems = sortByOcioso(extraMap.get(dateRef) ?? []);
    const allItems = sortByOcioso([...items, ...extraItems]);
    const hasRedFlags = allItems.some((ev) => getEvidenceColor(ev) !== 'green');
    const { visibleItems, hiddenItems } = filterDayOrdersByMode(allItems, osMode);

    return {
      dateRef,
      items,
      extraItems,
      visibleItems,
      hiddenItems,
      hasRedFlags,
    };
  });

  return result.sort((a, b) => {
    if (a.hasRedFlags !== b.hasRedFlags) return a.hasRedFlags ? -1 : 1;
    return parseDateRefSortable(a.dateRef) - parseDateRefSortable(b.dateRef);
  });
}

/** Separa os grupos de datas em dias com red flags/desvios e dias sem desvios. */
export function splitKpiDateGroups<T extends { date_ref?: string }>(
  groups: KpiDateGroup<T>[],
): { flaggedGroups: KpiDateGroup<T>[]; cleanGroups: KpiDateGroup<T>[] } {
  const flaggedGroups: KpiDateGroup<T>[] = [];
  const cleanGroups: KpiDateGroup<T>[] = [];
  for (const grp of groups ?? []) {
    if (grp.hasRedFlags) flaggedGroups.push(grp);
    else cleanGroups.push(grp);
  }
  return { flaggedGroups, cleanGroups };
}

/** Retorna um bloco de cabeçalho visual em PDF para separar dias sem red flags/sem desvios. */
export function buildPdfCleanDaysBanner(cleanDayCount: number): any {
  return {
    text: `Dias sem red flags / sem desvios (${cleanDayCount})`,
    fontSize: 7.5,
    bold: true,
    color: '#1e40af',
    fillColor: '#eff6ff',
    margin: [0, 6, 0, 2],
    padding: [4, 2, 4, 2],
  };
}

export interface PdfDateGroupState {
  lastDateRef: string;
  cleanBannerShown: boolean;
  cleanDayCount: number;
  countsByDate: Map<string, number>;
}

export function createPdfDateGroupState(pdfOrders: any[]): PdfDateGroupState {
  const cleanDates = new Set<string>();
  const countsByDate = new Map<string, number>();
  for (const ev of pdfOrders ?? []) {
    const ref = ev?.date_ref || 'Sem data';
    countsByDate.set(ref, (countsByDate.get(ref) ?? 0) + 1);
    if (ev?._isCleanDay) cleanDates.add(ref);
  }
  return { lastDateRef: '', cleanBannerShown: false, cleanDayCount: cleanDates.size, countsByDate };
}

/** Insere cabeçalho de dia (e o banner de dias sem desvios quando aplicável) no array de itens do PDF. */
export function appendPdfDateHeaderIfChanged(teamItems: any[], ev: any, state: PdfDateGroupState, darkColor: string): string {
  const curDateRef = ev?.date_ref || 'Sem data';
  if (curDateRef !== state.lastDateRef) {
    if (ev?._isCleanDay && !state.cleanBannerShown) {
      teamItems.push(buildPdfCleanDaysBanner(state.cleanDayCount));
      state.cleanBannerShown = true;
    }
    const cnt = state.countsByDate.get(curDateRef) ?? 1;
    const isClean = Boolean(ev?._isCleanDay);
    teamItems.push({
      table: {
        widths: ['*'],
        body: [[{
          text: [
            { text: curDateRef, fontSize: 8.5, bold: true, color: isClean ? '#1e3a8a' : darkColor },
            { text: `   ·   ${cnt} ${cnt === 1 ? 'OS' : 'OSs'}`, fontSize: 7.2, bold: true, color: isClean ? '#1d4ed8' : '#475569' },
          ],
          fillColor: isClean ? '#eff6ff' : '#f1f5f9',
          margin: [6, 3, 6, 3],
        }]],
      },
      layout: {
        hLineWidth: () => 0,
        vLineWidth: (i: number) => (i === 0 ? 2.5 : 0),
        vLineColor: () => (isClean ? '#2563eb' : '#0f172a'),
        paddingLeft: () => 0,
        paddingRight: () => 0,
        paddingTop: () => 0,
        paddingBottom: () => 0,
      },
      margin: [0, 6, 0, 3],
    });
    state.lastDateRef = curDateRef;
  }
  return curDateRef;
}
