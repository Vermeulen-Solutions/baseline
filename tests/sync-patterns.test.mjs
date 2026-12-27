import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  LEDGER_FILE,
  addPattern,
  applyPatternAction,
  assertSafeRelativePath,
  detectSitePlatform,
  detachPattern,
  discoverPatternPack,
  extractDeclaredCssTokens,
  hashNormalizedBytes,
  isForbiddenTargetPath,
  parseCliArgs,
  planPatternSync,
  readPatternLedger,
  removePattern,
  updatePatterns,
  validatePatternManifest,
} from '../scripts/sync-patterns.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SCRIPT = path.join(ROOT, 'scripts/sync-patterns.mjs');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(rootDir, relPath, content) {
  const full = path.join(rootDir, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
  return full;
}

function createSiteFixture({ platform = 'static', css = '@theme static {\n  --color-surface: oklch(100% 0 0);\n  --color-text: oklch(20% 0 0);\n  --spacing-section: 4rem;\n}\n' } = {}) {
  const dir = makeTempDir('pattern-site-');
  if (platform === 'emdash') {
    writeFile(dir, 'package.json', JSON.stringify({ name: 'test-emdash', dependencies: { astro: '7.5.2', emdash: '1.8.0' } }, null, 2));
  } else if (platform === 'static-sveltia') {
    writeFile(dir, 'package.json', JSON.stringify({ name: 'test-sveltia', dependencies: { astro: '7.5.2' } }, null, 2));
    writeFile(dir, 'baseline.config.json', JSON.stringify({ schemaVersion: 1, platformProfile: 'static-sveltia' }, null, 2));
  } else {
    writeFile(dir, 'package.json', JSON.stringify({ name: 'test-static', dependencies: { astro: '7.5.2' } }, null, 2));
    writeFile(dir, 'baseline.config.json', JSON.stringify({ schemaVersion: 1, platformProfile: 'static' }, null, 2));
  }
  if (css !== null) {
    writeFile(dir, 'src/styles/global.css', css);
  }
  return dir;
}

function createPackFixture() {
  const packDir = makeTempDir('pattern-pack-');
  writeFile(packDir, 'pack.json', JSON.stringify({ name: 'agency-core' }, null, 2));

  // Pattern 1: nested under patterns/<slug>/pattern.json (shared emdash + static)
  writeFile(packDir, 'patterns/hero-band/HeroBand.astro', '---\nconst { heading } = Astro.props;\n---\n<section class="hero-band"><h1>{heading}</h1></section>\n');
  writeFile(packDir, 'patterns/hero-band/hero-band.css', '@layer components {\n  .hero-band { background: var(--color-surface); padding-block: var(--spacing-section); }\n}\n');
  writeFile(packDir, 'patterns/hero-band/hero-band.block.json', JSON.stringify({ type: 'hero_band', label: 'Hero Band', fields: [{ name: 'heading', type: 'string' }] }, null, 2));
  writeFile(packDir, 'patterns/hero-band/pattern.json', JSON.stringify({
    slug: 'hero-band',
    version: '1.0.0',
    title: 'Hero Band',
    description: 'Token-bound editorial hero section.',
    platforms: ['emdash', 'static'],
    requiredTokens: ['--color-surface', '--spacing-section'],
    blockType: 'hero-band.block.json',
    files: [
      { source: 'HeroBand.astro', target: 'src/components/patterns/HeroBand.astro' },
      { source: 'hero-band.css', target: 'src/styles/patterns/hero-band.css' },
    ],
  }, null, 2));

  // Pattern 2: top-level <slug>/pattern.json (emdash-only)
  writeFile(packDir, 'cms-callout/CmsCallout.astro', '<aside data-emdash-block="callout"><slot /></aside>\n');
  writeFile(packDir, 'cms-callout/pattern.json', JSON.stringify({
    slug: 'cms-callout',
    version: '1.0.0',
    title: 'CMS Callout',
    description: 'EmDash-only editable callout block.',
    platforms: ['emdash'],
    requiredTokens: ['--color-surface'],
    files: [
      { source: 'CmsCallout.astro', target: 'src/components/patterns/CmsCallout.astro' },
    ],
  }, null, 2));

  // Pattern 3: requires a token missing from the default site fixture
  writeFile(packDir, 'accent-strip/AccentStrip.astro', '<div class="accent-strip"><slot /></div>\n');
  writeFile(packDir, 'accent-strip/pattern.json', JSON.stringify({
    slug: 'accent-strip',
    version: '1.0.0',
    title: 'Accent Strip',
    description: 'Requires an accent token not declared in starter CSS.',
    platforms: ['emdash', 'static'],
    requiredTokens: ['--color-surface', '--color-brand-accent'],
    files: [
      { source: 'AccentStrip.astro', target: 'src/components/patterns/AccentStrip.astro' },
    ],
  }, null, 2));

  return packDir;
}

