import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { detectMotionTier, IMPRESSION_CADENCES, selectLayouts } from '../scripts/design-layout.mjs';
import { siteFrames } from '../scripts/lib/layout-grammars/frame-sites.mjs';
import { styles } from '../scripts/lib/layout-grammars/catalogue.mjs';
import { patterns } from '../scripts/lib/layout-grammars/story-sequence.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const cli = path.join(root, 'scripts', 'design-layout.mjs');

function assertValidGridAreasMatrix(matrix, label, expectedCols = null) {
  const rows = matrix.split('/');
  assert.ok(rows.length >= 1, `${label}: empty matrix`);
  const cols = expectedCols ?? rows[0].length;
  assert.ok(cols >= 1, `${label}: zero columns`);
  const bounds = new Map();
  const cells = [];
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    assert.equal(row.length, cols, `${label}: row ${r} ("${row}") must have length ${cols}`);
    assert.match(row, /^[TCNWSDAL.]+$/, `${label}: invalid slot character in "${row}"`);
    cells.push(row.split(''));
    for (let c = 0; c < row.length; c += 1) {
      const ch = row[c];
      if (ch === '.') continue;
      const b = bounds.get(ch) || { r0: r, r1: r, c0: c, c1: c, count: 0 };
      b.r0 = Math.min(b.r0, r);
      b.r1 = Math.max(b.r1, r);
      b.c0 = Math.min(b.c0, c);
      b.c1 = Math.max(b.c1, c);
      b.count += 1;
      bounds.set(ch, b);
    }
  }
  for (const [ch, b] of bounds.entries()) {
    const rectArea = (b.r1 - b.r0 + 1) * (b.c1 - b.c0 + 1);
    assert.equal(b.count, rectArea, `${label}: slot "${ch}" must form a single CSS Grid rectangle in "${matrix}"`);
  }
}

test('selectLayouts returns paired desktop and phone grids for site openings and non-repeating middle sequences', () => {
  const result = selectLayouts({ kind: 'place', media: 'photo', count: 3, seed: 7 });
  assert.equal(result.openings.length, 3);
  for (const op of result.openings) {
    assert.ok(op.desktop.columns && op.desktop.areas && op.desktop.rows);
    assert.ok(op.phone.columns && op.phone.areas && op.phone.rows);
    assert.match(op.desktop.areas, /^"[A-Z. ]+"/);
    assert.match(op.phone.areas, /^"[A-Z. ]+"/);
  }
  assert.equal(result.sequence.length, 5);
  const patternIds = result.sequence.map((s) => s.pattern);
  assert.equal(new Set(patternIds).size, patternIds.length, 'section sequence must not repeat patterns');
});

test('selectLayouts honors --avoid exclusion and deterministic seed ordering', () => {
  const first = selectLayouts({ kind: 'place', media: 'photo', count: 2, seed: 7 });
  const second = selectLayouts({ kind: 'place', media: 'photo', count: 2, seed: 7 });
  assert.deepEqual(first.openings.map((o) => o.id), second.openings.map((o) => o.id));

  const avoidedId = first.openings[0].id;
  const afterAvoid = selectLayouts({ kind: 'place', media: 'photo', count: 2, avoid: [avoidedId], seed: 7 });
  assert.ok(!afterAvoid.openings.some((o) => o.id === avoidedId));
});

test('selectLayouts handles dashboard frames and rejects --media for dashboards', () => {
  const dash = selectLayouts({ kind: 'dashboard', count: 3, seed: 3 });
  assert.equal(dash.openings.length, 3);
  assert.equal(dash.sequence.length, 0);
  for (const op of dash.openings) {
    assert.ok(['workspace', 'operations'].includes(op.family));
    assert.ok(op.desktop.areas && op.phone.areas);
  }
  assert.throws(() => selectLayouts({ kind: 'dashboard', media: 'data' }), /--media/);
});

test('design-layout CLI supports --json, --list-parts, and exits non-zero on invalid args', () => {
  const jsonRun = spawnSync(process.execPath, [cli, '--kind', 'portfolio', '--media', 'work', '--count', '2', '--seed', '5', '--json'], { encoding: 'utf8' });
  assert.equal(jsonRun.status, 0, jsonRun.stderr);
  const parsed = JSON.parse(jsonRun.stdout);
  assert.equal(parsed.openings.length, 2);
  assert.equal(parsed.sequence.length, 5);

  const listRun = spawnSync(process.execPath, [cli, '--list-parts'], { encoding: 'utf8' });
  assert.equal(listRun.status, 0, listRun.stderr);
  assert.match(listRun.stdout, /wide:/);
  assert.match(listRun.stdout, /finish:/);

  const badRun = spawnSync(process.execPath, [cli, '--kind', 'invalid'], { encoding: 'utf8' });
  assert.equal(badRun.status, 1);
  assert.match(badRun.stderr, /Invalid --kind/);
});

