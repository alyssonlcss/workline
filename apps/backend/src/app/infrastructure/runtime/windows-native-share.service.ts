// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { execFile, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { access, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface NativeShareFileInput {
  name: string;
  contentBase64: string;
}

export interface NativeShareRequest {
  title: string;
  text?: string;
  files: NativeShareFileInput[];
}

const ALLOWED_EXTENSIONS = new Set(['.html', '.htm', '.pdf', '.txt', '.csv']);

const SHARE_HOST_CS = `
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Windows.ApplicationModel.DataTransfer;
using Windows.Foundation;
using Windows.Storage;

[DataContract]
internal sealed class SharePayload {
    [DataMember(Name = "title")] public string Title { get; set; }
    [DataMember(Name = "text")] public string Text { get; set; }
    [DataMember(Name = "files")] public string[] Files { get; set; }
}

internal static class Program {
    [ComImport, Guid("3A3DCD6C-3EAB-43DC-BCDE-45671CE800C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IDataTransferManagerInterop {
        IntPtr GetForWindow([In] IntPtr appWindow, [In] ref Guid riid);
        void ShowShareUIForWindow(IntPtr appWindow);
    }

    [DllImport("combase.dll", PreserveSig = false)]
    private static extern void RoGetActivationFactory(
        [MarshalAs(UnmanagedType.HString)] string activatableClassId,
        [In] ref Guid iid,
        [Out, MarshalAs(UnmanagedType.IUnknown)] out object factory);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")]
    private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")]
    private static extern bool BringWindowToTop(IntPtr hWnd);

    private static void ForceForeground(IntPtr targetHwnd) {
        IntPtr fg = GetForegroundWindow();
        if (fg == IntPtr.Zero || fg == targetHwnd) {
            SetForegroundWindow(targetHwnd);
            return;
        }
        uint dummy;
        uint fgThread = GetWindowThreadProcessId(fg, out dummy);
        uint curThread = GetCurrentThreadId();
        bool attached = false;
        try {
            if (fgThread != curThread) attached = AttachThreadInput(curThread, fgThread, true);
            BringWindowToTop(targetHwnd);
            SetForegroundWindow(targetHwnd);
        } finally {
            if (attached) AttachThreadInput(curThread, fgThread, false);
        }
    }

    private static IDataTransferManagerInterop GetInterop() {
        Guid iid = new Guid("3A3DCD6C-3EAB-43DC-BCDE-45671CE800C8");
        object factory;
        RoGetActivationFactory("Windows.ApplicationModel.DataTransfer.DataTransferManager", ref iid, out factory);
        return (IDataTransferManagerInterop)factory;
    }

    private static StorageFile LoadStorageFile(string path) {
        var op = StorageFile.GetFileFromPathAsync(path);
        if (op.Status == AsyncStatus.Started) {
            var done = new ManualResetEventSlim(false);
            op.Completed = (info, status) => done.Set();
            done.Wait(15000);
        }
        return op.GetResults();
    }

    private static SharePayload ReadPayload(string path) {
        byte[] bytes = File.ReadAllBytes(path);
        var serializer = new DataContractJsonSerializer(typeof(SharePayload));
        using (var ms = new MemoryStream(bytes)) {
            return (SharePayload)serializer.ReadObject(ms);
        }
    }

    [STAThread]
    private static int Main(string[] args) {
        if (args.Length < 1 || !File.Exists(args[0])) return 2;
        try {
            var payload = ReadPayload(args[0]);
            var storageItems = new List<IStorageItem>();
            if (payload.Files != null) {
                foreach (var fp in payload.Files) {
                    if (!string.IsNullOrEmpty(fp) && File.Exists(fp)) {
                        storageItems.Add(LoadStorageFile(fp));
                    }
                }
            }

            Application.EnableVisualStyles();
            var form = new Form {
                Text = "WorkLine Share",
                FormBorderStyle = FormBorderStyle.None,
                ShowInTaskbar = false,
                TopMost = true,
                Opacity = 0.01,
                StartPosition = FormStartPosition.CenterScreen,
                Size = new Size(4, 4),
            };
            IntPtr hwnd = form.Handle;

            var interop = GetInterop();
            Guid dtmIid = new Guid("A5CAEE9B-8708-49D1-8D36-67D25A8DA00C");
            IntPtr ptr = interop.GetForWindow(hwnd, ref dtmIid);
            DataTransferManager dtm;
            try { dtm = (DataTransferManager)Marshal.GetObjectForIUnknown(ptr); }
            finally { if (ptr != IntPtr.Zero) Marshal.Release(ptr); }

            string shareTitle = string.IsNullOrWhiteSpace(payload.Title) ? "Relatórios de Campo" : payload.Title;
            string shareText = payload.Text ?? string.Empty;

            dtm.DataRequested += (DataTransferManager sender, DataRequestedEventArgs e) => {
                var deferral = e.Request.GetDeferral();
                try {
                    var pkg = e.Request.Data;
                    pkg.RequestedOperation = DataPackageOperation.Copy;
                    pkg.Properties.Title = shareTitle;
                    pkg.Properties.Description = "Relatórios exportados pelo WorkLine";
                    if (storageItems.Count > 0) {
                        var addedTypes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                        foreach (var item in storageItems) {
                            var sf = item as StorageFile;
                            if (sf != null && !string.IsNullOrEmpty(sf.FileType) && addedTypes.Add(sf.FileType)) {
                                pkg.Properties.FileTypes.Add(sf.FileType);
                            }
                        }
                        pkg.SetStorageItems(storageItems, true);
                    }
                    if (!string.IsNullOrEmpty(shareText)) {
                        pkg.SetText(shareText);
                    }
                } finally {
                    deferral.Complete();
                }
            };

            var exitTimer = new System.Windows.Forms.Timer { Interval = 180000 };
            exitTimer.Tick += (s, ev) => { exitTimer.Stop(); form.Close(); };

            dtm.TargetApplicationChosen += (DataTransferManager sender, TargetApplicationChosenEventArgs e) => {
                form.BeginInvoke((Action)(() => {
                    exitTimer.Stop();
                    exitTimer.Interval = 45000;
                    exitTimer.Start();
                }));
            };

            form.Shown += (s, ev) => {
                ForceForeground(hwnd);
                form.Activate();
                interop.ShowShareUIForWindow(hwnd);
                Console.WriteLine("SHARE_UI_OPENED");
                Console.Out.Flush();
                exitTimer.Start();
            };

            Application.Run(form);
            GC.KeepAlive(dtm);
            return 0;
        } catch (Exception ex) {
            Console.Error.WriteLine(ex.ToString());
            return 1;
        }
    }
}
`;

