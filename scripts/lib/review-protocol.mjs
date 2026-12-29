// Shared Shell <-> Overlay postMessage contract and runtime validators.
// Imported directly as ESM in Node/tests and inlined (with top-level `export ` stripped)
// into Studio Shell, Client Review Mode, and Overlay browser IIFEs.

export const BR_PROTOCOL_PREFIX = 'baseline-review:';

export const BR_SHELL_MESSAGE_TYPES = Object.freeze([
  'baseline-review:shell-ready',
  'baseline-review:client-meta',
  'baseline-review:cmd',
]);

export const BR_CMD_ACTIONS = Object.freeze([
  'pick',
  'remix',
  'focal-pick',
  'apply-focal',
  'clear-focal',
  'set-variant',
  'focus-section',
  'set-variant-targets',
  'copy-edit',
  'pause-motion',
  'motion-speed',
  'reduced-motion',
  'guides',
  'set-stress',
  'apply-copy-preview',
  'apply-store',
  'read-mood',
  'apply-mood',
  'reset-mood',
  'remix-step',
  'remix-clear',
  'state-preview',
  'read-sections',
  'read-outline',
  'read-motion-info',
  'set-shader-preset',
  'capture-section-dna',
  'apply-order',
  'reset-order',
  'read-tuner',
  'tune-pick',
  'apply-tuner',
  'reset-tuner',
  'clear-tuner-changes',
  'highlight-section',
  'clear-highlight',
  'jump-section',
  'pin-diagnostic',
  'clear-draft',
  'tune',
  'drawer',
  'copy',
  'send',
  'prev',
  'next',
  'run-diagnostics',
  'highlight-overflow',
  'scroll-ratio',
]);

export const BR_CLIENT_ALLOWED_ACTIONS = Object.freeze([
  'pick',
  'copy-edit',
  'apply-copy-preview',
  'apply-store',
  'clear-highlight',
  'jump-section',
  'clear-draft',
  'scroll-ratio',
]);

export const BR_OVERLAY_MESSAGE_TYPES = Object.freeze([
  'baseline-review:overlay-ready',
  'baseline-review:state',
  'baseline-review:open-rail',
  'baseline-review:diagnostics',
  'baseline-review:mood-data',
  'baseline-review:tuner-data',
  'baseline-review:focal-data',
  'baseline-review:focal-move',
  'baseline-review:focal-contrast',
  'baseline-review:focal-cancel',
  'baseline-review:sections',
  'baseline-review:outline',
  'baseline-review:motion-info',
  'baseline-review:section-dna',
  'baseline-review:remix-target',
  'baseline-review:copy-applied',
  'baseline-review:copy-editing',
  'baseline-review:shortcut',
  'baseline-review:comment-draft',
  'baseline-review:variant-status',
  'baseline-review:variant-rects',
  'baseline-review:scroll',
]);

const BR_SHELL_TYPE_SET = new Set(BR_SHELL_MESSAGE_TYPES);
const BR_CMD_ACT_SET = new Set(BR_CMD_ACTIONS);
const BR_CLIENT_ACT_SET = new Set(BR_CLIENT_ALLOWED_ACTIONS);
const BR_OVERLAY_TYPE_SET = new Set(BR_OVERLAY_MESSAGE_TYPES);
const BR_VALID_PANES = new Set(['desktop', 'phone', 'single']);
const BR_VALID_LANGS = new Set(['en', 'fr']);

export function recordProtocolRejection(scope, msg, reason) {
  if (typeof window === 'undefined' || !window) return;
  if (!Array.isArray(window.__brProtocolRejections)) {
    window.__brProtocolRejections = [];
  }
  if (window.__brProtocolRejections.length >= 50) {
    window.__brProtocolRejections.shift();
  }
  window.__brProtocolRejections.push({
    scope: String(scope || 'unknown'),
    type: msg && typeof msg === 'object' && typeof msg.type === 'string' ? msg.type : '',
    action: msg && typeof msg === 'object' && typeof msg.action === 'string' ? msg.action : '',
    reason: String(reason || 'invalid'),
  });
}

