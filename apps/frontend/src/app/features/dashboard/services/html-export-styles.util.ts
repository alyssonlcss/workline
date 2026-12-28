// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

export const HTML_EXPORT_CSS = `
  *, *::before, *::after { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0; padding: 20px 28px 60px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
    background: linear-gradient(180deg, #f5f4f0 0%, #efede8 100%);
    color: #0f172a; line-height: 1.45; font-variant-numeric: tabular-nums;
  }
  .wl-page { max-width: 1120px; margin: 0 auto; display: grid; gap: 18px; }
  .wl-hero {
    padding: 18px 22px; border-radius: 14px; background: #ffffff;
    border: 1px solid #e2e8f0; border-left: 4px solid #1e40af;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
  }
  .wl-hero-title { margin: 0; font-size: 1.25rem; font-weight: 800; color: #0f172a; }
  .wl-hero-sub { font-size: 0.78rem; color: #475569; font-weight: 600; margin-top: 2px; }
  .wl-hero-badge { font-size: 0.7rem; font-weight: 800; color: #1e40af; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 999px; padding: 3px 11px; }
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
  .wl-sh-file { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 9px 12px; font-size: 0.74rem; color: #1e3a8a; line-height: 1.4; }
  .wl-sh-file strong { display: block; font-size: 0.78rem; color: #1d4ed8; word-break: break-all; }
  .wl-sh-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .wl-sh-act { display: flex; align-items: center; justify-content: center; gap: 7px; padding: 10px 12px; border-radius: 10px; font-size: 0.8rem; font-weight: 700; text-decoration: none; cursor: pointer; border: 1px solid transparent; transition: filter 0.15s; }
  .wl-sh-act:hover { filter: brightness(0.96); }
  .wl-sh-wa { background: #dcfce7; color: #166534; border-color: #86efac; }
  .wl-sh-tm { background: #eef2ff; color: #3730a3; border-color: #c7d2fe; }
  .wl-sh-em { background: #eff6ff; color: #1e40af; border-color: #bfdbfe; }
  .wl-sh-cp { background: #f1f5f9; color: #334155; border-color: #cbd5e1; }
  .wl-sh-tip { font-size: 0.69rem; color: #64748b; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 7px 10px; line-height: 1.38; }

  /* Card com degradê + borda afunilada no canto superior direito */
  .wl-card {
    position: relative; overflow: hidden; padding: 18px 20px; border-radius: 14px;
    background: #ffffff; border: 1px solid #e2e8f0;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04); display: grid; gap: 12px;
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
  .toc-tip { position: absolute; right: calc(100% + 10px); top: 50%; transform: translateY(-50%); background: #1e40af; color: #fff; font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 7px; white-space: nowrap; opacity: 0; pointer-events: none; transition: opacity 0.15s; }
  .toc a.aux .toc-tip { background: #334155; }
  .wl-card, .team-block, .ev-item, .ap-item { min-width: 0; }
  .toc a.active .toc-tip, .toc a:hover .toc-tip { opacity: 1; }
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

export const HTML_EXPORT_SCRIPT = `
  document.addEventListener('click', function(e) {
    const btn = e.target.closest('[data-toggle-target]');
    if (!btn) return;
    const target = document.getElementById(btn.getAttribute('data-toggle-target'));
    if (!target) return;
    const isHidden = target.classList.toggle('is-hidden');
    const openLabel = btn.getAttribute('data-open-label');
    const closeLabel = btn.getAttribute('data-close-label');
    if (openLabel && closeLabel) btn.textContent = isHidden ? openLabel : closeLabel;
  });
  (function() {
    const links = Array.from(document.querySelectorAll('.toc a[href^="#"]'));
    if (!links.length) return;
    const items = links.map(a => ({ a, el: document.getElementById(a.getAttribute('href').slice(1)) })).filter(x => x.el);
    function update() {
      const y = window.innerHeight * 0.28;
      let active = items[0];
      for (const it of items) { if (it.el.getBoundingClientRect().top <= y) active = it; }
      items.forEach(it => it.a.classList.toggle('active', it === active));
      if (active && window.innerWidth <= 960) {
        active.a.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }
    window.addEventListener('scroll', update, { passive: true });
    update();
  })();
  (function() {
    const sel = document.getElementById('wlTeamSelect');
    const shareBtn = document.getElementById('wlTeamShareBtn');
    const dlBtn = document.getElementById('wlTeamExportBtn');
    if (!sel || (!shareBtn && !dlBtn)) return;
    const escH = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    let allSummaries = {};
    try {
      const rawSum = document.getElementById('wl-team-summaries');
      if (rawSum) allSummaries = JSON.parse(rawSum.textContent || '{}');
    } catch {}

    const heroTitleEl = document.querySelector('.wl-hero-title');
    const scTitleEl = document.querySelector('#rpt-scorecard .kpi-title');
    const origHeroTitle = heroTitleEl ? heroTitleEl.textContent : '';
    const origScTitle = scTitleEl ? scTitleEl.textContent : '';

    function buildTeamSummaryInner(team, teamSum) {
      const hitScore = teamSum.score >= 85;
      const pctScore = Math.max(0, Math.min(100, Math.round((teamSum.score / 85) * 100)));
      const kpiCards = teamSum.kpis.map(c =>
        '<a href="#kpi-' + c.index + '" class="opsum-kpi ' + (c.hit ? '' : 'opsum-kpi--miss') + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><strong style="font-size:.76rem">' + escH(c.kpi) + '</strong><span class="wl-pill ' + (c.hit ? 'wl-pill--blue' : 'wl-pill--red') + '">' + (c.hit ? 'Na Meta' : 'Fora') + '</span></div>' +
          '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:6px"><strong style="font-size:1.15rem" class="' + (c.hit ? 'is-hit' : 'is-miss') + '">' + escH(c.valueText) + '</strong><span style="font-size:.66rem;color:#64748b;font-weight:700">Meta ' + escH(c.metaText) + '</span></div>' +
          (c.ptsText ? '<div style="font-size:.64rem;color:#475569;padding-top:4px;border-top:1px dashed rgba(148,163,184,0.35)">Pontuação: <strong>' + escH(c.ptsText) + '</strong></div>' : '') +
        '</a>'
      ).join('');
      return (
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding-bottom:8px;border-bottom:1px solid #f1f5f9">' +
          '<div><strong style="font-size:.92rem">Painel Gerencial Operacional — ' + escH(team) + '</strong>' + (teamSum.days ? '<span style="font-size:.73rem;color:#64748b;margin-left:8px">' + teamSum.days + (teamSum.days === 1 ? ' dia avaliado' : ' dias avaliados') + '</span>' : '') + '</div>' +
          '<span class="wl-pill ' + (hitScore ? 'wl-pill--blue' : 'wl-pill--red') + '">' + (hitScore ? 'Score na Meta (≥85 pts)' : 'Score Abaixo da Meta (85 pts)') + '</span>' +
        '</div>' +
        '<div class="opsum-body">' +
          '<div class="opsum-side">' +
            '<div class="opsum-hero ' + (hitScore ? '' : 'opsum-hero--miss') + '">' +
              '<span class="opsum-lbl">Score da Equipe (Meta 85 pts)</span>' +
              '<div style="display:flex;justify-content:space-between;align-items:baseline"><span class="opsum-big">' + teamSum.score.toFixed(1).replace('.', ',') + '</span><span style="font-size:.78rem;font-weight:700;color:#475569">/ 85 pts</span></div>' +
              '<div class="opsum-bar" style="height:7px"><div class="opsum-bar-b" style="width:' + pctScore + '%"></div><div class="opsum-bar-r" style="width:' + (100 - pctScore) + '%"></div></div>' +
            '</div>' +
            '<div class="opsum-mini-grid">' +
              '<div class="opsum-mini"><span class="opsum-lbl">KPIs na Meta</span><strong class="' + (teamSum.kpisHit >= teamSum.totalKpis / 2 ? 'is-hit' : 'is-miss') + '">' + teamSum.kpisHit + '/' + teamSum.totalKpis + '</strong></div>' +
              '<div class="opsum-mini"><span class="opsum-lbl">Fora da Meta</span><strong class="' + (teamSum.totalKpis - teamSum.kpisHit === 0 ? 'is-hit' : 'is-miss') + '">' + (teamSum.totalKpis - teamSum.kpisHit) + '</strong></div>' +
              (teamSum.rank ? '<div class="opsum-mini opsum-mini--full"><span class="opsum-lbl">Posição na Base</span><strong class="' + (hitScore ? 'is-hit' : 'is-miss') + '">#' + teamSum.rank + 'º lugar</strong></div>' : '') +
            '</div>' +
          '</div>' +
          '<div class="opsum-grid">' + kpiCards + '</div>' +
        '</div>'
      );
    }

    function applyTeamView(team) {
      const oldPreview = document.getElementById('rpt-exec-summary-team');
      if (oldPreview) oldPreview.remove();
      const baseExec = document.getElementById('rpt-exec-summary');
      const devSupCols = document.querySelectorAll('#rpt-deviations [data-supervisor-only]');

      if (!team) {
        if (baseExec) baseExec.classList.remove('is-hidden');
        devSupCols.forEach(el => el.classList.remove('is-hidden'));
        document.querySelectorAll('[data-team]').forEach(el => el.classList.remove('is-hidden'));
        document.querySelectorAll('section.wl-card').forEach(sec => sec.classList.remove('is-hidden'));
        document.querySelectorAll('.toc a[href^="#"]').forEach(a => a.classList.remove('is-hidden'));
        if (heroTitleEl) heroTitleEl.textContent = origHeroTitle;
        if (scTitleEl) scTitleEl.textContent = origScTitle;
        return;
      }

      if (baseExec) baseExec.classList.add('is-hidden');
      devSupCols.forEach(el => el.classList.add('is-hidden'));
      document.querySelectorAll('[data-team]').forEach(el => {
        el.classList.toggle('is-hidden', el.getAttribute('data-team') !== team);
      });
      document.querySelectorAll('section.wl-card').forEach(sec => {
        if (sec.id === 'rpt-exec-summary') return;
        const hasMatch = sec.querySelector('[data-team="' + CSS.escape(team) + '"]');
        sec.classList.toggle('is-hidden', !hasMatch);
      });

      const teamSum = allSummaries[team];
      if (teamSum && teamSum.kpis && teamSum.kpis.length) {
        const sec = document.createElement('section');
        sec.className = 'wl-card';
        sec.id = 'rpt-exec-summary-team';
        sec.setAttribute('data-team', team);
        sec.innerHTML = buildTeamSummaryInner(team, teamSum);
        const anchor = baseExec || document.querySelector('.sup-bar') || document.querySelector('.wl-hero');
        if (anchor) anchor.insertAdjacentElement('afterend', sec);
      }

      document.querySelectorAll('.toc a[href^="#"]').forEach(a => {
        const id = a.getAttribute('href').slice(1);
        if (id === 'rpt-exec-summary') {
          a.classList.toggle('is-hidden', !document.getElementById('rpt-exec-summary-team'));
        } else {
          const target = document.getElementById(id);
          a.classList.toggle('is-hidden', !target || target.classList.contains('is-hidden'));
        }
      });
      if (heroTitleEl) heroTitleEl.textContent = origHeroTitle + ' · ' + team;
      if (scTitleEl) scTitleEl.textContent = 'Scorecard Individual — ' + team;
    }

    sel.addEventListener('change', function() {
      const dis = !sel.value;
      if (shareBtn) shareBtn.disabled = dis;
      if (dlBtn) dlBtn.disabled = dis;
      applyTeamView(sel.value);
    });

    function buildIndividualPackage(team) {
      const teamSum = allSummaries[team] || null;
      const clone = document.documentElement.cloneNode(true);
      clone.querySelectorAll('[data-supervisor-only]').forEach(el => el.remove());
      const prevTeamSum = clone.querySelector('#rpt-exec-summary-team');
      if (prevTeamSum) prevTeamSum.remove();
      clone.querySelectorAll('[data-team]').forEach(el => {
        if (el.getAttribute('data-team') !== team) el.remove();
        else el.classList.remove('is-hidden');
      });
      clone.querySelectorAll('section.wl-card').forEach(sec => {
        if (sec.querySelectorAll('[data-team]').length === 0) sec.remove();
        else sec.classList.remove('is-hidden');
      });

      if (teamSum && teamSum.kpis && teamSum.kpis.length) {
        const sec = document.createElement('section');
        sec.className = 'wl-card';
        sec.id = 'rpt-exec-summary';
        sec.setAttribute('data-team', team);
        sec.innerHTML = buildTeamSummaryInner(team, teamSum);
        const heroEl = clone.querySelector('.wl-hero');
        if (heroEl) heroEl.insertAdjacentElement('afterend', sec);
      }

      clone.querySelectorAll('.toc a[href^="#"]').forEach(a => {
        const id = a.getAttribute('href').slice(1);
        if (!clone.querySelector('#' + CSS.escape(id))) a.remove();
        else a.classList.remove('is-hidden');
      });
      const h1 = clone.querySelector('.wl-hero-title');
      if (h1) h1.textContent = 'Relatório Individual — ' + team;
      const badge = clone.querySelector('.wl-hero-badge');
      if (badge) badge.textContent = 'WorkLine · Relatório da Equipe';
      const scTitle = clone.querySelector('#rpt-scorecard .kpi-title');
      if (scTitle) scTitle.textContent = 'Scorecard Individual — ' + team;
      const titleEl = clone.querySelector('title');
      if (titleEl) titleEl.textContent = 'Relatório ' + team + ' — WorkLine';
      const html = '<!DOCTYPE html>\\n' + clone.outerHTML;
      const safeTeam = team.replace(/[^A-Za-z0-9_-]+/g, '_');
      const fileName = 'Relatorio_' + safeTeam + '.html';
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const file = typeof File === 'function' ? new File([blob], fileName, { type: 'text/html;charset=utf-8' }) : null;
      const offKpis = teamSum && teamSum.kpis ? teamSum.kpis.filter(k => !k.hit).map(k => k.kpi + ' ' + k.valueText) : [];
      const offStr = offKpis.length ? '\\nKPIs fora da meta: ' + offKpis.join(' · ') : '\\nTodos os KPIs na meta!';
      const summaryText = teamSum
        ? 'Relatório Individual — ' + team + '\\nScore: ' + teamSum.score.toFixed(1).replace('.', ',') + ' / 85 pts (' + teamSum.kpisHit + '/' + teamSum.totalKpis + ' KPIs na meta)' + offStr + '\\nArquivo: ' + fileName
        : 'Segue o relatório individual da equipe ' + team + ' (' + fileName + ').';
      return { blob, file, fileName, summaryText };
    }

    function triggerDownload(blob, fileName) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }

    function flashLabel(el, text) {
      if (!el) return;
      const sp = el.querySelector('span');
      const orig = sp ? sp.textContent : el.textContent;
      if (sp) sp.textContent = text; else el.textContent = text;
      setTimeout(() => { if (sp) sp.textContent = orig; else el.textContent = orig; }, 3000);
    }

    if (dlBtn) {
      dlBtn.addEventListener('click', function() {
        const team = sel.value;
        if (!team) return;
        const pkg = buildIndividualPackage(team);
        triggerDownload(pkg.blob, pkg.fileName);
        flashLabel(dlBtn, 'Baixado!');
      });
    }

    function copyTextFallback(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).catch(() => copyExec(text));
      }
      return copyExec(text);
    }

    function copyExec(text) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch {}
      document.body.removeChild(ta);
    }

    function openShareModal(team, pkg) {
      const prev = document.getElementById('wl-share-modal');
      if (prev) prev.remove();
      const title = 'Relatório Individual — ' + team;
      const waUrl = 'whatsapp://send?text=' + encodeURIComponent(pkg.summaryText);
      const tmUrl = 'msteams://teams.microsoft.com/l/chat/0/0?message=' + encodeURIComponent(pkg.summaryText);
      const emUrl = 'mailto:?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(pkg.summaryText);
      const bg = document.createElement('div');
      bg.id = 'wl-share-modal';
      bg.className = 'wl-sh-bg';
      bg.setAttribute('data-supervisor-only', 'true');
      bg.innerHTML =
        '<div class="wl-sh-box" role="dialog" aria-modal="true">' +
          '<div class="wl-sh-hd"><strong>Compartilhar com ' + escH(team) + '</strong><button type="button" class="wl-sh-x" aria-label="Fechar">×</button></div>' +
          '<div class="wl-sh-file"><strong>' + escH(pkg.fileName) + '</strong>Arquivo salvo em Downloads. Escolha o aplicativo abaixo e anexe o HTML baixado na conversa.</div>' +
          '<div class="wl-sh-grid">' +
            '<a class="wl-sh-act wl-sh-wa" href="' + waUrl + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>WhatsApp</a>' +
            '<a class="wl-sh-act wl-sh-tm" href="' + tmUrl + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>Teams</a>' +
            '<a class="wl-sh-act wl-sh-em" href="' + emUrl + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>E-mail</a>' +
            '<button type="button" class="wl-sh-act wl-sh-cp" id="wlShCopyBtn"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>Copiar Resumo</span></button>' +
          '</div>' +
          '<div class="wl-sh-tip"><strong>No celular (WhatsApp):</strong> o visualizador interno bloqueia links e downloads. Para exportar o HTML individual no celular, abra o arquivo pelo app <strong>Meus Arquivos / Files</strong> usando o <strong>Chrome</strong> (ou use no computador). Aqui dentro, <strong>Copiar Resumo</strong> funciona normalmente.</div>' +
        '</div>';
      const close = () => bg.remove();
      bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
      bg.querySelector('.wl-sh-x').addEventListener('click', close);
      const cpBtn = bg.querySelector('#wlShCopyBtn');
      cpBtn.addEventListener('click', () => {
        copyTextFallback(pkg.summaryText);
        flashLabel(cpBtn, 'Copiado!');
      });
      document.body.appendChild(bg);
    }

    if (shareBtn) {
      shareBtn.addEventListener('click', async function() {
        const team = sel.value;
        if (!team) return;
        const pkg = buildIndividualPackage(team);
        const title = 'Relatório Individual — ' + team;
        if (navigator.share && pkg.file) {
          try {
            if (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [pkg.file] })) {
              await navigator.share({ title, text: pkg.summaryText, files: [pkg.file] });
              flashLabel(shareBtn, 'Compartilhado!');
              return;
            }
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
        triggerDownload(pkg.blob, pkg.fileName);
        openShareModal(team, pkg);
      });
    }
  })();
`;
