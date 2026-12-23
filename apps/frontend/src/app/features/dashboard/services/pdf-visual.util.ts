// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

export interface PdfPillSpec {
  label: string;
  color: string;
  bg: string;
  border: string;
}

function escapeXml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Estima largura em pt para texto Roboto bold em pdfMake SVG.
 */
export function estimatePdfTextWidth(text: string, fontSize: number): number {
  let w = 0;
  for (const ch of text) {
    if ('ilI1|.,:;\'! '.includes(ch)) w += fontSize * 0.34;
    else if ('mwMW@%'.includes(ch)) w += fontSize * 0.78;
    else if (ch >= 'A' && ch <= 'Z') w += fontSize * 0.64;
    else w += fontSize * 0.56;
  }
  return Math.ceil(w);
}

/**
 * Gera uma pílula vetorial SVG realmente arredondada com fundo suave e borda na cor do contexto.
 */
export function buildPdfPillSvg(
  label: string,
  textColor: string,
  bgColor: string,
  borderColor: string,
  fontSize = 5.6,
  padX = 5.5,
  height = 11.5,
): { svg: string; width: number; height: number } {
  const safe = escapeXml(label);
  const textW = estimatePdfTextWidth(label, fontSize);
  const width = Math.max(16, textW + padX * 2);
  const r = height / 2;
  const sw = borderColor && borderColor !== 'none' ? 0.45 : 0;
  const strokeAttr = sw > 0 ? ` stroke="${borderColor}" stroke-width="${sw}"` : '';
  const yText = (height / 2 + fontSize * 0.35).toFixed(2);
  const svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect x="${sw / 2}" y="${sw / 2}" width="${width - sw}" height="${height - sw}" rx="${r}" ry="${r}" fill="${bgColor}"${strokeAttr}/>` +
    `<text x="${(width / 2).toFixed(2)}" y="${yText}" text-anchor="middle" font-family="Roboto, sans-serif" font-size="${fontSize}" font-weight="bold" fill="${textColor}">${safe}</text>` +
    `</svg>`;
  return { svg, width, height };
}

/**
 * Classifica uma lista de flags/tags em especificações de pílula com fundo e borda contextuais.
 */
export function classifyPdfHeaderPills(allFlags: string[]): PdfPillSpec[] {
  const infoTags = allFlags.filter((f) => f === '5RO' || f.startsWith('NT:'));
  const warnTags = allFlags.filter((f) => f === 'IMP');
  const stdTags = allFlags.filter((f) => f.startsWith('> T. Padr'));
  const regFlags = allFlags.filter(
    (f) => f !== '5RO' && !f.startsWith('NT:') && f !== 'IMP' && !f.startsWith('> T. Padr'),
  );
  return [
    ...infoTags.map((label) => ({ label, color: '#1d4ed8', bg: '#eff6ff', border: '#93c5fd' })),
    ...warnTags.map((label) => ({ label, color: '#c2410c', bg: '#fff7ed', border: '#fdba74' })),
    ...stdTags.map((label) => ({ label, color: '#6d28d9', bg: '#f5f3ff', border: '#c4b5fd' })),
    ...regFlags.map((label) => ({ label, color: '#b91c3a', bg: '#fff1f2', border: '#fda4af' })),
  ];
}

/**
 * Monta cabeçalho de OS com título clicável + pílulas arredondadas com quebra automática de linha.
 */
export function buildPdfHeaderWithPills(
  titleRuns: any[],
  titleEstWidth: number,
  pills: PdfPillSpec[],
  maxRowWidth = 508,
  fontSize = 5.5,
): any {
  const gap = 3;
  const rows: any[] = [];
  let curCols: any[] = [{ text: titleRuns, width: 'auto', margin: [0, 1.5, 4, 0] }];
  let curW = titleEstWidth + 6;

  for (const p of pills) {
    const pill = buildPdfPillSvg(p.label, p.color, p.bg, p.border, fontSize, 5, 11);
    if (curW + pill.width + gap > maxRowWidth && curCols.length > 1) {
      rows.push({ columns: curCols, columnGap: gap, margin: [0, 0, 0, 2] });
      curCols = [];
      curW = 0;
    }
    curCols.push({ svg: pill.svg, width: pill.width, height: pill.height });
    curW += pill.width + gap;
  }
  if (curCols.length > 0) {
    rows.push({ columns: curCols, columnGap: gap });
  }
  return rows.length === 1 ? rows[0] : { stack: rows };
}

/**
 * Gera faixa de data arredondada em SVG vetorial (Azul = meta batida no dia, Vermelho = fora da meta).
 */
export function buildPdfRoundedDateBanner(
  dateText: string,
  countText: string,
  hitDayMeta: boolean,
  extraRightText?: string,
  width = 512,
): any {
  const h = 18;
  const r = 5;
  const bg = hitDayMeta ? '#eff6ff' : '#fff1f2';
  const border = hitDayMeta ? '#bfdbfe' : '#fecdd3';
  const accent = hitDayMeta ? '#2563eb' : '#c0122d';
  const dateColor = hitDayMeta ? '#1e3a8a' : '#9f1239';
  const pillBg = hitDayMeta ? '#dbeafe' : '#ffe4e6';
  const pillBorder = hitDayMeta ? '#93c5fd' : '#fda4af';
  const pillColor = hitDayMeta ? '#1e40af' : '#9f1239';

  const safeDate = escapeXml(dateText);
  const safeCount = escapeXml(countText);
  const dateW = estimatePdfTextWidth(dateText, 8.0);
  const countW = Math.max(24, estimatePdfTextWidth(countText, 6.2) + 10);
  const pillX = 11 + dateW + 7;
  const pillH = 11;
  const pillY = (h - pillH) / 2;

  let extraSvg = '';
  if (extraRightText) {
    const safeExtra = escapeXml(extraRightText);
    extraSvg = `<text x="${width - 8}" y="11.6" text-anchor="end" font-family="Roboto, sans-serif" font-size="6.8" font-weight="bold" fill="${dateColor}">${safeExtra}</text>`;
  }

  const svg =
    `<svg width="${width}" height="${h}" viewBox="0 0 ${width} ${h}">` +
    `<rect x="0.25" y="0.25" width="${width - 0.5}" height="${h - 0.5}" rx="${r}" ry="${r}" fill="${bg}" stroke="${border}" stroke-width="0.45"/>` +
    `<path d="M0.25,${r} Q0.25,0.25 ${r},0.25 L2.2,0.25 L2.2,${h - 0.25} L${r},${h - 0.25} Q0.25,${h - 0.25} 0.25,${h - r} Z" fill="${accent}"/>` +
    `<text x="11" y="12.1" font-family="Roboto, sans-serif" font-size="8.0" font-weight="bold" fill="${dateColor}">${safeDate}</text>` +
    `<rect x="${pillX}" y="${pillY}" width="${countW}" height="${pillH}" rx="${pillH / 2}" ry="${pillH / 2}" fill="${pillBg}" stroke="${pillBorder}" stroke-width="0.55"/>` +
    `<text x="${(pillX + countW / 2).toFixed(1)}" y="${(pillY + 7.6).toFixed(1)}" text-anchor="middle" font-family="Roboto, sans-serif" font-size="6.2" font-weight="bold" fill="${pillColor}">${safeCount}</text>` +
    extraSvg +
    `</svg>`;

  return { svg, width, height: h, margin: [0, 6, 0, 3] };
}

/**
 * Monta um bloco de evidência de OS com aba lateral colorida de pontas arredondadas (espelho da Web).
 */
export function buildPdfRoundedLeftBar(
  items: any[],
  accentColor: string,
  width = 510,
  indent = 7,
): any {
  const r = 3.5;
  const bw = 1.1;
  const cx = bw / 2;
  const topSvg = `<svg width="${width}" height="${r}" viewBox="0 0 ${width} ${r}"><path d="M${cx},${r} Q${cx},${cx} ${r + 1.5},${cx}" fill="none" stroke="${accentColor}" stroke-width="${bw}" stroke-linecap="round"/></svg>`;
  const botSvg = `<svg width="${width}" height="${r}" viewBox="0 0 ${width} ${r}"><path d="M${cx},0 Q${cx},${r - cx} ${r + 1.5},${r - cx}" fill="none" stroke="${accentColor}" stroke-width="${bw}" stroke-linecap="round"/></svg>`;

  return {
    stack: [
      { svg: topSvg, width, height: r, margin: [0, 0, 0, -0.5] },
      {
        table: {
          widths: [width - bw],
          body: [[{ stack: items, margin: [indent, 0, 0, 0] }]],
        },
        layout: {
          hLineWidth: () => 0,
          vLineWidth: (i: number) => (i === 0 ? bw : 0),
          vLineColor: () => accentColor,
          paddingTop: () => 0,
          paddingBottom: () => 0,
          paddingLeft: () => 0,
          paddingRight: () => 0,
        },
      },
      { svg: botSvg, width, height: r, margin: [0, -0.5, 0, 0] },
    ],
    margin: [0, 2.5, 0, 2.5],
  };
}
