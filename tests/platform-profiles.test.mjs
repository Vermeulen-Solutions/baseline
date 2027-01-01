import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { builtinModules } from 'node:module';
import ts from 'typescript';
import { BASELINE_REPOSITORY, BASELINE_PROVENANCE_REPOSITORIES, GENERATED_PROFILE_IDS, PROFILE_IDS, profileManifest, profilePackages, validateProfileConfig } from '../profiles/contract.mjs';
import { ownershipOf, planProfile } from '../scripts/init-profile.mjs';
import { candidates } from '../scripts/site-files.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const json = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const pkg = json('package.json');
const safe = file => typeof file === 'string' && !file.includes('\\') && !file.includes(':') && !file.split('/').some(part => !part || part === '.' || part === '..');
const config = profile => {
  const manifest = profileManifest(profile);
  return { schemaVersion: 1, platformProfile: profile, foundation: manifest.foundation, runtime: manifest.runtimes[0], source: { repository: BASELINE_REPOSITORY, commit: 'a'.repeat(40), release: null }, generatorVersion: '0.1.0', features: [], checks: [...manifest.checks], skills: [...manifest.skills] };
};

test('trusted plugin sources and Workers capability types remain EmDash-only', () => {
  const inventory = json('profiles/file-inventory.json').files;
  for (const file of ['src/plugins/.gitkeep', 'src/plugins/README.md']) {
    assert.ok(fs.existsSync(path.join(root, file)));
    assert.equal(inventory[file].disposition, 'emdash-only');
    assert.ok(profileManifest('emdash').files.includes(file));
  }
  for (const profile of ['static', 'static-sveltia']) {
    const manifest = profileManifest(profile);
    assert.ok(!manifest.files.some(file => file.startsWith('src/plugins/')));
    assert.ok(!manifest.overrides.some(entry => entry.target.startsWith('src/plugins/')));
    assert.ok(!Object.hasOwn(profilePackages(profile, pkg).devDependencies, '@cloudflare/workers-types'));
  }
});

test('profile contract binds foundation/runtime, immutable provenance and exact applicable skills/checks', () => {
  assert.deepEqual(PROFILE_IDS, json('profiles/baseline.config.schema.json').properties.platformProfile.enum);
  for (const profile of PROFILE_IDS) assert.equal(validateProfileConfig(config(profile)).platformProfile, profile);
  const edge = config('emdash'); edge.runtime = 'cloudflare-d1-r2'; validateProfileConfig(edge);
  for (const mutate of [
    c => { c.platformProfile = 'unknown'; }, c => { c.schemaVersion = 2; },
    c => { c.runtime = 'node-sqlite'; }, c => { c.foundation = 'emdash'; },
    c => { c.source.commit = 'main'; }, c => { c.source.repository += '?token=secret'; },
    c => { c.source.extra = true; }, c => { c.source.release = '../release'; },
    c => { c.generatorVersion = 'latest'; }, c => { c.features = ['sveltia']; },
    c => { c.skills.push('building-emdash-site'); }, c => { c.checks.pop(); },
    c => { c.checks.push(c.checks[0]); }, c => { c.secret = 'not permitted'; },
  ]) { const value = config('static'); mutate(value); assert.throws(() => validateProfileConfig(value)); }
  assert.throws(() => validateProfileConfig(null));
});

test('provenance accepts only the canonical repository and its exact historical name without rewriting history', () => {
  const repositories = ['https://github.com/Vermeulen-Solutions/baseline', 'https://github.com/Vermeulen-Solutions/emdash-baseline'];
  assert.equal(BASELINE_REPOSITORY, repositories[0]);
  assert.deepEqual(BASELINE_PROVENANCE_REPOSITORIES, repositories);
  assert.deepEqual(json('profiles/baseline.config.schema.json').properties.source.properties.repository.enum, repositories);
  for (const profile of PROFILE_IDS) {
    for (const repository of repositories) {
      const value = config(profile); value.source.repository = repository;
      const before = structuredClone(value);
      validateProfileConfig(value);
      assert.deepEqual(value, before);
    }
  }
  for (const repository of ['https://github.com/other/baseline', 'https://example.invalid/Vermeulen-Solutions/baseline', ...repositories.flatMap(url => [url + '.git', url + '/', url + '?ref=main', url + '#main', url + '-fork', url.replace('https:', 'http:')])]) {
    const value = config('static'); value.source.repository = repository;
    assert.throws(() => validateProfileConfig(value), /provenance/);
  }
});

