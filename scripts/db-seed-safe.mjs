import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { validateSeed } from 'emdash';

const SLUG = /^[a-z][a-z0-9_]{0,62}$/;
const quoted = (name) => `"${name.replaceAll('"', '""')}"`;
const emdashCli = fileURLToPath(new URL('../node_modules/emdash/dist/cli/index.mjs', import.meta.url));

function assertClosedDb(databasePath) {
  if (['-wal', '-shm', '-journal'].some((suffix) => fs.existsSync(databasePath + suffix))) {
    throw new Error(`Refusing open database with active WAL/SHM/journal sidecar: ${databasePath}`);
  }
}

function hasOpaqueRef(value, depth = 0) {
  if (depth > 50 || value === null || value === undefined) return false;
  if (typeof value === 'string') return value.startsWith('$ref:');
  if (typeof value !== 'object') return false;
  if (Object.hasOwn(value, '$media')) return true;
  return Object.values(value).some((child) => hasOpaqueRef(child, depth + 1));
}

function serializeFieldValue(value) {
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value !== null && typeof value === 'object') return JSON.stringify(value);
  return value;
}

function loadAndValidateSeed(seedPath) {
  const absSeed = path.resolve(seedPath);
  if (!fs.existsSync(absSeed) || !fs.statSync(absSeed).isFile()) {
    throw new Error(`Seed file not found: ${seedPath}`);
  }
  const seed = JSON.parse(fs.readFileSync(absSeed, 'utf8'));
  const validation = validateSeed(seed);
  if (!validation.valid) {
    throw new Error(`Invalid seed file (${seedPath}): ${validation.errors.join('; ')}`);
  }
  return { absSeed, seed };
}

function normalizeResetCollections(resetCollections, seed) {
  const list = Array.isArray(resetCollections) ? resetCollections : [];
  const known = new Set([
    ...(seed.collections ?? []).map((collection) => collection.slug),
    ...Object.keys(seed.content ?? {}),
  ]);
  const normalized = [];
  for (const raw of list) {
    const slug = String(raw).trim();
    if (!slug) continue;
    if (!SLUG.test(slug) || !known.has(slug)) {
      throw new Error(`Unknown or invalid --reset collection slug: ${slug}`);
    }
    if (!normalized.includes(slug)) normalized.push(slug);
  }
  return normalized;
}

/**
 * Inspects a local EmDash SQLite database against a validated seed file without writing.
 * Classifies each entry in `seed.content` as `create`, `fill`, `preserve`, `skip-trashed`, or `reset`.
 */
