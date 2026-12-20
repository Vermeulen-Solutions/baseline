import postcss from 'postcss';
import { round4 } from './design-system-fluid.mjs';

function srgbChannelToLinear(c) {
  const v = Math.min(1, Math.max(0, c));
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

// The two colour syntaxes the token contract can verify. One grammar serves the
// contrast audit and the palette generator, so they cannot disagree about what is
// a supported colour. Anything else (alpha, `none`, rgb(), 4/8-digit hex, a
// malformed number such as 1.2.3) is unsupported and stays unverified.
const COLOR_DECIMAL = '(?:\\d+(?:\\.\\d+)?|\\.\\d+)';
const OKLCH_COLOR = new RegExp(`^oklch\\(\\s*(${COLOR_DECIMAL})(%?)\\s+(${COLOR_DECIMAL})\\s+(${COLOR_DECIMAL})(deg|rad|turn)?\\s*\\)$`, 'i');
const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `oklch(L C H)` as authored: lightness number, whether it is a percentage, chroma and hue in degrees. */
function parseOklchSyntax(value) {
  const match = value.match(OKLCH_COLOR);
  if (!match) return null;
  const unit = (match[5] || 'deg').toLowerCase();
  const hue = Number(match[4]);
  return {
    lightness: Number(match[1]),
    percent: match[2] === '%',
    chroma: Number(match[3]),
    hueDegrees: unit === 'rad' ? (hue * 180) / Math.PI : unit === 'turn' ? hue * 360 : hue,
  };
}

/** `#rgb` or `#rrggbb` as linear-light sRGB channels. */
function parseHexLinearRgb(value) {
  const match = value.match(HEX_COLOR);
  if (!match) return null;
  const hex = match[1].length === 3 ? match[1].split('').map(ch => ch + ch).join('') : match[1];
  return [0, 2, 4].map(offset => srgbChannelToLinear(parseInt(hex.slice(offset, offset + 2), 16) / 255));
}

function oklchToLinearRgb(oklch) {
  const L = oklch.percent ? oklch.lightness / 100 : oklch.lightness;
  const C = oklch.chroma;
  const hRad = (oklch.hueDegrees * Math.PI) / 180;
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);

  // OKLab to non-linear LMS
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;

  // Linear LMS to linear sRGB
  return [
    Math.min(1, Math.max(0, +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    Math.min(1, Math.max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    Math.min(1, Math.max(0, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)),
  ];
}

function linearChannelToSrgb(cLin) {
  const v = Math.min(1, Math.max(0, cLin));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * (v ** (1 / 2.4)) - 0.055;
}

/** Converts an OKLCH or Hex CSS color string into encoded sRGB channels in [0, 1], or null. */
export function colorToSrgb(rawValue) {
  const value = String(rawValue ?? '').trim();
  const oklch = parseOklchSyntax(value);
  if (oklch) return oklchToLinearRgb(oklch).map(linearChannelToSrgb);
  const hexMatch = value.match(HEX_COLOR);
  if (hexMatch) {
    const hex = hexMatch[1].length === 3 ? hexMatch[1].split('').map(ch => ch + ch).join('') : hexMatch[1];
    return [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  }
  return null;
}

/**
 * Converts an OKLCH or Hex CSS color string into WCAG 2.1 relative luminance (0..1).
 * Returns null for any other syntax; callers report that as unverified, never as a pass.
 */
export function colorLuminance(rawValue) {
  const value = String(rawValue ?? '').trim();
  const oklch = parseOklchSyntax(value);
  if (oklch) {
    const [rLin, gLin, bLin] = oklchToLinearRgb(oklch);
    return 0.2126 * rLin + 0.7152 * gLin + 0.0722 * bLin;
  }

  const rgb = parseHexLinearRgb(value);
  if (rgb) {
    const [r, g, b] = rgb;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  return null;
}

// Atmospheric grounds (stripes, gradients, washes) are not single tokens, so the fixed matrix
// cannot see them. A site declares the text that sits on each stop in global.css:
//   /* @contrast-pair --color-on-supporter on #6a9762 min 4.5 */
//   /* @contrast-pair --color-on-turf on --color-turf-stripe */
// The background may be a token or a literal colour (a stop of the ground); min defaults to 4.5.
/** The site's named grounds: each `[data-ground="name"]` rule in global.css and its --ground-* values. */
export function groundScopes(css) {
  const grounds = {};
  postcss.parse(css).walkRules(node => {
    const name = node.selector.trim().match(/^\[data-ground=(["'])([\w-]+)\1\]$/)?.[2];
    if (!name) return;
    grounds[name] ??= {};
    for (const decl of node.nodes || []) {
      if (decl.type === 'decl' && (decl.prop.startsWith('--ground-') || decl.prop === '--color-action' || decl.prop === '--color-on-action')) {
        grounds[name][decl.prop] = decl.value;
      }
    }
  });
  return grounds;
}

/**
 * Contrast pairs for each named ground, read the way global.css's [data-ground] rule remaps the colour tokens:
 * text, muted (the text colour while --ground-muted is unset), link and focus (the text colour while unset) and
 * the action colour, each on the ground's own background.
 */
export function groundContrastPairs(css, defaults) {
  const pairs = [];
  for (const [name, values] of Object.entries(groundScopes(css))) {
    const text = values['--ground-text'];
    const scope = {
      ...defaults,
      '--color-surface': values['--ground-bg'] ?? '',
      '--color-text': text ?? '',
      '--color-muted': values['--ground-muted'] ?? text ?? '',
      '--color-link': values['--ground-link'] ?? text ?? '',
      '--color-focus': values['--ground-focus'] ?? text ?? '',
      '--color-action': values['--ground-action'] ?? values['--color-action'] ?? defaults['--color-action'] ?? '',
      '--color-on-action': values['--ground-on-action'] ?? values['--color-on-action'] ?? defaults['--color-on-action'] ?? '',
    };
    pairs.push(
      { id: `ground ${name}:text-on-ground`, fg: '--color-text', bg: '--color-surface', scope, min: 4.5 },
      { id: `ground ${name}:muted-on-ground`, fg: '--color-muted', bg: '--color-surface', scope, min: 4.5 },
      { id: `ground ${name}:link-on-ground`, fg: '--color-link', bg: '--color-surface', scope, min: 4.5 },
      { id: `ground ${name}:focus-on-ground`, fg: '--color-focus', bg: '--color-surface', scope, min: 3.0 },
      { id: `ground ${name}:action-on-ground`, fg: '--color-action', bg: '--color-surface', scope, min: 3.0 },
    );
  }
  return pairs;
}

export function declaredContrastPairs(css, scope) {
  const pairs = [];
  for (const match of String(css).matchAll(/@contrast-pair\s+(--[\w-]+)\s+on\s+(--[\w-]+|#[0-9a-fA-F]{3,8}\b|oklch\([^)]*\)|rgb\([^)]*\))(?:\s+min\s+(\d+(?:\.\d+)?))?/g)) {
    const [, fg, bg, min] = match;
    const literal = !bg.startsWith('--');
    const bgKey = literal ? `--declared-ground-${pairs.length}` : bg;
    pairs.push({ id: `site:${fg.slice(8) || fg}-on-${literal ? bg.replace(/\s+/g, '') : bg.slice(8) || bg}`, fg, bg: bgKey, scope: literal ? { ...scope, [bgKey]: bg } : scope, min: min ? Number(min) : 4.5, declared: true });
  }
  return pairs;
}

export function contrastRatio(foreground, background) {
  const lumA = colorLuminance(foreground);
  const lumB = colorLuminance(background);
  if (lumA === null || lumB === null) return null;
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

// APCA-W3 0.0.98G-4g perceptual lightness contrast (Lc). Positive for dark-on-light, negative for light-on-dark.
export function apcaContrast(foreground, background) {
  const fg = colorToSrgb(foreground);
  const bg = colorToSrgb(background);
  if (!fg || !bg) return null;
  const apcaY = ([r, g, b]) => {
    const raw = 0.2126729 * (r ** 2.4) + 0.7151522 * (g ** 2.4) + 0.0721750 * (b ** 2.4);
    return raw > 0.022 ? raw : raw + ((0.022 - raw) ** 1.414);
  };
  const yTxt = apcaY(fg);
  const yBg = apcaY(bg);
  if (Math.abs(yBg - yTxt) < 0.0005) return 0;
  let lc;
  if (yBg > yTxt) {
    const sapc = ((yBg ** 0.56) - (yTxt ** 0.57)) * 1.14;
    lc = sapc < 0.1 ? 0 : (sapc - 0.027) * 100;
  } else {
    const sapc = ((yBg ** 0.65) - (yTxt ** 0.62)) * 1.14;
    lc = sapc > -0.1 ? 0 : (sapc + 0.027) * 100;
  }
  return Number(lc.toFixed(1));
}

// Ensures dark-surface elevation layers climb in relative luminance instead of inverting darker.
export function checkDarkElevation(tokens, defaults, darkScope, errors = []) {
  const elevation = [];
  const checkStep = (id, lowerName, upperName, scope) => {
    const lowerVal = resolveColorVar(scope[lowerName], scope, defaults);
    const upperVal = resolveColorVar(scope[upperName], scope, defaults);
    const lowerLum = colorLuminance(lowerVal);
    const upperLum = colorLuminance(upperVal);
    if (lowerLum === null || upperLum === null) return;
    const status = upperLum >= lowerLum ? 'pass' : 'fail';
    elevation.push({ id, lower: lowerName, upper: upperName, lowerLuminance: Number(lowerLum.toFixed(4)), upperLuminance: Number(upperLum.toFixed(4)), status });
    if (status === 'fail') {
      errors.push(`Dark elevation inversion (${id}): ${upperName} (${upperVal}) is darker than ${lowerName} (${lowerVal}).`);
    }
  };

  const defaultPageLum = colorLuminance(resolveColorVar(defaults['--color-page'], defaults, defaults));
  const defaultSurfaceLum = colorLuminance(resolveColorVar(defaults['--color-surface'], defaults, defaults));
  if (defaultPageLum !== null && defaultPageLum < 0.2 && defaultSurfaceLum !== null && defaultSurfaceLum < 0.25) {
    checkStep('default:surface-above-page', '--color-page', '--color-surface', defaults);
    if (Object.hasOwn(tokens.theme, '--color-elevated') || Object.hasOwn(tokens.root, '--color-elevated')) {
      checkStep('default:elevated-above-surface', '--color-surface', '--color-elevated', defaults);
    }
  }

  const darkSurfaceLum = colorLuminance(resolveColorVar(darkScope['--color-surface'], darkScope, defaults));
  if (darkSurfaceLum !== null && darkSurfaceLum < 0.25) {
    if (Object.hasOwn(tokens.dark, '--color-page')) {
      checkStep('dark:surface-above-page', '--color-page', '--color-surface', darkScope);
    }
    if (Object.hasOwn(tokens.dark, '--color-elevated')) {
      checkStep('dark:elevated-above-surface', '--color-surface', '--color-elevated', darkScope);
    }
  }
  return elevation;
}

export function resolveColorVar(value, scopeMap, fallbackMap = {}) {
  let current = String(value ?? '').trim();
  for (let depth = 0; depth < 4; depth++) {
    const varMatch = current.match(/^var\(\s*(--[\w-]+)(?:\s*,\s*(.+))?\s*\)$/);
    if (!varMatch) break;
    const [, name, fallback] = varMatch;
    if (scopeMap[name]) {
      current = scopeMap[name].trim();
    } else if (fallbackMap[name]) {
      current = fallbackMap[name].trim();
    } else if (fallback) {
      current = fallback.trim();
    } else {
      break;
    }
  }
  return current;
}

/**
 * Parses an `oklch(...)` or `#hex` color string into `{ L, C, H }` where L is 0..100.
 */
export function parseToOklch(rawValue) {
  const value = String(rawValue ?? '').trim();
  const oklch = parseOklchSyntax(value);
  if (oklch) {
    const L = oklch.percent ? oklch.lightness : oklch.lightness * 100;
    const H = oklch.hueDegrees;
    return { L: round4(L), C: round4(oklch.chroma), H: round4(((H % 360) + 360) % 360) };
  }

  const rgb = parseHexLinearRgb(value);
  if (rgb) {
    const [r, g, b] = rgb;

    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

    const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
    const okA = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    const okB = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;

    const C = Math.sqrt(okA * okA + okB * okB);
    const H = ((Math.atan2(okB, okA) * 180) / Math.PI + 360) % 360;
    return { L: round4(L * 100), C: round4(C), H: round4(H) };
  }

  throw new Error(`Unsupported color format '${value}'. Expected #hex or oklch(L% C H).`);
}

export function parseToOklchOrNull(value) {
  try { return parseToOklch(value); } catch { return null; }
}

function formatOklch(L, C, H) {
  return `oklch(${round4(L)}% ${round4(C)} ${round4(H)})`;
}

/**
 * Finds the nearest OKLCH lightness-only adjustment of `fgValue` (preserving C and H)
 * that reaches at least `minRatio` against `bgValue`, or null if unreachable.
 */
export function solveContrastLightness(fgValue, bgValue, minRatio = 4.5) {
  if (!Number.isFinite(minRatio) || minRatio < 1 || colorLuminance(bgValue) === null) return null;
  let fg;
  try { fg = parseToOklch(fgValue); } catch { return null; }
  const fgL = Math.min(1, Math.max(0, fg.L / 100));
  const at = (L) => {
    const oklch = formatOklch(L * 100, fg.C, fg.H);
    const ratio = contrastRatio(oklch, bgValue);
    return ratio === null ? null : { oklch, ratio, deltaL: round4(Math.abs(L - fgL)) };
  };
  const initial = at(fgL);
  if (initial && initial.ratio >= minRatio) return initial;

  const candidates = [];
  const darkExtreme = at(0);
  if (darkExtreme && darkExtreme.ratio >= minRatio) {
    let lo = 0;
    let hi = fgL;
    for (let i = 0; i < 36; i++) {
      const mid = (lo + hi) / 2;
      const probe = at(mid);
      if (probe && probe.ratio >= minRatio) lo = mid;
      else hi = mid;
    }
    const hit = at(lo);
    if (hit && hit.ratio >= minRatio) candidates.push(hit);
  }

  const lightExtreme = at(1);
  if (lightExtreme && lightExtreme.ratio >= minRatio) {
    let lo = fgL;
    let hi = 1;
    for (let i = 0; i < 36; i++) {
      const mid = (lo + hi) / 2;
      const probe = at(mid);
      if (probe && probe.ratio >= minRatio) hi = mid;
      else lo = mid;
    }
    const hit = at(hi);
    if (hit && hit.ratio >= minRatio) candidates.push(hit);
  }

  if (!candidates.length) return null;
  candidates.sort((a, b) => a.deltaL - b.deltaL);
  return candidates[0];
}

/**
 * Checks whether `--color-action` sits close to danger red (~25 deg) or success green (~145 deg)
 * at noticeable chroma, returning advisory strings (never blocking errors).
 */
export function checkActionStatusHueCollision(tokens, { thresholdDeg = 25, minChroma = 0.06 } = {}) {
  const scope = tokens?.theme ? { ...tokens.theme, ...(tokens.root ?? {}) } : (tokens ?? {});
  const rawAction = tokens?.theme?.['--color-action'] ?? tokens?.root?.['--color-action'] ?? tokens?.['--color-action'];
  if (!rawAction) return [];
  const resolved = resolveColorVar(rawAction, scope, scope);
  const parsed = parseToOklchOrNull(resolved);
  if (!parsed || parsed.C < minChroma) return [];
  const targets = [
    { hue: 25, label: 'red/danger' },
    { hue: 145, label: 'green/success' },
  ];
  const advisories = [];
  for (const { hue, label } of targets) {
    const distance = Math.abs((((parsed.H - hue) % 360) + 540) % 360 - 180);
    if (distance <= thresholdDeg) {
      advisories.push(
        `Action color --color-action (${resolved}, hue ${round4(parsed.H)}deg) is within ${thresholdDeg}deg of ${label} (${hue}deg, distance ${Number(distance.toFixed(1))}deg); verify error/success status cues stay distinct from primary actions.`,
      );
    }
  }
  return advisories;
}

/**
 * Synthesizes a complete WCAG AA-compliant OKLCH palette (default + dark surface) from brand seed color(s).
 */
export function generateSeededPalette({ accent, canvas = 'oklch(98.8% 0.005 250)' } = {}) {
  if (!accent) throw new Error('generateSeededPalette requires an accent color (#hex or oklch).');
  const acc = parseToOklch(accent);
  const can = canvas ? parseToOklch(canvas) : { L: 98.8, C: Math.min(0.008, acc.C * 0.06), H: acc.H };
  // The seeded palette is a light one: it keeps the page near white whatever the canvas. A dark canvas used to
  // come back as a pale page with no word about it (found when two sites tried to seed a dark ground).
  if (can.L < 60) throw new Error(`--seed-canvas makes a light ground and ${canvas} is dark. For a site whose ground is dark, set the colours themselves: npm run design:tokens -- --set "--color-page=<ground>" --set "--color-surface=<raised ground>" --set "--color-text=<ink>" --set "--color-muted=<quiet ink>" --set "--color-border=<line>" --set "--color-action=<accent>" --set "--color-on-action=<ink on the accent>" --set "--color-focus=<focus ring>" and, in the same command, the values of a section that carries data-surface, for example --set "--root:--surface-light-link=<link on the pale ground>" (preview first, then add --write; a pair that still fails is named with where its colours come from). Then change color-scheme: light to dark in :root in global.css (site-art-direction/references/token-handoff.md, "A site whose ground is dark").`);

  const pageColor = formatOklch(Math.max(96.5, Math.min(99.5, can.L)), Math.min(0.015, can.C), can.H);
  const surfaceColor = formatOklch(Math.min(100, Math.max(99, can.L + 0.8)), Math.min(0.006, can.C * 0.5), can.H);
  const onActionColor = formatOklch(99.5, 0.003, can.H);

  // Clamp action lightness so on-action (white) has >= 4.5:1 contrast and action on page has >= 3.0:1
  let actionL = Math.min(46, Math.max(34, acc.L));
  const actionC = Math.max(0.08, Math.min(0.22, acc.C || 0.14));
  let actionColor = formatOklch(actionL, actionC, acc.H);
  while (actionL > 24 && (contrastRatio(onActionColor, actionColor) ?? 0) < 4.6) {
    actionL -= 1;
    actionColor = formatOklch(actionL, actionC, acc.H);
  }

  let focusL = Math.min(54, Math.max(actionL + 4, 46));
  let focusColor = formatOklch(focusL, Math.min(0.22, actionC + 0.02), acc.H);
  while (focusL > 28 && (contrastRatio(focusColor, pageColor) ?? 0) < 3.1) {
    focusL -= 1;
    focusColor = formatOklch(focusL, Math.min(0.22, actionC + 0.02), acc.H);
  }

  const neutralH = can.C > 0.004 ? can.H : acc.H;
  const textColor = formatOklch(19, Math.min(0.024, actionC * 0.14), neutralH);
  const mutedColor = formatOklch(43, Math.min(0.024, actionC * 0.14), neutralH);
  const borderColor = formatOklch(86, Math.min(0.016, actionC * 0.1), neutralH);
  const focusOnDark = formatOklch(79, Math.min(0.15, actionC * 0.85), acc.H);

  const darkSurface = formatOklch(16.5, Math.min(0.024, actionC * 0.15), neutralH);
  const darkText = formatOklch(97, 0.006, can.H);
  const darkMuted = formatOklch(76, Math.min(0.016, actionC * 0.1), neutralH);
  const darkBorder = formatOklch(30, Math.min(0.024, actionC * 0.15), neutralH);

  return {
    theme: {
      '--color-page': pageColor,
      '--color-surface': surfaceColor,
      '--color-text': textColor,
      '--color-muted': mutedColor,
      '--color-border': borderColor,
      '--color-action': actionColor,
      '--color-on-action': onActionColor,
      '--color-focus': focusColor,
      '--color-focus-on-dark': focusOnDark,
    },
    dark: {
      '--color-surface': `var(--surface-dark-bg, ${darkSurface})`,
      '--color-text': `var(--surface-dark-text, ${darkText})`,
      '--color-muted': `var(--surface-dark-muted, ${darkMuted})`,
      '--color-border': `var(--surface-dark-border, ${darkBorder})`,
      '--color-focus': 'var(--color-focus-on-dark)',
    },
  };
}
