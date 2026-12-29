import postcss from 'postcss';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tokenDiagnostics } from './audit-actionability.mjs';
import { auditFontPreflight } from './font-preflight.mjs';
import { REQUIRED_THEME_TOKENS, SPACE_STEP_MULTIPLIERS, SPACE_PAIRS, OPTIONAL_THEME_TOKENS, OPT_IN_DISPLAY_TOKENS, isDisplayTextToken, MAX_TEXT_RATIO, STRICT_THEME_NAMESPACES, REQUIRED_ROOT_TOKENS, REQUIRED_DARK_SURFACE_TOKENS, OPTIONAL_DARK_SURFACE_TOKENS, DARK_FIRST_LANE_SEEDS, AESTHETIC_LANES, CONTRACT_STARTER_VALUES, LANE_DEFAULTS_MARKER } from './lib/design-system-lanes.mjs';
import { colorToSrgb, colorLuminance, groundScopes, groundContrastPairs, paletteScopes, paletteContrastPairs, declaredContrastPairs, contrastRatio, apcaContrast, MIN_SUBTLE_APCA_LC, auditSubtleContrast, checkDarkElevation, resolveColorVar, parseToOklch, parseToOklchOrNull, solveContrastLightness, checkActionStatusHueCollision, generateSeededPalette } from './lib/design-system-color.mjs';
import { round4, parseFluidClamp, evaluateFluidClamp, validateClampToken, diagnoseFluidToken, SPACING_CONTEXTS, resolveSpacing, spacingReport, TYPE_SCALE_RATIOS, buildFluidClamp, generateTypeScale, generateSpacePrimitives, generateSpaceScale } from './lib/design-system-fluid.mjs';

export { REQUIRED_THEME_TOKENS, SPACE_STEP_MULTIPLIERS, SPACE_PAIRS, OPTIONAL_THEME_TOKENS, OPT_IN_DISPLAY_TOKENS, isDisplayTextToken, MAX_TEXT_RATIO, STRICT_THEME_NAMESPACES, REQUIRED_ROOT_TOKENS, REQUIRED_DARK_SURFACE_TOKENS, OPTIONAL_DARK_SURFACE_TOKENS, DARK_FIRST_LANE_SEEDS, AESTHETIC_LANES, CONTRACT_STARTER_VALUES, LANE_DEFAULTS_MARKER } from './lib/design-system-lanes.mjs';
export { colorToSrgb, colorLuminance, groundScopes, groundContrastPairs, paletteScopes, paletteContrastPairs, declaredContrastPairs, contrastRatio, apcaContrast, MIN_SUBTLE_APCA_LC, auditSubtleContrast, checkDarkElevation, resolveColorVar, parseToOklch, solveContrastLightness, checkActionStatusHueCollision, generateSeededPalette } from './lib/design-system-color.mjs';
export { parseFluidClamp, evaluateFluidClamp, validateClampToken, diagnoseFluidToken, SPACING_CONTEXTS, resolveSpacing, spacingReport, TYPE_SCALE_RATIOS, buildFluidClamp, generateTypeScale, generateSpacePrimitives, generateSpaceScale } from './lib/design-system-fluid.mjs';

const RESIZE_TEXT_EXCEPTION = /resize-text-exception:\s*\S/;

/**
 * Tailwind namespaces whose defaults compete with Baseline's tokens. A strict theme clears them at
 * the top of @theme, so bg-indigo-500, text-4xl, rounded-xl or shadow-2xl no longer compile and the
 * site's own tokens (declared after the reset) are the only vocabulary. New sites get it from the
 * profile generator and --init-client; an existing site opts in with --strict-theme after
 * `npm run check:css -- --guardrails` shows it uses none of the defaults.
 */

export function hasStrictTheme(css) {
  const theme = parseDesignTokens(css).theme;
  return STRICT_THEME_NAMESPACES.every(name => theme[name] === 'initial');
}

/** Prepends the namespace reset to the @theme block; a stylesheet that has it is returned unchanged. */
export function applyStrictTheme(css) {
  if (hasStrictTheme(css)) return css;
  const eol = css.includes('\r\n') ? '\r\n' : '\n';
  const { ast, scopes } = tokenScopes(css);
  const theme = scopes.theme[0];
  if (!theme) throw new Error('Cannot apply the strict theme: the stylesheet has no @theme block.');
  const before = theme.first?.raws?.before ?? `${eol}\t`;
  const nodes = [
    postcss.comment({ text: 'Strict theme: Tailwind\'s default colours, type sizes, radii and shadows are cleared, so only the tokens below compile. Remove a line to restore that namespace.', raws: { before, left: ' ', right: ' ' } }),
    ...STRICT_THEME_NAMESPACES.filter(name => !theme.nodes.some(node => node.type === 'decl' && node.prop === name)).map(name => postcss.decl({ prop: name, value: 'initial', raws: { before: before.replace(/^(?:\r?\n)*/, eol), between: ': ' } })),
  ];
  theme.prepend(...nodes);
  const next = theme.nodes[nodes.length];
  if (next) next.raws.before = eol + before.replace(/^(?:\r?\n)*/, eol);
  let result = ast.toString();
  if (eol === '\r\n') result = result.replace(/\r?\n/g, '\r\n');
  tokenScopes(result);
  return result;
}

/** Text tokens whose declaration is directly preceded by a reviewed resize-text-exception comment. */
export function textRatioExceptions(css) {
  const allowed = new Set();
  postcss.parse(css).walkAtRules('theme', node => {
    node.each(child => {
      if (child.type !== 'decl') return;
      const previous = child.prev();
      if (previous?.type === 'comment' && RESIZE_TEXT_EXCEPTION.test(previous.text)) allowed.add(child.prop);
    });
  });
  return allowed;
}

const laneOf = id => (Object.hasOwn(AESTHETIC_LANES, id) ? AESTHETIC_LANES[id] : undefined);

const REQUIRED_BY_SCOPE = { theme: REQUIRED_THEME_TOKENS, root: REQUIRED_ROOT_TOKENS, dark: REQUIRED_DARK_SURFACE_TOKENS };
const SCOPE_SELECTORS = { root: ':root', dark: '[data-surface="dark"]' };

/**
 * Reports which required contract tokens and scope blocks a stylesheet lacks, with
 * Baseline starter values as suggestions. Older sites adopting the token workflow
 * use this to plan their migration; suggestions still need calibration.
 */
export function contractGap(css) {
  const { scopes } = tokenScopes(css);
  const tokens = parseDesignTokens(css);
  const missing = [];
  for (const [scope, list] of Object.entries(REQUIRED_BY_SCOPE)) {
    for (const token of list) {
      if (!tokens[scope][token]) missing.push({ scope, token, suggestion: CONTRACT_STARTER_VALUES[scope][token], source: 'baseline-starter' });
    }
  }
  return {
    complete: missing.length === 0,
    missing,
    missingScopes: Object.keys(REQUIRED_BY_SCOPE).filter(scope => !scopes[scope].length),
  };
}

/**
 * Inserts every missing required token with its starter suggestion, appending to the
 * existing scope block or creating the `:root` / `[data-surface="dark"]` block beside
 * the existing token blocks. Existing declarations are never changed.
 */
export function addMissingContractTokens(css) {
  const gap = contractGap(css);
  if (gap.complete) return css;
  const { ast, scopes } = tokenScopes(css);
  for (const scope of ['theme', 'root', 'dark']) {
    const items = gap.missing.filter(item => item.scope === scope);
    if (!items.length) continue;
    let node = scopes[scope][0];
    if (!node) {
      if (scope === 'theme') throw new Error('Cannot add missing @theme tokens: the stylesheet has no @theme block. Add one first.');
      const anchor = scope === 'dark' ? (scopes.root[0] ?? scopes.theme[0]) : scopes.theme[0];
      if (!anchor) throw new Error(`Cannot place a new ${SCOPE_SELECTORS[scope]} block: the stylesheet has no @theme or :root block.`);
      node = postcss.rule({ selector: SCOPE_SELECTORS[scope], raws: { between: ' ' } });
      anchor.after(node);
      scopes[scope].push(node);
    }
    for (const { token, suggestion } of items) node.append(postcss.decl({ prop: token, value: suggestion }));
  }
  const result = ast.toString();
  tokenScopes(result);
  return result;
}

function tokenScopes(css) {
  const ast = postcss.parse(css);
  const scopes = { theme: [], root: [], dark: [], light: [] };
  // `@theme static` is the same token block; Tailwind then emits every token, used or not.
  ast.walkAtRules('theme', node => { if (['', 'static'].includes(node.params.trim())) scopes.theme.push(node); });
  ast.walkRules(node => {
    const scope = { ':root':'root', '[data-surface="dark"]':'dark', '[data-surface="light"]':'light' }[node.selector.trim()];
    if (scope) scopes[scope].push(node);
  });
  for (const [scope, nodes] of Object.entries(scopes)) {
    if (nodes.length > 1) throw new Error('Ambiguous token scope: ' + scope);
    const names = new Set();
    for (const node of nodes[0]?.nodes || []) {
      if (node.type !== 'decl' || !node.prop.startsWith('--')) continue;
      if (names.has(node.prop)) throw new Error('Duplicate token ' + scope + ':' + node.prop + ' at line ' + node.source.start.line);
      names.add(node.prop);
    }
  }
  return { ast, scopes };
}

export function parseDesignTokens(css) {
  const { scopes } = tokenScopes(css);
  return Object.fromEntries(Object.entries(scopes).map(([name,nodes]) => [name,Object.fromEntries((nodes[0]?.nodes || []).filter(n=>n.type==='decl' && n.prop.startsWith('--')).map(n=>[n.prop,n.value]))]));
}

/**
 * Audits one stylesheet string against the token contract. `cssPath` only labels
 * messages, so a report about another file (`--css <file>`) names that file.
 */
const LONG_WORD_LOCALES = new Set(['fr', 'de', 'nl']);

/**
 * Advisory warning when a long-word language (fr, de, nl) pairs with display step minimums
 * above 1.85rem, which can clip or break mid-word at 390px with 200% zoom.
 */
export function checkLongWordZoomAdvisories(tokens, lang = '') {
  const code = String(lang ?? '').trim().toLowerCase().split(/[-_]/)[0];
  if (!LONG_WORD_LOCALES.has(code)) return [];
  const advisories = [];
  for (const name of ['--text-step-4', '--text-step-5']) {
    const raw = tokens?.theme?.[name];
    if (!raw) continue;
    try {
      const { minRem } = parseFluidClamp(raw);
      if (minRem > 1.85) {
        advisories.push(`Long-word zoom (${code}): ${name} has min ${minRem}rem (> 1.85rem); long compound words (12+ letters) can overflow or break mid-word at 390px with 200% zoom. Check rendered headings with audit:ui --widths 390 or clamp min near 1.55-1.8rem.`);
      }
    } catch { /* clamp syntax errors are reported by fluid validation */ }
  }
  return advisories;
}

