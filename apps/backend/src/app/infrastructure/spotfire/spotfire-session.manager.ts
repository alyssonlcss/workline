// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import puppeteer, { Browser, CDPSession, Page } from 'puppeteer';

import type { Environment } from '../config/env.js';

export interface DownloadProgressEvent {
  guid: string;
  totalBytes: number;
  receivedBytes: number;
  state: 'inProgress' | 'completed' | 'canceled';
}

export interface DownloadWillBeginEvent {
  guid: string;
  url: string;
  suggestedFilename: string;
}

export interface SessionLogger {
  info(message: string): void;
  log(message: string, details?: Record<string, unknown>): void;
}

const DEFAULT_IDLE_TTL_MS = 12 * 60 * 60 * 1000; // Mantém a sessão ativa enquanto o app estiver aberto

export class SpotfireSessionManager {
  private browser?: Browser;
  private page?: Page;
  private cdpSession?: CDPSession;
  private currentDownloadDir?: string;
  private idleTimer?: ReturnType<typeof setTimeout>;
  private readonly idleTtlMs: number;

  private readonly willBeginListeners = new Set<(event: DownloadWillBeginEvent) => void>();
  private readonly progressListeners = new Set<(event: DownloadProgressEvent) => void>();

  public constructor(
    private readonly environment: Environment,
    private readonly logger: SessionLogger,
    idleTtlMs: number = DEFAULT_IDLE_TTL_MS,
  ) {
    this.idleTtlMs = idleTtlMs;
  }

  public usesExternalBrowserConnection(): boolean {
    return !this.environment.spotfire.headless
      && Boolean(this.environment.spotfire.browserWSEndpoint);
  }

  public async isSessionAlive(): Promise<boolean> {
    if (!this.browser || !this.browser.connected) {
      return false;
    }
    if (!this.page || this.page.isClosed()) {
      return false;
    }
    try {
      await this.page.evaluate(() => document.readyState);
      return true;
    } catch {
      return false;
    }
  }

  public async acquireSession(
    clientBrowserType?: 'edge' | 'chrome',
  ): Promise<{ browser: Browser; page: Page; createdNewPage: boolean; reusedSession: boolean }> {
    this.clearIdleTimer();

    if (await this.isSessionAlive()) {
      this.logger.log('reusing warm persistent Spotfire browser session', {
        url: this.page!.url(),
      });
      return {
        browser: this.browser!,
        page: this.page!,
        createdNewPage: false,
        reusedSession: true,
      };
    }

    let browser = this.browser;
    if (!browser || !browser.connected) {
      await this.dispose();
      browser = await this.launchBrowser(clientBrowserType);
      this.browser = browser;
      this.page = undefined;
    }

    let page = this.page;
    let createdNewPage = false;

    if (!page || page.isClosed()) {
      const existingPage = await this.findExistingAnalysisPage(browser);

      if (existingPage) {
        this.logger.log('reusing existing browser tab with Scanner analysis', {
          url: existingPage.url(),
        });
        page = existingPage;
        this.page = page;
        createdNewPage = false;
      } else {
        const pages = await browser.pages();
        const emptyUrls = ['about:blank', 'edge://newtab/', 'chrome://newtab/', 'edge://new-tab-page/'];
        const blankPage = pages.find((p) => emptyUrls.some((u) => p.url().startsWith(u)));
        page = blankPage ?? await browser.newPage();

        await page.setExtraHTTPHeaders({
          'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
        }).catch(() => undefined);

        this.page = page;
        createdNewPage = true;
      }
    }

    return { browser, page, createdNewPage, reusedSession: false };
  }

  public scheduleIdleCleanup(): void {
    this.clearIdleTimer();
    if (!this.browser || !this.browser.connected) {
      return;
    }

    this.idleTimer = setTimeout(() => {
      this.logger.info('Encerrando sessão Spotfire ociosa (TTL expirado).');
      void this.dispose().catch(() => undefined);
    }, this.idleTtlMs);

    // Não bloqueia o encerramento limpo do processo Node
    if (typeof this.idleTimer.unref === 'function') {
      this.idleTimer.unref();
    }
  }

