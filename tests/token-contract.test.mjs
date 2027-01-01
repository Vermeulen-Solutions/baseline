import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  REQUIRED_THEME_TOKENS, REQUIRED_ROOT_TOKENS, REQUIRED_DARK_SURFACE_TOKENS, CONTRACT_STARTER_VALUES,
  contractGap, addMissingContractTokens, auditDesignTokens, applyTokenOverrides, parseDesignTokens,
  parseTokenCliArguments, colorLuminance, parseToOklch, apcaContrast,
  solveContrastLightness, checkActionStatusHueCollision,
} from '../scripts/design-system.mjs';

// Portable: synthetic stylesheets only, so installed sites can run this suite.
const cli = fileURLToPath(new URL('../scripts/design-system.mjs', import.meta.url));

// An older site's token set: real brand values, but only part of the current contract.
const olderSite = `@import "tailwindcss";

@theme {
\t--font-body: ui-sans-serif, system-ui, sans-serif;
\t--font-display: Georgia, serif;
\t--text-step--1: clamp(0.875rem, calc(0.8333rem + 0.2083vi), 1rem);
\t--text-step-0: clamp(1rem, calc(0.9rem + 0.5vi), 1.25rem);
\t--text-step-1: clamp(1.25rem, calc(1rem + 1.25vi), 2rem);
\t--text-step-2: clamp(1.75rem, calc(1.25rem + 2.5vi), 3.25rem);
\t--spacing-content: clamp(1rem, calc(0.8333rem + 0.8333vi), 1.5rem);
\t--spacing-grid: clamp(1.25rem, calc(0.9167rem + 1.6667vi), 2.25rem);
\t--spacing-container: clamp(1rem, calc(0.6667rem + 1.6667vi), 2rem);
\t--spacing-section: clamp(3rem, calc(1rem + 10vi), 9rem);
\t--color-page: oklch(15% 0.02 280);
\t--color-surface: oklch(20% 0.02 280);
\t--color-text: oklch(96% 0.01 280);
\t--color-muted: oklch(78% 0.02 280);
\t--color-border: oklch(35% 0.03 280);
\t--color-action: oklch(72% 0.15 290);
\t--color-on-action: oklch(15% 0.02 280);
\t--color-focus: oklch(80% 0.14 290);
\t--radius-control: 0.5rem;
\t--radius-card: 1rem;
}

:root {
\t--measure-reading: 65ch;
\t--measure-content: 72rem;
\t--measure-wide: 84rem;
}
`;

function tempCss(css) {
  const directory = mkdtempSync(join(tmpdir(), 'token-contract-'));
  const file = join(directory, 'global.css');
  writeFileSync(file, css);
  return { directory, file };
}

function runCli(cwd, args) {
  const result = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, json: args.includes('--json') && result.stdout ? JSON.parse(result.stdout) : undefined };
}

test('starter suggestions cover exactly the required contract', () => {
  assert.deepEqual(Object.keys(CONTRACT_STARTER_VALUES.theme).sort(), [...REQUIRED_THEME_TOKENS].sort());
  assert.deepEqual(Object.keys(CONTRACT_STARTER_VALUES.root).sort(), [...REQUIRED_ROOT_TOKENS].sort());
  assert.deepEqual(Object.keys(CONTRACT_STARTER_VALUES.dark).sort(), [...REQUIRED_DARK_SURFACE_TOKENS].sort());
});

test('an older token set reports its contract gap with suggestions and missing scopes', () => {
  const gap = contractGap(olderSite);
  assert.equal(gap.complete, false);
  assert.deepEqual(gap.missingScopes, ['dark']);
  const names = gap.missing.map(item => `${item.scope}:${item.token}`);
  assert.ok(names.includes('theme:--font-mono'));
  assert.ok(names.includes('root:--layout-grid-gap'));
  assert.ok(names.includes('dark:--color-link'));
  assert.ok(!names.includes('theme:--color-action'), 'existing brand tokens are not reported');
  for (const item of gap.missing) assert.equal(item.suggestion, CONTRACT_STARTER_VALUES[item.scope][item.token]);
  assert.deepEqual(auditDesignTokens(olderSite).contract, gap);
});

