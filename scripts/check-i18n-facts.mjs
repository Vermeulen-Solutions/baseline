// Facts are entered once on a multilingual site. Translations need maintenance: a fact kept in every
// language (a time, a price, a phone number, a photo, a link to another entry) is a fact maintainers
// must change several times, and one of the copies goes stale. Only prose is translated.
//
//   npm run check:i18n-facts [-- --db <sqlite file>] [--report] [--json] [--parity]
//
// Reads the field definitions from the site's database (`_emdash_fields`; default ./data.db, or a
// `db:local-copy` file for a Workers site) and the locales from astro.config.mjs. A single-language site
// passes. A translatable field fails when its type holds a fact (number, date, switch, image, file,
// reference, choice list) or its name says it does (time, day, phone, email, address, IBAN, price, fee,
// order…). Record a deliberate exception, with its reason, in audit/i18n-facts-exceptions.json:
//   { "editorial_sections.destination": "each language links to its own path" }
// EmDash refuses to make an existing field non-translatable without a content migration, so decide this
// when the field is created; on an existing site, read the value from the default locale in code instead.
// Collections whose only translatable field is the title are reported as advice: enter them once, in the
// default locale, and let other locales fall back to those entries.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { argumentsOf, isMain } from './infrastructure-io.mjs';

export const FACT_TYPES = new Set(['number', 'integer', 'boolean', 'datetime', 'date', 'image', 'file', 'reference', 'select', 'multiSelect']);
export const FACT_NAME = /(^|_)(time|times|day|days|date|dates|hour|hours|phone|tel|mobile|email|address|street|postal|zip|iban|bank|bank_details|price|prices|amount|amounts|fee|fees|cost|costs|sort|order|count|number|latitude|longitude|lat|lng)(_|$)/i;
export const EXCEPTIONS_FILE = 'audit/i18n-facts-exceptions.json';

