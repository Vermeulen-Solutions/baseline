export function safeShellPath(value) {
  const raw = String(value ?? '/').trim();
  if (!raw || raw.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) return '/';
  const noHash = raw.split('#')[0];
  const normalized = noHash.startsWith('/') ? noHash : `/${noHash}`;
  return /^\/(?:index\.html?)?$/i.test(normalized) ? '/' : normalized;
}

const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function renderReviewShell({ path: rawPath = '/', width = 390, dual = false, compareUrl = '' } = {}) {
  const targetPath = safeShellPath(rawPath);
  const hasWidth = width !== undefined && width !== null && String(width).trim() !== '';
  const parsedWidth = hasWidth ? Number(width) : NaN;
  const w = Number.isFinite(parsedWidth) ? Math.min(1600, Math.max(320, Math.round(parsedWidth))) : 390;
  const safeCompare = compareUrl && /^https?:\/\//i.test(String(compareUrl)) ? String(compareUrl).trim() : '';
  const isDual = Boolean(dual);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Baseline Review · ${escHtml(targetPath)}</title>
  <style>
    :root {
      color-scheme: dark;
      --bg-canvas: #09090b;
      --bg-chrome: #111114;
      --bg-panel: #16161a;
      --bg-elev: #1e1e24;
      --line: rgba(255, 255, 255, 0.08);
      --line-strong: rgba(255, 255, 255, 0.16);
      --text: #f4f4f5;
      --text-dim: #a1a1aa;
      --text-faint: #71717a;
      --accent: #f59e0b;
      --accent-ink: #18181b;
      --remix: #a78bfa;
      --ok: #4ade80;
      --bad: #f87171;
      --bar-h: 44px;
      --rail-w: 320px;
      --r: 8px;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      height: 100%;
      overflow: hidden;
      background: var(--bg-canvas);
      color: var(--text);
      font: 400 12px/1.35 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    body { display: flex; flex-direction: column; }

    /* Top studio bar */
    .bar {
      position: sticky;
      top: 0;
      z-index: 40;
      height: var(--bar-h);
      flex: 0 0 var(--bar-h);
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 10px;
      padding: 0 12px;
      background: var(--bg-chrome);
      border-bottom: 1px solid var(--line);
    }
    .bar-left { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .bar-center { display: flex; align-items: center; gap: 6px; }
    .bar-right { display: flex; align-items: center; justify-content: flex-end; gap: 6px; min-width: 0; }

    .sse-dot { width: 7px; height: 7px; border-radius: 999px; background: var(--text-faint); flex: 0 0 auto; }
    .sse-dot[data-sse="live"] { background: var(--ok); }
    .sse-dot[data-sse="reconnecting"] { background: var(--accent); }
    .sse-dot[data-sse="offline"] { background: var(--bad); }
    .brand-title { font-weight: 600; font-size: 12px; letter-spacing: -0.01em; white-space: nowrap; }

    .route {
      max-width: 210px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      border: 1px solid var(--line);
      background: var(--bg-panel);
      color: #d4d4d8;
      border-radius: var(--r);
      padding: 4px 9px;
      font: 500 11px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
      cursor: pointer;
    }
    .route:hover { background: var(--bg-elev); color: #fff; border-color: var(--line-strong); }

    .seg {
      display: inline-flex;
      align-items: center;
      background: var(--bg-panel);
      border: 1px solid var(--line);
      border-radius: var(--r);
      padding: 2px;
      gap: 2px;
    }
    .wbtn, .tbtn {
      height: 26px;
      padding: 0 9px;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      color: #d4d4d8;
      font: 500 11.5px/1 system-ui, -apple-system, sans-serif;
      cursor: pointer;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .wbtn:hover, .tbtn:hover { background: rgba(255, 255, 255, 0.08); color: #fff; }
    .wbtn:focus-visible, .tbtn:focus-visible, .btn:focus-visible, .route:focus-visible, .tab:focus-visible, .mbtn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    .wbtn[aria-pressed="true"], .tbtn[aria-expanded="true"], .tbtn[aria-pressed="true"] {
      background: var(--bg-elev);
      border-color: var(--line-strong);
      color: #fff;
      font-weight: 600;
    }
    .seg .wbtn[aria-pressed="true"] { background: #27272f; color: #fff; border-color: rgba(255, 255, 255, 0.14); }
    .btn {
      height: 28px;
      padding: 0 11px;
      border-radius: var(--r);
      border: 1px solid var(--line-strong);
      background: var(--bg-panel);
      color: var(--text);
      font: 500 12px/1 system-ui, -apple-system, sans-serif;
      cursor: pointer;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn:hover { background: var(--bg-elev); }
    .btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn--primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
    .btn--primary:hover { background: #fbbf24; border-color: #fbbf24; }
    .btn--remix { background: var(--remix); border-color: var(--remix); color: var(--accent-ink); font-weight: 600; }
    .btn--remix:hover { background: #c4b5fd; }
    .btn--ghost { background: transparent; border-color: var(--line); color: #d4d4d8; }
    .btn--sm { height: 24px; padding: 0 8px; font-size: 11px; border-radius: 6px; }
    .btn--danger { border-color: rgba(248, 113, 113, 0.35); color: #fca5a5; }
    .btn--keep { border-color: rgba(74, 222, 128, 0.4); color: #86efac; }
    .btn--send[data-has-unsent="true"] { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
    .badge {
      min-width: 17px; height: 17px; padding: 0 5px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
      font: 600 10.5px/17px system-ui, sans-serif;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
    .btn--send[data-has-unsent="true"] .badge { background: rgba(24, 24, 27, 0.25); color: var(--accent-ink); }
    .badge[hidden] { display: none; }

    .size { color: var(--text-dim); font: 500 11px/1.2 ui-monospace, monospace; font-variant-numeric: tabular-nums; }
    .diag-pill {
      height: 24px; padding: 0 8px; border-radius: 999px;
      border: 1px solid rgba(74, 222, 128, 0.28);
      background: rgba(74, 222, 128, 0.08);
      color: #86efac;
      font: 600 11px/1 system-ui, sans-serif;
      cursor: pointer; white-space: nowrap;
    }
    .diag-pill[data-level="warn"] { border-color: rgba(245, 158, 11, 0.4); background: rgba(245, 158, 11, 0.1); color: #fcd34d; }
    .diag-pill[data-level="error"] { border-color: rgba(248, 113, 113, 0.45); background: rgba(248, 113, 113, 0.12); color: #fca5a5; }
    .remix-pending {
      display: inline-flex; align-items: center; gap: 6px;
      height: 26px; padding: 0 9px; border-radius: 999px;
      border: 1px solid rgba(167, 139, 250, 0.4);
      background: rgba(167, 139, 250, 0.12);
      color: #ddd6fe; font-size: 11px; font-weight: 500; white-space: nowrap;
    }
    .remix-pending[hidden] { display: none; }
    .remix-pulse { width: 7px; height: 7px; border-radius: 999px; background: var(--remix); animation: brPulse 1.2s ease-in-out infinite; }
    @keyframes brPulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
    @media (prefers-reduced-motion: reduce) { .remix-pulse { animation: none; } }

    /* Popovers anchored under top bar */
    .pop {
      position: fixed;
      top: calc(var(--bar-h) + 6px);
      z-index: 60;
      width: min(300px, calc(100vw - 24px));
      background: var(--bg-panel);
      border: 1px solid var(--line-strong);
      border-radius: 10px;
      padding: 10px;
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.65);
      display: grid;
      gap: 8px;
    }
    .pop[hidden] { display: none; }
    .pop--left { left: 12px; }
    .pop--right { right: 12px; width: min(260px, calc(100vw - 24px)); }
    .pop h3 { margin: 0; font-size: 11.5px; font-weight: 600; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.04em; }
    .pop-list { list-style: none; margin: 0; padding: 0; max-height: 280px; overflow-y: auto; display: grid; gap: 3px; }
    .pop-item {
      width: 100%; text-align: left; border: 0; background: transparent; color: #e4e4e7;
      border-radius: 6px; padding: 6px 8px; font: 400 12px/1.25 ui-monospace, monospace; cursor: pointer;
    }
    .pop-item:hover, .pop-item[aria-current="true"] { background: rgba(245, 158, 11, 0.14); color: #fcd34d; }
    .input {
      width: 100%;
      border-radius: 7px;
      border: 1px solid var(--line-strong);
      background: #0d0d10;
      color: var(--text);
      padding: 6px 8px;
      font: inherit;
      font-size: 12px;
    }
    .input:focus { outline: 2px solid var(--accent); outline-offset: 0; border-color: transparent; }
    .pop-row { display: flex; gap: 6px; align-items: center; }
    .diag-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 5px; font-size: 11.5px; }
    .diag-list li { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 8px; border-radius: 6px; background: rgba(255, 255, 255, 0.04); }
    .diag-list .ok { color: var(--ok); }
    .inspect-item {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      width: 100%; padding: 6px 8px; border-radius: 7px; border: 1px solid transparent;
      background: transparent; color: #e4e4e7; font: inherit; font-size: 12px; cursor: pointer; text-align: left;
    }
    .inspect-item:hover { background: rgba(255, 255, 255, 0.06); }
    .inspect-item[aria-pressed="true"] { background: rgba(245, 158, 11, 0.14); border-color: rgba(245, 158, 11, 0.35); color: #fcd34d; }
    .inspect-sep { height: 1px; background: var(--line); margin: 2px 0; }

    /* Main workspace: stage + docked right inspector rail */
    .workspace {
      flex: 1 1 auto;
      min-height: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr) var(--rail-w);
    }
    body[data-rail="closed"] .workspace { grid-template-columns: minmax(0, 1fr); }
    body[data-rail="closed"] .inspector-rail { display: none; }

    .stage-col {
      position: relative;
      min-width: 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      background: radial-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 1px) 0 0 / 20px 20px var(--bg-canvas);
    }
    .stage {
      flex: 1 1 auto;
      min-height: 0;
      overflow: auto;
      padding: 14px 14px 66px;
      display: block;
      position: relative;
    }
    .stage-fit { margin-inline: auto; width: max-content; }
    .stage-fit[hidden] { display: none; }
    .stage[data-full="true"] { padding: 0; overflow: hidden; }
    .stage[data-full="true"] .stage-fit { width: 100% !important; height: 100% !important; margin: 0; }
    .stage[data-full="true"] .frame-wrap { width: 100%; height: 100%; transform: none !important; }
    .stage[data-full="true"] #review-frame { width: 100% !important; height: 100% !important; border-radius: 0; outline: 0; box-shadow: none; }
    .stage[data-full="true"] #resize-handle { display: none; }

    .frame-wrap {
      width: max-content;
      position: relative;
      display: flex;
      align-items: stretch;
      transform-origin: top left;
    }
    iframe {
      display: block;
      flex: 0 0 auto;
      margin-inline: auto;
      box-sizing: content-box;
      width: ${w}px;
      max-width: none;
      height: calc(100dvh - 134px);
      min-height: 360px;
      border: 0;
      outline: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 10px;
      background: #111113;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
    }
    .dual-stage {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 16px;
      align-items: start;
      width: 100%;
      height: 100%;
    }
    .dual-stage[hidden] { display: none; }
    .dual-pane { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
    .dual-pane__head {
      display: flex; align-items: center; justify-content: space-between;
      font: 500 10.5px/1.2 ui-monospace, monospace; color: var(--text-faint); padding: 0 2px;
    }
    .dual-pane[data-active="true"] .dual-pane__head { color: var(--accent); }
    .dual-pane[data-active="true"] iframe { outline: 2px solid var(--accent); }
    .dual-desktop-fit { width: 100%; overflow: hidden; }
    .dual-desktop-inner { width: 1440px; transform-origin: top left; }
    .dual-desktop-inner iframe { width: 1440px; }
    .dual-phone iframe { width: 390px; }

    .compare-stage {
      position: relative; width: 100%; height: calc(100dvh - 134px); min-height: 360px;
      border-radius: 10px; overflow: hidden; outline: 1px solid var(--line-strong);
    }
    .compare-stage[hidden] { display: none; }
    .compare-stage iframe { position: absolute; inset: 0; width: 100% !important; height: 100% !important; border-radius: 0; outline: 0; box-shadow: none; }
    .compare-top { position: absolute; inset: 0; clip-path: inset(0 50% 0 0); z-index: 2; }
    .compare-divider { position: absolute; top: 0; bottom: 0; left: 50%; width: 4px; margin-left: -2px; background: var(--accent); z-index: 5; cursor: ew-resize; touch-action: none; }
    .compare-divider::after {
      content: "⇄"; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
      width: 28px; height: 28px; border-radius: 999px; background: var(--accent); color: var(--accent-ink);
      font-weight: 700; display: grid; place-items: center;
    }
    .compare-badge {
      position: absolute; top: 10px; z-index: 6; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600;
      background: rgba(17, 17, 20, 0.9); border: 1px solid var(--line-strong); pointer-events: none;
    }
    .compare-badge--left { left: 10px; color: var(--accent); }
    .compare-badge--right { right: 10px; color: #d4d4d8; }

    .resize-handle { width: 14px; margin-left: 4px; flex: 0 0 auto; cursor: ew-resize; display: grid; place-items: center; border-radius: 999px; touch-action: none; }
    .resize-grip { width: 4px; height: 40px; border-radius: 999px; background: rgba(255, 255, 255, 0.22); }
    .resize-handle:hover .resize-grip, .resize-handle[data-dragging="true"] .resize-grip { background: var(--accent); }

    /* Compact floating interaction mode bar */
    .mode-pill {
      position: absolute;
      left: 50%;
      bottom: 14px;
      transform: translateX(-50%);
      z-index: 25;
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 4px;
      border-radius: 999px;
      background: rgba(22, 22, 26, 0.94);
      backdrop-filter: blur(12px);
      border: 1px solid var(--line-strong);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
    }
    .mbtn {
      height: 30px;
      padding: 0 13px;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: #d4d4d8;
      font: 500 12px/1 system-ui, sans-serif;
      cursor: pointer;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .mbtn:hover { background: rgba(255, 255, 255, 0.08); color: #fff; }
    .mbtn[aria-pressed="true"] { background: var(--accent); color: var(--accent-ink); font-weight: 600; }
    .mbtn[data-cmd="remix"][aria-pressed="true"] { background: var(--remix); color: var(--accent-ink); }
    .m-sep { width: 1px; height: 18px; background: var(--line); margin: 0 2px; }
    .pane-chip { font: 500 10.5px/1 ui-monospace, monospace; color: var(--accent); padding: 0 7px; white-space: nowrap; }
    .pane-chip[hidden] { display: none; }

    /* Docked Right Inspector Rail */
    .inspector-rail {
      display: flex;
      flex-direction: column;
      min-height: 0;
      background: var(--bg-chrome);
      border-left: 1px solid var(--line);
      z-index: 30;
    }
    .rail-tabs {
      flex: 0 0 auto;
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 2px;
      padding: 6px;
      border-bottom: 1px solid var(--line);
      background: var(--bg-chrome);
    }
    .tab {
      height: 28px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text-dim);
      font: 500 11.5px/1 system-ui, sans-serif;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      white-space: nowrap;
    }
    .tab:hover { color: var(--text); background: rgba(255, 255, 255, 0.05); }
    .tab[aria-selected="true"] { background: var(--bg-elev); color: #fff; font-weight: 600; }
    .tab-dot { width: 6px; height: 6px; border-radius: 999px; background: var(--remix); display: inline-block; }
    .tab-dot[hidden] { display: none; }

    .rail-pane {
      flex: 1 1 auto;
      min-height: 0;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .rail-pane[hidden] { display: none; }
    .rail-scroll {
      flex: 1 1 auto;
      min-height: 0;
      min-width: 0;
      overflow-x: hidden;
      overflow-y: auto;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .rail-foot {
      flex: 0 0 auto;
      padding: 10px 12px;
      border-top: 1px solid var(--line);
      background: var(--bg-chrome);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .sec { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; }
    .sec + .sec { padding-top: 12px; border-top: 1px solid var(--line); }
    .sec-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .sec-title { margin: 0; font-size: 10.5px; font-weight: 600; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.05em; }

    /* Design tab (Mood + Element Tune merged) */
    .dial { display: grid; gap: 4px; }
    .dial-top { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; color: #e4e4e7; }
    .dial-val { font: 500 11px/1 ui-monospace, monospace; color: #fcd34d; }
    input[type="range"] { width: 100%; accent-color: var(--accent); margin: 0; height: 18px; }
    .select {
      width: 100%;
      height: 28px;
      padding: 0 8px;
      border-radius: 7px;
      border: 1px solid var(--line-strong);
      background: var(--bg-panel);
      color: var(--text);
      font: 500 11.5px/26px system-ui, sans-serif;
      cursor: pointer;
    }
    .mood-colors { display: grid; gap: 5px; }
    .mood-color { display: grid; grid-template-columns: 24px 1fr auto; align-items: center; gap: 7px; font-size: 11px; }
    .mood-color input[type="color"] { width: 24px; height: 20px; padding: 0; border: 1px solid var(--line-strong); border-radius: 5px; background: transparent; cursor: pointer; }
    .mood-color-name { font-family: ui-monospace, monospace; color: #d4d4d8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mood-color-hex { font-family: ui-monospace, monospace; color: var(--text-faint); font-size: 10.5px; }
    .mood-contrast { display: grid; gap: 4px; }
    .wcag-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 4px 7px; border-radius: 6px; background: rgba(255, 255, 255, 0.03); font-size: 11px; }
    .wcag-badge { font: 700 10px/1 ui-monospace, monospace; padding: 2px 5px; border-radius: 4px; }
    .wcag-aaa, .wcag-aa { background: rgba(74, 222, 128, 0.16); color: #86efac; }
    .wcag-large { background: rgba(245, 158, 11, 0.18); color: #fcd34d; }
    .wcag-fail { background: rgba(248, 113, 113, 0.2); color: #fca5a5; }
    .empty-hint { font-size: 11.5px; color: var(--text-faint); line-height: 1.4; padding: 8px; border-radius: 7px; background: rgba(255, 255, 255, 0.02); border: 1px dashed var(--line); }

    /* Layers tab */
    .order-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 5px; }
    .order-item {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding: 6px 8px; border-radius: 7px; background: var(--bg-panel); border: 1px solid var(--line); font-size: 11.5px;
    }
    .order-item:hover { border-color: var(--line-strong); }
    .order-item__label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; flex: 1 1 auto; }
    .order-item__btns { display: flex; gap: 3px; flex: 0 0 auto; }
    .insert-slot {
      width: 100%; display: flex; align-items: center; justify-content: center; gap: 6px;
      height: 14px; border: 0; background: transparent; color: var(--text-faint);
      font: 600 10px/1 system-ui, sans-serif; cursor: pointer; opacity: 0; transition: opacity 120ms ease;
    }
    .insert-slot::before, .insert-slot::after { content: ""; flex: 1; height: 1px; background: rgba(167, 139, 250, 0.35); }
    .order-list:hover .insert-slot, .insert-slot:focus-visible, .insert-slot:hover { opacity: 1; }
    .insert-slot:hover { color: #ddd6fe; }

    /* Remix tab */
    .card {
      min-width: 0;
      max-width: 100%;
      padding: 10px;
      border-radius: 9px;
      background: var(--bg-panel);
      border: 1px solid var(--line);
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 9px;
    }
    .card--remix { border-color: rgba(167, 139, 250, 0.35); }
    .card[hidden] { display: none; }
    .pill-grid { display: flex; flex-wrap: wrap; gap: 5px; }
    .vbtn {
      height: 25px; padding: 0 9px; border-radius: 6px;
      border: 1px solid var(--line-strong); background: rgba(255, 255, 255, 0.04);
      color: #e4e4e7; font: 500 11px/1 system-ui, sans-serif; cursor: pointer; white-space: nowrap;
    }
    .vbtn:hover { background: rgba(255, 255, 255, 0.1); }
    .vbtn:disabled { opacity: 0.38; cursor: not-allowed; }
    .vbtn[aria-pressed="true"] { background: var(--remix); border-color: var(--remix); color: var(--accent-ink); font-weight: 600; }
    .variant-select {
      height: 28px;
      padding: 0 10px;
      border-radius: 7px;
      border: 1px solid rgba(167, 139, 250, 0.45);
      background: rgba(167, 139, 250, 0.14);
      color: #ede9fe;
      font: 600 11.5px/26px system-ui, sans-serif;
      cursor: pointer;
    }
    .variant-select[hidden] { display: none; }
    .variant-select option { background: #16161a; color: #f4f4f5; }
    .variant-summary { font-size: 11px; color: var(--text-dim); line-height: 1.35; }
    .variant-warn { font-size: 11px; color: #fca5a5; }
    .variant-warn[hidden] { display: none; }
    .chip {
      height: 24px; padding: 0 9px; border-radius: 999px;
      border: 1px solid rgba(167, 139, 250, 0.3); background: rgba(255, 255, 255, 0.04);
      color: #ddd6fe; font: 500 11px/1 system-ui, sans-serif; cursor: pointer;
    }
    .chip[aria-pressed="true"] { background: var(--remix); border-color: var(--remix); color: var(--accent-ink); font-weight: 600; }
    .chip--amber { border-color: var(--line-strong); color: #d4d4d8; }
    .chip--amber[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
    .scope-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; min-width: 0; }
    .row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
    .row-between { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; min-width: 0; }
    textarea.input { resize: vertical; min-height: 54px; line-height: 1.35; }

    /* Notes tab */
    .note-list { display: grid; gap: 7px; }
    .note-card {
      padding: 8px 9px; border-radius: 8px;
      background: var(--bg-panel); border: 1px solid var(--line); display: grid; gap: 5px;
    }
    .note-meta { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 10.5px; color: var(--text-faint); font-family: ui-monospace, monospace; }
    .note-sel { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #fcd34d; }
    .note-text { font-size: 11.5px; color: #e4e4e7; line-height: 1.35; white-space: pre-wrap; word-break: break-word; }
    .note-actions { display: flex; gap: 4px; justify-content: flex-end; }
    .send-card {
      flex: 0 0 auto;
      padding: 10px 12px;
      border-top: 1px solid var(--line);
      background: #141418;
      display: grid;
      gap: 7px;
    }
    .send-card[hidden] { display: none; }

    @media (max-width: 960px) {
      .bar { grid-template-columns: auto 1fr auto; }
      .brand-title { display: none; }
      :root { --rail-w: 280px; }
    }
  </style>
</head>
<body data-rail="open">
  <header class="bar" role="banner">
    <div class="bar-left">
      <span class="sse-dot" id="sse-dot" data-sse="live" title="Live sync"></span>
      <span class="brand-title">Baseline</span>
      <button type="button" class="route" id="route-label" aria-expanded="false" aria-controls="route-pop" title="Switch route">${escHtml(targetPath)}</button>
      <button type="button" class="diag-pill" id="diag-btn" data-level="ok" aria-expanded="false" title="Live viewport checks">Checks OK</button>
    </div>
    <div class="bar-center">
      <div class="seg" role="group" aria-label="Viewport mode">
        <button type="button" class="wbtn" id="dual-btn" aria-pressed="${isDual}" title="Show 1440px Desktop and 390px Phone side by side">Dual</button>
        <button type="button" class="wbtn" data-full="1" aria-pressed="false">Full</button>
        <button type="button" class="wbtn" data-w="1440" aria-pressed="${!isDual && w === 1440}">1440</button>
        <button type="button" class="wbtn" data-w="768" aria-pressed="${!isDual && w === 768}">768</button>
        <button type="button" class="wbtn" data-w="390" aria-pressed="${!isDual && w === 390}">390</button>
      </div>
      ${safeCompare ? `<button type="button" class="wbtn" id="compare-btn" aria-pressed="false" title="Compare local branch against ${escHtml(safeCompare)}">Compare</button>` : ''}
      <span class="size" id="size-label">${w}px</span>
    </div>
    <div class="bar-right">
      <span class="remix-pending" id="remix-pending" hidden><span class="remix-pulse" aria-hidden="true"></span><span id="remix-pending-text">Working…</span></span>
      <button type="button" class="tbtn" id="inspect-btn" aria-expanded="false" aria-controls="inspect-pop" title="Viewport overlays and emulation">Inspect</button>
      <button type="button" class="tbtn" id="rail-toggle" aria-expanded="true" aria-controls="inspector-rail" title="Toggle inspector panel">Inspector</button>
      <button type="button" class="btn btn--send" id="dock-send" data-has-unsent="false">Send <span class="badge" id="dock-unsent" hidden>0</span></button>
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
  </div>

  <div class="workspace">
    <div class="stage-col">
      <main class="stage" id="stage">
        <div class="stage-fit" id="stage-fit" ${isDual ? 'hidden' : ''}>
          <div class="frame-wrap" id="frame-wrap">
            <iframe id="review-frame" title="Review viewport" src="${isDual ? 'about:blank' : escHtml(targetPath)}"></iframe>
            <div class="resize-handle" id="resize-handle" role="separator" aria-orientation="vertical" aria-label="Resize viewport width" aria-valuemin="320" aria-valuemax="1600" aria-valuenow="${w}" tabindex="0">
              <span class="resize-grip" aria-hidden="true"></span>
            </div>
          </div>
        </div>

        <div class="dual-stage" id="dual-stage" ${isDual ? '' : 'hidden'}>
          <div class="dual-pane" id="pane-desktop" data-active="true">
            <div class="dual-pane__head"><span>Desktop · 1440px</span><span id="dual-desk-scale"></span></div>
            <div class="dual-desktop-fit" id="dual-desktop-fit">
              <div class="dual-desktop-inner" id="dual-desktop-inner">
                <iframe id="dual-frame-desktop" title="Desktop preview 1440px" src="${isDual ? escHtml(targetPath) : 'about:blank'}"></iframe>
              </div>
            </div>
          </div>
          <div class="dual-pane dual-phone" id="pane-phone" data-active="false">
            <div class="dual-pane__head"><span>Phone · 390px</span></div>
            <iframe id="dual-frame-phone" title="Phone preview 390px" src="${isDual ? escHtml(targetPath) : 'about:blank'}"></iframe>
          </div>
        </div>

        ${safeCompare ? `<div class="compare-stage" id="compare-stage" hidden>
          <span class="compare-badge compare-badge--left">Local branch</span>
          <span class="compare-badge compare-badge--right">Compare</span>
          <iframe id="compare-frame-right" title="Compare target" src="about:blank"></iframe>
          <div class="compare-top" id="compare-top">
            <iframe id="compare-frame-left" title="Local branch preview" src="about:blank"></iframe>
          </div>
          <div class="compare-divider" id="compare-divider" role="separator" aria-orientation="vertical" aria-label="Drag to compare" tabindex="0"></div>
        </div>` : ''}
      </main>

      <div class="mode-pill" role="toolbar" aria-label="Canvas tools">
        <button type="button" class="mbtn" data-cmd="pick" aria-pressed="false" title="Click element or drag region (c)">Comment</button>
        <button type="button" class="mbtn" data-cmd="remix" aria-pressed="false" title="Click section or block to request A/B/C remixes (r)">Remix</button>
        <button type="button" class="mbtn" data-cmd="copy-edit" aria-pressed="false" title="Edit heading or paragraph copy inline (e)">Edit text</button>
        <span class="pane-chip" id="mode-hint" hidden></span>
        <span class="pane-chip" id="pane-chip" ${isDual ? '' : 'hidden'}>1440</span>
        <span class="m-sep" id="pane-sep" ${isDual ? '' : 'hidden'}></span>
      </div>
    </div>

    <aside class="inspector-rail" id="inspector-rail" aria-label="Studio inspector">
      <div class="rail-tabs" role="tablist" aria-label="Inspector tabs">
        <button type="button" class="tab" role="tab" id="tab-design" data-tab="design" aria-selected="true" aria-controls="pane-design">Design</button>
        <button type="button" class="tab" role="tab" id="tab-layers" data-tab="layers" aria-selected="false" aria-controls="pane-layers">Layers</button>
        <button type="button" class="tab" role="tab" id="tab-remix" data-tab="remix" aria-selected="false" aria-controls="pane-remix">Remix <span class="tab-dot" id="remix-tab-dot" hidden></span></button>
        <button type="button" class="tab" role="tab" id="tab-notes" data-tab="notes" aria-selected="false" aria-controls="pane-notes">Notes <span class="badge" id="dock-count">0</span></button>
      </div>

      <!-- DESIGN TAB: Unified Mood + Element Tune -->
      <section class="rail-pane" id="pane-design" role="tabpanel" aria-labelledby="tab-design">
        <div class="rail-scroll">
          <div class="sec">
            <div class="sec-head"><h3 class="sec-title">Macro dials</h3></div>
            <label class="dial">
              <span class="dial-top"><span>Display scale</span><span class="dial-val" id="mood-display-val">1.00×</span></span>
              <input type="range" id="mood-display" min="0.8" max="1.25" step="0.02" value="1">
            </label>
            <label class="dial">
              <span class="dial-top"><span>Vertical airiness</span><span class="dial-val" id="mood-rhythm-val">1.00×</span></span>
              <input type="range" id="mood-rhythm" min="0.7" max="1.35" step="0.05" value="1">
            </label>
            <label class="dial">
              <span class="dial-top"><span>Card radius</span><span class="dial-val" id="mood-radius-val">default</span></span>
              <input type="range" id="mood-radius" min="0" max="36" step="2" value="16">
            </label>
          </div>
          <div class="sec">
            <h3 class="sec-title">Type pairing preview</h3>
            <select class="select" id="mood-font" aria-label="Preview font pairing">
              <option value="">Keep site fonts</option>
              <option value="space-inter">Space Grotesk + Inter</option>
              <option value="instrument-inter">Instrument Serif + Inter</option>
              <option value="syne-dm">Syne + DM Sans</option>
              <option value="fraunces-jakarta">Fraunces + Plus Jakarta Sans</option>
              <option value="jakarta-inter">Plus Jakarta Sans + Inter</option>
            </select>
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
            <div id="tune-element-wrap"><div class="empty-hint">Click Pick element to adjust font size, line height, padding, gap, or radius on any element.</div></div>
            <div id="tune-root-wrap"></div>
          </div>
        </div>
        <div class="rail-foot">
          <button type="button" class="btn btn--ghost" id="mood-reset">Reset</button>
          <button type="button" class="btn btn--primary" id="mood-send">Send changes</button>
        </div>
      </section>

      <!-- LAYERS TAB: Section Order + Add section -->
      <section class="rail-pane" id="pane-layers" role="tabpanel" aria-labelledby="tab-layers" hidden>
        <div class="rail-scroll">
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
            <div class="row-between">
              <span class="size" id="insert-slot-label">After section</span>
              <div class="row">
                <button type="button" class="vbtn" id="insert-pos-before" aria-pressed="false">Before</button>
                <button type="button" class="vbtn" id="insert-pos-after" aria-pressed="true">After</button>
              </div>
            </div>
            <div class="pill-grid" id="insert-types"></div>
            <textarea class="input" id="insert-note" rows="2" placeholder="Optional direction (e.g. 3-column quotes, cardless)…"></textarea>
            <div class="row-between">
              <div class="row">
                <span class="size">Variants:</span>
                <button type="button" class="vbtn" id="insert-n2" aria-pressed="false">2</button>
                <button type="button" class="vbtn" id="insert-n3" aria-pressed="true">3</button>
              </div>
              <button type="button" class="btn btn--remix btn--sm" id="insert-submit">Request section</button>
            </div>
          </div>
        </div>
        <div class="rail-foot">
          <button type="button" class="btn btn--ghost" id="order-reset">Reset</button>
          <button type="button" class="btn btn--primary" id="order-send">Send order</button>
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
            <div class="pill-grid" id="variant-pills"></div>
            <div class="variant-summary" id="variant-summary"></div>
            <div class="variant-warn" id="variant-warn" hidden>Selector missing on this route</div>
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
              <button type="button" class="btn btn--remix btn--sm" id="remix-submit">Request variants</button>
            </div>
          </div>

          <div class="empty-hint" id="remix-empty">Pick <strong>Remix</strong> in the bottom toolbar and click any section or block on the page to request A/B/C alternatives.</div>
        </div>
      </section>

      <!-- NOTES TAB: Comment composer + list + Send verdict -->
      <section class="rail-pane" id="pane-notes" role="tabpanel" aria-labelledby="tab-notes" hidden>
        <div class="rail-scroll">
          <div class="card" id="comment-composer" hidden>
            <div class="row-between">
              <span class="sec-title" style="color:#fcd34d;">New note</span>
              <button type="button" class="btn btn--sm btn--ghost" id="comment-cancel">Cancel</button>
            </div>
            <div class="size" id="comment-target" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></div>
            <div class="pill-grid" id="comment-tags"></div>
            <textarea class="input" id="comment-text" rows="3" placeholder="What should change here?"></textarea>
            <div class="row-between">
              <button type="button" class="btn btn--sm btn--keep" id="comment-keep">Mark Keep</button>
              <button type="button" class="btn btn--sm btn--primary" id="comment-save">Save note</button>
            </div>
          </div>

          <div class="sec">
            <div class="sec-head">
              <h3 class="sec-title">Open notes</h3>
              <button type="button" class="btn btn--sm btn--ghost" id="notes-copy">Copy</button>
            </div>
            <div class="note-list" id="notes-list"><div class="empty-hint">No open notes yet. Use Comment to pin feedback on any element or region.</div></div>
          </div>
        </div>

        <div class="send-card" id="send-card">
          <div class="row-between">
            <h3 class="sec-title">Send to agent</h3>
            <span class="size" id="send-meta"></span>
          </div>
          <div class="pill-grid" id="send-directions">
            <button type="button" class="chip chip--amber" data-dir="approve" aria-pressed="false">Approve</button>
            <button type="button" class="chip chip--amber" data-dir="on_track" aria-pressed="false">On track</button>
            <button type="button" class="chip chip--amber" data-dir="refine" aria-pressed="false">Refine</button>
            <button type="button" class="chip chip--amber" data-dir="rethink" aria-pressed="false">Rethink</button>
          </div>
          <div class="pop-row">
            <input type="number" class="input" id="send-mark" min="0" max="10" step="0.5" placeholder="Score /10" style="width:92px;flex:0 0 auto;">
            <input type="text" class="input" id="send-note" placeholder="Optional overall note…">
          </div>
          <button type="button" class="btn btn--primary" id="send-submit" style="width:100%;justify-content:center;">Send review</button>
        </div>
      </section>
    </aside>
  </div>

  <script>
    (() => {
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
      const dualPhoneFrame = document.getElementById('dual-frame-phone');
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
      const compareStage = document.getElementById('compare-stage');
      const compareBtn = document.getElementById('compare-btn');
      const compareLeft = document.getElementById('compare-frame-left');
      const compareRight = document.getElementById('compare-frame-right');
      const compareTop = document.getElementById('compare-top');
      const compareDivider = document.getElementById('compare-divider');
      const compareUrl = ${JSON.stringify(safeCompare)};
      const btns = Array.from(document.querySelectorAll('[data-w]'));
      const fullBtn = document.querySelector('[data-full]');

      const tabs = Array.from(document.querySelectorAll('[role="tab"][data-tab]'));
      const railPanes = {
        design: document.getElementById('pane-design'),
        layers: document.getElementById('pane-layers'),
        remix: document.getElementById('pane-remix'),
        notes: document.getElementById('pane-notes'),
      };

      let curWidth = ${w};
      let curScale = 1;
      let fullMode = new URLSearchParams(window.location.search).get('full') === '1';
      let dualMode = ${isDual};
      let compareMode = false;
      let activePane = 'desktop';
      let syncScroll = true;
      let lastPath = ${JSON.stringify(targetPath)};
      let activeTab = 'design';
      let railOpen = window.innerWidth >= 820;
      const diagByFrame = new Map();

      const setRailOpen = (open) => {
        railOpen = Boolean(open);
        document.body.dataset.rail = railOpen ? 'open' : 'closed';
        railToggle.setAttribute('aria-expanded', String(railOpen));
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
      const postToFrame = (f, msg) => {
        if (!f || !f.contentWindow) return;
        try { f.contentWindow.postMessage(msg, window.location.origin); } catch {}
      };

      const selectTab = (tabName) => {
        if (!railPanes[tabName]) return;
        activeTab = tabName;
        if (!railOpen) setRailOpen(true);
        for (const t of tabs) t.setAttribute('aria-selected', String(t.dataset.tab === tabName));
        for (const [k, el] of Object.entries(railPanes)) el.hidden = k !== tabName;
        if (tabName === 'design') {
          postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-mood' });
          postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-tuner' });
        } else if (tabName === 'layers') {
          postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'read-sections' });
        } else if (tabName === 'notes') {
          loadNotes();
        }
      };
      for (const t of tabs) t.addEventListener('click', () => selectTab(t.dataset.tab));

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
      const syncUrl = () => {
        const p = currentPath();
        lastPath = p;
        label.textContent = p;
        const next = new URL(window.location.href);
        next.searchParams.set('path', p);
        next.searchParams.set('w', String(curWidth));
        if (dualMode) next.searchParams.set('dual', '1'); else next.searchParams.delete('dual');
        if (fullMode && !dualMode && !compareMode) next.searchParams.set('full', '1'); else next.searchParams.delete('full');
        history.replaceState(null, '', next.toString());
      };

      const syncFit = () => {
        if (dualMode) {
          const avail = Math.max(320, dualDeskFit.clientWidth);
          const scale = Math.min(1, avail / 1440);
          dualDeskInner.style.transform = scale < 0.999 ? 'scale(' + scale.toFixed(4) + ')' : 'none';
          const rawH = Math.max(360, stage.clientHeight - 102);
          dualDeskFrame.style.height = Math.round(rawH / Math.max(0.25, scale)) + 'px';
          dualDeskFit.style.height = Math.round(rawH) + 'px';
          dualDeskScale.textContent = Math.round(scale * 100) + '%';
          dualPhoneFrame.style.height = Math.round(rawH) + 'px';
          return;
        }
        if (fullMode) {
          curScale = 1;
          stageFit.style.width = '100%';
          stageFit.style.height = '100%';
          frameWrap.style.transform = 'none';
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
      };

      const syncSize = () => {
        sizeLabel.textContent = dualMode ? '1440+390' : (compareMode ? 'Compare' : (fullMode ? 'Full' : curWidth + 'px'));
        dualBtn.setAttribute('aria-pressed', String(dualMode));
        if (compareBtn) compareBtn.setAttribute('aria-pressed', String(compareMode));
        if (fullBtn) fullBtn.setAttribute('aria-pressed', String(fullMode && !dualMode && !compareMode));
        for (const b of btns) b.setAttribute('aria-pressed', String(!dualMode && !compareMode && !fullMode && Number(b.dataset.w) === curWidth));
        if (paneChip) paneChip.hidden = !dualMode;
        if (paneSep) paneSep.hidden = !dualMode;
        if (syncBtn) syncBtn.hidden = !dualMode;
        stage.dataset.full = String(fullMode && !dualMode && !compareMode);
      };

      const setActivePane = (name) => {
        activePane = name === 'phone' ? 'phone' : 'desktop';
        paneDesktop.dataset.active = String(activePane === 'desktop');
        panePhone.dataset.active = String(activePane === 'phone');
        paneChip.textContent = activePane === 'phone' ? '390' : '1440';
      };

      const applyWidth = (next) => {
        fullMode = false;
        if (dualMode || compareMode) setMode({ dual: false, compare: false });
        curWidth = clampWidth(next);
        frame.style.width = curWidth + 'px';
        handle.setAttribute('aria-valuenow', String(curWidth));
        syncFit();
        syncSize();
        syncUrl();
      };

      const setMode = ({ dual: nextDual, compare: nextCompare, full: nextFull = false }) => {
        const p = currentPath();
        dualMode = Boolean(nextDual);
        compareMode = Boolean(nextCompare && compareUrl);
        fullMode = Boolean(nextFull && !dualMode && !compareMode);
        stageFit.hidden = dualMode || compareMode;
        dualStage.hidden = !dualMode;
        if (compareStage) compareStage.hidden = !compareMode;
        if (dualMode) {
          if (dualDeskFrame.getAttribute('src') === 'about:blank') dualDeskFrame.src = p;
          if (dualPhoneFrame.getAttribute('src') === 'about:blank') dualPhoneFrame.src = p;
        } else if (compareMode && compareLeft && compareRight) {
          compareLeft.src = p;
          compareRight.src = compareUrl.replace(/\\/$/, '') + p;
        } else {
          if (frame.getAttribute('src') === 'about:blank') frame.src = p;
          frame.style.width = fullMode ? '100%' : curWidth + 'px';
        }
        syncSize();
        syncFit();
        syncUrl();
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
        lastPath = p;
        label.textContent = p;
        closePops();
        if (dualMode) {
          dualDeskFrame.src = p;
          dualPhoneFrame.src = p;
        } else if (compareMode && compareLeft && compareRight) {
          compareLeft.src = p;
          compareRight.src = compareUrl.replace(/\\/$/, '') + p;
        } else {
          frame.src = p;
        }
        syncUrl();
        renderVariantBar();
      };

      // Diagnostics
      const renderDiagnostics = () => {
        const rows = [];
        let worst = 'ok';
        const bump = (lvl) => {
          if (lvl === 'error') worst = 'error';
          else if (lvl === 'warn' && worst === 'ok') worst = 'warn';
        };
        for (const d of diagByFrame.values()) {
          if (d.overflowPx > 1) { bump('error'); rows.push({ label: d.frameName + ': overflow', val: '+' + d.overflowPx + 'px', lvl: 'error' }); }
          if (d.brokenImages > 0) { bump('error'); rows.push({ label: d.frameName + ': broken images', val: String(d.brokenImages), lvl: 'error' }); }
          if (d.consoleErrors > 0) { bump('warn'); rows.push({ label: d.frameName + ': console errors', val: String(d.consoleErrors), lvl: 'warn' }); }
          if (d.h1Lines > 4) { bump('warn'); rows.push({ label: d.frameName + ': h1 wrap', val: d.h1Lines + ' lines', lvl: 'warn' }); }
        }
        diagBtn.dataset.level = worst;
        diagBtn.textContent = worst === 'ok' ? 'Checks OK' : (worst === 'error' ? rows.length + ' issue' + (rows.length === 1 ? '' : 's') : rows.length + ' warning' + (rows.length === 1 ? '' : 's'));
        diagList.innerHTML = '';
        if (!rows.length) {
          diagList.innerHTML = '<li><span class="ok">No overflow, broken images, or console errors.</span></li>';
        } else {
          for (const r of rows) {
            const li = document.createElement('li');
            li.innerHTML = '<span>' + r.label + '</span><span class="size" style="color:' + (r.lvl === 'error' ? '#fca5a5' : '#fcd34d') + '">' + r.val + '</span>';
            diagList.appendChild(li);
          }
        }
        diagMeta.textContent = 'Checked ' + diagByFrame.size + ' pane(s) at ' + lastPath;
      };

      // Design tab: Mood + Element Tune
      const moodDisplay = document.getElementById('mood-display');
      const moodDisplayVal = document.getElementById('mood-display-val');
      const moodRhythm = document.getElementById('mood-rhythm');
      const moodRhythmVal = document.getElementById('mood-rhythm-val');
      const moodRadius = document.getElementById('mood-radius');
      const moodRadiusVal = document.getElementById('mood-radius-val');
      const moodFont = document.getElementById('mood-font');
      const moodColorsEl = document.getElementById('mood-colors');
      const moodContrastEl = document.getElementById('mood-contrast');
      const moodReset = document.getElementById('mood-reset');
      const moodSend = document.getElementById('mood-send');
      const tunePickBtn = document.getElementById('tune-pick-btn');
      const tuneElWrap = document.getElementById('tune-element-wrap');
      const tuneRootWrap = document.getElementById('tune-root-wrap');

      const moodBaseline = { colors: {}, radiusPx: null };
      const moodState = { colors: {}, displayScale: 1, rhythmScale: 1, radiusPx: null, fontPair: '' };
      let tunerChanges = [];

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
      const curHex = (name) => moodState.colors[name] || moodBaseline.colors[name] || '';
      const renderMoodContrast = () => {
        const pairs = [
          ['text / page', '--color-text', '--color-page'],
          ['text / surface', '--color-text', '--color-surface'],
          ['muted / page', '--color-muted', '--color-page'],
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
        const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
        for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'apply-mood', mood: moodState });
      };
      const renderMoodColors = () => {
        const names = Object.keys(moodBaseline.colors);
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

      const renderTunerGroup = (container, heading, ctrls) => {
        container.innerHTML = '';
        if (!ctrls || !ctrls.length) return;
        const head = document.createElement('div');
        head.className = 'size';
        head.style.margin = '4px 0';
        head.textContent = heading;
        container.appendChild(head);
        for (const c of ctrls) {
          const wrap = document.createElement('label');
          wrap.className = 'dial';
          const top = document.createElement('span');
          top.className = 'dial-top';
          const nm = document.createElement('span');
          nm.textContent = c.label || c.property;
          nm.style.fontFamily = 'ui-monospace, monospace';
          nm.style.fontSize = '10.5px';
          const valEl = document.createElement('span');
          valEl.className = 'dial-val';
          valEl.textContent = c.value + (c.unit || '');
          top.append(nm, valEl);
          const inp = document.createElement('input');
          inp.type = 'range';
          inp.min = String(c.min);
          inp.max = String(c.max);
          inp.step = String(c.step);
          inp.value = String(c.value);
          inp.addEventListener('input', () => {
            valEl.textContent = inp.value + (c.unit || '');
            const targets = dualMode && c.targetSelector === ':root' ? [dualDeskFrame, dualPhoneFrame] : [activeFrame()];
            for (const f of targets) {
              postToFrame(f, {
                type: 'baseline-review:cmd',
                action: 'apply-tuner',
                edit: { targetSelector: c.targetSelector, property: c.property, unit: c.unit || '', initialDisplay: c.initialDisplay || '', value: Number(inp.value) },
              });
            }
          });
          wrap.append(top, inp);
          container.appendChild(wrap);
        }
      };

      tunePickBtn.addEventListener('click', () => {
        const next = tunePickBtn.getAttribute('aria-pressed') !== 'true';
        tunePickBtn.setAttribute('aria-pressed', String(next));
        postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'tune-pick', enabled: next });
      });
      moodDisplay.addEventListener('input', () => {
        moodState.displayScale = Number(moodDisplay.value);
        moodDisplayVal.textContent = moodState.displayScale.toFixed(2) + '×';
        broadcastMood();
      });
      moodRhythm.addEventListener('input', () => {
        moodState.rhythmScale = Number(moodRhythm.value);
        moodRhythmVal.textContent = moodState.rhythmScale.toFixed(2) + '×';
        broadcastMood();
      });
      moodRadius.addEventListener('input', () => {
        moodState.radiusPx = Number(moodRadius.value);
        moodRadiusVal.textContent = moodState.radiusPx + 'px';
        broadcastMood();
      });
      moodFont.addEventListener('change', () => {
        moodState.fontPair = moodFont.value;
        broadcastMood();
      });
      moodReset.addEventListener('click', () => {
        moodState.colors = {};
        moodState.displayScale = 1;
        moodState.rhythmScale = 1;
        moodState.radiusPx = null;
        moodState.fontPair = '';
        moodDisplay.value = '1'; moodDisplayVal.textContent = '1.00×';
        moodRhythm.value = '1'; moodRhythmVal.textContent = '1.00×';
        moodRadius.value = String(moodBaseline.radiusPx ?? 16);
        moodRadiusVal.textContent = moodBaseline.radiusPx !== null ? moodBaseline.radiusPx + 'px' : 'default';
        moodFont.value = '';
        renderMoodColors();
        renderMoodContrast();
        const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
        for (const f of targets) {
          postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-mood' });
          postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-tuner' });
        }
        tunerChanges = [];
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
        const changes = [...tunerChanges];
        for (const [name, after] of Object.entries(moodState.colors)) {
          const before = moodBaseline.colors[name] || '';
          if (before && after && before.toLowerCase() !== after.toLowerCase()) changes.push({ target: ':root', property: name, before, after });
        }
        if (moodState.displayScale !== 1) changes.push({ target: ':root', property: 'display-scale', before: '1.00×', after: moodState.displayScale.toFixed(2) + '×' });
        if (moodState.rhythmScale !== 1) changes.push({ target: ':root', property: 'vertical-rhythm', before: '1.00×', after: moodState.rhythmScale.toFixed(2) + '×' });
        if (moodState.radiusPx !== null && moodState.radiusPx !== moodBaseline.radiusPx) {
          changes.push({ target: ':root', property: '--radius-card', before: moodBaseline.radiusPx !== null ? moodBaseline.radiusPx + 'px' : 'default', after: moodState.radiusPx + 'px' });
        }
        if (moodState.fontPair) changes.push({ target: ':root', property: 'font-pairing', before: 'site-default', after: moodState.fontPair });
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
              tunerChanges: changes,
              text: 'Design update (' + changes.length + ' change' + (changes.length === 1 ? '' : 's') + ')',
            }),
          });
          if (res.ok) {
            await fetch('/__review/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ note: 'Design studio changes sent' }) });
            for (const [name, after] of Object.entries(moodState.colors)) moodBaseline.colors[name] = after;
            moodState.colors = {};
            moodState.displayScale = 1; moodDisplay.value = '1'; moodDisplayVal.textContent = '1.00×';
            moodState.rhythmScale = 1; moodRhythm.value = '1'; moodRhythmVal.textContent = '1.00×';
            if (moodState.radiusPx !== null) moodBaseline.radiusPx = moodState.radiusPx;
            moodState.fontPair = ''; moodFont.value = '';
            tunerChanges = [];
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
      const insertSlotLabel = document.getElementById('insert-slot-label');
      const insertPosBefore = document.getElementById('insert-pos-before');
      const insertPosAfter = document.getElementById('insert-pos-after');
      const insertTypesEl = document.getElementById('insert-types');
      const insertNote = document.getElementById('insert-note');
      const insertN2 = document.getElementById('insert-n2');
      const insertN3 = document.getElementById('insert-n3');
      const insertSubmit = document.getElementById('insert-submit');
      const SECTION_TYPES = ['Testimonials', 'Pricing', 'FAQ', 'Proof / Stats', 'Feature split', 'Process', 'Team', 'Gallery', 'CTA', 'Logo strip', 'Contact', 'Custom'];
      let orderBaseline = [];
      let orderCurrent = [];
      let insertAnchor = null;
      let insertPosition = 'after';
      let insertType = 'Testimonials';
      let insertCount = 3;

      const syncInsertPos = () => {
        insertPosBefore.setAttribute('aria-pressed', String(insertPosition === 'before'));
        insertPosAfter.setAttribute('aria-pressed', String(insertPosition === 'after'));
        if (insertAnchor) insertSlotLabel.textContent = (insertPosition === 'before' ? 'Before: ' : 'After: ') + insertAnchor.label;
      };
      const syncInsertCount = () => {
        insertN2.setAttribute('aria-pressed', String(insertCount === 2));
        insertN3.setAttribute('aria-pressed', String(insertCount === 3));
      };
      for (const name of SECTION_TYPES) {
        const chip = document.createElement('button');
        chip.type = 'button'; chip.className = 'chip'; chip.textContent = name;
        chip.setAttribute('aria-pressed', String(name === insertType));
        chip.addEventListener('click', () => {
          insertType = name;
          for (const c of insertTypesEl.querySelectorAll('.chip')) c.setAttribute('aria-pressed', String(c.textContent === name));
        });
        insertTypesEl.appendChild(chip);
      }
      const openInsertComposer = (anchor, position = 'after') => {
        if (!anchor) return;
        insertAnchor = anchor;
        insertPosition = position === 'before' ? 'before' : 'after';
        syncInsertPos();
        insertComposer.hidden = false;
        insertComposer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      };
      addSectionBtn.addEventListener('click', () => {
        const fallback = orderCurrent[0] || null;
        if (fallback) openInsertComposer(fallback, 'after');
      });
      insertClose.addEventListener('click', () => { insertComposer.hidden = true; });
      insertPosBefore.addEventListener('click', () => { insertPosition = 'before'; syncInsertPos(); });
      insertPosAfter.addEventListener('click', () => { insertPosition = 'after'; syncInsertPos(); });
      insertN2.addEventListener('click', () => { insertCount = 2; syncInsertCount(); });
      insertN3.addEventListener('click', () => { insertCount = 3; syncInsertCount(); });
      insertSubmit.addEventListener('click', async () => {
        if (!insertAnchor) return;
        insertSubmit.disabled = true; insertSubmit.textContent = 'Sending…';
        try {
          const dir = insertNote.value.trim();
          const res = await fetch('/__review/comments', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              kind: 'insert',
              page: lastPath || '/',
              selector: insertAnchor.selector,
              label: 'New ' + insertType + ' section',
              sectionSelector: insertAnchor.selector,
              sectionLabel: insertAnchor.label,
              variantCount: insertCount,
              insertSpec: {
                position: insertPosition,
                anchorSelector: insertAnchor.selector,
                anchorLabel: insertAnchor.label,
                sectionType: insertType,
              },
              text: dir || ('Add ' + insertType + ' section ' + insertPosition + ' ' + insertAnchor.label),
            }),
          });
          if (res.ok) {
            await fetch('/__review/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ note: 'Add ' + insertType + ' section requested' }) });
            insertNote.value = '';
            insertComposer.hidden = true;
            loadNotes();
          }
        } finally {
          insertSubmit.disabled = false; insertSubmit.textContent = 'Request section';
        }
      });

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
      };
      const renderOrderList = () => {
        orderList.innerHTML = '';
        if (!orderCurrent.length) {
          orderList.innerHTML = '<li><span class="size">No sections found on this route.</span></li>';
          return;
        }
        orderList.appendChild(makeInsertSlot(orderCurrent[0], 'before', 'Insert section before ' + orderCurrent[0].label));
        orderCurrent.forEach((item, idx) => {
          const li = document.createElement('li');
          li.className = 'order-item';
          const lbl = document.createElement('span');
          lbl.className = 'order-item__label';
          lbl.textContent = (idx + 1) + '. ' + item.label;
          lbl.addEventListener('click', () => postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'jump-section', selector: item.selector }));
          li.addEventListener('pointerenter', () => postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'highlight-section', selector: item.selector }));
          li.addEventListener('pointerleave', () => postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'clear-highlight' }));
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
          li.append(lbl, bw);
          orderList.appendChild(li);
          orderList.appendChild(makeInsertSlot(item, 'after', 'Insert section after ' + item.label));
        });
      };
      orderReset.addEventListener('click', () => {
        orderCurrent = orderBaseline.slice();
        renderOrderList();
        const targets = dualMode ? [dualDeskFrame, dualPhoneFrame] : [frame];
        for (const f of targets) postToFrame(f, { type: 'baseline-review:cmd', action: 'reset-order' });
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
              sectionOrder: orderCurrent,
              text: 'Reorder sections: ' + orderCurrent.map((s) => s.label).join(' -> '),
            }),
          });
          if (res.ok) {
            await fetch('/__review/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ note: 'Section order update sent' }) });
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
      const variantPills = document.getElementById('variant-pills');
      const variantSummary = document.getElementById('variant-summary');
      const variantWarn = document.getElementById('variant-warn');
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
      const remixSubmit = document.getElementById('remix-submit');
      const remixPendingEl = document.getElementById('remix-pending');
      const remixPendingText = document.getElementById('remix-pending-text');

      let allVariants = [];
      let activeRemixId = null;
      let activeVariantKey = null;
      const selectedByRemix = new Map();
      const knownRemixIds = new Set();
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
      };
      const syncRemixCount = () => {
        remixN2.setAttribute('aria-pressed', String(remixCount === 2));
        remixN3.setAttribute('aria-pressed', String(remixCount === 3));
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
      remixSubmit.addEventListener('click', async () => {
        if (!remixTarget) return;
        const text = remixNote.value.trim();
        const intentTags = Array.from(remixChosen);
        if (!text && !intentTags.length) intentTags.push('Bolder');
        remixSubmit.disabled = true; remixSubmit.textContent = 'Sending…';
        try {
          const res = await fetch('/__review/comments', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              kind: 'remix',
              page: remixTarget.route || lastPath || '/',
              selector: remixTarget.selector,
              label: remixTarget.label,
              sectionSelector: remixTarget.selector,
              sectionLabel: remixTarget.label,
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
            await fetch('/__review/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ note: 'Remix requested for ' + remixTarget.label }) });
            remixNote.value = '';
            remixChosen.clear();
            for (const c of remixChipsEl.querySelectorAll('.chip')) c.setAttribute('aria-pressed', 'false');
            for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'remix', enabled: false });
            const rb = document.querySelector('[data-cmd="remix"]');
            if (rb) rb.setAttribute('aria-pressed', 'false');
            setModeHint('');
            closeRemixShell(true);
            loadVariants();
            loadNotes();
          }
        } finally {
          remixSubmit.disabled = false; remixSubmit.textContent = 'Request variants';
        }
      });

      const broadcastVariant = (remixId, key) => {
        for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'set-variant', remixId, key });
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
          syncRemixEmpty();
          return;
        }
        activeRemixId = m.id;
        activeVariantKey = selectedByRemix.get(m.id) ?? null;
        variantBar.hidden = false;
        variantWarn.hidden = true;
        if (routeMatches.length > 1) {
          variantTitle.textContent = 'Active remix';
          variantSelect.hidden = false;
          variantSelect.innerHTML = '';
          for (const rm of routeMatches) {
            const opt = document.createElement('option');
            opt.value = rm.id;
            opt.textContent = (rm.sectionLabel || rm.id) + ' (' + rm.variants.length + ')';
            opt.selected = rm.id === m.id;
            variantSelect.appendChild(opt);
          }
        } else {
          variantSelect.hidden = true;
          variantTitle.textContent = 'Remix · ' + (m.sectionLabel || m.id);
        }
        variantPills.innerHTML = '';
        const makePill = (txt, keyVal) => {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'vbtn'; b.textContent = txt;
          b.setAttribute('aria-pressed', String(activeVariantKey === keyVal));
          b.addEventListener('click', () => {
            activeVariantKey = keyVal;
            selectedByRemix.set(m.id, keyVal);
            broadcastVariant(m.id, keyVal);
            renderVariantBar();
          });
          variantPills.appendChild(b);
        };
        makePill(m.mode === 'insert' ? 'None' : 'Current', null);
        for (const v of m.variants) makePill(v.label || v.key.toUpperCase(), v.key);
        const sel = m.variants.find((v) => v.key === activeVariantKey);
        variantSummary.textContent = sel?.summary || (m.mode === 'insert' ? 'Hidden (comparing without new section)' : 'Comparing original section');
        variantKeep.disabled = !activeVariantKey;
        syncRemixEmpty();
      };
      const sendDecision = async (action) => {
        if (!activeRemixId) return;
        const body = { action, key: activeVariantKey || undefined };
        if (action === 'iterate') {
          const note = window.prompt('What should change in the next round?', '') ?? '';
          if (!note.trim()) return;
          body.note = note.trim();
        }
        try {
          const res = await fetch('/__review/variants/' + encodeURIComponent(activeRemixId) + '/decision', {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
          });
          if (res.ok) {
            if (action === 'discard') broadcastVariant(activeRemixId, null);
            await loadVariants();
            await loadNotes();
          }
        } catch {}
      };
      variantKeep.addEventListener('click', () => sendDecision('keep'));
      variantIterate.addEventListener('click', () => sendDecision('iterate'));
      variantDiscard.addEventListener('click', () => sendDecision('discard'));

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
        } catch {}
      };

      // Notes tab: Comment composer + live list + Send verdict
      const commentComposer = document.getElementById('comment-composer');
      const commentCancel = document.getElementById('comment-cancel');
      const commentTarget = document.getElementById('comment-target');
      const commentTagsEl = document.getElementById('comment-tags');
      const commentText = document.getElementById('comment-text');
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
        draftTags.clear();
        for (const c of commentTagsEl.querySelectorAll('.chip')) c.setAttribute('aria-pressed', 'false');
        if (draftSourceFrame) postToFrame(draftSourceFrame, { type: 'baseline-review:cmd', action: 'clear-draft' });
      };
      commentCancel.addEventListener('click', clearCommentDraft);
      const saveDraftComment = async (tagsOverride = null) => {
        if (!currentDraft) return;
        const payload = {
          ...currentDraft,
          tags: tagsOverride || Array.from(draftTags),
          text: tagsOverride ? '' : commentText.value.trim(),
        };
        if (!payload.text && !payload.tags.length) return;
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
      sendSubmit.addEventListener('click', async () => {
        sendSubmit.disabled = true; sendSubmit.textContent = 'Sending…';
        try {
          const body = {};
          if (sendDirection) body.direction = sendDirection;
          if (sendMark.value.trim() !== '') body.mark = Number(sendMark.value);
          if (sendNote.value.trim()) body.note = sendNote.value.trim();
          const res = await fetch('/__review/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
          if (res.ok) {
            sendSubmit.textContent = 'Sent!';
            await loadNotes();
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
        try { await navigator.clipboard.writeText(lines.join('\\n') || 'No open notes.'); notesCopy.textContent = 'Copied'; setTimeout(() => { notesCopy.textContent = 'Copy'; }, 1200); } catch {}
      });

      const renderNotes = (store) => {
        const all = Array.isArray(store?.comments) ? store.comments : [];
        cachedComments = all;
        const open = all.filter((c) => c.status !== 'resolved' && c.status !== 'dismissed');
        const lastSentMs = store?.lastSentAt ? Date.parse(store.lastSentAt) : 0;
        const unsent = open.filter((c) => c.status === 'open' && (!lastSentMs || (Date.parse(c.createdAt || '') || 0) > lastSentMs)).length;
        dockCount.textContent = String(open.length);
        dockUnsent.textContent = String(unsent);
        dockUnsent.hidden = unsent === 0;
        dockSend.dataset.hasUnsent = String(unsent > 0);
        sendMeta.textContent = unsent > 0 ? unsent + ' unsent' : (open.length + ' sent');
        notesList.innerHTML = '';
        if (!open.length) {
          notesList.innerHTML = '<div class="empty-hint">No open notes yet. Use Comment to pin feedback on any element or region.</div>';
          return;
        }
        for (const c of open.slice().reverse()) {
          const card = document.createElement('div');
          card.className = 'note-card';
          const meta = document.createElement('div');
          meta.className = 'note-meta';
          const sel = document.createElement('span');
          sel.className = 'note-sel';
          sel.textContent = (c.sectionLabel || c.label || c.selector || 'element');
          const st = document.createElement('span');
          st.textContent = c.kind === 'remix' ? 'remix' : (c.kind === 'insert' ? 'insert' : (c.kind === 'reorder' ? 'order' : (c.kind === 'tune' ? 'design' : (c.kind === 'copy' ? 'copy' : c.status))));
          meta.append(sel, st);

          const detailLines = [];
          if (c.kind === 'insert' && c.insertSpec) {
            detailLines.push(c.insertSpec.sectionType + ' · ' + c.insertSpec.position + ' ' + (c.insertSpec.anchorLabel || c.insertSpec.anchorSelector));
          }
          if (Array.isArray(c.tunerChanges) && c.tunerChanges.length) {
            for (const tc of c.tunerChanges.slice(0, 4)) detailLines.push(tc.target + ' ' + tc.property + ': ' + tc.before + ' -> ' + tc.after);
            if (c.tunerChanges.length > 4) detailLines.push('+' + (c.tunerChanges.length - 4) + ' more change(s)');
          }
          if (Array.isArray(c.copyChanges) && c.copyChanges.length) {
            for (const cc of c.copyChanges.slice(0, 2)) {
              const b = String(cc.before || '').slice(0, 48);
              const a = String(cc.after || '').slice(0, 48);
              detailLines.push('"' + b + '" -> "' + a + '"');
            }
          }
          if (c.text) detailLines.push(c.text);
          const body = document.createElement('div');
          body.className = 'note-text';
          body.textContent = detailLines.join('\\n') || (Array.isArray(c.tags) ? c.tags.join(', ') : '');

          let tagsWrap = null;
          if (Array.isArray(c.tags) && c.tags.length) {
            tagsWrap = document.createElement('div');
            tagsWrap.className = 'pill-grid';
            for (const t of c.tags) {
              const pill = document.createElement('span');
              pill.className = 'wcag-badge wcag-large';
              pill.textContent = t;
              tagsWrap.appendChild(pill);
            }
          }

          const acts = document.createElement('div');
          acts.className = 'note-actions';
          if (c.selector && c.selector !== ':root' && c.selector !== 'region' && c.selector !== 'main') {
            const jumpBtn = document.createElement('button');
            jumpBtn.type = 'button'; jumpBtn.className = 'btn btn--sm btn--ghost'; jumpBtn.textContent = 'Jump';
            jumpBtn.addEventListener('click', () => postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'jump-section', selector: c.selector }));
            acts.appendChild(jumpBtn);
          }
          const disBtn = document.createElement('button');
          disBtn.type = 'button'; disBtn.className = 'btn btn--sm btn--ghost'; disBtn.textContent = 'Dismiss';
          disBtn.addEventListener('click', async () => {
            await fetch('/__review/comments/' + encodeURIComponent(c.id), { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'dismissed' }) });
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
          if (tagsWrap) card.appendChild(tagsWrap);
          card.appendChild(acts);
          notesList.appendChild(card);
        }
      };

      const loadNotes = async () => {
        try {
          const res = await fetch('/__review/comments', { cache: 'no-store' });
          if (!res.ok) return;
          const store = await res.json();
          renderNotes(store);
        } catch {}
      };

      const updatePendingIndicator = (store) => {
        const list = Array.isArray(store?.comments) ? store.comments : [];
        const pending = list.find((c) => (c.kind === 'remix' || c.kind === 'insert') && (c.status === 'open' || c.status === 'acknowledged'));
        if (!pending) {
          remixPendingEl.hidden = true;
          if (pendingTimer) { clearInterval(pendingTimer); pendingTimer = 0; }
          return;
        }
        const labelTxt = pending.kind === 'insert' ? (pending.insertSpec?.sectionType || 'section') : (pending.sectionLabel || pending.label || 'section');
        const prefix = pending.kind === 'insert' ? 'Adding ' : 'Working on ';
        const started = Date.parse(pending.createdAt || '') || Date.now();
        const tick = () => {
          const sec = Math.max(0, Math.floor((Date.now() - started) / 1000));
          const m = Math.floor(sec / 60);
          const s = String(sec % 60).padStart(2, '0');
          remixPendingText.textContent = prefix + labelTxt + ' · ' + m + ':' + s;
        };
        tick();
        remixPendingEl.hidden = false;
        if (!pendingTimer) pendingTimer = setInterval(tick, 1000);
      };

      const checkPendingFromStore = async () => {
        try {
          const res = await fetch('/__review/comments', { cache: 'no-store' });
          if (!res.ok) return;
          const store = await res.json();
          renderNotes(store);
          updatePendingIndicator(store);
        } catch {}
      };

      try {
        const es = new EventSource('/__review/events');
        es.addEventListener('variants', () => loadVariants());
        es.addEventListener('store', (ev) => {
          try {
            const store = JSON.parse(ev.data);
            renderNotes(store);
            updatePendingIndicator(store);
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
        for (const f of allPreviewFrames()) {
          postToFrame(f, { type: 'baseline-review:cmd', action: 'guides', enabled: false });
          postToFrame(f, { type: 'baseline-review:cmd', action: 'pause-motion', enabled: false });
          postToFrame(f, { type: 'baseline-review:cmd', action: 'reduced-motion', enabled: false });
        }
        for (const cmd of ['guides', 'pause-motion', 'reduced-motion']) {
          const b = document.querySelector('[data-cmd="' + cmd + '"]');
          if (b) b.setAttribute('aria-pressed', 'false');
        }
      });

      const applyDockState = (s) => {
        if (!s || typeof s !== 'object') return;
        const sseDot = document.getElementById('sse-dot');
        if (sseDot && s.sseStatus) sseDot.dataset.sse = s.sseStatus;
        for (const [cmd, key] of [['pick', 'pickMode'], ['remix', 'remixMode'], ['copy-edit', 'copyMode'], ['pause-motion', 'motionPaused'], ['reduced-motion', 'reducedMotion'], ['guides', 'guidesOn']]) {
          const btn = document.querySelector('[data-cmd="' + cmd + '"]');
          if (btn && key in s) btn.setAttribute('aria-pressed', String(Boolean(s[key])));
        }
      };

      window.addEventListener('message', (event) => {
        if (event.origin !== window.location.origin) return;
        const data = event.data;
        if (!data || typeof data !== 'object') return;
        const srcFrame = allPreviewFrames().find((f) => f.contentWindow === event.source);
        const frameName = srcFrame === dualPhoneFrame ? 'phone' : (srcFrame === dualDeskFrame ? 'desktop' : 'single');
        if (data.type === 'baseline-review:overlay-ready') {
          postToFrame(srcFrame, { type: 'baseline-review:shell-ready', pane: frameName });
          if (data.route && data.route.startsWith('/')) {
            lastPath = data.route;
            label.textContent = data.route;
            renderVariantBar();
          }
          if (srcFrame === activeFrame()) {
            if (activeTab === 'design') {
              postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'read-mood' });
              postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'read-tuner' });
            } else if (activeTab === 'layers') {
              postToFrame(srcFrame, { type: 'baseline-review:cmd', action: 'read-sections' });
            }
          }
          return;
        }
        if (data.type === 'baseline-review:state') {
          if (srcFrame === activeFrame()) applyDockState(data);
          return;
        }
        if (data.type === 'baseline-review:open-rail' && data.tab) {
          selectTab(data.tab);
          if (data.focusSend) window.setTimeout(() => sendMark.focus(), 50);
          return;
        }
        if (data.type === 'baseline-review:diagnostics') {
          diagByFrame.set(frameName, { ...data, frameName });
          renderDiagnostics();
          return;
        }
        if (data.type === 'baseline-review:mood-data') {
          if (data.colors && typeof data.colors === 'object') {
            moodBaseline.colors = { ...data.colors };
            moodBaseline.radiusPx = typeof data.radiusPx === 'number' ? data.radiusPx : null;
            if (moodBaseline.radiusPx !== null && moodState.radiusPx === null) {
              moodRadius.value = String(moodBaseline.radiusPx);
              moodRadiusVal.textContent = moodBaseline.radiusPx + 'px';
            }
            renderMoodColors();
            renderMoodContrast();
          }
          return;
        }
        if (data.type === 'baseline-review:tuner-data') {
          tunerChanges = Array.isArray(data.changes) ? data.changes : [];
          tunePickBtn.setAttribute('aria-pressed', String(Boolean(data.tunePickMode)));
          if (data.element && Array.isArray(data.element.controls) && data.element.controls.length) {
            renderTunerGroup(tuneElWrap, data.element.label || data.element.selector, data.element.controls);
          } else {
            tuneElWrap.innerHTML = '<div class="empty-hint">Click Pick element to adjust font size, line height, padding, gap, or radius on any element.</div>';
          }
          const combinedRoot = [...(Array.isArray(data.controls) ? data.controls : []), ...(Array.isArray(data.rootTokens) ? data.rootTokens : [])];
          renderTunerGroup(tuneRootWrap, combinedRoot.length ? 'Spacing & layout tokens' : '', combinedRoot);
          return;
        }
        if (data.type === 'baseline-review:sections' && Array.isArray(data.sections)) {
          orderBaseline = data.sections.map((s) => ({ selector: String(s.selector || ''), label: String(s.label || s.selector || '') })).filter((s) => s.selector);
          orderCurrent = orderBaseline.slice();
          renderOrderList();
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
        if (data.type === 'baseline-review:comment-draft' && data.draft) {
          currentDraft = data.draft;
          draftSourceFrame = srcFrame || activeFrame();
          for (const f of allPreviewFrames()) postToFrame(f, { type: 'baseline-review:cmd', action: 'pick', enabled: false });
          const pb = document.querySelector('[data-cmd="pick"]');
          if (pb) pb.setAttribute('aria-pressed', 'false');
          setModeHint('');
          commentTarget.textContent = data.title || data.draft.selector || '';
          commentComposer.hidden = false;
          selectTab('notes');
          window.setTimeout(() => commentText.focus(), 40);
          return;
        }
        if (data.type === 'baseline-review:variant-status') {
          if (data.remixId === activeRemixId) variantWarn.hidden = !data.missing;
          return;
        }
        if (data.type === 'baseline-review:scroll' && dualMode && syncScroll && typeof data.ratio === 'number') {
          const peer = srcFrame === dualDeskFrame ? dualPhoneFrame : (srcFrame === dualPhoneFrame ? dualDeskFrame : null);
          if (peer) postToFrame(peer, { type: 'baseline-review:cmd', action: 'scroll-ratio', ratio: data.ratio });
        }
      });

      for (const f of allPreviewFrames()) {
        f.addEventListener('load', () => {
          const paneName = f === dualPhoneFrame ? 'phone' : (f === dualDeskFrame ? 'desktop' : 'single');
          postToFrame(f, { type: 'baseline-review:shell-ready', pane: paneName });
          syncUrl();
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
        if (open) postToFrame(activeFrame(), { type: 'baseline-review:cmd', action: 'run-diagnostics' });
      });
      inspectBtn.addEventListener('click', () => {
        const open = inspectPop.hidden;
        closePops();
        inspectPop.hidden = !open;
        inspectBtn.setAttribute('aria-expanded', String(open));
      });
      dockSend.addEventListener('click', () => {
        selectTab('notes');
        window.setTimeout(() => sendMark.focus(), 40);
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          closePops();
          if (!remixComposer.hidden) closeRemixShell(true);
          if (!insertComposer.hidden) insertComposer.hidden = true;
          if (currentDraft) clearCommentDraft();
        }
      });

      paneDesktop.addEventListener('pointerdown', () => setActivePane('desktop'));
      panePhone.addEventListener('pointerdown', () => setActivePane('phone'));
      syncBtn.addEventListener('click', () => {
        syncScroll = !syncScroll;
        syncBtn.setAttribute('aria-pressed', String(syncScroll));
        const st = syncBtn.querySelector('.size');
        if (st) st.textContent = syncScroll ? 'ON' : 'OFF';
      });
      dualBtn.addEventListener('click', () => setMode({ dual: !dualMode, compare: false }));
      if (compareBtn) compareBtn.addEventListener('click', () => setMode({ dual: false, compare: !compareMode }));
      for (const btn of document.querySelectorAll('[data-cmd]')) {
        btn.addEventListener('click', () => {
          const cmd = btn.dataset.cmd;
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
              if (cmd === 'remix') { selectTab('remix'); setModeHint('Click a section or block'); }
              else if (cmd === 'pick') { selectTab('notes'); setModeHint('Click any element or drag'); }
              else if (cmd === 'copy-edit') { setModeHint('Click heading/text · Enter saves · Esc cancels'); }
            } else if (isCanvasTool && !nextOn) {
              setModeHint('');
            }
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
        if (dualDeskFit) fitRo.observe(dualDeskFit);
      }
      window.addEventListener('resize', () => { syncFit(); syncSize(); });
      document.getElementById('replay-btn').addEventListener('click', () => {
        stateFocusOn = false;
        stateFocus.setAttribute('aria-pressed', 'false');
        for (const cmd of ['guides', 'pause-motion', 'reduced-motion', 'pick', 'remix', 'copy-edit']) {
          const b = document.querySelector('[data-cmd="' + cmd + '"]');
          if (b) b.setAttribute('aria-pressed', 'false');
        }
        setModeHint('');
        const f = activeFrame();
        try { f.contentWindow.location.reload(); } catch { f.src = f.src; }
      });
      if (fullBtn) fullBtn.addEventListener('click', () => setMode({ dual: false, compare: false, full: true }));
      for (const btn of btns) btn.addEventListener('click', () => applyWidth(Number(btn.dataset.w)));

      if (compareDivider && compareStage) {
        let cmpDrag = false;
        const setSplit = (pct) => {
          const clamped = Math.max(5, Math.min(95, pct));
          compareTop.style.clipPath = 'inset(0 ' + (100 - clamped).toFixed(2) + '% 0 0)';
          compareDivider.style.left = clamped.toFixed(2) + '%';
        };
        compareDivider.addEventListener('pointerdown', (e) => { cmpDrag = true; try { compareDivider.setPointerCapture(e.pointerId); } catch {} });
        compareDivider.addEventListener('pointermove', (e) => {
          if (!cmpDrag) return;
          const r = compareStage.getBoundingClientRect();
          setSplit(((e.clientX - r.left) / Math.max(1, r.width)) * 100);
        });
        compareDivider.addEventListener('pointerup', () => { cmpDrag = false; });
      }

      let dragState = null;
      handle.addEventListener('pointerdown', (e) => {
        dragState = { startX: e.clientX, startWidth: curWidth, startScale: curScale || 1 };
        frame.style.pointerEvents = 'none';
        handle.dataset.dragging = 'true';
        try { handle.setPointerCapture(e.pointerId); } catch {}
      });
      handle.addEventListener('pointermove', (e) => {
        if (!dragState) return;
        const nextWidth = clampWidth(Math.round(dragState.startWidth + ((e.clientX - dragState.startX) * 2) / dragState.startScale));
        applyWidth(nextWidth);
      });
      const endDrag = (e) => {
        if (!dragState) return;
        dragState = null;
        frame.style.pointerEvents = '';
        delete handle.dataset.dragging;
        try { handle.releasePointerCapture(e.pointerId); } catch {}
      };
      handle.addEventListener('pointerup', endDrag);
      handle.addEventListener('pointercancel', endDrag);
      handle.addEventListener('keydown', (e) => {
        const step = e.shiftKey ? 50 : 10;
        if (e.key === 'ArrowLeft') { e.preventDefault(); applyWidth(curWidth - step); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); applyWidth(curWidth + step); }
      });

      if (fullMode && !dualMode) setMode({ dual: false, compare: false, full: true });
      else { syncFit(); syncSize(); }
      loadVariants();
    })();
  </script>
</body>
</html>`;
}
