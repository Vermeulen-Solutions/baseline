import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkBranchScope, globToRegExp } from '../scripts/check-branch-scope.mjs';

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

test('globToRegExp matches nested directories, single segments and wildcards', () => {
  const nested = globToRegExp('src/pages/**');
  assert.equal(nested.test('src/pages/about.astro'), true);
  assert.equal(nested.test('src/pages/blog/post.astro'), true);
  assert.equal(nested.test('src/styles/global.css'), false);

  const single = globToRegExp('src/components/*.astro');
  assert.equal(single.test('src/components/Card.astro'), true);
  assert.equal(single.test('src/components/nested/Card.astro'), false);
});

test('checkBranchScope passes within allowed globs and rejects out-of-scope edits', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'baseline-scope-'));
  try {
    git(dir, 'init', '-b', 'main');
    git(dir, 'config', 'user.email', 'test@example.test');
    git(dir, 'config', 'user.name', 'Test User');
    await mkdir(path.join(dir, 'src', 'pages'), { recursive: true });
    await mkdir(path.join(dir, 'src', 'styles'), { recursive: true });
    await writeFile(path.join(dir, 'src', 'pages', 'index.astro'), 'home\n');
    await writeFile(path.join(dir, 'src', 'styles', 'global.css'), 'css\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'base');

    git(dir, 'checkout', '-b', 'worker/about');
    await writeFile(path.join(dir, 'src', 'pages', 'about.astro'), 'about\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'add about');

    const ok = checkBranchScope({ cwd: dir, base: 'main', head: 'HEAD', allow: ['src/pages/**'] });
    assert.equal(ok.status, 'Pass');
    assert.deepEqual(ok.allowed, ['src/pages/about.astro']);
    assert.deepEqual(ok.violations, []);

    await writeFile(path.join(dir, 'src', 'styles', 'global.css'), 'edited\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'touch shared css');

    const fail = checkBranchScope({ cwd: dir, base: 'main', head: 'HEAD', allow: ['src/pages/**'] });
    assert.equal(fail.status, 'Fail');
    assert.deepEqual(fail.violations, ['src/styles/global.css']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