/** Locales and defaultLocale from astro.config.mjs, ignoring commented-out lines. */
export function configI18n(source) {
  const live = String(source).split('\n').filter(line => !/^\s*\/\//.test(line)).join('\n');
  const block = live.match(/i18n\s*:\s*\{[\s\S]*?locales\s*:\s*\[([^\]]*)\]/);
  if (!block) return { defaultLocale: null, locales: [] };
  const locales = [...block[1].matchAll(/["'`]([A-Za-z-]+)["'`]|code\s*:\s*["'`]([A-Za-z-]+)["'`]/g)].map(match => match[1] || match[2]);
  const i18nSection = live.match(/i18n\s*:\s*\{([\s\S]*?)\}/)?.[1] ?? '';
  const defaultMatch = i18nSection.match(/defaultLocale\s*:\s*["'`]([A-Za-z-]+)["'`]/);
  return { defaultLocale: defaultMatch?.[1] ?? locales[0] ?? null, locales };
}

/** Locales from astro.config.mjs, ignoring commented-out lines. */
export function configLocales(source) {
  return configI18n(source).locales;
}

export function factFindings(fields, exceptions = {}) {
  const failures = [];
  const advice = [];
  const byCollection = new Map();
  for (const field of fields) {
    const key = `${field.collection}.${field.field}`;
    const translatable = Number(field.translatable) !== 0 && field.translatable !== false;
    if (!byCollection.has(field.collection)) byCollection.set(field.collection, []);
    if (translatable) byCollection.get(field.collection).push(field.field);
    if (!translatable || Object.hasOwn(exceptions, key)) continue;
    const byType = FACT_TYPES.has(field.type);
    const byName = ['string', 'text', 'repeater', 'url', 'email'].includes(field.type) && FACT_NAME.test(field.field);
    if (byType || byName || field.type === 'url' || field.type === 'email') failures.push({ field: key, type: field.type, why: byType ? `a ${field.type} field holds a fact` : field.type === 'url' || field.type === 'email' ? `a ${field.type} is the same in every language` : 'its name says it holds a fact' });
  }
  for (const [collection, translatable] of byCollection) {
    if (translatable.length === 1 && translatable[0] === 'title') advice.push(collection);
  }
  return { failures, advice };
}

function openReadOnlyDb(dbFile) {
  const abs = path.resolve(dbFile);
  const hasSidecar = fs.existsSync(`${abs}-wal`) || fs.existsSync(`${abs}-shm`);
  const target = hasSidecar ? abs : `${pathToFileURL(abs).href}?immutable=1`;
  return new DatabaseSync(target, { readOnly: true });
}

export function readFields(dbFile) {
  const db = openReadOnlyDb(dbFile);
  try {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '_emdash_fields'").get()) return [];
    return db.prepare('SELECT c.slug AS collection, f.slug AS field, f.type AS type, f.translatable AS translatable FROM _emdash_fields f JOIN _emdash_collections c ON c.id = f.collection_id ORDER BY c.slug, f.sort_order').all().map(row => ({ ...row }));
  } finally { db.close(); }
}

export function toTimestampMs(value) {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(trimmed) ? `${trimmed.replace(' ', 'T')}Z` : trimmed;
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Pure translation parity check across grouped entries: reports `missing-locale-variant` when a
 * group lacks any configured locale, and `stale-translation` when the default/source locale's
 * `updatedAt` is newer than a target locale's.
 */
export function translationParityFindings(entries, { locales = [], defaultLocale = null } = {}) {
  const configured = [...new Set(locales.filter(Boolean))];
  const sourceLocale = defaultLocale && configured.includes(defaultLocale) ? defaultLocale : (configured[0] ?? null);
  if (configured.length < 2) return { sourceLocale, locales: configured, findings: [] };
  const configuredSet = new Set(configured);
  const groups = new Map();
  for (const entry of entries ?? []) {
    if (!entry || !entry.locale || !configuredSet.has(entry.locale)) continue;
    const collection = String(entry.collection || 'content');
    const group = String(entry.group || entry.id || entry.slug || '');
    if (!group) continue;
    const key = `${collection}\0${group}`;
    if (!groups.has(key)) groups.set(key, { collection, group, byLocale: new Map() });
    const byLocale = groups.get(key).byLocale;
    const existing = byLocale.get(entry.locale);
    if (!existing) byLocale.set(entry.locale, entry);
    else {
      const prevMs = toTimestampMs(existing.updatedAt);
      const nextMs = toTimestampMs(entry.updatedAt);
      if (nextMs !== null && (prevMs === null || nextMs > prevMs)) byLocale.set(entry.locale, entry);
    }
  }
  const findings = [];
  for (const key of [...groups.keys()].sort()) {
    const { collection, group, byLocale } = groups.get(key);
    const sourceEntry = byLocale.get(sourceLocale);
    const presentLocales = configured.filter(loc => byLocale.has(loc));
    for (const locale of configured) {
      if (!byLocale.has(locale)) {
        findings.push({ kind: 'missing-locale-variant', collection, group, locale, presentLocales, ...(sourceEntry?.slug ? { slug: sourceEntry.slug } : {}) });
      }
    }
    if (sourceEntry) {
      const sourceMs = toTimestampMs(sourceEntry.updatedAt);
      if (sourceMs !== null) {
        for (const locale of configured) {
          if (locale === sourceLocale || !byLocale.has(locale)) continue;
          const targetEntry = byLocale.get(locale);
          const targetMs = toTimestampMs(targetEntry.updatedAt);
          if (targetMs !== null && sourceMs > targetMs) {
            findings.push({ kind: 'stale-translation', collection, group, locale, sourceLocale, sourceUpdatedAt: sourceEntry.updatedAt, targetUpdatedAt: targetEntry.updatedAt, ...(targetEntry.slug ? { slug: targetEntry.slug } : {}) });
          }
        }
      }
    }
  }
  return { sourceLocale, locales: configured, findings };
}

/** Read translation entries from EmDash SQLite `ec_*` tables (read-only). */
export function readTranslationEntries(dbFile) {
  const db = openReadOnlyDb(dbFile);
  try {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'ec_%' ORDER BY name").all().map(row => row.name);
    const entries = [];
    for (const table of tables) {
      if (!/^ec_[a-z0-9_]+$/i.test(table)) continue;
      const cols = new Set(db.prepare(`PRAGMA table_info("${table}")`).all().map(row => row.name));
      if (!cols.has('id') || !cols.has('locale')) continue;
      const select = ['id', 'locale', cols.has('slug') ? 'slug' : 'NULL AS slug', cols.has('translation_group') ? 'translation_group' : 'NULL AS translation_group', cols.has('updated_at') ? 'updated_at' : 'NULL AS updated_at'];
      const where = cols.has('deleted_at') ? " WHERE deleted_at IS NULL OR deleted_at = ''" : '';
      const collection = table.slice(3);
      for (const row of db.prepare(`SELECT ${select.join(', ')} FROM "${table}"${where}`).all()) {
        entries.push({ collection, id: row.id, slug: row.slug ?? null, locale: row.locale, group: row.translation_group || row.id, updatedAt: row.updated_at ?? null });
      }
    }
    return entries;
  } finally { db.close(); }
}

function parseSimpleFrontmatter(source) {
  const match = String(source).replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return {};
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_]+)\s*:\s*(.+)$/);
    if (!kv) continue;
    let val = kv[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    data[kv[1]] = val;
  }
  return data;
}

/** Read static profile localized content files under `src/content`, comparing frontmatter `updated`/`updatedAt` or file mtime. */
export function readStaticTranslationEntries(root, { locales = [], defaultLocale = null } = {}) {
  const contentDir = path.join(root, 'src', 'content');
  if (!fs.existsSync(contentDir) || fs.lstatSync(contentDir).isSymbolicLink()) return [];
  const localeSet = new Set(locales);
  const rawEntries = [];
  const walk = dir => {
    for (const name of fs.readdirSync(dir).sort()) {
      if (name.startsWith('.')) continue;
      const full = path.join(dir, name);
      const stat = fs.lstatSync(full);
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory()) { walk(full); continue; }
      if (!stat.isFile() || !/\.(md|mdx)$/i.test(name)) continue;
      const rel = path.relative(contentDir, full).replace(/\\/g, '/');
      const parts = rel.split('/');
      const fm = parseSimpleFrontmatter(fs.readFileSync(full, 'utf8'));
      const stem = parts[parts.length - 1].replace(/\.(md|mdx)$/i, '');
      let collection = parts.length >= 2 ? parts[0] : 'content';
      let pathLocale = null;
      let pathGroup = rel.replace(/\.(md|mdx)$/i, '');
      if (localeSet.has(parts[0]) && parts.length >= 2) {
        pathLocale = parts[0];
        collection = parts.length >= 3 ? parts[1] : 'content';
        pathGroup = parts.slice(1).join('/').replace(/\.(md|mdx)$/i, '');
      } else if (parts.length >= 3 && localeSet.has(parts[1])) {
        collection = parts[0];
        pathLocale = parts[1];
        pathGroup = `${parts[0]}/${parts.slice(2).join('/').replace(/\.(md|mdx)$/i, '')}`;
      } else {
        for (const loc of locales) {
          if (stem.endsWith(`.${loc}`)) {
            pathLocale = loc;
            pathGroup = `${parts.slice(0, -1).concat(stem.slice(0, -loc.length - 1)).join('/')}`;
            break;
          }
        }
      }
      const explicitGroup = fm.translationGroup || fm.translation_group || null;
      const translationOf = fm.translationOf || null;
      const locale = fm.locale || fm.lang || pathLocale || ((explicitGroup || translationOf) ? defaultLocale : null);
      if (!locale) continue;
      rawEntries.push({
        collection,
        id: fm.id || stem,
        slug: fm.slug || stem,
        locale,
        explicitGroup,
        translationOf,
        pathGroup,
        updatedAt: fm.updated || fm.updatedAt || fm.updated_at || stat.mtimeMs,
      });
    }
  };
  walk(contentDir);
  const byRef = new Map();
  for (const item of rawEntries) {
    const group = item.explicitGroup || item.pathGroup;
    for (const key of [item.id, item.slug]) if (key) byRef.set(`${item.collection}\0${key}`, group);
  }
  return rawEntries.map(item => ({
    collection: item.collection,
    id: item.id,
    slug: item.slug,
    locale: item.locale,
    group: item.explicitGroup || (item.translationOf ? (byRef.get(`${item.collection}\0${item.translationOf}`) ?? item.translationOf) : item.pathGroup),
    updatedAt: item.updatedAt,
  }));
}

