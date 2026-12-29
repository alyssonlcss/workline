// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
export { HTML_EXPORT_SCRIPT } from './html-export-script.util';

export const HTML_EXPORT_CSS = `
  *, *::before, *::after { box-sizing: border-box; }
  :root { color-scheme: light; }
  html { scroll-behavior: smooth; scrollbar-width: none; -ms-overflow-style: none; }
  body {
    margin: 0; padding: 20px 52px 60px 28px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
    background: linear-gradient(180deg, #f5f4f0 0%, #efede8 100%);
    color: #0f172a; line-height: 1.45; font-variant-numeric: tabular-nums;
    scrollbar-width: none; -ms-overflow-style: none;
  }
  html::-webkit-scrollbar, body::-webkit-scrollbar { display: none; width: 0; height: 0; }
  *::-webkit-scrollbar { width: 6px; height: 6px; }
  *::-webkit-scrollbar-track { background: transparent; }
  *::-webkit-scrollbar-thumb { background: rgba(100, 116, 139, 0.32); border-radius: 999px; }
  *::-webkit-scrollbar-thumb:hover { background: rgba(37, 99, 235, 0.52); }
  .wl-page { max-width: 1120px; margin: 0 auto; display: grid; gap: 18px; }
  .wl-unified-card {
    border-radius: 16px; background: #ffffff; border: 1px solid #e2e8f0;
    box-shadow: 0 4px 20px rgba(15, 23, 42, 0.055); overflow: hidden;
  }
  .wl-hero {
    padding: 18px 22px; border-radius: 14px; background: linear-gradient(135deg, #ffffff 0%, #f8fbff 55%, #eff6ff 100%);
    border: 1px solid #e2e8f0; box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
  }
  .wl-unified-card > .wl-hero { border: none; border-radius: 0; box-shadow: none; border-bottom: 1px solid #e2e8f0; }
  .wl-unified-card > .wl-hero:only-child { border-bottom: none; }
  .wl-unified-card > #rpt-exec-summary, .wl-unified-card > #rpt-exec-summary-team { border: none; border-radius: 0; box-shadow: none; background: transparent; padding: 16px 22px 20px; }
  .wl-hero-brand { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
  .wl-hero-title { margin: 0; font-size: 1.38rem; font-weight: 800; letter-spacing: -0.025em; color: #0f172a; line-height: 1.1; }
  .wl-hero-sub { font-size: 0.76rem; color: #64748b; font-weight: 500; margin-top: 5px; }
  .wl-hero-sub strong { color: #334155; font-weight: 700; }
  .wl-hero-badge { font-size: 0.7rem; font-weight: 700; color: #1d4ed8; background: #dbeafe; border-radius: 999px; padding: 3px 10px; }
  .wl-hero-tag { font-size: 0.7rem; font-weight: 700; color: #334155; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 999px; padding: 4px 11px; }
  .sup-bar { background: #fff; border: 1px solid #bfdbfe; border-left: 4px solid #2563eb; border-radius: 12px; padding: 11px 15px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; box-shadow: 0 2px 10px rgba(37,99,235,0.06); }
  .sup-bar-info { display: flex; flex-direction: column; gap: 2px; }
  .sup-bar-info strong { font-size: 0.84rem; color: #1e3a8a; }
  .sup-bar-info span { font-size: 0.72rem; color: #64748b; }
  .sup-bar-ctrl { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .sup-select { padding: 6px 10px; border-radius: 8px; border: 1px solid #cbd5e1; background: #f8fafc; color: #0f172a; font-size: 0.8rem; font-weight: 700; min-width: 190px; cursor: pointer; }
  .sup-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 7px 14px; border-radius: 8px; border: none; background: #2563eb; color: #fff; font-size: 0.78rem; font-weight: 700; cursor: pointer; transition: background 0.15s, opacity 0.15s; white-space: nowrap; }
  .sup-btn:hover:not(:disabled) { background: #1d4ed8; }
  .sup-btn--ghost { background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; }
  .sup-btn--ghost:hover:not(:disabled) { background: #dbeafe; }
  .sup-btn:disabled { opacity: 0.45; cursor: not-allowed; }
  .wl-sh-bg { position: fixed; inset: 0; z-index: 999; background: rgba(15,23,42,0.48); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; padding: 14px; }
  .wl-sh-box { background: #fff; border-radius: 16px; border: 1px solid #e2e8f0; box-shadow: 0 20px 50px rgba(15,23,42,0.22); max-width: 410px; width: 100%; padding: 18px 20px; display: grid; gap: 12px; }
  .wl-sh-hd { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .wl-sh-hd strong { font-size: 0.94rem; color: #0f172a; }
  .wl-sh-x { width: 28px; height: 28px; border-radius: 8px; border: 1px solid #e2e8f0; background: #f8fafc; color: #475569; font-size: 1rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
  .wl-sh-file { background: #eff6ff; border: 1.5px dashed #60a5fa; border-radius: 10px; padding: 9px 12px; font-size: 0.74rem; color: #1e3a8a; line-height: 1.4; cursor: grab; user-select: none; }
  .wl-sh-file:active { cursor: grabbing; background: #dbeafe; }
  .wl-sh-file strong { display: block; font-size: 0.78rem; color: #1d4ed8; word-break: break-all; }
  .wl-sh-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .wl-sh-act { display: flex; align-items: center; justify-content: center; gap: 7px; padding: 10px 12px; border-radius: 10px; font-size: 0.8rem; font-weight: 700; text-decoration: none; cursor: pointer; border: 1px solid transparent; transition: filter 0.15s; }
  .wl-sh-act:hover { filter: brightness(0.96); }
  .wl-sh-wa { background: #dcfce7; color: #166534; border-color: #86efac; }
  .wl-sh-tm { background: #eef2ff; color: #3730a3; border-color: #c7d2fe; }
  .wl-sh-em { background: #eff6ff; color: #1e40af; border-color: #bfdbfe; }
  .wl-sh-cp { background: #f1f5f9; color: #334155; border-color: #cbd5e1; }
  .wl-sh-tip { font-size: 0.69rem; color: #64748b; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 7px 10px; line-height: 1.38; }
  .wl-sh-alert { background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%); border: 1px solid #f59e0b; border-left: 4px solid #d97706; border-radius: 10px; padding: 10px 12px; display: grid; gap: 6px; color: #78350f; font-size: 0.74rem; line-height: 1.42; }
  .wl-sh-alert-hd { display: flex; align-items: center; gap: 6px; font-size: 0.79rem; font-weight: 800; color: #92400e; }
  .wl-sh-steps { margin: 0; padding-left: 16px; display: grid; gap: 3px; font-size: 0.72rem; }
  .wl-sh-steps b { color: #78350f; }

  /* Card com degradê + borda afunilada no canto superior direito */
  .wl-card {
    position: relative; overflow: hidden; padding: 18px 20px; border-radius: 14px;
    background: #ffffff; border: 1px solid #e2e8f0;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04); display: grid; gap: 12px;
    content-visibility: auto; contain-intrinsic-size: auto 640px;
  }
  .wl-card--hit, .wl-card--miss { border-color: #bfdbfe; }
  .wl-card--miss { border-color: #fecdd3; }
  .wl-card--hit { background: radial-gradient(ellipse 55% 65% at 100% 0%, rgba(37,99,235,0.14) 0%, rgba(37,99,235,0.03) 45%, #fff 100%); }
  .wl-card--miss { background: radial-gradient(ellipse 55% 65% at 100% 0%, rgba(192,18,45,0.14) 0%, rgba(192,18,45,0.03) 45%, #fff 100%); }
  .wl-card--hit::before, .wl-card--miss::before, .opsum-kpi::before, .opsum-hero::before {
    content: ''; position: absolute; inset: -1px; border-top: 3.5px solid #2563eb; border-right: 3.5px solid #2563eb;
    border-top-right-radius: 13px; pointer-events: none;
    clip-path: polygon(100% 0, 0 0, 86% 3.5px, calc(100% - 3.5px) 14%, 100% 100%);
    -webkit-mask-image: radial-gradient(ellipse 115% 115% at 100% 0%, #000 0%, rgba(0,0,0,0.7) 52%, transparent 100%);
    mask-image: radial-gradient(ellipse 115% 115% at 100% 0%, #000 0%, rgba(0,0,0,0.7) 52%, transparent 100%);
  }
  .wl-card--miss::before, .opsum-kpi--miss::before, .opsum-hero--miss::before { border-top-color: #c0122d; border-right-color: #c0122d; }

  /* Painel Gerencial */
  .opsum-body { display: grid; grid-template-columns: 205px minmax(0, 1fr); gap: 14px; }
  .opsum-side { display: flex; flex-direction: column; gap: 10px; }
  .opsum-hero { position: relative; overflow: hidden; padding: 13px 14px; border-radius: 12px; border: 1px solid #bfdbfe; display: grid; gap: 6px; background: radial-gradient(ellipse 95% 115% at 100% 0%, rgba(37,99,235,0.2) 0%, #fff 75%); }
  .opsum-hero--miss { border-color: #fecdd3; background: radial-gradient(ellipse 95% 115% at 100% 0%, rgba(192,18,45,0.2) 0%, #fff 75%); }
  .opsum-lbl { font-size: 0.65rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; }
  .opsum-big { font-size: 1.7rem; font-weight: 800; line-height: 1.05; color: #1e40af; }
  .opsum-hero--miss .opsum-big { color: #9f1239; }
  .opsum-mini-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .opsum-mini { padding: 9px 10px; border-radius: 10px; background: #f8fafc; border: 1px solid #e2e8f0; display: grid; gap: 2px; }
  .opsum-mini--full { grid-column: 1 / -1; }
  .opsum-mini strong { font-size: 1rem; font-weight: 800; }
  .opsum-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .opsum-kpi { position: relative; overflow: hidden; text-decoration: none; color: inherit; padding: 10px 12px; border-radius: 11px; border: 1px solid #bfdbfe; background: radial-gradient(ellipse 95% 115% at 100% 0%, rgba(37,99,235,0.18) 0%, #fff 72%); display: flex; flex-direction: column; justify-content: space-between; gap: 6px; transition: transform 0.14s ease, box-shadow 0.14s ease; }
  .opsum-kpi:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(15,23,42,0.08); }
  .opsum-kpi--miss { border-color: #fecdd3; background: radial-gradient(ellipse 95% 115% at 100% 0%, rgba(192,18,45,0.18) 0%, #fff 72%); }
  .opsum-bar { display: flex; width: 100%; height: 5px; border-radius: 999px; overflow: hidden; background: #e2e8f0; gap: 1.5px; }
  .opsum-bar-b { background: linear-gradient(90deg, #3b82f6, #2563eb); }
  .opsum-bar-r { background: linear-gradient(90deg, #f43f5e, #c0122d); }
  .opsum-res-track { position: relative; width: 100%; height: 6px; border-radius: 999px; background: rgba(15,23,42,0.08); }
  .opsum-res-fill { height: 100%; border-radius: 999px; }
  .opsum-res-meta { position: absolute; top: -2px; bottom: -2px; width: 2px; border-radius: 1px; background: #0f172a; transform: translateX(-1px); }
  .is-hit { color: #1e40af; } .is-miss { color: #be123c; }

  /* Pills / Badges */
  .wl-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 9px; border-radius: 999px; font-size: 0.68rem; font-weight: 700; border: 1px solid transparent; white-space: nowrap; }
  .wl-pill--blue { background: #eff6ff; color: #1e40af; border-color: #93c5fd; }
  .wl-pill--red { background: #fff1f2; color: #9f1239; border-color: #fda4af; }
  .wl-pill--warn { background: #fff7ed; color: #c2410c; border-color: #fdba74; }
  .wl-pill--std { background: #f5f3ff; color: #6d28d9; border-color: #c4b5fd; }
  .wl-pill--muted { background: #f8fafc; color: #475569; border-color: #cbd5e1; }

  /* KPI Header & Bar Chart */
  .kpi-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 10px; }
  .kpi-title { margin: 0; font-size: 1.05rem; font-weight: 800; color: #0f172a; }
  .kpi-desc { margin: 3px 0 0; font-size: 0.74rem; color: #475569; }
  .kpi-chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .bar-row { display: grid; grid-template-columns: 20px 108px 1fr 56px; align-items: center; gap: 8px; margin: 3px 0; font-size: 0.76rem; }
  .bar-track { position: relative; height: 10px; border-radius: 999px; background: rgba(15,23,42,0.07); }
  .bar-fill { height: 100%; border-radius: 999px; }
  .bar-fill--good { background: linear-gradient(90deg, #3b82f6, #1d4ed8); }
  .bar-fill--avg { background: #64748b; }
  .bar-fill--bad { background: linear-gradient(90deg, #f43f5e, #c0122d); }
  .bar-meta-line { position: absolute; top: -3px; bottom: -3px; width: 2px; background: #0f172a; border-radius: 1px; }

  /* TaskTime stacked bar */
  .tt-bar { position: relative; display: flex; height: 12px; border-radius: 999px; overflow: hidden; background: #e2e8f0; }
  .tt-meta { position: absolute; left: 50%; top: 0; bottom: 0; width: 2px; background: #0f172a; }

  /* Equipe, Datas e OS */
  .team-block { border-top: 1px solid rgba(148,163,184,0.35); padding-top: 12px; display: grid; gap: 8px; }
  .team-block:first-child { border-top: none; padding-top: 0; }
  .team-head { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
  .team-name { font-size: 0.92rem; font-weight: 800; color: #0f172a; }
  .date-strip { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 6px 10px; margin-top: 8px; border-radius: 8px; border-left: 3.5px solid #c0122d; background: linear-gradient(90deg, rgba(192,18,45,0.095), rgba(192,18,45,0.02) 70%, transparent); }
  .date-strip--hit { border-left-color: #2563eb; background: linear-gradient(90deg, rgba(37,99,235,0.1), rgba(37,99,235,0.02) 70%, transparent); }
  .date-strip-lbl { font-size: 0.8rem; font-weight: 800; color: #9f1239; }
  .date-strip--hit .date-strip-lbl { color: #1e3a8a; }
  .ev-item { border-left: 3.5px solid #c0122d; border-radius: 8px 0 0 8px; border-bottom: 1px solid rgba(148,163,184,0.22); padding: 8px 6px 10px 12px; display: grid; gap: 6px; }
  .ev-item--yellow { border-left-color: #eab308; }
  .ev-item--green { border-left-color: #2563eb; }
  .ev-head { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
  .ev-os { font-size: 0.84rem; font-weight: 800; color: #0f172a; }
  .ev-os a { color: #1d4ed8; text-decoration: underline; }
  .ev-causa { margin: 0; font-size: 0.74rem; color: #475569; }
  .ev-alerts { margin: 0; padding: 0; list-style: none; display: grid; gap: 3px; }
  .ev-alert { font-size: 0.75rem; color: #1e293b; padding-left: 12px; position: relative; }
  .ev-alert::before { content: '•'; position: absolute; left: 2px; color: #c0122d; font-weight: 900; }
  .ev-alert strong { color: #b91c3a; }
  .ev-alert--warn::before, .ev-alert--warn strong { color: #b45309; }
  .ev-alert--blue::before, .ev-alert--blue strong { color: #1d4ed8; }
  .hl-min { font-weight: 800; color: #b91c3a; }

  /* Slim Connected Timeline */
  .tl-wrap { margin: 4px 0 6px; padding: 2px 2px 38px; overflow-x: auto; overflow-y: hidden; -webkit-overflow-scrolling: touch; }
  .tl-bar { display: flex; width: 100%; min-width: max-content; align-items: flex-end; }
  .tl-seg { position: relative; display: flex; flex-direction: column; gap: 6px; min-width: 82px; flex-shrink: 0; }
  .tl-top { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px; padding: 0 6px; white-space: nowrap; font-size: 0.7rem; font-weight: 700; }
  .tl-dur { font-size: 0.64rem; font-weight: 800; padding: 1px 6px; border-radius: 999px; }
  .tl-track { position: relative; height: 8px; width: 100%; }
  .tl-seg:first-child .tl-track { border-top-left-radius: 999px; border-bottom-left-radius: 999px; }
  .tl-seg:last-child .tl-track { border-top-right-radius: 999px; border-bottom-right-radius: 999px; }
  .tl-node { position: absolute; top: 50%; transform: translateY(-50%); width: 10px; height: 10px; border-radius: 999px; background: #fff; border: 2.5px solid #2563eb; box-shadow: 0 0 0 2px #fff; z-index: 3; }
  .tl-node--s { left: -5px; } .tl-seg:first-child .tl-node--s { left: 0; } .tl-node--e { right: 0; }
  .tl-mk { position: absolute; top: 100%; margin-top: 7px; display: flex; flex-direction: column; line-height: 1.15; white-space: nowrap; }
  .tl-mk::before { content: ''; position: absolute; top: -7px; left: 4px; width: 1px; height: 6px; background: #cbd5e1; }
  .tl-mk--s { left: -5px; } .tl-seg:first-child .tl-mk--s { left: 0; }
  .tl-mk--e { right: 0; align-items: flex-end; text-align: right; } .tl-mk--e::before { left: auto; right: 4px; }
  .tl-mk-l { font-size: 0.61rem; font-weight: 600; color: #64748b; }
  .tl-mk-t { font-size: 0.66rem; font-weight: 800; color: #0f172a; }
  .tl-mk-d { font-size: 0.58rem; color: #94a3b8; margin-left: 3px; }

  /* Botão Ver Mais & Bloco Recolhido */
  .btn-more { display: inline-flex; align-items: center; justify-content: center; justify-self: center; min-width: 220px; padding: 6px 22px; border-radius: 999px; border: 1px solid rgba(15,23,42,0.15); background: #eff6ff; color: #1e40af; font-size: 0.74rem; font-weight: 700; cursor: pointer; margin-top: 4px; }
  .clean-box { border: 1px solid #bfdbfe; border-left: 3.5px solid #2563eb; border-radius: 10px; padding: 8px 12px; background: #f8fbff; }
  .clean-btn { width: 100%; background: none; border: none; padding: 2px 0; cursor: pointer; display: flex; justify-content: space-between; align-items: center; font-size: 0.78rem; font-weight: 800; color: #1e40af; }
  .is-hidden { display: none !important; }

  /* Scorecard / Ranking */
  .sc-wrap { border-radius: 14px; border: 1px solid #cbd5e1; background: #fff; overflow-x: clip; }
  .sc-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 0.76rem; }
  .sc-table th { position: sticky; top: 0; z-index: 10; background: #f8fafc; color: #334155; font-size: 0.66rem; text-transform: uppercase; letter-spacing: 0.05em; padding: 9px 5px; border-bottom: 2px solid #cbd5e1; text-align: center; }
  .sc-table th:first-child { text-align: left; padding-left: 14px; border-top-left-radius: 14px; }
  .sc-table th:last-child { border-top-right-radius: 14px; }
  .sc-table td { padding: 7px 5px; text-align: center; border-bottom: 1px solid rgba(15,23,42,0.06); }
  .sc-table td:first-child { text-align: left; padding-left: 14px; font-weight: 700; }
  .sc-pts { display: block; font-size: 0.6rem; color: #64748b; }

  /* Action Plan */
  .ap-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(430px, 1fr)); gap: 12px; }
  .ap-item { border-left: 3.5px solid #d97706; border-radius: 8px 0 0 8px; padding: 7px 6px 8px 11px; border-bottom: 1px solid rgba(148,163,184,0.22); display: grid; gap: 4px; font-size: 0.74rem; }
  .ap-item--crit { border-left-color: #c0122d; }

  /* Smart Scroll TOC */
  .toc { position: fixed; right: 14px; top: 50%; transform: translateY(-50%); z-index: 99; display: flex; flex-direction: column; align-items: center; }
  .toc a { position: relative; padding: 9px 4px; display: flex; align-items: center; justify-content: center; text-decoration: none; }
  .toc-dot { width: 11px; height: 11px; border-radius: 50%; background: #94a3b8; border: 2px solid #fff; box-shadow: 0 0 0 1px rgba(37,99,235,0.25); transition: all 0.15s; }
  .toc a.aux .toc-dot { width: 10px; height: 4px; border-radius: 999px; background: #cbd5e1; }
  .toc a.active .toc-dot { background: #2563eb; transform: scale(1.4); }
  .toc a.aux.active .toc-dot { background: #334155; }
  .toc-tip { position: absolute; right: calc(100% + 8px); top: 50%; transform: translateY(-50%); background: rgba(30,64,175,0.88); color: #fff; font-size: 10px; font-weight: 700; line-height: 1.35; padding: 2px 8px; border-radius: 999px; white-space: nowrap; opacity: 0; pointer-events: none; transition: opacity 0.18s ease; backdrop-filter: blur(6px); }
  .toc a.aux .toc-tip { background: rgba(51,65,85,0.88); }
  .wl-card, .team-block, .ev-item, .ap-item { min-width: 0; }
  .team-block { content-visibility: auto; contain-intrinsic-size: auto 220px; }
  .ap-item { content-visibility: auto; contain-intrinsic-size: auto 120px; }
  .toc a.active .toc-tip { opacity: 0.42; }
  .toc:hover a.active .toc-tip, .toc a:hover .toc-tip { opacity: 1; }
  @media (max-width: 960px) {
    body { padding: 14px 14px 72px; overflow-x: clip; }
    .opsum-body { grid-template-columns: 1fr; }
    .opsum-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .sc-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }
    .sc-table th:first-child, .sc-table td:first-child { position: sticky; left: 0; z-index: 4; background: inherit; box-shadow: 2px 0 6px rgba(15,23,42,0.06); }
    .sc-table th:first-child { z-index: 12; background: #f8fafc; }
    /* Barra inferior horizontal inteligente no smartphone/tablet */
    .toc {
      position: fixed; left: 10px; right: 10px; bottom: 10px; top: auto; transform: none;
      flex-direction: row; align-items: center; justify-content: flex-start; gap: 5px;
      padding: 6px 8px; overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none;
      background: rgba(255, 255, 255, 0.95); backdrop-filter: blur(10px);
      border: 1px solid #cbd5e1; border-radius: 999px; box-shadow: 0 6px 20px rgba(15, 23, 42, 0.16);
    }
    .toc::-webkit-scrollbar { display: none; }
    .toc a { padding: 0; flex-shrink: 0; }
    .toc-dot { display: none; }
    .toc-tip {
      position: static; transform: none; opacity: 1; pointer-events: auto;
      background: #f1f5f9; color: #334155; font-size: 11px; padding: 4px 10px; border-radius: 999px;
    }
    .toc a.active .toc-tip { background: #1e40af; color: #ffffff; }
    .toc a.aux.active .toc-tip { background: #334155; color: #ffffff; }
  }
  @media (max-width: 640px) {
    body { padding: 10px 10px 72px; }
    .wl-hero { padding: 14px; }
    .wl-hero-title { font-size: 1.05rem; }
    .wl-card { padding: 13px 12px; border-radius: 12px; }
    .opsum-grid { grid-template-columns: 1fr; }
    .bar-row { grid-template-columns: 16px 82px 1fr 48px; gap: 5px; font-size: 0.7rem; }
    .ap-grid { grid-template-columns: 1fr; }
    .sup-bar-ctrl, .sup-select, .sup-btn { width: 100%; }
    .btn-more { min-width: 0; width: 100%; max-width: 280px; }
    .ev-item { padding: 7px 4px 9px 10px; }
  }
`;
