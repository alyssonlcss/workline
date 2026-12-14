// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { Page } from 'puppeteer';

import type { SpotfireFilter } from '../../domain/entities/spotfire-filter.js';

export interface FilterDiffResult {
  /** True quando todos os filtros visíveis já estão exatamente no estado desejado. */
  isIdentical: boolean;
  /** True quando algum filtro não-alvo está restrito (não-(All)) e precisa de reset global. */
  needsFullReset: boolean;
  /** Lista mínima de filtros alvo que realmente precisam ser aplicados. */
  changedFilters: SpotfireFilter[];
}

function normalizeFilterTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toLowerCase();
}

function isAllSelection(values: string[]): boolean {
  const cleaned = values.map((v) => v.trim()).filter(Boolean);
  return cleaned.length === 0 || (cleaned.length === 1 && (cleaned[0] === '(All)' || cleaned[0].toLowerCase() === 'all'));
}

function areSelectionListsEqual(currentValues: string[], targetValues: string[]): boolean {
  const currentAll = isAllSelection(currentValues);
  const targetAll = isAllSelection(targetValues);

  if (currentAll && targetAll) return true;
  if (currentAll !== targetAll) return false;

  const a = [...currentValues].map((v) => v.trim()).sort();
  const b = [...targetValues].map((v) => v.trim()).sort();
  if (a.length !== b.length) return false;

  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Compara o estado atual dos filtros visíveis com os filtros desejados e calcula
 * o menor conjunto de alterações necessário (aplicação diferencial).
 */
export function computeFilterDiff(
  currentFilters: SpotfireFilter[],
  targetFilters: SpotfireFilter[],
): FilterDiffResult {
  if (targetFilters.length === 0) {
    return { isIdentical: false, needsFullReset: false, changedFilters: [] };
  }

  let needsFullReset = false;
  const changedFilters: SpotfireFilter[] = [];

  // Verifica se existe algum filtro NÃO-alvo que ficou restrito de uma extração anterior
  for (const current of currentFilters) {
    const isTargeted = targetFilters.some(
      (target) => normalizeFilterTitle(target.title) === normalizeFilterTitle(current.title),
    );
    if (!isTargeted && !isAllSelection(current.selectedValues)) {
      needsFullReset = true;
      break;
    }
  }

  for (const target of targetFilters) {
    const current = currentFilters.find(
      (f) => normalizeFilterTitle(f.title) === normalizeFilterTitle(target.title),
    );
    if (!current) {
      needsFullReset = true;
      changedFilters.push(target);
      continue;
    }

    if (!areSelectionListsEqual(current.selectedValues, target.selectedValues)) {
      changedFilters.push(target);
    }
  }

  const isIdentical = !needsFullReset && changedFilters.length === 0;
  return { isIdentical, needsFullReset, changedFilters };
}

/**
 * Substitui o sleep fixo de 5s por espera inteligente:
 * aguarda até que o Spotfire permaneça sem `.sf-busy` e sem animações de progresso
 * por uma janela contínua de `stableWindowMs` (padrão 450ms).
 */
export async function waitForSpotfireStable(
  page: Page,
  timeoutMs: number = 30000,
  stableWindowMs: number = 450,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let idleSince: number | null = null;

  while (Date.now() < deadline) {
    const isIdle = await page.evaluate(() => {
      const busy = document.querySelector('.sf-busy, [sf-busy="true"]');
      if (busy) return false;
      const progress = Array.from(document.querySelectorAll<HTMLElement>('.sf-element-progress-animation'))
        .some((el) => {
          const st = window.getComputedStyle(el);
          return st.display !== 'none' && st.visibility !== 'hidden';
        });
      return !progress;
    }).catch(() => true);

    if (isIdle) {
      if (idleSince === null) {
        idleSince = Date.now();
      } else if (Date.now() - idleSince >= stableWindowMs) {
        return;
      }
    } else {
      idleSince = null;
    }

    await new Promise((r) => setTimeout(r, 120));
  }
}
