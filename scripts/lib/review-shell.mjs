import fs from 'node:fs';

const SHELL_CSS_PARTS = Object.freeze([
  'shell/shell-base.css',
  'shell/shell-stages.css',
  'shell/shell-rail.css',
  'shell/shell-features.css',
  'shell/shell-client.css',
]);

const SHELL_CLIENT_PARTS = Object.freeze([
  'shell/core.js',
  'shell/viewport-site.js',
  'shell/tune-mood.js',
  'shell/layers-harness.js',
  'shell/rounds-curtain.js',
  'shell/remix-compare.js',
  'shell/notes-round.js',
  'shell/focal.js',
  'shell/compass.js',
  'shell/scrubber.js',
  'shell/events-boot.js',
]);

export function loadReviewProtocolBrowserSource() {
  const src = fs.readFileSync(new URL('./review-protocol.mjs', import.meta.url), 'utf8');
  return src.replace(/^export\s+(?=(?:const|function)\b)/gm, '');
}

export function loadShellCssBundle() {
  return SHELL_CSS_PARTS.map((rel) => fs.readFileSync(new URL(`./${rel}`, import.meta.url), 'utf8')).join('\n\n');
}

export function loadShellClientBundle() {
  const protocol = loadReviewProtocolBrowserSource();
  const body = SHELL_CLIENT_PARTS.map((rel) => fs.readFileSync(new URL(`./${rel}`, import.meta.url), 'utf8')).join('\n\n');
  return `(() => {\n${protocol}\n\n${body}\n})();\n`;
}

export function loadClientModeBundle() {
  const protocol = loadReviewProtocolBrowserSource();
  const raw = fs.readFileSync(new URL('./review-client-mode.js', import.meta.url), 'utf8');
  return raw.replace('(() => {', () => `(() => {\n${protocol}\n`);
}

