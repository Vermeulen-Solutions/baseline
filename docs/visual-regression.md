# Visual regression capture and sensitivity

Use Node **24.22.3**, npm/lockfile, **@playwright/test 1.65.2**, bundled full Chromium **revision 1255** (channel chromium), locale en-US, UTC, light scheme and device scale 1. The suite runs locally on Windows, macOS and Linux. Fonts rasterize differently per operating system, so each system compares against its own reviewed references under `tests/visual/baselines/<platform>/` (`win32`, `darwin`, `linux`); a reference set is never compared across systems. No Docker baseline or browser CI is required. The fixture profile uses pinned Noto Sans latin 400/700 from `@fontsource/noto-sans@5.3.0`; its [OFL license](licenses/noto-sans-OFL.txt) is retained. The profile attribute scopes font overrides; normal public pages retain their source fonts.

This starter suite certifies the stated fixture font, not operating-system font fallback. A client site must replace the renderer font contract with its actual licensed brand faces and review new baselines; the neutral override must not conceal a client typography change.

Run build-heavy browser rehearsals, full verification and independent profile installations sequentially on the local renderer. Overlapping them can exhaust bounded startup deadlines and invalidate timing conclusions; an isolated rerun must pass before release.

## Run and review

```sh
npm ci
npx playwright install chromium
npm run test:visual
npm run test:visual -- --repeat=3
npm run test:visual:sensitivity
npm run test:visual:functional
```

The default command never creates/replaces goldens. Missing baselines fail; on a system with no reference folder yet the run stops before starting and asks for the first recording.

One pass takes about thirteen minutes on Windows: setup (development bootstrap and release build) about three, the tests the rest. Each test has its own limit; the whole pass has thirty minutes, and each `--repeat` adds another thirty. The gallery typecheck test runs the root `astro check`. A check soon after another takes about 20 seconds, but this one is the first after a pause and took up to four minutes on a machine shared with other builds, so its cap is eight minutes.

### First run on a new operating system

Windows and Linux references are committed; macOS has none yet. The first time you run the suite on a system whose folder under `tests/visual/baselines/` is absent, record that system's references once, with the pinned Node and Chromium above:

```sh
npm ci
npx playwright install chromium
npm run test:visual:update
npm run test:visual -- --repeat=3
```

Review every image in the new `tests/visual/baselines/<platform>/` folder as you would a changed golden (full pages, lower sections, imagery, focus states), then commit the folder with its `manifest.json`. The three repeat runs confirm the strict zero-pixel comparison is stable on that machine. From then on that system runs `npm run test:visual` like any other.

Windows and macOS ship the same system fonts on every machine, but Linux machines differ. The fixture pins Noto Sans; monospace text uses the system's face from `--font-mono`. The committed Linux references were rendered with Liberation Mono (Debian/Ubuntu `fonts-liberation`, Fedora `liberation-mono-fonts`) and fontconfig's default rendering settings. When a Linux machine fails only on monospace text or on glyph edges with layout unchanged, check `fc-match "Liberation Mono"` and the machine's fontconfig hinting before suspecting the source; if the team works on such a machine, re-record the Linux set there and review it like any golden change.

### Updating references