test('manifest validation accepts valid manifests and rejects malformed fields, forbidden targets, and path traversal', () => {
  const packDir = createPackFixture();
  try {
    const discovered = discoverPatternPack(packDir);
    assert.equal(discovered.sourceLabel, 'agency-core');
    assert.deepEqual(discovered.patterns.map(p => p.slug), ['accent-strip', 'cms-callout', 'hero-band']);
    const hero = discovered.bySlug.get('hero-band');
    assert.deepEqual(hero.blockType, { path: 'hero-band.block.json', type: 'hero_band', label: 'Hero Band' });

    const validBase = {
      slug: 'card-strip',
      version: '1.0.0',
      title: 'Card Strip',
      description: 'Valid card strip.',
      platforms: ['static'],
      files: [{ source: 'CardStrip.astro', target: 'src/components/CardStrip.astro' }],
    };
    assert.equal(validatePatternManifest(validBase).slug, 'card-strip');

    // Invalid slug, semver, platforms, tokens, files
    assert.throws(() => validatePatternManifest({ ...validBase, slug: 'Card_Strip' }), /Invalid pattern slug/);
    assert.throws(() => validatePatternManifest({ ...validBase, version: 'v1' }), /invalid semver/);
    assert.throws(() => validatePatternManifest({ ...validBase, title: '  ' }), /title must be/);
    assert.throws(() => validatePatternManifest({ ...validBase, platforms: ['wordpress'] }), /unsupported platform/);
    assert.throws(() => validatePatternManifest({ ...validBase, platforms: ['static', 'static'] }), /duplicate platform/);
    assert.throws(() => validatePatternManifest({ ...validBase, files: [] }), /non-empty array/);
    assert.throws(() => validatePatternManifest({
      ...validBase,
      files: [
        { source: 'A.astro', target: 'src/components/A.astro' },
        { source: 'B.astro', target: 'src/components/A.astro' },
      ],
    }), /duplicate target/);
    assert.throws(() => validatePatternManifest({ ...validBase, requiredTokens: ['color-surface'] }), /invalid requiredToken/);

    // Path traversal, drive letters, backslashes, absolute paths
    for (const badPath of ['../outside.astro', 'src/../escape.astro', '/etc/passwd', 'C:/Windows/win.ini', 'src\\Card.astro', 'src//Card.astro', 'src/./Card.astro']) {
      assert.throws(() => assertSafeRelativePath(badPath), /Unsafe|Invalid/);
      assert.throws(() => validatePatternManifest({ ...validBase, files: [{ source: 'A.astro', target: badPath }] }), /Unsafe/);
      assert.throws(() => validatePatternManifest({ ...validBase, files: [{ source: badPath, target: 'src/components/A.astro' }] }), /Unsafe/);
    }

    // Forbidden targets: .git/, node_modules/, data.db*, .env*, baseline-patterns.json, .baseline/
    for (const forbidden of [
      '.git/config',
      'node_modules/pkg/index.js',
      'data.db',
      'data.db-wal',
      'db/data.db-shm',
      '.env',
      '.env.local',
      'config/.env.production',
      'baseline-patterns.json',
      '.baseline/owned-files.json',
    ]) {
      assert.equal(isForbiddenTargetPath(forbidden), true, `expected forbidden: ${forbidden}`);
      assert.throws(() => validatePatternManifest({ ...validBase, files: [{ source: 'A.astro', target: forbidden }] }), /forbidden target/);
    }

    // Duplicate slug across pack directories
    const dupPack = makeTempDir('pattern-dup-');
    try {
      for (const dir of ['patterns/one', 'two']) {
        writeFile(dupPack, `${dir}/A.astro`, '<div />\n');
        writeFile(dupPack, `${dir}/pattern.json`, JSON.stringify({
          slug: 'same-slug',
          version: '1.0.0',
          title: 'Dup',
          description: 'Duplicate slug fixture.',
          platforms: ['static'],
          files: [{ source: 'A.astro', target: 'src/components/A.astro' }],
        }));
      }
      assert.throws(() => discoverPatternPack(dupPack), /Duplicate pattern slug/);
    } finally {
      fs.rmSync(dupPack, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(packDir, { recursive: true, force: true });
  }
});

test('symlinked source or target directories are strictly refused', () => {
  const outside = makeTempDir('pattern-outside-');
  const packDir = makeTempDir('pattern-sym-pack-');
  const siteDir = createSiteFixture({ platform: 'static' });
  try {
    writeFile(outside, 'secret.txt', 'outside secret\n');
    const linkInPack = path.join(packDir, 'patterns/sneaky/linked');
    fs.mkdirSync(path.dirname(linkInPack), { recursive: true });
    fs.symlinkSync(outside, linkInPack, process.platform === 'win32' ? 'junction' : 'dir');
    writeFile(packDir, 'patterns/sneaky/pattern.json', JSON.stringify({
      slug: 'sneaky',
      version: '1.0.0',
      title: 'Sneaky',
      description: 'Attempts symlink source escape.',
      platforms: ['static'],
      files: [{ source: 'linked/secret.txt', target: 'src/components/Secret.astro' }],
    }));
    assert.throws(() => discoverPatternPack(packDir), /Symlinked/);

    // Target directory symlink escape inside site
    const goodPack = createPackFixture();
    try {
      const linkInSite = path.join(siteDir, 'src/components/patterns');
      fs.mkdirSync(path.dirname(linkInSite), { recursive: true });
      fs.symlinkSync(outside, linkInSite, process.platform === 'win32' ? 'junction' : 'dir');
      assert.throws(
        () => addPattern({ siteDir, sourceDir: goodPack, slug: 'hero-band', apply: true }),
        /Symlinked/,
      );
    } finally {
      fs.rmSync(goodPack, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(outside, { recursive: true, force: true });
    fs.rmSync(packDir, { recursive: true, force: true });
    fs.rmSync(siteDir, { recursive: true, force: true });
  }
});

test('--add supports dry-run default, synced vs detached modes, platform enforcement, token warnings, and LF-normalized hashing', () => {
  const packDir = createPackFixture();
  const staticSite = createSiteFixture({ platform: 'static' });
  const sveltiaSite = createSiteFixture({ platform: 'static-sveltia' });
  const emdashSite = createSiteFixture({ platform: 'emdash' });
  try {
    assert.deepEqual(detectSitePlatform(staticSite), { platform: 'static', profile: 'static' });
    assert.deepEqual(detectSitePlatform(sveltiaSite), { platform: 'static', profile: 'static-sveltia' });
    assert.deepEqual(detectSitePlatform(emdashSite), { platform: 'emdash', profile: 'emdash' });
    assert.equal(extractDeclaredCssTokens(staticSite).tokens.has('--color-surface'), true);

    // Dry-run writes nothing
    const dry = addPattern({ siteDir: staticSite, sourceDir: packDir, slug: 'hero-band', apply: false });
    assert.equal(dry.applied, false);
    assert.equal(dry.mode, 'synced');
    assert.equal(fs.existsSync(path.join(staticSite, LEDGER_FILE)), false);
    assert.equal(fs.existsSync(path.join(staticSite, 'src/components/patterns/HeroBand.astro')), false);

    // Apply synced mode with --save-source
    const applied = addPattern({ siteDir: staticSite, sourceDir: packDir, slug: 'hero-band', mode: 'synced', saveSource: true, apply: true });
    assert.equal(applied.applied, true);
    assert.equal(applied.missingTokens.length, 0);
    const ledger = readPatternLedger(staticSite);
    assert.equal(ledger.patterns['hero-band'].mode, 'synced');
    assert.equal(ledger.patterns['hero-band'].sourceLabel, 'agency-core');
    assert.ok(ledger.sources['agency-core']?.path);

    // Rewriting local file with CRLF still matches LF-normalized hash -> current
    const heroPath = path.join(staticSite, 'src/components/patterns/HeroBand.astro');
    const crlf = fs.readFileSync(heroPath, 'utf8').replaceAll('\n', '\r\n');
    fs.writeFileSync(heroPath, crlf);
    assert.equal(hashNormalizedBytes(crlf), ledger.patterns['hero-band'].files['src/components/patterns/HeroBand.astro'].sha256);
    const planAfterCrlf = planPatternSync({ siteDir: staticSite }); // uses saved source!
    assert.equal(planAfterCrlf.patterns.find(p => p.slug === 'hero-band').status, 'current');

    // Detached install with missing requiredTokens warns without blocking
    const detached = addPattern({ siteDir: staticSite, sourceDir: packDir, slug: 'accent-strip', mode: 'detached', apply: true });
    assert.equal(detached.mode, 'detached');
    assert.deepEqual(detached.missingTokens, ['--color-brand-accent']);
    assert.ok(detached.warnings.some(w => w.includes('--color-brand-accent')));

    // Platform-incompatible pattern refused on static and static-sveltia unless --force
    assert.throws(
      () => addPattern({ siteDir: staticSite, sourceDir: packDir, slug: 'cms-callout', apply: true }),
      /incompatible with site platform "static"/,
    );
    assert.throws(
      () => addPattern({ siteDir: sveltiaSite, sourceDir: packDir, slug: 'cms-callout', apply: true }),
      /incompatible with site platform "static"/,
    );
    // Allowed on emdash site
    const cmsAdded = addPattern({ siteDir: emdashSite, sourceDir: packDir, slug: 'cms-callout', apply: true });
    assert.equal(cmsAdded.applied, true);
    assert.equal(cmsAdded.platformCompatible, true);
    // Forced override on static-sveltia succeeds with warning
    const forcedCompat = addPattern({ siteDir: sveltiaSite, sourceDir: packDir, slug: 'cms-callout', apply: true, force: true });
    assert.equal(forcedCompat.applied, true);
    assert.equal(forcedCompat.platformCompatible, false);
    assert.ok(forcedCompat.warnings.some(w => w.includes('Forced platform override')));
  } finally {
    fs.rmSync(packDir, { recursive: true, force: true });
    fs.rmSync(staticSite, { recursive: true, force: true });
    fs.rmSync(sveltiaSite, { recursive: true, force: true });
    fs.rmSync(emdashSite, { recursive: true, force: true });
  }
});

test('--plan classifies current, updatable, modified, detached, missing-file, platform-incompatible, and missing-tokens', () => {
  const packDir = createPackFixture();
  const siteDir = createSiteFixture({ platform: 'static' });
  try {
    // Add two additional synced patterns for missing-file and updatable/modified scenarios
    writeFile(packDir, 'patterns/footer-note/FooterNote.astro', '<footer>v1</footer>\n');
    writeFile(packDir, 'patterns/footer-note/pattern.json', JSON.stringify({
      slug: 'footer-note',
      version: '1.0.0',
      title: 'Footer Note',
      description: 'Simple footer note.',
      platforms: ['static'],
      files: [{ source: 'FooterNote.astro', target: 'src/components/patterns/FooterNote.astro' }],
    }));
    writeFile(packDir, 'patterns/pricing-row/PricingRow.astro', '<div>pricing v1</div>\n');
    writeFile(packDir, 'patterns/pricing-row/pattern.json', JSON.stringify({
      slug: 'pricing-row',
      version: '1.0.0',
      title: 'Pricing Row',
      description: 'Simple pricing row.',
      platforms: ['static'],
      files: [{ source: 'PricingRow.astro', target: 'src/components/patterns/PricingRow.astro' }],
    }));
    writeFile(packDir, 'patterns/team-grid/TeamGrid.astro', '<div>team v1</div>\n');
    writeFile(packDir, 'patterns/team-grid/pattern.json', JSON.stringify({
      slug: 'team-grid',
      version: '1.0.0',
      title: 'Team Grid',
      description: 'Simple team grid.',
      platforms: ['static'],
      files: [{ source: 'TeamGrid.astro', target: 'src/components/patterns/TeamGrid.astro' }],
    }));

    addPattern({ siteDir, sourceDir: packDir, slug: 'hero-band', mode: 'synced', apply: true });
    addPattern({ siteDir, sourceDir: packDir, slug: 'footer-note', mode: 'synced', apply: true });
    addPattern({ siteDir, sourceDir: packDir, slug: 'pricing-row', mode: 'synced', apply: true });
    addPattern({ siteDir, sourceDir: packDir, slug: 'team-grid', mode: 'detached', apply: true });

    // Mutate states:
    // 1. hero-band -> unmodified and pack unchanged => current
    // 2. footer-note -> pack bumped to v1.1.0 => updatable
    writeFile(packDir, 'patterns/footer-note/FooterNote.astro', '<footer>v1.1</footer>\n');
    writeFile(packDir, 'patterns/footer-note/pattern.json', JSON.stringify({
      slug: 'footer-note',
      version: '1.1.0',
      title: 'Footer Note',
      description: 'Simple footer note.',
      platforms: ['static'],
      files: [{ source: 'FooterNote.astro', target: 'src/components/patterns/FooterNote.astro' }],
    }));
    // 3. pricing-row -> locally edited => modified
    writeFile(siteDir, 'src/components/patterns/PricingRow.astro', '<div>custom client edit</div>\n');
    // 4. team-grid -> detached
    // 5. cms-callout -> platform-incompatible
    // 6. accent-strip -> missing-tokens (not installed)

    const plan = planPatternSync({ siteDir, sourceDir: packDir });
    const bySlug = Object.fromEntries(plan.patterns.map(p => [p.slug, p]));
    assert.equal(bySlug['hero-band'].status, 'current');
    assert.equal(bySlug['footer-note'].status, 'updatable');
    assert.equal(bySlug['pricing-row'].status, 'modified');
    assert.equal(bySlug['team-grid'].status, 'detached');
    assert.equal(bySlug['team-grid'].reason, 'detached (skipped)');
    assert.equal(bySlug['cms-callout'].status, 'platform-incompatible');
    assert.equal(bySlug['accent-strip'].status, 'missing-tokens');
    assert.deepEqual(bySlug['accent-strip'].missingTokens, ['--color-brand-accent']);

    // 7. Delete hero-band's CSS file -> missing-file
    fs.unlinkSync(path.join(siteDir, 'src/styles/patterns/hero-band.css'));
    const planMissing = planPatternSync({ siteDir, sourceDir: packDir, slug: 'hero-band' });
    assert.equal(planMissing.patterns[0].status, 'missing-file');
  } finally {
    fs.rmSync(packDir, { recursive: true, force: true });
    fs.rmSync(siteDir, { recursive: true, force: true });
  }
});

test('--update updates unmodified synced files, protects locally edited files, skips detached patterns, and supports --force', () => {
  const packDir = createPackFixture();
  const siteDir = createSiteFixture({ platform: 'static' });
  try {
    addPattern({ siteDir, sourceDir: packDir, slug: 'hero-band', mode: 'synced', apply: true });
    addPattern({ siteDir, sourceDir: packDir, slug: 'accent-strip', mode: 'detached', apply: true });

    // Edit one of hero-band's two files locally, leave the other untouched
    const editedHeroAstro = '---\nconst { heading } = Astro.props;\n---\n<section class="hero-band custom"><h1>{heading}</h1></section>\n';
    writeFile(siteDir, 'src/components/patterns/HeroBand.astro', editedHeroAstro);

    // Update both files in the pack for hero-band v2.0.0 and accent-strip v2.0.0
    const upstreamHeroAstro = '---\nconst { heading } = Astro.props;\n---\n<section class="hero-band v2"><h1>{heading}</h1></section>\n';
    const upstreamHeroCss = '@layer components {\n  .hero-band { background: var(--color-surface); padding-block: var(--spacing-section); border-radius: 0; }\n}\n';
    writeFile(packDir, 'patterns/hero-band/HeroBand.astro', upstreamHeroAstro);
    writeFile(packDir, 'patterns/hero-band/hero-band.css', upstreamHeroCss);
    writeFile(packDir, 'patterns/hero-band/pattern.json', JSON.stringify({
      slug: 'hero-band',
      version: '2.0.0',
      title: 'Hero Band',
      description: 'Updated editorial hero section.',
      platforms: ['emdash', 'static'],
      requiredTokens: ['--color-surface', '--spacing-section'],
      blockType: 'hero-band.block.json',
      files: [
        { source: 'HeroBand.astro', target: 'src/components/patterns/HeroBand.astro' },
        { source: 'hero-band.css', target: 'src/styles/patterns/hero-band.css' },
      ],
    }, null, 2));

    writeFile(packDir, 'accent-strip/AccentStrip.astro', '<div class="accent-strip v2"><slot /></div>\n');
    writeFile(packDir, 'accent-strip/pattern.json', JSON.stringify({
      slug: 'accent-strip',
      version: '2.0.0',
      title: 'Accent Strip',
      description: 'Updated accent strip.',
      platforms: ['emdash', 'static'],
      requiredTokens: ['--color-surface', '--color-brand-accent'],
      files: [{ source: 'AccentStrip.astro', target: 'src/components/patterns/AccentStrip.astro' }],
    }, null, 2));

    // Dry-run update leaves disk untouched
    const dryUpdate = updatePatterns({ siteDir, sourceDir: packDir, apply: false });
    assert.equal(dryUpdate.applied, false);
    const dryHero = dryUpdate.patterns.find(p => p.slug === 'hero-band');
    const dryAccent = dryUpdate.patterns.find(p => p.slug === 'accent-strip');
    assert.equal(dryHero.status, 'modified');
    assert.deepEqual(dryHero.updated, ['src/styles/patterns/hero-band.css']);
    assert.deepEqual(dryHero.skippedModified, ['src/components/patterns/HeroBand.astro']);
    assert.equal(dryAccent.status, 'detached');
    assert.equal(dryAccent.reason, 'detached (skipped)');
    assert.notEqual(fs.readFileSync(path.join(siteDir, 'src/styles/patterns/hero-band.css'), 'utf8'), upstreamHeroCss);

    // Apply without --force: unmodified CSS updates, modified Astro stays protected + incoming saved, detached skipped
    const appliedUpdate = updatePatterns({ siteDir, sourceDir: packDir, apply: true });
    const appliedHero = appliedUpdate.patterns.find(p => p.slug === 'hero-band');
    assert.equal(appliedHero.status, 'modified');
    assert.deepEqual(appliedHero.updated, ['src/styles/patterns/hero-band.css']);
    assert.deepEqual(appliedHero.skippedModified, ['src/components/patterns/HeroBand.astro']);
    assert.equal(fs.readFileSync(path.join(siteDir, 'src/styles/patterns/hero-band.css'), 'utf8'), upstreamHeroCss);
    assert.equal(fs.readFileSync(path.join(siteDir, 'src/components/patterns/HeroBand.astro'), 'utf8'), editedHeroAstro, 'locally modified file must not be overwritten');
    assert.equal(
      fs.readFileSync(path.join(siteDir, '.baseline/pattern-incoming/hero-band/src/components/patterns/HeroBand.astro'), 'utf8'),
      upstreamHeroAstro,
      'incoming upstream bytes written for manual review',
    );
    assert.ok(fs.existsSync(path.join(siteDir, '.baseline/pattern-backups/hero-band/src/styles/patterns/hero-band.css')));
    assert.equal(readPatternLedger(siteDir).patterns['hero-band'].version, '1.0.0', 'version stays at 1.0.0 while a file is still blocked');
    assert.equal(fs.readFileSync(path.join(siteDir, 'src/components/patterns/AccentStrip.astro'), 'utf8'), '<div class="accent-strip"><slot /></div>\n', 'detached pattern untouched');

    // Apply with --force: overwrites modified synced file (after backup), STILL skips detached pattern
    const forced = updatePatterns({ siteDir, sourceDir: packDir, apply: true, force: true });
    const forcedHero = forced.patterns.find(p => p.slug === 'hero-band');
    const forcedAccent = forced.patterns.find(p => p.slug === 'accent-strip');
    assert.equal(forcedHero.status, 'updated');
    assert.deepEqual(forcedHero.updated, ['src/components/patterns/HeroBand.astro']);
    assert.equal(fs.readFileSync(path.join(siteDir, 'src/components/patterns/HeroBand.astro'), 'utf8'), upstreamHeroAstro);
    assert.equal(fs.readFileSync(path.join(siteDir, '.baseline/pattern-backups/hero-band/src/components/patterns/HeroBand.astro'), 'utf8'), editedHeroAstro);
    assert.equal(readPatternLedger(siteDir).patterns['hero-band'].version, '2.0.0');
    assert.equal(forcedAccent.status, 'detached', 'detached pattern stays skipped even with --force');
    assert.equal(fs.readFileSync(path.join(siteDir, 'src/components/patterns/AccentStrip.astro'), 'utf8'), '<div class="accent-strip"><slot /></div>\n');
  } finally {
    fs.rmSync(packDir, { recursive: true, force: true });
    fs.rmSync(siteDir, { recursive: true, force: true });
  }
});

test('--detach transitions synced to detached for client offboarding and --remove protects local edits', () => {
  const packDir = createPackFixture();
  const siteDir = createSiteFixture({ platform: 'static' });
  try {
    addPattern({ siteDir, sourceDir: packDir, slug: 'hero-band', mode: 'synced', apply: true });

    // Dry-run detach does not change ledger
    const dryDetach = detachPattern({ siteDir, slug: 'hero-band', apply: false });
    assert.equal(dryDetach.applied, false);
    assert.equal(readPatternLedger(siteDir).patterns['hero-band'].mode, 'synced');

    // Apply detach preserves files and switches mode to detached
    const detached = detachPattern({ siteDir, slug: 'hero-band', apply: true });
    assert.equal(detached.applied, true);
    assert.equal(detached.previousMode, 'synced');
    assert.equal(detached.mode, 'detached');
    assert.equal(readPatternLedger(siteDir).patterns['hero-band'].mode, 'detached');
    assert.equal(fs.existsSync(path.join(siteDir, 'src/components/patterns/HeroBand.astro')), true);

    // Second detach is idempotent
    const again = detachPattern({ siteDir, slug: 'hero-band', apply: true });
    assert.equal(again.alreadyDetached, true);
    assert.equal(again.applied, false);

    // --remove --delete-files on detached keeps site-owned files unless --force
    const remDetached = removePattern({ siteDir, slug: 'hero-band', deleteFiles: true, apply: true });
    assert.equal(remDetached.applied, true);
    assert.deepEqual(remDetached.deleted, []);
    assert.equal(remDetached.protectedFiles.length, 2);
    assert.equal(fs.existsSync(path.join(siteDir, 'src/components/patterns/HeroBand.astro')), true);
    assert.equal(Object.hasOwn(readPatternLedger(siteDir).patterns, 'hero-band'), false);

    // Reinstall as synced, edit one file, then --remove --delete-files deletes unmodified file and protects edited file
    addPattern({ siteDir, sourceDir: packDir, slug: 'hero-band', mode: 'synced', apply: true });
    writeFile(siteDir, 'src/components/patterns/HeroBand.astro', '<section>local custom</section>\n');
    const remSynced = removePattern({ siteDir, slug: 'hero-band', deleteFiles: true, apply: true });
    assert.deepEqual(remSynced.deleted, ['src/styles/patterns/hero-band.css']);
    assert.deepEqual(remSynced.protectedFiles, ['src/components/patterns/HeroBand.astro']);
    assert.equal(fs.existsSync(path.join(siteDir, 'src/styles/patterns/hero-band.css')), false);
    assert.equal(fs.existsSync(path.join(siteDir, 'src/components/patterns/HeroBand.astro')), true);
  } finally {
    fs.rmSync(packDir, { recursive: true, force: true });
    fs.rmSync(siteDir, { recursive: true, force: true });
  }
});

test('CLI execution supports --help, --list, --add, --plan, --update, --detach, --remove with --json and rejects bad args', () => {
  const packDir = createPackFixture();
  const siteDir = createSiteFixture({ platform: 'emdash' });
  const run = args => execFileSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  try {
    assert.match(run(['--help']), /patterns:sync/);

    const listJson = JSON.parse(run(['--list', '--source', packDir, '--json']));
    assert.equal(listJson.action, 'list');
    assert.equal(listJson.patterns.length, 3);

    const addJson = JSON.parse(run(['--add', 'hero-band', '--source', packDir, '--site', siteDir, '--apply', '--json']));
    assert.equal(addJson.action, 'add');
    assert.equal(addJson.applied, true);
    assert.equal(addJson.mode, 'synced');

    const planJson = JSON.parse(run(['--plan', '--source', packDir, '--site', siteDir, '--json']));
    assert.equal(planJson.action, 'plan');
    assert.equal(planJson.patterns.find(p => p.slug === 'hero-band').status, 'current');
    assert.equal(planJson.patterns.find(p => p.slug === 'cms-callout').status, 'available');

    const updateJson = JSON.parse(run(['--update', '--slug', 'hero-band', '--source', packDir, '--site', siteDir, '--json']));
    assert.equal(updateJson.action, 'update');
    assert.equal(updateJson.patterns[0].status, 'current');

    const detachJson = JSON.parse(run(['--detach', 'hero-band', '--site', siteDir, '--apply', '--json']));
    assert.equal(detachJson.action, 'detach');
    assert.equal(detachJson.mode, 'detached');

    const removeJson = JSON.parse(run(['--remove', 'hero-band', '--site', siteDir, '--apply', '--json']));
    assert.equal(removeJson.action, 'remove');
    assert.equal(removeJson.applied, true);
    assert.equal(removeJson.keptFiles.length, 2);

    // parseCliArgs and applyPatternAction guards
    assert.throws(() => parseCliArgs([]), /Specify one action/);
    assert.throws(() => parseCliArgs(['--list', '--plan']), /only one action/);
    assert.throws(() => parseCliArgs(['--unknown']), /Unknown argument/);
    assert.throws(() => applyPatternAction({ action: 'bogus' }), /Unknown action/);
  } finally {
    fs.rmSync(packDir, { recursive: true, force: true });
    fs.rmSync(siteDir, { recursive: true, force: true });
  }
});