test('adding missing tokens completes the contract without changing existing declarations', () => {
  const migrated = addMissingContractTokens(olderSite);
  assert.equal(contractGap(migrated).complete, true);
  assert.equal(auditDesignTokens(migrated).valid, true);
  const before = parseDesignTokens(olderSite), after = parseDesignTokens(migrated);
  for (const scope of ['theme', 'root']) {
    for (const [token, value] of Object.entries(before[scope])) assert.equal(after[scope][token], value, `${scope}:${token} preserved`);
  }
  assert.match(migrated, /\n\[data-surface="dark"\] \{/);
  assert.ok(migrated.startsWith(olderSite.slice(0, olderSite.indexOf('}'))), 'existing text is kept in place');
  assert.equal(addMissingContractTokens(migrated), migrated, 'idempotent once complete');
  // Newly added tokens can then be adjusted like any other declaration.
  assert.equal(parseDesignTokens(applyTokenOverrides(migrated, { theme: { '--font-mono': 'monospace' } })).theme['--font-mono'], 'monospace');
});

test('a stylesheet without an @theme block is refused rather than guessed', () => {
  assert.throws(() => addMissingContractTokens(':root { --measure-reading: 65ch; }'), /no @theme block/);
});

test('CLI previews changes on an incomplete base, compares errors and never writes', () => {
  const { directory, file } = tempCss(olderSite);
  try {
    const audit = runCli(directory, ['--css', file]);
    assert.equal(audit.status, 1);
    assert.match(audit.stderr, /Contract gap: \d+ required token\(s\) missing \(no \[data-surface="dark"\] block\)/);
    assert.match(audit.stderr, /--add-missing/);

    const set = runCli(directory, ['--css', file, '--set', '--radius-card=1.25rem', '--json']);
    assert.equal(set.status, 1);
    assert.equal(set.json.mode, 'preview');
    assert.deepEqual(set.json.changes.theme, { '--radius-card': '1.25rem' });
    assert.equal(set.json.comparison.sourceErrors, set.json.comparison.candidateErrors);
    assert.deepEqual(set.json.comparison.introduced, []);

    const refusedSave = runCli(directory, ['--css', file, '--set', '--radius-card=1.25rem', '--write']);
    assert.equal(refusedSave.status, 1);
    assert.match(refusedSave.stderr, /Not saved: the candidate still fails/);

    const missing = runCli(directory, ['--css', file, '--set', '--shadow-sm=none']);
    assert.match(missing.stderr, /required contract token: add --add-missing/);

    const preview = runCli(directory, ['--css', file, '--add-missing', '--json']);
    assert.equal(preview.status, 0, preview.stderr + preview.stdout.slice(0, 2000));
    assert.equal(preview.json.mode, 'preview');
    assert.equal(preview.json.valid, true);
    assert.equal(preview.json.added.length, contractGap(olderSite).missing.length);
    assert.equal(readFileSync(file, 'utf8'), olderSite, 'preview leaves the stylesheet unchanged');

    const saved = runCli(directory, ['--css', file, '--add-missing', '--write', '--json']);
    assert.equal(saved.status, 0);
    assert.equal(saved.json.mode, 'saved');
    assert.equal(contractGap(readFileSync(file, 'utf8')).complete, true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('CLI grammar is strict: unknown, duplicate and valueless flags fail before any read or write', () => {
  assert.deepEqual(parseTokenCliArguments(['--css', 'a.css', '--set', '--color-page=#fff', '--set', '--dark:--color-text=#000', '--write-calibration', '--json']),
    { set: ['--color-page=#fff', '--dark:--color-text=#000'], css: 'a.css', writeCalibration: true, json: true });
  assert.deepEqual(parseTokenCliArguments(['--write-record', 'SITE.md', '--write']), { set: [], writeRecord: 'SITE.md', write: true });
  for (const [args, pattern] of [
    [['--wirte'], /Unknown argument: --wirte/], [['stray.css'], /Unknown argument: stray\.css/],
    [['--css'], /Missing value for --css/], [['--type-scale', '--write'], /Missing value for --type-scale/],
    [['--lane'], /Missing value for --lane/], [['--json', '--json'], /Duplicate argument: --json/],
    [['--css', 'a.css', '--css', 'b.css'], /Duplicate argument: --css/],
    [['--set'], /Missing --set argument/], [['--set', 'no-equals'], /Invalid --set argument/],
  ]) assert.throws(() => parseTokenCliArguments(args), pattern);

  const dir = mkdtempSync(join(tmpdir(), 'baseline-token-cli-'));
  try {
    const file = join(dir, 'global.css');
    writeFileSync(file, olderSite);
    const run = (...args) => spawnSync(process.execPath, [cli, '--css', file, ...args], { cwd: dir, encoding: 'utf8' });
    // A misspelled --write used to be ignored, which turned a requested save into a silent preview.
    const typo = run('--add-missing', '--wirte');
    assert.equal(typo.status, 1);
    assert.match(typo.stderr, /Unknown argument: --wirte/);
    assert.doesNotMatch(typo.stderr, /\n\s+at /);
    assert.equal(readFileSync(file, 'utf8'), olderSite);
    for (const [args, pattern] of [
      [['--seed-canvas', '#ffffff'], /--seed-canvas requires --seed-accent/],
      // An inherited object key is not a lane.
      [['--lane', 'constructor'], /Unknown aesthetic lane preset: constructor/],
    ]) {
      const result = run(...args);
      assert.equal(result.status, 1, args.join(' '));
      assert.match(result.stderr, pattern);
    }
    const help = run('--help');
    assert.equal(help.status, 0);
    assert.match(help.stdout, /--write-calibration \[file\]/);
    assert.equal(readFileSync(file, 'utf8'), olderSite);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.throws(() => applyTokenOverrides(olderSite, 'constructor'), /Unknown aesthetic lane preset/);
});

test('contract messages name the audited stylesheet, and both colour consumers share one grammar', () => {
  assert.ok(auditDesignTokens(olderSite).errors.some(error => /^Missing required :root token in src\/styles\/global\.css: /.test(error)));
  const labelled = auditDesignTokens(olderSite, { cssPath: 'site/tokens.css' }).errors.filter(error => error.startsWith('Missing required'));
  assert.ok(labelled.length > 0 && labelled.every(error => error.includes(' in site/tokens.css: ')));
  for (const [color, supported] of [
    ['oklch(43% 0.14 250)', true], ['oklch(0.43 .14 250deg)', true], ['oklch(43% 0.14 0.7turn)', true], ['#abc', true], ['#AABBCC', true],
    // Outside the verified grammar: alpha, malformed numbers, 4/8-digit hex and rgb().
    ['oklch(43% 0.14 250 / 0.5)', false], ['oklch(4.3.1% 0.14 250)', false], ['oklch(43% 0.1.4 250)', false], ['#abcd', false], ['rgb(0 0 0)', false],
  ]) {
    assert.equal(colorLuminance(color) !== null, supported, color);
    if (supported) assert.ok(Number.isFinite(colorLuminance(color)) && Object.values(parseToOklch(color)).every(Number.isFinite), color);
    else assert.throws(() => parseToOklch(color), /Unsupported color format/, color);
  }
  // A malformed number is reported as unsupported syntax, never as a NaN contrast ratio.
  const malformed = auditDesignTokens(applyTokenOverrides(addMissingContractTokens(olderSite), { theme: { '--color-text': 'oklch(9.6.1% 0.01 280)' } }));
  assert.ok(malformed.errors.some(error => /unsupported color syntax for --color-text/.test(error)), malformed.errors.join('\n'));
  assert.ok(!malformed.errors.some(error => error.includes('NaN')));
});

test('the strict theme clears Tailwind default namespaces before the site tokens, once', async () => {
  const { applyStrictTheme, hasStrictTheme, STRICT_THEME_NAMESPACES } = await import('../scripts/design-system.mjs');
  const css = '@theme {\n\t--color-page: oklch(99% 0 0);\n\t--radius-card: 0.75rem;\n}\n';
  const strict = applyStrictTheme(css);
  assert.equal(hasStrictTheme(css), false);
  assert.equal(hasStrictTheme(strict), true);
  assert.equal(applyStrictTheme(strict), strict, 'applying twice changes nothing');
  // The resets come first so the tokens declared after them are kept.
  const order = [...STRICT_THEME_NAMESPACES, '--color-page', '--radius-card'].map(name => strict.indexOf(name));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.equal(parseDesignTokens(strict).theme['--color-page'], 'oklch(99% 0 0)');
  assert.throws(() => applyStrictTheme(':root { --x: 1px; }'), /no @theme block/);
});

test('design:tokens --format dtcg exports source tokens with types, aliases and fluid ranges', async () => {
  const { exportDtcg, hasStrictTheme } = await import('../scripts/design-system.mjs');
  const source = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  const exported = exportDtcg(source);
  // Exact values hold only for the untouched starter stylesheet; a site's own palette and lane keep the same shapes.
  const starter = !hasStrictTheme(source) && parseDesignTokens(source).theme['--color-page'] === 'oklch(99% 0.004 250)';
  if (!starter) {
    // A site's own stylesheet still exports its page colour as a typed oklch colour.
    assert.equal(exported.color.page.$type, 'color');
    assert.equal(exported.color.page.$value.colorSpace, 'oklch');
  } else {
    assert.deepEqual(exported.color.page.$value, { colorSpace: 'oklch', components: [0.99, 0.004, 250] });
    assert.deepEqual(exported.spacing.section.$value, { value: 3, unit: 'rem' });
    assert.deepEqual(exported.spacing.section.$extensions['dev.baseline.fluid'].max, { value: 9, unit: 'rem' });
    assert.equal(exported.layout['section-padding'].$value, '{spacing.section}');
    assert.deepEqual(exported.ease.smooth, { $type: 'cubicBezier', $value: [0.22, 1, 0.36, 1], $extensions: { 'dev.baseline.css': { property: '--ease-smooth', scope: '@theme' } } });
    assert.deepEqual(exported.duration.fast.$value, { value: 150, unit: 'ms' });
    assert.equal(exported.z.sticky.$value, 40);
    assert.equal(exported['surface-dark'].color.surface.$type, 'color');
    assert.ok('--shadow-sm' in exported.$extensions['dev.baseline.css-only'], 'relative-colour shadows stay CSS-only');
  }
  const { applyStrictTheme } = await import('../scripts/design-system.mjs');
  const strict = exportDtcg(applyStrictTheme(readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8')));
  assert.ok(!Object.values(strict).some(group => group && typeof group === 'object' && Object.keys(group).some(key => key.includes('*'))), 'namespace resets are not tokens');
});

test('an @theme static block is the token block', () => {
  const tokens = parseDesignTokens('@theme static {\n\t--radius-card: 0.75rem;\n}\n');
  assert.equal(tokens.theme['--radius-card'], '0.75rem');
});

test('apcaContrast computes signed Lc values and reports them alongside WCAG contrast ratios', () => {
  assert.equal(apcaContrast('#000000', '#ffffff'), 106);
  assert.equal(apcaContrast('#ffffff', '#000000'), -107.9);
  assert.equal(apcaContrast('#334455', '#334455'), 0);
  assert.equal(apcaContrast('oklch(24% 0.02 260)', 'oklch(100% 0 0)'), 103.4);
  assert.equal(apcaContrast('rgb(0 0 0)', '#ffffff'), null);

  const report = auditDesignTokens(readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8'));
  assert.ok(report.contrast.every(pair => typeof pair.apcaLc === 'number' && Number.isFinite(pair.apcaLc)));
  assert.equal(report.nonTextBorders.length, 2);
  assert.equal(report.nonTextBorders[0].status, 'advisory');
});

test('dark-surface elevation monotonicity catches darker surface or elevated layers', () => {
  const darkBase = addMissingContractTokens(olderSite);
  const validReport = auditDesignTokens(darkBase);
  assert.equal(validReport.valid, true);
  assert.equal(validReport.elevation[0].status, 'pass');

  const invertedSurface = applyTokenOverrides(darkBase, {
    theme: { '--color-page': 'oklch(25% 0.02 280)', '--color-surface': 'oklch(16% 0.02 280)' },
  });
  const surfaceFail = auditDesignTokens(invertedSurface);
  assert.equal(surfaceFail.valid, false);
  assert.ok(surfaceFail.errors.some(e => e.includes('Dark elevation inversion (default:surface-above-page)')));

  const invertedElevated = darkBase.replace('\t--color-surface:', '\t--color-elevated: oklch(14% 0.02 280);\n\t--color-surface:');
  const elevatedFail = auditDesignTokens(invertedElevated);
  assert.equal(elevatedFail.valid, false);
  assert.ok(elevatedFail.errors.some(e => e.includes('Dark elevation inversion (default:elevated-above-surface)')));
});

test('explicit control border tokens enforce WCAG 1.4.11 >= 3.0:1 against surface', () => {
  const base = addMissingContractTokens(olderSite);
  const lowControl = base.replace('\t--color-border:', '\t--color-border-control: oklch(28% 0.02 280);\n\t--color-border:');
  const failing = auditDesignTokens(lowControl);
  assert.equal(failing.valid, false);
  assert.ok(failing.errors.some(e => e.includes('default:border-control-on-surface')));

  const highControl = base.replace('\t--color-border:', '\t--color-border-control: oklch(55% 0.02 280);\n\t--color-border:');
  const passing = auditDesignTokens(highControl);
  assert.equal(passing.valid, true, passing.errors.join('\n'));
  assert.equal(passing.contrast.find(p => p.id === 'default:border-control-on-surface')?.status, 'pass');
});

test('applyStrictTheme preserves CRLF endings and groundContrastPairs respects ground action overrides', async () => {
  const { applyStrictTheme } = await import('../scripts/design-system.mjs');
  const crlfCss = '@theme {\r\n\t--color-page: oklch(99% 0 0);\r\n\t--radius-card: 0.75rem;\r\n}\r\n';
  const strictCrlf = applyStrictTheme(crlfCss);
  assert.equal(strictCrlf.includes('\r\n'), true);
  assert.equal(/(?<!\r)\n/.test(strictCrlf), false, 'must not insert bare LF lines into CRLF CSS');

  const groundCss = `${addMissingContractTokens(olderSite)}
[data-ground="dark-band"] {
  --ground-bg: #141219;
  --ground-text: #f5f2ec;
  --ground-muted: #b9a792;
  --ground-link: #f28a72;
  --ground-focus: #f28a72;
  --color-action: #e36c55;
  --color-on-action: #141219;
}
`;
  const report = auditDesignTokens(groundCss);
  const actionPair = report.contrast.find(p => p.id === 'ground dark-band:action-on-ground');
  assert.equal(actionPair?.status, 'pass', JSON.stringify(actionPair));
  const onActionPair = report.contrast.find(p => p.id === 'ground dark-band:on-action-on-action');
  assert.equal(onActionPair?.status, 'pass', JSON.stringify(onActionPair));

  const badGroundActionCss = `${addMissingContractTokens(olderSite)}
[data-ground="obsidian"] {
  --ground-bg: #0b0d12;
  --ground-text: #f4f6fb;
  --ground-action: #1a2130;
  --ground-on-action: #0b0d12;
}
`;
  const badActionReport = auditDesignTokens(badGroundActionCss);
  assert.equal(badActionReport.valid, false);
  assert.ok(badActionReport.errors.some(err => err.includes('ground obsidian:on-action-on-action')));

  const missingGroundBgCss = `${addMissingContractTokens(olderSite)}
[data-ground="obsidian"] {
  --ground-surface: #0b0d12;
  --ground-text: #f4f6fb;
}
`;
  const missingBgReport = auditDesignTokens(missingGroundBgCss);
  assert.equal(missingBgReport.valid, false);
  const missingBgErr = missingBgReport.errors.find(err => err.includes('ground obsidian:text-on-ground'));
  assert.ok(missingBgErr, missingBgReport.errors.join('\n'));
  assert.match(missingBgErr, /--ground-bg and --ground-text.*\[data-ground="obsidian"\]/);
});

test('solveContrastLightness preserves C/H, picks minimal |deltaL|, and returns null when unreachable', () => {
  const darkened = solveContrastLightness('oklch(68% 0.14 250)', '#ffffff', 4.5);
  assert.ok(darkened);
  assert.ok(darkened.ratio >= 4.5);
  const parsedDark = parseToOklch(darkened.oklch);
  assert.equal(parsedDark.C, 0.14);
  assert.equal(parsedDark.H, 250);
  assert.ok(parsedDark.L < 68);
  assert.ok(darkened.deltaL > 0 && darkened.deltaL < 0.5);

  const lightened = solveContrastLightness('oklch(30% 0.12 200)', '#101010', 4.5);
  assert.ok(lightened);
  assert.ok(lightened.ratio >= 4.5);
  assert.ok(parseToOklch(lightened.oklch).L > 30);

  // Mid-tone background where both dark and light pass 4.5:1: picks the closer lightness side.
  const closerLight = solveContrastLightness('oklch(75% 0 0)', '#767676', 4.5);
  assert.ok(closerLight);
  assert.ok(parseToOklch(closerLight.oklch).L > 75);

  // Already passing returns deltaL === 0; unreachable mid-gray at 7:1 or unsupported syntax returns null.
  const already = solveContrastLightness('oklch(20% 0.05 250)', '#ffffff', 4.5);
  assert.equal(already?.deltaL, 0);
  assert.equal(solveContrastLightness('oklch(50% 0.02 250)', '#808080', 7.0), null);
  assert.equal(solveContrastLightness('rgb(0 0 0)', '#ffffff', 4.5), null);
});

test('auditDesignTokens appends lightness-only fix hints to failing normal and ground pairs', () => {
  const base = addMissingContractTokens(olderSite);
  const failingMuted = applyTokenOverrides(base, { theme: { '--color-page': '#ffffff', '--color-surface': '#ffffff', '--color-text': '#111111', '--color-muted': 'oklch(72% 0.02 260)', '--color-action': 'oklch(43% 0.14 250)', '--color-on-action': '#ffffff', '--color-focus': 'oklch(45% 0.14 250)' } });
  const report = auditDesignTokens(failingMuted);
  assert.equal(report.valid, false);
  const mutedError = report.errors.find(e => e.startsWith('Contrast failure (default:muted-on-page):'));
  assert.match(mutedError, /\(suggested lightness-only fix: oklch\([^)]+\), \d+\.\d{2}:1\)$/);

  const groundFailCss = `${base}
[data-ground="sand"] {
  --ground-bg: #f4efe6;
  --ground-text: oklch(70% 0.03 70);
}
`;
  const groundReport = auditDesignTokens(groundFailCss);
  const groundError = groundReport.errors.find(e => e.startsWith('Contrast failure (ground sand:text-on-ground):'));
  assert.match(groundError, /data-ground="sand".*\(suggested lightness-only fix: oklch\([^)]+\), \d+\.\d{2}:1\)$/);

  // Unreachable 7:1 on mid-gray still reports Contrast failure without a fix hint.
  const unreachableCss = `${base}\n/* @contrast-pair --color-muted on #808080 min 7 */\n`;
  const unreachableErr = auditDesignTokens(unreachableCss).errors.find(e => e.startsWith('Contrast failure (site:muted-on-#808080):'));
  assert.ok(unreachableErr);
  assert.doesNotMatch(unreachableErr, /suggested lightness-only fix/);
});

test('checkActionStatusHueCollision emits advisory-only warnings for red/green action hues', () => {
  assert.equal(checkActionStatusHueCollision({ theme: { '--color-action': 'oklch(48% 0.16 20)' } }).length, 1);
  assert.match(checkActionStatusHueCollision({ '--color-action': 'oklch(50% 0.16 140)' })[0], /green\/success/);
  // Wraps across 360/0 boundary when within thresholdDeg.
  assert.equal(checkActionStatusHueCollision({ theme: { '--color-action': 'oklch(48% 0.16 359)' } }, { thresholdDeg: 30 }).length, 1);
  // Neutral low-chroma or distant cobalt hue produces no advisories.
  assert.deepEqual(checkActionStatusHueCollision({ theme: { '--color-action': 'oklch(45% 0.03 25)' } }), []);
  assert.deepEqual(checkActionStatusHueCollision({ theme: { '--color-action': 'oklch(43% 0.14 250)' } }), []);

  const base = addMissingContractTokens(olderSite);
  const greenAction = applyTokenOverrides(base, {
    theme: {
      '--color-page': '#ffffff',
      '--color-surface': '#ffffff',
      '--color-text': '#111111',
      '--color-muted': '#444444',
      '--color-action': 'oklch(40% 0.14 145)',
      '--color-on-action': '#ffffff',
      '--color-focus': 'oklch(45% 0.14 145)',
    },
  });
  const report = auditDesignTokens(greenAction);
  assert.equal(report.valid, true, report.errors.join('\n'));
  assert.equal(report.advisories.length, 1);
  assert.match(report.advisories[0], /green\/success/);
});

test('checkLongWordZoomAdvisories warns for fr/de/nl display steps above 1.85rem without blocking valid tokens', async () => {
  const { checkLongWordZoomAdvisories } = await import('../scripts/design-system.mjs');
  const tall = {
    theme: {
      '--text-step-4': 'clamp(2.19rem, calc(1.5rem + 3vi), 4rem)',
      '--text-step-5': 'clamp(2.66rem, calc(1.8rem + 4vi), 5rem)',
    },
  };
  assert.equal(checkLongWordZoomAdvisories(tall, 'en').length, 0);
  const frHits = checkLongWordZoomAdvisories(tall, 'fr-CH');
  assert.equal(frHits.length, 2);
  assert.match(frHits[0], /Long-word zoom \(fr\).*--text-step-4/);
  assert.equal(checkLongWordZoomAdvisories(tall, 'de').length, 2);
  assert.equal(checkLongWordZoomAdvisories(tall, 'nl').length, 2);

  const safe = { theme: { '--text-step-4': 'clamp(1.65rem, calc(1.2rem + 2.5vi), 3.5rem)' } };
  assert.deepEqual(checkLongWordZoomAdvisories(safe, 'fr'), []);
  assert.equal(parseTokenCliArguments(['--lang', 'fr']).lang, 'fr');
});

test('--color-subtle is verified via APCA |Lc| >= 45 when declared and stays optional for older stylesheets', () => {
  const olderMigrated = addMissingContractTokens(olderSite);
  const withoutSubtle = auditDesignTokens(olderMigrated);
  assert.equal(withoutSubtle.valid, true, withoutSubtle.errors.join('\n'));
  assert.deepEqual(withoutSubtle.subtleContrast, []);

  const starterCss = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
  const starterReport = auditDesignTokens(starterCss);
  assert.equal(starterReport.valid, true, starterReport.errors.join('\n'));
  assert.equal(starterReport.subtleContrast.length, 4);
  assert.ok(starterReport.subtleContrast.every(item => item.status === 'pass' && Math.abs(item.apcaLc) >= 45));

  // Faint subtle color below |Lc| 45 fails APCA check while keeping WCAG prose tokens intact.
  const defaultEntry = starterReport.subtleContrast.find(item => item.id === 'default:subtle-on-page');
  const darkEntry = starterReport.subtleContrast.find(item => item.id === 'dark:subtle-on-surface');
  const faintDefaultValue = (defaultEntry?.apcaLc ?? 50) < 0 ? 'oklch(38% 0.01 260)' : 'oklch(82% 0.01 260)';
  const faintDarkValue = (darkEntry?.apcaLc ?? -50) < 0 ? 'oklch(45% 0.01 260)' : 'oklch(82% 0.01 260)';

  const faintDefault = applyTokenOverrides(starterCss, { theme: { '--color-subtle': faintDefaultValue } });
  const faintDefaultReport = auditDesignTokens(faintDefault);
  assert.equal(faintDefaultReport.valid, false);
  assert.ok(faintDefaultReport.errors.some(e => /APCA contrast failure \(default:subtle-on-page\)/.test(e)));

  const faintDark = applyTokenOverrides(starterCss, { dark: { '--color-subtle': faintDarkValue } });
  const faintDarkReport = auditDesignTokens(faintDark);
  assert.equal(faintDarkReport.valid, false);
  assert.ok(faintDarkReport.errors.some(e => /APCA contrast failure \(dark:subtle-on-surface\)/.test(e)));

  // Unsupported syntax fails closed as unverified.
  const unsupportedSubtle = applyTokenOverrides(starterCss, { theme: { '--color-subtle': 'rgb(120 120 120)' } });
  const unsupportedReport = auditDesignTokens(unsupportedSubtle);
  assert.equal(unsupportedReport.valid, false);
  assert.ok(unsupportedReport.errors.some(e => /Could not compute APCA contrast/.test(e)));
});

test('CLI --dark-first initializes dark-first palettes with color-scheme: dark and passes all contrast & elevation gates', () => {
  assert.equal(parseTokenCliArguments(['--init-client', '--lane', 'luminous-futurism', '--dark-first']).darkFirst, true);
  const baseCss = addMissingContractTokens(olderSite);
  const { directory, file } = tempCss(baseCss);
  try {
    writeFileSync(join(directory, 'baseline.config.json'), JSON.stringify({ foundation: 'static' }));
    const res = runCli(directory, ['--css', file, '--init-client', '--lane', 'luminous-futurism', '--dark-first', '--json']);
    assert.equal(res.status, 0, res.stderr + res.stdout.slice(0, 1500));
    assert.equal(res.json.valid, true);
    assert.equal(res.json.mode, 'saved');
    const written = readFileSync(file, 'utf8');
    assert.match(written, /:root\s*\{[^}]*color-scheme:\s*dark;/);
    const parsed = parseDesignTokens(written);
    assert.ok(parseToOklch(parsed.theme['--color-page']).L < 25, 'dark-first page must be dark');
    assert.ok(parseToOklch(parsed.theme['--color-text']).L > 90, 'dark-first text must be light');
    assert.ok(parsed.root['--surface-light-link'], 'dark-first must provide --surface-light-link for light sections');
    assert.equal(auditDesignTokens(written).valid, true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('expanded @theme z-index tokens export cleanly to DTCG', async () => {
  const { exportDtcg } = await import('../scripts/design-system.mjs');
  const exported = exportDtcg(readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8'));
  assert.equal(exported.z['layer-1'].$value, 1);
  assert.equal(exported.z['layer-2'].$value, 2);
  assert.equal(exported.z['layer-3'].$value, 3);
  assert.equal(exported.z['layer-10'].$value, 10);
});

test('html[data-ground] and :root[data-ground] selectors are detected and WCAG-audited by design:tokens', () => {
  const base = addMissingContractTokens(olderSite);
  const rootGroundPass = `${base}
html[data-ground="obsidian"] {
  --ground-bg: #0c0e14;
  --ground-text: #f3f5fa;
  --ground-action: #6cb8ff;
  --ground-on-action: #0c0e14;
}
:root[data-ground="parchment"] {
  --ground-bg: #f6f2e8;
  --ground-text: #1c1914;
  --ground-action: #1f4e99;
  --ground-on-action: #f6f2e8;
}
`;
  const passReport = auditDesignTokens(rootGroundPass);
  assert.equal(passReport.valid, true, passReport.errors.join('\n'));
  assert.ok(passReport.contrast.some(p => p.id === 'ground obsidian:text-on-ground' && p.status === 'pass'));
  assert.ok(passReport.contrast.some(p => p.id === 'ground obsidian:on-action-on-action' && p.status === 'pass'));
  assert.ok(passReport.contrast.some(p => p.id === 'ground parchment:text-on-ground' && p.status === 'pass'));

  const rootGroundFail = `${base}
html[data-ground="faint-ink"] {
  --ground-bg: #14161d;
  --ground-text: #313644;
}
`;
  const failReport = auditDesignTokens(rootGroundFail);
  assert.equal(failReport.valid, false);
  assert.ok(failReport.errors.some(err => err.includes('ground faint-ink:text-on-ground')), failReport.errors.join('\n'));
});
