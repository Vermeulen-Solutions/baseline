(() => {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.querySelector('baseline-review-overlay')) return;


  const OVERLAY_CSS = /*__BR_OVERLAY_CSS__*/'';

  /*__BR_OVERLAY_DOM__*/

  /*__BR_OVERLAY_STRESS__*/

  class BaselineReviewOverlay extends HTMLElement {
    connectedCallback() {
      if (this._mounted) return;
      this._mounted = true;

      const isFramed = (() => {
        try { return window.self !== window.top; } catch { return true; }
      })();
      this._isFramed = isFramed;
      this._clientMode = Boolean(window.__BR_CLIENT_MODE__);
      this._clientLang = 'en';
      this._clientAuthorName = '';
      try {
        this._clientAuthorName = String(window.localStorage.getItem('br_client_author_name') || '').trim().slice(0, 60);
      } catch {}

      this.state = {
        pickMode: false,
        copyMode: false,
        motionPaused: false,
        motionSpeed: 1,
        drawerOpen: false,
        tunerOpen: false,
        tunePickMode: false,
        tuneTargetEl: null,
        sendOpen: false,
        collapsed: false,
        filter: 'open',
        allPages: false,
        revision: -1,
        lastSentAt: null,
        comments: [],
        unanchoredIds: new Set(),
        direction: null,
        mark: null,
        sendNote: '',
        pages: [],
        activeId: null,
        draft: null,
        draftTags: [],
        draftEls: [],
        hoverEl: null,
        selected: [],
      };
      this._tunerEdits = new Map();
      this._activeCopyEdit = null;
      this._eventSource = null;
      this._pauseStyleEl = null;
      this._pausedAnims = [];
      this._pausedVideos = [];
      this._pausedGsapTimelines = [];
      this._pausedLenis = false;
      this._recentErrors = [];
      this._altHoldPick = false;
      this._selectYielding = false;
      this._drag = null;
      this._suppressNextClick = false;
      this._stressPreset = 'real';
      this._stressSnapshot = null;
      this._clsValue = 0;
      this._clsIgnoreUntil = 0;
      this._clsObserver = null;
      if (typeof PerformanceObserver === 'function') {
        try {
          const po = new PerformanceObserver((list) => {
            if (typeof performance !== 'undefined' && performance.now() < this._clsIgnoreUntil) return;
            for (const entry of list.getEntries()) {
              if (!entry.hadRecentInput && Number.isFinite(entry.value)) this._clsValue += entry.value;
            }
          });
          po.observe({ type: 'layout-shift', buffered: true });
          this._clsObserver = po;
        } catch {}
      }

      const shadow = this.attachShadow({ mode: 'open' });
      let adopted = false;
      try {
        if (typeof CSSStyleSheet !== 'undefined' && 'adoptedStyleSheets' in shadow) {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(OVERLAY_CSS);
          shadow.adoptedStyleSheets = [sheet];
          adopted = true;
        }
      } catch {
        adopted = false;
      }

      shadow.innerHTML = `${adopted ? '' : `<style>${OVERLAY_CSS}</style>`}
        <div class="target-boxes"></div>
        <div class="select-boxes"></div>
        <div class="region-drag-box" hidden></div>
        <div class="hover-box" hidden></div>
        <div class="hover-tip" hidden></div>
        <div class="flash-box" hidden></div>
        <div class="pick-hint" hidden><span class="pick-hint__dot" aria-hidden="true"></span><span>Click element · Drag region · Shift+click multi · Esc exits</span></div>
        <div class="pins"></div>
        <div class="popover thread" role="dialog" aria-label="Comment thread" hidden></div>
        <form class="popover composer" role="dialog" aria-label="Add review comment" hidden>
          <div class="popover__head">
            <span class="popover__sel" data-composer-target></span>
            <span>Enter saves · Esc cancels</span>
          </div>
          <div class="tag-chips" role="group" aria-label="Quick tags">
            ${QUICK_TAGS.filter((t) => t.id !== 'keep').map((t) => `<button type="button" class="tag-chip" data-tag="${t.id}" aria-pressed="false">${t.label}</button>`).join('')}
          </div>
          <textarea placeholder="Write what should change (or pick tags / 👍 Keep)..." aria-label="Comment text"></textarea>
          <div class="row row--between">
            <button type="button" class="btn btn--ghost" data-act="quick-keep" title="Mark as good with zero typing">👍 Keep</button>
            <div class="row">
              <button type="button" class="btn btn--ghost" data-act="cancel-compose">Cancel</button>
              <button type="submit" class="btn btn--primary">Save comment</button>
            </div>
          </div>
        </form>
        <form class="popover send-popover" role="dialog" aria-label="Send review verdict" hidden>
          <div class="popover__head">
            <span>Send to agent</span>
            <span>Esc cancels</span>
          </div>
          <div class="send-field">
            <span>Overall direction (optional)</span>
            <div class="direction-group" role="group" aria-label="Overall direction">
              ${DIRECTIONS.map((d) => `<button type="button" class="direction-pill" data-direction="${d.id}" aria-pressed="false">${d.label}</button>`).join('')}
            </div>
          </div>
          <label class="send-field">
            <span>Mark (0-10, optional)</span>
            <input type="number" class="send-input" data-send-mark min="0" max="10" step="0.1" placeholder="e.g. 7.5">
          </label>
          <label class="send-field">
            <span>Overall note (optional)</span>
            <input type="text" class="send-input" data-send-note placeholder="Synthesis note for next round...">
          </label>
          <div class="row">
            <button type="button" class="btn btn--ghost" data-act="cancel-send">Cancel</button>
            <button type="submit" class="btn btn--primary">Send review</button>
          </div>
        </form>
        <aside class="drawer" role="dialog" aria-label="Review comments" hidden>
          <div class="drawer__head">
            <div class="drawer__title">
              <div class="row">
                <span>Review comments</span>
                <span class="badge badge--warn" data-unanchored hidden>0 unanchored</span>
              </div>
              <button type="button" class="btn btn--icon" data-act="close-drawer" aria-label="Close comments">×</button>
            </div>
            <div class="row row--between">
              <div class="filters" role="group" aria-label="Filter status">
                <button type="button" class="pill" data-filter="open" aria-pressed="true">Open</button>
                <button type="button" class="pill" data-filter="resolved" aria-pressed="false">Resolved</button>
                <button type="button" class="pill" data-filter="all" aria-pressed="false">All</button>
              </div>
              <button type="button" class="pill" data-act="toggle-scope" aria-pressed="false">All pages</button>
            </div>
          </div>
          <div class="drawer__list"></div>
        </aside>
        <aside class="tuner" role="dialog" aria-label="Live tuner" hidden>
          <div class="drawer__head">
            <div class="drawer__title">
              <span>Live tuner</span>
              <div class="row">
                <button type="button" class="pill" data-act="tune-pick" aria-pressed="false">Pick element</button>
                <button type="button" class="btn btn--icon" data-act="close-tuner" aria-label="Close live tuner">×</button>
              </div>
            </div>
          </div>
          <div class="tuner__body"></div>
          <div class="tuner__foot">
            <input type="text" class="tuner__note" placeholder="Optional note for comment..." aria-label="Tuner comment note">
            <div class="row row--between">
              <span class="tuner__val" data-tuner-changed>0 changed</span>
              <div class="row">
                <button type="button" class="btn btn--ghost" data-act="tune-reset" disabled>Reset</button>
                <button type="button" class="btn btn--ghost" data-act="tune-copy" disabled>Copy CSS</button>
                <button type="button" class="btn btn--primary" data-act="tune-save" disabled>Save as comment</button>
              </div>
            </div>
          </div>
        </aside>
        <div class="select-bar" hidden>
          <span data-sel-count>0 selected</span>
          <button type="button" class="btn btn--primary" data-act="comment-group">Comment</button>
          <button type="button" class="btn btn--ghost" data-act="clear-select">Clear</button>
        </div>
        <div class="top-vp-bar" role="region" aria-label="Viewport controls" ${isFramed ? 'hidden' : ''}>
          <button type="button" class="btn" data-act="replay" title="Reload preview to replay motion">Replay</button>
          <div class="top-vp-group" data-vp role="group" aria-label="Preview width">
            <button type="button" class="btn" data-act="vp-full" aria-pressed="true">Full</button>
            <button type="button" class="btn" data-act="vp" data-w="1440">1440</button>
            <button type="button" class="btn" data-act="vp" data-w="768">768</button>
            <button type="button" class="btn" data-act="vp" data-w="390">390</button>
          </div>
        </div>
        <button type="button" class="collapsed-pill" data-act="expand" aria-label="Expand review bar" hidden>
          ${ICONS.comment}
          <span>Review</span>
          <span class="badge" data-collapsed-count hidden>0</span>
          ${ICONS.expand}
        </button>
        <nav class="toolbar" aria-label="Review controls">
          <span class="sse-dot" data-sse="connecting" title="Live sync status" aria-hidden="true"></span>
          <span class="status" role="status" hidden></span>
          <button type="button" class="btn" data-act="pick" aria-label="Comment tool" aria-pressed="false" title="Click element, drag region, Shift+click multiple, or hold Alt (c)">${ICONS.comment}<span>Comment</span></button>
          <button type="button" class="btn" data-act="tune" aria-pressed="false" aria-expanded="false" title="Open live tuner (t)">${ICONS.tune}<span>Tune</span></button>
          <button type="button" class="btn" data-act="copy-edit" aria-pressed="false" title="Click text to edit copy inline (e)">${ICONS.editText}<span>Edit text</span></button>
          <button type="button" class="btn" data-act="pause-motion" aria-pressed="false" title="Pause CSS, WAAPI, GSAP, Lenis, WebGL, and video motion (p)">${ICONS.pause}<span>Pause</span></button>
          <div class="nav-group" data-nav hidden>
            <button type="button" class="btn btn--icon" data-act="prev" aria-label="Previous page">‹</button>
            <select class="nav-select" aria-label="Select page or version"></select>
            <button type="button" class="btn btn--icon" data-act="next" aria-label="Next page">›</button>
          </div>
          <button type="button" class="btn" data-act="drawer" aria-expanded="false">
            ${ICONS.notes}<span>Notes</span> <span class="badge" data-count>0</span>
          </button>
          <button type="button" class="btn" data-act="copy">${ICONS.copy}<span>Copy</span></button>
          <button type="button" class="btn" data-act="send">${ICONS.send}<span>Send</span> <span class="badge badge--unsent" data-unsent-count hidden>0 unsent</span></button>
          <button type="button" class="btn btn--icon" data-act="collapse" aria-label="Collapse review bar" title="Collapse review bar">${ICONS.collapse}</button>
        </nav>
      `;

      this.els = {
        targetBoxes: shadow.querySelector('.target-boxes'),
        selectBoxes: shadow.querySelector('.select-boxes'),
        regionDragBox: shadow.querySelector('.region-drag-box'),
        selectBar: shadow.querySelector('.select-bar'),
        selectCount: shadow.querySelector('[data-sel-count]'),
        pickHint: shadow.querySelector('.pick-hint'),
        pickHintText: shadow.querySelector('.pick-hint span:last-child'),
        hoverBox: shadow.querySelector('.hover-box'),
        hoverTip: shadow.querySelector('.hover-tip'),
        flashBox: shadow.querySelector('.flash-box'),
        pins: shadow.querySelector('.pins'),
        thread: shadow.querySelector('.thread'),
        composer: shadow.querySelector('.composer'),
        composerTarget: shadow.querySelector('[data-composer-target]'),
        textarea: shadow.querySelector('.composer textarea'),
        quickKeepBtn: shadow.querySelector('[data-act="quick-keep"]'),
        sendPopover: shadow.querySelector('.send-popover'),
        sendMarkInput: shadow.querySelector('[data-send-mark]'),
        sendNoteInput: shadow.querySelector('[data-send-note]'),
        drawer: shadow.querySelector('.drawer'),
        drawerList: shadow.querySelector('.drawer__list'),
        unanchoredBadge: shadow.querySelector('[data-unanchored]'),
        tuner: shadow.querySelector('.tuner'),
        tunerBody: shadow.querySelector('.tuner__body'),
        tunerNote: shadow.querySelector('.tuner__note'),
        tunerPickBtn: shadow.querySelector('[data-act="tune-pick"]'),
        tunerResetBtn: shadow.querySelector('[data-act="tune-reset"]'),
        tunerCopyBtn: shadow.querySelector('[data-act="tune-copy"]'),
        tunerSaveBtn: shadow.querySelector('[data-act="tune-save"]'),
        tunerChangedCount: shadow.querySelector('[data-tuner-changed]'),
        toolbar: shadow.querySelector('.toolbar'),
        topVpBar: shadow.querySelector('.top-vp-bar'),
        sseDot: shadow.querySelector('.sse-dot'),
        collapsedPill: shadow.querySelector('.collapsed-pill'),
        collapsedCount: shadow.querySelector('[data-collapsed-count]'),
        status: shadow.querySelector('.status'),
        pickBtn: shadow.querySelector('[data-act="pick"]'),
        tuneBtn: shadow.querySelector('[data-act="tune"]'),
        copyEditBtn: shadow.querySelector('[data-act="copy-edit"]'),
        pauseMotionBtn: shadow.querySelector('[data-act="pause-motion"]'),
        navGroup: shadow.querySelector('[data-nav]'),
        navSelect: shadow.querySelector('.nav-select'),
        drawerBtn: shadow.querySelector('[data-act="drawer"]'),
        sendBtn: shadow.querySelector('[data-act="send"]'),
        unsentCountBadge: shadow.querySelector('[data-unsent-count]'),
        countBadge: shadow.querySelector('[data-count]'),
        scopeBtn: shadow.querySelector('[data-act="toggle-scope"]'),
      };

      this._raf = 0;
      this._jumpRaf = 0;
      this._flashTimer = 0;
      this._statusTimer = 0;
      this._pickStyleEl = null;
      this._bindEvents(shadow);
      this._installRuntimeCapture();
      this._installShellBridge();
      const isCurtainFrame = (() => {
        try { return Boolean(isFramed && new URLSearchParams(window.location.search).has('__br_cur')); } catch { return false; }
      })();
      if (isCurtainFrame) {
        this.els.toolbar.hidden = true;
        this.els.collapsedPill.hidden = true;
        if (this.els.pins) this.els.pins.hidden = true;
        this.style.setProperty('--br-toolbar-h', '0px');
      }
      if (!this._isFramed && this._clientMode) {
        if (this.els.topVpBar) this.els.topVpBar.hidden = true;
        if (this.els.tuneBtn) this.els.tuneBtn.hidden = true;
        if (this.els.pauseMotionBtn) this.els.pauseMotionBtn.hidden = true;
        if (this.els.drawerBtn) this.els.drawerBtn.hidden = true;
        const copyListBtn = shadow.querySelector('[data-act="copy"]');
        if (copyListBtn) copyListBtn.hidden = true;
        if (this.els.sendBtn) this.els.sendBtn.hidden = true;
      }
      this._loadPages();
      this._syncToolbarHeight();
      this._syncTopBarOffset();
      if (document.getElementById('review-tuner')) readTunerManifest();
      if (!this._isFramed) {
        this._refresh(true, 'remote');
        this._connectSse();
        this._pollTimer = window.setInterval(() => {
          if (document.visibilityState === 'visible') this._refresh(false, 'remote');
        }, 5000);
      } else {
        this._setSseStatus('live');
      }
    }

    disconnectedCallback() {
      window.clearInterval(this._pollTimer);
      if (this._eventSource) {
        try { this._eventSource.close(); } catch {}
        this._eventSource = null;
      }
      this._setMotionPaused(false);
      if (this.state.motionSpeed !== 1) this._setMotionSpeed(1);
      this._setReducedMotion(false);
      this.setStress('real');
      if (this._clsObserver) {
        try { this._clsObserver.disconnect(); } catch {}
        this._clsObserver = null;
      }
      this._cancelActiveCopyEdit(true);
      this._uninstallRuntimeCapture();
      if (this._uninstallShellBridge) this._uninstallShellBridge();
      window.cancelAnimationFrame(this._raf);
      window.cancelAnimationFrame(this._jumpRaf);
      this._setPickStylesheet(false);
      if (this._cleanupGlobal) this._cleanupGlobal();
    }

    _pushRuntimeError(entry) {
      const msg = String(entry || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if (!msg) return;
      if (this._recentErrors[this._recentErrors.length - 1] === msg) return;
      this._recentErrors.push(msg);
      if (this._recentErrors.length > 20) this._recentErrors.shift();
    }

    _installRuntimeCapture() {
      this._onWinError = (event) => {
        if (event && event.target && event.target !== window && event.target instanceof Element) {
          if (this.contains(event.target)) return;
          const tag = event.target.tagName.toLowerCase();
          const url = event.target.getAttribute('src') || event.target.getAttribute('href') || '';
          if (url && !url.includes('/__review/')) this._pushRuntimeError(`resource ${tag} failed: ${url}`);
          return;
        }
        if (event && event.message) {
          this._pushRuntimeError(`error: ${event.message}`);
        }
      };
      this._onRejection = (event) => {
        const reason = event?.reason?.message || event?.reason || 'unhandledrejection';
        this._pushRuntimeError(`rejection: ${reason}`);
      };
      window.addEventListener('error', this._onWinError, true);
      window.addEventListener('unhandledrejection', this._onRejection);
      if (typeof console !== 'undefined' && typeof console.error === 'function' && !this._origConsoleError) {
        this._origConsoleError = console.error;
        console.error = (...args) => {
          try {
            const summary = args.map((a) => (typeof a === 'string' ? a : (a?.message || String(a)))).join(' ');
            if (summary && !summary.includes('/__review/')) this._pushRuntimeError(`console.error: ${summary}`);
          } catch {}
          return this._origConsoleError.apply(console, args);
        };
      }
    }

    _uninstallRuntimeCapture() {
      if (this._onWinError) window.removeEventListener('error', this._onWinError, true);
      if (this._onRejection) window.removeEventListener('unhandledrejection', this._onRejection);
      if (this._origConsoleError) {
        console.error = this._origConsoleError;
        this._origConsoleError = null;
      }
    }

    _runtimeContextFor(el) {
      if (!el || el.nodeType !== 1) return undefined;
      const interactionState = [':hover', ':focus', ':focus-visible', ':active'].filter((pseudo) => {
        try { return el.matches(pseudo); } catch { return false; }
      });
      const dark = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
      const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const mediaState = (dark || reduced)
        ? { colorScheme: dark ? 'dark' : 'light', reducedMotion: reduced, dpr: window.devicePixelRatio || 1 }
        : undefined;
      const role = el.getAttribute('role') || '';
      const ariaLabel = el.getAttribute('aria-label') || '';
      const tabindex = el.getAttribute('tabindex');
      const a11y = (role || ariaLabel || tabindex !== null)
        ? { ...(role ? { role } : {}), ...(ariaLabel ? { ariaLabel } : {}), ...(tabindex !== null ? { tabindex } : {}) }
        : undefined;
      const imgs = el.tagName === 'IMG' ? [el] : Array.from(el.querySelectorAll('img')).slice(0, 10);
      const brokenImages = imgs
        .filter((img) => img.complete && img.naturalWidth === 0)
        .map((img) => (img.getAttribute('alt') || img.getAttribute('src') || 'img').slice(0, 200))
        .slice(0, 5);
      const recentErrors = this._recentErrors.slice(-5);
      const out = {
        ...(interactionState.length ? { interactionState } : {}),
        ...(mediaState ? { mediaState } : {}),
        ...(a11y ? { a11y } : {}),
        ...(brokenImages.length ? { brokenImages } : {}),
        ...(recentErrors.length ? { recentErrors } : {}),
      };
      return Object.keys(out).length ? out : undefined;
    }

    _setSseStatus(status) {
      this._sseStatus = status;
      if (!this.els?.sseDot) return;
      this.els.sseDot.dataset.sse = status;
      this.els.sseDot.title = status === 'live' ? 'Live sync connected' : (status === 'reconnecting' ? 'Live sync reconnecting' : 'Live sync offline');
      this._postShellState();
    }

    _installShellBridge() {
      this._shellHosted = false;
      this._reducedMotion = false;
      this._guidesOn = false;
      this._remixMode = false;
      this._variantCache = new Map();
      this._variantOriginals = new Map();
      this._remixHoverEl = null;
      this._remixComposerEl = null;
      this._focalPickMode = false;
      this._focalTarget = null;
      this._focalOverlayEl = null;
      this._focalMutationObserver = null;
      this._focalOriginals = new Map();
      this._focalContrastTimer = 0;
      this._paneName = 'single';
      this._guidesEl = null;
      this._suppressScrollEcho = false;
      this._lastDiagnosticsKey = '';
      if (!this._isFramed) return;

      const onMessage = (event) => {
        if (event.origin !== window.location.origin) return;
        const data = event.data;
        if (!data || typeof data !== 'object') return;
        if (data.type === 'baseline-review:client-meta') {
          if (data.clientMode === true) this._clientMode = true;
          if (data.lang === 'fr' || data.lang === 'en') this._clientLang = data.lang;
          if (typeof data.authorName === 'string') this._clientAuthorName = data.authorName.trim().slice(0, 60);
          if (this.state.activeId) this._renderThread();
          return;
        }
        if (data.type === 'baseline-review:shell-ready') {
          this._shellHosted = true;
          if (data.pane === 'desktop' || data.pane === 'phone' || data.pane === 'single') {
            this._paneName = data.pane;
          }
          if (data.clientMode === true) this._clientMode = true;
          if (data.lang === 'fr' || data.lang === 'en') this._clientLang = data.lang;
          if (typeof data.authorName === 'string') this._clientAuthorName = data.authorName.trim().slice(0, 60);
          if (data.hidePins && this.els.pins) this.els.pins.hidden = true;
          this.els.toolbar.hidden = true;
          this.els.collapsedPill.hidden = true;
          this.style.setProperty('--br-toolbar-h', '0px');
          this._postShellState();
          if (!this._clientMode) {
            this._runDiagnostics();
            clearTimeout(this._settleDiagTimer);
            this._settleDiagTimer = window.setTimeout(() => this._runDiagnostics(), 420);
            this._postMotionInfo();
          }
          return;
        }
        if (data.type !== 'baseline-review:cmd') return;
        const act = data.action;
        if (this._clientMode && !['pick', 'copy-edit', 'apply-copy-preview', 'apply-store', 'clear-highlight', 'jump-section', 'clear-draft', 'scroll-ratio'].includes(act)) {
          return;
        }
        if (act === 'pick') this._setPickMode(typeof data.enabled === 'boolean' ? data.enabled : !this.state.pickMode);
        else if (act === 'remix') this._setRemixMode(typeof data.enabled === 'boolean' ? data.enabled : !this._remixMode);
        else if (act === 'focal-pick') this._setFocalPickMode(typeof data.enabled === 'boolean' ? data.enabled : !this._focalPickMode);
        else if (act === 'apply-focal') this._applyFocalCommand(data);
        else if (act === 'clear-focal') this._clearFocalOverlay(Boolean(data.reset));
        else if (act === 'set-variant') this._applyVariant(data.remixId, data.key ?? null, { focusSection: Boolean(data.focusSection) });
        else if (act === 'focus-section') this._focusSectionTarget(data.remixId || '', data.selector || '');
        else if (act === 'set-variant-targets') {
          this._variantTargets = Array.isArray(data.targets) ? data.targets : [];
          this._postVariantRects();
        }
        else if (act === 'copy-edit') this._setCopyMode(typeof data.enabled === 'boolean' ? data.enabled : !this.state.copyMode);
        else if (act === 'pause-motion') this._setMotionPaused(typeof data.enabled === 'boolean' ? data.enabled : !this.state.motionPaused);
        else if (act === 'motion-speed') this._setMotionSpeed(data.speed);
        else if (act === 'reduced-motion') this._setReducedMotion(typeof data.enabled === 'boolean' ? data.enabled : !this._reducedMotion);
        else if (act === 'guides') this._setGuides(typeof data.enabled === 'boolean' ? data.enabled : !this._guidesOn);
        else if (act === 'set-stress') this.setStress(data.preset || 'real');
        else if (act === 'apply-copy-preview') {
          if (data.selector && typeof data.text === 'string' && data.text.length > 0) {
            try {
              const target = document.querySelector(data.selector);
              const isContainer = target && /^(SECTION|MAIN|HEADER|FOOTER|BODY|HTML|ARTICLE|NAV|ASIDE)$/.test(target.tagName);
              const isSplit = Boolean(target && isSplitTextHost(target));
              const hasBlockKids = target && !isSplit && Boolean(target.querySelector?.('section, article, div, p, ul, ol, h1, h2, h3, h4, h5, h6, figure, table, form'));
              if (target && !isContainer && !hasBlockKids && !target.closest('baseline-review-overlay')) {
                target.textContent = data.text;
                if (isSplit && target.hasAttribute('aria-label')) target.setAttribute('aria-label', data.text);
              }
            } catch {}
          }
        }
        else if (act === 'apply-store' && data.store) this._applyStore(data.store, 'remote');
        else if (act === 'read-mood') this._postMoodBaseline();
        else if (act === 'apply-mood') this._applyMood(data.mood || {});
        else if (act === 'reset-mood') this._resetMood();
        else if (act === 'remix-step') this._stepRemixTarget(data.op);
        else if (act === 'remix-clear') this._clearRemixHover();
        else if (act === 'state-preview') this._setStatePreview(data.state || {});
        else if (act === 'read-sections') this._postSections();
        else if (act === 'read-motion-info') this._postMotionInfo();
        else if (act === 'capture-section-dna') this._postSectionDna(data.selector, data.label || '');
        else if (act === 'apply-order') this._applySectionOrder(data.order || []);
        else if (act === 'reset-order') this._resetSectionOrder();
        else if (act === 'read-tuner') this._postTunerData();
        else if (act === 'tune-pick') this._setTunePickMode(typeof data.enabled === 'boolean' ? data.enabled : !this.state.tunePickMode);
        else if (act === 'apply-tuner') this._applyShellTunerEdit(data.edit || {});
        else if (act === 'reset-tuner') {
          this._setTunePickMode(false);
          this._resetTuner();
          this._postTunerData();
        }
        else if (act === 'clear-tuner-changes') {
          this._tunerEdits.clear();
          this.state.tuneTargetEl = null;
          this._setTunePickMode(false);
          this._syncTunerFooter();
          this._postTunerData();
        }
        else if (act === 'highlight-section') this._highlightSection(data.selector);
        else if (act === 'clear-highlight') {
          window.cancelAnimationFrame(this._jumpRaf);
          this.state.hoverEl = null;
          this.els.hoverBox.hidden = true;
          this.els.hoverBox.style.cssText = '';
          this.els.hoverTip.hidden = true;
          this.els.flashBox.hidden = true;
          try { window.getSelection()?.removeAllRanges?.(); } catch {}
        }
        else if (act === 'jump-section' && (data.selector || data.commentId)) {
          if (data.commentId) {
            this._jumpTo(data.commentId);
          } else {
            this._jumpToSelector(data.selector, { scrollY: data.scrollY, label: data.label || '' });
          }
        }
        else if (act === 'pin-diagnostic' && data.selector) {
          this._pinDiagnosticTarget(data.selector, data.text || '', data.code || '');
        }
        else if (act === 'clear-draft') {
          this.state.draft = null;
          this.state.draftEls = [];
          this._layoutTargetBoxes();
        }
        else if (act === 'tune') this._setTuner(!this.state.tunerOpen);
        else if (act === 'drawer') this._setDrawer(!this.state.drawerOpen);
        else if (act === 'copy') this._copyOpen();
        else if (act === 'send') this._setSendPopover(!this.state.sendOpen);
        else if (act === 'prev') this._stepPage(-1);
        else if (act === 'next') this._stepPage(1);
        else if (act === 'run-diagnostics') this._runDiagnostics(true);
        else if (act === 'highlight-overflow') this._highlightOverflow();
        else if (act === 'scroll-ratio' && typeof data.ratio === 'number') {
          const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          const clampedRatio = Math.max(0, Math.min(1, data.ratio));
          this._suppressScrollEcho = true;
          this._scrollToY(clampedRatio * max, { immediate: true });
          if (document.querySelector('[data-shader-surface]')) {
            try { window.dispatchEvent(new CustomEvent('baseline:shader-redraw')); } catch {}
          }
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => { this._suppressScrollEcho = false; });
          });
        }
        this._postShellState();
      };

      let scrollRaf = 0;
      let scrollDiagTimer = 0;
      const scheduleScrollDiagnostics = () => {
        if (!this._shellHosted) return;
        clearTimeout(scrollDiagTimer);
        scrollDiagTimer = window.setTimeout(() => this._runDiagnostics(), 350);
      };
      const onScroll = () => {
        scheduleScrollDiagnostics();
        if (this._guidesOn && !scrollRaf) {
          scrollRaf = window.requestAnimationFrame(() => {
            scrollRaf = 0;
            this._renderGuides();
            this._postVariantRects();
            this._layoutFocalOverlay();
            this._layoutRemixHighlight();
            if (this._shellHosted && !this._suppressScrollEcho) {
              const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
              const ratio = max > 0 ? window.scrollY / max : 0;
              try { window.parent.postMessage({ type: 'baseline-review:scroll', ratio }, window.location.origin); } catch {}
            }
          });
          return;
        }
        if (!this._shellHosted || this._suppressScrollEcho || scrollRaf) {
          this._layoutFocalOverlay();
          this._layoutRemixHighlight();
          return;
        }
        scrollRaf = window.requestAnimationFrame(() => {
          scrollRaf = 0;
          this._postVariantRects();
          this._layoutFocalOverlay();
          this._layoutRemixHighlight();
          const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          const ratio = max > 0 ? window.scrollY / max : 0;
          try { window.parent.postMessage({ type: 'baseline-review:scroll', ratio }, window.location.origin); } catch {}
        });
      };

      let diagTimer = 0;
      const onResize = () => {
        // Reset synthetic layout shift triggered when the host shell resizes or toggles Dual/Full panes.
        try { this._clsObserver?.takeRecords?.(); } catch {}
        this._clsValue = 0;
        this._clsIgnoreUntil = (typeof performance !== 'undefined' ? performance.now() : 0) + 700;
        this._lastDiagnosticsKey = '';
        this._moodHeadBaselines = null;
        this._moodSecBaselines = null;
        if (this._lastMood) this._applyMood(this._lastMood);
        if (this._guidesOn) this._renderGuides();
        this._postVariantRects();
        this._layoutFocalOverlay();
        this._layoutRemixHighlight();
        clearTimeout(diagTimer);
        diagTimer = window.setTimeout(() => {
          this._runDiagnostics(true);
          if (this._shellHosted) {
            this._postMoodBaseline();
            this._postTunerData();
            if (this._focalTarget?.imgEl?.isConnected) this._scheduleFocalContrastSample();
          }
        }, 220);
      };

      window.addEventListener('message', onMessage);
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onResize, { passive: true });
      this._uninstallShellBridge = () => {
        window.removeEventListener('message', onMessage);
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onResize);
        clearTimeout(diagTimer);
        clearTimeout(scrollDiagTimer);
        clearTimeout(this._settleDiagTimer);
        clearTimeout(this._focalContrastTimer);
        this._setGuides(false);
        this._setRemixMode(false);
        this._setFocalPickMode(false);
        this._clearFocalOverlay(false);
      };

      try { window.parent.postMessage({ type: 'baseline-review:overlay-ready', route: currentRoute() }, window.location.origin); } catch {}
    }

    _positionHoverTip(r) {
      const tip = this.els.hoverTip;
      if (!tip || !r) return;
      tip.hidden = false;
      const tipRect = tip.getBoundingClientRect();
      const tipW = Math.min(Math.max(40, Math.ceil(tipRect.width || 180)), Math.max(80, window.innerWidth - 24));
      const tipH = Math.max(22, Math.ceil(tipRect.height || 26));
      let minTop = 8;
      for (const hdr of document.querySelectorAll('header[data-sticky-header], header')) {
        const cs = getComputedStyle(hdr);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        if (!hdr.hasAttribute('data-sticky-header') && cs.position !== 'sticky' && cs.position !== 'fixed') continue;
        const hr = hdr.getBoundingClientRect();
        if (hr.bottom > 0 && hr.top < 120) minTop = Math.max(minTop, Math.ceil(hr.bottom) + 6);
      }
      const preferredTop = r.top >= minTop + tipH + 4 ? r.top - tipH - 4 : Math.max(minTop, r.top + 8);
      const tipPos = clampBox(r.left + 8, preferredTop, tipW, tipH, 12);
      tip.style.left = `${tipPos.left}px`;
      tip.style.top = `${Math.max(minTop, tipPos.top)}px`;
    }

    _setRemixMode(on) {
      this._remixMode = Boolean(on);
      if (this._remixMode) {
        if (this.state.pickMode) this._setPickMode(false);
        if (this.state.copyMode) this._setCopyMode(false);
        if (this._focalPickMode) this._setFocalPickMode(false);
        if (!this._remixMoveHandler) {
          this._remixMoveHandler = (e) => {
            if (!this._remixMode) return;
            const raw = document.elementFromPoint(e.clientX, e.clientY);
            if (!raw || raw.closest?.('baseline-review-overlay')) {
              this.els.hoverBox.hidden = true;
              this.els.hoverTip.hidden = true;
              return;
            }
            const sec = raw.closest('main > section, section, header, footer');
            if (!sec) return;
            this._remixHoverEl = sec;
            const r = sec.getBoundingClientRect();
            this.els.hoverBox.hidden = false;
            this.els.hoverBox.style.cssText = `left:${Math.round(r.left)}px;top:${Math.round(r.top)}px;width:${Math.round(r.width)}px;height:${Math.round(r.height)}px;outline:2px solid #a78bfa;background:rgba(167,139,250,0.08);`;
            const ctx = sectionContextFor(sec);
            this.els.hoverTip.textContent = `Remix: ${ctx.sectionLabel || ctx.sectionSelector || 'section'}`;
            this._positionHoverTip(r);
          };
          this._remixClickHandler = (e) => {
            if (!this._remixMode) return;
            if (e.composedPath().some((n) => n?.tagName?.toLowerCase?.() === 'baseline-review-overlay')) return;
            e.preventDefault();
            e.stopPropagation();
            const raw = document.elementFromPoint(e.clientX, e.clientY);
            const sec = raw?.closest?.('main > section, section, header, footer');
            if (sec) this._openRemixComposer(sec, raw);
          };
          this._remixKeyHandler = (e) => {
            if (e.key === 'Escape' && this._remixMode) {
              e.preventDefault();
              this._setRemixMode(false);
              if (this._shellHosted) {
                try { window.parent.postMessage({ type: 'baseline-review:shortcut', key: 'Escape' }, window.location.origin); } catch {}
              }
            }
          };
        }
        window.addEventListener('pointermove', this._remixMoveHandler, true);
        window.addEventListener('click', this._remixClickHandler, true);
        window.addEventListener('keydown', this._remixKeyHandler, true);
        this._notify('Click a section to remix');
      } else {
        if (this._remixMoveHandler) window.removeEventListener('pointermove', this._remixMoveHandler, true);
        if (this._remixClickHandler) window.removeEventListener('click', this._remixClickHandler, true);
        if (this._remixKeyHandler) window.removeEventListener('keydown', this._remixKeyHandler, true);
        this.els.hoverBox.hidden = true;
        this.els.hoverBox.style.cssText = '';
        this.els.hoverTip.hidden = true;
        this._closeRemixComposer();
      }
      this._postShellState();
    }

    _closeRemixComposer() {
      if (this._remixComposerEl) {
        this._remixComposerEl.remove();
        this._remixComposerEl = null;
      }
    }

    _clearRemixHover() {
      this._remixTargetState = null;
      this.els.hoverBox.hidden = true;
      this.els.hoverBox.style.cssText = '';
      this.els.hoverTip.hidden = true;
    }

    _describeRemixTarget(el) {
      const sel = selectorFor(el);
      const tag = el.tagName.toLowerCase();
      const isSection = el.matches?.('main > section, section, header, footer');
      if (isSection) {
        const ctx = sectionContextFor(el);
        return { selector: ctx.sectionSelector || sel, label: ctx.sectionLabel || sel, tag };
      }
      const firstCls = el.classList?.[0] ? `.${el.classList[0]}` : '';
      const childCount = el.children?.length || 0;
      const suffix = childCount > 1 ? ` (${childCount} items)` : '';
      return { selector: sel, label: `${tag}${el.id ? '#' + el.id : firstCls}${suffix}`, tag };
    }

    _layoutRemixHighlight() {
      const st = this._remixTargetState;
      if (!st || !st.targetEl?.isConnected) return;
      const r = st.targetEl.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > window.innerHeight) {
        this.els.hoverBox.hidden = true;
        this.els.hoverTip.hidden = true;
        return;
      }
      const info = this._describeRemixTarget(st.targetEl);
      this.els.hoverBox.hidden = false;
      this.els.hoverBox.style.cssText = `left:${Math.round(r.left)}px;top:${Math.round(r.top)}px;width:${Math.round(r.width)}px;height:${Math.round(r.height)}px;outline:2px solid #a78bfa;background:rgba(167,139,250,0.08);`;
      this.els.hoverTip.textContent = `Remix ${st.scopeMode}: ${info.label}`;
      this._positionHoverTip(r);
    }

    _postRemixTargetState() {
      const st = this._remixTargetState;
      if (!st || !st.targetEl?.isConnected) return;
      const info = this._describeRemixTarget(st.targetEl);
      const r = st.targetEl.getBoundingClientRect();
      this._layoutRemixHighlight();
      try {
        window.parent.postMessage({
          type: 'baseline-review:remix-target',
          scopeMode: st.scopeMode,
          selector: info.selector,
          label: info.label,
          canParent: Boolean(st.targetEl.parentElement && st.targetEl.parentElement !== document.body && st.targetEl.parentElement !== document.documentElement),
          canInner: Boolean(st.targetEl !== st.blockEl && st.targetEl.contains(st.blockEl)),
          route: currentRoute(),
          pane: this._paneName || 'single',
          scrollY: Math.round(window.scrollY),
          viewport: { width: window.innerWidth, height: window.innerHeight },
          box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
          mediaAssets: this._collectPageMedia(),
        }, window.location.origin);
      } catch {}
    }

    _stepRemixTarget(op) {
      const st = this._remixTargetState;
      if (!st || !st.targetEl?.isConnected) return;
      if (op === 'section') {
        st.scopeMode = 'section';
        st.targetEl = st.secEl;
      } else if (op === 'block') {
        st.scopeMode = 'block';
        st.targetEl = st.blockEl;
      } else if (op === 'parent') {
        const p = st.targetEl.parentElement;
        if (p && p !== document.body && p !== document.documentElement) {
          st.targetEl = p;
          st.scopeMode = p.matches?.('main > section, section, header, footer') ? 'section' : 'block';
        }
      } else if (op === 'inner') {
        if (st.targetEl !== st.blockEl) {
          let cur = st.blockEl;
          while (cur && cur.parentElement && cur.parentElement !== st.targetEl) cur = cur.parentElement;
          if (cur && cur.parentElement === st.targetEl) {
            st.targetEl = cur;
            st.scopeMode = 'block';
          }
        }
      }
      this._postRemixTargetState();
    }

    _openRemixComposer(sec, clickedEl = null) {
      this._closeRemixComposer();
      const inlineTags = new Set(['span', 'em', 'strong', 'i', 'b', 'small', 'mark', 'a', 'svg', 'path', 'circle']);
      let blockEl = clickedEl && clickedEl !== sec ? clickedEl : sec;
      while (blockEl && blockEl !== sec && inlineTags.has(blockEl.tagName?.toLowerCase?.())) {
        blockEl = blockEl.parentElement;
      }
      if (!blockEl || !blockEl.isConnected) blockEl = sec;

      if (this._shellHosted) {
        this._remixTargetState = { secEl: sec, blockEl, targetEl: sec, scopeMode: 'section' };
        this._postRemixTargetState();
        return;
      }
      if (!this.shadowRoot) return;

      let targetEl = sec;
      let scopeMode = 'section';
      const intents = ['Bolder', 'Calmer', 'Asymmetric', 'Editorial', 'Tighter', 'More spacious', 'High contrast', 'Cardless'];
      const chosen = new Set();
      let variantCount = 3;

      const describeTarget = (el) => {
        const sel = selectorFor(el);
        const tag = el.tagName.toLowerCase();
        const isSection = el.matches?.('main > section, section, header, footer');
        if (isSection) {
          const ctx = sectionContextFor(el);
          return { selector: ctx.sectionSelector || sel, label: ctx.sectionLabel || sel, tag };
        }
        const firstCls = el.classList?.[0] ? `.${el.classList[0]}` : '';
        const childCount = el.children?.length || 0;
        const suffix = childCount > 1 ? ` (${childCount} items)` : '';
        return { selector: sel, label: `${tag}${el.id ? '#' + el.id : firstCls}${suffix}`, tag };
      };

      const paintTargetBox = () => {
        const r = targetEl.getBoundingClientRect();
        this.els.hoverBox.hidden = false;
        this.els.hoverBox.style.cssText = `left:${Math.round(r.left)}px;top:${Math.round(r.top)}px;width:${Math.round(r.width)}px;height:${Math.round(r.height)}px;outline:2px solid #a78bfa;background:rgba(167,139,250,0.08);`;
        const info = describeTarget(targetEl);
        this.els.hoverTip.textContent = `Remix ${scopeMode}: ${info.label}`;
        this._positionHoverTip(r);
      };

      const card = document.createElement('div');
      card.setAttribute('data-br-remix-composer', 'true');
      card.style.cssText = 'pointer-events:auto;position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483000;width:min(500px,calc(100vw - 24px));background:#18181b;color:#f4f4f5;border:1px solid rgba(167,139,250,0.5);border-radius:14px;padding:14px;box-shadow:0 20px 60px rgba(0,0,0,0.65);font:400 13px/1.4 system-ui,-apple-system,sans-serif;display:grid;gap:10px;';

      const head = document.createElement('div');
      head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';
      const title = document.createElement('strong');
      title.style.cssText = 'font-size:13px;color:#ede9fe;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.textContent = 'Close';
      closeBtn.style.cssText = 'border:1px solid rgba(255,255,255,0.16);background:transparent;color:#d4d4d8;border-radius:999px;padding:3px 10px;font:inherit;font-size:11px;cursor:pointer;';
      closeBtn.addEventListener('click', () => this._closeRemixComposer());
      head.append(title, closeBtn);

      const scopeRow = document.createElement('div');
      scopeRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:6px 8px;border-radius:9px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);font-size:11px;color:#c4b5fd;';
      const scopeBtns = document.createElement('div');
      scopeBtns.style.cssText = 'display:flex;align-items:center;gap:4px;';
      const mkScopeBtn = (txt, mode) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = txt;
        b.dataset.scope = mode;
        b.style.cssText = 'border:1px solid rgba(167,139,250,0.35);border-radius:999px;padding:2px 9px;font:600 11px/1.2 system-ui,sans-serif;cursor:pointer;';
        b.addEventListener('click', () => {
          scopeMode = mode;
          targetEl = mode === 'block' ? blockEl : sec;
          syncScopeUi();
        });
        return b;
      };
      const secBtn = mkScopeBtn('Section', 'section');
      const blkBtn = mkScopeBtn('Block', 'block');
      scopeBtns.append(secBtn, blkBtn);

      const stepBtns = document.createElement('div');
      stepBtns.style.cssText = 'display:flex;align-items:center;gap:4px;';
      const parentBtn = document.createElement('button');
      parentBtn.type = 'button';
      parentBtn.textContent = '↑ Parent';
      parentBtn.style.cssText = 'border:1px solid rgba(255,255,255,0.16);background:transparent;color:#e4e4e7;border-radius:7px;padding:2px 8px;font:inherit;font-size:11px;cursor:pointer;';
      parentBtn.addEventListener('click', () => {
        const p = targetEl.parentElement;
        if (!p || p === document.body || p === document.documentElement) return;
        targetEl = p;
        scopeMode = p.matches?.('main > section, section, header, footer') ? 'section' : 'block';
        syncScopeUi();
      });
      const innerBtn = document.createElement('button');
      innerBtn.type = 'button';
      innerBtn.textContent = '↓ Inner';
      innerBtn.style.cssText = 'border:1px solid rgba(255,255,255,0.16);background:transparent;color:#e4e4e7;border-radius:7px;padding:2px 8px;font:inherit;font-size:11px;cursor:pointer;';
      innerBtn.addEventListener('click', () => {
        if (targetEl === blockEl) return;
        let cur = blockEl;
        while (cur && cur.parentElement && cur.parentElement !== targetEl) cur = cur.parentElement;
        if (cur && cur.parentElement === targetEl) {
          targetEl = cur;
          scopeMode = 'block';
          syncScopeUi();
        }
      });
      stepBtns.append(parentBtn, innerBtn);
      scopeRow.append(scopeBtns, stepBtns);

      const syncScopeUi = () => {
        const info = describeTarget(targetEl);
        title.textContent = `Remix ${scopeMode}: ${info.label}`;
        for (const [btn, active] of [[secBtn, scopeMode === 'section'], [blkBtn, scopeMode === 'block']]) {
          btn.style.background = active ? '#a78bfa' : 'transparent';
          btn.style.color = active ? '#18181b' : '#ddd6fe';
          btn.setAttribute('aria-pressed', String(active));
        }
        parentBtn.disabled = !targetEl.parentElement || targetEl.parentElement === document.body;
        innerBtn.disabled = targetEl === blockEl || !targetEl.contains(blockEl);
        paintTargetBox();
      };
      syncScopeUi();

      const chipRow = document.createElement('div');
      chipRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;';
      for (const name of intents) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.textContent = name;
        chip.setAttribute('aria-pressed', 'false');
        chip.style.cssText = 'border:1px solid rgba(167,139,250,0.3);background:rgba(255,255,255,0.05);color:#ddd6fe;border-radius:999px;padding:4px 10px;font:inherit;font-size:12px;cursor:pointer;';
        chip.addEventListener('click', () => {
          const on = !chosen.has(name);
          if (on) chosen.add(name); else chosen.delete(name);
          chip.setAttribute('aria-pressed', String(on));
          chip.style.background = on ? '#a78bfa' : 'rgba(255,255,255,0.05)';
          chip.style.color = on ? '#18181b' : '#ddd6fe';
        });
        chipRow.appendChild(chip);
      }

      const ta = document.createElement('textarea');
      ta.rows = 2;
      ta.placeholder = 'Optional direction (e.g. split headline left, stacked proof right)…';
      ta.style.cssText = 'width:100%;box-sizing:border-box;border-radius:9px;border:1px solid rgba(255,255,255,0.16);background:#0f0f12;color:#f4f4f5;padding:8px 10px;font:inherit;font-size:12px;resize:vertical;';

      const foot = document.createElement('div');
      foot.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;';
      const countWrap = document.createElement('div');
      countWrap.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:12px;color:#a1a1aa;';
      const countLabel = document.createElement('span');
      countLabel.textContent = 'Variants:';
      countWrap.appendChild(countLabel);
      const countBtns = [2, 3].map((n) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = String(n);
        b.style.cssText = 'border:1px solid rgba(255,255,255,0.16);border-radius:7px;padding:3px 9px;font:inherit;font-size:12px;cursor:pointer;';
        b.addEventListener('click', () => { variantCount = n; syncCount(); });
        countWrap.appendChild(b);
        return { n, b };
      });
      const syncCount = () => {
        for (const item of countBtns) {
          const active = item.n === variantCount;
          item.b.style.background = active ? '#a78bfa' : 'transparent';
          item.b.style.color = active ? '#18181b' : '#d4d4d8';
          item.b.style.fontWeight = active ? '700' : '400';
        }
      };
      syncCount();

      const submitBtn = document.createElement('button');
      submitBtn.type = 'button';
      submitBtn.textContent = 'Request variants';
      submitBtn.style.cssText = 'border:0;border-radius:9px;background:#a78bfa;color:#18181b;padding:7px 14px;font:600 12px/1 system-ui,sans-serif;cursor:pointer;';
      submitBtn.addEventListener('click', async () => {
        const text = ta.value.trim();
        const intentTags = Array.from(chosen);
        if (!text && !intentTags.length) intentTags.push('Bolder');
        const info = describeTarget(targetEl);
        const r = targetEl.getBoundingClientRect();
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending…';
        try {
          const res = await fetch('/__review/comments', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              kind: 'remix',
              page: currentRoute(),
              selector: info.selector,
              label: info.label,
              sectionSelector: info.selector,
              sectionLabel: info.label,
              intentTags,
              variantCount,
              mediaAssets: this._collectPageMedia(),
              viewport: { width: window.innerWidth, height: window.innerHeight },
              pane: this._paneName || 'single',
              scrollY: Math.round(window.scrollY),
              box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
              ...(this._stressPreset && this._stressPreset !== 'real' ? { stressPreset: this._stressPreset } : {}),
              text: text || `Remix ${scopeMode} ${info.label} (${intentTags.join(', ')})`,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            await fetch('/__review/send', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ note: `Remix requested for ${info.label}` }),
            });
            if (data.store) this._applyStore(data.store, 'local');
            this._setRemixMode(false);
            this._notify(`Requested ${variantCount} variants`);
          } else {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Request variants';
            this._notify('Remix request failed');
          }
        } catch {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Request variants';
          this._notify('Remix request failed');
        }
      });

      foot.append(countWrap, submitBtn);
      card.append(head, scopeRow, chipRow, ta, foot);
      this.shadowRoot.appendChild(card);
      this._remixComposerEl = card;
    }

    _scrollToY(y, { immediate = true } = {}) {
      const top = Math.max(0, Math.round(Number(y) || 0));
      const lenis = window.smoothScroll;
      if (lenis && typeof lenis.scrollTo === 'function') {
        try { lenis.scrollTo(top, { immediate: Boolean(immediate), force: true }); } catch {}
      }
      if (immediate || !lenis) {
        try { window.scrollTo({ top, behavior: immediate ? 'instant' : 'smooth' }); } catch { window.scrollTo(0, top); }
      }
      try { window.__baselineMotion?.ScrollTrigger?.update?.(); } catch {}
      try { window.ScrollTrigger?.update?.(); } catch {}
    }

    _withMotionAndBehaviourRefresh(mutateDom, { preserveScroll = true, revealScope = null } = {}) {
      const savedScrollY = Math.round(window.scrollY);
      const wasPaused = Boolean(this.state?.motionPaused);
      try { window.__baselineMotion?.teardown?.(); } catch {}

      let result;
      try {
        result = mutateDom();
      } finally {
        try {
          if (document.documentElement.classList.contains('motion-prep')) {
            document.documentElement.classList.remove('motion-prep');
            document.documentElement.dataset.motionReady = 'true';
          }
        } catch {}

        try { document.dispatchEvent(new CustomEvent('baseline:behaviours-refresh')); } catch {}

        if (typeof window.__baselineMotion?.reinit === 'function') {
          try { window.__baselineMotion.reinit(); } catch {}
        } else if (window.__baselineMotion?.ScrollTrigger || window.ScrollTrigger) {
          try {
            window.dispatchEvent(new CustomEvent('baseline:tune', { detail: { reset: true, remix: true } }));
          } catch {}
          try { window.__baselineMotion?.ScrollTrigger?.refresh?.(); } catch {}
          try { window.__baselineMotion?.ScrollTrigger?.update?.(); } catch {}
          try { window.ScrollTrigger?.refresh?.(); } catch {}
          try { window.ScrollTrigger?.update?.(); } catch {}
        }

        const scopeRoot = typeof revealScope === 'function' ? revealScope(result) : (revealScope || document);
        try {
          const nodes = scopeRoot?.querySelectorAll ? scopeRoot.querySelectorAll('[data-motion-opening]') : [];
          for (const node of nodes) {
            if (window.getComputedStyle(node).opacity === '0') {
              node.style.opacity = '1';
              node.style.visibility = 'visible';
            }
          }
        } catch {}

        if (preserveScroll) {
          this._scrollToY(savedScrollY, { immediate: true });
        }

        if (wasPaused) {
          for (const tl of this._gsapTimelines()) {
            try {
              if (typeof tl.paused === 'function') tl.paused(true);
              else if (typeof tl.pause === 'function') tl.pause();
            } catch {}
          }
          try { window.smoothScroll?.stop?.(); } catch {}
          try {
            window.dispatchEvent(new CustomEvent('baseline:motion-pause', { detail: { paused: true } }));
          } catch {}
        } else {
          try { window.dispatchEvent(new CustomEvent('baseline:shader-redraw')); } catch {}
        }
      }
      return result;
    }

    _focusSectionTarget(remixId, selector) {
      let target = null;
      if (remixId) {
        const rec = this._variantOriginals.get(remixId);
        if (rec?.hostNode?.isConnected) target = rec.hostNode;
        else if (rec?.origNode?.isConnected) target = rec.origNode;
      }
      if (!target && selector) {
        try { target = document.querySelector(selector); } catch { target = null; }
      }
      if (!target) return;
      try {
        const hr = target.getBoundingClientRect();
        this._scrollToY(Math.max(0, Math.round(hr.top + window.scrollY)), { immediate: true });
      } catch {}
    }

    async _applyVariant(remixId, key, opts = null) {
      if (!remixId) return;
      const focusSection = Boolean(opts && opts.focusSection);
      const styleId = `__br-variant-${remixId}`;
      const existingStyle = document.getElementById(styleId);
      const record = this._variantOriginals.get(remixId);
      if (key && record?.hostNode?.isConnected && record.hostNode.getAttribute('data-br-variant') === `${remixId}:${key}`) {
        if (focusSection) this._focusSectionTarget(remixId, record.selector || '');
        return;
      }
      const applySeq = (this._variantApplySeq = (this._variantApplySeq || 0) + 1);
      if (!this._variantApplyByRemix) this._variantApplyByRemix = new Map();
      this._variantApplyByRemix.set(remixId, applySeq);

      // Restore original section DOM node (or remove inserted preview) cleanly
      const suppressClsForSwap = () => {
        try { this._clsObserver?.takeRecords?.(); } catch {}
        this._clsValue = 0;
        this._clsIgnoreUntil = (typeof performance !== 'undefined' ? performance.now() : 0) + 800;
        this._lastDiagnosticsKey = '';
      };
      if (!key) {
        suppressClsForSwap();
        this._withMotionAndBehaviourRefresh(() => {
          if (record && record.hostNode?.isConnected) {
            if (record.mode === 'insert') record.hostNode.remove();
            else if (record.origNode) record.hostNode.replaceWith(record.origNode);
            record.hostNode = null;
          }
          if (existingStyle) existingStyle.remove();
        }, { preserveScroll: true, revealScope: () => record?.origNode || document });
        if (this._guidesOn) this._renderGuides();
        this._reconcileFocalTarget();
        this._scheduleLayout();
        if (this._shellHosted) {
          window.requestAnimationFrame(() => {
            this._runDiagnostics(true);
            this._postVariantRects();
          });
        } else {
          window.requestAnimationFrame(() => this._postVariantRects());
        }
        return;
      }

      const cacheKey = `${remixId}:${key}`;
      let bundle = this._variantCache.get(cacheKey);
      if (!bundle) {
        try {
          const res = await fetch(`/__review/variants/${encodeURIComponent(remixId)}/${encodeURIComponent(key)}`, { cache: 'no-store' });
          if (!res.ok) return this._notify('Variant load failed');
          bundle = await res.json();
          this._variantCache.set(cacheKey, bundle);
        } catch {
          return this._notify('Variant load failed');
        }
      }
      if (this._variantApplyByRemix?.get(remixId) !== applySeq) return;

      const isInsert = bundle?.manifest?.mode === 'insert';
      const insertPos = bundle?.manifest?.insertPosition === 'before' ? 'before' : 'after';
      const sel = bundle?.manifest?.sectionSelector || record?.selector || '';

      if (isInsert) {
        let mountedHost = null;
        let missingAnchor = false;
        suppressClsForSwap();
        this._withMotionAndBehaviourRefresh(() => {
          let anchor = record?.origNode?.isConnected ? record.origNode : null;
          if (!anchor && sel) anchor = this._resolveAnchorBySelector(sel);
          if (!anchor || !anchor.parentElement) {
            missingAnchor = true;
            return null;
          }
          if (record?.hostNode?.isConnected) record.hostNode.remove();
          const host = document.createElement('div');
          host.setAttribute('data-br-variant', `${remixId}:${key}`);
          host.style.display = 'block';
          host.innerHTML = bundle.html;
          const insertTarget = isPinSpacer(anchor.parentElement) ? anchor.parentElement : anchor;
          if (insertPos === 'before') insertTarget.parentElement.insertBefore(host, insertTarget);
          else insertTarget.parentElement.insertBefore(host, insertTarget.nextSibling);
          this._variantOriginals.set(remixId, { origNode: anchor, hostNode: host, selector: sel, mode: 'insert' });
          let styleEl = existingStyle;
          if (!styleEl && document.head) {
            styleEl = document.createElement('style');
            styleEl.id = styleId;
            document.head.appendChild(styleEl);
          }
          if (styleEl) styleEl.textContent = bundle.scopedCss || '';
          mountedHost = host;
          return host;
        }, { preserveScroll: false, revealScope: () => mountedHost || document });
        if (missingAnchor || !mountedHost) {
          try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: true }, window.location.origin); } catch {}
          return;
        }
        try {
          const hr = mountedHost.getBoundingClientRect();
          const offset = focusSection ? 0 : window.innerHeight / 3;
          this._scrollToY(Math.max(0, Math.round(hr.top + window.scrollY - offset)), { immediate: focusSection });
        } catch {}
        try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: false }, window.location.origin); } catch {}
        if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
        this._reconcileFocalTarget();
        this._scheduleLayout();
        window.requestAnimationFrame(() => this._postVariantRects());
        return;
      }

      let missingTarget = false;
      let mountedHost = null;
      suppressClsForSwap();
      this._withMotionAndBehaviourRefresh(() => {
        let currentTarget = record?.hostNode?.isConnected ? record.hostNode : (record?.origNode?.isConnected ? record.origNode : null);
        if (!currentTarget && sel) {
          try { currentTarget = document.querySelector(sel); } catch { currentTarget = null; }
        }
        if (!currentTarget) {
          missingTarget = true;
          return null;
        }

        const saved = record || { origNode: currentTarget, hostNode: null, selector: sel, mode: 'replace' };
        if (!saved.hostNode) saved.origNode = currentTarget;

        const host = document.createElement('div');
        host.setAttribute('data-br-variant', `${remixId}:${key}`);
        host.style.display = 'block';
        host.innerHTML = bundle.html;
        for (const img of host.querySelectorAll('img')) {
          try { img.loading = 'eager'; img.decoding = 'sync'; img.decode?.().catch(() => {}); } catch {}
        }

        const swapTarget = isPinSpacer(currentTarget.parentElement) ? currentTarget.parentElement : currentTarget;
        swapTarget.replaceWith(host);
        saved.hostNode = host;
        this._variantOriginals.set(remixId, saved);

        let styleEl = existingStyle;
        if (!styleEl && document.head) {
          styleEl = document.createElement('style');
          styleEl.id = styleId;
          document.head.appendChild(styleEl);
        }
        if (styleEl) styleEl.textContent = bundle.scopedCss || '';
        mountedHost = host;
        return host;
      }, { preserveScroll: true, revealScope: () => mountedHost || document });

      if (missingTarget) {
        try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: true }, window.location.origin); } catch {}
        return;
      }

      if (focusSection && mountedHost) {
        try {
          const hr = mountedHost.getBoundingClientRect();
          this._scrollToY(Math.max(0, Math.round(hr.top + window.scrollY)), { immediate: true });
        } catch {}
      }

      try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: false }, window.location.origin); } catch {}
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
      this._reconcileFocalTarget();
      this._scheduleLayout();
      if (this._shellHosted) {
        window.requestAnimationFrame(() => {
          this._runDiagnostics(true);
          this._postVariantRects();
        });
      }
    }

    _resolveAnchorBySelector(sel) {
      if (!sel) return null;
      try {
        const direct = document.querySelector(sel);
        if (direct && direct.isConnected) return direct;
      } catch {}
      if (this._variantOriginals) {
        for (const rec of this._variantOriginals.values()) {
          if (rec && rec.mode !== 'insert' && rec.selector === sel && rec.hostNode?.isConnected) {
            return rec.hostNode;
          }
        }
      }
      return null;
    }

    _postVariantRects() {
      if (!this._shellHosted || !Array.isArray(this._variantTargets) || !this._variantTargets.length) return;
      const vh = window.innerHeight || 0;
      const vw = window.innerWidth || 0;
      let stickyHeaderBottom = 0;
      const hdr = document.querySelector('header[data-sticky-header], header, [role="banner"]');
      if (hdr && !hdr.closest('baseline-review-overlay')) {
        const hcs = window.getComputedStyle(hdr);
        if (hcs.position === 'sticky' || hcs.position === 'fixed') {
          const hr = hdr.getBoundingClientRect();
          if (hr.top <= 4 && hr.height > 0 && hr.height < 160) stickyHeaderBottom = Math.round(hr.bottom);
        }
      }
      const rects = [];
      for (const t of this._variantTargets) {
        if (!t || !t.id) continue;
        const record = this._variantOriginals?.get?.(t.id);
        let el = record?.hostNode?.isConnected ? record.hostNode : (record?.origNode?.isConnected ? record.origNode : null);
        if (!el && t.selector) {
          el = this._resolveAnchorBySelector(t.selector);
        }
        if (!el || !el.isConnected) {
          rects.push({ remixId: t.id, missing: true, visible: false, rect: null, stickyHeaderBottom });
          continue;
        }
        const r = el.getBoundingClientRect();
        const visible = r.height > 8 && r.width > 8 && r.bottom > 16 && r.top < vh - 16;
        let headingRect = null;
        try {
          const hEl = el.querySelector?.('h1, h2, h3');
          if (hEl && !hEl.closest('baseline-review-overlay')) {
            const hr = hEl.getBoundingClientRect();
            if (hr.width > 4 && hr.height > 4) {
              headingRect = {
                left: Math.round(hr.left),
                top: Math.round(hr.top),
                width: Math.round(hr.width),
                height: Math.round(hr.height),
              };
            }
          }
        } catch {}
        rects.push({
          remixId: t.id,
          missing: false,
          visible,
          stickyHeaderBottom,
          mode: t.mode === 'insert' ? 'insert' : 'replace',
          insertPosition: t.insertPosition === 'before' ? 'before' : 'after',
          insertActive: Boolean(record?.hostNode?.isConnected),
          ...(headingRect ? { headingRect } : {}),
          rect: {
            left: Math.round(r.left),
            top: Math.round(r.top),
            width: Math.round(r.width),
            height: Math.round(r.height),
            vw,
            vh,
          },
        });
      }
      try {
        window.parent.postMessage({ type: 'baseline-review:variant-rects', rects }, window.location.origin);
      } catch {}
    }

    _collectPageMedia() {
      const seen = new Set();
      const out = [];
      for (const img of document.querySelectorAll('img')) {
        if (img.closest('baseline-review-overlay')) continue;
        const raw = img.getAttribute('src') || img.currentSrc || '';
        if (!raw || raw.startsWith('data:')) continue;
        const rect = img.getBoundingClientRect();
        if (rect.width < 48 || rect.height < 36) continue;
        const key = raw.slice(0, 320);
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(key);
        if (out.length >= 8) break;
      }
      return out;
    }

    _cssColorToHex(raw) {
      const val = String(raw || '').trim();
      if (!val) return null;
      if (/^#[0-9a-f]{6}$/i.test(val)) return val.toLowerCase();
      if (/^#[0-9a-f]{3}$/i.test(val)) {
        return '#' + val[1] + val[1] + val[2] + val[2] + val[3] + val[3];
      }
      try {
        const probe = document.createElement('span');
        probe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;color:' + val;
        document.body.appendChild(probe);
        const computed = window.getComputedStyle(probe).color;
        probe.remove();
        const canvas = this._colorCanvas || (this._colorCanvas = document.createElement('canvas'));
        canvas.width = 1;
        canvas.height = 1;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return null;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = computed || val;
        ctx.fillRect(0, 0, 1, 1);
        const d = ctx.getImageData(0, 0, 1, 1).data;
        const hex = (n) => n.toString(16).padStart(2, '0');
        return `#${hex(d[0])}${hex(d[1])}${hex(d[2])}`;
      } catch {
        return null;
      }
    }

    _postMoodBaseline() {
      const moodStyle = document.getElementById('__br-mood');
      const prevMoodDisabled = moodStyle ? moodStyle.disabled : false;
      if (moodStyle) moodStyle.disabled = true;
      const colors = {};
      let radiusPx = null;
      let displayBasePx = null;
      let rhythmBasePx = null;
      try {
        const cs = window.getComputedStyle(document.documentElement);
        const tokenOrder = [
          '--color-page',
          '--color-surface',
          '--color-text',
          '--color-muted',
          '--color-action',
          '--color-action-strong',
          '--color-on-action',
          '--color-link',
          '--color-focus',
        ];
        for (const name of tokenOrder) {
          const raw = cs.getPropertyValue(name).trim();
          if (!raw) continue;
          const hex = this._cssColorToHex(raw);
          if (hex) colors[name] = hex;
        }
        const radRaw = cs.getPropertyValue('--radius-card').trim();
        if (radRaw) {
          const probe = document.createElement('div');
          probe.style.cssText = `position:fixed;left:-9999px;top:-9999px;border-radius:${radRaw};`;
          document.body.appendChild(probe);
          const parsed = parseFloat(window.getComputedStyle(probe).borderTopLeftRadius);
          probe.remove();
          if (Number.isFinite(parsed)) radiusPx = Math.round(parsed);
        }
        for (const h of document.querySelectorAll('h1, h2')) {
          if (h.closest('baseline-review-overlay')) continue;
          const base = parseFloat(window.getComputedStyle(h).fontSize);
          if (Number.isFinite(base) && base > 0) {
            displayBasePx = Math.round(base * 100) / 100;
            break;
          }
        }
        for (const s of document.querySelectorAll('main > section, section')) {
          if (s.closest('baseline-review-overlay')) continue;
          const top = parseFloat(window.getComputedStyle(s).paddingTop) || 0;
          if (Number.isFinite(top) && top > 8) {
            rhythmBasePx = Math.round(top * 100) / 100;
            break;
          }
        }
      } finally {
        if (moodStyle) moodStyle.disabled = prevMoodDisabled;
      }
      const scaleTokens = measureScaleTokens();
      try {
        window.parent.postMessage({ type: 'baseline-review:mood-data', colors, radiusPx, displayBasePx, rhythmBasePx, scaleTokens }, window.location.origin);
      } catch {}
    }

    _applyMood(mood) {
      this._lastMood = mood && typeof mood === 'object' ? { ...mood } : null;
      const existingStyle = document.getElementById('__br-mood');
      const prevStyleDisabled = existingStyle ? existingStyle.disabled : false;
      const rootVars = [];
      if (mood.colors && typeof mood.colors === 'object') {
        for (const [k, v] of Object.entries(mood.colors)) {
          if (/^--[a-z0-9-]+$/i.test(k) && /^#[0-9a-f]{6}$/i.test(String(v))) {
            rootVars.push(`${k}: ${v} !important;`);
          }
        }
      }
      const safeRadiusToken = typeof mood.radiusToken === 'string' && /^--[a-zA-Z0-9_-]{1,64}$/.test(mood.radiusToken)
        ? mood.radiusToken
        : '';
      if (safeRadiusToken && safeRadiusToken !== '--radius-card') {
        rootVars.push(`--radius-card: var(${safeRadiusToken}) !important;`);
      } else if (typeof mood.radiusPx === 'number' && Number.isFinite(mood.radiusPx)) {
        rootVars.push(`--radius-card: ${Math.max(0, Math.min(48, Math.round(mood.radiusPx)))}px !important;`);
      }

      const rawSpec = mood.fontSpec && typeof mood.fontSpec === 'object' ? mood.fontSpec : null;
      const safeFontVal = (val) => {
        const s = String(val ?? '').trim();
        return s && !/[{};<>]/.test(s) && s.length <= 160 ? s : '';
      };
      const fontSpec = rawSpec && (safeFontVal(rawSpec.display) || safeFontVal(rawSpec.body))
        ? { display: safeFontVal(rawSpec.display), body: safeFontVal(rawSpec.body) }
        : null;
      const fontLinkId = '__br-mood-fonts';
      const link = document.getElementById(fontLinkId);
      if (link) link.remove();
      if (fontSpec) {
        if (fontSpec.display) rootVars.push(`--font-display: ${fontSpec.display} !important;`);
        if (fontSpec.body) rootVars.push(`--font-body: ${fontSpec.body} !important;`);
      }

      const cssLines = [];
      if (rootVars.length) cssLines.push(`:root { ${rootVars.join(' ')} }`);
      if (mood.compass === true && mood.colors && typeof mood.colors === 'object') {
        const safeHex = (val) => (/^#[0-9a-f]{6}$/i.test(String(val ?? '')) ? String(val) : '');
        const pageBg = safeHex(mood.colors['--color-page']);
        const textCol = safeHex(mood.colors['--color-text']);
        const mutedCol = safeHex(mood.colors['--color-muted']);
        const surfaceBg = safeHex(mood.colors['--color-surface']);
        const borderCol = safeHex(mood.colors['--color-border']);
        const actBg = safeHex(mood.colors['--color-action']);
        const onAct = safeHex(mood.colors['--color-on-action']);
        const linkCol = safeHex(mood.colors['--color-link']);
        if (rootVars.length) {
          cssLines.push(`html[data-surface], html[data-palette] { ${rootVars.join(' ')} }`);
        }
        const bodyProps = [];
        if (pageBg) bodyProps.push(`background-color: ${pageBg} !important;`);
        if (textCol) bodyProps.push(`color: ${textCol} !important;`);
        if (bodyProps.length) cssLines.push(`html, body { ${bodyProps.join(' ')} }`);
        // Override named [data-ground] / [data-surface] hero and bands so real Baseline pages diverge across all 4 cards.
        const heroVars = [];
        if (pageBg) heroVars.push(`--ground-bg: ${pageBg} !important;`, `--color-surface: ${pageBg} !important;`, `background-color: ${pageBg} !important;`);
        if (textCol) heroVars.push(`--ground-text: ${textCol} !important;`, `--color-text: ${textCol} !important;`, `color: ${textCol} !important;`);
        if (mutedCol) heroVars.push(`--ground-muted: ${mutedCol} !important;`, `--color-muted: ${mutedCol} !important;`);
        if (borderCol) heroVars.push(`--ground-border: ${borderCol} !important;`, `--color-border: ${borderCol} !important;`);
        if (linkCol) heroVars.push(`--ground-link: ${linkCol} !important;`, `--color-link: ${linkCol} !important;`);
        if (heroVars.length) {
          cssLines.push(`:where(main > section:first-of-type, main > [data-ground]:first-child, main > [data-surface]:first-child, header)[data-ground], :where(main > section:first-of-type, main > [data-ground]:first-child, main > [data-surface]:first-child, header)[data-surface] { ${heroVars.join(' ')} }`);
        }
        const bandVars = [];
        if (surfaceBg) bandVars.push(`--ground-bg: ${surfaceBg} !important;`, `--color-surface: ${surfaceBg} !important;`, `background-color: ${surfaceBg} !important;`);
        if (textCol) bandVars.push(`--ground-text: ${textCol} !important;`, `--color-text: ${textCol} !important;`, `color: ${textCol} !important;`);
        if (mutedCol) bandVars.push(`--ground-muted: ${mutedCol} !important;`, `--color-muted: ${mutedCol} !important;`);
        if (borderCol) bandVars.push(`--ground-border: ${borderCol} !important;`, `--color-border: ${borderCol} !important;`);
        if (linkCol) bandVars.push(`--ground-link: ${linkCol} !important;`, `--color-link: ${linkCol} !important;`);
        if (bandVars.length) {
          cssLines.push(`:where(main > section:not(:first-of-type), main > [data-ground]:not(:first-child), main > [data-surface]:not(:first-child), footer)[data-ground], :where(main > section:not(:first-of-type), main > [data-ground]:not(:first-child), main > [data-surface]:not(:first-child), footer)[data-surface] { ${bandVars.join(' ')} }`);
        }
        if (surfaceBg || borderCol) {
          const surfProps = [];
          if (surfaceBg) surfProps.push(`background-color: ${surfaceBg} !important;`);
          if (borderCol) surfProps.push(`border-color: ${borderCol} !important;`);
          cssLines.push(`:where(article, .card, [data-surface="elevated"], [data-surface="card"]) { ${surfProps.join(' ')} }`);
        }
        if (actBg) {
          cssLines.push(`:where(a.btn, button.btn, .cta, [data-action="primary"]):not(.btn--secondary):not(.btn--ghost):not([data-action="secondary"]) { background-color: ${actBg} !important; border-color: ${actBg} !important;${onAct ? ` color: ${onAct} !important;` : ''} }`);
        }
        if (borderCol || textCol) {
          cssLines.push(`:where(a.btn.btn--secondary, button.btn.btn--secondary, .btn--secondary, [data-action="secondary"]) { background-color: transparent !important;${borderCol ? ` border-color: ${borderCol} !important;` : ''}${textCol ? ` color: ${textCol} !important;` : ''} }`);
        }
        if (linkCol || textCol) {
          cssLines.push(`:where(a.btn.btn--ghost, button.btn.btn--ghost, .btn--ghost) { background-color: transparent !important; border-color: transparent !important; color: ${linkCol || textCol} !important; }`);
        }
      }
      if (fontSpec) {
        if (fontSpec.body) cssLines.push(`body { font-family: ${fontSpec.body} !important; }`);
        if (fontSpec.display) cssLines.push(`h1, h2, h3 { font-family: ${fontSpec.display} !important; }`);
      }
      const dwNum = Number(mood.displayWeight);
      const dtStr = typeof mood.displayTracking === 'string' && /^-?\d+(?:\.\d+)?(?:em|px)$/.test(mood.displayTracking.trim())
        ? mood.displayTracking.trim()
        : '';
      if ((Number.isFinite(dwNum) && dwNum >= 300 && dwNum <= 900) || dtStr) {
        const headProps = [];
        if (Number.isFinite(dwNum) && dwNum >= 300 && dwNum <= 900) headProps.push(`font-weight: ${Math.round(dwNum / 100) * 100} !important;`);
        if (dtStr) headProps.push(`letter-spacing: ${dtStr} !important;`);
        if (headProps.length) cssLines.push(`h1, h2 { ${headProps.join(' ')} }`);
      }

      // Display scale dial (safe on clamp() values by scaling captured baseline px)
      const ds = Number(mood.displayScale);
      const rs = Number(mood.rhythmScale);
      if ((Number.isFinite(ds) && Math.abs(ds - 1) > 0.005) || (Number.isFinite(rs) && Math.abs(rs - 1) > 0.005)) {
        if (existingStyle) existingStyle.disabled = true;
      }
      try {
        if (Number.isFinite(ds) && Math.abs(ds - 1) > 0.005) {
          if (!this._moodHeadBaselines) this._moodHeadBaselines = new WeakMap();
          const headings = document.querySelectorAll('h1, h2');
          headings.forEach((h, idx) => {
            if (h.closest('baseline-review-overlay')) return;
            let base = this._moodHeadBaselines.get(h);
            if (!base) {
              base = parseFloat(window.getComputedStyle(h).fontSize);
              if (Number.isFinite(base) && base > 0) this._moodHeadBaselines.set(h, base);
            }
            if (base) {
              h.setAttribute('data-br-mood-h', String(idx));
              cssLines.push(`[data-br-mood-h="${idx}"] { font-size: ${(base * ds).toFixed(1)}px !important; }`);
            }
          });
        }

        // Vertical rhythm dial (scales section padding-block)
        if (Number.isFinite(rs) && Math.abs(rs - 1) > 0.005) {
          if (!this._moodSecBaselines) this._moodSecBaselines = new WeakMap();
          const secs = document.querySelectorAll('main > section, section');
          secs.forEach((s, idx) => {
            if (s.closest('baseline-review-overlay')) return;
            let base = this._moodSecBaselines.get(s);
            if (!base) {
              const cs = window.getComputedStyle(s);
              base = { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
              this._moodSecBaselines.set(s, base);
            }
            if (base.top > 8 || base.bottom > 8) {
              s.setAttribute('data-br-mood-s', String(idx));
              cssLines.push(`[data-br-mood-s="${idx}"] { padding-top: ${(base.top * rs).toFixed(1)}px !important; padding-bottom: ${(base.bottom * rs).toFixed(1)}px !important; }`);
            }
          });
        }
      } finally {
        if (existingStyle) existingStyle.disabled = prevStyleDisabled;
      }

      const styleId = '__br-mood';
      let style = document.getElementById(styleId);
      if (cssLines.length) {
        if (!style && document.head) {
          style = document.createElement('style');
          style.id = styleId;
          document.head.appendChild(style);
        }
        if (style) {
          style.disabled = false;
          style.textContent = cssLines.join('\n');
        }
      } else if (style) {
        style.remove();
      }
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
      try { window.dispatchEvent(new CustomEvent('baseline:tune', { detail: { property: 'mood', reset: false } })); } catch {}
      if (this._shellHosted) window.requestAnimationFrame(() => this._runDiagnostics(true));
    }

    _resetMood() {
      this._lastMood = null;
      this._moodHeadBaselines = null;
      this._moodSecBaselines = null;
      const style = document.getElementById('__br-mood');
      if (style) style.remove();
      const link = document.getElementById('__br-mood-fonts');
      if (link) link.remove();
      for (const el of document.querySelectorAll('[data-br-mood-h]')) el.removeAttribute('data-br-mood-h');
      for (const el of document.querySelectorAll('[data-br-mood-s]')) el.removeAttribute('data-br-mood-s');
      try { window.dispatchEvent(new CustomEvent('baseline:tune', { detail: { property: 'mood', reset: true } })); } catch {}
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
      if (this._shellHosted) window.requestAnimationFrame(() => this._runDiagnostics(true));
    }

    getStress() {
      return this._stressPreset || 'real';
    }

    setStress(rawPreset) {
      const next = normalizeStressPreset(rawPreset);
      if (next === this._stressPreset && (next === 'real' ? !this._stressSnapshot : true)) return this._stressPreset;
      if (next !== 'real') {
        if (this._activeCopyEdit) this._cancelActiveCopyEdit(true);
        if (this.state?.copyMode) this._setCopyMode(false);
      }
      const res = applyStressTransform(document, next, this._stressSnapshot);
      this._stressPreset = res.preset;
      this._stressSnapshot = res.snapshot;
      // Reset synthetic layout shift accumulated from previous stress mutations.
      try { this._clsObserver?.takeRecords?.(); } catch {}
      this._clsValue = 0;
      this._clsIgnoreUntil = (typeof performance !== 'undefined' ? performance.now() : 0) + 600;
      this._lastDiagnosticsKey = '';
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
      this._layoutPins();
      this._layoutTargetBoxes();
      this._postShellState();
      if (this._shellHosted) {
        this._postSections();
        window.requestAnimationFrame(() => this._runDiagnostics(true));
      }
      return this._stressPreset;
    }

    _setStatePreview(opts = {}) {
      const focusId = '__br-focus-preview';
      let focusStyle = document.getElementById(focusId);
      if (opts.focusRings) {
        if (!focusStyle) {
          focusStyle = document.createElement('style');
          focusStyle.id = focusId;
          focusStyle.textContent = 'a:not([data-br-ignore]),button:not([data-br-ignore]),summary,input,select,textarea,[tabindex]:not([tabindex="-1"]){outline:2px solid var(--color-focus, #f59e0b) !important;outline-offset:3px !important;}';
          document.head.appendChild(focusStyle);
        }
      } else if (opts.focusRings === false && focusStyle) {
        focusStyle.remove();
      }
      if (opts.details === 'open') {
        for (const d of document.querySelectorAll('details')) d.open = true;
      } else if (opts.details === 'close') {
        for (const d of document.querySelectorAll('details')) d.open = false;
      }
    }

    _pageSectionNodes() {
      const main = document.querySelector('main');
      const direct = [];
      if (main) {
        for (const child of Array.from(main.children)) {
          if (child.tagName === 'SECTION') direct.push(child);
          else if (isPinSpacer(child) && child.firstElementChild?.tagName === 'SECTION') direct.push(child.firstElementChild);
        }
      }
      if (direct.length >= 2) return direct;
      return Array.from(document.querySelectorAll('main > section, main > .pin-spacer > section, section')).filter((el) => el.parentElement);
    }

    _ensureSectionSnapshot() {
      if (!this._sectionSnapshot) {
        const nodes = this._pageSectionNodes();
        if (!nodes.length) return [];
        const parentGroups = new Map();
        for (const el of nodes) {
          const p = el.parentElement;
          if (!p) continue;
          if (!parentGroups.has(p)) parentGroups.set(p, Array.from(p.children));
        }
        this._sectionSnapshot = { nodes, parentGroups };
      }
      return this._sectionSnapshot.nodes;
    }

    _collectSectionEntries() {
      const snapshotNodes = this._ensureSectionSnapshot();
      const connected = snapshotNodes.filter((el) => el.isConnected);
      const nodes = connected.length === snapshotNodes.length && connected.length > 0
        ? connected
        : this._pageSectionNodes().filter((el) => el.isConnected);
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      return nodes.map((el, idx) => {
        const ctx = sectionContextFor(el);
        const r = el.getBoundingClientRect();
        const topPx = Math.max(0, Math.round(r.top + window.scrollY));
        const ratio = Math.max(0, Math.min(1, Math.round((topPx / maxScroll) * 1000) / 1000));
        return {
          selector: ctx.sectionSelector || selectorFor(el),
          label: ctx.sectionLabel || `Section ${idx + 1}`,
          topPx,
          ratio,
        };
      });
    }

    _postSections() {
      const sections = this._collectSectionEntries();
      try {
        window.parent.postMessage({ type: 'baseline-review:sections', sections, route: currentRoute() }, window.location.origin);
      } catch {}
      this._postMotionInfo(sections);
    }

    _postMotionInfo(precomputedSections = null) {
      if (!this._shellHosted) return;
      const rootEl = document.documentElement;
      const cs = typeof window.getComputedStyle === 'function' && rootEl ? window.getComputedStyle(rootEl) : null;
      const motionTokens = [];
      if (cs) {
        for (const prop of ['--motion-scrub', '--motion-parallax', '--lenis-lerp']) {
          const val = cs.getPropertyValue(prop).trim();
          if (val) motionTokens.push(prop);
        }
      }
      const hasMotionRuntime = Boolean(
        window.__baselineMotion
        || window.gsap
        || window.smoothScroll
        || rootEl?.dataset?.motionReady === 'true'
        || rootEl?.classList?.contains('motion-prep')
        || rootEl?.classList?.contains('lenis')
        || document.querySelector('[data-motion-opening], [data-z-sandwich], [data-shader-surface], [data-curtain-stack]'),
      );
      const hasMotionTokens = motionTokens.length > 0;
      const maxScrollY = Math.max(0, (rootEl?.scrollHeight || 0) - window.innerHeight);
      const scrollY = Math.max(0, Math.round(window.scrollY || 0));
      const ratio = maxScrollY > 0 ? Math.max(0, Math.min(1, scrollY / maxScrollY)) : 0;
      const sections = Array.isArray(precomputedSections) ? precomputedSections : this._collectSectionEntries();
      try {
        window.parent.postMessage({
          type: 'baseline-review:motion-info',
          route: currentRoute(),
          pane: this._paneName || 'single',
          hasMotionRuntime,
          hasMotionTokens,
          motionTokens,
          maxScrollY,
          scrollY,
          ratio,
          viewport: { width: window.innerWidth, height: window.innerHeight },
          motionSpeed: this.state?.motionSpeed || 1,
          motionPaused: Boolean(this.state?.motionPaused),
          sections,
        }, window.location.origin);
      } catch {}
    }

    _extractSectionDna(selector, fallbackLabel = '') {
      let el = null;
      try { el = selector ? document.querySelector(selector) : null; } catch { el = null; }
      if (!el || !el.isConnected) return null;
      const cs = window.getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const ctx = sectionContextFor(el);

      const primaryFont = (raw) => {
        const first = String(raw || '').split(',')[0] || '';
        return first.replace(/["']/g, '').trim().slice(0, 48);
      };
      const isTransparent = (raw) => !raw || raw === 'transparent' || /^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0(?:\.0+)?\s*\)$/i.test(raw);
      const visibleBgHex = (node) => {
        let cur = node;
        while (cur && cur.nodeType === 1) {
          const bg = window.getComputedStyle(cur).backgroundColor;
          if (!isTransparent(bg)) return this._cssColorToHex(bg) || bg;
          cur = cur.parentElement;
        }
        return this._cssColorToHex(window.getComputedStyle(document.body).backgroundColor) || '#ffffff';
      };

      const groundAttr = el.getAttribute('data-ground') || el.getAttribute('data-surface') || '';
      const bgHex = visibleBgHex(el);
      const textHex = this._cssColorToHex(cs.color) || cs.color;
      let accentHex = '';
      const accentEl = el.querySelector('a.btn, button:not([disabled]), [class*="btn"], a[href]');
      if (accentEl && !accentEl.closest('baseline-review-overlay')) {
        const acs = window.getComputedStyle(accentEl);
        const abg = !isTransparent(acs.backgroundColor) ? this._cssColorToHex(acs.backgroundColor) : null;
        const afg = this._cssColorToHex(acs.color);
        if (abg && abg !== bgHex && abg !== textHex) accentHex = abg;
        else if (afg && afg !== textHex && afg !== bgHex) accentHex = afg;
      }

      const pxRound = (v) => {
        const n = parseFloat(v);
        return Number.isFinite(n) ? `${Math.round(n)}px` : '';
      };
      const padTop = pxRound(cs.paddingTop);
      const padBottom = pxRound(cs.paddingBottom);
      const padInline = pxRound(cs.paddingLeft);

      let gapVal = cs.gap && cs.gap !== 'normal' && parseFloat(cs.gap) > 0 ? pxRound(cs.gap) : '';
      let layoutHint = 'editorial stack';
      const layoutCandidates = [el, ...Array.from(el.querySelectorAll('div, ul, ol')).slice(0, 12)];
      for (const cand of layoutCandidates) {
        if (cand.closest('baseline-review-overlay')) continue;
        const lcs = window.getComputedStyle(cand);
        if (!gapVal && lcs.gap && lcs.gap !== 'normal' && parseFloat(lcs.gap) > 0) {
          gapVal = pxRound(lcs.gap);
        }
        if (layoutHint === 'editorial stack') {
          if (lcs.display.includes('grid')) {
            const cols = lcs.gridTemplateColumns ? lcs.gridTemplateColumns.split(/\s+/).filter((c) => c && c !== 'none').length : 0;
            if (cols >= 2) layoutHint = cols === 2 ? 'split 2-col' : `grid ${cols}-col`;
          } else if (lcs.display.includes('flex') && lcs.flexDirection === 'row' && cand.children.length >= 2) {
            layoutHint = 'horizontal flex';
          }
        }
      }

      const headEl = el.querySelector('h1, h2, h3');
      const bodyEl = el.querySelector('p, li') || el;
      const hcs = headEl ? window.getComputedStyle(headEl) : null;
      const bcs = window.getComputedStyle(bodyEl);
      const dispPx = hcs ? parseFloat(hcs.fontSize) : NaN;
      const bodyPx = parseFloat(bcs.fontSize);
      const ratio = Number.isFinite(dispPx) && Number.isFinite(bodyPx) && bodyPx > 0
        ? `${(dispPx / bodyPx).toFixed(1)}×`
        : '';
      const typeScale = {
        ...(hcs ? {
          displayFamily: primaryFont(hcs.fontFamily),
          displaySize: pxRound(hcs.fontSize),
          displayWeight: String(hcs.fontWeight || ''),
          displayLineHeight: hcs.lineHeight && hcs.lineHeight !== 'normal' ? pxRound(hcs.lineHeight) : '',
        } : {}),
        bodyFamily: primaryFont(bcs.fontFamily),
        bodySize: pxRound(bcs.fontSize),
        bodyLineHeight: bcs.lineHeight && bcs.lineHeight !== 'normal' ? pxRound(bcs.lineHeight) : '',
        ...(ratio ? { ratio } : {}),
      };

      const surfaceProbe = el.querySelector('.card, article, [class*="card"], figure') || el;
      const scs = window.getComputedStyle(surfaceProbe);
      const bWidth = parseFloat(scs.borderTopWidth) || parseFloat(cs.borderTopWidth) || 0;
      const bStyle = parseFloat(scs.borderTopWidth) > 0 ? scs.borderTopStyle : cs.borderTopStyle;
      const bColorRaw = parseFloat(scs.borderTopWidth) > 0 ? scs.borderTopColor : cs.borderTopColor;
      const bColor = this._cssColorToHex(bColorRaw) || bColorRaw;
      const borderStr = bWidth > 0 && bStyle && bStyle !== 'none' ? `${Math.round(bWidth)}px ${bStyle} ${bColor}` : 'none';
      const radPx = Math.round(parseFloat(scs.borderTopLeftRadius) || parseFloat(cs.borderTopLeftRadius) || 0);
      const shadowRaw = scs.boxShadow && scs.boxShadow !== 'none' ? scs.boxShadow : (cs.boxShadow && cs.boxShadow !== 'none' ? cs.boxShadow : '');
      const surface = {
        border: borderStr,
        radius: `${radPx}px`,
        shadow: shadowRaw ? 'elevated' : 'none',
      };

      const mediaNodes = Array.from(el.querySelectorAll('img, video')).filter((m) => {
        if (m.closest('baseline-review-overlay')) return false;
        const mr = m.getBoundingClientRect();
        return mr.width >= 32 && mr.height >= 32;
      });
      let media = { count: 0, treatment: 'Typographic (no media)' };
      if (mediaNodes.length) {
        const first = mediaNodes[0];
        const mr = first.getBoundingClientRect();
        const mcs = window.getComputedStyle(first);
        const ar = mr.height > 0 ? mr.width / mr.height : 0;
        const known = [[16 / 9, '16:9'], [16 / 10, '16:10'], [3 / 2, '3:2'], [4 / 3, '4:3'], [1, '1:1'], [4 / 5, '4:5'], [3 / 4, '3:4']];
        let aspect = '';
        if (ar > 0) {
          const hit = known.find(([val]) => Math.abs(val - ar) < 0.08);
          aspect = hit ? hit[1] : `${ar.toFixed(2)}:1`;
        }
        const mRad = Math.round(parseFloat(mcs.borderTopLeftRadius) || 0);
        const fit = mcs.objectFit && mcs.objectFit !== 'fill' ? mcs.objectFit : 'natural';
        const parts = [`${mediaNodes.length} ${mediaNodes.length === 1 ? 'visual' : 'visuals'}`, aspect, fit, mRad > 0 ? `r ${mRad}px` : 'square'].filter(Boolean);
        media = { count: mediaNodes.length, aspect, radius: `${mRad}px`, fit, treatment: parts.join(' · ') };
      }

      const isOffscreen = r.bottom <= 16 || r.top >= window.innerHeight - 16;
      const targetScrollY = isOffscreen
        ? Math.max(0, Math.round(r.top + window.scrollY - 24))
        : Math.round(window.scrollY);
      const boxTop = isOffscreen
        ? Math.round((r.top + window.scrollY) - targetScrollY)
        : Math.round(r.top);

      return {
        route: currentRoute(),
        selector: ctx.sectionSelector || selector,
        label: fallbackLabel || ctx.sectionLabel || selector,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        scrollY: targetScrollY,
        box: { x: Math.round(r.left), y: boxTop, width: Math.round(r.width), height: Math.round(r.height) },
        source: sourceFor(el),
        dna: {
          ground: {
            ...(groundAttr ? { attr: groundAttr } : {}),
            bg: bgHex,
            text: textHex,
            ...(accentHex ? { accent: accentHex } : {}),
          },
          rhythm: {
            ...(padTop ? { paddingTop: padTop } : {}),
            ...(padBottom ? { paddingBottom: padBottom } : {}),
            ...(padInline ? { paddingInline: padInline } : {}),
            ...(gapVal ? { gap: gapVal } : {}),
          },
          typeScale,
          surface,
          media,
          layoutHint,
        },
      };
    }

    _postSectionDna(selector, fallbackLabel = '') {
      const payload = this._extractSectionDna(selector, fallbackLabel);
      if (!payload) return;
      try {
        window.parent.postMessage({ type: 'baseline-review:section-dna', payload }, window.location.origin);
      } catch {}
    }

    _applySectionOrder(orderedSelectors) {
      if (!Array.isArray(orderedSelectors) || !orderedSelectors.length) return;
      this._withMotionAndBehaviourRefresh(() => {
        const nodes = this._ensureSectionSnapshot();
        if (!nodes.length) return;
        const parent = nodes[0].parentElement;
        if (!parent) return;
        const bySel = new Map();
        for (const el of nodes) {
          const ctx = sectionContextFor(el);
          bySel.set(ctx.sectionSelector || selectorFor(el), el);
        }
        const orderedEls = orderedSelectors.map((s) => bySel.get(s)).filter((el) => el && el.parentElement === parent);
        if (!orderedEls.length) return;
        const anchor = orderedEls.reduce((min, el) => (min.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING ? el : min), orderedEls[0]);
        const marker = document.createComment('br-order');
        parent.insertBefore(marker, anchor);
        const frag = document.createDocumentFragment();
        for (const el of orderedEls) frag.appendChild(el);
        parent.insertBefore(frag, marker);
        marker.remove();
      }, { preserveScroll: true });
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
    }

    _resetSectionOrder() {
      if (!this._sectionSnapshot) return;
      this._withMotionAndBehaviourRefresh(() => {
        for (const [parent, children] of this._sectionSnapshot.parentGroups.entries()) {
          for (const child of children) {
            if (child.parentElement === parent) parent.appendChild(child);
          }
        }
      }, { preserveScroll: true });
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
    }

    _jumpToSelector(selector, { scrollY = null, label = '', immediate = false } = {}) {
      if (!selector) return null;
      let el = null;
      try { el = document.querySelector(selector); } catch { return null; }
      if (!el || !el.isConnected) return null;
      if (Number.isFinite(Number(scrollY)) && isInsideStickyOrPinned(el)) {
        this._scrollToY(Number(scrollY), { immediate: true });
      } else {
        const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - 64));
        if (immediate) this._scrollToY(top, { immediate: true });
        else this._scrollToY(top, { immediate: false });
      }
      this._highlightSection(selector, label);
      window.cancelAnimationFrame(this._jumpRaf);
      const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const track = (now) => {
        if (!el.isConnected) {
          this.els.hoverBox.hidden = true;
          this.els.hoverTip.hidden = true;
          return;
        }
        this._highlightSection(selector, label);
        const elapsed = (now || Date.now()) - started;
        if (elapsed < 1600) this._jumpRaf = window.requestAnimationFrame(track);
        else {
          this.els.hoverBox.hidden = true;
          this.els.hoverTip.hidden = true;
        }
      };
      this._jumpRaf = window.requestAnimationFrame(track);
      return el;
    }

    _pinDiagnosticTarget(selector, prefillText = '', code = '') {
      const el = this._jumpToSelector(selector, { immediate: true });
      if (el) {
        const r = el.getBoundingClientRect();
        this._openComposer(el, r.left, r.bottom, { prefillText, diagnosticCode: code });
        return;
      }
      if (this._shellHosted) {
        try {
          window.parent.postMessage({
            type: 'baseline-review:comment-draft',
            draft: {
              kind: 'element',
              page: currentRoute(),
              selector,
              pane: this._paneName || 'single',
              scrollY: Math.round(window.scrollY),
              viewport: { width: window.innerWidth, height: window.innerHeight },
            },
            title: selector,
            prefillText: String(prefillText || ''),
            diagnosticCode: String(code || ''),
          }, window.location.origin);
        } catch {}
      }
    }

    _highlightSection(selector, labelOverride = '') {
      if (!selector) return;
      let el = null;
      try { el = document.querySelector(selector); } catch { return; }
      if (!el || !el.isConnected) return;
      const r = el.getBoundingClientRect();
      this.els.hoverBox.hidden = false;
      this.els.hoverBox.style.cssText = `left:${Math.round(r.left)}px;top:${Math.round(r.top)}px;width:${Math.round(r.width)}px;height:${Math.round(r.height)}px;outline:2px solid #f59e0b;background:rgba(245,158,11,0.08);`;
      const ctx = sectionContextFor(el);
      this.els.hoverTip.textContent = labelOverride || labelFor(el) || ctx.sectionLabel || selector;
      this._positionHoverTip(r);
    }

    _postTunerData(extra = null) {
      const serializeCtrl = (c) => ({
        targetSelector: c.targetSelector,
        property: c.property,
        label: c.label || c.property,
        min: c.min,
        max: c.max,
        step: c.step,
        unit: c.unit || '',
        value: c.value,
        initialDisplay: c.initialDisplay || `${c.value}${c.unit || ''}`,
        ...(c.inlineToken ? { inlineToken: c.inlineToken } : {}),
      });
      const manifest = readTunerManifest();
      const manifestVars = new Set(manifest.filter((c) => c.property.startsWith('--')).map((c) => c.property));
      const rootTokens = discoverRootTokens(manifestVars).map(serializeCtrl);
      let element = null;
      if (this.state.tuneTargetEl && this.state.tuneTargetEl.isConnected) {
        const elSel = selectorFor(this.state.tuneTargetEl);
        element = {
          selector: elSel,
          label: labelFor(this.state.tuneTargetEl),
          controls: elementControlsFor(this.state.tuneTargetEl).map(serializeCtrl),
        };
      }
      const changes = Array.from(this._tunerEdits.values()).map((e) => ({
        target: e.target,
        property: e.property,
        before: e.before,
        after: e.after,
        ...(e.token ? { token: e.token } : {}),
      }));
      const scaleTokens = measureScaleTokens();
      try {
        window.parent.postMessage({
          type: 'baseline-review:tuner-data',
          controls: manifest.map(serializeCtrl),
          rootTokens,
          element,
          changes,
          scaleTokens,
          tunePickMode: Boolean(this.state.tunePickMode),
          ...(extra && typeof extra === 'object' ? extra : {}),
        }, window.location.origin);
      } catch {}
    }

    _cssColorToRgba(raw) {
      const val = String(raw || '').trim();
      if (!val || val === 'transparent') return [0, 0, 0, 0];
      const simpleRgba = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(val);
      if (simpleRgba) {
        const aRaw = simpleRgba[4];
        const a = aRaw === undefined ? 1 : (aRaw.endsWith('%') ? parseFloat(aRaw) / 100 : parseFloat(aRaw));
        return [
          Math.max(0, Math.min(255, Math.round(Number(simpleRgba[1])))),
          Math.max(0, Math.min(255, Math.round(Number(simpleRgba[2])))),
          Math.max(0, Math.min(255, Math.round(Number(simpleRgba[3])))),
          Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1,
        ];
      }
      try {
        const probe = document.createElement('span');
        probe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;color:' + val;
        document.body.appendChild(probe);
        const computed = window.getComputedStyle(probe).color;
        probe.remove();
        const canvas = this._colorCanvas || (this._colorCanvas = document.createElement('canvas'));
        canvas.width = 1;
        canvas.height = 1;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return null;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = computed || val;
        ctx.fillRect(0, 0, 1, 1);
        const d = ctx.getImageData(0, 0, 1, 1).data;
        return [d[0], d[1], d[2], Math.round((d[3] / 255) * 1000) / 1000];
      } catch {
        return null;
      }
    }

    _parseObjectPosition(imgEl, hostEl = null) {
      const parseToken = (tok, axisSize) => {
        const s = String(tok || '').trim().toLowerCase();
        if (!s || s === 'center') return 50;
        if (s === 'left' || s === 'top') return 0;
        if (s === 'right' || s === 'bottom') return 100;
        if (s.endsWith('%')) {
          const n = parseFloat(s);
          return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 50;
        }
        if (s.endsWith('px') && axisSize > 0) {
          const n = parseFloat(s);
          if (Number.isFinite(n)) return Math.max(0, Math.min(100, Math.round((n / axisSize) * 100)));
        }
        return 50;
      };
      const r = imgEl.getBoundingClientRect();
      let raw = '';
      if (hostEl) {
        const hcs = window.getComputedStyle(hostEl);
        raw = hcs.getPropertyValue('--stage-focus').trim() || hcs.getPropertyValue('--photo-focus').trim() || hcs.getPropertyValue('--card-focus').trim();
      }
      if (!raw) raw = window.getComputedStyle(imgEl).objectPosition || '50% 50%';
      const parts = raw.split(/\s+/).filter(Boolean);
      const x = parseToken(parts[0], r.width);
      const y = parseToken(parts[1] ?? parts[0], r.height);
      return { x, y, raw: `${x}% ${y}%` };
    }

    _resolveImageTarget(rawEl, clientX = NaN, clientY = NaN, { strictClick = false, allowSmall = false } = {}) {
      const isValidImg = (node) => {
        if (!node || node.tagName !== 'IMG' || node.closest?.('baseline-review-overlay')) return false;
        if (allowSmall) return true;
        const r = node.getBoundingClientRect();
        return r.width >= 24 && r.height >= 24;
      };
      const isTextLeaf = (node) => Boolean(node?.matches?.('h1, h2, h3, h4, h5, h6, p, a, button, li, span, strong, em, small, label, blockquote, figcaption'));
      const isDirectTextHit = (node) => {
        if (!isTextLeaf(node)) return false;
        // Stretched card links (.clickable-parent::after / .card-link::after) cover the card image outside the <a> text box;
        // clicking over the photo must pass through to the underlying <img>.
        if (node.matches?.('a, .clickable-parent, .card-link') && Number.isFinite(clientX) && Number.isFinite(clientY)) {
          const nr = node.getBoundingClientRect();
          if (clientX < nr.left || clientX > nr.right || clientY < nr.top || clientY > nr.bottom) return false;
        }
        return true;
      };
      let imgEl = null;
      if (rawEl && rawEl.nodeType === 1 && !rawEl.closest?.('baseline-review-overlay')) {
        if (isValidImg(rawEl)) imgEl = rawEl;
        else {
          const directWrap = rawEl.closest?.('picture, .photo-set__frame, .image-fallback, .media-stage__picture, .card-media');
          if (directWrap) {
            const found = directWrap.querySelector('img');
            if (isValidImg(found)) imgEl = found;
          }
          if (!imgEl) {
            const ms = rawEl.closest?.('.media-stage');
            const insideStageWordsText = strictClick && Boolean(rawEl.closest?.('.media-stage__words')) && isDirectTextHit(rawEl);
            if (ms && !insideStageWordsText) {
              const found = ms.querySelector('.media-stage__picture img, img');
              if (isValidImg(found)) imgEl = found;
            }
          }
          if (!imgEl && !strictClick) {
            const fig = rawEl.closest?.('figure, [data-photo-set], .photo-set__item');
            if (fig) {
              const found = fig.querySelector('img');
              if (isValidImg(found)) imgEl = found;
            }
          }
        }
      }
      if (!imgEl && (!strictClick || !isDirectTextHit(rawEl)) && Number.isFinite(clientX) && Number.isFinite(clientY)) {
        try {
          const stack = document.elementsFromPoint(clientX, clientY) || [];
          for (const node of stack) {
            if (isValidImg(node)) { imgEl = node; break; }
            if (node?.matches?.('.card-media, picture, .photo-set__frame, .image-fallback') || (!strictClick && node?.matches?.('.media-stage'))) {
              const found = node.querySelector('img');
              if (isValidImg(found)) { imgEl = found; break; }
            }
          }
        } catch {}
      }
      if (!imgEl) return null;
      const mediaStage = imgEl.closest?.('.media-stage');
      const photoFrame = imgEl.closest?.('.photo-set__frame');
      const cardMedia = imgEl.closest?.('.card-media');
      const cardHost = cardMedia ? imgEl.closest?.('.card') : null;
      const fallbackWrap = imgEl.closest?.('.image-fallback');
      let component = 'img';
      let hostEl = imgEl;
      if (mediaStage) { component = 'MediaStage'; hostEl = mediaStage; }
      else if (photoFrame) { component = 'PhotoSet'; hostEl = photoFrame; }
      else if (cardMedia && cardHost) { component = 'Card'; hostEl = cardMedia; }
      else if (imgEl.hasAttribute('data-original-src') || fallbackWrap) { component = 'ResponsiveImage'; hostEl = fallbackWrap || imgEl; }

      const pos = this._parseObjectPosition(imgEl, hostEl !== imgEl ? hostEl : null);
      const r = imgEl.getBoundingClientRect();
      const cs = window.getComputedStyle(imgEl);
      const rawSrc = imgEl.getAttribute('data-original-src') || imgEl.getAttribute('src') || imgEl.currentSrc || '';
      const resolvedSrc = imgEl.currentSrc || imgEl.src || rawSrc;
      const pageImgs = Array.from(document.querySelectorAll('img')).filter((n) => !n.closest?.('baseline-review-overlay'));
      const imgIndex = pageImgs.indexOf(imgEl);
      return {
        imgEl,
        hostEl,
        component,
        selector: selectorFor(imgEl),
        hostSelector: hostEl !== imgEl ? selectorFor(hostEl) : '',
        label: labelFor(hostEl || imgEl),
        src: rawSrc.slice(0, 320),
        resolvedSrc: resolvedSrc.slice(0, 512),
        imgIndex,
        objectFit: cs.objectFit || 'fill',
        naturalWidth: imgEl.naturalWidth || 0,
        naturalHeight: imgEl.naturalHeight || 0,
        x: pos.x,
        y: pos.y,
        beforeFocus: pos.raw,
        box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
        source: sourceFor(hostEl || imgEl),
        ...sectionContextFor(hostEl || imgEl),
      };
    }

    _findMatchingImage({ selector = '', hostSelector = '', src = '', resolvedSrc = '', imgIndex = -1 } = {}) {
      const resolveImg = (node) => {
        if (!node || node.closest?.('baseline-review-overlay')) return null;
        if (node.tagName === 'IMG') return node;
        return node.querySelector?.('img') || null;
      };
      const allImgs = Array.from(document.querySelectorAll('img')).filter((n) => !n.closest?.('baseline-review-overlay'));
      const needles = Array.from(new Set([String(resolvedSrc || '').trim(), String(src || '').trim()].filter(Boolean)));
      const matchesNeedle = (img, needle) => {
        if (!needle) return false;
        const candidates = [img.getAttribute('data-original-src'), img.getAttribute('src'), img.currentSrc, img.src].filter(Boolean);
        return candidates.some((c) => c === needle || c.endsWith(needle) || (needle.length >= 40 && c.startsWith(needle)));
      };
      const matchesSrc = (img) => needles.some((needle) => matchesNeedle(img, needle));
      const pickBest = (nodes) => {
        const imgs = [];
        for (const n of nodes) {
          const hit = resolveImg(n);
          if (hit && !imgs.includes(hit)) imgs.push(hit);
        }
        if (!imgs.length) return null;
        if (imgs.length === 1) return imgs[0];
        for (const needle of needles) {
          const byNeedle = imgs.filter((img) => matchesNeedle(img, needle));
          if (byNeedle.length === 1) return byNeedle[0];
          if (byNeedle.length > 1) {
            if (Number.isInteger(imgIndex) && imgIndex >= 0 && imgIndex < allImgs.length && byNeedle.includes(allImgs[imgIndex])) {
              return allImgs[imgIndex];
            }
          }
        }
        if (Number.isInteger(imgIndex) && imgIndex >= 0 && imgIndex < allImgs.length && imgs.includes(allImgs[imgIndex])) {
          return allImgs[imgIndex];
        }
        const byAnySrc = imgs.filter(matchesSrc);
        if (byAnySrc.length) return byAnySrc[0];
        return imgs[0];
      };
      if (selector) {
        try {
          const hit = pickBest(document.querySelectorAll(selector));
          if (hit) return hit;
        } catch {}
      }
      if (hostSelector) {
        try {
          const hit = pickBest(document.querySelectorAll(hostSelector));
          if (hit) return hit;
        } catch {}
      }
      if (needles.length) {
        const hit = pickBest(allImgs.filter(matchesSrc));
        if (hit) return hit;
      }
      if (Number.isInteger(imgIndex) && imgIndex >= 0 && imgIndex < allImgs.length) {
        return allImgs[imgIndex];
      }
      return null;
    }

    _applyFocalPosition(imgEl, hostEl, x, y) {
      if (!imgEl || !imgEl.isConnected) return;
      const cx = Math.max(0, Math.min(100, Math.round(Number(x))));
      const cy = Math.max(0, Math.min(100, Math.round(Number(y))));
      if (!this._focalOriginals.has(imgEl)) {
        this._focalOriginals.set(imgEl, {
          hostEl: hostEl && hostEl !== imgEl ? hostEl : null,
          imgPos: imgEl.style.objectPosition || '',
          stageFocus: hostEl?.classList?.contains('media-stage') ? hostEl.style.getPropertyValue('--stage-focus') : '',
          photoFocus: hostEl?.classList?.contains('photo-set__frame') ? hostEl.style.getPropertyValue('--photo-focus') : '',
          cardFocus: hostEl?.classList?.contains('card-media') ? hostEl.style.getPropertyValue('--card-focus') : '',
        });
      }
      const focusVal = `${cx}% ${cy}%`;
      imgEl.style.setProperty('object-position', focusVal, 'important');
      if (hostEl?.classList?.contains('media-stage')) {
        hostEl.style.setProperty('--stage-focus', focusVal);
      } else if (hostEl?.classList?.contains('photo-set__frame')) {
        hostEl.style.setProperty('--photo-focus', focusVal);
      } else if (hostEl?.classList?.contains('card-media')) {
        hostEl.style.setProperty('--card-focus', focusVal);
      }
    }

    _restoreFocalOriginals() {
      for (const [imgEl, orig] of this._focalOriginals.entries()) {
        if (imgEl?.isConnected) {
          if (orig.imgPos) imgEl.style.objectPosition = orig.imgPos;
          else imgEl.style.removeProperty('object-position');
        }
        if (orig.hostEl?.isConnected) {
          if (orig.hostEl.classList.contains('media-stage')) {
            if (orig.stageFocus) orig.hostEl.style.setProperty('--stage-focus', orig.stageFocus);
            else orig.hostEl.style.removeProperty('--stage-focus');
          } else if (orig.hostEl.classList.contains('photo-set__frame')) {
            if (orig.photoFocus) orig.hostEl.style.setProperty('--photo-focus', orig.photoFocus);
            else orig.hostEl.style.removeProperty('--photo-focus');
          } else if (orig.hostEl.classList.contains('card-media')) {
            if (orig.cardFocus) orig.hostEl.style.setProperty('--card-focus', orig.cardFocus);
            else orig.hostEl.style.removeProperty('--card-focus');
          }
        }
      }
      this._focalOriginals.clear();
    }

    _splitTopLevelComma(str) {
      const out = [];
      let cur = '';
      let depth = 0;
      for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (ch === '(') depth += 1;
        else if (ch === ')') depth = Math.max(0, depth - 1);
        if (ch === ',' && depth === 0) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      if (cur.trim()) out.push(cur.trim());
      return out;
    }

    _parseGradientStops(rawStops) {
      const parsed = [];
      for (let i = 0; i < rawStops.length; i++) {
        const s = rawStops[i].trim();
        const twoPos = /(-?[\d.]+)%\s+(-?[\d.]+)%$/.exec(s);
        if (twoPos) {
          const colorStr = s.slice(0, twoPos.index).trim();
          const rgba = this._cssColorToRgba(colorStr);
          if (rgba) {
            parsed.push({ rgba, pos: Math.max(0, Math.min(1, parseFloat(twoPos[1]) / 100)) });
            parsed.push({ rgba, pos: Math.max(0, Math.min(1, parseFloat(twoPos[2]) / 100)) });
          }
          continue;
        }
        const posMatch = /(-?[\d.]+)%$/.exec(s);
        const pos = posMatch ? Math.max(0, Math.min(1, parseFloat(posMatch[1]) / 100)) : null;
        const colorStr = posMatch ? s.slice(0, posMatch.index).trim() : s;
        const rgba = this._cssColorToRgba(colorStr);
        if (rgba) parsed.push({ rgba, pos });
      }
      if (!parsed.length) return [];
      if (parsed.length === 1) return [{ rgba: parsed[0].rgba, pos: 0 }];
      if (parsed[0].pos === null) parsed[0].pos = 0;
      if (parsed[parsed.length - 1].pos === null) parsed[parsed.length - 1].pos = 1;
      for (let i = 1; i < parsed.length - 1; i++) {
        if (parsed[i].pos === null) {
          let nextIdx = i + 1;
          while (nextIdx < parsed.length && parsed[nextIdx].pos === null) nextIdx += 1;
          const prevPos = parsed[i - 1].pos;
          const nextPos = parsed[nextIdx]?.pos ?? 1;
          parsed[i].pos = prevPos + ((nextPos - prevPos) * 1) / (nextIdx - (i - 1));
        }
      }
      return parsed;
    }

    _interpolateStops(parsed, tRaw) {
      if (!parsed.length) return null;
      if (parsed.length === 1) return parsed[0].rgba;
      const t = Math.max(0, Math.min(1, tRaw));
      if (t <= parsed[0].pos) return parsed[0].rgba;
      if (t >= parsed[parsed.length - 1].pos) return parsed[parsed.length - 1].rgba;
      for (let i = 0; i < parsed.length - 1; i++) {
        const a = parsed[i];
        const b = parsed[i + 1];
        if (t >= a.pos && t <= b.pos) {
          const span = Math.max(0.0001, b.pos - a.pos);
          const f = (t - a.pos) / span;
          return [
            Math.round(a.rgba[0] + (b.rgba[0] - a.rgba[0]) * f),
            Math.round(a.rgba[1] + (b.rgba[1] - a.rgba[1]) * f),
            Math.round(a.rgba[2] + (b.rgba[2] - a.rgba[2]) * f),
            a.rgba[3] + (b.rgba[3] - a.rgba[3]) * f,
          ];
        }
      }
      return parsed[parsed.length - 1].rgba;
    }

    _sampleSingleGradientAt(layerStr, relX, relY) {
      const s = String(layerStr || '').trim();
      const lower = s.toLowerCase();
      const isLinear = lower.startsWith('linear-gradient(');
      const isRadial = !isLinear && lower.startsWith('radial-gradient(');
      if (!isLinear && !isRadial) return null;
      const prefixLen = isLinear ? 'linear-gradient('.length : 'radial-gradient('.length;
      let depth = 0;
      let end = -1;
      for (let i = prefixLen; i < s.length; i++) {
        if (s[i] === '(') depth += 1;
        else if (s[i] === ')') {
          if (depth === 0) { end = i; break; }
          depth -= 1;
        }
      }
      if (end < 0) return null;
      const args = this._splitTopLevelComma(s.slice(prefixLen, end));
      if (!args.length) return null;

      if (isLinear) {
        let angleDeg = 180; // CSS default: to bottom
        let stopStartIdx = 0;
        const first = args[0].toLowerCase().replace(/\s+/g, ' ').trim();
        if (first.startsWith('to ')) {
          stopStartIdx = 1;
          const dirs = new Set(first.slice(3).split(' '));
          if (dirs.has('top') && dirs.has('right')) angleDeg = 45;
          else if (dirs.has('bottom') && dirs.has('right')) angleDeg = 135;
          else if (dirs.has('bottom') && dirs.has('left')) angleDeg = 225;
          else if (dirs.has('top') && dirs.has('left')) angleDeg = 315;
          else if (dirs.has('top')) angleDeg = 0;
          else if (dirs.has('right')) angleDeg = 90;
          else if (dirs.has('bottom')) angleDeg = 180;
          else if (dirs.has('left')) angleDeg = 270;
        } else if (/^-?[\d.]+(?:deg|rad|turn|grad)$/.test(first)) {
          stopStartIdx = 1;
          const n = parseFloat(first);
          if (first.endsWith('rad')) angleDeg = (n * 180) / Math.PI;
          else if (first.endsWith('turn')) angleDeg = n * 360;
          else if (first.endsWith('grad')) angleDeg = n * 0.9;
          else angleDeg = n;
        }
        const parsed = this._parseGradientStops(args.slice(stopStartIdx));
        if (!parsed.length) return null;
        const rad = (((angleDeg % 360) + 360) % 360) * (Math.PI / 180);
        const ux = Math.sin(rad);
        const uy = -Math.cos(rad);
        const halfLen = 0.5 * (Math.abs(ux) + Math.abs(uy));
        const proj = (relX - 0.5) * ux + (relY - 0.5) * uy;
        const t = 0.5 + proj / (2 * Math.max(0.0001, halfLen));
        return this._interpolateStops(parsed, t);
      }

      // radial-gradient(...)
      let cx = 0.5;
      let cy = 0.5;
      let stopStartIdx = 0;
      const first = args[0].toLowerCase().trim();
      const looksLikeRadialConfig = /\b(circle|ellipse|closest-side|farthest-side|closest-corner|farthest-corner|at)\b/.test(first)
        && !this._cssColorToRgba(first.replace(/\s+-?[\d.]+%$/, ''));
      if (looksLikeRadialConfig) {
        stopStartIdx = 1;
        const atIdx = first.indexOf(' at ');
        if (atIdx >= 0) {
          const posTokens = first.slice(atIdx + 4).trim().split(/\s+/);
          const parseCoord = (tok, fallback) => {
            if (!tok || tok === 'center') return 0.5;
            if (tok === 'left' || tok === 'top') return 0;
            if (tok === 'right' || tok === 'bottom') return 1;
            if (tok.endsWith('%')) {
              const v = parseFloat(tok);
              return Number.isFinite(v) ? Math.max(0, Math.min(1, v / 100)) : fallback;
            }
            return fallback;
          };
          cx = parseCoord(posTokens[0], 0.5);
          cy = parseCoord(posTokens[1] ?? posTokens[0], 0.5);
        }
      }
      const parsed = this._parseGradientStops(args.slice(stopStartIdx));
      if (!parsed.length) return null;
      const rx = Math.max(cx, 1 - cx, 0.5);
      const ry = Math.max(cy, 1 - cy, 0.5);
      const dist = Math.hypot((relX - cx) / rx, (relY - cy) / ry);
      return this._interpolateStops(parsed, dist);
    }

    _scrimLayersForText(textEl, imgEl, textRect) {
      const layers = [];
      const seen = new Set();
      const tx = textRect.left + textRect.width / 2;
      const ty = textRect.top + textRect.height / 2;

      // Find nearest common ancestor containing both imgEl and textEl.
      let commonAncestor = textEl.parentElement;
      while (commonAncestor && commonAncestor !== document.body && !commonAncestor.contains(imgEl)) {
        commonAncestor = commonAncestor.parentElement;
      }
      if (!commonAncestor) commonAncestor = document.body;

      const effectiveOpacity = (el, stopAt) => {
        let op = 1;
        let cur = el;
        while (cur && cur.nodeType === 1 && cur !== stopAt && cur !== document.documentElement) {
          const v = parseFloat(window.getComputedStyle(cur).opacity);
          if (Number.isFinite(v)) op *= Math.max(0, Math.min(1, v));
          cur = cur.parentElement;
        }
        return op;
      };

      const pushBgFromStyle = (cs, rect, opFactor) => {
        if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || opFactor < 0.01) return;
        const bg = this._cssColorToRgba(cs.backgroundColor);
        if (bg && bg[3] * opFactor > 0.015) {
          layers.push([bg[0], bg[1], bg[2], Math.min(1, bg[3] * opFactor)]);
        }
        if (cs.backgroundImage && cs.backgroundImage !== 'none' && rect && rect.width > 4 && rect.height > 4) {
          const relX = Math.max(0, Math.min(1, (tx - rect.left) / rect.width));
          const relY = Math.max(0, Math.min(1, (ty - rect.top) / rect.height));
          const bgLayers = this._splitTopLevelComma(cs.backgroundImage);
          // CSS paints background-image layers from last (bottom) to first (top).
          for (let i = bgLayers.length - 1; i >= 0; i--) {
            const gradRgba = this._sampleSingleGradientAt(bgLayers[i], relX, relY);
            if (gradRgba && gradRgba[3] * opFactor > 0.015) {
              layers.push([gradRgba[0], gradRgba[1], gradRgba[2], Math.min(1, gradRgba[3] * opFactor)]);
            }
          }
        }
      };

      const collectPseudo = (el, pseudo, opBase) => {
        if (!el || el.nodeType !== 1 || el.closest?.('baseline-review-overlay')) return;
        try {
          const pcs = window.getComputedStyle(el, pseudo);
          if (!pcs || pcs.display === 'none' || pcs.visibility === 'hidden') return;
          if (!pcs.content || pcs.content === 'none' || pcs.content === 'normal') return;
          const pz = parseInt(pcs.zIndex, 10);
          if (Number.isFinite(pz) && pz < 0) return;
          const pOp = parseFloat(pcs.opacity);
          const totalOp = opBase * (Number.isFinite(pOp) ? Math.max(0, Math.min(1, pOp)) : 1);
          if (totalOp < 0.01) return;
          const hostRect = el.getBoundingClientRect();
          if (hostRect.width < 4 || hostRect.height < 4) return;
          let pr = hostRect;
          const pw = parseFloat(pcs.width);
          const ph = parseFloat(pcs.height);
          const pLeft = parseFloat(pcs.left);
          const pTop = parseFloat(pcs.top);
          if (Number.isFinite(pw) && pw > 2 && Number.isFinite(ph) && ph > 2) {
            const left = Number.isFinite(pLeft) ? hostRect.left + pLeft : hostRect.left;
            const top = Number.isFinite(pTop) ? hostRect.top + pTop : hostRect.top;
            pr = { left, top, right: left + pw, bottom: top + ph, width: pw, height: ph };
          }
          if (tx < pr.left || tx > pr.right || ty < pr.top || ty > pr.bottom) return;
          pushBgFromStyle(pcs, pr, totalOp);
        } catch {}
      };

      const collectLayer = (el, { includePseudos = true } = {}) => {
        if (!el || el.nodeType !== 1 || seen.has(el) || el === imgEl) return;
        if (el.closest?.('baseline-review-overlay')) return;
        if (el.contains(imgEl)) return;
        seen.add(el);
        const cs = window.getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const op = effectiveOpacity(el, commonAncestor);
        pushBgFromStyle(cs, r, op);
        if (includePseudos) {
          collectPseudo(el, '::before', op);
          collectPseudo(el, '::after', op);
        }
      };

      // 1. Pseudo-element scrims on imgEl's wrapper chain (e.g. .media-stage__picture::after) and commonAncestor::before/::after.
      const imgWrappers = [];
      let wCur = imgEl.parentElement;
      while (wCur && wCur.nodeType === 1 && wCur !== commonAncestor && wCur !== document.body) {
        imgWrappers.push(wCur);
        wCur = wCur.parentElement;
      }
      for (const w of imgWrappers) {
        const wOp = effectiveOpacity(w, commonAncestor);
        collectPseudo(w, '::before', wOp);
        collectPseudo(w, '::after', wOp);
      }
      if (commonAncestor && commonAncestor !== document.body && commonAncestor !== document.documentElement) {
        const caOp = 1;
        const imgZ = (() => {
          const z = parseInt(window.getComputedStyle(imgEl).zIndex, 10);
          return Number.isFinite(z) ? z : 0;
        })();
        const checkCommonPseudo = (pseudo) => {
          try {
            const pcs = window.getComputedStyle(commonAncestor, pseudo);
            if (!pcs || pcs.content === 'none' || pcs.content === 'normal') return;
            const pz = parseInt(pcs.zIndex, 10);
            if (pseudo === '::before' && (!Number.isFinite(pz) || pz < imgZ)) return;
            collectPseudo(commonAncestor, pseudo, caOp);
          } catch {}
        };
        checkCommonPseudo('::before');
        checkCommonPseudo('::after');
      }

      // 2. Sibling / overlay scrim layers inside commonAncestor (including pointer-events: none scrims that elementsFromPoint skips!).
      const textChain = [];
      let tCur = textEl;
      while (tCur && tCur.nodeType === 1 && tCur !== document.body && !tCur.contains(imgEl)) {
        textChain.push(tCur);
        tCur = tCur.parentElement;
      }
      const textChainSet = new Set(textChain);
      const imgBranchZ = (() => {
        let best = 0;
        let cur = imgEl;
        while (cur && cur !== commonAncestor && cur !== document.body) {
          const z = parseInt(window.getComputedStyle(cur).zIndex, 10);
          if (Number.isFinite(z)) best = z;
          cur = cur.parentElement;
        }
        return best;
      })();
      const textBranchZ = (() => {
        let best = 0;
        for (const n of textChain) {
          const z = parseInt(window.getComputedStyle(n).zIndex, 10);
          if (Number.isFinite(z)) best = z;
        }
        return best;
      })();

      if (commonAncestor && commonAncestor !== document.body) {
        const siblings = commonAncestor.querySelectorAll('div, span, aside, figure, section, header');
        for (const node of siblings) {
          if (seen.has(node) || node === imgEl || node.contains(imgEl) || node.contains(textEl) || textEl.contains(node) || textChainSet.has(node)) continue;
          if (node.closest?.('baseline-review-overlay')) continue;
          const r = node.getBoundingClientRect();
          if (r.width < 8 || r.height < 8) continue;
          if (tx < r.left || tx > r.right || ty < r.top || ty > r.bottom) continue;
          const ncs = window.getComputedStyle(node);
          if (ncs.display === 'none' || ncs.visibility === 'hidden') continue;
          const nz = parseInt(ncs.zIndex, 10);
          const afterImg = Boolean(imgEl.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
          const beforeText = Boolean(node.compareDocumentPosition(textEl) & Node.DOCUMENT_POSITION_FOLLOWING);
          const aboveImg = (Number.isFinite(nz) && nz > imgBranchZ) || ((!Number.isFinite(nz) || nz >= imgBranchZ) && afterImg);
          const behindText = (Number.isFinite(nz) && nz < textBranchZ) || ((!Number.isFinite(nz) || nz <= textBranchZ) && (beforeText || ncs.pointerEvents === 'none'));
          if (!aboveImg || !behindText) continue;
          const hasBg = (ncs.backgroundColor && ncs.backgroundColor !== 'rgba(0, 0, 0, 0)' && ncs.backgroundColor !== 'transparent')
            || (ncs.backgroundImage && ncs.backgroundImage !== 'none');
          if (hasBg) collectLayer(node);
        }
      }

      // Also check hit-test elementsFromPoint between imgEl and textEl for any positioned overlays outside commonAncestor.
      try {
        const cx = Math.min(Math.max(0, tx), window.innerWidth - 1);
        const cy = Math.min(Math.max(0, ty), window.innerHeight - 1);
        const stack = document.elementsFromPoint(cx, cy) || [];
        const imgIdx = stack.indexOf(imgEl);
        if (imgIdx > 0) {
          for (let i = imgIdx - 1; i >= 0; i--) {
            const node = stack[i];
            if (node && !node.contains(imgEl) && !textChainSet.has(node) && !textEl.contains(node) && !seen.has(node)) {
              collectLayer(node);
            }
          }
        }
      } catch {}

      // 3. Ancestors of textEl from outermost (below commonAncestor) down to textEl itself.
      for (let i = textChain.length - 1; i >= 0; i--) collectLayer(textChain[i]);
      return layers;
    }

    _sampleImageOverlayContrast(imgEl, hostEl, posX, posY) {
      if (!imgEl || !imgEl.isConnected) {
        return { status: 'no-overlay', tainted: false, needsScrim: false, items: [] };
      }
      const imgRect = imgEl.getBoundingClientRect();
      if (imgRect.width < 16 || imgRect.height < 16) {
        return { status: 'no-overlay', tainted: false, needsScrim: false, items: [] };
      }

      // 1. Discover visible overlay text elements whose bounding box intersects imgRect and paints above imgEl.
      const searchRoot = (hostEl && hostEl !== imgEl ? hostEl : imgEl.closest('section, header, main, article, figure')) || document.body;
      const candidates = Array.from(searchRoot.querySelectorAll('h1, h2, h3, h4, h5, h6, p, a, button, li, span, figcaption, blockquote, dt, dd, label, strong, em, small'));
      const overlayTexts = [];
      const hasDirectText = (el) => Array.from(el.childNodes || []).some((n) => n.nodeType === 3 && n.textContent?.trim());
      for (const el of candidates) {
        if (el.closest?.('baseline-review-overlay') || el === imgEl || el.contains(imgEl)) continue;
        if (!hasDirectText(el) && !isSplitTextHost(el)) continue;
        const txt = textFor(el);
        if (!txt) continue;
        const cs = window.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) continue;
        const tr = el.getBoundingClientRect();
        if (tr.width < 8 || tr.height < 8) continue;
        const ix1 = Math.max(imgRect.left, tr.left);
        const iy1 = Math.max(imgRect.top, tr.top);
        const ix2 = Math.min(imgRect.right, tr.right);
        const iy2 = Math.min(imgRect.bottom, tr.bottom);
        if (ix2 - ix1 < 6 || iy2 - iy1 < 6) continue;
        // Confirm text is painted above imgEl (or inside .media-stage__words over .media-stage__picture).
        let isAbove = Boolean(el.closest?.('.media-stage__words') && imgEl.closest?.('.media-stage') === el.closest?.('.media-stage'));
        if (!isAbove) {
          try {
            const cx = Math.max(0, Math.min(window.innerWidth - 1, (ix1 + ix2) / 2));
            const cy = Math.max(0, Math.min(window.innerHeight - 1, (iy1 + iy2) / 2));
            const stack = document.elementsFromPoint(cx, cy) || [];
            const tIdx = stack.findIndex((n) => n === el || el.contains(n));
            const iIdx = stack.indexOf(imgEl);
            if (tIdx >= 0 && (iIdx < 0 || tIdx < iIdx)) isAbove = true;
          } catch {}
        }
        if (!isAbove) continue;
        overlayTexts.push({ el, txt, cs, rect: { left: ix1, top: iy1, right: ix2, bottom: iy2, width: ix2 - ix1, height: iy2 - iy1 } });
      }
      // Deduplicate nested spans inside headings/paragraphs.
      const filteredTexts = overlayTexts.filter((item) => !overlayTexts.some((other) => other !== item && other.el.contains(item.el) && other.el.tagName !== 'DIV'));
      if (!filteredTexts.length) {
        return { status: 'no-overlay', tainted: false, needsScrim: false, items: [] };
      }

      // 2. Render the image onto an offscreen canvas using exact object-fit + object-position geometry.
      if (!imgEl.complete || imgEl.naturalWidth === 0 || imgEl.naturalHeight === 0) {
        try {
          if (imgEl.loading === 'lazy') imgEl.loading = 'eager';
          if (!imgEl.dataset.brFocalLoadHooked) {
            imgEl.dataset.brFocalLoadHooked = '1';
            imgEl.addEventListener('load', () => {
              delete imgEl.dataset.brFocalLoadHooked;
              if (this._focalTarget?.imgEl === imgEl) this._scheduleFocalContrastSample();
            }, { once: true });
          }
        } catch {}
        return { status: 'no-overlay', tainted: false, loading: true, needsScrim: false, reason: 'Waiting for image to finish loading…', items: [] };
      }
      const maxEdge = 640;
      const scale = Math.min(1, maxEdge / Math.max(imgRect.width, imgRect.height));
      const destW = Math.max(4, Math.round(imgRect.width * scale));
      const destH = Math.max(4, Math.round(imgRect.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = destW;
      canvas.height = destH;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return { status: 'tainted', tainted: true, needsScrim: false, items: [] };

      // Fill container ground behind transparent or letterboxed images.
      const parentBg = this._cssColorToRgba(window.getComputedStyle(imgEl.parentElement || document.body).backgroundColor) || [24, 24, 27, 1];
      ctx.fillStyle = `rgb(${parentBg[0]}, ${parentBg[1]}, ${parentBg[2]})`;
      ctx.fillRect(0, 0, destW, destH);

      const csImg = window.getComputedStyle(imgEl);
      const fit = csImg.objectFit || 'fill';
      const natW = imgEl.naturalWidth;
      const natH = imgEl.naturalHeight;
      let drawW = destW;
      let drawH = destH;
      let offX = 0;
      let offY = 0;
      const pxRatio = Math.max(0, Math.min(1, (Number(posX) || 0) / 100));
      const pyRatio = Math.max(0, Math.min(1, (Number(posY) || 0) / 100));
      if (fit === 'cover') {
        const s = Math.max(destW / natW, destH / natH);
        drawW = natW * s;
        drawH = natH * s;
        offX = (destW - drawW) * pxRatio;
        offY = (destH - drawH) * pyRatio;
      } else if (fit === 'contain') {
        const s = Math.min(destW / natW, destH / natH);
        drawW = natW * s;
        drawH = natH * s;
        offX = (destW - drawW) * pxRatio;
        offY = (destH - drawH) * pyRatio;
      } else if (fit === 'none' || fit === 'scale-down') {
        const naturalScaledW = natW * scale;
        const naturalScaledH = natH * scale;
        if (fit === 'scale-down' && (naturalScaledW > destW || naturalScaledH > destH)) {
          const s = Math.min(destW / natW, destH / natH);
          drawW = natW * s;
          drawH = natH * s;
        } else {
          drawW = naturalScaledW;
          drawH = naturalScaledH;
        }
        offX = (destW - drawW) * pxRatio;
        offY = (destH - drawH) * pyRatio;
      }

      try {
        const imgOpacity = parseFloat(csImg.opacity);
        if (Number.isFinite(imgOpacity) && imgOpacity < 1) ctx.globalAlpha = Math.max(0, imgOpacity);
        if (csImg.filter && csImg.filter !== 'none') ctx.filter = csImg.filter;
        ctx.drawImage(imgEl, offX, offY, drawW, drawH);
        // Probe 1 pixel first to detect CORS canvas taint cleanly.
        ctx.getImageData(0, 0, 1, 1);
      } catch {
        return {
          status: 'tainted',
          tainted: true,
          needsScrim: false,
          reason: 'Cross-origin image blocked pixel sampling (CORS). Focal-point positioning still works live.',
          items: [],
        };
      }

      const relLum = (r, g, b) => {
        const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const contrastBetween = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const rgbToHex = (r, g, b) => '#' + [r, g, b].map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('');

      const items = [];
      for (const entry of filteredTexts.slice(0, 6)) {
        const r = entry.rect;
        const sx = Math.max(0, Math.min(destW - 1, Math.floor((r.left - imgRect.left) * scale)));
        const sy = Math.max(0, Math.min(destH - 1, Math.floor((r.top - imgRect.top) * scale)));
        const sw = Math.max(1, Math.min(destW - sx, Math.ceil(r.width * scale)));
        const sh = Math.max(1, Math.min(destH - sy, Math.ceil(r.height * scale)));
        let data;
        try {
          data = ctx.getImageData(sx, sy, sw, sh).data;
        } catch {
          return {
            status: 'tainted',
            tainted: true,
            needsScrim: false,
            reason: 'Cross-origin image blocked pixel sampling (CORS).',
            items: [],
          };
        }
        const fgRgba = this._cssColorToRgba(entry.cs.color) || [255, 255, 255, 1];
        const scrims = this._scrimLayersForText(entry.el, imgEl, r);
        const fgLum = relLum(fgRgba[0], fgRgba[1], fgRgba[2]);

        const stepX = Math.max(1, Math.floor(sw / 12));
        const stepY = Math.max(1, Math.floor(sh / 6));
        const samples = [];
        for (let py = 0; py < sh; py += stepY) {
          for (let px = 0; px < sw; px += stepX) {
            const idx = (py * sw + px) * 4;
            let br = data[idx];
            let bg = data[idx + 1];
            let bb = data[idx + 2];
            for (const sc of scrims) {
              const a = sc[3];
              br = br * (1 - a) + sc[0] * a;
              bg = bg * (1 - a) + sc[1] * a;
              bb = bb * (1 - a) + sc[2] * a;
            }
            const lum = relLum(br, bg, bb);
            const ratio = contrastBetween(fgLum, lum);
            samples.push({ ratio, r: br, g: bg, b: bb });
          }
        }
        if (!samples.length) continue;
        samples.sort((a, b) => a.ratio - b.ratio);
        const p10Idx = Math.min(samples.length - 1, Math.floor(samples.length * 0.1));
        const worstSample = samples[p10Idx];
        const minRatio = Math.round(worstSample.ratio * 100) / 100;
        const avgRatio = Math.round((samples.reduce((sum, s) => sum + s.ratio, 0) / samples.length) * 100) / 100;
        const fs = parseFloat(entry.cs.fontSize) || 16;
        const fw = parseInt(entry.cs.fontWeight, 10) || 400;
        const isLarge = fs >= 24 || (fs >= 18.66 && fw >= 700);
        const threshold = isLarge ? 3 : 4.5;
        const level = minRatio >= 7 ? 'AAA' : (minRatio >= 4.5 ? 'AA' : (isLarge && minRatio >= 3 ? 'AA Lg' : 'FAIL'));
        items.push({
          label: entry.el.tagName.toLowerCase(),
          text: entry.txt.slice(0, 48),
          minRatio,
          avgRatio,
          threshold,
          level,
          needsScrim: minRatio < threshold,
          scrimDetected: scrims.length > 0,
          textHex: rgbToHex(fgRgba[0], fgRgba[1], fgRgba[2]),
          sampleHex: rgbToHex(worstSample.r, worstSample.g, worstSample.b),
          pane: this._paneName || 'single',
        });
      }
      if (!items.length) {
        return { status: 'no-overlay', tainted: false, needsScrim: false, items: [] };
      }
      const worstRatio = Math.round(Math.min(...items.map((it) => it.minRatio)) * 100) / 100;
      const needsScrim = items.some((it) => it.needsScrim);
      return {
        status: needsScrim ? 'warn' : 'ok',
        tainted: false,
        needsScrim,
        worstRatio,
        items,
      };
    }

    _scheduleFocalContrastSample() {
      clearTimeout(this._focalContrastTimer);
      this._focalContrastTimer = window.setTimeout(() => {
        if (!this._focalTarget?.imgEl?.isConnected) return;
        const t = this._focalTarget;
        const contrast = this._sampleImageOverlayContrast(t.imgEl, t.hostEl, t.x, t.y);
        try {
          window.parent.postMessage({
            type: 'baseline-review:focal-contrast',
            pane: this._paneName || 'single',
            viewport: { width: window.innerWidth, height: window.innerHeight },
            selector: t.selector,
            x: t.x,
            y: t.y,
            focus: `${t.x}% ${t.y}%`,
            contrast,
          }, window.location.origin);
        } catch {}
      }, 45);
    }

    _renderFocalOverlay() {
      if (!this.shadowRoot || !this._focalTarget?.imgEl?.isConnected) return;
      if (!this._focalOverlayEl) {
        const box = document.createElement('div');
        box.className = 'focal-overlay';
        box.setAttribute('data-br-focal-overlay', 'true');
        const reticle = document.createElement('div');
        reticle.className = 'focal-reticle';
        const badge = document.createElement('div');
        badge.className = 'focal-badge';
        box.append(reticle, badge);

        let dragging = false;
        const updateFromEvent = (e) => {
          if (!this._focalTarget?.imgEl?.isConnected) return;
          const r = this._focalTarget.imgEl.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return;
          const nx = Math.max(0, Math.min(100, Math.round(((e.clientX - r.left) / r.width) * 100)));
          const ny = Math.max(0, Math.min(100, Math.round(((e.clientY - r.top) / r.height) * 100)));
          this._focalTarget.x = nx;
          this._focalTarget.y = ny;
          this._applyFocalPosition(this._focalTarget.imgEl, this._focalTarget.hostEl, nx, ny);
          this._layoutFocalOverlay();
          this._scheduleFocalContrastSample();
          try {
            window.parent.postMessage({
              type: 'baseline-review:focal-move',
              pane: this._paneName || 'single',
              selector: this._focalTarget.selector,
              hostSelector: this._focalTarget.hostSelector,
              src: this._focalTarget.src,
              x: nx,
              y: ny,
              focus: `${nx}% ${ny}%`,
            }, window.location.origin);
          } catch {}
        };
        box.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          try { window.getSelection()?.removeAllRanges?.(); } catch {}
          dragging = true;
          try { box.setPointerCapture(e.pointerId); } catch {}
          updateFromEvent(e);
        });
        box.addEventListener('pointermove', (e) => {
          if (!dragging) return;
          e.preventDefault();
          updateFromEvent(e);
        });
        const stopDrag = (e) => {
          if (!dragging) return;
          dragging = false;
          try { box.releasePointerCapture(e.pointerId); } catch {}
        };
        box.addEventListener('pointerup', stopDrag);
        box.addEventListener('pointercancel', stopDrag);
        this.shadowRoot.appendChild(box);
        this._focalOverlayEl = box;
      }
      this._layoutFocalOverlay();
    }

    _observeFocalDisconnection() {
      if (this._focalMutationObserver || typeof MutationObserver !== 'function') return;
      const root = document.body || document.documentElement;
      if (!root) return;
      try {
        const mo = new MutationObserver(() => {
          if (this._focalTarget && !this._focalTarget.imgEl?.isConnected) {
            this._reconcileFocalTarget();
          }
        });
        mo.observe(root, { childList: true, subtree: true });
        this._focalMutationObserver = mo;
      } catch {}
    }

    _reconcileFocalTarget() {
      if (!this._focalTarget) return;
      if (this._focalTarget.imgEl?.isConnected) return;
      const prevSelector = this._focalTarget.selector || '';
      const prevSrc = this._focalTarget.src || '';
      const prevImgIndex = Number.isInteger(this._focalTarget.imgIndex) ? this._focalTarget.imgIndex : -1;
      this._clearFocalOverlay(false);
      if (this._shellHosted) {
        try {
          window.parent.postMessage({
            type: 'baseline-review:focal-cancel',
            reason: 'disconnected',
            pane: this._paneName || 'single',
            selector: prevSelector,
            src: prevSrc,
            imgIndex: prevImgIndex,
          }, window.location.origin);
        } catch {}
      }
    }

    _layoutFocalOverlay() {
      if (!this._focalOverlayEl) return;
      const t = this._focalTarget;
      if (!t || !t.imgEl?.isConnected) {
        this._reconcileFocalTarget();
        if (this._focalOverlayEl) this._focalOverlayEl.hidden = true;
        return;
      }
      const r = t.imgEl.getBoundingClientRect();
      if (r.width < 12 || r.height < 12 || r.bottom < 0 || r.top > window.innerHeight) {
        this._focalOverlayEl.hidden = true;
        return;
      }
      this._focalOverlayEl.hidden = false;
      this._focalOverlayEl.style.left = `${Math.round(r.left)}px`;
      this._focalOverlayEl.style.top = `${Math.round(r.top)}px`;
      this._focalOverlayEl.style.width = `${Math.round(r.width)}px`;
      this._focalOverlayEl.style.height = `${Math.round(r.height)}px`;
      const reticle = this._focalOverlayEl.querySelector('.focal-reticle');
      const badge = this._focalOverlayEl.querySelector('.focal-badge');
      if (reticle) {
        reticle.style.left = `${t.x}%`;
        reticle.style.top = `${t.y}%`;
      }
      if (badge) badge.textContent = `focus ${t.x}% ${t.y}%`;
    }

    _activateFocalTarget(target, { notifyShell = true } = {}) {
      if (!target || !target.imgEl?.isConnected) return;
      this._focalTarget = target;
      this._observeFocalDisconnection();
      this._renderFocalOverlay();
      const contrast = this._sampleImageOverlayContrast(target.imgEl, target.hostEl, target.x, target.y);
      if (notifyShell && this._shellHosted) {
        try {
          window.parent.postMessage({
            type: 'baseline-review:focal-data',
            pane: this._paneName || 'single',
            route: currentRoute(),
            viewport: { width: window.innerWidth, height: window.innerHeight },
            selector: target.selector,
            hostSelector: target.hostSelector,
            label: target.label,
            component: target.component,
            src: target.src,
            resolvedSrc: target.resolvedSrc || target.src,
            imgIndex: Number.isInteger(target.imgIndex) ? target.imgIndex : -1,
            objectFit: target.objectFit,
            naturalWidth: target.naturalWidth,
            naturalHeight: target.naturalHeight,
            x: target.x,
            y: target.y,
            focus: `${target.x}% ${target.y}%`,
            beforeFocus: target.beforeFocus,
            box: target.box,
            source: target.source,
            sectionSelector: target.sectionSelector,
            sectionLabel: target.sectionLabel,
            contrast,
          }, window.location.origin);
        } catch {}
      }
    }

    _applyFocalCommand(data) {
      if (!data) return;
      this._reconcileFocalTarget();
      const wantedIndex = Number.isInteger(data.imgIndex) ? data.imgIndex : -1;
      let imgEl = null;
      if (
        this._focalTarget?.imgEl?.isConnected
        && (!data.selector || this._focalTarget.selector === data.selector)
        && (wantedIndex < 0 || this._focalTarget.imgIndex === wantedIndex)
      ) {
        imgEl = this._focalTarget.imgEl;
      }
      if (!imgEl) {
        imgEl = this._findMatchingImage({
          selector: data.selector || '',
          hostSelector: data.hostSelector || '',
          src: data.src || '',
          resolvedSrc: data.resolvedSrc || '',
          imgIndex: wantedIndex,
        });
      }
      if (!imgEl) {
        if (this._focalTarget && (!data.selector || this._focalTarget.selector === data.selector)) {
          this._clearFocalOverlay(false);
        }
        return;
      }
      const target = this._focalTarget?.imgEl === imgEl
        ? this._focalTarget
        : this._resolveImageTarget(imgEl, NaN, NaN, { allowSmall: true });
      if (!target) return;
      if (Number.isFinite(Number(data.x))) target.x = Math.max(0, Math.min(100, Math.round(Number(data.x))));
      if (Number.isFinite(Number(data.y))) target.y = Math.max(0, Math.min(100, Math.round(Number(data.y))));
      this._applyFocalPosition(target.imgEl, target.hostEl, target.x, target.y);
      if (data.hideOverlay) return;
      this._focalTarget = target;
      this._observeFocalDisconnection();
      this._renderFocalOverlay();
      const contrast = this._sampleImageOverlayContrast(target.imgEl, target.hostEl, target.x, target.y);
      if (this._shellHosted) {
        try {
          window.parent.postMessage({
            type: 'baseline-review:focal-contrast',
            pane: this._paneName || 'single',
            viewport: { width: window.innerWidth, height: window.innerHeight },
            selector: target.selector,
            x: target.x,
            y: target.y,
            focus: `${target.x}% ${target.y}%`,
            contrast,
          }, window.location.origin);
        } catch {}
      }
    }

    _clearFocalOverlay(resetStyles = false) {
      clearTimeout(this._focalContrastTimer);
      if (this._focalMutationObserver) {
        try { this._focalMutationObserver.disconnect(); } catch {}
        this._focalMutationObserver = null;
      }
      if (resetStyles) this._restoreFocalOriginals();
      if (this._focalOverlayEl) {
        this._focalOverlayEl.remove();
        this._focalOverlayEl = null;
      }
      this._focalTarget = null;
    }

    _setFocalPickMode(on) {
      this._focalPickMode = Boolean(on);
      if (this._focalPickMode) {
        if (this.state.pickMode) this._setPickMode(false);
        if (this.state.copyMode) this._setCopyMode(false);
        if (this._remixMode) this._setRemixMode(false);
        if (this.state.tunePickMode) this._setTunePickMode(false);
        this._setPickStylesheet(true);
        if (!this._focalPickStyleEl && document.head) {
          const st = document.createElement('style');
          st.setAttribute('data-baseline-review-focal-pick', '');
          st.textContent = '.clickable-parent::after, .card-link::after { pointer-events: none !important; }';
          document.head.appendChild(st);
          this._focalPickStyleEl = st;
        }
        if (!this._focalMoveHandler) {
          this._focalMoveHandler = (e) => {
            if (!this._focalPickMode) return;
            const raw = document.elementFromPoint(e.clientX, e.clientY);
            const target = this._resolveImageTarget(raw, e.clientX, e.clientY);
            if (!target) {
              this.els.hoverBox.hidden = true;
              this.els.hoverTip.hidden = true;
              return;
            }
            const r = target.imgEl.getBoundingClientRect();
            this.els.hoverBox.hidden = false;
            this.els.hoverBox.style.cssText = `left:${Math.round(r.left)}px;top:${Math.round(r.top)}px;width:${Math.round(r.width)}px;height:${Math.round(r.height)}px;outline:2px solid #38bdf8;background:rgba(56,189,248,0.1);`;
            this.els.hoverTip.textContent = `Focal point: ${target.component} (${target.beforeFocus})`;
            this._positionHoverTip(r);
          };
          this._focalPointerDownHandler = (e) => {
            if (!this._focalPickMode) return;
            if (e.composedPath().some((n) => n?.tagName?.toLowerCase?.() === 'baseline-review-overlay')) return;
            e.preventDefault();
            e.stopPropagation();
            try { window.getSelection()?.removeAllRanges?.(); } catch {}
          };
          this._focalClickHandler = (e) => {
            if (!this._focalPickMode) return;
            if (e.composedPath().some((n) => n?.tagName?.toLowerCase?.() === 'baseline-review-overlay')) return;
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            try { window.getSelection()?.removeAllRanges?.(); } catch {}
            const raw = document.elementFromPoint(e.clientX, e.clientY);
            const target = this._resolveImageTarget(raw, e.clientX, e.clientY);
            if (!target) return;
            this._setFocalPickMode(false);
            this._activateFocalTarget(target, { notifyShell: true });
          };
        }
        window.addEventListener('pointermove', this._focalMoveHandler, true);
        window.addEventListener('pointerdown', this._focalPointerDownHandler, true);
        window.addEventListener('click', this._focalClickHandler, true);
      } else {
        if (this._focalMoveHandler) window.removeEventListener('pointermove', this._focalMoveHandler, true);
        if (this._focalPointerDownHandler) window.removeEventListener('pointerdown', this._focalPointerDownHandler, true);
        if (this._focalClickHandler) window.removeEventListener('click', this._focalClickHandler, true);
        if (this._focalPickStyleEl) {
          this._focalPickStyleEl.remove();
          this._focalPickStyleEl = null;
        }
        if (!this.state.pickMode && !this.state.tunePickMode) this._setPickStylesheet(false);
        this.els.hoverBox.hidden = true;
        this.els.hoverBox.style.cssText = '';
        this.els.hoverTip.hidden = true;
      }
      this._postShellState();
    }

    _applyShellTunerEdit(edit) {
      if (!edit || !edit.property) return;
      let targetEl = null;
      if (edit.targetSelector === ':root' || edit.targetSelector === 'html') {
        targetEl = document.documentElement;
      } else if (edit.targetSelector) {
        try { targetEl = document.querySelector(edit.targetSelector); } catch {}
      }
      if (!targetEl && this.state.tuneTargetEl?.isConnected) targetEl = this.state.tuneTargetEl;
      if (!targetEl) return;
      this._applyTunerEdit({
        targetEl,
        targetSelector: edit.targetSelector || selectorFor(targetEl),
        property: edit.property,
        unit: edit.unit || '',
        initialDisplay: edit.initialDisplay || '',
      }, edit.value, {
        token: typeof edit.token === 'string' ? edit.token : '',
        cssValue: typeof edit.cssValue === 'string' ? edit.cssValue : '',
      });
      this._postTunerData();
    }

    _setGuides(on) {
      this._guidesOn = Boolean(on);
      if (!this._guidesOn) {
        if (this._guidesEl) { this._guidesEl.remove(); this._guidesEl = null; }
        this._postShellState();
        return;
      }
      if (!this._guidesEl && this.shadowRoot) {
        const layer = document.createElement('div');
        layer.setAttribute('data-br-guides', 'true');
        layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147482000;overflow:hidden;';
        this.shadowRoot.appendChild(layer);
        this._guidesEl = layer;
      }
      this._renderGuides();
      this._postShellState();
    }

    _renderGuides() {
      const layer = this._guidesEl;
      if (!layer || !this._guidesOn) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const frag = document.createDocumentFragment();
      const addBox = (rect, border, labelText, labelBg, corner = 'top-left') => {
        if (rect.width < 12 || rect.height < 8 || rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw) return;
        const box = document.createElement('div');
        box.style.cssText = `position:fixed;left:${Math.round(rect.left)}px;top:${Math.round(rect.top)}px;width:${Math.round(rect.width)}px;height:${Math.round(rect.height)}px;outline:1px dashed ${border};outline-offset:-1px;box-sizing:border-box;`;
        if (labelText) {
          const tag = document.createElement('span');
          tag.textContent = labelText;
          const pos = corner === 'bottom-right' ? 'right:4px;bottom:4px;' : 'left:4px;top:4px;';
          tag.style.cssText = `position:absolute;${pos}font:600 10px/1.2 ui-monospace,monospace;padding:2px 5px;border-radius:4px;background:${labelBg};color:#18181b;max-width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;`;
          box.appendChild(tag);
        }
        frag.appendChild(box);
      };

      const sections = Array.from(document.querySelectorAll('header, main > section, section, footer'))
        .filter((el) => !el.closest('baseline-review-overlay') && el.getBoundingClientRect().height >= 24);
      const topSections = sections.filter((el) => !sections.some((other) => other !== el && other.contains(el)));

      let prevBottom = null;
      for (const sec of topSections) {
        const r = sec.getBoundingClientRect();
        const tag = sec.tagName.toLowerCase();
        const heading = sec.querySelector('h1, h2, h3');
        const name = sec.id ? `${tag}#${sec.id}` : (heading ? `${tag} · ${textFor(heading).slice(0, 26)}` : tag);
        const corner = tag === 'header' ? 'bottom-right' : 'top-left';
        addBox(r, 'rgba(245, 158, 11, 0.72)', `${name} (${Math.round(r.height)}px)`, 'rgba(245, 158, 11, 0.92)', corner);
        if (prevBottom !== null) {
          const gap = Math.round(r.top - prevBottom);
          if (gap > 1 && r.top > 0 && prevBottom < vh) {
            const gapTag = document.createElement('div');
            gapTag.textContent = `${gap}px`;
            gapTag.style.cssText = `position:fixed;right:8px;top:${Math.round(prevBottom + gap / 2 - 8)}px;font:600 10px/1 ui-monospace,monospace;padding:2px 5px;border-radius:999px;background:rgba(56,189,248,0.9);color:#0f172a;`;
            frag.appendChild(gapTag);
          }
        }
        prevBottom = Math.max(prevBottom ?? r.bottom, r.bottom);
      }

      for (const cont of document.querySelectorAll('.container, [data-slot]')) {
        if (cont.closest('baseline-review-overlay')) continue;
        addBox(cont.getBoundingClientRect(), 'rgba(56, 189, 248, 0.55)', '', '');
      }

      layer.textContent = '';
      layer.appendChild(frag);
    }

    _setReducedMotion(on) {
      this._reducedMotion = Boolean(on);
      const id = '__br-reduced-motion';
      let style = document.getElementById(id);
      if (this._reducedMotion) {
        if (!style && document.head) {
          style = document.createElement('style');
          style.id = id;
          style.textContent = '*, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }';
          document.head.appendChild(style);
        }
      } else if (style) {
        style.remove();
      }
      this._postShellState();
    }

    _highlightOverflow() {
      const vw = window.innerWidth;
      const bad = [];
      for (const el of document.querySelectorAll('body *')) {
        if (el.closest('baseline-review-overlay')) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.right > vw + 1) bad.push(el);
      }
      const target = bad.sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)[0];
      if (!target) return this._notify('No horizontal overflow detected');
      const prev = target.style.outline;
      target.style.outline = '3px solid #ef4444';
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => { target.style.outline = prev; }, 2800);
      this._notify(`Overflow: ${target.tagName.toLowerCase()}${target.className ? '.' + String(target.className).trim().split(/\s+/)[0] : ''}`);
    }

    _runDiagnostics(force = false) {
      if (!this._shellHosted) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw < 100 || vh < 100) return;
      const pane = this._paneName || 'single';
      const issues = [];
      const stressIssues = [];

      const isDiagHidden = (el) => {
        if (!el || el.nodeType !== 1) return true;
        if (el.closest('baseline-review-overlay, astro-dev-toolbar, [data-baseline-review], [data-audit-ignore], [hidden], [inert], [aria-hidden="true"], .sr-only, .visually-hidden, .screen-reader-text, .skip-link, dialog:not([open]), [popover]:not(:popover-open)')) {
          return true;
        }
        const closedDetails = el.closest('details:not([open])');
        if (closedDetails) {
          const sum = el.closest('summary');
          if (!sum || sum.parentElement !== closedDetails) return true;
        }
        for (let a = el; a && a.nodeType === 1 && a !== document.documentElement; a = a.parentElement) {
          const acs = window.getComputedStyle(a);
          if (acs.display === 'none' || acs.visibility === 'hidden' || acs.visibility === 'collapse') return true;
          if (acs.clipPath === 'inset(50%)' || acs.clip === 'rect(0px, 0px, 0px, 0px)' || acs.clip === 'rect(1px, 1px, 1px, 1px)') return true;
          if ((acs.overflow === 'hidden' || acs.overflow === 'clip') && a !== document.body) {
            const ar = a.getBoundingClientRect();
            if (ar.width <= 2 && ar.height <= 2) return true;
          }
        }
        return false;
      };

      const effectiveOpacity = (el) => {
        let op = 1;
        for (let a = el; a && a.nodeType === 1 && a !== document.documentElement; a = a.parentElement) {
          const v = parseFloat(window.getComputedStyle(a).opacity);
          if (Number.isFinite(v)) op *= v;
          if (op <= 0.02) return op;
        }
        return op;
      };

      const isMarqueeOrTicker = (el) => Boolean(
        el && el.closest && el.closest('[data-logo-ticker], .logo-ticker, .marquee, [data-marquee], [data-ticker]'),
      );

      const clipBoundsFor = (el) => {
        let clipLeft = 0;
        let clipRight = vw;
        let clipTop = -Infinity;
        let clipBottom = Infinity;
        let hasClipX = false;
        let hasClipY = false;
        let scrollableX = false;
        let hasEllipsisAncestor = false;
        let hasLineClampAncestor = false;
        for (let a = el.parentElement; a && a.nodeType === 1 && a !== document.body && a !== document.documentElement; a = a.parentElement) {
          const acs = window.getComputedStyle(a);
          if (!hasClipX && (acs.overflowX === 'auto' || acs.overflowX === 'scroll')) {
            scrollableX = true;
          }
          if (acs.overflowX === 'hidden' || acs.overflowX === 'clip') {
            const ar = a.getBoundingClientRect();
            const abl = parseFloat(acs.borderLeftWidth) || 0;
            const abr = parseFloat(acs.borderRightWidth) || 0;
            hasClipX = true;
            clipLeft = Math.max(clipLeft, ar.left + abl);
            clipRight = Math.min(clipRight, ar.right - abr);
            if (acs.textOverflow === 'ellipsis' && acs.whiteSpace === 'nowrap') hasEllipsisAncestor = true;
          }
          if (acs.overflowY === 'hidden' || acs.overflowY === 'clip') {
            const ar = a.getBoundingClientRect();
            const abt = parseFloat(acs.borderTopWidth) || 0;
            const abb = parseFloat(acs.borderBottomWidth) || 0;
            hasClipY = true;
            clipTop = Math.max(clipTop, ar.top + abt);
            clipBottom = Math.min(clipBottom, ar.bottom - abb);
            if ((acs.webkitLineClamp && acs.webkitLineClamp !== 'none') || (acs.lineClamp && acs.lineClamp !== 'none')) {
              hasLineClampAncestor = true;
            }
          }
        }
        return { clipLeft, clipRight, clipTop, clipBottom, hasClipX, hasClipY, scrollableX, hasEllipsisAncestor, hasLineClampAncestor };
      };

      const overflowPx = Math.max(0, Math.round(document.documentElement.scrollWidth - vw));
      if (overflowPx > 1) {
        let worstEl = null;
        let worstRight = vw + 1;
        for (const el of document.querySelectorAll('body *')) {
          if (el.closest('baseline-review-overlay, astro-dev-toolbar')) continue;
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && r.right > worstRight) {
            worstRight = r.right;
            worstEl = el;
          }
        }
        issues.push({
          code: 'overflow',
          severity: 'error',
          label: `Horizontal overflow +${overflowPx}px @ ${vw}px`,
          detail: `+${overflowPx}px`,
          action: 'highlight-overflow',
          ...(worstEl ? { selector: selectorFor(worstEl) } : {}),
          pane,
        });
        stressIssues.push({ code: 'overflow', label: `Horizontal overflow +${overflowPx}px` });
      }

      let brokenImages = 0;
      let brokenReported = 0;
      let upscaledReported = 0;
      for (const img of document.querySelectorAll('img')) {
        if (img.closest('baseline-review-overlay, astro-dev-toolbar') || img.hasAttribute('data-br-stress-nomedia')) continue;
        if (isDiagHidden(img)) continue;
        if (img.complete && img.naturalWidth === 0) {
          brokenImages += 1;
          if (brokenReported < 3) {
            brokenReported += 1;
            issues.push({
              code: 'broken-images',
              severity: 'error',
              label: `Broken image in ${labelFor(img)}`,
              detail: '0px',
              selector: selectorFor(img),
              pane,
            });
          }
        } else if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
          const src = img.currentSrc || img.getAttribute('src') || '';
          if (/\.svg(?:$|[?#])|^data:image\/svg\+xml/i.test(src)) continue;
          const r = img.getBoundingClientRect();
          if (r.width >= 48 && r.height >= 24) {
            const upscaledX = r.width > img.naturalWidth * 2 + 1;
            const upscaledY = r.height > img.naturalHeight * 2 + 1;
            const ics = window.getComputedStyle(img);
            const natRatio = img.naturalWidth / img.naturalHeight;
            const renRatio = r.width / r.height;
            const stretchRatio = Math.max(natRatio / renRatio, renRatio / natRatio);
            const isStretched = (!ics.objectFit || ics.objectFit === 'fill') && stretchRatio > 1.5;
            if ((upscaledX || upscaledY || isStretched) && upscaledReported < 3) {
              upscaledReported += 1;
              if (upscaledX || upscaledY) {
                const scale = Math.max(r.width / img.naturalWidth, r.height / img.naturalHeight);
                const ratio = Math.round(scale * 10) / 10;
                issues.push({
                  code: 'upscaled-image',
                  severity: 'warn',
                  label: `Upscaled image (${ratio}×, ${img.naturalWidth}×${img.naturalHeight} → ${Math.round(r.width)}×${Math.round(r.height)}) in ${labelFor(img)}`,
                  detail: `${ratio}×`,
                  selector: selectorFor(img),
                  pane,
                });
              } else {
                const ratio = Math.round(stretchRatio * 10) / 10;
                issues.push({
                  code: 'upscaled-image',
                  severity: 'warn',
                  label: `Stretched image (${ratio}× aspect distortion) in ${labelFor(img)}`,
                  detail: `${ratio}×`,
                  selector: selectorFor(img),
                  pane,
                });
              }
            }
          }
        }
      }

      // Unready / blank shader canvases
      let unreadyCanvasReported = 0;
      const reducedMotionActive = Boolean(
        this._reducedMotion
        || (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
      );
      for (const surface of document.querySelectorAll('[data-shader-surface]')) {
        if (unreadyCanvasReported >= 3) break;
        if (isDiagHidden(surface)) continue;
        const r = surface.getBoundingClientRect();
        if (r.width < 20 || r.height < 20) continue;
        const hasImg = surface.dataset.shaderHasImage === 'true';
        const canvas = surface.querySelector('canvas');
        const canvasVisible = Boolean(canvas && !isDiagHidden(canvas));
        if (hasImg && reducedMotionActive && !canvasVisible) continue;
        const ready = hasImg ? (reducedMotionActive || surface.dataset.shaderTextureReady === 'true') : surface.dataset.shaderReady === 'true';
        const zeroBacking = Boolean(canvasVisible && (canvas.width === 0 || canvas.height === 0));
        if (!ready || zeroBacking) {
          unreadyCanvasReported += 1;
          issues.push({
            code: 'unready-canvas',
            severity: 'warn',
            label: `Unready shader canvas in ${labelFor(surface)}`,
            detail: zeroBacking ? '0x0' : 'unready',
            selector: selectorFor(surface),
            pane,
          });
        }
      }

      // Clipped text inside overflow: hidden|clip containers or viewport right edge (horizontal + vertical)
      const TEXT_CANDIDATE_SEL = 'h1, h2, h3, h4, h5, h6, p, li, a, blockquote, figcaption, dt, dd';
      const flaggedClipEls = new Set();
      let clippedTextReported = 0;
      const measureOwnedTextBounds = (el) => {
        let left = Infinity;
        let right = -Infinity;
        let top = Infinity;
        let bottom = -Infinity;
        let charCount = 0;
        if (isSplitTextHost(el)) {
          const splitParts = el.querySelectorAll('.split-line, .split-word, .split-char');
          const nodes = splitParts.length ? splitParts : [el];
          for (const node of nodes) {
            const nr = node.getBoundingClientRect();
            if (nr.width <= 0 || nr.height <= 0) continue;
            left = Math.min(left, nr.left);
            right = Math.max(right, nr.right);
            top = Math.min(top, nr.top);
            bottom = Math.max(bottom, nr.bottom);
          }
          charCount = (el.getAttribute('aria-label') || el.textContent || '').trim().length;
          return { valid: Number.isFinite(left) && right > left, left, right, top, bottom, charCount };
        }
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        let node;
        let nodesChecked = 0;
        while ((node = walker.nextNode()) && nodesChecked < 80) {
          const txt = node.nodeValue || '';
          if (!txt.trim()) continue;
          const parent = node.parentElement;
          if (!parent) continue;
          if (parent !== el) {
            const closestCand = parent.closest(TEXT_CANDIDATE_SEL);
            if (closestCand && closestCand !== el && el.contains(closestCand)) continue;
            if (isDiagHidden(parent)) continue;
          }
          nodesChecked += 1;
          charCount += txt.trim().length;
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) {
            if (rect.width <= 0 || rect.height <= 0) continue;
            left = Math.min(left, rect.left);
            right = Math.max(right, rect.right);
            top = Math.min(top, rect.top);
            bottom = Math.max(bottom, rect.bottom);
          }
        }
        return { valid: Number.isFinite(left) && right > left, left, right, top, bottom, charCount };
      };

      for (const el of document.querySelectorAll(TEXT_CANDIDATE_SEL)) {
        if (clippedTextReported >= 6) break;
        if (isDiagHidden(el) || isMarqueeOrTicker(el)) continue;
        if (effectiveOpacity(el) <= 0.05) continue;
        const cs = window.getComputedStyle(el);
        const selfClipsX = cs.overflowX === 'hidden' || cs.overflowX === 'clip';
        const isIntentionalEllipsis = (cs.textOverflow === 'ellipsis' && selfClipsX)
          || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none')
          || (cs.lineClamp && cs.lineClamp !== 'none');
        if (isIntentionalEllipsis) continue;
        const clip = clipBoundsFor(el);
        if (clip.hasEllipsisAncestor || clip.hasLineClampAncestor || clip.scrollableX) continue;
        const tb = measureOwnedTextBounds(el);
        if (!tb.valid || tb.charCount < 2) continue;
        const elRect = el.getBoundingClientRect();
        const bl = selfClipsX ? (parseFloat(cs.borderLeftWidth) || 0) : 0;
        const br = selfClipsX ? (parseFloat(cs.borderRightWidth) || 0) : 0;
        const effLeft = selfClipsX ? Math.max(clip.clipLeft, elRect.left + bl) : clip.clipLeft;
        const effRight = selfClipsX ? Math.min(clip.clipRight, elRect.right - br) : clip.clipRight;
        if (effRight - effLeft < 16) continue;
        // Skip off-screen carousel/track slides completely outside the visible clip window.
        if (tb.left >= effRight - 2 || tb.right <= effLeft + 2) continue;
        if (clip.hasClipY && (tb.bottom <= clip.clipTop + 2 || tb.top >= clip.clipBottom - 2)) continue;
        const rightOver = Math.round(tb.right - effRight);
        const leftOver = Math.round(effLeft - tb.left);
        const clipPx = Math.max(rightOver, leftOver);
        if (clipPx > 3) {
          flaggedClipEls.add(el);
          clippedTextReported += 1;
          issues.push({
            code: 'clipped-text',
            severity: 'error',
            label: `Clipped text (+${clipPx}px) in ${labelFor(el)}`,
            detail: `+${clipPx}px`,
            selector: selectorFor(el),
            pane,
          });
        }
      }

      // Vertical clipping in fixed-height overflow-y: hidden|clip text boxes
      const flaggedVertRoots = [];
      for (const el of document.querySelectorAll('h1, h2, h3, h4, h5, h6, p, li, a, blockquote, figcaption, dt, dd, div, article, section')) {
        if (clippedTextReported >= 8) break;
        if (flaggedClipEls.has(el) || flaggedVertRoots.some((r) => r.contains(el))) continue;
        if (el.classList.contains('split-line-mask') || isDiagHidden(el) || isMarqueeOrTicker(el)) continue;
        if (effectiveOpacity(el) <= 0.05) continue;
        const cs = window.getComputedStyle(el);
        if (cs.overflowY !== 'hidden' && cs.overflowY !== 'clip') continue;
        if ((cs.webkitLineClamp && cs.webkitLineClamp !== 'none') || (cs.lineClamp && cs.lineClamp !== 'none')) continue;
        if (cs.textOverflow === 'ellipsis' && cs.whiteSpace === 'nowrap') continue;
        if (el.clientHeight < 16 || el.scrollHeight <= el.clientHeight + 4) continue;
        const elRect = el.getBoundingClientRect();
        if (elRect.width < 24 || elRect.right <= 2 || elRect.left >= vw - 2) continue;
        const elClipBottom = elRect.bottom - (parseFloat(cs.borderBottomWidth) || 0);
        const elClipTop = elRect.top + (parseFloat(cs.borderTopWidth) || 0);
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        const blockBounds = new Map();
        let node;
        let checked = 0;
        while ((node = walker.nextNode()) && checked < 60) {
          if (!(node.nodeValue || '').trim()) continue;
          const parent = node.parentElement;
          if (!parent || isDiagHidden(parent)) continue;
          // Skip text inside a nested scrollable or separately clipped/line-clamped container.
          let insideInnerBoundary = false;
          for (let a = parent; a && a !== el; a = a.parentElement) {
            const acs = window.getComputedStyle(a);
            if (acs.overflowY === 'auto' || acs.overflowY === 'scroll' || acs.overflowY === 'hidden' || acs.overflowY === 'clip') {
              insideInnerBoundary = true;
              break;
            }
          }
          if (insideInnerBoundary) continue;
          checked += 1;
          const rawOwner = parent.closest(TEXT_CANDIDATE_SEL);
          const owner = rawOwner && el.contains(rawOwner) ? rawOwner : parent;
          let entry = blockBounds.get(owner);
          if (!entry) {
            const or = owner.getBoundingClientRect();
            entry = { minT: Infinity, maxB: -Infinity, ownerTop: or.top };
            blockBounds.set(owner, entry);
          }
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) {
            if (rect.width <= 0 || rect.height <= 0) continue;
            if (rect.right <= elRect.left + 2 || rect.left >= elRect.right - 2) continue;
            entry.minT = Math.min(entry.minT, rect.top);
            entry.maxB = Math.max(entry.maxB, rect.bottom);
          }
        }
        let maxVertOver = 0;
        for (const entry of blockBounds.values()) {
          if (!Number.isFinite(entry.maxB)) continue;
          const startTop = Math.min(entry.minT, entry.ownerTop);
          if (startTop < elClipBottom - 2 && entry.maxB > elClipTop + 2 && entry.maxB > elClipBottom + 3) {
            maxVertOver = Math.max(maxVertOver, Math.round(entry.maxB - elClipBottom));
          }
        }
        if (maxVertOver > 3) {
          flaggedVertRoots.push(el);
          clippedTextReported += 1;
          issues.push({
            code: 'clipped-text',
            severity: 'error',
            label: `Vertically clipped text (+${maxVertOver}px) in ${labelFor(el)}`,
            detail: `+${maxVertOver}px v`,
            selector: selectorFor(el),
            pane,
          });
        }
      }

      // Stuck invisible elements in viewport (opacity: 0 on self or reveal wrapper ancestor)
      const stuckRoots = [];
      let stuckReported = 0;
      const viewportBottomGuard = vh - Math.min(80, vh * 0.12);
      const findInvisibleHost = (node) => {
        let host = null;
        for (let a = node; a && a.nodeType === 1 && a !== document.body && a !== document.documentElement; a = a.parentElement) {
          const op = parseFloat(window.getComputedStyle(a).opacity);
          if (Number.isFinite(op) && op <= 0.02) host = a;
        }
        return host;
      };
      for (const el of document.querySelectorAll('main > section, section, article, .card, h1, h2, h3, h4, h5, h6, [data-motion-opening]')) {
        if (stuckReported >= 5) break;
        if (stuckRoots.some((root) => root.contains(el))) continue;
        if (isDiagHidden(el)) continue;
        const host = findInvisibleHost(el);
        if (!host || stuckRoots.some((root) => root.contains(host))) continue;
        if (isDiagHidden(host)) continue;
        if (host.closest('[role="tooltip"], [role="menu"], [role="listbox"], .hover-preview, [data-index-preview]')) continue;
        const r = host.getBoundingClientRect();
        if (r.width < 24 || r.height < 16) continue;
        if (r.bottom <= 16 || r.top >= viewportBottomGuard || r.right <= 8 || r.left >= vw - 8) continue;
        const clip = clipBoundsFor(host);
        if (r.right <= clip.clipLeft + 2 || r.left >= clip.clipRight - 2) continue;
        if (clip.hasClipY && (r.bottom <= clip.clipTop + 2 || r.top >= clip.clipBottom - 2)) continue;
        const hasContent = (host.textContent || '').trim().length >= 2 || host.querySelector('img, svg, video, canvas') !== null;
        if (!hasContent) continue;
        const anims = typeof host.getAnimations === 'function' ? host.getAnimations() : [];
        if (anims.some((a) => (a.playState === 'running' || (this.state.motionPaused && a.playState === 'paused')) && (a.effect?.getComputedTiming?.().iterations ?? 1) === 1)) continue;
        stuckRoots.push(host);
        stuckReported += 1;
        issues.push({
          code: 'stuck-invisible',
          severity: 'error',
          label: `Stuck invisible (opacity: 0) in ${labelFor(host)}`,
          detail: 'opacity: 0',
          selector: selectorFor(host),
          pane,
        });
      }

      // Squeezed mobile text columns (<= 480px)
      if (vw <= 480) {
        let squeezedReported = 0;
        const proseLenOf = (node) => {
          const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
          let n;
          let total = 0;
          let steps = 0;
          while ((n = walker.nextNode()) && steps < 60) {
            const p = n.parentElement;
            if (!p || isDiagHidden(p) || p.closest('button, svg')) continue;
            const t = (n.nodeValue || '').replace(/\s+/g, ' ').trim();
            if (!t) continue;
            steps += 1;
            total += t.length;
          }
          return total;
        };
        for (const container of document.querySelectorAll('main, footer, main *, footer *, body > div, body > section')) {
          if (squeezedReported >= 5) break;
          if (!container.children || container.children.length < 2) continue;
          if (container.closest('header, nav, table, baseline-review-overlay, astro-dev-toolbar')) continue;
          if (isDiagHidden(container) || isMarqueeOrTicker(container)) continue;
          const kids = [];
          for (const child of container.children) {
            if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HR|BR|BUTTON|INPUT|LABEL|SVG|IMG)$/.test(child.tagName)) continue;
            if (isDiagHidden(child)) continue;
            const r = child.getBoundingClientRect();
            if (r.width <= 12 || r.height < 24 || r.right <= 2 || r.left >= vw - 2) continue;
            if (child.tagName === 'A') {
              const acs = window.getComputedStyle(child);
              if (acs.display === 'inline' || (child.querySelector('h1, h2, h3, h4, h5, h6, p') === null && r.height < 48)) continue;
            }
            kids.push({ el: child, r });
          }
          if (kids.length < 2) continue;
          let flaggedInParent = false;
          for (let i = 0; i < kids.length && !flaggedInParent; i++) {
            const a = kids[i];
            if (a.r.width >= 150) continue;
            const hasSideBySideSibling = kids.some((b, j) => {
              if (i === j) return false;
              const vOverlap = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
              const minH = Math.min(a.r.height, b.r.height);
              const sideSeparated = a.r.right <= b.r.left + 8 || b.r.right <= a.r.left + 8;
              return minH > 0 && vOverlap >= minH * 0.4 && sideSeparated;
            });
            if (!hasSideBySideSibling) continue;
            if (proseLenOf(a.el) > 18) {
              flaggedInParent = true;
              squeezedReported += 1;
              issues.push({
                code: 'squeezed-column',
                severity: 'warn',
                label: `Squeezed mobile column (${Math.round(a.r.width)}px wide) in ${labelFor(a.el)}`,
                detail: `${Math.round(a.r.width)}px`,
                selector: selectorFor(a.el),
                pane,
              });
            }
          }
        }
      }

      const h1 = document.querySelector('h1');
      let h1Lines = 0;
      let h1Selector = '';
      if (h1 && !isDiagHidden(h1)) {
        h1Selector = selectorFor(h1);
        const hr = h1.getBoundingClientRect();
        const hcs = window.getComputedStyle(h1);
        const fs = parseFloat(hcs.fontSize) || 32;
        const lh = parseFloat(hcs.lineHeight) || (fs * 1.15);
        h1Lines = Math.max(1, Math.round(hr.height / Math.max(1, lh)));
        const hero = h1.closest('section') || document.querySelector('main section');
        const hasPhoto = Boolean(hero && [...hero.querySelectorAll('img')].some((img) => img.getBoundingClientRect().height >= vh * 0.5));
        if (!hasPhoto && vw <= 640 && window.scrollY < 40 && hr.top >= Math.max(120, vh * 0.42)) {
          issues.push({
            code: 'hero-dead-top',
            severity: 'warn',
            label: `Hero heading ${Math.round(hr.top)}px down (${Math.round((hr.top / vh) * 100)}%) @ ${vw}px`,
            detail: `${Math.round(hr.top)}px`,
            selector: h1Selector,
            pane,
          });
        }
        if (vw <= 500 && hr.right > vw + 2 && !flaggedClipEls.has(h1)) {
          issues.push({
            code: 'text-cut',
            severity: 'error',
            label: `Heading clips right edge (+${Math.round(hr.right - vw)}px) @ ${vw}px`,
            detail: `+${Math.round(hr.right - vw)}px`,
            selector: h1Selector,
            pane,
          });
        }
      }
      // Lightweight stress-oriented checks: clipped text, overflowing buttons/links, orphan grid cards, overlapping controls.
      if (this._stressPreset && this._stressPreset !== 'real') {
        let clippedCount = 0;
        let buttonWrapCount = 0;
        for (const el of document.querySelectorAll('body *')) {
          if (isSkippedStressElement(el) || isDiagHidden(el)) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 12 || r.height < 12) continue;
          const cs = window.getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          if ((cs.overflowX === 'hidden' || cs.overflowX === 'clip') && cs.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 3 && el.textContent?.trim()) {
            clippedCount += 1;
            if (clippedCount <= 3 && !flaggedClipEls.has(el)) {
              stressIssues.push({ code: 'clipped-text', label: `Clipped text in ${labelFor(el)}`, selector: selectorFor(el), pane });
            }
          }
          if ((el.tagName === 'BUTTON' || (el.tagName === 'A' && el.closest('header, nav'))) && el.textContent?.trim()) {
            const fs = parseFloat(cs.fontSize) || 14;
            const lh = parseFloat(cs.lineHeight) || (fs * 1.3);
            const pr = el.parentElement?.getBoundingClientRect();
            if (r.height > lh * 2.6 || (pr && pr.width > 0 && r.right > pr.right + 4)) {
              buttonWrapCount += 1;
              if (buttonWrapCount <= 3) stressIssues.push({ code: 'control-wrap', label: `Wrapped/overflowing ${labelFor(el)}`, selector: selectorFor(el), pane });
            }
          }
        }
        // Check multi-column grids for orphan single-card last rows.
        for (const grid of findRepeatableContainers(document)) {
          const cs = window.getComputedStyle(grid);
          if (!cs.display.includes('grid')) continue;
          const cols = cs.gridTemplateColumns ? cs.gridTemplateColumns.split(/\s+/).filter(Boolean).length : 0;
          const kids = Array.from(grid.children).filter((c) => c.getBoundingClientRect().height > 20);
          if (cols >= 2 && kids.length >= 4 && kids.length % cols === 1) {
            stressIssues.push({ code: 'grid-orphan', label: `Orphan item in ${cols}-col grid (${kids.length} items)`, selector: selectorFor(grid), pane });
          }
        }
        // Check overlapping interactive controls inside header/nav.
        const header = document.querySelector('header, [role="banner"]');
        if (header) {
          const ctrls = Array.from(header.querySelectorAll('a, button')).filter((c) => !isSkippedStressElement(c)).slice(0, 24);
          let overlaps = 0;
          for (let i = 0; i < ctrls.length && overlaps < 2; i++) {
            const a = ctrls[i].getBoundingClientRect();
            if (a.width < 4 || a.height < 4) continue;
            for (let j = i + 1; j < ctrls.length; j++) {
              if (ctrls[i].contains(ctrls[j]) || ctrls[j].contains(ctrls[i])) continue;
              const b = ctrls[j].getBoundingClientRect();
              if (b.width < 4 || b.height < 4) continue;
              const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
              const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
              if (ox > 4 && oy > 4) {
                overlaps += 1;
                stressIssues.push({ code: 'overlap', label: `Overlapping controls in header`, selector: selectorFor(ctrls[i]), pane });
                break;
              }
            }
          }
        }
      }
      const consoleErrors = this._recentErrors.length;
      const cls = Math.round((this._clsValue || 0) * 1000) / 1000;
      let loadedFonts = 0;
      const failedFonts = [];
      if (document.fonts) {
        for (const f of document.fonts) {
          if (f.status === 'loaded') loadedFonts += 1;
          else if (f.status === 'error') failedFonts.push(f.family);
        }
      }
      if (failedFonts.length) {
        issues.push({ code: 'fonts', severity: 'warn', label: `Font error: ${[...new Set(failedFonts)].join(', ')}`, detail: 'font', pane });
      }
      const stressPreset = this._stressPreset || 'real';
      const key = `${vw}x${vh}:${stressPreset}:${overflowPx}:${brokenImages}:${consoleErrors}:${h1Lines}:${cls}:${loadedFonts}:${issues.map((i) => i.code + i.label + (i.selector || '')).join('|')}:${stressIssues.map((i) => i.code + i.label).join('|')}`;
      if (!force && key === this._lastDiagnosticsKey) return;
      this._lastDiagnosticsKey = key;
      try {
        window.parent.postMessage({
          type: 'baseline-review:diagnostics',
          route: currentRoute(),
          pane,
          width: vw,
          height: vh,
          overflowPx,
          brokenImages,
          consoleErrors,
          h1Lines,
          h1Selector,
          cls,
          loadedFonts,
          stressPreset,
          stressIssues,
          issues,
        }, window.location.origin);
      } catch {}
    }

    _postShellState() {
      if (!this._shellHosted) return;
      const openCount = this.state?.comments ? this.state.comments.filter((c) => isActiveStatus(c.status)).length : 0;
      const unsent = this.els?.unsentCountBadge && !this.els.unsentCountBadge.hidden ? (parseInt(this.els.unsentCountBadge.textContent, 10) || 0) : 0;
      try {
        window.parent.postMessage({
          type: 'baseline-review:state',
          route: currentRoute(),
          sseStatus: this._sseStatus || 'live',
          pickMode: Boolean(this.state?.pickMode),
          copyMode: Boolean(this.state?.copyMode),
          motionPaused: Boolean(this.state?.motionPaused),
          motionSpeed: this.state?.motionSpeed ?? 1,
          reducedMotion: Boolean(this._reducedMotion),
          guidesOn: Boolean(this._guidesOn),
          remixMode: Boolean(this._remixMode),
          stressPreset: this._stressPreset || 'real',
          drawerOpen: Boolean(this.state?.drawerOpen),
          tunerOpen: Boolean(this.state?.tunerOpen),
          sendOpen: Boolean(this.state?.sendOpen),
          openCount,
          unsent,
        }, window.location.origin);
      } catch {}
    }

    _connectSse() {
      if (typeof EventSource !== 'function') {
        this._setSseStatus('offline');
        return;
      }
      try {
        const es = new EventSource('/__review/events');
        es.onopen = () => this._setSseStatus('live');
        es.onerror = () => this._setSseStatus(es.readyState === 2 ? 'offline' : 'reconnecting');
        es.addEventListener('store', (event) => {
          this._setSseStatus('live');
          try {
            const store = JSON.parse(event.data);
            if (store && store.revision !== this.state.revision) {
              this._applyStore(store, 'remote');
            }
          } catch {}
        });
        this._eventSource = es;
      } catch {
        this._eventSource = null;
        this._setSseStatus('offline');
      }
    }

    _syncToolbarHeight() {
      if (this._shellHosted) {
        this.style.setProperty('--br-toolbar-h', '0px');
        this._postShellState();
        return 0;
      }
      const activeBar = this.state?.collapsed ? this.els?.collapsedPill : this.els?.toolbar;
      const h = activeBar ? Math.max(34, Math.round(activeBar.getBoundingClientRect().height)) : 42;
      this.style.setProperty('--br-toolbar-h', `${h}px`);
      return h;
    }

    _syncTopBarOffset() {
      if (this._isFramed || !this.els?.topVpBar || this.state?.collapsed) {
        this.style.setProperty('--br-drawer-top', '12px');
        return;
      }
      const vpW = window.innerWidth || 1280;
      const barRect = this.els.topVpBar.getBoundingClientRect();
      const barW = barRect.width || 250;
      const barLeft = vpW - barW - 12;
      let clearance = 10;
      for (const el of document.querySelectorAll('header, [data-sticky-header], nav')) {
        if (el.closest('baseline-review-overlay')) continue;
        const cs = window.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.height < 16 || r.height > 180 || r.width < 40) continue;
        if (r.top <= 48 && r.bottom > 10 && r.right > barLeft && r.left < vpW) {
          clearance = Math.max(clearance, Math.min(140, Math.ceil(r.bottom) + 8));
        }
      }
      this.els.topVpBar.style.top = `${clearance}px`;
      const barH = Math.ceil(barRect.height || 34);
      this.style.setProperty('--br-drawer-top', `${clearance + barH + 8}px`);
    }

    _toolbarClearance() {
      return this._syncToolbarHeight() + 20;
    }

    _setPickStylesheet(on) {
      if (on) {
        if (!this._pickStyleEl && document.head) {
          const style = document.createElement('style');
          style.setAttribute('data-baseline-review-pick', '');
          style.textContent = 'html, body, body * { cursor: crosshair !important; user-select: none !important; -webkit-user-select: none !important; }';
          document.head.appendChild(style);
          this._pickStyleEl = style;
        }
      } else if (this._pickStyleEl) {
        this._pickStyleEl.remove();
        this._pickStyleEl = null;
      }
    }

    _isTransparentZPlaneShell(node, stack, idx) {
      if (!node || node.nodeType !== 1) return false;
      if (!node.hasAttribute?.('data-z-plane') && !node.classList?.contains('showcase-hud')) return false;
      const sandwich = node.closest?.('[data-z-sandwich]');
      if (!sandwich) return false;
      const hasDirectText = Array.from(node.childNodes || []).some((ch) => ch.nodeType === 3 && ch.textContent?.trim());
      if (hasDirectText) return false;
      const cs = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(node) : null;
      const bg = cs ? cs.backgroundColor : '';
      const transparentBg = !bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)';
      if (!transparentBg) return false;
      for (let j = idx + 1; j < stack.length; j++) {
        const below = stack[j];
        if (!below || below.nodeType !== 1 || below === sandwich || !sandwich.contains(below)) continue;
        if (node.contains(below) || below.contains(node)) continue;
        if (below.matches?.('h1,h2,h3,h4,h5,h6,p,img,picture,video,canvas,a,button,figure,[data-split-heading],[data-section-split]') || below.closest?.('[data-z-plane="back"]')) {
          return true;
        }
      }
      return false;
    }

    _pickTargetAt(x, y, fallback) {
      let stack = [];
      try {
        stack = typeof document.elementsFromPoint === 'function' ? document.elementsFromPoint(x, y) : [];
      } catch {
        stack = [];
      }
      if (!stack.length) {
        const single = document.elementFromPoint(x, y) || (fallback instanceof Element ? fallback : null);
        if (single) stack = [single];
      }
      for (let i = 0; i < stack.length; i++) {
        const raw = stack[i];
        if (!raw || raw.nodeType !== 1 || raw === this || this.contains(raw)) continue;
        if (raw === document.documentElement || raw === document.body) continue;
        if (isPinSpacer(raw)) continue;
        if (this._isTransparentZPlaneShell(raw, stack, i)) continue;
        const resolved = resolveSemanticTarget(raw) || raw;
        if (resolved === this || this.contains(resolved)) continue;
        const r = resolved.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        return resolved;
      }
      return null;
    }

    _notify(message, jumpId = null) {
      clearTimeout(this._statusTimer);
      this.els.status.innerHTML = '';
      const span = document.createElement('span');
      span.textContent = message;
      this.els.status.appendChild(span);
      if (jumpId) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pill';
        btn.dataset.act = 'toast-jump';
        btn.dataset.id = jumpId;
        btn.textContent = 'Jump';
        this.els.status.appendChild(btn);
      }
      this.els.status.hidden = false;
      this._syncToolbarHeight();
      this._statusTimer = window.setTimeout(() => {
        this.els.status.hidden = true;
        this.els.status.innerHTML = '';
        this._syncToolbarHeight();
      }, jumpId ? 4500 : 1800);
    }

    _scheduleLayout() {
      if (this._raf) return;
      this._raf = window.requestAnimationFrame(() => {
        this._raf = 0;
        this._syncToolbarHeight();
        this._syncTopBarOffset();
        this._layoutPins();
        this._layoutSelections();
        this._layoutTargetBoxes();
        if (this.state.pickMode && this.state.hoverEl) this._updateHover();
        if (this.state.tunePickMode && this.state.hoverEl) this._updateHover();
        if (this.state.copyMode && this.state.hoverEl) this._updateHover();
      });
    }

    _setCollapsed(collapsed) {
      this.state.collapsed = Boolean(collapsed);
      this.els.toolbar.hidden = this._shellHosted || this.state.collapsed;
      if (this.els.topVpBar && !this._isFramed) this.els.topVpBar.hidden = this.state.collapsed;
      this.els.collapsedPill.hidden = this._shellHosted || !this.state.collapsed;
      if (this.state.collapsed && this.state.pickMode) this._setPickMode(false);
      if (this.state.collapsed && this.state.tunePickMode) this._setTunePickMode(false);
      if (this.state.collapsed && this.state.copyMode) this._setCopyMode(false);
      if (this.state.collapsed && this.state.sendOpen) this._setSendPopover(false);
      this._syncToolbarHeight();
      this._syncTopBarOffset();
    }

    _bindEvents(shadow) {
      shadow.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target.closest('[data-act], [data-filter], [data-tag], [data-direction], .pin, .item__goto') : null;
        if (!target) return;
        const act = target.dataset.act;
        if (act === 'pick') return this._setPickMode(!this.state.pickMode);
        if (act === 'copy-edit') return this._setCopyMode(!this.state.copyMode);
        if (act === 'pause-motion') return this._setMotionPaused(!this.state.motionPaused);
        if (act === 'tune') return this._setTuner(!this.state.tunerOpen);
        if (act === 'close-tuner') return this._setTuner(false);
        if (act === 'tune-pick') return this._setTunePickMode(!this.state.tunePickMode);
        if (act === 'tune-reset') return this._resetTuner();
        if (act === 'tune-copy') return this._copyTunerCss();
        if (act === 'tune-save') return this._saveTunerComment();
        if (act === 'collapse') return this._setCollapsed(true);
        if (act === 'expand') return this._setCollapsed(false);
        if (act === 'replay') return window.location.reload();
        if (act === 'vp-full') return this._notify('Full width');
        if (act === 'vp') return window.location.assign(`/__review/shell?path=${encodeURIComponent(currentRoute())}&w=${encodeURIComponent(target.dataset.w)}`);
        if (act === 'comment-group') return this._openGroupComposer();
        if (act === 'clear-select') return this._clearSelection();
        if (act === 'drawer') return this._setDrawer(!this.state.drawerOpen);
        if (act === 'close-drawer') return this._setDrawer(false);
        if (act === 'quick-keep') return this._submitQuickKeep();
        if (act === 'cancel-compose') return this._closeComposer();
        if (act === 'cancel-send') return this._setSendPopover(false);
        if (act === 'toast-jump') return this._jumpTo(target.dataset.id);
        if (act === 'copy') return this._copyOpen();
        if (act === 'send') return this._setSendPopover(!this.state.sendOpen);
        if (act === 'prev') return this._stepPage(-1);
        if (act === 'next') return this._stepPage(1);
        if (target.dataset.tag) return this._toggleDraftTag(target.dataset.tag);
        if (target.dataset.direction) {
          const dir = target.dataset.direction;
          this.state.direction = this.state.direction === dir ? null : dir;
          this._syncSendDirectionPills();
          return;
        }
        if (act === 'toggle-scope') {
          this.state.allPages = !this.state.allPages;
          target.setAttribute('aria-pressed', String(this.state.allPages));
          return this._renderDrawer();
        }
        if (target.dataset.filter) {
          this.state.filter = target.dataset.filter;
          for (const btn of shadow.querySelectorAll('[data-filter]')) {
            btn.setAttribute('aria-pressed', String(btn.dataset.filter === this.state.filter));
          }
          return this._renderDrawer();
        }
        if (target.classList.contains('pin')) {
          const id = target.dataset.id;
          this.state.activeId = this.state.activeId === id ? null : id;
          if (this.state.activeId && window.innerWidth < 768) this._setDrawer(false);
          return this._renderThread();
        }
        if (target.classList.contains('item__goto')) {
          return this._jumpTo(target.dataset.id);
        }
        if (act === 'resolve' || act === 'reopen') {
          return this._setStatus(target.dataset.id, act === 'resolve' ? 'resolved' : 'open');
        }
        if (act === 'delete') {
          return this._deleteComment(target.dataset.id);
        }
        if (act === 'close-thread') {
          this.state.activeId = null;
          return this._renderThread();
        }
      });

      this.els.navSelect.addEventListener('change', () => {
        const val = this.els.navSelect.value;
        if (val) window.location.assign(pageHref(val));
      });

      this.els.composer.addEventListener('submit', (event) => {
        event.preventDefault();
        this._submitDraft();
      });

      this.els.sendPopover.addEventListener('submit', (event) => {
        event.preventDefault();
        this._sendFeedback();
      });

      this.els.textarea.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
          event.preventDefault();
          this._submitDraft();
        }
      });

      this.els.textarea.addEventListener('input', () => {
        this._syncComposerQuickKeep();
      });

      const updateRegionDragBox = (drag) => {
        if (!drag || !drag.active) return;
        const sx = window.scrollX || 0;
        const sy = window.scrollY || 0;
        const left = Math.min(drag.startPageX, drag.curPageX) - sx;
        const top = Math.min(drag.startPageY, drag.curPageY) - sy;
        const width = Math.abs(drag.curPageX - drag.startPageX);
        const height = Math.abs(drag.curPageY - drag.startPageY);
        this.els.regionDragBox.hidden = false;
        this.els.regionDragBox.style.left = `${left}px`;
        this.els.regionDragBox.style.top = `${top}px`;
        this.els.regionDragBox.style.width = `${width}px`;
        this.els.regionDragBox.style.height = `${height}px`;
      };

      const cancelDrag = () => {
        if (!this._drag) return false;
        const prevUserSelect = this._drag.prevUserSelect;
        this._drag = null;
        this.els.regionDragBox.hidden = true;
        if (prevUserSelect !== undefined) document.documentElement.style.userSelect = prevUserSelect;
        return true;
      };

      const onPointerMove = (event) => {
        if (this.state.pickMode && this.state.selected.length > 0 && !this.els.selectBar.hidden) {
          const rect = this.els.selectBar.getBoundingClientRect();
          const dist = Math.hypot(
            Math.max(rect.left - event.clientX, 0, event.clientX - rect.right),
            Math.max(rect.top - event.clientY, 0, event.clientY - rect.bottom)
          );
          if (!this._selectYielding && dist <= 80) {
            this._selectYielding = true;
            this.els.selectBar.classList.add('is-yielding');
          } else if (this._selectYielding && dist >= 96) {
            this._selectYielding = false;
            this.els.selectBar.classList.remove('is-yielding');
          }
        } else if (this._selectYielding) {
          this._selectYielding = false;
          this.els.selectBar.classList.remove('is-yielding');
        }
        const activePickTool = this.state.pickMode || this.state.tunePickMode || this.state.copyMode;
        if (activePickTool && !this._activeCopyEdit && this.els.topVpBar && !this.els.topVpBar.hidden) {
          const vpRect = this.els.topVpBar.getBoundingClientRect();
          const vpDist = Math.hypot(
            Math.max(vpRect.left - event.clientX, 0, event.clientX - vpRect.right),
            Math.max(vpRect.top - event.clientY, 0, event.clientY - vpRect.bottom)
          );
          if (!this._topVpYielding && vpDist <= 72) {
            this._topVpYielding = true;
            this.els.topVpBar.classList.add('is-yielding');
          } else if (this._topVpYielding && vpDist >= 88) {
            this._topVpYielding = false;
            this.els.topVpBar.classList.remove('is-yielding');
          }
        } else if (this._topVpYielding) {
          this._topVpYielding = false;
          this.els.topVpBar?.classList.remove('is-yielding');
        }
        if (!activePickTool) return;
        if (this._activeCopyEdit) return;
        if (this.state.pickMode && this._drag) {
          const sx = window.scrollX || 0;
          const sy = window.scrollY || 0;
          const curPageX = event.clientX + sx;
          const curPageY = event.clientY + sy;
          this._drag.curPageX = curPageX;
          this._drag.curPageY = curPageY;
          const dx = curPageX - this._drag.startPageX;
          const dy = curPageY - this._drag.startPageY;
          if (!this._drag.active && Math.hypot(dx, dy) > 12) {
            this._drag.active = true;
            this.state.hoverEl = null;
            this.els.hoverBox.hidden = true;
            this.els.hoverTip.hidden = true;
          }
          if (this._drag.active) {
            updateRegionDragBox(this._drag);
            return;
          }
        }
        if (event.composedPath().includes(this)) {
          this.state.hoverEl = null;
          this.els.hoverBox.hidden = true;
          this.els.hoverTip.hidden = true;
          return;
        }
        const el = this.state.copyMode
          ? this._pickCopyTargetAt(event.clientX, event.clientY, null)
          : this._pickTargetAt(event.clientX, event.clientY, null);
        this.state.hoverEl = el;
        this._updateHover();
      };

      const onPointerDownCapture = (event) => {
        if (this.state.copyMode && this._activeCopyEdit) return;
        if (!this.state.pickMode && !this.state.tunePickMode && !this.state.copyMode) return;
        if (event.composedPath().includes(this)) return;
        event.preventDefault();
        try { window.getSelection()?.removeAllRanges?.(); } catch {}
        if (this.state.pickMode && event.type === 'pointerdown' && event.button === 0 && !event.shiftKey) {
          const sx = window.scrollX || 0;
          const sy = window.scrollY || 0;
          const prevUserSelect = document.documentElement.style.userSelect;
          document.documentElement.style.userSelect = 'none';
          this._drag = {
            pointerId: event.pointerId,
            startPageX: event.clientX + sx,
            startPageY: event.clientY + sy,
            curPageX: event.clientX + sx,
            curPageY: event.clientY + sy,
            prevUserSelect,
            active: false,
          };
        }
      };

      const onPointerUpCapture = (event) => {
        if (!this._drag) return;
        const drag = this._drag;
        this._drag = null;
        this.els.regionDragBox.hidden = true;
        if (drag.prevUserSelect !== undefined) document.documentElement.style.userSelect = drag.prevUserSelect;
        if (!this.state.pickMode || !drag.active) return;
        const sx = window.scrollX || 0;
        const sy = window.scrollY || 0;
        const endPageX = Number.isFinite(event.clientX) ? event.clientX + sx : drag.curPageX;
        const endPageY = Number.isFinite(event.clientY) ? event.clientY + sy : drag.curPageY;
        const left = Math.min(drag.startPageX, endPageX) - sx;
        const top = Math.min(drag.startPageY, endPageY) - sy;
        const width = Math.round(Math.abs(endPageX - drag.startPageX));
        const height = Math.round(Math.abs(endPageY - drag.startPageY));
        if (width >= 12 && height >= 12) {
          this._suppressNextClick = true;
          window.setTimeout(() => { this._suppressNextClick = false; }, 200);
          event.preventDefault();
          event.stopPropagation();
          this._openRegionComposer({ left, top, width, height }, endPageX - sx, endPageY - sy);
        }
      };

      const onPointerCancel = (event) => {
        if (!this._drag) return;
        if (event && typeof event.pointerId === 'number' && typeof this._drag.pointerId === 'number' && event.pointerId !== this._drag.pointerId) return;
        cancelDrag();
      };

      const onClickCapture = (event) => {
        if (this._suppressNextClick) {
          this._suppressNextClick = false;
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          return;
        }
        if (this.state.tunePickMode) {
          if (event.composedPath().includes(this)) return;
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          try { window.getSelection()?.removeAllRanges?.(); } catch {}
          const el = this._pickTargetAt(event.clientX, event.clientY, event.target);
          if (!el) return;
          const imgTarget = this._resolveImageTarget(el, event.clientX, event.clientY, { strictClick: true });
          const clickedThroughStretchedLink = Boolean(
            imgTarget && el.matches?.('a, .clickable-parent, .card-link') && (() => {
              const nr = el.getBoundingClientRect();
              return event.clientX < nr.left || event.clientX > nr.right || event.clientY < nr.top || event.clientY > nr.bottom;
            })(),
          );
          this.state.tuneTargetEl = clickedThroughStretchedLink ? imgTarget.imgEl : el;
          this._setTunePickMode(false);
          if (this._shellHosted) {
            this._postTunerData({ picked: true, hasFocalImage: Boolean(imgTarget) });
            if (imgTarget) this._activateFocalTarget(imgTarget, { notifyShell: true });
          } else {
            this._renderTuner();
          }
          return;
        }
        if (this.state.copyMode) {
          if (this._activeCopyEdit && event.composedPath().includes(this._activeCopyEdit.el)) return;
          if (event.composedPath().includes(this)) return;
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          const el = this._pickCopyTargetAt(event.clientX, event.clientY, event.target);
          if (el) this._startCopyEdit(el);
          return;
        }
        if (!this.state.pickMode) {
          if (this.state.activeId) {
            const path = event.composedPath();
            const insideThread = path.includes(this.els.thread);
            const onPin = path.some((node) => node instanceof Element && node.classList && node.classList.contains('pin'));
            if (!insideThread && !onPin && !path.includes(this.els.drawer) && !path.includes(this.els.tuner)) {
              this.state.activeId = null;
              this._renderThread();
            }
          }
          return;
        }
        if (event.composedPath().includes(this)) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        try { window.getSelection()?.removeAllRanges?.(); } catch {}
        const el = this._pickTargetAt(event.clientX, event.clientY, event.target);
        if (!el) return;
        if (event.shiftKey && !this._clientMode) {
          this._toggleSelection(el);
          return;
        }
        if (!this._clientMode && this.state.selected.length > 0) {
          if (!this.state.selected.includes(el)) this._toggleSelection(el);
          this._openGroupComposer(event.clientX, event.clientY);
          return;
        }
        this._openComposer(el, event.clientX, event.clientY);
      };

      const onKeyDown = (event) => {
        if (event.isComposing || event.keyCode === 229) return;
        const active = document.activeElement;
        const inShadowInput = this.shadowRoot && this.shadowRoot.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(this.shadowRoot.activeElement.tagName);
        const typing = inShadowInput || (active && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)));
      if (this._activeCopyEdit && event.key !== 'Escape') {
        return;
      }
      if (!this._clientMode && event.key === 'Alt' && !event.repeat && !typing && this.els.composer.hidden && this.els.sendPopover.hidden && !this.state.pickMode && !this.state.copyMode && !this.state.tunePickMode) {
          this._altHoldPick = true;
          this._setPickMode(true);
          return;
        }
        if (event.key === 'Escape') {
          event.stopPropagation();
          if (this._activeCopyEdit) {
            event.preventDefault();
            return this._cancelActiveCopyEdit(true);
          }
          if (this._drag) {
            event.preventDefault();
            return cancelDrag();
          }
          if (!this.els.sendPopover.hidden) {
            event.preventDefault();
            return this._setSendPopover(false);
          }
          if (!this.els.composer.hidden) {
            event.preventDefault();
            return this._closeComposer();
          }
          if (this.state.activeId) {
            event.preventDefault();
            this.state.activeId = null;
            return this._renderThread();
          }
          if (this.state.tunePickMode) {
            event.preventDefault();
            this._setTunePickMode(false);
          } else if (this._focalPickMode) {
            event.preventDefault();
            this._setFocalPickMode(false);
            if (this._shellHosted) {
              try { window.parent.postMessage({ type: 'baseline-review:focal-cancel', reason: 'escape-pick' }, window.location.origin); } catch {}
            }
          } else if (this._focalTarget) {
            event.preventDefault();
            this._clearFocalOverlay(false);
            if (this._shellHosted) {
              try { window.parent.postMessage({ type: 'baseline-review:focal-cancel', reason: 'escape-active' }, window.location.origin); } catch {}
            }
          } else if (this._remixMode) {
            event.preventDefault();
            this._setRemixMode(false);
          } else if (this.state.copyMode) {
            event.preventDefault();
            this._setCopyMode(false);
          } else if (this.state.tunerOpen) {
            event.preventDefault();
            return this._setTuner(false);
          } else if (this.state.drawerOpen) {
            event.preventDefault();
            return this._setDrawer(false);
          } else if (this.state.selected.length) {
            event.preventDefault();
            return this._clearSelection();
          } else if (this.state.pickMode) {
            event.preventDefault();
            this._setPickMode(false);
          }
          if (this._shellHosted) {
            try { window.parent.postMessage({ type: 'baseline-review:shortcut', key: 'Escape' }, window.location.origin); } catch {}
          }
          return;
        }
        if (this._shellHosted && !this._clientMode && !typing && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault();
          try { window.parent.postMessage({ type: 'baseline-review:shortcut', key: 'palette' }, window.location.origin); } catch {}
          return;
        }
        if (!typing && !this.els.composer.hidden && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) {
          event.preventDefault();
          this.els.textarea.focus();
          this.els.textarea.value += event.key;
          this._syncComposerQuickKeep();
          return;
        }
        if (!this._clientMode && !typing && event.key === 'Enter' && this.state.pickMode && this.state.selected.length && this.els.composer.hidden) {
          event.preventDefault();
          return this._openGroupComposer();
        }
        if (!typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
          const lower = event.key.toLowerCase();
          if (this._clientMode) {
            if (lower === 'c' || lower === 'e') {
              event.preventDefault();
              if (this._shellHosted) {
                try { window.parent.postMessage({ type: 'baseline-review:shortcut', key: lower }, window.location.origin); } catch {}
              } else if (lower === 'c') {
                this._setPickMode(!this.state.pickMode);
              } else {
                this._setCopyMode(!this.state.copyMode);
              }
            }
            return;
          }
          if (this._shellHosted && (['c', 'r', 'e', 'g', 'p', 't', '1', '2', '3', '4', '5', '[', ']'].includes(lower) || event.key === '?')) {
            event.preventDefault();
            try { window.parent.postMessage({ type: 'baseline-review:shortcut', key: event.key === '?' ? '?' : lower }, window.location.origin); } catch {}
            return;
          }
          if (lower === 'c') {
            event.preventDefault();
            this._setPickMode(!this.state.pickMode);
          } else if (lower === 't') {
            event.preventDefault();
            this._setTuner(!this.state.tunerOpen);
          } else if (lower === 'e') {
            event.preventDefault();
            this._setCopyMode(!this.state.copyMode);
          } else if (lower === 'p') {
            event.preventDefault();
            this._setMotionPaused(!this.state.motionPaused);
          }
        }
      };

      const onKeyUp = (event) => {
        if (event.key === 'Alt' && this._altHoldPick) {
          this._altHoldPick = false;
          if (this.state.pickMode) this._setPickMode(false);
        }
      };

      const onWinBlur = () => {
        if (this._altHoldPick) {
          this._altHoldPick = false;
          if (this.state.pickMode) this._setPickMode(false);
        }
      };

      let lastMotionMetrics = '';
      let motionInfoTimer = 0;
      const scheduleMotionInfo = (force = false) => {
        if (!this._shellHosted) return;
        const rootEl = document.documentElement;
        const sig = `${window.innerWidth}x${window.innerHeight}:${rootEl?.scrollHeight || 0}`;
        if (!force && sig === lastMotionMetrics) return;
        lastMotionMetrics = sig;
        if (motionInfoTimer) window.clearTimeout(motionInfoTimer);
        motionInfoTimer = window.setTimeout(() => {
          motionInfoTimer = 0;
          this._postMotionInfo();
        }, 80);
      };
      const onScrollOrResize = () => {
        if (this._drag?.active) updateRegionDragBox(this._drag);
        this._scheduleLayout();
      };
      const onResizeMetrics = () => {
        onScrollOrResize();
        scheduleMotionInfo(false);
      };
      const onMotionReady = () => {
        onScrollOrResize();
        if (Math.abs((this.state?.motionSpeed ?? 1) - 1) > 0.005) {
          this._setMotionSpeed(this.state.motionSpeed);
        }
        scheduleMotionInfo(true);
      };
      const onRouteChange = () => {
        this.state.activeId = null;
        this._cancelActiveCopyEdit(true);
        this._setCopyMode(false);
        this._setSendPopover(false);
        this._closeComposer();
        this._renderAll();
        scheduleMotionInfo(true);
      };

      window.addEventListener('pointermove', onPointerMove, true);
      window.addEventListener('pointerdown', onPointerDownCapture, true);
      window.addEventListener('mousedown', onPointerDownCapture, true);
      window.addEventListener('pointerup', onPointerUpCapture, true);
      window.addEventListener('pointercancel', onPointerCancel, true);
      window.addEventListener('lostpointercapture', onPointerCancel, true);
      window.addEventListener('click', onClickCapture, true);
      window.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('keyup', onKeyUp, true);
      window.addEventListener('blur', onWinBlur);
      window.addEventListener('scroll', onScrollOrResize, { capture: true, passive: true });
      window.addEventListener('resize', onResizeMetrics, { passive: true });
      window.addEventListener('baseline:lenis', onScrollOrResize);
      window.addEventListener('baseline:motion-ready', onMotionReady);
      window.addEventListener('popstate', onRouteChange);
      document.addEventListener('astro:page-load', onRouteChange);

      let ro = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(onResizeMetrics);
        ro.observe(document.documentElement);
      }

      this._cleanupGlobal = () => {
        if (motionInfoTimer) { window.clearTimeout(motionInfoTimer); motionInfoTimer = 0; }
        window.removeEventListener('pointermove', onPointerMove, true);
        window.removeEventListener('pointerdown', onPointerDownCapture, true);
        window.removeEventListener('mousedown', onPointerDownCapture, true);
        window.removeEventListener('pointerup', onPointerUpCapture, true);
        window.removeEventListener('pointercancel', onPointerCancel, true);
        window.removeEventListener('lostpointercapture', onPointerCancel, true);
        window.removeEventListener('click', onClickCapture, true);
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('keyup', onKeyUp, true);
        window.removeEventListener('blur', onWinBlur);
        window.removeEventListener('scroll', onScrollOrResize, true);
        window.removeEventListener('resize', onResizeMetrics);
        window.removeEventListener('baseline:lenis', onScrollOrResize);
        window.removeEventListener('baseline:motion-ready', onMotionReady);
        window.removeEventListener('popstate', onRouteChange);
        document.removeEventListener('astro:page-load', onRouteChange);
        if (ro) ro.disconnect();
      };
    }

    _setPickMode(on) {
      this.state.pickMode = Boolean(on);
      if (this.state.pickMode && this.state.tunePickMode) this._setTunePickMode(false);
      if (this.state.pickMode && this.state.copyMode) this._setCopyMode(false);
      if (this.state.pickMode && this._remixMode) this._setRemixMode(false);
      if (this.state.pickMode && this._focalPickMode) this._setFocalPickMode(false);
      if (this.state.pickMode && this.state.sendOpen) this._setSendPopover(false);
      if (this.state.pickMode && this.state.collapsed) this._setCollapsed(false);
      this.els.pickBtn.setAttribute('aria-pressed', String(this.state.pickMode));
      this.els.pickHint.hidden = this._shellHosted || !(this.state.pickMode || this.state.tunePickMode || this.state.copyMode);
      if (this.state.pickMode && this.els.pickHintText) {
        this.els.pickHintText.textContent = 'Click element · Drag region · Shift+click multi · Esc exits';
      }
      this._setPickStylesheet(this.state.pickMode || this.state.tunePickMode);
      if (!this.state.pickMode) {
        this._drag = null;
        this.els.regionDragBox.hidden = true;
        if (!this.state.copyMode && !this.state.tunePickMode) {
          this.state.hoverEl = null;
          this.els.hoverBox.hidden = true;
          this.els.hoverTip.hidden = true;
        }
        this._clearSelection();
      } else {
        this.state.activeId = null;
        this._renderThread();
      }
      this._syncSendStyle();
    }

    _pickCopyTargetAt(x, y, fallback) {
      const CONTAINER_TAGS = new Set(['SECTION', 'MAIN', 'ARTICLE', 'HEADER', 'FOOTER', 'NAV', 'ASIDE', 'BODY', 'HTML', 'FORM', 'UL', 'OL', 'TABLE', 'TBODY', 'THEAD', 'TR']);
      const BLOCK_CHILD_SEL = 'section,main,article,header,footer,nav,aside,div,ul,ol,li,table,form,blockquote,h1,h2,h3,h4,h5,h6,p';
      const isEditableCandidate = (node) => {
        if (!node || node.nodeType !== 1 || node.closest?.('baseline-review-overlay')) return false;
        if (isPinSpacer(node) || SKIP_COPY_TAGS.has(node.tagName) || CONTAINER_TAGS.has(node.tagName)) return false;
        if (isSplitTextHost(node)) return Boolean(textFor(node) || rawCopyText(node));
        if (node.querySelector?.(BLOCK_CHILD_SEL)) return false;
        return Boolean(rawCopyText(node));
      };
      let el = null;
      try {
        const stack = typeof document.elementsFromPoint === 'function' ? document.elementsFromPoint(x, y) : [];
        for (let i = 0; i < stack.length; i++) {
          const raw = stack[i];
          if (!raw || raw.nodeType !== 1 || raw.closest?.('baseline-review-overlay')) continue;
          if (isPinSpacer(raw) || this._isTransparentZPlaneShell(raw, stack, i)) continue;
          const node = resolveSemanticTarget(raw) || raw;
          if (isEditableCandidate(node)) { el = node; break; }
          if (node !== raw && isEditableCandidate(raw)) { el = raw; break; }
        }
      } catch {}
      if (!el) {
        const cand = this._pickTargetAt(x, y, fallback);
        if (cand && isEditableCandidate(cand)) el = cand;
      }
      return el;
    }

    _setCopyMode(on) {
      const wantOn = Boolean(on);
      if (wantOn && this._stressPreset && this._stressPreset !== 'real') {
        this.state.copyMode = false;
        if (this.els.copyEditBtn) this.els.copyEditBtn.setAttribute('aria-pressed', 'false');
        this._notify('Switch Stress back to Real before editing copy');
        this._postShellState();
        return;
      }
      this.state.copyMode = wantOn;
      if (this.state.copyMode && this.state.pickMode) this._setPickMode(false);
      if (this.state.copyMode && this.state.tunePickMode) this._setTunePickMode(false);
      if (this.state.copyMode && this._remixMode) this._setRemixMode(false);
      if (this.state.copyMode && this._focalPickMode) this._setFocalPickMode(false);
      if (this.state.copyMode && this.state.sendOpen) this._setSendPopover(false);
      if (this.state.copyMode && this.state.collapsed) this._setCollapsed(false);
      if (!this.state.copyMode) this._cancelActiveCopyEdit(true);
      if (this.els.copyEditBtn) this.els.copyEditBtn.setAttribute('aria-pressed', String(this.state.copyMode));
      this.els.pickHint.hidden = this._shellHosted || !(this.state.pickMode || this.state.tunePickMode || this.state.copyMode);
      if (this.state.copyMode && this.els.pickHintText) {
        this.els.pickHintText.textContent = 'Click text to edit inline · Enter saves diff · Esc cancels';
      }
      if (!this.state.copyMode && !this.state.pickMode && !this.state.tunePickMode) {
        this.state.hoverEl = null;
        this.els.hoverBox.hidden = true;
        this.els.hoverTip.hidden = true;
      }
      if (this.state.copyMode) {
        this.state.activeId = null;
        this._renderThread();
      }
      this._syncSendStyle();
    }

    _startCopyEdit(rawEl) {
      if (this._stressPreset && this._stressPreset !== 'real') {
        this._notify('Switch Stress back to Real before editing copy');
        return;
      }
      const resolved = resolveSemanticTarget(rawEl);
      const isSafeResolved = resolved
        && !/^(SECTION|MAIN|ARTICLE|HEADER|FOOTER|NAV|ASIDE|BODY|HTML|FORM|UL|OL|TABLE)$/.test(resolved.tagName)
        && (isSplitTextHost(resolved) || !resolved.querySelector?.('section,main,article,header,footer,nav,aside,div,ul,ol,li,table,form,blockquote,h1,h2,h3,h4,h5,h6,p'));
      const el = isSafeResolved ? resolved : rawEl;
      if (!el || /^(SECTION|MAIN|ARTICLE|HEADER|FOOTER|NAV|ASIDE|BODY|HTML|FORM|UL|OL|TABLE)$/.test(el.tagName)) return;
      this._cancelActiveCopyEdit(true);
      const isSplit = isSplitTextHost(el);
      const before = (isSplit ? (el.getAttribute('aria-label')?.trim() || rawCopyText(el)) : rawCopyText(el)).replace(/\s+/g, ' ').trim();
      if (!before) return;
      const origInnerHtml = isSplit ? el.innerHTML : null;
      const selector = selectorFor(el);
      const label = labelFor(el);
      const rect = el.getBoundingClientRect();
      const hadAttr = el.hasAttribute('contenteditable');
      const prevAttr = hadAttr ? el.getAttribute('contenteditable') : null;
      const prevOutline = el.style.outline;
      const prevOffset = el.style.outlineOffset;

      this.state.hoverEl = null;
      this.els.hoverBox.hidden = true;
      this.els.hoverTip.hidden = true;

      if (isSplit) el.textContent = before;
      try { el.contentEditable = 'plaintext-only'; } catch { el.contentEditable = 'true'; }
      if (!el.isContentEditable) el.contentEditable = 'true';
      el.style.outline = '2px dashed #f59e0b';
      el.style.outlineOffset = '2px';

      let finished = false;
      const notifyShellEditing = (active) => {
        if (!this._shellHosted) return;
        try { window.parent.postMessage({ type: 'baseline-review:copy-editing', active: Boolean(active) }, window.location.origin); } catch {}
      };
      notifyShellEditing(true);
      const cleanup = () => {
        el.removeEventListener('keydown', onKeyDown, true);
        el.removeEventListener('blur', onBlur);
        if (hadAttr && prevAttr !== null) el.setAttribute('contenteditable', prevAttr);
        else el.removeAttribute('contenteditable');
        el.style.outline = prevOutline;
        el.style.outlineOffset = prevOffset;
        this._activeCopyEdit = null;
        notifyShellEditing(false);
      };

      const finish = async (cancelled) => {
        if (finished) return;
        finished = true;
        const after = rawCopyText(el);
        cleanup();
        if (cancelled || !after || after === before) {
          if (origInnerHtml !== null) el.innerHTML = origInnerHtml;
          else if (after !== before) el.textContent = before;
          return;
        }
        if (isSplit && el.hasAttribute('aria-label')) {
          el.setAttribute('aria-label', after);
        }
        // Suppress synthetic CLS caused by the owner's inline copy edit itself.
        try { this._clsObserver?.takeRecords?.(); } catch {}
        this._clsValue = 0;
        this._clsIgnoreUntil = (typeof performance !== 'undefined' ? performance.now() : 0) + 600;
        this._lastDiagnosticsKey = '';
        if (this._shellHosted) {
          try { window.parent.postMessage({ type: 'baseline-review:copy-applied', selector, before, after }, window.location.origin); } catch {}
        }
        const src = sourceFor(el);
        const rt = this._runtimeContextFor(el);
        let clientName = this._clientAuthorName;
        if (this._clientMode && !clientName) {
          try { clientName = String(window.localStorage.getItem('br_client_author_name') || '').trim().slice(0, 60); } catch {}
        }
        const payload = {
          kind: 'copy',
          ...(this._clientMode ? { author: 'client', ...(clientName ? { authorName: clientName } : {}) } : {}),
          page: currentRoute(),
          selector,
          label,
          elementText: before.slice(0, 140),
          viewport: { width: window.innerWidth, height: window.innerHeight },
          pane: this._paneName || 'single',
          scrollY: Math.round(window.scrollY),
          ...sectionContextFor(el),
          box: { x: Math.round(rect.left), y: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) },
          ...(src ? { source: src } : {}),
          ...(rt && !this._clientMode ? { runtime: rt } : {}),
          copyChanges: [{ selector, label, before, after }],
          text: '',
        };
        const res = await fetch('/__review/comments', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          el.textContent = before;
          return this._notify(this._clientMode && this._clientLang === 'fr' ? 'Échec de l\'enregistrement' : 'Save failed');
        }
        const data = await res.json();
        if (data.store) this._applyStore(data.store);
        else await this._refresh(true);
        this._notify(this._clientMode ? (this._clientLang === 'fr' ? 'Suggestion enregistrée' : 'Saved copy suggestion') : 'Saved copy edit');
      };

      const onKeyDown = (event) => {
        const composing = event.isComposing || event.keyCode === 229;
        if (event.key === 'Escape' && !composing) {
          event.preventDefault();
          event.stopPropagation();
          finish(true);
        } else if (event.key === 'Enter' && !event.shiftKey && !composing) {
          event.preventDefault();
          event.stopPropagation();
          finish(false);
        } else {
          // Keep typing, Ctrl/Cmd+A, and Backspace inside the active editable heading.
          event.stopPropagation();
        }
      };
      const onBlur = () => finish(false);

      el.addEventListener('keydown', onKeyDown, true);
      el.addEventListener('blur', onBlur);
      this._activeCopyEdit = { el, finish };
      try { window.focus(); } catch {}
      el.focus({ preventScroll: true });
      try {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        const sel = window.getSelection();
        sel?.removeAllRanges?.();
        sel?.addRange?.(range);
      } catch {}
    }

    _cancelActiveCopyEdit(cancelled) {
      if (this._activeCopyEdit) {
        this._activeCopyEdit.finish(cancelled);
      }
    }

    _gsapTimelines() {
      const timelines = [];
      const add = (tl) => { if (tl && !timelines.includes(tl)) timelines.push(tl); };
      try { add(window.__baselineMotion?.gsap?.globalTimeline); } catch {}
      try { add(window.gsap?.globalTimeline); } catch {}
      return timelines;
    }

    setMotionSpeed(speed) {
      this._setMotionSpeed(speed);
    }

    _setMotionSpeed(speed) {
      const next = Number(speed);
      if (!Number.isFinite(next) || next < 0.1 || next > 16) return;
      this.state.motionSpeed = next;
      if (next !== 1) {
        try { document.documentElement.dataset.baselineMotionSpeed = String(next); } catch {}
      } else {
        try { delete document.documentElement.dataset.baselineMotionSpeed; } catch {}
      }
      for (const tl of this._gsapTimelines()) {
        try {
          if (typeof tl.timeScale === 'function') tl.timeScale(next);
        } catch {}
      }
      const applyAnimRate = () => {
        try {
          for (const anim of document.getAnimations?.() || []) {
            const target = anim.effect?.target;
            if (target instanceof Element && (target === this || this.contains(target))) continue;
            try { anim.playbackRate = next; } catch {}
          }
        } catch {}
      };
      applyAnimRate();
      // Catch newly-started CSS transitions and @keyframes animations cleanly via WAAPI playbackRate
      // without mutating :root --duration-* custom properties (which would double-slow var(--duration-*)
      // transitions to speed^2 and corrupt Tune slider readings).
      const existingSlowStyle = document.querySelector('style[data-baseline-review-slowmo]');
      if (existingSlowStyle) existingSlowStyle.remove();
      if (Math.abs(next - 1) > 0.005) {
        if (!this._onSlowMoAnimStart) {
          this._onSlowMoAnimStart = (ev) => {
            const t = ev.target;
            if (t instanceof Element && (t === this || this.contains(t))) return;
            const rate = this.state.motionSpeed;
            if (!Number.isFinite(rate) || Math.abs(rate - 1) <= 0.005) return;
            try {
              for (const anim of t?.getAnimations?.() || []) {
                try { anim.playbackRate = rate; } catch {}
              }
            } catch {}
          };
          document.addEventListener('transitionrun', this._onSlowMoAnimStart, true);
          document.addEventListener('animationstart', this._onSlowMoAnimStart, true);
        }
      } else {
        if (this._onSlowMoAnimStart) {
          document.removeEventListener('transitionrun', this._onSlowMoAnimStart, true);
          document.removeEventListener('animationstart', this._onSlowMoAnimStart, true);
          this._onSlowMoAnimStart = null;
        }
      }
      try {
        window.dispatchEvent(new CustomEvent('baseline:motion-speed', { detail: { speed: next } }));
      } catch {}
      this._postShellState();
    }

    _setMotionPaused(paused) {
      const next = Boolean(paused);
      if (next === this.state.motionPaused && (next ? Boolean(this._pauseStyleEl) : !this._pauseStyleEl)) return;
      this.state.motionPaused = next;
      if (next) {
        const savedScrollY = Math.round(window.scrollY);
        this._pausedScrollY = savedScrollY;
        try { document.documentElement.dataset.baselineMotionPaused = 'true'; } catch {}
        this._pausedAnims = [];
        try {
          for (const anim of document.getAnimations?.() || []) {
            const target = anim.effect?.target;
            if (target instanceof Element && (target === this || this.contains(target))) continue;
            if (anim.playState === 'running') {
              try { anim.pause(); this._pausedAnims.push(anim); } catch {}
            }
          }
        } catch {}
        this._pausedVideos = [];
        for (const video of document.querySelectorAll('video')) {
          const ambientRoot = video.closest?.('[data-ambient-video]');
          if (ambientRoot?.dataset?.userPaused === 'true') continue;
          if (!video.paused && !video.ended) {
            try { video.pause(); this._pausedVideos.push(video); } catch {}
          }
        }
        this._pausedGsapTimelines = [];
        for (const tl of this._gsapTimelines()) {
          try {
            if (typeof tl.paused === 'function') {
              if (!tl.paused()) {
                tl.paused(true);
                this._pausedGsapTimelines.push(tl);
              }
            } else if (typeof tl.pause === 'function') {
              tl.pause();
              this._pausedGsapTimelines.push(tl);
            }
          } catch {}
        }
        this._pausedLenis = false;
        try {
          const lenis = window.smoothScroll;
          if (lenis && typeof lenis.stop === 'function' && !lenis.isStopped) {
            if (typeof lenis.scrollTo === 'function') {
              try { lenis.scrollTo(savedScrollY, { immediate: true, force: true }); } catch {}
            }
            lenis.stop();
            this._pausedLenis = true;
          }
        } catch {}
        try {
          window.dispatchEvent(new CustomEvent('baseline:motion-pause', { detail: { paused: true } }));
        } catch {}
        if (!this._pauseStyleEl && document.head) {
          const style = document.createElement('style');
          style.setAttribute('data-baseline-review-pause', '');
          style.textContent = '*:not(baseline-review-overlay):not(baseline-review-overlay *), *:not(baseline-review-overlay):not(baseline-review-overlay *)::before, *:not(baseline-review-overlay):not(baseline-review-overlay *)::after { animation-play-state: paused !important; transition: none !important; }';
          document.head.appendChild(style);
          this._pauseStyleEl = style;
        }
        if (Math.abs(window.scrollY - savedScrollY) > 1) {
          try { window.scrollTo({ top: savedScrollY, behavior: 'instant' }); } catch { window.scrollTo(0, savedScrollY); }
        }
      } else {
        const resumeScrollY = Math.round(window.scrollY);
        try { delete document.documentElement.dataset.baselineMotionPaused; } catch {}
        for (const anim of this._pausedAnims) {
          try { anim.play(); } catch {}
        }
        this._pausedAnims = [];
        for (const video of this._pausedVideos) {
          if (!video.isConnected) continue;
          const ambientRoot = video.closest?.('[data-ambient-video]');
          if (ambientRoot?.dataset?.userPaused === 'true') continue;
          try { video.play()?.catch?.(() => {}); } catch {}
        }
        this._pausedVideos = [];
        for (const tl of this._pausedGsapTimelines || []) {
          try {
            if (typeof tl.paused === 'function') tl.paused(false);
            else if (typeof tl.resume === 'function') tl.resume();
            else if (typeof tl.play === 'function') tl.play();
          } catch {}
        }
        this._pausedGsapTimelines = [];
        if (this._pausedLenis) {
          try {
            const lenis = window.smoothScroll;
            if (lenis && typeof lenis.scrollTo === 'function') {
              try { lenis.scrollTo(resumeScrollY, { immediate: true, force: true }); } catch {}
            }
            window.smoothScroll?.start?.();
          } catch {}
          this._pausedLenis = false;
        }
        if (this._pauseStyleEl) {
          this._pauseStyleEl.remove();
          this._pauseStyleEl = null;
        }
        try {
          window.dispatchEvent(new CustomEvent('baseline:motion-pause', { detail: { paused: false } }));
        } catch {}
        try { window.__baselineMotion?.ScrollTrigger?.update?.(); } catch {}
        try { window.ScrollTrigger?.update?.(); } catch {}
        if (Math.abs(window.scrollY - resumeScrollY) > 1) {
          try { window.scrollTo({ top: resumeScrollY, behavior: 'instant' }); } catch { window.scrollTo(0, resumeScrollY); }
        }
      }
      if (this.els.pauseMotionBtn) {
        this.els.pauseMotionBtn.setAttribute('aria-pressed', String(next));
        const lbl = this.els.pauseMotionBtn.querySelector('span');
        if (lbl) lbl.textContent = next ? 'Paused' : 'Pause';
      }
      this._postShellState();
    }

    _syncSendStyle() {
      const openCount = this.state.comments.filter((c) => isActiveStatus(c.status)).length;
      const unsentCount = this.state.comments.filter(
        (c) => c.status === 'open' && !c.sentAt && (!this.state.lastSentAt || String(c.updatedAt || c.createdAt || '') > this.state.lastSentAt),
      ).length;
      const hasVerdict = Boolean(this.state.direction || (this.state.mark !== null && this.state.mark !== undefined));
      if (this.els.unsentCountBadge) {
        this.els.unsentCountBadge.textContent = `${unsentCount} unsent`;
        this.els.unsentCountBadge.hidden = unsentCount === 0;
      }
      this.els.sendBtn.dataset.hasUnsent = String(unsentCount > 0);
      this.els.sendBtn.classList.toggle('btn--primary', (unsentCount > 0 || openCount > 0 || hasVerdict) && !this.state.pickMode && !this.state.copyMode);
    }

    _toggleSelection(el) {
      const idx = this.state.selected.indexOf(el);
      if (idx !== -1) this.state.selected.splice(idx, 1);
      else if (this.state.selected.length < 20) this.state.selected.push(el);
      this._renderSelection();
    }

    _clearSelection() {
      this.state.selected = [];
      this._renderSelection();
    }

    _renderSelection() {
      this.state.selected = this.state.selected.filter((el) => el && el.isConnected);
      const count = this.state.selected.length;
      this.els.selectBar.hidden = count === 0;
      this.els.selectCount.textContent = `${count} selected`;
      this.els.toolbar.dataset.hasSelection = String(count > 0);
      this._syncToolbarHeight();
      this._layoutSelections();
    }

    _layoutSelections() {
      this.els.selectBoxes.innerHTML = '';
      for (const el of this.state.selected) {
        if (!el || !el.isConnected) continue;
        const r = el.getBoundingClientRect();
        const box = document.createElement('div');
        box.className = 'select-box';
        box.style.left = `${r.left}px`;
        box.style.top = `${r.top}px`;
        box.style.width = `${r.width}px`;
        box.style.height = `${r.height}px`;
        this.els.selectBoxes.appendChild(box);
      }
    }

    _layoutTargetBoxes() {
      this.els.targetBoxes.innerHTML = '';
      const appendRegionBox = (region) => {
        if (!region) return;
        const left = region.x - window.scrollX;
        const top = region.y - window.scrollY;
        const right = left + region.width;
        const bottom = top + region.height;
        if (bottom < 0 || top > window.innerHeight || right < 0 || left > window.innerWidth) return;
        const box = document.createElement('div');
        box.className = 'region-box';
        box.style.left = `${left}px`;
        box.style.top = `${top}px`;
        box.style.width = `${region.width}px`;
        box.style.height = `${region.height}px`;
        this.els.targetBoxes.appendChild(box);
      };

      if (!this.els.composer.hidden && this.state.draft?.kind === 'region' && this.state.draft.region) {
        appendRegionBox(this.state.draft.region);
        return;
      }

      let targets = [];
      if (!this.els.composer.hidden && this.state.draftEls.length) {
        targets = this.state.draftEls.filter((el) => el && el.isConnected);
      } else if (this.state.activeId) {
        const comment = this.state.comments.find((c) => c.id === this.state.activeId);
        if (comment && normalizeRoute(comment.page) === currentRoute()) {
          if (comment.region && (comment.kind === 'region' || comment.selector === 'region')) {
            appendRegionBox(comment.region);
            return;
          }
          const selectors = [comment.selector, ...((Array.isArray(comment.group) ? comment.group : []).map((g) => g.selector))];
          const seen = new Set();
          for (const sel of selectors) {
            if (!sel || seen.has(sel)) continue;
            seen.add(sel);
            try {
              const found = document.querySelector(sel);
              if (found && !targets.includes(found)) targets.push(found);
            } catch {}
          }
        }
      }
      for (const el of targets) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) continue;
        const box = document.createElement('div');
        box.className = 'target-box';
        box.style.left = `${r.left}px`;
        box.style.top = `${r.top}px`;
        box.style.width = `${r.width}px`;
        box.style.height = `${r.height}px`;
        this.els.targetBoxes.appendChild(box);
      }
    }

    _nearbyForRegion(left, top, width, height) {
      const right = left + width;
      const bottom = top + height;
      const cx = left + width / 2;
      const cy = top + height / 2;
      const maxX = Math.max(0, window.innerWidth - 1);
      const maxY = Math.max(0, window.innerHeight - 1);
      const rawPoints = [
        [left + 2, top + 2],
        [right - 2, top + 2],
        [left + 2, bottom - 2],
        [right - 2, bottom - 2],
        [cx, top + 2],
        [cx, bottom - 2],
        [left + 2, cy],
        [right - 2, cy],
        [cx, cy],
      ];
      const smaller = [];
      const wrappers = [];
      const seenEls = new Set();
      const vpArea = Math.max(1, window.innerWidth * window.innerHeight);

      for (const [rx, ry] of rawPoints) {
        const px = Math.min(Math.max(0, rx), maxX);
        const py = Math.min(Math.max(0, ry), maxY);
        let stack = [];
        try { stack = document.elementsFromPoint(px, py) || []; } catch { stack = []; }
        for (const el of stack) {
          if (!el || el.nodeType !== 1 || seenEls.has(el)) continue;
          seenEls.add(el);
          if (el === this || this.contains(el)) continue;
          if (el === document.documentElement || el === document.body) continue;
          const r = el.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) continue;
          if (r.right < left || r.left > right || r.bottom < top || r.top > bottom) continue;
          const isWrapper = (r.width * r.height) > vpArea * 0.9 || (r.width >= window.innerWidth * 0.9 && r.height >= window.innerHeight * 0.9);
          if (isWrapper) wrappers.push(el);
          else smaller.push(el);
        }
      }

      const candidates = smaller.length ? smaller : wrappers;
      const out = [];
      const seenSelectors = new Set();
      for (const el of candidates) {
        const selector = selectorFor(el);
        if (!selector || seenSelectors.has(selector)) continue;
        seenSelectors.add(selector);
        out.push({ selector, label: labelFor(el), elementText: textFor(el) });
        if (out.length >= 4) break;
      }
      return out;
    }

    _openRegionComposer(rect, clientX, clientY) {
      const docBox = {
        x: Math.round(rect.left + window.scrollX),
        y: Math.round(rect.top + window.scrollY),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
      const nearby = this._nearbyForRegion(rect.left, rect.top, rect.width, rect.height);
      this.state.activeId = null;
      this._renderThread();
      if (window.innerWidth < 768) this._setDrawer(false);
      const centerEl = typeof document.elementFromPoint === 'function'
        ? document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
        : null;
      this.state.draft = {
        kind: 'region',
        page: currentRoute(),
        selector: 'region',
        label: 'region',
        elementText: nearby.map((n) => n.label || n.selector).filter(Boolean).join(', ').slice(0, 140),
        viewport: { width: window.innerWidth, height: window.innerHeight },
        pane: this._paneName || 'single',
        scrollY: Math.round(window.scrollY),
        ...(centerEl && !centerEl.closest?.('baseline-review-overlay') ? sectionContextFor(centerEl) : {}),
        box: docBox,
        region: docBox,
        ...(nearby.length ? { nearby } : {}),
        ...(this._stressPreset && this._stressPreset !== 'real' ? { stressPreset: this._stressPreset } : {}),
      };
      this.state.draftEls = [];
      this._resetDraftTags();
      this._setSendPopover(false);
      if (this._shellHosted) {
        this._setPickMode(false);
        this._layoutTargetBoxes();
        try { window.parent.postMessage({ type: 'baseline-review:comment-draft', draft: this.state.draft, title: `region (${docBox.width}×${docBox.height})` }, window.location.origin); } catch {}
        return;
      }
      this.els.composerTarget.textContent = `region (${docBox.width}×${docBox.height})`;
      this.els.textarea.value = '';
      this._syncComposerQuickKeep();
      this._positionPopover(this.els.composer, (clientX ?? rect.left) + 8, (clientY ?? rect.top) + 8);
      this._setPickMode(false);
      this._layoutTargetBoxes();
      window.setTimeout(() => this.els.textarea.focus(), 0);
    }

    _positionPopover(popoverEl, anchorX, anchorY) {
      popoverEl.style.left = '0px';
      popoverEl.style.top = '0px';
      popoverEl.hidden = false;
      const rect = popoverEl.getBoundingClientRect();
      const pos = clampBox(anchorX, anchorY, rect.width || 332, rect.height || 180, this._toolbarClearance());
      popoverEl.style.left = `${pos.left}px`;
      popoverEl.style.top = `${pos.top}px`;
    }

    _openGroupComposer(clientX, clientY) {
      const els = this.state.selected.filter((el) => el && el.isConnected);
      if (!els.length) return;
      if (els.length === 1) {
        const r = els[0].getBoundingClientRect();
        return this._openComposer(els[0], clientX ?? r.left, clientY ?? r.bottom);
      }
      const group = els.map((el, idx) => {
        const r = el.getBoundingClientRect();
        const itemStyles = idx === 0 ? stylesFor(el) : undefined;
        return {
          selector: selectorFor(el),
          label: labelFor(el),
          elementText: textFor(el),
          box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
          ...(itemStyles ? { styles: itemStyles } : {}),
        };
      });
      const minX = Math.min(...group.map((g) => g.box.x));
      const minY = Math.min(...group.map((g) => g.box.y));
      const maxR = Math.max(...group.map((g) => g.box.x + g.box.width));
      const maxB = Math.max(...group.map((g) => g.box.y + g.box.height));
      const unionBox = { x: minX, y: minY, width: maxR - minX, height: maxB - minY };
      this.state.activeId = null;
      this._renderThread();
      if (window.innerWidth < 768) this._setDrawer(false);
      const src = sourceFor(els[0]);
      const rt = this._runtimeContextFor(els[0]);
      this.state.draft = {
        kind: 'group',
        page: currentRoute(),
        selector: group[0].selector,
        tag: 'group',
        label: `${group.length} elements`,
        elementText: group.map((g) => g.label).join(', ').slice(0, 140),
        viewport: { width: window.innerWidth, height: window.innerHeight },
        pane: this._paneName || 'single',
        scrollY: Math.round(window.scrollY),
        ...sectionContextFor(els[0]),
        box: unionBox,
        ...(group[0].styles ? { styles: group[0].styles } : {}),
        ...(src ? { source: src } : {}),
        ...(rt ? { runtime: rt } : {}),
        ...(this._stressPreset && this._stressPreset !== 'real' ? { stressPreset: this._stressPreset } : {}),
        group,
      };
      this.state.draftEls = els;
      this._resetDraftTags();
      this._setSendPopover(false);
      if (this._shellHosted) {
        this._setPickMode(false);
        this._layoutTargetBoxes();
        try { window.parent.postMessage({ type: 'baseline-review:comment-draft', draft: this.state.draft, title: `${group[0].selector} (+${group.length - 1} more)` }, window.location.origin); } catch {}
        return;
      }
      this.els.composerTarget.textContent = `${group[0].selector} (+${group.length - 1} more)`;
      this.els.textarea.value = '';
      this._syncComposerQuickKeep();
      const firstRect = els[0].getBoundingClientRect();
      this._positionPopover(this.els.composer, (clientX ?? firstRect.left) + 8, (clientY ?? Math.min(firstRect.bottom + 8, window.innerHeight - 240)));
      this._setPickMode(false);
      this._layoutTargetBoxes();
      window.setTimeout(() => this.els.textarea.focus(), 0);
    }

    _setDrawer(open) {
      if (this._shellHosted) {
        this.state.drawerOpen = Boolean(open);
        this.els.drawer.hidden = true;
        if (this.state.drawerOpen) {
          try { window.parent.postMessage({ type: 'baseline-review:open-rail', tab: 'notes' }, window.location.origin); } catch {}
        }
        return;
      }
      this.state.drawerOpen = Boolean(open);
      if (this.state.drawerOpen && this.state.tunerOpen) this._setTuner(false);
      this.els.drawer.hidden = !this.state.drawerOpen;
      this.els.drawerBtn.setAttribute('aria-expanded', String(this.state.drawerOpen));
      if (this.state.drawerOpen) {
        this.state.activeId = null;
        this._renderThread();
        this._syncToolbarHeight();
        this._layoutPins();
        this._renderDrawer();
      }
    }

    _setTuner(open) {
      if (this._shellHosted) {
        this.state.tunerOpen = Boolean(open);
        this.els.tuner.hidden = true;
        if (this.state.tunerOpen) {
          try { window.parent.postMessage({ type: 'baseline-review:open-rail', tab: 'design' }, window.location.origin); } catch {}
          this._postTunerData();
        }
        return;
      }
      this.state.tunerOpen = Boolean(open);
      if (this.state.tunerOpen && this.state.drawerOpen) this._setDrawer(false);
      if (this.state.tunerOpen && this.state.collapsed) this._setCollapsed(false);
      if (!this.state.tunerOpen && this.state.tunePickMode) this._setTunePickMode(false);
      this.els.tuner.hidden = !this.state.tunerOpen;
      this.els.tuneBtn.setAttribute('aria-pressed', String(this.state.tunerOpen));
      this.els.tuneBtn.setAttribute('aria-expanded', String(this.state.tunerOpen));
      if (this.state.tunerOpen) {
        this.state.activeId = null;
        this._renderThread();
        this._syncToolbarHeight();
        this._renderTuner();
      }
    }

    _setTunePickMode(on) {
      this.state.tunePickMode = Boolean(on);
      if (this.state.tunePickMode && this.state.pickMode) this._setPickMode(false);
      if (this.state.tunePickMode && this.state.copyMode) this._setCopyMode(false);
      if (this.state.tunePickMode && this._remixMode) this._setRemixMode(false);
      if (this.state.tunePickMode && this._focalPickMode) this._setFocalPickMode(false);
      this.els.tunerPickBtn.setAttribute('aria-pressed', String(this.state.tunePickMode));
      this.els.pickHint.hidden = this._shellHosted || !(this.state.pickMode || this.state.tunePickMode || this.state.copyMode);
      if (this.state.tunePickMode && this.els.pickHintText) {
        this.els.pickHintText.textContent = 'Click any element to tune · Esc exits';
      }
      this._setPickStylesheet(this.state.pickMode || this.state.tunePickMode);
      if (!this.state.tunePickMode) {
        try { window.getSelection()?.removeAllRanges?.(); } catch {}
        window.requestAnimationFrame(() => {
          if (!this.state.tunePickMode && !this._activeCopyEdit) {
            try { window.getSelection()?.removeAllRanges?.(); } catch {}
          }
        });
      }
      if (!this.state.tunePickMode && !this.state.copyMode && !this.state.pickMode) {
        this.state.hoverEl = null;
        this.els.hoverBox.hidden = true;
        this.els.hoverBox.style.cssText = '';
        this.els.hoverTip.hidden = true;
        this.els.flashBox.hidden = true;
      }
    }

    _applyTunerEdit(ctrl, rawNum, opts = {}) {
      const safeToken = typeof opts.token === 'string' && /^--[a-zA-Z0-9_-]{1,64}$/.test(opts.token.trim())
        ? opts.token.trim()
        : '';
      const rawCssValue = typeof opts.cssValue === 'string' && !/[;{}]/.test(opts.cssValue) ? opts.cssValue.trim() : '';
      const valueStr = safeToken && safeToken !== ctrl.property
        ? (rawCssValue || `var(${safeToken})`)
        : `${rawNum}${ctrl.unit || ''}`;
      const key = `${ctrl.targetSelector}\0${ctrl.property}`;
      let entry = this._tunerEdits.get(key);
      if (!entry) {
        const inlineBefore = ctrl.targetEl.style.getPropertyValue(ctrl.property);
        const inlinePriority = ctrl.targetEl.style.getPropertyPriority(ctrl.property);
        const hadInline = inlineBefore !== '';
        const before = ctrl.initialDisplay || inlineBefore || window.getComputedStyle(ctrl.targetEl).getPropertyValue(ctrl.property).trim() || 'initial';
        entry = {
          target: ctrl.targetSelector,
          property: ctrl.property,
          before,
          after: valueStr,
          ...(safeToken ? { token: safeToken } : {}),
          restore: () => {
            if (hadInline) ctrl.targetEl.style.setProperty(ctrl.property, inlineBefore, inlinePriority);
            else ctrl.targetEl.style.removeProperty(ctrl.property);
          },
        };
        this._tunerEdits.set(key, entry);
      } else {
        entry.after = valueStr;
        if (safeToken) entry.token = safeToken;
        else delete entry.token;
      }
      ctrl.targetEl.style.setProperty(ctrl.property, valueStr);
      if (ctrl.property === '--lenis-lerp' && window.smoothScroll?.options) {
        const parsedLerp = Number(rawNum);
        if (Number.isFinite(parsedLerp)) window.smoothScroll.options.lerp = parsedLerp;
      }
      if (ctrl.property.startsWith('--motion-') || ctrl.property === '--lenis-lerp') {
        try {
          window.dispatchEvent(
            new CustomEvent('baseline:tune', {
              detail: { property: ctrl.property, value: valueStr, numericValue: Number(rawNum), reset: false },
            }),
          );
        } catch {}
      }
      this._syncTunerFooter();
      this._scheduleLayout();
    }

    _syncTunerFooter() {
      const count = this._tunerEdits.size;
      this.els.tunerChangedCount.textContent = `${count} changed`;
      this.els.tunerResetBtn.disabled = count === 0;
      this.els.tunerCopyBtn.disabled = count === 0;
      this.els.tunerSaveBtn.disabled = count === 0;
    }

    _renderTunerSection(title, controls, targetNote) {
      const section = document.createElement('section');
      section.className = 'tuner__section';
      const head = document.createElement('div');
      head.className = 'tuner__section-head';
      const heading = document.createElement('span');
      heading.textContent = title;
      head.appendChild(heading);
      if (targetNote) {
        const note = document.createElement('span');
        note.className = 'tuner__target';
        note.textContent = targetNote;
        note.title = targetNote;
        head.appendChild(note);
      }
      section.appendChild(head);

      for (const ctrl of controls) {
        const key = `${ctrl.targetSelector}\0${ctrl.property}`;
        const existing = this._tunerEdits.get(key);
        const parsedExisting = existing ? parseNumericCss(existing.after) : null;
        const currentVal = parsedExisting ? Math.min(ctrl.max, Math.max(ctrl.min, parsedExisting.num)) : ctrl.value;
        const currentDisplay = existing ? existing.after : `${currentVal}${ctrl.unit || ''}`;

        const row = document.createElement('div');
        row.className = 'tuner__row';

        const labelRow = document.createElement('div');
        labelRow.className = 'tuner__label-row';
        const nameEl = document.createElement('label');
        nameEl.className = 'tuner__name';
        nameEl.textContent = ctrl.label;
        const valEl = document.createElement('span');
        valEl.className = 'tuner__val';
        valEl.textContent = currentDisplay;
        labelRow.append(nameEl, valEl);

        const range = document.createElement('input');
        range.type = 'range';
        range.className = 'tuner__range';
        range.min = String(ctrl.min);
        range.max = String(ctrl.max);
        range.step = String(ctrl.step);
        range.value = String(currentVal);
        range.setAttribute('aria-label', `${ctrl.label} (${ctrl.targetSelector})`);
        range.addEventListener('input', () => {
          const num = Number(range.value);
          valEl.textContent = `${num}${ctrl.unit || ''}`;
          this._applyTunerEdit(ctrl, num);
        });

        row.append(labelRow, range);
        section.appendChild(row);
      }
      return section;
    }

    _renderTuner() {
      this.els.tunerBody.innerHTML = '';
      const manifest = readTunerManifest();
      const manifestVars = new Set(manifest.filter((c) => c.property.startsWith('--')).map((c) => c.property));
      const rootTokens = discoverRootTokens(manifestVars);

      if (manifest.length) {
        this.els.tunerBody.appendChild(this._renderTunerSection('Controls', manifest));
      }

      if (this.state.tuneTargetEl && this.state.tuneTargetEl.isConnected) {
        const elControls = elementControlsFor(this.state.tuneTargetEl);
        const elSel = selectorFor(this.state.tuneTargetEl);
        this.els.tunerBody.appendChild(this._renderTunerSection('Element', elControls, elSel));
      } else {
        const hint = document.createElement('div');
        hint.className = 'tuner__empty';
        hint.textContent = 'Use Pick element to adjust font-size, line-height, padding, gap, or radius on any element.';
        this.els.tunerBody.appendChild(hint);
      }

      if (rootTokens.length) {
        this.els.tunerBody.appendChild(this._renderTunerSection('Tokens (:root)', rootTokens));
      } else if (!manifest.length) {
        const empty = document.createElement('div');
        empty.className = 'tuner__empty';
        empty.textContent = 'No numeric :root tokens found in same-origin stylesheets.';
        this.els.tunerBody.appendChild(empty);
      }

      this._syncTunerFooter();
    }

    _resetTuner() {
      let hadMotionEdit = false;
      for (const entry of this._tunerEdits.values()) {
        if (entry.property.startsWith('--motion-') || entry.property === '--lenis-lerp') hadMotionEdit = true;
        try { entry.restore(); } catch {}
      }
      this._tunerEdits.clear();
      if (hadMotionEdit) {
        try {
          window.dispatchEvent(new CustomEvent('baseline:tune', { detail: { reset: true } }));
        } catch {}
      }
      this._renderTuner();
      this._scheduleLayout();
      this._notify('Reset');
    }

    async _copyTunerCss() {
      if (!this._tunerEdits.size) return this._notify('No changes');
      const byTarget = new Map();
      for (const entry of this._tunerEdits.values()) {
        if (!byTarget.has(entry.target)) byTarget.set(entry.target, []);
        byTarget.get(entry.target).push(`  ${entry.property}: ${entry.after};`);
      }
      const blocks = Array.from(byTarget.entries()).map(([target, props]) => `${target} {\n${props.join('\n')}\n}`);
      try {
        await navigator.clipboard.writeText(blocks.join('\n\n'));
        this._notify('Copied CSS');
      } catch {
        this._notify('Clipboard unavailable');
      }
    }

    async _saveTunerComment() {
      if (!this._tunerEdits.size) return this._notify('No changes');
      const tunerChanges = Array.from(this._tunerEdits.values()).map(({ target, property, before, after, token }) => ({
        target,
        property,
        before,
        after,
        ...(token ? { token } : {}),
      }));
      const summary = tunerChanges.map((c) => `${c.target} ${c.property}: ${c.before} -> ${c.after}`).join('; ');
      const note = this.els.tunerNote.value.trim();
      const text = note ? `${note} (${summary})` : `Live tune: ${summary}`;
      const uniqueTargets = Array.from(new Set(tunerChanges.map((c) => c.target)));
      const selector = uniqueTargets.length === 1 ? uniqueTargets[0] : 'tune';
      const payload = {
        kind: 'tune',
        page: currentRoute(),
        selector,
        label: 'live tuner',
        viewport: { width: window.innerWidth, height: window.innerHeight },
        ...(this._stressPreset && this._stressPreset !== 'real' ? { stressPreset: this._stressPreset } : {}),
        tunerChanges,
        text,
      };
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return this._notify('Save failed');
      const data = await res.json();
      this.els.tunerNote.value = '';
      if (data.store) this._applyStore(data.store);
      else await this._refresh(true);
      this._notify('Saved tune');
    }

    _updateHover() {
      const el = this.state.hoverEl;
      if (!el || !el.isConnected) {
        this.els.hoverBox.hidden = true;
        this.els.hoverTip.hidden = true;
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        this.els.hoverBox.hidden = true;
        this.els.hoverTip.hidden = true;
        return;
      }
      this.els.hoverBox.hidden = false;
      this.els.hoverBox.style.left = `${r.left}px`;
      this.els.hoverBox.style.top = `${r.top}px`;
      this.els.hoverBox.style.width = `${r.width}px`;
      this.els.hoverBox.style.height = `${r.height}px`;

      this.els.hoverTip.innerHTML = '';
      const lbl = document.createElement('span');
      if (this._clientMode) {
        lbl.textContent = labelFor(el);
        this.els.hoverTip.append(lbl);
      } else {
        const shortSrc = formatSourceShort(sourceFor(el));
        lbl.textContent = shortSrc ? `${labelFor(el)} · ${shortSrc}` : labelFor(el);
        const dim = document.createElement('span');
        dim.className = 'hover-tip__dim';
        dim.textContent = `${Math.round(r.width)}×${Math.round(r.height)}`;
        this.els.hoverTip.append(lbl, dim);
      }
      this.els.hoverTip.hidden = false;
      const tipRect = this.els.hoverTip.getBoundingClientRect();
      const tipPos = clampBox(r.left, r.top - 28 < 46 ? r.bottom + 6 : r.top - 28, tipRect.width || 160, tipRect.height || 24, this._toolbarClearance());
      this.els.hoverTip.style.left = `${tipPos.left}px`;
      this.els.hoverTip.style.top = `${tipPos.top}px`;
    }

    _openComposer(el, clientX, clientY, options = {}) {
      const r = el.getBoundingClientRect();
      const selector = selectorFor(el);
      const styles = stylesFor(el);
      const src = sourceFor(el);
      const rt = this._runtimeContextFor(el);
      this.state.activeId = null;
      this._renderThread();
      if (window.innerWidth < 768) this._setDrawer(false);
      this.state.draft = {
        kind: 'element',
        page: currentRoute(),
        selector,
        tag: el.tagName.toLowerCase(),
        label: labelFor(el),
        elementText: textFor(el),
        viewport: { width: window.innerWidth, height: window.innerHeight },
        pane: this._paneName || 'single',
        scrollY: Math.round(window.scrollY),
        ...sectionContextFor(el),
        box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
        ...(styles ? { styles } : {}),
        ...(src ? { source: src } : {}),
        ...(rt ? { runtime: rt } : {}),
        ...(this._stressPreset && this._stressPreset !== 'real' ? { stressPreset: this._stressPreset } : {}),
      };
      this.state.draftEls = [el];
      this._resetDraftTags();
      this._setSendPopover(false);
      const shortSrc = formatSourceShort(src);
      const prefillText = typeof options?.prefillText === 'string' ? options.prefillText : '';
      const diagnosticCode = typeof options?.diagnosticCode === 'string' ? options.diagnosticCode : '';
      if (this._shellHosted) {
        this._setPickMode(false);
        this._layoutTargetBoxes();
        try {
          window.parent.postMessage({
            type: 'baseline-review:comment-draft',
            draft: this.state.draft,
            title: shortSrc ? `${selector} · ${shortSrc}` : selector,
            ...(prefillText ? { prefillText } : {}),
            ...(diagnosticCode ? { diagnosticCode } : {}),
          }, window.location.origin);
        } catch {}
        return;
      }
      this.els.composerTarget.textContent = shortSrc ? `${selector} · ${shortSrc}` : selector;
      this.els.textarea.value = prefillText;
      this._syncComposerQuickKeep();
      this._positionPopover(this.els.composer, (clientX ?? r.left) + 8, (clientY ?? r.bottom) + 8);
      this._setPickMode(false);
      this._layoutTargetBoxes();
      window.setTimeout(() => this.els.textarea.focus(), 0);
    }

    _syncComposerQuickKeep() {
      if (!this.els.quickKeepBtn) return;
      const busy = Boolean(this.els.textarea.value.trim()) || this.state.draftTags.length > 0;
      this.els.quickKeepBtn.disabled = busy;
    }

    async _submitQuickKeep() {
      if (!this.state.draft) return;
      const payload = { ...this.state.draft, tags: ['keep'], text: '' };
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return this._notify('Save failed');
      const data = await res.json();
      this._closeComposer();
      if (data.store) this._applyStore(data.store, 'local');
      else await this._refresh(true);
      this._notify('Marked Keep');
    }

    _resetDraftTags() {
      this.state.draftTags = [];
      for (const btn of this.els.composer.querySelectorAll('[data-tag]')) {
        btn.setAttribute('aria-pressed', 'false');
      }
      this._syncComposerQuickKeep();
    }

    _toggleDraftTag(tagId) {
      const idx = this.state.draftTags.indexOf(tagId);
      if (idx === -1) this.state.draftTags.push(tagId);
      else this.state.draftTags.splice(idx, 1);
      const btn = this.els.composer.querySelector(`[data-tag="${cssEscape(tagId)}"]`);
      if (btn) btn.setAttribute('aria-pressed', String(idx === -1));
      this._syncComposerQuickKeep();
    }

    _closeComposer() {
      this.state.draft = null;
      this.state.draftEls = [];
      this._resetDraftTags();
      this.els.composer.hidden = true;
      this.els.textarea.value = '';
      this._syncComposerQuickKeep();
      this._layoutTargetBoxes();
    }

    async _submitDraft() {
      const text = this.els.textarea.value.trim();
      const tags = [...this.state.draftTags];
      if ((!text && !tags.length) || !this.state.draft) return;
      const payload = { ...this.state.draft, ...(tags.length ? { tags } : {}), text };
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return this._notify('Save failed');
      const data = await res.json();
      this._closeComposer();
      if (data.store) this._applyStore(data.store, 'local');
      else await this._refresh(true);
      this._notify('Saved');
    }

    _syncSendDirectionPills() {
      for (const btn of this.els.sendPopover.querySelectorAll('[data-direction]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.direction === this.state.direction));
      }
    }

    _setSendPopover(open) {
      if (this._shellHosted) {
        this.state.sendOpen = Boolean(open);
        this.els.sendPopover.hidden = true;
        if (this.state.sendOpen) {
          try { window.parent.postMessage({ type: 'baseline-review:open-rail', tab: 'notes', focusSend: true }, window.location.origin); } catch {}
        }
        return;
      }
      this.state.sendOpen = Boolean(open);
      if (!this.state.sendOpen) {
        this.els.sendPopover.hidden = true;
        return;
      }
      if (this.state.pickMode) this._setPickMode(false);
      if (this.state.copyMode) this._setCopyMode(false);
      if (!this.els.composer.hidden) this._closeComposer();
      this.state.activeId = null;
      this._renderThread();
      this.els.sendMarkInput.value = this.state.mark !== null && this.state.mark !== undefined ? String(this.state.mark) : '';
      this.els.sendNoteInput.value = this.state.sendNote || '';
      this._syncSendDirectionPills();
      this._positionPopover(this.els.sendPopover, window.innerWidth - 344, window.innerHeight - this._toolbarClearance() - 280);
      window.setTimeout(() => this.els.sendMarkInput.focus(), 0);
    }

    async _setStatus(id, status) {
      const res = await fetch(`/__review/comments/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) return this._notify('Update failed');
      const data = await res.json();
      if (!isActiveStatus(status) && this.state.activeId === id) this.state.activeId = null;
      if (data.store) this._applyStore(data.store);
      else await this._refresh(true);
    }

    async _deleteComment(id) {
      const res = await fetch(`/__review/comments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        if (this._clientMode) {
          if (res.status === 429) return this._notify(this._clientLang === 'fr' ? 'Trop de requêtes' : 'Too many requests');
          return this._notify(this._clientLang === 'fr' ? 'Suppression impossible' : 'Could not remove comment');
        }
        return this._notify('Delete failed');
      }
      const data = await res.json();
      if (this.state.activeId === id) this.state.activeId = null;
      if (data.store) this._applyStore(data.store);
      else await this._refresh(true);
    }

    async _copyOpen() {
      const open = this.state.comments.filter((c) => isActiveStatus(c.status));
      if (!open.length && !this.state.direction && (this.state.mark === null || this.state.mark === undefined) && !this.state.sendNote) {
        return this._notify('No open comments');
      }
      const md = formatMarkdown(open, { direction: this.state.direction, mark: this.state.mark, sendNote: this.state.sendNote });
      try {
        await navigator.clipboard.writeText(md);
        this._notify(`Copied ${open.length}`);
      } catch {
        this._notify('Clipboard unavailable');
      }
    }

    async _sendFeedback() {
      const rawMark = this.els.sendMarkInput.value.trim();
      let mark = null;
      if (rawMark !== '') {
        const parsed = Number(rawMark);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10) {
          return this._notify('Mark must be 0-10');
        }
        mark = parsed;
      }
      const note = this.els.sendNoteInput.value.trim();
      const res = await fetch('/__review/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          page: currentRoute(),
          direction: this.state.direction,
          mark,
          note,
        }),
      });
      if (!res.ok) return this._notify('Send failed');
      const data = await res.json();
      this._setSendPopover(false);
      if (data.store) this._applyStore(data.store);
      this._notify('Sent');
    }

    async _loadPages() {
      try {
        const res = await fetch('/__review/pages', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const pages = Array.isArray(data.pages) ? data.pages : [];
        this.state.pages = pages;
        if (pages.length <= 1) {
          this.els.navGroup.hidden = true;
          return;
        }
        const cur = currentRoute() === '/' ? 'index.html' : currentRoute().replace(/^\/+/, '');
        this.els.navSelect.innerHTML = '';
        for (const p of pages) {
          const opt = document.createElement('option');
          opt.value = p;
          opt.textContent = p;
          if (p === cur) opt.selected = true;
          this.els.navSelect.appendChild(opt);
        }
        this.els.navGroup.hidden = false;
      } catch {}
    }

    _stepPage(delta) {
      const pages = this.state.pages;
      if (pages.length <= 1) return;
      const cur = currentRoute() === '/' ? 'index.html' : currentRoute().replace(/^\/+/, '');
      const idx = Math.max(0, pages.indexOf(cur));
      const next = pages[(idx + delta + pages.length) % pages.length];
      window.location.assign(pageHref(next));
    }

    async _refresh(force, origin = 'remote') {
      try {
        const res = await fetch('/__review/comments', { cache: 'no-store' });
        if (!res.ok) return;
        const store = await res.json();
        if (force || store.revision !== this.state.revision) {
          this._applyStore(store, origin);
        }
      } catch {}
    }

    _applyStore(store, origin = 'local') {
      const prevById = new Map(this.state.comments.map((c) => [c.id, c]));
      const hadInitial = this.state.revision >= 0;
      this.state.revision = store.revision ?? 0;
      this.state.lastSentAt = store.lastSentAt ?? null;
      this.state.direction = store.direction ?? null;
      this.state.mark = store.mark !== undefined ? store.mark : null;
      this.state.sendNote = store.sendNote || '';
      this.state.comments = Array.isArray(store.comments) ? store.comments : [];

      if (!this._clientMode && hadInitial && origin === 'remote') {
        const route = currentRoute();
        let notice = null;
        for (const next of this.state.comments) {
          if (normalizeRoute(next.page) !== route) continue;
          const prev = prevById.get(next.id);
          if (!prev) continue;
          if (next.status !== prev.status && (next.status === 'acknowledged' || next.status === 'resolved' || next.status === 'dismissed')) {
            notice = { text: `Agent ${next.status} ${next.id}`, id: next.id };
          } else if ((next.replies?.length || 0) > (prev.replies?.length || 0)) {
            const latestReply = next.replies[next.replies.length - 1];
            if (latestReply?.author && latestReply.author !== 'owner') {
              notice = { text: `Agent replied on ${next.id}`, id: next.id };
            }
          }
        }
        if (notice) this._notify(notice.text, notice.id);
      }

      this._renderAll();
    }

    _routeComments() {
      const route = currentRoute();
      return this.state.comments.filter((c) => normalizeRoute(c.page) === route);
    }

    _renderAll() {
      const openCount = this.state.comments.filter((c) => isActiveStatus(c.status)).length;
      this.els.countBadge.textContent = String(openCount);
      this.els.collapsedCount.textContent = String(openCount);
      this.els.collapsedCount.hidden = openCount === 0;
      this._postShellState();
      this._syncSendStyle();
      this._renderPins();
      this._renderThread();
      if (this.state.drawerOpen) this._renderDrawer();
    }

    _renderPins() {
      this.els.pins.innerHTML = '';
      const clientKinds = new Set(['element', 'region', 'copy', 'site']);
      const open = this._routeComments().filter((c) => isActiveStatus(c.status) && (!this._clientMode || clientKinds.has(c.kind)));
      open.forEach((comment, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pin';
        btn.dataset.id = comment.id;
        btn.dataset.status = comment.status || 'open';
        if (comment.kind === 'doubt') {
          const answered = Boolean(comment.resolution && comment.resolution.choice);
          btn.dataset.kind = 'doubt';
          btn.dataset.answered = String(answered);
          btn.textContent = answered ? '✓' : '?';
          btn.setAttribute('aria-label', `Reviewer doubt: ${comment.question || comment.text || comment.selector}`);
        } else {
          btn.textContent = String(idx + 1);
          btn.setAttribute('aria-label', `Pin ${idx + 1}: ${comment.text || comment.selector}`);
        }
        btn.dataset.active = String(this.state.activeId === comment.id);
        this.els.pins.appendChild(btn);
      });
      this._layoutPins();
    }

    _layoutPins() {
      const pins = this.els.pins.querySelectorAll('.pin');
      const placed = [];
      const unanchored = new Set();
      const maxTop = Math.max(12, window.innerHeight - this._toolbarClearance() - 12);
      for (const pin of pins) {
        const comment = this.state.comments.find((c) => c.id === pin.dataset.id);
        if (!comment) { pin.hidden = true; continue; }
        let left;
        let top;
        if (comment.region && (comment.kind === 'region' || comment.selector === 'region')) {
          const rx = comment.region.x - window.scrollX;
          const ry = comment.region.y - window.scrollY;
          if (ry + comment.region.height < 0 || ry > window.innerHeight || rx + comment.region.width < 0 || rx > window.innerWidth) {
            pin.hidden = true;
            continue;
          }
          left = Math.min(Math.max(8, rx), window.innerWidth - 32);
          top = Math.min(Math.max(8, ry), maxTop);
        } else {
          if (comment.kind === 'tune' && (!comment.selector || comment.selector === 'tune' || comment.selector === ':root')) {
            pin.hidden = true;
            continue;
          }
          let target = null;
          try { target = document.querySelector(comment.selector); } catch {}
          if (!target) {
            unanchored.add(comment.id);
            pin.hidden = true;
            continue;
          }
          const r = target.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) {
            unanchored.add(comment.id);
            pin.hidden = true;
            continue;
          }
          if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) {
            pin.hidden = true;
            continue;
          }
          left = Math.min(Math.max(8, r.right - 12), window.innerWidth - 32);
          top = Math.min(Math.max(8, r.top - 10), maxTop);
        }
        for (let tries = 0; tries < 6; tries++) {
          const hit = placed.some((p) => Math.abs(p.left - left) < 22 && Math.abs(p.top - top) < 22);
          if (!hit) break;
          if (left > 36) left -= 26;
          else top = Math.min(top + 26, maxTop);
        }
        placed.push({ left, top });
        pin.hidden = false;
        pin.style.left = `${left}px`;
        pin.style.top = `${top}px`;
        pin.dataset.active = String(this.state.activeId === comment.id);
      }
      this.state.unanchoredIds = unanchored;
      if (this.els.unanchoredBadge) {
        this.els.unanchoredBadge.textContent = `${unanchored.size} unanchored`;
        this.els.unanchoredBadge.hidden = unanchored.size === 0;
      }
      if (this.state.activeId) this._positionThread();
    }

    _renderThread() {
      const comment = this.state.comments.find((c) => c.id === this.state.activeId);
      if (!comment) {
        this.els.thread.hidden = true;
        this.els.thread.innerHTML = '';
        this._layoutTargetBoxes();
        return;
      }
      this.els.thread.innerHTML = '';
      const head = document.createElement('div');
      head.className = 'popover__head';
      const sel = document.createElement('span');
      sel.className = 'popover__sel';
      const hasGroup = Array.isArray(comment.group) && comment.group.length > 1;
      const hasNearby = Array.isArray(comment.nearby) && comment.nearby.length > 0;
      const groupNote = hasGroup ? ` (+${comment.group.length - 1} more)` : '';
      const regionNote = comment.region ? ` (${comment.region.width}×${comment.region.height})` : '';
      const statusBadge = comment.status === 'acknowledged' ? ' · Working...' : '';
      sel.textContent = this._clientMode
        ? `${comment.sectionLabel || comment.label || (this._clientLang === 'fr' ? 'Note' : 'Note')}${comment.authorName ? ` · ${comment.authorName}` : ''}`
        : `${comment.id} · ${comment.selector}${regionNote}${groupNote}${statusBadge}`;
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'btn btn--icon';
      close.dataset.act = 'close-thread';
      close.setAttribute('aria-label', 'Close thread');
      close.textContent = '×';
      head.append(sel, close);

      const note = document.createElement('p');
      note.className = 'item__note';
      note.textContent = comment.text;
      this.els.thread.appendChild(head);
      if (comment.text) this.els.thread.appendChild(note);

      if (!this._clientMode && Array.isArray(comment.tags) && comment.tags.length) {
        const tagRow = document.createElement('div');
        tagRow.className = 'group-chips';
        for (const tagId of comment.tags) {
          const found = QUICK_TAGS.find((t) => t.id === tagId);
          const chip = document.createElement('span');
          chip.className = 'tag-badge';
          chip.textContent = found ? found.label : tagId;
          tagRow.appendChild(chip);
        }
        this.els.thread.appendChild(tagRow);
      }

      if (Array.isArray(comment.copyChanges) && comment.copyChanges.length) {
        for (const ch of comment.copyChanges) {
          const diff = document.createElement('div');
          diff.className = 'copy-diff';
          const bef = document.createElement('span');
          bef.className = 'copy-diff__before';
          bef.textContent = ch.before;
          const aft = document.createElement('span');
          aft.className = 'copy-diff__after';
          aft.textContent = ch.after;
          diff.append(bef, aft);
          this.els.thread.appendChild(diff);
        }
      }

      if (!this._clientMode && hasGroup) {
        const chips = document.createElement('div');
        chips.className = 'group-chips';
        for (const item of comment.group.slice(0, 4)) {
          const chip = document.createElement('span');
          chip.className = 'group-chip';
          chip.textContent = item.selector;
          chips.appendChild(chip);
        }
        if (comment.group.length > 4) {
          const more = document.createElement('span');
          more.className = 'group-chip';
          more.textContent = `+${comment.group.length - 4} more`;
          chips.appendChild(more);
        }
        this.els.thread.appendChild(chips);
      }

      if (!this._clientMode && hasNearby) {
        const chips = document.createElement('div');
        chips.className = 'group-chips';
        for (const item of comment.nearby.slice(0, 4)) {
          const chip = document.createElement('span');
          chip.className = 'group-chip';
          chip.textContent = item.selector;
          chips.appendChild(chip);
        }
        this.els.thread.appendChild(chips);
      }

      if (Array.isArray(comment.replies) && comment.replies.length) {
        const list = document.createElement('div');
        list.className = 'replies';
        for (const reply of comment.replies) {
          const line = document.createElement('div');
          const authorLabel = this._clientMode
            ? (reply.author === 'client'
              ? (comment.authorName || 'Client')
              : (this._clientLang === 'fr' ? 'Équipe' : 'Studio'))
            : (reply.author || 'agent');
          line.textContent = `${authorLabel}: ${reply.text}`;
          list.appendChild(line);
        }
        this.els.thread.appendChild(list);
      }

      const actions = document.createElement('div');
      actions.className = 'row row--between';
      const vp = document.createElement('span');
      vp.style.fontSize = '11px';
      vp.style.color = 'var(--br-muted)';
      vp.textContent = !this._clientMode && comment.viewport ? `${comment.viewport.width}×${comment.viewport.height}` : '';

      const btns = document.createElement('div');
      btns.className = 'row';
      if (this._clientMode) {
        if (comment.author === 'client') {
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'btn btn--danger';
          del.dataset.act = 'delete';
          del.dataset.id = comment.id;
          del.textContent = this._clientLang === 'fr' ? 'Supprimer' : 'Remove';
          btns.append(del);
        }
      } else {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn btn--danger';
        del.dataset.act = 'delete';
        del.dataset.id = comment.id;
        del.textContent = 'Delete';

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'btn btn--primary';
        toggle.dataset.act = isActiveStatus(comment.status) ? 'resolve' : 'reopen';
        toggle.dataset.id = comment.id;
        toggle.textContent = isActiveStatus(comment.status) ? 'Resolve' : 'Reopen';

        btns.append(del, toggle);
      }
      actions.append(vp, btns);
      this.els.thread.appendChild(actions);
      this.els.thread.hidden = false;
      this._layoutTargetBoxes();
      this._positionThread();
    }

    _positionThread() {
      const pin = this.els.pins.querySelector(`.pin[data-id="${cssEscape(this.state.activeId)}"]`);
      this.els.thread.style.left = '0px';
      this.els.thread.style.top = '0px';
      const tr = this.els.thread.getBoundingClientRect();
      const clearance = this._toolbarClearance();
      if (!pin || pin.hidden) {
        const pos = clampBox(window.innerWidth - (tr.width || 332) - 16, 20, tr.width || 332, tr.height || 180, clearance);
        this.els.thread.style.left = `${pos.left}px`;
        this.els.thread.style.top = `${pos.top}px`;
        return;
      }
      const r = pin.getBoundingClientRect();
      const pos = clampBox(r.left - 140, r.bottom + 8, tr.width || 332, tr.height || 180, clearance);
      this.els.thread.style.left = `${pos.left}px`;
      this.els.thread.style.top = `${pos.top}px`;
    }

    _renderDrawer() {
      const route = currentRoute();
      const filtered = this.state.comments.filter((c) => {
        if (!this.state.allPages && normalizeRoute(c.page) !== route) return false;
        if (this.state.filter === 'open') return isActiveStatus(c.status);
        if (this.state.filter === 'resolved') return !isActiveStatus(c.status);
        return true;
      });
      if (this.els.unanchoredBadge) {
        const unCount = this.state.unanchoredIds?.size || 0;
        this.els.unanchoredBadge.textContent = `${unCount} unanchored`;
        this.els.unanchoredBadge.hidden = unCount === 0;
      }
      this.els.drawerList.innerHTML = '';
      if (!filtered.length) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = 'No comments in this view.';
        this.els.drawerList.appendChild(empty);
        return;
      }

      for (const comment of filtered) {
        const card = document.createElement('article');
        card.className = 'item';

        const meta = document.createElement('div');
        meta.className = 'item__meta';
        const left = document.createElement('span');
        const statusText = comment.status === 'acknowledged' ? 'Working...' : comment.status;
        left.textContent = `${comment.id} · ${statusText}`;
        const right = document.createElement('span');
        const srcShort = formatSourceShort(comment.source);
        right.textContent = `${comment.page}${comment.viewport ? ` · ${comment.viewport.width}px` : ''}${srcShort ? ` · ${srcShort}` : ''}`;
        meta.append(left, right);
        if (this.state.unanchoredIds?.has(comment.id)) {
          const ub = document.createElement('span');
          ub.className = 'badge badge--warn';
          ub.textContent = 'unanchored';
          meta.appendChild(ub);
        }

        const goto = document.createElement('button');
        goto.type = 'button';
        goto.className = 'item__goto';
        goto.dataset.id = comment.id;

        const note = document.createElement('p');
        note.className = 'item__note';
        if (comment.text) note.textContent = comment.text;
        else if (Array.isArray(comment.copyChanges) && comment.copyChanges.length) {
          const ch = comment.copyChanges[0];
          note.textContent = `"${ch.before}" -> "${ch.after}"`;
        } else if (Array.isArray(comment.tags) && comment.tags.length) {
          note.textContent = comment.tags.map((id) => QUICK_TAGS.find((t) => t.id === id)?.label || id).join(', ');
        }
        const sel = document.createElement('span');
        sel.className = 'item__sel';
        const grp = Array.isArray(comment.group) && comment.group.length > 1 ? ` (+${comment.group.length - 1} elements)` : '';
        sel.textContent = `${comment.selector}${grp}${comment.elementText ? ` — ${comment.elementText}` : ''}`;
        goto.append(note, sel);

        card.append(meta, goto);

        if (Array.isArray(comment.tags) && comment.tags.length && comment.text) {
          const tagRow = document.createElement('div');
          tagRow.className = 'group-chips';
          for (const tagId of comment.tags) {
            const chip = document.createElement('span');
            chip.className = 'tag-badge';
            chip.textContent = QUICK_TAGS.find((t) => t.id === tagId)?.label || tagId;
            tagRow.appendChild(chip);
          }
          card.appendChild(tagRow);
        }

        if (Array.isArray(comment.replies) && comment.replies.length) {
          const replies = document.createElement('div');
          replies.className = 'replies';
          for (const reply of comment.replies) {
            const rLine = document.createElement('div');
            rLine.textContent = `${reply.author || 'agent'}: ${reply.text}`;
            replies.appendChild(rLine);
          }
          card.appendChild(replies);
        }

        const actions = document.createElement('div');
        actions.className = 'row';
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn btn--danger';
        del.dataset.act = 'delete';
        del.dataset.id = comment.id;
        del.textContent = 'Delete';

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'btn btn--ghost';
        toggle.dataset.act = isActiveStatus(comment.status) ? 'resolve' : 'reopen';
        toggle.dataset.id = comment.id;
        toggle.textContent = isActiveStatus(comment.status) ? 'Resolve' : 'Reopen';

        actions.append(del, toggle);
        card.appendChild(actions);
        this.els.drawerList.appendChild(card);
      }
    }

    _jumpTo(id) {
      const comment = this.state.comments.find((c) => c.id === id);
      if (!comment) return;
      if (normalizeRoute(comment.page) !== currentRoute()) {
        window.location.assign(normalizeRoute(comment.page));
        return;
      }
      if (comment.region && (comment.kind === 'region' || comment.selector === 'region')) {
        if (window.innerWidth < 768) this._setDrawer(false);
        const targetTop = Number.isFinite(comment.scrollY) ? comment.scrollY : Math.max(0, comment.region.y - window.innerHeight / 3);
        this._scrollToY(targetTop, { immediate: Boolean(window.smoothScroll) });
        if (comment.region.x > window.innerWidth) {
          window.scrollTo({ left: Math.max(0, comment.region.x - window.innerWidth / 3), top: window.scrollY, behavior: 'instant' });
        }
        this.state.activeId = comment.status === 'resolved' ? null : comment.id;
        this._layoutPins();
        if (this.state.activeId) this._renderThread();
        window.cancelAnimationFrame(this._jumpRaf);
        clearTimeout(this._flashTimer);
        const started = performance.now();
        const trackRegion = (now) => {
          this.els.flashBox.style.left = `${comment.region.x - window.scrollX}px`;
          this.els.flashBox.style.top = `${comment.region.y - window.scrollY}px`;
          this.els.flashBox.style.width = `${comment.region.width}px`;
          this.els.flashBox.style.height = `${comment.region.height}px`;
          this.els.flashBox.hidden = false;
          this._layoutPins();
          this._layoutTargetBoxes();
          if (this.state.activeId) this._positionThread();
          if (now - started < 1400) this._jumpRaf = window.requestAnimationFrame(trackRegion);
          else this.els.flashBox.hidden = true;
        };
        this._jumpRaf = window.requestAnimationFrame(trackRegion);
        return;
      }
      let target = null;
      try { target = document.querySelector(comment.selector); } catch {}
      if (!target) {
        if (comment.kind === 'tune') {
          this.state.activeId = comment.status === 'resolved' ? null : comment.id;
          if (this.state.activeId) this._renderThread();
          return;
        }
        return this._notify('Element not on page');
      }
      if (window.innerWidth < 768) this._setDrawer(false);
      const restorePinnedScroll = Number.isFinite(comment.scrollY) && isInsideStickyOrPinned(target);
      if (restorePinnedScroll) {
        this._scrollToY(comment.scrollY, { immediate: true });
      }
      let tRect = target.getBoundingClientRect();
      const inView = tRect.bottom > 0 && tRect.top < window.innerHeight;
      if (!restorePinnedScroll || !inView) {
        if (window.smoothScroll) {
          const targetTop = Math.max(0, Math.round(tRect.top + window.scrollY - window.innerHeight / 3));
          this._scrollToY(targetTop, { immediate: true });
        } else {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        tRect = target.getBoundingClientRect();
      }
      if (this.state.drawerOpen && !this.els.drawer.hidden) {
        const dRect = this.els.drawer.getBoundingClientRect();
        const overlapsDrawer = tRect.right > dRect.left - 12 && tRect.bottom > dRect.top && tRect.top < dRect.bottom;
        this.els.drawer.dataset.side = overlapsDrawer ? 'left' : '';
      } else {
        this.els.drawer.dataset.side = '';
      }
      const clearance = this._toolbarClearance();
      if (!restorePinnedScroll && tRect.bottom > window.innerHeight - clearance) {
        this._scrollToY(window.scrollY + Math.round(tRect.bottom - (window.innerHeight - clearance) + 24), { immediate: Boolean(window.smoothScroll) });
      }
      this.state.activeId = isActiveStatus(comment.status) ? comment.id : null;
      this._layoutPins();
      if (this.state.activeId) this._renderThread();

      window.cancelAnimationFrame(this._jumpRaf);
      clearTimeout(this._flashTimer);
      const started = performance.now();
      const track = (now) => {
        if (!target.isConnected) {
          this.els.flashBox.hidden = true;
          return;
        }
        const r = target.getBoundingClientRect();
        this.els.flashBox.style.left = `${r.left}px`;
        this.els.flashBox.style.top = `${r.top}px`;
        this.els.flashBox.style.width = `${r.width}px`;
        this.els.flashBox.style.height = `${r.height}px`;
        this.els.flashBox.hidden = false;
        this._layoutPins();
        this._layoutTargetBoxes();
        if (this.state.activeId) this._positionThread();
        if (now - started < 1400) {
          this._jumpRaf = window.requestAnimationFrame(track);
        } else {
          this.els.flashBox.hidden = true;
        }
      };
      this._jumpRaf = window.requestAnimationFrame(track);
    }
  }

  const nocapParams = (() => {
    try { return new URLSearchParams(window.location.search); } catch { return null; }
  })();
  const skipOverlay = Boolean(nocapParams && nocapParams.has('__br_nocap'));
  if (skipOverlay) {
    const headlessStress = normalizeStressPreset(nocapParams?.get('__br_stress') || 'real');
    if (headlessStress !== 'real') {
      const runHeadless = () => {
        try { applyStressTransform(document, headlessStress, null); } catch {}
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', runHeadless, { once: true });
      else runHeadless();
    }
    return;
  }
  if (typeof customElements !== 'undefined' && !customElements.get('baseline-review-overlay')) {
    customElements.define('baseline-review-overlay', BaselineReviewOverlay);
  }
  const el = document.createElement('baseline-review-overlay');
  el.setAttribute('data-baseline-review', '');
  (document.documentElement || document.body).appendChild(el);
})();

