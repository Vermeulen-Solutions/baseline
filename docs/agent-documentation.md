# AI Agent & Harness Configuration

Baseline keeps repository instructions, skills and npm commands independent of a particular agent harness. Instruction discovery, skill discovery and MCP configuration still depend on the tool and version you use.

Whether you use Claude Code, OpenAI Codex, Cursor, OpenCode, Windsurf, Antigravity, OMP, Hermes, Aider or another assistant, the maintained project sources are:

1. **Repository Instructions (`AGENTS.md`):** Repository rules, architectural boundaries and verification standards. Ask your assistant to read this file if its harness does not load it automatically.
2. **Project Skills (`.agents/skills/`):** `SKILL.md` files and references covering site discovery, art direction, component quarantine and CMS modeling. Use native skill discovery where supported; otherwise explicitly read the applicable skill and its relevant references.
3. **Model Context Protocol (MCP):** Open JSON-RPC standard for live framework documentation, community `DESIGN.md` systems, UI component sourcing, visual prototyping, and site content management (see [`.mcp.example.json`](../.mcp.example.json)).
4. **Deterministic Shell Tooling:** Standard npm commands (`npm run ...`) runnable in any bash, PowerShell, or automated execution environment.

For optional installed-project discovery, use `npm run baseline:inspect -- --json` after installing dependencies. It reports source-derived facts and paths without executing project configuration. See [scope and limits](project-inspection.md); it does not replace repository instructions, skills or verification.

---

## Harness Integration Quick-Reference

| Agent / Harness | Repository instructions | Skill discovery | MCP configuration |
| :--- | :--- | :--- | :--- |
| **OpenAI Codex** | `AGENTS.md` | `.agents/skills/` | `.codex/config.toml`, under `mcp_servers` |
| **Claude Code** | Supported versions load `AGENTS.md` when no project `CLAUDE.md` takes precedence; see below | Native project skills use `.claude/skills/`; explicitly read Baseline's `.agents/skills/` when needed | Project `.mcp.json` |
| **Cursor** | `AGENTS.md` | `.agents/skills/` or `.cursor/skills/` | Project `.cursor/mcp.json` |
| **OpenCode** | `AGENTS.md` | `.agents/skills/` or `.opencode/skills/` | `opencode.json` / `opencode.jsonc`: `mcp` in v1, `mcp.servers` in v2 |

For Claude Code versions before native `AGENTS.md` support, or projects already using `CLAUDE.md`, add `@AGENTS.md` to that file so the shared instructions remain included. Prefer that import over a Windows symlink. Keep Baseline's skills canonical in `.agents/skills/`; reading a skill explicitly does not require creating a second managed copy.

Other harnesses need their own configuration. For example, Windsurf/Cascade exposes **Open MCP config file** in its MCP settings; it does not use Cursor's project path. Use the installed tool's settings and documentation for Antigravity, OMP, Hermes and other clients rather than assuming another client's JSON is accepted. Aider can explicitly include instructions with `--read AGENTS.md`.

