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

  // 6. Insert relation, lock, comment, and editorial-thread rows for posts and pages, then --reset=posts
  // must clean only posts rows while leaving pages rows intact.
  const preResetDb = new DatabaseSync(dbPath);
  const now = '2026-12-01T00:00:00Z';
  try {
    preResetDb.prepare("INSERT INTO users (id, email, name, role, email_verified, created_at, updated_at) VALUES ('u1', 'u1@example.test', 'Editor', 40, 1, ?, ?)").run(now, now);
    preResetDb.prepare("INSERT INTO _emdash_relations (id, slug, parent_collection, child_collection, parent_label, child_label, created_at, updated_at) VALUES ('rel-posts', 'post_pages', 'posts', 'pages', 'Posts', 'Pages', ?, ?)").run(now, now);
    preResetDb.prepare("INSERT INTO _emdash_relations (id, slug, parent_collection, child_collection, parent_label, child_label, created_at, updated_at) VALUES ('rel-pages', 'page_pages', 'pages', 'pages', 'Parent', 'Child', ?, ?)").run(now, now);
    preResetDb.prepare("INSERT INTO _emdash_content_references (id, relation_id, parent_group, child_group, sort_order, created_at) VALUES ('ref-1', 'rel-posts', 'g1', 'g2', 0, ?)").run(now);
    preResetDb.prepare("INSERT INTO _emdash_content_references (id, relation_id, parent_group, child_group, sort_order, created_at) VALUES ('ref-2', 'rel-pages', 'g2', 'g3', 0, ?)").run(now);
    preResetDb.prepare("INSERT INTO _emdash_entry_locks (collection, entry_id, user_id, token, acquired_at, expires_at) VALUES ('posts', 'e1', 'u1', 't1', ?, ?)").run(now, now);
    preResetDb.prepare("INSERT INTO _emdash_entry_locks (collection, entry_id, user_id, token, acquired_at, expires_at) VALUES ('pages', 'e2', 'u1', 't2', ?, ?)").run(now, now);
    preResetDb.prepare("INSERT INTO _emdash_comments (id, collection, content_id, author_name, author_email, body, status, created_at, updated_at) VALUES ('c1', 'posts', 'e1', 'Reader', 'r@example.test', 'Hi', 'approved', ?, ?)").run(now, now);
    preResetDb.prepare("INSERT INTO _emdash_comments (id, collection, content_id, author_name, author_email, body, status, created_at, updated_at) VALUES ('c2', 'pages', 'e2', 'Reader', 'r@example.test', 'Keep', 'approved', ?, ?)").run(now, now);
    preResetDb.prepare("INSERT INTO _emdash_revision_prune_queue (collection, entry_id, revision_id) VALUES ('posts', 'e1', 'rev1')").run();
    preResetDb.prepare("INSERT INTO _emdash_revision_prune_queue (collection, entry_id, revision_id) VALUES ('pages', 'e2', 'rev2')").run();
    preResetDb.prepare("INSERT INTO _emdash_rooms (room_id, part, record, host, claimed_at, updated_at) VALUES ('posts:e1', 0, '{}', NULL, NULL, ?)").run(now);
    preResetDb.prepare("INSERT INTO _emdash_rooms (room_id, part, record, host, claimed_at, updated_at) VALUES ('pages:e2', 0, '{}', NULL, NULL, ?)").run(now);
    preResetDb.prepare("INSERT INTO _emdash_rooms (room_id, part, record, host, claimed_at, updated_at) VALUES ('posts_extra:e3', 0, '{}', NULL, NULL, ?)").run(now);
    preResetDb.prepare("INSERT INTO _emdash_room_updates (room_id, seq, part, data) VALUES ('posts:e1', 1, 0, X'01')").run();
    preResetDb.prepare("INSERT INTO _emdash_room_updates (room_id, seq, part, data) VALUES ('pages:e2', 1, 0, X'02')").run();
    preResetDb.prepare("INSERT INTO _emdash_room_updates (room_id, seq, part, data) VALUES ('posts_extra:e3', 1, 0, X'03')").run();
    preResetDb.prepare("INSERT INTO _emdash_editorial_threads (id, collection, entry_id, anchor, anchor_state, status, created_at, updated_at) VALUES ('th1', 'posts', 'e1', '{}', 'attached', 'open', ?, ?)").run(now, now);
    preResetDb.prepare("INSERT INTO _emdash_editorial_threads (id, collection, entry_id, anchor, anchor_state, status, created_at, updated_at) VALUES ('th2', 'pages', 'e2', '{}', 'attached', 'open', ?, ?)").run(now, now);
  } finally {
    preResetDb.close();
  }

  applySafeSeed({ databasePath: dbPath, seedPath, uploadsDir, apply: true, resetCollections: ['posts'], skipMedia: true });
  checkDb = new DatabaseSync(`${pathToFileURL(dbPath).href}?immutable=1`, { readOnly: true });
  assert.equal(checkDb.prepare("SELECT title FROM ec_posts WHERE slug = 'first-post'").get().title, 'Seed Title 1');
  assert.equal(checkDb.prepare("SELECT deleted_at FROM ec_posts WHERE slug = 'trashed-post'").get().deleted_at, null);
  assert.equal(checkDb.prepare("SELECT title FROM ec_pages WHERE slug = 'about'").get().title, 'Owner About');
  assert.deepEqual(checkDb.prepare('SELECT id FROM _emdash_content_references ORDER BY id').all().map(r => r.id), ['ref-2']);
  assert.deepEqual(checkDb.prepare('SELECT collection FROM _emdash_revision_prune_queue ORDER BY collection').all().map(r => r.collection), ['pages']);
  assert.deepEqual(checkDb.prepare('SELECT room_id FROM _emdash_rooms ORDER BY room_id').all().map(r => r.room_id), ['pages:e2', 'posts_extra:e3']);
  assert.deepEqual(checkDb.prepare('SELECT room_id FROM _emdash_room_updates ORDER BY room_id').all().map(r => r.room_id), ['pages:e2', 'posts_extra:e3']);
  assert.deepEqual(checkDb.prepare('SELECT collection FROM _emdash_entry_locks ORDER BY collection').all().map(r => r.collection), ['pages']);
  assert.deepEqual(checkDb.prepare('SELECT id FROM _emdash_comments ORDER BY id').all().map(r => r.id), ['c2']);
  assert.deepEqual(checkDb.prepare('SELECT id FROM _emdash_editorial_threads ORDER BY id').all().map(r => r.id), ['th2']);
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
