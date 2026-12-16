import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { validateChangeContract, checkContractsDirectory } from '../scripts/check-change-contract.mjs';

const VALID_CONTRACT = `# Redirect migration

Status: Verified
Rollback anchor: abc1234

## Scope
In: /old -> /new. Out: nav copy. Invariants: existing routes stay 200.

## Agreement
| ID | Observable requirement |
| --- | --- |
| A1 | /old returns 301 to /new |
| A2 | /new returns 200 |

## Proof
| ID | Proves | Command or observation | Status |
| --- | --- | --- | --- |
| P1 | A1 | curl -I /old | Pass |
| P2 | A2 | curl -I /new | Pass |

## Rollout & Rollback
1. Merge redirect; revert commit abc1234 to roll back.

## Revision History
| Date | Change | Reason | Agreed by |
| --- | --- | --- | --- |
| 2026-12-16 | Initial | Scope locked | Owner |
`;

test('validateChangeContract accepts complete Verified contract with passing proofs', () => {
  const result = validateChangeContract(VALID_CONTRACT, 'redirect.md');
  assert.equal(result.valid, true);
  assert.equal(result.agreementCount, 2);
  assert.equal(result.proofCount, 2);
  assert.deepEqual(result.errors, []);
});

test('validateChangeContract rejects unmapped A<n>, unknown P<n> targets, missing sections and Verified with Unrun/Fail', () => {
  const bad = VALID_CONTRACT
    .replace('| P2 | A2 | curl -I /new | Pass |', '| P2 | A99 | curl -I /new | Unrun |')
    .replace('## Revision History', '## Notes');
  const result = validateChangeContract(bad, 'bad.md');
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(e => e.includes('missing required section "## Revision History"')));
  assert.ok(result.errors.some(e => e.includes('references unknown Agreement ID "A99"')));
  assert.ok(result.errors.some(e => e.includes('contract Status is Verified while Proof row "P2" is "Unrun"')));
  assert.ok(result.errors.some(e => e.includes('Agreement "A2" has no matching Proof row')));
});

test('checkContractsDirectory passes when missing and validates real contract files on disk', async () => {
  const missingReport = checkContractsDirectory(path.join(tmpdir(), 'does-not-exist-contracts-dir'));
  assert.equal(missingReport.status, 'Pass');
  assert.equal(missingReport.checked, 0);

  const dir = await mkdtemp(path.join(tmpdir(), 'baseline-contracts-'));
  try {
    await writeFile(path.join(dir, '01-ok.md'), VALID_CONTRACT);
    const passReport = checkContractsDirectory(dir);
    assert.equal(passReport.status, 'Pass');
    assert.equal(passReport.checked, 1);

    await writeFile(path.join(dir, '02-pending.md'), VALID_CONTRACT.replace('| P1 | A1 | curl -I /old | Pass |', '| P1 | A1 | curl -I /old | Fail |'));
    const failReport = checkContractsDirectory(dir);
    assert.equal(failReport.status, 'Fail');
    assert.equal(failReport.checked, 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
