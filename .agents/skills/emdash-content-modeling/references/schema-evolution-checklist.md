# Schema Evolution & Brownfield Migration Checklist

This reference provides concrete patterns for evolving an EmDash content model on a live site without downtime or data corruption.

For `blocks` fields and retained block-type versions, use [versioned-blocks.md](versioned-blocks.md) instead of the relational SQL examples below. Block schema updates, activation and stored-content migration are separate native API operations.

## Brownfield Evolution Protocol (Existing Live Sites)

When modifying content models on an active site with existing content in SQLite (`data.db`) and Cloudflare D1 (or a legacy CMS migration), follow this zero-downtime, non-destructive sequence:

### Step 1: Audit & Backup
1. Inspect existing table schemas (`PRAGMA table_info(...)`).
2. Identify smells:
   - Repeated JSON arrays that should be relational rows.
   - Ambiguous free-text fields where editors type inconsistent strings.
   - Orphaned, confusing, or unused legacy fields (e.g. free-text location notes, scratch marker columns).
3. Create a snapshot backup before running schema modifications. On Workers, record a D1 Time Travel bookmark as the recovery point and take a verified copy with `npm run db:export-d1` (plain `wrangler d1 export` refuses databases with EmDash's FTS5 search tables). For a change that rewrites or migrates existing rows, rehearse it on that copy first with `npm run db:rehearse` and compare row counts; see `docs/cloudflare-backup-restore.md`.
4. **Present the Schema Evolution Plan to the user:**
   Do not modify tables immediately without presenting a plain-English proposal:
   > **Content Model Audit Findings**
   > We identified the following areas to improve in your database:
   > - *[Smell]*: E.g., Event schedule sessions are crammed inside free-text fields.
   > - *[Proposal]*: Extract into a dedicated `sessions` collection linked to `events`.
   >
   > **Recommended Action:**
   > 1. **(Recommended) Execute the zero-downtime migration:** Register new collections, run the migration script, and update templates with dual-read fallbacks.
   > 2. **Adjust schema proposals:** Modify proposed collection names or fields before migrating.

### Step 2: Schema Registration
1. Register new collections in `_emdash_collections`.
2. Register new or modified fields in `_emdash_fields` (including `options` for select enums).
3. Register new relations in `_emdash_relations` (e.g. `events_sessions`, `sessions_locations`).
4. Update `.emdash/schema.json` and project types (`npm run build` or `npm run typecheck`).

### Step 3: Data Migration Scripting
Write an idempotent Node.js migration script using `node:sqlite` (or `better-sqlite3` depending on environment):
1. Read existing rows from the source table.
2. Transform and generate new normalized child entries with valid ULIDs and translation groups.
3. Insert relation records into `_emdash_content_references` mapping `parent_group` to `child_group`.
4. Keep the legacy column populated as a fallback during the transition phase.

### Step 4: Backward-Compatible Astro Templates (Dual-Read Pattern)
Never break existing page rendering while migrating. Components accept both relational data and legacy fields:

```astro
---
// Dual-read fallback pattern
const rawRelational = Astro.props.sessions || item.sessions;
const relationalRows = Array.isArray(rawRelational) && rawRelational.length
  ? rawRelational.map((s: any) => ({
      ...(s.data || s),
      location: s.data?.location_text ?? s.location_text ?? s.location
    }))
  : [];

const legacySchedule = Array.isArray(data.schedule) ? data.schedule : [];
// Prefer relational rows if populated; fall back to legacy array
const scheduleRows = relationalRows.length ? relationalRows : legacySchedule;
---
```

### Step 5: The 3-Way Multi-Environment Parity Protocol
Every schema and data change must be applied and verified across all three environments:

1. **Local SQLite (`data.db`):** Run the migration script locally. Test with `npm run dev` and `npm run typecheck`.
2. **Cloudflare D1 (`<db-binding>`):**
   - Export SQL statements or write a dedicated `.sql` migration script.
   - Execute via Wrangler: `npx wrangler d1 execute <db-name> --remote --file=scripts/<migration>.sql`.
   - Rebuild and deploy the Cloudflare Worker with the site's own build and deploy commands (look them up in `package.json`; Baseline ships no `build:cloudflare` or `deploy:cloudflare` script, and a bare `wrangler deploy` skips the site's checks).
   - Verify live rendered HTML on `workers.dev` or production domain.
   - Verify structural parity with the installed `npm run db:diff` instead of comparing schemas by hand: capture a closed, consistent local SQLite copy, then compare it against a saved snapshot or an explicit D1 target (`--config`, `--env`, `--account`, `--database`). It also enforces the 50-physical-column budget. Exit 0 is verified equal, 1 is drift, 2 is unverified. It never migrates or writes either database. See `docs/database-workflow.md`.
