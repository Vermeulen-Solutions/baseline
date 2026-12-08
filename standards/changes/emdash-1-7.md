---
bump: minor
platforms: [emdash]
areas: [dependencies, tooling, skills, docs]
adoption: manual
visible: no
database: yes
packages: [emdash@1.7.1, @emdash-cms/auth@1.7.1]
---

# EmDash 1.7.1

Baseline pins `emdash` and `@emdash-cms/auth` at 1.7.1 (admin and blocks 1.7.1, Kumo still 2.19.0) and moves the evaluated Forms target to 0.2.16. Two migrations run on the first request: `099_editorial_comments` adds two tables for editorial comments, and `100_options_prefix_index` adds one index on SQLite and D1. EmDash's development endpoints (the dev-bypass sign-ins, dev reset, dev emails) now answer only under `astro dev`. On Workers, scheduled publishes purge Workers Cache only when `src/worker.ts` exports EmDash's new `EmDashWorker` class. Editors gain review threads on entries, fields and text.

The reviewed adapters name 1.7.1 with its table catalog (74 tables). The hosted-auth probe also accepts 1.6.0, and on 1.7.1 reports a site that signs in through Cloudflare Access (`externalAuth: true`) instead of failing it. The editor and importer rehearsals follow two 1.7 behaviours: a save that changes nothing keeps `_rev`, and the importer reports skipped menus. No starter page changes.

## For sites

Follow [EmDash 1.7 upgrade](../../docs/emdash-1.7-upgrade.md): back up and rehearse the database, then update core, auth, Kumo-pinned plugins (Forms 0.2.16) and, on Workers, `@emdash-cms/cloudflare@1.7.1` and any `sandbox-workerd` runner (0.9.10, with `npm update miniflare`) together, and confirm one copy with `npm ls emdash`. On Workers, switch `src/worker.ts` to the `EmDashWorker` re-export (or extend the class when the site has its own `fetch` or `scheduled`). Move any site script that calls a dev-bypass route against a built server to `astro dev`. Cloudflare Access sites keep `autoProvision` on for the first sign-in and consider `matchGroupsBy: "id"`. After the deploy, check that `GET /_emdash/api/health` reports 1.7.1, and tell editors about editorial comments.
