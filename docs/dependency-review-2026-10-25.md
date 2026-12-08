# Dependency advisory review — 25 October 2026

Issue [#12](https://github.com/Vermeulen-Solutions/baseline/issues/12) follows the fresh-install findings from the static onboarding exercise. This review covers the root EmDash Node/SQLite application and independently installed `static` and `static-sveltia` projects. It does not certify production exposure or security.

## Subsequent design-package retirement

This review records the earlier compatible dependency remediation and its audit results. The subsequent focused maintenance change removes `@google/design.md` and its bridge from the default installation instead of waiting for an upstream release. See [existing-site adoption](baseline-updates.md#retiring-the-default-designmd-package). The original receipts remain historical evidence; EmDash's separate Zod path is not resolved by removing the design tool.

## Minimatch override removed — 8 December 2026

The `minimatch` 11.0.5 override below is gone, and `profiles/dependency-inventory.json` lists no override. OSV now lists advisories against 11.0.5 itself: [GHSA-cf2h-pxjq-68xw](https://github.com/advisories/GHSA-cf2h-pxjq-68xw) (high, fixed in 11.0.7), [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) and [GHSA-hqmv-qgp3-jx75](https://github.com/advisories/GHSA-hqmv-qgp3-jx75) (medium, fixed in 11.0.8). Raising the pin to 11.0.8 would not have been enough: [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w) (low) affects 11.0.6 up to 11.0.10.

The override was still needed for one package only. eslint 10.15.0 and `@eslint/config-array` 0.23.7 now declare `minimatch ^11.0.5` and `@typescript-eslint/typescript-estree` 8.74.0 `^11.0.1`, but `eslint-plugin-jsx-a11y-x` 0.2.0 still declared `^10.2.5`, and minimatch 10.2.6, the newest 10.x, carries GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4. Version 0.2.1 (2 December) replaces minimatch with `picomatch ^4.0.7`. Baseline pins it, drops the override, and the lockfile resolves minimatch 11.0.10, the newest release older than Renovate's three-day age, with no OSV advisory. `picomatch` 4.0.7 has none either. Each further minimatch 11 patch arrives through the weekly `npm update`.

Nothing proposed the fix: Baseline's Renovate config turned off `overrides` and did not let security fixes past that rule, and the repository's Dependabot alerts showed no alert for the three advisories. The config now sets `osvVulnerabilityAlerts` and `vulnerabilityAlerts.enabled` (see [automated upstream updates](automated-upstream-updates.md#renovate-pilot-pinned-packages-and-github-actions)), and the Renovate change note tells a site to raise an override entry rather than install the package. Sites follow with the standards change note `minimatch-override-removed`.

Verification on Windows (Node 26.13.1, npm 11.20.0): clean `npm ci`, `npm ls minimatch` (one copy, 11.0.10), `npm audit` (0 vulnerabilities), full `verify` (782 unit and 172 rehearsal tests, zero Astro errors) and `build`. `tests/platform-profiles.test.mjs` keeps its override checks; the missing-override case runs again once an override returns.

## Follow-up resolution — 6 November 2026

The remaining paths and a newly published minimatch advisory are now resolved by reviewed npm overrides in the canonical `package.json`. Root and both independently installed static profiles report **0 vulnerabilities**.

| Override | Advisory and reason | Profiles |
| --- | --- | --- |
| `zod` 4.6.7 | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), patched in 4.6.6. `emdash`/`@emdash-cms/auth` 1.4.0 and `@emdash-cms/plugin-types` 0.6.0 still pin 4.5.4 exactly. 4.6.7 is the same major Astro already resolves, so the whole tree now shares one Zod instance. | EmDash only. Static profiles already resolve 4.6.7 through Astro. |
| `minimatch` 11.0.5 | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) (globparts amplification, published 30 October). Only 11.0.1+ is patched. `eslint`, `@eslint/config-array`, `@typescript-eslint/typescript-estree` and `eslint-plugin-jsx-a11y-x` declare `^10`. Their source uses only `new Minimatch()`, `.match(path[, partial])` and `minimatch()`, which 11 keeps. The APIs 11 removed (`makeRe`, `regexp`, `AST`, `matchOne`, `debug`) are unused. | All profiles; development lint tooling only. |

Overrides live in `package.json#/overrides` and are inventoried in `profiles/dependency-inventory.json#/overrides`. Generated profiles take only their inventoried overrides from the canonical package, and a test enforces the single source. Remove each override once its upstream declares a patched range: EmDash for Zod, eslint and its plugins for minimatch.

The design-package path was already resolved by its retirement. Upstream, [google-labs-code/design.md#184](https://github.com/google-labs-code/design.md/issues/184) was fixed by moving its declared and bundled Zod to v4 (release 0.4.1). Baseline does not reinstall it.

Verification on Windows: clean root install, full `verify` (381 unit and 159 rehearsal tests, zero Astro errors), `build`, `check:dev-tools`, `check:native-images`, `check:emdash13` (admin restore/refresh and inline-link save/reload against overridden Zod), `check:ci-fast` and `test:profiles`. Each regenerated static profile was also installed separately, audited and linted. The sections below are the original 25 October record.

## Compatible changes

| Package | Before → after | Dependency path and decision |
| --- | --- | --- |
| sharp | 0.35.4 → 0.35.5 | Update the canonical development pin and lockfile, including optional platform binaries and libvips 1.3.4 packages. Astro uses the same deduplicated version. Both generated profiles inherit the pin. |
| body-parser | 2.3.0 → 2.4.0 | Root lockfile only: EmDash → MCP SDK → Express 5.3.0 → `body-parser: ^2.3.0`; the patch satisfies the existing range. |
| fast-uri | 3.1.8 → 3.1.9 | Root lockfile only: EmDash → MCP SDK → AJV 8.20.0 → `fast-uri: ^3.0.1`; the patch satisfies the existing range. |

The [Sharp advisory](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) describes librsvg impact under particular glibc Linux runtime conditions. Sharp also processes build-time images and live CMS media; its development dependency classification does not prove absence from runtime image processing. The Windows checks below verify functionality, without reproducing the vulnerability or certifying Linux binaries.

The [body-parser advisory](https://github.com/advisories/GHSA-27r3-jxmh-p828) covers compressed-request decompression errors. The installed EmDash MCP endpoint uses the SDK's Web Standard transport and checks authentication; it does not use the SDK's Express server adapter. This source observation is not a general reachability proof for every installed module or deployment.

[fast-uri advisories](https://github.com/fastify/fast-uri/security/advisories) cover scheme and path/host normalization. AJV uses fast-uri for schema references; the SDK includes AJV validation. Updating the compatible package avoids retaining the known affected version without claiming a demonstrated site exploit.

Only these packages and Sharp's platform packages changed versions. No framework, CMS, schema, route, client token or content changes are included. No audit force fix, dependency override or advisory suppression is used.

The tooling checks also reproduced an existing `design:export` failure: CommonJS `require.resolve()` cannot select this package's import-only export. The shared bridge now uses `import.meta.resolve()` and converts the resulting file URL to a native path before invoking Node. A CLI regression test checks exported color and alias values. Existing generated sites may adopt this shared script through reviewed Baseline synchronization independently of the package bump.

## Unresolved Zod paths

The [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) identifies versions below 4.6.6. Installed Astro already resolves 4.6.7. Two separate paths remain:

- **EmDash runtime:** `emdash@1.3.0`, `@emdash-cms/auth@1.3.0` and `@emdash-cms/plugin-types@0.6.0` pin Zod **4.5.4 exactly**. Registry review of the latest EmDash/auth 1.3.1 and plugin-types 0.6.0 found the same pin. Zod validates OAuth/API/MCP and plugin data as well as local configuration; this is not solely development tooling. A lockfile refresh cannot satisfy an exact pin with 4.6.7. A scoped override would depart from the upstream contract and requires separate validation of those APIs; this review does not apply one.
- **Optional local design tooling:** latest `@google/design.md@0.4.0` declares `zod: ^3.24.0`, resolving 3.25.76. Both published CLI and linter JavaScript additionally contain bundled Zod 3.25.76. Overriding the installed dependency would neither preserve the declared major nor remove the bundled implementation. The bridge processes local DESIGN.md files; review imported files before invoking it and do not expose the CLI as a public validation service. This operational limit does not remove or resolve the advisory.

Keep #12 open for upstream-compatible Zod remediation. These updates reduce known findings but do not approve a new production launch or establish that EmDash request validation is protected against oversized constrained collections. For a deployed instance, review applicable request limits and access boundaries before accepting the remaining risk. Static output has no server validator, but its build tools still retain the design-package advisory.

## Reproduction and adoption

Use Windows PowerShell with Node 24.21.0 and npm 10.5.0:

```powershell
npm.cmd run doctor
npm.cmd ci
npm.cmd audit --json
npm.cmd ls sharp zod @google/design.md body-parser fast-uri --all
```

The before root was clean `a2df5c86df9883c37c669f7e2e490f686bd8b0fe`. Fresh projects were generated separately for each profile, installed with their own npm lockfiles and audited before and after the change; no root node_modules or lockfile was shared. Audit counts are affected-package counts, including dependent packages, rather than independent vulnerability counts:

| Install | Before | After |
| --- | --- | --- |
| Root | 9 high, 1 moderate | 7 high, all through the remaining Zod paths |
| static | 3 high | 2 high: Zod and @google/design.md |
| static-sveltia | 3 high | 2 high: Zod and @google/design.md |

Audit data and registry tags can change. Saved results and dependency paths live in the review evidence (pruned from the repository on 2026-11-03; in Git history).

New generated sites inherit the Sharp pin from root package.json. Existing sites need a separate package/lockfile review: `sync:baseline` does not update dependencies. In an existing static site, update Sharp to 0.35.5 with npm, review its own lockfile, then run its installed verification/build/dev-tool checks. Root/template users adopt both package.json and package-lock.json and use npm ci. Do not copy the EmDash lockfile or add its dependencies to static sites.

## Verification

All final functional checks passed on Windows with the source hashes in the saved evidence:

- Doctor (shell-launcher observability warning only) and clean root `npm ci`.
- `verify:fast`: 182 tests; full `verify`: 182 unit and 136 rehearsal tests, followed by Astro diagnostics on 53 files with zero errors/warnings/hints.
- Fresh `build`, then `audit:html`: 9 HTML documents and 10 public SSR responses. The existing bundle-size advisory remains.
- `check:native-images`: responsive WebP sizes, original/small image behavior, unapproved remote rejection and storage media added after the Node build.
- `design:check` with the neutral mapping, corrected CSS export and its CLI regression test; the full suite also checks invalid design values/references.
- `check:dev-tools`: development/fixture behavior, fixture release rejection and production GET/HEAD isolation, including dependency-local Zod resolution.
- `test:profiles`: independent install and clean npm ci for both profiles; 39 static / 40 Sveltia tests, zero Astro diagnostics, production/fixture builds, image/draft/metadata HTTP checks and zero CMS/database packages.

Initial attempts are retained in the verification receipt. The first fast run overlapped the native-image fixture and rejected its temporary source route; the final fast run passed after cleanup. The first full verification overlapped independent profile installation and exceeded the HTML unit test's one-second budget (1163ms). After those jobs finished, the unchanged test passed at about 301ms in a complete rerun; its limit was not relaxed. CSS export initially failed before the ES-module resolution fix described above.

The final root `npm audit` still exits **1**, and both static audit reports retain their high findings. Functional checks do not convert these to a clean security audit. No new browser/editor/provider or Linux runtime acceptance is claimed.
