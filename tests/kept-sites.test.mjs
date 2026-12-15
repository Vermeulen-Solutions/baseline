import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { auditSite } from '../scripts/audit-site.mjs';
import { validateReport } from '../scripts/audit-report.mjs';
import { plan } from '../scripts/site-files.mjs';
import { planUpdate } from '../scripts/update-plan.mjs';

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
const KEPT_ROOT = path.join(REPO_ROOT, 'tests', 'fixtures', 'kept-sites');

const lfHash = bytes => {
  const normalized = bytes.includes(0) ? bytes : Buffer.from(bytes.toString('utf8').replaceAll('\r\n', '\n'));
  return createHash('sha256').update(normalized).digest('hex');
};

function collectFiles(dir, base = dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...collectFiles(full, base));
    else if (entry.name !== 'manifest.sha256.json') {
      files.push(path.relative(base, full).replaceAll('\\', '/'));
    }
  }
  return files.sort();
}

function treeDigests(dir) {
  return collectFiles(dir).map(rel => [rel, lfHash(fs.readFileSync(path.join(dir, rel)))]);
}

test('kept-site corpus preserves manifest checksums and remains readable to audit, site:files and update:plan', () => {
  const fixtureDir = path.join(KEPT_ROOT, 'standards-0.1-static');
  const manifest = JSON.parse(fs.readFileSync(path.join(fixtureDir, 'manifest.sha256.json'), 'utf8'));
  const actualFiles = collectFiles(fixtureDir);
  assert.deepEqual(actualFiles, Object.keys(manifest.files).sort(), 'kept-site fixture files must exactly match manifest.sha256.json');
  for (const rel of actualFiles) {
    assert.equal(lfHash(fs.readFileSync(path.join(fixtureDir, rel))), manifest.files[rel], `kept-site digest mismatch for ${rel}`);
  }

  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-kept-site-'));
  try {
    fs.cpSync(fixtureDir, copy, { recursive: true });
    const before = treeDigests(copy);

    const report = auditSite({ root: copy });
    assert.equal(report.schemaVersion, 3);
    assert.deepEqual(validateReport(report), []);
    assert.deepEqual(treeDigests(copy), before, 'auditSite must not mutate the kept-site copy');

    const filesPlan = plan(copy);
    assert.equal(filesPlan.platform, 'static');
    const byTarget = Object.fromEntries(filesPlan.entries.map(entry => [entry.target, entry.status]));
    assert.equal(byTarget['src/components/Form.astro'], 'blocked');
    assert.equal(byTarget['src/lib/consent.ts'], 'behind');
    assert.deepEqual(treeDigests(copy), before, 'plan() must be read-only');

    const recentCommits = execFileSync('git', ['-C', REPO_ROOT, 'rev-list', '--max-count=2', 'HEAD'], { encoding: 'utf8' })
      .trim()
      .split(/\r?\n/)
      .filter(Boolean);
    const since = recentCommits[1] ?? recentCommits[0];
    const update = planUpdate({ repo: REPO_ROOT, site: copy, since, to: 'HEAD' });
    assert.equal(update.site, path.resolve(copy));
    assert.ok(update.counts && typeof update.counts.current === 'number');
    assert.ok(Array.isArray(update.rows));
    assert.deepEqual(treeDigests(copy), before, 'planUpdate() must be read-only');
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});
