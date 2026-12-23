import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  AESTHETIC_LANES,
  TYPE_SCALE_RATIOS,
  REQUIRED_THEME_TOKENS,
  OPTIONAL_THEME_TOKENS,
  isDisplayTextToken,
  REQUIRED_ROOT_TOKENS,
  REQUIRED_DARK_SURFACE_TOKENS,
  OPTIONAL_DARK_SURFACE_TOKENS,
  DARK_FIRST_LANE_SEEDS,
  parseDesignTokens,
  auditDesignTokens,
  applyTokenOverrides,
  contrastRatio,
  generateTypeScale,
  generateSpaceScale,
  generateSeededPalette,
  stylesheetDigest,
  formatCalibrationMarkdown,
  upsertCalibrationRecord,
  formatArtDirectionRecord,
  upsertArtDirectionRecord,
  auditFontLoading,
  auditEditProxies,
  declaredContrastPairs,
  pruneStarterExceptions,
} from '../scripts/design-system.mjs';
import { validateRecord, validateCssAlignment, validateRecordDecided } from '../scripts/check-art-direction.mjs';

const GLOBAL_CSS_PATH = 'src/styles/global.css';
const FIXTURES_PATH = 'src/dev/styleguide-fixtures.ts';

test('text link contrast is gated on default, dark and restored light surfaces', () => {
  const css = readFileSync(GLOBAL_CSS_PATH, 'utf8');
  const audited = auditDesignTokens(css);
  for (const id of ['default:link-on-page', 'default:link-on-surface', 'dark:link-on-surface', 'light:link-on-surface']) {
    const pair = audited.contrast.find(pair => pair.id === id);
    assert.ok(pair && pair.ratio >= 4.5 && pair.status === 'pass', JSON.stringify(pair));
  }
  // Reproduce the observed dark-disclosure defect: the dark action ink was inherited.
  const regressed = css.replace('--color-link: var(--surface-dark-link, var(--color-focus-on-dark));', '--color-link: var(--color-action);');
  assert.ok(auditDesignTokens(regressed).errors.some(error => error.includes('dark:link-on-surface')));
  const badOverride = css.replace('--color-link: var(--surface-dark-link, var(--color-focus-on-dark));', '--color-link: var(--color-surface);');
  assert.ok(auditDesignTokens(badOverride).errors.some(error => error.includes('dark:link-on-surface')));
  const missingLightReset = css.replace('--color-link: var(--surface-light-link, var(--color-action));', '');
  assert.ok(auditDesignTokens(missingLightReset).errors.some(error => error.includes('light:link-on-surface')));
});

// Tokens that are part of the public Tailwind v4 / CSS utility contract for downstream client templates
// even when the minimal starter routes only consume a subset of elevation/easing steps directly.
const PUBLIC_CONTRACT_TOKENS = new Set([
  '--text-step-3-to-1',
  '--text-step-2-to-0',
  '--spacing-2xl-to-md',
  '--spacing-xl-to-sm',
  '--shadow-sm',
  '--shadow-md',
  '--shadow-lg',
  '--ease-smooth',
  '--ease-snappy',
  '--ease-spring',
  '--ease-settle',
  '--duration-entrance',
  '--duration-dramatic',
  '--z-layer-1',
  '--z-layer-2',
  '--z-layer-3',
  '--z-layer-10',
  '--measure-content-safe',
  // Media queries cannot read custom properties; these name the thresholds for Tailwind sm:/md:.
  '--breakpoint-sm', '--breakpoint-md',
  '--layout-section-padding', '--layout-container-gap', '--layout-content-gap', '--layout-grid-gap',
]);

function readSpecimenColors() {
  const source = readFileSync(FIXTURES_PATH, 'utf8');
  const match = source.match(/specimenTokens\s*=\s*\[([^\]]+)\]/);
  assert.ok(match, 'specimenTokens array must exist in src/dev/styleguide-fixtures.ts');
  return [...match[1].matchAll(/['"]([^'"]+)['"]/g)].map(([, role]) => `--color-${role}`);
}

function collectSourceFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (/\.(astro|css|ts|mjs|js)$/.test(entry)) {
      results.push(full);
    }
  }
  return results;
}

