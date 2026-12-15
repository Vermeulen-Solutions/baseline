# AI Content Management & Live-Site CLI/MCP (Post-Deployment)

Read this reference when configuring `/_emdash/api/mcp`, authenticating `npx emdash` CLI against a live site or a production-copy local dev server, or updating entries, taxonomies, and references on EmDash 1.5+. See `../SKILL.md` for initial platform setup and deployments.

## Connect EmDash MCP & CLI

If the user wants an AI assistant or coding agent to create or update CMS content, make connecting to the deployed site's EmDash MCP endpoint a post-deployment setup step. This is per site and independent of hosting and registry plugins. EmDash's site MCP is enabled by default at `/_emdash/api/mcp`; it manages CMS data, not Astro source code or deployments. The separate EmDash Docs MCP only searches documentation and cannot access site content.

Give the user the deployed endpoint, `https://<site-domain>/_emdash/api/mcp`, and configure it using the chosen assistant's current instructions for remote Streamable HTTP MCP servers. Client setup syntax and OAuth support vary, so do not write one harness's CLI command as the universal setup. Prefer OAuth when supported; authorize only the scopes needed, normally `content:read` and `content:write` for content editing. A personal access token is another option where the client supports bearer-token configuration; generate one with `npm run mcp:token` (or `--d1=<db>` for Cloudflare). EmDash still enforces the connected user's role. Cloudflare Access, if enabled, is an additional gate and does not replace EmDash authorization. The local EmDash dev bypass works only against localhost and must not be treated as production authentication.

After authorization, verify that the assistant can list collections and read a representative content item. For a create request, inspect the collection schema first, then create a draft and let the user review it before publishing. A CMS write changes stored content immediately; it does not require a code deployment when an existing server-rendered route already displays that collection. New collections, Astro templates, routes, or visual changes are code work and require a deployment.

The EmDash CLI is a harness-independent alternative for precise or repeatable operations. From the site project, authenticate to the deployed instance and check the identity:

```sh
npx emdash login --url https://<site-domain>
npx emdash whoami --url https://<site-domain>
npx emdash schema list --url https://<site-domain>
npx emdash schema get <collection> --url https://<site-domain>
```

The CLI can create a draft from a JSON file with `npx emdash content create <collection> --file post.json --slug <slug> --draft --url https://<site-domain>`. New content is published by default if `--draft` is omitted, so preserve draft-and-review behavior unless the user explicitly requests publishing. For updates, read the item first and pass its `_rev` token to `content update`. See the current [EmDash AI tools guide](https://docs.emdashcms.com/guides/ai-tools/), [MCP reference](https://docs.emdashcms.com/reference/mcp-server/), and [CLI reference](https://docs.emdashcms.com/reference/cli/) before relying on commands or scopes.

## Changing content on a live site: what EmDash 1.5.0 needs

These held on a real site's day of content corrections (November 2026). Check the MCP reference for a later version before relying on them.

- **Token lifetime.** `emdash login` stores an access token and a refresh token in `~/.config/emdash/auth.json`, keyed by the site URL. The access token lasts a few hours. Any `npx emdash` command against the site refreshes it. A script or MCP client that reads the stored token directly gets `401 INVALID_TOKEN` once it expires: run one CLI command (for example `content list`) and retry, rather than asking the owner for a new token.
- **Updates.** `content_update` and `content_publish` need the `_rev` from a fresh `content_get`. `data` merges, so send only the fields that change. `taxonomies` replaces only the taxonomies it names; terms are given by slug in the entry's locale (`taxonomy_list_terms` lists them).
- **Links between entries.** Reference fields have no MCP tool. Set them through the content API: `PUT /_emdash/api/content/<collection>/<id>` with `{ "references": { "<field>": ["<id>", …] } }` and the stored bearer token. This replaces that field's links. On a collection with revisions it stages a draft, so the public site does not change until you publish it: check with `content_compare`, then call `content_publish`. Verify with `GET /_emdash/api/content/<target collection>/<target id>/references/<relation>/parents`.
- **Translations of linked entries.** In 1.5.0, creating a translation of an entry whose collection has reference fields failed (`table ec_<collection> has no column named <field>`). Links follow the translation group, so the other locale's pages still showed the linked entry; say so rather than retrying.
- **When the owner will see it.** A CMS write is stored at once, but a site that caches public pages shows the change only when that page's cache expires (an hour on some sites); a deploy starts a fresh cache on a site whose cache is keyed by build. Tell the owner when the change will show.
- **The local dev server.** The dev bypass signs in a browser; the CLI, the content API and the MCP endpoint still answer `401` without a login. When the local database is a copy of a deployed site, `emdash login --url http://127.0.0.1:<port>` prints the *deployed* site's device page, where the code is refused. Instead, open `http://127.0.0.1:<port>/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin`, then `http://127.0.0.1:<port>/_emdash/admin/device` in the same browser, and enter the code there. The login is saved in `auth.json` under `path:<folder the command ran in>`, not under the local URL; scripts that read the file must look it up there. To serve the live site's content on the local dev server instead of a drifted local copy, use `npm run db:export-d1` and then `npm run db:local-copy` (see the [command reference](https://github.com/Vermeulen-Solutions/baseline/blob/main/docs/cloudflare-backup-restore.md#production-content-on-the-local-dev-server)).