See official client documentation: [Codex MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli), [Codex skills](https://developers.openai.com/codex/skills/), [Claude instructions](https://code.claude.com/docs/en/memory#agentsmd), [Claude skills](https://code.claude.com/docs/en/skills), [Cursor rules](https://cursor.com/docs/context/rules), [Cursor skills](https://cursor.com/docs/skills), [Cursor MCP](https://cursor.com/help/customization/mcp), [OpenCode rules](https://docs.opencode.ai/docs/rules/), [OpenCode skills](https://docs.opencode.ai/docs/skills/), [OpenCode MCP](https://docs.opencode.ai/docs/mcp-servers/), [Cascade MCP settings](https://docs.windsurf.com/windsurf/cascade/mcp). These are documented setup paths, not a claim that every client/version has been exercised locally.

---

## 1. Connecting Official Documentation via MCP

Allow your coding assistant to consult live, up-to-date Astro and EmDash documentation without hallucinating deprecated APIs.

### Claude Code and Cursor:

The root [`.mcp.example.json`](../.mcp.example.json) contains only the two public documentation servers. Generated static projects include only Astro documentation; they do not need EmDash tools. For Claude Code, merge the entries into project `.mcp.json`. For Cursor, merge them into `.cursor/mcp.json`. Preserve existing settings; do not overwrite a configured file. Other clients may require a different schema, as shown below.

```json
{
  "mcpServers": {
    "astro-docs": {
      "type": "http",
      "url": "https://mcp.docs.astro.build/mcp"
    },
    "emdash-docs": {
      "type": "http",
      "url": "https://docs.emdashcms.com/mcp"
    }
  }
}
```

### OpenAI Codex Configuration:
Merge project connections into `.codex/config.toml` (project configuration must be trusted by Codex):

```toml
[mcp_servers.astro-docs]
url = "https://mcp.docs.astro.build/mcp"

[mcp_servers.emdash-docs]
url = "https://docs.emdashcms.com/mcp"
```

### OpenCode Configuration:

Check `opencode --version` before merging entries into `opencode.json` or `opencode.jsonc`. OpenCode v1 places server names directly under `mcp` and uses the `remote` transport value:

```json
{
  "mcp": {
    "astro-docs": {
      "type": "remote",
      "url": "https://mcp.docs.astro.build/mcp"
    },
    "emdash-docs": {
      "type": "remote",
      "url": "https://docs.emdashcms.com/mcp"
    }
  }
}
```

OpenCode v2 nests server names under `mcp.servers`:

```json
{
  "mcp": {
    "servers": {
      "astro-docs": {
        "type": "remote",
        "url": "https://mcp.docs.astro.build/mcp"
      },
      "emdash-docs": {
        "type": "remote",
        "url": "https://docs.emdashcms.com/mcp"
      }
    }
  }
}
```

Both versions connect configured servers by default. To disable one, v1 uses `enabled: false`; v2 uses `disabled: true`. Both support `{env:NAME}` substitution. See the official [v1](https://docs.opencode.ai/docs/mcp-servers/) and [v2](https://opencode.ai/v2/docs/mcp-servers) documentation and use your installed version's schema rather than mixing them.

Omit `emdash-docs` for static profiles. In every client, inspect its MCP server/tool list and make a documentation search to verify the actual connection. In Codex, `codex mcp list` shows registered servers; a successful tool call verifies availability.

On the root EmDash foundation, this additional command probes the public documentation servers directly:

```sh
npm run check:docs-mcp
```

It prints the results as JSON and writes no file; `npm run check:docs-mcp -- --out audit/<new-dated-folder>/docs-mcp-check.json` saves them as a receipt, and an existing file under `audit/` is refused unless `--overwrite` is also given. It does not load or validate your agent's configuration and cannot establish that your client has registered either server. Generated static projects do not include this command. On Windows PowerShell use `npm.cmd` / `npx.cmd` for npm examples in this guide.

---

## 2. Optional Design & UI Superpowers via MCP

During **Stage 4 (Art Direction)**, [shared reference research](../.agents/skills/site-art-direction/references/reference-research.md) supplies websites, prompt libraries, and community systems directly to browser concept work (`npm run design:review`). During **Stage 4.5 (Component Quarantine)**, the optional tools below support reference lookup and component sourcing while preserving native CSS tokens and real browser verification:

| MCP / Reference Tool | Role in Baseline Workflow | Tier / Access |
| :--- | :--- | :--- |
| **[designmd.ai MCP](https://designmd.ai/mcp)** (`designmd-mcp`) | Optional shared-research access to community `DESIGN.md` systems ([designmd.ai/explore](https://designmd.ai/explore)); inspect and adapt selected systems rather than copying them. Public references can be read without a key. | Free (Search requires no key; free key for download) |
| **[Inspicado MCP](https://inspicado.com/mcp)** (`https://inspicado.com/api/mcp`) | Optional shared-research access to real product websites, sections and UX flows (`search_sites` + `capture:routes` for whole-site candidates; `search_sections` / `search_pages` / `get_resource` for UX anatomy via `site-art-direction/references/inspicado-mcp.md`). | Free with an Inspicado OAuth account (no API key; occasional browser check at `https://inspicado.com/verify`) |
| **21st.dev MCP** (`@21st-dev/magic`) | Optional component-blueprint source after direction selection; a candidate pattern is recorded, licensed, inspected and transmuted through component quarantine on `/_styleguide`. | Free / Open Registry |
| **Nicelydone MCP / Refero.design** | Optional real-world UX references for shared research: actual screens, flows, filter bars and onboarding patterns. Treat a hit as a shortlist candidate, not a design decision. | Freemium / Web |
| **Official Figma MCP** *(Optional)* | Inspect layers and layout tokens if a client hands off an existing Figma file. | Free |

### Reviewing selected references

All of these are optional access paths to the same shared research step, not separate approval stages. Read public/local reference files directly when possible; an MCP connection is only transport. For each selected prompt, system, template, screen or blueprint, identify its source and provenance, inspect the actual source or render, run `npm run design:prompt-check` on textual instructions, and use the [adaptation pass](../.agents/skills/site-art-direction/references/external-prompt-adaptation.md) to record keep/change/refuse decisions. Component blueprints add the [quarantine](../.agents/skills/astro-site-design/references/component-quarantine.md) steps and cannot choose the direction. A metadata hit alone establishes no source, licence or rendered quality.

### Enabling `inspicado`, `designmd-mcp`, `21st-dev`, and `nicelydone`

For Streamable HTTP clients such as **Claude Code** (`.mcp.json`) or **Cursor** (`.cursor/mcp.json`), Inspicado requires no API key and authenticates via OAuth on first connection:

```json
{
  "mcpServers": {
    "inspicado": {
      "type": "http",
      "url": "https://inspicado.com/api/mcp"
    },
    "designmd": {
      "command": "npx",
      "args": ["-y", "designmd-mcp"],
      "env": {
        "DESIGNMD_API_KEY": "dk_your-key-here"
      }
    },
    "21st-dev": {
      "command": "npx",
      "args": ["-y", "@21st-dev/magic@latest"],
      "env": {
        "API_KEY": "<YOUR_21ST_DEV_API_KEY>"
      }
    },
    "nicelydone": {
      "type": "http",
      "url": "https://mcp.nicelydone.club/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_NICELYDONE_API_KEY>"
      }
    }
  }
}
```

For **OpenAI Codex** (`.codex/config.toml`), add `[mcp_servers.inspicado]` with `url = "https://inspicado.com/api/mcp"`. For **OpenCode** (`opencode.json` / `opencode.jsonc`), add `"inspicado": { "type": "remote", "url": "https://inspicado.com/api/mcp" }` under `mcp` (v1) or `mcp.servers` (v2). If Inspicado returns `403 verification_required`, open `https://inspicado.com/verify` in a browser with the same signed-in account and retry once after completing the check.

> [!TIP]
> **Browser-native design review:** At the Stage 4 checkpoint and during live section rollout, serve HTML/browser concepts and live Astro routes with `npm run design:review` (**Studio Shell v3**: automatic IPv4/IPv6 loopback `--proxy` failover across `127.0.0.1`, `[::1]`, and `localhost`, `Dual` `1440px`/`390px` preview, `Site` bird's-eye overview, 4-up Taste Compass, Settle & Carry Across DNA cards, Round Time Machine before/after wipe curtain, blind `A/B/C` 3-up remixing, focal-point and real-pixel contrast inspector, 0%–100% Motion Scrubber, honest live `Checks` states (`Connecting`, `Proxy error`, `Unavailable`, `Checks OK`) with silent-defect diagnostics, `Explore | Harden` posture with nearest-token `Snap` hints, top-bar `Tune` drawer with WCAG contrast and motion sliders, CMS stress-test presets, fast inner-loop `Agent ready` heartbeats and `apply-copy`/`apply-focal`/`apply-token` helpers, and stripped `EN | FR` Client Review Mode via `--client-share`, with no separate desktop canvas app required). Local lane/token tooling (`npm run design:tokens`) and `/_styleguide` also run without external services. See [Design Canvas](design-canvas.md) and [Art Direction Workflow](art-direction-workflow.md).

---

## 3. Site-Level EmDash CMS MCP Setup

Connect your MCP client's supported OAuth flow to `/_emdash/api/mcp`, sign in as the intended existing account and keep only the scopes needed for its task. EmDash checks both scopes and the account's role. Personal access tokens can also be created and revoked in **Admin → Users → API tokens**. Use these supported interfaces for hosted sites and D1. See the [MCP authentication and scope contract](https://docs.emdashcms.com/reference/mcp-server/).

For a local Node/SQLite instance, the compatibility helper below supports explicit account selection, a read-only plan, finite expiry and owner-bound revocation against EmDash's local SQLite token table (for hosted D1 instances, manage tokens in the Admin UI rather than running local SQL helpers). Do not use this fallback to mutate production databases; follow the runtime's recovery procedure before any authorized production mutation.

```bash
# Help only; does not open or create a database:
npm run mcp:token -- --help
# Inspect the proposed read-only grants for an existing account:
npm run mcp:token -- --db data.db --user editor@example.test --preset read-only --url http://localhost:4321
# Create only after reviewing that plan; use the actual origin printed by Astro:
npm run mcp:token -- --db data.db --user editor@example.test --preset read-only --url http://localhost:4321 --apply
# Plan revocation, then repeat with --apply to revoke exactly this owner's token:
npm run mcp:token -- --db data.db --user editor@example.test --revoke TOKEN_ID
```

| Preset | Grants | Minimum existing role |
| --- | --- | --- |
| `read-only` (default) | Content, media, schema and settings reads | Editor |
| `content-authoring` | Content and media reads/writes | Contributor |
| `setup` | Core content/media/schema/settings writes, taxonomy and menu management | Admin |

Presets never grant `admin`, plugin-tool or site-transfer scopes. `setup` is explicit elevated access. For narrower or advanced grants, use `--scopes` with an exact comma-separated list instead of `--preset`; invalid scopes and grants beyond the chosen account's role are rejected rather than silently expanded or clamped. For example, a Subscriber can hold `--scopes content:read,media:read`. Note that `content:write` also grants taxonomy/menu writes for compatibility; publication, owned-content limits and draft visibility still follow the account role. A read-only token for an administrator may therefore read drafts.

Draft read access is also broader than edit ownership: a Contributor can read another user's draft while being unable to edit it or publish their own draft. The authoring preset therefore does not isolate private drafts by owner. Use a Subscriber with the narrower read scopes above when access should cover only published content; recheck permissions and unpublished draft/term behavior for sensitive deployments.

No account is selected or created automatically. `--db` must name an existing, non-linked local file; `--user` must resolve to one existing account. Without `--apply`, the helper opens the database read-only and returns a JSON plan with no secret. Creation returns the token once in JSON, its ID, owner, exact grants and expiry; only its hash is stored in the database. Expiry defaults to 30 days; override it with `--expires-at <future-ISO-timestamp>`. Keep the token in private client settings using the client schema above; do not commit the creation output. Static profiles have no EmDash MCP endpoint.

### MCP Tool Action-Tier Safety Matrix

Configure client tool-approval rules by action risk so an agent never triggers an external write or live site mutation without confirmation:

| Action tier | Examples | Recommended client approval setting |
| --- | --- | --- |
| `reads-only` | Docs MCP lookup (`astro`, `emdash`), `content:read`, `media:read`, `schema:read`, `design:review -- list`, git status/diff reads | Allow automatically within session scope |
| `writes-draft-or-local` | Saving draft EmDash entries, uploading staged media to a local/disposable instance, resolving local `design:review` comments, writing concept HTML under `audit/visual-concepts/` | Prompt on first write or restrict to explicitly authorized local/disposable target |
| `publishes-or-mutates-live` | EmDash publish, delete, schema/menu write or media overwrite tools on a live site (`content:write`, `media:write`, `schema:write`, `settings:manage`, `taxonomies:manage`, `menus:manage`, `publish`), external issue-tracker create/update calls, remote deploy or DNS mutations | Pin to `"ask"` in client settings so every live mutation requires explicit user confirmation |

On EmDash sites, enforce draft-only publishing and scheduling server-side across every automation channel: issue `content-authoring` tokens to a dedicated **`Contributor`** account as primary defense in depth (natively prevented from publishing or scheduling across MCP, EmDash CLI, and REST API), keep `POLICY.publish.draftOnlySources: ['mcp']` active in `src/plugins/handover-policy/`, and list any elevated **`Editor`** or **`Admin`** automation account user IDs or emails in `POLICY.publish.draftOnlyActors` (or `draftOnlyUserIds`) so EmDash CLI and REST API requests (`origin.source === 'api'`) remain restricted to drafts alongside field, block, revision-restore, and delete locks ([editor experience](editor-experience.md#9-lock-layout-structure-and-keep-aimcp-edits-in-draft)).

---

## 4. Starting a Task With Any Agent

See the [AI Developer Prompt Library](prompt-library.md) for copy-paste starter, redesign, maintenance and cutover prompts (or `README.md` Quickstart for a new EmDash, Static or Static + Sveltia site). Report only observed checks and leave unperformed browser, editor or deployment acceptance pending.
