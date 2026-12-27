import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHookPipeline, isContentSaveRejection } from 'emdash';
import { Role } from '@emdash-cms/auth';
import handoverPolicyPlugin from '../src/plugins/handover-policy/index.ts';
import { POLICY as DEFAULT_POLICY, ROLE_LEVELS, TEXT } from '../src/plugins/handover-policy/config.ts';
import {
  deepEqual,
  effectiveRoleLevel,
  evaluateBlocksDiff,
  evaluateDeletePolicy,
  evaluatePublishPolicy,
  evaluateSavePolicy,
  meetsRole,
  roleLevel,
  roleNameFromLevel,
  sanitizePolicyReason,
  summarizeEntryLocks,
} from '../src/plugins/handover-policy/policy.ts';
import { createHandoverPolicyPlugin } from '../src/plugins/handover-policy/runtime.ts';
import { CHOICES as DEFAULT_CHOICES, SECTION_MAP as DEFAULT_SECTION_MAP } from '../src/plugins/editor-ui/config.ts';
import { formatBlockTypeLabel, resolvePreviewPath, safePreviewUrl, summarizeSectionMap } from '../src/plugins/editor-ui/section-map.ts';
import { inspectAuthorCSS, inspectCssGuardrails } from '../scripts/css-contracts.mjs';

const samplePolicy = {
  allowInternalWrites: false,
  publish: {
    draftOnlySources: ['mcp'],
    minPublishRole: 'EDITOR',
    checkEditedBy: true,
  },
  entries: [
    {
      collection: 'pages',
      slugs: ['home'],
      label: 'Homepage',
      lockedFields: [
        { field: 'slug', minRole: 'ADMIN', label: 'URL slug' },
        { field: 'layout', minRole: 'ADMIN', label: 'Page layout' },
      ],
      blocks: [
        {
          field: 'sections',
          minRole: 'ADMIN',
          allowAddBlocks: false,
          rules: [
            {
              type: 'hero',
              label: 'Hero banner',
              minRole: 'ADMIN',
              lockDelete: true,
              lockReorder: true,
              lockedFields: ['ground', 'spacing'],
            },
            {
              key: 'cta-footer',
              label: 'Closing CTA',
              minRole: 'ADMIN',
              lockDelete: true,
              editableFields: ['heading', 'body', 'ctaLabel'],
            },
          ],
        },
      ],
      lockDelete: { minRole: 'ADMIN', reason: 'The homepage cannot be deleted.' },
    },
    {
      collection: 'pages',
      lockedFields: [
        { field: 'ground', minRole: 'EDITOR' },
        { field: 'spacing', minRole: 'ADMIN' },
      ],
    },
  ],
};

function makePipeline(policy, { entries = {}, revisions = {}, users = {} } = {}) {
  const plugin = createHandoverPolicyPlugin(policy, { id: 'test-handover-policy' });
  const pipeline = createHookPipeline([plugin]);
  const logs = [];
  const ctx = {
    plugin: { id: plugin.id, version: plugin.version },
    storage: {},
    kv: {},
    settings: {},
    site: { name: 'Test Site', url: 'https://site.example', locale: 'en' },
    url: path => `https://site.example${path}`,
    log: {
      debug: (msg, data) => logs.push({ level: 'debug', msg, data }),
      info: (msg, data) => logs.push({ level: 'info', msg, data }),
      warn: (msg, data) => logs.push({ level: 'warn', msg, data }),
      error: (msg, data) => logs.push({ level: 'error', msg, data }),
    },
    content: {
      async get(collection, id) {
        return entries[`${collection}/${id}`] ?? null;
      },
      async getRevision(collection, id, revId) {
        return revisions[`${collection}/${id}/${revId}`] ?? null;
      },
    },
    users: {
      async get(userId) {
        return users[userId] ?? null;
      },
    },
  };
  pipeline.contextFactory = { createContext: () => ctx };
  return { plugin, pipeline, logs };
}

