// Files Baseline has retired, with the commit that retired them and how to remove them from a site
// (found in a site that still mounted the development Tweaks panel a month after its removal:
// the component only rendered on the dev server, but it showed up in every local capture and
// audit). Bounded sync never deletes files, so an older site keeps them until someone removes them.
// `update:plan` reports them for any site regardless of --since, and `doctor` warns about them.
//
// Each entry: commit (short SHA), date, title, paths (files that should no longer exist), mounts
// (a file and the text that shows the retired code is still wired in), dependencies (package
// names), and removal (what to do). A package script whose command names a retired path is
// reported too. Add an entry whenever a commit deletes a file that generated or copied sites have.
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

export const RETIRED = Object.freeze([
  {
    commit: 'adc6c203',
    date: '2026-10-17',
    title: 'Development Tweaks panel (Dev HUD)',
    paths: [
      'src/components/TweaksBar.astro',
      'src/utils/clipboard.mjs',
      'src/utils/design-tweaks.mjs',
      'src/utils/emdash-ownership.mjs',
      'src/utils/grid-guide.ts',
      'src/utils/ownership-inspector.ts',
      'src/utils/reference-image.mjs',
      'src/utils/reference-overlay.ts',
      'src/utils/token-catalog.generated.mjs',
      'scripts/check-token-calibration.mjs',
      'scripts/generate-token-catalog.mjs',
      'scripts/token-catalog-overrides.mjs',
      'playwright.dev-tools.config.mjs',
      'tests/clipboard.test.mjs',
      'tests/dev-hud.test.mjs',
      'tests/token-calibration.test.mjs',
      'tests/dev-tools/hud.spec.mjs',
      'tests/dev-tools/setup.mjs',
      'docs/dev-hud.md',
      'docs/images/design-tweaks.png',
      'docs/images/grid-guide.jpg',
      'docs/images/ownership-inspector.png',
      'docs/images/reference-overlay.png',
    ],
    mounts: [
      { file: 'src/layouts/Base.astro', text: 'TweaksBar' },
      { file: 'src/components/dev/Styleguide.astro', text: 'TweaksBar' },
    ],
    dependencies: [],
    removal: 'Delete the files, the TweaksBar import and its {import.meta.env.DEV && <TweaksBar />} mount in each file listed, and the package scripts that run them (tokens:generate, check:token-calibration, test:dev-hud) with their test-tier entries. npm run design:tokens replaces the token catalog; keep check:dev-tools.',
  },
  {
    commit: 'a124d860',
    date: '2026-10-20',
    title: 'StructuredData component',
    paths: ['src/components/StructuredData.astro'],
    mounts: [{ file: 'src/layouts/Base.astro', text: 'StructuredData' }],
    dependencies: [],
    removal: 'JSON-LD moved to the baseline-metadata plugin (src/plugins/baseline-metadata); a site with both emits its graphs twice. Once the site has adopted the plugin, delete the component and its import and mount in Base.astro. A site that has not adopted the plugin keeps the component until it does.',
  },
  {
    commit: '0be2eb28',
    date: '2026-10-25',
    title: 'DESIGN.md bridge (design:check, design:export)',
    paths: ['scripts/design-interchange.mjs', 'tests/design-interchange.test.mjs'],
    mounts: [],
    dependencies: ['@google/design.md'],
    removal: 'Uninstall @google/design.md, remove design:check, design:export, scripts/design-interchange.mjs and its test, and keep any site-owned DESIGN.md references.',
  },
  {
    commit: '0f970fc',
    date: '2026-11-18',
    title: 'PROJECT.example.md (one brief: PRODUCT.md)',
    paths: ['PROJECT.example.md'],
    mounts: [],
    dependencies: [],
    removal: 'Delete PROJECT.example.md; PRODUCT.example.md replaces it. A filled PROJECT.md is not retired automatically: merge it into PRODUCT.md following "One brief" in docs/project-context.md, then delete it and update the link in AGENTS.md.',
  },
  {
    commit: '01ef56ce',
    date: '2026-12-15',
    title: 'CMSPartnersPanel wrapper',
    paths: ['src/components/CMSPartnersPanel.astro'],
    mounts: [],
    dependencies: [],
    removal: 'Delete src/components/CMSPartnersPanel.astro and query your own collection directly with getEmDashCollection(), passing entries through partnersFromEntries (src/lib/partners.ts) into <PartnersPanel /> as documented in docs/reusable-public-patterns.md.',
  },
  {
    commit: '93ed0bb4',
    date: '2026-10-16',
    title: 'Legacy media organizer (media:organize)',
    paths: ['scripts/organize-media.mjs'],
    mounts: [],
    dependencies: [],
    removal: 'Delete scripts/organize-media.mjs and remove the "media:organize" script from package.json. Use the WordPress importer or npm run media:migrate-wp instead.',
  },
  {
    commit: '8cfb3cc',
    date: '2026-12-17',
    title: 'External design canvas skills and helpers (OpenDesign, OpenPencil, Penpot, Brilliant)',
    paths: [
      'scripts/canvas-kit.mjs',
      'scripts/opendesign-comments.mjs',
      'scripts/canvas-board-check.mjs',
      'docs/canvas-kit.md',
      'docs/opendesign-onboarding.md',
      'docs/openpencil-onboarding.md',
      'docs/penpot-onboarding.md',
      'docs/brilliant-onboarding.md',
      'tests/canvas-kit.test.mjs',
      'tests/opendesign-comments.test.mjs',
      'tests/canvas-board-check.test.mjs',
      '.agents/skills/opendesign-site-design/SKILL.md',
      '.agents/skills/openpencil-site-design/SKILL.md',
      '.agents/skills/penpot-site-design/SKILL.md',
      '.agents/skills/brilliant-site-design/SKILL.md',
    ],
    mounts: [],
    dependencies: [],
    removal: 'Delete the retired external canvas skills, onboarding docs, canvas scripts/tests and their package.json scripts ("design:canvas-kit", "design:comments", "design:canvas-check"); use npm run design:review for browser-native design review instead.',
  },
  {
    commit: '234ad94c',
    date: '2026-12-28',
    title: 'Monolithic Studio Shell client, CSS, and design-review test files',
    paths: [
      'scripts/lib/review-shell-client.js',
      'scripts/lib/review-shell.css',
      'tests/design-review.test.mjs',
    ],
    mounts: [],
    dependencies: [],
    removal: 'Copy the modularized Studio Shell files (scripts/lib/review-http.mjs, scripts/lib/review-cli.mjs, scripts/lib/shell/*, scripts/lib/overlay/*) via npm run site:files -- --site <path> --apply, then delete the retired scripts/lib/review-shell-client.js, scripts/lib/review-shell.css, and (if present) tests/design-review.test.mjs monoliths.',
  },
]);