test('profile allowlists contain only explicit existing sources and correctly declare generation readiness', () => {
  for (const profile of PROFILE_IDS) {
    const manifest = profileManifest(profile);
    assert.equal(manifest.generationReady, profile !== 'emdash');
    assert.equal(manifest.pending.length > 0, profile === 'emdash');
    for (const file of manifest.files) {
      assert.ok(safe(file), file);
      assert.ok(fs.statSync(path.join(root, file)).isFile(), file);
      assert.ok(!/^(?:node_modules|\.git|\.emdash|uploads|dist|audit)\//.test(file), file);
    }
    for (const pending of manifest.pending) { assert.ok(safe(pending.target)); assert.ok(pending.reason); }
    for (const entry of manifest.overrides) {
      assert.ok(safe(entry.source) && safe(entry.target));
      assert.ok(fs.statSync(path.join(root, entry.source)).isFile(), entry.source);
    }
    for (const name of manifest.scripts) assert.ok(pkg.scripts[name], name);
    profilePackages(profile, pkg);
  }
  const staticProfile = profileManifest('static');
  const sveltia = profileManifest('static-sveltia');
  assert.deepEqual(sveltia.files, staticProfile.files);
  assert.deepEqual(sveltia.packages, staticProfile.packages);
  assert.ok(!staticProfile.files.some(file => /(?:seed\/|live.config|emdash-env|EmDashImage|image-source|schema-budget)/.test(file)));
  assert.ok(!staticProfile.scripts.includes('start'));
  assert.ok(!staticProfile.scripts.includes('sync:emdash-skills'));
  const packages = profilePackages('static', pkg);
  assert.ok(!Object.keys({ ...packages.dependencies, ...packages.devDependencies }).some(name => /emdash|react|@astrojs\/(node|cloudflare)|photoswipe|aws4fetch/.test(name)));
  assert.throws(() => profilePackages('static', { dependencies: {} }), /Missing canonical/);
});

test('browser review guidance ships complete on every profile without a runtime dependency', () => {
  const iterationReference = '.agents/skills/site-art-direction/references/design-iteration.md';
  const capabilityReference = '.agents/skills/site-art-direction/references/capability-routing.md';
  const focusedReferences = [
    '.agents/skills/site-art-direction/references/reference-research.md',
    '.agents/skills/site-art-direction/references/inspicado-mcp.md',
    '.agents/skills/site-art-direction/references/interaction-research.md',
    '.agents/skills/site-art-direction/references/brand-assets.md',
    '.agents/skills/site-art-direction/references/editorial-illustration.md',
    '.agents/skills/astro-site-design/references/screen-reader-checks.md',
    '.agents/skills/astro-site-design/references/interaction-motion.md',
    '.agents/skills/astro-site-design/references/native-platform.md',
    '.agents/skills/astro-site-design/references/baseline-utilities.md',
    '.agents/skills/astro-site-design/references/responsive-architecture.md',
    '.agents/skills/new-site-workflow/references/visitor-research.md',
    '.agents/skills/new-site-workflow/references/decisions-and-release.md',
    '.agents/skills/new-site-workflow/references/express-track.md',
    '.agents/skills/new-site-workflow/references/brief-platform-content.md',
    '.agents/skills/new-site-workflow/references/art-direction-and-calibration.md',
    '.agents/skills/new-site-workflow/references/build-verify-launch.md',
    '.agents/skills/new-site-workflow/SKILL.md',
  ];
  for (const profile of PROFILE_IDS) {
    const manifest = profileManifest(profile);
    assert.ok(manifest.skillFiles.includes(iterationReference), profile);
    assert.ok(manifest.skillFiles.includes(capabilityReference), profile);
    for (const file of focusedReferences) assert.ok(manifest.skillFiles.includes(file), `${profile}: missing ${file}`);
    const packages = profilePackages(profile, pkg);
    assert.ok(!Object.keys({ ...packages.dependencies, ...packages.devDependencies }).some(name => /penpot|open-pencil|brilliant/.test(name)), profile);
    for (const file of [iterationReference, capabilityReference, ...focusedReferences]) {
      for (const [, href] of fs.readFileSync(path.join(root, file), 'utf8').matchAll(/\]\(([^)]+)\)/g)) {
        if (/^https?:/.test(href) || href.startsWith('#')) continue;
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), href.split('#')[0]));
        assert.ok(manifest.files.includes(target) || manifest.skillFiles.includes(target), `${profile}: unshipped reference ${target} in ${file}`);
      }
    }
  }
});

