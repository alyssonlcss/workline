// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.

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
    const supBar = document.querySelector('.sup-bar');
    const localPort = (supBar && supBar.getAttribute('data-local-port')) || '3001';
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

    function utf8ToBase64(str) {
      const bytes = new TextEncoder().encode(str);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 8192) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
      }
      return btoa(bin);
    }

    function wrapBase64(b64) {
      const out = [];
      for (let i = 0; i < b64.length; i += 76) out.push(b64.slice(i, i + 76));
      return out.join('\\r\\n');
    }

    function buildEmlBlob(subject, bodyText, fileName, htmlB64) {
      const boundary = '----=_WorkLinePart_' + Date.now();
      const subjB64 = utf8ToBase64(subject);
      const bodyB64 = wrapBase64(utf8ToBase64(bodyText));
      const attB64 = wrapBase64(htmlB64);
      const eml = [
        'X-Unsent: 1',
        'MIME-Version: 1.0',
        'Subject: =?UTF-8?B?' + subjB64 + '?=',
        'Content-Type: multipart/mixed; boundary="' + boundary + '"',
        '',
        '--' + boundary,
        'Content-Type: text/plain; charset="utf-8"',
        'Content-Transfer-Encoding: base64',
        '',
        bodyB64,
        '',
        '--' + boundary,
        'Content-Type: text/html; charset="utf-8"; name="' + fileName + '"',
        'Content-Transfer-Encoding: base64',
        'Content-Disposition: attachment; filename="' + fileName + '"',
        '',
        attB64,
        '',
        '--' + boundary + '--',
        ''
      ].join('\\r\\n');
      return new Blob([eml], { type: 'message/rfc822' });
    }

    function buildTeamSummaryInner(team, teamSum) {
      const hitScore = teamSum.score >= 85;
      const pctScore = Math.max(0, Math.min(100, Math.round((teamSum.score / 85) * 100)));
      const kpiCards = teamSum.kpis.map(c =>
        '<a href="#kpi-' + c.index + '" class="opsum-kpi ' + (c.hit ? '' : 'opsum-kpi--miss') + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><strong style="font-size:.76rem">' + escH(c.kpi) + '</strong><span class="wl-pill ' + (c.hit ? 'wl-pill--blue' : 'wl-pill--red') + '">' + (c.hit ? 'Na Meta' : 'Fora') + '</span></div>' +
          '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:6px"><strong style="font-size:1.15rem" class="' + (c.hit ? 'is-hit' : 'is-miss') + '">' + escH(c.valueText) + '</strong><span style="font-size:.66rem;color:#64748b;font-weight:700">Meta ' + escH(c.metaText) + '</span></div>' +
          (c.resultBarPct != null ? '<div class="opsum-res-track"><div class="' + (c.hit ? 'opsum-bar-b' : 'opsum-bar-r') + ' opsum-res-fill" style="width:' + c.resultBarPct + '%"></div><span class="opsum-res-meta" style="left:' + (c.metaLinePct ?? 50) + '%"></span></div>' : '') +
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
      const blob = new Blob([html], { type: 'text/html' });
      const file = typeof File === 'function' ? new File([blob], fileName, { type: 'text/html' }) : null;
      let cachedB64 = null;
      const getHtmlB64 = () => {
        if (!cachedB64) cachedB64 = utf8ToBase64(html);
        return cachedB64;
      };
      const offKpis = teamSum && teamSum.kpis ? teamSum.kpis.filter(k => !k.hit).map(k => k.kpi + ' ' + k.valueText) : [];
      const offStr = offKpis.length ? '\\nKPIs fora da meta: ' + offKpis.join(' · ') : '\\nTodos os KPIs na meta!';
      const summaryText = teamSum
        ? 'Relatório Individual — ' + team + '\\nScore: ' + teamSum.score.toFixed(1).replace('.', ',') + ' / 85 pts (' + teamSum.kpisHit + '/' + teamSum.totalKpis + ' KPIs na meta)' + offStr + '\\nArquivo: ' + fileName
        : 'Segue o relatório individual da equipe ' + team + ' (' + fileName + ').';
      return { html, getHtmlB64, blob, file, fileName, safeTeam, summaryText };
    }

    function triggerDownload(blob, fileName) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    }

    function flashLabel(el, text) {
      if (!el) return;
      const sp = el.querySelector('span');
      const orig = sp ? sp.textContent : el.textContent;
      if (sp) sp.textContent = text; else el.textContent = text;
      setTimeout(() => { if (sp) sp.textContent = orig; else el.textContent = orig; }, 3000);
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

    async function tryLocalWindowsNativeShare(title, pkg) {
      const ports = localPort === '3001' ? ['3001'] : [localPort, '3001'];
      const payload = JSON.stringify({
        title,
        text: pkg.summaryText,
        files: [{ name: pkg.fileName, contentBase64: pkg.getHtmlB64() }],
      });
      for (const p of ports) {
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const tid = ctrl ? setTimeout(() => ctrl.abort(), 2400) : null;
        try {
          const res = await fetch('http://127.0.0.1:' + p + '/api/reports/native-share', {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
            body: payload,
            signal: ctrl ? ctrl.signal : undefined,
          });
          if (tid) clearTimeout(tid);
          if (res && res.ok) {
            const data = await res.json().catch(() => ({}));
            if (data && data.ok) return true;
          }
        } catch {
          if (tid) clearTimeout(tid);
        }
      }
      return false;
    }

    function openShareModal(team, pkg) {
      const prev = document.getElementById('wl-share-modal');
      if (prev) prev.remove();
      const title = 'Relatório Individual — ' + team;
      const waUrl = 'whatsapp://send?text=' + encodeURIComponent(pkg.summaryText);
      const tmUrl = 'msteams://teams.microsoft.com/l/chat/0/0?message=' + encodeURIComponent(pkg.summaryText);
      const dragUrl = URL.createObjectURL(pkg.blob);
      const bg = document.createElement('div');
      bg.id = 'wl-share-modal';
      bg.className = 'wl-sh-bg';
      bg.setAttribute('data-supervisor-only', 'true');
      const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '') || window.innerWidth <= 960;
      const alertSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#d97706" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
      const tipHtml = isMobile
        ? '<div class="wl-sh-alert">' +
            '<div class="wl-sh-alert-hd">' + alertSvg + '<span>Abriu pelo WhatsApp? (Botões bloqueados)</span></div>' +
            '<div>O visualizador interno do WhatsApp bloqueia downloads e links desta tela. Para enviar o arquivo <b>' + escH(pkg.fileName) + '</b> para a equipe:</div>' +
            '<ol class="wl-sh-steps">' +
              '<li>Abra o app <b>Meus Arquivos / Files</b> do celular e localize este relatório;</li>' +
              '<li>Abra o arquivo escolhendo o <b>Google Chrome</b>;</li>' +
              '<li>Selecione a equipe e toque em <b>Compartilhar</b> (ou toque em <b>Abrir</b> no aviso de download → <b>⋮ → Compartilhar → WhatsApp</b>).</li>' +
            '</ol>' +
            '<div style="font-size:.7rem;border-top:1px dashed rgba(217,119,6,0.35);padding-top:5px"><b>Sem sair desta tela:</b> toque em <b>Copiar Resumo</b> acima e cole direto na conversa da equipe.</div>' +
          '</div>'
        : '<div class="wl-sh-tip"><strong>Dica no computador:</strong> <b>E-mail + Anexo</b> já abre o Outlook/Mail com o HTML anexado; para WhatsApp ou Teams, basta <b>arrastar o cartão azul</b> acima direto para a conversa.</div>';
      bg.innerHTML =
        '<div class="wl-sh-box" role="dialog" aria-modal="true">' +
          '<div class="wl-sh-hd"><strong>Compartilhar com ' + escH(team) + '</strong><button type="button" class="wl-sh-x" aria-label="Fechar">×</button></div>' +
          '<div class="wl-sh-file" id="wlDragFileCard" draggable="true" title="Arraste este cartão direto para o WhatsApp ou Teams">' +
            '<strong>' + escH(pkg.fileName) + ' (Salvo em Downloads)</strong>' +
            (isMobile
              ? 'Resumo já copiado! Se o download foi concluído, anexe este arquivo na conversa.'
              : 'No PC, você pode <b>arrastar este cartão azul</b> direto para a conversa do WhatsApp/Teams para anexar o arquivo na hora.') +
          '</div>' +
          '<div class="wl-sh-grid">' +
            '<a class="wl-sh-act wl-sh-wa" id="wlShWaBtn" href="' + waUrl + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>WhatsApp</a>' +
            '<a class="wl-sh-act wl-sh-tm" id="wlShTmBtn" href="' + tmUrl + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>Teams</a>' +
            '<button type="button" class="wl-sh-act wl-sh-em" id="wlShEmlBtn" title="Abre rascunho de e-mail já com o HTML anexado"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg><span>E-mail + Anexo</span></button>' +
            '<button type="button" class="wl-sh-act wl-sh-cp" id="wlShCopyBtn"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>Copiar Resumo</span></button>' +
          '</div>' +
          tipHtml +
        '</div>';
      const close = () => {
        setTimeout(() => URL.revokeObjectURL(dragUrl), 2000);
        bg.remove();
      };
      bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
      bg.querySelector('.wl-sh-x').addEventListener('click', close);

      const dragCard = bg.querySelector('#wlDragFileCard');
      dragCard.addEventListener('dragstart', (e) => {
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'copy';
          e.dataTransfer.setData('DownloadURL', 'application/octet-stream:' + pkg.fileName + ':' + dragUrl);
        }
      });

      bg.querySelector('#wlShWaBtn').addEventListener('click', () => copyTextFallback(pkg.summaryText));
      bg.querySelector('#wlShTmBtn').addEventListener('click', () => copyTextFallback(pkg.summaryText));

      const emlBtn = bg.querySelector('#wlShEmlBtn');
      emlBtn.addEventListener('click', () => {
        const emlBlob = buildEmlBlob(title, pkg.summaryText, pkg.fileName, pkg.getHtmlB64());
        triggerDownload(emlBlob, 'Enviar_Relatorio_' + pkg.safeTeam + '.eml');
        flashLabel(emlBtn, 'E-mail pronto!');
      });

      const cpBtn = bg.querySelector('#wlShCopyBtn');
      cpBtn.addEventListener('click', () => {
        copyTextFallback(pkg.summaryText);
        flashLabel(cpBtn, 'Copiado!');
      });
      document.body.appendChild(bg);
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

    if (shareBtn) {
      shareBtn.addEventListener('click', async function() {
        const team = sel.value;
        if (!team) return;
        const pkg = buildIndividualPackage(team);
        const title = 'Relatório Individual — ' + team;

        // 1. Web Share API nativa com MIME exato 'text/html' (permitido na safelist do Chromium em contextos seguros)
        if (navigator.share && pkg.file) {
          try {
            const can = typeof navigator.canShare !== 'function' || navigator.canShare({ files: [pkg.file] });
            if (can) {
              await navigator.share({ title, text: pkg.summaryText, files: [pkg.file] });
              triggerDownload(pkg.blob, pkg.fileName);
              flashLabel(shareBtn, 'Compartilhado!');
              return;
            }
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }

        // 2. Copia o resumo já na hora e baixa o HTML individual em Downloads
        copyTextFallback(pkg.summaryText);
        triggerDownload(pkg.blob, pkg.fileName);

        // 3. Ponte automática com o WorkLine Native Share (Windows WinRT) se estiver ativo na máquina local
        flashLabel(shareBtn, 'Preparando...');
        const nativeOk = await tryLocalWindowsNativeShare(title, pkg);
        if (nativeOk) {
          flashLabel(shareBtn, 'Compartilhado!');
          return;
        }

        // 4. Modal inteligente offline (E-mail .eml com anexo embutido + Arrastar arquivo p/ WhatsApp/Teams)
        openShareModal(team, pkg);
      });
    }
  })();
`;