const SHELL_CSS = loadShellCssBundle();
const CLIENT_SHELL_CSS = SHELL_CSS.replace(/\/\*[\s\S]*?\*\//g, '');
const SHELL_CLIENT_JS = loadShellClientBundle();
const CLIENT_MODE_JS = loadClientModeBundle();
const safeInlineJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

export function safeShellPath(value) {
  const raw = String(value ?? '/').trim();
  if (!raw || raw.includes('\\') || raw.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) return '/';
  const noHash = raw.split('#')[0];
  const candidate = noHash.startsWith('/') ? noHash : `/${noHash}`;
  let parsed;
  try {
    parsed = new URL(candidate, 'http://127.0.0.1');
  } catch {
    return '/';
  }
  if (parsed.origin !== 'http://127.0.0.1') return '/';
  const pathname = parsed.pathname;
  if (pathname.startsWith('//') || /^\/__review(?:\/|$)/i.test(pathname)) return '/';
  const cleanPath = /^\/(?:index\.html?)?$/i.test(pathname) ? '/' : pathname;
  return `${cleanPath}${parsed.search}`;
}

const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const VALID_STRESS = new Set(['real', 'long-copy', 'short-copy', 'no-media', 'many-items', 'empty']);

export function normalizeClientLang(raw) {
  return String(raw ?? '').trim().toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

export function renderClientAccessDeniedPage({ lang = 'en' } = {}) {
  const l = normalizeClientLang(lang);
  const copy = l === 'fr'
    ? {
      title: 'Accès requis',
      heading: 'Lien de revue non autorisé',
      body: 'Ce lien de revue est incomplet ou expiré. Demandez un nouveau lien d\'aperçu à votre designer.',
    }
    : {
      title: 'Access required',
      heading: 'Review link required',
      body: 'This review link is missing a valid access token or has expired. Ask your designer for a fresh preview link.',
    };
  return `<!doctype html>
<html lang="${l}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escHtml(copy.title)}</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px;
      background: #09090b; color: #f4f4f5;
      font: 400 15px/1.55 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    main {
      max-width: 420px; width: 100%; padding: 28px; border-radius: 14px;
      background: #16161a; border: 1px solid rgba(255, 255, 255, 0.12);
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
    }
    h1 { margin: 0 0 10px; font-size: 19px; font-weight: 600; letter-spacing: -0.01em; }
    p { margin: 0; color: #a1a1aa; font-size: 14px; }
  </style>
</head>
<body>
  <main role="main">
    <h1>${escHtml(copy.heading)}</h1>
    <p>${escHtml(copy.body)}</p>
  </main>
</body>
</html>`;
}

function renderClientReviewShell({ path: targetPath, width, dual, view, density, lang }) {
  const initLang = normalizeClientLang(lang);
  const initView = view === 'site' ? 'site' : 'page';
  const initDensity = ['1440', '390', 'both'].includes(String(density)) ? String(density) : '1440';
  const isDual = Boolean(dual);
  const w = Number(width) === 390 ? 390 : 1440;
  const fr = initLang === 'fr';
  const config = {
    path: targetPath,
    width: w,
    dual: isDual,
    view: initView,
    density: initDensity,
    reviewMode: 'client',
    clientMode: true,
    lang: initLang,
  };
  return `<!doctype html>
<html lang="${initLang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${fr ? 'Revue du site' : 'Site review'} · ${escHtml(targetPath)}</title>
  <style>
${CLIENT_SHELL_CSS}
    :root { --br-frame-width: ${w}px; }
  </style>
</head>
<body data-rail="open" data-view="${initView}" data-review-mode="client" data-client-mode="true" data-lang="${initLang}">
  <header class="bar bar--client" role="banner">
    <div class="bar-left">
      <span class="sse-dot" id="sse-dot" data-sse="live" title="${fr ? 'Connecté' : 'Connected'}"></span>
      <span class="brand-title" id="client-brand">${fr ? 'Revue du site' : 'Site review'}</span>
      <div class="seg" role="group" aria-label="${fr ? 'Vue' : 'View'}">
        <button type="button" class="wbtn" id="view-page-btn" aria-pressed="${initView === 'page'}">Page</button>
        <button type="button" class="wbtn" id="view-site-btn" aria-pressed="${initView === 'site'}">Site</button>
      </div>
      <button type="button" class="route" id="route-label" aria-expanded="false" aria-controls="route-pop" title="${fr ? 'Changer de page' : 'Switch page'}">${escHtml(targetPath)}</button>
    </div>
    <div class="bar-center">
      <div class="seg" id="page-vp-seg" role="group" aria-label="${fr ? 'Format d\'affichage' : 'Preview size'}" ${initView === 'site' ? 'hidden' : ''}>
        <button type="button" class="wbtn" id="dual-btn" aria-pressed="${isDual}">${fr ? 'Les deux' : 'Both'}</button>
        <button type="button" class="wbtn" id="desktop-btn" aria-pressed="${!isDual && w === 1440}">${fr ? 'Ordinateur' : 'Desktop'}</button>
        <button type="button" class="wbtn" id="phone-btn" aria-pressed="${!isDual && w === 390}">${fr ? 'Téléphone' : 'Phone'}</button>
      </div>
      <div class="seg" id="site-density-seg" role="group" aria-label="${fr ? 'Aperçus du site' : 'Site preview size'}" ${initView === 'site' ? '' : 'hidden'}>
        <button type="button" class="wbtn" data-density="1440" aria-pressed="${initDensity === '1440'}">${fr ? 'Ordinateur' : 'Desktop'}</button>
        <button type="button" class="wbtn" data-density="390" aria-pressed="${initDensity === '390'}">${fr ? 'Téléphone' : 'Phone'}</button>
        <button type="button" class="wbtn" data-density="both" aria-pressed="${initDensity === 'both'}">${fr ? 'Les deux' : 'Both'}</button>
      </div>
    </div>
    <div class="bar-right">
      <div class="seg" id="lang-seg" role="group" aria-label="${fr ? 'Langue' : 'Language'}">
        <button type="button" class="wbtn" id="lang-en-btn" data-lang="en" aria-pressed="${initLang === 'en'}">EN</button>
        <button type="button" class="wbtn" id="lang-fr-btn" data-lang="fr" aria-pressed="${initLang === 'fr'}">FR</button>
      </div>
      <button type="button" class="tbtn" id="rail-toggle" aria-expanded="true" aria-controls="inspector-rail">${fr ? 'Retours' : 'Feedback'}</button>
      <button type="button" class="btn btn--send" id="dock-send" data-has-unsent="false"><span id="dock-send-label">${fr ? 'Envoyer' : 'Send feedback'}</span> <span class="badge" id="dock-unsent" hidden>0</span></button>
    </div>
  </header>

  <div class="pop pop--left" id="route-pop" hidden>
    <h3 id="route-pop-title">${fr ? 'Changer de page' : 'Switch page'}</h3>
    <input type="search" class="input" id="route-search" placeholder="${fr ? 'Filtrer les pages...' : 'Filter pages...'}" aria-label="${fr ? 'Filtrer les pages...' : 'Filter pages...'}" hidden>
    <ul class="pop-list" id="route-list"><li><span class="size">${fr ? 'Chargement des pages...' : 'Loading pages...'}</span></li></ul>
  </div>

  <div class="workspace">
    <div class="stage-col" id="stage-col">
      <main class="stage" id="stage">
        <div class="stage-recovery" id="stage-recovery" role="alert" hidden>
          <div class="stage-recovery__body">
            <strong class="stage-recovery__title" id="stage-recovery-title">Proxy error</strong>
            <span class="stage-recovery__detail" id="stage-recovery-detail"></span>
          </div>
          <button type="button" class="btn btn--sm btn--primary" id="stage-recovery-retry">Retry now</button>
        </div>
        <div class="stage-fit" id="stage-fit" ${isDual || initView === 'site' ? 'hidden' : ''}>
          <div class="frame-wrap" id="frame-wrap">
            <iframe id="review-frame" title="${fr ? 'Aperçu de la page' : 'Page preview'}" src="${isDual || initView === 'site' ? 'about:blank' : escHtml(targetPath)}"></iframe>
          </div>
        </div>

        <div class="dual-stage" id="dual-stage" ${isDual && initView !== 'site' ? '' : 'hidden'}>
          <div class="dual-pane" id="pane-desktop" data-active="true">
            <div class="dual-pane__head"><span id="pane-desktop-label">${fr ? 'Ordinateur' : 'Desktop'}</span><span id="dual-desk-scale"></span></div>
            <div class="dual-desktop-fit" id="dual-desktop-fit">
              <div class="dual-desktop-inner" id="dual-desktop-inner">
                <iframe id="dual-frame-desktop" title="${fr ? 'Aperçu ordinateur' : 'Desktop preview'}" src="${isDual && initView !== 'site' ? escHtml(targetPath) : 'about:blank'}"></iframe>
              </div>
            </div>
          </div>
          <div class="dual-pane dual-phone" id="pane-phone" data-active="false">
            <div class="dual-pane__head"><span id="pane-phone-label">${fr ? 'Téléphone' : 'Phone'}</span><span id="dual-phone-scale"></span></div>
            <div class="dual-phone-fit" id="dual-phone-fit">
              <div class="dual-phone-inner" id="dual-phone-inner">
                <iframe id="dual-frame-phone" title="${fr ? 'Aperçu téléphone' : 'Phone preview'}" src="${isDual && initView !== 'site' ? escHtml(targetPath) : 'about:blank'}"></iframe>
              </div>
            </div>
          </div>
        </div>

        <section class="site-stage" id="site-stage" aria-label="${fr ? 'Aperçu des pages du site' : 'Site pages overview'}" ${initView === 'site' ? '' : 'hidden'}>
          <div class="site-head">
            <div class="site-filters" role="group" aria-label="${fr ? 'Filtrer les pages' : 'Filter pages'}">
              <button type="button" class="vbtn" data-site-filter="all" aria-pressed="true"><span id="site-filter-all-label">${fr ? 'Toutes' : 'All'}</span> <span id="site-count-all">0</span></button>
              <button type="button" class="vbtn" data-site-filter="notes" aria-pressed="false"><span id="site-filter-notes-label">${fr ? 'Avec notes' : 'With notes'}</span> <span id="site-count-notes">0</span></button>
              <span class="size" id="site-summary" style="margin-left:6px;">${fr ? 'Chargement des pages...' : 'Loading pages...'}</span>
            </div>
            <div class="site-actions">
              <button type="button" class="btn btn--sm btn--primary" id="site-note-btn">${fr ? '+ Note générale' : '+ Site note'}</button>
            </div>
          </div>
          <div class="site-grid" id="site-grid" data-density="${initDensity}"></div>
        </section>
      </main>

      <div class="mode-pill" id="mode-pill" role="toolbar" aria-label="${fr ? 'Outils de commentaire' : 'Review tools'}" ${initView === 'site' ? 'hidden' : ''}>
        <button type="button" class="mbtn" id="client-pick-btn" data-cmd="pick" aria-pressed="false">${fr ? 'Commenter' : 'Comment'}</button>
        <button type="button" class="mbtn" id="client-copy-btn" data-cmd="copy-edit" aria-pressed="false">${fr ? 'Suggérer un texte' : 'Suggest copy edit'}</button>
        <span class="pane-chip" id="mode-hint" hidden></span>
      </div>
    </div>

    <aside class="inspector-rail inspector-rail--client" id="inspector-rail" aria-label="${fr ? 'Panneau de retours' : 'Feedback panel'}">
      <div class="client-rail-head">
        <span class="client-rail-title" id="client-rail-title">${fr ? 'Retours' : 'Feedback'}</span>
        <span class="badge" id="dock-count">0</span>
      </div>
      <section class="rail-pane" id="pane-notes">
        <div class="rail-scroll">
          <div class="card" id="comment-composer" hidden>
            <div class="row-between">
              <span class="sec-title" id="comment-composer-title" style="color:#fcd34d;">${fr ? 'Nouveau commentaire' : 'New comment'}</span>
              <button type="button" class="btn btn--sm btn--ghost" id="comment-cancel">${fr ? 'Annuler' : 'Cancel'}</button>
            </div>
            <div class="size" id="comment-target" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></div>
            <textarea class="input" id="comment-text" rows="3" placeholder="${fr ? 'Écrivez votre commentaire ici...' : 'Write your feedback here...'}"></textarea>
            <div class="row-between" style="justify-content:flex-end;">
              <button type="button" class="btn btn--sm btn--primary" id="comment-save">${fr ? 'Enregistrer' : 'Save comment'}</button>
            </div>
          </div>

          <div class="sec">
            <div class="note-list" id="notes-list"><div class="empty-hint">${fr ? 'Aucun retour pour le moment. Cliquez sur Commenter ou Suggérer un texte ci-dessous pour annoter directement la page.' : 'No comments yet. Click Comment or Suggest copy edit below to leave feedback directly on the page.'}</div></div>
          </div>
        </div>

        <div class="send-card send-card--client" id="send-card">
          <div class="client-sent-banner" id="client-sent-banner" role="status" aria-live="polite" hidden>${fr ? 'Retours envoyés. Merci !' : 'Feedback sent. Thank you!'}</div>
          <div class="client-error-banner" id="client-error-banner" role="alert" hidden></div>
          <div class="client-field">
            <div class="row-between">
              <label class="client-field__label" id="client-name-label" for="client-name">${fr ? 'Votre nom (facultatif)' : 'Your name (optional)'}</label>
              <span class="size" id="send-meta"></span>
            </div>
            <input type="text" class="input" id="client-name" maxlength="60" placeholder="${fr ? 'ex. Camille' : 'e.g. Alice'}">
          </div>
          <div class="client-verdict-grid" id="send-directions" role="group" aria-label="${fr ? 'Décision' : 'Decision'}">
            <button type="button" class="chip chip--amber" id="client-approve-btn" data-dir="approve" aria-pressed="false">${fr ? 'Valider' : 'Approve'}</button>
            <button type="button" class="chip chip--amber" id="client-refine-btn" data-dir="refine" aria-pressed="false">${fr ? 'À modifier' : 'Request changes'}</button>
          </div>
          <textarea class="input" id="send-note" rows="2" placeholder="${fr ? 'Remarque générale (facultatif)...' : 'Overall note (optional)...'}" style="width:100%;min-height:46px;"></textarea>
          <button type="button" class="btn btn--primary" id="send-submit" style="width:100%;justify-content:center;">${fr ? 'Envoyer' : 'Send feedback'}</button>
        </div>
      </section>
    </aside>
  </div>

  <script>window.__BR_CONFIG__ = ${safeInlineJson(config)};</script>
  <script>
${CLIENT_MODE_JS}
  </script>
</body>
</html>`;
}

export function renderReviewShell({ path: rawPath = '/', width = 390, dual = false, view = 'page', density = '1440', stress = 'real', reviewMode = 'harden', compareUrl = '', lang = 'en' } = {}) {
  const targetPath = safeShellPath(rawPath);
  if (reviewMode === 'client') {
    return renderClientReviewShell({ path: targetPath, width, dual, view, density, lang });
  }
  const hasWidth = width !== undefined && width !== null && String(width).trim() !== '';
  const parsedWidth = hasWidth ? Number(width) : NaN;
  const w = Number.isFinite(parsedWidth) ? Math.min(1600, Math.max(320, Math.round(parsedWidth))) : 390;
  const safeCompare = compareUrl && /^https?:\/\//i.test(String(compareUrl)) ? String(compareUrl).trim() : '';
  const isDual = Boolean(dual);
  const initView = view === 'site' ? 'site' : 'page';
  const initDensity = ['1440', '390', 'both'].includes(String(density)) ? String(density) : '1440';
  const initStress = VALID_STRESS.has(String(stress || '').toLowerCase()) ? String(stress).toLowerCase() : 'real';
  const initMode = reviewMode === 'explore' ? 'explore' : 'harden';
  const config = { path: targetPath, width: w, dual: isDual, view: initView, density: initDensity, stress: initStress, reviewMode: initMode, compareUrl: safeCompare };
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Baseline Review · ${escHtml(targetPath)}</title>
  <style>
${SHELL_CSS}
    :root { --br-frame-width: ${w}px; }
  </style>
</head>
<body data-rail="open" data-view="${initView}" data-review-mode="${initMode}">
  <header class="bar" role="banner">
    <div class="bar-left">
      <span class="sse-dot" id="sse-dot" data-sse="live" title="Live sync"></span>
      <span class="brand-title">Baseline</span>
      <button type="button" class="mode-badge" id="mode-badge" data-mode="${initMode}" title="Toggle Explore (loose exploration) vs Harden (full floor checks)">${initMode === 'explore' ? 'Explore' : 'Harden'}</button>
      <div class="seg" role="group" aria-label="Canvas view">
        <button type="button" class="wbtn" id="view-page-btn" aria-pressed="${initView === 'page'}" title="Inspect one route">Page</button>
        <button type="button" class="wbtn" id="view-site-btn" aria-pressed="${initView === 'site'}" title="Whole-site bird's-eye overview">Site</button>
      </div>
      <button type="button" class="route" id="route-label" aria-expanded="false" aria-controls="route-pop" title="Switch route">${escHtml(targetPath)}</button>
      <button type="button" class="diag-pill" id="diag-btn" data-level="connecting" data-diag-state="connecting" aria-expanded="false" title="Live viewport checks">Connecting</button>
    </div>
    <div class="bar-center">
      <div class="seg" id="page-vp-seg" role="group" aria-label="Viewport mode" ${initView === 'site' ? 'hidden' : ''}>
        <button type="button" class="wbtn" id="dual-btn" aria-pressed="${isDual}" title="Show 1440px Desktop and 390px Phone side by side (1)">Dual</button>
        <button type="button" class="wbtn" data-full="1" aria-pressed="false" title="Fill available canvas width (2)">Full</button>
        <button type="button" class="wbtn" data-w="1440" aria-pressed="${!isDual && w === 1440}" title="Desktop 1440px viewport (3)">1440</button>
        <button type="button" class="wbtn" data-w="768" aria-pressed="${!isDual && w === 768}" title="Tablet 768px viewport (4)">768</button>
        <button type="button" class="wbtn" data-w="390" aria-pressed="${!isDual && w === 390}" title="Phone 390px viewport (5)">390</button>
      </div>
      <div class="seg" id="site-density-seg" role="group" aria-label="Overview preview density" ${initView === 'site' ? '' : 'hidden'}>
        <button type="button" class="wbtn" data-density="1440" aria-pressed="${initDensity === '1440'}" title="Desktop 1440px cards">1440</button>
        <button type="button" class="wbtn" data-density="390" aria-pressed="${initDensity === '390'}" title="Phone 390px cards">390</button>
        <button type="button" class="wbtn" data-density="both" aria-pressed="${initDensity === 'both'}" title="Desktop and phone side by side">Both</button>
      </div>
      ${safeCompare ? `<button type="button" class="wbtn" id="compare-btn" aria-pressed="false" title="Compare local branch against ${escHtml(safeCompare)}">Compare</button>` : ''}
      <button type="button" class="wbtn" id="rounds-btn" aria-pressed="false" hidden title="Before/after wipe curtain across saved Round checkpoints">Rounds <span class="badge" id="rounds-count">0</span></button>
      <span class="size" id="size-label" ${initView !== 'site' && isDual ? 'hidden' : ''}>${initView === 'site' ? `Site · ${initDensity}` : `${w}px`}</span>
    </div>
    <div class="bar-right">
      <button type="button" class="remix-pending" id="remix-pending" data-state="queued" hidden><span class="remix-pulse" aria-hidden="true"></span><span id="remix-pending-text">Queued</span></button>
      <button type="button" class="round-status" id="round-status" data-state="waiting" hidden><span class="round-status__dot" aria-hidden="true"></span><span id="round-status-text">Sent · waiting for agent</span><span class="round-status__elapsed" id="round-status-elapsed" hidden></span></button>
      <button type="button" class="tbtn" id="shortcut-btn" aria-expanded="false" aria-controls="cmd-modal" title="Command palette &amp; keyboard shortcuts (Cmd/Ctrl+K or ?)">⌘K</button>
      <button type="button" class="tbtn" id="tune-toggle" aria-pressed="false" aria-controls="pane-design" title="Live token, motion, and element tune sliders (t)">Tune</button>
      <button type="button" class="tbtn" id="inspect-btn" aria-expanded="false" aria-controls="inspect-pop" title="Viewport overlays, emulation, and CMS stress test"><span class="stress-dot" id="inspect-stress-dot" ${initStress === 'real' ? 'hidden' : ''}></span><span id="inspect-btn-label">Inspect</span></button>
      <button type="button" class="tbtn" id="rail-toggle" aria-expanded="true" aria-controls="inspector-rail" title="Toggle inspector panel">Inspector</button>
      <button type="button" class="btn btn--send" id="dock-send" data-has-unsent="false" title="Review queued changes and send to agent">Send <span class="badge" id="dock-unsent" hidden>0</span></button>
    </div>
  </header>

  <div class="pop pop--left" id="route-pop" hidden>
    <h3>Switch route</h3>
    <input type="search" class="input" id="route-search" placeholder="Filter routes…" aria-label="Filter routes" hidden>
    <ul class="pop-list" id="route-list"><li><span class="size">Loading routes…</span></li></ul>
    <form class="pop-row" id="route-form">
      <input type="text" class="input" id="route-input" placeholder="/custom-path" aria-label="Custom route path">
      <button type="submit" class="btn btn--sm">Go</button>
    </form>
  </div>

  <div class="pop pop--left" id="diag-pop" hidden>
    <h3>Live checks</h3>
    <ul class="diag-list" id="diag-list"><li><span class="ok">Waiting for preview…</span></li></ul>
    <div class="size" id="diag-meta"></div>
  </div>

  <div class="pop pop--right" id="inspect-pop" hidden>
    <h3>Overlays &amp; emulation</h3>
    <button type="button" class="inspect-item" id="sync-btn" aria-pressed="true" ${isDual ? '' : 'hidden'}><span>Sync scroll (Dual)</span><span class="size">ON</span></button>
    <button type="button" class="inspect-item" id="inspect-focal-btn" aria-pressed="false"><span>Focal point &amp; contrast</span><span class="size">Photo</span></button>
    <button type="button" class="inspect-item" id="inspect-scrubber-btn" aria-pressed="false"><span>Motion scrubber</span><span class="size">Timeline</span></button>
    <button type="button" class="inspect-item" data-cmd="guides" aria-pressed="false"><span>Layout guides</span><span class="size">G</span></button>
    <button type="button" class="inspect-item" id="state-focus" aria-pressed="false"><span>Focus rings</span><span class="size">:focus</span></button>
    <button type="button" class="inspect-item" data-cmd="pause-motion" aria-pressed="false"><span>Pause motion</span><span class="size">P</span></button>
    <button type="button" class="inspect-item" data-cmd="reduced-motion" aria-pressed="false"><span>Reduced motion</span><span class="size">CSS</span></button>
    <div class="inspect-sep"></div>
    <div class="pop-row">
      <button type="button" class="btn btn--sm btn--ghost" id="state-details-open" style="flex:1;justify-content:center;">Open details</button>
      <button type="button" class="btn btn--sm btn--ghost" id="state-details-close" style="flex:1;justify-content:center;">Close details</button>
    </div>
    <button type="button" class="inspect-item" id="replay-btn"><span>Replay motion</span><span class="size">Reload</span></button>
    <button type="button" class="inspect-item" id="state-clear"><span>Clear state overrides</span><span class="size">Reset</span></button>
    <div class="inspect-sep"></div>
    <h3>CMS stress test</h3>
    <div class="stress-grid" role="group" aria-label="CMS stress test preset">
      <button type="button" class="stress-btn" data-stress="real" aria-pressed="${initStress === 'real'}">Real</button>
      <button type="button" class="stress-btn" data-stress="long-copy" aria-pressed="${initStress === 'long-copy'}">Long copy</button>
      <button type="button" class="stress-btn" data-stress="short-copy" aria-pressed="${initStress === 'short-copy'}">Short copy</button>
      <button type="button" class="stress-btn" data-stress="no-media" aria-pressed="${initStress === 'no-media'}">No media</button>
      <button type="button" class="stress-btn" data-stress="many-items" aria-pressed="${initStress === 'many-items'}">Many items</button>
      <button type="button" class="stress-btn" data-stress="empty" aria-pressed="${initStress === 'empty'}">Empty</button>
    </div>
    <div class="size" id="stress-note" ${initStress === 'real' ? 'hidden' : ''} style="color:#fcd34d;">Ephemeral only · Edit text paused while stressed.</div>
  </div>

  <div class="workspace">
    <div class="stage-col" id="stage-col" data-scrubber="closed">
      <main class="stage" id="stage">
        <div class="stage-recovery" id="stage-recovery" role="alert" hidden>
          <div class="stage-recovery__body">
            <strong class="stage-recovery__title" id="stage-recovery-title">Proxy error</strong>
            <span class="stage-recovery__detail" id="stage-recovery-detail"></span>
          </div>
          <button type="button" class="btn btn--sm btn--primary" id="stage-recovery-retry">Retry now</button>
        </div>
        <div class="stage-fit" id="stage-fit" ${isDual || initView === 'site' ? 'hidden' : ''}>
          <div class="frame-wrap" id="frame-wrap">
            <iframe id="review-frame" title="Review viewport" src="${isDual || initView === 'site' ? 'about:blank' : escHtml(targetPath)}"></iframe>
            <div class="resize-handle" id="resize-handle" role="separator" aria-orientation="vertical" aria-label="Resize viewport width" aria-valuemin="320" aria-valuemax="1600" aria-valuenow="${w}" tabindex="0">
              <span class="resize-grip" aria-hidden="true"></span>
            </div>
          </div>
        </div>

        <div class="dual-stage" id="dual-stage" ${isDual && initView !== 'site' ? '' : 'hidden'}>
          <div class="dual-pane" id="pane-desktop" data-active="true">
            <div class="dual-pane__head"><span>Desktop · 1440px</span><span id="dual-desk-scale"></span></div>
            <div class="dual-desktop-fit" id="dual-desktop-fit">
              <div class="dual-desktop-inner" id="dual-desktop-inner">
                <iframe id="dual-frame-desktop" title="Desktop preview 1440px" src="${isDual && initView !== 'site' ? escHtml(targetPath) : 'about:blank'}"></iframe>
              </div>
            </div>
          </div>
          <div class="dual-pane dual-phone" id="pane-phone" data-active="false">
            <div class="dual-pane__head"><span>Phone · 390px</span><span id="dual-phone-scale"></span></div>
            <div class="dual-phone-fit" id="dual-phone-fit">
              <div class="dual-phone-inner" id="dual-phone-inner">
                <iframe id="dual-frame-phone" title="Phone preview 390px" src="${isDual && initView !== 'site' ? escHtml(targetPath) : 'about:blank'}"></iframe>
              </div>
            </div>
          </div>
        </div>

        <section class="site-stage" id="site-stage" aria-label="Whole-site overview" ${initView === 'site' ? '' : 'hidden'}>
          <div class="site-head">
            <div class="site-filters" role="group" aria-label="Filter routes">
              <button type="button" class="vbtn" data-site-filter="all" aria-pressed="true">All <span id="site-count-all">0</span></button>
              <button type="button" class="vbtn" data-site-filter="notes" aria-pressed="false">With notes <span id="site-count-notes">0</span></button>
              <button type="button" class="vbtn" data-site-filter="issues" aria-pressed="false">With issues <span id="site-count-issues">0</span></button>
              <button type="button" class="vbtn" id="site-shared-pill" hidden title="Open shared cross-site notes">Shared <span id="site-count-shared">0</span></button>
              <span class="size" id="site-summary" style="margin-left:6px;">Discovering routes…</span>
            </div>
            <div class="site-actions">
              <div class="seg" id="site-mode-seg" role="group" aria-label="Preview render mode">
                <button type="button" class="wbtn" id="site-mode-live" aria-pressed="true" title="Live interactive route previews">Live</button>
                <button type="button" class="wbtn" id="site-mode-thumbs" aria-pressed="false" title="Cached Playwright PNG thumbnails (?__br_nocap=1)">Thumbnails</button>
              </div>
              <button type="button" class="btn btn--sm btn--ghost" id="site-refresh-btn" title="Refresh overview">Refresh</button>
              <button type="button" class="btn btn--sm btn--primary" id="site-note-btn" title="Pin a shared cross-site note">+ Site note</button>
            </div>
          </div>
          <div class="shared-banner" id="site-shared-banner" hidden>
            <span id="site-shared-text"></span>
            <button type="button" class="btn btn--sm btn--ghost" id="site-shared-open">View notes</button>
          </div>
          <div class="site-grid" id="site-grid" data-density="${initDensity}"></div>
        </section>

        ${safeCompare ? `<div class="compare-stage" id="compare-stage" hidden>
          <span class="compare-badge compare-badge--left">Local branch</span>
          <span class="compare-badge compare-badge--right">Compare</span>
          <iframe id="compare-frame-right" title="Compare target" src="about:blank"></iframe>
          <div class="compare-top" id="compare-top">
            <iframe id="compare-frame-left" title="Local branch preview" src="about:blank"></iframe>
          </div>
          <div class="compare-divider" id="compare-divider" role="separator" aria-orientation="vertical" aria-label="Drag to compare" aria-controls="compare-top" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" tabindex="0"></div>
        </div>` : ''}

        <section class="round-stage" id="round-stage" aria-label="Round time machine curtain" hidden>
          <div class="round-bar">
            <div class="round-bar__left">
              <span class="round-pill">Time Machine</span>
              <select class="select round-select" id="round-select" aria-label="Select saved round checkpoint"></select>
              <span class="size" id="round-vs-label">| Current</span>
              <span class="size" id="round-meta"></span>
            </div>
            <div class="round-bar__right">
              <button type="button" class="btn btn--sm btn--ghost" id="round-diff-toggle" aria-expanded="true">Resolved &amp; Revert <span class="badge" id="round-resolved-count">0</span></button>
              <button type="button" class="btn btn--sm btn--ghost" id="round-exit-btn">Exit curtain</button>
            </div>
          </div>
          <div class="round-curtain" id="round-curtain">
            <span class="compare-badge compare-badge--left" id="round-badge-before">Round 1</span>
            <span class="compare-badge compare-badge--right">Current</span>
            <iframe id="round-frame-after" title="Current live route" src="about:blank"></iframe>
            <div class="round-top" id="round-top">
              <iframe id="round-frame-before" title="Saved round snapshot" sandbox="allow-same-origin" src="about:blank"></iframe>
            </div>
            <div class="compare-divider" id="round-divider" role="separator" aria-orientation="vertical" aria-label="Drag to wipe between saved Round and Current" aria-controls="round-top" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" tabindex="0"></div>
            <div class="round-empty-snap" id="round-empty-snap" hidden>No visual snapshot saved for this round.</div>
          </div>
          <div class="round-diff-tray" id="round-diff-tray">
            <div class="round-diff-col">
              <div class="round-diff-head"><h3 class="sec-title" id="round-diff-title">Resolved since Round 1</h3></div>
              <div class="round-diff-notes" id="round-diff-notes"></div>
            </div>
            <div class="round-diff-col">
              <div class="round-diff-head"><h3 class="sec-title">Revert single section</h3></div>
              <div class="pill-grid" id="round-revert-sections"></div>
            </div>
          </div>
        </section>

        <section class="remix-compare-stage" id="remix-compare-stage" aria-label="Side-by-side variant comparison" hidden>
          <div class="remix-compare-bar">
            <div class="remix-compare-bar__left">
              <span class="remix-compare-pill" id="remix-compare-pill">Compare A/B/C</span>
              <strong class="remix-compare-title" id="remix-compare-title">Section variants</strong>
              <div class="seg" role="group" aria-label="Comparison preview width">
                <button type="button" class="wbtn" id="remix-compare-w1440" data-compare-w="1440" aria-pressed="true">1440</button>
                <button type="button" class="wbtn" id="remix-compare-w390" data-compare-w="390" aria-pressed="false">390</button>
              </div>
            </div>
            <div class="remix-compare-bar__right">
              <button type="button" class="btn btn--sm btn--ghost" id="remix-compare-blind" aria-pressed="true" title="Hide variant labels and notes to pick purely by eye">Blind: ON · Reveal</button>
              <button type="button" class="btn btn--sm btn--ghost" id="remix-compare-current" aria-pressed="false" title="Show original section beside candidates">Include Current</button>
              <button type="button" class="btn btn--sm btn--ghost" id="remix-compare-exit">Exit 3-up</button>
            </div>
          </div>
          <div class="remix-compare-grid" id="remix-compare-grid"></div>
        </section>

        <section class="compass-stage" id="compass-stage" aria-label="Visual Taste Compass 4-up explorer" hidden>
          <div class="compass-bar">
            <div class="compass-bar__left">
              <span class="compass-pill">Taste Compass</span>
              <span class="size" id="compass-step-label">Step 1 · 4 live directions</span>
              <div class="seg" role="group" aria-label="Taste Compass preview width">
                <button type="button" class="wbtn" id="compass-w1440" data-compass-w="1440" aria-pressed="true">1440</button>
                <button type="button" class="wbtn" id="compass-w390" data-compass-w="390" aria-pressed="false">390</button>
              </div>
            </div>
            <div class="compass-bar__right">
              <button type="button" class="btn btn--sm btn--ghost" id="compass-reset-btn">Reset</button>
              <button type="button" class="btn btn--sm btn--ghost" id="compass-exit-btn">Exit compass</button>
            </div>
          </div>
          <div class="compass-workspace">
            <aside class="compass-controls" aria-label="Taste steering pad and plain gestures">
              <div class="compass-pad-wrap">
                <div class="compass-axis compass-axis--top">Editorial</div>
                <div class="compass-pad-mid">
                  <span class="compass-axis compass-axis--left">Quiet</span>
                  <div class="compass-pad" id="compass-pad" role="application" tabindex="0" aria-label="2D taste pad: Quiet to Expressive horizontally, Editorial to Architectural vertically">
                    <div class="compass-pad__cross" aria-hidden="true"></div>
                    <div class="compass-pad__ring" id="compass-pad-ring" aria-hidden="true"></div>
                    <div class="compass-pad__puck" id="compass-puck" aria-hidden="true"></div>
                  </div>
                  <span class="compass-axis compass-axis--right">Expressive</span>
                </div>
                <div class="compass-axis compass-axis--bottom">Architectural</div>
              </div>
              <div class="compass-meta">
                <span class="size" id="compass-coord-readout">Energy 50% · Structure 50%</span>
                <span class="size" id="compass-lineage">Click "Closer to that one" on any preview to converge.</span>
              </div>
              <div class="compass-nudge-sec">
                <div class="row-between">
                  <span class="sec-title">Gentle nudges</span>
                  <button type="button" class="btn btn--sm btn--ghost" id="compass-clear-nudges" hidden>Clear</button>
                </div>
                <div class="pill-grid" id="compass-nudges" role="group" aria-label="Plain-language visual nudges"></div>
              </div>
              <div class="compass-winner" id="compass-winner">
                <div class="row-between">
                  <strong class="compass-winner__name" id="compass-winner-name">Pick a direction</strong>
                  <span class="wcag-badge wcag-aaa" id="compass-winner-wcag" hidden>AAA</span>
                </div>
                <div class="compass-winner__swatches" id="compass-winner-swatches"></div>
                <div class="size" id="compass-winner-desc">Select a card or click Closer to that one to narrow toward your taste.</div>
                <button type="button" class="btn btn--primary btn--sm" id="compass-promote-btn" style="width:100%;justify-content:center;">Promote direction</button>
              </div>
            </aside>
            <div class="compass-grid" id="compass-grid" role="group" aria-label="Four live style variations"></div>
          </div>
        </section>
      </main>

      <div class="remix-strip-layer" id="remix-strip-layer" hidden></div>

      <div class="motion-scrubber" id="motion-scrubber" role="region" aria-label="Motion and scroll choreography scrubber" hidden>
        <div class="scrubber-left">
          <button type="button" class="btn btn--sm btn--ghost" id="scrubber-play-btn" aria-pressed="false" title="Sweep scroll timeline automatically">Play</button>
          <div class="seg scrubber-speed" role="group" aria-label="Motion playback speed">
            <button type="button" class="wbtn" data-motion-speed="1" aria-pressed="true" title="Normal speed (1x)">1×</button>
            <button type="button" class="wbtn" data-motion-speed="0.5" aria-pressed="false" title="Half speed slow-motion (0.5x)">0.5×</button>
            <button type="button" class="wbtn" data-motion-speed="0.25" aria-pressed="false" title="Quarter speed slow-motion (0.25x)">0.25×</button>
          </div>
        </div>
        <div class="scrubber-center">
          <div class="scrubber-readout">
            <span class="scrubber-pct" id="scrubber-pct">0%</span>
            <span class="scrubber-sec" id="scrubber-sec-label">load</span>
          </div>
          <div class="scrubber-track">
            <input type="range" id="scrubber-range" min="0" max="100" step="0.5" value="0" aria-label="Scroll choreography progress" aria-valuetext="0%">
            <div class="scrubber-markers" id="scrubber-markers" role="group" aria-label="Scroll checkpoints and section seams"></div>
          </div>
        </div>
        <div class="scrubber-right">
          <button type="button" class="btn btn--sm btn--primary" id="scrubber-pin-btn" title="Pin this scroll frame and attach a 5-frame motion filmstrip to a review note">Pin this frame</button>
        </div>
      </div>

      <div class="mode-pill" id="mode-pill" role="toolbar" aria-label="Canvas tools" ${initView === 'site' ? 'hidden' : ''}>
        <button type="button" class="mbtn" data-cmd="pick" aria-pressed="false" title="Click element or drag region (c)">Comment</button>
        <button type="button" class="mbtn" data-cmd="remix" aria-pressed="false" title="Click section or block to request A/B/C remixes (r)">Remix</button>
        <button type="button" class="mbtn" data-cmd="copy-edit" aria-pressed="false" ${initStress !== 'real' ? 'disabled data-stress-locked="true" title="Exit stress mode before editing copy"' : 'title="Edit heading or paragraph copy inline (e)"'}>Edit text</button>
        <button type="button" class="exit-stress-btn" id="exit-stress-btn" ${initStress === 'real' ? 'hidden' : ''} title="Return preview to Real content">Exit stress</button>
        <span class="pane-chip" id="mode-hint" hidden></span>
        <span class="pane-chip" id="pane-chip" hidden>1440</span>
        <span class="m-sep" id="pane-sep" hidden></span>
      </div>
    </div>

    <aside class="inspector-rail" id="inspector-rail" aria-label="Studio inspector">
      <div class="rail-tabs" role="tablist" aria-label="Inspector tabs">
        <button type="button" class="tab" role="tab" id="tab-notes" data-tab="notes" aria-selected="true" aria-controls="pane-notes" title="Open notes, change manifest, and Send to agent">Notes <span class="badge" id="dock-count">0</span></button>
        <button type="button" class="tab" role="tab" id="tab-harness" data-tab="harness" aria-selected="false" aria-controls="pane-harness" title="Art Direction Record, decisions, settled treatments, anti-patterns, and references">Harness <span class="tab-dot tab-dot--amber" id="harness-tab-dot" hidden></span></button>
        <button type="button" class="tab" role="tab" id="tab-remix" data-tab="remix" aria-selected="false" aria-controls="pane-remix" title="Request and preview section or block variants">Remix <span class="tab-dot" id="remix-tab-dot" hidden></span></button>
        <button type="button" class="tab" role="tab" id="tab-layers" data-tab="layers" aria-selected="false" aria-controls="pane-layers" title="Reorder sections and request new sections">Layers</button>
      </div>

      <!-- HARNESS TAB: Site Context, Proposed Learnings, Settled Treatments, References -->
      <section class="rail-pane" id="pane-harness" role="tabpanel" aria-labelledby="tab-harness" hidden>
        <div class="rail-scroll" id="harness-body">
          <div class="sec-head">
            <h3 class="sec-title">Design Harness</h3>
            <div class="row">
              <button type="button" class="btn btn--sm btn--ghost" id="harness-compass-btn" title="Explore 4 live visual directions without CSS vocabulary">Compass</button>
              <button type="button" class="btn btn--sm btn--ghost" id="harness-refresh" title="Reload context from AGENTS.md and audit/">Refresh</button>
            </div>
          </div>
          <div id="harness-learnings" hidden></div>
          <div id="harness-content"><div class="empty-hint">Loading site context…</div></div>
        </div>
      </section>

      <!-- TUNE DRAWER (toggled from top bar Tune button): Mood + Element Tune -->
      <section class="rail-pane" id="pane-design" role="region" aria-label="Token and element tune sliders" hidden>
        <div class="rail-scroll">
          <div class="scope-pill" title="Design tokens and palette apply globally across every route"><span>Scope: Site-wide tokens</span><button type="button" class="btn btn--sm btn--ghost" id="tune-close" title="Return to inspector tabs">Done</button></div>
          <div class="compass-launch">
            <div class="compass-launch__copy">
              <strong>Taste Compass · 4-up</strong>
              <span class="size">Compare 4 live token &amp; ground combinations by eye — no CSS sliders.</span>
            </div>
            <button type="button" class="btn btn--sm btn--primary" id="compass-open-btn" style="width:100%;justify-content:center;">Open Taste Compass</button>
          </div>
          <div class="sec">
            <div class="sec-head"><h3 class="sec-title">Macro dials</h3></div>
            <div class="dial">
              <label class="dial-top" for="mood-display"><span>Display scale</span><span class="dial-val" id="mood-display-val" aria-hidden="true">1.00×</span></label>
              <input type="range" id="mood-display" aria-label="Display scale" aria-valuetext="1.00×" min="0.8" max="1.25" step="0.01" value="1">
              <div class="dial-snap" id="mood-display-snap" hidden></div>
            </div>
            <div class="dial">
              <label class="dial-top" for="mood-rhythm"><span>Vertical airiness</span><span class="dial-val" id="mood-rhythm-val" aria-hidden="true">1.00×</span></label>
              <input type="range" id="mood-rhythm" aria-label="Vertical airiness" aria-valuetext="1.00×" min="0.7" max="1.35" step="0.01" value="1">
              <div class="dial-snap" id="mood-rhythm-snap" hidden></div>
            </div>
            <div class="dial">
              <label class="dial-top" for="mood-radius"><span>Card radius</span><span class="dial-val" id="mood-radius-val" aria-hidden="true">default</span></label>
              <input type="range" id="mood-radius" aria-label="Card radius" aria-valuetext="default" min="0" max="36" step="1" value="16">
              <div class="dial-snap" id="mood-radius-snap" hidden></div>
            </div>
          </div>
          <div class="sec">
            <h3 class="sec-title">Type candidates</h3>
            <select class="select" id="mood-font" aria-label="Preview site font candidate">
              <option value="">Keep site fonts</option>
            </select>
            <div class="size" id="mood-font-hint" hidden></div>
          </div>
          <div class="sec">
            <h3 class="sec-title">Palette tokens</h3>
            <div class="mood-colors" id="mood-colors"><span class="size">Loading tokens…</span></div>
          </div>
          <div class="sec">
            <h3 class="sec-title">Live WCAG contrast</h3>
            <div class="mood-contrast" id="mood-contrast"><span class="size">Waiting for palette…</span></div>
          </div>
          <div class="sec">
            <div class="sec-head">
              <h3 class="sec-title">Element tune</h3>
              <button type="button" class="btn btn--sm btn--ghost" id="tune-pick-btn" aria-pressed="false">Pick element</button>
            </div>
            <div class="focal-card" id="focal-card" role="region" aria-label="Photography focal point and overlay contrast" hidden>
              <div class="row-between">
                <span class="focal-card__title" id="focal-card-title">Focal point</span>
                <div class="row">
                  <span class="focal-comp-badge" id="focal-comp-badge">img</span>
                  <button type="button" class="btn btn--sm btn--ghost" id="focal-close" title="Close focal inspector">Close</button>
                </div>
              </div>
              <div class="focal-pad" id="focal-pad" role="application" aria-label="Drag to set photo focal point" tabindex="0">
                <img class="focal-pad__img" id="focal-pad-img" alt="">
                <div class="focal-pad__grid" aria-hidden="true"></div>
                <div class="focal-pad__dot" id="focal-pad-dot" aria-hidden="true"></div>
              </div>
              <div class="row-between">
                <code class="focal-coord" id="focal-coord">focus="50% 50%"</code>
                <span class="size" id="focal-fit-note"></span>
              </div>
              <div class="focal-sliders">
                <div class="dial">
                  <label class="dial-top" for="focal-x"><span>Horizontal (X)</span><span class="dial-val" id="focal-x-val">50%</span></label>
                  <input type="range" id="focal-x" aria-label="Focal point X" min="0" max="100" step="1" value="50">
                </div>
                <div class="dial">
                  <label class="dial-top" for="focal-y"><span>Vertical (Y)</span><span class="dial-val" id="focal-y-val">50%</span></label>
                  <input type="range" id="focal-y" aria-label="Focal point Y" min="0" max="100" step="1" value="50">
                </div>
              </div>
              <div class="pill-grid" id="focal-presets">
                <button type="button" class="vbtn" data-focal-preset="50,50">Center</button>
                <button type="button" class="vbtn" data-focal-preset="50,25">Top 3rd</button>
                <button type="button" class="vbtn" data-focal-preset="25,50">Left</button>
                <button type="button" class="vbtn" data-focal-preset="75,50">Right</button>
              </div>
              <div class="focal-contrast" id="focal-contrast">
                <div class="focal-contrast__head">
                  <span class="sec-title">Overlay contrast</span>
                  <span class="focal-contrast__status" id="focal-contrast-status">Checking…</span>
                </div>
                <div class="focal-scrim-warn" id="focal-scrim-warn" hidden></div>
                <div class="focal-contrast__list" id="focal-contrast-list"></div>
              </div>
              <div class="row">
                <button type="button" class="btn btn--sm btn--ghost" id="focal-reset" style="flex:1;justify-content:center;">Reset</button>
                <button type="button" class="btn btn--sm btn--primary" id="focal-save" style="flex:2;justify-content:center;">Save focal note</button>
              </div>
            </div>
            <div id="tune-element-wrap"><div class="empty-hint">Click Pick element to adjust font size, line height, padding, gap, or radius on any element — or click any photo for focal point &amp; contrast.</div></div>
            <div id="tune-root-wrap"></div>
          </div>
        </div>
        <div class="rail-foot">
          <button type="button" class="btn btn--ghost" id="mood-reset" title="Revert unsent Design preview changes">Reset</button>
          <button type="button" class="btn btn--primary" id="mood-send" title="Save Design overrides to Notes and wake the agent">Send changes</button>
        </div>
      </section>

      <!-- LAYERS TAB: Settled DNA + Section Order + Add section -->
      <section class="rail-pane" id="pane-layers" role="tabpanel" aria-labelledby="tab-layers" hidden>
        <div class="rail-scroll">
          <div class="scope-pill"><span id="layers-scope-label">Route: ${escHtml(targetPath)}</span><span class="kbd">Page</span></div>
          <div class="sec" id="settled-dna-section" hidden>
            <div class="sec-head">
              <h3 class="sec-title" id="settled-dna-title">Settled DNA</h3>
              <span class="size" id="settled-dna-hint">Source for Carry</span>
            </div>
            <div class="dna-list" id="settled-dna-list"></div>
          </div>
          <div class="sec">
            <div class="sec-head">
              <h3 class="sec-title">Section order</h3>
              <button type="button" class="btn btn--sm btn--ghost" id="add-section-btn">+ Add section</button>
            </div>
            <ul class="order-list" id="order-list"><li><span class="size">Loading sections…</span></li></ul>
          </div>

          <div class="card card--remix" id="insert-composer" role="region" aria-label="Request new section" hidden>
            <div class="row-between" style="flex-wrap:nowrap;">
              <strong id="insert-title" style="min-width:0;flex:1 1 auto;font-size:12px;color:#ede9fe;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Add section</strong>
              <button type="button" class="btn btn--sm btn--ghost" id="insert-close" style="flex:0 0 auto;">Close</button>
            </div>
            <div class="insert-field">
              <label class="insert-field__label" for="insert-anchor-select">Anchor section</label>
              <select class="select" id="insert-anchor-select" aria-label="Anchor section"></select>
            </div>
            <div class="row-between">
              <span class="size" id="insert-slot-label">After section</span>
              <div class="row">
                <button type="button" class="vbtn" id="insert-pos-before" aria-pressed="false">Before</button>
                <button type="button" class="vbtn" id="insert-pos-after" aria-pressed="true">After</button>
              </div>
            </div>
            <div class="pill-grid" id="insert-types"></div>
            <div class="insert-field">
              <span class="insert-field__label">Target ground</span>
              <div class="pill-grid" id="insert-grounds" role="group" aria-label="Target ground"></div>
            </div>
            <textarea class="input" id="insert-note" rows="2" placeholder="Optional direction (e.g. 3-column quotes, cardless)…"></textarea>
            <label class="cms-toggle" id="insert-cms-toggle" hidden>
              <input type="checkbox" id="insert-promote-block">
              <span>Editable as CMS block</span>
            </label>
            <div class="row-between">
              <div class="row">
                <span class="size">Variants:</span>
                <button type="button" class="vbtn" id="insert-n2" aria-pressed="false">2</button>
                <button type="button" class="vbtn" id="insert-n3" aria-pressed="true">3</button>
              </div>
            </div>
            <div class="size" id="insert-grammar-hint">Auto-deals 3 divergent design:layout grammars</div>
            <div class="composer-actions">
              <button type="button" class="btn btn--ghost btn--sm" id="insert-queue" title="Queue with your unsent notes until you click Send">Queue with review</button>
              <button type="button" class="btn btn--remix btn--sm" id="insert-submit" title="Dispatch this section request immediately without sending other draft notes">Generate now</button>
            </div>
          </div>
        </div>
        <div class="rail-foot">
          <button type="button" class="btn btn--ghost" id="order-reset" title="Restore original section order">Reset</button>
          <button type="button" class="btn btn--primary" id="order-send" title="Save section reorder to Notes and wake the agent">Send order</button>
        </div>
      </section>

      <!-- REMIX TAB: Active variants + hoisted composer -->
      <section class="rail-pane" id="pane-remix" role="tabpanel" aria-labelledby="tab-remix" hidden>
        <div class="rail-scroll">
          <div class="card card--remix" id="variant-bar" role="region" aria-label="Section remix variants" hidden>
            <div class="row-between">
              <span class="sec-title" id="variant-title" style="color:#ddd6fe;min-width:0;">Active remix</span>
              <select class="variant-select" id="variant-select" aria-label="Choose active section remix" hidden></select>
            </div>
            <div class="row-between" id="variant-tools" hidden>
              <button type="button" class="vbtn" id="variant-blind-toggle" aria-pressed="false" title="Hide labels and notes to pick purely by eye">Blind</button>
              <button type="button" class="vbtn vbtn--compare" id="variant-compare-btn" title="Compare candidates side by side">Compare 3-up</button>
            </div>
            <div class="pill-grid" id="variant-pills"></div>
            <div class="variant-summary" id="variant-summary"></div>
            <div class="variant-warn" id="variant-warn" hidden>Selector missing on this route</div>
            <label class="cms-toggle" id="variant-cms-toggle" hidden>
              <input type="checkbox" id="variant-promote-block">
              <span>Editable as CMS block</span>
            </label>
            <div class="row">
              <button type="button" class="btn btn--sm btn--keep" id="variant-keep" disabled style="flex:1;justify-content:center;">Keep</button>
              <button type="button" class="btn btn--sm" id="variant-iterate" style="flex:1;justify-content:center;">Iterate</button>
              <button type="button" class="btn btn--sm btn--danger" id="variant-discard" style="flex:1;justify-content:center;">Discard</button>
            </div>
          </div>

          <div class="card card--remix" id="remix-composer" role="region" aria-label="Request section or block remix" hidden>
            <div class="row-between" style="flex-wrap:nowrap;">
              <strong id="remix-title" style="min-width:0;flex:1 1 auto;font-size:12px;color:#ede9fe;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Remix section</strong>
              <button type="button" class="btn btn--sm btn--ghost" id="remix-close" style="flex:0 0 auto;">Deselect</button>
            </div>
            <div class="scope-row">
              <div class="row">
                <button type="button" class="vbtn" id="remix-scope-sec" aria-pressed="true">Section</button>
                <button type="button" class="vbtn" id="remix-scope-blk" aria-pressed="false">Block</button>
              </div>
              <div class="row">
                <button type="button" class="vbtn" id="remix-parent">↑ Parent</button>
                <button type="button" class="vbtn" id="remix-inner">↓ Inner</button>
              </div>
            </div>
            <div class="pill-grid" id="remix-chips"></div>
            <textarea class="input" id="remix-note" rows="2" placeholder="Optional direction (e.g. split headline left, proof right)…"></textarea>
            <div class="row-between">
              <div class="row">
                <span class="size">Variants:</span>
                <button type="button" class="vbtn" id="remix-n2" aria-pressed="false">2</button>
                <button type="button" class="vbtn" id="remix-n3" aria-pressed="true">3</button>
              </div>
            </div>
            <div class="size" id="remix-grammar-hint">Auto-deals 3 divergent design:layout grammars</div>
            <div class="composer-actions">
              <button type="button" class="btn btn--ghost btn--sm" id="remix-queue" title="Queue with your unsent notes until you click Send">Queue with review</button>
              <button type="button" class="btn btn--remix btn--sm" id="remix-submit" title="Dispatch this remix request immediately without sending other draft notes">Generate now</button>
            </div>
          </div>

          <div class="empty-hint" id="remix-empty">Pick <strong>Remix</strong> in the bottom toolbar and click any section or block on the page to request A/B/C alternatives.</div>
        </div>
      </section>

      <!-- NOTES TAB: Comment composer + list + Send verdict -->
      <section class="rail-pane" id="pane-notes" role="tabpanel" aria-labelledby="tab-notes">
        <div class="rail-scroll">
          <div class="card" id="comment-composer" hidden>
            <div class="row-between">
              <span class="sec-title" style="color:#fcd34d;">New note</span>
              <button type="button" class="btn btn--sm btn--ghost" id="comment-cancel">Cancel</button>
            </div>
            <div class="size" id="comment-target" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></div>
            <div class="pill-grid" id="comment-tags"></div>
            <textarea class="input" id="comment-text" rows="3" placeholder="What should change here?"></textarea>
            <label class="cms-toggle" id="comment-cms-toggle" hidden>
              <input type="checkbox" id="comment-promote-block">
              <span>Editable as CMS block</span>
            </label>
            <div class="row-between">
              <button type="button" class="btn btn--sm btn--keep" id="comment-keep" title="Save note tagged Keep (preserves any text typed above)">Mark Keep</button>
              <button type="button" class="btn btn--sm btn--primary" id="comment-save">Save note</button>
            </div>
          </div>

          <div class="sec" id="doubts-section" hidden>
            <div class="sec-head">
              <h3 class="sec-title" id="doubts-title" style="color:#67e8f9;">Needs your call</h3>
            </div>
            <div class="doubt-list" id="doubts-list"></div>
          </div>

          <div class="sec">
            <div class="sec-head">
              <h3 class="sec-title">Open notes</h3>
              <button type="button" class="btn btn--sm btn--ghost" id="notes-copy">Copy</button>
            </div>
            <div class="note-list" id="notes-list"><div class="empty-hint">No open notes yet. Use Comment to pin feedback on any element or region.</div></div>
          </div>

          <details class="sec resolved-round" id="resolved-round-section" hidden>
            <summary class="resolved-round__summary">
              <span class="sec-title" id="resolved-round-title">Resolved last round</span>
              <span class="badge" id="resolved-round-count">0</span>
            </summary>
            <button type="button" class="btn btn--sm btn--ghost" id="resolved-compare-btn" hidden style="margin-top:8px;width:100%;justify-content:center;">Compare Round curtain</button>
            <div class="note-list resolved-round__list" id="resolved-round-list"></div>
          </details>
        </div>

        <div class="send-card" id="send-card">
          <div class="row-between">
            <h3 class="sec-title">Send to agent</h3>
            <span class="size" id="send-meta"></span>
          </div>
          <div class="agent-listener" id="agent-listener" data-listening="false" title="Start npm run design:review -- wait so your agent picks up feedback immediately">
            <span class="agent-listener__dot" aria-hidden="true"></span>
            <span class="agent-listener__text" id="agent-listener-text">No agent waiting</span>
          </div>
          <div class="send-status" id="send-status" data-state="idle" role="status" aria-live="polite" hidden>
            <div class="send-status__row">
              <span class="send-status__dot" aria-hidden="true"></span>
              <span class="send-status__text" id="send-status-text"></span>
              <span class="send-status__elapsed" id="send-status-elapsed" hidden></span>
            </div>
            <div class="send-status__step" id="send-status-step" hidden></div>
            <div class="send-status__hint" id="send-status-hint" hidden></div>
            <span class="send-status__bar" aria-hidden="true"></span>
          </div>
          <div class="manifest-box" id="send-manifest" hidden></div>
          <div class="pill-grid" id="send-directions">
            <button type="button" class="chip chip--amber" data-dir="approve" aria-pressed="false">Approve</button>
            <button type="button" class="chip chip--amber" data-dir="on_track" aria-pressed="false">On track</button>
            <button type="button" class="chip chip--amber" data-dir="refine" aria-pressed="false">Refine</button>
            <button type="button" class="chip chip--amber" data-dir="rethink" aria-pressed="false">Rethink</button>
          </div>
          <div class="row-between" style="gap:6px;">
            <label class="size" for="send-mark" style="white-space:nowrap;">Score /10</label>
            <input type="number" class="input" id="send-mark" min="0" max="10" step="0.5" placeholder="Optional" style="width:96px;flex:0 0 auto;">
          </div>
          <textarea class="input" id="send-note" rows="2" placeholder="Optional overall note…" style="width:100%;min-height:46px;"></textarea>
          <button type="button" class="btn btn--primary" id="send-submit" style="width:100%;justify-content:center;" title="Include queued notes and live Design/Layers edits, then wake the agent">Send review</button>
        </div>
      </section>
    </aside>
  </div>

  <div class="cmd-backdrop" id="cmd-backdrop" hidden>
    <div class="cmd-modal" id="cmd-modal" role="dialog" aria-modal="true" aria-label="Command palette and keyboard shortcuts">
      <div class="row-between">
        <strong style="font-size:12.5px;color:#fff;">Commands &amp; shortcuts</strong>
        <button type="button" class="btn btn--sm btn--ghost" id="cmd-close">Esc</button>
      </div>
      <input type="search" class="input" id="cmd-input" placeholder="Search routes, modes, viewports, stress tests…" aria-label="Filter commands">
      <ul class="cmd-list" id="cmd-list"></ul>
    </div>
  </div>

  <script>window.__BR_CONFIG__ = ${safeInlineJson(config)};</script>
  <script>
${SHELL_CLIENT_JS}
  </script>
</body>
</html>`;
}