test('every consolidated design-critique and refinement reference ships on all profiles', () => {
  for (const file of [
    '.agents/skills/new-site-workflow/references/design-critique.md',
    '.agents/skills/astro-site-design/references/refinement-passes.md',
  ]) {
    assert.ok(fs.existsSync(path.join(root, file)), `missing ${file}`);
    for (const profile of PROFILE_IDS) {
      const manifest = profileManifest(profile);
      assert.ok(manifest.skillFiles.includes(file), `${profile}: unshipped ${file}`);
    }
  }
  assert.ok(!fs.existsSync(path.join(root, '.agents/skills/impeccable')), 'vendored impeccable folder should be removed');
});

test('standalone site-copy skill ships across all profiles with valid links and no duplicate workflow copy files', () => {
  const copyFiles = [
    '.agents/skills/site-copy/SKILL.md',
    '.agents/skills/site-copy/agents/openai.yaml',
    '.agents/skills/site-copy/references/copy-voice.md',
  ];
  for (const file of copyFiles) assert.ok(fs.existsSync(path.join(root, file)), `missing ${file}`);
  for (const legacy of [
    '.agents/skills/new-site-workflow/references/copywriting.md',
    '.agents/skills/new-site-workflow/references/copy-voice.md',
  ]) {
    assert.ok(!fs.existsSync(path.join(root, legacy)), `moved copy file should be removed: ${legacy}`);
  }
  for (const profile of PROFILE_IDS) {
    const manifest = profileManifest(profile);
    assert.ok(manifest.skills.includes('site-copy'), `${profile}: missing site-copy in skills`);
    for (const file of copyFiles) {
      assert.ok(manifest.skillFiles.includes(file), `${profile}: unshipped ${file}`);
      if (!file.endsWith('.md')) continue;
      for (const [, href] of fs.readFileSync(path.join(root, file), 'utf8').matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^https?:/.test(href) || href.startsWith('#')) continue;
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), href.split('#')[0]));
        assert.ok(manifest.files.includes(target) || manifest.skillFiles.includes(target), `${profile}: unshipped link ${target} in ${file}`);
      }
    }
  }
});

test('on-demand skill contrast examples ship to applicable profiles with valid links', () => {
  const sharedExamples = [
    '.agents/skills/site-art-direction/examples/art-direction-contrast.md',
    '.agents/skills/new-site-workflow/examples/planning-and-scope-contrast.md',
    '.agents/skills/astro-site-design/examples/composition-and-copy-contrast.md',
  ];
  const emdashOnlyExample = '.agents/skills/emdash-content-modeling/examples/schema-modeling-contrast.md';
  assert.ok(fs.existsSync(path.join(root, emdashOnlyExample)), `missing ${emdashOnlyExample}`);

  for (const file of sharedExamples) {
    assert.ok(fs.existsSync(path.join(root, file)), `missing ${file}`);
  }
  for (const profile of PROFILE_IDS) {
    const manifest = profileManifest(profile);
    for (const file of sharedExamples) {
      assert.ok(manifest.skillFiles.includes(file), `${profile}: unshipped ${file}`);
      for (const [, href] of fs.readFileSync(path.join(root, file), 'utf8').matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^https?:/.test(href) || href.startsWith('#')) continue;
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), href.split('#')[0]));
        assert.ok(manifest.files.includes(target) || manifest.skillFiles.includes(target), `${profile}: unshipped link ${target} in ${file}`);
      }
    }
    if (profile !== 'emdash') {
      assert.ok(!manifest.skillFiles.includes(emdashOnlyExample), `${profile}: EmDash-only example must not ship`);
    }
  }
});

