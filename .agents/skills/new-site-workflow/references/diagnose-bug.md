# Hypothesis-driven bug diagnosis

Use when an error, regression, flaky test or broken runtime behaviour has no obvious single-line cause. Complete diagnosis before writing a fix: patching symptoms without confirming the root cause hides deeper defects and creates repeat regressions.

## 1. Capture the exact symptom and recent history

- Record the exact failing command, route, viewport, browser or test output, and full error message with stack trace.
- Run `git log -n 10 --oneline` (and `git log -n 5 --oneline -- <affected-path>`) to check recent changes in the failing area.

## 2. Build a deterministic minimal reproduction

Isolate the smallest input, route, query or test case that fails reliably on demand. If the failure is intermittent (timing, View Transition navigation, cache or port conflict), turn it into a deterministic check before proposing a fix.

## 3. Rank 2 to 4 falsifiable hypotheses

Write down 2 to 4 concrete hypotheses ordered by likelihood and diagnostic leverage. Each hypothesis states what would be true in code or runtime state and what observation disproves it.

| Rank | Hypothesis | Cheapest discriminating check | Expected if true / disproved |
| --- | --- | --- | --- |
| 1 | [specific cause] | [single read, query or test] | [exact signal] |

## 4. Test the cheapest discriminating check first

- Run one discriminating check at a time, starting with the fastest read-only inspection or unit check.
- Record each ruled-out hypothesis with the exact evidence that disproved it so later steps and reviewers do not revisit dead ends.
- Keep tracked source files free of temporary debug logging or probes. Use disposable tests, read-only queries or Playwright listeners, and remove any temporary probe before committing.

## 5. Confirm exact root cause before editing

Name the verified `file:line` root cause and explain why the symptom occurs before writing the fix. If a candidate fix does not resolve the deterministic reproduction on the first pass, return to step 3 rather than layering workarounds.

## 6. Minimal fix and regression proof

1. Write or update a failing regression test first (`node --test tests/<file>.test.mjs`) and verify it fails for the exact root-cause reason.
2. Apply the minimal fix at the confirmed cause, preserving public contracts and adjacent callers.
3. For client-side scripts, View Transitions or interactive state machines, verify the built route in headless Chromium with `pageerror` and `console.error` listeners and probe rapid overlapping interactions and BFCache restoration.
4. Confirm the regression test and full verification suite pass against the final commit.
