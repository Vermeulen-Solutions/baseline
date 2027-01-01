  Object.assign(BaselineReviewOverlay.prototype, {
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
    },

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
    },

    _pushRuntimeError(entry) {
      const msg = String(entry || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if (!msg) return;
      if (this._recentErrors[this._recentErrors.length - 1] === msg) return;
      this._recentErrors.push(msg);
      if (this._recentErrors.length > 20) this._recentErrors.shift();
    },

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
    },

    _uninstallRuntimeCapture() {
      if (this._onWinError) window.removeEventListener('error', this._onWinError, true);
      if (this._onRejection) window.removeEventListener('unhandledrejection', this._onRejection);
      if (this._origConsoleError) {
        console.error = this._origConsoleError;
        this._origConsoleError = null;
      }
    },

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
    },

    _setSseStatus(status) {
      this._sseStatus = status;
      if (!this.els?.sseDot) return;
      this.els.sseDot.dataset.sse = status;
      this.els.sseDot.title = status === 'live' ? 'Live sync connected' : (status === 'reconnecting' ? 'Live sync reconnecting' : 'Live sync offline');
      this._postShellState();
    },

    _postToShell(msg) {
      const check = validateOverlayMessage(msg);
      if (!check.ok) {
        if (!check.ignored) recordProtocolRejection('overlay-send', msg, check.reason);
        return false;
      }
      try {
        window.parent.postMessage(msg, window.location.origin);
        return true;
      } catch {
        return false;
      }
    },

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
        const protoCheck = validateShellMessage(data, { clientMode: Boolean(this._clientMode) });
        if (!protoCheck.ok) {
          if (!protoCheck.ignored) recordProtocolRejection('overlay-recv', data, protoCheck.reason);
          return;
        }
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
            this._postOutline();
          }
          return;
        }
        if (data.type !== 'baseline-review:cmd') return;
        const act = data.action;
        if (act === 'pick') this._setPickMode(typeof data.enabled === 'boolean' ? data.enabled : !this.state.pickMode);
        else if (act === 'remix') this._setRemixMode(typeof data.enabled === 'boolean' ? data.enabled : !this._remixMode);
        else if (act === 'focal-pick') this._setFocalPickMode(typeof data.enabled === 'boolean' ? data.enabled : !this._focalPickMode);
        else if (act === 'apply-focal') this._applyFocalCommand(data);
        else if (act === 'clear-focal') this._clearFocalOverlay(Boolean(data.reset));
        else if (act === 'set-variant') this._applyVariant(data.remixId, data.key ?? null, { focusSection: Boolean(data.focusSection), evictCache: Boolean(data.evictCache) });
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
        else if (act === 'read-outline') this._postOutline();
        else if (act === 'read-motion-info') this._postMotionInfo();
        else if (act === 'set-shader-preset') this._setShaderPreset(data.preset, data.selector || '');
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
            const detail = Number.isFinite(Number(data.time))
              ? { scroll: clampedRatio, time: Number(data.time) }
              : { scroll: clampedRatio };
            try { window.dispatchEvent(new CustomEvent('baseline:shader-redraw', { detail })); } catch {}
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
        if (!this._shellHosted || this._clientMode) return;
        if (window.innerWidth <= 0 || window.innerHeight <= 0) return;
        clearTimeout(scrollDiagTimer);
        scrollDiagTimer = window.setTimeout(() => {
          if (this._clientMode || window.innerWidth <= 0 || window.innerHeight <= 0) return;
          this._runDiagnostics();
        }, 350);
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
              this._postToShell({ type: 'baseline-review:scroll', ratio });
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
          this._postToShell({ type: 'baseline-review:scroll', ratio });
        });
      };

      let diagTimer = 0;
      const onResize = () => {
        if (window.innerWidth <= 0 || window.innerHeight <= 0) return;
        // Reset synthetic layout shift triggered when the host shell resizes or toggles Dual/Full panes.
        try { this._clsObserver?.takeRecords?.(); } catch {}
        this._clsValue = 0;
        this._clsIgnoreUntil = (typeof performance !== 'undefined' ? performance.now() : 0) + 700;
        this._lastDiagnosticsKey = '';
        if (!this._clientMode) {
          this._moodHeadBaselines = null;
          this._moodSecBaselines = null;
          if (this._lastMood) this._applyMood(this._lastMood);
          if (this._guidesOn) this._renderGuides();
        }
        this._postVariantRects();
        this._layoutFocalOverlay();
        this._layoutRemixHighlight();
        clearTimeout(diagTimer);
        if (this._clientMode) return;
        diagTimer = window.setTimeout(() => {
          if (this._clientMode || window.innerWidth <= 0 || window.innerHeight <= 0) return;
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

      this._postToShell({ type: 'baseline-review:overlay-ready', route: currentRoute() });
    },

    _setShaderPreset(rawPreset, selector = '') {
      const cleanPreset = String(rawPreset ?? '').trim();
      let targets = [];
      if (selector) {
        try { targets = Array.from(document.querySelectorAll(selector)); } catch { targets = []; }
      }
      if (!targets.length) {
        targets = Array.from(document.querySelectorAll('[data-shader-surface]')).filter((el) => !el.closest?.('baseline-review-overlay'));
      }
      if (!cleanPreset) {
        this._activeShaderPreset = '';
        let restoredPreset = '';
        for (const el of targets) {
          if (el.dataset && el.dataset.brInitialShaderPreset) {
            el.dataset.shaderPreset = el.dataset.brInitialShaderPreset;
            if (!restoredPreset) restoredPreset = el.dataset.brInitialShaderPreset;
          }
        }
        if (restoredPreset) {
          try { window.dispatchEvent(new CustomEvent('baseline:shader-redraw', { detail: { preset: restoredPreset } })); } catch {}
        }
        if (this._shellHosted) this._postTunerData();
        return;
      }
      if (!SHADER_PRESET_NAMES.includes(cleanPreset)) return;
      if (!selector) this._activeShaderPreset = cleanPreset;
      for (const el of targets) {
        if (el.dataset) {
          if (!el.dataset.brInitialShaderPreset) {
            el.dataset.brInitialShaderPreset = el.dataset.shaderPreset || 'caustics';
          }
          el.dataset.shaderPreset = cleanPreset;
        }
      }
      try {
        window.dispatchEvent(new CustomEvent('baseline:shader-redraw', { detail: { preset: cleanPreset } }));
      } catch {}
      if (this._shellHosted) this._postTunerData();
    },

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
  });
