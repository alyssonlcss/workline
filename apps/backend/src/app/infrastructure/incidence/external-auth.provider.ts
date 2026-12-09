// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

import puppeteer, { type Browser, type Page } from 'puppeteer';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Singleton provider that captures a JWT token from the external incidence
 * portal using Puppeteer in headless mode. The token is intercepted from
 * network requests/responses during the SSO login flow.
 *
 * This module is 100% isolated from the Spotfire/M300 automation pipeline.
 */
export class ExternalAuthProvider {
  private static instance: ExternalAuthProvider | null = null;

  private cachedToken: string | null = null;
  private refreshPromise: Promise<string> | null = null;
  private apiUrl?: string;

  private constructor(
    private readonly webUrl: string,
    private readonly browserPath: string,
    apiUrl?: string,
  ) {
    this.apiUrl = apiUrl;
    if (process.env.OPENVIEW_TOKEN && process.env.OPENVIEW_TOKEN.trim().length > 0) {
      const candidate = process.env.OPENVIEW_TOKEN.trim();
      if (!this.isTokenExpired(candidate)) {
        this.cachedToken = candidate;
        console.log(`\x1b[32m[AuthenticatorOpenview]\x1b[0m Loaded token from .env (length: ${this.cachedToken.length}) | Status 200`);
      } else {
        console.log(`\x1b[33m[AuthenticatorOpenview]\x1b[0m Token from .env is expired. Will refresh on startup.`);
        this.cachedToken = null;
      }
    }
  }

  public static getInstance(webUrl: string, browserPath: string, apiUrl?: string): ExternalAuthProvider {
    if (!ExternalAuthProvider.instance) {
      ExternalAuthProvider.instance = new ExternalAuthProvider(webUrl, browserPath, apiUrl);
    } else if (apiUrl && !ExternalAuthProvider.instance.apiUrl) {
      ExternalAuthProvider.instance.apiUrl = apiUrl;
    }
    return ExternalAuthProvider.instance;
  }

  /**
   * Decodifica o payload do JWT e verifica se já expirou.
   * Se faltar menos de bufferSeconds (padrão: 300s = 5 minutos) para expirar, considera expirado.
   */
  public isTokenExpired(token: string, bufferSeconds = 300): boolean {
    if (!token) return true;
    try {
      const parts = token.split('.');
      if (parts.length < 2) return true;
      const payloadJson = Buffer.from(parts[1], 'base64').toString('utf8');
      const payload = JSON.parse(payloadJson);
      if (typeof payload.exp === 'number') {
        const expiresAtMs = payload.exp * 1000;
        return Date.now() + (bufferSeconds * 1000) >= expiresAtMs;
      }
      return false;
    } catch {
      return true;
    }
  }

