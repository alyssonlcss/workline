// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

/**
 * Monta o link de consulta da incidência (ou DT) a partir do template vindo do .env do backend.
 * Aceita códigos numéricos e DTs (ex.: DT00012345); retorna null para outros formatos ou sem template.
 */
export function buildIncidenceDetailUrl(
  template: string | undefined | null,
  nrOrdem: string | number | undefined | null,
): string | null {
  const tpl = (template ?? '').trim();
  const os = String(nrOrdem ?? '').trim();
  if (!tpl || !os || !/^(?:DT)?\d+$/i.test(os)) return null;
  if (tpl.includes('{OS}')) {
    return tpl.replace(/\{OS\}/g, encodeURIComponent(os));
  }
  return `${tpl}${encodeURIComponent(os)}`;
}

/**
 * Cria um text-run de pdfMake para o label de OS, adicionando hyperlink clicável quando disponível.
 */
export function buildPdfOsRun(
  prefix: string,
  nrOrdem: string | number | undefined | null,
  template: string | undefined | null,
  style: { bold?: boolean; fontSize: number; color: string },
): any {
  const osStr = String(nrOrdem ?? '').trim();
  const url = buildIncidenceDetailUrl(template, osStr);
  const run: any = {
    text: `${prefix}${osStr}`,
    bold: style.bold ?? true,
    fontSize: style.fontSize,
    color: url ? '#1d4ed8' : style.color,
  };
  if (url) {
    run.link = url;
    run.decoration = 'underline';
  }
  return run;
}
