import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { selectLayouts } from '../scripts/design-layout.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const cli = path.join(root, 'scripts', 'design-layout.mjs');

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