function detectSiteLanguage(cwd = process.cwd()) {
  const candidates = [
    [resolve(cwd, 'src/config/site.ts'), /\b(?:locale|lang)\s*:\s*['"]([a-z]{2}(?:[-_][A-Za-z]{2})?)['"]/],
    [resolve(cwd, 'astro.config.mjs'), /\bdefaultLocale\s*:\s*['"]([a-z]{2}(?:[-_][A-Za-z]{2})?)['"]/],
  ];
  for (const [file, pattern] of candidates) {
    if (!existsSync(file)) continue;
    const match = readFileSync(file, 'utf8').match(pattern);
    if (match?.[1]) return match[1];
  }
  return '';
}

export function auditDesignTokens(css, { cssPath = 'src/styles/global.css', lang = '' } = {}) {
  const tokens = parseDesignTokens(css);
  const errors = [];
  const spacing = spacingReport(tokens);
  for (const context of spacing) if(context.status !== 'pass') errors.push(`${context.name}: ${context.error}`);

  const contract = contractGap(css);
  for (const { scope, token } of contract.missing) {
    errors.push(`Missing required ${SCOPE_SELECTORS[scope] ?? '@theme'} token in ${cssPath}: ${token}`);
  }

  const fluidTokens = Object.keys(tokens.theme).filter(
    key => key.startsWith('--text-step-') || isDisplayTextToken(key) || key.startsWith('--spacing-'),
  );
  const fluid = {
    reference: { rootFontPx: 16, viewportSizePx: 1280, writingMode: 'horizontal-tb', zoomModel: 'fixed physical viewport; CSS viewport divided by zoom; root font unchanged' },
    tokens: [],
  };
  const ratioExceptions = textRatioExceptions(css);
  // Grace period: a stylesheet that predates the rule (no strict theme, no --text-step-3) gets a
  // warning naming the fix, so syncing this script does not fail an older site's verification.
  // Merging the current global.css adopts the scale and turns the warning into a failure.
  const enforceTextRatio = Object.hasOwn(tokens.theme, '--text-step-3') || hasStrictTheme(css);
  const warnings = [];
  for (const key of fluidTokens) {
    const clampError = validateClampToken(key, tokens.theme[key]);
    if (clampError) errors.push(clampError);
    else {
      try {
        const diagnosis = diagnoseFluidToken(key, tokens.theme[key]);
        fluid.tokens.push(diagnosis);
        const ratio = diagnosis.maxRem / diagnosis.minRem;
        if (key.startsWith('--text-') && !isDisplayTextToken(key) && ratio > MAX_TEXT_RATIO + 5e-4 && !ratioExceptions.has(key)) {
          (enforceTextRatio ? errors : warnings).push(`Token ${key}: maximum ${diagnosis.maxRem}rem is ${round4(ratio)} times its minimum ${diagnosis.minRem}rem; text tokens keep max <= ${MAX_TEXT_RATIO} x min so 200% text enlargement stays reachable (WCAG 1.4.4). Raise the minimum to at least ${round4(diagnosis.maxRem / MAX_TEXT_RATIO)}rem, or record a reviewed exception with a /* resize-text-exception: <reason> */ comment directly before the declaration.`);
        }
      } catch (error) {
        errors.push(`Token ${key}: ${error.message}`);
      }
    }
  }

  // Where a failing pair gets its two colours, and where to change them: the pair's name alone does not say
  // that a light or dark section falls back to the starter's own ground, or that a link takes the action colour.
  const contrastHint = (pair, defaults) => {
    const scope = pair.id.split(':')[0];
    const page = parseToOklchOrNull(resolveColorVar(defaults['--color-page'], defaults, defaults));
    const darkTheme = page && page.L < 50;
    if (scope === 'light') {
      const inheritedFromDark = Object.hasOwn(tokens.dark, '--color-action') && !Object.hasOwn(tokens.light, '--color-action') && !Object.hasOwn(tokens.root, '--surface-light-link') && !Object.hasOwn(tokens.light, '--surface-light-link');
      return ` A section with data-surface="light" takes its ground from --surface-light-bg (the starter's white while unset), its text from --surface-light-text, -muted and -border, and its link from --surface-light-link (--color-action while unset). Set them in :root in global.css, or with --set "--root:--surface-light-link=<colour>".${inheritedFromDark ? ' Because [data-surface="dark"] overrides --color-action, a nested [data-surface="light"] inherits that dark-surface value unless you also reset --color-action on [data-surface="light"] or declare --surface-light-link.' : ''}${darkTheme ? ' This site\'s theme is dark: give them the site\'s pale ground and its ink, or the theme\'s own values when no section is pale.' : ''}`;
    }
    if (scope === 'dark') return ' A section with data-surface="dark" takes its ground from --surface-dark-bg, its text from --surface-dark-text, -muted and -border, and its link from --surface-dark-link (--color-focus-on-dark while unset). Set them in :root in global.css, or with --set "--root:--surface-dark-link=<colour>".';
    if (scope.startsWith('ground ')) return ` A section with data-ground="${scope.slice(7)}" takes its colours from the --ground-* values in its [data-ground="${scope.slice(7)}"] rule in global.css: --ground-bg and --ground-text, optional --ground-muted, --ground-link and --ground-focus (the text colour while unset), and optional --ground-action and --ground-on-action (--color-action and --color-on-action while unset). Change them in [data-ground="${scope.slice(7)}"].`;
    if (scope.startsWith('palette ')) {
      const paletteName = scope.slice(8).replace(/\s+dark$/, '');
      return ` A curated brand palette declared in html[data-palette="${paletteName}"] or [data-palette="${paletteName}"] overrides the site tokens inside that rule in global.css; adjust its colour tokens there so every pair meets WCAG AA.`;
    }
    if (pair.fg === '--color-link') return ' A link takes --color-action unless --color-link is set: it is declared in :root in the base layer of global.css, below the @theme block.';
    return '';
  };
  const allDefaults = { '--color-link': 'var(--color-action)', ...tokens.theme, ...tokens.root };
  const allDark = { ...allDefaults, ...tokens.dark };
  // A restored light surface must reset values inherited from its dark ancestor.
  const allLight = { ...allDark, ...tokens.light };

  const declaredPalettes = paletteScopes(css);
  const pairs = [
    { id: 'default:text-on-page', fg: '--color-text', bg: '--color-page', scope: allDefaults, min: 4.5 },
    { id: 'default:text-on-surface', fg: '--color-text', bg: '--color-surface', scope: allDefaults, min: 4.5 },
    { id: 'default:muted-on-page', fg: '--color-muted', bg: '--color-page', scope: allDefaults, min: 4.5 },
    { id: 'default:muted-on-surface', fg: '--color-muted', bg: '--color-surface', scope: allDefaults, min: 4.5 },
    { id: 'default:on-action-on-action', fg: '--color-on-action', bg: '--color-action', scope: allDefaults, min: 4.5 },
    { id: 'default:action-on-page', fg: '--color-action', bg: '--color-page', scope: allDefaults, min: 3.0 },
    { id: 'default:link-on-page', fg: '--color-link', bg: '--color-page', scope: allDefaults, min: 4.5 },
    { id: 'default:link-on-surface', fg: '--color-link', bg: '--color-surface', scope: allDefaults, min: 4.5 },
    { id: 'dark:link-on-surface', fg: '--color-link', bg: '--color-surface', scope: allDark, min: 4.5 },
    { id: 'light:link-on-surface', fg: '--color-link', bg: '--color-surface', scope: allLight, min: 4.5 },
    { id: 'default:focus-on-page', fg: '--color-focus', bg: '--color-page', scope: allDefaults, min: 3.0 },
    { id: 'dark:text-on-surface', fg: '--color-text', bg: '--color-surface', scope: allDark, min: 4.5 },
    { id: 'dark:muted-on-surface', fg: '--color-muted', bg: '--color-surface', scope: allDark, min: 4.5 },
    { id: 'dark:focus-on-surface', fg: '--color-focus', bg: '--color-surface', scope: allDark, min: 3.0 },
    ...declaredContrastPairs(css, allDefaults),
    ...groundContrastPairs(css, allDefaults),
    ...paletteContrastPairs(css, allDefaults, tokens.dark),
  ];

  // WCAG 1.4.11 non-text control boundaries (>= 3.0:1) when explicit verifiable tokens are declared.
  for (const [scopeName, scope, declared] of [['default', allDefaults, { ...tokens.theme, ...tokens.root }], ['dark', allDark, tokens.dark]]) {
    for (const token of ['--color-border-control', '--color-border-strong']) {
      if (!Object.hasOwn(declared, token)) continue;
      const val = resolveColorVar(scope[token], scope, allDefaults);
      if (colorLuminance(val) === null) continue;
      pairs.push({ id: `${scopeName}:${token.slice(8)}-on-surface`, fg: token, bg: '--color-surface', scope, min: 3.0 });
    }
  }

  const contrast = [];
  for (const pair of pairs) {
    const fgValue = resolveColorVar(pair.scope[pair.fg], pair.scope, allDefaults);
    const bgValue = resolveColorVar(pair.scope[pair.bg], pair.scope, allDefaults);
    const ratio = contrastRatio(fgValue, bgValue);
    const apcaLc = apcaContrast(fgValue, bgValue);
    const status = ratio === null ? 'unverified' : ratio >= pair.min ? 'pass' : 'fail';
    contrast.push({
      id: pair.id,
      foreground: pair.fg,
      background: pair.bg,
      foregroundValue: fgValue,
      backgroundValue: bgValue,
      ratio,
      apcaLc,
      minimum: pair.min,
      status,
    });
    if (status === 'fail') {
      const fix = solveContrastLightness(fgValue, bgValue, pair.min);
      const fixNote = fix ? ` (suggested lightness-only fix: ${fix.oklch}, ${fix.ratio.toFixed(2)}:1)` : '';
      errors.push(`Contrast failure (${pair.id}): ${pair.fg} (${fgValue}) on ${pair.bg} (${bgValue}) is ${ratio}:1 (minimum ${pair.min}:1).${contrastHint(pair, allDefaults)}${fixNote}`);
    } else if (status === 'unverified') {
      // A token that is simply absent is a contract gap, not a syntax problem (found in a real-site rehearsal).
      const absent = [[pair.fg, fgValue], [pair.bg, bgValue]].filter(([, value]) => !String(value ?? '').trim()).map(([name]) => name);
      const missingHint = pair.id.startsWith('ground ') ? contrastHint(pair, allDefaults) : '';
      errors.push(absent.length
        ? `Could not compute contrast (${pair.id}): missing token ${absent.join(' and ')}.${missingHint}`
        : `Could not compute contrast (${pair.id}): unsupported color syntax for ${pair.fg} (${fgValue}) or ${pair.bg} (${bgValue}).`);
    }
  }

  const subtleContrast = auditSubtleContrast(tokens, allDefaults, allDark, allLight, errors);
  const elevation = checkDarkElevation(tokens, allDefaults, allDark, errors);

  const nonTextBorders = [];
  for (const [scopeName, scope] of [['default', allDefaults], ['dark', allDark]]) {
    const fgValue = resolveColorVar(scope['--color-border'], scope, allDefaults);
    const bgValue = resolveColorVar(scope['--color-surface'], scope, allDefaults);
    const ratio = contrastRatio(fgValue, bgValue);
    const apcaLc = apcaContrast(fgValue, bgValue);
    nonTextBorders.push({
      id: `${scopeName}:border-on-surface`,
      foreground: '--color-border',
      background: '--color-surface',
      foregroundValue: fgValue,
      backgroundValue: bgValue,
      ratio,
      apcaLc,
      minimum: 3.0,
      status: ratio === null ? 'unverified' : ratio >= 3.0 ? 'pass' : 'advisory',
    });
  }

  const palettes = Object.entries(declaredPalettes).map(([name, entry]) => {
    const paletteContrast = contrast.filter(item => item.id.startsWith(`palette ${name}:`) || item.id.startsWith(`palette ${name} dark:`));
    return {
      name,
      tokens: entry.base,
      ...(Object.keys(entry.dark).length ? { darkTokens: entry.dark } : {}),
      contrast: paletteContrast,
      valid: paletteContrast.length > 0 && paletteContrast.every(item => item.status === 'pass'),
    };
  });

  const advisories = [
    ...checkActionStatusHueCollision(tokens),
    ...checkLongWordZoomAdvisories(tokens, lang),
  ];

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    advisories,
    tokens,
    palettes,
    contrast,
    subtleContrast,
    elevation,
    nonTextBorders,
    fluid,
    spacing,
    contract,
    diagnostics: tokenDiagnostics({ errors, fluid }),
  };
}

/**
 * Computes the LF-normalised SHA-256 hex digest of a stylesheet string.
 */
export function stylesheetDigest(css) {
  return createHash('sha256')
    .update(String(css ?? '').replace(/\r\n/g, '\n'), 'utf8')
    .digest('hex');
}

/**
 * Formats a deterministic Stage 4.5 `## Token Calibration` Markdown section from a `global.css` string.
 */
export function formatCalibrationMarkdown(css, cssPath = 'src/styles/global.css') {
  const audit = auditDesignTokens(css);
  const digest = stylesheetDigest(css);
  const lines = [
    '## Token Calibration',
    '',
    `- **Source stylesheet:** \`${cssPath}\``,
    `- **LF SHA-256:** \`${digest}\``,
    `- **Validation status:** \`${audit.valid ? 'PASS' : 'FAIL'}\` (${audit.contrast.length} WCAG contrast pairs, ${Object.keys(audit.tokens.theme).length} \`@theme\` tokens, ${Object.keys(audit.tokens.root).length} \`:root\` tokens)`,
    '',
    '### WCAG Relative Luminance Contrast Matrix',
    '',
    '| Pair | Foreground | Background | Ratio | Minimum | Status |',
    '| --- | --- | --- | --- | --- | --- |',
  ];

  for (const item of audit.contrast) {
    lines.push(
      `| \`${item.id}\` | \`${item.foreground}\` (\`${item.foregroundValue}\`) | \`${item.background}\` (\`${item.backgroundValue}\`) | **${item.ratio}:1** | ${item.minimum}:1 | ${item.status.toUpperCase()} |`,
    );
  }

  if (audit.subtleContrast?.length) {
    lines.push(
      '',
      '### APCA Perceptual Contrast (Quiet Structural Tokens)',
      '',
      '| Pair | Foreground | Background | APCA Lc | Minimum | Status |',
      '| --- | --- | --- | --- | --- | --- |',
    );
    for (const item of audit.subtleContrast) {
      lines.push(
        `| \`${item.id}\` | \`${item.foreground}\` (\`${item.foregroundValue}\`) | \`${item.background}\` (\`${item.backgroundValue}\`) | **Lc ${item.apcaLc}** | |Lc| >= ${item.minimumApcaLc} | ${item.status.toUpperCase()} |`,
      );
    }
  }

  lines.push(
    '',
    '### Fluid Typography & Spatial Scale',
    '',
    '| Token | Authored Value |',
    '| --- | --- |',
  );

  for (const [key, val] of Object.entries(audit.tokens.theme)) {
    if (key.startsWith('--text-step-') || isDisplayTextToken(key) || key.startsWith('--spacing-')) {
      lines.push(`| \`${key}\` | \`${val}\` |`);
    }
  }

  return lines.join('\n');
}

/**
 * Replaces the generated `## <heading>` section of an LF-normalised Markdown document.
 * The section runs to the next `## ` heading or the end of the document. Repeated
 * copies left by earlier writes are removed. Returns null when the heading is absent,
 * so each caller decides where a new section belongs.
 */
function replaceMarkdownSection(markdown, heading, section) {
  // JavaScript has no \Z end anchor; `(?![\s\S])` matches the end of the document.
  const pattern = new RegExp(`^## ${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ \\t]*(?:\\n|$)[\\s\\S]*?(?=^## |(?![\\s\\S]))`, 'gm');
  let found = false;
  const updated = markdown.replace(pattern, () => {
    if (found) return '';
    found = true;
    return `${section}\n\n`;
  }).replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '\n');
  return found ? updated : null;
}

/**
 * Writes or updates the `## Token Calibration` section inside `audit/component-calibration.md`.
 */
export function upsertCalibrationRecord(targetPath, css, cssPath = 'src/styles/global.css') {
  const section = formatCalibrationMarkdown(css, cssPath);
  const resolved = resolve(targetPath);
  mkdirSync(dirname(resolved), { recursive: true });

  if (existsSync(resolved)) {
    const existing = readFileSync(resolved, 'utf8').replace(/\r\n/g, '\n');
    const updated = replaceMarkdownSection(existing, 'Token Calibration', section);
    writeFileSync(resolved, updated ?? `${existing.trimEnd()}\n\n${section}\n`, 'utf8');
    return resolved;
  }

  const template = [
    '# Stage 4.5 Component & Token Calibration',
    '',
    'Record `/_styleguide` verification across mobile (`390px`), tablet (`768px`), and desktop (`1440px`) before assembling full site routes.',
    '',
    section,
    '',
    '## Component Specimens To Verify',
    '',
    '- **Typography & Measure:** Check fluid steps, 4-voice roles (`--font-display` and `--font-body` required; `--font-accent` `.font-accent` and `--font-mono` `.eyebrow-telemetry` / `.tabular-nums` where the content earns them), and `--measure-reading` line lengths on `/_styleguide#typography`.',
    '- **Surfaces & Controls:** Check 3-tier surfaces (`--color-page`, `--color-surface`, `--color-elevated` / `.surface-elevated`), tactile `.btn` / `.btn--secondary` / `.btn--ghost` hierarchy, disabled/invalid, and `:focus-visible` states on `/_styleguide#palette` and `/_styleguide#controls`.',
    '- **Layout, Bento & Cards:** Check `Section`, `Container` (`reading`, `content`, `wide`, `breakout`), `Grid`, `.bento-grid`, and `Card` (`stacked`, `horizontal`, optional `transitionName`) on `/_styleguide#layout`.',
    '- **Media & Editorial Flow:** Check native `ResponsiveImage` (`loading="eager" fetchpriority="high"` on above-the-fold Hero media), `PartnersPanel`, `LogoTicker`, and `.flow` Markdown on the common specimens. For EmDash, also check `EditorialImage`, `PhotoGallery` and Portable Text in the platform extension.',
    '- **Page Assembly & Self-Critique:** Read `.agents/skills/astro-site-design/references/astro-primitives.md` when assembling routes, then the pacing source for this kind of site: `.agents/skills/site-art-direction/references/distinctive-direction.md` for an organisation, a place or a maker (a club, an association, a school, a workshop, a local business), `references/landing-page-archetypes.md` only for software, product or campaign pages. Then apply the Visual Self-Critique Rubric in astro-site-design (grounds and surfaces, placement and rhythm, type, header and actions, signature, motion, each against the Art Direction Record, at 375px/768px/1440px), `audit:composition` and the generic-fingerprint check.',
    '- **Evidence:** Record captures and observed results before marking component specimens verified. Token calculations alone do not verify rendered components.',
    '',
  ].join('\n');

  writeFileSync(resolved, template, 'utf8');
  return resolved;
}

/** Written into a record that holds only a lane's defaults; check-art-direction.mjs matches the same text. */


/**
 * Formats a structurally valid `## Art Direction Record` Markdown section for `AGENTS.md`.
 */
export function formatArtDirectionRecord(laneId = 'neutral', custom = {}) {
  const lane = laneOf(laneId) ?? AESTHETIC_LANES.neutral;
  const { _laneDefaults, ...overrides } = custom ?? {};
  const rec = { ...lane.record, ...overrides };
  // The lane's own values are the generic version world building warns against ("archival paper"); a trial's
  // gate passed on them before any direction existed. Marked, check:art-direction --require-* fails until the
  // record is the site's own and the marker is gone.
  const defaults = _laneDefaults === true || Object.keys(overrides).length === 0;
  return [
    '## Art Direction Record',
    '',
    ...(defaults ? [LANE_DEFAULTS_MARKER, ''] : []),
    `- **Aesthetic Lane:** ${rec.lane}`,
    `- **Narrative Metaphor:** ${rec.metaphor}`,
    `- **Typography Pairing:** ${rec.typography}`,
    '- **Token Physics:**',
    `  - Canvas: ${rec.canvas}`,
    `  - Action/Accent: ${rec.action}`,
    `  - Borders: ${rec.borders}`,
    `  - Spatial Density: ${rec.density}`,
    `- **Site Anti-Patterns:** ${rec.antiPatterns}`,
  ].join('\n');
}

/**
 * Writes or updates the `## Art Direction Record` section inside `AGENTS.md` (or a specified Markdown file).
 */
export function upsertArtDirectionRecord(agentsPath = 'AGENTS.md', laneId = 'neutral', custom = {}) {
  const section = formatArtDirectionRecord(laneId, custom);
  const resolved = resolve(agentsPath);
  const existing = existsSync(resolved) ? readFileSync(resolved, 'utf8').replace(/\r\n/g, '\n') : '# Site Instructions\n';
  const updated = replaceMarkdownSection(existing, 'Art Direction Record', section);
  if (updated !== null) {
    writeFileSync(resolved, updated, 'utf8');
    return resolved;
  }
  // A new record goes before the implementation rules when that section exists.
  const implMatch = /^## Implementation rules\b/m.exec(existing);
  writeFileSync(resolved, implMatch
    ? `${existing.slice(0, implMatch.index)}${section}\n\n${existing.slice(implMatch.index)}`
    : `${existing.trimEnd()}\n\n${section}\n`, 'utf8');
  return resolved;
}

const SYSTEM_AND_GENERIC_FONTS = new Set([
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  'ui-rounded',
  'system-ui',
  '-apple-system',
  'blinkmacsystemfont',
  'sans-serif',
  'serif',
  'monospace',
  'cursive',
  'fantasy',
  'emoji',
  'math',
  'fangsong',
  'segoe ui',
  'roboto',
  'helvetica neue',
  'helvetica',
  'arial',
  'noto sans',
  'apple color emoji',
  'segoe ui emoji',
  'segoe ui symbol',
  'noto color emoji',
  'georgia',
  'iowan old style',
  'palatino',
  'palatino linotype',
  'baskerville',
  'charter',
  'cambria',
  'times new roman',
  'times',
  'courier new',
  'courier',
  'consolas',
  'liberation mono',
  'menlo',
  'monaco',
]);

function walkFiles(dir, extFilter) {
  if (!existsSync(dir)) return [];
  const results = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...walkFiles(full, extFilter));
    } else if (!extFilter || full.endsWith(extFilter)) {
      results.push(full);
    }
  }
  return results;
}