test('global.css declares all required semantic tokens, valid fluid clamps, and WCAG AA contrast pairs', () => {
  const css = readFileSync(GLOBAL_CSS_PATH, 'utf8');
  const audit = auditDesignTokens(css);
  assert.equal(audit.valid, true, audit.errors.join('\n'));
  const starterOptional = OPTIONAL_THEME_TOKENS.filter(token => !isDisplayTextToken(token));
  assert.deepEqual(Object.keys(audit.tokens.theme).filter(token => !token.endsWith('-*')).sort(), [...REQUIRED_THEME_TOKENS, ...starterOptional].sort());
  assert.equal(Object.keys(audit.tokens.root).length, REQUIRED_ROOT_TOKENS.length);
  assert.deepEqual(Object.keys(audit.tokens.dark).sort(), [...REQUIRED_DARK_SURFACE_TOKENS, ...OPTIONAL_DARK_SURFACE_TOKENS].sort());
});

test('every @theme color token is represented on the styleguide palette specimen', () => {
  const css = readFileSync(GLOBAL_CSS_PATH, 'utf8');
  const { theme } = parseDesignTokens(css);
  const authoredColors = Object.keys(theme)
    .filter(token => token.startsWith('--color-') && token !== '--color-focus-on-dark' && token !== '--color-subtle')
    .sort();
  const specimenColors = readSpecimenColors().sort();

  assert.deepEqual(
    specimenColors,
    authoredColors,
    'src/dev/styleguide-fixtures.ts specimenTokens must match @theme --color-* tokens in src/styles/global.css',
  );
});