  public clearIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = undefined;
    }
  }

  public async configureDownloadDirectory(page: Page, downloadPath: string): Promise<void> {
    if (this.cdpSession && this.currentDownloadDir === downloadPath) {
      return;
    }

    if (!this.cdpSession) {
      this.cdpSession = await page.createCDPSession();
      this.cdpSession.on('Browser.downloadWillBegin', (event: DownloadWillBeginEvent) => {
        for (const listener of this.willBeginListeners) {
          listener(event);
        }
      });
      this.cdpSession.on('Browser.downloadProgress', (event: DownloadProgressEvent) => {
        for (const listener of this.progressListeners) {
          listener(event);
        }
      });
    }

    try {
      await this.cdpSession.send('Browser.setDownloadBehavior', {
        behavior: 'allow',
        downloadPath,
        eventsEnabled: true,
      });
    } catch {
      await this.cdpSession.send('Page.setDownloadBehavior', {
        behavior: 'allow',
        downloadPath,
      });
    }

    this.currentDownloadDir = downloadPath;
  }

  public async resetDownloadBehaviorIfExternal(): Promise<void> {
    if (!this.usesExternalBrowserConnection() || !this.cdpSession) {
      return;
    }
    try {
      await this.cdpSession.send('Page.setDownloadBehavior', { behavior: 'default' });
      this.currentDownloadDir = undefined;
    } catch {
      // Não-crítico
    }
  }

  public onDownloadWillBegin(listener: (event: DownloadWillBeginEvent) => void): () => void {
    this.willBeginListeners.add(listener);
    return () => {
      this.willBeginListeners.delete(listener);
    };
  }

  public onDownloadProgress(listener: (event: DownloadProgressEvent) => void): () => void {
    this.progressListeners.add(listener);
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  public async dispose(): Promise<void> {
    this.clearIdleTimer();

    const cdp = this.cdpSession;
    const browser = this.browser;
    const page = this.page;

    this.cdpSession = undefined;
    this.currentDownloadDir = undefined;
    this.page = undefined;
    this.browser = undefined;
    this.willBeginListeners.clear();
    this.progressListeners.clear();

    if (cdp) {
      await cdp.detach().catch(() => undefined);
    }

    if (browser && browser.connected) {
      if (this.usesExternalBrowserConnection()) {
        if (page && !page.isClosed()) {
          await page.close().catch(() => undefined);
        }
        browser.disconnect();
        return;
      }

      await browser.close().catch(() => undefined);
    }
  }

  private resolveExecutablePath(clientBrowserType?: 'edge' | 'chrome'): string | undefined {
    if (clientBrowserType === 'edge') {
      const edgePaths = [
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      ];
      for (const p of edgePaths) {
        if (existsSync(p)) return p;
      }
    } else if (clientBrowserType === 'chrome') {
      const chromePaths = [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      ];
      for (const p of chromePaths) {
        if (existsSync(p)) return p;
      }
    }
    return this.environment.spotfire.browserPath || undefined;
  }

  private async launchBrowser(clientBrowserType?: 'edge' | 'chrome'): Promise<Browser> {
    if (this.usesExternalBrowserConnection() && this.environment.spotfire.browserWSEndpoint) {
      this.logger.log('connecting to existing browser by websocket endpoint', {
        browserWSEndpoint: this.environment.spotfire.browserWSEndpoint,
      });

      try {
        return await puppeteer.connect({
          browserWSEndpoint: this.environment.spotfire.browserWSEndpoint,
          defaultViewport: null,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(
          `Could not connect to the existing Edge browser via websocket endpoint. `
          + `Start Edge in remote-debugging mode first, then retry. Details: ${message}`,
        );
      }
    }

    const isHeadless = this.environment.spotfire.headless;
    const launchArgs = [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-features=TranslateUI',
      '--window-size=1600,1000',
      '--lang=pt-BR,pt',
    ];

    if (!isHeadless) {
      launchArgs.push('--start-maximized', '--window-position=-32000,-32000');
    }

    if (this.environment.spotfire.profileDirectory) {
      launchArgs.push(`--profile-directory=${this.environment.spotfire.profileDirectory}`);
    }

    const configuredUserDataDir = this.environment.spotfire.userDataDir?.trim();
    const primaryUserDataDir = configuredUserDataDir && existsSync(configuredUserDataDir)
      ? configuredUserDataDir
      : join(tmpdir(), 'workline-spotfire-profile');

    const baseOptions = {
      headless: isHeadless,
      executablePath: this.resolveExecutablePath(clientBrowserType),
      defaultViewport: { width: 1600, height: 1000 },
      protocolTimeout: 120000,
      args: launchArgs,
    };

    try {
      return await puppeteer.launch({
        ...baseOptions,
        userDataDir: primaryUserDataDir,
      });
    } catch {
      const fallbackDir = join(tmpdir(), `workline-spotfire-${process.pid}-${Date.now()}`);
      this.logger.log('primary profile locked, launching with fallback profile', { fallbackDir });
      return puppeteer.launch({
        ...baseOptions,
        userDataDir: fallbackDir,
      });
    }
  }

  private async findExistingAnalysisPage(browser: Browser): Promise<Page | undefined> {
    const expectedFileMatch = this.environment.spotfire.analysisUrl.match(/[?&]file=([^&]+)/);
    const expectedFile = expectedFileMatch ? decodeURIComponent(expectedFileMatch[1]) : '';

    if (!expectedFile) {
      return undefined;
    }

    const pages = await browser.pages();
    for (const candidate of pages) {
      try {
        const url = candidate.url();
        const fileMatch = url.match(/[?&]file=([^&]+)/);
        const file = fileMatch ? decodeURIComponent(fileMatch[1]) : '';

        if (url.includes('/analysis') && file === expectedFile) {
          return candidate;
        }
      } catch {
        // page may have been closed between listing and checking
      }
    }

    return undefined;
  }
}