/**
 * Combines four-role family source hints with bounded local font-file preflight.
 * Package/config mentions remain hints; this does not prove actual glyph rendering.
 */
export function auditFontLoading(css, rootDir = '.', cssPath = 'src/styles/global.css') {
  const preflight = auditFontPreflight(css, { rootDir, cssPath });
  const sourceErrors = preflight.errors.map(issue => typeof issue === 'string' ? issue : issue.message);
  const tokens = parseDesignTokens(css);
  const stacks = [
    tokens.theme['--font-body'],
    tokens.theme['--font-display'],
    tokens.theme['--font-mono'],
    tokens.theme['--font-accent'],
  ].filter(Boolean);
  const customFamilies = new Set();

  // Only the first family of a stack is the intended face; later names are fallbacks
  // (for example SFMono-Regular after ui-monospace) and need no loading.
  for (const stack of stacks) {
    const first = stack.split(',').map(part => part.trim().replace(/^['"]|['"]$/g, '').trim()).find(name => name && !name.startsWith('var('));
    if (first && !SYSTEM_AND_GENERIC_FONTS.has(first.toLowerCase())) customFamilies.add(first);
  }

  if (customFamilies.size === 0) {
    return { valid: preflight.valid, checkedFamilies: [], missingFamilies: [], warnings: sourceErrors, preflight };
  }

  const root = resolve(rootDir);
  const searchblobs = [];
  for (const rel of ['package.json', 'astro.config.mjs', 'astro.config.ts']) {
    const p = join(root, rel);
    if (existsSync(p)) searchblobs.push(readFileSync(p, 'utf8'));
  }
  for (const f of walkFiles(join(root, 'src/layouts'), '.astro')) {
    searchblobs.push(readFileSync(f, 'utf8'));
  }
  const cssWithoutFontVars = String(css ?? '')
    .replace(/--font-(?:body|display|mono|accent)\s*:[^;]+;/g, '');
  searchblobs.push(cssWithoutFontVars);
  for (const f of walkFiles(join(root, 'src/styles'), '.css')) {
    if (resolve(f) !== resolve(join(root, 'src/styles/global.css'))) {
      searchblobs.push(readFileSync(f, 'utf8'));
    }
  }

  const haystack = searchblobs.join('\n').toLowerCase();
  const declaredFaces = new Set(preflight.faces.map(face => face.family).filter(Boolean));
  const missingFamilies = [];
  const warnings = [];

  for (const family of customFamilies) {
    const lower = family.toLowerCase();
    const slug = lower.replace(/\s+/g, '-');
    const plus = lower.replace(/\s+/g, '+');
    // Fontsource variable packages name the family "<Name> Variable" but the package <name>.
    const base = lower.replace(/\s+variable$/, '').replace(/\s+/g, '-');
    const fontsource = [`@fontsource-variable/${base}`, `@fontsource/${base}`];
    if (!declaredFaces.has(lower.replace(/\s+/g, ' ')) && !haystack.includes(lower) && !haystack.includes(slug) && !haystack.includes(plus) && !fontsource.some(name => haystack.includes(name))) {
      missingFamilies.push(family);
      warnings.push(
        `Custom font family "${family}" is declared in @theme but not loaded in package.json, astro.config.mjs, @font-face, or src/layouts/.`,
      );
    }
  }

  return {
    valid: missingFamilies.length === 0 && preflight.valid,
    checkedFamilies: [...customFamilies],
    missingFamilies,
    warnings: [...warnings, ...sourceErrors],
    preflight,
  };
}

const EDITABLE_ENTRY_FIELDS = ['title', 'featured_image', 'excerpt', 'subtitle', 'heading', 'summary'];

/**
 * Statically audits CMS routes under `src/pages/` that call `getEmDashEntry(...)` or `getEmDashCollection(...)`
 * to verify `<Base content={{...}}>` and field-level `.edit.` in-place editor bindings are present.
 */
export function auditEditProxies(rootDir = '.') {
  const profileFile = join(resolve(rootDir), 'baseline.config.json');
  if (existsSync(profileFile)) {
    const { foundation } = JSON.parse(readFileSync(profileFile, 'utf8'));
    if (!['static', 'emdash'].includes(foundation)) throw new Error('Unknown Baseline foundation');
    if (foundation === 'static') return { valid: true, applicability: 'not-applicable', checkedRoutes: [], collectionRoutes: [], issues: [] };
  }
  const pagesDir = join(resolve(rootDir), 'src/pages');
  const files = walkFiles(pagesDir, '.astro');
  const projectRoot = resolve(rootDir);
  function linkedComponentSources(fromFile, fromSource, depth, seen = new Set([resolve(fromFile)])) {
    if (depth <= 0) return [];
    const found = [];
    for (const match of fromSource.matchAll(/^\s*import\s+[^;'"]+?\s+from\s+['"](\.{1,2}\/[^'"]+\.astro)['"]/gm)) {
      const target = resolve(dirname(fromFile), match[1]);
      if (seen.has(target) || !target.startsWith(projectRoot) || !existsSync(target)) continue;
      seen.add(target);
      const text = readFileSync(target, 'utf8');
      found.push(text, ...linkedComponentSources(target, text, depth - 1, seen));
    }
    return found;
  }
  const checkedRoutes = [];
  const collectionRoutes = [];
  const issues = [];

  for (const file of files) {
    const normalized = file.replaceAll('\\', '/');
    if (normalized.endsWith('/_styleguide.astro') || normalized.endsWith('/404.astro')) continue;
    const source = readFileSync(file, 'utf8');
    const rel = normalized.slice(resolve(rootDir).replaceAll('\\', '/').length + 1);

    if (/\bgetEmDashCollection\s*\(/.test(source)) {
      collectionRoutes.push(rel);
    }

    if (!/\bgetEmDashEntry\s*\(/.test(source)) continue;
    checkedRoutes.push(rel);

    // Routes often hand the entry to a page component that renders <Base> and binds the edit
    // proxies. Follow relative .astro imports two levels deep before reporting them missing.
    const linked = linkedComponentSources(file, source, 2);
    const hasBaseContent = [source, ...linked].some(text => /<Base\b[\s\S]*?\bcontent=\{/.test(text));
    const hasEditProxy = [source, ...linked].some(text => /\.edit\.[a-zA-Z0-9_]+/.test(text));

    if (!hasBaseContent) {
      issues.push(`${rel}: calls getEmDashEntry() but does not pass content={{ collection, id }} to <Base>.`);
    }
    if (!hasEditProxy) {
      issues.push(`${rel}: calls getEmDashEntry() but does not bind any {...edit.field} proxy attributes.`);
    }

    const parts = source.split(/^---\s*$/m);
    const templateBody = parts.length >= 3 ? parts.slice(2).join('\n') : source;
    for (const field of EDITABLE_ENTRY_FIELDS) {
      const dataRegex = new RegExp(`\\.data\\.${field}\\b`);
      const editRegex = new RegExp(`\\.edit\\.${field}\\b`);
      if (dataRegex.test(templateBody) && !editRegex.test(templateBody)) {
        issues.push(`${rel}: renders .data.${field} in template markup without binding .edit.${field}.`);
      }
    }
  }

  return {
    valid: issues.length === 0,
    checkedRoutes,
    collectionRoutes,
    issues,
  };
}

const IGNORED_SEED_GROUND_OPTIONS = new Set(['', 'default', 'none', 'surface', 'light', 'dark']);
const GROUND_FIELD_SLUGS = new Set(['ground', 'section_ground']);

function extractSelectOptionValues(field) {
  const rawList = Array.isArray(field?.validation?.options)
    ? field.validation.options
    : Array.isArray(field?.options)
      ? field.options
      : [];
  const values = [];
  for (const item of rawList) {
    if (typeof item === 'string') values.push(item.trim());
    else if (item && typeof item === 'object' && typeof item.value === 'string') values.push(item.value.trim());
  }
  return values;
}

function collectSeedGroundReferences(seed) {
  const references = [];
  if (!seed || typeof seed !== 'object') return references;

  const inspectFields = (fields, owner) => {
    if (!Array.isArray(fields)) return;
    for (const field of fields) {
      if (!field || typeof field !== 'object') continue;
      const slug = typeof field.slug === 'string' ? field.slug.trim() : '';
      const lowerSlug = slug.toLowerCase();
      const type = typeof field.type === 'string' ? field.type : '';

      if ((type === 'select' || type === 'multiSelect') && GROUND_FIELD_SLUGS.has(lowerSlug)) {
        for (const opt of extractSelectOptionValues(field)) {
          if (IGNORED_SEED_GROUND_OPTIONS.has(opt.toLowerCase())) continue;
          references.push({ name: opt, source: `${owner}.${slug}` });
        }
      }

      if (type === 'repeater' && Array.isArray(field.validation?.subFields)) {
        inspectFields(field.validation.subFields, `${owner}.${slug || 'repeater'}`);
      }

      if (type === 'blocks' && Array.isArray(field.blockTypes)) {
        inspectBlockTypes(field.blockTypes, `${owner}.${slug || 'blocks'}`);
      }
    }
  };

  const inspectBlockTypes = (blockTypes, prefix) => {
    if (!Array.isArray(blockTypes)) return;
    for (const blockType of blockTypes) {
      if (!blockType || typeof blockType !== 'object') continue;
      const blockSlug = typeof blockType.slug === 'string' && blockType.slug.trim() ? blockType.slug.trim() : 'block';
      if (Array.isArray(blockType.versions)) {
        for (const ver of blockType.versions) {
          const verLabel = ver && ver.version !== undefined ? `v${ver.version}` : 'v1';
          inspectFields(ver?.fields, `${prefix}.${blockSlug} (${verLabel})`);
        }
      }
      if (Array.isArray(blockType.fields)) {
        inspectFields(blockType.fields, `${prefix}.${blockSlug}`);
      }
    }
  };

  inspectBlockTypes(seed.blockTypes, 'blockTypes');

  if (Array.isArray(seed.collections)) {
    for (const collection of seed.collections) {
      if (!collection || typeof collection !== 'object') continue;
      const colSlug = typeof collection.slug === 'string' && collection.slug.trim() ? collection.slug.trim() : 'collection';
      inspectFields(collection.fields, `collections.${colSlug}`);
    }
  }

  return references;
}

/**
 * Verifies that every non-default ground select option defined in `seed/seed.json`
 * (`blockTypes` or `collections` fields named `ground` / `section_ground`) matches a declared
 * `[data-ground="<name>"]` rule in `src/styles/global.css`.
 */
export function auditSeedGroundParity(css, { rootDir = '.', seedPath, seed, cssPath = 'src/styles/global.css' } = {}) {
  const declaredMap = groundScopes(css);
  const declaredGrounds = Object.keys(declaredMap);

  let parsedSeed = seed;
  let resolvedSeedPath = null;
  let seedLabel = 'seed/seed.json';

  if (parsedSeed === undefined) {
    if (seedPath) {
      resolvedSeedPath = resolve(rootDir, seedPath);
      seedLabel = seedPath;
      if (!existsSync(resolvedSeedPath)) {
        return {
          valid: false,
          applicability: 'applicable',
          seedPath: resolvedSeedPath,
          declaredGrounds,
          referencedGrounds: [],
          missingGrounds: [],
          issues: [`Seed file not found: ${seedLabel}`],
        };
      }
    } else {
      const profileFile = join(resolve(rootDir), 'baseline.config.json');
      if (existsSync(profileFile)) {
        const { foundation } = JSON.parse(readFileSync(profileFile, 'utf8'));
        if (foundation === 'static') {
          return {
            valid: true,
            applicability: 'not-applicable',
            seedPath: null,
            declaredGrounds,
            referencedGrounds: [],
            missingGrounds: [],
            issues: [],
          };
        }
      }
      const defaultPath = join(resolve(rootDir), 'seed/seed.json');
      if (!existsSync(defaultPath)) {
        return {
          valid: true,
          applicability: 'not-applicable',
          seedPath: null,
          declaredGrounds,
          referencedGrounds: [],
          missingGrounds: [],
          issues: [],
        };
      }
      resolvedSeedPath = defaultPath;
    }

    try {
      parsedSeed = JSON.parse(readFileSync(resolvedSeedPath, 'utf8'));
    } catch (error) {
      return {
        valid: false,
        applicability: 'applicable',
        seedPath: resolvedSeedPath,
        declaredGrounds,
        referencedGrounds: [],
        missingGrounds: [],
        issues: [`Could not parse ${seedLabel} as JSON: ${error.message}`],
      };
    }
  }

  const referencedGrounds = collectSeedGroundReferences(parsedSeed);
  const missingGrounds = [];
  const incompleteGrounds = [];
  const issues = [];

  for (const ref of referencedGrounds) {
    if (!Object.hasOwn(declaredMap, ref.name)) {
      missingGrounds.push(ref);
      issues.push(
        `Seed-to-CSS ground mismatch (${ref.source}): option "${ref.name}" has no declared [data-ground="${ref.name}"] block in ${cssPath}. Declare [data-ground="${ref.name}"] { --ground-bg: ...; --ground-text: ...; --ground-scheme: light; } in ${cssPath} so design:tokens verifies its WCAG contrast, or remove "${ref.name}" from ${seedLabel}.`,
      );
      continue;
    }
    const tokens = declaredMap[ref.name] || {};
    const missingTokens = ['--ground-bg', '--ground-text'].filter(token => !String(tokens[token] ?? '').trim());
    if (missingTokens.length > 0) {
      incompleteGrounds.push({ ...ref, missingTokens });
      issues.push(
        `Seed-to-CSS ground incomplete (${ref.source}): [data-ground="${ref.name}"] in ${cssPath} is missing ${missingTokens.join(' and ')}, so design:tokens cannot verify its WCAG contrast. Declare both --ground-bg and --ground-text inside [data-ground="${ref.name}"] in ${cssPath}.`,
      );
    }
  }

  return {
    valid: issues.length === 0,
    applicability: referencedGrounds.length > 0 ? 'applicable' : 'no-ground-enums',
    seedPath: resolvedSeedPath,
    declaredGrounds,
    referencedGrounds,
    missingGrounds,
    incompleteGrounds,
    issues,
  };
}

/**
 * Prunes starter-only sample page exceptions and retired `deleted: true` entries from
 * `audit/design-gate-exceptions.json`, retaining only active `/_styleguide` dev infrastructure exceptions.
 */
export function pruneStarterExceptions(exceptionsPath = 'audit/design-gate-exceptions.json') {
  const resolved = resolve(exceptionsPath);
  if (!existsSync(resolved)) return { path: resolved, before: 0, after: 0 };
  const raw = JSON.parse(readFileSync(resolved, 'utf8'));
  const kept = raw.filter(
    item => !item.deleted && /^src\/(?:pages\/_styleguide\.astro|components\/dev\/|dev\/|assets\/styleguide-)/.test(item.path),
  );
  writeFileSync(resolved, `${JSON.stringify(kept, null, 2)}\n`, 'utf8');
  return { path: resolved, before: raw.length, after: kept.length };
}

/**
 * Applies structured token overrides (`{ theme, root, dark }`) or a named Aesthetic Lane preset
 * directly to a `global.css` string while preserving comments and formatting.
 */
const SURFACE_HOOKS = /^--surface-(?:light|dark)-(?:bg|text|muted|subtle|border|link)$/;
const VALID_COLOR_SCHEMES = new Set(['light', 'dark', 'light dark', 'dark light']);

export function applyTokenOverrides(css, presetOrOverrides) {
  const preset = typeof presetOrOverrides === 'string'
    ? laneOf(presetOrOverrides)
    : presetOrOverrides;
  if (!preset) {
    throw new Error(`Unknown aesthetic lane preset: ${String(presetOrOverrides)}. Available lanes: ${Object.keys(AESTHETIC_LANES).join(', ')}`);
  }
  const { ast, scopes } = tokenScopes(css);
  for (const scope of Object.keys(preset)) {
    if (!['theme','root','dark','light','name','description','record','typeScale','colorScheme'].includes(scope)) throw new Error('Unknown token scope: ' + scope);
  }
  if (preset.colorScheme !== undefined) {
    const scheme = String(preset.colorScheme).trim();
    if (!VALID_COLOR_SCHEMES.has(scheme)) throw new Error(`Invalid colorScheme value: ${scheme}`);
    if (scopes.root[0]) {
      const existing = scopes.root[0].nodes?.find(n => n.type === 'decl' && n.prop === 'color-scheme');
      if (existing) existing.value = scheme;
      else scopes.root[0].prepend(postcss.decl({ prop: 'color-scheme', value: scheme }));
    }
  }
  for (const scope of ['theme','root','dark','light']) {
    for (const [name,value] of Object.entries(preset[scope] || {})) {
      const decl = scopes[scope][0]?.nodes?.find(n=>n.type==='decl' && n.prop===name);
      // The surface blocks read these with a fallback (var(--surface-light-link, var(--color-action))), so a
      // site that has not set one has no declaration to change: it is added to :root instead of refused.
      if (!decl && scope === 'root' && SURFACE_HOOKS.test(name) && scopes.root[0]) {
        if (typeof value !== 'string' || !value.trim() || /[;{}]/.test(value)) throw new Error('Invalid token value for ' + scope + ':' + name);
        scopes.root[0].append({ prop: name, value: value.trim() });
        continue;
      }
      // Opt-in display tokens (--text-display*) and optional --color-subtle can be appended when absent on older stylesheets.
      const appendableOptional =
        (scope === 'theme' && (isDisplayTextToken(name) || name === '--color-subtle'))
        || (scope === 'dark' && name === '--color-subtle');
      if (!decl && appendableOptional && scopes[scope][0]) {
        if (typeof value !== 'string' || !value.trim() || /[;{}]/.test(value)) throw new Error('Invalid token value for ' + scope + ':' + name);
        scopes[scope][0].append({ prop: name, value: value.trim() });
        continue;
      }
      if (!decl) {
        const required = REQUIRED_BY_SCOPE[scope]?.includes(name);
        throw new Error('Unknown token in ' + scope + ': ' + name + '; expected an existing declaration in that scope.' + (required ? ' It is a required contract token: add --add-missing to insert it first.' : ''));
      }
      if (typeof value !== 'string' || !value.trim() || /[;{}]/.test(value)) throw new Error('Invalid token value for ' + scope + ':' + name);
      decl.value = value.trim();
    }
  }

  // Rebalance root color-scheme, stale dark-first --surface-light-link, and @theme --color-subtle when
  // applying a named lane or seeded palette across a dark-first <-> light-first polarity change.
  const isPresetTransition = typeof presetOrOverrides === 'string' || preset.colorScheme !== undefined;
  const nextPageRaw = preset.theme?.['--color-page'];
  const nextPage = isPresetTransition && nextPageRaw ? parseToOklchOrNull(nextPageRaw) : null;
  if (nextPage) {
    const nextIsLight = nextPage.L >= 60;
    if (nextIsLight && preset.colorScheme === undefined && scopes.root[0]) {
      const schemeDecl = scopes.root[0].nodes?.find(n => n.type === 'decl' && n.prop === 'color-scheme');
      if (schemeDecl && schemeDecl.value.trim() === 'dark') schemeDecl.value = 'light';
    }
    if (nextIsLight && preset.root?.['--surface-light-link'] === undefined && scopes.root[0]) {
      const nextAction = preset.theme?.['--color-action'];
      if (nextAction && (contrastRatio(nextAction, 'oklch(100% 0 0)') ?? 0) >= 4.5) {
        const staleLightLink = scopes.root[0].nodes?.find(n => n.type === 'decl' && n.prop === '--surface-light-link');
        staleLightLink?.remove();
      }
    }
    if (preset.theme?.['--color-subtle'] === undefined && scopes.theme[0]) {
      const subtleDecl = scopes.theme[0].nodes?.find(n => n.type === 'decl' && n.prop === '--color-subtle');
      if (subtleDecl) {
        const surfaceDecl = scopes.theme[0].nodes?.find(n => n.type === 'decl' && n.prop === '--color-surface');
        const nextSurfaceRaw = preset.theme?.['--color-surface'] ?? surfaceDecl?.value ?? nextPageRaw;
        const pageLc = Math.abs(apcaContrast(subtleDecl.value, nextPageRaw) ?? 0);
        const surfLc = Math.abs(apcaContrast(subtleDecl.value, nextSurfaceRaw) ?? 0);
        if (pageLc < MIN_SUBTLE_APCA_LC || surfLc < MIN_SUBTLE_APCA_LC) {
          const h = round4(nextPage.H || 250);
          const c = round4(Math.min(0.018, Math.max(0.008, nextPage.C || 0.014)));
          let subtleL = nextIsLight ? 62 : 68;
          let candidate = `oklch(${subtleL}% ${c} ${h})`;
          while (
            (nextIsLight ? subtleL > 44 : subtleL < 86) &&
            (Math.abs(apcaContrast(candidate, nextPageRaw) ?? 0) < 48 ||
              Math.abs(apcaContrast(candidate, nextSurfaceRaw) ?? 0) < 48)
          ) {
            subtleL += nextIsLight ? -1 : 1;
            candidate = `oklch(${subtleL}% ${c} ${h})`;
          }
          subtleDecl.value = candidate;
        }
      }
    }
  }
  const result = ast.toString();
  tokenScopes(result);
  return result;
}

/**
 * Design Tokens Community Group format (2025.10) export of the source tokens. CSS stays the
 * authority: the export is generated, never edited. Fluid clamp() tokens carry their minimum as
 * $value and their full range under $extensions["dev.baseline.fluid"]; a token that is exactly
 * var(--other) becomes an alias; values the format cannot express (relative-colour shadows,
 * color-mix(), linear() easing) are listed under $extensions["dev.baseline.css-only"].
 */
const DTCG_GROUPS = [
  ['--color-', 'color'], ['--font-', 'font'], ['--text-', 'text'], ['--spacing-', 'spacing'], ['--radius-', 'radius'],
  ['--shadow-', 'shadow'], ['--ease-', 'ease'], ['--duration-', 'duration'], ['--z-', 'z'], ['--breakpoint-', 'breakpoint'],
  ['--measure-', 'measure'], ['--layout-', 'layout'],
];

function dtcgPath(name) {
  const group = DTCG_GROUPS.find(([prefix]) => name.startsWith(prefix));
  return group ? [group[1], name.slice(group[0].length)] : ['other', name.slice(2)];
}

function dtcgDimension(text) {
  const match = String(text).trim().match(/^(-?\d*\.?\d+)(px|rem)$/);
  return match ? { value: Number(match[1]), unit: match[2] } : null;
}

function dtcgToken(name, value, aliases) {
  const text = String(value).trim();
  const alias = text.match(/^var\(\s*(--[\w-]+)\s*\)$/);
  if (alias && aliases.has(alias[1])) return { $value: `{${dtcgPath(alias[1]).join('.')}}` };
  // An optional site hook with a fallback, var(--undefined-hook, value), exports its fallback.
  const hook = text.match(/^var\(\s*(--[\w-]+)\s*,\s*([\s\S]+)\)$/);
  if (hook && !aliases.has(hook[1])) return dtcgToken(name, hook[2], aliases);
  if (name.startsWith('--color-') || name === '--surface-glass') {
    try {
      const { L, C, H } = parseToOklch(text);
      return { $type: 'color', $value: { colorSpace: 'oklch', components: [round4(L / 100), C, H] } };
    } catch { return null; }
  }
  if (name.startsWith('--font-')) return { $type: 'fontFamily', $value: text.split(',').map(part => part.trim().replace(/^["']|["']$/g, '')) };
  if (name.startsWith('--ease-')) {
    const bezier = text.match(/^cubic-bezier\(([^)]+)\)$/);
    return bezier ? { $type: 'cubicBezier', $value: bezier[1].split(',').map(Number) } : null;
  }
  if (name.startsWith('--duration-')) {
    const match = text.match(/^(\d*\.?\d+)(ms|s)$/);
    return match ? { $type: 'duration', $value: { value: Number(match[1]), unit: match[2] } } : null;
  }
  if (name.startsWith('--z-')) return /^-?\d+$/.test(text) ? { $type: 'number', $value: Number(text) } : null;
  const dimension = dtcgDimension(text);
  if (dimension) return { $type: 'dimension', $value: dimension };
  if (/^clamp\(/i.test(text)) {
    try {
      const { minRem, maxRem, transitionRem } = parseFluidClamp(text, { allowCqi: isDisplayTextToken(name) });
      return {
        $type: 'dimension',
        $value: { value: minRem, unit: 'rem' },
        $extensions: { 'dev.baseline.fluid': { min: { value: minRem, unit: 'rem' }, max: { value: maxRem, unit: 'rem' }, viewportRem: transitionRem && { from: round4(transitionRem.min), to: round4(transitionRem.max) }, css: text } },
      };
    } catch { return null; }
  }
  return null;
}

export function exportDtcg(css) {
  const tokens = parseDesignTokens(css);
  const aliases = new Set([...Object.keys(tokens.theme), ...Object.keys(tokens.root)].filter(name => !name.includes('*')));
  const out = { $description: 'Generated from src/styles/global.css by design:tokens --format dtcg (DTCG 2025.10). CSS is the authority; regenerate instead of editing.' };
  const cssOnly = {};
  const put = (target, [group, key], token) => { (target[group] ??= {})[key] = token; };
  for (const [scope, entries] of [['theme', tokens.theme], ['root', tokens.root]]) {
    for (const [name, value] of Object.entries(entries)) {
      if (name.includes('*')) continue;
      const token = dtcgToken(name, value, aliases);
      if (token) put(out, dtcgPath(name), { ...token, $extensions: { ...token.$extensions, 'dev.baseline.css': { property: name, scope: scope === 'theme' ? '@theme' : ':root' } } });
      else cssOnly[name] = value;
    }
  }
  const dark = {};
  for (const [name, value] of Object.entries(tokens.dark)) {
    const token = dtcgToken(name, value, aliases);
    if (token) put(dark, dtcgPath(name), token); else cssOnly[`[data-surface="dark"] ${name}`] = value;
  }
  if (Object.keys(dark).length) out['surface-dark'] = { $description: 'Overrides inside [data-surface="dark"]', ...dark };
  out.$extensions = { 'dev.baseline.css-only': cssOnly };
  return out;
}

const CLI_USAGE = [
  'npm run design:tokens -- [options]',
  '  --css <file>                 Stylesheet to audit (default src/styles/global.css)',
  '  --seed <file>                EmDash seed file for [data-ground] parity checks (default seed/seed.json when present)',
  '  --lang <code>                Primary site language for long-word zoom advisories (auto-detected from site config)',
  '  --json                       Machine-readable report',
  '  --format dtcg [--out <file>] Export the source tokens as DTCG 2025.10 JSON (stdout, or the file)',
  '  --list-lanes                 List the aesthetic lane presets',
  '  --lane <id>                  Apply a lane preset',
  '  --dark-first                 Seed a native dark-first palette and set color-scheme: dark on :root',
  '  --type-scale <ratio|name>    Generate the fluid type scale',
  '  --space-scale <ratio>        Generate the fluid space scale',
  '  --seed-accent <color>        Generate a palette from a #hex or oklch() accent',
  '  --seed-canvas <color>        Canvas colour for --seed-accent (dark canvas L < 60 auto-enables dark-first)',
  '  --set <token>=<value>        Set one token; prefix --root: or --dark: for those scopes (repeatable)',
  '  --add-missing                Insert missing contract tokens with starter values',
  '  --write                      Save a validated candidate (changes are a preview without it)',
  '  --init-client                Apply the lane and the strict theme, save, write the record and calibration, prune starter exceptions',
  '  --strict-theme               Clear Tailwind\'s default colour, text, radius and shadow namespaces in @theme',
  '  --write-record [file]        Write the Art Direction Record (default AGENTS.md)',
  '  --write-calibration [file]   Write the token calibration (default audit/component-calibration.md)',
].join('\n');
const CLI_BOOLEAN_FLAGS = { '--json': 'json', '--list-lanes': 'listLanes', '--dark-first': 'darkFirst', '--add-missing': 'addMissing', '--write': 'write', '--init-client': 'initClient', '--strict-theme': 'strictTheme', '--help': 'help' };
const CLI_VALUE_FLAGS = { '--format': 'format', '--out': 'out', '--css': 'css', '--seed': 'seed', '--lang': 'lang', '--lane': 'lane', '--type-scale': 'typeScale', '--space-scale': 'spaceScale', '--seed-accent': 'seedAccent', '--seed-canvas': 'seedCanvas' };
// The file is optional: `true` selects the default target.
const CLI_OPTIONAL_VALUE_FLAGS = { '--write-record': 'writeRecord', '--write-calibration': 'writeCalibration' };

/**
 * Strict command-line grammar. An unknown or misspelled flag is an error: a
 * mistyped `--write` must not silently turn a save into a preview, and a flag
 * without its value must not fall back to a default.
 */
export function parseTokenCliArguments(args) {
  const options = { set: [] };
  const once = (flag, key) => { if (Object.hasOwn(options, key)) throw new Error(`Duplicate argument: ${flag}`); };
  for (let i = 0; i < args.length; i++) {
    const flag = args[i], next = args[i + 1];
    if (flag === '--set') {
      // A --set value starts with `--` itself (`--color-page=...`), so it is never read as a flag.
      if (!next) throw new Error('Missing --set argument; expected <token>=<value>.');
      if (!next.includes('=')) throw new Error(`Invalid --set argument '${next}'. Expected <token>=<value>.`);
      options.set.push(next); i++;
    } else if (Object.hasOwn(CLI_BOOLEAN_FLAGS, flag)) {
      once(flag, CLI_BOOLEAN_FLAGS[flag]); options[CLI_BOOLEAN_FLAGS[flag]] = true;
    } else if (Object.hasOwn(CLI_VALUE_FLAGS, flag)) {
      once(flag, CLI_VALUE_FLAGS[flag]);
      if (!next || next.startsWith('--')) throw new Error(`Missing value for ${flag}.`);
      options[CLI_VALUE_FLAGS[flag]] = next; i++;
    } else if (Object.hasOwn(CLI_OPTIONAL_VALUE_FLAGS, flag)) {
      once(flag, CLI_OPTIONAL_VALUE_FLAGS[flag]);
      if (next && !next.startsWith('--')) { options[CLI_OPTIONAL_VALUE_FLAGS[flag]] = next; i++; }
      else options[CLI_OPTIONAL_VALUE_FLAGS[flag]] = true;
    } else throw new Error(`Unknown argument: ${flag}. Use --help to list the options.`);
  }
  return options;
}

function setOverridesOf(pairs) {
  if (!pairs.length) return null;
  const overrides = { theme: {}, root: {}, dark: {} };
  for (const pair of pairs) {
    const eq = pair.indexOf('=');
    const rawKey = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (rawKey.startsWith('--dark:')) overrides.dark[rawKey.slice('--dark:'.length)] = value;
    else if (rawKey.startsWith('--root:')) overrides.root[rawKey.slice('--root:'.length)] = value;
    else overrides.theme[rawKey] = value;
  }
  return overrides;
}

function mergeOverrides(target, source) {
  if (!source) return target;
  const merged = {
    theme: { ...target.theme, ...source.theme },
    root: { ...target.root, ...source.root },
    dark: { ...target.dark, ...source.dark },
  };
  if (source.colorScheme !== undefined) merged.colorScheme = source.colorScheme;
  else if (target.colorScheme !== undefined) merged.colorScheme = target.colorScheme;
  return merged;
}

export function formatTokenDiagnostics(report, cssPath, css) {
  const lines = css.split(/\r?\n/);
  const failed = report.contrast.filter(pair => pair.status !== 'pass');
  const failedSubtle = (report.subtleContrast ?? []).filter(pair => pair.status !== 'pass');
  return [
    'Token audit: FAIL — Expected vs Received',
    ...failed.flatMap(pair => {
      const locations = lines.flatMap((line, index) => [pair.foreground, pair.background].some(token => line.trimStart().startsWith(token + ':')) ? [`${cssPath}:${index + 1}`] : []);
      return [
        `  Pair: ${pair.id} (${pair.foreground} on ${pair.background})`,
        `  Expected: >= ${pair.minimum}:1 WCAG AA ${pair.minimum === 4.5 ? 'text' : 'non-text'} contrast`,
        `  Received: ${pair.ratio === null ? 'unverified (unsupported/missing color)' : pair.ratio + ':1'} (${pair.foregroundValue} on ${pair.backgroundValue})`,
        `  Token declarations: ${locations.join(', ') || cssPath}`,
      ];
    }),
    ...failedSubtle.flatMap(pair => {
      const locations = lines.flatMap((line, index) => [pair.foreground, pair.background].some(token => line.trimStart().startsWith(token + ':')) ? [`${cssPath}:${index + 1}`] : []);
      return [
        `  Pair: ${pair.id} (${pair.foreground} on ${pair.background})`,
        `  Expected: |Lc| >= ${pair.minimumApcaLc} APCA perceptual contrast (quiet structural tokens)`,
        `  Received: ${pair.apcaLc === null ? 'unverified (unsupported/missing color)' : 'Lc ' + pair.apcaLc} (${pair.foregroundValue} on ${pair.backgroundValue})`,
        `  Token declarations: ${locations.join(', ') || cssPath}`,
      ];
    }),
    ...report.errors.map(error => `  - ${error}`),
    ...(report.contract && !report.contract.complete ? [
      `Contract gap: ${report.contract.missing.length} required token(s) missing${report.contract.missingScopes.length ? ` (no ${report.contract.missingScopes.map(scope => SCOPE_SELECTORS[scope] ?? '@theme').join(', ')} block)` : ''}. This is expected on a site created before the current token contract.`,
      `  Preview them with Baseline starter values: npm run design:tokens -- --css "${cssPath}" --add-missing`,
      '  Starter values are suggestions, not calibration: adding them can change rendering, so review them as a visual change.',
    ] : []),
    `Remediation: edit the affected scoped tokens in ${cssPath}, then run npm run design:tokens -- --css "${cssPath}".`,
  ].join('\n');
}

function main() {
  const options = parseTokenCliArguments(process.argv.slice(2));
  if (options.help) { console.log(CLI_USAGE); return; }
  const cssLabel = options.css ?? 'src/styles/global.css';
  const cssPath = resolve(cssLabel);
  const initClient = Boolean(options.initClient);
  const json = Boolean(options.json);

  if (options.format !== undefined) {
    if (options.format !== 'dtcg') throw new Error(`Unknown --format ${options.format}. Supported: dtcg.`);
    const exported = JSON.stringify(exportDtcg(readFileSync(cssPath, 'utf8')), null, 2) + '\n';
    if (options.out) { writeFileSync(resolve(options.out), exported, 'utf8'); console.error('Wrote DTCG tokens to ' + resolve(options.out)); }
    else process.stdout.write(exported);
    return;
  }
  if (options.out !== undefined) throw new Error('--out requires --format dtcg.');

  if (options.listLanes) {
    for (const [id, lane] of Object.entries(AESTHETIC_LANES)) {
      console.log(`- ${id} (${lane.name}): ${lane.description}`);
    }
    // The organisation lanes in site-art-direction/references/aesthetic-lanes.md have no preset of their own.
    console.log('Lanes without a preset (Atelier & Craft, Civic & Community, Club & Fixture): seed from neutral, then set the ground, ink and action colour from the client\'s photographs (npm run design:world -- palette <folder>).');
    return;
  }

  let combinedOverrides = { theme: {}, root: {}, dark: {} };
  let hasMutationRequest = false;
  let selectedLaneId = 'neutral';

  if (options.lane) {
    if (!Object.hasOwn(AESTHETIC_LANES, options.lane)) {
      throw new Error(`Unknown aesthetic lane preset: ${options.lane}. Available lanes: ${Object.keys(AESTHETIC_LANES).join(', ')}`);
    }
    selectedLaneId = options.lane;
    combinedOverrides = mergeOverrides(combinedOverrides, AESTHETIC_LANES[options.lane]);
    // Every lane used to keep the starter's type scale, so sites that differed in fonts and colours still
    // shared one ratio between heading levels. A lane names its ratio; --type-scale still overrides it.
    if (AESTHETIC_LANES[options.lane].typeScale && !options.typeScale) options.typeScale = AESTHETIC_LANES[options.lane].typeScale;
    hasMutationRequest = true;
  }

  // Generated scales also emit optional vocabulary (steps 3-5, the space scale); a stylesheet
  // that does not declare those tokens yet keeps its own set rather than failing.
  const scaleOptional = new Set();
  if (options.typeScale) {
    const scale = generateTypeScale({ ratio: options.typeScale });
    Object.keys(scale).filter(name => OPTIONAL_THEME_TOKENS.includes(name)).forEach(name => scaleOptional.add(name));
    combinedOverrides = mergeOverrides(combinedOverrides, { theme: scale });
    hasMutationRequest = true;
  }

  if (options.spaceScale) {
    const scale = generateSpaceScale({ ratio: options.spaceScale });
    Object.keys(scale).filter(name => OPTIONAL_THEME_TOKENS.includes(name)).forEach(name => scaleOptional.add(name));
    combinedOverrides = mergeOverrides(combinedOverrides, { theme: scale });
    hasMutationRequest = true;
  }

  if (options.seedCanvas && !options.seedAccent) throw new Error('--seed-canvas requires --seed-accent.');
  if (options.seedAccent) {
    combinedOverrides = mergeOverrides(combinedOverrides, generateSeededPalette({
      accent: options.seedAccent,
      canvas: options.seedCanvas,
      darkFirst: Boolean(options.darkFirst),
    }));
    hasMutationRequest = true;
  } else if (options.darkFirst) {
    const darkSeed = DARK_FIRST_LANE_SEEDS[selectedLaneId] ?? DARK_FIRST_LANE_SEEDS.neutral;
    combinedOverrides = mergeOverrides(combinedOverrides, generateSeededPalette({
      accent: darkSeed.accent,
      canvas: darkSeed.canvas,
      darkFirst: true,
    }));
    hasMutationRequest = true;
  }

  const setOverrides = setOverridesOf(options.set);
  if (setOverrides) {
    combinedOverrides = mergeOverrides(combinedOverrides, setOverrides);
    hasMutationRequest = true;
  }

  const addMissing = Boolean(options.addMissing);
  if (addMissing) hasMutationRequest = true;

  if (initClient && !hasMutationRequest) {
    combinedOverrides = mergeOverrides(combinedOverrides, AESTHETIC_LANES[selectedLaneId]);
    hasMutationRequest = true;
  }

  // A new client site starts without Tailwind's default palette, type, radius and shadow sets.
  const strictTheme = Boolean(options.strictTheme) || initClient;
  if (strictTheme) hasMutationRequest = true;

  const source = readFileSync(cssPath, 'utf8');
  const sourceGap = contractGap(source);
  // Missing tokens are inserted first so --set and presets can then adjust them.
  const withContract = addMissing ? addMissingContractTokens(source) : source;
  if (scaleOptional.size && combinedOverrides.theme) {
    const declared = parseDesignTokens(withContract).theme;
    for (const name of scaleOptional) if (!Object.hasOwn(declared, name)) delete combinedOverrides.theme[name];
  }
  const overridden = hasMutationRequest ? applyTokenOverrides(withContract,combinedOverrides) : source;
  const css = strictTheme ? applyStrictTheme(overridden) : overridden;
  const added = addMissing ? sourceGap.missing : undefined;
  const siteLang = options.lang ?? detectSiteLanguage(process.cwd());
  const report = auditDesignTokens(css, { cssPath: cssLabel, lang: siteLang });
  const fontAudit = auditFontLoading(css, process.cwd(), cssPath);
  const fontDiagnostics = [
    ...fontAudit.missingFamilies.map(family => ({ id: `font:${family}`, status: 'unverified', actionability: 'verification_required', message: `Inspect font source/availability: ${family}` })),
    ...fontAudit.preflight.errors.map((issue,index) => ({ id: `font-source-error:${index+1}`, status: 'fail', actionability: 'review_required', ...issue })),
    ...fontAudit.preflight.advisories.map((issue,index) => ({ id: `font-source:${index+1}`, status: 'unverified', actionability: 'verification_required', ...issue })),
  ];
  const proxyAudit = auditEditProxies();
  const seedGroundAudit = auditSeedGroundParity(css, { rootDir: process.cwd(), seedPath: options.seed, cssPath: cssLabel });
  const seedGroundDiagnostics = seedGroundAudit.issues.map((message, index) => ({
    id: `seed-ground:${index + 1}`,
    status: 'fail',
    actionability: 'review_required',
    message,
  }));
  const saving = Boolean(options.write) || initClient;
  if (!(report.valid && fontAudit.valid && proxyAudit.valid && seedGroundAudit.valid)) {
    // A candidate on an already-failing stylesheet is still previewed, compared with the
    // source, so older sites can plan a migration. Saving still requires a valid candidate.
    let preview;
    if (hasMutationRequest) {
      const sourceErrors = css === source ? report.errors : auditDesignTokens(source, { cssPath: cssLabel }).errors;
      preview = {
        mode: saving ? 'refused' : css === source ? 'no-op' : 'preview',
        changes: combinedOverrides,
        added,
        comparison: {
          sourceErrors: sourceErrors.length,
          candidateErrors: report.errors.length,
          resolved: sourceErrors.filter(error => !report.errors.includes(error)),
          introduced: report.errors.filter(error => !sourceErrors.includes(error)),
        },
      };
    }
    if(json)console.log(JSON.stringify({...report,...preview,diagnostics:[...report.diagnostics,...fontDiagnostics,...seedGroundDiagnostics],valid:false,fontLoading:fontAudit,editProxies:proxyAudit,seedGroundParity:seedGroundAudit,sha256:stylesheetDigest(css)},null,2));
    else {
      if (!report.valid) console.error(formatTokenDiagnostics(report,cssPath,css));
      const other=[...fontAudit.warnings,...proxyAudit.issues,...seedGroundAudit.issues];if(other.length)console.error(other.join('\n'));
      if (preview) {
        const { comparison } = preview;
        console.error(`${saving ? 'Not saved' : 'Preview (not saved)'}: the candidate still fails. Source errors ${comparison.sourceErrors} -> candidate ${comparison.candidateErrors}; ${comparison.resolved.length} resolved, ${comparison.introduced.length} introduced.`);
        if (added?.length) console.error(`Would add ${added.length} token(s): ${added.map(item => item.scope + ':' + item.token).join(', ')}`);
        for (const error of comparison.introduced) console.error(`  introduced: ${error}`);
      }
    }
    process.exitCode=1; return;
  }
  const writeRecord = options.writeRecord, writeCalibration = options.writeCalibration;
  const announce = message => (json ? console.error : console.log)(message);
  if(hasMutationRequest && !saving && (writeRecord || writeCalibration)) throw new Error('Preview is read-only. Add --write to save the validated candidate before writing record/calibration evidence.');
  // All candidate gates above precede the first mutation, including companion files.
  if(hasMutationRequest && saving) {
    if(css===source)announce('No-op: requested token values already match ' + cssPath);
    else { writeFileSync(cssPath,css,'utf8'); announce('Updated ' + cssPath + ' (SHA-256 ' + stylesheetDigest(css) + ').'); }
  }
  if(writeRecord || initClient) {
    const target=typeof writeRecord === 'string'?writeRecord:'AGENTS.md';
    // A record that already holds the site's World is the direction itself: --init-client keeps it (a trial's
    // whole direction was replaced by the lane's generic record with one line of output). --write-record still
    // replaces it when asked for explicitly.
    const existing = existsSync(target) ? readFileSync(target, 'utf8') : '';
    const recordAt = existing.search(/^## Art Direction Record\s*$/m);
    const recordText = recordAt < 0 ? '' : existing.slice(recordAt).split(/\n(?=## )/)[0];
    if (!writeRecord && /^\s*- \*\*World:\*\*/m.test(recordText)) announce('Kept the site\'s ## Art Direction Record in ' + target + ' (it records a World); --write-record replaces it.');
    else {
      const darkCanvasNote = options.darkFirst
        ? `Dark-first ground (${options.seedCanvas || 'oklch(14% 0.01 250)'}; replace with this site's calibrated dark ground)`
        : null;
      const customRec = darkCanvasNote ? { canvas: darkCanvasNote, _laneDefaults: true } : {};
      announce('Wrote ## Art Direction Record to ' + upsertArtDirectionRecord(target, selectedLaneId, customRec) + ' with the lane\'s defaults, marked as such: replace them with this site\'s direction (site-art-direction/references/world-building.md); check:art-direction --require-record fails until the marker is gone.');
    }
  }
  if(initClient) {
    const pruned=pruneStarterExceptions('audit/design-gate-exceptions.json');
    announce('Pruned starter sample exceptions (' + pruned.before + ' -> ' + pruned.after + ').');
  }
  if(writeCalibration || initClient) {
    const target=typeof writeCalibration === 'string'?writeCalibration:'audit/component-calibration.md';
    announce('Wrote saved-source calibration to ' + upsertCalibrationRecord(target,css,cssPath));
    if(!json)return;
  }
  if(hasMutationRequest && !saving && !json)console.log(JSON.stringify({mode:css===source?'no-op':'preview',changes:combinedOverrides,added,spacing:report.spacing},null,2));

  const allValid = report.valid && fontAudit.valid && proxyAudit.valid && seedGroundAudit.valid;

  if (json) {
    console.log(JSON.stringify({
      ...report,
      diagnostics: [
        ...report.diagnostics,
        ...fontDiagnostics,
        ...proxyAudit.issues.map((message,index) => ({ id: `edit-proxy:${index+1}`, status: 'fail', actionability: 'review_required', message })),
        ...seedGroundDiagnostics,
      ],
      mode:hasMutationRequest ? (css===source ? "no-op" : saving ? "saved" : "preview") : "audit",
      changes:hasMutationRequest ? combinedOverrides : undefined,
      added,
      valid: allValid,
      fontLoading: fontAudit,
      editProxies: proxyAudit,
      seedGroundParity: seedGroundAudit,
      sha256: stylesheetDigest(css),
    }, null, 2));
  } else {
    console.log(`Design System Audit (${cssPath}): ${allValid ? 'PASS' : 'FAIL'}`);
    console.log(`- LF SHA-256: ${stylesheetDigest(css)}`);
    console.log(`- @theme tokens: ${Object.keys(report.tokens.theme).length}`);
    console.log(`- :root tokens: ${Object.keys(report.tokens.root).length}`);
    console.log(`- [data-surface="dark"] tokens: ${Object.keys(report.tokens.dark).length}`);
    if (report.palettes?.length) {
      console.log(`- Curated brand palettes: ${report.palettes.map(p => `${p.name} (${p.valid ? 'PASS' : 'FAIL'})`).join(', ')}`);
    }
    console.log(`- Font loading: ${fontAudit.valid ? 'PASS' : 'FAIL'} (${fontAudit.checkedFamilies.length ? fontAudit.checkedFamilies.join(', ') : 'system fonts'})`);
    console.log(`- Font source preflight: ${fontAudit.preflight.status.toUpperCase()} (${fontAudit.preflight.errors.length} errors, ${fontAudit.preflight.advisories.length} advisories; static observations, not rendered-font proof)`);
    console.log(proxyAudit.applicability === 'not-applicable'
      ? '- EmDash edit proxies: NOT APPLICABLE (static foundation)'
      : `- EmDash edit proxies: ${proxyAudit.valid ? 'PASS' : 'FAIL'} (${proxyAudit.checkedRoutes.length} single-entry routes, ${proxyAudit.collectionRoutes.length} collection routes)`);
    if (seedGroundAudit.applicability === 'applicable') {
      console.log(`- Seed-to-CSS [data-ground] parity: ${seedGroundAudit.valid ? 'PASS' : 'FAIL'} (${seedGroundAudit.referencedGrounds.length} referenced, ${seedGroundAudit.declaredGrounds.length} declared)`);
    } else if (seedGroundAudit.applicability === 'no-ground-enums') {
      console.log('- Seed-to-CSS [data-ground] parity: PASS (no block/collection ground enums in seed)');
    }
    console.log(`- Fluid mathematics: ${report.fluid.tokens.length} bounded affine tokens (vi default; reference root 16px, horizontal writing)`);
    if (report.warnings.length) {
      console.log(`- Resize-text warnings: ${report.warnings.length} (this stylesheet predates the 2.5x rule; it fails once the current type scale is adopted)`);
      for (const warning of report.warnings) console.log(`  [WARN] ${warning}`);
    }
    const advisoryCount = report.fluid.tokens.filter(token => token.advisories.length).length;
    if (advisoryCount) console.log(`- Fluid advisories: ${advisoryCount} tokens; inspect --json fluid.tokens (advisory only, rendered acceptance required)`);
    if (report.advisories?.length) {
      console.log(`- Advisories: ${report.advisories.length} (advisory only)`);
      for (const advisory of report.advisories) console.log(`  [ADVISORY] ${advisory}`);
    }
    console.log('- Spacing contexts (bounded reference values; starter consumers, not a downstream site inventory):');
    for(const c of report.spacing)console.log('  ['+c.status.toUpperCase()+'] '+c.name+' -> '+c.consumer+' ('+(c.samples?.find(x=>x.viewportSizePx===1280 && x.rootFontPx===16)?.px ?? c.error)+'px at 1280/16)');
    console.log('- WCAG Relative Luminance Contrast Pairs:');
    for (const item of report.contrast) {
      const apca = item.apcaLc !== null && item.apcaLc !== undefined ? `, APCA Lc ${item.apcaLc}` : '';
      console.log(`  [${item.status.toUpperCase()}] ${item.id}: ${item.ratio}:1 (min ${item.minimum}:1${apca})`);
    }
    if (report.subtleContrast?.length) {
      console.log('- APCA Quiet Structural Contrast (--color-subtle):');
      for (const item of report.subtleContrast) {
        console.log(`  [${item.status.toUpperCase()}] ${item.id}: Lc ${item.apcaLc} (min |Lc| >= ${item.minimumApcaLc})`);
      }
    }
    if (report.elevation?.length) {
      console.log('- Dark Elevation Monotonicity:');
      for (const step of report.elevation) {
        console.log(`  [${step.status.toUpperCase()}] ${step.id}: ${step.lower} (${step.lowerLuminance}) <= ${step.upper} (${step.upperLuminance})`);
      }
    }
    if (report.nonTextBorders?.length) {
      console.log('- Non-Text Borders (WCAG 1.4.11 advisory for hairline --color-border):');
      for (const b of report.nonTextBorders) {
        const apca = b.apcaLc !== null && b.apcaLc !== undefined ? `, APCA Lc ${b.apcaLc}` : '';
        console.log(`  [${b.status.toUpperCase()}] ${b.id}: ${b.ratio}:1 (control target 3:1${apca})`);
      }
    }
    const allErrors = [...report.errors, ...fontAudit.warnings, ...proxyAudit.issues];
    if (allErrors.length) {
      if (!report.valid) console.error(formatTokenDiagnostics(report, cssPath, css));
      const otherErrors = [...fontAudit.warnings, ...proxyAudit.issues];
      if (otherErrors.length) console.error('\nErrors:\n' + otherErrors.map(e => `- ${e}`).join('\n'));
    } else {
      // Every site used to be sent to the software landing-page recipe here, and organisations built its
      // logo strip, benefit cards and closing dark band, which audit:composition reports as the template look.
      console.log('👉 Next Step (Stage 4.5 -> 5): Calibrate on /_styleguide, then read .agents/skills/astro-site-design/references/astro-primitives.md and, before assembling routes, the pacing source for this site: .agents/skills/site-art-direction/references/distinctive-direction.md for an organisation, a place or a maker; .agents/skills/astro-site-design/references/landing-page-archetypes.md only for software, product or campaign pages.');
    }
  }

  if (!allValid) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

