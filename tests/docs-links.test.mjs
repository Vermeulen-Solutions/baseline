import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findBrokenLinks, markdownAnchors, checkAgentsBudget, AGENTS_BUDGET_TARGETS, DEFAULT_AGENTS_MAX_BYTES, LINK_TARGETS, LINK_SKIP } from '../scripts/check-docs-format.mjs';

test('heading anchors follow GitHub slugs, including duplicates, formatting and explicit ids', () => {
  const anchors = markdownAnchors('# Start here\n\n## Stage 4.5: `/_styleguide` & tokens\n\n## Start here\n\n<a id="Custom-Anchor"></a>\n\n```md\n## Not a heading\n```\n');
  assert.deepEqual([...anchors].sort(), ['custom-anchor', 'stage-45-_styleguide--tokens', 'start-here', 'start-here-1']);
});

test('missing files and missing headings are reported; code fences, URLs and skipped trees are not', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-docs-links-'));
  try {
    fs.mkdirSync(path.join(root, 'mirror'));
    fs.writeFileSync(path.join(root, 'a.md'), [
      '[ok](b.md#real-heading) [same page](#here) [web](https://example.com/x#y)',
      '[gone](missing.md) [bad anchor](b.md#nope) [bad local](#absent)',
      '```',
      '[in code](missing-too.md)',
      '```',
      '## Here',
    ].join('\n'));
    fs.writeFileSync(path.join(root, 'b.md'), '## Real heading\n');
    fs.writeFileSync(path.join(root, 'mirror', 'c.md'), '[gone](nowhere.md)\n');
    const broken = findBrokenLinks([root], { skip: [path.join(root, 'mirror').split(path.sep).join('/') + '/'] }).map(item => item.replace(/^.*:(\d+) -> /, '$1 '));
    assert.deepEqual(broken, ['2 missing.md', '2 b.md#nope (no such heading)', '2 #absent (no such heading)']);
  } finally {
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('repository documents and maintained skills have no broken relative links', () => {
  assert.deepEqual(findBrokenLinks(LINK_TARGETS, { skip: LINK_SKIP }), []);
});

test('checkAgentsBudget classifies pass, warn, fail and skips missing files', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-agents-budget-'));
  try {
    const okFile = path.join(root, 'ok.md');
    const warnFile = path.join(root, 'warn.md');
    const bigFile = path.join(root, 'big.md');
    fs.writeFileSync(okFile, 'a'.repeat(100));
    fs.writeFileSync(warnFile, 'a'.repeat(180));
    fs.writeFileSync(bigFile, 'a'.repeat(260));
    const report = checkAgentsBudget([okFile, warnFile, bigFile, path.join(root, 'missing.md')], { warnBytes: 150, maxBytes: 200 });
    assert.deepEqual(report.results.map(r => [path.basename(r.target), r.status]), [
      ['ok.md', 'pass'],
      ['warn.md', 'warn'],
      ['big.md', 'fail'],
    ]);
    assert.equal(report.warned, true);
    assert.equal(report.failed, true);
  } finally {
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('shipped AGENTS.md files stay within the maximum single-file byte budget', () => {
  const report = checkAgentsBudget(AGENTS_BUDGET_TARGETS);
  assert.equal(report.failed, false, `AGENTS.md exceeded ${DEFAULT_AGENTS_MAX_BYTES} B: ${JSON.stringify(report.results)}`);
});
