import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { assessMergeReadiness } from '../scripts/check-merge-readiness.mjs';

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function initRepo(dir) {
  git(dir, 'init', '-b', 'main');
  git(dir, 'config', 'user.email', 'test@example.test');
  git(dir, 'config', 'user.name', 'Test User');
}

test('assessMergeReadiness reports Pass on clean non-conflicting branch and Unknown for skipped remote checks', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'baseline-pr-pass-'));
  try {
    initRepo(dir);
    await writeFile(path.join(dir, 'README.md'), 'init\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'init');

    git(dir, 'checkout', '-b', 'feat/clean');
    await writeFile(path.join(dir, 'README.md'), 'updated\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'update readme');

    const report = assessMergeReadiness({ cwd: dir, base: 'main', checkGh: false });
    assert.equal(report.status, 'Pass');
    assert.equal(report.branch, 'feat/clean');
    assert.equal(report.checks.find(c => c.id === 'working-tree').status, 'Pass');
    assert.equal(report.checks.find(c => c.id === 'artifact-paths').status, 'Pass');
    assert.equal(report.checks.find(c => c.id === 'branch-freshness').status, 'Pass');
    assert.equal(report.checks.find(c => c.id === 'remote-pr').status, 'Unknown');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('assessMergeReadiness fails on dirty tree, scratch paths, conflicts and missing standards change note', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'baseline-pr-fail-'));
  try {
    initRepo(dir);
    await mkdir(path.join(dir, 'scripts'), { recursive: true });
    await mkdir(path.join(dir, 'src'), { recursive: true });
    await writeFile(path.join(dir, 'scripts', 'standards-changes.mjs'), '// marker\n');
    await writeFile(path.join(dir, 'src', 'index.astro'), 'before\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'base');

    // Advance main with a conflicting edit
    await writeFile(path.join(dir, 'src', 'index.astro'), 'main-version\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'main change');

    git(dir, 'checkout', '-b', 'feat/dirty', 'HEAD~1');
    await mkdir(path.join(dir, 'audit', 'look'), { recursive: true });
    await writeFile(path.join(dir, 'audit', 'look', 'shot.png'), 'png');
    await writeFile(path.join(dir, 'src', 'index.astro'), 'feature-version\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'feature change');

    // Uncommitted edit
    await writeFile(path.join(dir, 'untracked.txt'), 'temp');

    const report = assessMergeReadiness({ cwd: dir, base: 'main', checkGh: false });
    assert.equal(report.status, 'Fail');
    assert.equal(report.checks.find(c => c.id === 'working-tree').status, 'Fail');
    assert.equal(report.checks.find(c => c.id === 'artifact-paths').status, 'Fail');
    assert.equal(report.checks.find(c => c.id === 'branch-freshness').status, 'Fail');
    assert.equal(report.checks.find(c => c.id === 'standards-change-note').status, 'Fail');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('assessMergeReadiness treats downstream client checkouts cleanly without standards-change-note or visual-concepts failure', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'baseline-pr-client-'));
  try {
    initRepo(dir);
    await mkdir(path.join(dir, 'scripts'), { recursive: true });
    await writeFile(path.join(dir, 'scripts', 'standards-changes.mjs'), '// shipped\n');
    await writeFile(path.join(dir, 'README.md'), 'init\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'base');

    git(dir, 'checkout', '-b', 'feat/client-site');
    await mkdir(path.join(dir, 'src'), { recursive: true });
    await mkdir(path.join(dir, 'audit', 'visual-concepts', 'round-1'), { recursive: true });
    await writeFile(path.join(dir, 'PRODUCT.md'), '# Client Brief\n');
    await writeFile(path.join(dir, 'src', 'index.astro'), '<h1>Hello</h1>\n');
    await writeFile(path.join(dir, 'audit', 'visual-concepts', 'round-1', 'index.html'), '<h1>Concept</h1>\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'client site');

    const report = assessMergeReadiness({ cwd: dir, base: 'main', checkGh: false });
    assert.equal(report.status, 'Pass', JSON.stringify(report.checks));
    assert.equal(report.checks.find(c => c.id === 'artifact-paths').status, 'Pass');
    assert.equal(report.checks.find(c => c.id === 'standards-change-note').status, 'Pass');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('assessMergeReadiness skips standards-change-note for maintainer-only baseline-review-loop edits', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'baseline-pr-maintainer-'));
  try {
    initRepo(dir);
    await writeFile(path.join(dir, 'README.md'), 'init\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'base');

    git(dir, 'checkout', '-b', 'feat/maintainer-skill');
    await mkdir(path.join(dir, '.agents', 'skills', 'baseline-review-loop'), { recursive: true });
    await writeFile(path.join(dir, '.agents', 'skills', 'baseline-review-loop', 'SKILL.md'), '# Maintainer harness\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'edit maintainer skill only');

    const report = assessMergeReadiness({ cwd: dir, base: 'main', checkGh: false });
    assert.equal(report.status, 'Pass', JSON.stringify(report.checks));
    assert.equal(report.checks.find(c => c.id === 'standards-change-note').status, 'Pass');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
