<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/baseline-logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/images/baseline-logo-light.svg" />
    <img src="docs/images/baseline-logo-light.svg" alt="Baseline" width="400" />
  </picture>
</p>

<p align="center">
  <strong>Build production Astro + EmDash websites with AI coding assistants, without generic AI slop.</strong>
</p>

<p align="center">
  <a href="https://astro.build/"><img src="https://img.shields.io/badge/Astro-7-BC52EE" alt="Astro 7" /></a>
  <a href="https://emdashcms.com/"><img src="https://img.shields.io/badge/EmDash-CMS-0284C7" alt="EmDash CMS" /></a>
  <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind-v4-06B6D4" alt="Tailwind CSS v4" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue" alt="MIT license" /></a>
</p>

<p align="center">
  <a href="#why-baseline">Why Baseline</a> ·
  <a href="#quickstart">Quickstart</a> ·
  <a href="#using-static-or-static--sveltia-instead">Static &amp; Sveltia</a> ·
  <a href="docs/README.md">Documentation</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

---

## Why Baseline

Baseline is an agent-first website starter built for **Astro and EmDash CMS**, with optional **Static** and **Static + Sveltia** site generation on the exact same design system. It works with Claude Code, OpenAI Codex, Antigravity, Cursor, OpenCode, and other coding assistants.

- **Design discipline over one-shot slop:** every new site starts from judged real-world visual references and the client's own photography and materials, sets a clear visual direction before building, validates typography and contrast, and lets you review the live site directly in your browser. Click any element or drag across a section to leave feedback, edit copy directly on the page, dial spacing and type live with sliders, mark sections you want to keep untouched, and send the batch straight back to your coding assistant.
- **EmDash CMS, bounded sections, and handover governance:** relational collections, Portable Text, live visual editing (`entry.edit.*`), 50-column Cloudflare D1 schema-budget checks, and MCP tooling running locally on Node.js + SQLite with no cloud account needed to start. Opt in to the [bounded site section kit](docs/site-section-kit.md) (`SectionBlock.astro`, `section-blocks.ts` with six EmDash 1.8 block builders, seed-to-CSS `[data-ground]` parity, and `[data-palette]` WCAG presets) and the non-technical editor and handover layer (`src/plugins/handover-policy/` field/block/delete locks and MCP draft-only guards, `src/plugins/editor-ui/` with `SectionMapPanel`, `src/plugins/editorial-order/`, and `cms:admin-metadata`).
- **Reusable zero-JS primitives and expressive layer:** semantic layout primitives (`Section`, `Container`, `Grid`, `Card`, `SectionBlock`, `Cluster`, `Sidebar`), an opt-in accessible interactive catalog (`MegaMenu`, `Modal`/drawer, `Carousel`, `PopoverMenu`, `FilterBar`, `Pagination`, `Breadcrumbs`, `Tabs`, `Disclosure`, `SearchDialog`, `BeforeAfter`, `ConsentBanner`), native Astro responsive images, justified PhotoSwipe galleries, progressive forms, consent-aware analytics and embeds, plus an opt-in expressive and showcase layer (`MediaStage`, `IndexList` with inline or floating cursor previews, `PhotoSet`, `AmbientVideo`, token- and photo-coupled WebGL `ShaderSurface`, spatial section-continuity joins, scroll-driven reveals, cross-document View Transitions, and `setup:impression` GSAP + Lenis choreography).
- **Rendered verification before launch:** automated checks catch broken layouts, contrast problems, scroll-motion glitches, accessibility bugs, and heading issues before you even review the site, covering continuous responsive sweeps, reduced-motion and no-JavaScript checks (`audit:ui`), composition and wheel-scroll choreography audits (`audit:composition`, `audit:motion`), page quality and heading checks (`check:quality`), HTML/SSR integrity, and local visual regression.
- **Migrations, pattern packs, and long-term maintenance:** first-party WordPress capture, assessment, and conversion ([WordPress migration](docs/wordpress-migration.md)), non-WordPress site migrations (`site-migration`, `migration:guardrails`), Git-backed agency pattern packs with `synced` vs `detached` ownership (`npm run patterns:sync`; [pattern packs](docs/pattern-packs.md)), versioned standards releases ([standards releases](docs/standards-releases.md)), and reviewed updates that preserve site customizations.

```mermaid
flowchart LR
  A["1. Brief & client material"] --> B["2. Content & routes"]
  B --> C["3. References & world"]
  C --> D["4. Design review & /_styleguide"]
  D --> E["5. Build & audit:ui"]
  E --> F["6. Launch"]
```

