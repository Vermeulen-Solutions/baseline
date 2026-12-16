# Technical spike protocol

Use when an integration, package capability, hosting constraint, adapter behavior or API contract is uncertain before committing to an implementation or architecture choice. Do not answer library, framework or platform questions from stale memory.

## 1. Frame the spike in four lines

State these four bounds before inspecting or probing:

- **Decision to unblock:** the exact architectural or implementation choice this spike settles.
- **Evaluation criteria:** the measurable constraints that decide between options (runtime support, bundle cost, latency, local testability, license, maintenance cost).
- **Scope boundary:** what is tested and what is excluded.
- **Output target:** `audit/research/<slug>.md` plus a concise inline summary in chat.

## 2. Cite primary sources for every load-bearing claim

Attach an exact primary source to every factual claim:

- Installed source and dependencies: `file:line` in repo code or exact version in `package-lock.json`.
- Framework or platform behavior: configured docs MCP output (`astro`, `emdash`) or official documentation URL read directly.
- Runtime behavior: exact command and observed output.

## 3. Run minimal read-only empirical probes

When documentation leaves behavior ambiguous, run the smallest read-only check against a disposable local fixture or local server (never against production data or live customer endpoints). Remove any temporary probe file or test database created during the spike before finishing.

## 4. Separate Verified Facts from Open Risks

Write the spike memo to `audit/research/<slug>.md` with two explicit sections plus the recommendation:

- **Verified Facts:** claims directly backed by inspected files, lockfile versions, official docs or probe output, each with its citation.
- **Open Risks and Unchecked Areas:** what could not be verified locally (production network limits, external credentials, edge runtime differences) and what probe would settle it.
- **Recommendation:** the selected option, its blast radius and the main reason a team might pick an alternative.

Post the concise decision summary, verified facts and open risks directly in chat alongside the file link.