test('browser design review helper ships across profiles outside verification/build', () => {
  const reviewModules = [
    ...fs.readdirSync(path.join(root, 'scripts/lib')).filter((f) => f.startsWith('review-')).map((f) => `scripts/lib/${f}`),
    ...fs.readdirSync(path.join(root, 'scripts/lib/shell')).map((f) => `scripts/lib/shell/${f}`),
    ...fs.readdirSync(path.join(root, 'scripts/lib/overlay')).map((f) => `scripts/lib/overlay/${f}`),
  ];
  assert.ok(reviewModules.length >= 30, `expected modular review files on disk, got ${reviewModules.length}`);
  for (const profile of PROFILE_IDS) {
    const manifest = profileManifest(profile);
    for (const file of ['scripts/design-review.mjs', ...reviewModules, 'scripts/audit-actionability.mjs', 'scripts/inspect-project.mjs']) {
      assert.ok(manifest.files.includes(file), `${profile}: ${file}`);
    }
    assert.ok(manifest.scripts.includes('design:review'), profile);
  }
  assert.equal(pkg.scripts['design:review'], 'node scripts/design-review.mjs');
  for (const name of ['verify:fast', 'verify', 'build', 'prebuild', 'test', 'test:unit']) assert.ok(!pkg.scripts[name].includes('design-review'), name);
});

test('portable artifact lint ships without an OpenDesign runtime or automatic archive scanning', () => {
  for (const profile of PROFILE_IDS) {
    const manifest = profileManifest(profile);
    for (const file of ['scripts/check-artifact.mjs', 'docs/artifact-lint.md']) assert.ok(manifest.files.includes(file), `${profile}: ${file}`);
    assert.ok(manifest.scripts.includes('design:artifact-check'), profile);
    assert.ok(!manifest.checks.includes('design:artifact-check'), profile);
  }
  assert.equal(pkg.scripts['design:artifact-check'], 'node scripts/check-artifact.mjs');
  for (const command of ['verify:fast', 'verify', 'build']) assert.ok(!pkg.scripts[command].includes('design:artifact-check'));
});

test('dependency inventory accounts for every root dependency and versions have a single source', () => {
  const inventory = json('profiles/dependency-inventory.json').packages;
  assert.deepEqual(Object.keys(inventory).sort(), Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).sort());
  for (const profile of PROFILE_IDS) {
    const selected = profilePackages(profile, pkg);
    for (const section of ['dependencies', 'devDependencies']) {
      assert.deepEqual(Object.keys(selected[section]).sort(), Object.keys(inventory).filter(name => inventory[name].section === section && inventory[name].profiles.includes(profile)).sort());
      for (const [name, version] of Object.entries(selected[section])) assert.equal(version, pkg[section][name]);
    }
  }
});

test('Kumo is pinned to the exact version the installed EmDash admin and blocks require', () => {
  // The editorial-order plugin renders inside EmDash's admin. Another version installs a second copy and
  // breaks plugins that peer on EmDash's exact version (the forms plugin), so Kumo moves only with EmDash.
  const pinned = json('package.json').dependencies['@cloudflare/kumo'];
  assert.match(pinned, /^\d+\.\d+\.\d+$/, 'an exact version');
  for (const name of ['@emdash-cms/admin', '@emdash-cms/blocks']) {
    const required = json(`node_modules/${name}/package.json`).dependencies?.['@cloudflare/kumo'];
    assert.equal(pinned, required, `${name} requires @cloudflare/kumo ${required}`);
  }
});

test('transitive overrides are inventoried and reach each profile from the canonical package only', () => {
  const overrides = json('profiles/dependency-inventory.json').overrides;
  assert.deepEqual(Object.keys(overrides).sort(), Object.keys(pkg.overrides ?? {}).sort());
  for (const [name, entry] of Object.entries(overrides)) {
    assert.equal(entry.versionSource, `package.json#/overrides/${name}`);
    assert.ok(entry.reason, name);
    assert.ok(!Object.hasOwn({ ...pkg.dependencies, ...pkg.devDependencies }, name), `${name}: override a direct dependency by changing its pin instead`);
  }
  for (const profile of PROFILE_IDS) {
    const expected = Object.fromEntries(Object.entries(overrides).filter(([, entry]) => entry.profiles.includes(profile)).map(([name]) => [name, pkg.overrides[name]]));
    assert.deepEqual(profilePackages(profile, pkg).overrides ?? {}, expected, profile);
  }
  // With no override in the inventory there is nothing to miss; the check applies again once one returns.
  if (Object.values(overrides).some(entry => entry.profiles.includes('static'))) {
    assert.throws(() => profilePackages('static', { ...pkg, overrides: {} }), /Missing canonical override/);
  }
});