<p align="center">
  <a href="docs/design-canvas.md">
    <img src="docs/images/review-canvas-harness.png" alt="Baseline Studio Shell v3 showing a Motion Tier impression Baseline showcase site side by side at 1440px and 390px next to the Harness tab with Art Direction Record, Decisions, and human-gated Proposed Learnings" width="900" />
  </a>
</p>

<table>
  <tr>
    <td align="center" width="50%">
      <a href="docs/design-canvas.md#1-notes-pins-doubts-copy-diffs-and-verdict"><img src="docs/images/review-canvas-notes-v3.png" alt="Notes tab with Needs your call doubt pin, copy diff, element note, and pre-Send manifest" width="430" /></a><br />
      <sub><strong>Notes</strong> · Pins, <code>DOUBT -> PERSON</code> &amp; copy diffs</sub>
    </td>
    <td align="center" width="50%">
      <a href="docs/design-canvas.md#tune-drawer-tokens-wcag-contrast-and-motion-sliders"><img src="docs/images/review-canvas-tune-v3.png" alt="Top-bar Tune drawer with macro dials, OKLCH palette swatches, live WCAG 2.1 contrast badges, and motion scrub/parallax/lerp sliders" width="430" /></a><br />
      <sub><strong>Tune</strong> · Live tokens, WCAG badges &amp; motion sliders</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <a href="docs/design-canvas.md#3-remix-in-place-variants"><img src="docs/images/review-canvas-remix-v3.png" alt="Remix tab previewing a scoped alternate hero layout across Dual panes with the floating A/B staging strip" width="430" /></a><br />
      <sub><strong>Remix</strong> · Live <code>A/B/C</code> variants on the canvas</sub>
    </td>
    <td align="center" width="50%">
      <a href="docs/design-canvas.md#4-layers-reorder-and-add-section"><img src="docs/images/review-canvas-layers-v3.png" alt="Layers tab with live section reordering and Add section composer" width="430" /></a><br />
      <sub><strong>Layers</strong> · Reorder &amp; <code>+ Add section</code></sub>
    </td>
  </tr>
</table>

<p align="center">
  <sub>Explore the full <a href="docs/design-canvas.md">Design Canvas guide</a> (built as a <code>Motion Tier: impression</code> Baseline showcase site).</sub>
</p>

## Quickstart

