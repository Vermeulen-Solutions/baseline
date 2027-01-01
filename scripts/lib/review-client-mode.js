(() => {
  const __BR_CFG__ = window.__BR_CONFIG__ || {};

  const I18N = {
    en: {
      pageTitle: 'Site review',
      brand: 'Site review',
      viewPage: 'Page',
      viewSite: 'Site',
      vpBoth: 'Both',
      vpDesktop: 'Desktop',
      vpPhone: 'Phone',
      desktopPane: 'Desktop',
      phonePane: 'Phone',
      feedback: 'Feedback',
      sendFeedback: 'Send feedback',
      sending: 'Sending...',
      commentBtn: 'Comment',
      commentBtnTitle: 'Click any part of the page to leave a comment',
      copyBtn: 'Suggest copy edit',
      copyBtnTitle: 'Click any text on the page to suggest a wording change',
      pickHint: 'Click any element or drag a box. Press Esc to stop.',
      copyHint: 'Click any heading or text, edit it, then press Enter.',
      switchPage: 'Switch page',
      filterPages: 'Filter pages...',
      noMatchingPages: 'No matching pages',
      loadingPages: 'Loading pages...',
      allPages: 'All',
      withNotes: 'With notes',
      siteNoteBtn: '+ Site note',
      siteNoteTarget: 'Whole site (general feedback)',
      siteSummaryPages: (n) => `${n} ${n === 1 ? 'page' : 'pages'}`,
      siteSummaryNotes: (n) => `${n} with feedback`,
      siteSummaryShared: (n) => `${n} general`,
      siteEmpty: 'No pages match this filter.',
      siteLoading: 'Loading pages...',
      siteFailed: 'Could not load pages.',
      newComment: 'New comment',
      cancel: 'Cancel',
      saveComment: 'Save comment',
      saving: 'Saving...',
      commentPlaceholder: 'Write your feedback here...',
      emptyNotes: 'No comments yet. Click Comment or Suggest copy edit below to leave feedback directly on the page.',
      yourNameLabel: 'Your name (optional)',
      yourNamePlaceholder: 'e.g. Alice',
      approve: 'Approve',
      requestChanges: 'Request changes',
      overallNotePlaceholder: 'Overall note (optional)...',
      sentBanner: 'Feedback sent. Thank you!',
      sendFailed: 'Could not send feedback. Please try again.',
      rateLimited: 'Too many requests. Please wait a moment and try again.',
      saveFailed: 'Could not save comment. Please try again.',
      badgeCopy: 'Copy edit',
      badgeSite: 'Whole site',
      badgeRegion: 'Area',
      statusDraft: 'Draft',
      statusSent: 'Sent',
      statusWorking: 'In progress',
      jump: 'Show',
      remove: 'Remove',
      studioAuthor: 'Studio',
      wholeSite: 'Whole site',
      noteCount: (n) => `${n} ${n === 1 ? 'note' : 'notes'}`,
      unsentCount: (n) => `${n} unsent`,
      allSent: 'All sent',
      sseLive: 'Connected',
      sseReconnecting: 'Reconnecting...',
      sseOffline: 'Offline',
      openPageTitle: (p) => `Open ${p}`,
    },
    fr: {
      pageTitle: 'Revue du site',
      brand: 'Revue du site',
      viewPage: 'Page',
      viewSite: 'Site',
      vpBoth: 'Les deux',
      vpDesktop: 'Ordinateur',
      vpPhone: 'Téléphone',
      desktopPane: 'Ordinateur',
      phonePane: 'Téléphone',
      feedback: 'Retours',
      sendFeedback: 'Envoyer',
      sending: 'Envoi...',
      commentBtn: 'Commenter',
      commentBtnTitle: 'Cliquez sur un élément de la page pour laisser un commentaire',
      copyBtn: 'Suggérer un texte',
      copyBtnTitle: 'Cliquez sur un texte de la page pour proposer une modification',
      pickHint: 'Cliquez sur un élément ou tracez une zone. Échap pour quitter.',
      copyHint: 'Cliquez sur un titre ou texte, modifiez-le puis appuyez sur Entrée.',
      switchPage: 'Changer de page',
      filterPages: 'Filtrer les pages...',
      noMatchingPages: 'Aucune page correspondante',
      loadingPages: 'Chargement des pages...',
      allPages: 'Toutes',
      withNotes: 'Avec notes',
      siteNoteBtn: '+ Note générale',
      siteNoteTarget: 'Site entier (remarque générale)',
      siteSummaryPages: (n) => `${n} ${n === 1 ? 'page' : 'pages'}`,
      siteSummaryNotes: (n) => `${n} avec retours`,
      siteSummaryShared: (n) => `${n} ${n === 1 ? 'générale' : 'générales'}`,
      siteEmpty: 'Aucune page ne correspond à ce filtre.',
      siteLoading: 'Chargement des pages...',
      siteFailed: 'Impossible de charger les pages.',
      newComment: 'Nouveau commentaire',
      cancel: 'Annuler',
      saveComment: 'Enregistrer',
      saving: 'Enregistrement...',
      commentPlaceholder: 'Écrivez votre commentaire ici...',
      emptyNotes: 'Aucun retour pour le moment. Cliquez sur Commenter ou Suggérer un texte ci-dessous pour annoter directement la page.',
      yourNameLabel: 'Votre nom (facultatif)',
      yourNamePlaceholder: 'ex. Camille',
      approve: 'Valider',
      requestChanges: 'À modifier',
      overallNotePlaceholder: 'Remarque générale (facultatif)...',
      sentBanner: 'Retours envoyés. Merci !',
      sendFailed: 'Impossible d\'envoyer vos retours. Veuillez réessayer.',
      rateLimited: 'Trop de requêtes. Veuillez patienter un instant.',
      saveFailed: 'Impossible d\'enregistrer le commentaire. Veuillez réessayer.',
      badgeCopy: 'Texte',
      badgeSite: 'Site entier',
      badgeRegion: 'Zone',
      statusDraft: 'Brouillon',
      statusSent: 'Envoyé',
      statusWorking: 'En cours',
      jump: 'Voir',
      remove: 'Supprimer',
      studioAuthor: 'Équipe',
      wholeSite: 'Site entier',
      noteCount: (n) => `${n} ${n === 1 ? 'note' : 'notes'}`,
      unsentCount: (n) => `${n} à envoyer`,
      allSent: 'Envoyé',
      sseLive: 'Connecté',
      sseReconnecting: 'Reconnexion...',
      sseOffline: 'Hors ligne',
      openPageTitle: (p) => `Ouvrir ${p}`,
    },
  };

  const LANG_STORAGE_KEY = 'br_client_lang';
  const NAME_STORAGE_KEY = 'br_client_author_name';

  const detectInitialLang = () => {
    const fromUrl = new URLSearchParams(window.location.search).get('lang');
    if (fromUrl === 'fr' || fromUrl === 'en') return fromUrl;
    if (__BR_CFG__.lang === 'fr' || __BR_CFG__.lang === 'en') return __BR_CFG__.lang;
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'fr' || saved === 'en') return saved;
    } catch {}
    return 'en';
  };

  let curLang = detectInitialLang();
  const t = (key, ...args) => {
    const table = I18N[curLang] || I18N.en;
    const entry = table[key] ?? I18N.en[key];
    return typeof entry === 'function' ? entry(...args) : String(entry ?? '');
  };

  const stage = document.getElementById('stage');
  const stageFit = document.getElementById('stage-fit');
  const frameWrap = document.getElementById('frame-wrap');
  const frame = document.getElementById('review-frame');
  const dualStage = document.getElementById('dual-stage');
  const paneDesktop = document.getElementById('pane-desktop');
  const panePhone = document.getElementById('pane-phone');
  const paneDesktopLabel = document.getElementById('pane-desktop-label');
  const panePhoneLabel = document.getElementById('pane-phone-label');
  const dualDeskFit = document.getElementById('dual-desktop-fit');
  const dualDeskInner = document.getElementById('dual-desktop-inner');
  const dualDeskScale = document.getElementById('dual-desk-scale');
  const dualDeskFrame = document.getElementById('dual-frame-desktop');
  const dualPhoneFit = document.getElementById('dual-phone-fit');
  const dualPhoneInner = document.getElementById('dual-phone-inner');
  const dualPhoneScale = document.getElementById('dual-phone-scale');
  const dualPhoneFrame = document.getElementById('dual-frame-phone');
  const siteStage = document.getElementById('site-stage');
  const siteGrid = document.getElementById('site-grid');
  const siteSummary = document.getElementById('site-summary');
  const siteCountAll = document.getElementById('site-count-all');
  const siteCountNotes = document.getElementById('site-count-notes');
  const siteNoteBtn = document.getElementById('site-note-btn');
  const siteFilterBtns = Array.from(document.querySelectorAll('[data-site-filter]'));
  const sseDot = document.getElementById('sse-dot');
  const clientBrand = document.getElementById('client-brand');
  const viewPageBtn = document.getElementById('view-page-btn');
  const viewSiteBtn = document.getElementById('view-site-btn');
  const routeLabel = document.getElementById('route-label');
  const routePop = document.getElementById('route-pop');
  const routePopTitle = document.getElementById('route-pop-title');
  const routeSearch = document.getElementById('route-search');
  const routeList = document.getElementById('route-list');
  const pageVpSeg = document.getElementById('page-vp-seg');
  const siteDensitySeg = document.getElementById('site-density-seg');
  const dualBtn = document.getElementById('dual-btn');
  const desktopBtn = document.getElementById('desktop-btn');
  const phoneBtn = document.getElementById('phone-btn');
  const densityBtns = Array.from(document.querySelectorAll('[data-density]'));
  const langEnBtn = document.getElementById('lang-en-btn');
  const langFrBtn = document.getElementById('lang-fr-btn');
  const railToggle = document.getElementById('rail-toggle');
  const railTitle = document.getElementById('client-rail-title');
  const dockCount = document.getElementById('dock-count');
  const dockSend = document.getElementById('dock-send');
  const dockSendLabel = document.getElementById('dock-send-label');
  const dockUnsent = document.getElementById('dock-unsent');
  const modePill = document.getElementById('mode-pill');
  const pickBtn = document.getElementById('client-pick-btn');
  const copyBtn = document.getElementById('client-copy-btn');
  const modeHint = document.getElementById('mode-hint');
  const commentComposer = document.getElementById('comment-composer');
  const commentComposerTitle = document.getElementById('comment-composer-title');
  const commentCancel = document.getElementById('comment-cancel');
  const commentTarget = document.getElementById('comment-target');
  const commentText = document.getElementById('comment-text');
  const commentSave = document.getElementById('comment-save');
  const notesList = document.getElementById('notes-list');
  const clientNameLabel = document.getElementById('client-name-label');
  const clientNameInput = document.getElementById('client-name');
  const sendDirections = document.getElementById('send-directions');
  const approveBtn = document.getElementById('client-approve-btn');
  const refineBtn = document.getElementById('client-refine-btn');
  const sendNote = document.getElementById('send-note');
  const sendSubmit = document.getElementById('send-submit');
  const sendMeta = document.getElementById('send-meta');
  const sentBanner = document.getElementById('client-sent-banner');
  const errorBanner = document.getElementById('client-error-banner');

  let curWidth = __BR_CFG__.width === 390 ? 390 : 1440;
  let dualMode = Boolean(__BR_CFG__.dual);
  let viewMode = __BR_CFG__.view === 'site' ? 'site' : 'page';
  let siteDensity = ['1440', '390', 'both'].includes(__BR_CFG__.density) ? __BR_CFG__.density : '1440';
  let siteFilter = 'all';
  let activePane = 'desktop';
  let lastPath = __BR_CFG__.path || '/';
  let pendingNavTarget = null;
  let pendingNavAt = 0;
  const pendingNavAligned = new Set();
  let peerSync = null;
  let railOpen = window.innerWidth >= 820;
  let allRoutes = [];
  let siteRoutes = [];
  let siteMeta = { totalRoutes: 0, truncated: false, sharedNotes: 0 };
  let siteObserver = null;
  let siteResizeObserver = null;
  let currentDraft = null;
  let draftSourceFrame = null;
  let pendingJump = null;
  let sendDirection = '';
  let lastStore = null;
  let iframeCopyEditing = false;
  let clientAuthorName = '';
  let sentSuccessVisible = false;

  try {
    clientAuthorName = String(window.localStorage.getItem(NAME_STORAGE_KEY) || '').trim().slice(0, 60);
  } catch {}
  if (clientNameInput) clientNameInput.value = clientAuthorName;

  const allPreviewFrames = () => [frame, dualDeskFrame, dualPhoneFrame].filter(Boolean);
  const activeFrame = () => (dualMode ? (activePane === 'phone' ? dualPhoneFrame : dualDeskFrame) : frame);
  const postToFrame = (f, msg) => {
    if (!f || !f.contentWindow) return;
    const check = validateShellMessage(msg, { clientMode: true });
    if (!check.ok) {
      if (!check.ignored) recordProtocolRejection('client-send', msg, check.reason);
      return;
    }
    try { f.contentWindow.postMessage(msg, window.location.origin); } catch {}
  };
  const neutralizeAndClearIframes = (containerEl) => {
    if (!containerEl) return;
    for (const ifr of Array.from(containerEl.querySelectorAll('iframe'))) {
      try { ifr.src = 'about:blank'; } catch {}
      ifr.remove();
    }
    containerEl.innerHTML = '';
  };
  const normalizeFrameRoute = (rawPath) => {
    const clean = String(rawPath || '').trim().split('#')[0].split('?')[0];
    if (!clean || clean === 'blank' || !clean.startsWith('/')) return '';
    return /^\/index\.html?$/i.test(clean) ? '/' : clean;
  };
  const readLoadedFrameRoute = (f) => {
    if (!f) return '';
    const src = f.getAttribute('src') || '';
    if (!src || src === 'about:blank') return '';
    try {
      const p = normalizeFrameRoute(f.contentWindow?.location?.pathname);
      if (p) return p;
    } catch {}
    return '';
  };

  const broadcastClientMeta = () => {
    for (const f of allPreviewFrames()) {
      postToFrame(f, {
        type: 'baseline-review:client-meta',
        clientMode: true,
        lang: curLang,
        authorName: clientAuthorName,
      });
    }
  };

  const setRailOpen = (open) => {
    railOpen = Boolean(open);
    document.body.dataset.rail = railOpen ? 'open' : 'closed';
    if (railToggle) railToggle.setAttribute('aria-expanded', String(railOpen));
    window.requestAnimationFrame(() => syncFit());
  };
  setRailOpen(railOpen);
  if (railToggle) railToggle.addEventListener('click', () => setRailOpen(!railOpen));

  const closeRoutePop = () => {
    if (routePop) routePop.hidden = true;
    if (routeLabel) routeLabel.setAttribute('aria-expanded', 'false');
  };

  const setError = (msg) => {
    if (!errorBanner) return;
    if (!msg) {
      errorBanner.hidden = true;
      errorBanner.textContent = '';
    } else {
      errorBanner.textContent = msg;
      errorBanner.hidden = false;
    }
  };

  const setSentBanner = (visible) => {
    sentSuccessVisible = Boolean(visible);
    if (!sentBanner) return;
    sentBanner.textContent = t('sentBanner');
    sentBanner.hidden = !sentSuccessVisible;
  };

  const setModeHint = (text) => {
    if (!modeHint) return;
    modeHint.textContent = text || '';
    modeHint.hidden = !text;
  };

  const currentPath = () => {
    if (pendingNavTarget && (Date.now() - pendingNavAt) < 8000) {
      return pendingNavTarget;
    }
    if (peerSync && (Date.now() - peerSync.at) < 8000) {
      return peerSync.route;
    }
    const p = readLoadedFrameRoute(activeFrame());
    if (p) return p;
    return lastPath || '/';
  };

  const syncUrl = (pathOverride = null) => {
    const p = pathOverride || currentPath();
    lastPath = p;
    if (routeLabel) routeLabel.textContent = p;
    const next = new URL(window.location.href);
    next.searchParams.set('mode', 'client');
    next.searchParams.set('lang', curLang);
    next.searchParams.set('path', p);
    next.searchParams.delete('token');
    if (dualMode) {
      next.searchParams.set('dual', '1');
      next.searchParams.delete('w');
    } else {
      next.searchParams.delete('dual');
      next.searchParams.set('w', String(curWidth));
    }
    if (viewMode === 'site') {
      next.searchParams.set('view', 'site');
      if (siteDensity !== '1440') next.searchParams.set('density', siteDensity);
      else next.searchParams.delete('density');
    } else {
      next.searchParams.delete('view');
      next.searchParams.delete('density');
    }
    try { history.replaceState(null, '', next.toString()); } catch {}
  };

  const applyTranslations = () => {
    document.documentElement.lang = curLang;
    document.body.dataset.lang = curLang;
    document.title = `${t('pageTitle')} · ${lastPath}`;
    if (clientBrand) clientBrand.textContent = t('brand');
    if (viewPageBtn) viewPageBtn.textContent = t('viewPage');
    if (viewSiteBtn) viewSiteBtn.textContent = t('viewSite');
    if (dualBtn) dualBtn.textContent = t('vpBoth');
    if (desktopBtn) desktopBtn.textContent = t('vpDesktop');
    if (phoneBtn) phoneBtn.textContent = t('vpPhone');
    if (paneDesktopLabel) paneDesktopLabel.textContent = t('desktopPane');
    if (panePhoneLabel) panePhoneLabel.textContent = t('phonePane');
    for (const db of densityBtns) {
      const d = db.dataset.density;
      db.textContent = d === '390' ? t('vpPhone') : (d === 'both' ? t('vpBoth') : t('vpDesktop'));
    }
    if (langEnBtn) langEnBtn.setAttribute('aria-pressed', String(curLang === 'en'));
    if (langFrBtn) langFrBtn.setAttribute('aria-pressed', String(curLang === 'fr'));
    if (railToggle) railToggle.textContent = t('feedback');
    if (railTitle) railTitle.textContent = t('feedback');
    if (dockSendLabel) dockSendLabel.textContent = t('sendFeedback');
    if (pickBtn) {
      pickBtn.textContent = t('commentBtn');
      pickBtn.title = t('commentBtnTitle');
    }
    if (copyBtn) {
      copyBtn.textContent = t('copyBtn');
      copyBtn.title = t('copyBtnTitle');
    }
    if (routePopTitle) routePopTitle.textContent = t('switchPage');
    if (routeSearch) {
      routeSearch.placeholder = t('filterPages');
      routeSearch.setAttribute('aria-label', t('filterPages'));
    }
    if (routeLabel) routeLabel.title = t('switchPage');
    if (siteNoteBtn) siteNoteBtn.textContent = t('siteNoteBtn');
    const allFilterLabel = document.getElementById('site-filter-all-label');
    const notesFilterLabel = document.getElementById('site-filter-notes-label');
    if (allFilterLabel) allFilterLabel.textContent = t('allPages');
    if (notesFilterLabel) notesFilterLabel.textContent = t('withNotes');
    if (commentComposerTitle) commentComposerTitle.textContent = t('newComment');
    if (commentCancel) commentCancel.textContent = t('cancel');
    if (commentText) commentText.placeholder = t('commentPlaceholder');
    if (commentSave && !commentSave.disabled) commentSave.textContent = t('saveComment');
    if (clientNameLabel) clientNameLabel.textContent = t('yourNameLabel');
    if (clientNameInput) clientNameInput.placeholder = t('yourNamePlaceholder');
    if (approveBtn) approveBtn.textContent = t('approve');
    if (refineBtn) refineBtn.textContent = t('requestChanges');
    if (sendNote) sendNote.placeholder = t('overallNotePlaceholder');
    if (sendSubmit && !sendSubmit.disabled) sendSubmit.textContent = t('sendFeedback');
    if (sentBanner && sentSuccessVisible) sentBanner.textContent = t('sentBanner');
    if (pickBtn?.getAttribute('aria-pressed') === 'true') setModeHint(t('pickHint'));
    else if (copyBtn?.getAttribute('aria-pressed') === 'true') setModeHint(t('copyHint'));
    if (sseDot) {
      const st = sseDot.dataset.sse || 'live';
      sseDot.title = st === 'live' ? t('sseLive') : (st === 'reconnecting' ? t('sseReconnecting') : t('sseOffline'));
    }
    if (lastStore) renderNotes(lastStore);
    if (viewMode === 'site' && siteRoutes.length) renderSiteGrid();
    broadcastClientMeta();
  };

  const setLang = (nextLang) => {
    const clean = nextLang === 'fr' ? 'fr' : 'en';
    if (clean === curLang) return;
    curLang = clean;
    try { window.localStorage.setItem(LANG_STORAGE_KEY, curLang); } catch {}
    applyTranslations();
    syncUrl();
  };
  if (langEnBtn) langEnBtn.addEventListener('click', () => setLang('en'));
  if (langFrBtn) langFrBtn.addEventListener('click', () => setLang('fr'));

  if (clientNameInput) {
    clientNameInput.addEventListener('input', () => {
      clientAuthorName = clientNameInput.value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 60);
      try { window.localStorage.setItem(NAME_STORAGE_KEY, clientAuthorName); } catch {}
      broadcastClientMeta();
    });
  }

  const syncActiveToolsToFrame = (targetFrame, { active = true } = {}) => {
    if (!targetFrame) return;
    for (const [cmd, btn] of [['pick', pickBtn], ['copy-edit', copyBtn]]) {
      const pressed = active && btn?.getAttribute('aria-pressed') === 'true';
      postToFrame(targetFrame, { type: 'baseline-review:cmd', action: cmd, enabled: pressed });
    }
  };
  const syncActiveToolsAcrossFrames = () => {
    const activeTargets = new Set(dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()]);
    for (const f of allPreviewFrames()) {
      syncActiveToolsToFrame(f, { active: activeTargets.has(f) });
    }
  };
  const clearAllTools = () => {
    if (pickBtn) pickBtn.setAttribute('aria-pressed', 'false');
    if (copyBtn) copyBtn.setAttribute('aria-pressed', 'false');
    for (const f of allPreviewFrames()) {
      postToFrame(f, { type: 'baseline-review:cmd', action: 'pick', enabled: false });
      postToFrame(f, { type: 'baseline-review:cmd', action: 'copy-edit', enabled: false });
    }
    setModeHint('');
  };

  const toggleTool = (cmd) => {
    const targetBtn = cmd === 'pick' ? pickBtn : (cmd === 'copy-edit' ? copyBtn : null);
    if (!targetBtn) return;
    const nextOn = targetBtn.getAttribute('aria-pressed') !== 'true';
    clearAllTools();
    if (nextOn) {
      targetBtn.setAttribute('aria-pressed', 'true');
      setModeHint(cmd === 'pick' ? t('pickHint') : t('copyHint'));
      if (!railOpen) setRailOpen(true);
    }
    syncActiveToolsAcrossFrames();
  };
  if (pickBtn) pickBtn.addEventListener('click', () => toggleTool('pick'));
  if (copyBtn) copyBtn.addEventListener('click', () => toggleTool('copy-edit'));

  const syncFit = () => {
    if (viewMode === 'site' || !stage) return;
    if (dualMode) {
      if (!dualStage || dualStage.hidden || stage.clientWidth < 100) return;
      const gap = 16;
      const availTotal = Math.max(280, Math.floor(stage.clientWidth - 28));
      const stacked = availTotal < 576;
      let deskVisW;
      let phoneVisW;
      if (stacked) {
        dualStage.dataset.layout = 'stacked';
        dualStage.style.gridTemplateColumns = 'minmax(0, 1fr)';
        deskVisW = Math.min(1440, availTotal);
        phoneVisW = Math.min(390, availTotal);
      } else {
        delete dualStage.dataset.layout;
        const innerW = availTotal - gap;
        if (innerW >= 1070) {
          phoneVisW = 390;
          deskVisW = Math.min(1440, Math.max(240, innerW - 390));
        } else {
          const ratio = Math.max(0, Math.min(1, (innerW - 560) / (1070 - 560)));
          phoneVisW = Math.round(180 + ratio * 210);
          deskVisW = Math.min(1440, Math.max(240, innerW - phoneVisW));
        }
        dualStage.style.gridTemplateColumns = `${Math.round(deskVisW)}px ${Math.round(phoneVisW)}px`;
      }
      const scale = Math.min(1, deskVisW / 1440);
      const phoneScale = Math.min(1, phoneVisW / 390);
      const rawH = Math.max(360, stage.clientHeight - 102);
      if (dualDeskFit && dualDeskInner && dualDeskFrame) {
        dualDeskFit.style.width = `${Math.round(deskVisW)}px`;
        dualDeskInner.style.transform = scale < 0.999 ? `scale(${scale.toFixed(4)})` : 'none';
        dualDeskFrame.style.height = `${Math.round(rawH / Math.max(0.22, scale))}px`;
        dualDeskFit.style.height = `${Math.round(rawH)}px`;
        if (dualDeskScale) dualDeskScale.textContent = `${Math.round(scale * 100)}%`;
      }
      if (dualPhoneFit && dualPhoneInner && dualPhoneFrame) {
        dualPhoneFit.style.width = `${Math.round(phoneVisW)}px`;
        dualPhoneInner.style.transform = phoneScale < 0.999 ? `scale(${phoneScale.toFixed(4)})` : 'none';
        dualPhoneFrame.style.height = `${Math.round(rawH / Math.max(0.25, phoneScale))}px`;
        dualPhoneFit.style.height = `${Math.round(rawH)}px`;
        if (dualPhoneScale) dualPhoneScale.textContent = phoneScale < 0.999 ? `${Math.round(phoneScale * 100)}%` : '';
      }
      return;
    }
    if (!stageFit || !frameWrap || !frame) return;
    const availW = Math.max(320, stage.clientWidth - 28);
    const scale = Math.min(1, availW / curWidth);
    const rawH = Math.max(360, stage.clientHeight - 86);
    frame.style.width = `${curWidth}px`;
    frame.style.height = `${Math.round(rawH / Math.max(0.25, scale))}px`;
    frameWrap.style.transform = scale < 0.999 ? `scale(${scale.toFixed(4)})` : 'none';
    stageFit.style.width = `${Math.round(curWidth * scale)}px`;
    stageFit.style.height = `${Math.round(rawH)}px`;
  };

  const syncSize = () => {
    const inSite = viewMode === 'site';
    document.body.dataset.view = viewMode;
    if (viewPageBtn) viewPageBtn.setAttribute('aria-pressed', String(!inSite));
    if (viewSiteBtn) viewSiteBtn.setAttribute('aria-pressed', String(inSite));
    if (pageVpSeg) pageVpSeg.hidden = inSite;
    if (siteDensitySeg) siteDensitySeg.hidden = !inSite;
    if (modePill) modePill.hidden = inSite;
    if (dualBtn) dualBtn.setAttribute('aria-pressed', String(dualMode));
    if (desktopBtn) desktopBtn.setAttribute('aria-pressed', String(!dualMode && curWidth === 1440));
    if (phoneBtn) phoneBtn.setAttribute('aria-pressed', String(!dualMode && curWidth === 390));
    for (const db of densityBtns) db.setAttribute('aria-pressed', String(db.dataset.density === siteDensity));
  };

  const setActivePane = (name) => {
    activePane = name === 'phone' ? 'phone' : 'desktop';
    if (paneDesktop) paneDesktop.dataset.active = String(activePane === 'desktop');
    if (panePhone) panePhone.dataset.active = String(activePane === 'phone');
  };
  if (paneDesktop) paneDesktop.addEventListener('pointerdown', () => setActivePane('desktop'));
  if (panePhone) panePhone.addEventListener('pointerdown', () => setActivePane('phone'));

  const frameMatchesPath = (f, target) => {
    if (!f) return true;
    const normTarget = normalizeFrameRoute(target) || '/';
    const src = f.getAttribute('src') || '';
    if (!src || src === 'about:blank') return false;
    const cur = readLoadedFrameRoute(f);
    if (cur) return cur === normTarget;
    return (normalizeFrameRoute(src) || '/') === normTarget;
  };

  const teardownSiteGrid = () => {
    if (siteObserver) { siteObserver.disconnect(); siteObserver = null; }
    if (siteResizeObserver) { siteResizeObserver.disconnect(); siteResizeObserver = null; }
    if (siteGrid) neutralizeAndClearIframes(siteGrid);
  };

  const setViewport = ({ dual: nextDual, width: nextWidth = curWidth, pathOverride = null }) => {
    const p = pathOverride ? (normalizeFrameRoute(pathOverride) || '/') : currentPath();
    lastPath = p;
    viewMode = 'page';
    teardownSiteGrid();
    dualMode = Boolean(nextDual);
    if (!dualMode) curWidth = nextWidth === 390 ? 390 : 1440;
    if (siteStage) siteStage.hidden = true;
    if (stageFit) stageFit.hidden = dualMode;
    if (dualStage) dualStage.hidden = !dualMode;
    let startedNav = false;
    if (dualMode) {
      if (pathOverride || !frameMatchesPath(dualDeskFrame, p)) {
        dualDeskFrame.src = p;
        startedNav = true;
      }
      if (pathOverride || !frameMatchesPath(dualPhoneFrame, p)) {
        dualPhoneFrame.src = p;
        startedNav = true;
      }
    } else if (frame) {
      if (pathOverride || !frameMatchesPath(frame, p)) {
        frame.src = p;
        startedNav = true;
      }
      frame.style.width = `${curWidth}px`;
    }
    if (startedNav) {
      pendingNavTarget = p;
      pendingNavAt = Date.now();
      pendingNavAligned.clear();
      peerSync = null;
    }
    syncSize();
    syncFit();
    syncActiveToolsAcrossFrames();
    syncUrl(p);
  };

  if (dualBtn) dualBtn.addEventListener('click', () => setViewport({ dual: true }));
  if (desktopBtn) desktopBtn.addEventListener('click', () => setViewport({ dual: false, width: 1440 }));
  if (phoneBtn) phoneBtn.addEventListener('click', () => setViewport({ dual: false, width: 390 }));

  const scaleSitePreview = (previewEl) => {
    const ifr = previewEl.querySelector('iframe');
    if (!ifr) return;
    const targetW = Number(previewEl.dataset.vw) || 1440;
    const availW = previewEl.clientWidth;
    if (availW < 20) return;
    const scale = availW / targetW;
    ifr.style.width = `${targetW}px`;
    ifr.style.height = `${Math.max(240, Math.round(previewEl.clientHeight / Math.max(0.05, scale)))}px`;
    ifr.style.transform = `scale(${scale.toFixed(4)})`;
  };

  const hydrateSiteFrame = (previewEl, routeItem, vw) => {
    if (!previewEl || previewEl.querySelector('iframe')) return;
    const urlPath = routeItem.url || routeItem.path || '/';
    const ifr = document.createElement('iframe');
    ifr.title = `${routeItem.path} ${vw}px`;
    ifr.loading = 'lazy';
    ifr.src = urlPath;
    ifr.addEventListener('load', () => {
      postToFrame(ifr, {
        type: 'baseline-review:shell-ready',
        pane: vw === 390 ? 'phone' : 'desktop',
        hidePins: true,
        clientMode: true,
        lang: curLang,
        authorName: clientAuthorName,
      });
      scaleSitePreview(previewEl);
    });
    previewEl.textContent = '';
    previewEl.appendChild(ifr);
    scaleSitePreview(previewEl);
  };

  const updateSiteSummary = () => {
    const total = siteRoutes.length;
    const withNotes = siteRoutes.filter((r) => (r.openNotes || 0) > 0).length;
    if (siteCountAll) siteCountAll.textContent = String(total);
    if (siteCountNotes) siteCountNotes.textContent = String(withNotes);
    if (siteSummary) {
      const parts = [t('siteSummaryPages', total)];
      if (withNotes > 0) parts.push(t('siteSummaryNotes', withNotes));
      if ((siteMeta.sharedNotes || 0) > 0) parts.push(t('siteSummaryShared', siteMeta.sharedNotes));
      siteSummary.textContent = parts.join(' · ');
    }
  };

  const renderSiteGrid = () => {
    if (!siteGrid) return;
    if (siteObserver) { siteObserver.disconnect(); siteObserver = null; }
    if (siteResizeObserver) { siteResizeObserver.disconnect(); siteResizeObserver = null; }
    siteGrid.dataset.density = siteDensity;
    neutralizeAndClearIframes(siteGrid);
    updateSiteSummary();
    for (const fb of siteFilterBtns) fb.setAttribute('aria-pressed', String(fb.dataset.siteFilter === siteFilter));

    const shown = siteRoutes.filter((item) => (siteFilter === 'notes' ? (item.openNotes || 0) > 0 : true));
    if (!shown.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-hint';
      empty.textContent = t('siteEmpty');
      siteGrid.appendChild(empty);
      return;
    }

    if (typeof IntersectionObserver !== 'undefined') {
      siteObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const pEl = entry.target;
          const routeItem = siteRoutes.find((r) => r.path === pEl.dataset.route);
          if (routeItem) hydrateSiteFrame(pEl, routeItem, Number(pEl.dataset.vw) || 1440);
          siteObserver?.unobserve(pEl);
        }
      }, { root: stage, rootMargin: '180px' });
    }
    if (typeof ResizeObserver !== 'undefined') {
      siteResizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          if (entry.target?.isConnected) scaleSitePreview(entry.target);
        }
      });
    }

    const widths = siteDensity === 'both' ? [1440, 390] : [siteDensity === '390' ? 390 : 1440];
    let mounted = 0;
    for (const item of shown) {
      const card = document.createElement('article');
      card.className = 'site-card';
      card.dataset.route = item.path;

      const head = document.createElement('div');
      head.className = 'site-card__head';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'site-card__open';
      openBtn.title = t('openPageTitle', item.path);
      const pathSpan = document.createElement('span');
      pathSpan.className = 'site-card__path';
      pathSpan.textContent = item.path;
      openBtn.appendChild(pathSpan);
      openBtn.addEventListener('click', () => setViewport({ dual: dualMode, width: curWidth, pathOverride: item.path }));

      const badges = document.createElement('div');
      badges.className = 'site-card__badges';
      if ((item.openNotes || 0) > 0) {
        const ntBadge = document.createElement('span');
        ntBadge.className = 'sbadge sbadge--note';
        ntBadge.textContent = t('noteCount', item.openNotes);
        badges.appendChild(ntBadge);
      }
      head.append(openBtn, badges);

      const body = document.createElement('div');
      body.className = 'site-card__body';
      body.addEventListener('click', () => setViewport({ dual: dualMode, width: curWidth, pathOverride: item.path }));

      for (const vw of widths) {
        const preview = document.createElement('div');
        preview.className = `site-preview ${vw === 390 ? 'site-preview--phone' : 'site-preview--desktop'}`;
        preview.dataset.route = item.path;
        preview.dataset.vw = String(vw);
        const ph = document.createElement('div');
        ph.className = 'site-preview__placeholder';
        ph.textContent = vw === 390 ? t('vpPhone') : t('vpDesktop');
        preview.appendChild(ph);
        body.appendChild(preview);
        if (siteResizeObserver) siteResizeObserver.observe(preview);
        if (mounted < 6) {
          hydrateSiteFrame(preview, item, vw);
          mounted += 1;
        } else if (siteObserver) {
          siteObserver.observe(preview);
        }
      }

      const foot = document.createElement('div');
      foot.className = 'site-card__foot';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'site-card__title';
      titleSpan.textContent = item.title || item.path;
      foot.appendChild(titleSpan);

      card.append(head, body, foot);
      siteGrid.appendChild(card);
    }
  };

  const loadOverview = async () => {
    if (siteSummary) siteSummary.textContent = t('siteLoading');
    try {
      const res = await fetch('/__review/overview?mode=client', { cache: 'no-store' });
      if (!res.ok) throw Error('overview failed');
      const data = await res.json();
      siteRoutes = Array.isArray(data.routes) ? data.routes : [];
      siteMeta = { totalRoutes: data.totalRoutes || siteRoutes.length, truncated: Boolean(data.truncated), sharedNotes: data.sharedNotes || 0 };
      renderSiteGrid();
    } catch {
      if (siteSummary) siteSummary.textContent = t('siteFailed');
    }
  };

  const setViewMode = (nextView) => {
    viewMode = nextView === 'site' ? 'site' : 'page';
    closeRoutePop();
    if (viewMode === 'site') {
      clearAllTools();
      if (stageFit) stageFit.hidden = true;
      if (dualStage) dualStage.hidden = true;
      if (siteStage) siteStage.hidden = false;
      syncSize();
      syncUrl();
      loadOverview();
    } else {
      setViewport({ dual: dualMode, width: curWidth });
    }
  };
  if (viewPageBtn) viewPageBtn.addEventListener('click', () => setViewMode('page'));
  if (viewSiteBtn) viewSiteBtn.addEventListener('click', () => setViewMode('site'));
  for (const db of densityBtns) {
    db.addEventListener('click', () => {
      const next = db.dataset.density;
      if (!['1440', '390', 'both'].includes(next)) return;
      siteDensity = next;
      syncSize();
      syncUrl();
      if (viewMode === 'site') renderSiteGrid();
    });
  }
  for (const fb of siteFilterBtns) {
    fb.addEventListener('click', () => {
      siteFilter = fb.dataset.siteFilter === 'notes' ? 'notes' : 'all';
      renderSiteGrid();
    });
  }

  // Route switcher
  const renderRouteList = (q = '') => {
    if (!routeList) return;
    const needle = q.trim().toLowerCase();
    const shown = needle ? allRoutes.filter((r) => r.toLowerCase().includes(needle)) : allRoutes;
    routeList.innerHTML = '';
    if (!shown.length) {
      routeList.innerHTML = `<li><span class="size">${t('noMatchingPages')}</span></li>`;
      return;
    }
    for (const r of shown) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pop-item';
      b.textContent = r;
      if (r === lastPath) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => {
        closeRoutePop();
        setViewport({ dual: dualMode, width: curWidth, pathOverride: r });
      });
      li.appendChild(b);
      routeList.appendChild(li);
    }
  };
  const loadRoutes = async () => {
    if (routeList) routeList.innerHTML = `<li><span class="size">${t('loadingPages')}</span></li>`;
    try {
      const res = await fetch('/__review/pages?mode=client', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      allRoutes = Array.isArray(data.pages) && data.pages.length ? data.pages : ['/'];
      if (routeSearch) routeSearch.hidden = allRoutes.length < 6;
      renderRouteList(routeSearch?.value || '');
    } catch {}
  };
  if (routeLabel) {
    routeLabel.addEventListener('click', () => {
      const open = routePop?.hidden;
      if (routePop) routePop.hidden = !open;
      routeLabel.setAttribute('aria-expanded', String(Boolean(open)));
      if (open) loadRoutes();
    });
  }
  if (routeSearch) routeSearch.addEventListener('input', () => renderRouteList(routeSearch.value));

  // Composer & Feedback rail
  const clearCommentDraft = () => {
    currentDraft = null;
    if (commentComposer) commentComposer.hidden = true;
    if (commentText) commentText.value = '';
    if (draftSourceFrame) postToFrame(draftSourceFrame, { type: 'baseline-review:cmd', action: 'clear-draft' });
    draftSourceFrame = null;
  };
  if (commentCancel) commentCancel.addEventListener('click', clearCommentDraft);

  if (siteNoteBtn) {
    siteNoteBtn.addEventListener('click', () => {
      currentDraft = {
        kind: 'site',
        scope: 'shared',
        page: '*',
        selector: 'site',
        label: t('wholeSite'),
      };
      draftSourceFrame = null;
      if (commentTarget) commentTarget.textContent = t('siteNoteTarget');
      if (commentComposer) commentComposer.hidden = false;
      if (!railOpen) setRailOpen(true);
      window.setTimeout(() => commentText?.focus(), 30);
    });
  }

  const saveDraftComment = async () => {
    if (!currentDraft) return;
    const text = (commentText?.value || '').trim();
    if (!text) return;
    setError('');
    setSentBanner(false);
    if (commentSave) {
      commentSave.disabled = true;
      commentSave.textContent = t('saving');
    }
    try {
      const payload = {
        kind: currentDraft.kind || 'element',
        page: currentDraft.page || lastPath || '/',
        ...(currentDraft.scope === 'shared' ? { scope: 'shared' } : {}),
        selector: currentDraft.selector || 'body',
        ...(currentDraft.label ? { label: currentDraft.label } : {}),
        ...(currentDraft.sectionSelector ? { sectionSelector: currentDraft.sectionSelector } : {}),
        ...(currentDraft.sectionLabel ? { sectionLabel: currentDraft.sectionLabel } : {}),
        ...(currentDraft.elementText ? { elementText: currentDraft.elementText } : {}),
        ...(currentDraft.viewport ? { viewport: currentDraft.viewport } : {}),
        ...(currentDraft.pane ? { pane: currentDraft.pane } : {}),
        ...(currentDraft.scrollY !== undefined ? { scrollY: currentDraft.scrollY } : {}),
        ...(currentDraft.box ? { box: currentDraft.box } : {}),
        ...(currentDraft.region ? { region: currentDraft.region } : {}),
        ...(currentDraft.source ? { source: currentDraft.source } : {}),
        author: 'client',
        ...(clientAuthorName ? { authorName: clientAuthorName } : {}),
        text,
      };
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.status === 429) {
        setError(t('rateLimited'));
        return;
      }
      if (!res.ok) {
        setError(t('saveFailed'));
        return;
      }
      const data = await res.json();
      clearCommentDraft();
      if (data.store) renderNotes(data.store);
      else await loadNotes();
    } catch {
      setError(t('saveFailed'));
    } finally {
      if (commentSave) {
        commentSave.disabled = false;
        commentSave.textContent = t('saveComment');
      }
    }
  };
  if (commentSave) commentSave.addEventListener('click', saveDraftComment);
  if (commentText) {
    commentText.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        saveDraftComment();
      }
    });
  }

  for (const btn of sendDirections ? sendDirections.querySelectorAll('[data-dir]') : []) {
    btn.addEventListener('click', () => {
      setSentBanner(false);
      sendDirection = sendDirection === btn.dataset.dir ? '' : btn.dataset.dir;
      for (const x of sendDirections.querySelectorAll('[data-dir]')) {
        x.setAttribute('aria-pressed', String(x.dataset.dir === sendDirection));
      }
    });
  }

  const isDispatched = (c, lastSentMs) => {
    if (!c) return false;
    if (c.status === 'acknowledged' || c.sentAt) return true;
    if (!lastSentMs) return false;
    const eff = Math.max(Date.parse(c.createdAt || '') || 0, Date.parse(c.reopenedAt || '') || 0);
    return eff > 0 && eff <= lastSentMs;
  };

  const friendlyTargetName = (c) => {
    if (c.kind === 'site' || c.scope === 'shared' || c.page === '*') return t('wholeSite');
    return c.sectionLabel || c.label || c.page || '/';
  };

  const renderNotes = (store) => {
    if (store && typeof store === 'object') {
      if (lastStore && Number.isInteger(store.revision) && Number.isInteger(lastStore.revision) && store.revision < lastStore.revision) {
        return;
      }
      lastStore = store;
    }
    const all = Array.isArray(lastStore?.comments) ? lastStore.comments : [];
    const allowedKinds = new Set(['element', 'region', 'copy', 'site']);
    const open = all.filter((c) => allowedKinds.has(c.kind) && c.status !== 'resolved' && c.status !== 'dismissed');
    const lastSentMs = lastStore?.lastSentAt ? Date.parse(lastStore.lastSentAt) : 0;
    const unsent = open.filter((c) => c.status === 'open' && !isDispatched(c, lastSentMs)).length;

    if (dockCount) dockCount.textContent = String(open.length);
    if (dockUnsent) {
      dockUnsent.textContent = String(unsent);
      dockUnsent.hidden = unsent === 0;
    }
    if (dockSend) dockSend.dataset.hasUnsent = String(unsent > 0);
    if (sendMeta) {
      sendMeta.textContent = unsent > 0 ? t('unsentCount', unsent) : (open.length > 0 ? t('allSent') : '');
    }

    if (!notesList) return;
    notesList.innerHTML = '';
    if (!open.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-hint';
      empty.textContent = t('emptyNotes');
      notesList.appendChild(empty);
      return;
    }

    for (const c of open.slice().reverse()) {
      const card = document.createElement('div');
      card.className = 'note-card';
      card.dataset.commentId = c.id || '';
      card.dataset.kind = c.kind || 'element';

      const meta = document.createElement('div');
      meta.className = 'note-meta';
      const sel = document.createElement('span');
      sel.className = 'note-sel';
      sel.textContent = friendlyTargetName(c);

      const badges = document.createElement('span');
      badges.className = 'note-badges';
      if (c.kind === 'copy' || c.kind === 'site' || c.kind === 'region') {
        const kb = document.createElement('span');
        kb.className = 'note-kind';
        kb.dataset.kind = c.kind;
        kb.textContent = c.kind === 'copy' ? t('badgeCopy') : (c.kind === 'site' ? t('badgeSite') : t('badgeRegion'));
        badges.appendChild(kb);
      }
      if (c.authorName) {
        const ab = document.createElement('span');
        ab.className = 'note-author-pill';
        ab.textContent = c.authorName;
        badges.appendChild(ab);
      }
      const st = document.createElement('span');
      st.className = 'note-status';
      const lifecycle = c.status === 'acknowledged' ? 'working' : (isDispatched(c, lastSentMs) ? 'sent' : 'draft');
      st.dataset.lifecycle = lifecycle;
      st.textContent = lifecycle === 'working' ? t('statusWorking') : (lifecycle === 'sent' ? t('statusSent') : t('statusDraft'));
      badges.appendChild(st);
      meta.append(sel, badges);

      const lines = [];
      if (Array.isArray(c.copyChanges) && c.copyChanges.length) {
        for (const cc of c.copyChanges.slice(0, 2)) {
          lines.push(`"${cc.before}" -> "${cc.after}"`);
        }
      }
      if (c.text) lines.push(c.text);

      const body = document.createElement('div');
      body.className = 'note-text';
      body.textContent = lines.join('\n');

      card.append(meta, body);

      if (Array.isArray(c.replies) && c.replies.length) {
        const repWrap = document.createElement('div');
        repWrap.className = 'note-replies';
        for (const r of c.replies) {
          if (!r?.text) continue;
          const item = document.createElement('div');
          item.className = 'note-reply';
          const who = document.createElement('span');
          who.className = 'note-reply__author';
          who.textContent = r.author === 'client' ? (c.authorName || t('feedback')) : t('studioAuthor');
          const txt = document.createElement('span');
          txt.className = 'note-reply__text';
          txt.textContent = r.text;
          item.append(who, txt);
          repWrap.appendChild(item);
        }
        if (repWrap.childElementCount) card.appendChild(repWrap);
      }

      const acts = document.createElement('div');
      acts.className = 'note-actions';
      const isShared = c.kind === 'site' || c.scope === 'shared' || c.page === '*';
      if (!isShared && c.selector && c.selector !== 'site' && c.selector !== 'region' && c.selector !== ':root') {
        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.className = 'btn btn--sm btn--ghost';
        jumpBtn.textContent = t('jump');
        jumpBtn.addEventListener('click', () => {
          const targetPage = c.page === '/index.html' ? '/' : (c.page || '/');
          const curPage = currentPath() === '/index.html' ? '/' : currentPath();
          const jumpMsg = {
            type: 'baseline-review:cmd',
            action: 'jump-section',
            selector: c.selector,
            commentId: c.id,
            ...(Number.isFinite(c.scrollY) ? { scrollY: c.scrollY } : {}),
          };
          if (viewMode === 'site' || curPage !== targetPage) {
            pendingJump = { page: targetPage, msg: jumpMsg };
            setViewport({ dual: dualMode, width: curWidth, pathOverride: targetPage });
          } else {
            pendingJump = null;
            postToFrame(activeFrame(), jumpMsg);
          }
        });
        acts.appendChild(jumpBtn);
      }
      if (c.author === 'client') {
        const remBtn = document.createElement('button');
        remBtn.type = 'button';
        remBtn.className = 'btn btn--sm btn--ghost';
        remBtn.textContent = t('remove');
        remBtn.addEventListener('click', async () => {
          setError('');
          const res = await fetch(`/__review/comments/${encodeURIComponent(c.id)}`, {
            method: 'DELETE',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({}),
          });
          if (res.status === 429) {
            setError(t('rateLimited'));
            return;
          }
          if (res.ok) {
            if (c.kind === 'copy' && Array.isArray(c.copyChanges)) {
              for (const cc of c.copyChanges) {
                if (cc.selector && typeof cc.before === 'string') {
                  for (const f of allPreviewFrames()) {
                    postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-copy-preview', selector: cc.selector, text: cc.before });
                  }
                }
              }
            }
            const data = await res.json().catch(() => ({}));
            if (data.store) renderNotes(data.store);
            else await loadNotes();
          }
        });
        acts.appendChild(remBtn);
      }
      if (acts.childElementCount) card.appendChild(acts);
      notesList.appendChild(card);
    }
  };

  const loadNotes = async () => {
    try {
      const res = await fetch('/__review/comments?mode=client', { cache: 'no-store' });
      if (!res.ok) return;
      const store = await res.json();
      renderNotes(store);
      for (const f of allPreviewFrames()) {
        postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-store', store });
      }
    } catch {}
  };

  const submitFeedback = async () => {
    if (!sendSubmit) return;
    setError('');
    sendSubmit.disabled = true;
    sendSubmit.textContent = t('sending');
    try {
      const body = {
        direction: sendDirection === 'approve' || sendDirection === 'refine' ? sendDirection : null,
        note: sendNote?.value.trim() || '',
      };
      if (clientAuthorName) body.authorName = clientAuthorName;
      const res = await fetch('/__review/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.status === 429) {
        setError(t('rateLimited'));
        return;
      }
      if (!res.ok) {
        setError(t('sendFailed'));
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (data.store) renderNotes(data.store);
      else await loadNotes();
      setSentBanner(true);
    } catch {
      setError(t('sendFailed'));
    } finally {
      sendSubmit.disabled = false;
      sendSubmit.textContent = t('sendFeedback');
    }
  };
  if (sendSubmit) sendSubmit.addEventListener('click', submitFeedback);
  if (dockSend) {
    dockSend.addEventListener('click', () => {
      if (!railOpen) setRailOpen(true);
      const sc = document.getElementById('send-card');
      if (sc) sc.scrollIntoView({ behavior: 'smooth', block: 'end' });
      sendSubmit?.focus();
    });
  }

  const syncDualPeerToRoute = (originFrame, nextRoute) => {
    if (!dualMode) return;
    const norm = normalizeFrameRoute(nextRoute);
    if (!norm) return;
    const peer = originFrame === dualDeskFrame
      ? dualPhoneFrame
      : (originFrame === dualPhoneFrame ? dualDeskFrame : null);
    if (!peer) return;
    const hasInFlightMismatch = Boolean(peerSync && peerSync.frame === peer && peerSync.route !== norm);
    if (!hasInFlightMismatch && frameMatchesPath(peer, norm)) {
      if (peerSync && peerSync.frame === peer && peerSync.route === norm) peerSync = null;
      return;
    }
    peerSync = { frame: peer, route: norm, at: Date.now() };
    peer.src = norm;
  };

  const reconcileClientFrameRoute = (srcFrame, rawRoute, { fromReady = false } = {}) => {
    const incoming = normalizeFrameRoute(rawRoute);
    if (!incoming) return { accepted: false, targetRoute: '', changed: false };
    if (peerSync && (Date.now() - peerSync.at) < 8000) {
      if (srcFrame === peerSync.frame) {
        if (fromReady && incoming === peerSync.route) peerSync = null;
        else return { accepted: false, targetRoute: peerSync.route, changed: false };
      }
    } else if (peerSync) {
      peerSync = null;
    }
    const navStillPending = Boolean(pendingNavTarget && (Date.now() - pendingNavAt) < 8000);
    if (navStillPending) {
      if (incoming === pendingNavTarget) {
        if (srcFrame) pendingNavAligned.add(srcFrame);
        const allAligned = dualMode
          ? (pendingNavAligned.has(dualDeskFrame) && pendingNavAligned.has(dualPhoneFrame))
          : true;
        const settledTarget = pendingNavTarget;
        if (allAligned) {
          pendingNavTarget = null;
          pendingNavAligned.clear();
        }
        return { accepted: true, targetRoute: settledTarget, changed: false };
      }
      if (srcFrame && pendingNavAligned.has(srcFrame)) {
        pendingNavTarget = null;
        pendingNavAligned.clear();
      } else {
        return { accepted: false, targetRoute: pendingNavTarget, changed: false };
      }
    } else if (pendingNavTarget) {
      pendingNavTarget = null;
      pendingNavAligned.clear();
    }
    return { accepted: true, targetRoute: incoming, changed: incoming !== normalizeFrameRoute(lastPath) };
  };

  // Frame bridge
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    const protoCheck = validateOverlayMessage(data);
    if (!protoCheck.ok) {
      if (!protoCheck.ignored) recordProtocolRejection('client-recv', data, protoCheck.reason);
      return;
    }
    const srcFrame = allPreviewFrames().find((f) => f && f.contentWindow === event.source) || null;
    if (data.type === 'baseline-review:overlay-ready') {
      if (srcFrame) {
        const paneName = srcFrame === dualPhoneFrame ? 'phone' : (srcFrame === dualDeskFrame ? 'desktop' : 'single');
        postToFrame(srcFrame, {
          type: 'baseline-review:shell-ready',
          pane: paneName,
          clientMode: true,
          lang: curLang,
          authorName: clientAuthorName,
        });
        syncActiveToolsToFrame(srcFrame, { active: dualMode || srcFrame === activeFrame() });
        if (lastStore) postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'apply-store', store: lastStore });
        const readyRoute = normalizeFrameRoute(data.route);
        if (readyRoute) {
          const res = reconcileClientFrameRoute(srcFrame, readyRoute, { fromReady: true });
          if (res.accepted) {
            syncUrl(res.targetRoute);
            if (res.changed) syncDualPeerToRoute(srcFrame, res.targetRoute);
          }
        }
        if (pendingJump && srcFrame === activeFrame()) {
          const jumpRoute = readyRoute || currentPath();
          if (jumpRoute === pendingJump.page) {
            const msg = pendingJump.msg;
            pendingJump = null;
            window.setTimeout(() => postToFrame(srcFrame, msg), 40);
          }
        }
      }
      return;
    }
    if (data.type === 'baseline-review:state') {
      const isVisiblePane = dualMode
        ? (srcFrame === dualDeskFrame || srcFrame === dualPhoneFrame)
        : (srcFrame === activeFrame());
      if (isVisiblePane && data.route) {
        const res = reconcileClientFrameRoute(srcFrame, data.route);
        if (res.accepted && res.changed) {
          syncUrl(res.targetRoute);
          syncDualPeerToRoute(srcFrame, res.targetRoute);
        }
      }
      return;
    }
    if (data.type === 'baseline-review:copy-editing') {
      iframeCopyEditing = Boolean(data.active);
      return;
    }
    if (data.type === 'baseline-review:copy-applied' && data.selector && typeof data.after === 'string') {
      setSentBanner(false);
      for (const f of allPreviewFrames()) {
        if (f !== srcFrame) {
          postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-copy-preview', selector: data.selector, text: data.after });
        }
      }
      return;
    }
    if (data.type === 'baseline-review:comment-draft' && data.draft) {
      const allowedKinds = new Set(['element', 'region', 'site']);
      const safeKind = allowedKinds.has(data.draft.kind) ? data.draft.kind : 'element';
      currentDraft = { ...data.draft, kind: safeKind };
      draftSourceFrame = srcFrame || activeFrame();
      clearAllTools();
      setSentBanner(false);
      if (commentTarget) {
        const fallbackLabel = safeKind === 'region' ? t('badgeRegion') : (data.draft.label || data.title || data.draft.selector || '');
        commentTarget.textContent = data.draft.sectionLabel || (safeKind === 'region' ? t('badgeRegion') : fallbackLabel);
      }
      if (commentText) commentText.value = '';
      if (commentComposer) commentComposer.hidden = false;
      if (!railOpen) setRailOpen(true);
      window.setTimeout(() => commentText?.focus(), 30);
      return;
    }
    if (data.type === 'baseline-review:shortcut' && data.key) {
      if (iframeCopyEditing && data.key !== 'Escape') return;
      handleClientShortcut(data.key);
      return;
    }
    if (data.type === 'baseline-review:scroll' && typeof data.ratio === 'number' && dualMode) {
      const peer = srcFrame === dualDeskFrame ? dualPhoneFrame : (srcFrame === dualPhoneFrame ? dualDeskFrame : null);
      if (peer) postToFrame(peer, { type: 'baseline-review:cmd', action: 'scroll-ratio', ratio: data.ratio });
    }
  });

  for (const f of allPreviewFrames()) {
    f.addEventListener('load', () => {
      const paneName = f === dualPhoneFrame ? 'phone' : (f === dualDeskFrame ? 'desktop' : 'single');
      postToFrame(f, {
        type: 'baseline-review:shell-ready',
        pane: paneName,
        clientMode: true,
        lang: curLang,
        authorName: clientAuthorName,
      });
      const loadedRoute = readLoadedFrameRoute(f);
      if (loadedRoute) {
        const res = reconcileClientFrameRoute(f, loadedRoute);
        if (res.accepted) {
          syncUrl(res.targetRoute);
          if (res.changed) syncDualPeerToRoute(f, res.targetRoute);
        } else if (res.targetRoute) {
          syncUrl(res.targetRoute);
        }
      } else {
        syncUrl(lastPath);
      }
      syncFit();
    });
  }

  // Client keyboard shortcuts: ONLY Escape, c (Comment), e (Suggest copy edit).
  // Hidden designer shortcuts (t, r, g, p, ?, Cmd/Ctrl+K) are intentionally disabled.
  const handleClientShortcut = (rawKey) => {
    const k = String(rawKey || '');
    if (k === 'Escape') {
      closeRoutePop();
      if (currentDraft) clearCommentDraft();
      clearAllTools();
      return;
    }
    const lower = k.toLowerCase();
    if (lower === 'c') toggleTool('pick');
    else if (lower === 'e') toggleTool('copy-edit');
  };

  document.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      handleClientShortcut('Escape');
      return;
    }
    const target = e.target;
    const typing = Boolean(target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/i.test(target.tagName || '')));
    if (typing || iframeCopyEditing || e.ctrlKey || e.metaKey || e.altKey) return;
    const lower = e.key.toLowerCase();
    if (lower === 'c' || lower === 'e') {
      e.preventDefault();
      handleClientShortcut(lower);
    }
  });

  // SSE live sync (redacted client stream)
  try {
    const es = new EventSource('/__review/events?mode=client');
    es.onopen = () => {
      if (sseDot) { sseDot.dataset.sse = 'live'; sseDot.title = t('sseLive'); }
    };
    es.onerror = () => {
      if (sseDot) {
        const closed = es.readyState === 2;
        sseDot.dataset.sse = closed ? 'offline' : 'reconnecting';
        sseDot.title = closed ? 'Disconnected' : t('sseReconnecting');
      }
    };
    es.addEventListener('store', (ev) => {
      try {
        const store = JSON.parse(ev.data);
        renderNotes(store);
        for (const f of allPreviewFrames()) {
          postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-store', store });
        }
        if (viewMode === 'site' && siteRoutes.length) {
          const active = (store.comments || []).filter((c) => c.status !== 'resolved' && c.status !== 'dismissed');
          const shared = active.filter((c) => c.kind === 'site' || c.scope === 'shared').length;
          const counts = new Map();
          for (const c of active) {
            if (c.kind === 'site' || c.scope === 'shared') continue;
            const p = c.page === '/index.html' ? '/' : (c.page || '/');
            counts.set(p, (counts.get(p) || 0) + 1);
          }
          siteMeta.sharedNotes = shared;
          siteRoutes = siteRoutes.map((r) => ({ ...r, openNotes: counts.get(r.path) || 0, sharedNotes: shared }));
          renderSiteGrid();
        }
      } catch {}
    });
  } catch {}

  if (typeof ResizeObserver !== 'undefined' && stage) {
    const ro = new ResizeObserver(() => window.requestAnimationFrame(() => syncFit()));
    ro.observe(stage);
  }
  window.addEventListener('resize', () => { syncFit(); syncSize(); });

  applyTranslations();
  if (viewMode === 'site') setViewMode('site');
  else { syncSize(); syncFit(); }
  loadNotes();
})();
