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
  const stageRecovery = document.getElementById('stage-recovery');
  const stageRecoveryTitle = document.getElementById('stage-recovery-title');
  const stageRecoveryDetail = document.getElementById('stage-recovery-detail');
  const stageRecoveryRetry = document.getElementById('stage-recovery-retry');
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
  const pendingScrubFrames = new Set();
  let scrubberViewport = { width: 1440, height: 900 };
  let scrubberPlayRaf = 0;
  let scrubberPlayLastTs = 0;
  let modeSettleTimer = 0;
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
  let pendingNavTarget = null;
  let pendingNavAt = 0;
  const pendingNavAligned = new Set();
  let peerSync = null;
  let tunerChanges = [];
  let latestShaderMeta = null;
  let shaderBaselinePreset = null;
  let shaderPresetOverride = null;
  let remixComparePrevFocus = null;
  let compassPrevFocus = null;
  let roundPrevFocus = null;
  let palettePrevFocus = null;
  let activeTab = 'notes';
  let lastMainTab = 'notes';
  let reviewContext = null;
  let railOpen = window.innerWidth >= 820;
  let iframeCopyEditing = false;
  const diagByFrame = new Map();
  const frameLoadErrorByPane = new Map();
  let upstreamHealth = { configuredOrigin: '', activeOrigin: '', reachable: null, error: '' };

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
    const check = validateShellMessage(msg, { clientMode: false });
    if (!check.ok) {
      if (!check.ignored) recordProtocolRejection('shell-send', msg, check.reason);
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
  const restoreStageFocus = (prevEl, fallbackEl, stageEl) => {
    const active = document.activeElement;
    const lostFocus = !active || active === document.body || (stageEl && stageEl.contains(active));
    if (!lostFocus) return;
    const next = (prevEl && prevEl.isConnected && !prevEl.hidden) ? prevEl : fallbackEl;
    if (next && next.isConnected && typeof next.focus === 'function') {
      try { next.focus(); } catch {}
    }
  };
  const hasAnyLiveRootTune = () => Boolean(
    (tunerChanges || []).some((tc) => tc && tc.target === ':root' && tc.property)
    || (shaderPresetOverride && shaderPresetOverride !== shaderBaselinePreset),
  );
  const buildTunerEditPayload = (tc) => {
    if (!tc || !tc.target || !tc.property || tc.after === undefined) return null;
    const rawAfter = String(tc.after ?? '').trim();
    const m = /^(-?(?:\d+\.?\d*|\.\d+))([a-z%]*)$/i.exec(rawAfter);
    return {
      targetSelector: tc.target,
      property: tc.property,
      value: m ? Number(m[1]) : rawAfter,
      unit: m ? m[2] : '',
      cssValue: rawAfter,
      initialDisplay: tc.before || '',
      ...(tc.token ? { token: tc.token } : {}),
    };
  };
  const replayRootTunerEditsToFrame = (targetFrame) => {
    if (!targetFrame) return;
    for (const tc of (tunerChanges || [])) {
      if (!tc || tc.target !== ':root' || !tc.property) continue;
      const edit = buildTunerEditPayload(tc);
      if (edit) {
        postToFrame(targetFrame, { type: 'baseline-review:cmd', action: 'apply-tuner', edit });
      }
    }
    if (shaderPresetOverride) {
      postToFrame(targetFrame, { type: 'baseline-review:cmd', action: 'set-shader-preset', preset: shaderPresetOverride });
    }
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
