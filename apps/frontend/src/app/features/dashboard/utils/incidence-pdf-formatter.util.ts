export class IncidencePdfFormatter {
  static extractBlueFlags(flags: any[]): any[] {
    if (!flags) return [];

    const results: any[] = [];
    flags.filter((f: any) => f.color === 'blue' || f.color === 'red').forEach((flag: any) => {
      const txt = (flag.plainText || flag.html.replace(/<[^>]*>/g, '')).replace(/\n/g, ' ').trim();
      const colonIndex = txt.indexOf(':');
      const linkProps = flag.href ? { link: flag.href, decoration: 'underline' } : {};

      const buildTextNodes = (contentStr: string, isValue: boolean) => {
        const themeColor = flag.color === 'red' ? '#dc2626' : '#1d4ed8';
        const baseColor = isValue ? '#334155' : themeColor;
        const baseBold = !isValue;
        const finalLinkProps = isValue ? linkProps : (flag.href ? { link: flag.href, decoration: 'underline' } : {});

        if (flag.retornoHref && flag.retornoStr && contentStr.endsWith(flag.retornoStr)) {
          const firstPart = contentStr.substring(0, contentStr.length - flag.retornoStr.length);
          return [
            { text: firstPart, color: baseColor, bold: baseBold, ...finalLinkProps },
            { text: ' | ', color: '#334155', bold: false },
            { text: flag.retornoStr.replace(' | ', ''), color: '#334155', bold: false, link: flag.retornoHref, decoration: 'underline' },
          ];
        }
        return [{ text: contentStr, color: baseColor, bold: baseBold, ...finalLinkProps }];
      };

      if (colonIndex > -1) {
        const prefix = txt.substring(0, colonIndex + 1);
        const rest = txt.substring(colonIndex + 1);
        const themeColor = flag.color === 'red' ? '#dc2626' : '#1d4ed8';
        results.push({
          text: [
            { text: prefix, color: themeColor, bold: true },
            ...buildTextNodes(rest, true),
          ],
          margin: [8, 1, 0, 1],
          fontSize: 6.5,
        });
      } else {
        results.push({
          text: buildTextNodes(txt, false),
          margin: [8, 1, 0, 1],
          fontSize: 6.5,
        });
      }
    });
    return results;
  }

  static appendTagsToEventFlags(tags: any[], ev: any): void {
    if (!tags || tags.length === 0) return;
    const extraTags = tags.map((t: any) => t.label);
    ev.flags = [...new Set([...(ev.flags || []), ...extraTags])];
  }

  /**
   * Garante a tag laranja de warning "IMP" quando a OS é improdutiva
   * (seja via CSV `ev.is_improdutiva` ou via API de incidências), sem duplicar.
   */
  static ensureImprodutivaTag<T extends { tags: any[]; flags: any[] }>(inc: T | undefined, ev: any): T | undefined {
    if (!ev?.is_improdutiva) return inc;
    const impTag = { type: 'improdutiva', label: 'IMP', color: 'orange' };
    if (!inc) {
      return {
        incidenceNumber: String(ev.nr_ordem ?? ''),
        raw: { incidencia: String(ev.nr_ordem ?? '') },
        locationLabel: null,
        estimatedReturnMin: null,
        nearestBaseName: null,
        mapsUrl: null,
        tags: [impTag],
        flags: [],
        status: 'enriched',
      } as unknown as T;
    }
    if (inc.tags.some((t: any) => t.label === 'IMP')) return inc;
    return { ...inc, tags: [...inc.tags, impTag] };
  }

  /**
   * Formata badges no cabeçalho da OS no PDF com paridade de cores da Web:
   * - Azul (info): 5RO, NT:...
   * - Laranja (warning): IMP
   * - Vermelho (red flag): demais flags
   */
  static buildHeaderBadgeRuns(
    allFlags: string[],
    colors: { blue: string; orange: string; red: string; muted: string },
  ): any[] {
    const infoTags = allFlags.filter((f) => f === '5RO' || f.startsWith('NT:'));
    const warnTags = allFlags.filter((f) => f === 'IMP');
    const stdTags = allFlags.filter((f) => f.startsWith('> T. Padr'));
    const regFlags = allFlags.filter((f) => f !== '5RO' && !f.startsWith('NT:') && f !== 'IMP' && !f.startsWith('> T. Padr'));
    const ordered: Array<{ label: string; color: string }> = [
      ...infoTags.map((label) => ({ label, color: colors.blue })),
      ...warnTags.map((label) => ({ label, color: colors.orange })),
      ...stdTags.map((label) => ({ label, color: '#6d28d9' })),
      ...regFlags.map((label) => ({ label, color: colors.red })),
    ];
    return ordered.flatMap((item, i) => [
      ...(i > 0 ? [{ text: '  |  ', color: colors.muted, fontSize: 6.5 }] : []),
      { text: item.label, bold: true, color: item.color, fontSize: 6.5 },
    ]);
  }
}