Baseline defaults to **EmDash CMS** (Node.js + SQLite locally, with optional Cloudflare Workers + D1 + R2 deployment). If you want file-based Markdown with or without a browser editor instead, see [Using Static or Static + Sveltia instead](#using-static-or-static--sveltia-instead).

### 1. Create your EmDash site repository

Click **[Use this template](https://github.com/new?template_name=baseline&template_owner=Vermeulen-Solutions)** (the green button at the top of this page) to create your own repository, then clone it. With the GitHub CLI, both steps are:

```sh
gh repo create my-site --template Vermeulen-Solutions/baseline --private --clone
cd my-site
```

For a local-only start, you can also run `git clone https://github.com/Vermeulen-Solutions/baseline.git my-site`. See [requirements](docs/getting-started.md#requirements) and the command-by-command [EmDash manual setup guide](docs/getting-started.md#emdash-local-setup) if you prefer running setup manually.

### 2. Open the folder in your coding assistant and paste the brief

Open `my-site` in your coding assistant, pick a workflow track, and paste the prompt below with your project details filled in. Your assistant handles `npm run doctor`, dependency installation, local SQLite/media setup, and admin setup.

| Track | Suitable projects | How work is organized |
| --- | --- | --- |
| **Express** | Small greenfield sites: up to 6 routes, 3 collections, and 1 locale | Up to 3 consolidated checkpoints |
| **Standard** | Larger sites, migrations, multilingual builds, or complex requirements | Full 7-stage delivery workflow |

Set `Workflow:` to `recommend` if you are unsure; checkpoints are progress updates, not mandatory stops ([workflow details](docs/site-delivery-workflow.md)).

```text
Build a website in this prepared Baseline project (emdash profile).

Detect the host OS and shell before running commands. In Windows PowerShell,
use npm.cmd and npx.cmd for all npm and npx commands.

Site and purpose: [name / goal]
Audience: [people]
Pages and content: [what the site needs]
Brand assets and references: [locations or links]
Workflow: [recommend / Express (3 checkpoints) / Standard (7 stages)]

Read AGENTS.md and follow the selected new-site-workflow track.
Work in the current project folder. Run doctor, install dependencies, and
configure local Node.js, SQLite, media, and missing secrets, preserving
existing content and keys.
Guide me through first-run CMS administrator setup where needed.

Build the content model, CMS content, and public pages. Complete design
calibration, applicable verification, and editing checks when access is
available. Start the preview and report the site/admin URLs, checks,
assumptions, and any steps still needing my involvement.
```

<a id="start-with-your-best-model"></a>

<details>
<summary>Optional: start with your best model, build out with another</summary>

How a site looks is mostly decided by its direction, its design system, and its first screen. You can give the start to a more capable model and hand the remaining pages to a faster or cheaper one in any coding assistant: both sessions share the project folder, and the handoff is `audit/blueprint.md`.

Session 1 (most capable model): paste the EmDash prompt above, replacing its last paragraph with:

```text
Do the start only, as new-site-workflow's start-and-build-out.md sets out:
the brief, content and routes, the art direction and design system, then
the shell, the home page's first screen with its working feature and two
sections. Write audit/blueprint.md for the builder who follows you, and
stop there. Start the preview and report the URL, the checks you ran and
what the blueprint leaves to build.
```

Session 2 (builder model, in the same folder):

```text
This Baseline site was started by a designer and is yours to build out.

Detect the host OS and shell before running commands. In Windows PowerShell,
use npm.cmd and npx.cmd for all npm and npx commands.

Read AGENTS.md, then follow new-site-workflow's start-and-build-out.md as
the builder: build what audit/blueprint.md lists from the pieces that
exist, and do not change what it says is fixed. Complete the pages,
the Stage 5 and 6 passes and applicable verification. Start the preview
and report the URL, the checks, every place you left the blueprint, and
any steps still needing my involvement.
```

</details>

> [!TIP]
> **Need a prompt for a specific task?** Ask your assistant: *"Find the best prompt in `docs/prompt-library.md` to [what you want to do], fill in the details for this project, and run it."* The [prompt library](docs/prompt-library.md) covers WordPress migrations, token calibration, visual critiques, pre-launch quality checks, production cutover, day-2 edits, and site upgrades.

## Using Static or Static + Sveltia instead

Static and Sveltia projects use the same design system, layout primitives, and checks without a CMS database or server runtime. [Compare platform profiles](docs/platform-profiles.md).

| Profile | Content editing | Runtime & hosting | When to choose it |
| --- | --- | --- | --- |
| **EmDash CMS (default)** | CMS forms, Portable Text, live canvas, MCP | Node + SQLite or Cloudflare Workers + D1 + R2 | Relational content, non-technical editors, live visual editing |
| **Static + Sveltia** | Browser editor at `/admin/` committing to GitHub | Static `dist/` + GitHub OAuth proxy or PAT | Simple Markdown sites where editors want a web UI without a database |
| **Static** | Developer or agent edits Markdown collections | Static `dist/` on any static host | Brochure, landing, or developer-maintained sites |

To generate a static site into a new folder, clone Baseline once and run `init:profile` (replace `static` with `static-sveltia` for Sveltia; in Windows PowerShell, use `npm.cmd`):

```sh
git clone https://github.com/Vermeulen-Solutions/baseline.git baseline
cd baseline
npm run init:profile -- --profile static --out ../my-site
cd ../my-site
```

For manual installation steps, see the [Static local setup guide](docs/getting-started.md#static-local-setup).

<details>
<summary>Static kickoff prompt</summary>

```text
Build a website in this prepared Baseline project (static profile).

Detect the host OS and shell before running commands. In Windows PowerShell,
use npm.cmd and npx.cmd for all npm and npx commands.

Site and purpose: [name / goal]
Audience: [people]
Pages and content: [what the site needs]
Brand assets and references: [locations or links]
Workflow: [recommend / Express (3 checkpoints) / Standard (7 stages)]

Read AGENTS.md and follow the selected new-site-workflow track.
Work in the current project folder, preserve existing work, and install
its dependencies. Use typed Markdown content; this site does not need a
CMS or database.

Complete the local site, design calibration, and applicable verification.
Start its preview and report the URL, checks, assumptions, and pending steps.
```

</details>

<details>
<summary>Static + Sveltia kickoff prompt</summary>

```text
Build a website in this prepared Baseline project (static-sveltia profile).

Detect the host OS and shell before running commands. In Windows PowerShell,
use npm.cmd and npx.cmd for all npm and npx commands.

Site and purpose: [name / goal]
Audience: [people]
Pages and content: [what the site needs]
Brand assets and references: [locations or links]
GitHub repository: [owner/repo, or not set up yet]
Workflow: [recommend / Express (3 checkpoints) / Standard (7 stages)]

Read AGENTS.md and follow the selected new-site-workflow track.
Work in the current project folder, preserve existing work, install its
dependencies, and follow its Sveltia setup guide.

Build the site and prepare the Git-backed editor for my repository.
Guide me through authentication. Verify editor login, upload, save,
rebuild, and sign-out when access is available; report any pending editor
setup separately while completing the local site.

Complete design calibration and applicable verification, start the
preview, and report the URL, checks, assumptions, and remaining steps.
```

</details>

## Everyday requests

Keep working through your assistant once the site is running:

| You want to… | Ask your assistant |
| --- | --- |
| Preview the site | "Start the local preview and give me its URL." |
| Resume unfinished work | "Continue the authorized local build from the current source and handoff, preserve established decisions, and report the preview and remaining acceptance." |
| Make a day-2 change | Use the [day-2 prompt](docs/prompt-library.md#day-2-change-on-a-live-site) for pages, rebrands, forms, languages, video, maps, opening hours, and analytics. |
| Check before launch | Use the [pre-launch quality prompt](docs/prompt-library.md#pre-launch-quality-and-launch-readiness-checks) for route weight, accessibility, share images, and launch readiness. |
| Bring an older site up to date | Use the [existing-site update prompt](docs/prompt-library.md#bringing-an-existing-site-up-to-date) to review and integrate dependencies, skills, and Baseline features. |
| Redesign an existing site | Use the [redesign prompt](docs/prompt-library.md#significant-redesign-of-an-existing-site), or [rehearse it on a copy first](docs/prompt-library.md#rehearse-the-redesign-on-a-copy-then-take-it-live). |
| Take a new Baseline release | Use the [standards release prompt](docs/prompt-library.md#taking-a-standards-release-on-a-site); [standards releases](docs/standards-releases.md) explains what a release pins. |

For manual scripting and troubleshooting, see the [command reference](docs/commands.md) and [handoff checks](docs/commands.md#before-handoff).

## Documentation

| Area | Guides |
| --- | --- |
| Setup, workflow & tools | [Getting started](docs/getting-started.md) · [Delivery workflow](docs/site-delivery-workflow.md) · [Command reference](docs/commands.md) · [Agent & MCP setup](docs/agent-documentation.md) |
| Art direction, tokens & design review | [Design canvas](docs/design-canvas.md) · [Art direction](docs/art-direction-workflow.md) · [Design framework](docs/design-framework.md) |
| Components, sections & pattern packs | [Reusable public patterns](docs/reusable-public-patterns.md) · [Site section kit](docs/site-section-kit.md) · [Pattern packs](docs/pattern-packs.md) · [Native composition](docs/native-composition.md) |
| CMS editing & migrations | [Editorial canvas](docs/emdash-editorial-canvas.md) · [Editor experience](docs/editor-experience.md) · [WordPress migration](docs/wordpress-migration.md) |
| Deployment, registry & recovery | [Production deployment](docs/production-deployment.md) · [Platform profiles](docs/platform-profiles.md) · [Site registry](docs/site-registry.md) · [Support boundaries](docs/support-boundaries.md) |
| Updates & standards releases | [Baseline updates](docs/baseline-updates.md) · [Standards releases](docs/standards-releases.md) · [Reviewed upstream maintenance](docs/automated-upstream-updates.md) |

[Browse all documentation →](docs/README.md)

## Before publishing

EmDash runs locally with SQLite and local media; no cloud account is needed to start. Static content changes require a rebuild to publish. Hosting, authentication, and launch acceptance depend on the chosen setup. Cloudflare requires separate configuration and verification, and deploying CMS code does not transfer its database or media ([tested scope and limitations](docs/support-boundaries.md)).

## Contribute

Improving Baseline itself? Start with [CONTRIBUTING.md](CONTRIBUTING.md) for architecture, compatibility, verification, and skill ownership.

Baseline is [MIT licensed](LICENSE). Bundled materials retain their [third-party notices](THIRD_PARTY_NOTICES.md); participation follows the [Code of Conduct](CODE_OF_CONDUCT.md). Report security problems privately as described in [SECURITY.md](SECURITY.md).
