import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { checkI18nFacts, configI18n, configLocales, factFindings, readStaticTranslationEntries, readTranslationEntries, translationParityFindings } from '../scripts/check-i18n-facts.mjs';

const scratch = () => mkdtempSync(path.join(os.tmpdir(), 'i18n-facts-'));

test('i18n facts: locales come from the live i18n block, not a commented example', () => {
  assert.deepEqual(configLocales('export default {\n  // i18n: { defaultLocale: "fr", locales: ["fr", "en"] },\n}'), []);
  assert.deepEqual(configLocales('export default { i18n: { defaultLocale: "fr", locales: ["fr", "en"], fallback: { en: "fr" } } }'), ['fr', 'en']);
  assert.deepEqual(configLocales("i18n: {\n  defaultLocale: 'fr',\n  locales: ['fr', 'en', 'de'],\n}"), ['fr', 'en', 'de']);
});

test('i18n facts: a translatable fact fails by type or by name; prose, shared fields and recorded exceptions pass', () => {
  const field = (collection, name, type, translatable = 1) => ({ collection, field: name, type, translatable });
  const { failures, advice } = factFindings([
    field('sessions', 'title', 'string'),
    field('sessions', 'day', 'select'),
    field('sessions', 'time', 'string'),
    field('sessions', 'season', 'select', 0),
    field('news', 'title', 'string'),
    field('news', 'content', 'portableText'),
    field('news', 'hero_image', 'image'),
    field('forms', 'bank_details', 'text'),
    field('forms', 'intro', 'text'),
    field('sections', 'destination', 'url'),
    field('people', 'title', 'string'),
    field('people', 'email', 'string', 0),
  ], { 'sections.destination': 'each language links to its own path' });
  assert.deepEqual(failures.map(item => item.field).sort(), ['forms.bank_details', 'news.hero_image', 'sessions.day', 'sessions.time']);
  assert.match(failures.find(item => item.field === 'sessions.time').why, /name/);
  assert.match(failures.find(item => item.field === 'news.hero_image').why, /image/);
  assert.deepEqual(advice, ['people'], 'a collection that translates only its title is advised to be entered once');
});

