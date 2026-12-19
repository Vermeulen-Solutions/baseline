import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  patchInterludeComponent,
  patchInterludeConfig,
  patchInterludeForWorkers,
  setupImpression,
} from '../scripts/setup-impression.mjs';

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeInterludeFixture(root) {
  fs.mkdirSync(path.join(root, 'src/lib/interlude'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src/components'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src/transitions'), { recursive: true });
  fs.writeFileSync(path.join(root, 'LICENSE'), 'MIT', 'utf8');
  fs.writeFileSync(path.join(root, 'src/lib/interlude/core.ts'), 'export const core = true;\n', 'utf8');
  fs.writeFileSync(path.join(root, 'src/lib/interlude/webgl.ts'), 'export const webgl = true;\n', 'utf8');
  fs.writeFileSync(path.join(root, 'src/lib/interlude/helpers.ts'), 'context.root.append(el);\n', 'utf8');
  fs.writeFileSync(path.join(root, 'src/lib/interlude/old-page.ts'), 'kept.append(x);\ncopy.append(y);\n', 'utf8');
  fs.writeFileSync(path.join(root, 'src/lib/interlude/media.ts'), 'export function mediaReady(scope: ParentNode = document) {}\n', 'utf8');
  fs.writeFileSync(
    path.join(root, 'src/components/Interlude.astro'),
    '<div data-interlude></div>\n<style is:global>\n.interlude { position: fixed; }\n</style>\n<script>\n  startInterlude();\n</script>\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(root, 'src/interlude.config.ts'),
    "export default { defaultTransition: 'peel' };\n",
    'utf8',
  );
  fs.writeFileSync(path.join(root, 'src/transitions/curtain.ts'), 'export const curtain = 1;\n', 'utf8');
  fs.writeFileSync(path.join(root, 'src/transitions/wipe.ts'), 'export const wipe = 1;\n', 'utf8');
  fs.writeFileSync(path.join(root, 'src/transitions/columns.ts'), 'export const columns = 1;\n', 'utf8');
}

test('dry run plans files without writing to disk', () => {
  const target = makeTempDir('impression-dry-');
  try {
    const res = setupImpression({ target });
    assert.equal(res.apply, false);
    assert.deepEqual(
      res.actions.map((a) => `${a.action}:${a.path}`),
      ['write:src/components/SmoothScroll.astro', 'write:src/components/PinnedScene.astro'],
    );
    assert.equal(fs.existsSync(path.join(target, 'src/components/SmoothScroll.astro')), false);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('apply writes SmoothScroll and CSS-only PinnedScene safely and skips existing without --force', () => {
  const target = makeTempDir('impression-apply-');
  try {
    const first = setupImpression({ target, apply: true });
    assert.equal(first.actions.filter((a) => a.action === 'write').length, 2);

    const smooth = fs.readFileSync(path.join(target, 'src/components/SmoothScroll.astro'), 'utf8');
    assert.match(smooth, /emdash-toolbar/);
    assert.match(smooth, /has\('_edit'\)/);
    assert.match(smooth, /interlude:idle/);
    assert.match(smooth, /prefers-reduced-motion: reduce/);
    assert.match(smooth, /if \(reducedMotion\.matches\) return;/);

    const scene = fs.readFileSync(path.join(target, 'src/components/PinnedScene.astro'), 'utf8');
    assert.match(scene, /@layer components/);
    assert.match(scene, /@supports \(animation-timeline: view\(\)\)/);
    assert.match(scene, /var\(--color-page,/);
    assert.doesNotMatch(scene, /var\(--color-background,/);
    assert.match(scene, /animation-range:\s*contain 0% contain 26%/);
    assert.match(scene, /animation-range:\s*contain 28% contain 54%/);
    assert.match(scene, /animation-name:\s*impression-plate-last/);
    assert.match(scene, /contain 56% contain 74%/);
    assert.doesNotMatch(scene, /\banimation:\s+/);

    const second = setupImpression({ target, apply: true });
    assert.deepEqual(
      second.actions.map((a) => a.action),
      ['skip-existing', 'skip-existing'],
    );
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('interlude copy excludes webgl.ts, copies selected transition, and patches config and CSS layer', () => {
  const target = makeTempDir('impression-int-target-');
  const src = makeTempDir('impression-int-src-');
  try {
    makeInterludeFixture(src);
    setupImpression({
      target,
      interludeSrc: src,
      transition: 'columns',
      withScene: false,
      apply: true,
    });

    assert.equal(fs.existsSync(path.join(target, 'src/components/PinnedScene.astro')), false);
    assert.equal(fs.existsSync(path.join(target, 'src/lib/interlude/core.ts')), true);
    assert.equal(fs.existsSync(path.join(target, 'src/lib/interlude/webgl.ts')), false);
    assert.equal(fs.existsSync(path.join(target, 'src/lib/interlude/LICENSE')), true);
    assert.equal(fs.existsSync(path.join(target, 'src/transitions/curtain.ts')), true);
    assert.equal(fs.existsSync(path.join(target, 'src/transitions/wipe.ts')), true);
    assert.equal(fs.existsSync(path.join(target, 'src/transitions/columns.ts')), true);

    const cfg = fs.readFileSync(path.join(target, 'src/interlude.config.ts'), 'utf8');
    assert.match(cfg, /defaultTransition:\s*'columns'/);

    const comp = fs.readFileSync(path.join(target, 'src/components/Interlude.astro'), 'utf8');
    assert.match(comp, /<style is:global>\s*@layer components\s*\{/);
    assert.match(comp, /has\('_edit'\)/);
    assert.match(comp, /emdash-toolbar/);
    assert.equal(patchInterludeComponent(comp), comp);

    assert.match(fs.readFileSync(path.join(target, 'src/lib/interlude/helpers.ts'), 'utf8'), /context\.root\.appendChild\(el\)/);
    const oldPage = fs.readFileSync(path.join(target, 'src/lib/interlude/old-page.ts'), 'utf8');
    assert.match(oldPage, /kept\.appendChild\(x\)/);
    assert.match(oldPage, /copy\.appendChild\(y\)/);
    assert.match(fs.readFileSync(path.join(target, 'src/lib/interlude/media.ts'), 'utf8'), /HTMLElement \| Document/);
    assert.equal(patchInterludeForWorkers('other.ts', 'x.append(y)'), 'x.append(y)');
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
    fs.rmSync(src, { recursive: true, force: true });
  }
});

test('rejects invalid transition names and missing requested transitions', () => {
  const target = makeTempDir('impression-err-');
  const src = makeTempDir('impression-err-src-');
  try {
    makeInterludeFixture(src);
    assert.throws(() => setupImpression({ target, transition: '../evil' }), /Invalid transition name/);
    assert.throws(() => patchInterludeConfig("defaultTransition: 'peel'", 'bad/name'), /Invalid transition name/);
    assert.throws(
      () => setupImpression({ target, interludeSrc: src, transition: 'missing-fx' }),
      /Requested transition not found/,
    );
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
    fs.rmSync(src, { recursive: true, force: true });
  }
});