test('native design checks remain available without installing a DESIGN.md exchange tool', () => {
  const lock = json('package-lock.json');
  assert.ok(!Object.keys(lock.packages).some(name => name.endsWith('/@google/design.md')));
  assert.equal(pkg.scripts['design:tokens'], 'node scripts/design-system.mjs');
  for (const command of ['verify:fast', 'verify']) assert.ok(pkg.scripts[command].includes('npm run design:tokens'));
  assert.ok(!pkg.scripts['test:design'].includes('design-interchange'));
  for (const profile of PROFILE_IDS) {
    const manifest = profileManifest(profile);
    const packages = profilePackages(profile, pkg);
    assert.ok(!Object.hasOwn({ ...packages.dependencies, ...packages.devDependencies }, '@google/design.md'), profile);
    assert.ok(!manifest.files.includes('scripts/design-interchange.mjs'), profile);
    for (const command of ['design:check', 'design:export']) {
      assert.ok(!Object.hasOwn(pkg.scripts, command));
      assert.ok(!manifest.scripts.includes(command), profile);
    }
    for (const check of ['check:art-direction', 'design:tokens']) assert.ok(manifest.checks.includes(check), profile);
  }
});

test('shared image preparation ships to all profiles while CMS upload stays EmDash-only', () => {
  for (const profile of PROFILE_IDS) {
    const manifest = profileManifest(profile), packages = profilePackages(profile, pkg);
    assert.ok(manifest.scripts.includes('media:prepare'), profile);
    assert.ok(packages.devDependencies.sharp, profile);
    for (const file of ['scripts/prepare-images.mjs', 'scripts/prepare-image.mjs', 'docs/media-preparation.md']) assert.ok(manifest.files.includes(file), profile);
    assert.equal(manifest.scripts.includes('media:upload'), profile === 'emdash');
    assert.equal(manifest.files.includes('scripts/upload-prepared-media.mjs'), profile === 'emdash');
  }
});

