// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import type { CsvRow } from '../csv-utils.js';
import { createAccessor } from '../csv-utils.js';

const IMPRODUTIVA_CAUSAS_NORMALIZED = new Set<string>([
  'ATEND CANCELADO CR',
  'ATENDIMENTO CANCELADO CR',
  'CASA FECHADA',
  'DEFEITO EM IP COM CORRECAO',
  'DEFEITO EM IP SEM CORRECAO',
  'DEFEITO INTERNO CLIENTE',
  'DEFEITO INTERNO DO CLIENTE',
  'DIFICIL ACESSO',
  'ENDERECO NAO LOCALIZADO',
  'ESTAVA NORMAL',
  'GRANDE CLIENTE DEFEITO INTERNO',
  'INCIDENCIA SEM AFETACAO',
  'LUZ CORTADA',
  'NIVEL DE TENSAO NORMAL',
  'OSCILACAO',
  'OSCILACAO PROVOCADA POR TERCEIROS',
  'OUTRAS CAUSAS DE TERCEIROS',
  'REGISTRO INDEVIDO DA RECLAMACAO',
  'SUSPEITA DE FRAUDE',
  'UC FECHADA',
]);

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

/**
 * Normaliza removendo caracteres corrompidos de encoding (? / ) para tolerar
 * variações de charset em exportações CSV (ex.: "CORRE?AO" / "N?O").
 */
function stripCorruptedChars(value: string): string {
  return value
    .replace(/[\uFFFD?]/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

const IMPRODUTIVA_CAUSAS_LOOSE = new Set<string>(
  Array.from(IMPRODUTIVA_CAUSAS_NORMALIZED).map((c) => c.replace(/[AEIOUC]/g, (ch) => ch)),
);

export function isImprodutivaCausa(causa: string | null | undefined): boolean {
  if (!causa) return false;
  const norm = normalizeText(causa);
  if (!norm) return false;
  if (IMPRODUTIVA_CAUSAS_NORMALIZED.has(norm)) return true;

  // Fallback para variações com caractere corrompido (? ou ) no lugar de acento/cedilha
  if (causa.includes('?') || causa.includes('\uFFFD')) {
    const looseInput = stripCorruptedChars(causa);
    const pattern = new RegExp(
      `^${causa
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9?\uFFFD]+/g, ' ')
        .trim()
        .replace(/[?\uFFFD]+/g, '[A-Z]{0,2}')}$`,
    );
    for (const canonical of IMPRODUTIVA_CAUSAS_LOOSE) {
      if (canonical === looseInput || pattern.test(canonical)) return true;
    }
  }

  return false;
}

export function isRowImprodutiva(status: string | null | undefined, causa: string | null | undefined): boolean {
  const normStatus = normalizeText(status ?? '');
  if (normStatus) return normStatus === 'IMPRODUTIVO';
  return isImprodutivaCausa(causa);
}

function collectImprodutivaOrders(deslocRows: CsvRow[]): { impOrders: Set<string>; ordersWithStatus: Set<string> } {
  const impOrders = new Set<string>();
  const ordersWithStatus = new Set<string>();
  if (deslocRows.length === 0) return { impOrders, ordersWithStatus };

  const acc = createAccessor(deslocRows[0]);
  const nrOrdemCol = acc.resolve(['Nr. Ordem', 'NR_ORDEM', 'Ordem', 'Nº Ordem', 'Nr Ordem']);
  const statusCol = acc.resolve(['status', 'Status', 'Status Produtividade']);
  const causaCol = acc.resolve(['CAUSA', 'Causa']);
  if (!nrOrdemCol) return { impOrders, ordersWithStatus };

  for (const row of deslocRows) {
    const nr = String(row[nrOrdemCol] ?? '').trim();
    if (!nr) continue;

    const rawStatus = statusCol ? String(row[statusCol] ?? '').trim() : '';
    if (rawStatus) {
      ordersWithStatus.add(nr);
      if (normalizeText(rawStatus) === 'IMPRODUTIVO') {
        impOrders.add(nr);
      }
      continue;
    }

    // Fallback: quando a linha não possui coluna/valor de Status, avalia pela Causa
    const rawCausa = causaCol ? String(row[causaCol] ?? '').trim() : '';
    if (isImprodutivaCausa(rawCausa)) {
      impOrders.add(nr);
    }
  }
  return { impOrders, ordersWithStatus };
}

/**
 * Marca `is_improdutiva = true` em todas as ordens flagadas que são improdutivas:
 * 1) Prioritariamente quando `Status === 'Improdutivo'` no CSV;
 * 2) Como fallback (quando não houver Status), quando a Causa corresponder
 *    à lista oficial de causas improdutivas (com tolerância a acentos/pontuação/encoding).
 */
export function tagImprodutivaOrders(deslocRows: CsvRow[], analysisLists: Array<Array<any>>): void {
  const { impOrders, ordersWithStatus } = collectImprodutivaOrders(deslocRows);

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
          } else if ((!nr || !ordersWithStatus.has(nr)) && isImprodutivaCausa(ev?.causa)) {
            ev.is_improdutiva = true;
          }
        }
      }
    }
  }
}
