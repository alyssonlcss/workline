// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { Page } from 'puppeteer';

import type { SpotfireSessionManager } from './spotfire-session.manager.js';

export interface DirectExportResult {
  triggered: boolean;
  step: string;
  toolResultUrl?: string;
}

export interface DownloadWaitOptions {
  page: Page;
  sessionManager: SpotfireSessionManager;
  outputDirectory: string;
  existingFiles: Set<string>;
  timeoutMs: number;
  estimatedTotalBytes?: number | null;
  tableTitle?: string;
  capturedToolResultUrl?: () => string;
  onProgress?: (message: string) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Limpa qualquer marcação (marking) ativa no Spotfire (Ctrl+Shift+A)
 * para evitar que cliques em uma tabela filtrem tabelas dependentes.
 */
export async function clearSpotfireMarking(page: Page): Promise<void> {
  try {
    await page.keyboard.down('Control');
    await page.keyboard.down('Shift');
    await page.keyboard.press('KeyA');
    await page.keyboard.up('Shift');
    await page.keyboard.up('Control');
    await sleep(150);
  } catch {
    // Não-crítico
  }
}

/**
 * Verifica se a aba solicitada já é a aba ativa no Spotfire,
 * evitando clique e recarregamento desnecessários.
 */
export async function isSpotfireTabActive(page: Page, tabLabel: string): Promise<boolean> {
  return page.evaluate((requestedTab: string) => {
    const normalize = (v: string | null | undefined) => (v ?? '').replace(/\s+/g, ' ').trim();
    const wanted = normalize(requestedTab);
    const tabs = Array.from(document.querySelectorAll<HTMLElement>('.sf-element-page-tab, .sfx_page-tab_204'));
    const match = tabs.find((tab) => normalize(tab.getAttribute('title') ?? tab.textContent) === wanted);
    if (!match) return false;

    const cls = String(match.className || '').toLowerCase();
    const ariaSelected = match.getAttribute('aria-selected');
    return cls.includes('active') || cls.includes('selected') || ariaSelected === 'true';
  }, tabLabel).catch(() => false);
}

/**
 * Localiza o visual da tabela pelo título e calcula pontos seguros de interação
 * (ContextButton do cabeçalho ou célula `.sfc-value-cell` para clique direito direto),
 * sem precisar maximizar a visualização.
 */
async function findTableInteractionTarget(
  page: Page,
  tableTitle: string,
): Promise<{
  found: boolean;
  contextButton?: { x: number; y: number };
  rightClickPoint?: { x: number; y: number };
  altRightClickPoint?: { x: number; y: number };
}> {
  return page.evaluate((requestedTitle: string) => {
    const normalize = (v: string | null | undefined) => (v ?? '').replace(/\s+/g, ' ').trim();
    const isVisible = (el: HTMLElement | null): el is HTMLElement => {
      if (!el) return false;
      const st = window.getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    };

    const wanted = normalize(requestedTitle);
    const wantedLower = wanted.toLowerCase();
    const titles = Array.from(document.querySelectorAll<HTMLElement>('.sf-element-visual-title'));

    const matchTitle =
      titles.find((el) => {
        const label = el.querySelector<HTMLElement>('.sf-element-text-box[title], .sf-single-line-text[title]');
        return normalize(label?.getAttribute('title') ?? label?.textContent) === wanted;
      }) ??
      titles.find((el) => {
        const label = el.querySelector<HTMLElement>('.sf-element-text-box[title], .sf-single-line-text[title]');
        const t = normalize(label?.getAttribute('title') ?? label?.textContent);
        return t.includes(wanted) || t.toLowerCase().includes(wantedLower);
      });

    if (!matchTitle) {
      return { found: false };
    }

    const visual = matchTitle.closest<HTMLElement>('.sf-element-visual, .sfpc-visual') ?? matchTitle.parentElement;
    if (!visual) {
      return { found: false };
    }

    const vRect = visual.getBoundingClientRect();
    let contextButton: { x: number; y: number } | undefined;
    const ctxEl = matchTitle.querySelector<HTMLElement>('.ContextButton') ?? visual.querySelector<HTMLElement>('.ContextButton');
    if (isVisible(ctxEl)) {
      const cr = ctxEl.getBoundingClientRect();
      contextButton = { x: Math.round(cr.left + cr.width / 2), y: Math.round(cr.top + cr.height / 2) };
    }

    const bodyEl =
      visual.querySelector<HTMLElement>('.sf-element-visual-content, .sf-element-table-view, .sf-element-cross-table-view, .sfc-canvas')
      ?? visual;
    const bRect = bodyEl.getBoundingClientRect();

    let rightClickPoint = {
      x: Math.round(bRect.left + Math.min(bRect.width * 0.45, Math.max(80, bRect.width / 2))),
      y: Math.round(bRect.top + Math.min(bRect.height * 0.45, Math.max(60, bRect.height / 2))),
    };

    const valueCells = Array.from(
      visual.querySelectorAll<HTMLElement>('.sfc-value-cell, .sf-element-table-cell:not(.sfc-row-header), .sfc-cell, td'),
    );
    const validCell = valueCells.find((cell) => {
      const cr = cell.getBoundingClientRect();
      return cr.width > 20 && cr.height > 10 && cr.top > vRect.top + 28 && cr.left > vRect.left + 10;
    });

    if (validCell) {
      const cr = validCell.getBoundingClientRect();
      rightClickPoint = {
        x: Math.round(cr.left + Math.min(cr.width / 2, 40)),
        y: Math.round(cr.top + cr.height / 2),
      };
    }

    const altRightClickPoint = {
      x: Math.round(bRect.left + bRect.width * 0.5),
      y: Math.round(bRect.top + Math.max(70, bRect.height * 0.5)),
    };

    return { found: true, contextButton, rightClickPoint, altRightClickPoint };
  }, tableTitle);
}

interface VisibleMenuItem {
  text: string;
  x: number;
  y: number;
}

async function listVisibleContextMenuItems(page: Page): Promise<VisibleMenuItem[]> {
  return page.evaluate(() => {
    const selectors = [
      '.contextMenuItemLabel',
      '.contextMenuItem',
      '.sf-element-menu-item',
      '[role="menuitem"]',
      '[class*="menu-item"]',
      '[class*="MenuItem"]',
    ];
    const seen = new Set<HTMLElement>();
    const items: VisibleMenuItem[] = [];

    for (const sel of selectors) {
      document.querySelectorAll<HTMLElement>(sel).forEach((el) => {
        if (seen.has(el)) return;
        const rect = el.getBoundingClientRect();
        if (rect.top <= 30 || rect.width <= 10 || rect.height <= 10 || rect.height > 60) return;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return;

        const txt = (el.getAttribute('title') || el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ');
        if (!txt || txt.length > 80) return;
        seen.add(el);
        items.push({
          text: txt,
          x: Math.round(rect.left + rect.width / 2),
          y: Math.round(rect.top + rect.height / 2),
        });
      });
    }
    return items;
  });
}

async function waitForMenuMatch(
  page: Page,
  patterns: RegExp[],
  exclude: RegExp | null,
  timeoutMs: number,
): Promise<VisibleMenuItem | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const items = await listVisibleContextMenuItems(page);
    for (const rx of patterns) {
      const hit = items.find((item) => {
        if (exclude && exclude.test(item.text)) return false;
        return rx.test(item.text);
      });
      if (hit) return hit;
    }
    await sleep(120);
  }
  return null;
}