export function planSafeSeed({
  databasePath = './data.db',
  seedPath = 'seed/seed.json',
  resetCollections = [],
} = {}) {
  const absDb = path.resolve(databasePath);
  const { absSeed, seed } = loadAndValidateSeed(seedPath);
  const reset = normalizeResetCollections(resetCollections, seed);
  const resetSet = new Set(reset);
  const databaseExists = fs.existsSync(absDb);

  const summary = { create: 0, fill: 0, preserve: 0, skipTrashed: 0, reset: 0 };
  const entries = [];

  let db = null;
  const tableSet = new Set();
  const columnsByTable = new Map();

  try {
    if (databaseExists) {
      assertClosedDb(absDb);
      db = new DatabaseSync(`${pathToFileURL(absDb).href}?immutable=1`, { readOnly: true });
      for (const row of db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
        tableSet.add(row.name);
      }
    }

    for (const [collectionSlug, items] of Object.entries(seed.content ?? {})) {
      if (!SLUG.test(collectionSlug)) {
        throw new Error(`Invalid collection slug in seed: ${collectionSlug}`);
      }
      const tableName = `ec_${collectionSlug}`;
      const hasTable = tableSet.has(tableName);
      let columns = columnsByTable.get(tableName);
      if (hasTable && !columns && db) {
        columns = new Set(db.prepare(`PRAGMA table_info(${quoted(tableName)})`).all().map((col) => col.name));
        columnsByTable.set(tableName, columns);
      }

      for (const entry of items ?? []) {
        const slug = entry.slug ?? entry.id;
        const locale = entry.locale ?? null;
        const data = entry.data && typeof entry.data === 'object' ? entry.data : {};

        if (!hasTable || !db) {
          summary.create += 1;
          entries.push({
            collection: collectionSlug,
            slug,
            locale,
            action: 'create',
            fieldsToFill: Object.keys(data).filter((key) => data[key] !== undefined && data[key] !== null && data[key] !== ''),
            skippedOpaqueFields: [],
          });
          continue;
        }

        const hasLocale = columns.has('locale');
        const rows = locale !== null && hasLocale
          ? db.prepare(`SELECT * FROM ${quoted(tableName)} WHERE slug = ? AND locale = ?`).all(slug, locale)
          : db.prepare(`SELECT * FROM ${quoted(tableName)} WHERE slug = ?`).all(slug);

        if (rows.length === 0) {
          summary.create += 1;
          entries.push({
            collection: collectionSlug,
            slug,
            locale,
            action: 'create',
            fieldsToFill: Object.keys(data).filter((key) => data[key] !== undefined && data[key] !== null && data[key] !== ''),
            skippedOpaqueFields: [],
          });
          continue;
        }

        const existing = rows.find((row) => row.deleted_at === null || row.deleted_at === '') ?? rows[0];
        const isTrashed = existing.deleted_at !== null && existing.deleted_at !== undefined && existing.deleted_at !== '';

        if (resetSet.has(collectionSlug)) {
          summary.reset += 1;
          entries.push({
            collection: collectionSlug,
            slug,
            locale,
            rowId: existing.id,
            action: 'reset',
            fieldsToFill: [],
            skippedOpaqueFields: [],
          });
          continue;
        }

        if (isTrashed) {
          summary.skipTrashed += 1;
          entries.push({
            collection: collectionSlug,
            slug,
            locale,
            rowId: existing.id,
            action: 'skip-trashed',
            fieldsToFill: [],
            skippedOpaqueFields: [],
          });
          continue;
        }

        const fills = [];
        const skippedOpaqueFields = [];
        for (const [fieldSlug, seedValue] of Object.entries(data)) {
          if (!SLUG.test(fieldSlug) || !columns.has(fieldSlug)) continue;
          if (seedValue === undefined || seedValue === null || seedValue === '') continue;
          if (hasOpaqueRef(seedValue)) {
            skippedOpaqueFields.push(fieldSlug);
            continue;
          }
          const current = existing[fieldSlug];
          if (current === null || current === undefined || current === '') {
            fills.push({ field: fieldSlug, value: serializeFieldValue(seedValue) });
          }
        }

        if (fills.length > 0) {
          summary.fill += 1;
          entries.push({
            collection: collectionSlug,
            slug,
            locale,
            rowId: existing.id,
            action: 'fill',
            fieldsToFill: fills.map((item) => item.field),
            fills,
            skippedOpaqueFields,
          });
        } else {
          summary.preserve += 1;
          entries.push({
            collection: collectionSlug,
            slug,
            locale,
            rowId: existing.id,
            action: 'preserve',
            fieldsToFill: [],
            skippedOpaqueFields,
          });
        }
      }
    }
  } finally {
    db?.close();
  }

  return {
    database: absDb,
    seed: absSeed,
    databaseExists,
    resetCollections: reset,
    summary,
    entries,
  };
}

/**
 * Applies a safe seed plan when `apply` is true; otherwise returns a dry-run plan without modifying files.
 * Missing records are created via `emdash seed --on-conflict=skip`, existing populated values and trashed
 * records are preserved, and empty fields on live existing rows are filled unless `noFill` is true.
 */