3. **Version-Controlled Seed (`seed/seed.json`):**
   - Sync the new collections, fields, relations, and migrated entries into `seed/seed.json`. To derive it from a database, use the installed `npm run db:export-seed` with a private allowlist policy (`docs/database-workflow.md`) rather than `npx emdash export-seed --with-content`, which would copy client content and personal data into Git. It stages a candidate and never replaces `seed/seed.json`; review the candidate and receipt, replace the file deliberately and rehearse it with `emdash seed` in a disposable database.
   - Use `npm run db:diff -- ... --seed seed/seed.json` to confirm the seed matches the database's logical schema.
   - Ensures fresh clones or team checkouts reproduce the exact evolved data model.

### Step 6: Navigation & Menu Synchronization
When splitting entities, adding new categories, or reordering items:
1. Update database menus (`_emdash_menus` and `_emdash_menu_items`) across all configured locales.
   - Set explicit `sort_order` and matching `parent_id`.
2. Update template fallback order arrays (e.g. category or directory sort order lists in layout shells).
3. Verify mobile submenus, disclosure dropdowns, and breadcrumbs.

### Step 7: Safe Field Pruning & Deprecation
Once new structures are verified live:
1. Remove deprecated field definitions from `_emdash_fields` so editors no longer see obsolete, confusing inputs in the EmDash admin UI.
2. Keep the database columns in the table (or leave them nullable) so historical backups remain restorable.
3. Document retired fields and their migration paths in the repository audit log.

## Concrete Migration Templates & Queries

## 1. Relational Junction Queries in EmDash

When querying parent entries with child references (e.g. `events` with child `sessions`, `speakers`, `documents`):

```typescript
// Querying an entry with expanded relational references
const result = await getEmDashEntry("events", slugOrId, {
  references: {
    speakers: { limit: 100 },
    sessions: { limit: 100 },
    documents: { limit: 100 }
  },
  locale
});

const speakers = (result.entry?.references?.speakers?.entries || []) as Entry[];
const sessions = (result.entry?.references?.sessions?.entries || []) as Entry[];
const documents = (result.entry?.references?.documents?.entries || []) as Entry[];
```

## 2. Safe SQLite & D1 Data Migration Template

When writing a migration script to normalize embedded data into child rows:

```javascript
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";

const db = new DatabaseSync("data.db");

// Helper to generate a 26-char ULID-like identifier if needed
function generateId() {
  return "01M" + crypto.randomBytes(11).toString("hex").toUpperCase().slice(0, 23);
}

// 1. Fetch parent rows containing legacy embedded data
const parents = db.prepare("SELECT id, slug, translation_group, locale, legacy_sessions FROM ec_events WHERE legacy_sessions IS NOT NULL").all();

for (const parent of parents) {
  const sessions = JSON.parse(parent.legacy_sessions || "[]");
  for (const session of sessions) {
    const childId = generateId();
    const childGroup = generateId();

    // 2. Insert normalized child entry
    db.prepare(`
      INSERT INTO ec_sessions (id, translation_group, locale, status, title, format, day, start_time, location_text, created_at, updated_at)
      VALUES (?, ?, ?, 'published', ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `).run(childId, childGroup, parent.locale, `${parent.slug} - ${session.title}`, session.format, session.day, session.start_time, session.location);

    // 3. Link via _emdash_content_references
    db.prepare(`
      INSERT INTO _emdash_content_references (id, relation_id, parent_group, child_group, sort_order, created_at)
      VALUES (?, ?, ?, ?, 0, datetime('now'))
    `).run(generateId(), "events_sessions_relation_id", parent.translation_group, childGroup);
  }
}
```

## 3. Remote Cloudflare D1 Migration Execution

Always write D1 migrations to `.sql` files to avoid shell escaping issues with Unicode characters or special symbols:

```bash
# Execute against remote D1 database
npx wrangler d1 execute <database-binding-name> --remote --file=scripts/migration.sql
```

## 4. Pruning Obsolete Fields from the Admin UI

To prevent editors from entering stale data into deprecated fields without dropping underlying table columns:

```sql
-- Remove field registration so it disappears from the EmDash editor
DELETE FROM _emdash_fields WHERE collection_id = 'events_collection_id' AND slug IN ('old_field_slug_1', 'old_field_slug_2');
```

Always back up the existing rows from `_emdash_fields` before deletion.
