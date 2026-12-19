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
    button, select, textarea, input { font: inherit; color: inherit; }
    svg { width: 14px; height: 14px; flex: 0 0 auto; pointer-events: none; }

    .hover-box, .flash-box, .select-box, .target-box, .region-drag-box, .region-box {
      position: fixed;
      pointer-events: none;
      border-radius: 5px;
    }
    .hover-box {
      border: 2px solid var(--br-accent);
      background: rgba(245, 158, 11, 0.09);
      box-shadow: 0 0 0 1px rgba(24, 24, 27, 0.35);
    }
    .select-box, .region-drag-box, .region-box {
      border: 2px dashed var(--br-accent);
      background: rgba(245, 158, 11, 0.13);
    }
    .region-drag-box, .region-box {
      border-radius: 6px;
      background: rgba(245, 158, 11, 0.11);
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
    .btn:focus-visible, .collapsed-pill:focus-visible, select:focus-visible, textarea:focus-visible, input:focus-visible {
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
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .sse-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      margin-left: 4px;
      background: var(--br-muted);
      flex: 0 0 auto;
    }
    .sse-dot[data-sse="live"] { background: var(--br-ok); box-shadow: 0 0 0 2px rgba(74, 222, 128, 0.22); }
    .sse-dot[data-sse="reconnecting"] { background: var(--br-accent); }
    .sse-dot[data-sse="offline"] { background: var(--br-danger); }
    .is-yielding {
      opacity: 0.25 !important;
      pointer-events: none !important;
      transition: opacity 120ms ease;
    }
    .badge--warn {
      background: rgba(245, 158, 11, 0.18);
      color: #fcd34d;
      border: 1px solid rgba(245, 158, 11, 0.4);
    }
    .badge--ack {
      background: rgba(56, 189, 248, 0.16);
      color: #bae6fd;
      border: 1px solid rgba(56, 189, 248, 0.4);
    }
    .badge--unsent {
      background: rgba(245, 158, 11, 0.22);
      color: #fde68a;
      border: 1px solid rgba(245, 158, 11, 0.5);
      font-weight: 600;
    }
    .btn--primary .badge--unsent {
      background: rgba(24, 24, 27, 0.22);
      color: var(--br-accent-ink);
      border-color: rgba(24, 24, 27, 0.28);
    }
    .top-vp-bar {
      position: fixed;
      top: 10px;
      right: 12px;
      z-index: 2;
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 3px 4px;
      border-radius: 999px;
      background: var(--br-bg);
      backdrop-filter: blur(14px) saturate(160%);
      border: 1px solid var(--br-border);
      box-shadow: var(--br-shadow);
    }
    .top-vp-group {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding-left: 4px;
      border-left: 1px solid var(--br-border);
    }
    .top-vp-bar .btn {
      height: 26px;
      padding: 0 9px;
      font-size: 12px;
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
    .pin[data-status="acknowledged"] {
      background: #0284c7;
      color: #ffffff;
      box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.38), 0 3px 10px rgba(0, 0, 0, 0.35);
    }
    .pin:hover { transform: scale(1.08); }
    .pin[data-active="true"] {
      transform: scale(1.14);
      box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.45), 0 3px 10px rgba(0, 0, 0, 0.35);
    }

    .popover, .drawer, .tuner {
      pointer-events: auto;
      background: var(--br-bg);
      backdrop-filter: blur(14px) saturate(160%);
      border: 1px solid var(--br-border);
      border-radius: 14px;
      box-shadow: var(--br-shadow);
    }
    .popover {
      position: fixed;
      z-index: 5;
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
    .tag-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .tag-chip {
      height: 24px;
      padding: 0 9px;
      border-radius: 999px;
      border: 1px solid var(--br-border);
      background: var(--br-bg-elevated);
      color: var(--br-muted);
      font-size: 11px;
      cursor: pointer;
      white-space: nowrap;
    }
    .tag-chip:hover { color: var(--br-text); border-color: rgba(255, 255, 255, 0.28); }
    .tag-chip[aria-pressed="true"] {
      background: rgba(245, 158, 11, 0.18);
      border-color: var(--br-accent);
      color: #fcd34d;
      font-weight: 600;
    }
    .tag-badge {
      display: inline-block;
      padding: 1px 7px;
      border-radius: 999px;
      background: rgba(245, 158, 11, 0.14);
      border: 1px solid rgba(245, 158, 11, 0.35);
      color: #fcd34d;
      font-size: 10px;
      white-space: nowrap;
    }
    .copy-diff {
      padding: 6px 8px;
      border-radius: 7px;
      border: 1px solid var(--br-border);
      background: var(--br-bg-elevated);
      font-size: 12px;
      display: flex;
      flex-direction: column;
      gap: 3px;
      word-break: break-word;
    }
    .copy-diff__before {
      color: var(--br-muted);
      text-decoration: line-through;
    }
    .copy-diff__after {
      color: var(--br-ok);
      font-weight: 500;
    }
    .send-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 11px;
      color: var(--br-muted);
    }
    .send-input {
      width: 100%;
      height: 32px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid var(--br-border);
      background: var(--br-bg-elevated);
      color: var(--br-text);
      font-size: 12px;
    }
    .direction-group {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .direction-pill {
      height: 28px;
      padding: 0 10px;
      border-radius: 999px;
      border: 1px solid var(--br-border);
      background: var(--br-bg-elevated);
      color: var(--br-text);
      font-size: 12px;
      cursor: pointer;
    }
    .direction-pill[aria-pressed="true"][data-direction="approve"] {
      border-color: #34d399;
      background: rgba(16, 185, 129, 0.22);
      color: #a7f3d0;
      font-weight: 600;
    }
    .direction-pill[aria-pressed="true"][data-direction="on_track"] {
      border-color: var(--br-ok);
      background: rgba(74, 222, 128, 0.16);
      color: #bbf7d0;
      font-weight: 600;
    }
    .direction-pill[aria-pressed="true"][data-direction="refine"] {
      border-color: var(--br-accent);
      background: rgba(245, 158, 11, 0.18);
      color: #fde68a;
      font-weight: 600;
    }
    .direction-pill[aria-pressed="true"][data-direction="rethink"] {
      border-color: var(--br-danger);
      background: rgba(252, 165, 165, 0.16);
      color: #fecaca;
      font-weight: 600;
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

    .drawer, .tuner {
      position: fixed;
      z-index: 3;
      top: var(--br-drawer-top, 50px);
      right: 12px;
      bottom: calc(var(--br-toolbar-h, 42px) + 22px);
      width: min(364px, calc(100vw - 24px));
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .drawer[data-side="left"] {
      left: 12px;
      right: auto;
    }
    .tuner__body {
      flex: 1;
      overflow: auto;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .tuner__section {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .tuner__section-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--br-muted);
    }
    .tuner__target {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px;
      color: #fcd34d;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      text-transform: none;
      letter-spacing: normal;
      font-weight: 400;
      max-width: 210px;
    }
    .tuner__row {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 8px 9px;
      border-radius: 9px;
      border: 1px solid var(--br-border);
      background: var(--br-bg-elevated);
    }
    .tuner__label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
    }
    .tuner__name {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px;
      color: var(--br-text);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .tuner__val {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 11px;
      color: var(--br-accent);
      flex: 0 0 auto;
    }
    .tuner__range {
      width: 100%;
      accent-color: var(--br-accent);
      cursor: pointer;
      margin: 0;
    }
    .tuner__foot {
      padding: 10px 12px;
      border-top: 1px solid var(--br-border);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .tuner__note {
      width: 100%;
      height: 32px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid var(--br-border);
      background: var(--br-bg-elevated);
      color: var(--br-text);
      font-size: 12px;
    }
    .tuner__empty {
      font-size: 12px;
      color: var(--br-muted);
      padding: 4px 0;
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

  function sectionContextFor(el) {
    if (!el || el.nodeType !== 1) return {};
    const sec = el.closest('main > section, section, header, footer');
    if (!sec) return {};
    const sectionSelector = selectorFor(sec).slice(0, 260);
    let sectionLabel = '';
    const aria = sec.getAttribute?.('aria-label')?.trim();
    const h = sec.querySelector('h1, h2, h3');
    if (aria) sectionLabel = aria.slice(0, 48);
    else if (h && textFor(h)) sectionLabel = textFor(h).slice(0, 48);
    else if (sec.id) sectionLabel = `#${sec.id}`;
    else sectionLabel = labelFor(sec);
    return {
      sectionSelector,
      ...(sectionLabel ? { sectionLabel: sectionLabel.slice(0, 80) } : {}),
    };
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

  const STYLE_OMIT = {
    fontSize: new Set(),
    lineHeight: new Set(['normal']),
    fontWeight: new Set(['400']),
    color: new Set(),
    backgroundColor: new Set(['rgba(0, 0, 0, 0)', 'transparent']),
    padding: new Set(['0px']),
    gap: new Set(['normal', '0px']),
    borderRadius: new Set(['0px']),
  };
  const STYLE_KEYS = Object.keys(STYLE_OMIT);

  function stylesFor(el) {
    if (!el || el.nodeType !== 1 || typeof window.getComputedStyle !== 'function') return undefined;
    const cs = window.getComputedStyle(el);
    const out = {};
    for (const key of STYLE_KEYS) {
      const raw = cs[key];
      if (!raw) continue;
      const val = String(raw).trim();
      if (!val || STYLE_OMIT[key].has(val)) continue;
      out[key] = val.slice(0, 80);
    }
    return Object.keys(out).length ? out : undefined;
  }

  const TUNER_ALLOWED_UNITS = new Set(['px', 'rem', 'em', 'ms', 's', 'ch', '%', 'vw', 'vh', 'deg', '']);
  const TUNER_TOKEN_RE = /^--(spacing|radius|duration|measure|text)-/;
  const TUNER_NUMERIC_RE = /^(-?\d*\.?\d+)(px|rem|em|ms|s|ch)$/;
  const TUNER_ANY_NUM_RE = /^(-?\d*\.?\d+)\s*(px|rem|em|ms|s|ch|%|vw|vh|deg)?$/i;

  function parseNumericCss(raw) {
    const m = TUNER_ANY_NUM_RE.exec(String(raw || '').trim());
    if (!m) return null;
    const num = Number(m[1]);
    if (!Number.isFinite(num)) return null;
    return { num, unit: (m[2] || '').toLowerCase() };
  }

  function sliderBoundsForUnit(num, unit) {
    const abs = Math.abs(num);
    if (unit === 'rem' || unit === 'em') return { min: 0, max: Math.max(8, Math.ceil(abs * 3 * 10) / 10), step: 0.05 };
    if (unit === 'ms') return { min: 0, max: Math.max(1000, Math.ceil(abs * 3)), step: 10 };
    if (unit === 's') return { min: 0, max: Math.max(2, Math.ceil(abs * 3 * 10) / 10), step: 0.05 };
    if (unit === 'ch') return { min: 10, max: Math.max(90, Math.ceil(abs * 2)), step: 1 };
    return { min: 0, max: Math.max(96, Math.ceil(abs * 3)), step: 1 };
  }

  let lastWarnedTunerRaw = null;

  function readTunerManifest() {
    const script = document.getElementById('review-tuner');
    if (!script) return [];
    const rawText = script.textContent || '';
    const shouldWarn = rawText !== lastWarnedTunerRaw;
    lastWarnedTunerRaw = rawText;
    let parsed;
    try { parsed = JSON.parse(rawText); }
    catch (err) {
      if (shouldWarn) console.warn('[baseline-review] Invalid JSON in #review-tuner script tag:', err?.message || err);
      return [];
    }
    if (!Array.isArray(parsed) && !(parsed && Array.isArray(parsed.controls))) {
      if (shouldWarn) console.warn('[baseline-review] #review-tuner must be a JSON array or { controls: [...] } object.');
      return [];
    }
    const list = Array.isArray(parsed) ? parsed : parsed.controls;
    const out = [];
    for (const item of list.slice(0, 40)) {
      if (!item || typeof item !== 'object') {
        if (shouldWarn) console.warn('[baseline-review] #review-tuner control ignored: expected object, got', item);
        continue;
      }
      const rawVar = typeof item.var === 'string'
        ? item.var
        : (typeof item.variable === 'string' ? item.variable : null);
      const varName = rawVar && /^--[a-zA-Z0-9_-]{1,64}$/.test(rawVar.trim()) ? rawVar.trim() : null;
      const propName = typeof item.property === 'string' && /^[a-zA-Z-]{1,64}$/.test(item.property.trim()) ? item.property.trim().toLowerCase() : null;
      const property = varName || propName;
      if (!property) {
        if (shouldWarn) {
          const wrongKey = ['prop', 'name', 'token', 'cssVar'].find((k) => typeof item[k] === 'string' && item[k].trim());
          console.warn(
            `[baseline-review] #review-tuner control ignored: missing valid "var" / "variable" (e.g. "--radius-card") or "property" key${wrongKey ? ` (found "${wrongKey}": "${item[wrongKey]}")` : ''}.`,
          );
        }
        continue;
      }
      const selector = typeof item.selector === 'string' && item.selector.trim() ? item.selector.trim().slice(0, 200) : (varName ? ':root' : 'body');
      let targetEl = null;
      try { targetEl = document.querySelector(selector); } catch { targetEl = null; }
      if (!targetEl) continue;
      const label = typeof item.label === 'string' && item.label.trim() ? item.label.trim().slice(0, 60) : property;
      const unit = typeof item.unit === 'string' && TUNER_ALLOWED_UNITS.has(item.unit.trim()) ? item.unit.trim() : '';
      const computedRaw = window.getComputedStyle(targetEl).getPropertyValue(property).trim();
      const parsedVal = parseNumericCss(computedRaw);
      const effectiveUnit = unit || parsedVal?.unit || '';
      const min = Number.isFinite(Number(item.min)) ? Number(item.min) : 0;
      const rawMax = Number.isFinite(Number(item.max)) ? Number(item.max) : Math.max(min + 1, 100);
      const max = rawMax > min ? rawMax : min + 1;
      const step = Number.isFinite(Number(item.step)) && Number(item.step) > 0 ? Number(item.step) : (effectiveUnit === 'rem' || effectiveUnit === 'em' || effectiveUnit === 's' || effectiveUnit === '' ? 0.05 : 1);
      const rawDefault = item.default;
      const parsedDefault = rawDefault !== undefined && rawDefault !== null && String(rawDefault).trim() !== ''
        ? Number(rawDefault)
        : NaN;
      const fallbackValue = Number.isFinite(parsedDefault) ? Math.min(max, Math.max(min, parsedDefault)) : min;
      const value = parsedVal ? Math.min(max, Math.max(min, parsedVal.num)) : fallbackValue;
      out.push({
        targetEl,
        targetSelector: selector,
        property,
        label,
        min,
        max,
        step,
        unit: effectiveUnit,
        value,
        initialDisplay: computedRaw || `${value}${effectiveUnit}`,
      });
    }
    return out;
  }

  function discoverRootTokens(excludeNames) {
    const found = new Map();
    const walkRules = (rules) => {
      if (!rules) return;
      for (const rule of rules) {
        if (rule.type === 1 && rule.selectorText && rule.style) {
          const isRoot = rule.selectorText.split(',').some((s) => /^(:root|html)$/i.test(s.trim()));
          if (isRoot) {
            for (let i = 0; i < rule.style.length; i++) {
              const name = rule.style[i];
              if (!TUNER_TOKEN_RE.test(name) || excludeNames.has(name)) continue;
              const raw = rule.style.getPropertyValue(name).trim();
              if (!raw || /\b(clamp|calc|min|max|var)\s*\(/i.test(raw)) continue;
              const m = TUNER_NUMERIC_RE.exec(raw);
              if (!m) continue;
              const num = Number(m[1]);
              if (!Number.isFinite(num)) continue;
              const unit = m[2];
              const bounds = sliderBoundsForUnit(num, unit);
              found.set(name, {
                targetEl: document.documentElement,
                targetSelector: ':root',
                property: name,
                label: name,
                min: bounds.min,
                max: Math.max(bounds.max, num),
                step: bounds.step,
                unit,
                value: num,
                initialDisplay: raw,
              });
            }
          }
        } else if (rule.cssRules) {
          walkRules(rule.cssRules);
        }
      }
    };
    for (const sheet of Array.from(document.styleSheets || [])) {
      try {
        walkRules(sheet.cssRules);
      } catch {
        // Cross-origin stylesheet; skip safely
      }
    }
    return Array.from(found.values()).filter((t) => t.property !== '--radius-card').slice(0, 16);
  }

  function elementControlsFor(el) {
    if (!el || !el.isConnected) return [];
    const cs = window.getComputedStyle(el);
    const targetSelector = selectorFor(el);
    const fs = Math.round(parseFloat(cs.fontSize) || 16);
    let lh = 1.4;
    if (cs.lineHeight && cs.lineHeight !== 'normal') {
      if (/px$/i.test(cs.lineHeight)) {
        lh = Math.round(((parseFloat(cs.lineHeight) || fs * 1.4) / Math.max(1, fs)) * 100) / 100;
      } else {
        const parsedLh = parseFloat(cs.lineHeight);
        if (Number.isFinite(parsedLh)) lh = Math.round(parsedLh * 100) / 100;
      }
    }
    const pad = Math.round(parseFloat(cs.paddingTop) || 0);
    const gapRaw = cs.gap === 'normal' ? 0 : (parseFloat(cs.gap) || 0);
    const gap = Math.round(gapRaw);
    const radius = Math.round(parseFloat(cs.borderTopLeftRadius || cs.borderRadius) || 0);
    return [
      { targetEl: el, targetSelector, property: 'font-size', label: 'font-size', min: 10, max: 96, step: 1, unit: 'px', value: Math.min(96, Math.max(10, fs)), initialDisplay: cs.fontSize || `${fs}px` },
      { targetEl: el, targetSelector, property: 'line-height', label: 'line-height', min: 0.9, max: 2.2, step: 0.05, unit: '', value: Math.min(2.2, Math.max(0.9, lh)), initialDisplay: cs.lineHeight || String(lh) },
      { targetEl: el, targetSelector, property: 'padding', label: 'padding', min: 0, max: 96, step: 1, unit: 'px', value: Math.min(96, Math.max(0, pad)), initialDisplay: cs.padding || `${pad}px` },
      { targetEl: el, targetSelector, property: 'gap', label: 'gap', min: 0, max: 96, step: 1, unit: 'px', value: Math.min(96, Math.max(0, gap)), initialDisplay: cs.gap || `${gap}px` },
      { targetEl: el, targetSelector, property: 'border-radius', label: 'border-radius', min: 0, max: 48, step: 1, unit: 'px', value: Math.min(48, Math.max(0, radius)), initialDisplay: cs.borderRadius || `${radius}px` },
    ];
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

  function normalizeClientPath(raw) {
    const str = String(raw ?? '').trim().replace(/\\/g, '/');
    if (!str) return '';
    const marker = /(?:^|\/)((?:profiles\/[^/]+\/project\/)?src\/.+)$/.exec(str);
    if (marker) return marker[1].slice(0, 260);
    if (/^[A-Za-z]:\//.test(str) || /^\/(?:Users|home|var|tmp|opt|mnt)\//i.test(str)) {
      const parts = str.split('/').filter(Boolean);
      return parts.slice(-3).join('/').slice(0, 260);
    }
    return str.slice(0, 260);
  }

  function sourceFor(el) {
    if (!el || el.nodeType !== 1) return undefined;
    const out = {};
    const host = el.closest?.('[data-astro-source-file]');
    if (host) {
      const file = normalizeClientPath(host.getAttribute('data-astro-source-file'));
      if (file) out.file = file;
      const loc = host.getAttribute('data-astro-source-loc') || '';
      const m = /^(\d+):(\d+)$/.exec(loc.trim());
      if (m) {
        out.line = Number(m[1]);
        out.column = Number(m[2]);
      }
    }
    const islandEl = el.closest?.('astro-island');
    if (islandEl) {
      const url = normalizeClientPath(islandEl.getAttribute('component-url'));
      const exp = (islandEl.getAttribute('component-export') || '').trim().slice(0, 80);
      if (url) out.island = url;
      if (exp) out.exportName = exp;
    }
    return out.file || out.island ? out : undefined;
  }

  function formatSourceShort(src) {
    if (!src) return '';
    if (src.file) {
      const base = src.file.split('/').pop() || src.file;
      return src.line ? `${base}:${src.line}` : base;
    }
    if (src.island) {
      const base = src.island.split('/').pop() || src.island;
      return src.exportName && src.exportName !== 'default' ? `${src.exportName} @ ${base}` : base;
    }
    return '';
  }

  function isActiveStatus(status) {
    return status !== 'resolved' && status !== 'dismissed';
  }

  const QUICK_TAGS = [
    { id: 'keep', label: 'Keep / On track' },
    { id: 'too-generic', label: 'Too generic' },
    { id: 'too-busy', label: 'Too busy' },
    { id: 'too-wordy', label: 'Too wordy' },
    { id: 'wrong-tone', label: 'Wrong tone' },
    { id: 'off-brand', label: 'Off-brand' },
    { id: 'too-much-motion', label: 'Too much motion' },
    { id: 'spacing-off', label: 'Spacing off' },
  ];

  const DIRECTIONS = [
    { id: 'approve', label: 'Approve / Settled' },
    { id: 'on_track', label: 'On track' },
    { id: 'refine', label: 'Close, refine' },
    { id: 'rethink', label: 'Rethink from scratch' },
  ];

  const SKIP_COPY_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'IMG', 'SVG', 'VIDEO', 'AUDIO', 'CANVAS', 'IFRAME']);

  const STRESS_PRESETS = new Set(['real', 'long-copy', 'short-copy', 'no-media', 'many-items', 'empty']);

  const STRESS_COPY = {
    en: {
      headingTail: [
        'for everyday teams',
        'with clear pricing',
        'across every device',
        'built to last',
      ],
      navTail: [
        'and full details',
        'for your team',
        'available today',
        'overview',
      ],
      bodySentences: [
        'Every section stays clear when editorial teams add longer titles, extra metadata, or seasonal announcements before a launch.',
        'Visitors can scan the key details quickly, compare available options without guessing, and reach the right next step on mobile or desktop.',
        'Consistent spacing, reliable contrast, and flexible card heights keep the page balanced even when real content grows over time.',
        'Teams publish updates directly from the CMS while keeping headings readable, actions unmistakable, and navigation easy to follow.',
      ],
      shortFallbacks: ['Key overview', 'Explore details', 'Local service', 'Ready today'],
    },
    fr: {
      headingTail: [
        'pour chaque équipe',
        'avec des délais clairs',
        'sur tous les écrans',
        'pensé pour durer',
      ],
      navTail: [
        'et détails complets',
        'pour votre équipe',
        'disponible ici',
        'aperçu général',
      ],
      bodySentences: [
        'Chaque section reste équilibrée lorsque les équipes ajoutent des titres plus longs, des précisions pratiques ou des annonces saisonnières.',
        'Les visiteurs repèrent rapidement les informations essentielles, comparent les possibilités sans hésitation et passent à l’action facilement.',
        'Des espacements réguliers, un contraste fiable et des cartes souples préservent la hiérarchie même quand le contenu réel s’allonge.',
        'Les publications se font simplement depuis le CMS tout en gardant des titres lisibles, des boutons clairs et une navigation fluide.',
      ],
      shortFallbacks: ['Vue d’ensemble', 'Voir le détail', 'Service local', 'Disponible ici'],
    },
  };

  function stripTrailingDangling(str, lang = 'en') {
    const stopWords = lang === 'fr'
      ? /\s+(?:de|du|des|et|ou|pour|avec|sur|dans|les|la|le|un|une|au|aux|en|par)$/i
      : /\s+(?:for|with|and|or|to|of|the|a|an|in|on|at|by|from|into)$/i;
    let out = String(str || '').replace(/[,:;–—-]+$/g, '').trim();
    for (let i = 0; i < 3; i++) {
      const next = out.replace(stopWords, '').replace(/[,:;–—-]+$/g, '').trim();
      if (next === out) break;
      out = next;
    }
    return out;
  }

  function normalizeStressPreset(raw) {
    const val = String(raw ?? '').trim().toLowerCase();
    return STRESS_PRESETS.has(val) ? val : 'real';
  }

  function detectStressLang(doc = document) {
    const lang = String(doc?.documentElement?.getAttribute?.('lang') || '').trim().toLowerCase();
    return lang.startsWith('fr') ? 'fr' : 'en';
  }

  function truncateWordBoundary(raw, maxLen = 36) {
    const clean = String(raw || '').replace(/[<>&"']/g, '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    const sliced = clean.slice(0, maxLen);
    const lastSpace = sliced.lastIndexOf(' ');
    const cut = lastSpace >= Math.floor(maxLen * 0.45) ? sliced.slice(0, lastSpace) : sliced;
    return `${cut.replace(/[\s,.;:–—-]+$/g, '')}…`;
  }

  function makeNoMediaSvgUri(width, height, altText = '', lang = 'en') {
    const w = Math.max(120, Math.min(1600, Math.round(Number(width) || 640)));
    const h = Math.max(90, Math.min(1200, Math.round(Number(height) || 400)));
    const label = lang === 'fr' ? 'Média manquant' : 'No media';
    const sub = truncateWordBoundary(altText, 36);
    const fs = Math.max(13, Math.min(28, Math.round(Math.min(w, h) * 0.08)));
    const subFs = Math.max(10, Math.min(Math.round(fs * 0.62), Math.floor((w * 0.84) / Math.max(12, sub.length * 0.56))));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">`
      + `<rect width="${w}" height="${h}" fill="#27272a"/>`
      + `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" fill="none" stroke="#52525b" stroke-width="2" stroke-dasharray="8 6"/>`
      + `<line x1="0" y1="0" x2="${w}" y2="${h}" stroke="#3f3f46" stroke-width="1.5"/>`
      + `<line x1="${w}" y1="0" x2="0" y2="${h}" stroke="#3f3f46" stroke-width="1.5"/>`
      + `<text x="50%" y="${sub ? '47%' : '51%'}" dominant-baseline="middle" text-anchor="middle" fill="#e4e4e7" font-family="system-ui,sans-serif" font-size="${fs}" font-weight="600">${label}</text>`
      + (sub ? `<text x="50%" y="58%" dominant-baseline="middle" text-anchor="middle" fill="#a1a1aa" font-family="system-ui,sans-serif" font-size="${subFs}">${sub}</text>` : '')
      + `</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function isSkippedStressElement(el) {
    if (!el || el.nodeType !== 1) return true;
    const tag = el.tagName.toUpperCase();
    if (/^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|OPTION|SVG|MATH|TEMPLATE)$/.test(tag)) return true;
    if (el.closest?.('baseline-review-overlay, [data-baseline-review], svg')) return true;
    return false;
  }

  function shouldExpandText(trimmed) {
    if (!trimmed || trimmed.length < 2) return false;
    // Skip pure numbers, prices, timestamps, or punctuation-only strings.
    if (/^[\d\s.,:;+%$€£¥₹CHF/\\()[\]{}<>@#&*!?–—-]+$/i.test(trimmed)) return false;
    return /[a-zA-ZÀ-ÖØ-öø-ÿ]/.test(trimmed);
  }

  function expandTextRealistic(raw, el, idx, lang) {
    const bank = STRESS_COPY[lang] || STRESS_COPY.en;
    const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
    const lead = match ? match[1] : '';
    const trimmed = match ? match[2] : raw.trim();
    const trail = match ? match[3] : '';
    if (!shouldExpandText(trimmed)) return raw;
    // Keep site brand wordmark links intact so narrow phone headers do not break mid-word.
    if (el?.closest?.('.brand, .site-brand, [class*="brand-name"]')) return raw;
    if (!el?.closest?.('nav') && el?.closest?.('header a[href="/"], header a[href="./"], header a[href="index.html"], [role="banner"] a[href="/"], [role="banner"] a[href="./"], [role="banner"] a[href="index.html"]')) return raw;
    const tag = (el?.tagName || '').toUpperCase();
    const inNavOrBtn = tag === 'A' || tag === 'BUTTON' || Boolean(el?.closest?.('nav, header, [role="banner"], button'));
    const isHeading = /^H[1-6]$/.test(tag) || Boolean(el?.closest?.('h1,h2,h3,h4,h5,h6'));
    const targetLen = Math.max(trimmed.length + 12, Math.round(trimmed.length * 1.8));
    if (inNavOrBtn && trimmed.length <= 36) {
      const tail = bank.navTail[idx % bank.navTail.length];
      return `${lead}${trimmed} ${tail}${trail}`;
    }
    if (isHeading) {
      let out = trimmed;
      let cursor = idx;
      // Add complete short natural clauses without slicing mid-phrase.
      while (out.length < targetLen && cursor < idx + 3) {
        const clause = bank.headingTail[cursor % bank.headingTail.length];
        out += ` ${clause}`;
        cursor += 1;
      }
      return `${lead}${stripTrailingDangling(out, lang)}${trail}`;
    }
    let out = trimmed;
    let cursor = idx;
    while (out.length < targetLen && cursor < idx + 6) {
      const s = bank.bodySentences[cursor % bank.bodySentences.length];
      const sep = /[.!?…]$/.test(out) ? ' ' : '. ';
      out += sep + s;
      cursor += 1;
    }
    return `${lead}${out}${trail}`;
  }

  function compressTextRealistic(raw, el, idx, lang) {
    const bank = STRESS_COPY[lang] || STRESS_COPY.en;
    const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
    const lead = match ? match[1] : '';
    const trimmed = match ? match[2] : raw.trim();
    const trail = match ? match[3] : '';
    if (!shouldExpandText(trimmed)) return raw;
    const words = trimmed.split(/\s+/).filter(Boolean);
    const tag = (el?.tagName || '').toUpperCase();
    const inNavOrBtn = tag === 'A' || tag === 'BUTTON' || Boolean(el?.closest?.('nav, button'));
    const maxWords = inNavOrBtn ? 2 : (words.length >= 6 ? 3 : 2);
    if (words.length <= maxWords) return raw;
    let slice = words.slice(0, maxWords).join(' ').replace(/[,:;–—-]+$/, '');
    if (slice.length < 3) slice = bank.shortFallbacks[idx % bank.shortFallbacks.length];
    return `${lead}${slice}${trail}`;
  }

  function findRepeatableContainers(doc) {
    const root = doc.querySelector('main') || doc.body;
    if (!root) return [];
    const candidates = Array.from(root.querySelectorAll('ul, ol, div, section, [class*="grid"], [class*="list"]'));
    const matched = [];
    for (const el of candidates) {
      if (isSkippedStressElement(el)) continue;
      if (el.closest?.('nav, header, footer, form, table, select')) continue;
      if (el.tagName === 'SECTION' && el.parentElement === root) {
        const secKids = Array.from(el.children).filter((c) => c.tagName === 'SECTION');
        if (secKids.length < 2) continue;
      }
      const children = Array.from(el.children).filter((c) => !isSkippedStressElement(c));
      if (children.length < 2 || children.length > 24) continue;
      const firstTag = children[0].tagName;
      if (/^(H[1-6]|SCRIPT|STYLE|BR|HR|INPUT|LABEL|BUTTON)$/.test(firstTag)) continue;
      const sameTag = children.filter((c) => c.tagName === firstTag).length;
      if (sameTag !== children.length) continue;
      // Prefer genuine card/list items rather than top-level wrapper divs containing sections/h1.
      if (el.tagName === 'DIV' && children.some((c) => c.tagName === 'MAIN' || c.tagName === 'HEADER' || c.tagName === 'FOOTER' || c.querySelector?.('h1'))) {
        continue;
      }
      // Exclude pure CTA/button/link clusters (e.g., Hero primary + secondary buttons).
      const allActionLinks = children.every((c) => c.tagName === 'A' || c.tagName === 'BUTTON');
      if (allActionLinks && !children.some((c) => c.querySelector?.('img, picture, video, figure, h1, h2, h3, h4, h5, h6, p, ul, ol'))) {
        continue;
      }
      const isList = el.tagName === 'UL' || el.tagName === 'OL';
      const isCardGroup = children.every((c) => /^(ARTICLE|LI|FIGURE)$/.test(c.tagName) || /card|item|post|entry|tile|member|feature|plan|quote/i.test(String(c.className || '')));
      const cs = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' ? window.getComputedStyle(el) : null;
      const isGridOrFlex = Boolean(cs && (cs.display.includes('grid') || cs.display.includes('flex')));
      if (!isList && !isCardGroup && !isGridOrFlex) continue;
      matched.push(el);
    }
    // Keep only outermost non-nested containers so transforms don't double-apply.
    return matched.filter((el) => !matched.some((other) => other !== el && other.contains(el)));
  }

  function restoreStressSnapshot(snapshot) {
    if (!snapshot) return;
    for (const entry of snapshot.clonedNodes || []) {
      try { entry.remove(); } catch {}
    }
    for (const entry of snapshot.emptiedContainers || []) {
      try {
        if (!entry.nodes || !entry.nodes.length) continue;
        if (entry.hadAttr) entry.el.setAttribute('data-br-stress-empty', entry.attrVal);
        else entry.el.removeAttribute('data-br-stress-empty');
        entry.el.textContent = '';
        for (const child of entry.nodes) entry.el.appendChild(child);
      } catch {}
    }
    for (const entry of snapshot.textNodes || []) {
      try { entry.node.nodeValue = entry.value; } catch {}
    }
    for (const entry of snapshot.sources || []) {
      try {
        for (const [attr, prev] of entry.attrs) {
          if (prev.present) entry.el.setAttribute(attr, prev.value);
          else entry.el.removeAttribute(attr);
        }
      } catch {}
    }
    for (const entry of snapshot.images || []) {
      try {
        for (const [attr, prev] of entry.attrs) {
          if (prev.present) entry.img.setAttribute(attr, prev.value);
          else entry.img.removeAttribute(attr);
        }
      } catch {}
    }
    if (snapshot.rootHadAttr) {
      document.documentElement.setAttribute('data-br-stress', snapshot.rootAttrVal);
    } else {
      document.documentElement.removeAttribute('data-br-stress');
    }
  }

  function applyStressTransform(doc, rawPreset, prevSnapshot = null) {
    if (prevSnapshot) restoreStressSnapshot(prevSnapshot);
    const preset = normalizeStressPreset(rawPreset);
    if (preset === 'real' || !doc?.body) return { preset: 'real', snapshot: null };

    const snapshot = {
      preset,
      lang: detectStressLang(doc),
      rootHadAttr: doc.documentElement.hasAttribute('data-br-stress'),
      rootAttrVal: doc.documentElement.getAttribute('data-br-stress') || '',
      textNodes: [],
      images: [],
      sources: [],
      clonedNodes: [],
      emptiedContainers: [],
    };
    doc.documentElement.setAttribute('data-br-stress', preset);

    if (preset === 'long-copy' || preset === 'short-copy') {
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent || isSkippedStressElement(parent)) return NodeFilter.FILTER_REJECT;
          return node.nodeValue && node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        },
      });
      const nodes = [];
      let cur;
      while ((cur = walker.nextNode())) nodes.push(cur);
      nodes.forEach((node, idx) => {
        const before = node.nodeValue;
        const after = preset === 'long-copy'
          ? expandTextRealistic(before, node.parentElement, idx, snapshot.lang)
          : compressTextRealistic(before, node.parentElement, idx, snapshot.lang);
        if (after !== before) {
          snapshot.textNodes.push({ node, value: before });
          node.nodeValue = after;
        }
      });
    } else if (preset === 'no-media') {
      const saveAttrs = (el, names) => names.map((name) => [name, { present: el.hasAttribute(name), value: el.getAttribute(name) }]);
      const imgs = Array.from(doc.querySelectorAll('img'));
      for (const img of imgs) {
        if (isSkippedStressElement(img)) continue;
        const rawSrc = img.getAttribute('src') || '';
        const alt = img.getAttribute('alt') || '';
        const cls = String(img.className || '');
        if (/\b(logo|icon|badge|mark)\b/i.test(alt) || /\b(logo|icon|badge|mark)\b/i.test(cls)) continue;
        const r = img.getBoundingClientRect();
        const attrW = Number(img.getAttribute('width')) || 0;
        const attrH = Number(img.getAttribute('height')) || 0;
        const estW = r.width || img.naturalWidth || attrW;
        const estH = r.height || img.naturalHeight || attrH;
        const isSvgAsset = /\.svg(?:[?#]|$)/i.test(rawSrc) || /^data:image\/svg\+xml/i.test(rawSrc);
        if (isSvgAsset && Math.max(estW, estH) < 120) continue;
        if (estW > 0 && estH > 0 && Math.max(estW, estH) < 64) continue;
        if (img.closest?.('header a[href="/"], header a[href="./"], header a[href="index.html"]') && estW > 0 && estW < 220 && estH < 80) continue;

        const pic = img.closest?.('picture');
        if (pic) {
          for (const source of pic.querySelectorAll('source')) {
            if (!snapshot.sources.some((s) => s.el === source)) {
              snapshot.sources.push({ el: source, attrs: saveAttrs(source, ['srcset', 'sizes']) });
              source.removeAttribute('srcset');
              source.removeAttribute('sizes');
            }
          }
        }
        snapshot.images.push({ img, attrs: saveAttrs(img, ['src', 'srcset', 'sizes', 'style', 'data-br-stress-nomedia']) });
        const svgW = estW || 640;
        const svgH = estH || 400;
        img.setAttribute('src', makeNoMediaSvgUri(svgW, svgH, alt, snapshot.lang));
        img.removeAttribute('srcset');
        img.removeAttribute('sizes');
        img.setAttribute('data-br-stress-nomedia', '1');
        if (!img.style.aspectRatio && svgW > 0 && svgH > 0) {
          img.style.aspectRatio = `${Math.round(svgW)} / ${Math.round(svgH)}`;
        }
      }
    } else if (preset === 'many-items') {
      const containers = findRepeatableContainers(doc);
      for (const container of containers) {
        const origChildren = Array.from(container.children).filter((c) => !isSkippedStressElement(c));
        const targetTotal = Math.min(24, Math.max(origChildren.length + 4, Math.ceil(origChildren.length * 2.5)));
        const addCount = Math.max(0, targetTotal - origChildren.length);
        for (let i = 0; i < addCount; i++) {
          const clone = origChildren[i % origChildren.length].cloneNode(true);
          if (clone.id) clone.removeAttribute('id');
          for (const idEl of clone.querySelectorAll?.('[id]') || []) idEl.removeAttribute('id');
          clone.setAttribute('data-br-stress-clone', '1');
          container.appendChild(clone);
          snapshot.clonedNodes.push(clone);
        }
      }
    } else if (preset === 'empty') {
      const containers = findRepeatableContainers(doc);
      for (const container of containers) {
        if (container.querySelector?.('h1')) continue;
        if (container.closest?.('[class*="hero"], #hero') && Array.from(container.children).every((c) => c.tagName === 'A' || c.tagName === 'BUTTON')) continue;
        snapshot.emptiedContainers.push({
          el: container,
          nodes: Array.from(container.childNodes),
          hadAttr: container.hasAttribute('data-br-stress-empty'),
          attrVal: container.getAttribute('data-br-stress-empty') || '',
        });
        container.textContent = '';
        container.setAttribute('data-br-stress-empty', '1');
      }
    }
    return { preset, snapshot };
  }

  const ICONS = {
    comment: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3.5A1.5 1.5 0 0 1 4.5 2h7A1.5 1.5 0 0 1 13 3.5v6A1.5 1.5 0 0 1 11.5 11H7l-3 2.5V11h-.5A1.5 1.5 0 0 1 2 9.5v-6Z"/></svg>',
    tune: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/><circle cx="5.5" cy="4.5" r="1.4" fill="currentColor"/><circle cx="10.5" cy="8" r="1.4" fill="currentColor"/><circle cx="7" cy="11.5" r="1.4" fill="currentColor"/></svg>',
    editText: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.2 2.3a1.6 1.6 0 0 1 2.3 2.3L6 12.1 2.8 13l.9-3.2 7.5-7.5Z"/></svg>',
    pause: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 3.5v9M10 3.5v9"/></svg>',
    notes: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 4h10M3 8h10M3 12h6"/></svg>',
    copy: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V3.5A1 1 0 0 0 9.5 2.5h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/></svg>',
    send: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 2.5 7 9M13.5 2.5l-4 11-2.5-4.5L2.5 6.5l11-4Z"/></svg>',
    collapse: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 6 3 3 3-3M4 11.5h8"/></svg>',
    expand: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 10 3-3 3 3"/></svg>',
  };

  function rawCopyText(el) {
    if (!el) return '';
    return String(el.innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 1000);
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

  function formatMarkdown(comments, meta = null) {
    const headerParts = [];
    if (meta && meta.mark !== null && meta.mark !== undefined) headerParts.push(`Mark: ${meta.mark}/10`);
    if (meta && meta.direction) headerParts.push(`Direction: ${meta.direction}`);
    const headerLines = [];
    if (headerParts.length) headerLines.push(`**${headerParts.join(' | ')}**`);
    if (meta && meta.sendNote) headerLines.push(`Overall note: ${meta.sendNote}`);
    const header = headerLines.join('\n');

    const body = comments.map((c, idx) => {
      const box = c.box ? ` (${c.box.width}×${c.box.height})` : '';
      const vp = c.viewport ? ` @ ${c.viewport.width}×${c.viewport.height}` : '';
      const grp = Array.isArray(c.group) && c.group.length > 1 ? ` (+${c.group.length - 1} more)` : '';
      const styleObj = c.styles || (Array.isArray(c.group) && c.group[0]?.styles);
      const styleStr = styleObj && typeof styleObj === 'object' ? Object.entries(styleObj).map(([k, v]) => `${k}=${v}`).join(', ') : '';
      const styleLine = styleStr ? `\n   styles:  ${styleStr}` : '';
      const srcLoc = c.source?.file ? `${c.source.file}${c.source.line ? `:${c.source.line}${c.source.column ? `:${c.source.column}` : ''}` : ''}` : (c.source?.island || '');
      const sourceLine = srcLoc ? `\n   source:  ${srcLoc}` : '';
      const regionLine = c.region ? `\n   region:  ${c.region.width}×${c.region.height} at ${c.region.x},${c.region.y}` : '';
      const nearbyStr = Array.isArray(c.nearby) && c.nearby.length ? c.nearby.map((n) => n.selector || n.label).filter(Boolean).join(', ') : '';
      const nearbyLine = nearbyStr ? `\n   nearby:  ${nearbyStr}` : '';
      const tagsStr = Array.isArray(c.tags) && c.tags.length ? c.tags.join(', ') : '';
      const tagsLine = tagsStr ? `\n   tags:    ${tagsStr}` : '';
      const tunerStr = Array.isArray(c.tunerChanges) && c.tunerChanges.length
        ? c.tunerChanges.map((t) => `${t.target} ${t.property}: ${t.before} -> ${t.after}`).join('; ')
        : '';
      const tunerLine = tunerStr ? `\n   changes: ${tunerStr}` : '';
      const copyStr = Array.isArray(c.copyChanges) && c.copyChanges.length
        ? c.copyChanges.map((ch) => `"${ch.before}" -> "${ch.after}"`).join('; ')
        : '';
      const copyLine = copyStr ? `\n   copy:    ${copyStr}` : '';
      const stressLine = c.stressPreset ? `\n   stress:  ${c.stressPreset}` : '';
      const scopeTag = c.kind === 'site' || c.scope === 'shared' ? ' [shared]' : '';
      const textLine = c.text ? `\n   ${c.text}` : '';
      return `${idx + 1}. [${c.id}] ${c.page}${vp}${scopeTag} — \`${c.selector}\`${grp}${box}${stressLine}${sourceLine}${styleLine}${regionLine}${nearbyLine}${tagsLine}${tunerLine}${copyLine}${textLine}`;
    }).join('\n\n');
    return header ? (body ? `${header}\n\n${body}` : header) : body;
  }

  class BaselineReviewOverlay extends HTMLElement {
    connectedCallback() {
      if (this._mounted) return;
      this._mounted = true;

      const isFramed = (() => {
        try { return window.self !== window.top; } catch { return true; }
      })();
      this._isFramed = isFramed;

      this.state = {
        pickMode: false,
        copyMode: false,
        motionPaused: false,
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
          <button type="button" class="btn" data-act="pause-motion" aria-pressed="false" title="Pause CSS, WAAPI, and video motion (p)">${ICONS.pause}<span>Pause</span></button>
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
      this._paneName = 'single';
      this._guidesEl = null;
      this._suppressScrollEcho = false;
      this._lastDiagnosticsKey = '';
      if (!this._isFramed) return;

      const onMessage = (event) => {
        if (event.origin !== window.location.origin) return;
        const data = event.data;
        if (!data || typeof data !== 'object') return;
        if (data.type === 'baseline-review:shell-ready') {
          this._shellHosted = true;
          if (data.pane === 'desktop' || data.pane === 'phone' || data.pane === 'single') {
            this._paneName = data.pane;
          }
          this.els.toolbar.hidden = true;
          this.els.collapsedPill.hidden = true;
          this.style.setProperty('--br-toolbar-h', '0px');
          this._postShellState();
          this._runDiagnostics();
          return;
        }
        if (data.type !== 'baseline-review:cmd') return;
        const act = data.action;
        if (act === 'pick') this._setPickMode(typeof data.enabled === 'boolean' ? data.enabled : !this.state.pickMode);
        else if (act === 'remix') this._setRemixMode(typeof data.enabled === 'boolean' ? data.enabled : !this._remixMode);
        else if (act === 'set-variant') this._applyVariant(data.remixId, data.key ?? null);
        else if (act === 'set-variant-targets') {
          this._variantTargets = Array.isArray(data.targets) ? data.targets : [];
          this._postVariantRects();
        }
        else if (act === 'copy-edit') this._setCopyMode(typeof data.enabled === 'boolean' ? data.enabled : !this.state.copyMode);
        else if (act === 'pause-motion') this._setMotionPaused(typeof data.enabled === 'boolean' ? data.enabled : !this.state.motionPaused);
        else if (act === 'reduced-motion') this._setReducedMotion(typeof data.enabled === 'boolean' ? data.enabled : !this._reducedMotion);
        else if (act === 'guides') this._setGuides(typeof data.enabled === 'boolean' ? data.enabled : !this._guidesOn);
        else if (act === 'set-stress') this.setStress(data.preset || 'real');
        else if (act === 'apply-copy-preview') {
          if (data.selector && typeof data.text === 'string' && data.text.length > 0) {
            try {
              const target = document.querySelector(data.selector);
              const isContainer = target && /^(SECTION|MAIN|HEADER|FOOTER|BODY|HTML|ARTICLE|NAV|ASIDE)$/.test(target.tagName);
              const hasBlockKids = target && Boolean(target.querySelector?.('section, article, div, p, ul, ol, h1, h2, h3, h4, h5, h6, figure, table, form'));
              if (target && !isContainer && !hasBlockKids && !target.closest('baseline-review-overlay')) {
                target.textContent = data.text;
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
        else if (act === 'apply-order') this._applySectionOrder(data.order || []);
        else if (act === 'reset-order') this._resetSectionOrder();
        else if (act === 'read-tuner') this._postTunerData();
        else if (act === 'tune-pick') this._setTunePickMode(typeof data.enabled === 'boolean' ? data.enabled : !this.state.tunePickMode);
        else if (act === 'apply-tuner') this._applyShellTunerEdit(data.edit || {});
        else if (act === 'reset-tuner') { this._resetTuner(); this._postTunerData(); }
        else if (act === 'clear-tuner-changes') { this._tunerEdits.clear(); this._syncTunerFooter(); }
        else if (act === 'highlight-section') this._highlightSection(data.selector);
        else if (act === 'clear-highlight') { this.els.hoverBox.hidden = true; this.els.hoverBox.style.cssText = ''; this.els.hoverTip.hidden = true; }
        else if (act === 'jump-section' && data.selector) {
          try {
            const el = document.querySelector(data.selector);
            if (el) {
              const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - 64));
              window.scrollTo({ top, behavior: 'smooth' });
              this._highlightSection(data.selector);
              window.setTimeout(() => { this.els.hoverBox.hidden = true; this.els.hoverTip.hidden = true; }, 1600);
            }
          } catch {}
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
          this._suppressScrollEcho = true;
          window.scrollTo({ top: Math.max(0, Math.min(1, data.ratio)) * max, behavior: 'instant' });
          window.requestAnimationFrame(() => { this._suppressScrollEcho = false; });
        }
        this._postShellState();
      };

      let scrollRaf = 0;
      const onScroll = () => {
        if (this._guidesOn && !scrollRaf) {
          scrollRaf = window.requestAnimationFrame(() => {
            scrollRaf = 0;
            this._renderGuides();
            this._postVariantRects();
            if (this._shellHosted && !this._suppressScrollEcho) {
              const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
              const ratio = max > 0 ? window.scrollY / max : 0;
              try { window.parent.postMessage({ type: 'baseline-review:scroll', ratio }, window.location.origin); } catch {}
            }
          });
          return;
        }
        if (!this._shellHosted || this._suppressScrollEcho || scrollRaf) return;
        scrollRaf = window.requestAnimationFrame(() => {
          scrollRaf = 0;
          this._postVariantRects();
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
        if (this._guidesOn) this._renderGuides();
        this._postVariantRects();
        clearTimeout(diagTimer);
        diagTimer = window.setTimeout(() => this._runDiagnostics(true), 220);
      };

      window.addEventListener('message', onMessage);
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onResize, { passive: true });
      this._uninstallShellBridge = () => {
        window.removeEventListener('message', onMessage);
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onResize);
        clearTimeout(diagTimer);
        this._setGuides(false);
        this._setRemixMode(false);
      };

      try { window.parent.postMessage({ type: 'baseline-review:overlay-ready', route: currentRoute() }, window.location.origin); } catch {}
    }

    _setRemixMode(on) {
      this._remixMode = Boolean(on);
      if (this._remixMode) {
        if (this.state.pickMode) this._setPickMode(false);
        if (this.state.copyMode) this._setCopyMode(false);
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
            this.els.hoverTip.hidden = false;
            this.els.hoverTip.textContent = `Remix: ${ctx.sectionLabel || ctx.sectionSelector || 'section'}`;
            const tipPos = clampBox(r.left + 8, r.top >= 32 ? r.top - 28 : Math.max(8, r.top + 8), 240, 26, 16);
            this.els.hoverTip.style.left = `${tipPos.left}px`;
            this.els.hoverTip.style.top = `${tipPos.top}px`;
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

    _postRemixTargetState() {
      const st = this._remixTargetState;
      if (!st || !st.targetEl?.isConnected) return;
      const info = this._describeRemixTarget(st.targetEl);
      const r = st.targetEl.getBoundingClientRect();
      this.els.hoverBox.hidden = false;
      this.els.hoverBox.style.cssText = `left:${Math.round(r.left)}px;top:${Math.round(r.top)}px;width:${Math.round(r.width)}px;height:${Math.round(r.height)}px;outline:2px solid #a78bfa;background:rgba(167,139,250,0.08);`;
      this.els.hoverTip.hidden = false;
      this.els.hoverTip.textContent = `Remix ${st.scopeMode}: ${info.label}`;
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
        this.els.hoverTip.hidden = false;
        this.els.hoverTip.textContent = `Remix ${scopeMode}: ${info.label}`;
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

    async _applyVariant(remixId, key) {
      if (!remixId) return;
      const styleId = `__br-variant-${remixId}`;
      const existingStyle = document.getElementById(styleId);
      const record = this._variantOriginals.get(remixId);

      // Restore original section DOM node (or remove inserted preview) cleanly
      const suppressClsForSwap = () => {
        try { this._clsObserver?.takeRecords?.(); } catch {}
        this._clsValue = 0;
        this._clsIgnoreUntil = (typeof performance !== 'undefined' ? performance.now() : 0) + 800;
        this._lastDiagnosticsKey = '';
      };
      if (!key) {
        suppressClsForSwap();
        if (record && record.hostNode?.isConnected) {
          if (record.mode === 'insert') record.hostNode.remove();
          else if (record.origNode) record.hostNode.replaceWith(record.origNode);
          record.hostNode = null;
        }
        if (existingStyle) existingStyle.remove();
        if (this._guidesOn) this._renderGuides();
        window.requestAnimationFrame(() => this._postVariantRects());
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

      const isInsert = bundle?.manifest?.mode === 'insert';
      const insertPos = bundle?.manifest?.insertPosition === 'before' ? 'before' : 'after';
      const sel = bundle?.manifest?.sectionSelector || record?.selector || '';

      if (isInsert) {
        let anchor = record?.origNode?.isConnected ? record.origNode : null;
        if (!anchor && sel) {
          try { anchor = document.querySelector(sel); } catch { anchor = null; }
        }
        if (!anchor || !anchor.parentElement) {
          try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: true }, window.location.origin); } catch {}
          return;
        }
        if (record?.hostNode?.isConnected) record.hostNode.remove();
        const host = document.createElement('div');
        host.setAttribute('data-br-variant', `${remixId}:${key}`);
        host.style.display = 'block';
        host.innerHTML = bundle.html;
        if (insertPos === 'before') anchor.parentElement.insertBefore(host, anchor);
        else anchor.parentElement.insertBefore(host, anchor.nextSibling);
        this._variantOriginals.set(remixId, { origNode: anchor, hostNode: host, selector: sel, mode: 'insert' });
        let styleEl = existingStyle;
        if (!styleEl && document.head) {
          styleEl = document.createElement('style');
          styleEl.id = styleId;
          document.head.appendChild(styleEl);
        }
        if (styleEl) styleEl.textContent = bundle.scopedCss || '';
        try { host.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
        try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: false }, window.location.origin); } catch {}
        if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
        window.requestAnimationFrame(() => this._postVariantRects());
        return;
      }

      let currentTarget = record?.hostNode?.isConnected ? record.hostNode : (record?.origNode?.isConnected ? record.origNode : null);
      if (!currentTarget && sel) {
        try { currentTarget = document.querySelector(sel); } catch { currentTarget = null; }
      }
      if (!currentTarget) {
        try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: true }, window.location.origin); } catch {}
        return;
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

      suppressClsForSwap();
      currentTarget.replaceWith(host);
      saved.hostNode = host;
      this._variantOriginals.set(remixId, saved);

      let styleEl = existingStyle;
      if (!styleEl && document.head) {
        styleEl = document.createElement('style');
        styleEl.id = styleId;
        document.head.appendChild(styleEl);
      }
      if (styleEl) styleEl.textContent = bundle.scopedCss || '';

      try { window.parent.postMessage({ type: 'baseline-review:variant-status', remixId, missing: false }, window.location.origin); } catch {}
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
      if (this._shellHosted) {
        window.requestAnimationFrame(() => {
          this._runDiagnostics(true);
          this._postVariantRects();
        });
      }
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
          try { el = document.querySelector(t.selector); } catch { el = null; }
        }
        if (!el || !el.isConnected) {
          rects.push({ remixId: t.id, missing: true, visible: false, rect: null, stickyHeaderBottom });
          continue;
        }
        const r = el.getBoundingClientRect();
        const visible = r.height > 8 && r.width > 8 && r.bottom > 16 && r.top < vh - 16;
        rects.push({
          remixId: t.id,
          missing: false,
          visible,
          stickyHeaderBottom,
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
      const colors = {};
      for (const name of tokenOrder) {
        const raw = cs.getPropertyValue(name).trim();
        if (!raw) continue;
        const hex = this._cssColorToHex(raw);
        if (hex) colors[name] = hex;
      }
      let radiusPx = null;
      const radRaw = cs.getPropertyValue('--radius-card').trim();
      if (radRaw) {
        const probe = document.createElement('div');
        probe.style.cssText = `position:fixed;left:-9999px;top:-9999px;border-radius:${radRaw};`;
        document.body.appendChild(probe);
        const parsed = parseFloat(window.getComputedStyle(probe).borderTopLeftRadius);
        probe.remove();
        if (Number.isFinite(parsed)) radiusPx = Math.round(parsed);
      }
      try {
        window.parent.postMessage({ type: 'baseline-review:mood-data', colors, radiusPx }, window.location.origin);
      } catch {}
    }

    _applyMood(mood) {
      const fontMap = {
        'space-inter': { display: '"Space Grotesk", system-ui, sans-serif', body: '"Inter", system-ui, sans-serif', href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700&family=Space+Grotesk:wght@500;700&display=swap' },
        'instrument-inter': { display: '"Instrument Serif", Georgia, serif', body: '"Inter", system-ui, sans-serif', href: 'https://fonts.googleapis.com/css2?family=Instrument+Serif&family=Inter:wght@400;500;700&display=swap' },
        'syne-dm': { display: '"Syne", system-ui, sans-serif', body: '"DM Sans", system-ui, sans-serif', href: 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Syne:wght@600;700;800&display=swap' },
        'fraunces-jakarta': { display: '"Fraunces", Georgia, serif', body: '"Plus Jakarta Sans", system-ui, sans-serif', href: 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,700&family=Plus+Jakarta+Sans:wght@400;500;700&display=swap' },
        'jakarta-inter': { display: '"Plus Jakarta Sans", system-ui, sans-serif', body: '"Inter", system-ui, sans-serif', href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap' },
      };

      const rootVars = [];
      if (mood.colors && typeof mood.colors === 'object') {
        for (const [k, v] of Object.entries(mood.colors)) {
          if (/^--[a-z0-9-]+$/i.test(k) && /^#[0-9a-f]{6}$/i.test(String(v))) {
            rootVars.push(`${k}: ${v} !important;`);
          }
        }
      }
      if (typeof mood.radiusPx === 'number' && Number.isFinite(mood.radiusPx)) {
        rootVars.push(`--radius-card: ${Math.max(0, Math.min(48, Math.round(mood.radiusPx)))}px !important;`);
      }

      const fontSpec = mood.fontPair && fontMap[mood.fontPair] ? fontMap[mood.fontPair] : null;
      const fontLinkId = '__br-mood-fonts';
      let link = document.getElementById(fontLinkId);
      if (fontSpec) {
        if (!link && document.head) {
          link = document.createElement('link');
          link.id = fontLinkId;
          link.rel = 'stylesheet';
          document.head.appendChild(link);
        }
        if (link && link.getAttribute('href') !== fontSpec.href) link.href = fontSpec.href;
        rootVars.push(`--font-display: ${fontSpec.display} !important;`);
        rootVars.push(`--font-body: ${fontSpec.body} !important;`);
      } else if (link) {
        link.remove();
      }

      const cssLines = [];
      if (rootVars.length) cssLines.push(`:root { ${rootVars.join(' ')} }`);
      if (fontSpec) {
        cssLines.push(`body { font-family: ${fontSpec.body} !important; }`);
        cssLines.push(`h1, h2, h3 { font-family: ${fontSpec.display} !important; }`);
      }

      // Display scale dial (safe on clamp() values by scaling captured baseline px)
      const ds = Number(mood.displayScale);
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
      const rs = Number(mood.rhythmScale);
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

      const styleId = '__br-mood';
      let style = document.getElementById(styleId);
      if (cssLines.length) {
        if (!style && document.head) {
          style = document.createElement('style');
          style.id = styleId;
          document.head.appendChild(style);
        }
        if (style) style.textContent = cssLines.join('\n');
      } else if (style) {
        style.remove();
      }
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
      if (this._shellHosted) window.requestAnimationFrame(() => this._runDiagnostics(true));
    }

    _resetMood() {
      const style = document.getElementById('__br-mood');
      if (style) style.remove();
      const link = document.getElementById('__br-mood-fonts');
      if (link) link.remove();
      for (const el of document.querySelectorAll('[data-br-mood-h]')) el.removeAttribute('data-br-mood-h');
      for (const el of document.querySelectorAll('[data-br-mood-s]')) el.removeAttribute('data-br-mood-s');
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
      const direct = main ? Array.from(main.children).filter((el) => el.tagName === 'SECTION') : [];
      if (direct.length >= 2) return direct;
      return Array.from(document.querySelectorAll('main > section, section')).filter((el) => el.parentElement);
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

    _postSections() {
      const nodes = this._ensureSectionSnapshot();
      const sections = nodes.filter((el) => el.isConnected).map((el, idx) => {
        const ctx = sectionContextFor(el);
        return {
          selector: ctx.sectionSelector || selectorFor(el),
          label: ctx.sectionLabel || `Section ${idx + 1}`,
        };
      });
      try {
        window.parent.postMessage({ type: 'baseline-review:sections', sections, route: currentRoute() }, window.location.origin);
      } catch {}
    }

    _applySectionOrder(orderedSelectors) {
      if (!Array.isArray(orderedSelectors) || !orderedSelectors.length) return;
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
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
    }

    _resetSectionOrder() {
      if (!this._sectionSnapshot) return;
      for (const [parent, children] of this._sectionSnapshot.parentGroups.entries()) {
        for (const child of children) {
          if (child.parentElement === parent) parent.appendChild(child);
        }
      }
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
    }

    _highlightSection(selector) {
      if (!selector) return;
      let el = null;
      try { el = document.querySelector(selector); } catch { return; }
      if (!el || !el.isConnected) return;
      const r = el.getBoundingClientRect();
      this.els.hoverBox.hidden = false;
      this.els.hoverBox.style.cssText = `left:${Math.round(r.left)}px;top:${Math.round(r.top)}px;width:${Math.round(r.width)}px;height:${Math.round(r.height)}px;outline:2px solid #f59e0b;background:rgba(245,158,11,0.08);`;
      const ctx = sectionContextFor(el);
      this.els.hoverTip.hidden = false;
      this.els.hoverTip.textContent = ctx.sectionLabel || selector;
      const tipPos = clampBox(r.left + 8, r.top >= 32 ? r.top - 28 : Math.max(8, r.top + 8), 220, 26, 16);
      this.els.hoverTip.style.left = `${tipPos.left}px`;
      this.els.hoverTip.style.top = `${tipPos.top}px`;
    }

    _postTunerData() {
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
      }));
      try {
        window.parent.postMessage({
          type: 'baseline-review:tuner-data',
          controls: manifest.map(serializeCtrl),
          rootTokens,
          element,
          changes,
          tunePickMode: Boolean(this.state.tunePickMode),
        }, window.location.origin);
      } catch {}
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
      }, edit.value);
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
      const issues = [];
      const stressIssues = [];
      const overflowPx = Math.max(0, Math.round(document.documentElement.scrollWidth - vw));
      if (overflowPx > 1) {
        issues.push({ code: 'overflow', label: `Horizontal overflow +${overflowPx}px @ ${vw}px`, action: 'highlight-overflow' });
        stressIssues.push({ code: 'overflow', label: `Horizontal overflow +${overflowPx}px` });
      }
      let brokenImages = 0;
      for (const img of document.querySelectorAll('img')) {
        if (img.closest('baseline-review-overlay') || img.hasAttribute('data-br-stress-nomedia')) continue;
        if (img.complete && img.naturalWidth === 0) brokenImages += 1;
      }
      if (brokenImages > 0) {
        issues.push({ code: 'broken-images', label: `${brokenImages} broken image(s)` });
      }
      const h1 = document.querySelector('h1');
      let h1Lines = 0;
      if (h1) {
        const hr = h1.getBoundingClientRect();
        const hcs = window.getComputedStyle(h1);
        const fs = parseFloat(hcs.fontSize) || 32;
        const lh = parseFloat(hcs.lineHeight) || (fs * 1.15);
        h1Lines = Math.max(1, Math.round(hr.height / Math.max(1, lh)));
        const hero = h1.closest('section') || document.querySelector('main section');
        const hasPhoto = Boolean(hero && [...hero.querySelectorAll('img')].some((img) => img.getBoundingClientRect().height >= vh * 0.5));
        if (!hasPhoto && vw <= 640 && window.scrollY < 40 && hr.top >= Math.max(120, vh * 0.42)) {
          issues.push({ code: 'hero-dead-top', label: `Hero heading ${Math.round(hr.top)}px down (${Math.round((hr.top / vh) * 100)}%) @ ${vw}px` });
        }
        if (vw <= 500 && hr.right > vw + 2) {
          issues.push({ code: 'text-cut', label: `Heading clips right edge (+${Math.round(hr.right - vw)}px) @ ${vw}px` });
        }
      }
      // Lightweight stress-oriented checks: clipped text, overflowing buttons/links, orphan grid cards, overlapping controls.
      if (this._stressPreset && this._stressPreset !== 'real') {
        let clippedCount = 0;
        let buttonWrapCount = 0;
        for (const el of document.querySelectorAll('body *')) {
          if (isSkippedStressElement(el)) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 12 || r.height < 12) continue;
          const cs = window.getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          if ((cs.overflowX === 'hidden' || cs.overflowX === 'clip') && el.scrollWidth > el.clientWidth + 3 && el.textContent?.trim()) {
            clippedCount += 1;
            if (clippedCount <= 3) stressIssues.push({ code: 'clipped-text', label: `Clipped text in ${labelFor(el)}` });
          }
          if ((el.tagName === 'BUTTON' || (el.tagName === 'A' && el.closest('header, nav'))) && el.textContent?.trim()) {
            const fs = parseFloat(cs.fontSize) || 14;
            const lh = parseFloat(cs.lineHeight) || (fs * 1.3);
            const pr = el.parentElement?.getBoundingClientRect();
            if (r.height > lh * 2.6 || (pr && pr.width > 0 && r.right > pr.right + 4)) {
              buttonWrapCount += 1;
              if (buttonWrapCount <= 3) stressIssues.push({ code: 'control-wrap', label: `Wrapped/overflowing ${labelFor(el)}` });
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
            stressIssues.push({ code: 'grid-orphan', label: `Orphan item in ${cols}-col grid (${kids.length} items)` });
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
                stressIssues.push({ code: 'overlap', label: `Overlapping controls in header` });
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
        issues.push({ code: 'fonts', label: `Font error: ${[...new Set(failedFonts)].join(', ')}` });
      }
      const stressPreset = this._stressPreset || 'real';
      const key = `${vw}x${vh}:${stressPreset}:${overflowPx}:${brokenImages}:${consoleErrors}:${h1Lines}:${cls}:${loadedFonts}:${issues.map((i) => i.code + i.label).join('|')}:${stressIssues.map((i) => i.code + i.label).join('|')}`;
      if (!force && key === this._lastDiagnosticsKey) return;
      this._lastDiagnosticsKey = key;
      try {
        window.parent.postMessage({
          type: 'baseline-review:diagnostics',
          route: currentRoute(),
          width: vw,
          height: vh,
          overflowPx,
          brokenImages,
          consoleErrors,
          h1Lines,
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

    _pickTargetAt(x, y, fallback) {
      const el = document.elementFromPoint(x, y) || (fallback instanceof Element ? fallback : null);
      if (!el || el === this || this.contains(el)) return null;
      if (el === document.documentElement || el === document.body) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      return el;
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
          this._drag.curX = event.clientX;
          this._drag.curY = event.clientY;
          const dx = event.clientX - this._drag.startX;
          const dy = event.clientY - this._drag.startY;
          if (!this._drag.active && Math.hypot(dx, dy) > 12) {
            this._drag.active = true;
            this.state.hoverEl = null;
            this.els.hoverBox.hidden = true;
            this.els.hoverTip.hidden = true;
          }
          if (this._drag.active) {
            const left = Math.min(this._drag.startX, event.clientX);
            const top = Math.min(this._drag.startY, event.clientY);
            const width = Math.abs(dx);
            const height = Math.abs(dy);
            this.els.regionDragBox.hidden = false;
            this.els.regionDragBox.style.left = `${left}px`;
            this.els.regionDragBox.style.top = `${top}px`;
            this.els.regionDragBox.style.width = `${width}px`;
            this.els.regionDragBox.style.height = `${height}px`;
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
          this._drag = {
            startX: event.clientX,
            startY: event.clientY,
            curX: event.clientX,
            curY: event.clientY,
            active: false,
          };
        }
      };

      const onPointerUpCapture = (event) => {
        if (!this._drag) return;
        const drag = this._drag;
        this._drag = null;
        this.els.regionDragBox.hidden = true;
        if (!this.state.pickMode || !drag.active) return;
        const endX = Number.isFinite(event.clientX) ? event.clientX : drag.curX;
        const endY = Number.isFinite(event.clientY) ? event.clientY : drag.curY;
        const left = Math.min(drag.startX, endX);
        const top = Math.min(drag.startY, endY);
        const width = Math.round(Math.abs(endX - drag.startX));
        const height = Math.round(Math.abs(endY - drag.startY));
        if (width >= 12 && height >= 12) {
          this._suppressNextClick = true;
          window.setTimeout(() => { this._suppressNextClick = false; }, 200);
          event.preventDefault();
          event.stopPropagation();
          this._openRegionComposer({ left, top, width, height }, endX, endY);
        }
      };

      const onPointerCancel = () => {
        this._drag = null;
        this.els.regionDragBox.hidden = true;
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
          this.state.tuneTargetEl = el;
          this._setTunePickMode(false);
          if (this._shellHosted) this._postTunerData();
          else this._renderTuner();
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
        if (event.isComposing || event.keyCode === 229) return;
        const active = document.activeElement;
        const inShadowInput = this.shadowRoot && this.shadowRoot.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(this.shadowRoot.activeElement.tagName);
        const typing = inShadowInput || (active && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)));
      if (this._activeCopyEdit && event.key !== 'Escape') {
        return;
      }
      if (event.key === 'Alt' && !event.repeat && !typing && this.els.composer.hidden && this.els.sendPopover.hidden && !this.state.pickMode && !this.state.copyMode && !this.state.tunePickMode) {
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
        if (this._shellHosted && !typing && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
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
        if (!typing && event.key === 'Enter' && this.state.pickMode && this.state.selected.length && this.els.composer.hidden) {
          event.preventDefault();
          return this._openGroupComposer();
        }
        if (!typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
          const lower = event.key.toLowerCase();
          if (this._shellHosted && (['c', 'r', 'e', 'g', 'p', '1', '2', '3', '4', '5', '[', ']'].includes(lower) || event.key === '?')) {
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

      const onScrollOrResize = () => this._scheduleLayout();
      const onRouteChange = () => {
        this.state.activeId = null;
        this._cancelActiveCopyEdit(true);
        this._setCopyMode(false);
        this._setSendPopover(false);
        this._closeComposer();
        this._renderAll();
      };

      window.addEventListener('pointermove', onPointerMove, true);
      window.addEventListener('pointerdown', onPointerDownCapture, true);
      window.addEventListener('mousedown', onPointerDownCapture, true);
      window.addEventListener('pointerup', onPointerUpCapture, true);
      window.addEventListener('pointercancel', onPointerCancel, true);
      window.addEventListener('click', onClickCapture, true);
      window.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('keyup', onKeyUp, true);
      window.addEventListener('blur', onWinBlur);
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
        window.removeEventListener('pointerup', onPointerUpCapture, true);
        window.removeEventListener('pointercancel', onPointerCancel, true);
        window.removeEventListener('click', onClickCapture, true);
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('keyup', onKeyUp, true);
        window.removeEventListener('blur', onWinBlur);
        window.removeEventListener('scroll', onScrollOrResize, true);
        window.removeEventListener('resize', onScrollOrResize);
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
      let el = null;
      try {
        const stack = typeof document.elementsFromPoint === 'function' ? document.elementsFromPoint(x, y) : [];
        for (const node of stack) {
          if (!node || node.nodeType !== 1 || node.closest?.('baseline-review-overlay')) continue;
          if (SKIP_COPY_TAGS.has(node.tagName) || CONTAINER_TAGS.has(node.tagName)) continue;
          if (node.querySelector?.(BLOCK_CHILD_SEL)) continue;
          if (rawCopyText(node)) { el = node; break; }
        }
      } catch {}
      if (!el) {
        const cand = this._pickTargetAt(x, y, fallback);
        if (!cand || SKIP_COPY_TAGS.has(cand.tagName) || CONTAINER_TAGS.has(cand.tagName)) return null;
        if (cand.querySelector?.(BLOCK_CHILD_SEL)) return null;
        el = cand;
      }
      return rawCopyText(el) ? el : null;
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

    _startCopyEdit(el) {
      if (this._stressPreset && this._stressPreset !== 'real') {
        this._notify('Switch Stress back to Real before editing copy');
        return;
      }
      this._cancelActiveCopyEdit(true);
      const before = rawCopyText(el);
      if (!before) return;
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

      try { el.contentEditable = 'plaintext-only'; } catch { el.contentEditable = 'true'; }
      if (!el.isContentEditable) el.contentEditable = 'true';
      el.style.outline = '2px dashed #f59e0b';
      el.style.outlineOffset = '2px';

      let finished = false;
      const cleanup = () => {
        el.removeEventListener('keydown', onKeyDown);
        el.removeEventListener('blur', onBlur);
        if (hadAttr && prevAttr !== null) el.setAttribute('contenteditable', prevAttr);
        else el.removeAttribute('contenteditable');
        el.style.outline = prevOutline;
        el.style.outlineOffset = prevOffset;
        this._activeCopyEdit = null;
      };

      const finish = async (cancelled) => {
        if (finished) return;
        finished = true;
        const after = rawCopyText(el);
        cleanup();
        if (cancelled || !after || after === before) {
          if (after !== before) el.textContent = before;
          return;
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
        const payload = {
          kind: 'copy',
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
          ...(rt ? { runtime: rt } : {}),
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
          return this._notify('Save failed');
        }
        const data = await res.json();
        if (data.store) this._applyStore(data.store);
        else await this._refresh(true);
        this._notify('Saved copy edit');
      };

      const onKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          finish(true);
        } else if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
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
      el.focus();
    }

    _cancelActiveCopyEdit(cancelled) {
      if (this._activeCopyEdit) {
        this._activeCopyEdit.finish(cancelled);
      }
    }

    _setMotionPaused(paused) {
      const next = Boolean(paused);
      if (next === this.state.motionPaused && (next ? Boolean(this._pauseStyleEl) : !this._pauseStyleEl)) return;
      this.state.motionPaused = next;
      if (next) {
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
          if (!video.paused && !video.ended) {
            try { video.pause(); this._pausedVideos.push(video); } catch {}
          }
        }
        if (!this._pauseStyleEl && document.head) {
          const style = document.createElement('style');
          style.setAttribute('data-baseline-review-pause', '');
          style.textContent = '*:not(baseline-review-overlay):not(baseline-review-overlay *), *:not(baseline-review-overlay):not(baseline-review-overlay *)::before, *:not(baseline-review-overlay):not(baseline-review-overlay *)::after { animation-play-state: paused !important; transition: none !important; }';
          document.head.appendChild(style);
          this._pauseStyleEl = style;
        }
      } else {
        for (const anim of this._pausedAnims) {
          try { anim.play(); } catch {}
        }
        this._pausedAnims = [];
        for (const video of this._pausedVideos) {
          try { video.play()?.catch?.(() => {}); } catch {}
        }
        this._pausedVideos = [];
        if (this._pauseStyleEl) {
          this._pauseStyleEl.remove();
          this._pauseStyleEl = null;
        }
      }
      if (this.els.pauseMotionBtn) {
        this.els.pauseMotionBtn.setAttribute('aria-pressed', String(next));
        const lbl = this.els.pauseMotionBtn.querySelector('span');
        if (lbl) lbl.textContent = next ? 'Paused' : 'Pause';
      }
    }

    _syncSendStyle() {
      const openCount = this.state.comments.filter((c) => isActiveStatus(c.status)).length;
      const unsentCount = this.state.comments.filter(
        (c) => c.status === 'open' && (!this.state.lastSentAt || String(c.updatedAt || c.createdAt || '') > this.state.lastSentAt),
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
      this.els.tunerPickBtn.setAttribute('aria-pressed', String(this.state.tunePickMode));
      this.els.pickHint.hidden = this._shellHosted || !(this.state.pickMode || this.state.tunePickMode || this.state.copyMode);
      if (this.state.tunePickMode && this.els.pickHintText) {
        this.els.pickHintText.textContent = 'Click any element to tune · Esc exits';
      }
      this._setPickStylesheet(this.state.pickMode || this.state.tunePickMode);
      if (!this.state.tunePickMode) {
        try { window.getSelection()?.removeAllRanges?.(); } catch {}
      }
      if (!this.state.tunePickMode && !this.state.copyMode && !this.state.pickMode) {
        this.state.hoverEl = null;
        this.els.hoverBox.hidden = true;
        this.els.hoverTip.hidden = true;
      }
    }

    _applyTunerEdit(ctrl, rawNum) {
      const valueStr = `${rawNum}${ctrl.unit || ''}`;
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
          restore: () => {
            if (hadInline) ctrl.targetEl.style.setProperty(ctrl.property, inlineBefore, inlinePriority);
            else ctrl.targetEl.style.removeProperty(ctrl.property);
          },
        };
        this._tunerEdits.set(key, entry);
      } else {
        entry.after = valueStr;
      }
      ctrl.targetEl.style.setProperty(ctrl.property, valueStr);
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
      for (const entry of this._tunerEdits.values()) {
        try { entry.restore(); } catch {}
      }
      this._tunerEdits.clear();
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
      const tunerChanges = Array.from(this._tunerEdits.values()).map(({ target, property, before, after }) => ({
        target,
        property,
        before,
        after,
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
      const shortSrc = formatSourceShort(sourceFor(el));
      lbl.textContent = shortSrc ? `${labelFor(el)} · ${shortSrc}` : labelFor(el);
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
      if (this._shellHosted) {
        this._setPickMode(false);
        this._layoutTargetBoxes();
        try {
          window.parent.postMessage({
            type: 'baseline-review:comment-draft',
            draft: this.state.draft,
            title: shortSrc ? `${selector} · ${shortSrc}` : selector,
          }, window.location.origin);
        } catch {}
        return;
      }
      this.els.composerTarget.textContent = shortSrc ? `${selector} · ${shortSrc}` : selector;
      this.els.textarea.value = '';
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
      });
      if (!res.ok) return this._notify('Delete failed');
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

      if (hadInitial && origin === 'remote') {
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
      const open = this._routeComments().filter((c) => isActiveStatus(c.status));
      open.forEach((comment, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pin';
        btn.dataset.id = comment.id;
        btn.dataset.status = comment.status || 'open';
        btn.textContent = String(idx + 1);
        btn.setAttribute('aria-label', `Pin ${idx + 1}: ${comment.text || comment.selector}`);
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
      sel.textContent = `${comment.id} · ${comment.selector}${regionNote}${groupNote}${statusBadge}`;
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

      if (Array.isArray(comment.tags) && comment.tags.length) {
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

      if (hasNearby) {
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
      toggle.dataset.act = isActiveStatus(comment.status) ? 'resolve' : 'reopen';
      toggle.dataset.id = comment.id;
      toggle.textContent = isActiveStatus(comment.status) ? 'Resolve' : 'Reopen';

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
        window.scrollTo({
          top: Math.max(0, comment.region.y - window.innerHeight / 3),
          left: Math.max(0, comment.region.x - window.innerWidth / 3),
          behavior: 'smooth',
        });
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
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const tRect = target.getBoundingClientRect();
      if (this.state.drawerOpen && !this.els.drawer.hidden) {
        const dRect = this.els.drawer.getBoundingClientRect();
        const overlapsDrawer = tRect.right > dRect.left - 12 && tRect.bottom > dRect.top && tRect.top < dRect.bottom;
        this.els.drawer.dataset.side = overlapsDrawer ? 'left' : '';
      } else {
        this.els.drawer.dataset.side = '';
      }
      const clearance = this._toolbarClearance();
      if (tRect.bottom > window.innerHeight - clearance) {
        window.scrollBy({ top: Math.round(tRect.bottom - (window.innerHeight - clearance) + 24), behavior: 'smooth' });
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
