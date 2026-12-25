import { inspectSourceTree } from '../scripts/css-contracts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { AESTHETIC_LANES, parseDesignTokens, auditDesignTokens, applyTokenOverrides } from '../scripts/design-system.mjs';
import { validateRecord, matchesException, matchesDeletionException, isVisualPath } from '../scripts/check-art-direction.mjs';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('infrastructure deletions require explicit approval of exact previous bytes', () => {
  const path = 'src/data/retired.json', content = '{}\n';
  const entry = {path, reason: 'Retired neutral infrastructure', sha256: createHash('sha256').update(content).digest('hex')};
  assert.equal(matchesDeletionException(path, content, [entry]), false);
  assert.equal(matchesDeletionException(path, content, [{...entry, deleted:true}]), true);
  assert.equal(matchesDeletionException(path, 'changed', [{...entry, deleted:true}]), false);
  assert.equal(matchesDeletionException('src/pages/client.astro', content, [{...entry, deleted:true}]), false);
});

const record = `## Art Direction Record
- **Aesthetic Lane:** Editorial Paper
- **Narrative Metaphor:** Archival reading room; ink dividers guide scanning, no texture on controls.
- **Typography Pairing:** Display: Newsreader, Body: Inter
- **Token Physics:**
  - Canvas: Warm paper
  - Action/Accent: Forest ink for actions
  - Borders: Hairline square dividers
  - Spatial Density: Spacious reading, compact navigation
- **Site Anti-Patterns:** Neon gradients; floating glass cards
`;

test('gate accepts real standard and custom directions, including CRLF', () => {
  assert.deepEqual(validateRecord(record), []);
  assert.deepEqual(validateRecord(record.replaceAll('\n', '\r\n')), []);
  assert.deepEqual(validateRecord(record.replace('Editorial Paper', 'Custom / existing brand — warm photographic hospitality')), []);
});
test('gate rejects absent, duplicate, placeholder, or fenced-only records', () => {
  for (const markdown of ['', record + record, record.replace('Editorial Paper', '[Editorial Paper]'), record.replace('Archival reading room;', 'TBD;'), '```markdown\n' + record + '```', '```markdown\n' + record]) {
    assert.ok(validateRecord(markdown).length, markdown);
  }
});
test('gate requires each physics field inside its block and two or three bans', () => {
  for (const markdown of [record.replace('  - Canvas: Warm paper\n', ''), record.replace('  - Canvas: Warm paper', '  - Canvas:'), record.replace('  - Canvas: Warm paper', '- **Site Extra:** Yes\n  - Canvas: Warm paper'), record.replace('Neon gradients; floating glass cards', 'Neon gradients'), record.replace('Display: Newsreader, Body: Inter', 'Nice fonts')]) {
    assert.ok(validateRecord(markdown).length, markdown);
  }
});
test('infrastructure exceptions are exact, reasoned, hash-bound, and LF/CRLF portable', () => {
  const exceptions = [{ path: 'src/styles/global.css', reason: 'Starter infrastructure', sha256: createHash('sha256').update('body {}\n').digest('hex') }];
  assert.equal(matchesException('src/styles/global.css', 'body {}\r\n', exceptions), true);
  assert.equal(matchesException('src/styles/global.css', 'body {color:red}\n', exceptions), false);
  assert.equal(matchesException('src/pages/index.astro', 'body {}\n', exceptions), false);
  assert.equal(matchesException('src/styles/global.css', 'body {}\n', [{ ...exceptions[0], reason: '' }]), false);
  assert.equal(isVisualPath('src/layouts/Base.astro'), true);
  assert.equal(isVisualPath('src/utils/hidden-design.ts'), true);
  assert.equal(isVisualPath('public/hero.svg'), true);
  assert.equal(isVisualPath('audit/visual-concepts/prototype.html'), false);
});

test('CLI catches untracked visual work, accepts a record, and expires changed infrastructure exceptions', () => {
  const directory = mkdtempSync(join(tmpdir(), 'emdash-design-gate-'));
  try {
    execFileSync('git', ['init', '--quiet'], { cwd: directory });
    mkdirSync(join(directory, 'src'), { recursive: true });
    mkdirSync(join(directory, 'audit'), { recursive: true });
    writeFileSync(join(directory, 'AGENTS.md'), '# Neutral starter\n');
    const emptyTree = execFileSync('git', ['hash-object', '-t', 'tree', '--stdin'], { cwd: directory, input: '', encoding: 'utf8' }).trim();
    const script = fileURLToPath(new URL('../scripts/check-art-direction.mjs', import.meta.url));
    const run = () => spawnSync(process.execPath, [script, '--changed', '--base', emptyTree], { cwd: directory, encoding: 'utf8' });
    assert.equal(run().status, 0);
    writeFileSync(join(directory, 'src', 'page.astro'), '<h1>Client layout</h1>\n');
    assert.equal(run().status, 1, 'untracked visual implementation must require the record');
    writeFileSync(join(directory, 'AGENTS.md'), record);
    assert.equal(run().status, 0);
    writeFileSync(join(directory, 'AGENTS.md'), '# Neutral starter\n');
    writeFileSync(join(directory, 'audit', 'design-gate-exceptions.json'), JSON.stringify([{path: 'src/page.astro', reason: 'Isolated test of infrastructure exception expiry', sha256: createHash('sha256').update('<h1>Client layout</h1>\n').digest('hex')}]));
    assert.equal(run().status, 0);
    writeFileSync(join(directory, 'src', 'page.astro'), '<h1>Different layout</h1>\n');
    assert.equal(run().status, 1, 'an edited file cannot reuse its old exception');
  } finally {
    assert.equal(dirname(resolve(directory)), resolve(tmpdir()));
    assert.ok(basename(directory).startsWith('emdash-design-gate-'));
    rmSync(directory, { recursive: true, force: true });
  }
});