test('ROLE_LEVELS matches @emdash-cms/auth Role constants and role helpers behave deterministically', () => {
  assert.deepEqual(ROLE_LEVELS, Role);
  assert.equal(roleLevel('SUBSCRIBER'), 10);
  assert.equal(roleLevel('CONTRIBUTOR'), 20);
  assert.equal(roleLevel('AUTHOR'), 30);
  assert.equal(roleLevel('EDITOR'), 40);
  assert.equal(roleLevel('ADMIN'), 50);
  assert.equal(roleLevel(null), 0);
  assert.equal(roleLevel(Number.NaN), 0);
  assert.equal(roleNameFromLevel(40), 'EDITOR');
  assert.equal(roleNameFromLevel(999), 'UNKNOWN');

  assert.equal(meetsRole(Role.SUBSCRIBER, 'CONTRIBUTOR'), false);
  assert.equal(meetsRole(Role.CONTRIBUTOR, 'CONTRIBUTOR'), true);
  assert.equal(meetsRole(Role.AUTHOR, 'EDITOR'), false);
  assert.equal(meetsRole(Role.EDITOR, 'EDITOR'), true);
  assert.equal(meetsRole(Role.EDITOR, 'ADMIN'), false);
  assert.equal(meetsRole(Role.ADMIN, 'ADMIN'), true);
});