`npm run test:visual -- --update` is the only supported update path, local only. It writes new goldens and rewrites only those that no longer match (Playwright's `changed` mode), so an update for a new specimen leaves every passing golden byte-for-byte unchanged and the diff shows only real changes. CI and raw Playwright update flags are rejected. It writes per-platform PNG candidates and a manifest after the complete update suite succeeds. A failed update can leave partial PNG changes; review the diff and complete a successful verification before accepting them. There is no automatic update based on PR input or screenshot failure.

Review full-page captures, focused state images, changed dimensions and the environment manifest together. Check source identity, lower sections, imagery, focus and reflow rather than accepting a green comparison of an existing defect. Each system's folder under `baselines/` is authoritative for runs on that system. A change to rendered source makes every recorded system's references stale: renew and review them on each system that has a folder before merging, and keep source changes and approved baseline changes together in review. `--functional` selects browser-state tests and their comparisons; it is not a baseline bypass.

### Local-only policy

Visual tests never run automatically on git push, pull requests, production builds or deployments. Both wrapper and direct Playwright configuration reject CI/GitHub Actions execution. There is no visual GitHub job or Docker prerequisite. Install Chromium locally only; npm ci in CI does not download browsers. Local visual Node 24.22.3 is a pinned renderer input; the current automated build/unit jobs use Node 24.22.3

## Built-server fixtures and readiness

Native Playwright Test owns assertions, reports, traces, workers and global teardown. Global setup copies only source/public/seed/config into an owned temporary app, links installed dependencies, creates a fresh SQLite database using supported EmDash dev setup, and then starts the real Node standalone build. No working DB, uploads, env files or CMS/cloud credentials are copied. A process-only fixed Date makes seed publication/server dates reproducible without assuming SQL tables or editing working content. Browser Date is fixed separately; animation/performance clocks continue for behavior tests.

Bootstrap verifies a clean normal build (healthy public content, styleguide GET/HEAD 404 despite runtime/query/cookie flags) before building separate `dist-fixtures`. The fixture artifact must be rejected by the release guard. Runtime specimens must contain the contract's current fixture version (3); a setup/login/error page with status 200 fails identity checks. No fixture artifact is uploaded for deployment.

`tests/visual/contract.mjs` defines actual fixture routes: home, about, posts, welcome post, general category, starter tag, intentional 404 and styleguide. They render at 390×844, 768×1024 and 1440×900. Each capture verifies expected HTTP status/headings/content, local font faces, loaded/decoded images, no HUD or fake edit identities, and runtime/network health. External requests are blocked and surfaced. Lazy sections are visited before full-page capture; inert hidden ticker clone images are excluded from readiness because native lazy loading intentionally leaves them unloaded. This is not a screenshot mask. No regions are masked.

## Browser states and sensitivity

The neutral review-proof fixture checks French/English split copy at 320/768/1440/2293/3840px in full-width and constrained parents. A deliberate double viewport-offset defect must squeeze copy before removal restores readable measure; screenshots are supplemental artifacts, not new goldens. Another test reuses the built gallery before/after root typecheck to exercise the browser handoff without mutable dev imports. Existing isolated server/teardown ownership is retained; no second preview framework or CI browser job. These fixtures do not certify a client composition or another engine.

- The harness emulates `prefers-reduced-motion: reduce` in every context (`reducedMotion` in `playwright.config.mjs`), so captures show motion at rest. A test that checks motion, scroll-driven effects or view transitions must call `page.emulateMedia({ reducedMotion: 'no-preference' })` itself; otherwise it sees no animation and no transition, which is the correct reduced-motion behaviour rather than a defect.
- Static captures disable animations/caret. Separate no-preference tests prove real CSS motion advances, keyboard/touch-compatible native checkbox stop/resume, hover/focus pause, equal adjacent tracks at start/mid/end, viewport edge coverage and visible logo content, short/wide RTL tracks, reduced-motion/print fallback and empty omission. Adjacent tracks alone do not prove viewport coverage: visual review caught and corrected the RTL animation rule losing to the checked-state shorthand. Animation frames are explicitly sought/paused only after behavior checks for deterministic targeted stills.
- A JavaScript-disabled context verifies a page-script sentinel does not run, native controls/ticker still work and gallery links navigate to the original image. Native paint/readiness avoids page-JS frame callbacks in this mode.
- A 320px text-spacing case applies line height 1.5, letter spacing .12em, word spacing .16em and paragraph spacing 2em. It checks page overflow and keyboard usability; code/table wrappers may intentionally scroll internally.
- Gallery captions must remain inside their own layout items at text spacing and actual zoom. The harness exposed and corrected a justified-gallery bug where fixed item height clipped captions; only image-link height is fixed now, so captions contribute to row height.
- Actual 200%/400% Chromium browser zoom uses a tiny repository-owned extension in an ephemeral isolated profile. The test asserts Chrome's zoom API, effective CSS viewport (1280 → 640/320) and DPR (1 → 2/4). CSS zoom, pinch scale and merely narrowing the viewport are not substitutes. The extension never attaches to the user's browser.
- Sticky header state (`tests/visual/sticky-header.spec.mjs`, part of the functional selection, no screenshots). With a compact header that is 24px shorter, the test rests the real home route from 17 to 46px and from 97 to 126px (each threshold +1 to +30; every pixel at 1440, every third pixel at 390 and 768), waits for scroll anchoring to settle and counts `data-scrolled`/`data-compact` changes over 30 animation frames: zero at every position and viewport. Real wheel input must compact once on the way down and expand once on the way up; per-header offsets, unusable values and a persisted `pageshow` are covered. A control run keys the same size change to `data-scrolled` and must reproduce the flip, so a probe that can no longer see the defect fails. A fourth test starts real View Transitions and reads the live pseudo-elements: the held header's old snapshot has `display: none` and its new one no animation, the `vt-media` group clips and both snapshots cover, and under reduced motion neither group animates.
- Sensitivity starts with an ordinary matching control baseline, injects a shared token defect and a small targeted control defect, requires the real screenshot matcher to reject each and retain diff artifacts, removes the defect and requires a clean match. Baseline hashes must remain unchanged. Separate probes reject missing baseline/route/font/image and a setup response for their specific reasons.

Pixelmatch color threshold **0.1** is independent from the allowed changed-pixel count **0**. There is no area-based ratio allowance that dilutes small defects on long pages. Three unchanged local runs on each system establish whether this strict count is stable on the pinned renderer; investigate instability before relaxing it. Targeted control/ticker/gallery captures complement full-page comparisons.

`tests/visual/capture.css` makes gallery items `content-visibility:visible` only during screenshot assertions. Chromium can otherwise skip offscreen gallery paint after text-spacing reflow even after scrolling, producing intermittently blank images. This explicit paint-scheduling override has no mask or spacing/size/color rules. Image readiness, keyboard/lightbox behavior and reflow checks run with production CSS before capture. Baselines verify fully painted content; they do not test the browser's offscreen paint optimization.

## Receipts, cleanup and CI

`.emdash/visual/` contains bootstrap/environment/cleanup receipts, server logs, JSON/HTML reports, expected/actual/diff images and retained traces for unexpected failures. These are ignored locally; reviewable goldens remain under tests. Native framework artifacts use synthetic public content and no authenticated browser storage. Cleanup stops the owned server, unlinks the dependency link (a junction on Windows, a symlink on macOS and Linux), validates the absolute temporary path and removes only that app. Wrapper cancellation uses IPC to reach Playwright's graceful signal handlers: Windows `child.kill('SIGINT')` would terminate immediately and bypass teardown. Failure/abort cleanup and the IPC relay have separate verification. Forced OS process-tree termination can still bypass JavaScript cleanup and requires removing the verified owned temporary tree. Never recursively delete through its dependency link. On macOS and Linux the owned app also starts with `--preserve-symlinks` and a stage-only config that sets Vite's `resolve.preserveSymlinks`, because Astro otherwise misreads dependency paths outside the app's root; see `keepStageLinks` in `scripts/dev-tools-checks.mjs`.

Automated CI configures Node 26.13.1 for the root verification/build job (the local renderer above stays on 24.22.3) on Ubuntu with a ten-minute cap and the separate generated-profile jobs (`static`, `static-sveltia`) with fifteen-minute caps. The scheduled dependency-proposal workflow also verifies both profiles. None installs a browser or runs screenshot comparisons; there are no automatic pre-commit or deployment screenshot dependencies. Timings depend on installation, builds, runner queues and network conditions. Local reports remain available until the next run; copy dated receipts when retaining evidence. See [Reviewed upstream maintenance](automated-upstream-updates.md) for proposal artifacts.

Screenshots do not certify editor saves, Cloudflare, provider delivery or WCAG conformance. Real editor/database/media acceptance stays separate.

## Foundational interaction additions

The functional selection also verifies public skip-link focus transfer, resolved field error relationships, and a developer-only `/_form-recovery` route with real invalid POST/repeated failure/correction flows, with and without document JavaScript or available session support. The normal artifact excludes the fixture and reserves its URL as 404. Native summary autofocus is an explicit response policy; manual screen-reader announcements remain untested. See [Phase 3](verification/interactions-phase-3.md).

For both independently generated static profiles, run `npm run test:profiles -- --public-browser` locally. This adds public keyboard, no-JS, reduced-motion and narrow text-spacing checks to the existing HTTP pilot; it leaves Sveltia remote admin sign-in/publishing outside that mode. CI rejects the browser flag and retains ordinary HTTP-only profile verification.

The shared composition specimens extend these local journeys with native Disclosure Enter/Space, closed-body tab exclusion, exclusive `name` groups, visible summary focus and real fragment reveal. Cluster/Sidebar checks measure wrapping inside narrow hosts at wide viewports, DOM/RTL keyboard order, long text, intrinsic media and absent supporting content. The no-JS, text-spacing and actual 200%/400% zoom cases exercise these production components too. Native toolbar Find, other browser engines and screen-reader output still require separate observations.

Disclosure keyboard journeys pace the native opening Enter and subsequent Tab events at 50ms so layout/scroll anchoring can settle before the next action, including with document JavaScript disabled. No script moves focus or repairs scroll position, and the visible/unobscured focus assertions remain strict. Failures include focus geometry for diagnosis. Phase 8's repeated downstream probe exposed the unpaced timing failure; its receipt retains both diagnostic and successful repeated results.
