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
      --br-bg: rgba(20, 20, 23, 0.92);
      --br-bg-solid: #18181b;
      --br-bg-elevated: #232329;
      --br-bg-soft: rgba(255, 255, 255, 0.08);
      --br-border: rgba(255, 255, 255, 0.14);
      --br-text: #f4f4f5;
      --br-muted: #a1a1aa;
      --br-accent: #f59e0b;
      --br-accent-ink: #18181b;
      --br-danger: #fca5a5;
      --br-ok: #4ade80;
      --br-shadow: 0 14px 36px rgba(0, 0, 0, 0.44), 0 2px 10px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      --br-toolbar-h: 42px;
    }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    button, select, textarea { font: inherit; color: inherit; }
    svg { width: 14px; height: 14px; flex: 0 0 auto; pointer-events: none; }

    .hover-box, .flash-box, .select-box, .target-box {
      position: fixed;
      pointer-events: none;
      border-radius: 5px;
    }
    .hover-box {
      border: 2px solid var(--br-accent);
      background: rgba(245, 158, 11, 0.09);
      box-shadow: 0 0 0 1px rgba(24, 24, 27, 0.35);
    }
    .select-box {
      border: 2px dashed var(--br-accent);
      background: rgba(245, 158, 11, 0.13);
    }
    .target-box {
      border: 2px solid rgba(245, 158, 11, 0.9);
      background: rgba(245, 158, 11, 0.1);
    }
    .hover-tip {
      position: fixed;
      pointer-events: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: var(--br-bg-solid);
      color: var(--br-text);
      border: 1px solid var(--br-border);
      border-radius: 7px;
      padding: 3px 8px;
      font-size: 11px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      max-width: min(340px, calc(100vw - 24px));
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      box-shadow: var(--br-shadow);
    }
    .hover-tip__dim { color: var(--br-muted); font-variant-numeric: tabular-nums; }
    .flash-box {
      border: 2px solid var(--br-accent);
      background: rgba(245, 158, 11, 0.16);
      box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.25);
    }
    .pick-hint {
      position: fixed;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      max-width: calc(100vw - 24px);
      pointer-events: none;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--br-bg);
      backdrop-filter: blur(14px) saturate(160%);
      border: 1px solid rgba(245, 158, 11, 0.45);
      color: var(--br-text);
      font-size: 12px;
      text-align: center;
      box-shadow: var(--br-shadow);
    }
    .pick-hint__dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      background: var(--br-accent);
      flex: 0 0 auto;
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
      gap: 3px;
      padding: 5px;
      background: var(--br-bg);
      backdrop-filter: blur(14px) saturate(160%);
      border: 1px solid var(--br-border);
      border-radius: 20px;
      box-shadow: var(--br-shadow);
    }
    .collapsed-pill {
      position: fixed;
      right: 12px;
      bottom: 12px;
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 34px;
      padding: 0 11px;
      border-radius: 999px;
      background: var(--br-bg);
      backdrop-filter: blur(14px) saturate(160%);
      border: 1px solid var(--br-border);
      color: var(--br-text);
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      box-shadow: var(--br-shadow);
    }
    .collapsed-pill:hover { background: var(--br-bg-elevated); }
    .select-bar {
      position: fixed;
      right: 12px;
      bottom: calc(var(--br-toolbar-h, 42px) + 20px);
      max-width: calc(100vw - 24px);
      pointer-events: auto;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      padding: 5px 8px;
      background: var(--br-bg);
      backdrop-filter: blur(14px) saturate(160%);
      border: 1px solid var(--br-accent);
      border-radius: 999px;
      box-shadow: var(--br-shadow);
      font-size: 12px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 30px;
      padding: 0 10px;
      border: 1px solid transparent;
      border-radius: 999px;
      background: transparent;
      color: var(--br-text);
      cursor: pointer;
      white-space: nowrap;
    }
    .btn:hover { background: var(--br-bg-soft); }
    .btn:focus-visible, .collapsed-pill:focus-visible, select:focus-visible, textarea:focus-visible {
      outline: 2px solid var(--br-accent);
      outline-offset: 2px;
    }
    .btn[aria-pressed="true"] {
      background: var(--br-accent);
      color: var(--br-accent-ink);
      font-weight: 600;
    }
    .toolbar[data-has-selection="true"] [data-act="pick"] {
      background: rgba(245, 158, 11, 0.14);
      color: #fcd34d;
      border-color: rgba(245, 158, 11, 0.55);
    }
    .btn--primary {
      background: var(--br-accent);
      color: var(--br-accent-ink);
      font-weight: 600;
    }
    .btn--primary:hover { filter: brightness(1.06); background: var(--br-accent); }
    .btn--ghost {
      background: rgba(255, 255, 255, 0.08);
      border-color: rgba(255, 255, 255, 0.16);
      color: var(--br-text);
    }
    .btn--ghost:hover {
      background: rgba(255, 255, 255, 0.15);
      border-color: rgba(255, 255, 255, 0.28);
    }
    .btn--danger { color: var(--br-danger); }
    .btn--danger:hover { background: rgba(239, 68, 68, 0.14); }
    .btn--icon { width: 28px; padding: 0; justify-content: center; }

    @media (prefers-reduced-motion: no-preference) {
      .btn, .pill, .pin, .flash-box {
        transition: background-color 140ms ease, border-color 140ms ease, transform 140ms ease, opacity 200ms ease;
      }
    }

    .badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.12);
      font-size: 11px;
      font-variant-numeric: tabular-nums;
    }
    .btn[aria-pressed="true"] .badge, .btn--primary .badge {
      background: rgba(24, 24, 27, 0.18);
      color: var(--br-accent-ink);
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
      max-width: 150px;
      padding: 0 6px;
      border: 1px solid var(--br-border);
      border-radius: 6px;
      background: var(--br-bg-elevated);
      font-size: 12px;
    }
    .status {
      padding: 0 8px 0 6px;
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
    .pin:hover { transform: scale(1.08); }
    .pin[data-active="true"] {
      transform: scale(1.14);
      box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.45), 0 3px 10px rgba(0, 0, 0, 0.35);
    }

    .popover, .drawer {
      pointer-events: auto;
      background: var(--br-bg);
      backdrop-filter: blur(14px) saturate(160%);
      border: 1px solid var(--br-border);
      border-radius: 14px;
      box-shadow: var(--br-shadow);
    }
    .popover {
      position: fixed;
      width: min(332px, calc(100vw - 24px));
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 9px;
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
    .group-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .group-chip {
      max-width: 100%;
      padding: 2px 7px;
      border-radius: 6px;
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(255, 255, 255, 0.11);
      color: #d4d4d8;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    textarea {
      width: 100%;
      min-height: 78px;
      resize: vertical;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--br-border);
      background: var(--br-bg-elevated);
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
      top: 14px;
      right: 12px;
      bottom: calc(var(--br-toolbar-h, 42px) + 22px);
      width: min(364px, calc(100vw - 24px));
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
      background: var(--br-bg-elevated);
      color: var(--br-text);
      border-color: rgba(255, 255, 255, 0.3);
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
      border-radius: 10px;
      border: 1px solid var(--br-border);
      background: var(--br-bg-elevated);
      display: flex;
      flex-direction: column;
      gap: 7px;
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

    @media (max-width: 640px) {
      [data-vp] { display: none !important; }
    }
    @media (max-width: 520px) {
      .toolbar {
        left: 12px;
        right: 12px;
        justify-content: center;
        gap: 2px;
        padding: 4px;
        border-radius: 16px;
      }
      .btn { padding: 0 8px; height: 28px; font-size: 12px; }
      .select-bar { left: 12px; right: 12px; justify-content: center; }
      .pick-hint { font-size: 11px; border-radius: 12px; width: max-content; max-width: calc(100vw - 24px); padding: 5px 10px; line-height: 1.35; }
      .pick-hint__dot { align-self: flex-start; margin-top: 4px; }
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

  function clampBox(x, y, width, height, bottomClearance = 16) {
    const pad = 12;
    const maxX = Math.max(pad, window.innerWidth - width - pad);
    const maxY = Math.max(pad, window.innerHeight - height - Math.max(pad, bottomClearance));
    return {
      left: Math.min(Math.max(pad, x), maxX),
      top: Math.min(Math.max(pad, y), maxY),
    };
  }

  const ICONS = {
    comment: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3.5A1.5 1.5 0 0 1 4.5 2h7A1.5 1.5 0 0 1 13 3.5v6A1.5 1.5 0 0 1 11.5 11H7l-3 2.5V11h-.5A1.5 1.5 0 0 1 2 9.5v-6Z"/></svg>',
    notes: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 4h10M3 8h10M3 12h6"/></svg>',
    copy: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V3.5A1 1 0 0 0 9.5 2.5h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/></svg>',
    send: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 2.5 7 9M13.5 2.5l-4 11-2.5-4.5L2.5 6.5l11-4Z"/></svg>',
    collapse: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 6 3 3 3-3M4 11.5h8"/></svg>',
    expand: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 10 3-3 3 3"/></svg>',
  };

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
        collapsed: false,
        filter: 'open',
        allPages: false,
        revision: -1,
        comments: [],
        pages: [],
        activeId: null,
        draft: null,
        draftEls: [],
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
        <div class="target-boxes"></div>
        <div class="select-boxes"></div>
        <div class="hover-box" hidden></div>
        <div class="hover-tip" hidden></div>
        <div class="flash-box" hidden></div>
        <div class="pick-hint" hidden><span class="pick-hint__dot" aria-hidden="true"></span><span>Click to select · Shift+click multi · Esc exits</span></div>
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
        <button type="button" class="collapsed-pill" data-act="expand" aria-label="Expand review bar" hidden>
          ${ICONS.comment}
          <span>Review</span>
          <span class="badge" data-collapsed-count hidden>0</span>
          ${ICONS.expand}
        </button>
        <nav class="toolbar" aria-label="Review controls">
          <span class="status" role="status" hidden></span>
          <button type="button" class="btn" data-act="pick" aria-pressed="false" title="Click element or Shift+click multiple (c)">${ICONS.comment}<span>Comment</span></button>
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
            ${ICONS.notes}<span>Notes</span> <span class="badge" data-count>0</span>
          </button>
          <button type="button" class="btn" data-act="copy">${ICONS.copy}<span>Copy</span></button>
          <button type="button" class="btn" data-act="send">${ICONS.send}<span>Send</span></button>
          <button type="button" class="btn btn--icon" data-act="collapse" aria-label="Collapse review bar" title="Collapse review bar">${ICONS.collapse}</button>
        </nav>
      `;

      this.els = {
        targetBoxes: shadow.querySelector('.target-boxes'),
        selectBoxes: shadow.querySelector('.select-boxes'),
        selectBar: shadow.querySelector('.select-bar'),
        selectCount: shadow.querySelector('[data-sel-count]'),
        pickHint: shadow.querySelector('.pick-hint'),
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
        toolbar: shadow.querySelector('.toolbar'),
        collapsedPill: shadow.querySelector('.collapsed-pill'),
        collapsedCount: shadow.querySelector('[data-collapsed-count]'),
        status: shadow.querySelector('.status'),
        pickBtn: shadow.querySelector('[data-act="pick"]'),
        navGroup: shadow.querySelector('[data-nav]'),
        navSelect: shadow.querySelector('.nav-select'),
        drawerBtn: shadow.querySelector('[data-act="drawer"]'),
        sendBtn: shadow.querySelector('[data-act="send"]'),
        countBadge: shadow.querySelector('[data-count]'),
        scopeBtn: shadow.querySelector('[data-act="toggle-scope"]'),
      };

      this._raf = 0;
      this._jumpRaf = 0;
      this._flashTimer = 0;
      this._statusTimer = 0;
      this._pickStyleEl = null;
      this._bindEvents(shadow);
      this._loadPages();
      this._syncToolbarHeight();
      this._refresh(true);
      this._pollTimer = window.setInterval(() => {
        if (document.visibilityState === 'visible') this._refresh(false);
      }, 2500);
    }

    disconnectedCallback() {
      window.clearInterval(this._pollTimer);
      window.cancelAnimationFrame(this._raf);
      window.cancelAnimationFrame(this._jumpRaf);
      this._setPickStylesheet(false);
      if (this._cleanupGlobal) this._cleanupGlobal();
    }

    _syncToolbarHeight() {
      const activeBar = this.state?.collapsed ? this.els?.collapsedPill : this.els?.toolbar;
      const h = activeBar ? Math.max(34, Math.round(activeBar.getBoundingClientRect().height)) : 42;
      this.style.setProperty('--br-toolbar-h', `${h}px`);
      return h;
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

    _pickTargetAt(x, y, fallback) {
      const el = document.elementFromPoint(x, y) || (fallback instanceof Element ? fallback : null);
      if (!el || el === this || this.contains(el)) return null;
      if (el === document.documentElement || el === document.body) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      return el;
    }

    _notify(message) {
      clearTimeout(this._statusTimer);
      this.els.status.textContent = message;
      this.els.status.hidden = false;
      this._syncToolbarHeight();
      this._statusTimer = window.setTimeout(() => {
        this.els.status.hidden = true;
        this._syncToolbarHeight();
      }, 1800);
    }

    _scheduleLayout() {
      if (this._raf) return;
      this._raf = window.requestAnimationFrame(() => {
        this._raf = 0;
        this._syncToolbarHeight();
        this._layoutPins();
        this._layoutSelections();
        this._layoutTargetBoxes();
        if (this.state.pickMode && this.state.hoverEl) this._updateHover();
      });
    }

    _setCollapsed(collapsed) {
      this.state.collapsed = Boolean(collapsed);
      this.els.toolbar.hidden = this.state.collapsed;
      this.els.collapsedPill.hidden = !this.state.collapsed;
      if (this.state.collapsed && this.state.pickMode) this._setPickMode(false);
      this._syncToolbarHeight();
    }

    _bindEvents(shadow) {
      shadow.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target.closest('[data-act], [data-filter], .pin, .item__goto') : null;
        if (!target) return;
        const act = target.dataset.act;
        if (act === 'pick') return this._setPickMode(!this.state.pickMode);
        if (act === 'collapse') return this._setCollapsed(true);
        if (act === 'expand') return this._setCollapsed(false);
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
        const el = this._pickTargetAt(event.clientX, event.clientY, null);
        this.state.hoverEl = el;
        this._updateHover();
      };

      const onPointerDownCapture = (event) => {
        if (!this.state.pickMode) return;
        if (event.composedPath().includes(this)) return;
        event.preventDefault();
        try { window.getSelection()?.removeAllRanges?.(); } catch {}
      };

      const onClickCapture = (event) => {
        if (!this.state.pickMode) {
          if (this.state.activeId) {
            const path = event.composedPath();
            const insideThread = path.includes(this.els.thread);
            const onPin = path.some((node) => node instanceof Element && node.classList && node.classList.contains('pin'));
            if (!insideThread && !onPin && !path.includes(this.els.drawer)) {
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
      window.addEventListener('pointerdown', onPointerDownCapture, true);
      window.addEventListener('mousedown', onPointerDownCapture, true);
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
        window.removeEventListener('pointerdown', onPointerDownCapture, true);
        window.removeEventListener('mousedown', onPointerDownCapture, true);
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
      if (this.state.pickMode && this.state.collapsed) this._setCollapsed(false);
      this.els.pickBtn.setAttribute('aria-pressed', String(this.state.pickMode));
      this.els.pickHint.hidden = !this.state.pickMode;
      this._setPickStylesheet(this.state.pickMode);
      if (!this.state.pickMode) {
        this.state.hoverEl = null;
        this.els.hoverBox.hidden = true;
        this.els.hoverTip.hidden = true;
        this._clearSelection();
      } else {
        this.state.activeId = null;
        this._renderThread();
      }
      this._syncSendStyle();
    }

    _syncSendStyle() {
      const openCount = this.state.comments.filter((c) => c.status !== 'resolved').length;
      this.els.sendBtn.classList.toggle('btn--primary', openCount > 0 && !this.state.pickMode);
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
      let targets = [];
      if (!this.els.composer.hidden && this.state.draftEls.length) {
        targets = this.state.draftEls.filter((el) => el && el.isConnected);
      } else if (this.state.activeId) {
        const comment = this.state.comments.find((c) => c.id === this.state.activeId);
        if (comment && normalizeRoute(comment.page) === currentRoute()) {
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
      this.state.activeId = null;
      this._renderThread();
      if (window.innerWidth < 768) this._setDrawer(false);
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
      this.state.draftEls = els;
      this.els.composerTarget.textContent = `${group[0].selector} (+${group.length - 1} more)`;
      this.els.textarea.value = '';
      const firstRect = els[0].getBoundingClientRect();
      this._positionPopover(this.els.composer, (clientX ?? firstRect.left) + 8, (clientY ?? Math.min(firstRect.bottom + 8, window.innerHeight - 240)));
      this._setPickMode(false);
      this._layoutTargetBoxes();
      window.setTimeout(() => this.els.textarea.focus(), 0);
    }

    _setDrawer(open) {
      this.state.drawerOpen = Boolean(open);
      this.els.drawer.hidden = !this.state.drawerOpen;
      this.els.drawerBtn.setAttribute('aria-expanded', String(this.state.drawerOpen));
      if (this.state.drawerOpen) {
        this.state.activeId = null;
        this._renderThread();
        this._syncToolbarHeight();
        this._renderDrawer();
      }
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
      lbl.textContent = labelFor(el);
      const dim = document.createElement('span');
      dim.className = 'hover-tip__dim';
      dim.textContent = `${Math.round(r.width)}×${Math.round(r.height)}`;
      this.els.hoverTip.append(lbl, dim);
      this.els.hoverTip.hidden = false;
      const tipRect = this.els.hoverTip.getBoundingClientRect();
      const tipPos = clampBox(r.left, r.top - 28 < 46 ? r.bottom + 6 : r.top - 28, tipRect.width || 160, tipRect.height || 24, this._toolbarClearance());
      this.els.hoverTip.style.left = `${tipPos.left}px`;
      this.els.hoverTip.style.top = `${tipPos.top}px`;
    }

    _openComposer(el, clientX, clientY) {
      const r = el.getBoundingClientRect();
      const selector = selectorFor(el);
      this.state.activeId = null;
      this._renderThread();
      if (window.innerWidth < 768) this._setDrawer(false);
      this.state.draft = {
        page: currentRoute(),
        selector,
        tag: el.tagName.toLowerCase(),
        label: labelFor(el),
        elementText: textFor(el),
        viewport: { width: window.innerWidth, height: window.innerHeight },
        box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
      };
      this.state.draftEls = [el];
      this.els.composerTarget.textContent = selector;
      this.els.textarea.value = '';
      this._positionPopover(this.els.composer, (clientX ?? r.left) + 8, (clientY ?? r.bottom) + 8);
      this._setPickMode(false);
      this._layoutTargetBoxes();
      window.setTimeout(() => this.els.textarea.focus(), 0);
    }

    _closeComposer() {
      this.state.draft = null;
      this.state.draftEls = [];
      this.els.composer.hidden = true;
      this.els.textarea.value = '';
      this._layoutTargetBoxes();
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
      this.els.collapsedCount.textContent = String(openCount);
      this.els.collapsedCount.hidden = openCount === 0;
      this._syncSendStyle();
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
      const placed = [];
      const maxTop = Math.max(12, window.innerHeight - this._toolbarClearance() - 12);
      for (const pin of pins) {
        const comment = this.state.comments.find((c) => c.id === pin.dataset.id);
        if (!comment) { pin.hidden = true; continue; }
        let target = null;
        try { target = document.querySelector(comment.selector); } catch {}
        if (!target) { pin.hidden = true; continue; }
        const r = target.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) { pin.hidden = true; continue; }
        if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) {
          pin.hidden = true;
          continue;
        }
        let left = Math.min(Math.max(8, r.right - 12), window.innerWidth - 32);
        let top = Math.min(Math.max(8, r.top - 10), maxTop);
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
      const groupNote = hasGroup ? ` (+${comment.group.length - 1} more)` : '';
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

      if (hasGroup) {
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
      if (window.innerWidth < 768) this._setDrawer(false);
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      this.state.activeId = comment.status === 'resolved' ? null : comment.id;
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

  if (typeof customElements !== 'undefined' && !customElements.get('baseline-review-overlay')) {
    customElements.define('baseline-review-overlay', BaselineReviewOverlay);
  }
  const el = document.createElement('baseline-review-overlay');
  el.setAttribute('data-baseline-review', '');
  (document.documentElement || document.body).appendChild(el);
})();
