import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { planSafeSeed, applySafeSeed } from '../scripts/db-seed-safe.mjs';

function sandbox(run) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-seed-safe-'));
  try {
    return run(directory);
  } finally {
    assert.equal(path.dirname(directory), path.resolve(os.tmpdir()));
    assert.match(path.basename(directory), /^baseline-seed-safe-/);
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

const seedFixture = {
  version: '1',
  settings: { title: 'Safe Seed Test' },
  collections: [
    {
      slug: 'posts',
      label: 'Posts',
      fields: [
        { slug: 'title', label: 'Title', type: 'string', required: true },
        { slug: 'excerpt', label: 'Excerpt', type: 'text' },
      ],
    },
    {
      slug: 'pages',
      label: 'Pages',
      fields: [
        { slug: 'title', label: 'Title', type: 'string', required: true },
      ],
    },
  ],
  content: {
    posts: [
      { id: 'p1', slug: 'first-post', status: 'published', data: { title: 'Seed Title 1', excerpt: 'Seed Excerpt 1' } },
      { id: 'p2', slug: 'trashed-post', status: 'published', data: { title: 'Seed Title 2', excerpt: 'Seed Excerpt 2' } },
    ],
    pages: [
      { id: 'pg1', slug: 'about', status: 'published', data: { title: 'About Us' } },
    ],
  },
};

test('db:seed:safe dry-run writes nothing, --apply creates records, fills only empty live fields, preserves edits and trashed rows, and --reset resets only named collections', () => sandbox((dir) => {
  const seedPath = path.join(dir, 'seed.json');
  const dbPath = path.join(dir, 'local.sqlite');
  const uploadsDir = path.join(dir, 'uploads');
  fs.writeFileSync(seedPath, JSON.stringify(seedFixture, null, 2));

  // 1. Dry-run on nonexistent database must not create a file and plans all entries as create.
  const dry1 = applySafeSeed({ databasePath: dbPath, seedPath, apply: false, skipMedia: true });
  assert.equal(dry1.mode, 'dry-run');
  assert.equal(dry1.databaseExists, false);
  assert.equal(dry1.summary.create, 3);
  assert.equal(fs.existsSync(dbPath), false);

  // 2. First --apply creates the database and seeds all entries.
  const applied1 = applySafeSeed({ databasePath: dbPath, seedPath, uploadsDir, apply: true, skipMedia: true });
  assert.equal(applied1.mode, 'applied');
  assert.equal(fs.existsSync(dbPath), true);

  // 3. Mutate DB: edit first-post title, clear first-post excerpt, soft-delete trashed-post, edit pages/about title.
  const db = new DatabaseSync(dbPath);
  db.prepare("UPDATE ec_posts SET title = 'Owner Edited Title', excerpt = '' WHERE slug = 'first-post'").run();
  db.prepare("UPDATE ec_posts SET deleted_at = '2026-12-01T00:00:00Z' WHERE slug = 'trashed-post'").run();
  db.prepare("UPDATE ec_pages SET title = 'Owner About' WHERE slug = 'about'").run();
  db.close();

  // Dry-run classifies preserve, fill (only excerpt), and skip-trashed.
  const plan2 = planSafeSeed({ databasePath: dbPath, seedPath });
  assert.equal(plan2.summary.fill, 1);
  assert.equal(plan2.summary.preserve, 1);
  assert.equal(plan2.summary.skipTrashed, 1);
  const firstPlan = plan2.entries.find((e) => e.slug === 'first-post');
  assert.equal(firstPlan.action, 'fill');
  assert.deepEqual(firstPlan.fieldsToFill, ['excerpt']);
  assert.equal(plan2.entries.find((e) => e.slug === 'trashed-post').action, 'skip-trashed');
  assert.equal(plan2.entries.find((e) => e.slug === 'about').action, 'preserve');

  // 4. --apply --no-fill must leave empty excerpt untouched.
  applySafeSeed({ databasePath: dbPath, seedPath, uploadsDir, apply: true, noFill: true, skipMedia: true });
  let checkDb = new DatabaseSync(`${pathToFileURL(dbPath).href}?immutable=1`, { readOnly: true });
  assert.equal(checkDb.prepare("SELECT excerpt FROM ec_posts WHERE slug = 'first-post'").get().excerpt, '');
  checkDb.close();

  // 5. --apply fills only empty excerpt, preserves Owner Edited Title and trashed state.
  applySafeSeed({ databasePath: dbPath, seedPath, uploadsDir, apply: true, skipMedia: true });
  checkDb = new DatabaseSync(`${pathToFileURL(dbPath).href}?immutable=1`, { readOnly: true });
  const postRow = checkDb.prepare("SELECT title, excerpt FROM ec_posts WHERE slug = 'first-post'").get();
  assert.equal(postRow.title, 'Owner Edited Title');
  assert.equal(postRow.excerpt, 'Seed Excerpt 1');
  const trashedRow = checkDb.prepare("SELECT deleted_at FROM ec_posts WHERE slug = 'trashed-post'").get();
  assert.equal(trashedRow.deleted_at, '2026-12-01T00:00:00Z');
  checkDb.close();

  // 6. --apply --reset=posts resets posts only while keeping pages/about Owner About.
  applySafeSeed({ databasePath: dbPath, seedPath, uploadsDir, apply: true, resetCollections: ['posts'], skipMedia: true });
  checkDb = new DatabaseSync(`${pathToFileURL(dbPath).href}?immutable=1`, { readOnly: true });
  assert.equal(checkDb.prepare("SELECT title FROM ec_posts WHERE slug = 'first-post'").get().title, 'Seed Title 1');
  assert.equal(checkDb.prepare("SELECT deleted_at FROM ec_posts WHERE slug = 'trashed-post'").get().deleted_at, null);
  assert.equal(checkDb.prepare("SELECT title FROM ec_pages WHERE slug = 'about'").get().title, 'Owner About');
  checkDb.close();
}));

test('db:seed:safe refuses WAL sidecars and unknown --reset collections', () => sandbox((dir) => {
  const seedPath = path.join(dir, 'seed.json');
  const dbPath = path.join(dir, 'local.sqlite');
  fs.writeFileSync(seedPath, JSON.stringify(seedFixture));
  fs.writeFileSync(dbPath, 'placeholder');
  fs.writeFileSync(dbPath + '-wal', 'active');
  assert.throws(() => planSafeSeed({ databasePath: dbPath, seedPath }), /WAL/);
  fs.unlinkSync(dbPath + '-wal');
  assert.throws(() => planSafeSeed({ databasePath: dbPath, seedPath, resetCollections: ['missing'] }), /Unknown/);
}));
