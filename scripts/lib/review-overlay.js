(() => {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.querySelector('baseline-review-overlay')) return;

  const CSS = `
    :host {
      position: fixed;
      inset: 0;
      z-index: 2147483600;
      pointer-events: none;
      font: 400 13px/1.45 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #f4f4f5;
      --br-bg: #18181b;
      --br-bg-soft: #27272a;
      --br-border: rgba(255, 255, 255, 0.14);
      --br-text: #f4f4f5;
      --br-muted: #a1a1aa;
      --br-accent: #f59e0b;
      --br-accent-ink: #18181b;
      --br-danger: #ef4444;
      --br-ok: #22c55e;
      --br-shadow: 0 12px 32px rgba(0, 0, 0, 0.36), 0 2px 8px rgba(0, 0, 0, 0.24);
    }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    button, select, textarea { font: inherit; color: inherit; }

    .hover-box, .flash-box, .select-box {
      position: fixed;
      pointer-events: none;
      border-radius: 4px;
    }
    .hover-box {
      border: 2px solid var(--br-accent);
      background: rgba(245, 158, 11, 0.08);
    }
    .select-box {
      border: 2px dashed var(--br-accent);
      background: rgba(245, 158, 11, 0.12);
    }
    .hover-tip {
      position: fixed;
      pointer-events: none;
      background: var(--br-bg);
      color: var(--br-text);
      border: 1px solid var(--br-border);
      border-radius: 6px;
      padding: 3px 8px;
      font-size: 11px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      max-width: 320px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      box-shadow: var(--br-shadow);
    }
    .flash-box {
      border: 2px solid var(--br-accent);
      background: rgba(245, 158, 11, 0.14);
      transition: opacity 250ms ease;
    }

    .toolbar {
      position: fixed;
      right: 12px;
      bottom: 12px;
      max-width: calc(100vw - 24px);
      pointer-events: auto;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px;
      padding: 5px;
      background: var(--br-bg);
      border: 1px solid var(--br-border);
      border-radius: 20px;
      box-shadow: var(--br-shadow);
    }
    .select-bar {
      position: fixed;
      right: 12px;
      bottom: 58px;
      pointer-events: auto;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 5px 8px;
      background: var(--br-bg);
      border: 1px solid var(--br-accent);
      border-radius: 999px;
      box-shadow: var(--br-shadow);
      font-size: 12px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 30px;
      padding: 0 10px;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: var(--br-text);
      cursor: pointer;
      white-space: nowrap;
    }
    .btn:hover { background: var(--br-bg-soft); }
    .btn:focus-visible, select:focus-visible, textarea:focus-visible {
      outline: 2px solid var(--br-accent);
      outline-offset: 2px;
    }
    .btn[aria-pressed="true"] {
      background: var(--br-accent);
      color: var(--br-accent-ink);
      font-weight: 600;
    }
    .btn--primary {
      background: var(--br-accent);
      color: var(--br-accent-ink);
      font-weight: 600;
    }
    .btn--primary:hover { filter: brightness(1.06); background: var(--br-accent); }
    .btn--ghost { background: var(--br-bg-soft); }
    .btn--danger { color: #fca5a5; }
    .btn--icon { width: 28px; padding: 0; justify-content: center; }

    .badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      border-radius: 999px;
      background: var(--br-bg-soft);
      font-size: 11px;
      font-variant-numeric: tabular-nums;
    }
    .nav-group {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 0 4px;
      border-left: 1px solid var(--br-border);
      border-right: 1px solid var(--br-border);
    }
    .nav-select {
      height: 28px;
      max-width: 160px;
      padding: 0 6px;
      border: 1px solid var(--br-border);
      border-radius: 6px;
      background: var(--br-bg-soft);
      font-size: 12px;
    }
    .status {
      padding: 0 8px 0 4px;
      font-size: 11px;
      color: var(--br-ok);
      white-space: nowrap;
    }

    .pin {
      position: fixed;
      pointer-events: auto;
      width: 24px;
      height: 24px;
      border-radius: 999px;
      border: 2px solid #ffffff;
      background: var(--br-accent);
      color: var(--br-accent-ink);
      font-size: 11px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      display: grid;
      place-items: center;
      cursor: pointer;
      box-shadow: 0 3px 10px rgba(0, 0, 0, 0.35);
      padding: 0;
    }
    .pin[data-active="true"] {
      transform: scale(1.12);
      box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.45), 0 3px 10px rgba(0, 0, 0, 0.35);
    }

    .popover, .drawer {
      pointer-events: auto;
      background: var(--br-bg);
      border: 1px solid var(--br-border);
      border-radius: 12px;
      box-shadow: var(--br-shadow);
    }
    .popover {
      position: fixed;
      width: min(320px, calc(100vw - 24px));
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .popover__head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      color: var(--br-muted);
    }
    .popover__sel {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    textarea {
      width: 100%;
      min-height: 76px;
      resize: vertical;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--br-border);
      background: var(--br-bg-soft);
      color: var(--br-text);
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 6px;
      flex-wrap: wrap;
    }
    .row--between { justify-content: space-between; }

    .drawer {
      position: fixed;
      top: 16px;
      right: 16px;
      bottom: 64px;
      width: min(360px, calc(100vw - 32px));
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .drawer__head {
      padding: 12px;
      border-bottom: 1px solid var(--br-border);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .drawer__title {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-weight: 600;
    }
    .filters {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
    }
    .pill {
      height: 24px;
      padding: 0 9px;
      border-radius: 999px;
      border: 1px solid var(--br-border);
      background: transparent;
      color: var(--br-muted);
      font-size: 11px;
      cursor: pointer;
    }
    .pill[aria-pressed="true"] {
      background: var(--br-bg-soft);
      color: var(--br-text);
      border-color: rgba(255, 255, 255, 0.28);
    }
    .drawer__list {
      flex: 1;
      overflow: auto;
      padding: 8px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .empty {
      padding: 24px 12px;
      text-align: center;
      color: var(--br-muted);
    }
    .item {
      padding: 10px;
      border-radius: 8px;
      border: 1px solid var(--br-border);
      background: var(--br-bg-soft);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .item__meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 11px;
      color: var(--br-muted);
    }
    .item__goto {
      text-align: left;
      border: 0;
      padding: 0;
      background: transparent;
      cursor: pointer;
      color: var(--br-text);
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .item__note {
      margin: 0;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .item__sel {
      font-size: 11px;
      color: var(--br-muted);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .replies {
      border-left: 2px solid var(--br-accent);
      padding-left: 8px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
      color: #d4d4d8;
    }
  `;

  function cssEscape(value) {
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(value);
    return String(value).replace(/[^a-zA-Z0-9_-]/g, (ch) => '\\' + ch);
  }

  function isUnique(selector) {
    try {
      return document.querySelectorAll(selector).length === 1;
    } catch {
      return false;
    }
  }

  function selectorFor(el) {
    if (!el || el.nodeType !== 1) return 'body';
    if (el.dataset && el.dataset.odId) {
      const sel = `[data-od-id="${cssEscape(el.dataset.odId)}"]`;
      if (isUnique(sel)) return sel;
    }
    if (el.dataset && el.dataset.testid) {
      const sel = `[data-testid="${cssEscape(el.dataset.testid)}"]`;
      if (isUnique(sel)) return sel;
    }
    if (el.id) {
      const sel = `#${cssEscape(el.id)}`;
      if (isUnique(sel)) return sel;
    }

    const parts = [];
    let cur = el;
    for (let depth = 0; cur && cur.nodeType === 1 && depth < 6; depth++) {
      const tag = cur.tagName.toLowerCase();
      if (tag === 'html') break;
      if (cur.id && depth > 0) {
        const anchor = `#${cssEscape(cur.id)}`;
        if (isUnique(anchor)) {
          parts.unshift(anchor);
          const candidate = parts.join(' > ');
          if (isUnique(candidate)) return candidate;
        }
      }
      let seg = tag;
      const classes = Array.from(cur.classList || []).filter((c) => c && c.length <= 40 && !/^(hover|focus|active|is-)/.test(c)).slice(0, 2);
      if (classes.length) seg += '.' + classes.map(cssEscape).join('.');
      const parent = cur.parentElement;
      if (parent) {
        const sameTag = Array.from(parent.children).filter((child) => child.tagName === cur.tagName);
        if (sameTag.length > 1) {
          seg += `:nth-of-type(${sameTag.indexOf(cur) + 1})`;
        }
      }
      parts.unshift(seg);
      const candidate = parts.join(' > ');
      if (isUnique(candidate)) return candidate;
      if (tag === 'body') break;
      cur = parent;
    }
    return parts.join(' > ') || el.tagName.toLowerCase();
  }

  function labelFor(el) {
    if (!el) return '';
    const aria = el.getAttribute('aria-label');
    if (aria) return aria.trim().slice(0, 80);
    const tag = el.tagName.toLowerCase();
    const cls = Array.from(el.classList || []).slice(0, 2).map((c) => `.${c}`).join('');
    return `${tag}${el.id ? '#' + el.id : cls}`;
  }

  function textFor(el) {
    if (!el) return '';
    return String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  }

  function clampBox(x, y, width, height) {
    const pad = 12;
    const maxX = Math.max(pad, window.innerWidth - width - pad);
    const maxY = Math.max(pad, window.innerHeight - height - pad);
    return {
      left: Math.min(Math.max(pad, x), maxX),
      top: Math.min(Math.max(pad, y), maxY),
    };
  }

  function normalizeRoute(p) {
    const raw = String(p || '/').split('?')[0].split('#')[0] || '/';
    return /^\/(?:index\.html?)?$/i.test(raw) ? '/' : raw;
  }

  function currentRoute() {
    return normalizeRoute(window.location.pathname);
  }

  function pageHref(page) {
    const clean = String(page || '').replace(/^\/+/, '');
    return !clean || /^index\.html?$/i.test(clean) ? '/' : '/' + clean;
  }

  function formatMarkdown(comments) {
    return comments.map((c, idx) => {
      const box = c.box ? ` (${c.box.width}×${c.box.height})` : '';
      const vp = c.viewport ? ` @ ${c.viewport.width}×${c.viewport.height}` : '';
      const grp = Array.isArray(c.group) && c.group.length > 1 ? ` (+${c.group.length - 1} more)` : '';
      return `${idx + 1}. [${c.id}] ${c.page}${vp} — \`${c.selector}\`${grp}${box}\n   ${c.text}`;
    }).join('\n\n');
  }

  class BaselineReviewOverlay extends HTMLElement {
    connectedCallback() {
      if (this._mounted) return;
      this._mounted = true;

      const isFramed = (() => {
        try { return window.self !== window.top; } catch { return true; }
      })();

      this.state = {
        pickMode: false,
        drawerOpen: false,
        filter: 'open',
        allPages: false,
        revision: -1,
        comments: [],
        pages: [],
        activeId: null,
        draft: null,
        hoverEl: null,
        selected: [],
      };

      const shadow = this.attachShadow({ mode: 'open' });
      let adopted = false;
      try {
        if (typeof CSSStyleSheet !== 'undefined' && 'adoptedStyleSheets' in shadow) {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(CSS);
          shadow.adoptedStyleSheets = [sheet];
          adopted = true;
        }
      } catch {
        adopted = false;
      }

      shadow.innerHTML = `${adopted ? '' : `<style>${CSS}</style>`}
        <div class="select-boxes"></div>
        <div class="hover-box" hidden></div>
        <div class="hover-tip" hidden></div>
        <div class="flash-box" hidden></div>
        <div class="pins"></div>
        <div class="popover thread" role="dialog" aria-label="Comment thread" hidden></div>
        <form class="popover composer" role="dialog" aria-label="Add review comment" hidden>
          <div class="popover__head">
            <span class="popover__sel" data-composer-target></span>
            <span>Enter saves · Esc cancels</span>
          </div>
          <textarea placeholder="Write what should change..." aria-label="Comment text"></textarea>
          <div class="row">
            <button type="button" class="btn btn--ghost" data-act="cancel-compose">Cancel</button>
            <button type="submit" class="btn btn--primary">Save comment</button>
          </div>
        </form>
        <aside class="drawer" role="dialog" aria-label="Review comments" hidden>
          <div class="drawer__head">
            <div class="drawer__title">
              <span>Review comments</span>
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
        <div class="select-bar" hidden>
          <span data-sel-count>0 selected</span>
          <button type="button" class="btn btn--primary" data-act="comment-group">Comment</button>
          <button type="button" class="btn btn--ghost" data-act="clear-select">Clear</button>
        </div>
        <nav class="toolbar" aria-label="Review controls">
          <span class="status" role="status" hidden></span>
          <button type="button" class="btn" data-act="pick" aria-pressed="false" title="Click element or Shift+click multiple (c)">Comment</button>
          <div class="nav-group" data-vp ${isFramed ? 'hidden' : ''} role="group" aria-label="Preview width">
            <button type="button" class="btn" data-act="vp" data-w="1440">1440</button>
            <button type="button" class="btn" data-act="vp" data-w="768">768</button>
            <button type="button" class="btn" data-act="vp" data-w="390">390</button>
          </div>
          <div class="nav-group" data-nav hidden>
            <button type="button" class="btn btn--icon" data-act="prev" aria-label="Previous page">‹</button>
            <select class="nav-select" aria-label="Select page or version"></select>
            <button type="button" class="btn btn--icon" data-act="next" aria-label="Next page">›</button>
          </div>
          <button type="button" class="btn" data-act="drawer" aria-expanded="false">
            Notes <span class="badge" data-count>0</span>
          </button>
          <button type="button" class="btn" data-act="copy">Copy</button>
          <button type="button" class="btn btn--primary" data-act="send">Send</button>
        </nav>
      `;

      this.els = {
        selectBoxes: shadow.querySelector('.select-boxes'),
        selectBar: shadow.querySelector('.select-bar'),
        selectCount: shadow.querySelector('[data-sel-count]'),
        hoverBox: shadow.querySelector('.hover-box'),
        hoverTip: shadow.querySelector('.hover-tip'),
        flashBox: shadow.querySelector('.flash-box'),
        pins: shadow.querySelector('.pins'),
        thread: shadow.querySelector('.thread'),
        composer: shadow.querySelector('.composer'),
        composerTarget: shadow.querySelector('[data-composer-target]'),
        textarea: shadow.querySelector('.composer textarea'),
        drawer: shadow.querySelector('.drawer'),
        drawerList: shadow.querySelector('.drawer__list'),
        status: shadow.querySelector('.status'),
        pickBtn: shadow.querySelector('[data-act="pick"]'),
        navGroup: shadow.querySelector('[data-nav]'),
        navSelect: shadow.querySelector('.nav-select'),
        drawerBtn: shadow.querySelector('[data-act="drawer"]'),
        countBadge: shadow.querySelector('[data-count]'),
        scopeBtn: shadow.querySelector('[data-act="toggle-scope"]'),
      };

      this._raf = 0;
      this._flashTimer = 0;
      this._statusTimer = 0;
      this._bindEvents(shadow);
      this._loadPages();
      this._refresh(true);
      this._pollTimer = window.setInterval(() => {
        if (document.visibilityState === 'visible') this._refresh(false);
      }, 2500);
    }

    disconnectedCallback() {
      window.clearInterval(this._pollTimer);
      window.cancelAnimationFrame(this._raf);
      if (this._cleanupGlobal) this._cleanupGlobal();
    }

    _notify(message) {
      clearTimeout(this._statusTimer);
      this.els.status.textContent = message;
      this.els.status.hidden = false;
      this._statusTimer = window.setTimeout(() => {
        this.els.status.hidden = true;
      }, 1800);
    }

    _scheduleLayout() {
      if (this._raf) return;
      this._raf = window.requestAnimationFrame(() => {
        this._raf = 0;
        this._layoutPins();
        this._layoutSelections();
        if (this.state.pickMode && this.state.hoverEl) this._updateHover();
      });
    }

    _bindEvents(shadow) {
      shadow.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target.closest('[data-act], [data-filter], .pin, .item__goto') : null;
        if (!target) return;
        const act = target.dataset.act;
        if (act === 'pick') return this._setPickMode(!this.state.pickMode);
        if (act === 'vp') return window.location.assign(`/__review/shell?path=${encodeURIComponent(currentRoute())}&w=${encodeURIComponent(target.dataset.w)}`);
        if (act === 'comment-group') return this._openGroupComposer();
        if (act === 'clear-select') return this._clearSelection();
        if (act === 'drawer') return this._setDrawer(!this.state.drawerOpen);
        if (act === 'close-drawer') return this._setDrawer(false);
        if (act === 'cancel-compose') return this._closeComposer();
        if (act === 'copy') return this._copyOpen();
        if (act === 'send') return this._sendFeedback();
        if (act === 'prev') return this._stepPage(-1);
        if (act === 'next') return this._stepPage(1);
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

      this.els.textarea.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
          event.preventDefault();
          this._submitDraft();
        }
      });

      const onPointerMove = (event) => {
        if (!this.state.pickMode) return;
        if (event.composedPath().includes(this)) {
          this.state.hoverEl = null;
          this.els.hoverBox.hidden = true;
          this.els.hoverTip.hidden = true;
          return;
        }
        const el = document.elementFromPoint(event.clientX, event.clientY);
        if (!el || el === this || this.contains(el)) return;
        this.state.hoverEl = el;
        this._updateHover();
      };

      const onClickCapture = (event) => {
        if (!this.state.pickMode) return;
        if (event.composedPath().includes(this)) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        const el = document.elementFromPoint(event.clientX, event.clientY) || (event.target instanceof Element ? event.target : null);
        if (!el || el === this || this.contains(el)) return;
        if (event.shiftKey) {
          this._toggleSelection(el);
          return;
        }
        if (this.state.selected.length > 0) {
          if (!this.state.selected.includes(el)) this._toggleSelection(el);
          this._openGroupComposer(event.clientX, event.clientY);
          return;
        }
        this._openComposer(el, event.clientX, event.clientY);
      };

      const onKeyDown = (event) => {
        const active = document.activeElement;
        const inShadowInput = this.shadowRoot && this.shadowRoot.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(this.shadowRoot.activeElement.tagName);
        const typing = inShadowInput || (active && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)));
        if (event.key === 'Escape') {
          if (!this.els.composer.hidden) {
            event.preventDefault();
            return this._closeComposer();
          }
          if (this.state.activeId) {
            event.preventDefault();
            this.state.activeId = null;
            return this._renderThread();
          }
          if (this.state.drawerOpen) {
            event.preventDefault();
            return this._setDrawer(false);
          }
          if (this.state.selected.length) {
            event.preventDefault();
            return this._clearSelection();
          }
          if (this.state.pickMode) {
            event.preventDefault();
            return this._setPickMode(false);
          }
          return;
        }
        if (!typing && event.key === 'Enter' && this.state.pickMode && this.state.selected.length && this.els.composer.hidden) {
          event.preventDefault();
          return this._openGroupComposer();
        }
        if (!typing && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'c') {
          event.preventDefault();
          this._setPickMode(!this.state.pickMode);
        }
      };

      const onScrollOrResize = () => this._scheduleLayout();
      const onRouteChange = () => {
        this.state.activeId = null;
        this._closeComposer();
        this._renderAll();
      };

      window.addEventListener('pointermove', onPointerMove, true);
      window.addEventListener('click', onClickCapture, true);
      window.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('scroll', onScrollOrResize, { capture: true, passive: true });
      window.addEventListener('resize', onScrollOrResize, { passive: true });
      window.addEventListener('popstate', onRouteChange);
      document.addEventListener('astro:page-load', onRouteChange);

      let ro = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(onScrollOrResize);
        ro.observe(document.documentElement);
      }

      this._cleanupGlobal = () => {
        window.removeEventListener('pointermove', onPointerMove, true);
        window.removeEventListener('click', onClickCapture, true);
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('scroll', onScrollOrResize, true);
        window.removeEventListener('resize', onScrollOrResize);
        window.removeEventListener('popstate', onRouteChange);
        document.removeEventListener('astro:page-load', onRouteChange);
        if (ro) ro.disconnect();
      };
    }

    _setPickMode(on) {
      this.state.pickMode = Boolean(on);
      this.els.pickBtn.setAttribute('aria-pressed', String(this.state.pickMode));
      if (!this.state.pickMode) {
        this.state.hoverEl = null;
        this.els.hoverBox.hidden = true;
        this.els.hoverTip.hidden = true;
        this._clearSelection();
      }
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

    _openGroupComposer(clientX, clientY) {
      const els = this.state.selected.filter((el) => el && el.isConnected);
      if (!els.length) return;
      if (els.length === 1) {
        const r = els[0].getBoundingClientRect();
        return this._openComposer(els[0], clientX ?? r.left, clientY ?? r.bottom);
      }
      const group = els.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          selector: selectorFor(el),
          label: labelFor(el),
          elementText: textFor(el),
          box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
        };
      });
      const minX = Math.min(...group.map((g) => g.box.x));
      const minY = Math.min(...group.map((g) => g.box.y));
      const maxR = Math.max(...group.map((g) => g.box.x + g.box.width));
      const maxB = Math.max(...group.map((g) => g.box.y + g.box.height));
      const unionBox = { x: minX, y: minY, width: maxR - minX, height: maxB - minY };
      this.state.draft = {
        page: currentRoute(),
        selector: group[0].selector,
        tag: 'group',
        label: `${group.length} elements`,
        elementText: group.map((g) => g.label).join(', ').slice(0, 140),
        viewport: { width: window.innerWidth, height: window.innerHeight },
        box: unionBox,
        group,
      };
      this.els.composerTarget.textContent = `${group[0].selector} (+${group.length - 1} more)`;
      this.els.textarea.value = '';
      const pos = clampBox((clientX ?? minX) + 8, (clientY ?? maxB) + 8, 320, 170);
      this.els.composer.style.left = `${pos.left}px`;
      this.els.composer.style.top = `${pos.top}px`;
      this.els.composer.hidden = false;
      this._setPickMode(false);
      window.setTimeout(() => this.els.textarea.focus(), 0);
    }

    _setDrawer(open) {
      this.state.drawerOpen = Boolean(open);
      this.els.drawer.hidden = !this.state.drawerOpen;
      this.els.drawerBtn.setAttribute('aria-expanded', String(this.state.drawerOpen));
      if (this.state.drawerOpen) this._renderDrawer();
    }

    _updateHover() {
      const el = this.state.hoverEl;
      if (!el || !el.isConnected) {
        this.els.hoverBox.hidden = true;
        this.els.hoverTip.hidden = true;
        return;
      }
      const r = el.getBoundingClientRect();
      this.els.hoverBox.hidden = false;
      this.els.hoverBox.style.left = `${r.left}px`;
      this.els.hoverBox.style.top = `${r.top}px`;
      this.els.hoverBox.style.width = `${r.width}px`;
      this.els.hoverBox.style.height = `${r.height}px`;

      this.els.hoverTip.textContent = labelFor(el);
      this.els.hoverTip.hidden = false;
      const tipPos = clampBox(r.left, r.top - 26 < 8 ? r.bottom + 6 : r.top - 26, 260, 24);
      this.els.hoverTip.style.left = `${tipPos.left}px`;
      this.els.hoverTip.style.top = `${tipPos.top}px`;
    }

    _openComposer(el, clientX, clientY) {
      const r = el.getBoundingClientRect();
      const selector = selectorFor(el);
      this.state.draft = {
        page: currentRoute(),
        selector,
        tag: el.tagName.toLowerCase(),
        label: labelFor(el),
        elementText: textFor(el),
        viewport: { width: window.innerWidth, height: window.innerHeight },
        box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
      };
      this.els.composerTarget.textContent = selector;
      this.els.textarea.value = '';
      const pos = clampBox(clientX + 8, clientY + 8, 320, 170);
      this.els.composer.style.left = `${pos.left}px`;
      this.els.composer.style.top = `${pos.top}px`;
      this.els.composer.hidden = false;
      this._setPickMode(false);
      window.setTimeout(() => this.els.textarea.focus(), 0);
    }

    _closeComposer() {
      this.state.draft = null;
      this.els.composer.hidden = true;
      this.els.textarea.value = '';
    }

    async _submitDraft() {
      const text = this.els.textarea.value.trim();
      if (!text || !this.state.draft) return;
      const payload = { ...this.state.draft, text };
      const res = await fetch('/__review/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return this._notify('Save failed');
      const data = await res.json();
      this._closeComposer();
      if (data.store) this._applyStore(data.store);
      else await this._refresh(true);
      this._notify('Saved');
    }

    async _setStatus(id, status) {
      const res = await fetch(`/__review/comments/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) return this._notify('Update failed');
      const data = await res.json();
      if (status === 'resolved' && this.state.activeId === id) this.state.activeId = null;
      if (data.store) this._applyStore(data.store);
      else await this._refresh(true);
    }

    async _deleteComment(id) {
      const res = await fetch(`/__review/comments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
      });
      if (!res.ok) return this._notify('Delete failed');
      const data = await res.json();
      if (this.state.activeId === id) this.state.activeId = null;
      if (data.store) this._applyStore(data.store);
      else await this._refresh(true);
    }

    async _copyOpen() {
      const open = this.state.comments.filter((c) => c.status !== 'resolved');
      if (!open.length) return this._notify('No open comments');
      const md = formatMarkdown(open);
      try {
        await navigator.clipboard.writeText(md);
        this._notify(`Copied ${open.length}`);
      } catch {
        this._notify('Clipboard unavailable');
      }
    }

    async _sendFeedback() {
      const res = await fetch('/__review/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ page: currentRoute() }),
      });
      if (!res.ok) return this._notify('Send failed');
      const data = await res.json();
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

    async _refresh(force) {
      try {
        const res = await fetch('/__review/comments', { cache: 'no-store' });
        if (!res.ok) return;
        const store = await res.json();
        if (force || store.revision !== this.state.revision) {
          this._applyStore(store);
        }
      } catch {}
    }

    _applyStore(store) {
      this.state.revision = store.revision ?? 0;
      this.state.comments = Array.isArray(store.comments) ? store.comments : [];
      this._renderAll();
    }

    _routeComments() {
      const route = currentRoute();
      return this.state.comments.filter((c) => normalizeRoute(c.page) === route);
    }

    _renderAll() {
      const openCount = this.state.comments.filter((c) => c.status !== 'resolved').length;
      this.els.countBadge.textContent = String(openCount);
      this._renderPins();
      this._renderThread();
      if (this.state.drawerOpen) this._renderDrawer();
    }

    _renderPins() {
      this.els.pins.innerHTML = '';
      const open = this._routeComments().filter((c) => c.status !== 'resolved');
      open.forEach((comment, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pin';
        btn.dataset.id = comment.id;
        btn.textContent = String(idx + 1);
        btn.setAttribute('aria-label', `Comment ${idx + 1}: ${comment.text}`);
        btn.dataset.active = String(this.state.activeId === comment.id);
        this.els.pins.appendChild(btn);
      });
      this._layoutPins();
    }

    _layoutPins() {
      const pins = this.els.pins.querySelectorAll('.pin');
      for (const pin of pins) {
        const comment = this.state.comments.find((c) => c.id === pin.dataset.id);
        if (!comment) { pin.hidden = true; continue; }
        let target = null;
        try { target = document.querySelector(comment.selector); } catch {}
        if (!target) { pin.hidden = true; continue; }
        const r = target.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) { pin.hidden = true; continue; }
        const left = Math.min(Math.max(6, r.right - 12), window.innerWidth - 30);
        const top = Math.min(Math.max(6, r.top - 10), window.innerHeight - 30);
        pin.hidden = false;
        pin.style.left = `${left}px`;
        pin.style.top = `${top}px`;
        pin.dataset.active = String(this.state.activeId === comment.id);
      }
      if (this.state.activeId) this._positionThread();
    }

    _renderThread() {
      const comment = this.state.comments.find((c) => c.id === this.state.activeId);
      if (!comment) {
        this.els.thread.hidden = true;
        this.els.thread.innerHTML = '';
        return;
      }
      this.els.thread.innerHTML = '';
      const head = document.createElement('div');
      head.className = 'popover__head';
      const sel = document.createElement('span');
      sel.className = 'popover__sel';
      const groupNote = Array.isArray(comment.group) && comment.group.length > 1 ? ` (+${comment.group.length - 1} more)` : '';
      sel.textContent = `${comment.id} · ${comment.selector}${groupNote}`;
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
      this.els.thread.append(head, note);

      if (Array.isArray(comment.replies) && comment.replies.length) {
        const list = document.createElement('div');
        list.className = 'replies';
        for (const reply of comment.replies) {
          const line = document.createElement('div');
          line.textContent = `${reply.author || 'agent'}: ${reply.text}`;
          list.appendChild(line);
        }
        this.els.thread.appendChild(list);
      }

      const actions = document.createElement('div');
      actions.className = 'row row--between';
      const vp = document.createElement('span');
      vp.style.fontSize = '11px';
      vp.style.color = 'var(--br-muted)';
      vp.textContent = comment.viewport ? `${comment.viewport.width}×${comment.viewport.height}` : '';

      const btns = document.createElement('div');
      btns.className = 'row';
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn--danger';
      del.dataset.act = 'delete';
      del.dataset.id = comment.id;
      del.textContent = 'Delete';

      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'btn btn--primary';
      toggle.dataset.act = comment.status === 'resolved' ? 'reopen' : 'resolve';
      toggle.dataset.id = comment.id;
      toggle.textContent = comment.status === 'resolved' ? 'Reopen' : 'Resolve';

      btns.append(del, toggle);
      actions.append(vp, btns);
      this.els.thread.appendChild(actions);
      this.els.thread.hidden = false;
      this._positionThread();
    }

    _positionThread() {
      const pin = this.els.pins.querySelector(`.pin[data-id="${cssEscape(this.state.activeId)}"]`);
      if (!pin || pin.hidden) {
        const pos = clampBox(window.innerWidth - 340, 24, 320, 180);
        this.els.thread.style.left = `${pos.left}px`;
        this.els.thread.style.top = `${pos.top}px`;
        return;
      }
      const r = pin.getBoundingClientRect();
      const pos = clampBox(r.left - 140, r.bottom + 8, 320, 180);
      this.els.thread.style.left = `${pos.left}px`;
      this.els.thread.style.top = `${pos.top}px`;
    }

    _renderDrawer() {
      const route = currentRoute();
      const filtered = this.state.comments.filter((c) => {
        if (!this.state.allPages && normalizeRoute(c.page) !== route) return false;
        if (this.state.filter === 'open') return c.status !== 'resolved';
        if (this.state.filter === 'resolved') return c.status === 'resolved';
        return true;
      });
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
        left.textContent = `${comment.id} · ${comment.status}`;
        const right = document.createElement('span');
        right.textContent = `${comment.page}${comment.viewport ? ` · ${comment.viewport.width}px` : ''}`;
        meta.append(left, right);

        const goto = document.createElement('button');
        goto.type = 'button';
        goto.className = 'item__goto';
        goto.dataset.id = comment.id;

        const note = document.createElement('p');
        note.className = 'item__note';
        note.textContent = comment.text;
        const sel = document.createElement('span');
        sel.className = 'item__sel';
        const grp = Array.isArray(comment.group) && comment.group.length > 1 ? ` (+${comment.group.length - 1} elements)` : '';
        sel.textContent = `${comment.selector}${grp}${comment.elementText ? ` — ${comment.elementText}` : ''}`;
        goto.append(note, sel);

        card.append(meta, goto);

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
        toggle.dataset.act = comment.status === 'resolved' ? 'reopen' : 'resolve';
        toggle.dataset.id = comment.id;
        toggle.textContent = comment.status === 'resolved' ? 'Reopen' : 'Resolve';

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
      let target = null;
      try { target = document.querySelector(comment.selector); } catch {}
      if (!target) return this._notify('Element not on page');
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      this.state.activeId = comment.status === 'resolved' ? null : comment.id;
      this._layoutPins();
      if (this.state.activeId) this._renderThread();
      window.setTimeout(() => {
        const r = target.getBoundingClientRect();
        this.els.flashBox.style.left = `${r.left}px`;
        this.els.flashBox.style.top = `${r.top}px`;
        this.els.flashBox.style.width = `${r.width}px`;
        this.els.flashBox.style.height = `${r.height}px`;
        this.els.flashBox.hidden = false;
        clearTimeout(this._flashTimer);
        this._flashTimer = window.setTimeout(() => {
          this.els.flashBox.hidden = true;
        }, 1200);
      }, 220);
    }
  }

  if (typeof customElements !== 'undefined' && !customElements.get('baseline-review-overlay')) {
    customElements.define('baseline-review-overlay', BaselineReviewOverlay);
  }
  const el = document.createElement('baseline-review-overlay');
  el.setAttribute('data-baseline-review', '');
  (document.documentElement || document.body).appendChild(el);
})();