test('CLI keeps requiring the record after visual work is committed', () => {
  const directory = mkdtempSync(join(tmpdir(), 'emdash-design-gate-'));
  try {
    const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: directory });
    git('init', '--quiet');
    mkdirSync(join(directory, 'src'), { recursive: true });
    writeFileSync(join(directory, 'AGENTS.md'), '# Neutral starter\n');
    writeFileSync(join(directory, 'src', 'page.astro'), '<h1>Client layout</h1>\n');
    git('add', '-A');
    git('commit', '--quiet', '--no-verify', '-m', 'client page');
    const script = fileURLToPath(new URL('../scripts/check-art-direction.mjs', import.meta.url));
    const run = () => spawnSync(process.execPath, [script, '--changed'], { cwd: directory, encoding: 'utf8' });
    assert.equal(run().status, 1, 'committed visual implementation must still require the record');
    writeFileSync(join(directory, 'AGENTS.md'), record);
    assert.equal(run().status, 0);
    // A --require-* flag runs its check even when the changed-files shortcut would pass.
    const requireReferences = spawnSync(process.execPath, [script, '--changed', '--require-references'], { cwd: directory, encoding: 'utf8' });
    assert.equal(requireReferences.status, 1, 'the npm script adds --changed; --require-references must not pass vacuously');
  } finally {
    assert.equal(dirname(resolve(directory)), resolve(tmpdir()));
    assert.ok(basename(directory).startsWith('emdash-design-gate-'));
    rmSync(directory, { recursive: true, force: true });
  }
});

test('applyTokenOverrides updates @theme, :root, and [data-surface="dark"] tokens non-destructively while preserving comments', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  const editorial = applyTokenOverrides(css, 'editorial-paper');
  const parsed = parseDesignTokens(editorial);
  assert.equal(parsed.theme['--color-page'], AESTHETIC_LANES['editorial-paper'].theme['--color-page']);
  assert.equal(parsed.theme['--radius-card'], '0.25rem');
  assert.equal(parsed.root['--measure-reading'], '64ch');
  assert.ok(editorial.includes('Neutral starting tokens, not a finished brand theme.'), 'comments must be preserved');
  assert.equal(auditDesignTokens(editorial).valid, true);
});

test('applyTokenOverrides rejects unknown aesthetic lane identifiers', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  assert.throws(() => applyTokenOverrides(css, 'non-existent-lane'), /Unknown aesthetic lane preset/);
});

