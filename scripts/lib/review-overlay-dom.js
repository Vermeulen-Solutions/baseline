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

  const GSAP_RUNTIME_CLASS_RE = /^(?:hover|focus|active|is-|pin-spacer|split-(?:line|word|char)(?:-mask)?)/;

  function isPinSpacer(el) {
    return Boolean(el && el.nodeType === 1 && el.classList && el.classList.contains('pin-spacer'));
  }

  const SPLIT_CONTAINER_TAGS = new Set(['SECTION', 'MAIN', 'ARTICLE', 'HEADER', 'FOOTER', 'NAV', 'ASIDE', 'BODY', 'HTML', 'FORM', 'UL', 'OL', 'TABLE']);
  const SPLIT_BLOCK_CHILD_SEL = 'section, main, article, header, footer, nav, aside, ul, ol, table, form, h1, h2, h3, h4, h5, h6, p';

  function isSplitTextHost(el) {
    if (!el || el.nodeType !== 1) return false;
    if (SPLIT_CONTAINER_TAGS.has(el.tagName)) return false;
    if (el.querySelector && el.querySelector(SPLIT_BLOCK_CHILD_SEL)) return false;
    if (el.hasAttribute && (el.hasAttribute('data-split-heading') || el.hasAttribute('data-section-split'))) return true;
    if (!/^(H[1-6]|P)$/.test(el.tagName)) return false;
    if (el.querySelector && el.querySelector('.split-line-mask, .split-line, .split-word, .split-char')) return true;
    if (el.getAttribute && el.getAttribute('aria-label') && el.querySelector && el.querySelector(':scope > div[aria-hidden="true"]')) return true;
    return false;
  }

  function resolveSemanticTarget(el) {
    if (!el || el.nodeType !== 1) return null;
    if (isPinSpacer(el)) {
      const inner = el.firstElementChild;
      if (inner && inner.nodeType === 1) return resolveSemanticTarget(inner);
    }
    const splitHost = el.closest && el.closest('[data-split-heading], [data-section-split]');
    if (splitHost && isSplitTextHost(splitHost)) return splitHost;
    const heading = el.closest && el.closest('h1, h2, h3, h4, h5, h6, p');
    if (heading && heading !== el && isSplitTextHost(heading)) return heading;
    return el;
  }

  function isInsideStickyOrPinned(el) {
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.body && cur !== document.documentElement) {
      if (isPinSpacer(cur)) return true;
      if (cur.hasAttribute && (cur.hasAttribute('data-sticky-stage') || cur.hasAttribute('data-z-track') || cur.hasAttribute('data-z-sandwich'))) {
        return true;
      }
      if (!/^(HEADER|NAV)$/.test(cur.tagName) && typeof window.getComputedStyle === 'function') {
        const pos = window.getComputedStyle(cur).position;
        if (pos === 'sticky' || pos === 'fixed') return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function buildSelectorPath(parts) {
    let out = '';
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) out += parts[i - 1].join || ' > ';
      out += parts[i].seg;
    }
    return out;
  }

  function selectorFor(rawEl) {
    const el = resolveSemanticTarget(rawEl) || rawEl;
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
    let pendingJoin = ' > ';
    for (let depth = 0; cur && cur.nodeType === 1 && depth < 8; depth++) {
      if (isPinSpacer(cur)) {
        pendingJoin = ' ';
        cur = cur.parentElement;
        continue;
      }
      const tag = cur.tagName.toLowerCase();
      if (tag === 'html') break;
      if (cur.id && parts.length > 0) {
        const anchor = `#${cssEscape(cur.id)}`;
        if (isUnique(anchor)) {
          parts.unshift({ seg: anchor, join: pendingJoin });
          const candidate = buildSelectorPath(parts);
          if (isUnique(candidate)) return candidate;
        }
      }
      let seg = tag;
      const classes = Array.from(cur.classList || []).filter((c) => c && c.length <= 40 && !GSAP_RUNTIME_CLASS_RE.test(c)).slice(0, 2);
      if (classes.length) seg += '.' + classes.map(cssEscape).join('.');
      const parent = cur.parentElement;
      if (parent && !isPinSpacer(parent)) {
        const sameTag = Array.from(parent.children).filter((child) => child.tagName === cur.tagName);
        if (sameTag.length > 1) {
          seg += `:nth-of-type(${sameTag.indexOf(cur) + 1})`;
        }
      }
      parts.unshift({ seg, join: pendingJoin });
      pendingJoin = ' > ';
      const candidate = buildSelectorPath(parts);
      if (isUnique(candidate)) return candidate;
      if (tag === 'body') break;
      cur = parent;
    }
    return buildSelectorPath(parts) || el.tagName.toLowerCase();
  }

  function sectionContextFor(el) {
    if (!el || el.nodeType !== 1) return {};
    const target = resolveSemanticTarget(el) || el;
    const sec = target.closest('main > section, main > .pin-spacer > section, section, header, footer');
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
    const cls = Array.from(el.classList || []).filter((c) => c && !GSAP_RUNTIME_CLASS_RE.test(c)).slice(0, 2).map((c) => `.${c}`).join('');
    return `${tag}${el.id ? '#' + el.id : cls}`;
  }

  function textFor(el) {
    if (!el) return '';
    if (isSplitTextHost(el)) {
      const aria = el.getAttribute?.('aria-label')?.trim();
      if (aria) return aria.replace(/\s+/g, ' ').slice(0, 140);
    }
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
  const MOTION_TUNER_SPECS = [
    { property: '--motion-scrub', label: 'Motion scrub', min: 0, max: 3, step: 0.05, defaultValue: 1 },
    { property: '--motion-parallax', label: 'Motion parallax', min: 0, max: 2.5, step: 0.05, defaultValue: 1 },
    { property: '--lenis-lerp', label: 'Lenis lerp', min: 0.02, max: 0.25, step: 0.005, defaultValue: 0.095 },
  ];
  const MOTION_TUNER_BY_PROP = new Map(MOTION_TUNER_SPECS.map((spec) => [spec.property, spec]));
  const SHADER_PRESET_NAMES = ['caustics', 'wash', 'cloth', 'grain', 'refract', 'glass', 'ripple', 'rig', 'wipe'];
  const SHADER_TUNER_SPECS = [
    { property: '--shader-speed', label: 'Shader speed', min: 0, max: 3, step: 0.05, defaultValue: 1, dataKey: 'shaderSpeed' },
    { property: '--shader-intensity', label: 'Shader intensity', min: 0, max: 2, step: 0.05, defaultValue: 1, dataKey: 'shaderIntensity' },
    { property: '--shader-rig-amplitude', label: 'Rig amplitude', min: 0, max: 1.5, step: 0.05, defaultValue: 0.35, dataKey: 'shaderRigAmplitude' },
    { property: '--shader-wipe', label: 'Wipe progress', min: -1, max: 1, step: 0.02, defaultValue: -1, dataKey: 'shaderWipe' },
  ];
  const SHADER_TUNER_BY_PROP = new Map(SHADER_TUNER_SPECS.map((spec) => [spec.property, spec]));

  function discoverShaderSurfaces() {
    const els = typeof document.querySelectorAll === 'function'
      ? Array.from(document.querySelectorAll('[data-shader-surface]')).filter((el) => !el.closest?.('baseline-review-overlay'))
      : [];
    if (!els.length) return { present: false, count: 0, activePreset: 'caustics', presets: SHADER_PRESET_NAMES };
    const first = els[0];
    const rawPreset = String(first?.dataset?.shaderPreset || 'caustics').trim();
    const activePreset = SHADER_PRESET_NAMES.includes(rawPreset) ? rawPreset : 'caustics';
    return { present: true, count: els.length, activePreset, presets: SHADER_PRESET_NAMES, firstEl: first };
  }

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
      const rawSelector = typeof item.selector === 'string' && item.selector.trim()
        ? item.selector
        : (typeof item.targetSelector === 'string' && item.targetSelector.trim() ? item.targetSelector : '');
      const selector = rawSelector ? rawSelector.trim().slice(0, 200) : (property.startsWith('--') ? ':root' : 'body');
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
    const hasMotionRuntime = Boolean(
      window.__baselineMotion ||
      window.smoothScroll ||
      document.documentElement?.dataset?.motionReady === 'true' ||
      document.documentElement?.classList?.contains('lenis'),
    );
    const rootComputed = typeof window.getComputedStyle === 'function' && document.documentElement
      ? window.getComputedStyle(document.documentElement)
      : null;
    if (hasMotionRuntime) {
      for (const spec of MOTION_TUNER_SPECS) {
        if (excludeNames.has(spec.property)) continue;
        const raw = rootComputed ? rootComputed.getPropertyValue(spec.property).trim() : '';
        const parsed = parseNumericCss(raw);
        const value = parsed ? Math.min(spec.max, Math.max(spec.min, parsed.num)) : spec.defaultValue;
        found.set(spec.property, {
          targetEl: document.documentElement,
          targetSelector: ':root',
          property: spec.property,
          label: spec.label,
          min: spec.min,
          max: spec.max,
          step: spec.step,
          unit: '',
          value,
          initialDisplay: raw || String(value),
        });
      }
    }
    const shaderInfo = discoverShaderSurfaces();
    if (shaderInfo.present) {
      const hostComputed = typeof window.getComputedStyle === 'function' && shaderInfo.firstEl
        ? window.getComputedStyle(shaderInfo.firstEl)
        : null;
      for (const spec of SHADER_TUNER_SPECS) {
        if (excludeNames.has(spec.property)) continue;
        const cssRaw = (hostComputed?.getPropertyValue(spec.property).trim()) || (rootComputed?.getPropertyValue(spec.property).trim()) || '';
        const dataRaw = shaderInfo.firstEl?.dataset?.[spec.dataKey] ?? '';
        const parsed = parseNumericCss(cssRaw) || parseNumericCss(dataRaw);
        const value = parsed ? Math.min(spec.max, Math.max(spec.min, parsed.num)) : spec.defaultValue;
        found.set(spec.property, {
          targetEl: document.documentElement,
          targetSelector: ':root',
          property: spec.property,
          label: spec.label,
          group: 'shader',
          min: spec.min,
          max: spec.max,
          step: spec.step,
          unit: '',
          value,
          initialDisplay: cssRaw || (dataRaw !== '' ? String(dataRaw) : String(value)),
        });
      }
    }
    const walkRules = (rules) => {
      if (!rules) return;
      for (const rule of rules) {
        if (rule.type === 1 && rule.selectorText && rule.style) {
          const isRoot = rule.selectorText.split(',').some((s) => /^(:root|html)$/i.test(s.trim()));
          if (isRoot) {
            for (let i = 0; i < rule.style.length; i++) {
              const name = rule.style[i];
              if (excludeNames.has(name)) continue;
              const motionSpec = MOTION_TUNER_BY_PROP.get(name);
              if (motionSpec) {
                const raw = rule.style.getPropertyValue(name).trim();
                const parsed = parseNumericCss(raw);
                if (!parsed) continue;
                found.set(name, {
                  targetEl: document.documentElement,
                  targetSelector: ':root',
                  property: name,
                  label: motionSpec.label,
                  min: motionSpec.min,
                  max: Math.max(motionSpec.max, parsed.num),
                  step: motionSpec.step,
                  unit: '',
                  value: Math.min(Math.max(motionSpec.min, parsed.num), Math.max(motionSpec.max, parsed.num)),
                  initialDisplay: raw,
                });
                continue;
              }
              const shaderSpec = SHADER_TUNER_BY_PROP.get(name);
              if (shaderSpec) {
                const raw = rule.style.getPropertyValue(name).trim();
                const parsed = parseNumericCss(raw);
                if (!parsed) continue;
                found.set(name, {
                  targetEl: document.documentElement,
                  targetSelector: ':root',
                  property: name,
                  label: shaderSpec.label,
                  group: 'shader',
                  min: shaderSpec.min,
                  max: Math.max(shaderSpec.max, parsed.num),
                  step: shaderSpec.step,
                  unit: '',
                  value: Math.min(Math.max(shaderSpec.min, parsed.num), Math.max(shaderSpec.max, parsed.num)),
                  initialDisplay: raw,
                });
                continue;
              }
              if (!TUNER_TOKEN_RE.test(name)) continue;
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
    const all = Array.from(found.values()).filter((t) => t.property !== '--radius-card');
    const shaderItems = all.filter((t) => t.group === 'shader');
    const otherItems = all.filter((t) => t.group !== 'shader').slice(0, 16);
    return [...otherItems, ...shaderItems];
  }

  const SCALE_TOKEN_SPECS = {
    spacing: [
      '--spacing-3xs',
      '--spacing-2xs',
      '--spacing-xs',
      '--spacing-s',
      '--spacing-m',
      '--spacing-l',
      '--spacing-xl',
      '--spacing-2xl',
      '--spacing-3xl',
      '--spacing-content',
      '--spacing-grid',
      '--spacing-section',
    ],
    text: [
      '--text-step--1',
      '--text-step-0',
      '--text-step-1',
      '--text-step-2',
      '--text-step-3',
      '--text-step-4',
      '--text-step-5',
    ],
    radius: [
      '--radius-control',
      '--radius-card',
      '--radius-pill',
    ],
  };

  function measureScaleTokens() {
    const out = { spacing: [], text: [], radius: [] };
    if (typeof window.getComputedStyle !== 'function' || !document.documentElement || !document.body) return out;
    const moodStyle = document.getElementById('__br-mood');
    const prevDisabled = moodStyle ? moodStyle.disabled : false;
    if (moodStyle) moodStyle.disabled = true;
    const rootCs = window.getComputedStyle(document.documentElement);
    const probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:0;height:0;visibility:hidden;pointer-events:none;box-sizing:content-box;';
    document.body.appendChild(probe);
    try {
      for (const name of SCALE_TOKEN_SPECS.spacing) {
        const raw = rootCs.getPropertyValue(name).trim();
        if (!raw) continue;
        probe.style.paddingTop = '';
        probe.style.paddingTop = `var(${name})`;
        const px = parseFloat(window.getComputedStyle(probe).paddingTop);
        if (Number.isFinite(px) && px >= 0) {
          out.spacing.push({ name, px: Math.round(px * 100) / 100, raw });
        }
      }
      for (const name of SCALE_TOKEN_SPECS.text) {
        const raw = rootCs.getPropertyValue(name).trim();
        if (!raw) continue;
        probe.style.fontSize = '';
        probe.style.fontSize = `var(${name})`;
        const px = parseFloat(window.getComputedStyle(probe).fontSize);
        if (Number.isFinite(px) && px > 0) {
          out.text.push({ name, px: Math.round(px * 100) / 100, raw });
        }
      }
      for (const name of SCALE_TOKEN_SPECS.radius) {
        const raw = rootCs.getPropertyValue(name).trim();
        if (!raw) continue;
        probe.style.borderTopLeftRadius = '';
        probe.style.borderTopLeftRadius = `var(${name})`;
        const px = parseFloat(window.getComputedStyle(probe).borderTopLeftRadius);
        if (Number.isFinite(px) && px >= 0) {
          out.radius.push({ name, px: Math.round(px * 100) / 100, raw });
        }
      }
    } finally {
      probe.remove();
      if (moodStyle) moodStyle.disabled = prevDisabled;
    }
    return out;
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
    const fsMax = Math.min(240, Math.max(120, Math.ceil(fs * 1.5)));
    const padMax = Math.min(240, Math.max(160, Math.ceil(pad * 1.5)));
    const gapMax = Math.min(240, Math.max(120, Math.ceil(gap * 1.5)));
    const inlineTokenFor = (prop) => {
      const raw = el.style?.getPropertyValue?.(prop)?.trim() || '';
      const m = /^var\((--[a-zA-Z0-9_-]{1,64})\)$/.exec(raw);
      return m ? m[1] : null;
    };
    const fsTok = inlineTokenFor('font-size');
    const padTok = inlineTokenFor('padding');
    const gapTok = inlineTokenFor('gap');
    const radTok = inlineTokenFor('border-radius');
    return [
      { targetEl: el, targetSelector, property: 'font-size', label: 'font-size', min: 10, max: fsMax, step: 1, unit: 'px', value: Math.min(fsMax, Math.max(10, fs)), initialDisplay: cs.fontSize || `${fs}px`, ...(fsTok ? { inlineToken: fsTok } : {}) },
      { targetEl: el, targetSelector, property: 'line-height', label: 'line-height', min: 0.9, max: 2.2, step: 0.05, unit: '', value: Math.min(2.2, Math.max(0.9, lh)), initialDisplay: cs.lineHeight || String(lh) },
      { targetEl: el, targetSelector, property: 'padding', label: 'padding', min: 0, max: padMax, step: 1, unit: 'px', value: Math.min(padMax, Math.max(0, pad)), initialDisplay: cs.padding || `${pad}px`, ...(padTok ? { inlineToken: padTok } : {}) },
      { targetEl: el, targetSelector, property: 'gap', label: 'gap', min: 0, max: gapMax, step: 1, unit: 'px', value: Math.min(gapMax, Math.max(0, gap)), initialDisplay: cs.gap || `${gap}px`, ...(gapTok ? { inlineToken: gapTok } : {}) },
      { targetEl: el, targetSelector, property: 'border-radius', label: 'border-radius', min: 0, max: 48, step: 1, unit: 'px', value: Math.min(48, Math.max(0, radius)), initialDisplay: cs.borderRadius || `${radius}px`, ...(radTok ? { inlineToken: radTok } : {}) },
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

