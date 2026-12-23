import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  AESTHETIC_LANES, TYPE_SCALE_RATIOS, applyTokenOverrides, auditDesignTokens,
  buildFluidClamp, diagnoseFluidToken, evaluateFluidClamp, generateSpaceScale,
  generateTypeScale, isDisplayTextToken, parseFluidClamp, validateClampToken,
} from '../scripts/design-system.mjs';

const close = (actual, expected, tolerance = 0.002) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected} (tolerance ${tolerance})`);
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('generator preserves previously emitted scales and authored lane values', () => {
  // Captured independently from the Phase 5 source, before mathematical hardening.
  // The resize-text rule (max <= 2.5 x min) deliberately raised some bridge minimums and the scales
  // gained steps 3-5, the medium section step and the primitive space scale; every earlier
  // non-bridge value is unchanged.
  const pick = (scale, keys) => Object.fromEntries(keys.map(key => [key, scale[key]]));
  assert.equal(digest({
    type: Object.keys(TYPE_SCALE_RATIOS).map(ratio => pick(generateTypeScale({ ratio }), ['--text-step--1', '--text-step-0', '--text-step-1', '--text-step-2'])),
    space: [1.25, 1.5, 2.2].map(ratio => pick(generateSpaceScale({ ratio }), ['--spacing-content', '--spacing-container', '--spacing-grid', '--spacing-xl-to-sm', '--spacing-2xl-to-md', '--spacing-section'])),
  }), '02039ea9fa08e4e27414df4260aeb81418fa9569dac215da9f6c690a20e07501');
  // Bridges that already met the rule keep their earlier values.
  assert.equal(generateTypeScale({ ratio: 'major-third' })['--text-step-3-to-1'], buildFluidClamp(1.1625, 1.375 * 1.25 ** 3));
  // Changed deliberately when each non-neutral lane gained its own typeScale ratio; the token values are unchanged.
  assert.equal(digest(AESTHETIC_LANES), '4de4bdc6eaed4e8d6e5d040913c4a892b194c663a30a318ddbe93cdc2749fe26');
});

test('independent five-point interpolation, clamping and changed root font sizes', () => {
  const clamp = buildFluidClamp(1, 2);
  for (const rootFontPx of [16, 20, 32]) {
    // Expected sizes come from the requested endpoints, not the parsed affine coefficients.
    for (const [viewportRem, sizeRem] of [[10, 1], [20, 1], [50, 1.5], [80, 2], [100, 2]]) {
      close(evaluateFluidClamp(clamp, { viewportSizePx: viewportRem * rootFontPx, rootFontPx }), sizeRem * rootFontPx, 0.004);
    }
  }
});

test('Utopia comparison example matches independent endpoints after four-place rounding', () => {
  // https://utopia.fyi/blog/clamp/: 1rem..2rem across 320..1440px at a 16px root.
  // Keep logical vi in Baseline; the source example uses vw.
  const clamp = buildFluidClamp(1, 2, 20, 90);
  assert.equal(clamp, 'clamp(1rem, calc(0.7143rem + 1.4286vi), 2rem)');
  for (const [viewportSizePx, sizePx] of [[160, 16], [320, 16], [880, 24], [1440, 32], [1800, 32]]) {
    close(evaluateFluidClamp(clamp, { viewportSizePx }), sizePx);
  }
});

test('all generated scales interpolate requested bounds monotonically within rounding error', () => {
  const scales = [
    ...Object.keys(TYPE_SCALE_RATIOS).map(ratio => generateTypeScale({ ratio })),
    ...[1.25, 1.5, 2.2].map(ratio => generateSpaceScale({ ratio })),
  ];
  for (const scale of scales) for (const value of Object.values(scale)) {
    assert.match(value, /vi/);
    const { minRem, maxRem } = parseFluidClamp(value);
    let previous = 0;
    for (let viewportRem = 0; viewportRem <= 100; viewportRem += 2.5) {
      const actual = evaluateFluidClamp(value, { viewportSizePx: viewportRem * 16 }) / 16;
      const fraction = Math.max(0, Math.min(1, (viewportRem - 20) / 60));
      const expected = minRem + (maxRem - minRem) * fraction;
      // Independent rounding bound: intercept <= .00005rem, slope <= .00005 per 100vi.
      close(actual, expected, 0.00005 * (1 + viewportRem / 100) + 1e-12);
      assert.ok(actual >= previous && actual >= minRem && actual <= maxRem);
      previous = actual;
    }
  }
});

test('authored presets retain their own transition domains and diagnostic samples', () => {
  const rawCss = readFileSync('src/styles/global.css', 'utf8');
  const clientDisplayCss = applyTokenOverrides(rawCss, {
    theme: { '--text-display-hero': 'clamp(3rem, 9.2cqi, 7.5rem)' },
  });
  for (const css of [rawCss, clientDisplayCss]) {
    for (const lane of Object.keys(AESTHETIC_LANES)) {
      const audit = auditDesignTokens(applyTokenOverrides(css, lane));
      assert.equal(audit.valid, true, audit.errors.join('\n'));
      assert.equal(audit.fluid.tokens.length, Object.keys(audit.tokens.theme).filter(key => key.startsWith('--text-step-') || isDisplayTextToken(key) || key.startsWith('--spacing-')).length);
      assert.ok(audit.fluid.tokens.length >= 12);
      for (const token of audit.fluid.tokens) {
        const allowCqi = isDisplayTextToken(token.name);
        assert.ok(token.unit === 'vi' || (allowCqi && token.unit === 'cqi'), `${token.name} unexpected unit ${token.unit}`);
        let previous = 0;
        for (const sample of token.samples) {
          assert.ok(sample.sizeRem >= previous && sample.sizeRem >= token.minRem && sample.sizeRem <= token.maxRem);
          previous = sample.sizeRem;
        }
        if (token.transitionRem && token.transitionRem.min >= 0) {
          close(evaluateFluidClamp(audit.tokens.theme[token.name], { viewportSizePx: token.transitionRem.min * 16, allowCqi }), token.minRem * 16);
          close(evaluateFluidClamp(audit.tokens.theme[token.name], { viewportSizePx: token.transitionRem.max * 16, allowCqi }), token.maxRem * 16);
        }
      }
    }
  }
  const authored = diagnoseFluidToken('--spacing-example', 'clamp(3rem, calc(1rem + 9.5vi), 8.75rem)');
  close(authored.transitionRem.min, 400 / 19, 1e-10);
  close(authored.transitionRem.max, 1550 / 19, 1e-10);
  assert.deepEqual(authored.advisories, []);
});

test('bounded grammar accepts negative intercepts, finite exponents and legacy viewport expressions', () => {
  for (const value of [
    'clamp(.75rem, calc(-.3333rem + 5.4167vi), 4rem)',
    'clamp(1rem, 5vi, 3rem)',
    'clamp(1rem, .5rem + 2.5vw, 3rem)',
    'CLAMP(1e0rem, CALC(+.5rem + 2.5e0VI), 3rem)',
    'clamp(1rem, calc(1rem + 0vi), 1rem)',
  ]) assert.equal(validateClampToken('--text-step-0', value), null, value);
  assert.equal(parseFluidClamp(buildFluidClamp(1, 1)).transitionRem, null);
  assert.ok(diagnoseFluidToken('--text-step-0', 'clamp(1rem, 5vw, 3rem)').advisories.some(text => text.includes('Legacy vw')));
});

test('invalid CSS, nonfinite math, contextless cqi and descending or flat varying scales fail closed', () => {
  const invalid = [
    'clamp(1..2rem, 5vi, 3rem)', 'clamp(.rem, 5vi, 3rem)',
    'clamp(1rem, calc(1rem+2vi), 3rem)', 'clamp(1rem, calc(1rem + -2vi), 3rem)',
    'clamp(1rem, calc(1rem + 2vi) garbage, 3rem)', 'clamp(1rem, calc(1rem + 2vi + 1px), 3rem)',
    'clamp(1rem, invalidvi, 3rem)', 'clamp(1rem, var(--vi), 3rem)',
    'clamp(1rem, calc(Infinity * 1vi), 3rem)', 'clamp(1rem, calc(NaN * 1vi), 3rem)',
    'clamp(1rem, calc(1rem + 1e309vi), 3rem)', 'clamp(1rem, 5vi, 1e309rem)',
    'clamp(1rem, calc(1e308rem + 5e-324vi), 3rem)',
    'clamp(0rem, 5vi, 3rem)', 'clamp(3rem, 5vi, 1rem)',
    'clamp(1rem, calc(3rem - 2vi), 3rem)', 'clamp(1rem, calc(1rem + 0vi), 3rem)',
    'clamp(1rem, 5cqi, 3rem)', 'clamp(1rem, calc(1rem + 2cqi /* vi */), 3rem)',
  ];
  for (const value of invalid) {
    assert.throws(() => parseFluidClamp(value), undefined, value);
    assert.match(validateClampToken('--text-step-0', value), /Token --text-step-0:/, value);
  }
  const css = readFileSync('src/styles/global.css', 'utf8');
  assert.equal(auditDesignTokens(applyTokenOverrides(css, { theme: { '--text-step-0': invalid[4] } })).valid, false);
});

test('generator rejects invalid domains and nonrepresentable coefficients before emitting CSS', () => {
  for (const args of [
    [NaN, 2], [1, Infinity], [1, 2, 20, 20], [1, 2, 80, 20], [1, 2, -1, 80],
    [1, 2, 20, Infinity], [1, 2, NaN, 80], [2, 1], [0.000001, 1],
    [1, 2, 0, 5e-324], [1, 2, 0, 1e100], ['1', 2],
  ]) assert.throws(() => buildFluidClamp(...args), undefined, JSON.stringify(args));
  assert.throws(() => generateTypeScale({ baseMinRem: 2, baseMaxRem: 1 }));
  assert.throws(() => generateSpaceScale({ baseMinRem: 2, baseMaxRem: 1 }));
  // Existing ratio range is not a promise that every base-size/ratio combination is ascending.
  assert.throws(() => generateSpaceScale({ ratio: 1.15 }), /bounds/);
});

test('viewport shrink and changed root sizes are advisory, with no false accessibility certification', () => {
  const value = 'clamp(1rem, calc(.5rem + 2.5vi), 3rem)';
  const diagnostic = diagnoseFluidToken('--text-step-0', value);
  assert.deepEqual(diagnostic.rootFontSamples, [{ rootFontPx: 16, sizePx: 40 }, { rootFontPx: 20, sizePx: 42 }, { rootFontPx: 32, sizePx: 48 }]);
  assert.deepEqual(diagnostic.zoom, [{ factor: 2, cssViewportPx: 640, effectiveSizeRatio: 1.2 }, { factor: 4, cssViewportPx: 320, effectiveSizeRatio: 1.6 }]);
  assert.match(diagnostic.advisories[0], /not a WCAG verdict/);
  assert.deepEqual(diagnoseFluidToken('--spacing-grid', value).advisories, []);
  const css = readFileSync('src/styles/global.css', 'utf8');
  assert.equal(auditDesignTokens(css).valid, true);
  assert.ok(auditDesignTokens(css).fluid.tokens.some(token => token.advisories.length));
});

test('evaluator rejects nonfinite environments and arithmetic overflow', () => {
  const value = buildFluidClamp(1, 2);
  for (const environment of [{}, { viewportSizePx: NaN }, { viewportSizePx: -1 }, { viewportSizePx: Infinity }, { viewportSizePx: 320, rootFontPx: 0 }, { viewportSizePx: 320, rootFontPx: Infinity }]) {
    assert.throws(() => evaluateFluidClamp(value, environment));
  }
  assert.throws(() => evaluateFluidClamp('clamp(1e308rem, 5vi, 1e308rem)', { viewportSizePx: 320 }), /overflow/);
});

test('text tokens above 2.5 x their minimum fail unless a reviewed exception precedes them', async () => {
  const { auditDesignTokens, generateSpacePrimitives, MAX_TEXT_RATIO, parseDesignTokens } = await import('../scripts/design-system.mjs');
  const css = readFileSync('src/styles/global.css', 'utf8');
  const wide = css.replace(/--text-step-2-to-0: [^;]+;/, '--text-step-2-to-0: clamp(1rem, calc(0.25rem + 3.75vi), 3.25rem);');
  const failing = auditDesignTokens(wide);
  assert.equal(failing.valid, false);
  // An older stylesheet (no --text-step-3, no strict theme) gets a warning instead of a failure.
  // Windows checkouts with core.autocrlf=true read the stylesheet with CRLF line endings.
  // A site whose tokens were initialised for a client already has the strict theme; drop it too.
  const withoutStep3 = wide.replace(/\t--text-step-3: [^;]+;\r?\n/, '').replace(/^\s*--(?:color|text|radius|shadow)-\*: initial;\r?\n/gm, '');
  assert.notEqual(withoutStep3, wide);
  const older = auditDesignTokens(withoutStep3);
  assert.equal(older.valid, true, older.errors.join('\n'));
  assert.ok(older.warnings.some(warning => warning.includes('--text-step-2-to-0') && warning.includes('resize-text-exception')));
  const { applyStrictTheme } = await import('../scripts/design-system.mjs');
  assert.equal(auditDesignTokens(applyStrictTheme(withoutStep3)).valid, false, 'the strict theme marks a current stylesheet');
  assert.ok(failing.errors.some(error => error.includes('--text-step-2-to-0') && error.includes('WCAG 1.4.4') && error.includes('1.3rem')));
  const excepted = wide.replace('--text-step-2-to-0:', '/* resize-text-exception: display line wraps; checked at 200% */\n\t--text-step-2-to-0:');
  assert.equal(auditDesignTokens(excepted).valid, true, auditDesignTokens(excepted).errors.join('\n'));
  // Spacing tokens are not text and are not held to the ratio.
  for (const ratio of Object.keys(TYPE_SCALE_RATIOS)) {
    for (const [name, value] of Object.entries(generateTypeScale({ ratio }))) {
      const { minRem, maxRem } = parseFluidClamp(value);
      assert.ok(maxRem / minRem <= MAX_TEXT_RATIO + 5e-4, `${ratio} ${name}`);
    }
  }
  // The untouched starter's semantic spacing tokens sit on the default primitive scale. A site with its
  // own palette or lane (strict theme) may set its own spacing values, so only the names are checked.
  const theme = parseDesignTokens(css).theme;
  const primitives = generateSpacePrimitives();
  const { hasStrictTheme } = await import('../scripts/design-system.mjs');
  const starter = !hasStrictTheme(css) && theme['--color-page'] === 'oklch(99% 0.004 250)';
  if (!starter) {
    for (const name of [...Object.keys(primitives), '--spacing-content', '--spacing-section', '--spacing-section-m']) assert.ok(theme[name], name);
  } else {
    for (const [name, value] of Object.entries(primitives)) assert.equal(theme[name], value, name);
    assert.equal(theme['--spacing-content'], theme['--spacing-s']);
    assert.equal(theme['--spacing-section'], theme['--spacing-xl-3xl']);
    assert.equal(theme['--spacing-section-m'], theme['--spacing-l-2xl']);
  }
});

test('optional --text-display* tokens are exempt from MAX_TEXT_RATIO and allow cqi while still enforcing finite bounds', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  // 2.75rem..11rem (44px..176px) has ratio 4.0 > MAX_TEXT_RATIO (2.5), using vi and cqi.
  const withDisplay = applyTokenOverrides(css, {
    theme: {
      '--text-display': 'clamp(2.75rem, calc(1rem + 8vi), 11rem)',
      '--text-display-hero': 'clamp(3rem, 12cqi, 11.25rem)',
      '--text-display-section': 'clamp(2.25rem, calc(0.5rem + 7.5cqi), 8rem)',
      '--text-display-custom': 'clamp(2.5rem, 10cqi, 9rem)',
    },
  });
  const audited = auditDesignTokens(withDisplay);
  assert.equal(audited.valid, true, audited.errors.join('\n'));
  const displayDiagnostics = audited.fluid.tokens.filter(t => isDisplayTextToken(t.name));
  for (const expected of ['--text-display', '--text-display-hero', '--text-display-section', '--text-display-custom']) {
    assert.ok(displayDiagnostics.some(t => t.name === expected), `Expected diagnostic for ${expected}`);
  }
  assert.equal(displayDiagnostics.find(t => t.name === '--text-display-hero')?.unit, 'cqi');

  // Prose --text-step-* tokens still reject cqi and > 2.5x ratios.
  assert.throws(() => parseFluidClamp('clamp(1rem, 5cqi, 3rem)'), /cqi requires/);
  assert.equal(parseFluidClamp('clamp(3rem, 12cqi, 11.25rem)', { allowCqi: true }).unit, 'cqi');
  assert.equal(validateClampToken('--text-step-2', 'clamp(2rem, 8cqi, 4rem)') !== null, true);
  assert.equal(validateClampToken('--text-display-hero', 'clamp(3rem, 12cqi, 11.25rem)'), null);

  // Display tokens still fail closed on non-positive min, inverted bounds, negative slope, or non-finite values.
  for (const bad of [
    'clamp(0rem, 10cqi, 10rem)',
    'clamp(10rem, 10cqi, 3rem)',
    'clamp(2rem, calc(4rem - 2cqi), 10rem)',
    'clamp(2rem, 1e309cqi, 10rem)',
  ]) {
    assert.ok(validateClampToken('--text-display-hero', bad), `Expected error for ${bad}`);
    const invalidCss = applyTokenOverrides(css, { theme: { '--text-display-hero': bad } });
    assert.equal(auditDesignTokens(invalidCss).valid, false, `Audit must reject ${bad}`);
  }
});
