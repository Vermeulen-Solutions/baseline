# Pull request review and merge readiness

Use before opening, updating or merging a pull request, or when asked to review a diff for merge readiness. Both checks stay read-only until the author or owner requests fixes.

## Part 1: Read-only 4-lens diff review

Inspect `git diff <base>...HEAD` and read surrounding code outside the changed hunks (callers, consumers and static-profile mirrors under `profiles/static/project/` when shared files change).

Evaluate every changed area through four lenses:

1. **Correctness and edge states:** null, empty or missing fields, boundary values, error handling, async or View Transition swap races, and backwards compatibility for existing content or routes.
2. **Security and data safety:** authentication, CSP, XSS, input validation, honeypot and rate-limit enforcement, and secret redaction (zero raw tokens, keys or private URLs in code, logs or PR text).
3. **Real-behavior test coverage:** regression tests exercise public behavior against real local SQLite, filesystem or rendered servers instead of brittle internal mocks; new top-level tests are classified in `tests/test-tiers.json`.
4. **Maintainability and blast radius:** callers and sibling profiles (`profiles/static/project/`, `profiles/manifests/*`) stay aligned, docs follow formatting rules, and `standards/changes/` includes a change note when shipped files change.

Report findings grouped into three explicit tiers with `file:line` pointers:

- **Must Fix:** correctness, security, data-loss or broken-contract defects that block merge.
- **Should Consider:** meaningful maintainability, edge-case or test-strength improvements.
- **Questions for Author:** unresolved intent, ambiguous tradeoffs or missing context needed before merge.

## Part 2: Head-SHA 7-point merge-readiness audit

Pin every signal to the exact head commit (`git rev-parse HEAD`). Run `npm run check:pr` (or `node scripts/check-merge-readiness.mjs --base origin/main`) to evaluate the local repository signals, and pair it with `gh` PR status when connected. Mark any remote check that cannot be read as `Unknown` rather than guessing `Pass`.

| Point | Check | Pass condition |
| --- | --- | --- |
| 1 | Head commit SHA | Exact `HEAD` SHA recorded; all checks below ran against this SHA |
| 2 | Clean working tree | No uncommitted modifications or untracked build artifacts |
| 3 | Diff path hygiene | No accidental scratch or artifact paths (`audit/look/`, `audit/visual-concepts/`, `.emdash/checks/`) or secrets |
| 4 | Branch freshness and conflicts | Clean mergeability against target base branch with zero conflicts |
| 5 | Standards change note | `standards/changes/<slug>.md` present and valid when shipped files changed |
| 6 | Remote PR checks and threads | CI checks green, required approvals current for head SHA, zero unresolved review threads (or `Unknown` when remote API is unavailable) |
| 7 | Rollback and migration risk | Any schema, D1 or public URL change names its rollback anchor or rehearsal result |

For complex multi-file diffs or architectural migrations where a reviewer benefits from a visual summary, write the plain-text findings first so layout never softens open risks, then build a self-contained HTML walkthrough from [walkthrough-template.html](walkthrough-template.html).