const readText = file => { try { return statSync(file).isFile() ? readFileSync(file, 'utf8') : null; } catch { return null; } };

// Everything retired that a site still has: files, mounts, package scripts and dependencies.
// Read-only. Returns [{ commit, title, kind, path, note }] in list order.
export function findRetired(site, retired = RETIRED) {
  const found = [];
  let pkg = null;
  try { pkg = JSON.parse(readText(path.join(site, 'package.json')) ?? 'null'); } catch {}
  for (const entry of retired) {
    const add = (kind, where, note) => found.push({ commit: entry.commit, title: entry.title, kind, path: where, note });
    for (const file of entry.paths) if (existsSync(path.join(site, file))) add('file', file);
    for (const { file, text } of entry.mounts) if (readText(path.join(site, file))?.includes(text)) add('mount', file, `still refers to ${text}`);
    for (const [name, command] of Object.entries(pkg?.scripts ?? {})) {
      const named = entry.paths.find(file => String(command).includes(file));
      if (named) add('script', 'package.json', `script "${name}" runs ${named}`);
    }
    for (const dep of entry.dependencies) if (pkg?.dependencies?.[dep] || pkg?.devDependencies?.[dep]) add('dependency', 'package.json', `depends on ${dep}`);
  }
  return found;
}

export const removalFor = commit => RETIRED.find(entry => entry.commit === commit)?.removal ?? '';