async function confirmExportModalIfPresent(page: Page): Promise<boolean> {
  const btn = await page.evaluate(() => {
    const candidates = Array.from(
      document.querySelectorAll<HTMLElement>('button, input[type="button"], input[type="submit"], .sf-element-button, [role="button"]'),
    );
    const rx = /^(ok|export|exportar|baixar|download|confirmar|sim|yes)$/i;
    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const txt = (el.innerText || (el as HTMLInputElement).value || el.textContent || '').trim();
      if (rx.test(txt)) {
        return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
      }
    }
    return null;
  });

  if (btn) {
    await page.mouse.click(btn.x, btn.y);
    return true;
  }
  return false;
}

/**
 * Tenta exportar uma tabela diretamente (sem maximizar/restaurar) usando
 * ContextButton ou clique direito físico em `.sfc-value-cell`, priorizando
 * "Data to file" -> "Export -> Data to file" -> "Export table".
 */
export async function triggerDirectTableExport(
  page: Page,
  tableTitle: string,
): Promise<DirectExportResult> {
  const target = await findTableInteractionTarget(page, tableTitle);
  if (!target.found) {
    return { triggered: false, step: 'table target not found' };
  }

  const actions: Array<() => Promise<void>> = [];
  if (target.contextButton) {
    const pt = target.contextButton;
    actions.push(async () => {
      await page.mouse.click(pt.x, pt.y);
    });
  }
  if (target.rightClickPoint) {
    const pt = target.rightClickPoint;
    actions.push(async () => {
      await page.mouse.move(pt.x, pt.y);
      await sleep(80);
      await page.mouse.click(pt.x, pt.y, { button: 'right' });
    });
  }
  if (target.altRightClickPoint) {
    const pt = target.altRightClickPoint;
    actions.push(async () => {
      await page.mouse.move(pt.x, pt.y);
      await sleep(80);
      await page.mouse.click(pt.x, pt.y, { button: 'right' });
    });
  }

  const primaryPatterns = [
    /^data\s+to\s+file\.{0,3}$/i,
    /^dados\s+para\s+arquivo\.{0,3}$/i,
    /^export\s+table$/i,
    /^exportar\s+tabela$/i,
    /^export$/i,
    /^exportar$/i,
    /^export\b/i,
    /^exportar\b/i,
  ];
  const subPatterns = [
    /^data\s+to\s+file\.{0,3}$/i,
    /^dados\s+para\s+arquivo\.{0,3}$/i,
    /^export\s+table$/i,
    /^exportar\s+tabela$/i,
    /tabela\s+cruzada|cross\s*table/i,
    /dados\s+da\s+tabela|table\s+data/i,
    /csv|texto|text/i,
  ];
  const excludeRx = /pdf|imagem|image|powerpoint|ppt|without\s+value\s+formatting/i;

  for (const openMenu of actions) {
    await page.keyboard.press('Escape').catch(() => undefined);
    await sleep(100);
    await openMenu();

    const menuHit = await waitForMenuMatch(page, primaryPatterns, excludeRx, 2500);
    if (!menuHit) {
      continue;
    }

    const isDirectLeaf =
      /data\s+to\s+file|dados\s+para\s+arquivo|export\s+table|exportar\s+tabela/i.test(menuHit.text);

    if (isDirectLeaf) {
      await page.mouse.click(menuHit.x, menuHit.y);
      await sleep(250);
      await confirmExportModalIfPresent(page);
      return { triggered: true, step: `direct: ${menuHit.text}` };
    }

    // Menu pai ("Export" / "Exportar"): hover para abrir submenu
    await page.mouse.move(menuHit.x, menuHit.y);
    let subHit = await waitForMenuMatch(page, subPatterns, excludeRx, 1400);
    if (!subHit) {
      await page.mouse.click(menuHit.x, menuHit.y);
      subHit = await waitForMenuMatch(page, subPatterns, excludeRx, 1400);
    }

    if (subHit) {
      await page.mouse.click(subHit.x, subHit.y);
      await sleep(250);
      await confirmExportModalIfPresent(page);
      return { triggered: true, step: `${menuHit.text} -> ${subHit.text}` };
    }
  }

  return { triggered: false, step: 'direct export menu not matched' };
}