test('source inventory covers the declared surface and shared presentation imports stay inside its allowlist', () => {
  const inventory = json('profiles/file-inventory.json');
  const collect = dir => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? collect(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]);
  const surface = [...collect('src'), ...fs.readdirSync(path.join(root, 'scripts')).filter(f => f.endsWith('.mjs')).map(f => `scripts/${f}`), ...fs.readdirSync(path.join(root, 'tests')).filter(f => f.endsWith('.test.mjs')).map(f => `tests/${f}`)];
  for (const file of surface) assert.ok(inventory.files[file], `Classify new source explicitly: ${file}`);
  for (const file of Object.keys(inventory.files)) assert.ok(fs.existsSync(path.join(root, file)), file);
  const allowed = new Set(profileManifest('static').files);
  for (const file of allowed) {
    assert.equal(inventory.files[file].static, 'copy', file);
    if (!/^src\/.*\.(astro|ts)$/.test(file)) continue;
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    const imports = [...source.matchAll(/\b(?:import|export)\s+(?:[^;'"\n]*?\s+from\s*)?['"]([^'"]+)['"]/g)].map(match => match[1]);
    for (const specifier of imports) {
      assert.ok(!/^(?:emdash|@emdash-cms\/|react)/.test(specifier), `${file}: ${specifier}`);
      if (!specifier.startsWith('.')) continue;
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
      assert.ok([resolved, `${resolved}.ts`, `${resolved}.astro`].some(candidate => allowed.has(candidate)), `${file} imports unshipped ${specifier}`);
    }
  }
});

test('shared form primitive and portable tests ship to all profiles in manifest', () => {
  for (const profile of ['static', 'static-sveltia']) {
    const manifest = profileManifest(profile);
    assert.ok(manifest.files.includes('src/components/Form.astro'), `${profile} must include Form.astro`);
    assert.ok(manifest.files.includes('src/lib/form-transport.ts'), `${profile} must include form-transport.ts`);
    assert.ok(manifest.files.includes('tests/forms-skeletons.test.mjs'), `${profile} must include forms-skeletons.test.mjs`);
    assert.ok(manifest.files.includes('src/components/Tabs.astro'), `${profile} must include Tabs.astro`);
    assert.ok(manifest.files.includes('src/components/ThemeSelect.astro'), `${profile} must include ThemeSelect.astro`);
    assert.ok(manifest.files.includes('src/components/CopyButton.astro'), `${profile} must include CopyButton.astro`);
    assert.ok(manifest.files.includes('src/components/Announcer.astro'), `${profile} must include Announcer.astro`);
    assert.ok(manifest.files.includes('src/lib/capabilities.ts'), `${profile} must include capabilities.ts`);
    assert.ok(manifest.files.includes('src/lib/locale.ts'), `${profile} must include locale.ts`);
    assert.ok(manifest.files.includes('src/lib/theme.ts'), `${profile} must include theme.ts`);
    assert.ok(manifest.files.includes('src/lib/tabs.ts'), `${profile} must include tabs.ts`);
    assert.ok(manifest.files.includes('src/lib/announce.ts'), `${profile} must include announce.ts`);
    assert.ok(manifest.files.includes('src/lib/clipboard.ts'), `${profile} must include clipboard.ts`);
    assert.ok(manifest.files.includes('tests/components-primitives.test.mjs'), `${profile} must include components-primitives.test.mjs`);
    assert.ok(manifest.files.includes('src/components/Heading.astro'), `${profile} must include Heading.astro`);
    assert.ok(manifest.files.includes('src/components/TableOfContents.astro'), `${profile} must include TableOfContents.astro`);
    assert.ok(manifest.files.includes('src/components/Callout.astro'), `${profile} must include Callout.astro`);
    assert.ok(manifest.files.includes('src/components/Steps.astro'), `${profile} must include Steps.astro`);
    assert.ok(manifest.files.includes('src/lib/headings.ts'), `${profile} must include headings.ts`);
    assert.ok(manifest.files.includes('src/lib/toc.ts'), `${profile} must include toc.ts`);
    assert.ok(manifest.files.includes('src/lib/emdash-headings.ts'), `${profile} must include emdash-headings.ts`);
    assert.ok(manifest.files.includes('tests/content-navigation.test.mjs'), `${profile} must include content-navigation.test.mjs`);
  }
});

test('static profile registers baselineFeatures integration and ambient virtual capabilities type', () => {
  const staticAstroConfig = fs.readFileSync(path.join(root, 'profiles/static/project/astro.config.mjs'), 'utf8');
  assert.ok(staticAstroConfig.includes("import baselineFeatures from './scripts/baseline-features-integration.mjs';"), 'Static astro config must import baselineFeatures');
  assert.ok(staticAstroConfig.includes('baselineFeatures()'), 'Static astro config must register baselineFeatures()');

  const staticEnvDts = fs.readFileSync(path.join(root, 'profiles/static/project/src/env.d.ts'), 'utf8');
  assert.ok(staticEnvDts.includes("declare module 'virtual:baseline/capabilities'"), 'Static env.d.ts must declare virtual:baseline/capabilities');
  assert.ok(profileManifest('static').files.includes('scripts/baseline-features-integration.mjs'));
  assert.ok(profileManifest('static-sveltia').files.includes('scripts/baseline-features-integration.mjs'));
});

// Every problem that would break a freshly generated project at import or script
// time: a local import of a file the profile does not ship, a package the
// generated package.json does not declare, or a package script naming a missing file.
function generatedProjectProblems(outputs) {
  const generated = JSON.parse(outputs.get('package.json'));
  const declared = { ...generated.dependencies, ...generated.devDependencies };
  const problems = [];
  for (const [target, bytes] of outputs) {
    // Vendored skill scripts are upstream snapshots with their own runtime, not project modules.
    if (!/\.(?:mjs|js|ts)$/.test(target) || target.startsWith('.agents/')) continue;
    // A real parse: import-like text inside strings (generated Astro sources, test fixtures) is not an import.
    for (const { fileName: specifier } of ts.preProcessFile(bytes.toString('utf8'), true, true).importedFiles) {
      if (/^(?:node:|astro:|virtual:)/.test(specifier) || builtinModules.includes(specifier)) continue;
      if (specifier.startsWith('.')) {
        const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(target), specifier.split(/[?#]/)[0]));
        const candidates = [resolved, `${resolved}.ts`, `${resolved}.mjs`, `${resolved}.js`, resolved.replace(/\.js$/, '.ts'), `${resolved}/index.ts`];
        if (!candidates.some(candidate => outputs.has(candidate))) problems.push(`${target} imports unshipped ${specifier}`);
      } else {
        const name = specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0];
        if (!Object.hasOwn(declared, name)) problems.push(`${target} imports undeclared package ${name}`);
      }
    }
  }
  for (const [name, command] of Object.entries(generated.scripts)) {
    for (const [file] of command.matchAll(/(?:scripts|tests)\/[\w./-]+\.mjs/g)) if (!outputs.has(file)) problems.push(`package script ${name} runs unshipped ${file}`);
  }
  return problems;
}

test('generated profiles are closed: every import, package and script target ships with the profile', async () => {
  assert.deepEqual(GENERATED_PROFILE_IDS, ['static', 'static-sveltia']);
  for (const profile of GENERATED_PROFILE_IDS) {
    // The generator's own plan, so this covers overrides and the generated package.json. Nothing is written.
    const { outputs } = await planProfile({ profile, out: path.join(os.tmpdir(), `baseline-closure-${process.pid}-${profile}`) });
    assert.deepEqual(generatedProjectProblems(outputs), [], profile);
    const managed = JSON.parse(outputs.get('.baseline/managed-files.json')).files;
    for (const [target, record] of Object.entries(managed)) if (record.source) assert.equal(record.ownership, ownershipOf(target), target);

    // The check must see each kind of leak, including a CMS dependency in a shipped script.
    const leaking = new Map(outputs);
    leaking.set('scripts/leak.mjs', Buffer.from("import './not-shipped.mjs';\nimport { getEmDashEntry } from 'emdash';\nconst text = \"import x from './only-a-string.mjs'\";\nawait import('@emdash-cms/auth/tokens');\n"));
    leaking.set('package.json', Buffer.from(JSON.stringify({ ...JSON.parse(outputs.get('package.json')), scripts: { broken: 'node scripts/removed.mjs' } })));
    assert.deepEqual(generatedProjectProblems(leaking), [
      'scripts/leak.mjs imports unshipped ./not-shipped.mjs',
      'scripts/leak.mjs imports undeclared package emdash',
      'scripts/leak.mjs imports undeclared package @emdash-cms/auth',
      'package script broken runs unshipped scripts/removed.mjs',
    ]);
  }
});

test('ownership keeps content, settings, routes and the site wrapper with the site', () => {
  for (const [target, ownership] of [
    ['src/styles/global.css', 'client-calibrated'], ['src/layouts/Base.astro', 'client'], ['src/layouts/SiteShell.astro', 'shared'],
    ['src/content/posts/welcome.md', 'client'], ['src/config/site.ts', 'client'], ['public/admin/config.yml', 'client'],
    ['src/pages/index.astro', 'client'], ['src/pages/posts/[...id].astro', 'client'], ['src/pages/_styleguide.astro', 'shared'],
    ['src/components/Card.astro', 'shared'], ['scripts/design-system.mjs', 'shared'], ['AGENTS.md', 'shared'],
  ]) assert.equal(ownershipOf(target), ownership, target);
});

test('CMS roundtrip audit script is classified emdash-only and distributed via site:files only on EmDash sites', () => {
  const inventory = json('profiles/file-inventory.json');
  assert.deepEqual(inventory.files['scripts/cms-roundtrip.mjs'], {
    disposition: 'emdash-only',
    static: 'omit-until-explicitly-allowlisted',
  });
  const emdashTargets = candidates(inventory, 'emdash').map(entry => entry.target);
  assert.ok(emdashTargets.includes('scripts/cms-roundtrip.mjs'));
  assert.ok(emdashTargets.includes('scripts/cms-admin-metadata.mjs'));
  for (const profile of GENERATED_PROFILE_IDS) {
    assert.ok(!candidates(inventory, profile).some(entry => entry.target === 'scripts/cms-roundtrip.mjs'), profile);
    assert.ok(!profileManifest(profile).files.includes('scripts/cms-roundtrip.mjs'), profile);
  }
});