test('every authored token in global.css is either consumed in src/ or part of the documented public contract', () => {
  const css = readFileSync(GLOBAL_CSS_PATH, 'utf8');
  const { theme, root } = parseDesignTokens(css);
  const allAuthored = [...Object.keys(theme), ...Object.keys(root)];
  const sourceFiles = collectSourceFiles('src');
  const combinedSource = sourceFiles.map(file => readFileSync(file, 'utf8')).join('\n');

  for (const token of allAuthored) {
    if (PUBLIC_CONTRACT_TOKENS.has(token) || token.endsWith('-*')) continue;
    const varUsage = new RegExp(`var\\(\\s*${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
    const dynamicUsage = token.startsWith('--color-') && combinedSource.includes('--color-${');
    const stepUsage = token.startsWith('--text-step-') && combinedSource.includes('--text-step-${');
    const spaceUsage = token.startsWith('--spacing-') && combinedSource.includes('--spacing-${');
    assert.ok(
      varUsage.test(combinedSource) || dynamicUsage || stepUsage || spaceUsage,
      `Authored token ${token} has no consumer in src/ and is not listed in PUBLIC_CONTRACT_TOKENS`,
    );
  }
});

test('every canonical Aesthetic Lane preset applies cleanly and passes WCAG AA contrast and fluid checks', () => {
  const css = readFileSync(GLOBAL_CSS_PATH, 'utf8');
  for (const laneId of Object.keys(AESTHETIC_LANES)) {
    const applied = applyTokenOverrides(css, laneId);
    const audit = auditDesignTokens(applied);
    assert.equal(audit.valid, true, `Lane ${laneId} failed validation:\n${audit.errors.join('\n')}`);
  }
});

test('parametric fluid type/space scales and WCAG-safe OKLCH palette generator pass all audits', () => {
  const css = readFileSync(GLOBAL_CSS_PATH, 'utf8');
  for (const ratioName of Object.keys(TYPE_SCALE_RATIOS)) {
    const typeOverrides = generateTypeScale({ ratio: ratioName });
    const spaceOverrides = generateSpaceScale({ ratio: 1.45 });
    const seededPalette = generateSeededPalette({ accent: '#1B4332', canvas: '#FAF8F5' });
    const updated = applyTokenOverrides(css, {
      theme: { ...typeOverrides, ...spaceOverrides, ...seededPalette.theme },
      dark: seededPalette.dark,
    });
    const audit = auditDesignTokens(updated);
    assert.equal(audit.valid, true, `Parametric scale (${ratioName}) failed:\n${audit.errors.join('\n')}`);
  }

  for (const seed of ['#7C2D12', '#1E3A8A', '#F59E0B', 'oklch(62% 0.19 310)']) {
    const seeded = generateSeededPalette({ accent: seed });
    const updated = applyTokenOverrides(css, seeded);
    const audit = auditDesignTokens(updated);
    assert.equal(audit.valid, true, `Seeded palette (${seed}) failed WCAG audit:\n${audit.errors.join('\n')}`);

    const darkSeeded = generateSeededPalette({ accent: seed, darkFirst: true });
    assert.equal(darkSeeded.colorScheme, 'dark');
    const darkUpdated = applyTokenOverrides(css, darkSeeded);
    assert.match(darkUpdated, /:root\s*\{[^}]*color-scheme:\s*dark;/);
    const darkAudit = auditDesignTokens(darkUpdated);
    assert.equal(darkAudit.valid, true, `Dark-first seeded palette (${seed}) failed WCAG/APCA/elevation audit:\n${darkAudit.errors.join('\n')}`);
    assert.equal(darkAudit.elevation.length > 0 && darkAudit.elevation.every(step => step.status === 'pass'), true);
    assert.equal(darkAudit.subtleContrast.length > 0 && darkAudit.subtleContrast.every(pair => pair.status === 'pass'), true);
  }

  for (const [laneId, seed] of Object.entries(DARK_FIRST_LANE_SEEDS)) {
    const laneWithDark = applyTokenOverrides(applyTokenOverrides(css, laneId), generateSeededPalette({ ...seed, darkFirst: true }));
    const darkAudit = auditDesignTokens(laneWithDark);
    assert.equal(darkAudit.valid, true, `Dark-first lane ${laneId} failed validation:\n${darkAudit.errors.join('\n')}`);
    assert.match(laneWithDark, /:root\s*\{[^}]*color-scheme:\s*dark;/);
  }
});

test('formatCalibrationMarkdown and upsertCalibrationRecord bind Stage 4.5 token evidence to LF SHA-256', () => {
  const css = readFileSync(GLOBAL_CSS_PATH, 'utf8').replaceAll('\r\n', '\n');
  const digest = stylesheetDigest(css);
  assert.equal(stylesheetDigest(css.replace(/\n/g, '\r\n')), digest);

  const dir = mkdtempSync(join(tmpdir(), 'emdash-cal-'));
  try {
    const target = join(dir, 'component-calibration.md');
    upsertCalibrationRecord(target, css);
    const first = readFileSync(target, 'utf8');
    assert.ok(first.includes('## Token Calibration'));
    assert.ok(first.includes(digest));
    assert.ok(first.includes('## Component Specimens To Verify'));

    // Updating in place preserves surrounding sections
    upsertCalibrationRecord(target, css);
    const second = readFileSync(target, 'utf8');
    assert.equal(second.match(/## Token Calibration/g)?.length, 1);
    assert.ok(second.includes('## Component Specimens To Verify'));
    // Maintained sections can be last in a manually reviewed calibration doc.
    writeFileSync(target, '# Reviewed evidence\n\n'+formatCalibrationMarkdown(css)+'\n');
    upsertCalibrationRecord(target,css);
    const eof=readFileSync(target,'utf8');upsertCalibrationRecord(target,css);
    assert.equal(readFileSync(target,'utf8'),eof,'EOF updates are idempotent');
    writeFileSync(target,eof+'## Preserved notes\nKeep browser evidence.\n\n'+formatCalibrationMarkdown(css)+'\n');
    upsertCalibrationRecord(target,css);
    const repaired=readFileSync(target,'utf8');assert.equal(repaired.match(/^## Token Calibration$/gm)?.length,1);
    assert.ok(repaired.includes('Keep browser evidence.'));
    assert.ok(formatCalibrationMarkdown(css).includes('WCAG Relative Luminance Contrast Matrix'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('auditDesignTokens catches insufficient WCAG contrast and invalid fluid clamp bounds', () => {
  const css = readFileSync(GLOBAL_CSS_PATH, 'utf8');
  const lowContrast = applyTokenOverrides(css, {
    theme: {
      '--color-text': 'oklch(82% 0.01 250)',
      '--spacing-section': 'clamp(6rem, 5vi, 2rem)',
    },
  });
  const audit = auditDesignTokens(lowContrast);
  assert.equal(audit.valid, false);
  assert.ok(audit.errors.some(err => err.includes('default:text-on-page')));
  assert.ok(audit.errors.some(err => err.includes('--spacing-section')));
  assert.ok(contrastRatio('#ffffff', '#000000') >= 20.9);
});

test('formatArtDirectionRecord and upsertArtDirectionRecord generate records that pass check-art-direction validateRecord', () => {
  const dir = mkdtempSync(join(tmpdir(), 'emdash-agents-'));
  try {
    const agentsFile = join(dir, 'AGENTS.md');
    writeFileSync(agentsFile, '# Client Site\n\n## Implementation rules\n\nKeep routes server-rendered.\n', 'utf8');

    for (const laneId of Object.keys(AESTHETIC_LANES)) {
      const recordMd = formatArtDirectionRecord(laneId);
      assert.deepEqual(
        validateRecord(`# Site\n\n${recordMd}\n`),
        [],
        `Generated record for ${laneId} must pass validateRecord`,
      );

      upsertArtDirectionRecord(agentsFile, laneId);
      const saved = readFileSync(agentsFile, 'utf8');
      assert.deepEqual(
        validateRecord(saved),
        [],
        `Upserted AGENTS.md record for ${laneId} must pass validateRecord`,
      );
      assert.equal(saved.match(/^## Art Direction Record\b/gm)?.length, 1);
      assert.ok(saved.includes('## Implementation rules'));
    }
    writeFileSync(agentsFile,'# Site\n\n'+formatArtDirectionRecord('neutral')+'\n');
    upsertArtDirectionRecord(agentsFile,'neutral');const eof=readFileSync(agentsFile,'utf8');
    upsertArtDirectionRecord(agentsFile,'neutral');assert.equal(readFileSync(agentsFile,'utf8'),eof);
    writeFileSync(agentsFile,eof+'## Other instructions\nRetain these.\n\n'+formatArtDirectionRecord('neutral')+'\n');
    upsertArtDirectionRecord(agentsFile,'neutral');const repaired=readFileSync(agentsFile,'utf8');
    assert.equal(repaired.match(/^## Art Direction Record$/gm)?.length,1);assert.ok(repaired.includes('Retain these.'));
    assert.deepEqual(validateRecord(repaired),[]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('auditFontLoading passes for system fonts and catches unloaded custom font families', () => {
  const css = readFileSync(GLOBAL_CSS_PATH, 'utf8');
  const systemAudit = auditFontLoading(css, '.');
  assert.equal(systemAudit.valid, true);

  const unloadedCustomCss = applyTokenOverrides(css, {
    theme: {
      '--font-display': '"Unloaded Custom Display", ui-sans-serif, system-ui, sans-serif',
      '--font-accent': '"Unloaded Accent Serif", Georgia, serif',
    },
  });
  const failedAudit = auditFontLoading(unloadedCustomCss, '.');
  assert.equal(failedAudit.valid, false);
  assert.deepEqual(failedAudit.missingFamilies, ['Unloaded Custom Display', 'Unloaded Accent Serif']);

  const cssWithFontFace = `${unloadedCustomCss}\n@font-face { font-family: "Unloaded Custom Display"; src: local("Arial"); }\n@font-face { font-family: "Unloaded Accent Serif"; src: local("Georgia"); }\n`;
  const loadedAudit = auditFontLoading(cssWithFontFace, '.');
  assert.equal(loadedAudit.valid, true);
});

test('auditEditProxies verifies starter single-entry and collection routes and catches missing Base content or field edit proxies', () => {
  const repoAudit = auditEditProxies('.');
  assert.equal(repoAudit.valid, true, repoAudit.issues.join('\n'));
  assert.ok(repoAudit.checkedRoutes.includes('src/pages/[slug].astro'));
  assert.ok(repoAudit.checkedRoutes.includes('src/pages/posts/[slug].astro'));
  assert.ok(repoAudit.collectionRoutes.includes('src/pages/index.astro'));

  const dir = mkdtempSync(join(tmpdir(), 'emdash-proxies-'));
  try {
    const pagesDir = join(dir, 'src/pages');
    mkdirSync(pagesDir, { recursive: true });
    writeFileSync(
      join(pagesDir, '[slug].astro'),
      `---\nconst { entry } = await getEmDashEntry('pages', slug);\n---\n<Base title={entry.data.title} content={{ collection: 'pages', id: entry.data.id }}><h1 {...entry.edit.title}>{entry.data.title}</h1><p>{entry.data.excerpt}</p></Base>\n`,
      'utf8',
    );
    const brokenAudit = auditEditProxies(dir);
    assert.equal(brokenAudit.valid, false);
    assert.ok(brokenAudit.issues.some(msg => msg.includes('.data.excerpt')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('validateCssAlignment catches untouched neutral starter global.css when a named lane is declared and passes once lane tokens are applied', () => {
  const css = readFileSync(new URL('./fixtures/design/neutral.css', import.meta.url), 'utf8');
  const editorialRecord = formatArtDirectionRecord('editorial-paper');
  const unalignedErrors = validateCssAlignment(editorialRecord, css);
  assert.equal(unalignedErrors.length, 1);
  assert.ok(unalignedErrors[0].includes('untouched neutral starter palette'));

  const alignedCss = applyTokenOverrides(readFileSync(GLOBAL_CSS_PATH, 'utf8'), 'editorial-paper');
  assert.deepEqual(validateCssAlignment(editorialRecord, alignedCss), []);
  assert.deepEqual(validateCssAlignment(formatArtDirectionRecord('neutral'), css), []);
});

test('pruneStarterExceptions strips sample-page and deleted entries while retaining dev/styleguide infrastructure', () => {
  const dir = mkdtempSync(join(tmpdir(), 'emdash-prune-'));
  try {
    const exFile = join(dir, 'design-gate-exceptions.json');
    const retained = ['src/pages/_styleguide.astro', 'src/components/dev/Styleguide.astro', 'src/dev/styleguide-fixtures.ts', 'src/assets/styleguide-grid.svg'].map(path => ({ path, reason: 'Synthetic infrastructure fixture', sha256: 'a'.repeat(64) }));
    const source = [...retained, ...['src/pages/index.astro', 'src/styles/global.css'].map(path => ({ path, reason: 'Synthetic starter sample', sha256: 'b'.repeat(64) })), { ...retained[2], path: 'src/dev/retired.ts', deleted: true }];
    writeFileSync(exFile, JSON.stringify(source, null, 2), 'utf8');
    const result = pruneStarterExceptions(exFile);
    assert.equal(result.before, 7);
    assert.equal(result.after, 4);
    const kept = JSON.parse(readFileSync(exFile, 'utf8'));
    assert.ok(kept.every(item => !item.deleted && /^src\/(?:pages\/_styleguide\.astro|components\/dev\/|dev\/|assets\/styleguide-)/.test(item.path)));
    assert.deepEqual(kept, retained);
    assert.deepEqual(pruneStarterExceptions(exFile), { path: exFile, before: 4, after: 4 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});



test('font loading checks only the first family of each stack and recognises Fontsource variable packages', () => {
  const css = readFileSync(GLOBAL_CSS_PATH, 'utf8');
  const fallbackOnly = applyTokenOverrides(css, { theme: { '--font-mono': 'ui-monospace, SFMono-Regular, Consolas, monospace' } });
  assert.deepEqual(auditFontLoading(fallbackOnly, '.').missingFamilies, [], 'fallback names after a system face need no loading');
  const variable = applyTokenOverrides(css, { theme: { '--font-display': '"Oswald Variable", sans-serif' } });
  assert.deepEqual(auditFontLoading(variable, '.').missingFamilies, ['Oswald Variable']);
  const imported = '@import "@fontsource-variable/oswald";\n' + variable;
  assert.deepEqual(auditFontLoading(imported, '.').missingFamilies, [], 'an @fontsource-variable/<name> import loads "<Name> Variable"');
});

test('auditEditProxies follows a route into the page component that renders Base and binds edit proxies', () => {
  const dir = mkdtempSync(join(tmpdir(), 'emdash-proxies-'));
  try {
    mkdirSync(join(dir, 'src/pages'), { recursive: true });
    mkdirSync(join(dir, 'src/components/pages'), { recursive: true });
    writeFileSync(join(dir, 'src/pages/index.astro'), `---\nimport HomePage from '../components/pages/HomePage.astro';\nconst { entry } = await getEmDashEntry('pages', 'home');\n---\n<HomePage page={entry} />\n`);
    writeFileSync(join(dir, 'src/components/pages/HomePage.astro'), `---\nimport Base from '../../layouts/Base.astro';\nimport Hero from '../Hero.astro';\nconst { page } = Astro.props;\n---\n<Base content={{ collection: 'pages', id: page.data.id }}><Hero page={page} /></Base>\n`);
    writeFileSync(join(dir, 'src/components/Hero.astro'), `---\nconst { page } = Astro.props;\n---\n<h1 {...page.edit.title}>{page.data.title}</h1>\n`);
    const followed = auditEditProxies(dir);
    assert.equal(followed.valid, true, followed.issues.join('\n'));
    writeFileSync(join(dir, 'src/components/Hero.astro'), `---\nconst { page } = Astro.props;\n---\n<h1>{page.data.title}</h1>\n`);
    const missing = auditEditProxies(dir);
    assert.ok(missing.issues.some(issue => issue.includes('does not bind any')), 'a component tree without proxies is still reported');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('sites can declare contrast pairs for atmospheric grounds; literal stops and token grounds are both checked', () => {
  const css = readFileSync(GLOBAL_CSS_PATH, 'utf8');
  assert.deepEqual(declaredContrastPairs(css, {}), [], 'the starter declares none');
  const declared = css + '\n/* @contrast-pair --color-text on #ffd102 */\n/* @contrast-pair --color-muted on #333333 min 4.5 */\n/* @contrast-pair --color-text on --color-surface min 7 */\n';
  const audited = auditDesignTokens(declared);
  const site = audited.contrast.filter(pair => pair.id.startsWith('site:'));
  assert.equal(site.length, 3);
  assert.equal(site.find(pair => pair.id === 'site:text-on-#ffd102').status, 'pass');
  assert.equal(site.find(pair => pair.id === 'site:muted-on-#333333').status, 'fail');
  assert.equal(site.find(pair => pair.id === 'site:text-on-surface').minimum, 7);
  assert.ok(audited.errors.some(error => error.includes('site:muted-on-#333333')), 'a failing declared pair fails the audit');
});

test('a record of lane defaults is marked and fails the --require-* gates until the site writes its own', async () => {
  const { spawnSync } = await import('node:child_process');
  const generated = formatArtDirectionRecord('editorial-paper');
  assert.match(generated, /<!-- art-direction-record: lane defaults/);
  assert.deepEqual(validateRecord(`# Site\n\n${generated}\n`), [], 'still structurally valid');
  assert.match(validateRecordDecided(`# Site\n\n${generated}\n`)[0] ?? '', /lane's defaults/);
  const own = formatArtDirectionRecord('editorial-paper', { metaphor: 'The register of marked trees: tags, stencils and end grain' });
  assert.doesNotMatch(own, /lane defaults/);
  assert.deepEqual(validateRecordDecided(own), []);
  const dir = mkdtempSync(join(tmpdir(), 'lane-defaults-'));
  const gate = (...args) => spawnSync(process.execPath, [join(process.cwd(), 'scripts/check-art-direction.mjs'), ...args], { cwd: dir, encoding: 'utf8' });
  try {
    writeFileSync(join(dir, 'AGENTS.md'), `# Site\n\n${generated}\n`);
    const failed = gate('--require-record');
    assert.equal(failed.status, 1, failed.stdout);
    assert.match(failed.stderr, /still holds the lane's defaults/);
    writeFileSync(join(dir, 'AGENTS.md'), `# Site\n\n${own}\n`);
    const passed = gate('--require-record');
    assert.equal(passed.status, 0, passed.stderr);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