/**
 * Baixa a URL `/ToolResult/` diretamente via fetch autenticado no contexto da página
 * como fallback caso o download nativo do navegador não grave em disco.
 */
async function fetchToolResultToDisk(page: Page, url: string, outputDirectory: string): Promise<string | null> {
  try {
    const b64 = await page.evaluate(async (targetUrl: string) => {
      const res = await fetch(targetUrl, { credentials: 'include' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const arr = new Uint8Array(await res.arrayBuffer());
      let bin = '';
      const chunk = 0x8000;
      for (let i = 0; i < arr.length; i += chunk) {
        bin += String.fromCharCode.apply(null, Array.from(arr.subarray(i, i + chunk)));
      }
      return btoa(bin);
    }, url);

    const buffer = Buffer.from(b64, 'base64');
    if (buffer.length === 0) return null;

    const fallbackName = `ToolResult-${Date.now()}.txt`;
    await writeFile(join(outputDirectory, fallbackName), buffer);
    return fallbackName;
  } catch {
    return null;
  }
}

/**
 * Aguarda o arquivo baixado usando eventos CDP (`Browser.downloadProgress`) para
 * conclusão imediata sem esperar ciclos longos de polling, com fallback em disco
 * (polling rápido de 150ms) e fallback `/ToolResult/`.
 */
export async function waitForExportDownloadFast(options: DownloadWaitOptions): Promise<string> {
  const {
    page,
    sessionManager,
    outputDirectory,
    existingFiles,
    timeoutMs,
    estimatedTotalBytes,
    tableTitle,
    capturedToolResultUrl,
    onProgress,
  } = options;

  const startedAt = Date.now();
  let lastSizeStr = '';
  let trackedGuid: string | undefined;
  let cdpCompleted = false;
  let cdpCanceled = false;

  const emitBytesProgress = (receivedBytes: number) => {
    if (receivedBytes <= 0 || !onProgress || !tableTitle) return;
    const sizeMB = (receivedBytes / 1024 / 1024).toFixed(2);
    if (sizeMB === lastSizeStr) return;
    lastSizeStr = sizeMB;

    let message = `Baixando tabela "${tableTitle}"... (${sizeMB} MB`;
    if (estimatedTotalBytes && estimatedTotalBytes > 0) {
      const percent = Math.min(99, Math.round((receivedBytes / estimatedTotalBytes) * 100));
      const elapsedMs = Math.max(1, Date.now() - startedAt);
      const speed = receivedBytes / elapsedMs;
      const remainingBytes = Math.max(0, estimatedTotalBytes - receivedBytes);
      let timeStr = '';
      if (speed > 0 && remainingBytes > 0) {
        const remainingSecs = Math.round(remainingBytes / speed / 1000);
        timeStr = remainingSecs > 60
          ? ` ~${Math.floor(remainingSecs / 60)}m ${remainingSecs % 60}s restantes`
          : ` ~${remainingSecs}s restantes`;
      }
      message += ` - ~${percent}%${timeStr})`;
    } else {
      message += ')';
    }
    onProgress(message);
  };

  const offBegin = sessionManager.onDownloadWillBegin((ev) => {
    if (!trackedGuid) {
      trackedGuid = ev.guid;
    }
  });

  const offProgress = sessionManager.onDownloadProgress((ev) => {
    if (trackedGuid && ev.guid !== trackedGuid) return;
    if (!trackedGuid) trackedGuid = ev.guid;

    if (ev.receivedBytes > 0) {
      emitBytesProgress(ev.receivedBytes);
    }
    if (ev.state === 'completed') {
      cdpCompleted = true;
    } else if (ev.state === 'canceled') {
      cdpCanceled = true;
    }
  });

  try {
    while (Date.now() - startedAt < timeoutMs) {
      const files = await readdir(outputDirectory);
      const freshFile = files.find((name) => !existingFiles.has(name) && !name.endsWith('.crdownload') && !name.endsWith('.tmp'));

      if (freshFile) {
        const st = await stat(join(outputDirectory, freshFile)).catch(() => null);
        if (st && st.isFile() && st.size > 0) {
          return freshFile;
        }
      }

      const inProgressFile = files.find((name) => !existingFiles.has(name) && name.endsWith('.crdownload'));
      if (inProgressFile) {
        const st = await stat(join(outputDirectory, inProgressFile)).catch(() => null);
        if (st && st.size > 0) {
          emitBytesProgress(st.size);
        }
      }

      if (cdpCompleted) {
        // Pequena pausa para rename final do .crdownload no filesystem
        await sleep(100);
        const postFiles = await readdir(outputDirectory);
        const ready = postFiles.find((name) => !existingFiles.has(name) && !name.endsWith('.crdownload') && !name.endsWith('.tmp'));
        if (ready) return ready;
      }

      if (cdpCanceled) {
        break;
      }

      // Se já passou 8s sem nenhum arquivo em disco, mas capturamos /ToolResult/, faz fallback fetch
      const toolUrl = capturedToolResultUrl?.();
      if (toolUrl && !inProgressFile && !trackedGuid && (Date.now() - startedAt) > 8000) {
        const fetched = await fetchToolResultToDisk(page, toolUrl, outputDirectory);
        if (fetched) return fetched;
      }

      await sleep(150);
    }

    // Última tentativa via /ToolResult/ se capturado
    const finalToolUrl = capturedToolResultUrl?.();
    if (finalToolUrl) {
      const fetched = await fetchToolResultToDisk(page, finalToolUrl, outputDirectory);
      if (fetched) return fetched;
    }

    throw new Error('timed out waiting for Spotfire export download');
  } finally {
    offBegin();
    offProgress();
  }
}