test('global.css, Container.astro, and Card.astro ship the curated token engine, breakout grid, and accessible card contract', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  for (const token of [
    '--text-step-3-to-1', '--text-step-2-to-0',
    '--spacing-2xl-to-md', '--spacing-xl-to-sm',
    '--shadow-sm', '--shadow-md', '--shadow-lg',
    '--ease-smooth', '--ease-snappy', '--ease-spring',
    '--measure-content-safe',
  ]) {
    assert.ok(css.includes(token), `Missing curated token ${token}`);
  }
  for (const selector of [
    '.content-grid', '.content--feature', '.content--wide', '.content--full', '.content--full-safe',
    '.clickable-parent::after', '.focus-parent:focus-within:has(:focus-visible)',
    ':where(:has(> .is-bg))', '.fade--bottom', '[data-surface="dark"]', '[data-surface="light"]',
    '.eyebrow-telemetry', '.font-accent', '.tabular-nums', '.badge-pill', '.status-dot',
    '.surface-elevated', '.surface-glass', '.surface-spotlight', '.grid-hairline',
    '.bg-grid-blueprint', '.frame-crosshair', '.ui-specimen', '.ui-specimen__header',
    '.stack-cards', '.stack-card', '.animate-card-in', '[data-reveal]', '.viz-bars', '.viz-bar',
    '.btn', '.btn--secondary', '.btn--ghost', '.icon-nudge', '.bento-grid', '.bento-span-8',
    '.surface-grain', '[data-sticky-header]', '.prose-dropcap', '.reel-snap',
    '.vt-morph', '.svg-icon', '.skeleton-shimmer', 'html[data-vt-loading]', '.section-defer', '@starting-style',
    '[data-surface-icon="dark"]', '[data-surface-icon="light"]', 'html[data-surface="dark"]', 'html[data-surface-switching]',
    '::view-transition-old(root)', '::view-transition-new(root)',
    ':root[data-vt-direction="forward"]', ':root[data-vt-direction="back"]',
  ]) {
    assert.ok(css.includes(selector), `Missing structural selector ${selector}`);
  }
  const siteShell = readFileSync('src/layouts/SiteShell.astro', 'utf8');
  for (const hook of [
    'baseline:surface', 'astro:before-preparation', 'astro:after-preparation', 'astro:before-swap', 'astro:after-swap', 'astro:page-load',
    '[data-reveal]', '[data-filter-root]', '[data-sticky-header]', 'data-surface-mode', 'data-surface-switching',
    'data-vt-loading', 'data-vt-noscroll', 'hero-media', 'hero-title',
    '_vt_delay', '_vt_fail', '__BASELINE_VT_DELAY__', '__BASELINE_VT_FAIL__',
    'activeNavToken', 'activeTransitionPending',
    'data-vt-direction', 'data-vt-replace', 'data-vt-persist', 'activeDirection'
  ]) {
    assert.ok(siteShell.includes(hook), `SiteShell must include declarative hook ${hook}`);
  }
  assert.ok(siteShell.includes('import.meta.env.DEV'), 'SiteShell must guard fault injection behind import.meta.env.DEV');
  for (const basePath of ['src/layouts/Base.astro', 'profiles/static/project/src/layouts/Base.astro']) {
    const baseSource = readFileSync(basePath, 'utf8');
    assert.ok(baseSource.includes("surface?: 'light' | 'dark' | 'system'"), `${basePath} must accept surface prop`);
    assert.ok(baseSource.includes('surface={surface}'), `${basePath} must forward surface prop to SiteShell`);
    assert.ok(baseSource.includes('data-sticky-header'), `${basePath} must mark .site-header with data-sticky-header`);
  }
  const container = readFileSync('src/components/Container.astro', 'utf8');
  assert.ok(container.includes('breakout?: boolean;'));
  assert.ok(container.includes('breakout ? "content-grid" : ["container-shell", `container-shell--${width}`]'));

  const card = readFileSync('src/components/Card.astro', 'utf8');
  assert.ok(card.includes('<article data-editorial-island class:list='), 'Card must render a semantic <article> instead of wrapping the whole card in <a>');
  assert.ok(card.includes('class="card-link clickable-parent"'), 'Card heading link must stretch via .clickable-parent');
  assert.ok(card.includes('--card-media-radius: max(0px, calc(var(--card-radius) - var(--card-frame-padding)))'), 'Card must compute concentric inner media radius');
  assert.ok(card.includes('titleEdit?: FieldAttributes'), 'Card must accept title annotation attributes');
  assert.ok(card.includes('descriptionEdit?: FieldAttributes'), 'Card must accept description annotation attributes');
  assert.ok(card.includes('actionEdit?: FieldAttributes'), 'Card must accept action annotation attributes');
  assert.ok(card.includes('transitionName?: string'), 'Card must accept optional shared-element View Transition prefix');
  assert.ok(!/from ['"]emdash/.test(card), 'Shared Card must not require EmDash types');
  assert.ok(card.includes('[data-emdash-field]'), 'Card must elevate EmDash field annotations above .clickable-parent');
  assert.ok(card.includes(':where(.card--horizontal) { container: card / inline-size; }'), 'A horizontal Card must be its own named query container');
  assert.ok(/@container card \(min-width: 32rem\) \{\s*:where\(\.card--horizontal > \.card-layout\) \{ display: grid;/.test(card), 'Horizontal Card must go side by side only from a 32rem card width, enhanced at min-width');
  assert.ok(!/@media[^{]*\{\s*(?::where\()?\.card--horizontal/.test(card), 'Horizontal Card must not switch on the viewport');
  assert.ok(card.includes(':where(.card-layout) { display: contents; }'), 'A stacked Card keeps its media and body as flex children of the card');
  assert.ok(!/^(?::where\()?\.card--horizontal > \.card-layout\)? \{ display: grid/m.test(card), 'Horizontal Card must not default to the side-by-side grid outside a query');
  assert.ok(css.includes('grid-template-columns: subgrid'), 'global.css must propagate .content-grid tracks into .flow / [data-emdash-field] via subgrid');

  const editorialImage = readFileSync('src/components/EditorialImage.astro', 'utf8');
  assert.ok(editorialImage.includes("node?.alignment === 'wide' ? 'content--feature'"));
  assert.ok(editorialImage.includes("node?.alignment === 'full' ? 'content--full-safe'"));

  const photoGallery = readFileSync('src/components/PhotoGallery.astro', 'utf8');
  assert.ok(photoGallery.includes("breakout: rawBreakout = 'feature'"));
  assert.ok(photoGallery.includes('breakout && `content--${breakout}`'));
});

test('starter header keeps brand and one Menu disclosure on a single row in both profiles', () => {
  for (const basePath of ['src/layouts/Base.astro', 'profiles/static/project/src/layouts/Base.astro']) {
    const source = readFileSync(basePath, 'utf8');
    const nav = source.slice(source.indexOf('<nav class="site-nav"'), source.indexOf('</nav>'));
    assert.equal(nav.split('<details class="site-menu">').length, 2, `${basePath} must hold the header links in one Menu disclosure`);
    const [row, disclosure] = nav.split('<details class="site-menu">');
    assert.match(row, /<a class="site-brand"/, `${basePath} keeps the brand beside the Menu control`);
    assert.doesNotMatch(row, /\.map\(|LiveSearch/, `${basePath} must not leave links or the search field directly in the header row`);
    assert.match(disclosure, /^\s*<summary class="site-menu__toggle">Menu<\/summary>\s*<div class="site-menu__panel">[\s\S]*\.map\([\s\S]*<\/div>\s*<\/details>\s*$/, `${basePath} must put the links inside the Menu panel`);
    // The search field is rendered once: a second copy would duplicate its elements and listeners.
    assert.ok(source.split('<LiveSearch ').length <= 2, `${basePath} must render the search field at most once`);
    assert.doesNotMatch(nav, /<script|client:/, `${basePath} header must work without JavaScript`);
  }
  assert.match(readFileSync('src/layouts/Base.astro', 'utf8'), /<LiveSearch [^>]*resultsClass="site-menu__results"[^>]*\/>\s*<\/div>\s*<\/details>/, 'EmDash search field must sit inside the Menu panel');

  const css = readFileSync('src/styles/global.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
  const rule = selector => css.split(` ${selector} {`).slice(1).map(part => part.slice(0, part.indexOf('}'))).join(' ');
  // Only a header that has the disclosure stops wrapping; links placed directly in .site-nav keep the old row.
  assert.match(rule('.site-nav'), /flex-wrap: wrap;/);
  assert.match(rule('.site-nav:has(> .site-menu)'), /flex-wrap: nowrap;/);
  // The Menu control keeps its size; the brand is the item that gives way.
  assert.match(rule('.site-menu'), /flex: none;/);
  assert.match(rule('.site-menu__toggle'), /white-space: nowrap;/);
  assert.match(rule('.site-nav:has(> .site-menu) > .site-brand'), /min-inline-size: 0;/);
  // The two-line clamp is for a plain text title only, at the brand class's own weight: a brand built from
  // elements (a mark and a name) keeps the site's layout, and a site's brand class can replace the clamp.
  assert.match(css, /@media not \(min-width: 48rem\) \{ :where\(\.site-nav:has\(> \.site-menu\)\) > \.site-brand:where\(:not\(:has\(> \*\)\)\) \{[^}]*-webkit-line-clamp: 2;[^}]*overflow: hidden;/);
  assert.doesNotMatch(css, /\.site-brand:not\(:has\(> \.site-logo\)\) \{[^}]*-webkit-box/, 'the clamp no longer outweighs a site brand class');
  assert.match(rule('.site-menu:where(:not([open])) > .site-menu__panel'), /display: none;/);
  // Floating panel slides in solidly without opacity transparency bleeding hero text behind links.
  assert.doesNotMatch(css, /\.site-menu\[open\] > \.site-menu__panel \{[^}]*\bopacity:\s*0/);
  assert.match(css, /:where\(:root:has\(\[data-sticky-header\]\)\) \{ --header-height: 4\.5rem; \}/);
  // Inline links from 48rem need ::details-content; without it the disclosure stays at every width.
  assert.match(css, /@media \(min-width: 48rem\) \{ @supports selector\(::details-content\) \{ \.site-menu \{[^}]*\} \.site-menu::details-content \{ content-visibility: visible; \} \.site-menu__toggle \{ display: none; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{ @media not \(min-width: 48rem\) \{ \.site-menu\[open\] > \.site-menu__panel \{/);

  const shell = readFileSync('src/layouts/SiteShell.astro', 'utf8');
  for (const snippet of ['syncSiteMenu', 'syncStickyHeaderHeight', "matchMedia('(min-width: 48rem)')", "CSS.supports('selector(::details-content)')", 'data-menu-auto-open', "event.key !== 'Escape'"]) {
    assert.ok(shell.includes(snippet), `SiteShell must include desktop/Escape/sticky site helper (${snippet})`);
  }
});

test('the search field keeps the shared focus ring that its component removes', () => {
  const css = readFileSync('src/styles/global.css', 'utf8').replace(/\s+/g, ' ');
  // Layered author styles lose to the component's unlayered scoped styles unless they are important.
  assert.match(css, /\.emdash-live-search-input:focus-visible \{ outline: 0\.2rem solid var\(--color-focus\) !important; \}/);
  // The rule names a class owned by the search component: a rename there must fail here, not pass silently.
  const component = readFileSync('node_modules/emdash/src/components/LiveSearch.astro', 'utf8');
  assert.match(component, /class:list=\{\["emdash-live-search-input", inputClass\]\}/, 'LiveSearch no longer names its field emdash-live-search-input; update the focus rule in global.css');
});

test('Eventual plugin hooks take the site tokens on the root, scheme-aware', () => {
  const css = readFileSync('src/styles/global.css', 'utf8').replace(/\s+/g, ' ');
  const block = css.match(/:where\(:root\) \{ (--eventual-primary:[^}]*)\}/);
  assert.ok(block, 'global.css must map the Eventual hooks in one :where(:root) block');
  // Declared on the root only: a declaration on [data-surface] would beat a site's own :root value inside every surface.
  assert.match(block[1], /--eventual-primary: light-dark\(var\(--color-action\), var\(--surface-dark-link, var\(--color-focus-on-dark\)\)\);/);
  assert.match(block[1], /--eventual-on-primary: light-dark\(var\(--color-on-action\),/);
  for (const hook of ['--eventual-focus', '--eventual-radius', '--eventual-control-radius', '--eventual-button-radius', '--et-primary', '--et-on-primary', '--et-focus', '--et-radius', '--et-control-radius', '--et-button-radius']) {
    assert.ok(block[1].includes(`${hook}:`), `Missing Eventual hook ${hook}`);
  }
  // Tickets follows the Core/Registrations hooks, so a site override of one family carries to the other.
  assert.match(block[1], /--et-primary: var\(--eventual-primary\);/);
});

test('the column grid places items on 4, 8 and 12 columns without leaking placements', () => {
  const css = readFileSync('src/styles/global.css', 'utf8').replace(/\s+/g, ' ');
  // Registered as non-inheriting: a nested grid's items must not take their parent item's placement.
  for (const name of ['--column', '--column-sm', '--column-md']) {
    assert.ok(css.includes(`@property ${name} { syntax: '*'; inherits: false; }`), `${name} must be registered with inherits: false`);
  }
  assert.ok(css.includes(':where(.column-grid) { --columns: 4; display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr));'));
  assert.ok(css.includes('@media (min-width: 40rem) { /* --breakpoint-sm */ :where(.column-grid) { --columns: 8; }'));
  assert.ok(css.includes('@media (min-width: 48rem) { /* --breakpoint-md */ :where(.column-grid) { --columns: 12; }'));
  // Each wider step falls back to the narrower one, and an unplaced item spans the full width.
  assert.ok(css.includes('grid-column: var(--column-md, var(--column-sm, var(--column, 1 / -1)));'));
  assert.ok(css.includes(':where(.column-grid, .column-subgrid) > :where(.column-subgrid) { display: grid; grid-template-columns: subgrid; }'));
  // Both spacing policies treat it as a gap-based layout.
  assert.ok(css.includes(':where(main > section, .section):where(.grid, .grid-auto, .column-grid, .cluster, .sidebar)'));
  assert.ok(css.includes(':where([data-spacing-policy="automatic-v2"]) :where(.grid, .grid-auto, .column-grid)'));
});

test('only software, product and campaign pages are sent to the landing-page recipe, which no longer ends on a dark band', () => {
  const tokens = readFileSync('scripts/design-system.mjs', 'utf8');
  // Both places that route page assembly name the organisation path first and scope the recipe.
  const routes = tokens.split('\n').filter(line => line.includes('landing-page-archetypes.md'));
  assert.equal(routes.length, 2);
  for (const line of routes) {
    assert.match(line, /distinctive-direction\.md`? for an organisation, a place or a maker/);
    assert.match(line, /landing-page-archetypes\.md`? only for software, product or campaign pages/);
  }
  const recipe = readFileSync('.agents/skills/astro-site-design/references/landing-page-archetypes.md', 'utf8');
  // audit:composition reports a closing dark band as closing-band; the recipe must not prescribe it.
  assert.doesNotMatch(recipe, /Closing Conversion Banner/);
  assert.doesNotMatch(recipe, /<Section data-surface="dark" class="surface-spotlight">/);
  assert.match(recipe, /closing-band/);
});

test('named grounds remap every colour token, do not leak into nested grounds, and have their contrast checked', async () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  const flat = css.replace(/\s+/g, ' ');
  for (const name of ['--ground-bg', '--ground-text', '--ground-muted', '--ground-border', '--ground-link', '--ground-focus', '--ground-scheme']) {
    assert.ok(flat.includes(`@property ${name} { syntax: '*'; inherits: false; }`), `${name} must not inherit`);
  }
  assert.match(flat, /\[data-ground\] \{ color-scheme: var\(--ground-scheme, light\); --color-surface: var\(--ground-bg\); --color-text: var\(--ground-text\);/);
  assert.ok(flat.includes(':where(html, [data-surface="dark"], [data-surface="light"], [data-ground])'), 'derived tokens recompute on a ground');
  const { groundScopes } = await import('../scripts/design-system.mjs');
  const kraft = '@layer base { [data-ground="kraft"] { --ground-bg: oklch(84% 0.05 75); --ground-text: oklch(22% 0.03 60); --ground-scheme: light; } }';
  assert.deepEqual(groundScopes(css + kraft), { kraft: { '--ground-bg': 'oklch(84% 0.05 75)', '--ground-text': 'oklch(22% 0.03 60)', '--ground-scheme': 'light' } });
  const good = auditDesignTokens(css + kraft);
  assert.ok(good.contrast.some(pair => pair.id === 'ground kraft:text-on-ground' && pair.status === 'pass'));
  assert.equal(good.contrast.filter(pair => pair.id.startsWith('ground kraft:')).length, 5);
  const faint = auditDesignTokens(css + '@layer base { [data-ground="fog"] { --ground-bg: oklch(90% 0 0); --ground-text: oklch(70% 0 0); } }');
  assert.ok(faint.errors.some(error => /Contrast failure \(ground fog:text-on-ground\)/.test(error) && /data-ground="fog"/.test(error)));
  // A ground used in markup without a declaration is reported by check:css; the styleguide's own specimen is declared.
  const { inspectGroundReferences } = await import('../scripts/css-contracts.mjs');
  const sources = [
    { file: 'src/styles/global.css', source: kraft },
    { file: 'src/pages/index.astro', source: '<section data-ground="kraft">a</section>\n<section data-ground="slate">b</section>' },
  ];
  assert.deepEqual(inspectGroundReferences(sources).map(f => [f.line, f.rule, f.message.slice(0, 22)]), [[2, 'undeclared-ground', 'data-ground="slate" ha']]);
  const { inspectGuardrailTree } = await import('../scripts/css-contracts.mjs');
  assert.deepEqual(inspectGuardrailTree().findings.filter(f => f.rule === 'undeclared-ground'), []);
});

test('a section can pause before it or join tight to the one above, with the same gap under both policies', () => {
  const flat = readFileSync('src/styles/global.css', 'utf8').replace(/\s+/g, ' ');
  // A pause is 1.25 steps on each side across a ground change (2.5 in all), moderated to 1.25 + 0.5 = 1.75 steps across a same-ground shared join, while excluding pinned/sticky showcase tracks from top padding inside the section; a tight join is half a step at the end of the section above.
  assert.ok(flat.includes(':where(main > section, .section):where(:has(+ :where(main > section, .section)[data-pause])) { padding-block-end: calc(var(--section-padding, var(--spacing-section)) * 1.25); }'));
  assert.ok(flat.includes(':where(main > section, .section):where([data-pause]:not([data-pinned]):not(:has([data-sticky-stage]))) { padding-block-start: calc(var(--section-padding, var(--spacing-section)) * 1.25); }'));
  assert.ok(flat.includes('+ :where(main > section, .section):where([data-pause][data-surface="light"]:not([data-pinned]):not(:has([data-sticky-stage]))):where(:not([data-ground], [class*="bg-"], [class*="surface-"], [style*="background"], :has(> .is-bg), [data-join="separate"])) { padding-block-start: calc(var(--section-padding, var(--spacing-section)) * 0.5); }'));
  assert.ok(flat.includes(':where(main > section, .section):where(:has(+ :where(main > section, .section)[data-join="tight"])) { padding-block-end: calc(var(--section-padding, var(--spacing-section)) * 0.5); }'));
  assert.ok(flat.includes(':where(main > section, .section):where([data-join="tight"]) { padding-block-start: 0; }'));
  // They come after the same-ground join rule, so a shared join does not cancel them.
  assert.ok(flat.indexOf('[data-pause]') > flat.lastIndexOf('[data-join="separate"]') - flat.length && flat.indexOf(':where(main > section, .section):where([data-pause]:not([data-pinned]):not(:has([data-sticky-stage])))') > flat.indexOf('padding-block-start: 0;'));
});

test('each lane preset names its own type ratio, and the scale it writes passes the token audit', async () => {
  const { generateTypeScale, TYPE_SCALE_RATIOS } = await import('../scripts/design-system.mjs');
  assert.equal(AESTHETIC_LANES.neutral.typeScale, undefined, 'the neutral starter keeps its own scale');
  const ratios = Object.entries(AESTHETIC_LANES).filter(([id]) => id !== 'neutral').map(([id, lane]) => [id, lane.typeScale]);
  assert.deepEqual(ratios, [['technical-systems', 'minor-third'], ['product-led-minimalism', 'major-third'], ['editorial-paper', 'perfect-fourth'], ['luminous-futurism', 'perfect-fifth']]);
  assert.equal(new Set(ratios.map(([, ratio]) => ratio)).size, ratios.length, 'no two lanes share a ratio');
  const css = readFileSync('src/styles/global.css', 'utf8');
  for (const [id, ratio] of ratios) {
    assert.ok(TYPE_SCALE_RATIOS[ratio], `${id}: ${ratio} is a named ratio`);
    const written = applyTokenOverrides(applyTokenOverrides(css, id), { theme: generateTypeScale({ ratio }) });
    assert.equal(auditDesignTokens(written).valid, true, `${id} writes a valid scale`);
  }
  // The CLI applies the lane's ratio unless --type-scale names another.
  assert.match(readFileSync('scripts/design-system.mjs', 'utf8'), /if \(AESTHETIC_LANES\[options\.lane\]\.typeScale && !options\.typeScale\) options\.typeScale = AESTHETIC_LANES\[options\.lane\]\.typeScale;/);
});

test('the shared entrance and the interface easing take the world\'s motion, not one fade-up for every site', () => {
  const flat = readFileSync('src/styles/global.css', 'utf8').replace(/\s+/g, ' ');
  assert.ok(flat.includes(':where([data-reveal]) { animation-name: var(--reveal-name, baseline-reveal);'), 'a world names its own entrance once');
  assert.ok(flat.includes('--ease-world: var(--ease-smooth);'), 'a smooth curve until the world sets its character');
  assert.ok(flat.includes('opacity var(--duration-normal, var(--duration-slower)) var(--ease-world) var(--reveal-delay, 0ms)'));
  assert.ok(!flat.includes('var(--ease-smooth) var(--reveal-delay'), 'the entrance fallback uses the world easing');
  // In its own :where(:root) rule, not the :root token block whose size sites are checked against.
  assert.ok(flat.includes(':where(:root) { --ease-world: var(--ease-smooth); }'));
});

test('the self-critique rubric checks the record, has one canonical copy, and no longer asks for the SaaS recipes', () => {
  const skill = readFileSync('.agents/skills/astro-site-design/SKILL.md', 'utf8');
  for (const point of ['Grounds and surfaces', 'Placement and rhythm', 'Type', 'Header and actions', 'Signature & Content as Object', 'Motion & Polish']) {
    assert.ok(skill.includes(`   - **${point}:**`), `rubric point ${point}`);
  }
  assert.match(skill, /This is the one canonical copy/);
  for (const finding of ['closing-band', 'layout-grid', 'even-rhythm', 'arrow-links', 'world-motion']) assert.ok(skill.includes(`(\`${finding}\`)`), `the rubric names ${finding}`);
  // The questions kept from the first rubric: real display/body contrast, and no clipped text or one-word last lines at three widths.
  assert.match(skill, /with real contrast between them \(size, weight or face\)\. At 390, 768 and 1440px no text is clipped and no heading ends on a one-word line/);
  // The old five points rewarded glass surfaces, bento rhythm and telemetry voices on every site.
  const copies = ['.agents/skills/astro-site-design/SKILL.md', '.agents/skills/astro-site-design/references/migration-visual-audit.md',
    '.agents/skills/new-site-workflow/references/decisions-and-release.md', '.agents/skills/new-site-workflow/references/site-maintenance.md',
    '.agents/skills/site-art-direction/references/design-iteration.md', 'docs/prompt-library.md', 'scripts/design-system.mjs'];
  for (const file of copies) {
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /5-Point|five-point rubric|Five-point recipe|3-Tier Surface Depth/, `${file} still carries the old rubric`);
  }
});

test('migrations start from the record, not from the SaaS recipes', () => {
  const matrix = readFileSync('.agents/skills/astro-site-design/references/migration-visual-audit.md', 'utf8');
  const rows = matrix.split('\n').filter(line => line.startsWith('| ') && !line.startsWith('| ---') && !line.startsWith('| Observed'));
  assert.ok(rows.length >= 10);
  // Every row that names an optional recipe makes it conditional on the record.
  for (const row of rows.filter(line => /bento-grid|ui-specimen|surface-glass|eyebrow-telemetry/.test(line))) {
    assert.match(row, /only (?:where|for)[^|]*record/, `unconditional recipe in: ${row.slice(0, 80)}`);
  }
});

test('cascade layers and automatic spacing contracts stay enforceable', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  assert.match(css, /@layer theme, base, vendor, astro, components, utilities;/);
  assert.deepEqual(inspectSourceTree().issues, [], 'All author inputs must satisfy named-layer contracts');
  for (const selector of [
    ':where(main > section, .section)',
    ':where(.flow, [data-flow]) > :where(:not([hidden]) ~ :not([hidden]))',
    ':where(.grid)',
    ':where(.grid-auto)',
    '--grid-gap',
    '--container-gap',
    '--section-padding',
  ]) {
    assert.ok(css.includes(selector), `Missing automatic spacing contract: ${selector}`);
  }

  const section = readFileSync('src/components/Section.astro', 'utf8');
  assert.ok(!section.includes('<style>'), 'Section spacing must be owned by layered global CSS');
  assert.ok(section.includes('data-spacing'), 'Section must expose its spacing opt-out');

  const grid = readFileSync('src/components/Grid.astro', 'utf8');
  assert.ok(grid.includes('gap?: LayoutGap'), 'Grid must expose a contextual gap typed as token names or a length');
  assert.ok(grid.includes('--grid-gap'), 'Grid must pass the gap through the CSS variable');

  const richText = readFileSync('src/components/RichText.astro', 'utf8');
  assert.ok(richText.includes('flow?: boolean'), 'RichText must expose a flow opt-out');
  assert.ok(richText.includes("flow && 'flow'"), 'RichText must apply flow by default');
});

test('SiteShell inline script excludes import.meta from production and isolates transition ownership', () => {
  const shell = readFileSync('src/layouts/SiteShell.astro', 'utf8');
  const scripts = [...shell.matchAll(/<script is:inline>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  assert.ok(scripts.length >= 1, 'SiteShell must have inline scripts');
  const mainScript = scripts[scripts.length - 1];
  assert.ok(!mainScript.includes('import.meta'), 'Main inline script must not contain import.meta, preventing runtime syntax errors');
  assert.ok(shell.includes('{import.meta.env.DEV &&'), 'Dev fault injection must be guarded in frontmatter so it is excluded from production');

  // Verify registration order: dev fault listener must precede main loader listener so dev errors throw within main loader's try/catch
  const devHookPos = shell.indexOf('{import.meta.env.DEV &&');
  const mainScriptPos = shell.indexOf('<script is:inline>', devHookPos + 1);
  assert.ok(devHookPos !== -1 && mainScriptPos > devHookPos, 'Dev fault injection script must precede the main inline script');

  // Ownership & race tokens
  assert.ok(mainScript.includes('clearAssignedElements'), 'SiteShell must clear assigned morph elements when superseding preparation');
  assert.ok(mainScript.includes('activeNavToken'), 'SiteShell must track navigation sequence tokens');
  assert.ok(mainScript.includes('activePreparedNavToken'), 'SiteShell must gate after-preparation teardown to the active prepared navigation');
  assert.ok(mainScript.includes('currentViewTransition'), 'SiteShell must track active transition ownership');

  // Prefetch policy
  assert.ok(mainScript.includes('isPrefetchEligible'), 'SiteShell must include prefetch eligibility checks');
  assert.ok(mainScript.includes('data-astro-prefetch'), 'Prefetch policy must respect data-astro-prefetch');
  assert.ok(mainScript.includes('saveData'), 'Prefetch policy must honor Network Information API saveData');

  // Reverse morphing
  assert.ok(mainScript.includes("event && 'from' in event && event.from"), 'Reverse morphing must read source path from event.from rather than destination location');

  // BFCache & Abort teardown
  assert.ok(mainScript.includes('pageshow'), 'SiteShell must attach pageshow listener for BFCache restoration');
  assert.ok(mainScript.includes('event.persisted'), 'BFCache restoration must check event.persisted');
  assert.ok(mainScript.includes("signal.addEventListener('abort'"), 'SiteShell must bind signal abort listener to navigation teardown');

  // Directional navigation (TurnSignal)
  assert.ok(mainScript.includes('data-vt-direction'), 'SiteShell must set data-vt-direction attribute');
  assert.ok(mainScript.includes('clearDirection'), 'SiteShell must define clearDirection helper');
  assert.ok(mainScript.includes('activeDirection'), 'SiteShell must track activeDirection state');

  // Targeted swap and persistent element swap (ReplacementSwap)
  assert.ok(mainScript.includes('data-vt-replace'), 'SiteShell must support targeted container replacement via data-vt-replace');
  assert.ok(mainScript.includes('data-vt-persist'), 'SiteShell must preserve interactive elements via data-vt-persist');
});

test('global.css defines directional navigation keyframes and reduced-motion fallback', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  for (const kf of ['vt-slide-out-left', 'vt-slide-in-right', 'vt-slide-out-right', 'vt-slide-in-left']) {
    assert.ok(css.includes(`@keyframes ${kf}`), `Missing directional keyframe ${kf}`);
  }
  assert.ok(css.includes(':root[data-vt-direction="forward"]::view-transition-old(root)'));
  assert.ok(css.includes(':root[data-vt-direction="forward"]::view-transition-new(root)'));
  assert.ok(css.includes(':root[data-vt-direction="back"]::view-transition-old(root)'));
  assert.ok(css.includes(':root[data-vt-direction="back"]::view-transition-new(root)'));
  assert.ok(css.includes(':root[data-vt-direction]::view-transition-old(root)'));
  assert.ok(css.includes(':root[data-vt-direction]::view-transition-new(root)'));
  // Sequential 35% out / 65% in fade avoids double-exposure ghosting during default slide transitions.
  assert.match(css, /@keyframes vt-slide-out-left\s*\{[\s\S]*?35%\s*\{\s*opacity:\s*0;/);
  assert.match(css, /@keyframes vt-slide-in-right\s*\{[\s\S]*?0%,\s*35%\s*\{[\s\S]*?opacity:\s*0;/);
  // Reduced-transparency, high-contrast, forced-colors, and no-backdrop-filter fallbacks.
  assert.match(css, /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)/);
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\), \(prefers-contrast: more\)[\s\S]*?:where\(dialog\)::backdrop[\s\S]*?backdrop-filter:\s*none;/);
  assert.match(css, /@media \(forced-colors: active\)[\s\S]*?:where\(dialog\)::backdrop[\s\S]*?backdrop-filter:\s*none !important;/);
  // Critically damped settle token, microtypography defaults, 100dvb, and coarse-pointer input zoom guard.
  assert.ok(css.includes('--ease-settle:'), 'Missing critically damped --ease-settle token');
  assert.ok(css.includes('font-kerning: normal;'));
  assert.ok(!css.includes('text-rendering: optimizeLegibility;'));
  assert.ok(css.includes('min-block-size: 100dvb;'));
  assert.ok(css.includes('text-size-adjust: 100%;'));
  assert.ok(css.includes('hyphens: manual;'));
  assert.ok(css.includes('font-variant-ligatures: none;'));
  assert.ok(css.includes('font-variant-numeric: tabular-nums;'));
  assert.ok(css.includes('text-decoration-thickness: max(1px, 0.06em);'));
  assert.ok(css.includes('@media (pointer: coarse)'));
  assert.ok(css.includes('button[aria-disabled="true"]'));
});

test('contract starter suggestions mirror the starter stylesheet', async () => {
  const { CONTRACT_STARTER_VALUES } = await import('../scripts/design-system.mjs');
  const tokens = parseDesignTokens(readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8'));
  const normalize = value => value.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')').trim();
  for (const scope of ['theme', 'root', 'dark']) {
    for (const [token, value] of Object.entries(CONTRACT_STARTER_VALUES[scope])) {
      assert.equal(normalize(value), normalize(tokens[scope][token] ?? ''), `${scope}:${token}`);
    }
  }
});

test('reveal is CSS scroll-driven by default with the observer as fallback; registry aliases stay opt-in', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  const shell = readFileSync('src/layouts/SiteShell.astro', 'utf8');
  // Longhands: the minifier folds a shorthand and a timeline into a value browsers reject.
  // The world can name its own entrance (--reveal-name); baseline-reveal stays the fallback.
  assert.match(css, /@supports \(animation-timeline: view\(\)\) \{\s*:where\(\[data-reveal\]\) \{\s*animation-name: var\(--reveal-name, baseline-reveal\);\s*animation-timing-function: linear;\s*animation-fill-mode: both;\s*animation-timeline: view\(\);/);
  assert.match(css, /@supports not \(animation-timeline: view\(\)\) \{\s*:where\(html\[data-reveal-ready\]\)/, 'the hiding rule applies only on the observer path');
  assert.ok(shell.includes("CSS.supports?.('animation-timeline: view()')"), 'SiteShell skips the observer where CSS reveals');
  const aliases = readFileSync('src/styles/registry-aliases.css', 'utf8');
  assert.match(aliases, /@theme inline \{/);
  assert.ok(!/#[0-9a-f]{3,8}\b|oklch\(\d/i.test(aliases), 'aliases point at Baseline tokens only');
  assert.match(css, /^\/\* Opt-in aliases for registry components in quarantine: @import "\.\/registry-aliases\.css"; \*\/$/m, 'the import ships commented out');
  assert.ok(css.includes('Optional recipe: bento grid.'), 'decorative families are marked optional');
  assert.match(css, /:where\(\[data-spacing-policy="automatic-v2"\]\) \.site-main:where\(:has\(/, 'full-bleed grounded .site-main override must retain class specificity to win over .site-main');
});

test('a redesign keeps the direction it replaces under a Superseded heading; a second live record still fails', () => {
  const superseded = record + '\n\n## Superseded Art Direction Record (2026-11-15)\n\n- **Aesthetic Lane:** Custom / existing brand — the earlier pitch at night\n';
  assert.deepEqual(validateRecord(superseded), []);
  const pasted = record + '\n\n## Notes\n\n- **Aesthetic Lane:** Custom / existing brand — a stale copy\n';
  assert.match(validateRecord(pasted).join('\n'), /Found 2 record bodies/);
});

test('Stage 5 Interactive Pre-Flight and Assessment A cover live state checks before owner review', () => {
  const buildGuide = readFileSync('.agents/skills/new-site-workflow/references/build-verify-launch.md', 'utf8');
  assert.match(buildGuide, /\*\*Interactive Pre-Flight\*\*/);
  assert.match(buildGuide, /--sweep 320-1440:16 --reduced-motion --noscript --contrast/);
  assert.match(buildGuide, /mobile `Menu` drawer/);
  assert.match(buildGuide, /dead vertical ghost gaps/);
  assert.match(buildGuide, /stacked mobile tables keep column labels readable/);
  assert.match(buildGuide, /sticky-header clearance/);

  const critiqueGuide = readFileSync('.agents/skills/new-site-workflow/references/design-critique.md', 'utf8');
  assert.match(critiqueGuide, /#id` anchor jumps/);
  assert.match(critiqueGuide, /audit\/critique\//);
  const refinementGuide = readFileSync('.agents/skills/astro-site-design/references/refinement-passes.md', 'utf8');
  assert.match(refinementGuide, /Worst-case data checklist/);
  assert.match(refinementGuide, /A -> B -> A/);
});

test('validateCritiqueReport rejects freeform summaries and accepts structured dual-assessment reports', async () => {
  const { validateCritiqueReport } = await import('../scripts/check-art-direction.mjs');
  const freeform = '# Critique\nLooks great, zero console errors.\n';
  const issues = validateCritiqueReport(freeform);
  assert.ok(issues.length >= 5, `expected multiple structural issues, got: ${issues.join('; ')}`);

  const valid = [
    'Method: dual-agent (A: rev-1, B: aud-1)',
    '',
    '| # | Heuristic | Score | Key issue |',
    '| --- | --- | --- | --- |',
    '| 1 | Visibility of System Status | 3 | Clear active states |',
    '',
    'Design specificity verdict: specific to the workshop.',
    'Cognitive load: 1/8 failures (low).',
    'Persona red flags: Jordan found the first action immediately.',
    '',
    'Questions skipped: 0 priority issues',
  ].join('\n');
  assert.deepEqual(validateCritiqueReport(valid), []);

  const degraded = valid.replace('Method: dual-agent (A: rev-1, B: aud-1)', '⚠️ DEGRADED: single-context (no subagent available)');
  assert.ok(validateCritiqueReport(degraded).some((m) => /independent blind reviewer/i.test(m)));
  assert.deepEqual(validateCritiqueReport(degraded, { allowDegraded: true }), []);

  const inflated = degraded + '\n**Normalized total:** 33 / 36 (**92% — Excellent**)\n';
  assert.ok(validateCritiqueReport(inflated, { allowDegraded: true }).some((m) => /Excellent/i.test(m)));

  // Motion Tier: impression accepts the 5-axis Studio Spatial & Kinetic Feel Check table without requiring B2B Nielsen or cognitive-load lines.
  const impressionFeelReport = [
    'Method: dual-agent (A: rev-1, B: aud-1)',
    '',
    '| # | Feel axis | Verdict | Evidence |',
    '| --- | --- | --- | --- |',
    '| 1 | Arrival & monumental scale | Pass | 18vw hero wordmark settles over 1.5s |',
    '| 2 | Spatial depth & medium variety | Pass | AmbientVideo + aperture cutout z-sandwich |',
    '| 3 | Scroll physics & pin pacing | Pass | Ticker-coupled Lenis + 100svh flagship stage |',
    '| 4 | Restraint & breathing room | Pass | Single floating IndexList, 0 extra spec ledgers |',
    '| 5 | Act V closing curtain & route handoff | Pass | Full-bleed closing curtain morphs cleanly |',
    '',
    'Design specificity verdict: distinct ceramic studio world.',
    'Persona red flags: curator reached exhibition works in one scroll.',
    '',
    'Questions skipped: 0 priority issues',
  ].join('\n');
  assert.deepEqual(validateCritiqueReport(impressionFeelReport, { tier: 'impression' }), []);
  // Non-impression tiers still require the Nielsen Heuristic table and cognitive-load assessment.
  assert.ok(validateCritiqueReport(impressionFeelReport, { tier: 'editorial' }).some((m) => /Nielsen heuristic/i.test(m)));
});

test('auditDesignTokens explains dark-surface action inheritance when a restored light surface fails link contrast', () => {
  const baseCss = readFileSync('src/styles/global.css', 'utf8');
  const broken = baseCss.replace(
    '[data-surface="dark"] {',
    '[data-surface="dark"] {\n\t\t--color-action: oklch(98.5% 0.002 95);\n\t\t--color-on-action: oklch(14% 0.005 110);'
  );
  const result = auditDesignTokens(broken);
  assert.equal(result.valid, false);
  const lightErr = result.errors.find((e) => e.includes('light:link-on-surface'));
  assert.ok(lightErr, 'Expected light:link-on-surface contrast failure');
  assert.match(lightErr, /inherits that dark-surface value unless you also reset --color-action/i);
});

test('browser capture and audit scripts jump with behavior instant so smooth scrolling never strands sticky headers or measurements', () => {
  for (const scriptPath of [
    'scripts/capture-routes.mjs',
    'scripts/capture-sections.mjs',
    'scripts/audit-ui.mjs',
    'scripts/audit-composition.mjs',
    'scripts/check-quality.mjs',
    'scripts/design-look.mjs',
    'scripts/record-motion.mjs',
  ]) {
    const src = readFileSync(scriptPath, 'utf8');
    assert.doesNotMatch(src, /\bscrollTo\(\s*0\s*,/, `${scriptPath} must not use two-arg scrollTo(0, y) against html { scroll-behavior: smooth }`);
    assert.match(src, /behavior:\s*'instant'/, `${scriptPath} must use instant programmatic scrolling`);
  }
});