export function validateShellMessage(msg, options = {}) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
    return { ok: false, ignored: true, reason: 'non-object-message' };
  }
  if (typeof msg.type !== 'string' || !msg.type.startsWith(BR_PROTOCOL_PREFIX)) {
    return { ok: false, ignored: true, reason: 'foreign-namespace' };
  }
  if (!BR_SHELL_TYPE_SET.has(msg.type)) {
    return { ok: false, ignored: false, reason: `unknown-shell-type:${msg.type}` };
  }
  if (msg.type === 'baseline-review:shell-ready') {
    if (msg.pane !== undefined && !BR_VALID_PANES.has(msg.pane)) {
      return { ok: false, ignored: false, reason: `invalid-pane:${String(msg.pane)}` };
    }
    if (msg.lang !== undefined && !BR_VALID_LANGS.has(msg.lang)) {
      return { ok: false, ignored: false, reason: `invalid-lang:${String(msg.lang)}` };
    }
    return { ok: true };
  }
  if (msg.type === 'baseline-review:client-meta') {
    if (msg.lang !== undefined && !BR_VALID_LANGS.has(msg.lang)) {
      return { ok: false, ignored: false, reason: `invalid-lang:${String(msg.lang)}` };
    }
    return { ok: true };
  }
  const act = msg.action;
  if (typeof act !== 'string' || !BR_CMD_ACT_SET.has(act)) {
    return { ok: false, ignored: false, reason: `unknown-cmd-action:${String(act)}` };
  }
  if (options && options.clientMode === true && !BR_CLIENT_ACT_SET.has(act)) {
    return { ok: false, ignored: false, reason: `forbidden-client-action:${act}` };
  }
  if (act === 'set-variant') {
    if (typeof msg.remixId !== 'string' || !msg.remixId.trim()) {
      return { ok: false, ignored: false, reason: 'set-variant:missing-remixId' };
    }
    if (msg.key !== null && msg.key !== undefined && typeof msg.key !== 'string') {
      return { ok: false, ignored: false, reason: 'set-variant:invalid-key' };
    }
  } else if (act === 'set-variant-targets') {
    if (!Array.isArray(msg.targets)) {
      return { ok: false, ignored: false, reason: 'set-variant-targets:invalid-targets' };
    }
  } else if (act === 'scroll-ratio') {
    if (typeof msg.ratio !== 'number' || !Number.isFinite(msg.ratio)) {
      return { ok: false, ignored: false, reason: 'scroll-ratio:invalid-ratio' };
    }
  } else if (act === 'motion-speed') {
    if (typeof msg.speed !== 'number' || !Number.isFinite(msg.speed) || msg.speed <= 0) {
      return { ok: false, ignored: false, reason: 'motion-speed:invalid-speed' };
    }
  } else if (act === 'apply-store') {
    if (!msg.store || typeof msg.store !== 'object') {
      return { ok: false, ignored: false, reason: 'apply-store:missing-store' };
    }
  } else if (act === 'apply-mood') {
    if (!msg.mood || typeof msg.mood !== 'object') {
      return { ok: false, ignored: false, reason: 'apply-mood:missing-mood' };
    }
  } else if (act === 'apply-tuner') {
    if (!msg.edit || typeof msg.edit !== 'object' || typeof msg.edit.property !== 'string' || !msg.edit.property.trim()) {
      return { ok: false, ignored: false, reason: 'apply-tuner:invalid-edit' };
    }
  } else if (act === 'apply-order') {
    if (!Array.isArray(msg.order)) {
      return { ok: false, ignored: false, reason: 'apply-order:invalid-order' };
    }
  } else if (act === 'apply-copy-preview') {
    if (typeof msg.selector !== 'string' || !msg.selector.trim() || typeof msg.text !== 'string') {
      return { ok: false, ignored: false, reason: 'apply-copy-preview:invalid-payload' };
    }
  } else if (act === 'set-shader-preset') {
    if (typeof msg.preset !== 'string') {
      return { ok: false, ignored: false, reason: 'set-shader-preset:invalid-preset' };
    }
  } else if (act === 'jump-section') {
    if (!msg.selector && !msg.commentId) {
      return { ok: false, ignored: false, reason: 'jump-section:missing-target' };
    }
  } else if (act === 'pin-diagnostic') {
    if (typeof msg.selector !== 'string' || !msg.selector.trim()) {
      return { ok: false, ignored: false, reason: 'pin-diagnostic:missing-selector' };
    }
  }
  return { ok: true };
}

export function validateOverlayMessage(msg) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
    return { ok: false, ignored: true, reason: 'non-object-message' };
  }
  if (typeof msg.type !== 'string' || !msg.type.startsWith(BR_PROTOCOL_PREFIX)) {
    return { ok: false, ignored: true, reason: 'foreign-namespace' };
  }
  if (!BR_OVERLAY_TYPE_SET.has(msg.type)) {
    return { ok: false, ignored: false, reason: `unknown-overlay-type:${msg.type}` };
  }
  if (msg.type === 'baseline-review:scroll') {
    if (typeof msg.ratio !== 'number' || !Number.isFinite(msg.ratio)) {
      return { ok: false, ignored: false, reason: 'scroll:invalid-ratio' };
    }
  } else if (msg.type === 'baseline-review:sections') {
    if (!Array.isArray(msg.sections)) {
      return { ok: false, ignored: false, reason: 'sections:invalid-sections' };
    }
  } else if (msg.type === 'baseline-review:variant-rects') {
    if (!Array.isArray(msg.rects)) {
      return { ok: false, ignored: false, reason: 'variant-rects:invalid-rects' };
    }
  } else if (msg.type === 'baseline-review:shortcut') {
    if (typeof msg.key !== 'string' || !msg.key) {
      return { ok: false, ignored: false, reason: 'shortcut:missing-key' };
    }
  } else if (msg.type === 'baseline-review:open-rail') {
    if (typeof msg.tab !== 'string' || !msg.tab) {
      return { ok: false, ignored: false, reason: 'open-rail:missing-tab' };
    }
  } else if (msg.type === 'baseline-review:copy-applied') {
    if (typeof msg.selector !== 'string' || !msg.selector || typeof msg.after !== 'string') {
      return { ok: false, ignored: false, reason: 'copy-applied:invalid-payload' };
    }
  } else if (msg.type === 'baseline-review:comment-draft') {
    if (!msg.draft || typeof msg.draft !== 'object') {
      return { ok: false, ignored: false, reason: 'comment-draft:missing-draft' };
    }
  } else if (msg.type === 'baseline-review:outline') {
    if (!Array.isArray(msg.headings) || !Array.isArray(msg.controls)) {
      return { ok: false, ignored: false, reason: 'outline:invalid-payload' };
    }
  } else if (msg.type === 'baseline-review:section-dna') {
    if (!msg.payload || typeof msg.payload !== 'object') {
      return { ok: false, ignored: false, reason: 'section-dna:missing-payload' };
    }
  } else if (msg.type === 'baseline-review:diagnostics') {
    if (!Array.isArray(msg.issues)) {
      return { ok: false, ignored: false, reason: 'diagnostics:invalid-issues' };
    }
  }
  return { ok: true };
}