export function applySafeSeed({
  databasePath = './data.db',
  seedPath = 'seed/seed.json',
  apply = false,
  noFill = false,
  resetCollections = [],
  uploadsDir,
  skipMedia = false,
} = {}) {
  const plan = planSafeSeed({ databasePath, seedPath, resetCollections });
  const publicEntries = plan.entries.map(({ fills: _fills, ...rest }) => rest);

  if (!apply) {
    return {
      mode: 'dry-run',
      noFill,
      database: plan.database,
      seed: plan.seed,
      databaseExists: plan.databaseExists,
      resetCollections: plan.resetCollections,
      summary: plan.summary,
      entries: publicEntries,
    };
  }

  if (plan.databaseExists && plan.resetCollections.length > 0) {
    assertClosedDb(plan.database);
    const db = new DatabaseSync(plan.database);
    try {
      const existingTables = new Set(
        db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name),
      );
      db.exec('BEGIN IMMEDIATE');
      for (const collectionSlug of plan.resetCollections) {
        const tableName = `ec_${collectionSlug}`;
        if (existingTables.has(tableName)) {
          db.exec(`DELETE FROM ${quoted(tableName)}`);
        }
        if (existingTables.has('content_taxonomies')) {
          db.prepare('DELETE FROM content_taxonomies WHERE collection = ?').run(collectionSlug);
        }
        if (existingTables.has('revisions')) {
          db.prepare('DELETE FROM revisions WHERE collection = ?').run(collectionSlug);
        }
        if (existingTables.has('_emdash_revision_prune_queue')) {
          db.prepare('DELETE FROM _emdash_revision_prune_queue WHERE collection = ?').run(collectionSlug);
        }
        if (existingTables.has('_emdash_seo')) {
          db.prepare('DELETE FROM _emdash_seo WHERE collection = ?').run(collectionSlug);
        }
        if (existingTables.has('_emdash_content_bylines')) {
          db.prepare('DELETE FROM _emdash_content_bylines WHERE collection_slug = ?').run(collectionSlug);
        }
        if (existingTables.has('_emdash_content_references') && existingTables.has('_emdash_relations')) {
          db.prepare('DELETE FROM _emdash_content_references WHERE relation_id IN (SELECT id FROM _emdash_relations WHERE parent_collection = ? OR child_collection = ?)').run(collectionSlug, collectionSlug);
        }
        if (existingTables.has('_emdash_entry_locks')) {
          db.prepare('DELETE FROM _emdash_entry_locks WHERE collection = ?').run(collectionSlug);
        }
        const roomPrefix = `${collectionSlug}:`;
        if (existingTables.has('_emdash_room_updates')) {
          db.prepare('DELETE FROM _emdash_room_updates WHERE substr(room_id, 1, length(?)) = ?').run(roomPrefix, roomPrefix);
        }
        if (existingTables.has('_emdash_rooms')) {
          db.prepare('DELETE FROM _emdash_rooms WHERE substr(room_id, 1, length(?)) = ?').run(roomPrefix, roomPrefix);
        }
        if (existingTables.has('_emdash_comment_reactions') && existingTables.has('_emdash_comments')) {
          db.prepare('DELETE FROM _emdash_comment_reactions WHERE comment_id IN (SELECT id FROM _emdash_comments WHERE collection = ?)').run(collectionSlug);
        }
        if (existingTables.has('_emdash_comments')) {
          db.prepare('DELETE FROM _emdash_comments WHERE collection = ?').run(collectionSlug);
        }
        if (existingTables.has('_emdash_editorial_comments') && existingTables.has('_emdash_editorial_threads')) {
          db.prepare('DELETE FROM _emdash_editorial_comments WHERE thread_id IN (SELECT id FROM _emdash_editorial_threads WHERE collection = ?)').run(collectionSlug);
        }
        if (existingTables.has('_emdash_editorial_threads')) {
          db.prepare('DELETE FROM _emdash_editorial_threads WHERE collection = ?').run(collectionSlug);
        }
      }
      db.exec('COMMIT');
    } catch (error) {
      try { db.exec('ROLLBACK'); } catch { /* ignore rollback errors */ }
      throw error;
    } finally {
      db.close();
    }
  }

  // Only invoke the EmDash CLI seeder when records need creation or the DB does not exist yet
  // (or when a reset cleared rows that must be re-seeded).
  const needsCliSeed = !plan.databaseExists
    || plan.summary.create > 0
    || plan.resetCollections.length > 0;

  if (needsCliSeed) {
    const cliArgs = [
      emdashCli,
      'seed',
      plan.seed,
      '--database',
      plan.database,
      '--cwd',
      path.dirname(plan.seed),
      '--on-conflict=skip',
    ];
    if (uploadsDir) cliArgs.push('--uploads-dir', path.resolve(uploadsDir));
    if (skipMedia) cliArgs.push('--skip-media');
    execFileSync(process.execPath, cliArgs, {
      cwd: path.dirname(plan.seed),
      encoding: 'utf8',
      timeout: 60000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }

  if (!noFill) {
    const fillEntries = plan.entries.filter((entry) => entry.action === 'fill' && entry.fills?.length);
    if (fillEntries.length > 0) {
      assertClosedDb(plan.database);
      const db = new DatabaseSync(plan.database);
      try {
        db.exec('BEGIN IMMEDIATE');
        const colCache = new Map();
        for (const entry of fillEntries) {
          const tableName = `ec_${entry.collection}`;
          let cols = colCache.get(tableName);
          if (!cols) {
            cols = new Set(db.prepare(`PRAGMA table_info(${quoted(tableName)})`).all().map((c) => c.name));
            colCache.set(tableName, cols);
          }
          const validFills = entry.fills.filter((item) => SLUG.test(item.field) && cols.has(item.field));
          if (!validFills.length) continue;
          const assignments = validFills
            .map((item) => `${quoted(item.field)} = COALESCE(NULLIF(${quoted(item.field)}, ''), ?)`)
            .join(', ');
          const params = [...validFills.map((item) => item.value), entry.rowId];
          db.prepare(
            `UPDATE ${quoted(tableName)} SET ${assignments} WHERE id = ? AND (deleted_at IS NULL OR deleted_at = '')`,
          ).run(...params);
        }
        db.exec('COMMIT');
      } catch (error) {
        try { db.exec('ROLLBACK'); } catch { /* ignore rollback errors */ }
        throw error;
      } finally {
        db.close();
      }
    }
  }

  return {
    mode: 'applied',
    noFill,
    database: plan.database,
    seed: plan.seed,
    databaseExists: plan.databaseExists,
    resetCollections: plan.resetCollections,
    summary: plan.summary,
    entries: publicEntries,
  };
}

function parseCliArgs(argv) {
  const options = {
    databasePath: './data.db',
    seedPath: 'seed/seed.json',
    apply: false,
    noFill: false,
    resetCollections: [],
    uploadsDir: undefined,
    skipMedia: false,
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--apply') options.apply = true;
    else if (arg === '--no-fill') options.noFill = true;
    else if (arg === '--skip-media') options.skipMedia = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--database') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new Error('Missing value for --database');
      options.databasePath = value;
    } else if (arg === '--seed') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new Error('Missing value for --seed');
      options.seedPath = value;
    } else if (arg === '--uploads-dir') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new Error('Missing value for --uploads-dir');
      options.uploadsDir = value;
    } else if (arg === '--reset') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new Error('Missing value for --reset');
      options.resetCollections.push(...value.split(',').map((s) => s.trim()).filter(Boolean));
    } else if (arg.startsWith('--reset=')) {
      const value = arg.slice(8);
      if (!value) throw new Error('Missing value for --reset=');
      options.resetCollections.push(...value.split(',').map((s) => s.trim()).filter(Boolean));
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const usage = [
    'Usage: npm run db:seed:safe -- [--database <path>] [--seed <path>] [--apply] [--no-fill] [--reset <slug,slug>] [--uploads-dir <dir>] [--skip-media] [--json]',
    'Defaults to dry-run mode (no writes). With --apply, creates missing records, fills empty fields on live existing rows (unless --no-fill), and preserves edited values and trashed rows.',
  ].join('\n');
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help) {
      console.log(usage);
      process.exit(0);
    }
    const result = applySafeSeed(opts);
    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      const s = result.summary;
      console.log(`[${result.mode}] database=${result.database} create=${s.create} fill=${s.fill} preserve=${s.preserve} skip-trashed=${s.skipTrashed} reset=${s.reset}`);
      for (const entry of result.entries) {
        const fields = entry.fieldsToFill.length ? ` (${entry.fieldsToFill.join(', ')})` : '';
        console.log(`  - ${entry.collection}/${entry.slug}: ${entry.action}${fields}`);
      }
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
