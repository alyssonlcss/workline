// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class NativeShareService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  /**
   * Envia os arquivos gerados para o helper nativo do Windows (WinRT DataTransferManager),
   * abrindo a janela do Windows Share com os anexos (.html, .pdf, etc.) prontos para envio
   * no WhatsApp, Teams ou E-mail sem bloqueio do navegador.
   */
  async shareFiles(files: File[], title = 'Relatórios de Campo', text = ''): Promise<boolean> {
    if (!files.length) return false;
    try {
      const encoded = await Promise.all(
        files.map(async (f) => ({
          name: f.name,
          contentBase64: await this.fileToBase64(f),
        })),
      );
      const res = await firstValueFrom(
        this.http.post<{ ok: boolean }>(`${this.baseUrl}/reports/native-share`, {
          title,
          text,
          files: encoded,
        }),
      );
      return !!res?.ok;
    } catch (err) {
      console.warn('[WorkLine Share] Falha ao acionar compartilhamento nativo:', err);
      return false;
    }
  }

  private fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result ?? '');
        const commaIdx = result.indexOf(',');
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler arquivo'));
      reader.readAsDataURL(file);
    });
  }
}
