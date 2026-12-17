// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { CsvRow } from '../csv-utils.js';
import { createAccessor, parseNumber } from '../csv-utils.js';

function collectImprodutivaOrders(deslocRows: CsvRow[]): Set<string> {
  const impOrders = new Set<string>();
  if (deslocRows.length === 0) return impOrders;

  const acc = createAccessor(deslocRows[0]);
  const nrOrdemCol = acc.resolve(['Nr. Ordem', 'NR_ORDEM', 'Ordem', 'Nº Ordem', 'Nr Ordem']);
  const statusCol = acc.resolve(['status', 'Status', 'Status Produtividade']);
  const trImpCol = acc.resolve(['TR Ordem Imp SS', 'TR Ordem Imp SS equipe']);
  if (!nrOrdemCol) return impOrders;

  for (const row of deslocRows) {
    const nr = String(row[nrOrdemCol] ?? '').trim();
    if (!nr) continue;
    const status = statusCol ? String(row[statusCol] ?? '').trim().toLowerCase() : '';
    const trImp = trImpCol ? parseNumber(String(row[trImpCol] ?? '')) : null;
    if (status === 'improdutivo' || (trImp !== null && Number.isFinite(trImp) && trImp > 0)) {
      impOrders.add(nr);
    }
  }
  return impOrders;
}

/**
 * Marca `is_improdutiva = true` em todas as ordens flagadas que são improdutivas
 * no CSV de Deslocamentos, garantindo a exibição da badge warning "IMP" na Web e no PDF.
 */
export function tagImprodutivaOrders(deslocRows: CsvRow[], analysisLists: Array<Array<any>>): void {
  const impOrders = collectImprodutivaOrders(deslocRows);
  if (impOrders.size === 0) return;

  for (const analyses of analysisLists) {
    for (const analysis of analyses) {
      const buckets = [
        analysis?.flaggedOrders,
        analysis?.extraFlaggedOrders,
        analysis?.flaggedDays,
        analysis?.extraFlaggedDays,
        analysis?.flaggedEvents,
        analysis?.extraFlaggedEvents,
      ];
      for (const list of buckets) {
        if (!Array.isArray(list)) continue;
        for (const ev of list) {
          const nr = ev?.nr_ordem != null ? String(ev.nr_ordem).trim() : '';
          if (nr && impOrders.has(nr)) {
            ev.is_improdutiva = true;
          }
        }
      }
    }
  }
}
