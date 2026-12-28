(() => {
  const __BR_CFG__ = window.__BR_CONFIG__ || {};
  const stageCol = document.getElementById('stage-col');
  const stage = document.getElementById('stage');
  const stageFit = document.getElementById('stage-fit');
  const frameWrap = document.getElementById('frame-wrap');
  const frame = document.getElementById('review-frame');
  const handle = document.getElementById('resize-handle');
  const label = document.getElementById('route-label');
  const routePop = document.getElementById('route-pop');
  const routeSearch = document.getElementById('route-search');
  const routeList = document.getElementById('route-list');
  const routeForm = document.getElementById('route-form');
  const routeInput = document.getElementById('route-input');
  const sizeLabel = document.getElementById('size-label');
  const dualStage = document.getElementById('dual-stage');
  const dualBtn = document.getElementById('dual-btn');
  const dualDeskFit = document.getElementById('dual-desktop-fit');
  const dualDeskInner = document.getElementById('dual-desktop-inner');
  const dualDeskScale = document.getElementById('dual-desk-scale');
  const dualDeskFrame = document.getElementById('dual-frame-desktop');
  const dualPhoneFit = document.getElementById('dual-phone-fit');
  const dualPhoneInner = document.getElementById('dual-phone-inner');
  const dualPhoneScale = document.getElementById('dual-phone-scale');
  const dualPhoneFrame = document.getElementById('dual-frame-phone');
  const roundStatusEl = document.getElementById('round-status');
  const roundStatusText = document.getElementById('round-status-text');
  const roundStatusElapsed = document.getElementById('round-status-elapsed');
  const sendStatusEl = document.getElementById('send-status');
  const sendStatusText = document.getElementById('send-status-text');
  const sendStatusElapsed = document.getElementById('send-status-elapsed');
  const sendStatusStep = document.getElementById('send-status-step');
  const sendStatusHint = document.getElementById('send-status-hint');
  const agentListenerEl = document.getElementById('agent-listener');
  const agentListenerText = document.getElementById('agent-listener-text');
  const resolvedRoundSection = document.getElementById('resolved-round-section');
  const resolvedRoundTitle = document.getElementById('resolved-round-title');
  const resolvedRoundCount = document.getElementById('resolved-round-count');
  const resolvedRoundList = document.getElementById('resolved-round-list');
  const paneDesktop = document.getElementById('pane-desktop');
  const panePhone = document.getElementById('pane-phone');
  const paneChip = document.getElementById('pane-chip');
  const paneSep = document.getElementById('pane-sep');
  const syncBtn = document.getElementById('sync-btn');
  const inspectBtn = document.getElementById('inspect-btn');
  const inspectPop = document.getElementById('inspect-pop');
  const railToggle = document.getElementById('rail-toggle');
  const diagBtn = document.getElementById('diag-btn');
  const diagPop = document.getElementById('diag-pop');
  const diagList = document.getElementById('diag-list');
  const diagMeta = document.getElementById('diag-meta');
  const modeBadge = document.getElementById('mode-badge');
  const doubtsSection = document.getElementById('doubts-section');
  const doubtsTitle = document.getElementById('doubts-title');
  const doubtsList = document.getElementById('doubts-list');
  const compareStage = document.getElementById('compare-stage');
  const compareBtn = document.getElementById('compare-btn');
  const compareLeft = document.getElementById('compare-frame-left');
  const compareRight = document.getElementById('compare-frame-right');
  const compareTop = document.getElementById('compare-top');
  const compareDivider = document.getElementById('compare-divider');
  const compareUrl = __BR_CFG__.compareUrl;
  const roundsBtn = document.getElementById('rounds-btn');
  const roundsCount = document.getElementById('rounds-count');
  const roundStage = document.getElementById('round-stage');
  const roundSelect = document.getElementById('round-select');
  const roundMeta = document.getElementById('round-meta');
  const roundDiffToggle = document.getElementById('round-diff-toggle');
  const roundResolvedCount = document.getElementById('round-resolved-count');
  const roundExitBtn = document.getElementById('round-exit-btn');
  const roundCurtain = document.getElementById('round-curtain');
  const roundBadgeBefore = document.getElementById('round-badge-before');
  const roundFrameAfter = document.getElementById('round-frame-after');
  const roundTop = document.getElementById('round-top');
  const roundFrameBefore = document.getElementById('round-frame-before');
  const roundDivider = document.getElementById('round-divider');
  const roundEmptySnap = document.getElementById('round-empty-snap');
  const roundDiffTray = document.getElementById('round-diff-tray');
  const roundDiffTitle = document.getElementById('round-diff-title');
  const roundDiffNotes = document.getElementById('round-diff-notes');
  const roundRevertSections = document.getElementById('round-revert-sections');
  const resolvedCompareBtn = document.getElementById('resolved-compare-btn');
  const remixCompareStage = document.getElementById('remix-compare-stage');
  const remixComparePill = document.getElementById('remix-compare-pill');
  const remixCompareTitle = document.getElementById('remix-compare-title');
  const remixCompareGrid = document.getElementById('remix-compare-grid');
  const remixCompareBlindBtn = document.getElementById('remix-compare-blind');
  const remixCompareCurrentBtn = document.getElementById('remix-compare-current');
  const remixCompareExitBtn = document.getElementById('remix-compare-exit');
  const remixCompareWidthBtns = Array.from(document.querySelectorAll('[data-compare-w]'));
  const inspectFocalBtn = document.getElementById('inspect-focal-btn');
  const inspectScrubberBtn = document.getElementById('inspect-scrubber-btn');
  const compassStage = document.getElementById('compass-stage');
  const compassStepLabel = document.getElementById('compass-step-label');
  const compassResetBtn = document.getElementById('compass-reset-btn');
  const compassExitBtn = document.getElementById('compass-exit-btn');
  const compassWidthBtns = Array.from(document.querySelectorAll('[data-compass-w]'));
  const compassPad = document.getElementById('compass-pad');
  const compassPadRing = document.getElementById('compass-pad-ring');
  const compassPuck = document.getElementById('compass-puck');
  const compassCoordReadout = document.getElementById('compass-coord-readout');
  const compassLineage = document.getElementById('compass-lineage');
  const compassNudgesEl = document.getElementById('compass-nudges');
  const compassClearNudgesBtn = document.getElementById('compass-clear-nudges');
  const compassWinnerName = document.getElementById('compass-winner-name');
  const compassWinnerWcag = document.getElementById('compass-winner-wcag');
  const compassWinnerSwatches = document.getElementById('compass-winner-swatches');
  const compassWinnerDesc = document.getElementById('compass-winner-desc');
  const compassPromoteBtn = document.getElementById('compass-promote-btn');
  const compassGrid = document.getElementById('compass-grid');
  const compassOpenBtn = document.getElementById('compass-open-btn');
  const harnessCompassBtn = document.getElementById('harness-compass-btn');
  const motionScrubber = document.getElementById('motion-scrubber');
  const scrubberPlayBtn = document.getElementById('scrubber-play-btn');
  const scrubberSpeedBtns = Array.from(document.querySelectorAll('[data-motion-speed]'));
  const scrubberPctEl = document.getElementById('scrubber-pct');
  const scrubberSecLabel = document.getElementById('scrubber-sec-label');
  const scrubberRange = document.getElementById('scrubber-range');
  const scrubberMarkersEl = document.getElementById('scrubber-markers');
  const scrubberPinBtn = document.getElementById('scrubber-pin-btn');
  const settledDnaSection = document.getElementById('settled-dna-section');
  const settledDnaTitle = document.getElementById('settled-dna-title');
  const settledDnaList = document.getElementById('settled-dna-list');
  const viewPageBtn = document.getElementById('view-page-btn');
  const viewSiteBtn = document.getElementById('view-site-btn');
  const pageVpSeg = document.getElementById('page-vp-seg');
  const siteDensitySeg = document.getElementById('site-density-seg');
  const siteStage = document.getElementById('site-stage');
  const siteGrid = document.getElementById('site-grid');
  const siteSummary = document.getElementById('site-summary');
  const siteCountAll = document.getElementById('site-count-all');
  const siteCountNotes = document.getElementById('site-count-notes');
  const siteCountIssues = document.getElementById('site-count-issues');
  const siteSharedPill = document.getElementById('site-shared-pill');
  const siteCountShared = document.getElementById('site-count-shared');
  const siteSharedBanner = document.getElementById('site-shared-banner');
  const siteSharedText = document.getElementById('site-shared-text');
  const siteSharedOpen = document.getElementById('site-shared-open');
  const siteModeLiveBtn = document.getElementById('site-mode-live');
  const siteModeThumbsBtn = document.getElementById('site-mode-thumbs');
  const siteRefreshBtn = document.getElementById('site-refresh-btn');
  const siteNoteBtn = document.getElementById('site-note-btn');
  const exitStressBtn = document.getElementById('exit-stress-btn');
  const layersScopeLabel = document.getElementById('layers-scope-label');
  const sendManifestEl = document.getElementById('send-manifest');
  const shortcutBtn = document.getElementById('shortcut-btn');
  const cmdBackdrop = document.getElementById('cmd-backdrop');
  const cmdInput = document.getElementById('cmd-input');
  const cmdList = document.getElementById('cmd-list');
  const cmdClose = document.getElementById('cmd-close');
  const modePill = document.getElementById('mode-pill');
  const remixStripLayer = document.getElementById('remix-strip-layer');
  const inspectStressDot = document.getElementById('inspect-stress-dot');
  const inspectBtnLabel = document.getElementById('inspect-btn-label');
  const stressNote = document.getElementById('stress-note');
  const stressBtns = Array.from(document.querySelectorAll('[data-stress]'));
  const densityBtns = Array.from(document.querySelectorAll('[data-density]'));
  const siteFilterBtns = Array.from(document.querySelectorAll('[data-site-filter]'));
  const btns = Array.from(document.querySelectorAll('[data-w]'));
  const fullBtn = document.querySelector('[data-full]');

  const tabs = Array.from(document.querySelectorAll('[role="tab"][data-tab]'));
  const tuneToggle = document.getElementById('tune-toggle');
  const tuneClose = document.getElementById('tune-close');
  const harnessContent = document.getElementById('harness-content');
  const harnessLearnings = document.getElementById('harness-learnings');
  const harnessRefresh = document.getElementById('harness-refresh');
  const harnessTabDot = document.getElementById('harness-tab-dot');
  const moodFontHint = document.getElementById('mood-font-hint');
  const railPanes = {
    notes: document.getElementById('pane-notes'),
    harness: document.getElementById('pane-harness'),
    remix: document.getElementById('pane-remix'),
    layers: document.getElementById('pane-layers'),
    design: document.getElementById('pane-design'),
  };

  let curWidth = __BR_CFG__.width;
  let curScale = 1;
  let fullMode = new URLSearchParams(window.location.search).get('full') === '1';
  let dualMode = __BR_CFG__.dual;
  let compareMode = false;
  let roundCompareMode = false;
  let remixCompareMode = false;
  let remixCompareWidth = 1440;
  let remixCompareIncludeCurrent = false;
  let remixCompareResizeObserver = null;
  let remixCompareSignature = '';
  const remixCompareFrames = new Map();
  let compassMode = false;
  let compassWidth = 1440;
  let compassResizeObserver = null;
  const compassFrames = new Map();
  let promotedCompassMood = null;
  let motionScrubberOverride = null; // null = auto-gate, true/false = manual Inspect toggle
  let frameMotionDetected = false;
  let scrubberPct = 0;
  let scrubberMotionSpeed = 1;
  let scrubberMotionPaused = false;
  let scrubberSections = [];
  let scrubberMaxScrollY = 0;
  let scrubberMotionInfoLoaded = false;
  let scrubberDragging = false;
  let pendingScrubPct = null;
  let scrubberViewport = { width: 1440, height: 900 };
  let scrubberPlayRaf = 0;
  let scrubberPlayLastTs = 0;
  let selectedRoundId = null;
  let storedRounds = [];
  let settledSections = [];
  let activeSettledId = null;
  let viewMode = __BR_CFG__.view;
  let reviewMode = __BR_CFG__.reviewMode === 'explore' ? 'explore' : 'harden';
  let importedDiagnostics = { updatedAt: null, source: null, findings: [] };
  let siteDensity = __BR_CFG__.density;
  let stressPreset = __BR_CFG__.stress;
  let siteFilter = 'all';
  let siteThumbMode = false;
  let siteRoutes = [];
  let siteMeta = { totalRoutes: 0, truncated: false, sharedNotes: 0 };
  const siteDiagByRoute = new Map();
  const siteFrameToRoute = new Map();
  const siteLoadedLive = new Set();
  let siteObserver = null;
  let siteResizeObserver = null;
  const MAX_CONCURRENT_SITE_FRAMES = 6;
  const STRESS_LABELS = { real: 'Real', 'long-copy': 'Long copy', 'short-copy': 'Short copy', 'no-media': 'No media', 'many-items': 'Many items', empty: 'Empty' };
  let activePane = 'desktop';
  let syncScroll = true;
  let lastPath = __BR_CFG__.path;
  let activeTab = 'notes';
  let lastMainTab = 'notes';
  let reviewContext = null;
  let railOpen = window.innerWidth >= 820;
  let iframeCopyEditing = false;
  const diagByFrame = new Map();

  // Prevent browser text-selection bleed across shell/iframes while dragging Tune sliders.
  const clearRangeDrag = () => {
    if (document.body.dataset.draggingRange) delete document.body.dataset.draggingRange;
  };
  document.addEventListener('pointerdown', (e) => {
    const t = e.target;
    if (t && t.tagName === 'INPUT' && t.type === 'range') {
      document.body.dataset.draggingRange = 'true';
      try { window.getSelection()?.removeAllRanges?.(); } catch {}
    }
  }, true);
  window.addEventListener('pointerup', clearRangeDrag, true);
  window.addEventListener('pointercancel', clearRangeDrag, true);
  window.addEventListener('blur', clearRangeDrag);

  const setRailOpen = (open) => {
    railOpen = Boolean(open);
    document.body.dataset.rail = railOpen ? 'open' : 'closed';
    railToggle.setAttribute('aria-expanded', String(railOpen));
    if (tuneToggle) tuneToggle.setAttribute('aria-pressed', String(railOpen && activeTab === 'design'));
    if (!railOpen && activeTab === 'design') disarmTunePick();
    window.requestAnimationFrame(() => syncFit());
  };
  setRailOpen(railOpen);
  railToggle.addEventListener('click', () => setRailOpen(!railOpen));

  const closePops = () => {
    routePop.hidden = true; label.setAttribute('aria-expanded', 'false');
    diagPop.hidden = true; diagBtn.setAttribute('aria-expanded', 'false');
    inspectPop.hidden = true; inspectBtn.setAttribute('aria-expanded', 'false');
  };

  const activeFrame = () => {
    if (compareMode && compareLeft) return compareLeft;
    if (dualMode) return activePane === 'phone' ? dualPhoneFrame : dualDeskFrame;
    return frame;
  };
  const allPreviewFrames = () => [frame, dualDeskFrame, dualPhoneFrame, compareLeft].filter(Boolean);
  const allSiteFrames = () => siteGrid ? Array.from(siteGrid.querySelectorAll('iframe')) : [];
  const hasActiveMood = () => Boolean(
    Object.keys(moodState.colors || {}).length
    || Math.abs((moodState.displayScale || 1) - 1) > 0.005
    || Math.abs((moodState.rhythmScale || 1) - 1) > 0.005
    || moodState.radiusPx !== null
    || moodState.displayToken
    || moodState.rhythmToken
    || moodState.radiusToken
    || moodState.fontPair
  );
  const hasAnyLiveMood = () => hasActiveMood() || Boolean(promotedCompassMood);
  const effectiveMoodPayload = () => {
    if (!promotedCompassMood) return moodState;
    if (!hasActiveMood()) return promotedCompassMood;
    return {
      ...promotedCompassMood,
      colors: { ...(promotedCompassMood.colors || {}), ...(moodState.colors || {}) },
      displayScale: Math.abs((moodState.displayScale || 1) - 1) > 0.005 ? moodState.displayScale : promotedCompassMood.displayScale,
      rhythmScale: Math.abs((moodState.rhythmScale || 1) - 1) > 0.005 ? moodState.rhythmScale : promotedCompassMood.rhythmScale,
      radiusPx: moodState.radiusPx !== null ? moodState.radiusPx : promotedCompassMood.radiusPx,
      ...(moodState.displayToken ? { displayToken: moodState.displayToken } : {}),
      ...(moodState.rhythmToken ? { rhythmToken: moodState.rhythmToken } : {}),
      ...(moodState.radiusToken ? { radiusToken: moodState.radiusToken } : {}),
      fontSpec: moodState.fontSpec || promotedCompassMood.fontSpec,
    };
  };
  const postToFrame = (f, msg) => {
    if (!f || !f.contentWindow) return;
    try { f.contentWindow.postMessage(msg, window.location.origin); } catch {}
  };
  const clearWindowSelection = (win) => {
    try { win?.getSelection?.()?.removeAllRanges?.(); } catch {}
  };
  const disarmTunePick = ({ clearHint = true, excludeFrame = null } = {}) => {
    const tp = document.getElementById('tune-pick-btn');
    if (tp) tp.setAttribute('aria-pressed', 'false');
    clearWindowSelection(window);
    for (const f of allPreviewFrames()) {
      if (f === excludeFrame) continue;
      clearWindowSelection(f.contentWindow);
      postToFrame(f, { type: 'baseline-review:cmd', action: 'tune-pick', enabled: false });
      postToFrame(f, { type: 'baseline-review:cmd', action: 'clear-highlight' });
    }
    if (clearHint) {
      const mh = document.getElementById('mode-hint');
      if (mh && /element to tune/i.test(mh.textContent || '')) {
        mh.textContent = '';
        mh.hidden = true;
      }
    }
  };
  const syncActiveToolsToFrame = (targetFrame, { active = true } = {}) => {
    if (!targetFrame) return;
    for (const cmd of ['pick', 'remix', 'copy-edit', 'guides', 'reduced-motion', 'pause-motion']) {
      const btn = document.querySelector('[data-cmd="' + cmd + '"]');
      if (!btn) continue;
      const pressed = active && btn.getAttribute('aria-pressed') === 'true';
      if (cmd === 'copy-edit' && stressPreset !== 'real') {
        postToFrame(targetFrame, { type: 'baseline-review:cmd', action: cmd, enabled: false });
      } else {
        postToFrame(targetFrame, { type: 'baseline-review:cmd', action: cmd, enabled: pressed });
      }
    }
    if (scrubberMotionSpeed !== 1) {
      postToFrame(targetFrame, { type: 'baseline-review:cmd', action: 'motion-speed', speed: scrubberMotionSpeed });
    }
  };
  const syncActiveToolsAcrossFrames = () => {
    const activeTargets = new Set(dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()]);
    for (const f of allPreviewFrames()) {
      syncActiveToolsToFrame(f, { active: activeTargets.has(f) });
    }
  };
  const syncStressUi = () => {
    const stressed = stressPreset !== 'real';
    for (const b of stressBtns) b.setAttribute('aria-pressed', String(b.dataset.stress === stressPreset));
    if (inspectStressDot) inspectStressDot.hidden = !stressed;
    if (inspectBtnLabel) inspectBtnLabel.textContent = stressed ? 'Inspect · ' + (STRESS_LABELS[stressPreset] || stressPreset) : 'Inspect';
    if (stressNote) stressNote.hidden = !stressed;
    const copyBtn = document.querySelector('[data-cmd="copy-edit"]');
    if (exitStressBtn) exitStressBtn.hidden = !stressed;
    if (copyBtn) {
      copyBtn.disabled = stressed;
      if (stressed) {
        copyBtn.dataset.stressLocked = 'true';
        copyBtn.setAttribute('aria-pressed', 'false');
        copyBtn.title = 'Exit stress mode before editing copy';
      } else {
        delete copyBtn.dataset.stressLocked;
        copyBtn.title = 'Edit heading or paragraph copy inline (e)';
      }
    }
  };
  const setStressPreset = (raw, { pushFrames = true, syncUrlNow = true } = {}) => {
    const next = STRESS_LABELS[raw] ? raw : 'real';
    stressPreset = next;
    if (next !== 'real') {
      const copyBtn = document.querySelector('[data-cmd="copy-edit"]');
      if (copyBtn && copyBtn.getAttribute('aria-pressed') === 'true') {
        copyBtn.setAttribute('aria-pressed', 'false');
      }
    } else if (modeHint && /stress/i.test(modeHint.textContent || '')) {
      setModeHint('');
    }
    syncStressUi();
    if (pushFrames) {
      for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'set-stress', preset: next });
      for (const f of allSiteFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'set-stress', preset: next });
    }
    if (viewMode === 'site' && siteThumbMode) {
      renderSiteGrid();
    } else if (viewMode === 'site') {
      for (const card of siteGrid ? siteGrid.querySelectorAll('.site-card') : []) {
        const stEl = card.querySelector('.site-card__stress');
        if (stEl) stEl.textContent = next !== 'real' ? (STRESS_LABELS[next] || next) : '';
      }
    }
    if (syncUrlNow) syncUrl();
  };

  const refreshDesignSnapData = () => {
    if (activeTab !== 'design') return;
    postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-mood' });
    postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-tuner' });
  };
  const selectTab = (tabName) => {
    if (!railPanes[tabName]) return;
    const prevTab = activeTab;
    activeTab = tabName;
    if (tabName !== 'design') lastMainTab = tabName;
    if (prevTab === 'design' && tabName !== 'design') {
      disarmTunePick();
    }
    if (!railOpen) setRailOpen(true);
    for (const t of tabs) t.setAttribute('aria-selected', String(t.dataset.tab === tabName));
    if (tuneToggle) tuneToggle.setAttribute('aria-pressed', String(tabName === 'design'));
    for (const [k, el] of Object.entries(railPanes)) el.hidden = k !== tabName;
    if (tabName === 'design') {
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-mood' });
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-tuner' });
    } else if (tabName === 'harness') {
      loadReviewContext();
    } else if (tabName === 'layers') {
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-sections' });
    } else if (tabName === 'notes') {
      loadNotes();
    }
    renderStagingStrips();
  };
  for (const t of tabs) t.addEventListener('click', () => { closePops(); selectTab(t.dataset.tab); });
  if (tuneToggle) {
    tuneToggle.addEventListener('click', () => {
      closePops();
      if (activeTab === 'design' && railOpen) selectTab(lastMainTab || 'notes');
      else selectTab('design');
    });
  }
  if (tuneClose) tuneClose.addEventListener('click', () => selectTab(lastMainTab || 'notes'));

  const clampWidth = (n) => Math.min(1600, Math.max(320, Math.round(Number(n) || 390)));
  const currentPath = () => {
    if (fullMode && frame.getAttribute('src') && frame.getAttribute('src') !== 'about:blank') {
      try {
        const p = frame.contentWindow.location.pathname;
        if (p && p !== 'blank' && p.startsWith('/')) return p;
      } catch {}
    }
    try {
      const f = activeFrame();
      const p = f.contentWindow.location.pathname;
      if (p && p !== 'blank' && p.startsWith('/')) return p;
    } catch {}
    return lastPath || '/';
  };
  const syncUrl = (pathOverride = null) => {
    const p = pathOverride || currentPath();
    lastPath = p;
    label.textContent = p;
    if (layersScopeLabel) layersScopeLabel.textContent = 'Route: ' + p;
    const next = new URL(window.location.href);
    next.searchParams.set('path', p);
    next.searchParams.set('w', String(curWidth));
    if (dualMode) next.searchParams.set('dual', '1'); else next.searchParams.delete('dual');
    if (fullMode && !dualMode && !compareMode) next.searchParams.set('full', '1'); else next.searchParams.delete('full');
    if (viewMode === 'site') next.searchParams.set('view', 'site'); else next.searchParams.delete('view');
    if (viewMode === 'site' && siteDensity !== '1440') next.searchParams.set('density', siteDensity); else next.searchParams.delete('density');
    if (stressPreset !== 'real') next.searchParams.set('stress', stressPreset); else next.searchParams.delete('stress');
    if (reviewMode === 'explore') next.searchParams.set('mode', 'explore'); else next.searchParams.delete('mode');
    history.replaceState(null, '', next.toString());
  };

  const syncFit = () => {
    if (typeof syncMotionScrubberHeight === 'function') syncMotionScrubberHeight();
    if (viewMode === 'site' || roundCompareMode || remixCompareMode || compassMode) return;
    if (dualMode) {
      if (dualStage.hidden || stage.clientWidth < 100) return;
      stageFit.style.width = '';
      stageFit.style.height = '';
      // Compute Desktop + Phone columns deterministically from stage width so panes never crush or overlap.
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
          deskVisW = Math.min(1440, Math.max(240, stage.clientWidth - 28 - 16 - 390));
        } else {
          const t = Math.max(0, Math.min(1, (innerW - 560) / (1070 - 560)));
          phoneVisW = Math.round(180 + t * 210);
          deskVisW = Math.min(1440, Math.max(240, innerW - phoneVisW));
        }
        dualStage.style.gridTemplateColumns = Math.round(deskVisW) + 'px ' + Math.round(phoneVisW) + 'px';
      }
      const scale = Math.min(1, deskVisW / 1440);
      const phoneScale = Math.min(1, phoneVisW / 390);
      dualDeskFit.style.width = Math.round(deskVisW) + 'px';
      dualDeskInner.style.transform = scale < 0.999 ? 'scale(' + scale.toFixed(4) + ')' : 'none';
      const rawH = Math.max(360, stage.clientHeight - 102);
      dualDeskFrame.style.height = Math.round(rawH / Math.max(0.22, scale)) + 'px';
      dualDeskFit.style.height = Math.round(rawH) + 'px';
      dualDeskScale.textContent = Math.round(scale * 100) + '%';
      if (dualPhoneFit && dualPhoneInner) {
        dualPhoneFit.style.width = Math.round(phoneVisW) + 'px';
        dualPhoneInner.style.transform = phoneScale < 0.999 ? 'scale(' + phoneScale.toFixed(4) + ')' : 'none';
        dualPhoneFrame.style.height = Math.round(rawH / Math.max(0.25, phoneScale)) + 'px';
        dualPhoneFit.style.height = Math.round(rawH) + 'px';
        if (dualPhoneScale) dualPhoneScale.textContent = phoneScale < 0.999 ? Math.round(phoneScale * 100) + '%' : '';
      } else {
        dualPhoneFrame.style.height = Math.round(rawH) + 'px';
      }
      renderStagingStrips();
      return;
    }
    if (fullMode) {
      curScale = 1;
      stageFit.style.width = '100%';
      stageFit.style.height = '100%';
      frameWrap.style.transform = 'none';
      renderStagingStrips();
      return;
    }
    if (compareMode) return;
    const availW = Math.max(320, stage.clientWidth - 28);
    const totalW = curWidth + 18;
    curScale = Math.min(1, availW / totalW);
    const rawH = Math.max(360, stage.clientHeight - 86);
    frame.style.height = Math.round(rawH / Math.max(0.25, curScale)) + 'px';
    frameWrap.style.transform = curScale < 0.999 ? 'scale(' + curScale.toFixed(4) + ')' : 'none';
    stageFit.style.width = Math.round(totalW * curScale) + 'px';
    stageFit.style.height = Math.round(rawH) + 'px';
    renderStagingStrips();
  };

  const syncSize = () => {
    const inSite = viewMode === 'site';
    document.body.dataset.view = viewMode;
    if (viewPageBtn) viewPageBtn.setAttribute('aria-pressed', String(!inSite));
    if (viewSiteBtn) viewSiteBtn.setAttribute('aria-pressed', String(inSite));
    if (pageVpSeg) pageVpSeg.hidden = inSite;
    if (siteDensitySeg) siteDensitySeg.hidden = !inSite;
    if (modePill) modePill.hidden = inSite || roundCompareMode || remixCompareMode || compassMode;
    for (const db of densityBtns) db.setAttribute('aria-pressed', String(db.dataset.density === siteDensity));
    sizeLabel.hidden = !inSite && (dualMode || roundCompareMode || remixCompareMode || compassMode);
    sizeLabel.textContent = inSite
      ? 'Site · ' + (siteDensity === 'both' ? '1440+390' : siteDensity)
      : (compassMode ? 'Compass' : (remixCompareMode ? '3-up' : (roundCompareMode ? 'Rounds' : (dualMode ? '1440+390' : (compareMode ? 'Compare' : (fullMode ? 'Full' : curWidth + 'px'))))));
    dualBtn.setAttribute('aria-pressed', String(dualMode && !roundCompareMode && !remixCompareMode && !compassMode));
    if (compareBtn) compareBtn.setAttribute('aria-pressed', String(compareMode && !roundCompareMode && !remixCompareMode && !compassMode));
    if (roundsBtn) roundsBtn.setAttribute('aria-pressed', String(roundCompareMode));
    if (fullBtn) fullBtn.setAttribute('aria-pressed', String(fullMode && !dualMode && !compareMode && !roundCompareMode && !remixCompareMode && !compassMode));
    for (const b of btns) b.setAttribute('aria-pressed', String(!dualMode && !compareMode && !roundCompareMode && !remixCompareMode && !compassMode && !fullMode && Number(b.dataset.w) === curWidth));
    if (paneChip) paneChip.hidden = true;
    if (paneSep) paneSep.hidden = true;
    if (syncBtn) syncBtn.hidden = !dualMode;
    stage.dataset.full = String(!inSite && fullMode && !dualMode && !compareMode && !roundCompareMode && !remixCompareMode && !compassMode);
    if (typeof syncMotionScrubberVisibility === 'function') syncMotionScrubberVisibility();
  };

  const setActivePane = (name) => {
    const next = name === 'phone' ? 'phone' : 'desktop';
    const changed = next !== activePane;
    activePane = next;
    paneDesktop.dataset.active = String(activePane === 'desktop');
    panePhone.dataset.active = String(activePane === 'phone');
    paneChip.textContent = activePane === 'phone' ? '390' : '1440';
    if (changed) {
      refreshDesignSnapData();
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-motion-info' });
    }
  };

  const defaultWidth = clampWidth(__BR_CFG__.width);
  const applyWidth = (next, { deferCommit = false } = {}) => {
    fullMode = false;
    if (dualMode || compareMode || roundCompareMode || remixCompareMode || compassMode) setMode({ dual: false, compare: false });
    curWidth = clampWidth(next);
    frame.style.width = curWidth + 'px';
    handle.setAttribute('aria-valuenow', String(curWidth));
    lastVariantRects.clear();
    if (deferCommit) {
      syncFit();
      syncSize();
      return;
    }
    renderStagingStrips();
    syncFit();
    syncSize();
    window.requestAnimationFrame(() => { syncFit(); pushVariantTargets(); renderStagingStrips(); });
    window.setTimeout(() => {
      syncFit();
      pushVariantTargets();
      renderStagingStrips();
      refreshDesignSnapData();
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-motion-info' });
    }, 180);
    syncUrl();
  };

  const createRafResizeObserver = (onTarget) => {
    if (typeof ResizeObserver === 'undefined') return null;
    const pending = new Set();
    let rafId = 0;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) pending.add(entry.target);
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const batch = Array.from(pending);
        pending.clear();
        for (const target of batch) {
          if (target && target.isConnected) onTarget(target);
        }
      });
    });
    const origDisconnect = ro.disconnect.bind(ro);
    ro.disconnect = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      pending.clear();
      origDisconnect();
    };
    return ro;
  };

  const teardownRemixCompareGrid = () => {
    remixCompareMode = false;
    remixCompareSignature = '';
    if (remixCompareResizeObserver) { remixCompareResizeObserver.disconnect(); remixCompareResizeObserver = null; }
    remixCompareFrames.clear();
    if (remixCompareGrid) remixCompareGrid.innerHTML = '';
    if (remixCompareStage) remixCompareStage.hidden = true;
  };

  const setMode = ({ dual: nextDual, compare: nextCompare, full: nextFull = false, pathOverride = null }) => {
    const p = pathOverride || currentPath();
    const layoutChanged = Boolean(nextDual) !== dualMode || Boolean(nextCompare && compareUrl) !== compareMode || Boolean(nextFull && !nextDual && !(nextCompare && compareUrl)) !== fullMode || roundCompareMode || remixCompareMode || compassMode || Boolean(pathOverride);
    if (layoutChanged) {
      disarmTunePick();
      disarmFocalPick();
    }
    lastPath = p;
    viewMode = 'page';
    roundCompareMode = false;
    teardownRemixCompareGrid();
    if (compassMode) teardownCompassGrid();
    dualMode = Boolean(nextDual);
    compareMode = Boolean(nextCompare && compareUrl);
    fullMode = Boolean(nextFull && !dualMode && !compareMode);
    if (siteStage) siteStage.hidden = true;
    if (roundStage) roundStage.hidden = true;
    stageFit.hidden = dualMode || compareMode;
    dualStage.hidden = !dualMode;
    if (compareStage) compareStage.hidden = !compareMode;
    const frameMatchesPath = (f, target) => {
      if (!f) return true;
      const src = f.getAttribute('src') || '';
      if (!src || src === 'about:blank') return false;
      try {
        const cur = f.contentWindow?.location?.pathname;
        if (cur && cur !== 'blank' && cur.startsWith('/')) return cur === target;
      } catch {}
      return src === target;
    };
    if (dualMode) {
      diagByFrame.delete('single');
      if (pathOverride || !frameMatchesPath(dualDeskFrame, p)) {
        dualDeskFrame.src = p;
      }
      if (pathOverride || !frameMatchesPath(dualPhoneFrame, p)) {
        dualPhoneFrame.src = p;
      }
    } else if (compareMode && compareLeft && compareRight) {
      diagByFrame.delete('desktop'); diagByFrame.delete('phone');
      if (pathOverride || !frameMatchesPath(compareLeft, p)) compareLeft.src = p;
      const cmpTarget = compareUrl.replace(/\/$/, '') + p;
      if (compareRight.getAttribute('src') !== cmpTarget) compareRight.src = cmpTarget;
    } else {
      diagByFrame.delete('desktop'); diagByFrame.delete('phone');
      if (pathOverride || !frameMatchesPath(frame, p)) {
        frame.src = p;
      }
      frame.style.width = fullMode ? '100%' : curWidth + 'px';
    }
    stage.scrollLeft = 0;
    stageFit.scrollLeft = 0;
    dualStage.scrollLeft = 0;
    if (dualMode) {
      dualDeskFit.style.width = '';
      if (dualPhoneFit) dualPhoneFit.style.width = '';
    }
    lastVariantRects.clear();
    syncSize();
    syncFit();
    syncActiveToolsAcrossFrames();
    if (layoutChanged && focalState) {
      focalContrastByPane.clear();
      renderFocalInspector();
      window.setTimeout(() => { if (focalState) broadcastFocalUpdate(focalState.x, focalState.y); }, 80);
    }
    window.requestAnimationFrame(() => { syncFit(); pushVariantTargets(); renderStagingStrips(); });
    if (typeof renderDiagnostics === 'function') renderDiagnostics();
    window.setTimeout(() => {
      syncFit();
      pushVariantTargets();
      renderStagingStrips();
      refreshDesignSnapData();
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-motion-info' });
      const diagFrames = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
      for (const df of diagFrames) postToFrame(df, { type: 'baseline-review:cmd', action: 'run-diagnostics' });
    }, 180);
    syncUrl(pathOverride);
  };

  const setViewMode = (nextView, pathOverride = null) => {
    const next = nextView === 'site' ? 'site' : 'page';
    viewMode = next;
    closePops();
    if (next === 'site') {
      disarmTunePick();
      disarmFocalPick();
      roundCompareMode = false;
      teardownRemixCompareGrid();
      if (compassMode) teardownCompassGrid();
      if (typeof stopScrubberPlay === 'function') stopScrubberPlay();
      stageFit.hidden = true;
      dualStage.hidden = true;
      if (compareStage) compareStage.hidden = true;
      if (roundStage) roundStage.hidden = true;
      if (siteStage) siteStage.hidden = false;
      syncSize();
      syncUrl();
      renderStagingStrips();
      loadOverview();
    } else {
      setMode({ dual: dualMode, compare: compareMode, full: fullMode, pathOverride });
    }
  };

  const openRouteFromOverview = (routePath) => {
    const target = routePath || '/';
    lastPath = target;
    label.textContent = target;
    setViewMode('page', target);
    renderVariantBar();
  };

  const setSiteDensity = (nextDensity) => {
    if (!['1440', '390', 'both'].includes(nextDensity)) return;
    siteDensity = nextDensity;
    if (siteGrid) siteGrid.dataset.density = siteDensity;
    syncSize();
    syncUrl();
    if (viewMode === 'site') renderSiteGrid();
  };

  const siteCardIssueSummary = (item) => {
    const diag = siteDiagByRoute.get(item.path) || {};
    const errors = [];
    const warns = [];
    if (item.status === 0 || item.status >= 400) errors.push('HTTP ' + (item.status || 'ERR'));
    if ((diag.overflowPx || 0) > 1) errors.push('+' + diag.overflowPx + 'px ovf');
    if ((diag.brokenImages || 0) > 0) errors.push(diag.brokenImages + ' img');
    if ((diag.consoleErrors || 0) > 0) warns.push(diag.consoleErrors + ' err');
    if ((diag.h1Lines || 0) > 4) warns.push('h1 ' + diag.h1Lines + 'L');
    if ((diag.cls || 0) >= 0.1) warns.push('CLS ' + diag.cls);
    if (Array.isArray(diag.issues) && diag.issues.length) {
      for (const iss of diag.issues) {
        if (iss.code === 'overflow' || iss.code === 'broken-images') continue;
        if (iss.severity === 'error') errors.push(iss.code);
        else warns.push(iss.code);
      }
    }
    if (Array.isArray(diag.stressIssues) && diag.stressIssues.length) {
      for (const si of diag.stressIssues) {
        if (si.code === 'overflow' && (diag.overflowPx || 0) > 1) continue;
        warns.push(si.code);
      }
    }
    const level = errors.length ? 'error' : (warns.length ? 'warn' : 'ok');
    const labelTxt = errors.length ? errors[0] : (warns.length ? warns[0] : (diag.cls > 0 ? 'OK · CLS ' + diag.cls : 'OK'));
    return { level, errorCount: errors.length, warnCount: warns.length, label: labelTxt, detail: [...errors, ...warns].join(' · ') };
  };

  const scaleSitePreview = (previewEl) => {
    const ifr = previewEl.querySelector('iframe');
    if (!ifr) return;
    const targetW = Number(previewEl.dataset.vw) || 1440;
    const availW = previewEl.clientWidth;
    if (availW < 20) return;
    const scale = availW / targetW;
    ifr.style.width = targetW + 'px';
    ifr.style.height = Math.max(240, Math.round(previewEl.clientHeight / Math.max(0.05, scale))) + 'px';
    ifr.style.transform = 'scale(' + scale.toFixed(4) + ')';
  };

  const hydrateSiteLiveFrame = (previewEl, routeItem, vw, forceLive = false) => {
    if (!previewEl || previewEl.querySelector('iframe')) return;
    const urlPath = routeItem.url || routeItem.path || '/';
    const useThumb = siteThumbMode && !forceLive && !hasAnyLiveMood() && !Array.from(selectedByRemix.values()).some(Boolean);
    if (useThumb) {
      if (previewEl.querySelector('img')) return;
      previewEl.dataset.loading = 'true';
      previewEl.textContent = '';
      const ph = document.createElement('div');
      ph.className = 'site-preview__placeholder';
      ph.textContent = 'Rendering…';
      const img = document.createElement('img');
      img.alt = routeItem.path + ' ' + vw + 'px thumbnail';
      img.loading = 'lazy';
      img.style.opacity = '0';
      img.addEventListener('load', () => {
        delete previewEl.dataset.loading;
        ph.remove();
        img.style.opacity = '1';
      }, { once: true });
      img.addEventListener('error', () => {
        delete previewEl.dataset.loading;
        img.remove();
        ph.remove();
        hydrateSiteLiveFrame(previewEl, routeItem, vw, true);
      }, { once: true });
      img.src = '/__review/thumb?path=' + encodeURIComponent(urlPath) + '&w=' + vw + '&stress=' + encodeURIComponent(stressPreset);
      previewEl.append(ph, img);
      return;
    }
    delete previewEl.dataset.loading;
    const ifr = document.createElement('iframe');
    ifr.title = routeItem.path + ' preview ' + vw + 'px';
    ifr.loading = 'lazy';
    ifr.src = urlPath;
    siteFrameToRoute.set(ifr, routeItem.path);
    ifr.addEventListener('load', () => {
      postToFrame(ifr, { type: 'baseline-review:shell-ready', pane: vw === 390 ? 'phone' : 'desktop' });
      if (stressPreset !== 'real') postToFrame(ifr, { type: 'baseline-review:cmd', action: 'set-stress', preset: stressPreset });
      if (hasAnyLiveMood()) postToFrame(ifr, { type: 'baseline-review:cmd', action: 'apply-mood', mood: effectiveMoodPayload() });
      for (const [rid, vkey] of selectedByRemix.entries()) {
        if (vkey) postToFrame(ifr, { type: 'baseline-review:cmd', action: 'set-variant', remixId: rid, key: vkey });
      }
      scaleSitePreview(previewEl);
    });
    previewEl.textContent = '';
    previewEl.appendChild(ifr);
    scaleSitePreview(previewEl);
  };

  const updateSiteCountsAndSummary = () => {
    const total = siteRoutes.length;
    let withNotes = 0;
    let withIssues = 0;
    for (const item of siteRoutes) {
      if (item.openNotes > 0) withNotes += 1;
      const info = siteCardIssueSummary(item);
      if (info.level !== 'ok') withIssues += 1;
    }
    if (siteCountAll) siteCountAll.textContent = String(total);
    if (siteCountNotes) siteCountNotes.textContent = String(withNotes);
    if (siteCountIssues) siteCountIssues.textContent = String(withIssues);
    if (siteSharedPill) siteSharedPill.hidden = !(siteMeta.sharedNotes > 0);
    if (siteCountShared) siteCountShared.textContent = String(siteMeta.sharedNotes || 0);
    if (siteSharedBanner && siteSharedText) {
      siteSharedBanner.hidden = !(siteMeta.sharedNotes > 0);
      siteSharedText.textContent = siteMeta.sharedNotes + ' shared cross-site note' + (siteMeta.sharedNotes === 1 ? ' applies' : 's apply') + ' across all routes.';
    }
    if (siteSummary) {
      const parts = [total + ' route' + (total === 1 ? '' : 's')];
      if (withIssues > 0) parts.push(withIssues + ' with issues');
      if (withNotes > 0) parts.push(withNotes + ' with notes');
      if (siteMeta.sharedNotes > 0) parts.push(siteMeta.sharedNotes + ' shared');
      if (siteMeta.truncated) parts.push('capped at ' + total + '/' + siteMeta.totalRoutes);
      if (stressPreset !== 'real') parts.push('Stress: ' + (STRESS_LABELS[stressPreset] || stressPreset));
      siteSummary.textContent = parts.join(' · ');
    }
  };

  const renderSiteGrid = () => {
    if (!siteGrid) return;
    if (siteObserver) { siteObserver.disconnect(); siteObserver = null; }
    if (siteResizeObserver) { siteResizeObserver.disconnect(); siteResizeObserver = null; }
    siteFrameToRoute.clear();
    siteGrid.dataset.density = siteDensity;
    siteGrid.innerHTML = '';
    updateSiteCountsAndSummary();
    for (const fb of siteFilterBtns) fb.setAttribute('aria-pressed', String(fb.dataset.siteFilter === siteFilter));
    if (siteModeLiveBtn) siteModeLiveBtn.setAttribute('aria-pressed', String(!siteThumbMode));
    if (siteModeThumbsBtn) siteModeThumbsBtn.setAttribute('aria-pressed', String(siteThumbMode));

    const shown = siteRoutes.filter((item) => {
      if (siteFilter === 'notes') return item.openNotes > 0;
      if (siteFilter === 'issues') return siteCardIssueSummary(item).level !== 'ok';
      return true;
    });
    if (!shown.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-hint';
      empty.textContent = siteRoutes.length ? 'No routes match this filter.' : 'No routes discovered yet.';
      siteGrid.appendChild(empty);
      return;
    }

    const pendingPreviews = [];
    const forceLiveCount = siteThumbMode ? 0 : MAX_CONCURRENT_SITE_FRAMES;
    let mountedCount = 0;

    if (typeof IntersectionObserver !== 'undefined') {
      siteObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const pEl = entry.target;
          const rPath = pEl.dataset.route;
          const vw = Number(pEl.dataset.vw) || 1440;
          const routeItem = siteRoutes.find((r) => r.path === rPath);
          if (routeItem) hydrateSiteLiveFrame(pEl, routeItem, vw, false);
          siteObserver?.unobserve(pEl);
        }
      }, { root: stage, rootMargin: '180px' });
    }

    siteResizeObserver = createRafResizeObserver((target) => scaleSitePreview(target));

    const widths = siteDensity === 'both' ? [1440, 390] : [Number(siteDensity) === 390 ? 390 : 1440];
    for (const item of shown) {
      const info = siteCardIssueSummary(item);
      const card = document.createElement('article');
      card.className = 'site-card';
      card.dataset.route = item.path;
      card.dataset.level = info.level;

      const head = document.createElement('div');
      head.className = 'site-card__head';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'site-card__open';
      openBtn.title = 'Open ' + item.path + ' in Page view';
      const pathSpan = document.createElement('span');
      pathSpan.className = 'site-card__path';
      pathSpan.textContent = item.path;
      openBtn.appendChild(pathSpan);
      openBtn.addEventListener('click', () => openRouteFromOverview(item.path));

      const badges = document.createElement('div');
      badges.className = 'site-card__badges';
      const stBadge = document.createElement('span');
      const statusCls = item.status >= 200 && item.status < 300 ? 'sbadge--ok' : (item.status >= 300 && item.status < 400 ? 'sbadge--warn' : 'sbadge--error');
      stBadge.className = 'sbadge ' + statusCls;
      stBadge.textContent = item.status ? String(item.status) : 'ERR';
      badges.appendChild(stBadge);

      const chkBadge = document.createElement('span');
      chkBadge.className = 'sbadge ' + (info.level === 'error' ? 'sbadge--error' : (info.level === 'warn' ? 'sbadge--warn' : 'sbadge--ok'));
      chkBadge.textContent = info.label;
      if (info.detail) chkBadge.title = info.detail;
      badges.appendChild(chkBadge);

      if (item.openNotes > 0) {
        const ntBadge = document.createElement('span');
        ntBadge.className = 'sbadge sbadge--note';
        ntBadge.textContent = item.openNotes + ' note' + (item.openNotes === 1 ? '' : 's');
        badges.appendChild(ntBadge);
      }

      head.append(openBtn, badges);

      const body = document.createElement('div');
      body.className = 'site-card__body';
      body.addEventListener('click', () => openRouteFromOverview(item.path));

      const cardPreviews = [];
      for (const vw of widths) {
        const preview = document.createElement('div');
        preview.className = 'site-preview ' + (vw === 390 ? 'site-preview--phone' : 'site-preview--desktop');
        preview.dataset.route = item.path;
        preview.dataset.vw = String(vw);
        const ph = document.createElement('div');
        ph.className = 'site-preview__placeholder';
        ph.textContent = vw + 'px';
        preview.appendChild(ph);
        body.appendChild(preview);
        cardPreviews.push({ preview, vw });
        if (siteResizeObserver) siteResizeObserver.observe(preview);
        if (!siteThumbMode && mountedCount < forceLiveCount) {
          hydrateSiteLiveFrame(preview, item, vw, true);
          mountedCount += 1;
        } else if (siteObserver) {
          siteObserver.observe(preview);
        } else {
          pendingPreviews.push({ preview, item, vw });
        }
      }

      const upgradeCardToLive = () => {
        if (!siteThumbMode) return;
        for (const cp of cardPreviews) {
          if (!cp.preview.querySelector('iframe')) hydrateSiteLiveFrame(cp.preview, item, cp.vw, true);
        }
      };
      card.addEventListener('pointerenter', upgradeCardToLive, { once: true });
      card.addEventListener('focusin', upgradeCardToLive, { once: true });

      const foot = document.createElement('div');
      foot.className = 'site-card__foot';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'site-card__title';
      titleSpan.textContent = item.title || item.url || item.path;
      const stressSpan = document.createElement('span');
      stressSpan.className = 'site-card__stress';
      stressSpan.textContent = stressPreset !== 'real' ? (STRESS_LABELS[stressPreset] || stressPreset) : '';
      foot.append(titleSpan, stressSpan);
      const activeSettled = activeSettledSection();
      if (activeSettled && normalizeRoutePath(activeSettled.route) !== normalizeRoutePath(item.path)) {
        foot.appendChild(buildSiteCarryButton(item.path, activeSettled));
      }

      card.append(head, body, foot);
      siteGrid.appendChild(card);
    }

    if (pendingPreviews.length) {
      for (const p of pendingPreviews.slice(0, MAX_CONCURRENT_SITE_FRAMES)) {
        hydrateSiteLiveFrame(p.preview, p.item, p.vw, false);
      }
    }
  };

  const buildSiteCarryButton = (routePath, settled) => {
    const carryBtn = document.createElement('button');
    carryBtn.type = 'button';
    carryBtn.className = 'site-card__carry';
    carryBtn.dataset.carryRoute = routePath;
    carryBtn.dataset.settledId = settled.id;
    carryBtn.textContent = 'Carry from ' + settled.label;
    carryBtn.title = 'Queue request to carry ' + settled.label + ' treatment onto ' + routePath + ' while diverging layout geometry';
    carryBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      queueCarryTreatment({
        fromSettled: settled,
        targetRoute: routePath,
        targetSelector: 'main',
        targetLabel: routePath,
        btnEl: carryBtn,
      });
    });
    return carryBtn;
  };

  const updateSiteCarryButtons = () => {
    if (!siteGrid) return;
    const activeSettled = activeSettledSection();
    const activeRoute = activeSettled ? normalizeRoutePath(activeSettled.route) : '';
    for (const card of Array.from(siteGrid.querySelectorAll('.site-card'))) {
      const foot = card.querySelector('.site-card__foot');
      if (!foot) continue;
      const routePath = card.dataset.route || '/';
      const existing = foot.querySelector('.site-card__carry');
      const shouldShow = Boolean(activeSettled && activeRoute !== normalizeRoutePath(routePath));
      if (!shouldShow) {
        if (existing) existing.remove();
        continue;
      }
      if (existing && existing.dataset.settledId === activeSettled.id) {
        if (!existing.disabled) {
          existing.textContent = 'Carry from ' + activeSettled.label;
          existing.title = 'Queue request to carry ' + activeSettled.label + ' treatment onto ' + routePath + ' while diverging layout geometry';
        }
        continue;
      }
      if (existing) existing.remove();
      foot.appendChild(buildSiteCarryButton(routePath, activeSettled));
    }
  };

  const updateSiteCardBadges = (routePath) => {
    if (!siteGrid) return;
    const item = siteRoutes.find((r) => r.path === routePath);
    if (!item) return;
    const card = Array.from(siteGrid.querySelectorAll('.site-card')).find((el) => el.dataset.route === routePath);
    if (!card) return;
    const info = siteCardIssueSummary(item);
    card.dataset.level = info.level;
    const badges = card.querySelector('.site-card__badges');
    if (!badges) return;
    const kids = badges.querySelectorAll('.sbadge');
    if (kids[1]) {
      kids[1].className = 'sbadge ' + (info.level === 'error' ? 'sbadge--error' : (info.level === 'warn' ? 'sbadge--warn' : 'sbadge--ok'));
      kids[1].textContent = info.label;
      kids[1].title = info.detail || '';
    }
    const existingNote = badges.querySelector('.sbadge--note');
    if (item.openNotes > 0) {
      const txt = item.openNotes + ' note' + (item.openNotes === 1 ? '' : 's');
      if (existingNote) existingNote.textContent = txt;
      else {
        const ntBadge = document.createElement('span');
        ntBadge.className = 'sbadge sbadge--note';
        ntBadge.textContent = txt;
        badges.appendChild(ntBadge);
      }
    } else if (existingNote) {
      existingNote.remove();
    }
    updateSiteCountsAndSummary();
  };

  const loadOverview = async () => {
    try {
      const res = await fetch('/__review/overview', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      siteRoutes = Array.isArray(data.routes) ? data.routes : [];
      siteMeta = { totalRoutes: data.totalRoutes || siteRoutes.length, truncated: Boolean(data.truncated), sharedNotes: data.sharedNotes || 0 };
      renderSiteGrid();
    } catch {
      if (siteSummary) siteSummary.textContent = 'Failed to load routes';
    }
  };

  // Route switcher
  let allRoutes = [];
  const renderRouteList = (q = '') => {
    const needle = q.trim().toLowerCase();
    const shown = needle ? allRoutes.filter((r) => r.toLowerCase().includes(needle)) : allRoutes;
    routeList.innerHTML = '';
    if (!shown.length) {
      routeList.innerHTML = '<li><span class="size">No matching routes</span></li>';
      return;
    }
    for (const r of shown) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pop-item';
      b.textContent = r;
      if (r === lastPath) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => navigateRoute(r));
      li.appendChild(b);
      routeList.appendChild(li);
    }
  };
  const loadRoutes = async () => {
    try {
      const res = await fetch('/__review/pages', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      allRoutes = Array.isArray(data.pages) ? data.pages : ['/'];
      routeSearch.hidden = allRoutes.length < 6;
      renderRouteList(routeSearch.value);
    } catch {}
  };
  const navigateRoute = (raw) => {
    let p = String(raw || '/').trim();
    if (!p.startsWith('/')) p = '/' + p;
    disarmTunePick();
    if (focalState) closeFocalInspector({ resetStyles: false });
    if (remixCompareMode) setRemixCompareMode(false);
    if (compassMode) setCompassMode(false);
    if (typeof stopScrubberPlay === 'function') stopScrubberPlay();
    frameMotionDetected = false;
    scrubberMotionInfoLoaded = false;
    scrubberPct = 0;
    if (typeof syncScrubberDisplay === 'function') syncScrubberDisplay();
    if (typeof syncMotionScrubberVisibility === 'function') syncMotionScrubberVisibility();
    lastPath = p;
    label.textContent = p;
    closePops();
    diagByFrame.clear();
    if (typeof renderDiagnostics === 'function') renderDiagnostics();
    if (dualMode) {
      dualDeskFrame.src = p;
      dualPhoneFrame.src = p;
    } else if (compareMode && compareLeft && compareRight) {
      compareLeft.src = p;
      compareRight.src = compareUrl.replace(/\/$/, '') + p;
    } else {
      frame.src = p;
    }
    syncUrl();
    renderVariantBar();
  };

  const setReviewMode = (nextMode, { syncUrlNow = true } = {}) => {
    reviewMode = nextMode === 'explore' ? 'explore' : 'harden';
    document.body.dataset.reviewMode = reviewMode;
    if (modeBadge) {
      modeBadge.dataset.mode = reviewMode;
      modeBadge.textContent = reviewMode === 'explore' ? 'Explore' : 'Harden';
    }
    renderDiagnostics();
    updateAllSnapHints();
    if (syncUrlNow) syncUrl();
  };
  if (modeBadge) modeBadge.addEventListener('click', () => setReviewMode(reviewMode === 'explore' ? 'harden' : 'explore'));

  const loadImportedDiagnostics = async () => {
    try {
      const res = await fetch('/__review/diagnostics');
      if (!res.ok) return;
      importedDiagnostics = await res.json();
      renderDiagnostics();
    } catch {}
  };

  // Diagnostics
  const frameForDiagPane = (pane) => {
    if (dualMode) {
      if (pane === 'phone') return dualPhoneFrame;
      if (pane === 'desktop') return dualDeskFrame;
    }
    return activeFrame();
  };

  const renderDiagnostics = () => {
    const rows = [];
    let worst = 'ok';
    const bump = (lvl) => {
      if (lvl === 'error') worst = 'error';
      else if (lvl === 'warn' && worst === 'ok') worst = 'warn';
    };
    for (const d of diagByFrame.values()) {
      const pane = d.pane || d.frameName || 'single';
      const paneIssues = Array.isArray(d.issues) ? d.issues : [];
      if ((d.overflowPx || 0) > 1) {
        const ovfIssue = paneIssues.find((iss) => iss.code === 'overflow');
        bump('error');
        rows.push({
          code: 'overflow',
          pane,
          selector: ovfIssue?.selector || '',
          label: ovfIssue?.label || ('Horizontal overflow +' + d.overflowPx + 'px'),
          val: '+' + d.overflowPx + 'px',
          lvl: 'error',
          pinText: '[' + pane + ' · overflow] Horizontal overflow +' + d.overflowPx + 'px at ' + (d.width || '') + 'px viewport',
        });
      }
      const brokenItems = paneIssues.filter((iss) => iss.code === 'broken-images' && iss.selector);
      if (brokenItems.length) {
        for (const bi of brokenItems) {
          bump('error');
          rows.push({
            code: 'broken-images',
            pane: bi.pane || pane,
            selector: bi.selector,
            label: bi.label,
            val: bi.detail || '0px',
            lvl: 'error',
            pinText: '[' + (bi.pane || pane) + ' · broken-images] ' + bi.label,
          });
        }
      } else if ((d.brokenImages || 0) > 0) {
        bump('error');
        rows.push({ code: 'broken-images', pane, selector: '', label: 'Broken images', val: String(d.brokenImages), lvl: 'error' });
      }
      if ((d.consoleErrors || 0) > 0) {
        bump('warn');
        rows.push({ code: 'console-errors', pane, selector: '', label: 'Console errors', val: String(d.consoleErrors), lvl: 'warn' });
      }
      if ((d.h1Lines || 0) > 4) {
        bump('warn');
        rows.push({
          code: 'h1-wrap',
          pane,
          selector: d.h1Selector || '',
          label: 'Heading wraps across ' + d.h1Lines + ' lines',
          val: d.h1Lines + ' lines',
          lvl: 'warn',
          pinText: '[' + pane + ' · h1-wrap] Primary heading wraps across ' + d.h1Lines + ' lines',
        });
      }
      if ((d.cls || 0) >= 0.1) {
        bump('warn');
        rows.push({ code: 'cls', pane, selector: '', label: 'Layout shift', val: 'CLS ' + d.cls, lvl: 'warn' });
      }
      for (const iss of paneIssues) {
        if (iss.code === 'overflow' || iss.code === 'broken-images') continue;
        const lvl = iss.severity === 'error' ? 'error' : 'warn';
        const itemPane = iss.pane || pane;
        bump(lvl);
        rows.push({
          code: iss.code || 'check',
          pane: itemPane,
          selector: iss.selector || '',
          label: iss.label,
          val: iss.detail || iss.code || lvl,
          lvl,
          pinText: '[' + itemPane + ' · ' + (iss.code || 'check') + '] ' + iss.label,
        });
      }
      if (Array.isArray(d.stressIssues)) {
        for (const si of d.stressIssues.slice(0, 4)) {
          if (si.code === 'overflow' && (d.overflowPx || 0) > 1) continue;
          const itemPane = si.pane || pane;
          bump('warn');
          rows.push({
            code: si.code || 'stress',
            pane: itemPane,
            selector: si.selector || '',
            label: si.label,
            val: d.stressPreset || stressPreset,
            lvl: 'warn',
            pinText: '[' + itemPane + ' · ' + (si.code || 'stress') + '] ' + si.label,
          });
        }
      }
    }
    const routeFindings = (importedDiagnostics?.findings || []).filter((f) => !f.route || f.route === '*' || f.route === lastPath);
    for (const f of routeFindings.slice(0, 12)) {
      const lvl = f.severity === 'error' ? 'error' : 'warn';
      if (reviewMode === 'harden' || lvl === 'error') bump(lvl);
      rows.push({
        code: f.rule || 'audit',
        pane: f.viewport && Number(f.viewport) <= 480 ? 'phone' : 'desktop',
        selector: f.selector || '',
        label: '[' + (f.source || 'audit') + '] ' + (f.message || f.rule),
        val: f.rule || lvl,
        lvl,
        pinText: '[' + (f.source || 'audit') + ' · ' + (f.rule || 'check') + '] ' + (f.message || f.rule),
      });
    }
    diagBtn.dataset.level = worst;
    diagBtn.textContent = worst === 'ok'
      ? (reviewMode === 'explore' ? 'Explore' : 'Checks OK')
      : (worst === 'error' ? rows.length + ' issue' + (rows.length === 1 ? '' : 's') : rows.length + ' warning' + (rows.length === 1 ? '' : 's'));
    diagList.innerHTML = '';
    if (!rows.length) {
      diagList.innerHTML = '<li><span class="ok">No overflow, clipped text, broken images, or console errors.</span></li>';
    } else {
      for (const r of rows) {
        const li = document.createElement('li');
        li.className = 'diag-item';
        if (r.code) li.dataset.code = r.code;
        if (r.pane) li.dataset.pane = r.pane;
        if (r.selector) li.dataset.selector = r.selector;

        const top = document.createElement('div');
        top.className = 'diag-item__head';

        const left = document.createElement('div');
        left.className = 'diag-item__title';
        if (r.pane) {
          const pb = document.createElement('span');
          pb.className = 'diag-pane';
          pb.textContent = r.pane;
          left.appendChild(pb);
        }
        const lbl = document.createElement('span');
        lbl.className = 'diag-item__label';
        lbl.textContent = r.label;
        left.appendChild(lbl);

        const val = document.createElement('span');
        val.className = 'size diag-item__val';
        val.style.color = r.lvl === 'error' ? '#fca5a5' : '#fcd34d';
        val.textContent = r.val;

        top.append(left, val);
        li.appendChild(top);

        if (r.selector) {
          const foot = document.createElement('div');
          foot.className = 'diag-item__foot';

          const selEl = document.createElement('code');
          selEl.className = 'diag-item__sel';
          selEl.textContent = r.selector;
          selEl.title = r.selector;

          const acts = document.createElement('div');
          acts.className = 'diag-item__actions';

          const jumpBtn = document.createElement('button');
          jumpBtn.type = 'button';
          jumpBtn.className = 'btn btn--sm btn--ghost';
          jumpBtn.dataset.diagAct = 'jump';
          jumpBtn.textContent = 'Jump';
          jumpBtn.addEventListener('click', () => {
            if (dualMode && (r.pane === 'desktop' || r.pane === 'phone')) setActivePane(r.pane);
            const target = frameForDiagPane(r.pane);
            postToFrame(target, { type: 'baseline-review:cmd', action: 'jump-section', selector: r.selector, label: r.label });
          });

          const pinBtn = document.createElement('button');
          pinBtn.type = 'button';
          pinBtn.className = 'btn btn--sm btn--primary';
          pinBtn.dataset.diagAct = 'pin';
          pinBtn.textContent = 'Pin';
          pinBtn.addEventListener('click', () => {
            if (dualMode && (r.pane === 'desktop' || r.pane === 'phone')) setActivePane(r.pane);
            const target = frameForDiagPane(r.pane);
            closePops();
            postToFrame(target, {
              type: 'baseline-review:cmd',
              action: 'pin-diagnostic',
              selector: r.selector,
              text: r.pinText || r.label,
              code: r.code || '',
            });
          });

          acts.append(jumpBtn, pinBtn);
          foot.append(selEl, acts);
          li.appendChild(foot);
        }
        diagList.appendChild(li);
      }
    }
    const stressTag = stressPreset !== 'real' ? ' · Stress: ' + (STRESS_LABELS[stressPreset] || stressPreset) : '';
    const auditTag = routeFindings.length ? ' · ' + routeFindings.length + ' imported' : '';
    diagMeta.textContent = 'Checked ' + diagByFrame.size + ' pane(s) at ' + lastPath + stressTag + auditTag;
  };
  loadImportedDiagnostics();

  // Design tab: Mood + Element Tune
  const moodDisplay = document.getElementById('mood-display');
  const moodDisplayVal = document.getElementById('mood-display-val');
  const moodDisplaySnap = document.getElementById('mood-display-snap');
  const moodRhythm = document.getElementById('mood-rhythm');
  const moodRhythmVal = document.getElementById('mood-rhythm-val');
  const moodRhythmSnap = document.getElementById('mood-rhythm-snap');
  const moodRadius = document.getElementById('mood-radius');
  const moodRadiusVal = document.getElementById('mood-radius-val');
  const moodRadiusSnap = document.getElementById('mood-radius-snap');
  const moodFont = document.getElementById('mood-font');
  const moodColorsEl = document.getElementById('mood-colors');
  const moodContrastEl = document.getElementById('mood-contrast');
  const moodReset = document.getElementById('mood-reset');
  const moodSend = document.getElementById('mood-send');
  const tunePickBtn = document.getElementById('tune-pick-btn');
  const tuneElWrap = document.getElementById('tune-element-wrap');
  const tuneRootWrap = document.getElementById('tune-root-wrap');

  const moodInitialBaseline = { colors: {}, radiusPx: null, displayBasePx: null, rhythmBasePx: null };
  const moodBaseline = { colors: {}, radiusPx: null, displayBasePx: null, rhythmBasePx: null };
  const moodState = { colors: {}, displayScale: 1, rhythmScale: 1, radiusPx: null, displayToken: null, rhythmToken: null, radiusToken: null, fontPair: '', fontSpec: null };
  let scaleTokens = { spacing: [], text: [], radius: [] };
  let elementSnapUpdaters = [];
  let moodBaselineFrozen = false;
  let tunerChanges = [];

  const findNearestToken = (valuePx, candidates) => {
    const num = Number(valuePx);
    if (!Number.isFinite(num) || num < 0 || !Array.isArray(candidates) || !candidates.length) return null;
    let best = null;
    let bestDist = Infinity;
    for (const item of candidates) {
      if (!item || typeof item.name !== 'string') continue;
      const px = Number(item.px);
      if (!Number.isFinite(px) || px < 0) continue;
      const dist = Math.abs(px - num);
      if (dist < bestDist) {
        bestDist = dist;
        best = { name: item.name, px: Math.round(px * 100) / 100, delta: Math.round((num - px) * 100) / 100, exact: dist < 0.5 };
      }
    }
    return best;
  };
  const formatPxShort = (px) => {
    const rounded = Math.round(Number(px) * 10) / 10;
    return (Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)) + 'px';
  };
  const renderDialSnap = (snapEl, { valuePx, candidates, snappedToken, onSnap }) => {
    if (!snapEl) return;
    if (reviewMode !== 'harden') {
      snapEl.hidden = true;
      snapEl.innerHTML = '';
      delete snapEl.dataset.snapped;
      return;
    }
    const matchedSnapped = snappedToken && Array.isArray(candidates)
      ? candidates.find((item) => item && item.name === snappedToken && Number.isFinite(Number(item.px)))
      : null;
    const nearest = matchedSnapped
      ? { name: matchedSnapped.name, px: Math.round(Number(matchedSnapped.px) * 100) / 100, delta: 0, exact: true }
      : findNearestToken(valuePx, candidates);
    if (!nearest) {
      snapEl.hidden = true;
      snapEl.innerHTML = '';
      delete snapEl.dataset.snapped;
      return;
    }
    const isSnapped = Boolean(matchedSnapped) || snappedToken === nearest.name;
    snapEl.hidden = false;
    snapEl.dataset.snapped = String(isSnapped);
    snapEl.dataset.nearestToken = nearest.name;
    snapEl.innerHTML = '';
    const lbl = document.createElement('span');
    lbl.className = 'dial-snap__label';
    const prefix = isSnapped ? '= ' : '~ ';
    const labelTxt = prefix + 'var(' + nearest.name + ') ' + formatPxShort(nearest.px);
    lbl.textContent = labelTxt;
    lbl.title = 'Nearest Baseline token: var(' + nearest.name + ') (' + formatPxShort(nearest.px) + ')';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dial-snap__btn';
    btn.textContent = isSnapped ? 'Snapped' : 'Snap';
    btn.disabled = isSnapped;
    btn.title = isSnapped ? 'Snapped to var(' + nearest.name + ')' : 'Snap to var(' + nearest.name + ') (' + formatPxShort(nearest.px) + ')';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onSnap(nearest);
    });
    snapEl.append(lbl, btn);
  };
  const spacingCandidatesForSection = () => {
    const list = Array.isArray(scaleTokens?.spacing) ? scaleTokens.spacing : [];
    const sectionTok = list.find((t) => t.name === '--spacing-section');
    return sectionTok ? [sectionTok, ...list.filter((t) => t.name !== '--spacing-section')] : list;
  };
  const reachableMacroCandidates = (candidates, basePx, minScale, maxScale) => {
    if (!Array.isArray(candidates) || !candidates.length) return [];
    if (!Number.isFinite(basePx) || basePx <= 0) return candidates;
    const minPx = basePx * minScale - 0.5;
    const maxPx = basePx * maxScale + 0.5;
    const inRange = candidates.filter((item) => {
      const px = Number(item?.px);
      return Number.isFinite(px) && px >= minPx && px <= maxPx;
    });
    return inRange.length ? inRange : candidates;
  };
  const updateMacroSnapHints = () => {
    const displayCandidates = reachableMacroCandidates(scaleTokens?.text || [], moodBaseline.displayBasePx, 0.8, 1.25);
    renderDialSnap(moodDisplaySnap, {
      valuePx: moodBaseline.displayBasePx ? moodBaseline.displayBasePx * moodState.displayScale : NaN,
      candidates: displayCandidates,
      snappedToken: moodState.displayToken,
      onSnap: (nearest) => {
        if (!moodBaseline.displayBasePx) return;
        const targetScale = Math.min(1.25, Math.max(0.8, Math.round((nearest.px / moodBaseline.displayBasePx) * 100) / 100));
        moodState.displayScale = targetScale;
        moodState.displayToken = nearest.name;
        moodDisplay.value = String(targetScale);
        const txt = targetScale.toFixed(2) + '×';
        moodDisplayVal.textContent = txt;
        moodDisplay.setAttribute('aria-valuetext', txt);
        broadcastMood();
        updateMacroSnapHints();
      },
    });
    const rhythmCandidates = reachableMacroCandidates(spacingCandidatesForSection(), moodBaseline.rhythmBasePx, 0.7, 1.35);
    renderDialSnap(moodRhythmSnap, {
      valuePx: moodBaseline.rhythmBasePx ? moodBaseline.rhythmBasePx * moodState.rhythmScale : NaN,
      candidates: rhythmCandidates,
      snappedToken: moodState.rhythmToken,
      onSnap: (nearest) => {
        if (!moodBaseline.rhythmBasePx) return;
        const targetScale = Math.min(1.35, Math.max(0.7, Math.round((nearest.px / moodBaseline.rhythmBasePx) * 100) / 100));
        moodState.rhythmScale = targetScale;
        moodState.rhythmToken = nearest.name;
        moodRhythm.value = String(targetScale);
        const txt = targetScale.toFixed(2) + '×';
        moodRhythmVal.textContent = txt;
        moodRhythm.setAttribute('aria-valuetext', txt);
        broadcastMood();
        updateMacroSnapHints();
      },
    });
    const effectiveRadiusPx = moodState.radiusPx !== null ? moodState.radiusPx : moodBaseline.radiusPx;
    const allRadii = Array.isArray(scaleTokens?.radius) ? scaleTokens.radius : [];
    const finiteRadii = allRadii.filter((item) => Number.isFinite(Number(item?.px)) && Number(item.px) <= 48);
    renderDialSnap(moodRadiusSnap, {
      valuePx: effectiveRadiusPx !== null ? effectiveRadiusPx : NaN,
      candidates: finiteRadii.length ? finiteRadii : allRadii,
      snappedToken: moodState.radiusToken,
      onSnap: (nearest) => {
        const snappedPx = Math.min(48, Math.max(0, Math.round(nearest.px)));
        if (snappedPx > Number(moodRadius.max)) moodRadius.max = String(snappedPx);
        moodState.radiusPx = snappedPx;
        moodState.radiusToken = nearest.name;
        moodRadius.value = String(snappedPx);
        const txt = snappedPx + 'px';
        moodRadiusVal.textContent = txt;
        moodRadius.setAttribute('aria-valuetext', txt);
        broadcastMood();
        updateMacroSnapHints();
      },
    });
  };
  const updateAllSnapHints = () => {
    updateMacroSnapHints();
    for (const fn of elementSnapUpdaters) {
      try { fn(); } catch {}
    }
  };

  const hexToRgb = (hex) => {
    const m = String(hex || '').trim().match(/^#([0-9a-f]{6})$/i);
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const relLum = (rgb) => {
    const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
  };
  const contrastRatio = (a, b) => {
    const ra = hexToRgb(a); const rb = hexToRgb(b);
    if (!ra || !rb) return null;
    const l1 = relLum(ra); const l2 = relLum(rb);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const curHex = (name) => moodState.colors[name] || promotedCompassMood?.colors?.[name] || moodBaseline.colors[name] || '';
  const renderMoodContrast = () => {
    const pairs = [
      ['text / page', '--color-text', '--color-page'],
      ['text / surface', '--color-text', '--color-surface'],
      ['muted / page', '--color-muted', '--color-page'],
      ['link / page', '--color-link', '--color-page'],
      ['on-action / action', '--color-on-action', '--color-action'],
      ['action / page', '--color-action', '--color-page'],
    ];
    moodContrastEl.innerHTML = '';
    let any = false;
    for (const [lbl, fg, bg] of pairs) {
      const r = contrastRatio(curHex(fg), curHex(bg));
      if (!r) continue;
      any = true;
      const row = document.createElement('div');
      row.className = 'wcag-row';
      const badgeCls = r >= 7 ? 'wcag-aaa' : (r >= 4.5 ? 'wcag-aa' : (r >= 3 ? 'wcag-large' : 'wcag-fail'));
      const badgeTxt = r >= 7 ? 'AAA' : (r >= 4.5 ? 'AA' : (r >= 3 ? 'AA Lg' : 'FAIL'));
      row.innerHTML = '<span>' + lbl + '</span><span class="row"><span class="size">' + r.toFixed(2) + ':1</span><span class="wcag-badge ' + badgeCls + '">' + badgeTxt + '</span></span>';
      moodContrastEl.appendChild(row);
    }
    if (!any) moodContrastEl.innerHTML = '<span class="size">No matching color pairs detected.</span>';
  };
  const broadcastMood = () => {
    const payload = effectiveMoodPayload();
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
    for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-mood', mood: payload });
    if (viewMode === 'site') {
      if (siteThumbMode && hasAnyLiveMood()) {
        renderSiteGrid();
        renderSendManifest();
        return;
      }
      for (const f of allSiteFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-mood', mood: payload });
    }
    renderSendManifest();
  };
  const renderMoodColors = () => {
    const seen = new Set(Object.keys(moodBaseline.colors));
    const names = Object.keys(moodBaseline.colors);
    if (promotedCompassMood?.colors) {
      for (const k of Object.keys(promotedCompassMood.colors)) {
        if (!seen.has(k)) {
          seen.add(k);
          names.push(k);
        }
      }
    }
    moodColorsEl.innerHTML = '';
    if (!names.length) {
      moodColorsEl.innerHTML = '<span class="size">No :root palette tokens detected.</span>';
      return;
    }
    for (const name of names) {
      const row = document.createElement('div');
      row.className = 'mood-color';
      const val = curHex(name) || '#000000';
      const picker = document.createElement('input');
      picker.type = 'color';
      picker.value = /^#[0-9a-f]{6}$/i.test(val) ? val : '#000000';
      picker.setAttribute('aria-label', name);
      const nm = document.createElement('span');
      nm.className = 'mood-color-name';
      nm.textContent = name;
      const hx = document.createElement('span');
      hx.className = 'mood-color-hex';
      hx.textContent = val;
      picker.addEventListener('input', () => {
        moodState.colors[name] = picker.value;
        hx.textContent = picker.value;
        renderMoodContrast();
        broadcastMood();
      });
      row.append(picker, nm, hx);
      moodColorsEl.appendChild(row);
    }
  };

  const TOKEN_LABELS = {
    '--text-body': 'Body text',
    '--text-display': 'Display text',
    '--radius-control': 'Control radius',
    '--radius-pill': 'Pill radius',
    '--radius-media': 'Media radius',
    '--spacing-section': 'Section padding',
    '--spacing-content': 'Content gap',
    '--spacing-grid': 'Grid gap',
    '--measure-reading': 'Reading width',
    '--measure-content': 'Content width',
    '--measure-wide': 'Wide width',
    '--duration-fast': 'Fast motion',
    '--duration-normal': 'Normal motion',
    '--duration-slow': 'Slow motion',
    '--duration-stage': 'Stage motion',
  };
  const isAdvancedToken = (prop) => /^--(duration|measure|ease|z|opacity|shadow)-/i.test(String(prop || ''));
  const ELEMENT_SNAP_GROUP = {
    'font-size': 'text',
    padding: 'spacing',
    gap: 'spacing',
    'border-radius': 'radius',
  };
  const buildDialEl = (c) => {
    const wrap = document.createElement('div');
    wrap.className = 'dial';
    const top = document.createElement('div');
    top.className = 'dial-top';
    const nm = document.createElement('span');
    const friendly = TOKEN_LABELS[c.property] || c.label || c.property;
    nm.textContent = friendly;
    nm.title = c.property || '';
    nm.style.fontSize = '11px';
    const valEl = document.createElement('span');
    valEl.className = 'dial-val';
    valEl.setAttribute('aria-hidden', 'true');
    const existingChange = tunerChanges.find((tc) => tc.target === c.targetSelector && tc.property === c.property);
    let snappedToken = existingChange?.token || c.inlineToken || null;
    const initValText = snappedToken ? ('var(' + snappedToken + ')') : (c.value + (c.unit || ''));
    valEl.textContent = initValText;
    top.append(nm, valEl);
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.setAttribute('aria-label', friendly);
    inp.setAttribute('aria-valuetext', initValText);
    inp.min = String(c.min);
    inp.max = String(c.max);
    inp.step = String(c.step);
    inp.value = String(c.value);

    const upsertLocalTunerChange = (afterVal, tok) => {
      const idx = tunerChanges.findIndex((tc) => tc.target === c.targetSelector && tc.property === c.property);
      const beforeVal = idx >= 0 ? tunerChanges[idx].before : (c.initialDisplay || (c.value + (c.unit || '')));
      const nextEntry = { target: c.targetSelector, property: c.property, before: beforeVal, after: afterVal, ...(tok ? { token: tok } : {}) };
      if (idx >= 0) tunerChanges[idx] = nextEntry;
      else tunerChanges.push(nextEntry);
    };

    const snapGroup = c.targetSelector !== ':root' ? ELEMENT_SNAP_GROUP[c.property] : null;
    let snapEl = null;
    const syncSnap = () => {
      if (!snapEl || !snapGroup) return;
      const candidates = scaleTokens?.[snapGroup] || [];
      renderDialSnap(snapEl, {
        valuePx: Number(inp.value),
        candidates,
        snappedToken,
        onSnap: (nearest) => {
          const roundedPx = Math.round(nearest.px);
          let sliderMax = Number(inp.max);
          if (roundedPx > sliderMax && roundedPx <= 240) {
            sliderMax = roundedPx;
            inp.max = String(sliderMax);
          }
          const snappedPx = Math.min(sliderMax, Math.max(Number(c.min), roundedPx));
          snappedToken = nearest.name;
          inp.value = String(snappedPx);
          const nextText = 'var(' + nearest.name + ')';
          valEl.textContent = nextText;
          inp.setAttribute('aria-valuetext', nextText);
          upsertLocalTunerChange(nextText, nearest.name);
          const targets = dualMode && c.targetSelector === ':root' ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
          for (const f of targets) {
            postToFrame(f, {
              type: 'baseline-review:cmd',
              action: 'apply-tuner',
              edit: {
                targetSelector: c.targetSelector,
                property: c.property,
                unit: c.unit || '',
                initialDisplay: c.initialDisplay || '',
                value: snappedPx,
                token: nearest.name,
                cssValue: 'var(' + nearest.name + ')',
              },
            });
          }
          syncSnap();
          renderSendManifest();
        },
      });
    };

    inp.addEventListener('input', () => {
      snappedToken = null;
      const nextText = inp.value + (c.unit || '');
      valEl.textContent = nextText;
      inp.setAttribute('aria-valuetext', nextText);
      upsertLocalTunerChange(nextText, null);
      const targets = dualMode && c.targetSelector === ':root' ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
      for (const f of targets) {
        postToFrame(f, {
          type: 'baseline-review:cmd',
          action: 'apply-tuner',
          edit: { targetSelector: c.targetSelector, property: c.property, unit: c.unit || '', initialDisplay: c.initialDisplay || '', value: Number(inp.value) },
        });
      }
      syncSnap();
      renderSendManifest();
    });
    wrap.append(top, inp);
    if (snapGroup) {
      snapEl = document.createElement('div');
      snapEl.className = 'dial-snap';
      snapEl.dataset.snapProperty = c.property;
      snapEl.hidden = true;
      wrap.appendChild(snapEl);
      syncSnap();
      elementSnapUpdaters.push(syncSnap);
    }
    return wrap;
  };
  const renderTunerGroup = (container, heading, ctrls) => {
    if (container === tuneElWrap) elementSnapUpdaters = [];
    container.innerHTML = '';
    if (!ctrls || !ctrls.length) return;
    const head = document.createElement('div');
    head.className = 'size';
    head.style.margin = '4px 0';
    head.textContent = heading;
    container.appendChild(head);
    const primary = [];
    const advanced = [];
    for (const c of ctrls) {
      if (c.targetSelector === ':root' && c.property === '--radius-card') continue;
      if (c.targetSelector === ':root' && isAdvancedToken(c.property)) advanced.push(c);
      else primary.push(c);
    }
    for (const c of primary) container.appendChild(buildDialEl(c));
    if (advanced.length) {
      const det = document.createElement('details');
      det.className = 'adv-tokens';
      const sum = document.createElement('summary');
      sum.textContent = 'Advanced tokens (' + advanced.length + ')';
      const body = document.createElement('div');
      body.className = 'adv-tokens__body';
      for (const c of advanced) body.appendChild(buildDialEl(c));
      det.append(sum, body);
      container.appendChild(det);
    }
  };

  const TUNE_EL_EMPTY_HTML = '<div class="empty-hint">Click Pick element to adjust font size, line height, padding, gap, or radius on any element.</div>';
  tunePickBtn.addEventListener('click', () => {
    const next = tunePickBtn.getAttribute('aria-pressed') !== 'true';
    if (!next) {
      disarmTunePick();
      return;
    }
    tunePickBtn.setAttribute('aria-pressed', 'true');
    for (const other of ['pick', 'remix', 'copy-edit']) {
      const ob = document.querySelector('[data-cmd="' + other + '"]');
      if (ob) ob.setAttribute('aria-pressed', 'false');
    }
    if (inspectFocalBtn) inspectFocalBtn.setAttribute('aria-pressed', 'false');
    setModeHint('Click any element to tune · Esc exits');
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
    for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'tune-pick', enabled: true });
  });
  moodDisplay.addEventListener('input', () => {
    moodState.displayScale = Number(moodDisplay.value);
    moodState.displayToken = null;
    const txt = moodState.displayScale.toFixed(2) + '×';
    moodDisplayVal.textContent = txt;
    moodDisplay.setAttribute('aria-valuetext', txt);
    broadcastMood();
    updateMacroSnapHints();
  });
  moodRhythm.addEventListener('input', () => {
    moodState.rhythmScale = Number(moodRhythm.value);
    moodState.rhythmToken = null;
    const txt = moodState.rhythmScale.toFixed(2) + '×';
    moodRhythmVal.textContent = txt;
    moodRhythm.setAttribute('aria-valuetext', txt);
    broadcastMood();
    updateMacroSnapHints();
  });
  moodRadius.addEventListener('input', () => {
    moodState.radiusPx = Number(moodRadius.value);
    moodState.radiusToken = null;
    const txt = moodState.radiusPx + 'px';
    moodRadiusVal.textContent = txt;
    moodRadius.setAttribute('aria-valuetext', txt);
    broadcastMood();
    updateMacroSnapHints();
  });
  moodFont.addEventListener('change', () => {
    moodState.fontPair = moodFont.value;
    const opts = Array.isArray(reviewContext?.fontOptions) ? reviewContext.fontOptions : [];
    const match = opts.find((o) => o.id === moodFont.value);
    moodState.fontSpec = match && match.id ? { display: match.display, body: match.body } : null;
    broadcastMood();
  });
  moodReset.addEventListener('click', () => {
    moodBaselineFrozen = false;
    if (Object.keys(moodInitialBaseline.colors).length) {
      moodBaseline.colors = { ...moodInitialBaseline.colors };
      moodBaseline.radiusPx = moodInitialBaseline.radiusPx;
      moodBaseline.displayBasePx = moodInitialBaseline.displayBasePx;
      moodBaseline.rhythmBasePx = moodInitialBaseline.rhythmBasePx;
    }
    moodState.colors = {};
    moodState.displayScale = 1;
    moodState.rhythmScale = 1;
    moodState.radiusPx = null;
    moodState.displayToken = null;
    moodState.rhythmToken = null;
    moodState.radiusToken = null;
    moodState.fontPair = '';
    moodState.fontSpec = null;
    moodDisplay.value = '1'; moodDisplayVal.textContent = '1.00×'; moodDisplay.setAttribute('aria-valuetext', '1.00×');
    moodRhythm.value = '1'; moodRhythmVal.textContent = '1.00×'; moodRhythm.setAttribute('aria-valuetext', '1.00×');
    moodRadius.max = '36';
    moodRadius.value = String(moodBaseline.radiusPx ?? 16);
    const radResetTxt = moodBaseline.radiusPx !== null ? moodBaseline.radiusPx + 'px' : 'default';
    moodRadiusVal.textContent = radResetTxt;
    moodRadius.setAttribute('aria-valuetext', radResetTxt);
    moodFont.value = '';
    promotedCompassMood = null;
    renderMoodColors();
    renderMoodContrast();
    disarmTunePick();
    for (const f of allPreviewFrames()) {
      postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-mood' });
      postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-tuner' });
    }
    for (const f of allSiteFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-mood' });
    tunerChanges = [];
    updateAllSnapHints();
    renderSendManifest();
  });
  const modeHint = document.getElementById('mode-hint');
  const setModeHint = (txt) => {
    if (!modeHint) return;
    modeHint.textContent = txt || '';
    modeHint.hidden = !txt;
  };
  let moodSending = false;
  moodSend.addEventListener('click', async () => {
    if (moodSending) return;
    const changes = collectPendingDesignChanges();
    if (!changes.length) {
      moodSend.textContent = 'No changes';
      setTimeout(() => { moodSend.textContent = 'Send changes'; }, 1200);
      return;
    }
    moodSending = true;
    moodSend.disabled = true;
    moodSend.textContent = 'Sending…';
    try {
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'tune',
          page: lastPath || '/',
          selector: ':root',
          label: 'Design studio',
          ...(stressPreset !== 'real' ? { stressPreset } : {}),
          tunerChanges: changes,
          text: 'Design update (' + changes.length + ' change' + (changes.length === 1 ? '' : 's') + ')',
        }),
      });
      if (res.ok) {
        const snap = captureFrameSnapshot();
        await fetch('/__review/send', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ note: 'Design studio changes sent', ...snap }),
        });
        moodBaselineFrozen = true;
        for (const [name, after] of Object.entries(moodState.colors)) moodBaseline.colors[name] = after;
        moodState.colors = {};
        moodState.displayScale = 1; moodDisplay.value = '1'; moodDisplayVal.textContent = '1.00×'; moodDisplay.setAttribute('aria-valuetext', '1.00×');
        moodState.rhythmScale = 1; moodRhythm.value = '1'; moodRhythmVal.textContent = '1.00×'; moodRhythm.setAttribute('aria-valuetext', '1.00×');
        if (moodState.radiusPx !== null) moodBaseline.radiusPx = moodState.radiusPx;
        moodState.displayToken = null;
        moodState.rhythmToken = null;
        moodState.radiusToken = null;
        moodState.fontPair = ''; moodState.fontSpec = null; moodFont.value = '';
        tunerChanges = [];
        elementSnapUpdaters = [];
        tuneElWrap.innerHTML = TUNE_EL_EMPTY_HTML;
        disarmTunePick();
        for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'clear-tuner-changes' });
        updateAllSnapHints();
        moodSend.textContent = 'Sent!';
        await loadNotes();
        setTimeout(() => { moodSend.textContent = 'Send changes'; moodSend.disabled = false; moodSending = false; }, 1400);
      } else {
        moodSend.textContent = 'Failed';
        setTimeout(() => { moodSend.textContent = 'Send changes'; moodSend.disabled = false; moodSending = false; }, 1400);
      }
    } catch {
      moodSend.textContent = 'Failed';
      setTimeout(() => { moodSend.textContent = 'Send changes'; moodSend.disabled = false; moodSending = false; }, 1400);
    }
  });

  // Layers tab: Section order + Add section
  const orderList = document.getElementById('order-list');
  const orderReset = document.getElementById('order-reset');
  const orderSend = document.getElementById('order-send');
  const addSectionBtn = document.getElementById('add-section-btn');
  const insertComposer = document.getElementById('insert-composer');
  const insertClose = document.getElementById('insert-close');
  const insertAnchorSelect = document.getElementById('insert-anchor-select');
  const insertSlotLabel = document.getElementById('insert-slot-label');
  const insertPosBefore = document.getElementById('insert-pos-before');
  const insertPosAfter = document.getElementById('insert-pos-after');
  const insertTypesEl = document.getElementById('insert-types');
  const insertGroundsEl = document.getElementById('insert-grounds');
  const insertNote = document.getElementById('insert-note');
  const insertCmsToggle = document.getElementById('insert-cms-toggle');
  const insertPromoteBlock = document.getElementById('insert-promote-block');
  const insertN2 = document.getElementById('insert-n2');
  const insertN3 = document.getElementById('insert-n3');
  const insertQueue = document.getElementById('insert-queue');
  const insertSubmit = document.getElementById('insert-submit');
  const DEFAULT_SECTION_TYPES = [
    'Editorial band', 'Feature split', 'Index / List', 'Gallery',
    'Pricing', 'Reviews / Proof', 'FAQ', 'Call to action', 'Comparison', 'Metrics / Facts',
    'Schedule / Facts', 'Process', 'Team', 'Contact', 'Custom',
  ];
  let sectionChipOptions = DEFAULT_SECTION_TYPES.map((label) => ({ label, source: 'default' }));
  let orderBaseline = [];
  let orderCurrent = [];
  let insertAnchor = null;
  let insertPosition = 'after';
  let insertType = sectionChipOptions[0].label;
  let insertGround = '';
  let insertCount = 3;

  const isEmdashProfile = () => reviewContext?.platformProfile === 'emdash';
  const syncCmsToggles = () => {
    const show = isEmdashProfile();
    const hideCommentCms = !show || (typeof currentDraft !== 'undefined' && currentDraft?.kind === 'site');
    for (const [wrapId, boxId, hidden] of [
      ['insert-cms-toggle', 'insert-promote-block', !show],
      ['variant-cms-toggle', 'variant-promote-block', !show],
      ['comment-cms-toggle', 'comment-promote-block', hideCommentCms],
    ]) {
      const wrap = document.getElementById(wrapId);
      const box = document.getElementById(boxId);
      if (wrap) wrap.hidden = hidden;
      if (hidden && box) box.checked = false;
    }
  };
  const renderInsertGrounds = (declaredGrounds) => {
    if (!insertGroundsEl) return;
    const opts = [
      { name: '', label: 'Default', bg: '#f4f4f5', text: '#18181b', title: 'Default page ground' },
      { name: 'dark', label: 'Dark surface', bg: '#18181b', text: '#f4f4f5', title: 'Dark surface ([data-surface="dark"])' },
    ];
    const seen = new Set(['', 'default', 'dark']);
    for (const g of Array.isArray(declaredGrounds) ? declaredGrounds : []) {
      const slug = String(g?.name || '').trim().toLowerCase();
      if (!slug || seen.has(slug)) {
        if (slug === 'dark') {
          if (g?.bg) opts[1].bg = g.bg;
          if (g?.text) opts[1].text = g.text;
        }
        continue;
      }
      seen.add(slug);
      opts.push({
        name: slug,
        label: g.label || slug,
        bg: g.bg || '#a1a1aa',
        text: g.text || '',
        title: 'Site ground [data-ground="' + slug + '"]' + (g.bg ? ' (' + g.bg + ')' : ''),
      });
    }
    if (!opts.some((o) => o.name === insertGround)) insertGround = '';
    insertGroundsEl.innerHTML = '';
    for (const opt of opts) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip chip--ground';
      chip.dataset.ground = opt.name;
      chip.title = opt.title;
      chip.setAttribute('aria-pressed', String(insertGround === opt.name));
      const dot = document.createElement('span');
      dot.className = 'ground-swatch';
      dot.setAttribute('aria-hidden', 'true');
      if (opt.bg) dot.style.background = opt.bg;
      if (opt.text) dot.style.borderColor = opt.text;
      const lbl = document.createElement('span');
      lbl.className = 'ground-label';
      lbl.textContent = opt.label;
      chip.append(dot, lbl);
      chip.addEventListener('click', () => {
        insertGround = opt.name;
        for (const c of insertGroundsEl.querySelectorAll('.chip--ground')) {
          c.setAttribute('aria-pressed', String(c.dataset.ground === insertGround));
        }
      });
      insertGroundsEl.appendChild(chip);
    }
  };
  renderInsertGrounds([]);

  const syncInsertPos = () => {
    insertPosBefore.setAttribute('aria-pressed', String(insertPosition === 'before'));
    insertPosAfter.setAttribute('aria-pressed', String(insertPosition === 'after'));
    if (insertAnchor) insertSlotLabel.textContent = (insertPosition === 'before' ? 'Before: ' : 'After: ') + insertAnchor.label;
  };
  const syncInsertCount = () => {
    insertN2.setAttribute('aria-pressed', String(insertCount === 2));
    insertN3.setAttribute('aria-pressed', String(insertCount === 3));
    const hint = document.getElementById('insert-grammar-hint');
    if (hint) hint.textContent = 'Auto-deals ' + insertCount + ' divergent design:layout grammars';
  };
  const renderInsertTypes = (suggestions) => {
    const next = Array.isArray(suggestions) && suggestions.length
      ? suggestions
      : DEFAULT_SECTION_TYPES.map((label) => ({ label, source: 'default' }));
    sectionChipOptions = next;
    if (!next.some((item) => item.label === insertType)) insertType = next[0].label;
    insertTypesEl.innerHTML = '';
    for (const item of next) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = item.source === 'world' ? 'chip chip--world' : 'chip';
      chip.textContent = item.label;
      if (item.source === 'world') chip.title = 'From this site\'s World inventory';
      chip.setAttribute('aria-pressed', String(item.label === insertType));
      chip.addEventListener('click', () => {
        insertType = item.label;
        for (const c of insertTypesEl.querySelectorAll('.chip')) c.setAttribute('aria-pressed', String(c.textContent === item.label));
      });
      insertTypesEl.appendChild(chip);
    }
  };
  renderInsertTypes(sectionChipOptions);

  const populateFontOptions = (fontOptions) => {
    if (!moodFont) return;
    const prev = moodFont.value;
    const opts = Array.isArray(fontOptions) && fontOptions.length
      ? fontOptions
      : [{ id: '', label: 'Keep site fonts', display: '', body: '', source: 'site' }];
    moodFont.innerHTML = '';
    for (const item of opts) {
      const opt = document.createElement('option');
      opt.value = item.id || '';
      opt.textContent = item.label || 'Keep site fonts';
      moodFont.appendChild(opt);
    }
    moodFont.value = opts.some((o) => (o.id || '') === prev) ? prev : '';
    if (moodFontHint) {
      if (opts.length <= 1) {
        moodFontHint.textContent = 'Add faces via design:world -- faces to preview candidates here.';
        moodFontHint.hidden = false;
      } else {
        moodFontHint.textContent = (opts.length - 1) + ' site candidate(s) from AGENTS.md / faces.md';
        moodFontHint.hidden = false;
      }
    }
  };

  const normalizeAssumptionKey = (text) => String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const findAssumptionDecision = (text) => {
    const key = normalizeAssumptionKey(text);
    return (lastStore?.assumptionDecisions || []).find((a) => normalizeAssumptionKey(a.text) === key) || null;
  };

  const updateHarnessBadge = () => {
    if (!harnessTabDot) return;
    const decidedSet = new Set(
      (lastStore?.assumptionDecisions || []).map((a) => normalizeAssumptionKey(a.text)).filter(Boolean),
    );
    const pendingGuesses = (reviewContext?.assumptions || []).filter(
      (a) => a.isGuess && !decidedSet.has(normalizeAssumptionKey(a.text)),
    ).length;
    const proposed = (lastStore?.learnings || []).filter((l) => l.status === 'proposed').length;
    const openRet = (lastStore?.retirements || []).filter((r) => r.status === 'open').length;
    harnessTabDot.hidden = pendingGuesses + proposed + openRet === 0;
  };

  const decideAssumption = async (text, action, cardEl) => {
    const buttons = cardEl ? Array.from(cardEl.querySelectorAll('button')) : [];
    for (const b of buttons) b.disabled = true;
    try {
      const res = await fetch('/__review/assumptions/decision', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text, action }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.store) renderNotes(data.store);
        return;
      }
      if (res.status === 409) {
        await Promise.all([loadNotes(), loadReviewContext()]);
        return;
      }
    } catch {}
    for (const b of buttons) b.disabled = false;
  };

  const decideLearning = async (id, action) => {
    try {
      const res = await fetch('/__review/learnings/' + encodeURIComponent(id) + '/decision', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.store) renderNotes(data.store);
      }
    } catch {}
  };

  const toggleRuleRetirement = async (target, match) => {
    const existing = (lastStore?.retirements || []).find(
      (r) => r.status === 'open' && r.target === target && r.match.toLowerCase() === match.toLowerCase(),
    );
    try {
      const res = existing
        ? await fetch('/__review/retirements/' + encodeURIComponent(existing.id), {
          method: 'DELETE',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({}),
        })
        : await fetch('/__review/retirements', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ target, match }),
        });
      if (res.ok) {
        const data = await res.json();
        if (data.store) renderNotes(data.store);
      }
    } catch {}
  };

  const renderLearningsPanel = (store) => {
    if (!harnessLearnings) return;
    const all = Array.isArray(store?.learnings) ? store.learnings : [];
    const visible = all.filter((l) => l.status !== 'applied');
    if (!visible.length) {
      harnessLearnings.hidden = true;
      harnessLearnings.innerHTML = '';
      updateHarnessBadge();
      return;
    }
    harnessLearnings.hidden = false;
    harnessLearnings.innerHTML = '';
    const sec = document.createElement('div');
    sec.className = 'sec';
    const pendingCount = visible.filter((l) => l.status === 'proposed').length;
    const head = document.createElement('div');
    head.className = 'sec-head';
    const title = document.createElement('h3');
    title.className = 'sec-title';
    title.textContent = pendingCount ? ('Proposed Learnings (' + pendingCount + ' pending)') : ('Learnings Decisions (' + visible.length + ')');
    head.appendChild(title);
    sec.appendChild(head);

    const list = document.createElement('div');
    list.className = 'learning-list';
    for (const l of visible) {
      const card = document.createElement('div');
      card.className = 'learning-card';
      card.dataset.learningId = l.id;
      card.dataset.status = l.status;

      const meta = document.createElement('div');
      meta.className = 'learning-meta';
      const scope = document.createElement('span');
      scope.className = 'learning-scope';
      scope.textContent = l.scope;
      const st = document.createElement('span');
      st.className = 'learning-status';
      st.textContent = l.status === 'one_off' ? 'one-off' : l.status;
      meta.append(scope, st);

      const rule = document.createElement('div');
      rule.className = 'learning-rule';
      rule.textContent = l.rule;

      const why = document.createElement('div');
      why.className = 'learning-why';
      why.textContent = 'Why: ' + l.why;

      const actions = document.createElement('div');
      actions.className = 'learning-actions';
      if (l.status === 'proposed') {
        const bPromote = document.createElement('button');
        bPromote.type = 'button'; bPromote.className = 'btn btn--sm btn--keep'; bPromote.textContent = 'Promote';
        bPromote.addEventListener('click', () => decideLearning(l.id, 'approve'));
        const bOneOff = document.createElement('button');
        bOneOff.type = 'button'; bOneOff.className = 'btn btn--sm btn--ghost'; bOneOff.textContent = 'One-off';
        bOneOff.addEventListener('click', () => decideLearning(l.id, 'one_off'));
        const bReject = document.createElement('button');
        bReject.type = 'button'; bReject.className = 'btn btn--sm btn--danger'; bReject.textContent = 'Reject';
        bReject.addEventListener('click', () => decideLearning(l.id, 'reject'));
        actions.append(bPromote, bOneOff, bReject);
      } else {
        const bUndo = document.createElement('button');
        bUndo.type = 'button'; bUndo.className = 'btn btn--sm btn--ghost'; bUndo.textContent = 'Undo';
        bUndo.addEventListener('click', () => decideLearning(l.id, 'reopen'));
        actions.appendChild(bUndo);
      }

      card.append(meta, rule, why);
      if (Array.isArray(l.evidence) && l.evidence.length) {
        const ev = document.createElement('div');
        ev.className = 'size';
        ev.textContent = 'Evidence: ' + l.evidence.join(', ');
        card.appendChild(ev);
      }
      card.appendChild(actions);
      list.appendChild(card);
    }
    sec.appendChild(list);
    harnessLearnings.appendChild(sec);
    updateHarnessBadge();
  };

  const buildBriefSection = (ctx, openDetails = new Set()) => {
    const brief = ctx?.brief || null;
    const sec = document.createElement('div');
    sec.className = 'sec';
    sec.id = 'harness-brief-section';
    const head = document.createElement('div');
    head.className = 'sec-head brief-sec-head';
    const h = document.createElement('h3');
    h.className = 'sec-title';
    h.textContent = 'Brief & Assumptions';
    head.appendChild(h);

    const guesses = (brief?.assumptions || []).filter((a) => a.isGuess);
    const pendingGuesses = guesses.filter((g) => !findAssumptionDecision(g.text)).length;
    const summaryParts = [];
    if (guesses.length) {
      summaryParts.push(pendingGuesses ? (pendingGuesses + ' [guess]') : (guesses.length + ' resolved'));
    }
    const evSum = brief?.evidenceSummary;
    if (evSum && evSum.total > 0) {
      if (evSum.restricted > 0 && evSum.unverified > 0) summaryParts.push((evSum.unverified + evSum.restricted) + ' flagged');
      else if (evSum.restricted > 0) summaryParts.push(evSum.restricted + ' restricted');
      else if (evSum.unverified > 0) summaryParts.push(evSum.unverified + ' unverified');
      else if (evSum.backed > 0) summaryParts.push(evSum.backed + ' backed');
    }
    if (summaryParts.length) {
      const sum = document.createElement('span');
      sum.className = 'brief-summary';
      sum.id = 'harness-brief-summary';
      sum.textContent = summaryParts.join(' · ');
      head.appendChild(sum);
    }
    sec.appendChild(head);

    if (!brief || !brief.present) {
      const empty = document.createElement('div');
      empty.className = 'empty-hint';
      empty.id = 'harness-brief-empty';
      empty.textContent = 'No PRODUCT.md found. Copy PRODUCT.example.md to surface [guess] assumptions, claim evidence, and excluded scope here.';
      sec.appendChild(empty);
      return sec;
    }

    if (!brief.hasContent) {
      const empty = document.createElement('div');
      empty.className = 'empty-hint';
      empty.id = 'harness-brief-empty';
      empty.textContent = 'PRODUCT.md has no [guess] assumptions, claim evidence, or excluded scope recorded yet.';
      sec.appendChild(empty);
      return sec;
    }

    const card = document.createElement('div');
    card.className = 'harness-card brief-card';
    card.id = 'harness-brief-card';

    if (brief.leadMessage && brief.leadMessage.text) {
      const sub = document.createElement('div');
      sub.className = 'brief-sub';
      const sh = document.createElement('div');
      sh.className = 'brief-sub-head';
      const sl = document.createElement('span');
      sl.className = 'brief-sub-label';
      sl.textContent = 'Lead message';
      sh.appendChild(sl);
      if (brief.leadMessage.confidence) {
        const pill = document.createElement('span');
        const cls = brief.leadMessage.confidence === 'approved'
          ? 'brief-pill--confirmed'
          : (brief.leadMessage.confidence === 'assumed' ? 'brief-pill--guess' : '');
        pill.className = 'brief-pill' + (cls ? ' ' + cls : '');
        pill.textContent = brief.leadMessage.confidence;
        sh.appendChild(pill);
      }
      const txt = document.createElement('div');
      txt.className = 'brief-lead-text';
      txt.textContent = brief.leadMessage.text;
      sub.append(sh, txt);
      card.appendChild(sub);
    }

    if (guesses.length) {
      const sub = document.createElement('div');
      sub.className = 'brief-sub';
      const sh = document.createElement('div');
      sh.className = 'brief-sub-head';
      const sl = document.createElement('span');
      sl.className = 'brief-sub-label';
      sl.textContent = '[guess] assumptions';
      const sp = document.createElement('span');
      sp.className = 'brief-pill ' + (pendingGuesses ? 'brief-pill--guess' : 'brief-pill--confirmed');
      sp.textContent = pendingGuesses ? (pendingGuesses + ' pending') : 'all decided';
      sh.append(sl, sp);
      sub.appendChild(sh);

      const list = document.createElement('div');
      list.className = 'brief-guess-list';
      for (const g of guesses) {
        const dec = findAssumptionDecision(g.text);
        const st = dec?.status || 'pending';
        const gCard = document.createElement('div');
        gCard.className = 'brief-guess-card';
        gCard.dataset.assumptionText = g.text;
        gCard.dataset.status = st;
        if (dec?.id) gCard.dataset.assumptionId = dec.id;

        const meta = document.createElement('div');
        meta.className = 'learning-meta';
        const tag = document.createElement('span');
        const tagCls = st === 'confirmed'
          ? 'brief-pill--confirmed'
          : (st === 'rejected' ? 'brief-pill--rejected' : (st === 'applied' ? '' : 'brief-pill--guess'));
        tag.className = 'brief-pill' + (tagCls ? ' ' + tagCls : '');
        tag.textContent = st === 'pending' ? 'guess' : st;
        const src = document.createElement('span');
        src.className = 'size';
        src.textContent = 'PRODUCT.md';
        meta.append(tag, src);

        const body = document.createElement('div');
        body.className = 'brief-guess-text';
        body.textContent = g.text;

        gCard.append(meta, body);

        if (st === 'pending') {
          const actions = document.createElement('div');
          actions.className = 'learning-actions';
          const bConfirm = document.createElement('button');
          bConfirm.type = 'button';
          bConfirm.className = 'btn btn--sm btn--keep';
          bConfirm.textContent = 'Confirm';
          bConfirm.addEventListener('click', () => decideAssumption(g.text, 'confirm', gCard));
          const bReject = document.createElement('button');
          bReject.type = 'button';
          bReject.className = 'btn btn--sm btn--danger';
          bReject.textContent = 'Reject';
          bReject.addEventListener('click', () => decideAssumption(g.text, 'reject', gCard));
          actions.append(bConfirm, bReject);
          gCard.appendChild(actions);
        } else if (st === 'confirmed' || st === 'rejected') {
          const actions = document.createElement('div');
          actions.className = 'learning-actions';
          const bUndo = document.createElement('button');
          bUndo.type = 'button';
          bUndo.className = 'btn btn--sm btn--ghost';
          bUndo.textContent = 'Undo';
          bUndo.addEventListener('click', () => decideAssumption(g.text, 'reopen', gCard));
          actions.appendChild(bUndo);
          gCard.appendChild(actions);
        }
        list.appendChild(gCard);
      }
      sub.appendChild(list);
      card.appendChild(sub);
    }

    const confirmedAssumptions = (brief.assumptions || []).filter((a) => !a.isGuess);
    if (confirmedAssumptions.length) {
      const sub = document.createElement('div');
      sub.className = 'brief-sub';
      const det = document.createElement('details');
      det.className = 'brief-details';
      det.dataset.briefDetails = 'confirmed-assumptions';
      if (openDetails.has('confirmed-assumptions')) det.open = true;
      const sum = document.createElement('summary');
      sum.textContent = 'Confirmed assumptions (' + confirmedAssumptions.length + ')';
      const ul = document.createElement('ul');
      ul.className = 'brief-excluded-list brief-details__body';
      for (const item of confirmedAssumptions) {
        const li = document.createElement('li');
        li.className = 'brief-excluded-item';
        li.textContent = item.text;
        ul.appendChild(li);
      }
      det.append(sum, ul);
      sub.appendChild(det);
      card.appendChild(sub);
    }

    if (Array.isArray(brief.deferred) && brief.deferred.length) {
      const sub = document.createElement('div');
      sub.className = 'brief-sub';
      const sh = document.createElement('div');
      sh.className = 'brief-sub-head';
      const sl = document.createElement('span');
      sl.className = 'brief-sub-label';
      sl.textContent = 'Deferred or excluded';
      const sp = document.createElement('span');
      sp.className = 'brief-pill brief-pill--excluded';
      sp.textContent = brief.deferred.length + ' out of scope';
      sh.append(sl, sp);
      sub.appendChild(sh);

      const ul = document.createElement('ul');
      ul.className = 'brief-excluded-list';
      const inlineDeferred = brief.deferred.length > 4 ? brief.deferred.slice(0, 3) : brief.deferred;
      for (const item of inlineDeferred) {
        const li = document.createElement('li');
        li.className = 'brief-excluded-item';
        li.textContent = item;
        ul.appendChild(li);
      }
      sub.appendChild(ul);
      if (brief.deferred.length > 4) {
        const det = document.createElement('details');
        det.className = 'brief-details';
        det.dataset.briefDetails = 'deferred-more';
        if (openDetails.has('deferred-more')) det.open = true;
        const sum = document.createElement('summary');
        sum.textContent = 'Show ' + (brief.deferred.length - 3) + ' more excluded';
        const moreUl = document.createElement('ul');
        moreUl.className = 'brief-excluded-list brief-details__body';
        for (const item of brief.deferred.slice(3)) {
          const li = document.createElement('li');
          li.className = 'brief-excluded-item';
          li.textContent = item;
          moreUl.appendChild(li);
        }
        det.append(sum, moreUl);
        sub.appendChild(det);
      }
      card.appendChild(sub);
    }

    const evidenceItems = Array.isArray(brief.evidence) ? brief.evidence : [];
    const openQuestions = Array.isArray(brief.openQuestions) ? brief.openQuestions : [];
    const placeholders = Array.isArray(brief.placeholders) ? brief.placeholders : [];
    if (evidenceItems.length || openQuestions.length || placeholders.length) {
      const sub = document.createElement('div');
      sub.className = 'brief-sub';
      const sh = document.createElement('div');
      sh.className = 'brief-sub-head';
      const sl = document.createElement('span');
      sl.className = 'brief-sub-label';
      sl.textContent = 'Evidence & confidence';
      sh.appendChild(sl);
      sub.appendChild(sh);

      const pills = document.createElement('div');
      pills.className = 'brief-confidence-counts';
      const addPill = (txt, cls) => {
        const p = document.createElement('span');
        p.className = 'brief-pill ' + cls;
        p.textContent = txt;
        pills.appendChild(p);
      };
      if (evSum?.backed) addPill(evSum.backed + ' backed', 'brief-pill--backed');
      if (evSum?.unverified) addPill(evSum.unverified + ' unverified', 'brief-pill--unverified');
      if (evSum?.restricted) addPill(evSum.restricted + ' restricted', 'brief-pill--restricted');
      if (openQuestions.length) addPill(openQuestions.length + ' open', 'brief-pill--guess');
      if (placeholders.length) addPill(placeholders.length + ' placeholder' + (placeholders.length === 1 ? '' : 's'), 'brief-pill--unverified');
      sub.appendChild(pills);

      if (evidenceItems.length) {
        const order = { restricted: 0, unverified: 1, backed: 2 };
        const sorted = evidenceItems.slice().sort((a, b) => (order[a.confidence] ?? 3) - (order[b.confidence] ?? 3));
        const makeEvidenceRow = (ev) => {
          const row = document.createElement('div');
          row.className = 'brief-evidence-row';
          row.dataset.confidence = ev.confidence || 'unverified';
          const rh = document.createElement('div');
          rh.className = 'brief-evidence-head';
          const claim = document.createElement('span');
          claim.className = 'brief-evidence-claim';
          claim.textContent = ev.claim;
          const badge = document.createElement('span');
          const bCls = ev.confidence === 'backed'
            ? 'brief-pill--backed'
            : (ev.confidence === 'restricted' ? 'brief-pill--restricted' : 'brief-pill--unverified');
          badge.className = 'brief-pill ' + bCls;
          badge.textContent = ev.confidence || 'unverified';
          rh.append(claim, badge);
          row.appendChild(rh);
          const metaParts = [ev.source, ev.status].filter(Boolean);
          if (metaParts.length) {
            const meta = document.createElement('div');
            meta.className = 'brief-evidence-meta';
            meta.textContent = metaParts.join(' · ');
            row.appendChild(meta);
          }
          return row;
        };

        const inlineEv = sorted.length > 3 ? sorted.slice(0, 3) : sorted;
        const evList = document.createElement('div');
        evList.className = 'brief-evidence-list';
        for (const ev of inlineEv) evList.appendChild(makeEvidenceRow(ev));
        sub.appendChild(evList);
        if (sorted.length > 3) {
          const det = document.createElement('details');
          det.className = 'brief-details';
          det.dataset.briefDetails = 'evidence-more';
          if (openDetails.has('evidence-more')) det.open = true;
          const sum = document.createElement('summary');
          sum.textContent = 'Show ' + (sorted.length - 3) + ' more evidence item' + (sorted.length - 3 === 1 ? '' : 's');
          const more = document.createElement('div');
          more.className = 'brief-evidence-list brief-details__body';
          for (const ev of sorted.slice(3)) more.appendChild(makeEvidenceRow(ev));
          det.append(sum, more);
          sub.appendChild(det);
        }
      }

      if (openQuestions.length || placeholders.length) {
        const det = document.createElement('details');
        det.className = 'brief-details';
        det.dataset.briefDetails = 'open-questions';
        if (openDetails.has('open-questions')) det.open = true;
        const total = openQuestions.length + placeholders.length;
        const sum = document.createElement('summary');
        sum.textContent = 'Open questions & placeholders (' + total + ')';
        const ul = document.createElement('ul');
        ul.className = 'brief-excluded-list brief-details__body';
        for (const q of openQuestions) {
          const li = document.createElement('li');
          li.className = 'brief-excluded-item';
          li.textContent = q.topic + ': ' + q.detail + ' [' + q.status + ']';
          ul.appendChild(li);
        }
        for (const ph of placeholders) {
          const li = document.createElement('li');
          li.className = 'brief-excluded-item';
          li.textContent = ph;
          ul.appendChild(li);
        }
        det.append(sum, ul);
        sub.appendChild(det);
      }

      card.appendChild(sub);
    }

    sec.appendChild(card);
    return sec;
  };

  const renderHarnessContext = (ctx) => {
    if (!harnessContent) return;
    const openDetails = new Set(
      Array.from(harnessContent.querySelectorAll('details[data-brief-details][open]')).map((d) => d.dataset.briefDetails),
    );
    harnessContent.innerHTML = '';
    const stack = document.createElement('div');
    stack.className = 'harness-stack';
    updateHarnessBadge();

    if (!ctx || !ctx.present) {
      const empty = document.createElement('div');
      empty.className = 'empty-hint';
      empty.textContent = 'No ## Art Direction Record found in AGENTS.md yet. Save one before visual rollout so intent, decisions, and settled rules appear here.';
      stack.appendChild(empty);
      stack.appendChild(buildBriefSection(ctx, openDetails));
      harnessContent.appendChild(stack);
      return;
    }

    const rec = ctx.record || {};
    if (ctx.isLaneStub) {
      const stub = document.createElement('div');
      stub.className = 'harness-card harness-card--warn';
      const st = document.createElement('div');
      st.className = 'harness-v';
      st.textContent = 'Art Direction Record still holds lane defaults. Replace it with this site\'s own decisions.';
      stub.appendChild(st);
      stack.appendChild(stub);
    }

    const kvFields = [
      ['Aesthetic Lane', rec.lane],
      ['Governing Idea', rec.governingIdea],
      ['Narrative Metaphor', rec.metaphor],
      ['Motion Tier', rec.motionTier],
      ['Typography', rec.typography?.raw],
      ['Layout Grid', rec.layoutGrid],
      ['Header', rec.header],
    ].filter(([, v]) => Boolean(v));
    if (kvFields.length) {
      const card = document.createElement('div');
      card.className = 'harness-card';
      for (const [k, v] of kvFields) {
        const row = document.createElement('div');
        row.className = 'harness-kv';
        const ke = document.createElement('span'); ke.className = 'harness-k'; ke.textContent = k;
        const ve = document.createElement('span'); ve.className = 'harness-v'; ve.textContent = v;
        row.append(ke, ve);
        card.appendChild(row);
      }
      stack.appendChild(card);
    }

    stack.appendChild(buildBriefSection(ctx, openDetails));

    if (Array.isArray(rec.decisions) && rec.decisions.length) {
      const sec = document.createElement('div');
      sec.className = 'sec';
      const h = document.createElement('h3'); h.className = 'sec-title'; h.textContent = 'Decisions (Easy vs. Ours)';
      sec.appendChild(h);
      for (const d of rec.decisions) {
        const box = document.createElement('div');
        box.className = 'harness-decision';
        if (d.easy && d.ours) {
          if (d.category) {
            const cat = document.createElement('span'); cat.className = 'harness-k'; cat.textContent = d.category;
            box.appendChild(cat);
          }
          const eLine = document.createElement('div'); eLine.className = 'harness-decision__easy'; eLine.textContent = 'Easy: ' + d.easy;
          const oLine = document.createElement('div'); oLine.className = 'harness-decision__ours'; oLine.textContent = 'Ours: ' + d.ours;
          box.append(eLine, oLine);
        } else {
          box.textContent = d.raw;
        }
        sec.appendChild(box);
      }
      stack.appendChild(sec);
    }

    if (Array.isArray(rec.antiPatterns) && rec.antiPatterns.length) {
      const sec = document.createElement('div');
      sec.className = 'sec';
      const h = document.createElement('h3'); h.className = 'sec-title'; h.textContent = 'Site Anti-Patterns';
      const ul = document.createElement('ul'); ul.className = 'harness-ban-list';
      for (const ban of rec.antiPatterns) {
        const li = document.createElement('li'); li.className = 'harness-ban';
        const row = document.createElement('div'); row.className = 'harness-rule-head';
        const txt = document.createElement('span'); txt.textContent = ban;
        const queued = (lastStore?.retirements || []).some((r) => r.status === 'open' && r.target === 'antipattern' && r.match.toLowerCase() === ban.toLowerCase());
        const rBtn = document.createElement('button');
        rBtn.type = 'button'; rBtn.className = 'harness-retire-btn';
        rBtn.dataset.queued = String(queued);
        rBtn.textContent = queued ? 'Undo retire' : 'Retire';
        rBtn.title = queued ? 'Cancel queued retirement' : 'Queue loosening or retiring this anti-pattern on Send';
        rBtn.addEventListener('click', () => toggleRuleRetirement('antipattern', ban));
        row.append(txt, rBtn);
        li.appendChild(row);
        ul.appendChild(li);
      }
      sec.append(h, ul);
      stack.appendChild(sec);
    }

    if (Array.isArray(rec.settled) && rec.settled.length) {
      const sec = document.createElement('div');
      sec.className = 'sec';
      const h = document.createElement('h3'); h.className = 'sec-title'; h.textContent = 'Settled Treatments (' + rec.settled.length + ')';
      sec.appendChild(h);
      for (const s of rec.settled) {
        const box = document.createElement('div');
        box.className = 'harness-settled';
        const headRow = document.createElement('div');
        headRow.className = 'harness-rule-head';
        const title = document.createElement('strong');
        title.textContent = s.title || s.text;
        const matchKey = s.exemplarPath || s.text;
        const queued = (lastStore?.retirements || []).some((r) => r.status === 'open' && r.target === 'settled' && r.match.toLowerCase() === matchKey.toLowerCase());
        const rBtn = document.createElement('button');
        rBtn.type = 'button'; rBtn.className = 'harness-retire-btn';
        rBtn.dataset.queued = String(queued);
        rBtn.textContent = queued ? 'Undo retire' : 'Loosen';
        rBtn.title = queued ? 'Cancel queued loosening' : 'Queue loosening or retiring this settled treatment on Send';
        rBtn.addEventListener('click', () => toggleRuleRetirement('settled', matchKey));
        headRow.append(title, rBtn);
        box.appendChild(headRow);
        if (s.why) {
          const why = document.createElement('div');
          why.className = 'harness-settled__why';
          why.textContent = 'Why: ' + s.why;
          box.appendChild(why);
        } else if (s.title && s.text) {
          const note = document.createElement('div');
          note.className = 'harness-settled__why';
          note.textContent = s.text;
          box.appendChild(note);
        }
        if (s.source) {
          const src = document.createElement('div');
          src.className = 'size';
          src.textContent = s.source;
          box.appendChild(src);
        }
        const imgs = [
          ...(s.doImages || []).slice(0, 2).map((p) => ({ rel: p, kind: 'Do' })),
          ...(s.avoidImages || []).slice(0, 1).map((p) => ({ rel: p, kind: 'Avoid' })),
        ];
        if (imgs.length) {
          const grid = document.createElement('div');
          grid.className = 'harness-thumbs';
          for (const im of imgs) {
            const url = '/__review/context-asset/' + im.rel.split('/').map(encodeURIComponent).join('/');
            const a = document.createElement('a');
            a.className = im.kind === 'Avoid' ? 'harness-thumb harness-thumb--avoid' : 'harness-thumb';
            a.href = url;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            const img = document.createElement('img');
            img.src = url;
            img.alt = im.kind + ': ' + (s.title || im.rel);
            img.loading = 'lazy';
            const cap = document.createElement('span');
            cap.textContent = im.kind;
            a.append(img, cap);
            grid.appendChild(a);
          }
          box.appendChild(grid);
        }
        if (s.avoidNote) {
          const av = document.createElement('div');
          av.className = 'size';
          av.style.color = '#fca5a5';
          av.textContent = 'Avoid: ' + s.avoidNote;
          box.appendChild(av);
        }
        sec.appendChild(box);
      }
      stack.appendChild(sec);
    }

    if (Array.isArray(ctx.references) && ctx.references.length) {
      const sec = document.createElement('div');
      sec.className = 'sec';
      const h = document.createElement('h3'); h.className = 'sec-title'; h.textContent = 'Selected References (' + ctx.references.length + ')';
      sec.appendChild(h);
      for (const ref of ctx.references) {
        const card = document.createElement('div');
        card.className = 'harness-card';
        const t = document.createElement('strong'); t.textContent = ref.label;
        card.appendChild(t);
        if (ref.note) {
          const n = document.createElement('div'); n.className = 'harness-v'; n.textContent = ref.note;
          card.appendChild(n);
        }
        if (ref.images?.length) {
          const grid = document.createElement('div');
          grid.className = 'harness-thumbs';
          for (const rel of ref.images.slice(0, 2)) {
            const url = '/__review/context-asset/' + rel.split('/').map(encodeURIComponent).join('/');
            const a = document.createElement('a');
            a.className = 'harness-thumb';
            a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
            const img = document.createElement('img');
            img.src = url; img.alt = ref.label; img.loading = 'lazy';
            a.appendChild(img);
            grid.appendChild(a);
          }
          card.appendChild(grid);
        }
        sec.appendChild(card);
      }
      stack.appendChild(sec);
    }

    harnessContent.appendChild(stack);
  };

  const loadReviewContext = async () => {
    try {
      const res = await fetch('/__review/context', { cache: 'no-store' });
      if (!res.ok) return;
      reviewContext = await res.json();
      renderHarnessContext(reviewContext);
      renderInsertTypes(reviewContext.sectionSuggestions);
      renderInsertGrounds(reviewContext.grounds);
      populateFontOptions(reviewContext.fontOptions);
      syncCmsToggles();
      if (typeof syncMotionScrubberVisibility === 'function') syncMotionScrubberVisibility();
    } catch {}
  };
  if (harnessRefresh) harnessRefresh.addEventListener('click', () => loadReviewContext());
  loadReviewContext();
  const renderInsertAnchorSelect = () => {
    if (!insertAnchorSelect) return;
    insertAnchorSelect.innerHTML = '';
    if (!orderCurrent.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No sections detected';
      insertAnchorSelect.appendChild(opt);
      insertAnchorSelect.disabled = true;
      return;
    }
    insertAnchorSelect.disabled = false;
    orderCurrent.forEach((sec, idx) => {
      const opt = document.createElement('option');
      opt.value = sec.selector;
      opt.textContent = (idx + 1) + '. ' + sec.label;
      insertAnchorSelect.appendChild(opt);
    });
    const matched = insertAnchor && orderCurrent.find((s) => s.selector === insertAnchor.selector);
    const chosen = matched || orderCurrent[0];
    insertAnchor = chosen;
    insertAnchorSelect.value = chosen.selector;
    syncInsertPos();
  };
  if (insertAnchorSelect) {
    insertAnchorSelect.addEventListener('change', () => {
      const next = orderCurrent.find((s) => s.selector === insertAnchorSelect.value);
      if (!next) return;
      insertAnchor = next;
      syncInsertPos();
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'highlight-section', selector: next.selector });
      window.setTimeout(() => {
        if (!insertComposer.hidden) postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'clear-highlight' });
      }, 900);
    });
  }
  const openInsertComposer = (anchor, position = 'after') => {
    if (!anchor) return;
    insertAnchor = anchor;
    insertPosition = position === 'before' ? 'before' : 'after';
    renderInsertAnchorSelect();
    syncInsertPos();
    insertComposer.hidden = false;
    insertComposer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  addSectionBtn.addEventListener('click', () => {
    const currentValid = insertAnchor && orderCurrent.find((s) => s.selector === insertAnchor.selector);
    const fallback = currentValid || orderCurrent[0] || null;
    if (fallback) openInsertComposer(fallback, insertPosition || 'after');
  });
  insertClose.addEventListener('click', () => { insertComposer.hidden = true; });
  insertPosBefore.addEventListener('click', () => { insertPosition = 'before'; syncInsertPos(); });
  insertPosAfter.addEventListener('click', () => { insertPosition = 'after'; syncInsertPos(); });
  insertN2.addEventListener('click', () => { insertCount = 2; syncInsertCount(); });
  insertN3.addEventListener('click', () => { insertCount = 3; syncInsertCount(); });
  const submitInsertRequest = async (sendNow) => {
    if (!insertAnchor) return;
    const activeBtn = sendNow ? insertSubmit : insertQueue;
    if (insertSubmit) insertSubmit.disabled = true;
    if (insertQueue) insertQueue.disabled = true;
    if (activeBtn) activeBtn.textContent = sendNow ? 'Sending…' : 'Queuing…';
    try {
      const dir = insertNote.value.trim();
      const targetGround = insertGround || undefined;
      const promoteToBlock = isEmdashProfile() && Boolean(insertPromoteBlock?.checked);
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'insert',
          sendNow: Boolean(sendNow),
          page: lastPath || '/',
          selector: insertAnchor.selector,
          label: 'New ' + insertType + ' section',
          sectionSelector: insertAnchor.selector,
          sectionLabel: insertAnchor.label,
          ...(stressPreset !== 'real' ? { stressPreset } : {}),
          variantCount: insertCount,
          ...(targetGround ? { targetGround } : {}),
          ...(promoteToBlock ? { promoteToBlock: true } : {}),
          insertSpec: {
            position: insertPosition,
            anchorSelector: insertAnchor.selector,
            anchorLabel: insertAnchor.label,
            sectionType: insertType,
            ...(targetGround ? { targetGround } : {}),
          },
          text: dir || ('Add ' + insertType + ' section ' + insertPosition + ' ' + insertAnchor.label + (targetGround ? ' on ' + targetGround + ' ground' : '')),
        }),
      });
      if (res.ok) {
        insertNote.value = '';
        insertGround = '';
        renderInsertGrounds(reviewContext?.grounds || []);
        if (insertPromoteBlock) insertPromoteBlock.checked = false;
        insertComposer.hidden = true;
        await loadNotes();
      }
    } finally {
      if (insertSubmit) { insertSubmit.disabled = false; insertSubmit.textContent = 'Generate now'; }
      if (insertQueue) { insertQueue.disabled = false; insertQueue.textContent = 'Queue with review'; }
    }
  };
  if (insertSubmit) insertSubmit.addEventListener('click', () => submitInsertRequest(true));
  if (insertQueue) insertQueue.addEventListener('click', () => submitInsertRequest(false));

  const makeInsertSlot = (anchor, pos, title) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'insert-slot'; b.textContent = '+';
    b.title = title; b.setAttribute('aria-label', title);
    b.addEventListener('click', () => openInsertComposer(anchor, pos));
    li.appendChild(b);
    return li;
  };
  const broadcastOrder = () => {
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
    const selectors = orderCurrent.map((s) => s.selector);
    for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-order', order: selectors });
    renderSendManifest();
  };

  // Feature #2 (Settle & Carry Across) + Feature #3 (Round Time Machine & Section Revert)
  const normalizeRoutePath = (raw) => {
    const clean = String(raw ?? '/').split('?')[0].split('#')[0].trim() || '/';
    if (clean === '*') return '*';
    const withSlash = clean.startsWith('/') ? clean : ('/' + clean);
    return /^\/(?:index\.html?)?$/i.test(withSlash) ? '/' : withSlash;
  };

  const activeSettledSection = () => {
    if (!Array.isArray(settledSections) || !settledSections.length) return null;
    return settledSections.find((s) => s.id === activeSettledId) || settledSections[settledSections.length - 1];
  };

  const captureFrameSnapshot = (targetFrame) => {
    const f = targetFrame || (roundCompareMode && roundFrameAfter ? roundFrameAfter : activeFrame());
    const route = lastPath || '/';
    const fallbackSections = orderCurrent.length ? orderCurrent.slice() : orderBaseline.slice();
    if (!f || !f.contentDocument || !f.contentWindow) {
      return { route, sections: fallbackSections };
    }
    try {
      const doc = f.contentDocument;
      const win = f.contentWindow;
      const href = String(win.location?.href || '');
      if (!href || href === 'about:blank' || !doc.body || !doc.body.children.length) {
        return { route, sections: fallbackSections };
      }
      const vw = Math.round(win.innerWidth || curWidth || 1440);
      const vh = Math.round(win.innerHeight || 900);
      const rewriteCssUrls = (cssText, sheetHref) => {
        if (!sheetHref || !cssText) return cssText;
        return cssText.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (match, quote, rawUrl) => {
          const u = String(rawUrl || '').trim();
          if (!u || /^(?:data:|blob:|https?:|#|\/)/i.test(u)) return match;
          try {
            const resolved = new URL(u, sheetHref);
            if (resolved.origin === window.location.origin) {
              return 'url("' + resolved.pathname + resolved.search + resolved.hash + '")';
            }
          } catch {}
          return match;
        });
      };
      const hoistedImports = [];
      const inlinedRules = [];
      const inlinedHrefs = new Set();
      const inlinedStyleNodes = new Set();
      const seenSheets = new WeakSet();
      const collectSheetCss = (sheet, fallbackHref, depth = 0) => {
        if (!sheet || sheet.disabled || depth > 6 || seenSheets.has(sheet)) return false;
        seenSheets.add(sheet);
        let rules;
        try { rules = sheet.cssRules; } catch { return false; }
        if (!rules) return false;
        const baseHref = sheet.href || fallbackHref;
        const parts = [];
        for (const rule of Array.from(rules)) {
          if (rule.type === 3 && rule.styleSheet) {
            const mediaText = rule.media && rule.media.mediaText ? rule.media.mediaText.trim() : '';
            const beforeLen = inlinedRules.length;
            const nestedOk = collectSheetCss(rule.styleSheet, baseHref, depth + 1);
            if (nestedOk) {
              if (mediaText && inlinedRules.length > beforeLen) {
                const nested = inlinedRules.splice(beforeLen).join('\n');
                inlinedRules.push('@media ' + mediaText + ' {\n' + nested + '\n}');
              }
              continue;
            }
            hoistedImports.push(rewriteCssUrls(rule.cssText, baseHref));
            continue;
          }
          if (rule.type === 3) {
            hoistedImports.push(rewriteCssUrls(rule.cssText, baseHref));
            continue;
          }
          parts.push(rule.cssText);
        }
        if (parts.length) {
          inlinedRules.push(rewriteCssUrls(parts.join('\n'), baseHref));
        }
        return true;
      };
      for (const sheet of Array.from(doc.styleSheets || [])) {
        if (sheet.disabled) continue;
        const owner = sheet.ownerNode;
        if (owner && owner.closest && (owner.closest('baseline-review-overlay') || owner.closest('svg'))) continue;
        if (owner && owner.id === '__br-focus-preview') continue;
        const ok = collectSheetCss(sheet, win.location.href, 0);
        if (ok) {
          if (sheet.href) inlinedHrefs.add(sheet.href);
          if (owner && owner.tagName === 'STYLE') inlinedStyleNodes.add(owner);
        }
      }

      const clone = doc.documentElement.cloneNode(true);
      for (const node of Array.from(clone.querySelectorAll('script, iframe, object, embed, baseline-review-overlay, [data-baseline-review], #__br-focus-preview'))) {
        node.remove();
      }
      if (inlinedHrefs.size) {
        for (const link of Array.from(clone.querySelectorAll('link[rel~="stylesheet"]'))) {
          const href = link.getAttribute('href');
          if (!href) continue;
          try {
            const abs = new URL(href, win.location.href).href;
            if (inlinedHrefs.has(abs)) link.remove();
          } catch {}
        }
      }
      for (const el of Array.from(clone.querySelectorAll('*'))) {
        for (const attr of Array.from(el.attributes || [])) {
          if (/^on/i.test(attr.name)) el.removeAttribute(attr.name);
        }
      }
      let head = clone.querySelector('head');
      if (!head) {
        head = doc.createElement('head');
        clone.insertBefore(head, clone.firstChild);
      }
      if (inlinedStyleNodes.size) {
        for (const st of Array.from(head.querySelectorAll('style'))) {
          if (!st.closest('svg')) st.remove();
        }
      }
      if (!head.querySelector('base')) {
        const baseEl = doc.createElement('base');
        baseEl.setAttribute('href', route);
        head.insertBefore(baseEl, head.firstChild);
      }
      const combinedCss = [...hoistedImports, ...inlinedRules].filter(Boolean).join('\n');
      if (combinedCss) {
        const styleEl = doc.createElement('style');
        styleEl.setAttribute('data-br-round-css', '1');
        styleEl.textContent = combinedCss;
        head.appendChild(styleEl);
      }
      let sections = fallbackSections;
      if (!sections.length) {
        const secEls = Array.from(doc.querySelectorAll('main > section, section')).filter((s) => !s.closest('baseline-review-overlay'));
        sections = secEls.slice(0, 40).map((s, i) => {
          const h = s.querySelector('h1, h2, h3');
          const lbl = (s.getAttribute('aria-label') || h?.textContent || (s.id ? '#' + s.id : '') || ('Section ' + (i + 1))).replace(/\s+/g, ' ').trim().slice(0, 80);
          const sel = s.id ? ('#' + s.id) : ('section:nth-of-type(' + (i + 1) + ')');
          return { selector: sel, label: lbl };
        });
      }
      const html = '<!doctype html>\n' + clone.outerHTML;
      return {
        route,
        viewport: { width: vw, height: vh },
        sections,
        ...(html.length <= 1_400_000 ? { snapshotHtml: html } : {}),
      };
    } catch {
      return { route, sections: fallbackSections };
    }
  };

  const latestRoundForRoute = (routePath = lastPath || '/') => {
    const list = Array.isArray(storedRounds) ? storedRounds : [];
    const target = normalizeRoutePath(routePath);
    for (let i = list.length - 1; i >= 0; i--) {
      if (normalizeRoutePath(list[i].route) === target) return list[i];
    }
    return list.length ? list[list.length - 1] : null;
  };

  const resolvedNotesSinceRound = (round, store = lastStore) => {
    if (!round) return [];
    const all = Array.isArray(store?.comments) ? store.comments : [];
    const roundMs = round.createdAt ? Date.parse(round.createdAt) : 0;
    const roundRoute = normalizeRoutePath(round.route || '/');
    const sentSet = new Set(Array.isArray(round.sentNoteIds) ? round.sentNoteIds : []);
    return all.filter((c) => {
      if (c.status !== 'resolved' && c.status !== 'dismissed') return false;
      if (c.variantDecision?.action === 'discard') return false;
      const isShared = c.page === '*' || c.scope === 'shared' || c.kind === 'site';
      if (!isShared && normalizeRoutePath(c.page || '/') !== roundRoute) return false;
      if (sentSet.has(c.id)) return true;
      const updMs = Date.parse(c.updatedAt || c.createdAt || '') || 0;
      return roundMs > 0 && updMs >= roundMs;
    });
  };

  const queueCarryTreatment = async ({ fromSettled, targetRoute, targetSelector, targetLabel, btnEl = null }) => {
    if (!fromSettled) return;
    const prevText = btnEl ? btnEl.textContent : '';
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Queuing…'; }
    try {
      const tRoute = targetRoute || lastPath || '/';
      const tSel = targetSelector || 'main';
      const tLabel = targetLabel || tSel;
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'carry',
          page: tRoute,
          selector: tSel,
          label: tLabel,
          ...(tSel !== 'main' ? { sectionSelector: tSel, sectionLabel: tLabel } : {}),
          ...(stressPreset !== 'real' ? { stressPreset } : {}),
          carrySpec: {
            fromSettledId: fromSettled.id,
            fromRoute: fromSettled.route || '/',
            fromSelector: fromSettled.selector,
            fromLabel: fromSettled.label,
            ...(fromSettled.capture ? { fromCapture: fromSettled.capture } : {}),
            ...(fromSettled.dna ? { dna: fromSettled.dna } : {}),
            targetRoute: tRoute,
            targetSelector: tSel,
            targetLabel: tLabel,
            divergeLayout: true,
          },
          text: 'Carry treatment from ' + fromSettled.label + ' (' + (fromSettled.route || '/') + ') to ' + tLabel + ': match surface, type, border/radius, and rhythm physics while diverging layout geometry.',
        }),
      });
      if (res.ok) {
        if (btnEl) btnEl.textContent = 'Queued ✓';
        await loadNotes();
        if (btnEl) setTimeout(() => { btnEl.textContent = prevText; btnEl.disabled = false; }, 1400);
      } else if (btnEl) {
        btnEl.textContent = 'Failed';
        setTimeout(() => { btnEl.textContent = prevText; btnEl.disabled = false; }, 1400);
      }
    } catch {
      if (btnEl) {
        btnEl.textContent = 'Failed';
        setTimeout(() => { btnEl.textContent = prevText; btnEl.disabled = false; }, 1400);
      }
    }
  };

  const queueRevertSection = async ({ round, sectionSelector, sectionLabel, resolvedNoteIds = [], btnEl = null }) => {
    if (!round || !sectionSelector) return;
    const prevText = btnEl ? btnEl.textContent : '';
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Queuing…'; }
    try {
      const labelTxt = sectionLabel || sectionSelector;
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'revert',
          page: round.route || lastPath || '/',
          selector: sectionSelector,
          label: labelTxt,
          sectionSelector,
          sectionLabel: labelTxt,
          ...(stressPreset !== 'real' ? { stressPreset } : {}),
          revertSpec: {
            roundId: round.id,
            roundNumber: round.number,
            roundLabel: round.label,
            ...(round.createdAt ? { roundCreatedAt: round.createdAt } : {}),
            ...(round.snapshotFile ? { snapshotFile: round.snapshotFile } : {}),
            sectionSelector,
            sectionLabel: labelTxt,
            ...(resolvedNoteIds.length ? { resolvedNoteIds } : {}),
          },
          text: 'Revert section ' + labelTxt + ' back to ' + round.label + ' without rolling back other sections.',
        }),
      });
      if (res.ok) {
        if (btnEl) btnEl.textContent = 'Revert queued ✓';
        await loadNotes();
        if (btnEl) setTimeout(() => { btnEl.textContent = prevText; btnEl.disabled = false; }, 1400);
      } else if (btnEl) {
        btnEl.textContent = 'Failed';
        setTimeout(() => { btnEl.textContent = prevText; btnEl.disabled = false; }, 1400);
      }
    } catch {
      if (btnEl) {
        btnEl.textContent = 'Failed';
        setTimeout(() => { btnEl.textContent = prevText; btnEl.disabled = false; }, 1400);
      }
    }
  };

  const unpinSettledSection = async (id) => {
    try {
      const res = await fetch('/__review/settled/' + encodeURIComponent(id), {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const data = await res.json();
        if (activeSettledId === id) activeSettledId = null;
        if (data.store) renderNotes(data.store);
      }
    } catch {}
  };

  const renderSettledDna = () => {
    if (!settledDnaSection || !settledDnaList) return;
    const list = Array.isArray(settledSections) ? settledSections : [];
    if (!list.length) {
      settledDnaSection.hidden = true;
      settledDnaList.innerHTML = '';
      return;
    }
    const active = activeSettledSection();
    if (active) activeSettledId = active.id;
    settledDnaSection.hidden = false;
    if (settledDnaTitle) settledDnaTitle.textContent = 'Settled DNA (' + list.length + ')';
    settledDnaList.innerHTML = '';
    for (const s of list.slice().reverse()) {
      const card = document.createElement('div');
      card.className = 'dna-card';
      card.dataset.settledId = s.id;
      card.dataset.active = String(active?.id === s.id);
      card.addEventListener('click', () => {
        activeSettledId = s.id;
        renderSettledDna();
        renderOrderList();
        if (viewMode === 'site') updateSiteCarryButtons();
      });

      const head = document.createElement('div');
      head.className = 'dna-card__head';
      const title = document.createElement('span');
      title.className = 'dna-card__title';
      title.textContent = s.label || s.selector;
      title.title = (s.label || s.selector) + ' (' + (s.route || '/') + ')';
      const rt = document.createElement('span');
      rt.className = 'dna-card__route';
      rt.textContent = s.route || '/';
      const unpin = document.createElement('button');
      unpin.type = 'button';
      unpin.className = 'dna-card__unpin';
      unpin.textContent = '×';
      unpin.title = 'Unpin settled section';
      unpin.setAttribute('aria-label', 'Unpin settled section ' + (s.label || s.selector));
      unpin.addEventListener('click', (e) => {
        e.stopPropagation();
        unpinSettledSection(s.id);
      });
      head.append(title, rt, unpin);
      card.appendChild(head);

      const dna = s.dna || {};
      const makeSwatchBar = () => {
        if (!dna.ground?.bg) return null;
        const bar = document.createElement('div');
        bar.className = 'dna-card__swatch-bar';
        bar.style.background = dna.ground.bg;
        if (dna.ground.text) bar.style.color = dna.ground.text;
        const left = document.createElement('span');
        left.textContent = dna.ground.attr ? ('ground: ' + dna.ground.attr) : dna.ground.bg;
        const right = document.createElement('span');
        right.textContent = dna.typeScale?.displayFamily || dna.surface?.radius || '';
        bar.append(left, right);
        return bar;
      };
      if (s.capture) {
        const wrap = document.createElement('div');
        wrap.className = 'dna-card__thumb-wrap';
        wrap.dataset.loading = 'true';
        const img = document.createElement('img');
        img.className = 'dna-card__thumb';
        const capFile = s.capture.split('/').pop();
        img.src = '/__review/captures/' + encodeURIComponent(capFile) + (s.updatedAt ? ('?v=' + encodeURIComponent(s.updatedAt)) : '');
        img.alt = 'Settled preview of ' + (s.label || s.selector);
        img.loading = 'lazy';
        img.addEventListener('load', () => {
          wrap.dataset.loading = 'false';
        }, { once: true });
        img.addEventListener('error', () => {
          const fallback = makeSwatchBar();
          if (fallback) wrap.replaceWith(fallback);
          else wrap.remove();
        }, { once: true });
        wrap.appendChild(img);
        if (img.complete && img.naturalWidth > 0) wrap.dataset.loading = 'false';
        card.appendChild(wrap);
      } else if (s.captureStatus === 'pending') {
        const wrap = document.createElement('div');
        wrap.className = 'dna-card__thumb-wrap';
        wrap.dataset.loading = 'true';
        const ph = document.createElement('span');
        ph.className = 'dna-card__thumb-placeholder';
        ph.textContent = 'Capturing preview…';
        wrap.appendChild(ph);
        card.appendChild(wrap);
      } else {
        const bar = makeSwatchBar();
        if (bar) card.appendChild(bar);
      }

      const grid = document.createElement('div');
      grid.className = 'dna-grid';
      const addChip = (k, v, { full = false, swatch = '' } = {}) => {
        if (!v) return;
        const chip = document.createElement('div');
        chip.className = 'dna-chip' + (full ? ' dna-chip--full' : '');
        const ke = document.createElement('span'); ke.className = 'dna-chip__k'; ke.textContent = k;
        const ve = document.createElement('span'); ve.className = 'dna-chip__v'; ve.title = v;
        if (swatch) {
          const sw = document.createElement('span');
          sw.className = 'ground-swatch';
          sw.style.background = swatch;
          sw.setAttribute('aria-hidden', 'true');
          ve.appendChild(sw);
        }
        const txt = document.createElement('span');
        txt.style.overflow = 'hidden';
        txt.style.textOverflow = 'ellipsis';
        txt.textContent = v;
        ve.appendChild(txt);
        chip.append(ke, ve);
        grid.appendChild(chip);
      };
      const groundLabel = [dna.ground?.attr, dna.ground?.bg].filter(Boolean).join(' ') || 'default';
      const rhythmLabel = [dna.rhythm?.paddingTop ? ('pad ' + dna.rhythm.paddingTop) : '', dna.rhythm?.gap ? ('gap ' + dna.rhythm.gap) : ''].filter(Boolean).join(' · ') || 'default';
      const typeLabel = [dna.typeScale?.displaySize || '', dna.typeScale?.bodySize ? ('/' + dna.typeScale.bodySize) : '', dna.typeScale?.ratio ? ('· ' + dna.typeScale.ratio) : ''].filter(Boolean).join(' ') || 'inherited';
      const surfLabel = [dna.surface?.border && dna.surface.border !== 'none' ? dna.surface.border.split(' ').slice(0, 2).join(' ') : 'borderless', 'r ' + (dna.surface?.radius || '0px')].join(' · ');
      const mediaLabel = [dna.media?.treatment || 'Typographic', dna.layoutHint ? ('· ' + dna.layoutHint) : ''].filter(Boolean).join(' ');
      addChip('Ground', groundLabel, { swatch: dna.ground?.bg || '' });
      addChip('Rhythm', rhythmLabel);
      addChip('Type', typeLabel);
      addChip('Surface', surfLabel);
      addChip('Media & layout', mediaLabel, { full: true });
      card.appendChild(grid);
      settledDnaList.appendChild(card);
    }
  };

  let cancelRoundDrag = () => false;
  let roundScrollSyncing = false;
  const syncRoundScroll = (fromFrame, toFrame) => {
    if (roundScrollSyncing || !fromFrame?.contentWindow || !toFrame?.contentWindow) return;
    roundScrollSyncing = true;
    try {
      const y = fromFrame.contentWindow.scrollY || 0;
      try { toFrame.contentWindow.smoothScroll?.scrollTo?.(y, { immediate: true, force: true }); } catch {}
      toFrame.contentWindow.scrollTo(0, y);
    } catch {}
    window.requestAnimationFrame(() => { roundScrollSyncing = false; });
  };
  const attachRoundFrameScroll = (srcF, dstF) => {
    if (!srcF) return;
    srcF.addEventListener('load', () => {
      try {
        srcF.contentWindow.addEventListener('scroll', () => syncRoundScroll(srcF, dstF), { passive: true });
      } catch {}
    });
  };
  attachRoundFrameScroll(roundFrameAfter, roundFrameBefore);
  attachRoundFrameScroll(roundFrameBefore, roundFrameAfter);

  const selectedRoundObj = () => {
    if (!Array.isArray(storedRounds) || !storedRounds.length) return null;
    if (selectedRoundId) {
      const hit = storedRounds.find((r) => r.id === selectedRoundId);
      if (hit) return hit;
    }
    const route = lastPath || '/';
    for (let i = storedRounds.length - 1; i >= 0; i--) {
      if (storedRounds[i].route === route) return storedRounds[i];
    }
    return storedRounds[storedRounds.length - 1];
  };

  const renderRoundDiffTray = (round) => {
    if (!roundDiffNotes || !roundRevertSections) return;
    if (!round) {
      roundDiffNotes.innerHTML = '<div class="empty-hint">No saved round selected.</div>';
      roundRevertSections.innerHTML = '';
      if (roundResolvedCount) roundResolvedCount.textContent = '0';
      return;
    }
    const resolved = resolvedNotesSinceRound(round, lastStore);
    if (roundResolvedCount) roundResolvedCount.textContent = String(resolved.length);
    if (roundDiffTitle) roundDiffTitle.textContent = 'Resolved since ' + round.label + ' (' + resolved.length + ')';
    roundDiffNotes.innerHTML = '';
    if (!resolved.length) {
      roundDiffNotes.innerHTML = '<div class="empty-hint">No pinned notes resolved since ' + round.label + ' yet.</div>';
    } else {
      for (const c of resolved) {
        const item = document.createElement('div');
        item.className = 'round-diff-item';
        item.dataset.commentId = c.id || '';
        const body = document.createElement('div');
        body.className = 'round-diff-item__body';
        const sel = document.createElement('span');
        sel.className = 'round-diff-item__sel';
        sel.textContent = (c.sectionLabel || c.label || c.selector || 'element') + (c.status === 'dismissed' ? ' (dismissed)' : '');
        const txt = document.createElement('div');
        txt.className = 'round-diff-item__txt';
        txt.textContent = c.text || buildNoteDetailText(c);
        body.append(sel, txt);
        const reps = Array.isArray(c.replies) ? c.replies.filter((r) => String(r?.text || '').trim()) : [];
        if (reps.length) {
          const rep = document.createElement('div');
          rep.className = 'round-diff-item__rep';
          rep.textContent = 'Agent: ' + reps[reps.length - 1].text;
          body.appendChild(rep);
        }
        item.appendChild(body);
        const secSel = c.sectionSelector || (c.selector && !['body', ':root', 'main', 'region', 'site'].includes(c.selector) ? c.selector : '');
        if (secSel) {
          const rBtn = document.createElement('button');
          rBtn.type = 'button';
          rBtn.className = 'order-act order-act--revert';
          rBtn.textContent = 'Revert';
          rBtn.title = 'Queue revert of ' + (c.sectionLabel || c.label || secSel) + ' back to ' + round.label;
          rBtn.addEventListener('click', () => queueRevertSection({
            round,
            sectionSelector: secSel,
            sectionLabel: c.sectionLabel || c.label || secSel,
            resolvedNoteIds: [c.id],
            btnEl: rBtn,
          }));
          item.appendChild(rBtn);
        }
        roundDiffNotes.appendChild(item);
      }
    }

    roundRevertSections.innerHTML = '';
    const secs = Array.isArray(round.sections) && round.sections.length
      ? round.sections
      : (orderCurrent.length ? orderCurrent : orderBaseline);
    if (!secs.length) {
      roundRevertSections.innerHTML = '<span class="size">No sections recorded for this round.</span>';
      return;
    }
    for (const s of secs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'order-act order-act--revert';
      btn.dataset.roundRevertSelector = s.selector;
      btn.textContent = 'Revert ' + (s.label || s.selector);
      btn.title = 'Queue single-section revert of ' + (s.label || s.selector) + ' back to ' + round.label;
      btn.addEventListener('click', () => {
        const matchingIds = resolved
          .filter((n) => n.sectionSelector === s.selector || n.selector === s.selector)
          .map((n) => n.id);
        queueRevertSection({
          round,
          sectionSelector: s.selector,
          sectionLabel: s.label || s.selector,
          resolvedNoteIds: matchingIds,
          btnEl: btn,
        });
      });
      roundRevertSections.appendChild(btn);
    }
  };

  let roundAfterLoadSeq = 0;
  let roundAfterSyncedSeq = 0;
  let roundAfterLoadedRoute = '';
  const roundAfterPendingVariants = new Set();
  const applyRoundAfterPostVariantState = () => {
    if (!roundCompareMode || !roundFrameAfter) return;
    const srcAttr = roundFrameAfter.getAttribute('src') || '';
    if (!srcAttr || srcAttr === 'about:blank') return;
    if (orderBaseline.length && orderCurrent.length && orderCurrent.some((s, i) => orderBaseline[i]?.selector !== s.selector)) {
      postToFrame(roundFrameAfter, { type: 'baseline-review:cmd', action: 'apply-order', order: orderCurrent.map((s) => s.selector) });
    }
    for (const tc of tunerChanges || []) {
      if (tc && tc.target && tc.property && tc.after !== undefined) {
        postToFrame(roundFrameAfter, {
          type: 'baseline-review:cmd',
          action: 'apply-tuner',
          edit: {
            targetSelector: tc.target,
            property: tc.property,
            value: tc.after,
            unit: '',
            token: tc.token || '',
            cssValue: tc.token ? String(tc.after) : '',
          },
        });
      }
    }
    const curRoundRoute = selectedRoundObj()?.route || lastPath || '/';
    if (focalState && (!focalState.route || focalState.route === curRoundRoute)) {
      postToFrame(roundFrameAfter, {
        type: 'baseline-review:cmd',
        action: 'apply-focal',
        selector: focalState.selector,
        hostSelector: focalState.hostSelector || '',
        src: focalState.src || '',
        resolvedSrc: focalState.resolvedSrc || '',
        imgIndex: focalState.imgIndex,
        x: focalState.x,
        y: focalState.y,
        focus: focalState.x + '% ' + focalState.y + '%',
        hideOverlay: true,
      });
    }
    const openCopyNotes = (lastStore?.comments || []).filter((c) => c && c.status !== 'resolved' && c.status !== 'dismissed' && c.kind === 'copy' && (c.page || '/') === curRoundRoute && Array.isArray(c.copyChanges));
    for (const c of openCopyNotes) {
      for (const cc of c.copyChanges) {
        if (cc && cc.selector && typeof cc.after === 'string') {
          postToFrame(roundFrameAfter, { type: 'baseline-review:cmd', action: 'apply-copy-preview', selector: cc.selector, text: cc.after });
        }
      }
    }
  };
  const syncRoundAfterLiveState = () => {
    if (!roundCompareMode || !roundFrameAfter) return;
    const srcAttr = roundFrameAfter.getAttribute('src') || '';
    if (!srcAttr || srcAttr === 'about:blank') return;
    roundAfterSyncedSeq = roundAfterLoadSeq;
    postToFrame(roundFrameAfter, { type: 'baseline-review:shell-ready', pane: 'single', hidePins: true });
    if (stressPreset !== 'real') {
      postToFrame(roundFrameAfter, { type: 'baseline-review:cmd', action: 'set-stress', preset: stressPreset });
    }
    if (hasAnyLiveMood()) {
      postToFrame(roundFrameAfter, { type: 'baseline-review:cmd', action: 'apply-mood', mood: effectiveMoodPayload() });
    }
    roundAfterPendingVariants.clear();
    for (const [rid, vkey] of selectedByRemix.entries()) {
      if (vkey) {
        roundAfterPendingVariants.add(rid);
        postToFrame(roundFrameAfter, { type: 'baseline-review:cmd', action: 'set-variant', remixId: rid, key: vkey });
      }
    }
    applyRoundAfterPostVariantState();
  };
  if (roundFrameAfter) {
    roundFrameAfter.addEventListener('load', () => {
      if (roundCompareMode && roundAfterSyncedSeq !== roundAfterLoadSeq) {
        syncRoundAfterLiveState();
      }
    });
  }

  const loadRoundCurtainFrames = (round) => {
    if (!round || !roundFrameBefore || !roundFrameAfter) return;
    if (roundBadgeBefore) roundBadgeBefore.textContent = round.label;
    if (roundMeta) {
      const bits = [round.route || '/', round.trigger === 'keep' ? 'Keep' : 'Send', round.summary || ''].filter(Boolean);
      roundMeta.textContent = bits.join(' · ');
    }
    const targetRoute = round.route || lastPath || '/';
    if (round.snapshotFile) {
      if (roundEmptySnap) roundEmptySnap.hidden = true;
      const snapUrl = '/__review/rounds/' + encodeURIComponent(round.id) + '/page?v=' + encodeURIComponent(round.revision || round.number);
      if (roundFrameBefore.getAttribute('src') !== snapUrl) roundFrameBefore.src = snapUrl;
    } else {
      if (roundEmptySnap) roundEmptySnap.hidden = false;
      roundFrameBefore.src = 'about:blank';
    }
    const curAfterSrc = roundFrameAfter.getAttribute('src') || '';
    const needFreshAfter = !curAfterSrc || curAfterSrc === 'about:blank' || roundAfterLoadedRoute !== targetRoute;
    if (needFreshAfter) {
      const seq = ++roundAfterLoadSeq;
      roundAfterSyncedSeq = 0;
      roundAfterLoadedRoute = targetRoute;
      roundAfterPendingVariants.clear();
      const curUrl = targetRoute + (targetRoute.includes('?') ? '&' : '?') + '__br_cur=' + encodeURIComponent(String(Date.now()) + '-' + String(seq));
      roundFrameAfter.src = curUrl;
    } else if (roundAfterSyncedSeq === roundAfterLoadSeq && roundAfterLoadSeq > 0) {
      syncRoundAfterLiveState();
    }
    renderRoundDiffTray(round);
  };

  const syncRoundsUi = () => {
    const count = Array.isArray(storedRounds) ? storedRounds.length : 0;
    if (roundsBtn) roundsBtn.hidden = count === 0;
    if (roundsCount) roundsCount.textContent = String(count);
    if (resolvedCompareBtn) resolvedCompareBtn.hidden = count === 0;
    if (roundSelect && count > 0) {
      const cur = selectedRoundObj();
      if (cur) selectedRoundId = cur.id;
      roundSelect.innerHTML = '';
      for (const r of storedRounds) {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = r.label + (r.summary ? (' · ' + r.summary) : '') + (r.route && r.route !== '/' ? (' (' + r.route + ')') : '');
        opt.selected = r.id === selectedRoundId;
        roundSelect.appendChild(opt);
      }
      if (roundCompareMode && cur) {
        renderRoundDiffTray(cur);
      }
    }
    if (roundCompareMode && count === 0) {
      setRoundCompareMode(false);
    }
  };

  const setRoundCompareMode = (on, roundIdOverride = null) => {
    const enable = Boolean(on) && Array.isArray(storedRounds) && storedRounds.length > 0;
    if (!enable) {
      if (!roundCompareMode) return;
      roundCompareMode = false;
      roundAfterLoadedRoute = '';
      roundAfterSyncedSeq = 0;
      roundAfterPendingVariants.clear();
      if (roundFrameBefore) roundFrameBefore.src = 'about:blank';
      if (roundFrameAfter) roundFrameAfter.src = 'about:blank';
      if (roundStage) roundStage.hidden = true;
      setMode({ dual: dualMode, compare: compareMode, full: fullMode });
      return;
    }
    disarmTunePick();
    disarmFocalPick();
    closePops();
    teardownRemixCompareGrid();
    if (compassMode) teardownCompassGrid();
    if (typeof stopScrubberPlay === 'function') stopScrubberPlay();
    if (roundIdOverride) selectedRoundId = roundIdOverride;
    const round = selectedRoundObj();
    if (!round) return;
    selectedRoundId = round.id;
    viewMode = 'page';
    roundCompareMode = true;
    stageFit.hidden = true;
    dualStage.hidden = true;
    if (compareStage) compareStage.hidden = true;
    if (siteStage) siteStage.hidden = true;
    if (roundStage) roundStage.hidden = false;
    syncSize();
    syncRoundsUi();
    loadRoundCurtainFrames(round);
    renderStagingStrips();
  };

  if (roundsBtn) roundsBtn.addEventListener('click', () => setRoundCompareMode(!roundCompareMode));
  if (roundExitBtn) roundExitBtn.addEventListener('click', () => setRoundCompareMode(false));
  if (resolvedCompareBtn) resolvedCompareBtn.addEventListener('click', () => setRoundCompareMode(true));
  if (roundSelect) {
    roundSelect.addEventListener('change', () => {
      selectedRoundId = roundSelect.value || null;
      const round = selectedRoundObj();
      if (round) loadRoundCurtainFrames(round);
    });
  }
  if (roundDiffToggle && roundDiffTray) {
    roundDiffToggle.addEventListener('click', () => {
      const nextHidden = !roundDiffTray.hidden;
      roundDiffTray.hidden = nextHidden;
      roundDiffToggle.setAttribute('aria-expanded', String(!nextHidden));
    });
  }
  if (roundDivider && roundCurtain && roundTop) {
    let rPct = 50;
    let rDrag = null;
    let rRaf = 0;
    let rPendingPct = null;
    const setRoundSplit = (pct) => {
      const clamped = Math.max(0, Math.min(100, pct));
      rPct = clamped;
      roundTop.style.setProperty('--wipe', clamped.toFixed(2) + '%');
      roundDivider.style.left = clamped.toFixed(2) + '%';
      roundDivider.setAttribute('aria-valuenow', String(Math.round(clamped)));
    };
    const scheduleRoundSplit = (pct) => {
      rPendingPct = pct;
      if (rRaf) return;
      rRaf = window.requestAnimationFrame(() => {
        rRaf = 0;
        const next = rPendingPct;
        rPendingPct = null;
        if (next !== null) setRoundSplit(next);
      });
    };
    const endRoundDrag = (e, { restore = false } = {}) => {
      if (!rDrag) return false;
      const drag = rDrag;
      rDrag = null;
      const pending = rPendingPct;
      rPendingPct = null;
      if (rRaf) { window.cancelAnimationFrame(rRaf); rRaf = 0; }
      if (roundFrameBefore) roundFrameBefore.style.pointerEvents = drag.prevBeforePe;
      if (roundFrameAfter) roundFrameAfter.style.pointerEvents = drag.prevAfterPe;
      document.documentElement.style.userSelect = drag.prevUserSelect;
      delete roundDivider.dataset.dragging;
      if (e && typeof e.pointerId === 'number') {
        try { roundDivider.releasePointerCapture(e.pointerId); } catch {}
      } else {
        try { roundDivider.releasePointerCapture(drag.pointerId); } catch {}
      }
      if (restore) setRoundSplit(drag.startPct);
      else if (pending !== null) setRoundSplit(pending);
      return true;
    };
    cancelRoundDrag = () => endRoundDrag(null, { restore: true });
    setRoundSplit(50);
    roundDivider.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const r = roundCurtain.getBoundingClientRect();
      rDrag = {
        pointerId: e.pointerId,
        left: r.left,
        width: Math.max(1, r.width),
        startPct: rPct,
        prevUserSelect: document.documentElement.style.userSelect,
        prevBeforePe: roundFrameBefore ? roundFrameBefore.style.pointerEvents : '',
        prevAfterPe: roundFrameAfter ? roundFrameAfter.style.pointerEvents : '',
      };
      if (roundFrameBefore) roundFrameBefore.style.pointerEvents = 'none';
      if (roundFrameAfter) roundFrameAfter.style.pointerEvents = 'none';
      document.documentElement.style.userSelect = 'none';
      roundDivider.dataset.dragging = 'true';
      try { roundDivider.setPointerCapture(e.pointerId); } catch {}
    });
    roundDivider.addEventListener('pointermove', (e) => {
      if (!rDrag) return;
      scheduleRoundSplit(((e.clientX - rDrag.left) / rDrag.width) * 100);
    });
    roundDivider.addEventListener('pointerup', (e) => endRoundDrag(e));
    roundDivider.addEventListener('pointercancel', (e) => endRoundDrag(e));
    roundDivider.addEventListener('lostpointercapture', (e) => endRoundDrag(e));
    roundDivider.addEventListener('dblclick', () => setRoundSplit(50));
    roundDivider.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft') { e.preventDefault(); setRoundSplit(rPct - step); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); setRoundSplit(rPct + step); }
      else if (e.key === 'Home') { e.preventDefault(); setRoundSplit(0); }
      else if (e.key === 'End') { e.preventDefault(); setRoundSplit(100); }
      else if (e.key === 'Escape' && rDrag) { e.preventDefault(); e.stopPropagation(); endRoundDrag(null, { restore: true }); }
    });
  }

  const renderOrderList = () => {
    orderList.innerHTML = '';
    if (!orderCurrent.length) {
      orderList.innerHTML = '<li><span class="size">No sections found on this route.</span></li>';
      renderInsertAnchorSelect();
      return;
    }
    const route = lastPath || '/';
    const activeSettled = activeSettledSection();
    const latestRound = latestRoundForRoute(route);
    orderList.appendChild(makeInsertSlot(orderCurrent[0], 'before', 'Insert section before ' + orderCurrent[0].label));
    orderCurrent.forEach((item, idx) => {
      const isSettledHere = (settledSections || []).some((s) => s.route === route && s.selector === item.selector);
      const isActiveSource = Boolean(activeSettled && activeSettled.route === route && activeSettled.selector === item.selector);
      const li = document.createElement('li');
      li.className = 'order-item';
      li.dataset.selector = item.selector;
      li.dataset.settled = String(isSettledHere);
      li.addEventListener('pointerenter', () => postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'highlight-section', selector: item.selector }));
      li.addEventListener('pointerleave', () => postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'clear-highlight' }));

      const top = document.createElement('div');
      top.className = 'order-item__top';
      const lbl = document.createElement('span');
      lbl.className = 'order-item__label';
      lbl.textContent = (idx + 1) + '. ' + item.label;
      lbl.addEventListener('click', () => postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'jump-section', selector: item.selector }));
      const bw = document.createElement('div');
      bw.className = 'order-item__btns';
      const up = document.createElement('button');
      up.type = 'button'; up.className = 'vbtn'; up.textContent = '↑'; up.disabled = idx === 0;
      up.addEventListener('click', () => {
        if (idx === 0) return;
        const copy = orderCurrent.slice();
        const tmp = copy[idx - 1]; copy[idx - 1] = copy[idx]; copy[idx] = tmp;
        orderCurrent = copy; renderOrderList(); broadcastOrder();
      });
      const down = document.createElement('button');
      down.type = 'button'; down.className = 'vbtn'; down.textContent = '↓'; down.disabled = idx === orderCurrent.length - 1;
      down.addEventListener('click', () => {
        if (idx === orderCurrent.length - 1) return;
        const copy = orderCurrent.slice();
        const tmp = copy[idx + 1]; copy[idx + 1] = copy[idx]; copy[idx] = tmp;
        orderCurrent = copy; renderOrderList(); broadcastOrder();
      });
      bw.append(up, down);
      top.append(lbl, bw);

      const acts = document.createElement('div');
      acts.className = 'order-item__actions';
      const settleBtn = document.createElement('button');
      settleBtn.type = 'button';
      settleBtn.className = 'order-act order-act--settle';
      settleBtn.dataset.settleSelector = item.selector;
      settleBtn.setAttribute('aria-pressed', String(isSettledHere));
      settleBtn.textContent = isSettledHere ? 'Settled ✓' : 'Settle section';
      settleBtn.title = isSettledHere ? 'Re-capture visual DNA card for this section' : 'Capture visual DNA card and pin this settled section';
      settleBtn.addEventListener('click', () => {
        postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'capture-section-dna', selector: item.selector, label: item.label });
      });
      acts.appendChild(settleBtn);

      if (activeSettled && !isActiveSource) {
        const carryBtn = document.createElement('button');
        carryBtn.type = 'button';
        carryBtn.className = 'order-act order-act--carry';
        carryBtn.dataset.carrySelector = item.selector;
        carryBtn.textContent = 'Carry from ' + activeSettled.label;
        carryBtn.title = 'Queue agent request to match ' + activeSettled.label + ' physics while diverging layout geometry';
        carryBtn.addEventListener('click', () => queueCarryTreatment({
          fromSettled: activeSettled,
          targetRoute: route,
          targetSelector: item.selector,
          targetLabel: item.label,
          btnEl: carryBtn,
        }));
        acts.appendChild(carryBtn);
      }

      if (latestRound && latestRound.route === route) {
        const revBtn = document.createElement('button');
        revBtn.type = 'button';
        revBtn.className = 'order-act order-act--revert';
        revBtn.dataset.revertSelector = item.selector;
        revBtn.textContent = 'Revert';
        revBtn.title = 'Queue request to revert ' + item.label + ' back to ' + latestRound.label;
        revBtn.addEventListener('click', () => {
          const matchingNotes = resolvedNotesSinceRound(latestRound)
            .filter((n) => n.sectionSelector === item.selector || n.selector === item.selector)
            .map((n) => n.id);
          queueRevertSection({
            round: latestRound,
            sectionSelector: item.selector,
            sectionLabel: item.label,
            resolvedNoteIds: matchingNotes,
            btnEl: revBtn,
          });
        });
        acts.appendChild(revBtn);
      }

      li.append(top, acts);
      orderList.appendChild(li);
      orderList.appendChild(makeInsertSlot(item, 'after', 'Insert section after ' + item.label));
    });
    renderInsertAnchorSelect();
  };
  orderReset.addEventListener('click', () => {
    orderCurrent = orderBaseline.slice();
    renderOrderList();
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
    for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-order' });
    renderSendManifest();
  });
  orderSend.addEventListener('click', async () => {
    if (!orderCurrent.length) return;
    orderSend.disabled = true; orderSend.textContent = 'Sending…';
    try {
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'reorder',
          page: lastPath || '/',
          selector: 'main',
          label: 'Section Order',
          ...(stressPreset !== 'real' ? { stressPreset } : {}),
          sectionOrder: orderCurrent,
          text: 'Reorder sections: ' + orderCurrent.map((s) => s.label).join(' -> '),
        }),
      });
      if (res.ok) {
        const snap = captureFrameSnapshot();
        await fetch('/__review/send', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ note: 'Section order update sent', ...snap }),
        });
        orderSend.textContent = 'Sent!';
        loadNotes();
        setTimeout(() => { orderSend.textContent = 'Send order'; orderSend.disabled = false; }, 1400);
      } else {
        orderSend.textContent = 'Failed';
        setTimeout(() => { orderSend.textContent = 'Send order'; orderSend.disabled = false; }, 1400);
      }
    } catch {
      orderSend.textContent = 'Failed';
      setTimeout(() => { orderSend.textContent = 'Send order'; orderSend.disabled = false; }, 1400);
    }
  });

  // Remix tab: active variants + composer
  const variantBar = document.getElementById('variant-bar');
  const variantTitle = document.getElementById('variant-title');
  const variantSelect = document.getElementById('variant-select');
  const variantTools = document.getElementById('variant-tools');
  const variantBlindToggle = document.getElementById('variant-blind-toggle');
  const variantCompareBtn = document.getElementById('variant-compare-btn');
  const variantPills = document.getElementById('variant-pills');
  const variantSummary = document.getElementById('variant-summary');
  const variantWarn = document.getElementById('variant-warn');
  const variantCmsToggle = document.getElementById('variant-cms-toggle');
  const variantPromoteBlock = document.getElementById('variant-promote-block');
  const variantKeep = document.getElementById('variant-keep');
  const variantIterate = document.getElementById('variant-iterate');
  const variantDiscard = document.getElementById('variant-discard');
  const remixTabDot = document.getElementById('remix-tab-dot');
  const remixEmpty = document.getElementById('remix-empty');
  const remixComposer = document.getElementById('remix-composer');
  const remixTitle = document.getElementById('remix-title');
  const remixClose = document.getElementById('remix-close');
  const remixScopeSec = document.getElementById('remix-scope-sec');
  const remixScopeBlk = document.getElementById('remix-scope-blk');
  const remixParent = document.getElementById('remix-parent');
  const remixInner = document.getElementById('remix-inner');
  const remixChipsEl = document.getElementById('remix-chips');
  const remixNote = document.getElementById('remix-note');
  const remixN2 = document.getElementById('remix-n2');
  const remixN3 = document.getElementById('remix-n3');
  const remixQueue = document.getElementById('remix-queue');
  const remixSubmit = document.getElementById('remix-submit');
  const remixPendingEl = document.getElementById('remix-pending');
  const remixPendingText = document.getElementById('remix-pending-text');

  let allVariants = [];
  let activeRemixId = null;
  let activeVariantKey = null;
  const selectedByRemix = new Map();
  const promoteByRemix = new Map();
  const blindByRemix = new Map();
  const knownRemixIds = new Set();

  const findLinkedRequestComment = (m) => {
    if (!m) return null;
    const list = Array.isArray(cachedComments) ? cachedComments : [];
    const wantKind = m.mode === 'insert' ? 'insert' : 'remix';
    const direct = list.find((c) => c.id === m.id && Array.isArray(c.layoutGrammars) && c.layoutGrammars.length);
    if (direct) return direct;
    const mRoute = normalizeRoutePath(m.route || '/');
    const mSel = m.sectionSelector || '';
    for (let i = list.length - 1; i >= 0; i--) {
      const c = list[i];
      if (c.kind === wantKind && !c.variantDecision && Array.isArray(c.layoutGrammars) && c.layoutGrammars.length) {
        const cSel = c.sectionSelector || c.insertSpec?.anchorSelector || c.selector || '';
        if (normalizeRoutePath(c.page || '/') === mRoute && (!mSel || cSel === mSel || c.selector === mSel)) {
          return c;
        }
      }
    }
    return null;
  };
  const isBlindForRemix = (m) => {
    if (!m || !Array.isArray(m.variants) || m.variants.length < 2) return false;
    if (blindByRemix.has(m.id)) return Boolean(blindByRemix.get(m.id));
    if (m.blind === true || m.variants.length >= 3) return true;
    return Boolean(findLinkedRequestComment(m));
  };
  const grammarForVariant = (m, v) => {
    if (!v) return null;
    if (v.grammar) return { id: v.grammar, part: '', note: '' };
    const req = findLinkedRequestComment(m);
    const hit = req?.layoutGrammars?.find((g) => g.key === v.key);
    return hit || null;
  };
  if (variantPromoteBlock) {
    variantPromoteBlock.addEventListener('change', () => {
      if (activeRemixId) promoteByRemix.set(activeRemixId, Boolean(variantPromoteBlock.checked));
    });
  }
  let variantsInitialized = false;
  let pendingTimer = 0;
  let remixTarget = null;
  let remixSourceFrame = null;
  let remixCount = 3;
  const remixChosen = new Set();
  const REMIX_INTENTS = ['Bolder', 'Calmer', 'Asymmetric', 'Editorial', 'Tighter', 'More spacious', 'High contrast', 'Cardless'];
  for (const name of REMIX_INTENTS) {
    const chip = document.createElement('button');
    chip.type = 'button'; chip.className = 'chip'; chip.textContent = name;
    chip.setAttribute('aria-pressed', 'false');
    chip.addEventListener('click', () => {
      const on = !remixChosen.has(name);
      if (on) remixChosen.add(name); else remixChosen.delete(name);
      chip.setAttribute('aria-pressed', String(on));
    });
    remixChipsEl.appendChild(chip);
  }
  const syncRemixEmpty = () => {
    remixEmpty.hidden = !variantBar.hidden || !remixComposer.hidden;
    const rb = document.querySelector('[data-cmd="remix"]');
    const armed = rb && rb.getAttribute('aria-pressed') === 'true';
    remixEmpty.innerHTML = armed
      ? 'Click any section or block on the page to request A/B/C alternatives. Press <strong>Esc</strong> to exit.'
      : 'Pick <strong>Remix</strong> in the bottom toolbar (or press <strong>R</strong>) and click any section or block to request A/B/C alternatives.';
  };
  const syncRemixCount = () => {
    remixN2.setAttribute('aria-pressed', String(remixCount === 2));
    remixN3.setAttribute('aria-pressed', String(remixCount === 3));
    const hint = document.getElementById('remix-grammar-hint');
    if (hint) hint.textContent = 'Auto-deals ' + remixCount + ' divergent design:layout grammars';
  };
  remixN2.addEventListener('click', () => { remixCount = 2; syncRemixCount(); });
  remixN3.addEventListener('click', () => { remixCount = 3; syncRemixCount(); });
  const closeRemixShell = (clearOverlay = true) => {
    remixComposer.hidden = true;
    if (clearOverlay && remixSourceFrame) postToFrame(remixSourceFrame, { type: 'baseline-review:cmd', action: 'remix-clear' });
    remixTarget = null;
    syncRemixEmpty();
  };
  remixClose.addEventListener('click', () => closeRemixShell(true));
  for (const [el, op] of [[remixScopeSec, 'section'], [remixScopeBlk, 'block'], [remixParent, 'parent'], [remixInner, 'inner']]) {
    el.addEventListener('click', () => {
      if (remixSourceFrame) postToFrame(remixSourceFrame, { type: 'baseline-review:cmd', action: 'remix-step', op });
    });
  }
  const submitRemixRequest = async (sendNow) => {
    if (!remixTarget) return;
    const text = remixNote.value.trim();
    const intentTags = Array.from(remixChosen);
    if (!text && !intentTags.length) intentTags.push('Bolder');
    const activeBtn = sendNow ? remixSubmit : remixQueue;
    if (remixSubmit) remixSubmit.disabled = true;
    if (remixQueue) remixQueue.disabled = true;
    if (activeBtn) activeBtn.textContent = sendNow ? 'Sending…' : 'Queuing…';
    try {
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'remix',
          sendNow: Boolean(sendNow),
          page: remixTarget.route || lastPath || '/',
          selector: remixTarget.selector,
          label: remixTarget.label,
          sectionSelector: remixTarget.selector,
          sectionLabel: remixTarget.label,
          ...(stressPreset !== 'real' ? { stressPreset } : {}),
          intentTags,
          variantCount: remixCount,
          mediaAssets: remixTarget.mediaAssets || [],
          viewport: remixTarget.viewport,
          pane: remixTarget.pane,
          scrollY: remixTarget.scrollY,
          box: remixTarget.box,
          text: text || ('Remix ' + (remixTarget.scopeMode || 'section') + ' ' + remixTarget.label + ' (' + intentTags.join(', ') + ')'),
        }),
      });
      if (res.ok) {
        remixNote.value = '';
        remixChosen.clear();
        for (const c of remixChipsEl.querySelectorAll('.chip')) c.setAttribute('aria-pressed', 'false');
        for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'remix', enabled: false });
        const rb = document.querySelector('[data-cmd="remix"]');
        if (rb) rb.setAttribute('aria-pressed', 'false');
        setModeHint('');
        closeRemixShell(true);
        loadVariants();
        await loadNotes();
      }
    } finally {
      if (remixSubmit) { remixSubmit.disabled = false; remixSubmit.textContent = 'Generate now'; }
      if (remixQueue) { remixQueue.disabled = false; remixQueue.textContent = 'Queue with review'; }
    }
  };
  if (remixSubmit) remixSubmit.addEventListener('click', () => submitRemixRequest(true));
  if (remixQueue) remixQueue.addEventListener('click', () => submitRemixRequest(false));

  const broadcastVariant = (remixId, key) => {
    for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'set-variant', remixId, key });
    for (const f of allSiteFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'set-variant', remixId, key });
  };
  let lastVariantRects = new Map();
  const primaryStripFrame = () => {
    if (compareMode && compareLeft) return compareLeft;
    if (dualMode) return dualDeskFrame;
    return frame;
  };
  const formatVariantDisplayLabel = (m) => {
    if (!m) return '';
    if (m.mode === 'insert') {
      const pos = m.insertPosition === 'before' ? 'before' : 'after';
      const anchor = m.sectionLabel || m.sectionSelector || m.id;
      const orig = (cachedComments || []).find((c) => c.id === m.id);
      const typeTitle = orig?.insertSpec?.sectionType || '';
      if (typeTitle && typeTitle.toLowerCase() !== String(anchor).toLowerCase()) {
        return 'Add ' + pos + ' ' + anchor + ': ' + typeTitle;
      }
      return 'Add ' + pos + ' ' + anchor;
    }
    return m.sectionLabel || m.id;
  };
  const pushVariantTargets = () => {
    const ready = readyRemixesForRoute();
    const targets = ready.map((m) => ({
      id: m.id,
      selector: m.sectionSelector || '',
      mode: m.mode || 'replace',
      insertPosition: m.insertPosition === 'before' ? 'before' : 'after',
    }));
    const f = primaryStripFrame();
    if (f) postToFrame(f, { type: 'baseline-review:cmd', action: 'set-variant-targets', targets });
  };
  const renderStagingStrips = () => {
    if (!remixStripLayer) return;
    const remixToolActive = Boolean(document.querySelector('[data-cmd="remix"]')?.getAttribute('aria-pressed') === 'true');
    const remixSurfaceActive = activeTab === 'remix' || remixToolActive || Boolean(remixComposer && !remixComposer.hidden);
    const ready = (viewMode === 'site' || roundCompareMode || remixCompareMode || !remixSurfaceActive) ? [] : readyRemixesForRoute();
    if (!ready.length || !lastVariantRects.size) {
      remixStripLayer.hidden = true;
      remixStripLayer.innerHTML = '';
      return;
    }
    const stageCol = remixStripLayer.parentElement;
    const colRect = stageCol ? stageCol.getBoundingClientRect() : null;
    const f = primaryStripFrame();
    const ifrRect = f ? f.getBoundingClientRect() : null;
    if (!colRect || !ifrRect || ifrRect.width < 60 || ifrRect.height < 60) {
      remixStripLayer.hidden = true;
      return;
    }
    remixStripLayer.innerHTML = '';
    remixStripLayer.hidden = false;
    const ifrLeft = Math.round(ifrRect.left - colRect.left);
    const ifrTop = Math.round(ifrRect.top - colRect.top);
    const ifrRight = Math.round(ifrRect.right - colRect.left);
    const ifrBottom = Math.round(ifrRect.bottom - colRect.top);
    const ordered = ready.slice().sort((a, b) => (a.id === activeRemixId ? -1 : (b.id === activeRemixId ? 1 : 0)));
    const placedStrips = [];
    const sectionHeadings = [];
    const headingByRemix = new Map();
    for (const m of ordered) {
      const info = lastVariantRects.get(m.id);
      if (!info || info.missing || !info.visible || !info.rect || !info.headingRect) continue;
      const r = info.rect;
      const hr = info.headingRect;
      const sx = ifrRect.width / Math.max(1, r.vw || ifrRect.width);
      const sy = ifrRect.height / Math.max(1, r.vh || ifrRect.height);
      const hBox = {
        left: Math.round(ifrLeft + hr.left * sx) - 4,
        top: Math.round(ifrTop + hr.top * sy) - 4,
        right: Math.round(ifrLeft + (hr.left + hr.width) * sx) + 4,
        bottom: Math.round(ifrTop + (hr.top + hr.height) * sy) + 4,
      };
      sectionHeadings.push(hBox);
      headingByRemix.set(m.id, hBox);
    }
    const overlapsAny = (cand) => placedStrips.some((p) => (
      cand.left < p.right + 6 && cand.right + 6 > p.left && cand.top < p.bottom + 6 && cand.bottom + 6 > p.top
    ));
    const overlapsHeadings = (cand) => sectionHeadings.some((h) => (
      cand.left < h.right && cand.right > h.left && cand.top < h.bottom && cand.bottom > h.top
    ));
    let rendered = 0;
    for (const m of ordered) {
      const info = lastVariantRects.get(m.id);
      if (!info || info.missing || !info.visible || !info.rect) continue;
      const r = info.rect;
      const sx = ifrRect.width / Math.max(1, r.vw || ifrRect.width);
      const sy = ifrRect.height / Math.max(1, r.vh || ifrRect.height);
      const boxLeft = Math.round(ifrLeft + r.left * sx);
      const boxTop = Math.round(ifrTop + r.top * sy);
      const boxW = Math.round(r.width * sx);
      const boxH = Math.round(r.height * sy);

      // Clamp outline neatly to visible iframe bounds.
      const visLeft = Math.max(ifrLeft, boxLeft);
      const visTop = Math.max(ifrTop, boxTop);
      const visRight = Math.min(ifrRight, boxLeft + boxW);
      const visBottom = Math.min(ifrBottom, boxTop + boxH);
      if (visRight - visLeft < 60 || visBottom - visTop < 24) continue;

      const headerOff = Number(info.stickyHeaderBottom) > 0 ? Math.round(info.stickyHeaderBottom * sy) : 0;
      const minStripTop = ifrTop + headerOff + 6;
      const maxStripTop = Math.max(minStripTop, ifrBottom - 36 - 54);
      // Hide strip when section has already scrolled mostly under a sticky header.
      if (boxTop < ifrTop + headerOff - 12 && visBottom < minStripTop + 44) continue;

      const activeKey = selectedByRemix.get(m.id) ?? null;
      const isInsertHidden = m.mode === 'insert' && activeKey === null && !info.insertActive;
      const displayLabel = formatVariantDisplayLabel(m);

      let markerEl = null;
      if (isInsertHidden) {
        const lineY = Math.max(minStripTop, Math.min(ifrBottom - 8, m.insertPosition === 'before' ? visTop : visBottom));
        markerEl = document.createElement('div');
        markerEl.className = 'remix-strip-line';
        markerEl.style.left = visLeft + 'px';
        markerEl.style.top = lineY + 'px';
        markerEl.style.width = (visRight - visLeft) + 'px';
        remixStripLayer.appendChild(markerEl);
      } else {
        markerEl = document.createElement('div');
        markerEl.className = 'remix-strip-box';
        markerEl.style.left = visLeft + 'px';
        markerEl.style.top = visTop + 'px';
        markerEl.style.width = (visRight - visLeft) + 'px';
        markerEl.style.height = (visBottom - visTop) + 'px';
        remixStripLayer.appendChild(markerEl);
      }

      const strip = document.createElement('div');
      strip.className = 'remix-strip' + (m.id === activeRemixId ? ' is-active' : '') + (m.mode === 'insert' ? ' remix-strip--insert' : '');
      strip.setAttribute('role', 'toolbar');
      strip.setAttribute('aria-label', 'Staging strip for ' + displayLabel);
      strip.dataset.remixId = m.id;

      // Keep the strip neatly inside the active iframe's horizontal bounds (never overlapping Phone).
      const availStripW = Math.max(120, visRight - visLeft - 4);
      strip.style.maxWidth = availStripW + 'px';
      if (availStripW >= 290) {
        const lbl = document.createElement('span');
        lbl.className = 'remix-strip__label';
        lbl.textContent = displayLabel;
        lbl.title = displayLabel;
        strip.appendChild(lbl);
      }

      const makeStripBtn = (txt, keyVal, titleTxt = '') => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'remix-strip__btn';
        b.textContent = txt;
        if (titleTxt) b.title = titleTxt;
        b.setAttribute('aria-pressed', String(activeKey === keyVal));
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          activeRemixId = m.id;
          activeVariantKey = keyVal;
          selectedByRemix.set(m.id, keyVal);
          broadcastVariant(m.id, keyVal);
          renderVariantBar();
          renderStagingStrips();
        });
        return b;
      };
      const blind = isBlindForRemix(m);
      strip.appendChild(makeStripBtn(m.mode === 'insert' ? 'None' : 'Current', null, m.mode === 'insert' ? 'Hide inserted section' : 'Restore original section'));
      for (const v of m.variants) {
        const keyUpper = v.key.toUpperCase();
        strip.appendChild(makeStripBtn(keyUpper, v.key, blind ? ('Candidate ' + keyUpper) : (v.label || keyUpper)));
      }
      if (m.variants.length >= 2) {
        const cmpBtn = document.createElement('button');
        cmpBtn.type = 'button';
        cmpBtn.className = 'remix-strip__btn';
        cmpBtn.textContent = m.variants.length >= 3 ? '3-up' : 'Compare';
        cmpBtn.title = 'Compare all candidates side by side';
        cmpBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          activeRemixId = m.id;
          setRemixCompareMode(true);
        });
        strip.appendChild(cmpBtn);
      }
      const sep = document.createElement('span'); sep.className = 'remix-strip__sep';
      strip.appendChild(sep);
      const keepBtn = document.createElement('button');
      keepBtn.type = 'button';
      keepBtn.className = 'remix-strip__btn remix-strip__btn--keep';
      keepBtn.textContent = 'Keep';
      keepBtn.disabled = !activeKey;
      keepBtn.title = activeKey ? 'Keep variant ' + activeKey.toUpperCase() + ' and notify agent' : 'Select a variant first';
      keepBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        activeRemixId = m.id;
        activeVariantKey = activeKey;
        sendDecision('keep');
      });
      strip.appendChild(keepBtn);

      remixStripLayer.appendChild(strip);
      const stripW = Math.min(availStripW, Math.max(120, Math.ceil(strip.offsetWidth || 200)));
      const stripH = Math.max(30, Math.ceil(strip.offsetHeight || 33));
      const maxTop = Math.max(minStripTop, ifrBottom - stripH - 54);
      const clampTop = (t) => Math.max(minStripTop, Math.min(maxTop, Math.round(t)));
      // Align right inside section bounds to stay clear of left-aligned section headings.
      const stripLeft = Math.max(ifrLeft + 4, Math.min(ifrRight - stripW - 4, visRight - stripW - 6));
      const ownHeading = headingByRemix.get(m.id) || null;
      const step = stripH + 8;
      const rawCandidates = [];
      let preferredTop;
      if (isInsertHidden) {
        const edgeY = m.insertPosition === 'before' ? visTop : visBottom;
        preferredTop = clampTop(m.insertPosition === 'before' ? edgeY - stripH - 4 : edgeY - Math.round(stripH / 2));
        rawCandidates.push(preferredTop, preferredTop + step, preferredTop - step, preferredTop + step * 2, preferredTop - step * 2);
      } else {
        const aboveRaw = visTop - stripH - 4;
        if (aboveRaw >= minStripTop) rawCandidates.push(aboveRaw);
        const topInside = visTop + 6;
        const bottomInside = visBottom - stripH - 6;
        preferredTop = aboveRaw >= minStripTop ? clampTop(aboveRaw) : clampTop(topInside);
        rawCandidates.push(topInside);
        if (bottomInside >= minStripTop) rawCandidates.push(bottomInside);
        if (ownHeading && ownHeading.bottom + 4 <= visBottom - stripH) rawCandidates.push(ownHeading.bottom + 4);
        rawCandidates.push(topInside + step, bottomInside - step, topInside + step * 2, bottomInside + step, topInside - step);
      }
      const maxDrift = Math.max(100, (visBottom - visTop) + stripH + 20);
      const seenTops = new Set();
      const candRects = [];
      for (const rawT of rawCandidates) {
        const t = clampTop(rawT);
        if (seenTops.has(t)) continue;
        seenTops.add(t);
        if (Math.abs(t - preferredTop) > maxDrift) continue;
        candRects.push({ left: stripLeft, top: t, right: stripLeft + stripW, bottom: t + stripH });
      }
      let placed = candRects.find((c) => !overlapsAny(c) && !overlapsHeadings(c))
        || candRects.find((c) => !overlapsAny(c))
        || null;
      if (!placed) {
        if (rendered > 0) {
          strip.remove();
          continue;
        }
        placed = { left: stripLeft, top: preferredTop, right: stripLeft + stripW, bottom: preferredTop + stripH };
      }
      strip.style.top = placed.top + 'px';
      strip.style.left = placed.left + 'px';
      placedStrips.push(placed);
      rendered += 1;
    }
    remixStripLayer.hidden = rendered === 0;
  };
  const readyRemixesForRoute = () => {
    const cur = lastPath || '/';
    return allVariants.filter((m) => m.status === 'ready' && (!m.route || m.route === cur) && Array.isArray(m.variants) && m.variants.length);
  };
  const activeManifest = () => {
    const matches = readyRemixesForRoute();
    if (!matches.length) return null;
    return matches.find((m) => m.id === activeRemixId) || matches[0];
  };
  const remixCompareSigFor = (m) => {
    if (!m || !Array.isArray(m.variants)) return '';
    return [
      m.id,
      m.mode || 'replace',
      m.route || '/',
      m.sectionSelector || '',
      remixCompareIncludeCurrent ? 'cur1' : 'cur0',
      m.variants.map((v) => v.key + ':' + (v.updatedAt || '')).join(','),
    ].join('|');
  };
  variantSelect.addEventListener('change', () => {
    activeRemixId = variantSelect.value || null;
    activeVariantKey = activeRemixId ? (selectedByRemix.get(activeRemixId) ?? null) : null;
    renderVariantBar();
  });
  const renderVariantBar = () => {
    const routeMatches = readyRemixesForRoute();
    const m = activeManifest();
    remixTabDot.hidden = routeMatches.length === 0;
    if (!m || !Array.isArray(m.variants) || !m.variants.length) {
      variantBar.hidden = true;
      variantSelect.hidden = true;
      activeRemixId = null;
      activeVariantKey = null;
      if (remixCompareMode) setRemixCompareMode(false);
      syncRemixEmpty();
      return;
    }
    activeRemixId = m.id;
    activeVariantKey = selectedByRemix.get(m.id) ?? null;
    variantBar.hidden = false;
    variantWarn.hidden = true;
    if (routeMatches.length > 1) {
      variantTitle.textContent = 'Active preview';
      variantSelect.hidden = false;
      variantSelect.innerHTML = '';
      for (const rm of routeMatches) {
        const opt = document.createElement('option');
        opt.value = rm.id;
        opt.textContent = formatVariantDisplayLabel(rm) + ' (' + rm.variants.length + ')';
        opt.selected = rm.id === m.id;
        variantSelect.appendChild(opt);
      }
    } else {
      variantSelect.hidden = true;
      variantTitle.textContent = m.mode === 'insert' ? formatVariantDisplayLabel(m) : ('Remix · ' + (m.sectionLabel || m.id));
    }
    const blind = isBlindForRemix(m);
    const multi = m.variants.length >= 2;
    if (variantTools) variantTools.hidden = !multi;
    if (variantBlindToggle) {
      variantBlindToggle.setAttribute('aria-pressed', String(blind));
      variantBlindToggle.textContent = blind ? 'Blind: ON · Reveal' : 'Blind';
      variantBlindToggle.title = blind ? 'Click to reveal variant labels, notes, and layout grammars' : 'Hide labels and notes to pick purely by eye';
    }
    if (variantCompareBtn) {
      variantCompareBtn.textContent = m.variants.length >= 3 ? 'Compare 3-up' : 'Compare A/B';
      variantCompareBtn.setAttribute('aria-pressed', String(remixCompareMode));
    }
    variantPills.innerHTML = '';
    const makePill = (txt, keyVal, titleTxt = '') => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'vbtn'; b.textContent = txt;
      if (keyVal) b.dataset.variantKey = keyVal;
      if (titleTxt) b.title = titleTxt;
      b.setAttribute('aria-pressed', String(activeVariantKey === keyVal));
      b.addEventListener('click', () => {
        activeVariantKey = keyVal;
        selectedByRemix.set(m.id, keyVal);
        broadcastVariant(m.id, keyVal);
        renderVariantBar();
        if (remixCompareMode) syncRemixCompareSelection();
      });
      variantPills.appendChild(b);
    };
    makePill(m.mode === 'insert' ? 'None' : 'Current', null);
    for (const v of m.variants) {
      const keyUpper = v.key.toUpperCase();
      makePill(blind ? keyUpper : (v.label || keyUpper), v.key, blind ? ('Candidate ' + keyUpper) : (v.label || keyUpper));
    }
    const sel = m.variants.find((v) => v.key === activeVariantKey);
    if (blind) {
      variantSummary.textContent = sel
        ? ('Candidate ' + sel.key.toUpperCase() + ' · Blind mode — pick by eye before revealing labels')
        : (m.mode === 'insert' ? 'Blind mode — click A/B/C or Compare 3-up' : 'Blind mode — comparing original; click A/B/C or Compare 3-up');
    } else {
      const gInfo = grammarForVariant(m, sel);
      const gPrefix = gInfo ? ('[' + (gInfo.part ? gInfo.part + ': ' : '') + gInfo.id + '] ') : '';
      variantSummary.textContent = sel
        ? (gPrefix + (sel.summary || sel.label || ('Variant ' + sel.key.toUpperCase())))
        : (m.mode === 'insert' ? 'Hidden (comparing without new section)' : 'Comparing original section');
    }
    variantKeep.disabled = !activeVariantKey;
    if (variantPromoteBlock) variantPromoteBlock.checked = Boolean(promoteByRemix.get(m.id));
    syncRemixEmpty();
    renderStagingStrips();
    if (remixCompareMode) {
      if (m.variants.length < 2) {
        setRemixCompareMode(false);
      } else {
        const nextSig = remixCompareSigFor(m);
        if (nextSig !== remixCompareSignature) renderRemixCompareGrid();
        else syncRemixCompareLabels();
      }
    }
  };

  const scaleRemixComparePreview = (wrapEl) => {
    const ifr = wrapEl?.querySelector('iframe');
    if (!ifr) return;
    const targetW = remixCompareWidth === 390 ? 390 : 1440;
    const availW = wrapEl.clientWidth;
    const availH = wrapEl.clientHeight;
    if (availW < 20 || availH < 20) return;
    const scale = Math.min(1, availW / targetW);
    ifr.style.width = targetW + 'px';
    ifr.style.height = Math.max(320, Math.round(availH / Math.max(0.12, scale))) + 'px';
    ifr.style.transform = scale < 0.999 ? ('scale(' + scale.toFixed(4) + ')') : 'none';
  };

  const syncRemixCompareSelection = () => {
    if (!remixCompareGrid) return;
    for (const col of remixCompareGrid.querySelectorAll('.remix-compare-col')) {
      const k = col.dataset.variantKey || '';
      col.dataset.active = String(Boolean(activeVariantKey && k === activeVariantKey));
    }
  };

  const syncRemixCompareLabels = () => {
    const m = activeManifest();
    if (!m || !remixCompareGrid) return;
    const blind = isBlindForRemix(m);
    if (remixCompareBlindBtn) {
      remixCompareBlindBtn.setAttribute('aria-pressed', String(blind));
      remixCompareBlindBtn.textContent = blind ? 'Blind: ON · Reveal' : 'Labels visible · Hide';
    }
    if (remixCompareCurrentBtn) {
      remixCompareCurrentBtn.setAttribute('aria-pressed', String(remixCompareIncludeCurrent));
      remixCompareCurrentBtn.hidden = m.mode === 'insert';
    }
    for (const b of remixCompareWidthBtns) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.compareW) === remixCompareWidth));
    }
    for (const col of remixCompareGrid.querySelectorAll('.remix-compare-col')) {
      const k = col.dataset.variantKey || '';
      if (k === 'current') continue;
      const v = m.variants.find((item) => item.key === k);
      if (!v) continue;
      const keyUpper = v.key.toUpperCase();
      const lblEl = col.querySelector('.remix-compare-label');
      const gramEl = col.querySelector('.remix-compare-grammar');
      const footEl = col.querySelector('.remix-compare-col__foot');
      const keepBtn = col.querySelector('[data-compare-keep]');
      const prevBtn = col.querySelector('[data-compare-preview]');
      const gInfo = grammarForVariant(m, v);
      if (lblEl) {
        lblEl.textContent = blind ? '' : (v.label || ('Variant ' + keyUpper));
        lblEl.hidden = blind;
      }
      if (gramEl) {
        if (!blind && gInfo?.id) {
          gramEl.textContent = (gInfo.part ? gInfo.part + ' · ' : '') + gInfo.id;
          gramEl.hidden = false;
        } else {
          gramEl.textContent = '';
          gramEl.hidden = true;
        }
      }
      if (footEl) {
        const footBits = [];
        if (v.summary) footBits.push(v.summary);
        else if (gInfo?.note) footBits.push(gInfo.note);
        footEl.textContent = footBits.join(' · ');
        footEl.hidden = blind || !footBits.length;
      }
      if (keepBtn) keepBtn.title = blind ? ('Keep candidate ' + keyUpper) : ('Keep ' + (v.label || keyUpper));
      if (prevBtn) prevBtn.title = blind ? ('Preview candidate ' + keyUpper + ' on full page') : ('Preview ' + (v.label || keyUpper) + ' on full page');
    }
  };

  const renderRemixCompareGrid = () => {
    const m = activeManifest();
    if (!m || !remixCompareGrid) return;
    if (remixCompareResizeObserver) { remixCompareResizeObserver.disconnect(); remixCompareResizeObserver = null; }
    remixCompareFrames.clear();
    remixCompareGrid.innerHTML = '';
    remixCompareSignature = remixCompareSigFor(m);

    const keysUpper = m.variants.map((v) => v.key.toUpperCase()).join('/');
    if (remixComparePill) remixComparePill.textContent = 'Compare ' + keysUpper;
    if (remixCompareTitle) remixCompareTitle.textContent = formatVariantDisplayLabel(m);

    const cols = [];
    if (remixCompareIncludeCurrent && m.mode !== 'insert') {
      cols.push({ key: 'current', variant: null });
    }
    for (const v of m.variants) cols.push({ key: v.key, variant: v });

    remixCompareResizeObserver = createRafResizeObserver((target) => scaleRemixComparePreview(target));

    const baseRoute = m.route || lastPath || '/';
    const frameSrc = baseRoute;

    const initCompareFrame = (ifr, meta) => {
      if (!ifr || !meta || meta.initialized) return;
      meta.initialized = true;
      postToFrame(ifr, { type: 'baseline-review:shell-ready', pane: remixCompareWidth === 390 ? 'phone' : 'desktop', hidePins: true });
      if (stressPreset !== 'real') postToFrame(ifr, { type: 'baseline-review:cmd', action: 'set-stress', preset: stressPreset });
      if (hasAnyLiveMood()) postToFrame(ifr, { type: 'baseline-review:cmd', action: 'apply-mood', mood: effectiveMoodPayload() });
      if (meta.key) {
        postToFrame(ifr, { type: 'baseline-review:cmd', action: 'set-variant', remixId: meta.remixId, key: meta.key, focusSection: true });
      } else if (meta.sectionSelector) {
        postToFrame(ifr, { type: 'baseline-review:cmd', action: 'focus-section', selector: meta.sectionSelector });
      }
    };

    for (const item of cols) {
      const isCur = item.key === 'current';
      const keyUpper = isCur ? 'Current' : item.key.toUpperCase();
      const col = document.createElement('article');
      col.className = 'remix-compare-col';
      col.dataset.variantKey = item.key;
      col.dataset.active = String(!isCur && activeVariantKey === item.key);

      const head = document.createElement('div');
      head.className = 'remix-compare-col__head';
      const idWrap = document.createElement('div');
      idWrap.className = 'remix-compare-col__id';
      const badge = document.createElement('span');
      badge.className = 'remix-compare-key';
      badge.textContent = keyUpper;
      idWrap.appendChild(badge);
      if (!isCur) {
        const lblEl = document.createElement('span');
        lblEl.className = 'remix-compare-label';
        lblEl.hidden = true;
        const gramEl = document.createElement('span');
        gramEl.className = 'remix-compare-grammar';
        gramEl.hidden = true;
        idWrap.append(lblEl, gramEl);
      }

      const wrap = document.createElement('div');
      wrap.className = 'remix-compare-frame-wrap';
      const ifr = document.createElement('iframe');
      ifr.title = isCur ? 'Current original section' : ('Candidate ' + keyUpper + ' preview');
      ifr.src = frameSrc;
      const frameMeta = { remixId: m.id, key: isCur ? null : item.key, sectionSelector: m.sectionSelector || '', initialized: false, init: null };
      frameMeta.init = () => initCompareFrame(ifr, frameMeta);
      remixCompareFrames.set(ifr, frameMeta);
      ifr.addEventListener('load', () => {
        frameMeta.init();
        scaleRemixComparePreview(wrap);
      });
      wrap.appendChild(ifr);
      if (remixCompareResizeObserver) remixCompareResizeObserver.observe(wrap);

      const acts = document.createElement('div');
      acts.className = 'remix-compare-col__acts';
      if (!isCur) {
        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'btn btn--sm btn--ghost';
        prevBtn.dataset.comparePreview = item.key;
        prevBtn.textContent = 'On page';
        prevBtn.addEventListener('click', () => {
          activeRemixId = m.id;
          activeVariantKey = item.key;
          selectedByRemix.set(m.id, item.key);
          broadcastVariant(m.id, item.key);
          setRemixCompareMode(false);
          renderVariantBar();
        });
        const keepBtn = document.createElement('button');
        keepBtn.type = 'button';
        keepBtn.className = 'btn btn--sm btn--keep';
        keepBtn.dataset.compareKeep = item.key;
        keepBtn.textContent = 'Keep ' + keyUpper;
        keepBtn.addEventListener('click', () => {
          sendDecision('keep', { remixIdOverride: m.id, keyOverride: item.key, targetFrame: ifr });
        });
        acts.append(prevBtn, keepBtn);
      }
      head.append(idWrap, acts);

      col.append(head, wrap);
      if (!isCur) {
        const foot = document.createElement('div');
        foot.className = 'remix-compare-col__foot';
        foot.hidden = true;
        col.appendChild(foot);
      }
      remixCompareGrid.appendChild(col);
      window.requestAnimationFrame(() => scaleRemixComparePreview(wrap));
    }

    syncRemixCompareLabels();
  };

  const setRemixCompareMode = (on) => {
    const m = activeManifest();
    const enable = Boolean(on) && Boolean(m && Array.isArray(m.variants) && m.variants.length >= 2);
    if (!enable) {
      if (!remixCompareMode) return;
      teardownRemixCompareGrid();
      setMode({ dual: dualMode, compare: compareMode, full: fullMode });
      renderVariantBar();
      return;
    }
    disarmTunePick();
    disarmFocalPick();
    closePops();
    viewMode = 'page';
    roundCompareMode = false;
    if (compassMode) teardownCompassGrid();
    if (typeof stopScrubberPlay === 'function') stopScrubberPlay();
    remixCompareMode = true;
    stageFit.hidden = true;
    dualStage.hidden = true;
    if (compareStage) compareStage.hidden = true;
    if (siteStage) siteStage.hidden = true;
    if (roundStage) roundStage.hidden = true;
    if (remixCompareStage) remixCompareStage.hidden = false;
    syncSize();
    renderRemixCompareGrid();
    renderVariantBar();
    renderStagingStrips();
  };

  const toggleBlindMode = () => {
    const m = activeManifest();
    if (!m) return;
    blindByRemix.set(m.id, !isBlindForRemix(m));
    renderVariantBar();
    if (remixCompareMode) syncRemixCompareLabels();
  };
  if (variantBlindToggle) variantBlindToggle.addEventListener('click', toggleBlindMode);
  if (remixCompareBlindBtn) remixCompareBlindBtn.addEventListener('click', toggleBlindMode);
  if (variantCompareBtn) variantCompareBtn.addEventListener('click', () => setRemixCompareMode(!remixCompareMode));
  if (remixCompareExitBtn) remixCompareExitBtn.addEventListener('click', () => setRemixCompareMode(false));
  if (remixCompareCurrentBtn) {
    remixCompareCurrentBtn.addEventListener('click', () => {
      remixCompareIncludeCurrent = !remixCompareIncludeCurrent;
      if (remixCompareMode) renderRemixCompareGrid();
    });
  }
  for (const wb of remixCompareWidthBtns) {
    wb.addEventListener('click', () => {
      const nextW = Number(wb.dataset.compareW) === 390 ? 390 : 1440;
      if (nextW === remixCompareWidth) return;
      remixCompareWidth = nextW;
      for (const b of remixCompareWidthBtns) b.setAttribute('aria-pressed', String(Number(b.dataset.compareW) === remixCompareWidth));
      if (remixCompareMode && remixCompareGrid) {
        for (const wrap of remixCompareGrid.querySelectorAll('.remix-compare-frame-wrap')) {
          scaleRemixComparePreview(wrap);
        }
        window.requestAnimationFrame(() => {
          const paneName = remixCompareWidth === 390 ? 'phone' : 'desktop';
          for (const [cmpFrame, meta] of remixCompareFrames.entries()) {
            postToFrame(cmpFrame, { type: 'baseline-review:shell-ready', pane: paneName, hidePins: true });
            postToFrame(cmpFrame, { type: 'baseline-review:cmd', action: 'focus-section', remixId: meta.key ? meta.remixId : '', selector: meta.sectionSelector || '' });
          }
        });
      }
    });
  }

  const sendDecision = async (action, { remixIdOverride = null, keyOverride = null, targetFrame = null } = {}) => {
    const targetRemixId = remixIdOverride || activeRemixId;
    const targetKey = keyOverride !== null ? keyOverride : activeVariantKey;
    if (!targetRemixId) return;
    const body = { action, key: targetKey || undefined };
    const shouldPromote = Boolean(promoteByRemix.get(targetRemixId));
    if (action === 'keep') {
      const snap = captureFrameSnapshot(targetFrame || undefined);
      Object.assign(body, snap);
    }
    if (action === 'keep' && isEmdashProfile() && shouldPromote) {
      body.promoteToBlock = true;
    }
    if (action === 'iterate') {
      const note = window.prompt('What should change in the next round?', '') ?? '';
      if (!note.trim()) return;
      body.note = note.trim();
    }
    try {
      const res = await fetch('/__review/variants/' + encodeURIComponent(targetRemixId) + '/decision', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      if (res.ok) {
        promoteByRemix.delete(targetRemixId);
        blindByRemix.delete(targetRemixId);
        if (variantPromoteBlock) variantPromoteBlock.checked = false;
        if (action === 'keep' && targetKey) {
          activeRemixId = targetRemixId;
          activeVariantKey = targetKey;
          selectedByRemix.set(targetRemixId, targetKey);
          broadcastVariant(targetRemixId, targetKey);
        } else if (action === 'discard') {
          broadcastVariant(targetRemixId, null);
        }
        if (remixCompareMode) setRemixCompareMode(false);
        await loadVariants();
        await loadNotes();
      }
    } catch {}
  };
  variantKeep.addEventListener('click', () => sendDecision('keep'));
  variantIterate.addEventListener('click', () => sendDecision('iterate'));
  variantDiscard.addEventListener('click', () => sendDecision('discard'));

  const syncVariantSelectionToFrames = (f) => {
    for (const [rid, vkey] of selectedByRemix.entries()) {
      if (vkey) postToFrame(f, { type: 'baseline-review:cmd', action: 'set-variant', remixId: rid, key: vkey });
    }
  };
  const loadVariants = async () => {
    try {
      const res = await fetch('/__review/variants', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const incoming = Array.isArray(data.variants) ? data.variants : [];
      let newlyAdded = null;
      for (const v of incoming) {
        if (v.status === 'ready' && Array.isArray(v.variants) && v.variants.length && !knownRemixIds.has(v.id)) {
          if (variantsInitialized) newlyAdded = v;
          knownRemixIds.add(v.id);
        }
      }
      variantsInitialized = true;
      allVariants = incoming;
      if (newlyAdded) {
        activeRemixId = newlyAdded.id;
        activeVariantKey = null;
        selectedByRemix.set(newlyAdded.id, null);
      }
      renderVariantBar();
      pushVariantTargets();
      renderStagingStrips();
    } catch {}
  };

  // Notes tab: Comment composer + live list + Send verdict
  const commentComposer = document.getElementById('comment-composer');
  const commentCancel = document.getElementById('comment-cancel');
  const commentTarget = document.getElementById('comment-target');
  const commentTagsEl = document.getElementById('comment-tags');
  const commentText = document.getElementById('comment-text');
  const commentCmsToggle = document.getElementById('comment-cms-toggle');
  const commentPromoteBlock = document.getElementById('comment-promote-block');
  const commentKeep = document.getElementById('comment-keep');
  const commentSave = document.getElementById('comment-save');
  const notesList = document.getElementById('notes-list');
  const notesCopy = document.getElementById('notes-copy');
  const sendDirections = document.getElementById('send-directions');
  const sendMark = document.getElementById('send-mark');
  const sendNote = document.getElementById('send-note');
  const sendSubmit = document.getElementById('send-submit');
  const sendMeta = document.getElementById('send-meta');
  const dockCount = document.getElementById('dock-count');
  const dockSend = document.getElementById('dock-send');
  const dockUnsent = document.getElementById('dock-unsent');

  const NOTE_TAGS = [
    ['keep', 'Keep'],
    ['too-generic', 'Too generic'],
    ['too-busy', 'Too busy'],
    ['too-wordy', 'Too wordy'],
    ['wrong-tone', 'Wrong tone'],
    ['off-brand', 'Off-brand'],
    ['spacing-off', 'Spacing off'],
  ];
  let currentDraft = null;
  let draftSourceFrame = null;
  const draftTags = new Set();
  let sendDirection = '';
  let cachedComments = [];
  let lastStore = null;

  for (const [id, lbl] of NOTE_TAGS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip chip--amber'; b.textContent = lbl;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      const on = !draftTags.has(id);
      if (on) draftTags.add(id); else draftTags.delete(id);
      b.setAttribute('aria-pressed', String(on));
    });
    commentTagsEl.appendChild(b);
  }
  const clearCommentDraft = () => {
    currentDraft = null;
    commentComposer.hidden = true;
    commentText.value = '';
    commentText.placeholder = 'What should change here?';
    if (commentPromoteBlock) commentPromoteBlock.checked = false;
    draftTags.clear();
    for (const c of commentTagsEl.querySelectorAll('.chip')) c.setAttribute('aria-pressed', 'false');
    if (draftSourceFrame) postToFrame(draftSourceFrame, { type: 'baseline-review:cmd', action: 'clear-draft' });
  };
  commentCancel.addEventListener('click', clearCommentDraft);
  const saveDraftComment = async (tagsOverride = null) => {
    if (!currentDraft) return;
    const promoteToBlock = isEmdashProfile() && Boolean(commentPromoteBlock?.checked);
    const mergedTags = tagsOverride
      ? Array.from(new Set([...Array.from(draftTags), ...tagsOverride]))
      : Array.from(draftTags);
    const payload = {
      ...currentDraft,
      ...(stressPreset !== 'real' && !currentDraft.stressPreset ? { stressPreset } : {}),
      ...(hasAnyLiveMood() ? { captureMood: effectiveMoodPayload() } : {}),
      ...(promoteToBlock ? { promoteToBlock: true } : {}),
      tags: mergedTags,
      text: commentText.value.trim(),
    };
    if (!payload.text && !payload.tags.length && !payload.motionSpec) return;
    commentSave.disabled = true;
    try {
      const res = await fetch('/__review/comments', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
      });
      if (res.ok) {
        clearCommentDraft();
        await loadNotes();
      }
    } finally {
      commentSave.disabled = false;
    }
  };
  commentSave.addEventListener('click', () => saveDraftComment(null));
  commentKeep.addEventListener('click', () => saveDraftComment(['keep']));

  for (const b of sendDirections.querySelectorAll('[data-dir]')) {
    b.addEventListener('click', () => {
      sendDirection = sendDirection === b.dataset.dir ? '' : b.dataset.dir;
      for (const x of sendDirections.querySelectorAll('[data-dir]')) x.setAttribute('aria-pressed', String(x.dataset.dir === sendDirection));
    });
  }
  const truncatePreview = (raw, maxLen = 120) => {
    const s = String(raw || '').replace(/\s+/g, ' ').trim();
    if (s.length <= maxLen) return s;
    const sliced = s.slice(0, maxLen);
    const lastSpace = sliced.lastIndexOf(' ');
    const cut = lastSpace >= Math.floor(maxLen * 0.5) ? sliced.slice(0, lastSpace) : sliced;
    return cut.replace(/[\s,.;:]+$/g, '') + '…';
  };
  const collectPendingDesignChanges = () => {
    const changes = [...tunerChanges];
    for (const [name, after] of Object.entries(moodState.colors)) {
      const before = moodBaseline.colors[name] || '';
      if (before && after && before.toLowerCase() !== after.toLowerCase()) changes.push({ target: ':root', property: name, before, after });
    }
    if (moodState.displayScale !== 1 || moodState.displayToken) {
      changes.push({
        target: ':root',
        property: 'display-scale',
        before: '1.00×',
        after: moodState.displayScale.toFixed(2) + '×',
        ...(moodState.displayToken ? { token: moodState.displayToken } : {}),
      });
    }
    if (moodState.rhythmScale !== 1 || moodState.rhythmToken) {
      changes.push({
        target: ':root',
        property: 'vertical-rhythm',
        before: '1.00×',
        after: moodState.rhythmScale.toFixed(2) + '×',
        ...(moodState.rhythmToken ? { token: moodState.rhythmToken } : {}),
      });
    }
    if ((moodState.radiusPx !== null && moodState.radiusPx !== moodBaseline.radiusPx) || moodState.radiusToken) {
      changes.push({
        target: ':root',
        property: '--radius-card',
        before: moodBaseline.radiusPx !== null ? moodBaseline.radiusPx + 'px' : 'default',
        after: moodState.radiusToken ? ('var(' + moodState.radiusToken + ')') : (moodState.radiusPx + 'px'),
        ...(moodState.radiusToken ? { token: moodState.radiusToken } : {}),
      });
    }
    if (moodState.fontPair) changes.push({ target: ':root', property: 'font-pairing', before: 'site-default', after: moodState.fontPair });
    return changes;
  };
  const isOrderDirty = () => {
    if (!orderBaseline.length || orderCurrent.length !== orderBaseline.length) return false;
    return orderCurrent.some((s, i) => s.selector !== orderBaseline[i].selector);
  };
  const isCommentDispatched = (c, lastSentMs) => {
    if (!c) return false;
    if (c.status === 'acknowledged') return true;
    if (c.sentAt) return true;
    if (!lastSentMs) return false;
    const effectiveMs = Math.max(Date.parse(c.createdAt || '') || 0, Date.parse(c.reopenedAt || '') || 0);
    return effectiveMs > 0 && effectiveMs <= lastSentMs;
  };
  const computeUnsentSummary = (storeOverride = null) => {
    const s = storeOverride || lastStore;
    const designPending = collectPendingDesignChanges();
    const orderDirty = isOrderDirty();
    const all = Array.isArray(s?.comments) ? s.comments : (cachedComments || []);
    const open = all.filter((c) => c.status !== 'resolved' && c.status !== 'dismissed');
    const lastSentMs = s?.lastSentAt ? Date.parse(s.lastSentAt) : 0;
    const unsent = open.filter((c) => c.kind !== 'doubt' && c.status === 'open' && !isCommentDispatched(c, lastSentMs)).length;
    const unsentDoubts = open.filter((c) => c.kind === 'doubt' && c.resolution?.choice && (!lastSentMs || (Date.parse(c.resolution.resolvedAt || c.updatedAt || '') || 0) > lastSentMs)).length;
    const unsentLearnings = (s?.learnings || []).filter(
      (l) => l.status !== 'proposed' && l.status !== 'applied' && (!lastSentMs || (Date.parse(l.decidedAt || l.updatedAt || '') || 0) > lastSentMs),
    ).length;
    const unsentRetirements = (s?.retirements || []).filter(
      (r) => r.status === 'open' && (!lastSentMs || (Date.parse(r.createdAt || '') || 0) > lastSentMs),
    ).length;
    const unsentAssumptions = (s?.assumptionDecisions || []).filter(
      (a) => (a.status === 'confirmed' || a.status === 'rejected') && (!lastSentMs || (Date.parse(a.decidedAt || a.updatedAt || '') || 0) > lastSentMs),
    ).length;
    const totalUnsent = unsent + designPending.length + (orderDirty ? 1 : 0) + unsentDoubts + unsentLearnings + unsentRetirements + unsentAssumptions;
    return { open, designPending, orderDirty, unsent, unsentDoubts, unsentLearnings, unsentRetirements, unsentAssumptions, totalUnsent };
  };
  const renderSendManifest = ({ syncStatus = true } = {}) => {
    if (!sendManifestEl) return;
    const { open, designPending, orderDirty, unsent, unsentDoubts, unsentLearnings, unsentRetirements, unsentAssumptions, totalUnsent } = computeUnsentSummary(lastStore);
    const lines = [];
    if (unsent > 0) lines.push(['Notes & pins', unsent + ' unsent']);
    if (unsentDoubts > 0) lines.push(['Doubt calls', unsentDoubts + ' answered']);
    if (designPending.length) lines.push(['Design overrides', designPending.length + ' unsent']);
    if (orderDirty) lines.push(['Section order', 'modified']);
    if (unsentLearnings > 0) lines.push(['Learning decisions', unsentLearnings + ' unsent']);
    if (unsentRetirements > 0) lines.push(['Rule retirements', unsentRetirements + ' queued']);
    if (unsentAssumptions > 0) lines.push(['Brief assumptions', unsentAssumptions + ' decided']);
    if (dockUnsent) {
      dockUnsent.textContent = String(totalUnsent);
      dockUnsent.hidden = totalUnsent === 0;
    }
    if (dockSend) dockSend.dataset.hasUnsent = String(totalUnsent > 0);
    if (sendMeta) sendMeta.textContent = totalUnsent > 0 ? totalUnsent + ' unsent' : (open.length + ' sent');
    if (!lines.length) {
      sendManifestEl.hidden = true;
      sendManifestEl.innerHTML = '';
    } else {
      sendManifestEl.hidden = false;
      sendManifestEl.innerHTML = '';
      for (const [k, v] of lines) {
        const row = document.createElement('div');
        row.className = 'manifest-line';
        const a = document.createElement('span'); a.textContent = k;
        const b = document.createElement('span'); b.textContent = v; b.style.fontWeight = '600';
        row.append(a, b);
        sendManifestEl.appendChild(row);
      }
    }
    if (syncStatus) renderRoundStatus(lastStore);
  };

  sendSubmit.addEventListener('click', async () => {
    sendSubmit.disabled = true; sendSubmit.textContent = 'Sending…';
    try {
      // Package any live unsent Design overrides or Section reorders before waking the agent.
      const pendingDesign = collectPendingDesignChanges();
      if (pendingDesign.length) {
        const dr = await fetch('/__review/comments', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            kind: 'tune',
            page: lastPath || '/',
            selector: ':root',
            label: 'Design studio',
            ...(stressPreset !== 'real' ? { stressPreset } : {}),
            tunerChanges: pendingDesign,
            text: 'Design update (' + pendingDesign.length + ' change' + (pendingDesign.length === 1 ? '' : 's') + ')',
          }),
        });
        if (dr.ok) {
          moodBaselineFrozen = true;
          for (const [name, after] of Object.entries(moodState.colors)) moodBaseline.colors[name] = after;
          moodState.colors = {};
          moodState.displayScale = 1; moodDisplay.value = '1'; moodDisplayVal.textContent = '1.00×'; moodDisplay.setAttribute('aria-valuetext', '1.00×');
          moodState.rhythmScale = 1; moodRhythm.value = '1'; moodRhythmVal.textContent = '1.00×'; moodRhythm.setAttribute('aria-valuetext', '1.00×');
          if (moodState.radiusPx !== null) moodBaseline.radiusPx = moodState.radiusPx;
          moodState.displayToken = null;
          moodState.rhythmToken = null;
          moodState.radiusToken = null;
          moodState.fontPair = ''; moodState.fontSpec = null; moodFont.value = '';
          tunerChanges = [];
          elementSnapUpdaters = [];
          tuneElWrap.innerHTML = TUNE_EL_EMPTY_HTML;
          disarmTunePick();
          for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'clear-tuner-changes' });
          updateAllSnapHints();
        }
      }
      if (isOrderDirty()) {
        const or = await fetch('/__review/comments', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            kind: 'reorder',
            page: lastPath || '/',
            selector: 'main',
            label: 'Section Order',
            ...(stressPreset !== 'real' ? { stressPreset } : {}),
            sectionOrder: orderCurrent,
            text: 'Reorder sections: ' + orderCurrent.map((s) => s.label).join(' -> '),
          }),
        });
        if (or.ok) orderBaseline = orderCurrent.slice();
      }
      const body = { ...captureFrameSnapshot() };
      if (sendDirection) body.direction = sendDirection;
      if (sendMark.value.trim() !== '') body.mark = Number(sendMark.value);
      if (sendNote.value.trim()) body.note = sendNote.value.trim();
      const res = await fetch('/__review/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (res.ok) {
        sendSubmit.textContent = 'Sent!';
        await loadNotes();
        renderSendManifest();
        setTimeout(() => { sendSubmit.textContent = 'Send review'; sendSubmit.disabled = false; }, 1400);
      } else {
        sendSubmit.textContent = 'Failed';
        setTimeout(() => { sendSubmit.textContent = 'Send review'; sendSubmit.disabled = false; }, 1400);
      }
    } catch {
      sendSubmit.textContent = 'Failed';
      setTimeout(() => { sendSubmit.textContent = 'Send review'; sendSubmit.disabled = false; }, 1400);
    }
  });
  notesCopy.addEventListener('click', async () => {
    const lines = cachedComments.filter((c) => c.status !== 'resolved' && c.status !== 'dismissed')
      .map((c) => '- [' + c.id + '] ' + (c.page || '/') + ' ' + (c.selector || '') + ': ' + (c.text || (c.tags || []).join(', ')));
    try { await navigator.clipboard.writeText(lines.join('\n') || 'No open notes.'); notesCopy.textContent = 'Copied'; setTimeout(() => { notesCopy.textContent = 'Copy'; }, 1200); } catch {}
  });

  const answerDoubt = async (id, payload) => {
    try {
      const res = await fetch('/__review/comments/' + encodeURIComponent(id) + '/answer', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.store) renderNotes(data.store);
      }
    } catch {}
  };

  const renderDoubts = (openDoubts) => {
    if (!doubtsSection || !doubtsList) return;
    if (!openDoubts.length) {
      doubtsSection.hidden = true;
      doubtsList.innerHTML = '';
      return;
    }
    doubtsSection.hidden = false;
    const unanswered = openDoubts.filter((d) => !d.resolution?.choice).length;
    if (doubtsTitle) doubtsTitle.textContent = unanswered ? ('Needs your call (' + unanswered + ')') : ('Doubts answered (' + openDoubts.length + ')');
    doubtsList.innerHTML = '';
    for (const d of openDoubts) {
      const card = document.createElement('div');
      card.className = 'doubt-card';
      card.dataset.doubtId = d.id;
      const answered = Boolean(d.resolution?.choice);
      card.dataset.answered = String(answered);

      const meta = document.createElement('div');
      meta.className = 'note-meta';
      const sel = document.createElement('span');
      sel.className = 'note-sel';
      sel.style.color = '#67e8f9';
      sel.textContent = d.sectionLabel || d.label || d.selector || 'element';
      const st = document.createElement('span');
      st.className = 'note-status';
      st.textContent = answered ? 'answered' : 'doubt';
      meta.append(sel, st);

      const q = document.createElement('div');
      q.className = 'doubt-question';
      q.textContent = d.question || d.text || '';
      card.append(meta, q);

      if (d.ruleRef) {
        const rf = document.createElement('div');
        rf.className = 'doubt-rule';
        rf.textContent = 'Rule: ' + d.ruleRef;
        card.appendChild(rf);
      }

      if (Array.isArray(d.options) && d.options.length) {
        const optsWrap = document.createElement('div');
        optsWrap.className = 'doubt-opts';
        for (const opt of d.options) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'doubt-opt';
          btn.textContent = opt;
          btn.setAttribute('aria-pressed', String(d.resolution?.choice === opt));
          btn.addEventListener('click', () => answerDoubt(d.id, { choice: opt }));
          optsWrap.appendChild(btn);
        }
        card.appendChild(optsWrap);
      }

      if (answered) {
        const call = document.createElement('div');
        call.className = 'size';
        call.style.color = '#86efac';
        call.textContent = 'Your call: ' + d.resolution.choice + (d.resolution.note ? ' (' + d.resolution.note + ')' : '');
        const undoRow = document.createElement('div');
        undoRow.className = 'note-actions';
        const bUndo = document.createElement('button');
        bUndo.type = 'button'; bUndo.className = 'btn btn--sm btn--ghost'; bUndo.textContent = 'Change';
        bUndo.addEventListener('click', () => answerDoubt(d.id, { clear: true }));
        undoRow.appendChild(bUndo);
        card.append(call, undoRow);
      } else {
        const row = document.createElement('div');
        row.className = 'doubt-answer-row';
        const inp = document.createElement('input');
        inp.type = 'text'; inp.className = 'input'; inp.placeholder = 'Or write your call…';
        const bGo = document.createElement('button');
        bGo.type = 'button'; bGo.className = 'btn btn--sm btn--primary'; bGo.textContent = 'Save';
        bGo.addEventListener('click', () => {
          const v = inp.value.trim();
          if (v) answerDoubt(d.id, { choice: v });
        });
        row.append(inp, bGo);
        card.appendChild(row);
      }

      doubtsList.appendChild(card);
    }
  };

  let resolvedUserToggled = false;
  if (resolvedRoundSection) {
    resolvedRoundSection.addEventListener('toggle', () => {
      if (resolvedRoundSection.dataset.autoToggle === '1') {
        delete resolvedRoundSection.dataset.autoToggle;
        return;
      }
      resolvedUserToggled = true;
    });
  }
  if (roundStatusEl) {
    roundStatusEl.addEventListener('click', () => {
      selectTab('notes');
      const targetEl = roundStatusEl.dataset.state === 'done' && resolvedRoundSection && !resolvedRoundSection.hidden
        ? resolvedRoundSection
        : document.getElementById('send-card');
      if (targetEl) window.setTimeout(() => targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 40);
    });
  }

  const classifyNoteLifecycle = (c, lastSentMs) => {
    if (c.status === 'acknowledged') return { key: 'working', label: 'Working' };
    if (c.status === 'resolved') return { key: 'resolved', label: 'Resolved' };
    if (c.status === 'dismissed') return { key: 'dismissed', label: 'Dismissed' };
    return isCommentDispatched(c, lastSentMs) ? { key: 'sent', label: 'Sent' } : { key: 'draft', label: 'Draft' };
  };

  const formatNoteKindBadge = (c) => {
    if (c.variantDecision?.action === 'keep') {
      const isIns = c.variantDecision.mode === 'insert' || c.kind === 'insert';
      return { kind: 'keep', label: isIns ? 'keep · insert' : 'keep · remix' };
    }
    if (c.kind === 'site') return { kind: 'site', label: 'site' };
    if (c.kind === 'remix') return { kind: 'remix', label: 'remix' };
    if (c.kind === 'insert') return { kind: 'insert', label: 'insert' };
    if (c.kind === 'carry') return { kind: 'carry', label: 'carry' };
    if (c.kind === 'revert') return { kind: 'revert', label: 'revert' };
    if (c.kind === 'focal') return { kind: 'focal', label: 'focal' };
    if (c.kind === 'compass') return { kind: 'compass', label: 'compass' };
    if (c.kind === 'motion') return { kind: 'motion', label: 'motion' };
    if (c.kind === 'reorder') return { kind: 'order', label: 'order' };
    if (c.kind === 'tune') return { kind: 'tune', label: 'tune' };
    if (c.kind === 'copy') return { kind: 'copy', label: 'copy' };
    if (c.kind === 'region') return { kind: 'region', label: 'region' };
    if (c.kind === 'group') return { kind: 'group', label: 'group' };
    return null;
  };

  const buildNoteDetailText = (c) => {
    const detailLines = [];
    const noteGround = c.targetGround || c.insertSpec?.targetGround || '';
    if (c.stressPreset) detailLines.push('Stress: ' + c.stressPreset);
    if (c.kind === 'insert' && c.insertSpec) {
      detailLines.push(c.insertSpec.sectionType + ' · ' + c.insertSpec.position + ' ' + (c.insertSpec.anchorLabel || c.insertSpec.anchorSelector) + (noteGround ? ' · ground: ' + noteGround : ''));
    }
    if (!c.variantDecision && Array.isArray(c.layoutGrammars) && c.layoutGrammars.length) {
      detailLines.push(c.layoutGrammars.length + ' divergent design:layout grammars dealt (' + c.layoutGrammars.map((g) => String(g.key || '').toUpperCase()).join('/') + ')');
    }
    if (c.kind === 'focal' && c.focalSpec) {
      const fs = c.focalSpec;
      const beforeTxt = fs.beforeFocus && fs.beforeFocus !== fs.focus ? (' (was ' + fs.beforeFocus + ')') : '';
      let contrastTxt = '';
      if (fs.contrast?.tainted) contrastTxt = ' · contrast: cross-origin (CORS)';
      else if (fs.contrast?.needsScrim) contrastTxt = ' · scrim needed (' + (fs.contrast.worstRatio ?? '?') + ':1)';
      else if (fs.contrast?.worstRatio) contrastTxt = ' · contrast ' + fs.contrast.worstRatio + ':1';
      detailLines.push('focus="' + fs.focus + '"' + beforeTxt + ' [' + (fs.component || 'img') + ']' + contrastTxt);
    }
    if (c.kind === 'compass' && c.compassSpec) {
      const cs = c.compassSpec;
      const nudgeTxt = Array.isArray(cs.nudges) && cs.nudges.length ? (' · ' + cs.nudges.join(', ')) : '';
      detailLines.push((cs.label || cs.quadrant) + ' (Energy ' + cs.x + '%, Structure ' + cs.y + '%)' + nudgeTxt);
    }
    if (c.kind === 'motion' && c.motionSpec) {
      const ms = c.motionSpec;
      const spdTxt = Number.isFinite(ms.speed) && Math.abs(ms.speed - 1) > 0.01 ? (' · ' + ms.speed + '× slow-mo') : '';
      const frameCnt = Array.isArray(ms.frames) ? ms.frames.length : 5;
      detailLines.push('Pinned @ ' + ms.progressPct + '%' + spdTxt + ' · ' + frameCnt + '-frame filmstrip');
    }
    if (c.kind === 'carry' && c.carrySpec) {
      const cs = c.carrySpec;
      const bits = [cs.dna?.ground?.attr || cs.dna?.ground?.bg, cs.dna?.typeScale?.displaySize, cs.dna?.surface?.radius ? ('r ' + cs.dna.surface.radius) : ''].filter(Boolean);
      detailLines.push('From ' + (cs.fromLabel || cs.fromSelector) + ' (' + (cs.fromRoute || '/') + ') -> ' + (cs.targetLabel || cs.targetSelector) + (bits.length ? ' · ' + bits.join(' · ') : ''));
    }
    if (c.kind === 'revert' && c.revertSpec) {
      const rs = c.revertSpec;
      detailLines.push('Revert ' + (rs.sectionLabel || rs.sectionSelector) + ' -> ' + (rs.roundLabel || rs.roundId));
    }
    if (Array.isArray(c.tunerChanges) && c.tunerChanges.length) {
      for (const tc of c.tunerChanges.slice(0, 4)) detailLines.push(tc.target + ' ' + tc.property + ': ' + tc.before + ' -> ' + tc.after + (tc.token ? ' [' + tc.token + ']' : ''));
      if (c.tunerChanges.length > 4) detailLines.push('+' + (c.tunerChanges.length - 4) + ' more change(s)');
    }
    if (Array.isArray(c.copyChanges) && c.copyChanges.length) {
      for (const cc of c.copyChanges.slice(0, 2)) {
        const b = truncatePreview(cc.before, 120);
        const a = truncatePreview(cc.after, 120);
        detailLines.push('"' + b + '" -> "' + a + '"');
      }
    }
    if (c.text) detailLines.push(c.text);
    return detailLines.join('\n') || (Array.isArray(c.tags) ? c.tags.join(', ') : '');
  };

  const buildNoteRepliesEl = (c) => {
    if (!Array.isArray(c.replies) || !c.replies.length) return null;
    const wrap = document.createElement('div');
    wrap.className = 'note-replies';
    for (const r of c.replies) {
      const text = String(r?.text || '').trim();
      if (!text) continue;
      const author = r?.author === 'owner' ? 'owner' : 'agent';
      const item = document.createElement('div');
      item.className = 'note-reply';
      item.dataset.author = author;
      const who = document.createElement('span');
      who.className = 'note-reply__author';
      who.textContent = author === 'owner' ? 'You' : 'Agent';
      const body = document.createElement('span');
      body.className = 'note-reply__text';
      body.textContent = text;
      item.append(who, body);
      wrap.appendChild(item);
    }
    return wrap.childElementCount ? wrap : null;
  };

  const selectResolvedLastRound = (store) => {
    const all = Array.isArray(store?.comments) ? store.comments : [];
    const closed = all.filter((c) => c.status === 'resolved' || c.status === 'dismissed');
    if (!closed.length) return [];
    const lastSentMs = store?.lastSentAt ? Date.parse(store.lastSentAt) : 0;
    const lastVarMs = store?.lastVariantRequestAt ? Date.parse(store.lastVariantRequestAt) : 0;
    let picked = [];
    if (lastSentMs > 0) {
      picked = closed.filter((c) => (Date.parse(c.updatedAt || c.createdAt || '') || 0) >= lastSentMs);
    }
    if (!picked.length && lastVarMs > 0) {
      picked = closed.filter((c) => (Date.parse(c.updatedAt || c.createdAt || '') || 0) >= lastVarMs);
    }
    if (!picked.length) {
      picked = closed.slice(-12);
    }
    return picked.slice().sort((a, b) => (Date.parse(b.updatedAt || b.createdAt || '') || 0) - (Date.parse(a.updatedAt || a.createdAt || '') || 0));
  };

  let roundStatusTimer = 0;
  let roundStatusMeta = { state: 'idle', startMs: 0, lastActivityMs: 0, agentListening: false, sentWithoutListener: false, hasActivity: false, directApprove: false, resolveMs: null };

  const formatElapsedMmSs = (ms) => {
    const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return mins + ':' + String(secs).padStart(2, '0');
  };

  const formatShortDuration = (ms) => {
    const totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    if (totalSec < 60) return totalSec + 's';
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return mins + 'm ' + secs + 's';
  };

  const syncRoundElapsedTick = () => {
    const { state, startMs, lastActivityMs, agentListening, sentWithoutListener, hasActivity, directApprove, resolveMs } = roundStatusMeta;
    const isActive = state === 'working' || state === 'waiting';
    if (!isActive || !startMs) {
      if (state === 'done' && Number.isFinite(resolveMs)) {
        if (sendStatusElapsed) {
          sendStatusElapsed.textContent = '· ' + formatShortDuration(resolveMs);
          sendStatusElapsed.hidden = false;
        }
      } else if (sendStatusElapsed) {
        sendStatusElapsed.hidden = true;
        sendStatusElapsed.textContent = '';
      }
      if (roundStatusElapsed) { roundStatusElapsed.hidden = true; roundStatusElapsed.textContent = ''; }
      if (sendStatusHint) {
        if (state === 'done' && directApprove && sentWithoutListener && !hasActivity) {
          sendStatusHint.textContent = agentListening
            ? 'Agent is ready now, but started after you sent · click Send review again or ask your agent to run list.'
            : 'No agent waiting when you sent · run npm run design:review -- wait or tell your agent to run design:review -- list.';
          sendStatusHint.hidden = false;
        } else {
          sendStatusHint.hidden = true;
          sendStatusHint.textContent = '';
        }
      }
      return;
    }
    const now = Date.now();
    const elapsedText = '· ' + formatElapsedMmSs(now - startMs);
    if (sendStatusElapsed) {
      sendStatusElapsed.textContent = elapsedText;
      sendStatusElapsed.hidden = false;
    }
    if (roundStatusElapsed) {
      roundStatusElapsed.textContent = elapsedText;
      roundStatusElapsed.hidden = false;
    }
    if (sendStatusHint) {
      const quietMs = Math.max(0, now - (lastActivityMs || startMs));
      if (state === 'waiting' && sentWithoutListener && !hasActivity) {
        sendStatusHint.textContent = agentListening
          ? 'Agent is ready now, but started after you sent · click Send review again or ask your agent to run list.'
          : 'No agent waiting when you sent · run npm run design:review -- wait or tell your agent to run design:review -- list.';
        sendStatusHint.hidden = false;
      } else if (quietMs > 60_000) {
        const quietMins = Math.max(1, Math.floor(quietMs / 60_000));
        sendStatusHint.textContent = state === 'working'
          ? ('Quiet for ' + quietMins + 'm+ · agent may still be editing files or running checks; check terminal if stuck.')
          : ('Quiet for ' + quietMins + 'm+ · waiting for agent pickup; verify design:review -- wait is running.');
        sendStatusHint.hidden = false;
      } else {
        sendStatusHint.hidden = true;
        sendStatusHint.textContent = '';
      }
    }
  };

  const renderRoundStatus = (store) => {
    const s = store || lastStore;
    const agentListening = s?.agentListening === true;
    if (agentListenerEl && agentListenerText) {
      agentListenerEl.dataset.listening = String(agentListening);
      agentListenerText.textContent = agentListening ? 'Agent ready' : 'No agent waiting';
      agentListenerEl.title = agentListening
        ? 'Agent wait listener is active and will pick up Send immediately'
        : 'No wait listener active · start npm run design:review -- wait so your agent picks up feedback immediately';
    }
    if (dockSend) {
      dockSend.dataset.agentListening = String(agentListening);
      dockSend.title = agentListening
        ? 'Agent ready · review queued changes and send to agent'
        : 'No agent waiting · run npm run design:review -- wait before sending';
    }
    if (!sendStatusEl && !roundStatusEl) return;
    const all = Array.isArray(s?.comments) ? s.comments : [];
    const lastSentMs = s?.lastSentAt ? Date.parse(s.lastSentAt) : 0;
    const lastVarMs = s?.lastVariantRequestAt ? Date.parse(s.lastVariantRequestAt) : 0;
    const regularOpen = all.filter((c) => c.kind !== 'doubt' && c.status !== 'resolved' && c.status !== 'dismissed');
    const sentOpen = regularOpen.filter((c) => isCommentDispatched(c, lastSentMs));
    const ackedCount = sentOpen.filter((c) => c.status === 'acknowledged').length;
    const scopedOpenStarts = sentOpen
      .map((c) => Date.parse(c.sentAt || '') || 0)
      .filter((ms) => ms > 0);
    const hasNewerScopedDispatch = lastVarMs > lastSentMs
      && sentOpen.length > 0
      && scopedOpenStarts.length === sentOpen.length
      && scopedOpenStarts.every((ms) => ms > lastSentMs);
    const scopedStartMs = hasNewerScopedDispatch ? Math.min(...scopedOpenStarts) : 0;
    const resolvedSinceSend = hasNewerScopedDispatch
      ? all.filter((c) => c.kind !== 'doubt'
        && c.variantDecision?.action !== 'discard'
        && (c.status === 'resolved' || c.status === 'dismissed')
        && (Date.parse(c.updatedAt || '') || 0) >= scopedStartMs
        && (Date.parse(c.sentAt || '') || 0) >= scopedStartMs)
      : (lastSentMs > 0
        ? all.filter((c) => c.kind !== 'doubt'
          && c.variantDecision?.action !== 'discard'
          && (c.status === 'resolved' || c.status === 'dismissed')
          && (Date.parse(c.updatedAt || '') || 0) >= lastSentMs
          && Math.max(Date.parse(c.createdAt || '') || 0, Date.parse(c.reopenedAt || '') || 0) <= lastSentMs)
        : []);
    const doneCount = resolvedSinceSend.length;
    const totalRound = sentOpen.length + doneCount;
    const sentDoubts = lastSentMs > 0
      ? all.filter((c) => c.kind === 'doubt' && c.status !== 'resolved' && c.status !== 'dismissed' && c.resolution?.choice && (Date.parse(c.resolution.resolvedAt || c.updatedAt || '') || 0) <= lastSentMs).length
      : 0;
    const sentLearnings = lastSentMs > 0
      ? (s?.learnings || []).filter((l) => l.status !== 'proposed' && l.status !== 'applied' && (Date.parse(l.decidedAt || l.updatedAt || '') || 0) <= lastSentMs).length
      : 0;
    const sentRetirements = lastSentMs > 0
      ? (s?.retirements || []).filter((r) => r.status === 'open' && (Date.parse(r.createdAt || '') || 0) <= lastSentMs).length
      : 0;
    const sentAssumptions = lastSentMs > 0
      ? (s?.assumptionDecisions || []).filter((a) => (a.status === 'confirmed' || a.status === 'rejected') && (Date.parse(a.decidedAt || a.updatedAt || '') || 0) <= lastSentMs).length
      : 0;
    const sentDecisions = sentDoubts + sentLearnings + sentRetirements + sentAssumptions;

    const { totalUnsent } = computeUnsentSummary(s);
    const hasUnsentDrafts = totalUnsent > 0;

    let state = 'idle';
    let bannerText = '';
    let pillText = '';
    let titleText = '';

    if (sentOpen.length > 0 && (ackedCount > 0 || doneCount > 0)) {
      state = 'working';
      bannerText = 'Agent working (' + doneCount + '/' + totalRound + ')';
      pillText = bannerText;
      titleText = doneCount + ' resolved, ' + ackedCount + ' in progress of ' + totalRound + ' sent notes.';
    } else if (sentOpen.length > 0) {
      state = 'waiting';
      bannerText = 'Sent · waiting for agent (' + sentOpen.length + ' ' + (sentOpen.length === 1 ? 'note' : 'notes') + ')';
      pillText = 'Sent · waiting for agent';
      titleText = sentOpen.length + ' sent note(s) waiting for agent pickup.';
    } else if (doneCount > 0 && !hasUnsentDrafts) {
      state = 'done';
      bannerText = 'Round complete · ' + doneCount + ' resolved';
      pillText = doneCount + ' resolved';
      titleText = 'All ' + doneCount + ' note(s) from the last round have been handled. Expand Resolved last round to inspect.';
    } else if (sentDecisions > 0) {
      state = 'waiting';
      bannerText = 'Sent · waiting for agent (' + sentDecisions + ' ' + (sentDecisions === 1 ? 'decision' : 'decisions') + ')';
      pillText = 'Sent · waiting for agent';
      titleText = sentDecisions + ' sent review decision(s) waiting for agent pickup.';
    } else if (!hasUnsentDrafts && lastSentMs > 0 && (s?.direction || (s?.mark !== null && s?.mark !== undefined) || s?.sendNote)) {
      const dirLabels = { approve: 'Approved', on_track: 'On track', refine: 'Refine', rethink: 'Rethink' };
      const parts = [];
      if (s.direction) parts.push(dirLabels[s.direction] || s.direction);
      if (s.mark !== null && s.mark !== undefined) parts.push(s.mark + '/10');
      state = s.direction === 'approve' ? 'done' : 'waiting';
      bannerText = s.direction === 'approve'
        ? ('Sent · ' + (parts.join(' · ') || 'Approved'))
        : ('Sent · waiting for agent' + (parts.length ? ' (' + parts.join(' · ') + ')' : ''));
      pillText = s.direction === 'approve' ? 'Sent · Approved' : 'Sent · waiting for agent';
      titleText = 'Review verdict sent to agent.';
    }

    const activeDispatchedStarts = sentOpen
      .map((c) => Date.parse(c.sentAt || c.createdAt || '') || 0)
      .filter((n) => n > 0);
    const roundStartMs = hasNewerScopedDispatch
      ? scopedStartMs
      : (lastSentMs || lastVarMs || (activeDispatchedStarts.length ? Math.min(...activeDispatchedStarts) : 0));
    const activityObj = s?.agentActivity && typeof s.agentActivity === 'object' ? s.agentActivity : null;
    const activityMs = activityObj?.updatedAt ? (Date.parse(activityObj.updatedAt) || 0) : 0;
    const activityMsg = activityObj?.message && (!roundStartMs || activityMs >= roundStartMs) ? String(activityObj.message) : '';
    const noteUpdateMsList = [...sentOpen, ...resolvedSinceSend]
      .map((c) => Date.parse(c.updatedAt || c.sentAt || c.createdAt || '') || 0)
      .filter((n) => n > 0);
    const lastActivityMs = Math.max(roundStartMs, activityMs, ...(noteUpdateMsList.length ? noteUpdateMsList : [0]));

    if (sendStatusStep) {
      if ((state === 'working' || state === 'waiting') && activityMsg) {
        sendStatusStep.textContent = activityMsg;
        sendStatusStep.title = activityMsg;
        sendStatusStep.hidden = false;
      } else {
        sendStatusStep.textContent = '';
        sendStatusStep.hidden = true;
      }
    }

    const sentWithoutListener = !hasNewerScopedDispatch
      && lastSentMs > 0
      && s?.lastSendHadListener === false;
    const directApprove = state === 'done' && doneCount === 0 && s?.direction === 'approve';
    const resolveMs = state === 'done'
      && s?.turnaround?.sentAt
      && s?.lastSentAt
      && s.turnaround.sentAt === s.lastSentAt
      && Number.isFinite(s.turnaround.sendToResolveMs)
      ? s.turnaround.sendToResolveMs
      : null;
    roundStatusMeta = { state, startMs: roundStartMs, lastActivityMs, agentListening, sentWithoutListener, hasActivity: Boolean(activityMsg), directApprove, resolveMs };
    if (roundStatusTimer) {
      window.clearInterval(roundStatusTimer);
      roundStatusTimer = 0;
    }
    if ((state === 'working' || state === 'waiting') && roundStartMs > 0) {
      roundStatusTimer = window.setInterval(syncRoundElapsedTick, 1000);
    }

    if (sendStatusEl && sendStatusText) {
      if (state === 'idle') {
        sendStatusEl.hidden = true;
        sendStatusEl.dataset.state = 'idle';
      } else {
        sendStatusEl.dataset.state = state;
        sendStatusText.textContent = bannerText;
        sendStatusEl.title = titleText;
        sendStatusEl.hidden = false;
      }
    }
    if (roundStatusEl && roundStatusText) {
      const remixPillVisible = Boolean(remixPendingEl && !remixPendingEl.hidden);
      if (state === 'idle' || remixPillVisible) {
        roundStatusEl.hidden = true;
      } else {
        roundStatusEl.dataset.state = state;
        roundStatusText.textContent = pillText;
        roundStatusEl.title = titleText;
        roundStatusEl.hidden = false;
      }
    }
    syncRoundElapsedTick();
  };

  const renderResolvedLastRound = (store, regularOpen, openDoubts) => {
    if (!resolvedRoundSection || !resolvedRoundList) return;
    const items = selectResolvedLastRound(store);
    if (!items.length) {
      resolvedRoundSection.hidden = true;
      resolvedRoundList.innerHTML = '';
      if (resolvedRoundCount) resolvedRoundCount.textContent = '0';
      return;
    }
    resolvedRoundSection.hidden = false;
    if (resolvedRoundTitle) resolvedRoundTitle.textContent = 'Resolved last round';
    if (resolvedRoundCount) resolvedRoundCount.textContent = String(items.length);
    if (!resolvedUserToggled) {
      const shouldOpen = regularOpen.length === 0 && openDoubts.length === 0;
      if (resolvedRoundSection.open !== shouldOpen) {
        resolvedRoundSection.dataset.autoToggle = '1';
        resolvedRoundSection.open = shouldOpen;
      }
    }
    resolvedRoundList.innerHTML = '';
    for (const c of items) {
      const card = document.createElement('div');
      card.className = 'note-card note-card--resolved';
      card.dataset.commentId = c.id || '';
      card.dataset.kind = c.kind || 'element';
      card.dataset.lifecycle = c.status;

      const meta = document.createElement('div');
      meta.className = 'note-meta';
      const isSharedNote = c.kind === 'site' || c.scope === 'shared' || c.page === '*';
      const sel = document.createElement('span');
      sel.className = 'note-sel';
      sel.textContent = (isSharedNote ? 'Shared · ' : '') + (c.sectionLabel || c.label || c.selector || 'element');
      const badges = document.createElement('span');
      badges.className = 'note-badges';
      const kindInfo = formatNoteKindBadge(c);
      if (kindInfo) {
        const kb = document.createElement('span');
        kb.className = 'note-kind';
        kb.dataset.kind = kindInfo.kind;
        kb.textContent = kindInfo.label;
        badges.appendChild(kb);
      }
      const st = document.createElement('span');
      st.className = 'note-status';
      st.dataset.lifecycle = c.status;
      st.textContent = c.status === 'dismissed' ? 'Dismissed' : 'Resolved';
      badges.appendChild(st);
      meta.append(sel, badges);

      const origText = buildNoteDetailText(c);
      const body = document.createElement('div');
      body.className = 'note-text';
      body.textContent = origText;

      const replies = Array.isArray(c.replies) ? c.replies.filter((r) => String(r?.text || '').trim()) : [];
      const resolutionBox = document.createElement('div');
      resolutionBox.className = 'note-resolution';
      if (replies.length) {
        const latest = replies[replies.length - 1];
        resolutionBox.textContent = latest.text;
      } else {
        resolutionBox.textContent = c.status === 'dismissed' ? 'Dismissed' : 'Resolved';
      }

      const acts = document.createElement('div');
      acts.className = 'note-actions';
      if (!isSharedNote && c.selector && c.selector !== ':root' && c.selector !== 'region' && c.selector !== 'main' && c.selector !== 'site') {
        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button'; jumpBtn.className = 'btn btn--sm btn--ghost'; jumpBtn.textContent = 'Jump';
        jumpBtn.addEventListener('click', () => postToFrame(activeFrame(), {
          type: 'baseline-review:cmd',
          action: 'jump-section',
          selector: c.selector,
          commentId: c.id,
          ...(Number.isFinite(c.scrollY) ? { scrollY: c.scrollY } : {}),
        }));
        acts.appendChild(jumpBtn);
      }
      const reopenBtn = document.createElement('button');
      reopenBtn.type = 'button'; reopenBtn.className = 'btn btn--sm btn--ghost'; reopenBtn.textContent = 'Reopen';
      reopenBtn.addEventListener('click', async () => {
        await fetch('/__review/comments/' + encodeURIComponent(c.id), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'open' }) });
        loadNotes();
      });
      acts.appendChild(reopenBtn);

      card.append(meta);
      if (origText) card.appendChild(body);
      card.appendChild(resolutionBox);
      if (replies.length > 1) {
        const earlier = buildNoteRepliesEl({ replies: replies.slice(0, -1) });
        if (earlier) card.appendChild(earlier);
      }
      card.appendChild(acts);
      resolvedRoundList.appendChild(card);
    }
  };

  const renderNotes = (store) => {
    if (store && typeof store === 'object') {
      if (lastStore && Number.isInteger(store.revision) && Number.isInteger(lastStore.revision) && store.revision < lastStore.revision) {
        return;
      }
      lastStore = store;
    }
    renderLearningsPanel(lastStore);
    if (reviewContext) renderHarnessContext(reviewContext);
    settledSections = Array.isArray(lastStore?.settledSections) ? lastStore.settledSections : [];
    storedRounds = Array.isArray(lastStore?.rounds) ? lastStore.rounds : [];
    renderSettledDna();
    if (orderCurrent.length) renderOrderList();
    syncRoundsUi();
    if (viewMode === 'site' && siteRoutes.length) updateSiteCarryButtons();
    const all = Array.isArray(store?.comments) ? store.comments : [];
    cachedComments = all;
    const open = all.filter((c) => c.status !== 'resolved' && c.status !== 'dismissed');
    const openDoubts = open.filter((c) => c.kind === 'doubt');
    const regularOpen = open.filter((c) => c.kind !== 'doubt');
    renderDoubts(openDoubts);
    const lastSentMs = store?.lastSentAt ? Date.parse(store.lastSentAt) : 0;
    const unsent = regularOpen.filter((c) => c.status === 'open' && !isCommentDispatched(c, lastSentMs)).length;
    dockCount.textContent = String(open.length);
    dockUnsent.textContent = String(unsent);
    dockUnsent.hidden = unsent === 0;
    dockSend.dataset.hasUnsent = String(unsent > 0);
    sendMeta.textContent = unsent > 0 ? unsent + ' unsent' : (open.length + ' sent');
    notesList.innerHTML = '';
    renderResolvedLastRound(lastStore || store, regularOpen, openDoubts);
    if (allVariants.length) renderVariantBar();
    if (!regularOpen.length) {
      const hasResolved = selectResolvedLastRound(lastStore || store).length > 0;
      notesList.innerHTML = openDoubts.length
        ? '<div class="empty-hint">No open owner notes. Answer the reviewer doubts above, then click Send review.</div>'
        : (hasResolved
          ? '<div class="empty-hint">All notes from the last round are resolved. Review what changed below or pin new feedback.</div>'
          : '<div class="empty-hint">No open notes yet. Use Comment to pin feedback on any element or region.</div>');
      renderSendManifest({ syncStatus: false });
      renderRoundStatus(lastStore || store);
      return;
    }
    for (const c of regularOpen.slice().reverse()) {
      const lifecycle = classifyNoteLifecycle(c, lastSentMs);
      const card = document.createElement('div');
      card.className = 'note-card';
      card.dataset.commentId = c.id || '';
      card.dataset.kind = c.kind || 'element';
      card.dataset.lifecycle = lifecycle.key;
      const meta = document.createElement('div');
      meta.className = 'note-meta';
      const isSharedNote = c.kind === 'site' || c.scope === 'shared' || c.page === '*';
      const sel = document.createElement('span');
      sel.className = 'note-sel';
      sel.textContent = (isSharedNote ? 'Shared · ' : '') + (c.sectionLabel || c.label || c.selector || 'element');
      const badges = document.createElement('span');
      badges.className = 'note-badges';
      const kindInfo = formatNoteKindBadge(c);
      if (kindInfo) {
        const kb = document.createElement('span');
        kb.className = 'note-kind';
        kb.dataset.kind = kindInfo.kind;
        kb.textContent = kindInfo.label;
        badges.appendChild(kb);
      }
      const st = document.createElement('span');
      st.className = 'note-status';
      st.dataset.lifecycle = lifecycle.key;
      st.textContent = lifecycle.label;
      badges.appendChild(st);
      meta.append(sel, badges);

      const noteGround = c.targetGround || c.insertSpec?.targetGround || '';
      const body = document.createElement('div');
      body.className = 'note-text';
      body.textContent = buildNoteDetailText(c);

      const repliesEl = buildNoteRepliesEl(c);

      let tagsWrap = null;
      const hasPills = Boolean((Array.isArray(c.tags) && c.tags.length) || noteGround || c.promoteToBlock === true);
      if (hasPills) {
        tagsWrap = document.createElement('div');
        tagsWrap.className = 'pill-grid';
        if (c.promoteToBlock === true) {
          const cmsPill = document.createElement('span');
          cmsPill.className = 'note-pill note-pill--cms';
          cmsPill.textContent = 'CMS block';
          tagsWrap.appendChild(cmsPill);
        }
        if (noteGround) {
          const gMatch = (reviewContext?.grounds || []).find((g) => g.name.toLowerCase() === noteGround.toLowerCase());
          const gPill = document.createElement('span');
          gPill.className = 'note-pill note-pill--ground';
          const dot = document.createElement('span');
          dot.className = 'ground-swatch';
          dot.setAttribute('aria-hidden', 'true');
          dot.style.background = gMatch?.bg || (noteGround === 'dark' ? '#18181b' : '#a1a1aa');
          const txt = document.createElement('span');
          txt.textContent = 'Ground: ' + (gMatch?.label || noteGround);
          gPill.append(dot, txt);
          tagsWrap.appendChild(gPill);
        }
        for (const t of Array.isArray(c.tags) ? c.tags : []) {
          const pill = document.createElement('span');
          pill.className = 'wcag-badge wcag-large';
          pill.textContent = t;
          tagsWrap.appendChild(pill);
        }
      }

      const acts = document.createElement('div');
      acts.className = 'note-actions';
      if (!isSharedNote && c.selector && c.selector !== ':root' && c.selector !== 'region' && c.selector !== 'main' && c.selector !== 'site') {
        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button'; jumpBtn.className = 'btn btn--sm btn--ghost'; jumpBtn.textContent = 'Jump';
        jumpBtn.addEventListener('click', () => postToFrame(activeFrame(), {
          type: 'baseline-review:cmd',
          action: 'jump-section',
          selector: c.selector,
          commentId: c.id,
          ...(Number.isFinite(c.scrollY) ? { scrollY: c.scrollY } : {}),
        }));
        acts.appendChild(jumpBtn);
      }
      const disBtn = document.createElement('button');
      disBtn.type = 'button'; disBtn.className = 'btn btn--sm btn--ghost'; disBtn.textContent = 'Dismiss';
      disBtn.addEventListener('click', async () => {
        await fetch('/__review/comments/' + encodeURIComponent(c.id), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'dismissed' }) });
        if (c.kind === 'copy' && Array.isArray(c.copyChanges) && c.copyChanges.length) {
          for (const cc of c.copyChanges) {
            if (cc.selector && typeof cc.before === 'string') {
              for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-copy-preview', selector: cc.selector, text: cc.before });
            }
          }
        }
        loadNotes();
      });
      const resBtn = document.createElement('button');
      resBtn.type = 'button'; resBtn.className = 'btn btn--sm btn--ghost'; resBtn.textContent = 'Resolve';
      resBtn.addEventListener('click', async () => {
        await fetch('/__review/comments/' + encodeURIComponent(c.id), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'resolved' }) });
        loadNotes();
      });
      acts.append(disBtn, resBtn);
      card.append(meta, body);
      if (c.kind === 'compass' && c.compassSpec?.tokens) {
        const swWrap = document.createElement('div');
        swWrap.className = 'compass-note-swatches';
        for (const tokKey of ['--color-page', '--color-surface', '--color-text', '--color-action']) {
          const val = c.compassSpec.tokens[tokKey];
          if (!val) continue;
          const sw = document.createElement('span');
          sw.className = 'compass-swatch';
          sw.style.background = val;
          sw.title = tokKey + ': ' + val;
          swWrap.appendChild(sw);
        }
        if (swWrap.childElementCount) card.appendChild(swWrap);
      }
      if (c.kind === 'motion' && c.motionSpec && Array.isArray(c.motionSpec.frames) && c.motionSpec.frames.length) {
        const strip = document.createElement('div');
        strip.className = 'motion-filmstrip';
        strip.setAttribute('aria-label', 'Captured 5-frame motion filmstrip');
        for (const fr of c.motionSpec.frames) {
          const fBtn = document.createElement('button');
          fBtn.type = 'button';
          fBtn.className = 'motion-frame-btn';
          fBtn.dataset.pinned = String(Boolean(fr.pinned));
          fBtn.dataset.framePct = String(fr.progressPct);
          fBtn.title = 'Scrub to ' + fr.progressPct + '%' + (fr.pinned ? ' (pinned frame)' : '');
          if (fr.capture) {
            const img = document.createElement('img');
            img.src = '/__review/captures/' + encodeURIComponent(fr.capture.split('/').pop());
            img.alt = 'Frame at ' + fr.progressPct + '% scroll';
            img.loading = 'lazy';
            fBtn.appendChild(img);
          } else {
            const ph = document.createElement('span');
            ph.className = 'motion-frame-placeholder';
            ph.textContent = (fr.pinned ? '★ ' : '') + fr.progressPct + '%';
            fBtn.appendChild(ph);
          }
          const lbl = document.createElement('span');
          lbl.className = 'motion-frame-lbl';
          lbl.textContent = (fr.pinned ? '★' : '') + fr.progressPct + '%';
          fBtn.appendChild(lbl);
          fBtn.addEventListener('click', () => {
            if (typeof scrubToPercent !== 'function') return;
            if (compassMode) setCompassMode(false);
            if (remixCompareMode) setRemixCompareMode(false);
            if (roundCompareMode) setRoundCompareMode(false);
            if (viewMode !== 'page') setViewMode('page');
            motionScrubberOverride = true;
            if (typeof syncMotionScrubberVisibility === 'function') syncMotionScrubberVisibility();
            if (c.page && c.page !== (lastPath || '/')) {
              pendingScrubPct = fr.progressPct;
              navigateTo(c.page);
              return;
            }
            scrubToPercent(fr.progressPct, { broadcast: true });
          });
          strip.appendChild(fBtn);
        }
        card.appendChild(strip);
      }
      if (repliesEl) card.appendChild(repliesEl);
      if (tagsWrap) card.appendChild(tagsWrap);
      card.appendChild(acts);
      notesList.appendChild(card);
    }
    renderSendManifest({ syncStatus: false });
    renderRoundStatus(lastStore || store);
    if (allVariants.length) renderVariantBar();
  };

  const loadNotes = async () => {
    try {
      const res = await fetch('/__review/comments', { cache: 'no-store' });
      if (!res.ok) return;
      const store = await res.json();
      renderNotes(store);
      updatePendingIndicator(lastStore || store);
    } catch {}
  };

  const updatePendingIndicator = (store) => {
    if (pendingTimer) { clearInterval(pendingTimer); pendingTimer = 0; }
    const list = Array.isArray(store?.comments) ? store.comments : [];
    const lastSentMs = store?.lastSentAt ? Date.parse(store.lastSentAt) : 0;
    const candidates = list.filter((c) => (c.kind === 'remix' || c.kind === 'insert') && (c.status === 'open' || c.status === 'acknowledged'));
    if (!candidates.length) {
      remixPendingEl.hidden = true;
      delete remixPendingEl.dataset.commentId;
      delete remixPendingEl.dataset.kind;
      delete remixPendingEl.dataset.decision;
      renderRoundStatus(store);
      return;
    }
    const classify = (c) => {
      if (c.status === 'acknowledged') return 'active';
      return isCommentDispatched(c, lastSentMs) ? 'waiting' : 'queued';
    };
    const reversed = candidates.slice().reverse();
    const pending = reversed.find((c) => classify(c) === 'active')
      || reversed.find((c) => classify(c) === 'queued')
      || reversed[0];
    const state = classify(pending);
    const vd = pending.variantDecision && typeof pending.variantDecision === 'object' ? pending.variantDecision : null;
    const isInsert = pending.kind === 'insert' || vd?.mode === 'insert';
    const rawLabel = isInsert
      ? (pending.insertSpec?.sectionType || String(pending.sectionLabel || pending.label || 'section').trim())
      : String(pending.sectionLabel || pending.label || '').trim();
    const remixCleanLabel = rawLabel.replace(/^remix\s+/i, '').trim();
    const remixSubject = rawLabel ? (/^remix\b/i.test(rawLabel) ? rawLabel : ('Remix ' + rawLabel)) : 'Remix';
    const keyUpper = vd?.key ? String(vd.key).toUpperCase() : '';
    let subject = isInsert ? rawLabel : remixSubject;
    let activePrefix = isInsert ? ('Adding ' + rawLabel + '...') : ('Remixing ' + (remixCleanLabel || 'section') + '...');
    if (vd?.action === 'keep') {
      const anchor = String(pending.sectionLabel || pending.label || 'section').trim();
      subject = isInsert
        ? ('Keep insert ' + (keyUpper ? keyUpper + ' ' : '') + '(' + anchor + ')')
        : ('Keep ' + (keyUpper ? keyUpper + ' ' : '') + '(' + anchor + ')');
      activePrefix = isInsert
        ? ('Promoting insert ' + (keyUpper || anchor) + '...')
        : ('Promoting ' + (keyUpper || anchor) + '...');
    } else if (vd?.action === 'iterate') {
      const anchor = String(pending.sectionLabel || pending.label || 'section').trim();
      subject = isInsert ? ('Iterate insert (' + anchor + ')') : ('Iterate ' + anchor);
      activePrefix = isInsert ? ('Iterating insert...') : ('Iterating ' + anchor + '...');
    }

    remixPendingEl.dataset.state = state;
    remixPendingEl.dataset.kind = pending.kind;
    remixPendingEl.dataset.commentId = pending.id || '';
    if (vd?.action) remixPendingEl.dataset.decision = vd.action;
    else delete remixPendingEl.dataset.decision;

    if (state === 'queued') {
      remixPendingText.textContent = 'Queued: ' + subject + ' (Send)';
      remixPendingEl.title = 'Queued locally. Click to open Send and deliver to agent.';
      remixPendingEl.hidden = false;
      renderRoundStatus(store);
      return;
    }
    if (state === 'waiting') {
      remixPendingText.textContent = 'Waiting: ' + subject;
      remixPendingEl.title = 'Sent to agent. Waiting for agent pickup. Click to view in Notes.';
      remixPendingEl.hidden = false;
      renderRoundStatus(store);
      return;
    }
    const started = Date.parse(pending.updatedAt || pending.createdAt || '') || Date.now();
    const tick = () => {
      const sec = Math.max(0, Math.floor((Date.now() - started) / 1000));
      const m = Math.floor(sec / 60);
      const s = String(sec % 60).padStart(2, '0');
      remixPendingText.textContent = activePrefix;
      remixPendingEl.title = 'Agent is working on this request (' + m + ':' + s + '). Click to view in Notes.';
    };
    tick();
    remixPendingEl.hidden = false;
    pendingTimer = setInterval(tick, 1000);
    renderRoundStatus(store);
  };
  if (remixPendingEl) {
    remixPendingEl.addEventListener('click', () => {
      if (remixPendingEl.dataset.state === 'queued') {
        selectTab('notes');
        renderSendManifest();
        window.setTimeout(() => {
          const sc = document.getElementById('send-card');
          if (sc) sc.scrollIntoView({ behavior: 'smooth', block: 'end' });
          sendMark.focus();
        }, 40);
      } else {
        selectTab('notes');
      }
    });
  }

  const checkPendingFromStore = async () => {
    try {
      const res = await fetch('/__review/comments', { cache: 'no-store' });
      if (!res.ok) return;
      const store = await res.json();
      renderNotes(store);
      updatePendingIndicator(lastStore || store);
    } catch {}
  };

  try {
    const es = new EventSource('/__review/events');
    es.addEventListener('variants', () => loadVariants());
    es.addEventListener('progress', (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (lastStore && (!Number.isInteger(data.revision) || !Number.isInteger(lastStore.revision) || data.revision >= lastStore.revision)) {
          lastStore = { ...lastStore, agentActivity: data.agentActivity || null };
          renderRoundStatus(lastStore);
        }
      } catch {}
    });
    es.addEventListener('store', (ev) => {
      try {
        const store = JSON.parse(ev.data);
        renderNotes(store);
        updatePendingIndicator(lastStore || store);
        for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-store', store });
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
          for (const item of siteRoutes) updateSiteCardBadges(item.path);
        }
      } catch {
        checkPendingFromStore();
      }
    });
  } catch {}
  checkPendingFromStore();

  // Inspect popover controls
  const stateFocus = document.getElementById('state-focus');
  const stateDetailsOpen = document.getElementById('state-details-open');
  const stateDetailsClose = document.getElementById('state-details-close');
  const stateClear = document.getElementById('state-clear');
  let stateFocusOn = false;
  const broadcastState = (patch) => {
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
    for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'state-preview', state: patch });
  };
  stateFocus.addEventListener('click', () => {
    stateFocusOn = !stateFocusOn;
    stateFocus.setAttribute('aria-pressed', String(stateFocusOn));
    broadcastState({ focusRings: stateFocusOn });
  });
  stateDetailsOpen.addEventListener('click', () => broadcastState({ details: 'open' }));
  stateDetailsClose.addEventListener('click', () => broadcastState({ details: 'close' }));
  stateClear.addEventListener('click', () => {
    stateFocusOn = false;
    stateFocus.setAttribute('aria-pressed', 'false');
    broadcastState({ focusRings: false, details: 'close' });
    if (typeof stopScrubberPlay === 'function') stopScrubberPlay();
    if (typeof setScrubberMotionSpeed === 'function') setScrubberMotionSpeed(1);
    for (const f of allPreviewFrames()) {
      postToFrame(f, { type: 'baseline-review:cmd', action: 'guides', enabled: false });
      postToFrame(f, { type: 'baseline-review:cmd', action: 'pause-motion', enabled: false });
      postToFrame(f, { type: 'baseline-review:cmd', action: 'reduced-motion', enabled: false });
    }
    for (const cmd of ['guides', 'pause-motion', 'reduced-motion']) {
      const b = document.querySelector('[data-cmd="' + cmd + '"]');
      if (b) b.setAttribute('aria-pressed', 'false');
    }
    setStressPreset('real');
  });

  const applyDockState = (s) => {
    if (!s || typeof s !== 'object') return;
    const sseDot = document.getElementById('sse-dot');
    if (sseDot && s.sseStatus) sseDot.dataset.sse = s.sseStatus;
    let activeToolSeen = false;
    for (const [cmd, key] of [['pick', 'pickMode'], ['remix', 'remixMode'], ['copy-edit', 'copyMode'], ['pause-motion', 'motionPaused'], ['reduced-motion', 'reducedMotion'], ['guides', 'guidesOn']]) {
      const btn = document.querySelector('[data-cmd="' + cmd + '"]');
      if (!btn || !(key in s)) continue;
      const isTool = cmd === 'pick' || cmd === 'remix' || cmd === 'copy-edit';
      let val = Boolean(s[key]);
      if (isTool) {
        if (val && activeToolSeen) val = false;
        else if (val) activeToolSeen = true;
      }
      btn.setAttribute('aria-pressed', String(val));
    }
    if ('motionPaused' in s) scrubberMotionPaused = Boolean(s.motionPaused);
    syncRemixEmpty();
  };

  // Feature #7: Live Photography Focal-Point & Real-Pixel Contrast Inspector (contextual)
  const focalCard = document.getElementById('focal-card');
  const focalCardTitle = document.getElementById('focal-card-title');
  const focalCompBadge = document.getElementById('focal-comp-badge');
  const focalCloseBtn = document.getElementById('focal-close');
  const focalPad = document.getElementById('focal-pad');
  const focalPadImg = document.getElementById('focal-pad-img');
  const focalPadDot = document.getElementById('focal-pad-dot');
  const focalCoord = document.getElementById('focal-coord');
  const focalFitNote = document.getElementById('focal-fit-note');
  const focalX = document.getElementById('focal-x');
  const focalXVal = document.getElementById('focal-x-val');
  const focalY = document.getElementById('focal-y');
  const focalYVal = document.getElementById('focal-y-val');
  const focalPresetBtns = Array.from(document.querySelectorAll('[data-focal-preset]'));
  const focalContrastStatus = document.getElementById('focal-contrast-status');
  const focalScrimWarn = document.getElementById('focal-scrim-warn');
  const focalContrastList = document.getElementById('focal-contrast-list');
  const focalResetBtn = document.getElementById('focal-reset');
  const focalSaveBtn = document.getElementById('focal-save');

  let focalState = null;
  const focalContrastByPane = new Map();

  const disarmFocalPick = ({ clearHint = true } = {}) => {
    if (inspectFocalBtn) inspectFocalBtn.setAttribute('aria-pressed', 'false');
    for (const f of allPreviewFrames()) {
      postToFrame(f, { type: 'baseline-review:cmd', action: 'focal-pick', enabled: false });
    }
    if (clearHint && modeHint && /photo|focal/i.test(modeHint.textContent || '')) {
      setModeHint('');
    }
  };

  const clearAllSelections = () => {
    clearWindowSelection(window);
    for (const f of allPreviewFrames()) clearWindowSelection(f.contentWindow);
  };

  const closeFocalInspector = ({ resetStyles = false } = {}) => {
    disarmFocalPick();
    clearAllSelections();
    focalState = null;
    focalContrastByPane.clear();
    if (focalCard) focalCard.hidden = true;
    for (const f of allPreviewFrames()) {
      postToFrame(f, { type: 'baseline-review:cmd', action: 'clear-focal', reset: Boolean(resetStyles) });
    }
  };

  const renderFocalContrast = () => {
    if (!focalContrastStatus || !focalScrimWarn || !focalContrastList) return;
    const entries = Array.from(focalContrastByPane.entries());
    focalContrastList.innerHTML = '';
    if (!entries.length) {
      focalContrastStatus.textContent = 'Checking…';
      delete focalContrastStatus.dataset.level;
      focalScrimWarn.hidden = true;
      return;
    }
    const allItems = [];
    let anyTainted = false;
    let anyLoading = false;
    let taintedReason = '';
    for (const [paneName, info] of entries) {
      const c = info?.contrast;
      if (!c) continue;
      if (c.loading) {
        anyLoading = true;
        continue;
      }
      if (c.tainted || c.status === 'tainted') {
        anyTainted = true;
        if (!taintedReason && c.reason) taintedReason = c.reason;
        continue;
      }
      if (Array.isArray(c.items)) {
        for (const it of c.items) {
          allItems.push({ ...it, pane: it.pane || paneName, vpWidth: info?.viewport?.width || null });
        }
      }
    }
    if (anyLoading && !allItems.length && !anyTainted) {
      focalContrastStatus.textContent = 'Loading…';
      delete focalContrastStatus.dataset.level;
      focalScrimWarn.hidden = true;
      const msg = document.createElement('div');
      msg.className = 'size';
      msg.textContent = 'Waiting for image to finish loading…';
      focalContrastList.appendChild(msg);
      return;
    }
    if (anyTainted && !allItems.length) {
      focalContrastStatus.textContent = 'CORS blocked';
      focalContrastStatus.dataset.level = 'tainted';
      focalScrimWarn.hidden = true;
      const msg = document.createElement('div');
      msg.className = 'size';
      msg.style.color = '#fcd34d';
      msg.textContent = taintedReason || 'Cross-origin image blocked pixel sampling (CORS). Focal-point positioning still updates live.';
      focalContrastList.appendChild(msg);
      return;
    }
    if (!allItems.length) {
      focalContrastStatus.textContent = 'No overlay text';
      focalContrastStatus.dataset.level = 'ok';
      focalScrimWarn.hidden = true;
      const msg = document.createElement('div');
      msg.className = 'size';
      msg.textContent = 'No text overlaps this photograph at the current viewport(s).';
      focalContrastList.appendChild(msg);
      return;
    }
    const failing = allItems.filter((it) => it.needsScrim || it.level === 'FAIL');
    const worst = Math.min(...allItems.map((it) => Number(it.minRatio) || 0));
    if (failing.length) {
      focalContrastStatus.textContent = 'Scrim needed · ' + worst.toFixed(2) + ':1';
      focalContrastStatus.dataset.level = 'warn';
      const first = failing[0];
      const paneTag = first.pane === 'desktop' ? '1440px' : (first.pane === 'phone' ? '390px' : '');
      focalScrimWarn.textContent = 'Scrim needed: <' + first.label + '>' + (paneTag ? ' @ ' + paneTag : '') + ' hits ' + first.minRatio.toFixed(2) + ':1 (< ' + first.threshold.toFixed(1) + ':1 WCAG AA). Add or darken scrim behind overlay text.';
      focalScrimWarn.hidden = false;
    } else {
      focalContrastStatus.textContent = 'Pass · ' + worst.toFixed(2) + ':1';
      focalContrastStatus.dataset.level = 'ok';
      focalScrimWarn.hidden = true;
    }
    for (const it of allItems.slice(0, 6)) {
      const row = document.createElement('div');
      row.className = 'focal-contrast-row';
      row.dataset.level = it.level;
      const left = document.createElement('div');
      left.className = 'focal-contrast-row__left';
      const sw = document.createElement('span');
      sw.className = 'focal-swatch-pair';
      sw.style.background = it.sampleHex || '#18181b';
      sw.style.color = it.textHex || '#ffffff';
      sw.textContent = 'Aa';
      sw.title = (it.textHex || '') + ' on ' + (it.sampleHex || '');
      const txt = document.createElement('span');
      txt.className = 'focal-contrast-row__txt';
      const paneSuffix = dualMode ? (' [' + (it.pane === 'phone' ? '390' : '1440') + ']') : '';
      txt.textContent = it.label + paneSuffix + (it.text ? ' · ' + it.text : '');
      txt.title = txt.textContent;
      left.append(sw, txt);
      const right = document.createElement('div');
      right.className = 'focal-contrast-row__right';
      const ratioEl = document.createElement('span');
      ratioEl.className = 'size';
      ratioEl.textContent = Number(it.minRatio).toFixed(2) + ':1';
      const badge = document.createElement('span');
      const bCls = it.level === 'AAA' ? 'wcag-aaa' : (it.level === 'AA' ? 'wcag-aa' : (it.level === 'AA Lg' ? 'wcag-large' : 'wcag-fail'));
      badge.className = 'wcag-badge ' + bCls;
      badge.textContent = it.level;
      right.append(ratioEl, badge);
      row.append(left, right);
      focalContrastList.appendChild(row);
    }
  };

  const renderFocalInspector = () => {
    if (!focalCard || !focalState) return;
    focalCard.hidden = false;
    if (focalCardTitle) {
      focalCardTitle.textContent = focalState.label || focalState.selector || 'Photo';
      focalCardTitle.title = focalState.selector || '';
    }
    if (focalCompBadge) focalCompBadge.textContent = focalState.component || 'img';
    if (focalPad) {
      if (focalState.naturalWidth > 0 && focalState.naturalHeight > 0) {
        const natRatio = Math.max(0.75, Math.min(2.2, focalState.naturalWidth / focalState.naturalHeight));
        focalPad.style.aspectRatio = natRatio.toFixed(3);
      } else {
        focalPad.style.aspectRatio = '';
      }
    }
    if (focalPadImg) {
      const padSrc = focalState.resolvedSrc || focalState.src || '';
      if (padSrc && focalPadImg.getAttribute('src') !== padSrc) {
        focalPadImg.src = padSrc;
      }
    }
    if (focalPadDot) {
      focalPadDot.style.left = focalState.x + '%';
      focalPadDot.style.top = focalState.y + '%';
    }
    if (focalCoord) focalCoord.textContent = 'focus="' + focalState.x + '% ' + focalState.y + '%"';
    if (focalFitNote) {
      focalFitNote.textContent = focalState.objectFit && focalState.objectFit !== 'cover'
        ? ('fit: ' + focalState.objectFit)
        : (dualMode ? 'Synced 1440 + 390' : 'Live');
    }
    if (focalX) focalX.value = String(focalState.x);
    if (focalXVal) focalXVal.textContent = focalState.x + '%';
    if (focalY) focalY.value = String(focalState.y);
    if (focalYVal) focalYVal.textContent = focalState.y + '%';
    for (const pb of focalPresetBtns) {
      const parts = String(pb.dataset.focalPreset || '').split(',').map(Number);
      const isMatch = parts.length === 2 && parts[0] === focalState.x && parts[1] === focalState.y;
      pb.setAttribute('aria-pressed', String(isMatch));
    }
    renderFocalContrast();
  };

  const broadcastFocalUpdate = (x, y, { excludeFrame = null } = {}) => {
    if (!focalState) return;
    const cx = Math.max(0, Math.min(100, Math.round(Number(x))));
    const cy = Math.max(0, Math.min(100, Math.round(Number(y))));
    focalState.x = cx;
    focalState.y = cy;
    renderFocalInspector();
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
    for (const f of targets) {
      if (!f || f === excludeFrame) continue;
      postToFrame(f, {
        type: 'baseline-review:cmd',
        action: 'apply-focal',
        selector: focalState.selector,
        hostSelector: focalState.hostSelector || '',
        src: focalState.src || '',
        resolvedSrc: focalState.resolvedSrc || '',
        imgIndex: focalState.imgIndex,
        x: cx,
        y: cy,
        focus: cx + '% ' + cy + '%',
      });
    }
  };

  const armFocalPick = () => {
    closePops();
    const next = inspectFocalBtn?.getAttribute('aria-pressed') !== 'true';
    if (!next) {
      disarmFocalPick();
      return;
    }
    if (viewMode === 'site' || roundCompareMode || remixCompareMode) {
      setMode({ dual: dualMode, compare: compareMode, full: fullMode });
    }
    for (const other of ['pick', 'remix', 'copy-edit']) {
      const ob = document.querySelector('[data-cmd="' + other + '"]');
      if (ob) ob.setAttribute('aria-pressed', 'false');
    }
    if (tunePickBtn) tunePickBtn.setAttribute('aria-pressed', 'false');
    if (inspectFocalBtn) inspectFocalBtn.setAttribute('aria-pressed', 'true');
    setModeHint('Click any photo for focal point & contrast · Esc exits');
    const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
    for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'focal-pick', enabled: true });
  };

  if (inspectFocalBtn) inspectFocalBtn.addEventListener('click', armFocalPick);
  if (focalCloseBtn) focalCloseBtn.addEventListener('click', () => closeFocalInspector({ resetStyles: false }));
  if (focalX) focalX.addEventListener('input', () => broadcastFocalUpdate(Number(focalX.value), focalState ? focalState.y : 50));
  if (focalY) focalY.addEventListener('input', () => broadcastFocalUpdate(focalState ? focalState.x : 50, Number(focalY.value)));
  for (const pb of focalPresetBtns) {
    pb.addEventListener('click', () => {
      clearAllSelections();
      const parts = String(pb.dataset.focalPreset || '50,50').split(',').map(Number);
      if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        broadcastFocalUpdate(parts[0], parts[1]);
      }
    });
  }
  if (focalPad) {
    let padDragging = false;
    const updatePad = (e) => {
      if (!focalState) return;
      const r = focalPad.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const nx = Math.max(0, Math.min(100, Math.round(((e.clientX - r.left) / r.width) * 100)));
      const ny = Math.max(0, Math.min(100, Math.round(((e.clientY - r.top) / r.height) * 100)));
      broadcastFocalUpdate(nx, ny);
    };
    focalPad.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      clearAllSelections();
      padDragging = true;
      try { focalPad.setPointerCapture(e.pointerId); } catch {}
      updatePad(e);
    });
    focalPad.addEventListener('pointermove', (e) => {
      if (!padDragging) return;
      e.preventDefault();
      updatePad(e);
    });
    const stopPad = (e) => {
      if (!padDragging) return;
      padDragging = false;
      try { focalPad.releasePointerCapture(e.pointerId); } catch {}
    };
    focalPad.addEventListener('pointerup', stopPad);
    focalPad.addEventListener('pointercancel', stopPad);
    focalPad.addEventListener('keydown', (e) => {
      if (!focalState) return;
      const step = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft') { e.preventDefault(); broadcastFocalUpdate(focalState.x - step, focalState.y); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); broadcastFocalUpdate(focalState.x + step, focalState.y); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); broadcastFocalUpdate(focalState.x, focalState.y - step); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); broadcastFocalUpdate(focalState.x, focalState.y + step); }
    });
  }
  if (focalResetBtn) {
    focalResetBtn.addEventListener('click', () => {
      if (!focalState) return;
      const m = /^(\d+)%\s+(\d+)%$/.exec(String(focalState.beforeFocus || '50% 50%'));
      const bx = m ? Number(m[1]) : 50;
      const by = m ? Number(m[2]) : 50;
      broadcastFocalUpdate(bx, by);
    });
  }
  if (focalSaveBtn) {
    focalSaveBtn.addEventListener('click', async () => {
      if (!focalState) return;
      clearAllSelections();
      focalSaveBtn.disabled = true;
      focalSaveBtn.textContent = 'Saving…';
      try {
        const items = [];
        let anyTainted = false;
        for (const [paneName, info] of focalContrastByPane.entries()) {
          const c = info?.contrast;
          if (!c) continue;
          if (c.tainted || c.status === 'tainted') { anyTainted = true; continue; }
          if (Array.isArray(c.items)) {
            for (const it of c.items) items.push({ ...it, pane: it.pane || paneName });
          }
        }
        const needsScrim = items.some((it) => it.needsScrim || it.level === 'FAIL');
        const worstRatio = items.length ? Math.round(Math.min(...items.map((it) => Number(it.minRatio) || 0)) * 100) / 100 : undefined;
        const contrastPayload = {
          status: anyTainted && !items.length ? 'tainted' : (!items.length ? 'no-overlay' : (needsScrim ? 'warn' : 'ok')),
          tainted: anyTainted && !items.length,
          needsScrim,
          ...(worstRatio !== undefined ? { worstRatio } : {}),
          items: items.slice(0, 8),
        };
        const focusCoordStr = focalState.x + '% ' + focalState.y + '%';
        const res = await fetch('/__review/comments', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            kind: 'focal',
            page: focalState.route || lastPath || '/',
            selector: focalState.selector,
            label: focalState.label || focalState.component || 'Photo',
            ...(focalState.sectionSelector ? { sectionSelector: focalState.sectionSelector } : {}),
            ...(focalState.sectionLabel ? { sectionLabel: focalState.sectionLabel } : {}),
            ...(focalState.source ? { source: focalState.source } : {}),
            ...(focalState.box ? { box: focalState.box } : {}),
            ...(stressPreset !== 'real' ? { stressPreset } : {}),
            focalSpec: {
              focus: focusCoordStr,
              x: focalState.x,
              y: focalState.y,
              beforeFocus: focalState.beforeFocus || '50% 50%',
              component: focalState.component || 'img',
              src: focalState.src || '',
              hostSelector: focalState.hostSelector || '',
              contrast: contrastPayload,
            },
            text: 'Set focus="' + focusCoordStr + '" on ' + (focalState.component || 'img') + (needsScrim ? ' — scrim needed behind overlay text' : ''),
          }),
        });
        if (res.ok) {
          clearAllSelections();
          focalSaveBtn.textContent = 'Saved ✓';
          await loadNotes();
          clearAllSelections();
          setTimeout(() => { focalSaveBtn.textContent = 'Save focal note'; focalSaveBtn.disabled = false; }, 1200);
        } else {
          focalSaveBtn.textContent = 'Failed';
          setTimeout(() => { focalSaveBtn.textContent = 'Save focal note'; focalSaveBtn.disabled = false; }, 1200);
        }
      } catch {
        focalSaveBtn.textContent = 'Failed';
        setTimeout(() => { focalSaveBtn.textContent = 'Save focal note'; focalSaveBtn.disabled = false; }, 1200);
      }
    });
  }

  // Feature #1: Visual Taste Compass (4-up live thumbnail matrix + 2D taste pad + plain nudges)
  const COMPASS_NUDGE_DEFS = [
    { id: 'warmer', label: 'Warmer', opposite: 'cooler' },
    { id: 'cooler', label: 'Cooler', opposite: 'warmer' },
    { id: 'tighter', label: 'Tighter', opposite: 'more-air' },
    { id: 'more-air', label: 'More air', opposite: 'tighter' },
    { id: 'bolder-type', label: 'Bolder type', opposite: 'quieter-type' },
    { id: 'quieter-type', label: 'Quieter type', opposite: 'bolder-type' },
    { id: 'higher-contrast', label: 'Higher contrast', opposite: 'softer-contrast' },
    { id: 'softer-contrast', label: 'Softer contrast', opposite: 'higher-contrast' },
    { id: 'sharper-edges', label: 'Sharper edges', opposite: 'softer-corners' },
    { id: 'softer-corners', label: 'Softer corners', opposite: 'sharper-edges' },
  ];
  const compassState = {
    x: 50, // 0 Quiet <-> 100 Expressive
    y: 50, // 0 Editorial <-> 100 Architectural
    spread: 28,
    step: 1,
    selectedIdx: 0,
    nudges: new Set(),
    lineage: [],
    candidates: [],
  };
  let cancelCompassDrag = () => false;

  const hslToHex = (h, s, l) => {
    const hn = ((Number(h) % 360) + 360) % 360;
    const sn = Math.max(0, Math.min(100, Number(s))) / 100;
    const ln = Math.max(0, Math.min(100, Number(l))) / 100;
    const c = (1 - Math.abs(2 * ln - 1)) * sn;
    const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    const m = ln - c / 2;
    let r = 0, g = 0, b = 0;
    if (hn < 60) { r = c; g = x; b = 0; }
    else if (hn < 120) { r = x; g = c; b = 0; }
    else if (hn < 180) { r = 0; g = c; b = x; }
    else if (hn < 240) { r = 0; g = x; b = c; }
    else if (hn < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }
    const toHex = (v) => Math.max(0, Math.min(255, Math.round((v + m) * 255))).toString(16).padStart(2, '0');
    return '#' + toHex(r) + toHex(g) + toHex(b);
  };
  const rgbToHue = (hex) => {
    const rgb = hexToRgb(hex);
    if (!rgb) return null;
    const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const d = max - min;
    if (d < 0.02) return null;
    let h = 0;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return Math.round(((h * 60) + 360) % 360);
  };
  const pickCompassFonts = (isArch) => {
    const opts = Array.isArray(reviewContext?.fontOptions) ? reviewContext.fontOptions : [];
    const primaryFamily = (display) => String(display || '').split(',')[0].replace(/["']/g, '').trim();
    const isSerifFamily = (fam) => /serif|garamond|newsreader|fraunces|playfair|instrument|lora|merriweather|baskerville|crimson|bodoni|cormorant|georgia|iowan|caslon|minion/i.test(fam);
    const isSansFamily = (fam) => !isSerifFamily(fam) && /grotesk|grotesque|sans|inter|space|mono|helvetica|syne|manrope|plus jakarta|dm sans|archivo|geist|outfit|sora|work sans|ibm plex/i.test(fam);
    const editorialOpt = opts.find((o) => {
      const fam = primaryFamily(o?.display);
      return fam && isSerifFamily(fam);
    });
    const archOpt = opts.find((o) => {
      const fam = primaryFamily(o?.display);
      return fam && isSansFamily(fam);
    });
    if (isArch) {
      // Only swap to a sans display face when the site/faces already declare one; never replace
      // an editorial serif display face with a heavy generic system sans fallback.
      return archOpt?.display
        ? { display: archOpt.display, body: archOpt.body || archOpt.display }
        : { display: '', body: '' };
    }
    return editorialOpt?.display
      ? { display: editorialOpt.display, body: editorialOpt.body || 'system-ui, -apple-system, sans-serif' }
      : { display: 'Georgia, "Iowan Old Style", "Times New Roman", serif', body: 'system-ui, -apple-system, sans-serif' };
  };
  const ensureMinContrastHex = (hue, sat, startL, bgHexes, minRatio, lighter, fallbackHex) => {
    const bgs = bgHexes.filter(Boolean);
    const passesAll = (hex) => bgs.every((bg) => (contrastRatio(hex, bg) || 0) >= minRatio);
    let l = Math.round(startL);
    for (let step = 0; step < 32; step++) {
      const clampedL = Math.max(8, Math.min(96, l));
      const cand = hslToHex(hue, sat, clampedL);
      if (passesAll(cand)) return cand;
      if ((lighter && clampedL >= 96) || (!lighter && clampedL <= 8)) break;
      l += lighter ? 3 : -3;
    }
    return fallbackHex;
  };
  const ensureActionPair = (hue, sat, startL, pageHex, isDarkGround, fallbackAction) => {
    let l = Math.round(startL);
    for (let step = 0; step < 32; step++) {
      const clampedL = Math.max(10, Math.min(92, l));
      const cand = hslToHex(hue, sat, clampedL);
      const onDark = contrastRatio('#111114', cand) || 1;
      const onLight = contrastRatio('#ffffff', cand) || 1;
      const bestOn = onDark >= onLight ? '#111114' : '#ffffff';
      const bestOnRatio = Math.max(onDark, onLight);
      if ((contrastRatio(cand, pageHex) || 0) >= 3.2 && bestOnRatio >= 4.7) {
        return { actionHex: cand, onActionHex: bestOn };
      }
      if ((isDarkGround && clampedL >= 92) || (!isDarkGround && clampedL <= 10)) break;
      l += isDarkGround ? 3 : -3;
    }
    const onDark = contrastRatio('#111114', fallbackAction) || 1;
    const onLight = contrastRatio('#ffffff', fallbackAction) || 1;
    return { actionHex: fallbackAction, onActionHex: onDark >= onLight ? '#111114' : '#ffffff' };
  };
  const buildCompassCandidate = (px, py, nudges, slotIdx) => {
    const x = Math.max(0, Math.min(100, Math.round(px)));
    const y = Math.max(0, Math.min(100, Math.round(py)));
    const energy = (x - 50) / 50; // -1 Quiet .. +1 Expressive
    const arch = (y - 50) / 50;   // -1 Editorial .. +1 Architectural
    const baseActionHue = rgbToHue(moodInitialBaseline.colors['--color-action'] || moodBaseline.colors['--color-action']);

    const warmShift = (nudges.has('warmer') ? -20 : 0) + (nudges.has('cooler') ? 24 : 0);
    const contrastBoost = (nudges.has('higher-contrast') ? 1 : 0) - (nudges.has('softer-contrast') ? 1 : 0);
    // Distinct slot-indexed micro-offsets keep all 4 cards visibly distinct even after multi-step convergence.
    const slotLShift = [-4, -1, 2, 5][slotIdx % 4] || 0;
    const slotHueShift = [-14, 12, -8, 16][slotIdx % 4] || 0;

    // Distinct ground archetypes across quadrants + continuous (x, y) shifts inside every quadrant.
    const isDarkGround = (x >= 56 && y >= 54) || (slotIdx === 3 && x >= 44 && y >= 44);
    const isWarmEditorial = y < 50;
    let groundHue = isWarmEditorial ? (38 - energy * 8 + slotHueShift * 0.4) : (214 + energy * 10 + slotHueShift * 0.5);
    if (nudges.has('warmer')) groundHue = 30 + slotHueShift * 0.35;
    else if (nudges.has('cooler')) groundHue = 220 + slotHueShift * 0.35;

    let pageHex;
    let surfaceHex;
    let borderHex;
    let textHex;
    let mutedHex;
    let actionHex;
    let onActionHex;
    let linkHex;
    let toneWord = '';

    if (isDarkGround) {
      const baseDarkL = Math.max(6, Math.min(20, Math.round(12 - (x - 60) * 0.06 - (y - 60) * 0.04 + slotLShift - contrastBoost * 2)));
      const darkS = Math.max(8, Math.min(28, Math.round((isWarmEditorial ? 15 : 17) + (x - 50) * 0.1 + (slotIdx % 2 ? 4 : -2))));
      pageHex = hslToHex(groundHue, darkS, baseDarkL);
      surfaceHex = hslToHex(groundHue, darkS + 3, baseDarkL + 7);
      borderHex = hslToHex(groundHue, darkS + 1, baseDarkL + 18);
      textHex = contrastBoost < 0 ? '#e7e5e4' : '#f8f6f1';
      mutedHex = ensureMinContrastHex(groundHue, 6, 70, [pageHex, surfaceHex], 4.8, true, '#d4d4d8');
      const actHue = ((baseActionHue ?? (isWarmEditorial ? 24 : 38)) + warmShift + slotHueShift + Math.round((x - 50) * 0.4) + 360) % 360;
      const actS = Math.min(88, 74 + Math.round(Math.max(0, energy) * 12));
      const actL = Math.max(48, Math.min(64, Math.round(55 + slotLShift * 0.9)));
      ({ actionHex, onActionHex } = ensureActionPair(actHue, actS, actL, pageHex, true, '#f59e0b'));
      linkHex = ensureMinContrastHex(actHue, Math.min(90, actS), Math.max(66, actL + 12), [pageHex, surfaceHex], 4.8, true, '#f8f6f1');
      toneWord = baseDarkL <= 8 ? 'obsidian ink' : (baseDarkL <= 11 ? 'darkroom ink' : (baseDarkL <= 14 ? 'charcoal slate' : 'graphite dusk'));
    } else if (isWarmEditorial && x >= 52) {
      // Expressive Editorial: rich warm parchment / stone tonal ground varying smoothly with (x, y)
      const toneL = Math.max(83, Math.min(96, Math.round(92 - (x - 52) * 0.12 + (50 - y) * 0.04 + slotLShift + contrastBoost * 3)));
      const toneS = Math.max(10, Math.min(36, Math.round((nudges.has('cooler') ? 12 : 22) + (x - 50) * 0.22)));
      pageHex = hslToHex(34 + warmShift * 0.3 + slotHueShift * 0.4, toneS, toneL);
      surfaceHex = hslToHex(34 + warmShift * 0.3 + slotHueShift * 0.4, Math.min(40, toneS + 5), Math.max(76, toneL - 6));
      borderHex = hslToHex(30, 18, Math.max(66, toneL - 16));
      textHex = contrastBoost > 0 ? '#110f0d' : '#1c1917';
      mutedHex = ensureMinContrastHex(30, 8, 34, [pageHex, surfaceHex], 4.8, false, '#292524');
      const actHue = ((baseActionHue ?? 12) + warmShift + slotHueShift * 1.2 + Math.round((y - 25) * 0.5) + 360) % 360;
      ({ actionHex, onActionHex } = ensureActionPair(actHue, 68, Math.max(32, Math.min(44, Math.round(38 + slotLShift))), pageHex, false, '#1c1917'));
      linkHex = ensureMinContrastHex(actHue, 68, 34, [pageHex, surfaceHex], 4.8, false, '#1c1917');
      toneWord = toneL <= 87 ? 'ochre parchment' : (toneL >= 93 ? 'bright linen' : 'warm parchment');
    } else if (!isWarmEditorial) {
      // Quiet Architectural: crisp gallery alabaster to cool stone ground varying smoothly with (x, y)
      const lightL = Math.max(88, Math.min(99, Math.round(97 - (x * 0.08) + slotLShift + contrastBoost * 2.5)));
      const lightS = Math.max(6, Math.min(22, Math.round((nudges.has('warmer') ? 12 : 10) + (y - 50) * 0.16)));
      pageHex = hslToHex(214 + warmShift * 0.35 + slotHueShift * 0.45, lightS, lightL);
      surfaceHex = hslToHex(214 + warmShift * 0.35 + slotHueShift * 0.45, lightS + 3, Math.max(82, lightL - 5));
      borderHex = hslToHex(215, 14, Math.max(70, lightL - 18));
      textHex = contrastBoost > 0 ? '#09090b' : '#18181b';
      mutedHex = ensureMinContrastHex(220, 6, 36, [pageHex, surfaceHex], 4.8, false, '#27272a');
      const actHue = ((baseActionHue ?? 220) + warmShift + slotHueShift * 1.2 + Math.round((x - 25) * 0.5) + 360) % 360;
      const actS = Math.min(82, 64 + Math.round(Math.max(0, arch) * 14));
      ({ actionHex, onActionHex } = ensureActionPair(actHue, actS, Math.max(32, Math.min(44, Math.round(38 + slotLShift))), pageHex, false, '#18181b'));
      linkHex = ensureMinContrastHex(actHue, actS, 36, [pageHex, surfaceHex], 4.8, false, '#18181b');
      toneWord = lightL <= 92 ? 'cool stone' : (lightL >= 97 ? 'crisp alabaster' : 'gallery light');
    } else {
      // Quiet Editorial: calm warm paper varying smoothly from ivory to cream/oatmeal
      const paperL = Math.max(89, Math.min(99, Math.round(97 - (x * 0.07) - (y * 0.04) + slotLShift + contrastBoost * 2.5)));
      const paperS = Math.max(8, Math.min(28, Math.round((nudges.has('cooler') ? 9 : 17) + (x * 0.14))));
      pageHex = hslToHex(40 + warmShift * 0.3 + slotHueShift * 0.4, paperS, paperL);
      surfaceHex = hslToHex(40 + warmShift * 0.3 + slotHueShift * 0.4, paperS + 2, Math.max(82, paperL - 5));
      borderHex = hslToHex(38, 14, Math.max(72, paperL - 16));
      textHex = '#23201c';
      mutedHex = ensureMinContrastHex(36, 8, 36, [pageHex, surfaceHex], 4.8, false, '#292524');
      const actHue = ((baseActionHue ?? 162) + warmShift + slotHueShift * 1.3 + Math.round((y - 25) * 0.6) + 360) % 360;
      ({ actionHex, onActionHex } = ensureActionPair(actHue, 46, Math.max(28, Math.min(40, Math.round(33 + slotLShift))), pageHex, false, '#23201c'));
      linkHex = ensureMinContrastHex(actHue, 50, 32, [pageHex, surfaceHex], 4.8, false, '#23201c');
      toneWord = paperL <= 92 ? 'oatmeal paper' : (paperL >= 97 ? 'ivory paper' : 'warm paper');
    }

    // Guarantee WCAG AA/AAA text/page legibility
    let ratio = contrastRatio(textHex, pageHex) || 7;
    if (ratio < 7 && !isDarkGround) {
      textHex = '#111114';
      ratio = contrastRatio(textHex, pageHex) || 12;
    } else if (ratio < 7 && isDarkGround) {
      textHex = '#fafaf9';
      ratio = contrastRatio(textHex, pageHex) || 12;
    }

    let displayScale = 1.0 + energy * 0.18 + (isWarmEditorial ? 0.03 : 0);
    if (nudges.has('bolder-type')) displayScale += 0.1;
    if (nudges.has('quieter-type')) displayScale -= 0.09;
    displayScale = Math.max(0.82, Math.min(1.32, Math.round(displayScale * 100) / 100));

    let rhythmScale = 1.04 - arch * 0.14 - energy * 0.04;
    if (nudges.has('tighter')) rhythmScale -= 0.12;
    if (nudges.has('more-air')) rhythmScale += 0.14;
    rhythmScale = Math.max(0.74, Math.min(1.34, Math.round(rhythmScale * 100) / 100));

    let radiusPx = Math.round(Math.max(0, 14 - y * 0.14 - Math.max(0, energy) * 3));
    if (nudges.has('sharper-edges')) radiusPx = 0;
    if (nudges.has('softer-corners')) radiusPx = Math.max(radiusPx, 18);
    radiusPx = Math.max(0, Math.min(28, radiusPx));

    const fontSpec = pickCompassFonts(!isWarmEditorial);
    const hasExplicitSansFace = Boolean(!isWarmEditorial && fontSpec?.display);
    // Keep display weights refined (500–700 max) instead of crushing headlines into 800-weight bricks.
    let displayWeight = isWarmEditorial
      ? (x >= 55 ? 600 : 500)
      : (hasExplicitSansFace ? (x >= 55 ? 700 : 600) : (x >= 55 ? 600 : 500));
    if (nudges.has('bolder-type')) displayWeight = Math.min(700, displayWeight + 100);
    if (nudges.has('quieter-type')) displayWeight = Math.max(400, displayWeight - 100);
    const displayTracking = !isWarmEditorial ? (x >= 55 ? '-0.02em' : '-0.015em') : (x >= 55 ? '-0.01em' : '0em');

    const quadrant = (x >= 50 ? 'Expressive' : 'Quiet') + ' ' + (y >= 50 ? 'Architectural' : 'Editorial');
    const edgeWord = radiusPx <= 2 ? 'sharp edges' : (radiusPx >= 12 ? 'soft corners' : 'tailored corners');
    const typeWord = isWarmEditorial ? 'editorial serif' : (hasExplicitSansFace ? 'crisp sans' : 'refined display');
    const summary = toneWord + ' · ' + typeWord + ' · ' + edgeWord;
    const tokens = {
      '--color-page': pageHex,
      '--color-surface': surfaceHex,
      '--color-border': borderHex,
      '--color-text': textHex,
      '--color-muted': mutedHex,
      '--color-action': actionHex,
      '--color-on-action': onActionHex,
      '--color-link': linkHex,
    };
    const cleanFontSpec = fontSpec && (fontSpec.display || fontSpec.body) ? fontSpec : undefined;
    const moodPayload = {
      compass: true,
      colors: tokens,
      displayScale,
      rhythmScale,
      radiusPx,
      displayWeight,
      displayTracking,
      ...(cleanFontSpec ? { fontSpec: cleanFontSpec } : {}),
    };
    return {
      slotIdx,
      x,
      y,
      quadrant,
      label: quadrant,
      toneWord,
      summary,
      tokens,
      displayScale,
      rhythmScale,
      radiusPx,
      displayWeight,
      displayTracking,
      fontSpec: cleanFontSpec,
      contrast: Math.round(ratio * 100) / 100,
      moodPayload,
    };
  };

  const computeCompassCandidates = () => {
    const cx = compassState.x;
    const cy = compassState.y;
    const d = compassState.spread;
    const coords = [
      [Math.max(4, cx - d), Math.max(4, cy - d)],
      [Math.min(96, cx + d), Math.max(4, cy - d)],
      [Math.max(4, cx - d), Math.min(96, cy + d)],
      [Math.min(96, cx + d), Math.min(96, cy + d)],
    ];
    const list = coords.map(([px, py], idx) => buildCompassCandidate(px, py, compassState.nudges, idx));
    // When zoomed into one quadrant on Step 2+, qualify duplicate quadrant names so all 4 cards stay distinguishable.
    const counts = new Map();
    for (const c of list) counts.set(c.quadrant, (counts.get(c.quadrant) || 0) + 1);
    const seenLabels = new Set();
    const dirTags = ['calmer · editorial', 'bolder · editorial', 'calmer · crisp', 'bolder · deep'];
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if ((counts.get(c.quadrant) || 0) > 1) {
        let candidateLabel = c.toneWord ? (c.quadrant + ' · ' + c.toneWord) : (c.quadrant + ' · ' + dirTags[i % 4]);
        if (seenLabels.has(candidateLabel)) {
          candidateLabel = c.quadrant + ' · ' + dirTags[i % 4];
        }
        c.label = candidateLabel;
      }
      seenLabels.add(c.label);
    }
    compassState.candidates = list;
  };

  const scaleCompassPreview = (wrap) => {
    if (!wrap) return;
    const ifr = wrap.querySelector('iframe');
    if (!ifr) return;
    const availW = Math.max(160, wrap.clientWidth);
    const availH = Math.max(140, wrap.clientHeight);
    const scale = Math.min(1, availW / compassWidth);
    const rawH = Math.max(480, Math.round(availH / Math.max(0.12, scale)));
    const scaledW = compassWidth * scale;
    ifr.style.width = compassWidth + 'px';
    ifr.style.height = rawH + 'px';
    ifr.style.left = Math.max(0, Math.floor((availW - scaledW) / 2)) + 'px';
    ifr.style.transform = 'scale(' + scale.toFixed(4) + ')';
  };

  const syncCompassWinnerUi = () => {
    const chosen = compassState.candidates[compassState.selectedIdx] || compassState.candidates[0];
    if (!chosen) return;
    if (compassWinnerName) compassWinnerName.textContent = chosen.label;
    if (compassWinnerDesc) {
      const nudgeList = Array.from(compassState.nudges);
      compassWinnerDesc.textContent = chosen.summary + (nudgeList.length ? (' · ' + nudgeList.join(', ')) : '');
    }
    if (compassWinnerWcag) {
      const r = chosen.contrast || 7;
      compassWinnerWcag.hidden = false;
      compassWinnerWcag.className = 'wcag-badge ' + (r >= 7 ? 'wcag-aaa' : (r >= 4.5 ? 'wcag-aa' : 'wcag-fail'));
      compassWinnerWcag.textContent = (r >= 7 ? 'AAA ' : (r >= 4.5 ? 'AA ' : 'FAIL ')) + r.toFixed(1) + ':1';
    }
    if (compassWinnerSwatches) {
      compassWinnerSwatches.innerHTML = '';
      for (const k of ['--color-page', '--color-surface', '--color-text', '--color-action']) {
        const sw = document.createElement('span');
        sw.className = 'compass-swatch';
        sw.style.background = chosen.tokens[k];
        sw.title = k + ': ' + chosen.tokens[k];
        compassWinnerSwatches.appendChild(sw);
      }
    }
    if (compassGrid) {
      for (const card of compassGrid.querySelectorAll('.compass-card')) {
        const idx = Number(card.dataset.compassIdx);
        const sel = idx === compassState.selectedIdx;
        card.dataset.selected = String(sel);
        const selBtn = card.querySelector('[data-compass-select]');
        if (selBtn) {
          selBtn.setAttribute('aria-pressed', String(sel));
          selBtn.textContent = sel ? 'Selected' : 'Select';
        }
      }
    }
  };

  const syncCompassPadUi = () => {
    if (compassPuck) {
      compassPuck.style.left = compassState.x + '%';
      compassPuck.style.top = compassState.y + '%';
    }
    if (compassPadRing) {
      const pct = Math.max(16, Math.min(82, compassState.spread * 2));
      compassPadRing.style.left = compassState.x + '%';
      compassPadRing.style.top = compassState.y + '%';
      compassPadRing.style.width = pct + '%';
      compassPadRing.style.height = pct + '%';
    }
    if (compassCoordReadout) {
      compassCoordReadout.textContent = 'Quiet↔Expressive ' + compassState.x + '% · Editorial↔Arch ' + compassState.y + '%';
    }
    if (compassStepLabel) {
      const nudgeCnt = compassState.nudges.size;
      compassStepLabel.textContent = 'Step ' + compassState.step + ' · 4 live directions' + (nudgeCnt ? (' · ' + nudgeCnt + ' nudge' + (nudgeCnt === 1 ? '' : 's')) : '');
    }
    if (compassLineage) {
      compassLineage.textContent = compassState.lineage.length
        ? ('Path: ' + compassState.lineage.slice(-3).join(' → '))
        : 'Click "Closer to that one" on any preview to converge.';
    }
    if (compassClearNudgesBtn) compassClearNudgesBtn.hidden = compassState.nudges.size === 0;
  };

  const pushCompassMoodsToFrames = () => {
    computeCompassCandidates();
    syncCompassPadUi();
    if (!compassGrid) return;
    const cards = compassGrid.querySelectorAll('.compass-card');
    cards.forEach((card, idx) => {
      const cand = compassState.candidates[idx];
      if (!cand) return;
      const titleEl = card.querySelector('.compass-card__title');
      if (titleEl) titleEl.textContent = (idx + 1) + ' · ' + cand.label;
      const footDesc = card.querySelector('.compass-card__desc');
      if (footDesc) footDesc.textContent = cand.summary;
      const swWrap = card.querySelector('.compass-swatches');
      if (swWrap) {
        swWrap.innerHTML = '';
        for (const k of ['--color-page', '--color-surface', '--color-text', '--color-action']) {
          const dot = document.createElement('span');
          dot.className = 'compass-swatch';
          dot.style.background = cand.tokens[k];
          swWrap.appendChild(dot);
        }
      }
      const ifr = card.querySelector('iframe');
      if (ifr) {
        const meta = compassFrames.get(ifr);
        if (meta) meta.candidateIdx = idx;
        postToFrame(ifr, { type: 'baseline-review:cmd', action: 'apply-mood', mood: cand.moodPayload });
      }
    });
    syncCompassWinnerUi();
  };

  const renderCompassNudges = () => {
    if (!compassNudgesEl) return;
    compassNudgesEl.innerHTML = '';
    for (const def of COMPASS_NUDGE_DEFS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip chip--amber';
      btn.dataset.compassNudge = def.id;
      btn.textContent = def.label;
      btn.setAttribute('aria-pressed', String(compassState.nudges.has(def.id)));
      btn.addEventListener('click', () => {
        if (compassState.nudges.has(def.id)) {
          compassState.nudges.delete(def.id);
        } else {
          if (def.opposite) compassState.nudges.delete(def.opposite);
          compassState.nudges.add(def.id);
        }
        renderCompassNudges();
        pushCompassMoodsToFrames();
      });
      compassNudgesEl.appendChild(btn);
    }
  };

  const mountCompassGrid = () => {
    if (!compassGrid) return;
    if (compassResizeObserver) { compassResizeObserver.disconnect(); compassResizeObserver = null; }
    compassFrames.clear();
    compassGrid.innerHTML = '';
    computeCompassCandidates();
    compassResizeObserver = createRafResizeObserver((target) => scaleCompassPreview(target));
    const routeSrc = lastPath || '/';
    for (let idx = 0; idx < 4; idx++) {
      const cand = compassState.candidates[idx];
      const card = document.createElement('article');
      card.className = 'compass-card';
      card.dataset.compassIdx = String(idx);
      card.dataset.selected = String(idx === compassState.selectedIdx);

      const head = document.createElement('div');
      head.className = 'compass-card__head';
      const titleWrap = document.createElement('div');
      titleWrap.className = 'compass-card__title-wrap';
      const titleEl = document.createElement('span');
      titleEl.className = 'compass-card__title';
      titleEl.textContent = (idx + 1) + ' · ' + cand.label;
      titleWrap.appendChild(titleEl);

      const acts = document.createElement('div');
      acts.className = 'compass-card__acts';
      const closerBtn = document.createElement('button');
      closerBtn.type = 'button';
      closerBtn.className = 'btn btn--sm btn--primary';
      closerBtn.dataset.compassCloser = String(idx);
      closerBtn.textContent = 'Closer to that one';
      closerBtn.addEventListener('click', () => {
        const picked = compassState.candidates[idx];
        if (!picked) return;
        compassState.x = Math.round(compassState.x * 0.25 + picked.x * 0.75);
        compassState.y = Math.round(compassState.y * 0.25 + picked.y * 0.75);
        compassState.spread = Math.max(8, Math.round(compassState.spread * 0.68));
        compassState.step += 1;
        compassState.selectedIdx = idx;
        compassState.lineage.push(picked.label);
        pushCompassMoodsToFrames();
      });
      const selBtn = document.createElement('button');
      selBtn.type = 'button';
      selBtn.className = 'btn btn--sm btn--ghost';
      selBtn.dataset.compassSelect = String(idx);
      selBtn.setAttribute('aria-pressed', String(idx === compassState.selectedIdx));
      selBtn.textContent = idx === compassState.selectedIdx ? 'Selected' : 'Select';
      selBtn.addEventListener('click', () => {
        compassState.selectedIdx = idx;
        syncCompassWinnerUi();
      });
      acts.append(closerBtn, selBtn);
      head.append(titleWrap, acts);

      const wrap = document.createElement('div');
      wrap.className = 'compass-card__frame-wrap';
      wrap.addEventListener('click', () => {
        compassState.selectedIdx = idx;
        syncCompassWinnerUi();
      });
      const ifr = document.createElement('iframe');
      ifr.title = 'Taste Compass direction ' + (idx + 1) + ': ' + cand.label;
      ifr.src = routeSrc;
      const meta = {
        candidateIdx: idx,
        initialized: false,
        init: () => {
          meta.initialized = true;
          postToFrame(ifr, { type: 'baseline-review:shell-ready', pane: compassWidth === 390 ? 'phone' : 'desktop', hidePins: true });
          if (stressPreset !== 'real') postToFrame(ifr, { type: 'baseline-review:cmd', action: 'set-stress', preset: stressPreset });
          const curCand = compassState.candidates[meta.candidateIdx];
          if (curCand) postToFrame(ifr, { type: 'baseline-review:cmd', action: 'apply-mood', mood: curCand.moodPayload });
        },
      };
      compassFrames.set(ifr, meta);
      ifr.addEventListener('load', () => {
        meta.init();
        scaleCompassPreview(wrap);
      });
      wrap.appendChild(ifr);
      if (compassResizeObserver) compassResizeObserver.observe(wrap);

      const foot = document.createElement('div');
      foot.className = 'compass-card__foot';
      const swWrap = document.createElement('div');
      swWrap.className = 'compass-swatches';
      for (const k of ['--color-page', '--color-surface', '--color-text', '--color-action']) {
        const dot = document.createElement('span');
        dot.className = 'compass-swatch';
        dot.style.background = cand.tokens[k];
        swWrap.appendChild(dot);
      }
      const desc = document.createElement('span');
      desc.className = 'compass-card__desc';
      desc.textContent = cand.summary;
      foot.append(swWrap, desc);

      card.append(head, wrap, foot);
      compassGrid.appendChild(card);
      window.requestAnimationFrame(() => scaleCompassPreview(wrap));
    }
    renderCompassNudges();
    syncCompassPadUi();
    syncCompassWinnerUi();
  };

  const teardownCompassGrid = () => {
    compassMode = false;
    if (compassResizeObserver) { compassResizeObserver.disconnect(); compassResizeObserver = null; }
    compassFrames.clear();
    if (compassGrid) compassGrid.innerHTML = '';
    if (compassStage) compassStage.hidden = true;
  };

  const setCompassMode = (on) => {
    const enable = Boolean(on);
    if (!enable) {
      if (!compassMode) return;
      teardownCompassGrid();
      setMode({ dual: dualMode, compare: compareMode, full: fullMode });
      return;
    }
    disarmTunePick();
    disarmFocalPick();
    closePops();
    if (activeTab === 'design') selectTab(lastMainTab || 'notes');
    if (typeof stopScrubberPlay === 'function') stopScrubberPlay();
    viewMode = 'page';
    roundCompareMode = false;
    teardownRemixCompareGrid();
    stageFit.hidden = true;
    dualStage.hidden = true;
    if (compareStage) compareStage.hidden = true;
    if (siteStage) siteStage.hidden = true;
    if (roundStage) roundStage.hidden = true;
    compassMode = true;
    if (compassStage) compassStage.hidden = false;
    syncSize();
    mountCompassGrid();
    renderStagingStrips();
  };

  if (compassOpenBtn) compassOpenBtn.addEventListener('click', () => setCompassMode(true));
  if (harnessCompassBtn) harnessCompassBtn.addEventListener('click', () => setCompassMode(true));
  if (compassExitBtn) compassExitBtn.addEventListener('click', () => setCompassMode(false));
  if (compassResetBtn) {
    compassResetBtn.addEventListener('click', () => {
      compassState.x = 50;
      compassState.y = 50;
      compassState.spread = 28;
      compassState.step = 1;
      compassState.selectedIdx = 0;
      compassState.nudges.clear();
      compassState.lineage = [];
      renderCompassNudges();
      pushCompassMoodsToFrames();
    });
  }
  if (compassClearNudgesBtn) {
    compassClearNudgesBtn.addEventListener('click', () => {
      compassState.nudges.clear();
      renderCompassNudges();
      pushCompassMoodsToFrames();
    });
  }
  for (const wb of compassWidthBtns) {
    wb.addEventListener('click', () => {
      const nextW = Number(wb.dataset.compassW) === 390 ? 390 : 1440;
      if (nextW === compassWidth) return;
      compassWidth = nextW;
      for (const b of compassWidthBtns) b.setAttribute('aria-pressed', String(Number(b.dataset.compassW) === compassWidth));
      if (compassMode && compassGrid) {
        for (const wrap of compassGrid.querySelectorAll('.compass-card__frame-wrap')) scaleCompassPreview(wrap);
      }
    });
  }
  if (compassPad) {
    let padDrag = null;
    const setPadFromEvent = (e) => {
      const r = compassPad.getBoundingClientRect();
      const nx = Math.max(5, Math.min(95, Math.round(((e.clientX - r.left) / Math.max(1, r.width)) * 100)));
      const ny = Math.max(5, Math.min(95, Math.round(((e.clientY - r.top) / Math.max(1, r.height)) * 100)));
      compassState.x = nx;
      compassState.y = ny;
      pushCompassMoodsToFrames();
    };
    const endPadDrag = (e, { restore = false } = {}) => {
      if (!padDrag) return false;
      const d = padDrag;
      padDrag = null;
      document.documentElement.style.userSelect = d.prevUserSelect;
      try { compassPad.releasePointerCapture(e?.pointerId ?? d.pointerId); } catch {}
      if (restore) {
        compassState.x = d.startX;
        compassState.y = d.startY;
        pushCompassMoodsToFrames();
      }
      return true;
    };
    cancelCompassDrag = () => endPadDrag(null, { restore: true });
    compassPad.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      padDrag = { pointerId: e.pointerId, startX: compassState.x, startY: compassState.y, prevUserSelect: document.documentElement.style.userSelect };
      document.documentElement.style.userSelect = 'none';
      try { compassPad.setPointerCapture(e.pointerId); } catch {}
      setPadFromEvent(e);
    });
    compassPad.addEventListener('pointermove', (e) => { if (padDrag) setPadFromEvent(e); });
    compassPad.addEventListener('pointerup', (e) => endPadDrag(e));
    compassPad.addEventListener('pointercancel', (e) => endPadDrag(e));
    compassPad.addEventListener('lostpointercapture', (e) => endPadDrag(e));
    compassPad.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 15 : 5;
      if (e.key === 'ArrowLeft') { e.preventDefault(); compassState.x = Math.max(5, compassState.x - step); pushCompassMoodsToFrames(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); compassState.x = Math.min(95, compassState.x + step); pushCompassMoodsToFrames(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); compassState.y = Math.max(5, compassState.y - step); pushCompassMoodsToFrames(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); compassState.y = Math.min(95, compassState.y + step); pushCompassMoodsToFrames(); }
      else if (e.key === 'Home') { e.preventDefault(); compassState.x = 50; compassState.y = 50; pushCompassMoodsToFrames(); }
    });
  }
  if (compassPromoteBtn) {
    compassPromoteBtn.addEventListener('click', async () => {
      const chosen = compassState.candidates[compassState.selectedIdx] || compassState.candidates[0];
      if (!chosen) return;
      compassPromoteBtn.disabled = true;
      compassPromoteBtn.textContent = 'Promoting…';
      try {
        const nudgesArr = Array.from(compassState.nudges);
        const res = await fetch('/__review/comments', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            kind: 'compass',
            page: lastPath || '/',
            selector: ':root',
            label: 'Taste Compass',
            ...(stressPreset !== 'real' ? { stressPreset } : {}),
            compassSpec: {
              x: chosen.x,
              y: chosen.y,
              quadrant: chosen.quadrant,
              label: chosen.label,
              summary: chosen.summary,
              step: compassState.step,
              nudges: nudgesArr,
              tokens: chosen.tokens,
              displayScale: chosen.displayScale,
              rhythmScale: chosen.rhythmScale,
              radiusPx: chosen.radiusPx,
              displayWeight: chosen.displayWeight,
              displayTracking: chosen.displayTracking,
              fontSpec: chosen.fontSpec,
              contrast: chosen.contrast,
            },
            text: 'Taste Compass winner: ' + chosen.label + (nudgesArr.length ? (' (' + nudgesArr.join(', ') + ')') : '') + ' — update src/styles/global.css and Art Direction Record',
          }),
        });
        if (res.ok) {
          // Apply the promoted direction live on the main preview stage without queuing duplicate kind:"tune" diffs,
          // and sync Tune swatches & WCAG contrast immediately to the promoted direction.
          promotedCompassMood = chosen.moodPayload;
          moodState.colors = {};
          moodState.displayScale = 1;
          moodState.rhythmScale = 1;
          moodState.radiusPx = null;
          moodState.displayToken = null;
          moodState.rhythmToken = null;
          moodState.radiusToken = null;
          moodState.fontPair = '';
          moodState.fontSpec = null;
          moodDisplay.value = '1'; moodDisplayVal.textContent = '1.00×'; moodDisplay.setAttribute('aria-valuetext', '1.00×');
          moodRhythm.value = '1'; moodRhythmVal.textContent = '1.00×'; moodRhythm.setAttribute('aria-valuetext', '1.00×');
          const effRad = typeof chosen.radiusPx === 'number' ? chosen.radiusPx : moodBaseline.radiusPx;
          moodRadius.value = String(effRad ?? 16);
          const radTxt = effRad !== null && effRad !== undefined ? effRad + 'px' : 'default';
          moodRadiusVal.textContent = radTxt; moodRadius.setAttribute('aria-valuetext', radTxt);
          moodFont.value = '';
          renderMoodColors();
          renderMoodContrast();
          updateAllSnapHints();
          setCompassMode(false);
          for (const f of allPreviewFrames()) {
            postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-mood', mood: promotedCompassMood });
          }
          for (const f of allSiteFrames()) {
            postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-mood', mood: promotedCompassMood });
          }
          await loadNotes();
          renderSendManifest();
          selectTab('notes');
        }
      } finally {
        compassPromoteBtn.disabled = false;
        compassPromoteBtn.textContent = 'Promote direction';
      }
    });
  }

  // Feature #4: Motion & Scroll-Choreography Scrubber (Mini Video Timeline + 0.25x/0.5x slow-mo + 5-frame filmstrip)
  const parseMotionTierKeyword = (raw) => {
    const m = /^\s*[*_`]{0,2}(task|editorial|impression|custom)\b/i.exec(String(raw || ''));
    return m ? m[1].toLowerCase() : '';
  };
  const isMotionTierAutoEligible = () => {
    const tier = parseMotionTierKeyword(reviewContext?.record?.motionTier);
    return tier === 'impression' || tier === 'custom';
  };
  const isMotionAutoEligible = () => isMotionTierAutoEligible() || frameMotionDetected;
  const syncMotionScrubberHeight = () => {
    if (!stageCol) return;
    const visible = Boolean(motionScrubber && !motionScrubber.hidden);
    if (!visible) {
      stageCol.style.setProperty('--br-scrubber-h', '0px');
      return;
    }
    const h = Math.ceil(motionScrubber.getBoundingClientRect().height || motionScrubber.offsetHeight || 0);
    if (h > 0) stageCol.style.setProperty('--br-scrubber-h', h + 'px');
  };
  const motionScrubberResizeObserver = motionScrubber
    ? createRafResizeObserver(() => {
      syncMotionScrubberHeight();
      syncFit();
    })
    : null;
  if (motionScrubberResizeObserver && motionScrubber) {
    motionScrubberResizeObserver.observe(motionScrubber);
  }
  const syncMotionScrubberVisibility = () => {
    const blockedByOverlay = viewMode === 'site' || roundCompareMode || remixCompareMode || compassMode;
    const desired = motionScrubberOverride !== null ? motionScrubberOverride : isMotionAutoEligible();
    const visible = Boolean(desired && !blockedByOverlay);
    if (motionScrubber) motionScrubber.hidden = !visible;
    if (stageCol) stageCol.dataset.scrubber = visible ? 'open' : 'closed';
    syncMotionScrubberHeight();
    if (visible) window.requestAnimationFrame(syncMotionScrubberHeight);
    if (inspectScrubberBtn) {
      inspectScrubberBtn.setAttribute('aria-pressed', String(visible));
      const hint = inspectScrubberBtn.querySelector('.size');
      if (hint) hint.textContent = visible ? 'ON' : (isMotionAutoEligible() ? 'Auto' : 'Timeline');
    }
    if (!visible) stopScrubberPlay();
  };
  const activeSectionForPct = (pct) => {
    if (!scrubberSections.length) return null;
    const ratio = Math.max(0, Math.min(1, pct / 100));
    let current = scrubberSections[0];
    for (const sec of scrubberSections) {
      if ((sec.ratio ?? 0) <= ratio + 0.015) current = sec;
      else break;
    }
    return current;
  };
  const syncScrubberDisplay = () => {
    const rounded = Math.round(scrubberPct * 10) / 10;
    const text = (Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)) + '%';
    if (scrubberRange && !scrubberDragging) scrubberRange.value = String(rounded);
    if (scrubberRange) scrubberRange.setAttribute('aria-valuetext', text);
    if (scrubberPctEl) scrubberPctEl.textContent = text;
    if (scrubberSecLabel) {
      const sec = activeSectionForPct(rounded);
      if (scrubberMotionInfoLoaded && scrubberMaxScrollY <= 2) {
        scrubberSecLabel.textContent = 'static';
      } else {
        scrubberSecLabel.textContent = rounded <= 1 ? 'load' : (sec?.label || (rounded >= 95 ? 'end' : 'scroll'));
      }
    }
    if (scrubberMarkersEl) {
      for (const btn of scrubberMarkersEl.querySelectorAll('.scrubber-mark')) {
        const mp = Number(btn.dataset.markPct);
        btn.dataset.active = String(Math.abs(mp - rounded) <= 2.5);
      }
    }
  };
  const renderScrubberMarkers = () => {
    if (!scrubberMarkersEl) return;
    scrubberMarkersEl.innerHTML = '';
    const marks = [
      { label: 'load', pct: 0, kind: 'fixed', selector: '' },
      { label: '25%', pct: 25, kind: 'fixed', selector: '' },
      { label: '50%', pct: 50, kind: 'fixed', selector: '' },
      { label: '95%', pct: 95, kind: 'fixed', selector: '' },
    ];
    for (const sec of scrubberSections.slice(0, 8)) {
      const pct = Math.max(0, Math.min(100, Math.round((sec.ratio || 0) * 100)));
      const shortLbl = String(sec.label || sec.selector || 'Section').slice(0, 18);
      if (marks.some((m) => m.kind === 'seam' && Math.abs(m.pct - pct) < 3)) continue;
      marks.push({ label: shortLbl + ' · ' + pct + '%', pct, kind: 'seam', selector: sec.selector || '' });
    }
    marks.sort((a, b) => a.pct - b.pct || (a.kind === 'fixed' ? -1 : 1));
    for (const m of marks) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scrubber-mark';
      btn.dataset.markPct = String(m.pct);
      btn.dataset.kind = m.kind;
      if (m.selector) btn.dataset.selector = m.selector;
      btn.textContent = m.label;
      btn.title = 'Scrub Desktop + Phone to ' + m.pct + '%' + (m.selector ? ' (' + m.selector + ')' : '');
      btn.addEventListener('click', () => {
        stopScrubberPlay();
        scrubToPercent(m.pct, { broadcast: true });
      });
      scrubberMarkersEl.appendChild(btn);
    }
    syncScrubberDisplay();
    syncMotionScrubberHeight();
    window.requestAnimationFrame(syncMotionScrubberHeight);
  };
  const scrubToPercent = (rawPct, { broadcast = true } = {}) => {
    scrubberPct = Math.max(0, Math.min(100, Math.round(Number(rawPct) * 10) / 10));
    syncScrubberDisplay();
    if (broadcast) {
      const ratio = scrubberPct / 100;
      const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
      for (const f of targets) {
        postToFrame(f, { type: 'baseline-review:cmd', action: 'scroll-ratio', ratio });
      }
    }
  };
  const stopScrubberPlay = () => {
    if (scrubberPlayRaf) {
      window.cancelAnimationFrame(scrubberPlayRaf);
      scrubberPlayRaf = 0;
    }
    scrubberPlayLastTs = 0;
    if (scrubberPlayBtn) {
      scrubberPlayBtn.setAttribute('aria-pressed', 'false');
      scrubberPlayBtn.textContent = 'Play';
    }
  };
  const startScrubberPlay = () => {
    if (scrubberPlayRaf) return;
    if (scrubberMotionInfoLoaded && scrubberMaxScrollY <= 2) return;
    if (scrubberPct >= 99.5) scrubToPercent(0, { broadcast: true });
    if (scrubberPlayBtn) {
      scrubberPlayBtn.setAttribute('aria-pressed', 'true');
      scrubberPlayBtn.textContent = 'Stop';
    }
    scrubberPlayLastTs = 0;
    const step = (ts) => {
      if (!scrubberPlayLastTs) scrubberPlayLastTs = ts;
      const dtSec = Math.min(0.1, Math.max(0, (ts - scrubberPlayLastTs) / 1000));
      scrubberPlayLastTs = ts;
      // Full 0->100% sweep takes ~8s at 1x, 16s at 0.5x, 32s at 0.25x
      const next = scrubberPct + dtSec * 12.5 * scrubberMotionSpeed;
      if (next >= 100) {
        scrubToPercent(100, { broadcast: true });
        stopScrubberPlay();
        return;
      }
      scrubToPercent(next, { broadcast: true });
      scrubberPlayRaf = window.requestAnimationFrame(step);
    };
    scrubberPlayRaf = window.requestAnimationFrame(step);
  };
  const setScrubberMotionSpeed = (rawSpeed) => {
    const num = Number(rawSpeed);
    const next = [0.25, 0.5, 1].includes(num) ? num : 1;
    scrubberMotionSpeed = next;
    for (const b of scrubberSpeedBtns) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.motionSpeed) === next));
    }
    for (const f of allPreviewFrames()) {
      postToFrame(f, { type: 'baseline-review:cmd', action: 'motion-speed', speed: next });
    }
  };
  const toggleMotionScrubber = () => {
    const currentlyVisible = Boolean(motionScrubber && !motionScrubber.hidden);
    motionScrubberOverride = !currentlyVisible;
    syncMotionScrubberVisibility();
    if (!currentlyVisible) {
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-motion-info' });
      renderScrubberMarkers();
    }
  };
  const computeFilmstripStopsClient = (pct) => {
    const clamped = Math.max(0, Math.min(100, Math.round((Number(pct) || 0) * 10) / 10));
    const step = 3;
    let start = clamped - 2 * step;
    if (start < 0) start = 0;
    if (start + 4 * step > 100) start = Math.max(0, 100 - 4 * step);
    const arr = [0, 1, 2, 3, 4].map((i) => Math.round(Math.max(0, Math.min(100, start + i * step)) * 10) / 10);
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < arr.length; i++) {
      const d = Math.abs(arr[i] - clamped);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    }
    arr[bestIdx] = clamped;
    return arr.map((p, idx) => ({ index: idx, progressPct: p, label: p + '%', pinned: idx === bestIdx }));
  };
  if (scrubberRange) {
    scrubberRange.addEventListener('pointerdown', () => { scrubberDragging = true; });
    const endScrubDrag = () => { scrubberDragging = false; };
    scrubberRange.addEventListener('pointerup', endScrubDrag);
    scrubberRange.addEventListener('pointercancel', endScrubDrag);
    scrubberRange.addEventListener('change', endScrubDrag);
    scrubberRange.addEventListener('blur', endScrubDrag);
    scrubberRange.addEventListener('input', () => {
      stopScrubberPlay();
      scrubToPercent(Number(scrubberRange.value), { broadcast: true });
    });
  }
  if (scrubberPlayBtn) {
    scrubberPlayBtn.addEventListener('click', () => {
      if (scrubberPlayRaf) stopScrubberPlay();
      else startScrubberPlay();
    });
  }
  for (const sb of scrubberSpeedBtns) {
    sb.addEventListener('click', () => setScrubberMotionSpeed(Number(sb.dataset.motionSpeed)));
  }
  if (inspectScrubberBtn) {
    inspectScrubberBtn.addEventListener('click', () => {
      toggleMotionScrubber();
      closePops();
    });
  }
  if (scrubberPinBtn) {
    scrubberPinBtn.addEventListener('click', () => {
      closePops();
      stopScrubberPlay();
      const pct = Math.round(scrubberPct * 10) / 10;
      const sec = activeSectionForPct(pct);
      const stops = computeFilmstripStopsClient(pct);
      const approxScrollY = Math.round((pct / 100) * Math.max(0, scrubberMaxScrollY || 0));
      const paneName = dualMode ? activePane : 'single';
      const tier = parseMotionTierKeyword(reviewContext?.record?.motionTier);
      currentDraft = {
        kind: 'motion',
        page: lastPath || '/',
        selector: sec?.selector || 'main',
        label: sec?.label || ('Motion @ ' + pct + '%'),
        sectionSelector: sec?.selector || undefined,
        sectionLabel: sec?.label || undefined,
        pane: paneName,
        viewport: { width: scrubberViewport.width || (dualMode ? (activePane === 'phone' ? 390 : 1440) : curWidth), height: scrubberViewport.height || 900 },
        scrollY: approxScrollY,
        motionSpec: {
          progressPct: pct,
          speed: scrubberMotionSpeed,
          paused: scrubberMotionPaused,
          ...(tier ? { motionTier: tier } : {}),
          ...(sec?.selector ? { sectionSelector: sec.selector } : {}),
          ...(sec?.label ? { sectionLabel: sec.label } : {}),
          frames: stops,
        },
        ...(stressPreset !== 'real' ? { stressPreset } : {}),
      };
      draftSourceFrame = activeFrame();
      clearAllCanvasTools();
      commentTarget.textContent = 'Motion frame · ' + pct + '%' + (scrubberMotionSpeed !== 1 ? (' · ' + scrubberMotionSpeed + '×') : '') + ' · 5-frame filmstrip' + (sec?.label ? (' (' + sec.label + ')') : '');
      commentText.placeholder = 'What felt wrong at ' + pct + '%? (optional — Save note attaches 5-frame filmstrip)';
      syncCmsToggles();
      commentComposer.hidden = false;
      selectTab('notes');
      window.setTimeout(() => commentText.focus(), 40);
    });
  }
  renderScrubberMarkers();
  syncMotionScrubberVisibility();

  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    for (const [cFrame, cMeta] of compassFrames.entries()) {
      if (cFrame.contentWindow === event.source) {
        if (data.type === 'baseline-review:overlay-ready') {
          if (typeof cMeta.init === 'function') cMeta.init();
        }
        return;
      }
    }
    for (const [cmpFrame, meta] of remixCompareFrames.entries()) {
      if (cmpFrame.contentWindow === event.source) {
        if (data.type === 'baseline-review:overlay-ready') {
          if (typeof meta.init === 'function') meta.init();
        }
        return;
      }
    }
    const siteFrame = allSiteFrames().find((f) => f.contentWindow === event.source);
    if (siteFrame) {
      const rPath = siteFrameToRoute.get(siteFrame) || data.route || '/';
      if (data.type === 'baseline-review:overlay-ready') {
        postToFrame(siteFrame, { type: 'baseline-review:shell-ready', pane: Number(siteFrame.parentElement?.dataset?.vw) === 390 ? 'phone' : 'desktop' });
        if (stressPreset !== 'real') postToFrame(siteFrame, { type: 'baseline-review:cmd', action: 'set-stress', preset: stressPreset });
        if (hasAnyLiveMood()) postToFrame(siteFrame, { type: 'baseline-review:cmd', action: 'apply-mood', mood: effectiveMoodPayload() });
        for (const [rid, vkey] of selectedByRemix.entries()) {
          if (vkey) postToFrame(siteFrame, { type: 'baseline-review:cmd', action: 'set-variant', remixId: rid, key: vkey });
        }
      } else if (data.type === 'baseline-review:diagnostics') {
        siteDiagByRoute.set(rPath, data);
        updateSiteCardBadges(rPath);
      }
      return;
    }
    if (roundFrameAfter && event.source === roundFrameAfter.contentWindow) {
      if (data.type === 'baseline-review:overlay-ready') {
        syncRoundAfterLiveState();
      } else if (data.type === 'baseline-review:variant-status') {
        if (data.remixId) roundAfterPendingVariants.delete(data.remixId);
        if (roundCompareMode && roundAfterPendingVariants.size === 0) {
          applyRoundAfterPostVariantState();
        }
      }
      return;
    }
    const srcFrame = allPreviewFrames().find((f) => f.contentWindow === event.source);
    const frameName = srcFrame === dualPhoneFrame ? 'phone' : (srcFrame === dualDeskFrame ? 'desktop' : 'single');
    if (data.type === 'baseline-review:overlay-ready') {
      postToFrame(srcFrame, { type: 'baseline-review:shell-ready', pane: frameName });
      if (lastStore) postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'apply-store', store: lastStore });
      if (stressPreset !== 'real') postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'set-stress', preset: stressPreset });
      if (hasAnyLiveMood()) postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'apply-mood', mood: effectiveMoodPayload() });
      if (scrubberMotionSpeed !== 1) postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'motion-speed', speed: scrubberMotionSpeed });
      if (focalState && (!focalState.route || focalState.route === (data.route || lastPath || '/'))) {
        postToFrame(srcFrame, {
          type: 'baseline-review:cmd',
          action: 'apply-focal',
          selector: focalState.selector,
          hostSelector: focalState.hostSelector || '',
          src: focalState.src || '',
          resolvedSrc: focalState.resolvedSrc || '',
          imgIndex: focalState.imgIndex,
          x: focalState.x,
          y: focalState.y,
          focus: focalState.x + '% ' + focalState.y + '%',
        });
      }
      const activeSet = new Set(dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()]);
      syncActiveToolsToFrame(srcFrame, { active: activeSet.has(srcFrame) });
      syncVariantSelectionToFrames(srcFrame);
      if (srcFrame === primaryStripFrame()) pushVariantTargets();
      if (data.route && data.route.startsWith('/')) {
        lastPath = data.route;
        label.textContent = data.route;
        syncUrl(data.route);
        renderVariantBar();
      }
      if (srcFrame === activeFrame()) {
        postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'read-sections' });
        if (activeTab === 'design') {
          postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'read-mood' });
          postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'read-tuner' });
        }
      }
      return;
    }
    if (data.type === 'baseline-review:state') {
      if (srcFrame === activeFrame()) {
        if (data.route && data.route.startsWith('/') && data.route !== lastPath) {
          stopScrubberPlay();
          lastPath = data.route;
          label.textContent = data.route;
          syncUrl(data.route);
          renderVariantBar();
          postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'read-sections' });
          postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'run-diagnostics' });
          if (srcFrame === primaryStripFrame()) pushVariantTargets();
        }
        applyDockState(data);
      }
      return;
    }
    if (data.type === 'baseline-review:open-rail' && data.tab) {
      selectTab(data.tab);
      if (data.focusSend) window.setTimeout(() => sendMark.focus(), 50);
      return;
    }
    if (data.type === 'baseline-review:diagnostics') {
      const expectedFrames = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
      if (srcFrame && !expectedFrames.includes(srcFrame)) return;
      diagByFrame.set(frameName, { ...data, frameName });
      if (data.route) {
        const matching = Array.from(diagByFrame.values()).filter((entry) => entry.route === data.route);
        if (matching.length > 1) {
          const merged = {
            ...data,
            overflowPx: Math.max(...matching.map((m) => m.overflowPx || 0)),
            brokenImages: matching.reduce((sum, m) => sum + (m.brokenImages || 0), 0),
            consoleErrors: Math.max(...matching.map((m) => m.consoleErrors || 0)),
            h1Lines: Math.max(...matching.map((m) => m.h1Lines || 0)),
            cls: Math.max(...matching.map((m) => m.cls || 0)),
            issues: matching.flatMap((m) => (Array.isArray(m.issues) ? m.issues : [])),
            stressIssues: matching.flatMap((m) => (Array.isArray(m.stressIssues) ? m.stressIssues : [])),
          };
          siteDiagByRoute.set(data.route, merged);
        } else {
          siteDiagByRoute.set(data.route, data);
        }
        if (viewMode === 'site') updateSiteCardBadges(data.route);
      }
      renderDiagnostics();
      return;
    }
    if (data.type === 'baseline-review:mood-data') {
      if (srcFrame && srcFrame !== activeFrame()) return;
      if (data.scaleTokens && typeof data.scaleTokens === 'object') {
        scaleTokens = {
          spacing: Array.isArray(data.scaleTokens.spacing) ? data.scaleTokens.spacing : [],
          text: Array.isArray(data.scaleTokens.text) ? data.scaleTokens.text : [],
          radius: Array.isArray(data.scaleTokens.radius) ? data.scaleTokens.radius : [],
        };
      }
      if (typeof data.displayBasePx === 'number') {
        moodBaseline.displayBasePx = data.displayBasePx;
        if (!moodBaselineFrozen) moodInitialBaseline.displayBasePx = data.displayBasePx;
      }
      if (typeof data.rhythmBasePx === 'number') {
        moodBaseline.rhythmBasePx = data.rhythmBasePx;
        if (!moodBaselineFrozen) moodInitialBaseline.rhythmBasePx = data.rhythmBasePx;
      }
      if (data.colors && typeof data.colors === 'object') {
        if (!hasAnyLiveMood() && !moodBaselineFrozen) {
          moodInitialBaseline.colors = { ...data.colors };
          moodInitialBaseline.radiusPx = typeof data.radiusPx === 'number' ? data.radiusPx : null;
          moodBaseline.colors = { ...data.colors };
          moodBaseline.radiusPx = typeof data.radiusPx === 'number' ? data.radiusPx : null;
        }
        if (moodBaseline.radiusPx !== null && moodState.radiusPx === null) {
          moodRadius.value = String(moodBaseline.radiusPx);
          moodRadiusVal.textContent = moodBaseline.radiusPx + 'px';
        }
        renderMoodColors();
        renderMoodContrast();
      }
      updateAllSnapHints();
      return;
    }
    if (data.type === 'baseline-review:tuner-data') {
      if (data.picked && dualMode && srcFrame) {
        if (srcFrame === dualPhoneFrame && activePane !== 'phone') setActivePane('phone');
        else if (srcFrame === dualDeskFrame && activePane !== 'desktop') setActivePane('desktop');
      }
      if (srcFrame && srcFrame !== activeFrame()) return;
      tunerChanges = Array.isArray(data.changes) ? data.changes : [];
      if (data.scaleTokens && typeof data.scaleTokens === 'object') {
        scaleTokens = {
          spacing: Array.isArray(data.scaleTokens.spacing) ? data.scaleTokens.spacing : [],
          text: Array.isArray(data.scaleTokens.text) ? data.scaleTokens.text : [],
          radius: Array.isArray(data.scaleTokens.radius) ? data.scaleTokens.radius : [],
        };
      }
      if (data.picked) {
        disarmTunePick({ clearHint: true, excludeFrame: srcFrame });
        if (!data.hasFocalImage && focalState) closeFocalInspector({ resetStyles: false });
      } else if (data.tunePickMode === true) {
        if (activeTab === 'design' && railOpen) {
          tunePickBtn.setAttribute('aria-pressed', 'true');
        } else {
          postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'tune-pick', enabled: false });
          postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'clear-highlight' });
        }
      }
      const activeIsRange = document.activeElement?.tagName === 'INPUT' && document.activeElement.type === 'range';
      const keepElementSlider = (document.body.dataset.draggingRange === 'true' || activeIsRange) && tuneElWrap.contains(document.activeElement);
      if (!keepElementSlider) {
        if (data.element && Array.isArray(data.element.controls) && data.element.controls.length) {
          renderTunerGroup(tuneElWrap, data.element.label || data.element.selector, data.element.controls);
        } else {
          elementSnapUpdaters = [];
          tuneElWrap.innerHTML = TUNE_EL_EMPTY_HTML;
        }
      }
      const keepRootSlider = (document.body.dataset.draggingRange === 'true' || activeIsRange) && tuneRootWrap.contains(document.activeElement);
      if (!keepRootSlider) {
        const combinedRoot = [...(Array.isArray(data.controls) ? data.controls : []), ...(Array.isArray(data.rootTokens) ? data.rootTokens : [])];
        renderTunerGroup(tuneRootWrap, combinedRoot.length ? 'Spacing & layout tokens' : '', combinedRoot);
      }
      updateAllSnapHints();
      renderSendManifest();
      return;
    }
    if (data.type === 'baseline-review:focal-data' && data.selector) {
      disarmFocalPick();
      disarmTunePick();
      focalState = {
        selector: data.selector,
        hostSelector: data.hostSelector || '',
        label: data.label || data.component || data.selector,
        component: data.component || 'img',
        src: data.src || '',
        resolvedSrc: data.resolvedSrc || data.src || '',
        imgIndex: Number.isInteger(data.imgIndex) ? data.imgIndex : -1,
        objectFit: data.objectFit || 'cover',
        naturalWidth: data.naturalWidth || 0,
        naturalHeight: data.naturalHeight || 0,
        x: Number.isFinite(Number(data.x)) ? Number(data.x) : 50,
        y: Number.isFinite(Number(data.y)) ? Number(data.y) : 50,
        beforeFocus: data.beforeFocus || '50% 50%',
        box: data.box,
        source: data.source,
        sectionSelector: data.sectionSelector,
        sectionLabel: data.sectionLabel,
        route: data.route || lastPath || '/',
      };
      focalContrastByPane.clear();
      focalContrastByPane.set(data.pane || frameName, { contrast: data.contrast, viewport: data.viewport });
      selectTab('design');
      renderFocalInspector();
      window.requestAnimationFrame(() => {
        try { focalCard?.scrollIntoView({ block: 'start' }); } catch {}
      });
      // Immediately sync live focal reticle & real-pixel contrast across sibling Dual pane too.
      if (dualMode) {
        broadcastFocalUpdate(focalState.x, focalState.y, { excludeFrame: srcFrame });
      }
      return;
    }
    if (data.type === 'baseline-review:focal-move' && focalState) {
      broadcastFocalUpdate(data.x, data.y, { excludeFrame: srcFrame });
      return;
    }
    if (data.type === 'baseline-review:focal-contrast' && focalState) {
      focalContrastByPane.set(data.pane || frameName, { contrast: data.contrast, viewport: data.viewport });
      renderFocalContrast();
      return;
    }
    if (data.type === 'baseline-review:focal-cancel') {
      if (data.reason === 'escape-active') closeFocalInspector({ resetStyles: false });
      else if (data.reason === 'disconnected') {
        const matchesActive = focalState && (
          !data.selector
          || focalState.selector === data.selector
          || (Number.isInteger(data.imgIndex) && data.imgIndex >= 0 && focalState.imgIndex === data.imgIndex)
          || (data.src && focalState.src === data.src)
        );
        if (matchesActive) {
          closeFocalInspector({ resetStyles: false });
        }
      } else disarmFocalPick();
      return;
    }
    if (data.type === 'baseline-review:sections' && Array.isArray(data.sections)) {
      orderBaseline = data.sections.map((s) => ({ selector: String(s.selector || ''), label: String(s.label || s.selector || '') })).filter((s) => s.selector);
      orderCurrent = orderBaseline.slice();
      renderOrderList();
      if (srcFrame === activeFrame()) {
        scrubberSections = data.sections
          .map((s) => ({
            selector: String(s.selector || ''),
            label: String(s.label || s.selector || ''),
            topPx: Number.isFinite(Number(s.topPx)) ? Number(s.topPx) : 0,
            ratio: Number.isFinite(Number(s.ratio)) ? Number(s.ratio) : 0,
          }))
          .filter((s) => s.selector);
        renderScrubberMarkers();
      }
      return;
    }
    if (data.type === 'baseline-review:motion-info') {
      if (data.hasMotionRuntime || data.hasMotionTokens) {
        frameMotionDetected = true;
      } else if (srcFrame === activeFrame()) {
        frameMotionDetected = false;
      }
      if (srcFrame === activeFrame()) {
        scrubberMotionInfoLoaded = true;
        if (Number.isFinite(Number(data.maxScrollY))) scrubberMaxScrollY = Number(data.maxScrollY);
        if (data.viewport?.width && data.viewport?.height) scrubberViewport = data.viewport;
        if (typeof data.motionPaused === 'boolean') scrubberMotionPaused = data.motionPaused;
        if (Array.isArray(data.sections) && data.sections.length) {
          scrubberSections = data.sections
            .map((s) => ({
              selector: String(s.selector || ''),
              label: String(s.label || s.selector || ''),
              topPx: Number.isFinite(Number(s.topPx)) ? Number(s.topPx) : 0,
              ratio: Number.isFinite(Number(s.ratio)) ? Number(s.ratio) : 0,
            }))
            .filter((s) => s.selector);
          renderScrubberMarkers();
        }
        if (pendingScrubPct !== null) {
          const jumpTo = pendingScrubPct;
          pendingScrubPct = null;
          scrubToPercent(jumpTo, { broadcast: true });
        } else if (Number.isFinite(Number(data.ratio)) && !scrubberPlayRaf) {
          scrubberPct = Math.max(0, Math.min(100, Math.round(Number(data.ratio) * 1000) / 10));
          syncScrubberDisplay();
        }
      }
      syncMotionScrubberVisibility();
      return;
    }
    if (data.type === 'baseline-review:section-dna' && data.payload && data.payload.selector) {
      fetch('/__review/settled', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...data.payload,
          ...(hasAnyLiveMood() ? { captureMood: effectiveMoodPayload() } : {}),
        }),
      }).then(async (res) => {
        if (!res.ok) return;
        const result = await res.json();
        if (result.settled?.id) activeSettledId = result.settled.id;
        if (result.store) renderNotes(result.store);
      }).catch(() => {});
      return;
    }
    if (data.type === 'baseline-review:remix-target' && data.selector) {
      remixTarget = data;
      remixSourceFrame = srcFrame || activeFrame();
      remixTitle.textContent = 'Remix ' + (data.scopeMode || 'section') + ': ' + (data.label || data.selector);
      remixScopeSec.setAttribute('aria-pressed', String(data.scopeMode === 'section'));
      remixScopeBlk.setAttribute('aria-pressed', String(data.scopeMode === 'block'));
      remixParent.disabled = !data.canParent;
      remixInner.disabled = !data.canInner;
      remixComposer.hidden = false;
      selectTab('remix');
      syncRemixEmpty();
      return;
    }
    if (data.type === 'baseline-review:copy-applied' && data.selector && typeof data.after === 'string') {
      for (const f of allPreviewFrames()) {
        if (f !== srcFrame) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-copy-preview', selector: data.selector, text: data.after });
      }
      return;
    }
    if (data.type === 'baseline-review:copy-editing') {
      iframeCopyEditing = Boolean(data.active);
      return;
    }
    if (data.type === 'baseline-review:shortcut' && data.key) {
      if (iframeCopyEditing && data.key !== 'Escape') return;
      runShellShortcut(data.key);
      return;
    }
    if (data.type === 'baseline-review:comment-draft' && data.draft) {
      currentDraft = data.draft;
      draftSourceFrame = srcFrame || activeFrame();
      for (const cmd of ['pick', 'remix', 'copy-edit']) {
        for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: cmd, enabled: false });
        const ob = document.querySelector('[data-cmd="' + cmd + '"]');
        if (ob) ob.setAttribute('aria-pressed', 'false');
      }
      syncRemixEmpty();
      setModeHint('');
      commentTarget.textContent = data.title || data.draft.selector || '';
      commentText.value = typeof data.prefillText === 'string' ? data.prefillText : '';
      syncCmsToggles();
      commentComposer.hidden = false;
      selectTab('notes');
      window.setTimeout(() => commentText.focus(), 40);
      return;
    }
    if (data.type === 'baseline-review:variant-status') {
      if (data.remixId === activeRemixId) variantWarn.hidden = !data.missing;
      return;
    }
    if (data.type === 'baseline-review:variant-rects' && srcFrame === primaryStripFrame() && Array.isArray(data.rects)) {
      lastVariantRects = new Map(data.rects.map((it) => [it.remixId, it]));
      renderStagingStrips();
      return;
    }
    if (data.type === 'baseline-review:scroll' && typeof data.ratio === 'number') {
      if (srcFrame === activeFrame() && !scrubberPlayRaf) {
        scrubberPct = Math.max(0, Math.min(100, Math.round(Math.max(0, Math.min(1, data.ratio)) * 1000) / 10));
        syncScrubberDisplay();
      }
      if (dualMode && syncScroll) {
        const peer = srcFrame === dualDeskFrame ? dualPhoneFrame : (srcFrame === dualPhoneFrame ? dualDeskFrame : null);
        if (peer) postToFrame(peer, { type: 'baseline-review:cmd', action: 'scroll-ratio', ratio: data.ratio });
      }
    }
  });

  for (const f of allPreviewFrames()) {
    f.addEventListener('load', () => {
      const paneName = f === dualPhoneFrame ? 'phone' : (f === dualDeskFrame ? 'desktop' : 'single');
      postToFrame(f, { type: 'baseline-review:shell-ready', pane: paneName });
      syncUrl();
      syncFit();
    });
  }

  label.addEventListener('click', () => {
    const open = routePop.hidden;
    closePops();
    routePop.hidden = !open;
    label.setAttribute('aria-expanded', String(open));
    if (open) { routeInput.value = lastPath; loadRoutes(); }
  });
  routeSearch.addEventListener('input', () => renderRouteList(routeSearch.value));
  routeForm.addEventListener('submit', (e) => { e.preventDefault(); navigateRoute(routeInput.value || '/'); });
  diagBtn.addEventListener('click', () => {
    const open = diagPop.hidden;
    closePops();
    diagPop.hidden = !open;
    diagBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
      for (const t of targets) postToFrame(t, { type: 'baseline-review:cmd', action: 'run-diagnostics' });
    }
  });
  inspectBtn.addEventListener('click', () => {
    const open = inspectPop.hidden;
    closePops();
    inspectPop.hidden = !open;
    inspectBtn.setAttribute('aria-expanded', String(open));
  });
  dockSend.addEventListener('click', () => {
    selectTab('notes');
    renderSendManifest();
    window.setTimeout(() => {
      const sc = document.getElementById('send-card');
      if (sc) sc.scrollIntoView({ behavior: 'smooth', block: 'end' });
      sendMark.focus();
    }, 40);
  });

  const clearAllCanvasTools = () => {
    for (const cmd of ['pick', 'remix', 'copy-edit']) {
      const ob = document.querySelector('[data-cmd="' + cmd + '"]');
      if (ob) ob.setAttribute('aria-pressed', 'false');
      for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: cmd, enabled: false });
    }
    disarmTunePick();
    disarmFocalPick();
    setModeHint('');
    syncRemixEmpty();
  };
  const triggerCanvasCmd = (cmd) => {
    const btn = document.querySelector('[data-cmd="' + cmd + '"]');
    if (btn && !btn.disabled) btn.click();
  };
  const buildPaletteItems = () => {
    const items = [
      { label: 'Comment mode', kbd: 'C', run: () => triggerCanvasCmd('pick') },
      { label: 'Remix mode', kbd: 'R', run: () => triggerCanvasCmd('remix') },
      { label: 'Edit text mode', kbd: 'E', run: () => triggerCanvasCmd('copy-edit') },
      { label: 'Toggle layout guides', kbd: 'G', run: () => triggerCanvasCmd('guides') },
      { label: 'Toggle pause motion', kbd: 'P', run: () => triggerCanvasCmd('pause-motion') },
      { label: 'Viewport: Dual (1440 + 390)', kbd: '1', run: () => setMode({ dual: true, compare: false }) },
      { label: 'Viewport: Full', kbd: '2', run: () => setMode({ dual: false, compare: false, full: true }) },
      { label: 'Viewport: 1440px', kbd: '3', run: () => applyWidth(1440) },
      { label: 'Viewport: 768px', kbd: '4', run: () => applyWidth(768) },
      { label: 'Viewport: 390px', kbd: '5', run: () => applyWidth(390) },
      { label: 'View: Page', kbd: '', run: () => setViewMode('page') },
      { label: 'View: Site overview', kbd: '', run: () => setViewMode('site') },
      { label: compassMode ? 'Exit Taste Compass (4-up)' : 'Open Taste Compass (4-up)', kbd: '', run: () => setCompassMode(!compassMode) },
      { label: 'Inspect: Focal point & contrast (Photo)', kbd: '', run: () => armFocalPick() },
      { label: 'Inspect: Toggle Motion scrubber timeline', kbd: '', run: () => toggleMotionScrubber() },
      ...((activeManifest()?.variants?.length || 0) >= 2 ? [{ label: remixCompareMode ? 'Exit 3-up variant comparison' : 'Compare remix variants 3-up', kbd: '', run: () => setRemixCompareMode(!remixCompareMode) }] : []),
      ...(storedRounds.length ? [{ label: roundCompareMode ? 'Exit Round Time Machine curtain' : 'Compare Rounds (Time Machine curtain)', kbd: '', run: () => setRoundCompareMode(!roundCompareMode) }] : []),
      { label: 'Mode: Explore (loose concepts)', kbd: '', run: () => setReviewMode('explore') },
      { label: 'Mode: Harden (full floor checks)', kbd: '', run: () => setReviewMode('harden') },
      { label: 'Tab: Notes & Send', kbd: '', run: () => selectTab('notes') },
      { label: 'Tab: Harness (Brief & Rules)', kbd: '', run: () => selectTab('harness') },
      { label: 'Tab: Remix', kbd: '', run: () => selectTab('remix') },
      { label: 'Tab: Layers', kbd: '', run: () => selectTab('layers') },
      { label: 'Toggle Tune sliders', kbd: 'T', run: () => (activeTab === 'design' && railOpen ? selectTab(lastMainTab || 'notes') : selectTab('design')) },
      { label: 'Exit active tool', kbd: 'Esc', run: () => clearAllCanvasTools() },
    ];
    for (const key of Object.keys(STRESS_LABELS)) {
      items.push({ label: 'Stress: ' + STRESS_LABELS[key], kbd: '', run: () => setStressPreset(key) });
    }
    for (const r of allRoutes) {
      items.push({ label: 'Route: ' + r, kbd: '', run: () => navigateRoute(r) });
    }
    return items;
  };
  const renderPalette = (q = '') => {
    if (!cmdList) return;
    const needle = q.trim().toLowerCase();
    const items = buildPaletteItems().filter((it) => !needle || it.label.toLowerCase().includes(needle));
    cmdList.innerHTML = '';
    if (!items.length) {
      cmdList.innerHTML = '<li><span class="size" style="padding:6px;">No matching commands</span></li>';
      return;
    }
    items.forEach((it, idx) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cmd-item';
      if (idx === 0) b.dataset.active = 'true';
      const lbl = document.createElement('span'); lbl.textContent = it.label;
      b.appendChild(lbl);
      if (it.kbd) {
        const k = document.createElement('span'); k.className = 'kbd'; k.textContent = it.kbd;
        b.appendChild(k);
      }
      b.addEventListener('click', () => { closePalette(); it.run(); });
      li.appendChild(b);
      cmdList.appendChild(li);
    });
  };
  const openPalette = () => {
    if (!cmdBackdrop || !cmdInput) return;
    closePops();
    cmdBackdrop.hidden = false;
    if (shortcutBtn) shortcutBtn.setAttribute('aria-expanded', 'true');
    cmdInput.value = '';
    renderPalette('');
    if (!allRoutes.length) loadRoutes().then(() => renderPalette(cmdInput.value));
    window.setTimeout(() => cmdInput.focus(), 20);
  };
  const closePalette = () => {
    if (!cmdBackdrop) return;
    cmdBackdrop.hidden = true;
    if (shortcutBtn) shortcutBtn.setAttribute('aria-expanded', 'false');
  };
  if (shortcutBtn) shortcutBtn.addEventListener('click', () => { if (cmdBackdrop && !cmdBackdrop.hidden) closePalette(); else openPalette(); });
  if (cmdClose) cmdClose.addEventListener('click', closePalette);
  if (cmdBackdrop) cmdBackdrop.addEventListener('click', (e) => { if (e.target === cmdBackdrop) closePalette(); });
  if (cmdInput) {
    cmdInput.addEventListener('input', () => renderPalette(cmdInput.value));
    cmdInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = cmdList?.querySelector('.cmd-item');
        if (first) { e.preventDefault(); first.click(); }
      }
    });
  }
  const stepRoute = (delta) => {
    if (!allRoutes.length) return;
    const idx = Math.max(0, allRoutes.indexOf(lastPath));
    const next = allRoutes[(idx + delta + allRoutes.length) % allRoutes.length];
    if (next) navigateRoute(next);
  };
  const runShellShortcut = (rawKey) => {
    const k = String(rawKey || '');
    if (k === 'Escape') {
      closePops();
      closePalette();
      if (compassMode) setCompassMode(false);
      if (remixCompareMode) setRemixCompareMode(false);
      if (roundCompareMode) setRoundCompareMode(false);
      if (focalState) closeFocalInspector({ resetStyles: false });
      if (!remixComposer.hidden) closeRemixShell(true);
      if (!insertComposer.hidden) insertComposer.hidden = true;
      if (currentDraft) clearCommentDraft();
      clearAllCanvasTools();
      return;
    }
    if (k === 'palette' || k === '?') {
      if (cmdBackdrop && !cmdBackdrop.hidden) closePalette(); else openPalette();
      return;
    }
    const lower = k.toLowerCase();
    if (lower === 'c') triggerCanvasCmd('pick');
    else if (lower === 'r') triggerCanvasCmd('remix');
    else if (lower === 'e') triggerCanvasCmd('copy-edit');
    else if (lower === 'g') triggerCanvasCmd('guides');
    else if (lower === 'p') triggerCanvasCmd('pause-motion');
    else if (lower === 't') {
      if (activeTab === 'design' && railOpen) selectTab(lastMainTab || 'notes');
      else selectTab('design');
    }
    else if (lower === '1') setMode({ dual: true, compare: false });
    else if (lower === '2') setMode({ dual: false, compare: false, full: true });
    else if (lower === '3') applyWidth(1440);
    else if (lower === '4') applyWidth(768);
    else if (lower === '5') applyWidth(390);
    else if (lower === '[') stepRoute(-1);
    else if (lower === ']') stepRoute(1);
  };
  document.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const t = e.target;
    const typing = Boolean(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/i.test(t.tagName || '')));
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      runShellShortcut('palette');
      return;
    }
    if (e.key === 'Escape') {
      if (cancelActiveDrag()) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      runShellShortcut('Escape');
      return;
    }
    if (typing || iframeCopyEditing || e.ctrlKey || e.metaKey || e.altKey) return;
    const lower = e.key.toLowerCase();
    if (['c', 'r', 'e', 'g', 'p', 't', '1', '2', '3', '4', '5', '[', ']'].includes(lower) || e.key === '?') {
      e.preventDefault();
      runShellShortcut(e.key === '?' ? '?' : lower);
    }
  });
  stage.addEventListener('pointerdown', (e) => {
    if (e.target === stage || e.target === dualStage) {
      const ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA|SELECT)$/i.test(ae.tagName || '')) ae.blur();
    }
  });
  if (exitStressBtn) exitStressBtn.addEventListener('click', () => setStressPreset('real'));
  if (siteSharedPill) siteSharedPill.addEventListener('click', () => selectTab('notes'));
  if (siteSharedOpen) siteSharedOpen.addEventListener('click', () => selectTab('notes'));

  paneDesktop.addEventListener('pointerdown', () => setActivePane('desktop'));
  panePhone.addEventListener('pointerdown', () => setActivePane('phone'));
  syncBtn.addEventListener('click', () => {
    syncScroll = !syncScroll;
    syncBtn.setAttribute('aria-pressed', String(syncScroll));
    const st = syncBtn.querySelector('.size');
    if (st) st.textContent = syncScroll ? 'ON' : 'OFF';
  });
  dualBtn.addEventListener('click', () => setMode({ dual: !dualMode, compare: false }));
  if (viewPageBtn) viewPageBtn.addEventListener('click', () => setViewMode('page'));
  if (viewSiteBtn) viewSiteBtn.addEventListener('click', () => setViewMode('site'));
  for (const db of densityBtns) db.addEventListener('click', () => setSiteDensity(db.dataset.density));
  for (const fb of siteFilterBtns) fb.addEventListener('click', () => { siteFilter = fb.dataset.siteFilter || 'all'; renderSiteGrid(); });
  if (siteModeLiveBtn) siteModeLiveBtn.addEventListener('click', () => { if (!siteThumbMode) return; siteThumbMode = false; renderSiteGrid(); });
  if (siteModeThumbsBtn) siteModeThumbsBtn.addEventListener('click', () => { if (siteThumbMode) return; siteThumbMode = true; renderSiteGrid(); });
  if (siteRefreshBtn) siteRefreshBtn.addEventListener('click', () => loadOverview());
  if (siteNoteBtn) siteNoteBtn.addEventListener('click', () => {
    currentDraft = {
      kind: 'site',
      scope: 'shared',
      page: '*',
      selector: 'site',
      label: 'Shared across site',
      ...(stressPreset !== 'real' ? { stressPreset } : {}),
    };
    draftSourceFrame = null;
    commentTarget.textContent = 'Shared site note (applies across routes)';
    syncCmsToggles();
    commentComposer.hidden = false;
    selectTab('notes');
    window.setTimeout(() => commentText.focus(), 40);
  });
  for (const sb of stressBtns) sb.addEventListener('click', () => setStressPreset(sb.dataset.stress));
  if (compareBtn) compareBtn.addEventListener('click', () => setMode({ dual: false, compare: !compareMode }));
  for (const btn of document.querySelectorAll('[data-cmd]')) {
    btn.addEventListener('click', () => {
      const cmd = btn.dataset.cmd;
      if (cmd === 'copy-edit' && stressPreset !== 'real') {
        btn.setAttribute('aria-pressed', 'false');
        setModeHint('Exit stress mode before editing copy');
        return;
      }
      const isCanvasTool = cmd === 'pick' || cmd === 'remix' || cmd === 'copy-edit';
      const isGlobalToggle = cmd === 'guides' || cmd === 'reduced-motion' || cmd === 'pause-motion';
      if (isCanvasTool || isGlobalToggle) {
        const nextOn = btn.getAttribute('aria-pressed') !== 'true';
        btn.setAttribute('aria-pressed', String(nextOn));
        if (isCanvasTool && nextOn) {
          for (const other of ['pick', 'remix', 'copy-edit']) {
            if (other !== cmd) {
              const ob = document.querySelector('[data-cmd="' + other + '"]');
              if (ob) ob.setAttribute('aria-pressed', 'false');
            }
          }
          disarmTunePick({ clearHint: false });
          disarmFocalPick({ clearHint: false });
          if (focalState) closeFocalInspector({ resetStyles: false });
          if (cmd === 'remix') { selectTab('remix'); setModeHint('Click a section or block · Esc exits'); }
          else if (cmd === 'pick') { selectTab('notes'); setModeHint('Click any element or drag · Esc exits'); }
          else if (cmd === 'copy-edit') { setModeHint('Click heading/text · Enter saves · Esc cancels'); }
        } else if (isCanvasTool && !nextOn) {
          setModeHint('');
        }
        if (isCanvasTool) syncRemixEmpty();
        const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
        for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: cmd, enabled: nextOn });
        return;
      }
      postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: cmd });
    });
  }

  if (typeof ResizeObserver !== 'undefined') {
    const fitRo = new ResizeObserver(() => window.requestAnimationFrame(() => syncFit()));
    fitRo.observe(stage);
  }
  window.addEventListener('resize', () => { syncFit(); syncSize(); renderStagingStrips(); });
  document.getElementById('replay-btn').addEventListener('click', () => {
    stateFocusOn = false;
    stateFocus.setAttribute('aria-pressed', 'false');
    for (const cmd of ['guides', 'pause-motion', 'reduced-motion', 'pick', 'remix', 'copy-edit']) {
      const b = document.querySelector('[data-cmd="' + cmd + '"]');
      if (b) b.setAttribute('aria-pressed', 'false');
    }
    disarmTunePick();
    setModeHint('');
    const f = activeFrame();
    try { f.contentWindow.location.reload(); } catch { f.src = f.src; }
  });
  if (fullBtn) fullBtn.addEventListener('click', () => setMode({ dual: false, compare: false, full: true }));
  for (const btn of btns) btn.addEventListener('click', () => applyWidth(Number(btn.dataset.w)));

  let cancelCompareDrag = () => false;
  if (compareDivider && compareStage) {
    let cmpPct = 50;
    let cmpDrag = null;
    let cmpRaf = 0;
    let cmpPendingPct = null;
    const setSplit = (pct) => {
      const clamped = Math.max(0, Math.min(100, pct));
      cmpPct = clamped;
      compareTop.style.clipPath = 'inset(0 ' + (100 - clamped).toFixed(2) + '% 0 0)';
      compareDivider.style.left = clamped.toFixed(2) + '%';
      compareDivider.setAttribute('aria-valuenow', String(Math.round(clamped)));
    };
    const scheduleSplit = (pct) => {
      cmpPendingPct = pct;
      if (cmpRaf) return;
      cmpRaf = window.requestAnimationFrame(() => {
        cmpRaf = 0;
        const next = cmpPendingPct;
        cmpPendingPct = null;
        if (next !== null) setSplit(next);
      });
    };
    const endCmpDrag = (e, { restore = false } = {}) => {
      if (!cmpDrag) return false;
      const drag = cmpDrag;
      cmpDrag = null;
      const pending = cmpPendingPct;
      cmpPendingPct = null;
      if (cmpRaf) {
        window.cancelAnimationFrame(cmpRaf);
        cmpRaf = 0;
      }
      if (compareLeft) compareLeft.style.pointerEvents = drag.prevLeftPe;
      if (compareRight) compareRight.style.pointerEvents = drag.prevRightPe;
      document.documentElement.style.userSelect = drag.prevUserSelect;
      delete compareDivider.dataset.dragging;
      if (e && typeof e.pointerId === 'number') {
        try { compareDivider.releasePointerCapture(e.pointerId); } catch {}
      } else {
        try { compareDivider.releasePointerCapture(drag.pointerId); } catch {}
      }
      if (restore) setSplit(drag.startPct);
      else if (pending !== null) setSplit(pending);
      return true;
    };
    cancelCompareDrag = () => endCmpDrag(null, { restore: true });
    setSplit(50);
    compareDivider.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const r = compareStage.getBoundingClientRect();
      cmpDrag = {
        pointerId: e.pointerId,
        left: r.left,
        width: Math.max(1, r.width),
        startPct: cmpPct,
        prevUserSelect: document.documentElement.style.userSelect,
        prevLeftPe: compareLeft ? compareLeft.style.pointerEvents : '',
        prevRightPe: compareRight ? compareRight.style.pointerEvents : '',
      };
      if (compareLeft) compareLeft.style.pointerEvents = 'none';
      if (compareRight) compareRight.style.pointerEvents = 'none';
      document.documentElement.style.userSelect = 'none';
      compareDivider.dataset.dragging = 'true';
      try { compareDivider.setPointerCapture(e.pointerId); } catch {}
    });
    compareDivider.addEventListener('pointermove', (e) => {
      if (!cmpDrag) return;
      scheduleSplit(((e.clientX - cmpDrag.left) / cmpDrag.width) * 100);
    });
    compareDivider.addEventListener('pointerup', (e) => endCmpDrag(e));
    compareDivider.addEventListener('pointercancel', (e) => endCmpDrag(e));
    compareDivider.addEventListener('lostpointercapture', (e) => endCmpDrag(e));
    compareDivider.addEventListener('dblclick', () => setSplit(50));
    compareDivider.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft') { e.preventDefault(); setSplit(cmpPct - step); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); setSplit(cmpPct + step); }
      else if (e.key === 'Home') { e.preventDefault(); setSplit(0); }
      else if (e.key === 'End') { e.preventDefault(); setSplit(100); }
      else if (e.key === 'Escape' && cmpDrag) { e.preventDefault(); e.stopPropagation(); endCmpDrag(null, { restore: true }); }
    });
  }

  let dragState = null;
  let resizeRaf = 0;
  let pendingWidth = null;
  const endDrag = (e, { commit = false, restore = false } = {}) => {
    if (!dragState) return false;
    const drag = dragState;
    dragState = null;
    const queued = pendingWidth;
    pendingWidth = null;
    if (resizeRaf) {
      window.cancelAnimationFrame(resizeRaf);
      resizeRaf = 0;
    }
    frame.style.pointerEvents = drag.prevPointerEvents;
    document.documentElement.style.userSelect = drag.prevUserSelect;
    delete handle.dataset.dragging;
    if (e && typeof e.pointerId === 'number') {
      try { handle.releasePointerCapture(e.pointerId); } catch {}
    } else {
      try { handle.releasePointerCapture(drag.pointerId); } catch {}
    }
    if (restore) {
      applyWidth(drag.startWidth);
    } else if (commit) {
      const target = queued !== null ? queued : curWidth;
      if (drag.moved || target !== drag.startWidth) applyWidth(target);
    }
    return true;
  };
  const cancelActiveDrag = () => endDrag(null, { restore: true }) || cancelCompareDrag() || cancelRoundDrag() || cancelCompassDrag();
  handle.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startWidth: curWidth,
      startScale: curScale || 1,
      prevPointerEvents: frame.style.pointerEvents,
      prevUserSelect: document.documentElement.style.userSelect,
      moved: false,
    };
    frame.style.pointerEvents = 'none';
    document.documentElement.style.userSelect = 'none';
    handle.dataset.dragging = 'true';
    try { handle.setPointerCapture(e.pointerId); } catch {}
  });
  handle.addEventListener('pointermove', (e) => {
    if (!dragState) return;
    dragState.moved = true;
    pendingWidth = clampWidth(Math.round(dragState.startWidth + ((e.clientX - dragState.startX) * 2) / dragState.startScale));
    if (resizeRaf) return;
    resizeRaf = window.requestAnimationFrame(() => {
      resizeRaf = 0;
      const next = pendingWidth;
      pendingWidth = null;
      if (next !== null) applyWidth(next, { deferCommit: true });
    });
  });
  handle.addEventListener('pointerup', (e) => endDrag(e, { commit: true }));
  handle.addEventListener('pointercancel', (e) => endDrag(e, { commit: false }));
  handle.addEventListener('lostpointercapture', (e) => endDrag(e, { commit: false }));
  handle.addEventListener('dblclick', () => applyWidth(defaultWidth));
  handle.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 50 : 10;
    if (e.key === 'ArrowLeft') { e.preventDefault(); applyWidth(curWidth - step); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); applyWidth(curWidth + step); }
    else if (e.key === 'Home') { e.preventDefault(); applyWidth(320); }
    else if (e.key === 'End') { e.preventDefault(); applyWidth(1600); }
    else if (e.key === 'Escape' && dragState) { e.preventDefault(); e.stopPropagation(); endDrag(null, { restore: true }); }
  });

  syncStressUi();
  if (viewMode === 'site') setViewMode('site');
  else if (fullMode && !dualMode) setMode({ dual: false, compare: false, full: true });
  else { syncFit(); syncSize(); }
  loadVariants();
})();