test('deepEqual compares nested objects, arrays, Dates and primitives accurately', () => {
  assert.equal(deepEqual({ a: 1, b: [2, { c: 'x' }] }, { b: [2, { c: 'x' }], a: 1 }), true);
  assert.equal(deepEqual({ a: 1, b: undefined }, { a: 1 }), true);
  assert.equal(deepEqual({ a: [1, 2] }, { a: [2, 1] }), false);
  assert.equal(deepEqual(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-01T00:00:00Z')), true);
  assert.equal(deepEqual(new Date('2026-01-01T00:00:00Z'), new Date('2026-01-02T00:00:00Z')), false);
  assert.equal(deepEqual(Number.NaN, Number.NaN), true);
  assert.equal(deepEqual(null, {}), false);
});

test('per-collection and per-entry field locks enforce minimum role while allowing copy and media edits', () => {
  const baseData = { title: 'Welcome', body: 'Hello', layout: 'hero-split', ground: 'paper', spacing: 'm' };

  // Editor can change copy fields while keeping locked fields untouched or identical.
  const editorCopySave = evaluateSavePolicy(samplePolicy, {
    collection: 'pages',
    isNew: false,
    id: 'p-home',
    previousSlug: 'home',
    previousData: baseData,
    nextData: { title: 'Updated title', body: 'Updated copy', layout: 'hero-split' },
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(editorCopySave.allowed, true);
  assert.equal(editorCopySave.pinSlug, 'home');

  // Editor cannot change ADMIN-locked layout or spacing.
  const editorLayoutSave = evaluateSavePolicy(samplePolicy, {
    collection: 'pages',
    isNew: false,
    id: 'p-home',
    previousSlug: 'home',
    previousData: baseData,
    nextData: { layout: 'grid', spacing: 'l' },
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(editorLayoutSave.allowed, false);
  assert.deepEqual(editorLayoutSave.violations.map(v => v.field), ['layout', 'spacing']);

  // Author cannot change EDITOR-locked ground on any page, while Editor can.
  const authorGround = evaluateSavePolicy(samplePolicy, {
    collection: 'pages',
    isNew: false,
    id: 'p-about',
    previousSlug: 'about',
    previousData: { title: 'About', ground: 'paper' },
    nextData: { ground: 'ink' },
    actor: { id: 'u-author', role: Role.AUTHOR },
  });
  assert.equal(authorGround.allowed, false);
  assert.equal(authorGround.violations[0].field, 'ground');

  const editorGround = evaluateSavePolicy(samplePolicy, {
    collection: 'pages',
    isNew: false,
    id: 'p-about',
    previousSlug: 'about',
    previousData: { title: 'About', ground: 'paper' },
    nextData: { ground: 'ink' },
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(editorGround.allowed, true);

  // Admin can modify everything including slug and layout.
  const adminSave = evaluateSavePolicy(samplePolicy, {
    collection: 'pages',
    isNew: false,
    id: 'p-home',
    previousSlug: 'home',
    previousData: baseData,
    nextData: { slug: 'frontpage', layout: 'grid', spacing: 'l' },
    nextSlug: 'frontpage',
    actor: { id: 'u-admin', role: Role.ADMIN },
  });
  assert.equal(adminSave.allowed, true);
  assert.equal(adminSave.pinSlug, undefined);
});

test('entry editableFields allowlist mode restricts edits to listed fields below minRole', () => {
  const allowlistPolicy = {
    publish: { draftOnlySources: ['mcp'], checkEditedBy: true },
    entries: [
      {
        collection: 'settings_copy',
        editableFields: { fields: ['headline', 'summary'], minRole: 'ADMIN' },
      },
    ],
  };

  const allowed = evaluateSavePolicy(allowlistPolicy, {
    collection: 'settings_copy',
    isNew: false,
    id: 's1',
    previousSlug: 'global',
    previousData: { headline: 'Old', summary: 'Old', theme: 'light' },
    nextData: { headline: 'New', theme: 'light' },
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.pinSlug, 'global');

  const blocked = evaluateSavePolicy(allowlistPolicy, {
    collection: 'settings_copy',
    isNew: false,
    id: 's1',
    previousSlug: 'global',
    previousData: { headline: 'Old', summary: 'Old', theme: 'light' },
    nextData: { headline: 'New', theme: 'dark' },
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.violations[0].field, 'theme');
});

test('block-level locks enforce delete, reorder, add, type-change, lockedFields and editableFields', () => {
  const prevBlocks = [
    { _key: 'hero-1', _type: 'hero', heading: 'Welcome', image: { id: 'm1' }, ground: 'ink', spacing: 'l' },
    { _key: 'text-1', _type: 'rich_copy', heading: 'Story', body: 'Text' },
    { _key: 'cta-footer', _type: 'cta', heading: 'Join us', body: 'Sign up', ctaLabel: 'Start', ground: 'accent', href: '/join' },
  ];
  const blockPolicy = samplePolicy.entries[0].blocks[0];

  // Editor editing copy and image on locked blocks is allowed.
  const copyEdit = evaluateBlocksDiff(
    'sections',
    prevBlocks,
    [
      { ...prevBlocks[0], heading: 'New welcome', image: { id: 'm2' } },
      { ...prevBlocks[1], body: 'Updated story' },
      { ...prevBlocks[2], heading: 'Join today', ctaLabel: 'Apply' },
    ],
    blockPolicy,
    Role.EDITOR,
  );
  assert.deepEqual(copyEdit, []);

  // Editor mutating locked field `ground` on hero and non-editable `href` on cta-footer is rejected.
  const fieldEdit = evaluateBlocksDiff(
    'sections',
    prevBlocks,
    [
      { ...prevBlocks[0], ground: 'paper' },
      prevBlocks[1],
      { ...prevBlocks[2], href: '/other' },
    ],
    blockPolicy,
    Role.EDITOR,
  );
  assert.deepEqual(fieldEdit.map(v => [v.kind, v.field, v.blockKey]), [
    ['block-field-locked', 'sections.ground', 'hero-1'],
    ['block-field-locked', 'sections.href', 'cta-footer'],
  ]);

  // Editor deleting hero-1 or cta-footer is rejected; deleting unlocked text-1 shifts cta-footer (not lockReorder) and keeps hero-1 at index 0.
  const deleteHero = evaluateBlocksDiff('sections', prevBlocks, [prevBlocks[1], prevBlocks[2]], blockPolicy, Role.EDITOR);
  assert.equal(deleteHero[0].kind, 'block-deleted');
  assert.equal(deleteHero[0].blockKey, 'hero-1');

  const deleteUnlocked = evaluateBlocksDiff('sections', prevBlocks, [prevBlocks[0], prevBlocks[2]], blockPolicy, Role.EDITOR);
  assert.deepEqual(deleteUnlocked, []);

  // Editor reordering hero-1 out of index 0 is rejected.
  const reorderHero = evaluateBlocksDiff('sections', prevBlocks, [prevBlocks[1], prevBlocks[0], prevBlocks[2]], blockPolicy, Role.EDITOR);
  assert.equal(reorderHero[0].kind, 'block-reordered');
  assert.equal(reorderHero[0].blockKey, 'hero-1');

  // Editor adding a new block when allowAddBlocks: false is rejected.
  const addBlock = evaluateBlocksDiff(
    'sections',
    prevBlocks,
    [...prevBlocks, { _key: 'extra-1', _type: 'rich_copy', heading: 'Extra' }],
    blockPolicy,
    Role.EDITOR,
  );
  assert.equal(addBlock[0].kind, 'block-added');

  // Editor mutating `_type` in place under the same `_key` is caught as block-type-changed.
  const mutateType = evaluateBlocksDiff(
    'sections',
    prevBlocks,
    [{ ...prevBlocks[0], _type: 'rich_copy' }, prevBlocks[1], prevBlocks[2]],
    blockPolicy,
    Role.EDITOR,
  );
  assert.equal(mutateType[0].kind, 'block-type-changed');

  // Container-wide allowReorderAll: false blocks reordering even unlocked blocks.
  const reorderAllPolicy = { field: 'sections', minRole: 'ADMIN', allowReorderAll: false, rules: [] };
  const swapUnlocked = evaluateBlocksDiff(
    'sections',
    [prevBlocks[1], { _key: 'text-2', _type: 'rich_copy', heading: 'Two' }],
    [{ _key: 'text-2', _type: 'rich_copy', heading: 'Two' }, prevBlocks[1]],
    reorderAllPolicy,
    Role.EDITOR,
  );
  assert.equal(swapUnlocked[0].kind, 'block-reordered');

  // Admin bypasses all block locks.
  const adminAll = evaluateBlocksDiff('sections', prevBlocks, [{ _key: 'new', _type: 'cta' }], blockPolicy, Role.ADMIN);
  assert.deepEqual(adminAll, []);

  // Clearing blocks to [] or null removes locked blocks -> rejected.
  const cleared = evaluateBlocksDiff('sections', prevBlocks, [], blockPolicy, Role.EDITOR);
  assert.deepEqual(cleared.map(v => [v.kind, v.blockKey]), [
    ['block-deleted', 'hero-1'],
    ['block-deleted', 'cta-footer'],
  ]);
  const nulled = evaluateBlocksDiff('sections', prevBlocks, null, blockPolicy, Role.EDITOR);
  assert.equal(nulled.length, 2);

  // Inserting a new block at index 0 when allowAddBlocks is true still catches shifting a lockReorder block out of index 0.
  const allowAddPolicy = { ...blockPolicy, allowAddBlocks: true };
  const shiftedHero = evaluateBlocksDiff(
    'sections',
    prevBlocks,
    [{ _key: 'inserted-0', _type: 'rich_copy', heading: 'Top' }, ...prevBlocks],
    allowAddPolicy,
    Role.EDITOR,
  );
  assert.deepEqual(shiftedHero.map(v => [v.kind, v.blockKey]), [['block-reordered', 'hero-1']]);

  // Changing a locked block's _key counts as deleting the protected block.
  const rekeyed = evaluateBlocksDiff(
    'sections',
    prevBlocks,
    [{ ...prevBlocks[0], _key: 'hero-renamed' }, prevBlocks[1], prevBlocks[2]],
    allowAddPolicy,
    Role.EDITOR,
  );
  assert.equal(rekeyed[0].kind, 'block-deleted');
  assert.equal(rekeyed[0].blockKey, 'hero-1');
});

test('lockOnCreate is opt-in and allowInternalWrites defaults to fail-closed', () => {
  const createPolicy = {
    allowInternalWrites: false,
    publish: { draftOnlySources: ['mcp'], checkEditedBy: true },
    entries: [
      {
        collection: 'pages',
        lockOnCreate: true,
        lockedFields: [{ field: 'layout', minRole: 'ADMIN' }],
      },
    ],
  };
  const blockedCreate = evaluateSavePolicy(createPolicy, {
    collection: 'pages',
    isNew: true,
    nextData: { title: 'New', layout: 'custom' },
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(blockedCreate.allowed, false);

  // Without lockOnCreate, creating a new page is allowed for Editor.
  const defaultCreate = evaluateSavePolicy(samplePolicy, {
    collection: 'pages',
    isNew: true,
    nextData: { title: 'New', spacing: 'm' },
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(defaultCreate.allowed, true);

  // Unauthenticated update fails closed by default, and succeeds only when allowInternalWrites: true.
  const anonBlocked = evaluateSavePolicy(samplePolicy, {
    collection: 'pages',
    isNew: false,
    id: 'p-home',
    previousSlug: 'home',
    previousData: { layout: 'hero-split' },
    nextData: { layout: 'grid' },
  });
  assert.equal(anonBlocked.allowed, false);

  const internalAllowed = evaluateSavePolicy(
    { ...samplePolicy, allowInternalWrites: true },
    {
      collection: 'pages',
      isNew: false,
      id: 'p-home',
      previousSlug: 'home',
      previousData: { layout: 'hero-split' },
      nextData: { layout: 'grid' },
    },
  );
  assert.equal(internalAllowed.allowed, true);
});

test('editedBy checks every collaborative editor and fails closed on unknown accounts', () => {
  const mixed = effectiveRoleLevel({ id: 'u-admin', role: Role.ADMIN }, [
    { id: 'u-admin', role: Role.ADMIN },
    { id: 'u-editor', role: Role.EDITOR },
  ]);
  assert.equal(mixed.role, Role.EDITOR);
  assert.equal(mixed.weakestActorId, 'u-editor');

  const unresolved = effectiveRoleLevel({ id: 'u-admin', role: Role.ADMIN }, [
    { id: 'u-admin', role: Role.ADMIN },
    { id: 'u-deleted', role: null },
  ]);
  assert.equal(unresolved.role, 0);
  assert.deepEqual(unresolved.unresolvedEditorIds, ['u-deleted']);

  const decision = evaluateSavePolicy(samplePolicy, {
    collection: 'pages',
    isNew: false,
    id: 'p-home',
    previousSlug: 'home',
    previousData: { layout: 'hero-split' },
    nextData: { layout: 'grid' },
    actor: { id: 'u-admin', role: Role.ADMIN },
    editedByRoles: [
      { id: 'u-admin', role: Role.ADMIN },
      { id: 'u-editor', role: Role.EDITOR },
    ],
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.violations[0].field, 'layout');
});

test('publish and schedule guard blocks MCP draft-only sources and enforces role parity', () => {
  // Even an ADMIN acting via MCP cannot publish or schedule.
  const mcpPublish = evaluatePublishPolicy(samplePolicy, {
    action: 'publish',
    collection: 'posts',
    id: 'post-1',
    slug: 'news',
    origin: { source: 'mcp' },
    actor: { id: 'u-admin', role: Role.ADMIN, source: 'mcp' },
  });
  assert.equal(mcpPublish.allowed, false);
  assert.equal(mcpPublish.violations[0].kind, 'draft-only-origin');
  assert.match(mcpPublish.reason, /mcp/);

  const mcpSchedule = evaluatePublishPolicy(samplePolicy, {
    action: 'schedule',
    collection: 'posts',
    id: 'post-1',
    slug: 'news',
    origin: { source: 'mcp' },
    actor: { id: 'u-admin', role: Role.ADMIN, source: 'mcp' },
    scheduledAt: '2027-01-01T10:00:00Z',
  });
  assert.equal(mcpSchedule.allowed, false);
  assert.equal(mcpSchedule.violations[0].kind, 'draft-only-origin');

  // Author cannot publish or schedule when minPublishRole is EDITOR (schedule inherits minPublishRole).
  const authorSchedule = evaluatePublishPolicy(samplePolicy, {
    action: 'schedule',
    collection: 'posts',
    id: 'post-1',
    slug: 'news',
    origin: { source: 'api' },
    actor: { id: 'u-author', role: Role.AUTHOR, source: 'api' },
    scheduledAt: '2027-01-01T10:00:00Z',
  });
  assert.equal(authorSchedule.allowed, false);
  assert.equal(authorSchedule.violations[0].kind, 'role-insufficient');

  // Editor publishing via API succeeds.
  const editorPublish = evaluatePublishPolicy(samplePolicy, {
    action: 'publish',
    collection: 'posts',
    id: 'post-1',
    slug: 'news',
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(editorPublish.allowed, true);

  // System scheduler firing a previously approved scheduled entry succeeds.
  const schedulerRun = evaluatePublishPolicy(samplePolicy, {
    action: 'publish',
    collection: 'posts',
    id: 'post-1',
    slug: 'news',
    origin: { source: 'scheduler' },
  });
  assert.equal(schedulerRun.allowed, true);

  // Reason sanitizer strips control characters and clamps to 500 code points.
  const messy = sanitizePolicyReason(`Bad\u0000reason\u0007 ${'x'.repeat(600)}`);
  assert.ok(messy.length <= 500);
  assert.doesNotMatch(messy, /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/);
});

test('delete protection blocks deleting locked entries below minRole and fails closed without actor', () => {
  const editorDelete = evaluateDeletePolicy(samplePolicy, {
    collection: 'pages',
    id: 'p-home',
    slug: 'home',
    permanent: false,
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(editorDelete.allowed, false);
  assert.equal(editorDelete.reason, 'The homepage cannot be deleted.');

  const anonDelete = evaluateDeletePolicy(samplePolicy, {
    collection: 'pages',
    id: 'p-home',
    slug: 'home',
    permanent: false,
  });
  assert.equal(anonDelete.allowed, false);

  const adminDelete = evaluateDeletePolicy(samplePolicy, {
    collection: 'pages',
    id: 'p-home',
    slug: 'home',
    permanent: false,
    actor: { id: 'u-admin', role: Role.ADMIN },
  });
  assert.equal(adminDelete.allowed, true);

  const unlockedDelete = evaluateDeletePolicy(samplePolicy, {
    collection: 'pages',
    id: 'p-about',
    slug: 'about',
    permanent: false,
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(unlockedDelete.allowed, true);
});

test('EmDash HookPipeline integration enforces beforeSave, beforePublish, beforeSchedule and beforeDelete contracts', async () => {
  const homeEntry = {
    id: 'p-home',
    type: 'pages',
    slug: 'home',
    status: 'published',
    locale: 'en',
    draftRevisionId: 'rev-draft-1',
    data: {
      title: 'Home',
      layout: 'hero-split',
      sections: [
        { _key: 'hero-1', _type: 'hero', heading: 'Live hero', ground: 'ink', spacing: 'l' },
        { _key: 'cta-footer', _type: 'cta', heading: 'Join', body: 'Today', ctaLabel: 'Go', href: '/join' },
      ],
    },
  };
  // Admin previously staged a draft change moving layout to 'editorial' — editor copy edits must compare against this baseline.
  const draftRevision = {
    id: 'rev-draft-1',
    collection: 'pages',
    entryId: 'p-home',
    data: {
      layout: 'editorial',
      sections: [
        { _key: 'hero-1', _type: 'hero', heading: 'Draft hero', ground: 'paper', spacing: 'l' },
        { _key: 'cta-footer', _type: 'cta', heading: 'Join', body: 'Today', ctaLabel: 'Go', href: '/join' },
      ],
    },
    createdAt: '2026-01-01T00:00:00Z',
  };

  const { pipeline } = makePipeline(samplePolicy, {
    entries: { 'pages/p-home': homeEntry },
    revisions: { 'pages/p-home/rev-draft-1': draftRevision },
    users: {
      'u-admin': { id: 'u-admin', email: 'a@example.test', name: 'Admin', role: Role.ADMIN, createdAt: '2026-01-01' },
      'u-editor': { id: 'u-editor', email: 'e@example.test', name: 'Editor', role: Role.EDITOR, createdAt: '2026-01-01' },
    },
  });

  // 1. Editor saves copy change preserving admin's staged draft layout and ground -> allowed + slug pinned to 'home'.
  const allowedSave = await pipeline.runContentBeforeSave(
    {
      title: 'Updated Home',
      layout: 'editorial',
      sections: [
        { _key: 'hero-1', _type: 'hero', heading: 'Editor hero copy', ground: 'paper', spacing: 'l' },
        { _key: 'cta-footer', _type: 'cta', heading: 'Join us', body: 'Updated', ctaLabel: 'Go', href: '/join' },
      ],
    },
    'pages',
    false,
    'p-home',
    { id: 'u-editor', role: Role.EDITOR },
    { editedBy: ['u-editor'] },
    new Set(['title', 'layout', 'sections']),
  );
  assert.equal(allowedSave.slug, 'home');
  assert.equal(allowedSave.content.title, 'Updated Home');

  // 2. Editor tries to change hero ground -> throws ContentSaveRejectedError through real HookPipeline.
  await assert.rejects(
    () => pipeline.runContentBeforeSave(
      {
        sections: [
          { _key: 'hero-1', _type: 'hero', heading: 'Editor hero copy', ground: 'accent', spacing: 'l' },
          { _key: 'cta-footer', _type: 'cta', heading: 'Join', body: 'Today', ctaLabel: 'Go', href: '/join' },
        ],
      },
      'pages',
      false,
      'p-home',
      { id: 'u-editor', role: Role.EDITOR },
      { editedBy: ['u-editor'] },
      new Set(['sections']),
    ),
    error => {
      assert.equal(isContentSaveRejection(error), true);
      assert.match(error.message, /ground/);
      return true;
    },
  );

  // 3. Admin saves collaborative edit whose editedBy includes an Editor -> rejected via ctx.users.get!
  await assert.rejects(
    () => pipeline.runContentBeforeSave(
      { layout: 'bento' },
      'pages',
      false,
      'p-home',
      { id: 'u-admin', role: Role.ADMIN },
      { editedBy: ['u-admin', 'u-editor'] },
      new Set(['layout']),
    ),
    error => isContentSaveRejection(error),
  );

  // 3b. Collaborative edit including a deleted/unknown user ID fails closed.
  await assert.rejects(
    () => pipeline.runContentBeforeSave(
      { layout: 'bento' },
      'pages',
      false,
      'p-home',
      { id: 'u-admin', role: Role.ADMIN },
      { editedBy: ['u-admin', 'u-missing'] },
      new Set(['layout']),
    ),
    error => {
      assert.equal(isContentSaveRejection(error), true);
      assert.match(error.message, /Every editor/);
      return true;
    },
  );

  // 3c. Publishing an entry with a staged slug rename is cancelled below minRole as defense-in-depth.
  const stagedSlugPublish = await pipeline.runContentPolicy('content:beforePublish', {
    content: { ...homeEntry, slug: 'home-renamed' },
    collection: 'pages',
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(stagedSlugPublish.cancellation?.pluginId, 'test-handover-policy');
  assert.match(stagedSlugPublish.cancellation?.reason ?? '', /URL slug/);

  // 4. MCP publish and MCP schedule are both cancelled through real HookPipeline + inspectContentPolicyDecision!
  const publishCancel = await pipeline.runContentPolicy('content:beforePublish', {
    content: homeEntry,
    collection: 'pages',
    origin: { source: 'mcp' },
    actor: { id: 'u-admin', role: Role.ADMIN, source: 'mcp' },
  });
  assert.equal(publishCancel.cancellation?.pluginId, 'test-handover-policy');
  assert.match(publishCancel.cancellation?.reason ?? '', /mcp/);

  const scheduleCancel = await pipeline.runContentPolicy('content:beforeSchedule', {
    content: homeEntry,
    collection: 'pages',
    origin: { source: 'mcp' },
    actor: { id: 'u-admin', role: Role.ADMIN, source: 'mcp' },
    scheduledAt: '2027-06-01T08:00:00Z',
  });
  assert.equal(scheduleCancel.cancellation?.pluginId, 'test-handover-policy');
  assert.match(scheduleCancel.cancellation?.reason ?? '', /Scheduling/);

  // 5. Human Editor publish succeeds through real HookPipeline.
  const publishAllow = await pipeline.runContentPolicy('content:beforePublish', {
    content: homeEntry,
    collection: 'pages',
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(publishAllow.cancellation, undefined);

  // 6. beforeDelete blocks Editor deleting homepage and allows Admin.
  const deleteBlocked = await pipeline.runContentBeforeDelete('p-home', 'pages', { id: 'u-editor', role: Role.EDITOR });
  assert.equal(deleteBlocked.allowed, false);

  const deleteAllowed = await pipeline.runContentBeforeDelete('p-home', 'pages', { id: 'u-admin', role: Role.ADMIN });
  assert.equal(deleteAllowed.allowed, true);
});

test('default handover-policy template descriptor and summary helpers stay safe and inactive', () => {
  const descriptor = handoverPolicyPlugin();
  assert.equal(descriptor.format, 'native');
  assert.equal(descriptor.id, 'site-handover-policy');
  assert.match(descriptor.entrypoint, /src\/plugins\/handover-policy\/runtime\.ts$/);
  assert.match(descriptor.adminEntry ?? '', /src\/plugins\/handover-policy\/admin\.tsx$/);
  assert.deepEqual(DEFAULT_POLICY.publish.draftOnlySources, ['mcp']);
  assert.deepEqual(DEFAULT_POLICY.entries, []);

  const summary = summarizeEntryLocks(
    samplePolicy,
    { collection: 'pages', slug: 'home', id: 'p-home' },
    {
      sections: [
        { _key: 'hero-1', _type: 'hero', heading: 'Hi' },
        { _key: 'cta-footer', _type: 'cta', heading: 'Go' },
      ],
    },
  );
  assert.equal(summary.hasLocks, true);
  assert.deepEqual(summary.lockedFields.map(f => [f.field, f.minRole]), [
    ['slug', 'ADMIN'],
    ['layout', 'ADMIN'],
    ['ground', 'EDITOR'],
    ['spacing', 'ADMIN'],
  ]);
  assert.equal(summary.deleteLock?.minRole, 'ADMIN');
  assert.equal(summary.blockLocks[0].activeBlocks.length, 2);
  assert.equal(summary.blockLocks[0].activeBlocks[0].lockDelete, true);
  assert.equal(summary.blockLocks[0].activeBlocks[0].lockReorder, true);
  assert.deepEqual(summary.blockLocks[0].activeBlocks[1].editableFields, ['heading', 'body', 'ctaLabel']);
  assert.ok(TEXT.panelTitle.length > 0);
});

test('editor-ui Section Map helper formats block order, CHOICES badges, locks and safe preview URLs', () => {
  // Starter default keeps SECTION_MAP empty so existing sites are unchanged.
  assert.deepEqual(DEFAULT_SECTION_MAP, {});
  assert.equal(formatBlockTypeLabel('feature_split'), 'Feature split');
  assert.equal(formatBlockTypeLabel(''), 'Section');

  const choices = {
    ...DEFAULT_CHOICES,
    labels: { ...DEFAULT_CHOICES.labels, ink: 'Dark ink', paper: 'Warm paper', l: 'Generous' },
  };
  const config = {
    field: 'sections',
    blockLabels: { hero: 'Hero banner', cta: 'Closing call to action' },
    locks: { hero: 'Layout locked (Admin)', 'cta-2': 'Cannot delete (Admin)' },
    previewPath: entry => (entry.slug === 'home' ? '/' : `/${entry.slug}`),
  };

  const summary = summarizeSectionMap(
    {
      id: 'p-home',
      slug: 'home',
      locale: 'en',
      data: {
        sections: [
          { _key: 'hero-1', _type: 'hero', heading: 'Welcome to the studio', ground: 'ink', spacing: 'l' },
          { _key: 'split-1', _type: 'feature_split', title: 'How we work', ground: 'paper' },
          { _key: 'cta-2', _type: 'cta', label: 'Book a visit' },
        ],
      },
    },
    config,
    choices,
  );

  assert.equal(summary.previewUrl, '/');
  assert.equal(summary.items.length, 3);
  assert.deepEqual(summary.items[0], {
    index: 1,
    key: 'hero-1',
    type: 'hero',
    label: 'Hero banner',
    title: 'Welcome to the studio',
    ground: { value: 'ink', label: 'Dark ink' },
    spacing: { value: 'l', label: 'Generous' },
    lock: 'Layout locked (Admin)',
  });
  assert.equal(summary.items[1].label, 'Feature split');
  assert.equal(summary.items[1].title, 'How we work');
  assert.equal(summary.items[1].ground?.label, 'Warm paper');
  assert.equal(summary.items[1].spacing, null);
  assert.equal(summary.items[2].lock, 'Cannot delete (Admin)');

  // Template preview paths encode segments and reject unsafe URLs.
  assert.equal(resolvePreviewPath({ slug: 'about us', locale: 'fr' }, '/{locale}/{slug}'), '/fr/about%20us');
  assert.equal(resolvePreviewPath({ slug: null }, '/{slug}'), null);
  assert.equal(safePreviewUrl('javascript:alert(1)'), null);
  assert.equal(safePreviewUrl('//evil.example/phish'), null);
  assert.equal(safePreviewUrl('data:text/html,hi'), null);
  assert.equal(safePreviewUrl('https://site.example/page'), 'https://site.example/page');
});

test('handover-policy and editor-ui section-map CSS follow @layer components, container queries and strict guardrails', () => {
  const handoverCss = fs.readFileSync(new URL('../src/plugins/handover-policy/styles.css', import.meta.url), 'utf8');
  assert.match(handoverCss, /container-type:\s*inline-size/);
  assert.match(handoverCss, /@container\s*\(max-width:/);
  assert.deepEqual(inspectAuthorCSS(handoverCss, { file: 'src/plugins/handover-policy/styles.css' }), []);
  assert.deepEqual(inspectCssGuardrails(handoverCss, { file: 'src/plugins/handover-policy/styles.css' }), []);

  const editorUiCss = fs.readFileSync(new URL('../src/plugins/editor-ui/styles.css', import.meta.url), 'utf8');
  assert.deepEqual(inspectAuthorCSS(editorUiCss, { file: 'src/plugins/editor-ui/styles.css' }), []);
  // Ensure none of the new .site-section-map rules trigger guardrail findings.
  const sectionMapRules = editorUiCss.slice(editorUiCss.indexOf('.site-section-map'));
  assert.match(sectionMapRules, /container-type:\s*inline-size/);
  assert.deepEqual(inspectCssGuardrails(`@layer components {\n${sectionMapRules}`, { file: 'src/plugins/editor-ui/styles.css' }), []);
});