/**
 * Abre o Windows Share UI nativo (WinRT DataTransferManager) via host C# nativo,
 * permitindo anexar qualquer formato de relatório (.html, .pdf, etc.) sem a trava do Chromium.
 */
export class WindowsNativeShareService {
  private hostExePromise: Promise<string> | null = null;

  private ensureHostExe(): Promise<string> {
    if (!this.hostExePromise) {
      this.hostExePromise = this.compileHostExe().catch((err) => {
        this.hostExePromise = null;
        throw err;
      });
    }
    return this.hostExePromise;
  }

  private async compileHostExe(): Promise<string> {
    const hash = createHash('sha256').update(SHARE_HOST_CS).digest('hex').slice(0, 12);
    const cacheDir = join(tmpdir(), 'workline-native-share', 'host');
    await mkdir(cacheDir, { recursive: true });
    const exePath = join(cacheDir, `wl-share-${hash}.exe`);

    try {
      await access(exePath);
      return exePath;
    } catch {
      // Precisa compilar
    }

    const csPath = join(cacheDir, `wl-share-${hash}.cs`);
    await writeFile(csPath, SHARE_HOST_CS, 'utf8');

    const sysRoot = process.env.SystemRoot || 'C:\\Windows';
    const fw = join(sysRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319');
    const wm = join(sysRoot, 'System32', 'WinMetadata');
    const csc = join(fw, 'csc.exe');

    await execFileAsync(csc, [
      '/nologo',
      '/target:winexe',
      `/out:${exePath}`,
      `/reference:${join(fw, 'System.Runtime.dll')}`,
      `/reference:${join(fw, 'System.Runtime.InteropServices.WindowsRuntime.dll')}`,
      `/reference:${join(fw, 'System.Runtime.Serialization.dll')}`,
      `/reference:${join(fw, 'System.Windows.Forms.dll')}`,
      `/reference:${join(fw, 'System.Drawing.dll')}`,
      `/reference:${join(wm, 'Windows.Foundation.winmd')}`,
      `/reference:${join(wm, 'Windows.Storage.winmd')}`,
      `/reference:${join(wm, 'Windows.ApplicationModel.winmd')}`,
      csPath,
    ]);

    return exePath;
  }

  private async cleanupExpiredShareDirs(baseDir: string, maxAgeMs = 30 * 60_000): Promise<void> {
    try {
      const entries = await readdir(baseDir, { withFileTypes: true });
      const cutoff = Date.now() - maxAgeMs;
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name === 'host') continue;
        const full = join(baseDir, entry.name);
        const info = await stat(full).catch(() => null);
        if (info && info.mtimeMs < cutoff) {
          await rm(full, { recursive: true, force: true }).catch(() => {});
        }
      }
    } catch {
      // Silencioso
    }
  }

  async share(req: NativeShareRequest): Promise<void> {
    if (process.platform !== 'win32') {
      throw new Error('Compartilhamento nativo do sistema operacional disponível apenas no Windows.');
    }

    const baseShareDir = join(tmpdir(), 'workline-native-share');
    void this.cleanupExpiredShareDirs(baseShareDir);

    const exePath = await this.ensureHostExe();
    const workDir = join(baseShareDir, randomUUID());
    await mkdir(workDir, { recursive: true });

    const savedPaths: string[] = [];
    for (const file of req.files) {
      const safeName = basename(file.name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
      const ext = extname(safeName).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        throw new Error(`Extensão de arquivo não permitida para compartilhamento: ${ext || '(vazia)'}`);
      }
      const targetPath = join(workDir, safeName);
      await writeFile(targetPath, Buffer.from(file.contentBase64, 'base64'));
      savedPaths.push(targetPath);
    }

    const payloadPath = join(workDir, 'payload.json');
    await writeFile(payloadPath, JSON.stringify({
      title: req.title || 'Relatórios de Campo',
      text: req.text ?? '',
      files: savedPaths,
    }), 'utf8');

    const child = spawn(exePath, [payloadPath], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    // Mantém os arquivos vivos por 30 min para o WhatsApp/Teams/Outlook concluir a leitura após seleção do grupo
    const cleanupTimer = setTimeout(() => {
      void rm(workDir, { recursive: true, force: true }).catch(() => {});
    }, 30 * 60_000);
    cleanupTimer.unref?.();

    await new Promise<void>((resolve, reject) => {
      let stderr = '';
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('Tempo limite ao abrir a janela de compartilhamento do Windows.'));
        }
      }, 15_000);

      child.stdout.on('data', (chunk: Buffer) => {
        if (!settled && chunk.toString('utf8').includes('SHARE_UI_OPENED')) {
          settled = true;
          clearTimeout(timer);
          resolve();
        }
      });

      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
      });

      child.on('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });

      child.on('exit', (code) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(stderr.trim() || `Falha ao abrir Windows Share (código ${code ?? 'desconhecido'}).`));
        }
      });
    });
  }
}