test('cover scenes, borderless showcase frames, and 52 story patterns form valid CSS Grid rectangles', () => {
  for (const coverId of ['horizon', 'macro', 'spectrum', 'habitat']) {
    assert.ok(Object.hasOwn(siteFrames, coverId), `cover scene "${coverId}" must be wired into siteFrames`);
    assert.ok(styles.some((s) => s.id === coverId), `cover scene "${coverId}" must exist in styles.json`);
  }
  for (const showcaseId of [
    'stage-hud',
    'z-sandwich',
    'asymmetric-diptych',
    'dark-field',
    'editorial-bleed',
    'kinetic-index',
  ]) {
    assert.ok(Object.hasOwn(siteFrames, showcaseId), `showcase frame "${showcaseId}" must exist in siteFrames`);
    assert.ok(styles.some((s) => s.id === showcaseId), `showcase frame "${showcaseId}" must exist in styles.json`);
    assert.match(siteFrames[showcaseId].cue, /without 1px cell borders/);
    assertValidGridAreasMatrix(siteFrames[showcaseId].wide[1], `frame:${showcaseId}:wide`);
    assertValidGridAreasMatrix(siteFrames[showcaseId].narrow[1], `frame:${showcaseId}:narrow`);
  }
  assert.match(siteFrames.showcase.cue, /without 1px cell borders/);

  const entries = Object.entries(patterns);
  assert.equal(entries.length, 52, '40 original + 12 showcase patterns');
  for (const part of ['stage', 'diptych', 'index', 'curtain']) {
    const matching = entries.filter(([, [p]]) => p === part);
    assert.equal(matching.length, 3, `part "${part}" must have 3 patterns`);
    for (const [id, [, , wide, phone]] of matching) {
      assertValidGridAreasMatrix(wide, `pattern:${id}:wide`, 6);
      assertValidGridAreasMatrix(phone, `pattern:${id}:phone`);
    }
  }
});

test('--tier impression ranks showcase frames first, excludes brochure/character frames, deals 5 cadences, and auto-detects AGENTS.md Motion Tier', () => {
  // Root Baseline AGENTS.md has no client Art Direction Record Motion Tier bullet.
  assert.equal(detectMotionTier(path.join(root, 'AGENTS.md')), null);

  const seenCadences = new Set();
  for (let seed = 0; seed < 5; seed += 1) {
    const res = selectLayouts({ kind: 'portfolio', tier: 'impression', count: 6, seed });
    assert.equal(res.tier, 'impression');
    assert.equal(res.openings.length, 6);
    for (const op of res.openings) {
      assert.notEqual(op.family, 'character');
      assert.ok(!['calendar', 'dispatch', 'sampler', 'foldout'].includes(op.id));
    }
    const parts = res.sequence.map((s) => s.part);
    seenCadences.add(parts.join(','));
    assert.ok(parts.includes('stage'), `cadence ${parts} must include stage`);
    assert.ok(parts.some((p) => ['diptych', 'spread', 'index'].includes(p)), `cadence ${parts} must include diptych/spread/index`);
    assert.equal(parts.at(-1), 'curtain', `cadence ${parts} must close with curtain`);
    assert.ok(!parts.includes('rows'), `cadence ${parts} must have zero rows <dl> dumps`);
    assert.equal(res.sequence.at(-1).mirror, false, 'curtain section must never mirror');
  }
  assert.equal(seenCadences.size, IMPRESSION_CADENCES.length, '5 consecutive seeds deal all 5 distinct showcase cadences');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-layout-tier-'));
  try {
    fs.writeFileSync(
      path.join(tmpDir, 'AGENTS.md'),
      '# Site Rules\n\n## Art Direction Record\n- **Aesthetic Lane:** Atelier & Craft\n- **Motion Tier:** `impression`\n',
      'utf8',
    );
    const autoRes = selectLayouts({ kind: 'site', media: 'photo', seed: 2, cwd: tmpDir });
    assert.equal(autoRes.tier, 'impression');
    assert.equal(autoRes.sequence.at(-1).part, 'curtain');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
