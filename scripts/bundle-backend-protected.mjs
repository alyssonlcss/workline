// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietario e confidencial. Uso nao autorizado e proibido.
//
// Empacota o backend para distribuicao portavel:
//  - server.cjs (todo o motor analitico, KPIs, Red Flags, Scorecard, Plano de Acao) -> compilado para V8 bytecode (.jsc via bytenode)
//  - puppeteer-automation.cjs e external-auth.cjs (modulos com page.evaluate) -> minificados sem bytenode,
//    pois bytenode remove o codigo fonte de funcoes e quebra Function.prototype.toString() no Puppeteer.

import path from 'node:path';
import { createRequire } from 'node:module';

const [, , backendSrcDir, outDistDir, toolsNodeModules] = process.argv;
if (!backendSrcDir || !outDistDir) {
  console.error('Uso: node bundle-backend-protected.mjs <backendDir> <outDistDir> [toolsNodeModules]');
  process.exit(1);
}

const require = createRequire(import.meta.url);
const esbuild = toolsNodeModules
  ? require(path.join(toolsNodeModules, 'esbuild'))
  : require('esbuild');

const sharedOpts = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  minify: true,
  legalComments: 'none',
  external: ['puppeteer'],
  absWorkingDir: backendSrcDir,
};

// 1. Modulos com page.evaluate() (mantidos como CJS minificado para preservar fn.toString())
await esbuild.build({
  ...sharedOpts,
  entryPoints: ['src/app/infrastructure/spotfire/puppeteer-spotfire-automation.ts'],
  outfile: path.join(outDistDir, 'puppeteer-automation.cjs'),
});

await esbuild.build({
  ...sharedOpts,
  entryPoints: ['src/app/infrastructure/incidence/external-auth.provider.ts'],
  outfile: path.join(outDistDir, 'external-auth.cjs'),
});

// 2. Core do servidor (100% da logica analitica/negocio -> sera compilado em server.jsc via bytenode)
const externalizePuppeteerPlugin = {
  name: 'externalize-puppeteer-evaluate-modules',
  setup(build) {
    build.onResolve({ filter: /puppeteer-spotfire-automation(\.js|\.ts)?$/ }, () => ({
      path: './puppeteer-automation.cjs',
      external: true,
    }));
    build.onResolve({ filter: /external-auth\.provider(\.js|\.ts)?$/ }, () => ({
      path: './external-auth.cjs',
      external: true,
    }));
  },
};

await esbuild.build({
  ...sharedOpts,
  entryPoints: ['src/main.ts'],
  outfile: path.join(outDistDir, 'server.cjs'),
  plugins: [externalizePuppeteerPlugin],
});