  /**
   * Testa o token diretamente contra a API externa do Openview.
   * Retorna true se a API responder sucesso (não 401).
   */
  public async verifyToken(token: string): Promise<boolean> {
    if (!token || this.isTokenExpired(token)) {
      return false;
    }
    if (!this.apiUrl) {
      return true;
    }

    try {
      const baseUrl = this.apiUrl.replace(/\/+$/, '');
      const now = new Date();
      const dStr = now.toISOString().split('T')[0];
      const testUrl = `${baseUrl}/incidencias/consultar?colNumOrder=0&orderAsc=true&skip=0&take=1&polos=ATLANTICO&dataInicio=${encodeURIComponent(dStr + ' 00:00:00')}&dataFim=${encodeURIComponent(dStr + ' 23:59:59')}`;

      const response = await fetch(testUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(8000),
      });

      if (response.status === 401) {
        console.warn(`\x1b[33m[AuthenticatorOpenview]\x1b[0m Token rejeitado pela API (401 Unauthorized).`);
        return false;
      }

      return true;
    } catch (err: any) {
      console.warn(`\x1b[33m[AuthenticatorOpenview]\x1b[0m Falha de rede na verificação do token: ${err?.message || err}.`);
      return !this.isTokenExpired(token);
    }
  }

  /**
   * Retorna se existe token em cache e não está expirado.
   */
  public hasValidCachedToken(): boolean {
    return !!this.cachedToken && !this.isTokenExpired(this.cachedToken);
  }

  /**
   * Retorna um token válido.
   * Se forceVerify=true, testa ativamente contra a API e renova se inválido ou expirado.
   */
  public async getToken(forceVerify = false): Promise<string> {
    if (this.cachedToken) {
      const expired = this.isTokenExpired(this.cachedToken);
      if (!expired) {
        if (!forceVerify) {
          return this.cachedToken;
        }
        const isValid = await this.verifyToken(this.cachedToken);
        if (isValid) {
          return this.cachedToken;
        }
      }
      console.log(`\x1b[33m[AuthenticatorOpenview]\x1b[0m Token em cache expirado ou rejeitado pela API. Limpando cache e renovando...`);
      this.cachedToken = null;
    }

    // Mutex: if another caller is already refreshing, await the same promise
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = this.captureToken();

    try {
      const token = await this.refreshPromise;
      this.cachedToken = token;
      return token;
    } finally {
      this.refreshPromise = null;
    }
  }

  /**
   * Invalidates the cached token, forcing the next `getToken()` call
   * to re-launch Puppeteer and capture a fresh token.
   */
  public invalidateToken(): void {
    this.cachedToken = null;
  }

  /**
   * Core capture logic:
   * 1. Launch headless browser
   * 2. Inject request/response listeners BEFORE navigation
   * 3. Navigate to the portal web URL
   * 4. Poll for the token (up to 60s)
   * 5. If not captured, clear cookies/cache/storage, reload, and poll again
   * 6. Close browser and return the token
   */
  private async captureToken(): Promise<string> {
    let browser: Browser | null = null;

    try {
      const launchArgs: string[] = [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
      ];

      browser = await puppeteer.launch({
        headless: true,
        executablePath: this.browserPath || undefined,
        args: launchArgs,
        defaultViewport: { width: 1280, height: 720 },
      });

      const page = await browser.newPage();
      let capturedToken: string | null = null;

      // ── Tactic A: Watch request headers for Bearer tokens ──
      page.on('request', (request) => {
        try {
          if (capturedToken) return;
          const headers = request.headers();
          const authHeader = headers['authorization'] || headers['Authorization'];
          if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
            const token = authHeader.substring(7).trim();
            if (token && token.length > 50) {
              capturedToken = token;
            }
          }
        } catch (_) {
          // Silently ignore listener errors
        }
      });

      // ── Tactic B: Watch response body for auth endpoint ──
      page.on('response', async (response) => {
        try {
          if (capturedToken) return;
          if (
            response.url().includes('/autenticacao/autenticar') &&
            response.request().method() === 'POST'
          ) {
            const data = await response.json();
            if (data && data.token) {
              capturedToken = data.token;
            }
          }
        } catch (_) {
          // Silently ignore listener errors
        }
      });

      // ── First attempt: navigate and poll ──
      await page.goto(this.webUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 });

      capturedToken = await this.pollForToken(() => capturedToken, 60);

      // ── Second attempt: clear state and reload ──
      if (!capturedToken) {
        console.log('[ExternalAuth] Token not captured on first attempt — clearing browser state and retrying...');

        const client = await page.createCDPSession();
        await client.send('Network.clearBrowserCookies');
        await client.send('Network.clearBrowserCache');
        await page.evaluate(() => {
          try {
            localStorage.clear();
            sessionStorage.clear();
          } catch (_) {
            // ignore
          }
        });
        await client.detach();

        await page.reload({ waitUntil: 'domcontentloaded', timeout: 60_000 });

        capturedToken = await this.pollForToken(() => capturedToken, 60);
      }

      if (!capturedToken) {
        throw new Error(
          '[ExternalAuth] Failed to capture JWT token after 2 attempts. ' +
          'Ensure the machine has an active SSO/Microsoft session for the external portal.',
        );
      }

      console.log(`[ExternalAuth] Token captured successfully (length: ${capturedToken.length})`);
      this.saveTokenToEnv(capturedToken);
      return capturedToken;
    } finally {
      if (browser) {
        await browser.close().catch(() => {});
      }
    }
  }

  /**
   * Polls a getter function every second for up to `maxSeconds`.
   * Returns the token as soon as it's available, or null on timeout.
   */
  private async pollForToken(
    getter: () => string | null,
    maxSeconds: number,
  ): Promise<string | null> {
    for (let i = 0; i < maxSeconds; i++) {
      const value = getter();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
    return getter();
  }

  /**
   * Saves the captured token back into the .env file as OPENVIEW_TOKEN.
   */
  private saveTokenToEnv(token: string): void {
    try {
      process.env.OPENVIEW_TOKEN = token;
      const envPath = resolve(process.cwd(), '.env');
      let content = '';
      try {
        content = readFileSync(envPath, 'utf8');
      } catch (e) {
        // file doesn't exist yet, ignore
      }

      const envVar = `OPENVIEW_TOKEN=${token}`;
      if (content.includes('OPENVIEW_TOKEN=')) {
        content = content.replace(/^OPENVIEW_TOKEN=.*$/m, envVar);
      } else {
        content += `\n${envVar}\n`;
      }

      writeFileSync(envPath, content, 'utf8');
      console.log('[ExternalAuth] Token saved to .env successfully.');
    } catch (err) {
      console.error('[ExternalAuth] Failed to save token to .env:', err);
    }
  }
}