function isStaticFoundation(root) {
  const receipt = path.join(root, 'baseline.config.json');
  if (!fs.existsSync(receipt)) return false;
  try { return JSON.parse(fs.readFileSync(receipt, 'utf8'))?.foundation === 'static'; } catch { return false; }
}

export function checkI18nFacts({ root = process.cwd(), db = 'data.db', explicit = false, parity = false } = {}) {
  const config = path.join(root, 'astro.config.mjs');
  const { defaultLocale, locales } = fs.existsSync(config) ? configI18n(fs.readFileSync(config, 'utf8')) : { defaultLocale: null, locales: [] };
  if (locales.length < 2) return { locales, skipped: 'single-language site', failures: [], advice: [], ...(parity ? { parity: { sourceLocale: defaultLocale, locales, findings: [] } } : {}) };
  const file = path.resolve(root, db);
  if (!fs.existsSync(file)) {
    if (explicit) throw new Error(`No database at ${file}.`);
    if (parity && (isStaticFoundation(root) || fs.existsSync(path.join(root, 'src', 'content')))) {
      const entries = readStaticTranslationEntries(root, { locales, defaultLocale });
      return { locales, mode: 'static', failures: [], advice: [], parity: translationParityFindings(entries, { locales, defaultLocale }) };
    }
    return { locales, skipped: `no local database (${db}); pass --db <sqlite file>, for a Workers site a db:local-copy data.db`, failures: [], advice: [] };
  }
  const exceptionsPath = path.join(root, EXCEPTIONS_FILE);
  const exceptions = fs.existsSync(exceptionsPath) ? JSON.parse(fs.readFileSync(exceptionsPath, 'utf8')) : {};
  for (const [key, reason] of Object.entries(exceptions)) if (!String(reason || '').trim()) throw new Error(`${EXCEPTIONS_FILE}: "${key}" needs a reason.`);
  const result = { locales, ...factFindings(readFields(file), exceptions) };
  if (parity) result.parity = translationParityFindings(readTranslationEntries(file), { locales, defaultLocale });
  return result;
}