test('i18n facts: reads a site database, skips single-language sites and refuses an exception without a reason', () => {
  const dir = scratch();
  try {
    writeFileSync(path.join(dir, 'astro.config.mjs'), 'export default { integrations: [] }');
    assert.equal(checkI18nFacts({ root: dir }).skipped, 'single-language site');
    writeFileSync(path.join(dir, 'astro.config.mjs'), 'export default { i18n: { defaultLocale: "fr", locales: ["fr", "en"] } }');
    assert.match(checkI18nFacts({ root: dir }).skipped, /no local database/);
    assert.throws(() => checkI18nFacts({ root: dir, db: 'missing.db', explicit: true }), /No database/);
    const db = new DatabaseSync(path.join(dir, 'data.db'));
    db.exec(`CREATE TABLE _emdash_collections (id TEXT, slug TEXT);
CREATE TABLE _emdash_fields (id TEXT, collection_id TEXT, slug TEXT, type TEXT, translatable INTEGER, sort_order INTEGER);
INSERT INTO _emdash_collections VALUES ('c1', 'sponsors');
INSERT INTO _emdash_fields VALUES ('f1', 'c1', 'title', 'string', 1, 0), ('f2', 'c1', 'url', 'url', 1, 1), ('f3', 'c1', 'logo', 'image', 0, 2);`);
    db.close();
    const result = checkI18nFacts({ root: dir });
    assert.deepEqual([result.locales, result.failures.map(item => item.field), result.advice], [['fr', 'en'], ['sponsors.url'], []]);
    mkdirSync(path.join(dir, 'audit'));
    writeFileSync(path.join(dir, 'audit', 'i18n-facts-exceptions.json'), JSON.stringify({ 'sponsors.url': '' }));
    assert.throws(() => checkI18nFacts({ root: dir }), /needs a reason/);
    writeFileSync(path.join(dir, 'audit', 'i18n-facts-exceptions.json'), JSON.stringify({ 'sponsors.url': 'each language links to its own sponsor page' }));
    assert.deepEqual(checkI18nFacts({ root: dir }).failures, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('i18n parity: pure comparison reports missing-locale-variant and stale-translation', () => {
  const { sourceLocale, findings } = translationParityFindings([
    { collection: 'pages', group: 'grp-home', locale: 'fr', slug: 'accueil', updatedAt: '2026-05-10 12:00:00' },
    { collection: 'pages', group: 'grp-home', locale: 'en', slug: 'home', updatedAt: '2026-05-01 12:00:00' },
    { collection: 'news', group: 'grp-post', locale: 'fr', slug: 'annonce', updatedAt: '2026-05-10T10:00:00Z' },
    { collection: 'news', group: 'grp-ok', locale: 'fr', slug: 'ok-fr', updatedAt: '2026-05-01T10:00:00Z' },
    { collection: 'news', group: 'grp-ok', locale: 'en', slug: 'ok-en', updatedAt: '2026-05-02T10:00:00Z' },
  ], { locales: ['fr', 'en', 'de'], defaultLocale: 'fr' });

  assert.equal(sourceLocale, 'fr');
  assert.deepEqual(
    findings.map(item => `${item.kind}:${item.collection}:${item.group}:${item.locale}`).sort(),
    [
      'missing-locale-variant:news:grp-ok:de',
      'missing-locale-variant:news:grp-post:de',
      'missing-locale-variant:news:grp-post:en',
      'missing-locale-variant:pages:grp-home:de',
      'stale-translation:pages:grp-home:en',
    ]
  );
  const stale = findings.find(item => item.kind === 'stale-translation');
  assert.equal(stale.sourceLocale, 'fr');
  assert.equal(stale.slug, 'home');
});

test('i18n parity: reads EmDash SQLite ec_* tables read-only and skips deleted rows', () => {
  const dir = scratch();
  try {
    writeFileSync(path.join(dir, 'astro.config.mjs'), 'export default { i18n: { defaultLocale: "fr", locales: ["fr", "en"] } }');
    const db = new DatabaseSync(path.join(dir, 'data.db'));
    db.exec(`CREATE TABLE _emdash_collections (id TEXT, slug TEXT);
CREATE TABLE _emdash_fields (id TEXT, collection_id TEXT, slug TEXT, type TEXT, translatable INTEGER, sort_order INTEGER);
CREATE TABLE ec_pages (id TEXT, slug TEXT, locale TEXT, translation_group TEXT, updated_at TEXT, deleted_at TEXT);
INSERT INTO _emdash_collections VALUES ('c1', 'pages');
INSERT INTO _emdash_fields VALUES ('f1', 'c1', 'title', 'string', 1, 0);
INSERT INTO ec_pages VALUES
  ('p1', 'accueil', 'fr', 'g-home', '2026-05-05 09:00:00', NULL),
  ('p2', 'home', 'en', 'g-home', '2026-05-01 09:00:00', NULL),
  ('p3', 'a-propos', 'fr', NULL, '2026-05-05 09:00:00', NULL),
  ('p4', 'old-deleted', 'fr', 'g-del', '2026-05-05 09:00:00', '2026-05-06 00:00:00');`);
    db.close();

    assert.equal(readTranslationEntries(path.join(dir, 'data.db')).length, 3);
    assert.deepEqual(configI18n('export default { i18n: { defaultLocale: "fr", locales: ["fr", "en"] } }'), { defaultLocale: 'fr', locales: ['fr', 'en'] });
    const result = checkI18nFacts({ root: dir, parity: true });
    assert.equal(result.failures.length, 0);
    assert.deepEqual(
      result.parity.findings.map(item => `${item.kind}:${item.group}:${item.locale}`).sort(),
      ['missing-locale-variant:p3:en', 'stale-translation:g-home:en']
    );

    // Closed WAL database must leave no -wal/-shm sidecars after check:i18n-facts, and CLI output includes slug.
    const walDb = new DatabaseSync(path.join(dir, 'data.db'));
    walDb.exec('PRAGMA journal_mode=WAL; PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode=DELETE;');
    walDb.close();
    assert.equal(existsSync(path.join(dir, 'data.db-shm')), false);
    assert.equal(existsSync(path.join(dir, 'data.db-wal')), false);
    const cliRun = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/check-i18n-facts.mjs', import.meta.url)), '--parity'], { cwd: dir, encoding: 'utf8' });
    assert.equal(cliRun.status, 0, cliRun.stderr);
    assert.match(cliRun.stdout, /a-propos \/ p3/);
    assert.match(cliRun.stdout, /home \/ g-home/);
    assert.equal(existsSync(path.join(dir, 'data.db-shm')), false);
    assert.equal(existsSync(path.join(dir, 'data.db-wal')), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('i18n parity: compares static profile locale files by frontmatter updated date or file mtime', () => {
  const dir = scratch();
  try {
    writeFileSync(path.join(dir, 'baseline.config.json'), JSON.stringify({ schemaVersion: 1, platformProfile: 'static', foundation: 'static', runtime: 'static' }));
    writeFileSync(path.join(dir, 'astro.config.mjs'), 'export default { i18n: { defaultLocale: "fr", locales: ["fr", "en"] } }');
    mkdirSync(path.join(dir, 'src/content/posts/fr'), { recursive: true });
    mkdirSync(path.join(dir, 'src/content/posts/en'), { recursive: true });
    writeFileSync(path.join(dir, 'src/content/posts/fr/guide.md'), '---\ntitle: Guide\nupdated: 2026-05-10\n---\n');
    writeFileSync(path.join(dir, 'src/content/posts/en/guide.md'), '---\ntitle: Guide\nupdated: 2026-05-02\n---\n');
    const frMtime = path.join(dir, 'src/content/posts/fr/notes.md');
    const enMtime = path.join(dir, 'src/content/posts/en/notes.md');
    writeFileSync(frMtime, '---\ntitle: Notes FR\n---\n');
    writeFileSync(enMtime, '---\ntitle: Notes EN\n---\n');
    utimesSync(frMtime, new Date('2026-05-01T10:00:00Z'), new Date('2026-05-01T10:00:00Z'));
    utimesSync(enMtime, new Date('2026-05-03T10:00:00Z'), new Date('2026-05-03T10:00:00Z'));
    writeFileSync(path.join(dir, 'src/content/posts/fr/solo.md'), '---\ntitle: Solo\n---\n');

    assert.equal(readStaticTranslationEntries(dir, { locales: ['fr', 'en'], defaultLocale: 'fr' }).length, 5);
    const result = checkI18nFacts({ root: dir, parity: true });
    assert.equal(result.mode, 'static');
    assert.deepEqual(
      result.parity.findings.map(item => `${item.kind}:${item.group}:${item.locale}`).sort(),
      ['missing-locale-variant:posts/solo:en', 'stale-translation:posts/guide:en']
    );
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