if (isMain(import.meta.url)) {
  try {
    const args = argumentsOf(process.argv.slice(2), ['--db'], ['--report', '--json', '--parity']);
    const result = checkI18nFacts({ db: args.db || 'data.db', explicit: Boolean(args.db), parity: Boolean(args.parity) });
    if (args.json) console.log(JSON.stringify(result, null, 2));
    else if (result.skipped) console.log(`[i18n-facts] Pass: ${result.skipped}.`);
    else {
      for (const item of result.failures) console.log(`[i18n-facts] ${item.field} (${item.type}): translatable, but ${item.why}.`);
      if (result.failures.length) console.log(`[i18n-facts] Enter each once: non-translatable when the field is created; on an existing site read it from the default locale in code (docs/internationalization.md). A deliberate exception goes in ${EXCEPTIONS_FILE} with its reason.`);
      for (const collection of result.advice) console.log(`[i18n-facts] Advice: ${collection} translates only its title; enter its entries once, in the default locale, and list them on other locales as a fallback.`);
      if (result.parity) {
        for (const item of result.parity.findings) {
          const idLabel = item.slug ? `${item.slug} / ${item.group}` : item.group;
          if (item.kind === 'missing-locale-variant') console.log(`[i18n-facts] Parity [missing-locale-variant] ${item.collection} (${idLabel}): missing ${item.locale} (has ${item.presentLocales.join(', ')})`);
          else console.log(`[i18n-facts] Parity [stale-translation] ${item.collection} (${idLabel}): ${item.locale} (${item.targetUpdatedAt}) older than ${item.sourceLocale} (${item.sourceUpdatedAt})`);
        }
        console.log(`[i18n-facts] Parity: ${result.parity.findings.length} finding(s) across ${result.locales.join(', ')}.`);
      }
      if (result.mode !== 'static') console.log(`[i18n-facts] ${result.failures.length ? 'Fail' : 'Pass'}: ${result.failures.length} translatable fact field(s) across ${result.locales.join(', ')}; ${result.advice.length} collection(s) to enter once.`);
    }
    if (result.failures.length && !args.report) process.exitCode = 1;
  } catch (error) {
    console.error(`[i18n-facts] Error: ${error.message}`);
    process.exitCode = 1;
  }
}
