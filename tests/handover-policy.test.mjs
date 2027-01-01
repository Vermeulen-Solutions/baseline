import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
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
  inspectDraftLocks,
  meetsRole,
  resolveFieldWidgetLock,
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

function makePipeline(policy, { entries = {}, revisions = {}, users = {}, throwOnGet = false, throwOnRevision = false } = {}) {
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
        if (throwOnGet) throw new Error('Simulated DB read failure');
        return entries[`${collection}/${id}`] ?? null;
      },
      async getRevision(collection, id, revId) {
        if (throwOnRevision) throw new Error('Simulated revision read failure');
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
  // Admin previously staged a draft change moving layout to 'editorial'; editor copy edits must compare against this baseline.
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

test('hardening: duplicate block _key, missing baseline, nextSlug on create, editableFields unchanged slug, and actor.source MCP', () => {
  const prevBlocks = [
    { _key: 'hero-1', _type: 'hero', heading: 'Welcome', ground: 'ink', spacing: 'l' },
  ];
  const blockPolicy = samplePolicy.entries[0].blocks[0];

  // Duplicate _key with mutated block first (previously overwritten in nextByKey Map) must be rejected.
  const dupEvilFirst = evaluateBlocksDiff(
    'sections',
    prevBlocks,
    [
      { _key: 'hero-1', _type: 'hero', heading: 'Injected', ground: 'evil', spacing: 'l' },
      { _key: 'hero-1', _type: 'hero', heading: 'Welcome', ground: 'ink', spacing: 'l' },
    ],
    { ...blockPolicy, allowAddBlocks: true },
    Role.EDITOR,
  );
  assert.ok(dupEvilFirst.some(v => v.kind === 'block-field-locked' && v.field === 'sections.ground'));
  assert.ok(dupEvilFirst.some(v => v.kind === 'block-added' && v.blockKey === 'hero-1'));

  // Duplicate _key with identical block when allowAddBlocks: false must still be flagged as block-added.
  const dupSame = evaluateBlocksDiff(
    'sections',
    prevBlocks,
    [prevBlocks[0], { ...prevBlocks[0] }],
    blockPolicy,
    Role.EDITOR,
  );
  assert.ok(dupSame.some(v => v.kind === 'block-added' && v.blockKey === 'hero-1'));

  // Missing baseline on update fails closed for locked collections, stays open for Admin or unlocked collections.
  const missingBaselineEditor = evaluateSavePolicy(samplePolicy, {
    collection: 'pages',
    isNew: false,
    id: 'p-home',
    baselineUnavailable: true,
    nextData: { title: 'Hi', sections: [] },
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(missingBaselineEditor.allowed, false);
  assert.equal(missingBaselineEditor.violations[0].kind, 'baseline-unavailable');

  const missingBaselineAdmin = evaluateSavePolicy(samplePolicy, {
    collection: 'pages',
    isNew: false,
    id: 'p-home',
    baselineUnavailable: true,
    nextData: { title: 'Hi', sections: [] },
    actor: { id: 'u-admin', role: Role.ADMIN },
  });
  assert.equal(missingBaselineAdmin.allowed, true);

  const missingBaselineUnlocked = evaluateSavePolicy(samplePolicy, {
    collection: 'posts',
    isNew: false,
    id: 'post-1',
    baselineUnavailable: true,
    nextData: { title: 'Hi' },
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(missingBaselineUnlocked.allowed, true);

  // Programmatic undefined on a blocks field does not falsely trigger block deletion; null still does.
  const undefBlocks = evaluateSavePolicy(samplePolicy, {
    collection: 'pages',
    isNew: false,
    id: 'p-home',
    previousSlug: 'home',
    previousData: { title: 'Home', sections: prevBlocks },
    nextData: { title: 'Home 2', sections: undefined },
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(undefBlocks.allowed, true);

  // isNew: true with nextSlug matches slug-scoped lockOnCreate rules.
  const slugCreatePolicy = {
    publish: { draftOnlySources: ['mcp'], checkEditedBy: true },
    entries: [
      {
        collection: 'pages',
        slugs: ['home'],
        lockOnCreate: true,
        lockedFields: [{ field: 'layout', minRole: 'ADMIN' }],
      },
    ],
  };
  const blockedNewHome = evaluateSavePolicy(slugCreatePolicy, {
    collection: 'pages',
    isNew: true,
    nextSlug: 'home',
    nextData: { title: 'Home', layout: 'custom' },
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(blockedNewHome.allowed, false);
  assert.equal(blockedNewHome.violations[0].field, 'layout');

  // editableFields allowlist permits unchanged slug inside nextData while blocking changed slug.
  const allowlistPolicy = {
    publish: { draftOnlySources: ['mcp'], checkEditedBy: true },
    entries: [{ collection: 'settings_copy', editableFields: { fields: ['headline'], minRole: 'ADMIN' } }],
  };
  const unchangedSlugAllowed = evaluateSavePolicy(allowlistPolicy, {
    collection: 'settings_copy',
    isNew: false,
    id: 's1',
    previousSlug: 'global',
    previousData: { headline: 'Old', theme: 'light' },
    nextData: { headline: 'New', slug: 'global' },
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(unchangedSlugAllowed.allowed, true);

  const changedSlugBlocked = evaluateSavePolicy(allowlistPolicy, {
    collection: 'settings_copy',
    isNew: false,
    id: 's1',
    previousSlug: 'global',
    previousData: { headline: 'Old', theme: 'light' },
    nextData: { headline: 'New', slug: 'hacked' },
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(changedSlugBlocked.allowed, false);
  assert.equal(changedSlugBlocked.violations[0].field, 'slug');

  // Publish guard also catches actor.source in draftOnlySources even when origin.source differs.
  const actorMcpPublish = evaluatePublishPolicy(samplePolicy, {
    action: 'publish',
    collection: 'posts',
    id: 'post-1',
    slug: 'news',
    origin: { source: 'api' },
    actor: { id: 'u-admin', role: Role.ADMIN, source: 'mcp' },
  });
  assert.equal(actorMcpPublish.allowed, false);
  assert.equal(actorMcpPublish.violations[0].kind, 'draft-only-origin');
});

test('HookPipeline fail-closed hardening: slug-addressed beforeDelete, lookup failures, failed draft revision read, and slug-only beforeSave', async () => {
  const homeEntry = {
    id: 'p-home',
    type: 'pages',
    slug: 'home',
    status: 'published',
    locale: 'en',
    draftRevisionId: 'rev-draft-1',
    data: { title: 'Home', layout: 'hero-split' },
  };

  // 1. Slug-addressed delete (emdash.handleContentDelete('pages', 'home')) must still block Editor even though ctx.content.get('pages', 'home') returns null.
  const { pipeline } = makePipeline(samplePolicy, { entries: { 'pages/p-home': homeEntry } });
  const slugDeleteEditor = await pipeline.runContentBeforeDelete('home', 'pages', { id: 'u-editor', role: Role.EDITOR });
  assert.equal(slugDeleteEditor.allowed, false);
  const slugDeleteAdmin = await pipeline.runContentBeforeDelete('home', 'pages', { id: 'u-admin', role: Role.ADMIN });
  assert.equal(slugDeleteAdmin.allowed, true);

  // 2. Slug-only update (event.content = {}) still pins locked slug to 'home'.
  const slugOnlySave = await pipeline.runContentBeforeSave(
    {},
    'pages',
    false,
    'p-home',
    { id: 'u-editor', role: Role.EDITOR },
    { editedBy: ['u-editor'] },
    new Set(['title', 'layout']),
  );
  assert.equal(slugOnlySave.slug, 'home');

  // 3. DB read error fails closed on beforeSave, beforePublish, beforeSchedule and beforeDelete for locked collections.
  const { pipeline: failingPipeline } = makePipeline(samplePolicy, { throwOnGet: true });
  await assert.rejects(
    () => failingPipeline.runContentBeforeSave(
      { title: 'Updated' },
      'pages',
      false,
      'p-home',
      { id: 'u-editor', role: Role.EDITOR },
      { editedBy: ['u-editor'] },
      new Set(['title']),
    ),
    error => isContentSaveRejection(error),
  );
  const failingDelete = await failingPipeline.runContentBeforeDelete('p-home', 'pages', { id: 'u-editor', role: Role.EDITOR });
  assert.equal(failingDelete.allowed, false);
  const failingPublish = await failingPipeline.runContentPolicy('content:beforePublish', {
    content: homeEntry,
    collection: 'pages',
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(failingPublish.cancellation?.pluginId, 'test-handover-policy');

  // 4. Failed draft revision read on an entry with draftRevisionId fails closed instead of comparing against stale live data.
  const { pipeline: failingRevPipeline } = makePipeline(samplePolicy, {
    entries: { 'pages/p-home': homeEntry },
    throwOnRevision: true,
  });
  await assert.rejects(
    () => failingRevPipeline.runContentBeforeSave(
      { title: 'Updated' },
      'pages',
      false,
      'p-home',
      { id: 'u-editor', role: Role.EDITOR },
      { editedBy: ['u-editor'] },
      new Set(['title']),
    ),
    error => isContentSaveRejection(error),
  );
});

test('summarizeEntryLocks merges overlapping block rules per field, intersects equal-role allowlists, and omits inactive block sections', () => {
  const overlappingPolicy = {
    publish: { draftOnlySources: ['mcp'], checkEditedBy: true },
    entries: [
      {
        collection: 'pages',
        slugs: ['home'],
        editableFields: { fields: ['title', 'body'], minRole: 'ADMIN' },
        blocks: [
          {
            field: 'sections',
            minRole: 'EDITOR',
            rules: [{ type: 'hero', minRole: 'ADMIN', lockDelete: true }],
          },
        ],
      },
      {
        collection: 'pages',
        editableFields: { fields: ['title'], minRole: 'ADMIN' },
        blocks: [
          {
            field: 'sections',
            minRole: 'ADMIN',
            allowAddBlocks: false,
            rules: [{ type: 'hero', minRole: 'ADMIN', lockedFields: ['ground'] }],
          },
        ],
      },
    ],
  };

  const merged = summarizeEntryLocks(
    overlappingPolicy,
    { collection: 'pages', slug: 'home', id: 'p-home' },
    { sections: [{ _key: 'h1', _type: 'hero', heading: 'Hi', ground: 'ink' }] },
  );
  assert.deepEqual(merged.editableFieldsOnly, { fields: ['title'], minRole: 'ADMIN' });
  assert.equal(merged.blockLocks.length, 1);
  assert.equal(merged.blockLocks[0].field, 'sections');
  assert.equal(merged.blockLocks[0].allowAddBlocks, false);
  assert.equal(merged.blockLocks[0].minRole, 'ADMIN');
  assert.equal(merged.blockLocks[0].activeBlocks.length, 1);
  assert.equal(merged.blockLocks[0].activeBlocks[0].lockDelete, true);
  assert.deepEqual(merged.blockLocks[0].activeBlocks[0].lockedFields, ['ground']);

  // Entry with no matching blocks and open container add/reorder has hasLocks === false (no orphan sidebar heading).
  const inactiveBlocksOnly = {
    publish: { draftOnlySources: ['mcp'], checkEditedBy: true },
    entries: [
      {
        collection: 'pages',
        blocks: [{ field: 'sections', rules: [{ type: 'hero', minRole: 'ADMIN', lockDelete: true }] }],
      },
    ],
  };
  const aboutSummary = summarizeEntryLocks(
    inactiveBlocksOnly,
    { collection: 'pages', slug: 'about', id: 'p-about' },
    { sections: [{ _key: 't1', _type: 'rich_copy', body: 'Hello' }] },
  );
  assert.equal(aboutSummary.hasLocks, false);
});

async function loadTsxModule(relativeSourcePath) {
  const sourcePath = path.resolve(new URL(relativeSourcePath, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  const sourceDir = path.dirname(sourcePath);
  const reactUrl = import.meta.resolve('react');
  const raw = fs.readFileSync(sourcePath, 'utf8')
    .replace(/^\s*import\s+['"][^'"]+\.css['"];?\s*$/gm, '')
    .replace(/from\s+['"]react['"]/g, `from '${reactUrl}'`)
    .replace(/from\s+['"](\.[^'"]+)['"]/g, (_match, spec) => {
      const target = path.resolve(sourceDir, spec);
      return `from '${pathToFileURL(target).href}'`;
    });
  const transpiled = ts.transpileModule(raw, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
    },
    fileName: sourcePath,
  });
  const tempFile = path.join(os.tmpdir(), `emdash-baseline-tsx-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.mjs`);
  fs.writeFileSync(tempFile, transpiled.outputText, 'utf8');
  try {
    return await import(`${pathToFileURL(tempFile).href}?t=${Date.now()}`);
  } finally {
    fs.rmSync(tempFile, { force: true });
  }
}

test('React SSR renders HandoverPolicyPage, HandoverLockPanel and SectionMapPanel cleanly with live drafts and locale fallback', async () => {
  const handoverAdmin = await loadTsxModule('../src/plugins/handover-policy/admin.tsx');
  const editorUiAdmin = await loadTsxModule('../src/plugins/editor-ui/admin.tsx');

  // 1. HandoverPolicyPage renders configured publish rules and entry locks.
  const pageHtml = renderToStaticMarkup(React.createElement(handoverAdmin.HandoverPolicyPage, { policy: samplePolicy }));
  assert.match(pageHtml, /Handover policy/);
  assert.match(pageHtml, /Homepage/);
  assert.match(pageHtml, /Hero banner/);
  assert.match(pageHtml, /mcp/);

  // 2. HandoverLockPanel reads live editorDraft blocks and never renders an orphan empty <h3>.
  const lockedPanelHtml = renderToStaticMarkup(React.createElement(handoverAdmin.HandoverLockPanel, {
    collection: 'pages',
    entry: { id: 'p-home', slug: 'home', data: { sections: [] } },
    editorDraft: {
      get: () => ({
        fields: {
          sections: [
            { _key: 'hero-1', _type: 'hero', heading: 'Live draft hero', ground: 'ink' },
          ],
        },
      }),
    },
    policy: samplePolicy,
  }));
  assert.match(lockedPanelHtml, /URL slug/);
  assert.match(lockedPanelHtml, /Hero banner/);
  assert.match(lockedPanelHtml, /Cannot delete/);

  const unlockedBlockOnlyPolicy = {
    publish: { draftOnlySources: ['mcp'], checkEditedBy: true },
    entries: [{ collection: 'pages', blocks: [{ field: 'sections', rules: [{ type: 'hero', minRole: 'ADMIN', lockDelete: true }] }] }],
  };
  const emptyBlockPanelHtml = renderToStaticMarkup(React.createElement(handoverAdmin.HandoverLockPanel, {
    collection: 'pages',
    entry: { id: 'p-about', slug: 'about', data: { sections: [{ _key: 't1', _type: 'rich_copy' }] } },
    policy: unlockedBlockOnlyPolicy,
  }));
  assert.doesNotMatch(emptyBlockPanelHtml, /<h3/);
  assert.match(emptyBlockPanelHtml, /All fields on this entry are unlocked/);

  // 3. SectionMapPanel uses locale prop fallback, editorDraft blocks, CHOICES badges, locks and safe preview URL.
  const sectionMapConfig = {
    pages: {
      field: 'sections',
      blockLabels: { hero: 'Hero banner' },
      locks: { hero: 'Layout locked (Admin)' },
      previewPath: '/{locale}/{slug}',
    },
  };
  const choices = {
    ...DEFAULT_CHOICES,
    labels: { ...DEFAULT_CHOICES.labels, ink: 'Dark ink', l: 'Generous' },
  };
  const sectionMapHtml = renderToStaticMarkup(React.createElement(editorUiAdmin.SectionMapPanel, {
    collection: 'pages',
    locale: 'fr',
    entry: { id: 'p-home', slug: 'accueil', locale: null, data: { sections: [] } },
    editorDraft: {
      get: () => ({
        fields: {
          sections: [
            { _key: 'h1', _type: 'hero', heading: 'Bienvenue', ground: 'ink', spacing: 'l' },
            { _key: 'h1', _type: 'feature_split', title: 'Duplicate key handled safely' },
          ],
        },
      }),
    },
    sectionMap: sectionMapConfig,
    choices,
  }));
  assert.match(sectionMapHtml, /Hero banner/);
  assert.match(sectionMapHtml, /Bienvenue/);
  assert.match(sectionMapHtml, /Dark ink/);
  assert.match(sectionMapHtml, /Generous/);
  assert.match(sectionMapHtml, /Layout locked \(Admin\)/);
  assert.match(sectionMapHtml, /href="\/fr\/accueil"/);
});

test('publish and schedule policy blocks Editor revision-restore bypass across locked fields, allowlists and blocks while allowing Admin', () => {
  const liveHomeData = {
    title: 'Home v2',
    layout: 'editorial',
    ground: 'paper',
    spacing: 'xl',
    sections: [
      { _key: 'hero-1', _type: 'hero', heading: 'Live hero', ground: 'ink', spacing: 'l' },
      { _key: 'text-1', _type: 'rich_copy', heading: 'Body', body: 'Current copy' },
      { _key: 'cta-footer', _type: 'cta', heading: 'Join', body: 'Today', ctaLabel: 'Go', href: '/apply' },
    ],
  };

  // Older revision restored by an Editor carries stale Admin-locked layout, spacing, hero ground, and non-editable CTA href.
  const restoredOldRevisionData = {
    title: 'Home v1',
    layout: 'hero-split',
    ground: 'paper',
    spacing: 'm',
    sections: [
      { _key: 'hero-1', _type: 'hero', heading: 'Old hero', ground: 'paper', spacing: 'l' },
      { _key: 'text-1', _type: 'rich_copy', heading: 'Body', body: 'Older copy' },
      { _key: 'cta-footer', _type: 'cta', heading: 'Join', body: 'Earlier', ctaLabel: 'Start', href: '/legacy' },
    ],
  };

  const editorPublish = evaluatePublishPolicy(samplePolicy, {
    action: 'publish',
    collection: 'pages',
    id: 'p-home',
    previousSlug: 'home',
    currentSlug: 'home',
    liveData: liveHomeData,
    currentData: restoredOldRevisionData,
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(editorPublish.allowed, false);
  assert.deepEqual(
    editorPublish.violations.map(v => [v.kind, v.field]),
    [
      ['field-locked', 'layout'],
      ['block-field-locked', 'sections.ground'],
      ['block-field-locked', 'sections.href'],
      ['field-locked', 'spacing'],
    ],
  );
  assert.match(editorPublish.reason, /Page layout/);
  assert.match(editorPublish.reason, /Hero banner/);
  assert.match(editorPublish.reason, /Closing CTA/);

  const editorSchedule = evaluatePublishPolicy(samplePolicy, {
    action: 'schedule',
    collection: 'pages',
    id: 'p-home',
    previousSlug: 'home',
    currentSlug: 'home',
    liveData: liveHomeData,
    currentData: restoredOldRevisionData,
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
    scheduledAt: '2027-05-01T09:00:00Z',
  });
  assert.equal(editorSchedule.allowed, false);
  assert.equal(editorSchedule.violations.length, 4);

  // Admin can publish and schedule the restored revision intentionally.
  const adminPublish = evaluatePublishPolicy(samplePolicy, {
    action: 'publish',
    collection: 'pages',
    id: 'p-home',
    previousSlug: 'home',
    currentSlug: 'home',
    liveData: liveHomeData,
    currentData: restoredOldRevisionData,
    origin: { source: 'api' },
    actor: { id: 'u-admin', role: Role.ADMIN, source: 'api' },
  });
  assert.equal(adminPublish.allowed, true);

  // Editor restoring a revision that only changes unlocked copy fields (plus EDITOR-allowed top-level ground) succeeds.
  const copyOnlyRestoreData = {
    ...liveHomeData,
    title: 'Restored copy title',
    ground: 'stone',
    sections: [
      { ...liveHomeData.sections[0], heading: 'Restored hero copy' },
      { ...liveHomeData.sections[1], body: 'Restored story' },
      { ...liveHomeData.sections[2], heading: 'Restored CTA', ctaLabel: 'Contact' },
    ],
  };
  const editorCopyPublish = evaluatePublishPolicy(samplePolicy, {
    action: 'publish',
    collection: 'pages',
    id: 'p-home',
    previousSlug: 'home',
    currentSlug: 'home',
    liveData: liveHomeData,
    currentData: copyOnlyRestoreData,
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(editorCopyPublish.allowed, true);

  // Omitting a locked field or locked blocks array present in liveData is caught on publish (full-snapshot semantics).
  const omittedLocksPublish = evaluatePublishPolicy(samplePolicy, {
    action: 'publish',
    collection: 'pages',
    id: 'p-home',
    previousSlug: 'home',
    currentSlug: 'home',
    liveData: liveHomeData,
    currentData: { title: 'Stripped snapshot', ground: 'paper' },
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(omittedLocksPublish.allowed, false);
  assert.ok(omittedLocksPublish.violations.some(v => v.field === 'layout'));
  assert.ok(omittedLocksPublish.violations.some(v => v.kind === 'block-deleted' && v.blockKey === 'hero-1'));

  // Block reorder, add, and allowReorderAll locks also block restored revisions on publish.
  const reorderPolicy = {
    publish: { draftOnlySources: ['mcp'], checkEditedBy: true },
    entries: [
      {
        collection: 'pages',
        blocks: [{ field: 'sections', minRole: 'ADMIN', allowAddBlocks: false, allowReorderAll: false, rules: [] }],
      },
    ],
  };
  const reorderedPublish = evaluatePublishPolicy(reorderPolicy, {
    action: 'publish',
    collection: 'pages',
    id: 'p-about',
    previousSlug: 'about',
    currentSlug: 'about',
    liveData: { sections: [{ _key: 'a', _type: 'rich_copy' }, { _key: 'b', _type: 'rich_copy' }] },
    currentData: { sections: [{ _key: 'b', _type: 'rich_copy' }, { _key: 'a', _type: 'rich_copy' }, { _key: 'c', _type: 'rich_copy' }] },
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(reorderedPublish.allowed, false);
  assert.deepEqual(reorderedPublish.violations.map(v => v.kind), ['block-added', 'block-reordered']);

  // liveLookupFailed fails closed even when a collection only has block locks (no slug lock).
  const blockOnlyLookupFailed = evaluatePublishPolicy(reorderPolicy, {
    action: 'publish',
    collection: 'pages',
    id: 'p-about',
    liveLookupFailed: true,
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(blockOnlyLookupFailed.allowed, false);
  assert.equal(blockOnlyLookupFailed.violations[0].kind, 'baseline-unavailable');
});

test('HookPipeline revision-restore sequence and draftOnlyActors / draftOnlyUserIds block CLI and REST publish and schedule', async () => {
  const policyWithDraftActors = {
    ...samplePolicy,
    publish: {
      ...samplePolicy.publish,
      draftOnlySources: ['mcp'],
      draftOnlyActors: ['Agent-Bot@Example.test'],
      draftOnlyUserIds: ['u-cli-agent'],
    },
  };

  const liveHome = {
    id: 'p-home',
    type: 'pages',
    slug: 'home',
    status: 'published',
    locale: 'en',
    liveRevisionId: 'rev-2',
    draftRevisionId: 'rev-3',
    data: {
      title: 'Home live',
      layout: 'editorial',
      ground: 'paper',
      spacing: 'l',
      sections: [
        { _key: 'hero-1', _type: 'hero', heading: 'Admin live hero', ground: 'ink', spacing: 'l' },
        { _key: 'cta-footer', _type: 'cta', heading: 'Join', body: 'Today', ctaLabel: 'Go', href: '/join' },
      ],
    },
  };

  // EmDash hydrateDraftData overlays the restored revision onto event.content.data while ctx.content.get returns liveHome.
  const hydratedRestoredHome = {
    ...liveHome,
    data: {
      title: 'Home old',
      layout: 'hero-split',
      ground: 'paper',
      spacing: 'l',
      sections: [
        { _key: 'hero-1', _type: 'hero', heading: 'Old hero', ground: 'paper', spacing: 'l' },
        { _key: 'cta-footer', _type: 'cta', heading: 'Join', body: 'Today', ctaLabel: 'Go', href: '/join' },
      ],
    },
    liveData: liveHome.data,
  };

  const { pipeline } = makePipeline(policyWithDraftActors, {
    entries: {
      'pages/p-home': liveHome,
      'posts/post-1': { id: 'post-1', type: 'posts', slug: 'news', status: 'draft', data: { title: 'News' } },
    },
    users: {
      'u-admin': { id: 'u-admin', email: 'admin@example.test', name: 'Admin', role: Role.ADMIN, createdAt: '2026-01-01' },
      'u-editor': { id: 'u-editor', email: 'editor@example.test', name: 'Editor', role: Role.EDITOR, createdAt: '2026-01-01' },
      'u-email-agent': { id: 'u-email-agent', email: 'agent-bot@example.test', name: 'Email Bot', role: Role.ADMIN, createdAt: '2026-01-01' },
      'u-cli-agent': { id: 'u-cli-agent', email: 'cli@example.test', name: 'CLI Bot', role: Role.EDITOR, createdAt: '2026-01-01' },
    },
  });

  // 1. Editor restores older revision -> publish AND schedule are cancelled with clear locked-field details.
  const editorPublishCancel = await pipeline.runContentPolicy('content:beforePublish', {
    content: hydratedRestoredHome,
    collection: 'pages',
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(editorPublishCancel.cancellation?.pluginId, 'test-handover-policy');
  assert.match(editorPublishCancel.cancellation?.reason ?? '', /Page layout/);
  assert.match(editorPublishCancel.cancellation?.reason ?? '', /Hero banner/);

  const editorScheduleCancel = await pipeline.runContentPolicy('content:beforeSchedule', {
    content: hydratedRestoredHome,
    collection: 'pages',
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
    scheduledAt: '2027-07-01T12:00:00Z',
  });
  assert.equal(editorScheduleCancel.cancellation?.pluginId, 'test-handover-policy');
  assert.match(editorScheduleCancel.cancellation?.reason ?? '', /Hero banner/);

  // 2. Admin publishing the restored revision succeeds.
  const adminPublishAllow = await pipeline.runContentPolicy('content:beforePublish', {
    content: hydratedRestoredHome,
    collection: 'pages',
    origin: { source: 'api' },
    actor: { id: 'u-admin', role: Role.ADMIN, source: 'api' },
  });
  assert.equal(adminPublishAllow.cancellation, undefined);

  // 3. draftOnlyUserIds blocks CLI/REST publish & schedule (origin.source === 'api') even for EDITOR role, while draft saves still succeed.
  const cliAgentDraftSave = await pipeline.runContentBeforeSave(
    { title: 'Agent draft post' },
    'posts',
    false,
    'post-1',
    { id: 'u-cli-agent', role: Role.EDITOR },
    { editedBy: ['u-cli-agent'] },
    new Set(['title']),
  );
  assert.equal(cliAgentDraftSave.content.title, 'Agent draft post');

  const cliAgentPublish = await pipeline.runContentPolicy('content:beforePublish', {
    content: { id: 'post-1', slug: 'news', data: { title: 'Agent draft post' } },
    collection: 'posts',
    origin: { source: 'api' },
    actor: { id: 'u-cli-agent', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(cliAgentPublish.cancellation?.pluginId, 'test-handover-policy');
  assert.match(cliAgentPublish.cancellation?.reason ?? '', /u-cli-agent/);

  const cliAgentSchedule = await pipeline.runContentPolicy('content:beforeSchedule', {
    content: { id: 'post-1', slug: 'news', data: { title: 'Agent draft post' } },
    collection: 'posts',
    origin: { source: 'api' },
    actor: { id: 'u-cli-agent', role: Role.EDITOR, source: 'api' },
    scheduledAt: '2027-07-01T12:00:00Z',
  });
  assert.equal(cliAgentSchedule.cancellation?.pluginId, 'test-handover-policy');

  // 4. draftOnlyActors email match resolves via ctx.users.get case-insensitively and blocks REST/CLI publish even for ADMIN role.
  const emailAgentPublish = await pipeline.runContentPolicy('content:beforePublish', {
    content: { id: 'post-1', slug: 'news', data: { title: 'Agent draft post' } },
    collection: 'posts',
    origin: { source: 'api' },
    actor: { id: 'u-email-agent', role: Role.ADMIN, source: 'api' },
  });
  assert.equal(emailAgentPublish.cancellation?.pluginId, 'test-handover-policy');
  assert.match(emailAgentPublish.cancellation?.reason ?? '', /agent-bot@example\.test/i);

  // 5. Missing user directory lookup when email-based draftOnlyActors are configured fails closed.
  const unknownUserPublish = await pipeline.runContentPolicy('content:beforePublish', {
    content: { id: 'post-1', slug: 'news', data: { title: 'News' } },
    collection: 'posts',
    origin: { source: 'api' },
    actor: { id: 'u-unindexed', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(unknownUserPublish.cancellation?.pluginId, 'test-handover-policy');

  // 6. Regular human Editor not listed in draftOnlyActors can still publish unlocked posts via API.
  const humanEditorPublish = await pipeline.runContentPolicy('content:beforePublish', {
    content: { id: 'post-1', slug: 'news', data: { title: 'Agent draft post' } },
    collection: 'posts',
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(humanEditorPublish.cancellation, undefined);

  // 7. Missing live entry row (ctx.content.get returns null without liveData) fails closed on locked collections.
  const missingRowPublish = await pipeline.runContentPolicy('content:beforePublish', {
    content: { id: 'p-missing', slug: 'home', data: { title: 'Orphan', layout: 'grid' } },
    collection: 'pages',
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
  });
  assert.equal(missingRowPublish.cancellation?.pluginId, 'test-handover-policy');

  // 8. HandoverPolicyPage and HandoverLockPanel SSR render configured draftOnlyActors cleanly.
  const handoverAdmin = await loadTsxModule('../src/plugins/handover-policy/admin.tsx');
  const pageHtml = renderToStaticMarkup(React.createElement(handoverAdmin.HandoverPolicyPage, { policy: policyWithDraftActors }));
  assert.match(pageHtml, /Agent-Bot@Example\.test/);
  assert.match(pageHtml, /u-cli-agent/);
  const panelHtml = renderToStaticMarkup(React.createElement(handoverAdmin.HandoverLockPanel, {
    collection: 'pages',
    entry: { id: 'p-home', slug: 'home', data: liveHome.data },
    policy: policyWithDraftActors,
  }));
  assert.match(panelHtml, /Draft-only accounts: Agent-Bot@Example\.test, u-cli-agent/);
});

test('inspectDraftLocks and selective one-click revert restore locked slug, fields and blocks while keeping valid copy edits', () => {
  const savedData = {
    title: 'Saved Title',
    layout: 'editorial',
    ground: 'paper',
    sections: [
      { _key: 'hero-1', _type: 'hero', heading: 'Saved Hero', ground: 'ink', spacing: 'l' },
      { _key: 'copy-1', _type: 'rich_copy', heading: 'Story', body: 'Saved Story' },
      { _key: 'cta-footer', _type: 'cta', heading: 'Join', body: 'Saved CTA', ctaLabel: 'Start', href: '/join' },
    ],
  };

  // 1. Opening an entry where EmDash editorDraft exposes null for unset optional locked fields (spacing) and SEO host keys causes zero false positives.
  const untouched = inspectDraftLocks(samplePolicy, {
    collection: 'pages',
    id: 'p-home',
    savedSlug: 'home',
    savedData,
    draftFields: {
      ...savedData,
      spacing: null,
      slug: 'home',
      'seo.title': null,
      'seo.description': 'SEO text is editable',
    },
    actorRole: Role.EDITOR,
  });
  assert.equal(untouched.hasViolations, false);
  assert.equal(untouched.slugModified, false);
  assert.deepEqual(untouched.revertOperations, []);

  // 2. Editor modifies valid copy (title, hero heading, copy body, CTA label) AND locked fields (slug, layout, spacing, hero ground, CTA href, deleted block, added block).
  const mixedDraftFields = {
    title: 'Updated Valid Title',
    layout: 'bento',
    ground: 'stone',
    spacing: 'xl',
    slug: 'home-renamed',
    sections: [
      { _key: 'copy-1', _type: 'rich_copy', heading: 'Story', body: 'Updated Valid Story' },
      { _key: 'hero-1', _type: 'hero', heading: 'Updated Valid Hero', ground: 'paper', spacing: 'l' },
      { _key: 'extra-1', _type: 'rich_copy', heading: 'Disallowed new block', body: 'Drop me' },
    ],
  };

  const editorInspection = inspectDraftLocks(samplePolicy, {
    collection: 'pages',
    id: 'p-home',
    savedSlug: 'home',
    savedData,
    draftFields: mixedDraftFields,
    actorRole: Role.EDITOR,
  });
  assert.equal(editorInspection.hasViolations, true);
  assert.equal(editorInspection.slugModified, true);
  assert.equal(editorInspection.savedSlug, 'home');
  assert.equal(editorInspection.draftSlug, 'home-renamed');
  assert.equal(editorInspection.slugMinRole, 'ADMIN');

  // Admin editing the exact same fields sees zero violations.
  const adminInspection = inspectDraftLocks(samplePolicy, {
    collection: 'pages',
    id: 'p-home',
    savedSlug: 'home',
    savedData,
    draftFields: mixedDraftFields,
    actorRole: Role.ADMIN,
  });
  assert.equal(adminInspection.hasViolations, false);

  // 3. Apply revertOperations to a simulated editorDraft state: all locked edits revert while all valid copy & EDITOR-allowed edits remain intact!
  const patchedDraft = { ...mixedDraftFields };
  for (const op of editorInspection.revertOperations) {
    if (op.op === 'clear') patchedDraft[op.field] = null;
    else patchedDraft[op.field] = op.value;
  }

  assert.equal(patchedDraft.slug, 'home');
  assert.equal(patchedDraft.layout, 'editorial');
  assert.equal(patchedDraft.spacing, null);
  // Unlocked / EDITOR-allowed fields are preserved!
  assert.equal(patchedDraft.title, 'Updated Valid Title');
  assert.equal(patchedDraft.ground, 'stone');
  assert.equal(patchedDraft.sections.length, 3);
  assert.equal(patchedDraft.sections[0]._key, 'hero-1');
  assert.equal(patchedDraft.sections[0].heading, 'Updated Valid Hero');
  assert.equal(patchedDraft.sections[0].ground, 'ink');
  assert.equal(patchedDraft.sections[1]._key, 'copy-1');
  assert.equal(patchedDraft.sections[1].body, 'Updated Valid Story');
  assert.equal(patchedDraft.sections[2]._key, 'cta-footer');
  assert.equal(patchedDraft.sections[2].href, '/join');

  // Re-inspecting after applying revertOperations produces zero violations AND passes evaluateSavePolicy!
  const afterRevert = inspectDraftLocks(samplePolicy, {
    collection: 'pages',
    id: 'p-home',
    savedSlug: 'home',
    savedData,
    draftFields: patchedDraft,
    actorRole: Role.EDITOR,
  });
  assert.equal(afterRevert.hasViolations, false);

  const { slug: revertedSlug, ...revertedData } = patchedDraft;
  if (revertedData.spacing === null) delete revertedData.spacing;
  const saveCheck = evaluateSavePolicy(samplePolicy, {
    collection: 'pages',
    isNew: false,
    id: 'p-home',
    previousSlug: 'home',
    previousData: savedData,
    nextSlug: revertedSlug,
    nextData: revertedData,
    actor: { id: 'u-editor', role: Role.EDITOR },
  });
  assert.equal(saveCheck.allowed, true);
});

test('handover-policy exports lock-aware field widgets and live HandoverLockPanel revert UX', async () => {
  const pluginWithAdmin = createHandoverPolicyPlugin(samplePolicy, { adminEntry: '/admin.tsx' });
  const widgetNames = (pluginWithAdmin.admin?.fieldWidgets ?? []).map(w => w.name);
  assert.deepEqual(widgetNames, ['locked-text', 'locked-choice', 'read-only']);

  // Pure widget lock resolver infers minRole from policy by field id/slug and respects explicit options.minRole.
  assert.deepEqual(
    resolveFieldWidgetLock(samplePolicy, { id: 'field-layout', collection: 'pages', entrySlug: 'home', actorRole: Role.EDITOR }),
    { locked: true, minRole: 'ADMIN', fieldSlug: 'layout' },
  );
  assert.deepEqual(
    resolveFieldWidgetLock(samplePolicy, { id: 'field-layout', collection: 'pages', entrySlug: 'home', actorRole: Role.ADMIN }),
    { locked: false, minRole: 'ADMIN', fieldSlug: 'layout' },
  );
  assert.deepEqual(
    resolveFieldWidgetLock(samplePolicy, { id: 'field-ground', collection: 'pages', entrySlug: 'about', actorRole: Role.AUTHOR }),
    { locked: true, minRole: 'EDITOR', fieldSlug: 'ground' },
  );
  assert.deepEqual(
    resolveFieldWidgetLock(samplePolicy, { id: 'field-ground', collection: 'pages', entrySlug: 'about', actorRole: Role.EDITOR }),
    { locked: false, minRole: 'EDITOR', fieldSlug: 'ground' },
  );

  const handoverAdmin = await loadTsxModule('../src/plugins/handover-policy/admin.tsx');
  assert.equal(typeof handoverAdmin.fields['locked-text'], 'function');
  assert.equal(typeof handoverAdmin.fields['locked-choice'], 'function');
  assert.equal(typeof handoverAdmin.fields['read-only'], 'function');

  // 1. LockedTextField: read-only with lock badge for Editor, editable input for Admin.
  const lockedTextEditorHtml = renderToStaticMarkup(React.createElement(handoverAdmin.LockedTextField, {
    id: 'field-layout',
    label: 'Page layout',
    value: 'editorial',
    onChange: () => {},
    collection: 'pages',
    entrySlug: 'home',
    userRole: Role.EDITOR,
    policy: samplePolicy,
  }));
  assert.match(lockedTextEditorHtml, /Locked \(Admin\+\)/);
  assert.match(lockedTextEditorHtml, /Managed by Admin/);
  assert.match(lockedTextEditorHtml, /readonly=""|readOnly/i);

  const lockedTextAdminHtml = renderToStaticMarkup(React.createElement(handoverAdmin.LockedTextField, {
    id: 'field-layout',
    label: 'Page layout',
    value: 'editorial',
    onChange: () => {},
    collection: 'pages',
    entrySlug: 'home',
    userRole: Role.ADMIN,
    policy: samplePolicy,
  }));
  assert.doesNotMatch(lockedTextAdminHtml, /readonly/i);
  assert.match(lockedTextAdminHtml, /Admin\+ lock/);

  // 2. LockedChoiceField: disabled select + explanation for Editor, interactive select for Admin.
  const choiceOptions = [{ value: 'ink', label: 'Dark ink' }, { value: 'paper', label: 'Warm paper' }];
  const lockedChoiceEditorHtml = renderToStaticMarkup(React.createElement(handoverAdmin.LockedChoiceField, {
    id: 'field-spacing',
    label: 'Section spacing',
    value: 'ink',
    options: choiceOptions,
    onChange: () => {},
    collection: 'pages',
    userRole: Role.EDITOR,
    policy: samplePolicy,
  }));
  assert.match(lockedChoiceEditorHtml, /disabled=""/);
  assert.match(lockedChoiceEditorHtml, /Locked \(Admin\+\)/);
  assert.match(lockedChoiceEditorHtml, /Dark ink/);

  const lockedChoiceAdminHtml = renderToStaticMarkup(React.createElement(handoverAdmin.LockedChoiceField, {
    id: 'field-spacing',
    label: 'Section spacing',
    value: 'ink',
    options: choiceOptions,
    onChange: () => {},
    collection: 'pages',
    userRole: Role.ADMIN,
    policy: samplePolicy,
  }));
  assert.doesNotMatch(lockedChoiceAdminHtml, /disabled=""/);

  // 3. ReadOnlyField renders read-only summary below minRole.
  const readOnlyHtml = renderToStaticMarkup(React.createElement(handoverAdmin.ReadOnlyField, {
    id: 'field-template_key',
    label: 'Template key',
    value: 'home-v2',
    onChange: () => {},
    userRole: Role.EDITOR,
    policy: samplePolicy,
  }));
  assert.match(readOnlyHtml, /home-v2/);
  assert.match(readOnlyHtml, /Locked \(Admin\+\)/);

  // 4. HandoverLockPanel surfaces live slug + locked field warnings and Revert locked changes button for Editor, and patches editorDraft cleanly.
  let draftRev = 'rev:1';
  let draftState = {
    title: 'Editor valid heading',
    layout: 'grid',
    slug: 'wrong-slug',
    sections: [
      { _key: 'hero-1', _type: 'hero', heading: 'Valid hero copy', ground: 'paper', spacing: 'l' },
    ],
  };
  const savedEntry = {
    id: 'p-home',
    slug: 'home',
    data: {
      title: 'Old heading',
      layout: 'editorial',
      sections: [
        { _key: 'hero-1', _type: 'hero', heading: 'Old hero copy', ground: 'ink', spacing: 'l' },
      ],
    },
  };
  const mockEditorDraft = {
    get: () => ({ revision: draftRev, readOnly: false, fields: { ...draftState }, fieldDefinitions: [] }),
    patch: (operations, { expectedRevision }) => {
      if (expectedRevision !== draftRev) return { ok: false, code: 'EDITOR_DRAFT_STALE', message: 'Stale' };
      const next = { ...draftState };
      for (const op of operations) {
        next[op.field] = op.op === 'clear' ? null : op.value;
      }
      draftState = next;
      draftRev = 'rev:2';
      return { ok: true };
    },
  };

  const warningPanelHtml = renderToStaticMarkup(React.createElement(handoverAdmin.HandoverLockPanel, {
    collection: 'pages',
    entry: savedEntry,
    editorDraft: mockEditorDraft,
    userRole: Role.EDITOR,
    policy: samplePolicy,
  }));
  assert.match(warningPanelHtml, /role="alert"/);
  assert.match(warningPanelHtml, /Locked changes detected/);
  assert.match(warningPanelHtml, /URL slug is locked to &quot;home&quot;/);
  assert.match(warningPanelHtml, /Page layout/);
  assert.match(warningPanelHtml, /Hero banner/);
  assert.match(warningPanelHtml, /Revert locked changes/);

  // Execute the exported revert helper against mockEditorDraft and verify valid edits survive while locked edits revert.
  const revertOutcome = handoverAdmin.revertLockedDraftChanges({
    collection: 'pages',
    entry: savedEntry,
    editorDraft: mockEditorDraft,
    userRole: Role.EDITOR,
    policy: samplePolicy,
  });
  assert.equal(revertOutcome.ok, true);
  assert.equal(draftState.slug, 'home');
  assert.equal(draftState.layout, 'editorial');
  assert.equal(draftState.sections[0].ground, 'ink');
  assert.equal(draftState.title, 'Editor valid heading');
  assert.equal(draftState.sections[0].heading, 'Valid hero copy');

  const cleanPanelHtml = renderToStaticMarkup(React.createElement(handoverAdmin.HandoverLockPanel, {
    collection: 'pages',
    entry: savedEntry,
    editorDraft: mockEditorDraft,
    userRole: Role.EDITOR,
    policy: samplePolicy,
  }));
  assert.doesNotMatch(cleanPanelHtml, /Locked changes detected/);
});

test('scheduler publish catches post-schedule revision restores and draft-only taints while allowing approved Admin schedules', async () => {
  const policyWithDraftActors = {
    ...samplePolicy,
    publish: {
      ...samplePolicy.publish,
      draftOnlySources: ['mcp'],
      draftOnlyUserIds: ['u-cli-agent'],
    },
  };

  const entries = {
    'pages/p-home': {
      id: 'p-home',
      type: 'pages',
      slug: 'home',
      status: 'published',
      locale: 'en',
      scheduledAt: null,
      draftRevisionId: 'rev-live',
      data: {
        title: 'Home live',
        layout: 'editorial',
        ground: 'paper',
        spacing: 'l',
        sections: [
          { _key: 'hero-1', _type: 'hero', heading: 'Admin live hero', ground: 'ink', spacing: 'l' },
          { _key: 'cta-footer', _type: 'cta', heading: 'Join', body: 'Today', ctaLabel: 'Go', href: '/join' },
        ],
      },
    },
    'posts/post-1': {
      id: 'post-1',
      type: 'posts',
      slug: 'news',
      status: 'draft',
      scheduledAt: null,
      data: { title: 'Approved human draft' },
    },
  };
  const revisions = {};
  const kvStore = new Map();

  const plugin = createHandoverPolicyPlugin(policyWithDraftActors, { id: 'test-handover-policy' });
  const pipeline = createHookPipeline([plugin]);
  const ctx = {
    plugin: { id: plugin.id, version: plugin.version },
    storage: {},
    kv: {
      async get(key) { return kvStore.has(key) ? structuredClone(kvStore.get(key)) : null; },
      async set(key, value) { kvStore.set(key, structuredClone(value)); },
      async delete(key) { return kvStore.delete(key); },
    },
    settings: {},
    site: { name: 'Test Site', url: 'https://site.example', locale: 'en' },
    url: p => `https://site.example${p}`,
    log: { debug() {}, info() {}, warn() {}, error() {} },
    content: {
      async get(collection, id) { return entries[`${collection}/${id}`] ?? null; },
      async getRevision(collection, id, revId) { return revisions[`${collection}/${id}/${revId}`] ?? null; },
    },
    users: {
      async get(userId) {
        return ({
          'u-admin': { id: 'u-admin', email: 'admin@example.test', role: Role.ADMIN },
          'u-editor': { id: 'u-editor', email: 'editor@example.test', role: Role.EDITOR },
          'u-cli-agent': { id: 'u-cli-agent', email: 'cli@example.test', role: Role.EDITOR },
        })[userId] ?? null;
      },
    },
  };
  pipeline.contextFactory = { createContext: () => ctx };

  // 1. Exploit A: Editor schedules valid copy update FIRST, then restores older revision with locked layout/hero.ground BEFORE scheduler fires.
  const editorValidDraft = {
    ...entries['pages/p-home'],
    data: {
      ...entries['pages/p-home'].data,
      title: 'Home scheduled copy',
    },
  };
  const scheduleOk = await pipeline.runContentPolicy('content:beforeSchedule', {
    content: editorValidDraft,
    collection: 'pages',
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
    scheduledAt: '2027-08-01T10:00:00Z',
  });
  assert.equal(scheduleOk.cancellation, undefined);
  entries['pages/p-home'].scheduledAt = '2027-08-01T10:00:00Z';

  // Editor now calls revisions/:oldId/restore (which updates draftRevisionId without clearing scheduledAt or running beforeSave).
  const restoredStaleLocks = {
    ...entries['pages/p-home'],
    draftRevisionId: 'rev-restored-old',
    data: {
      ...entries['pages/p-home'].data,
      title: 'Old home',
      layout: 'hero-split',
      sections: [
        { _key: 'hero-1', _type: 'hero', heading: 'Old hero', ground: 'paper', spacing: 'l' },
        { _key: 'cta-footer', _type: 'cta', heading: 'Join', body: 'Today', ctaLabel: 'Go', href: '/join' },
      ],
    },
  };
  const schedulerAfterRestore = await pipeline.runContentPolicy('content:beforePublish', {
    content: restoredStaleLocks,
    collection: 'pages',
    origin: { source: 'scheduler' },
  });
  assert.equal(schedulerAfterRestore.cancellation?.pluginId, 'test-handover-policy');
  assert.match(schedulerAfterRestore.cancellation?.reason ?? '', /Page layout/);
  assert.match(schedulerAfterRestore.cancellation?.reason ?? '', /Hero banner/);

  // 2. Legitimate Admin schedule of a locked field + post-schedule Editor typo fix in unlocked title -> scheduler succeeds!
  revisions['pages/p-home/rev-admin-bento'] = {
    id: 'rev-admin-bento',
    collection: 'pages',
    entryId: 'p-home',
    data: { ...entries['pages/p-home'].data, layout: 'bento' },
    createdAt: '2026-01-01T00:00:00Z',
  };
  entries['pages/p-home'].draftRevisionId = 'rev-admin-bento';
  const adminScheduledContent = {
    ...entries['pages/p-home'],
    data: { ...entries['pages/p-home'].data, layout: 'bento' },
  };
  const adminScheduleOk = await pipeline.runContentPolicy('content:beforeSchedule', {
    content: adminScheduledContent,
    collection: 'pages',
    origin: { source: 'api' },
    actor: { id: 'u-admin', role: Role.ADMIN, source: 'api' },
    scheduledAt: '2027-08-02T10:00:00Z',
  });
  assert.equal(adminScheduleOk.cancellation, undefined);
  entries['pages/p-home'].scheduledAt = '2027-08-02T10:00:00Z';

  // Editor fixes unlocked title on that Admin-scheduled entry via beforeSave.
  await pipeline.runContentBeforeSave(
    { ...adminScheduledContent.data, title: 'Home bento typo fixed' },
    'pages',
    false,
    'p-home',
    { id: 'u-editor', role: Role.EDITOR },
    { editedBy: ['u-editor'] },
    new Set(['title', 'layout']),
  );

  // Exploit B: If Editor instead restores a different locked layout ('grid') before scheduler fires, scheduler blocks it!
  const hijackedAdminSchedule = await pipeline.runContentPolicy('content:beforePublish', {
    content: { ...adminScheduledContent, data: { ...adminScheduledContent.data, layout: 'grid' } },
    collection: 'pages',
    origin: { source: 'scheduler' },
  });
  assert.equal(hijackedAdminSchedule.cancellation?.pluginId, 'test-handover-policy');

  // When the scheduled draft carries Admin's approved 'bento' layout + Editor's unlocked title fix, scheduler allows it!
  const legitimateAdminSchedulerRun = await pipeline.runContentPolicy('content:beforePublish', {
    content: { ...adminScheduledContent, data: { ...adminScheduledContent.data, title: 'Home bento typo fixed' } },
    collection: 'pages',
    origin: { source: 'scheduler' },
  });
  assert.equal(legitimateAdminSchedulerRun.cancellation, undefined);

  // 3. Post-schedule save by a draftOnlyActors account taints the schedule so scheduler refuses auto-publishing unreviewed bot edits.
  const postScheduleOk = await pipeline.runContentPolicy('content:beforeSchedule', {
    content: entries['posts/post-1'],
    collection: 'posts',
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
    scheduledAt: '2027-08-03T10:00:00Z',
  });
  assert.equal(postScheduleOk.cancellation, undefined);
  entries['posts/post-1'].scheduledAt = '2027-08-03T10:00:00Z';

  await pipeline.runContentBeforeSave(
    { title: 'Unreviewed bot overwrite on scheduled post' },
    'posts',
    false,
    'post-1',
    { id: 'u-cli-agent', role: Role.EDITOR },
    { editedBy: ['u-cli-agent'] },
    new Set(['title']),
  );

  const taintedSchedulerPublish = await pipeline.runContentPolicy('content:beforePublish', {
    content: { ...entries['posts/post-1'], data: { title: 'Unreviewed bot overwrite on scheduled post' } },
    collection: 'posts',
    origin: { source: 'scheduler' },
  });
  assert.equal(taintedSchedulerPublish.cancellation?.pluginId, 'test-handover-policy');
  assert.match(taintedSchedulerPublish.cancellation?.reason ?? '', /u-cli-agent/);
});

test('entry-scoped lock widgets, lockOnCreate: false new entries, and multi-rule block revert keep unlocked edits editable', async () => {
  // 1. Entry-scoped lock (`slugs: ['home']` locks `layout`) must NOT lock `layout` on `about` or on `isNew: true` when lockOnCreate is false!
  assert.deepEqual(
    resolveFieldWidgetLock(samplePolicy, { id: 'field-layout', collection: 'pages', entrySlug: 'about', actorRole: Role.EDITOR }),
    { locked: false, minRole: 'ADMIN', fieldSlug: 'layout' },
  );
  assert.deepEqual(
    resolveFieldWidgetLock(samplePolicy, { id: 'field-spacing', collection: 'pages', isNew: true, actorRole: Role.EDITOR }),
    { locked: false, minRole: 'ADMIN', fieldSlug: 'spacing' },
  );
  const createLockedPolicy = {
    publish: { draftOnlySources: ['mcp'], checkEditedBy: true },
    entries: [{ collection: 'pages', lockOnCreate: true, lockedFields: [{ field: 'layout', minRole: 'ADMIN' }] }],
  };
  assert.deepEqual(
    resolveFieldWidgetLock(createLockedPolicy, { id: 'field-layout', collection: 'pages', isNew: true, actorRole: Role.EDITOR }),
    { locked: true, minRole: 'ADMIN', fieldSlug: 'layout' },
  );

  // 2. Real EmDash FieldRenderer passes no collection/entrySlug props to field widgets; active entry context from HandoverLockPanel scopes locks per entry.
  const handoverAdmin = await loadTsxModule('../src/plugins/handover-policy/admin.tsx');
  renderToStaticMarkup(React.createElement(handoverAdmin.HandoverLockPanel, {
    collection: 'pages',
    entry: { id: 'p-about', slug: 'about', data: { layout: 'editorial' } },
    userRole: Role.EDITOR,
    policy: samplePolicy,
  }));
  const aboutLayoutWidgetHtml = renderToStaticMarkup(React.createElement(handoverAdmin.LockedTextField, {
    id: 'field-layout',
    label: 'Page layout',
    value: 'editorial',
    onChange: () => {},
    userRole: Role.EDITOR,
    policy: samplePolicy,
  }));
  assert.match(aboutLayoutWidgetHtml, /data-locked="false"/);
  assert.doesNotMatch(aboutLayoutWidgetHtml, /readonly/i);

  renderToStaticMarkup(React.createElement(handoverAdmin.HandoverLockPanel, {
    collection: 'pages',
    entry: { id: 'p-home', slug: 'home', data: { layout: 'editorial' } },
    userRole: Role.EDITOR,
    policy: samplePolicy,
  }));
  const homeLayoutWidgetHtml = renderToStaticMarkup(React.createElement(handoverAdmin.LockedTextField, {
    id: 'field-layout',
    label: 'Page layout',
    value: 'editorial',
    onChange: () => {},
    userRole: Role.EDITOR,
    policy: samplePolicy,
  }));
  assert.match(homeLayoutWidgetHtml, /data-locked="true"/);
  assert.match(homeLayoutWidgetHtml, /Locked \(Admin\+\)/);

  // 3. Multi-rule block policies with different minRoles (EDITOR allowAddBlocks vs ADMIN allowReorderAll) preserve Editor-added blocks on revert!
  const multiRuleBlockPolicy = {
    publish: { draftOnlySources: ['mcp'], checkEditedBy: true },
    entries: [
      {
        collection: 'pages',
        blocks: [{ field: 'sections', minRole: 'EDITOR', allowAddBlocks: false, rules: [] }],
      },
      {
        collection: 'pages',
        slugs: ['home'],
        blocks: [{ field: 'sections', minRole: 'ADMIN', allowReorderAll: false, rules: [] }],
      },
    ],
  };
  const savedBlocks = [
    { _key: 'b1', _type: 'rich_copy', heading: 'First' },
    { _key: 'b2', _type: 'rich_copy', heading: 'Second' },
  ];
  const draftBlocks = [
    { _key: 'b2', _type: 'rich_copy', heading: 'Second edited' },
    { _key: 'b1', _type: 'rich_copy', heading: 'First edited' },
    { _key: 'b3', _type: 'cta', heading: 'Editor allowed new CTA' },
  ];
  const multiInspection = inspectDraftLocks(multiRuleBlockPolicy, {
    collection: 'pages',
    id: 'p-home',
    savedSlug: 'home',
    savedData: { sections: savedBlocks },
    draftFields: { sections: draftBlocks },
    actorRole: Role.EDITOR,
  });
  assert.equal(multiInspection.hasViolations, true);
  assert.deepEqual(multiInspection.violations.map(v => v.kind), ['block-reordered']);
  const revertedSections = multiInspection.revertOperations.find(op => op.field === 'sections')?.value;
  assert.deepEqual(
    revertedSections.map(b => [b._key, b.heading]),
    [
      ['b1', 'First edited'],
      ['b2', 'Second edited'],
      ['b3', 'Editor allowed new CTA'],
    ],
  );
});

test('scheduler enforces minPublishRole on post-schedule edits, beforeSave fails closed on user lookup error, and partial post-schedule edits merge onto approval snapshot', async () => {
  // 1. Direct policy unit test: post-schedule edit by AUTHOR fails minPublishRole: 'EDITOR' at scheduler publish time.
  const lowerPrivilegeSchedule = evaluatePublishPolicy(samplePolicy, {
    collection: 'pages',
    id: 'p-post',
    slug: 'post',
    origin: { source: 'scheduler' },
    liveData: { title: 'Live published headline' },
    nextData: { title: 'Post-schedule author rewrite' },
    scheduleApproval: {
      approvedData: { title: 'Editor approved headline' },
      approvedSlug: 'post',
      approvedActor: { id: 'u-editor', role: Role.EDITOR },
      postScheduleData: { title: 'Post-schedule author rewrite' },
      postScheduleRole: Role.AUTHOR,
    },
  });
  assert.equal(lowerPrivilegeSchedule.allowed, false);
  assert.match(lowerPrivilegeSchedule.reason ?? '', /minPublishRole|Editor/i);

  // 2. Runtime pipeline test: ctx.users.get() error during post-schedule beforeSave fails CLOSED (taints schedule),
  // and sequential partial post-schedule saves accumulate onto postScheduleData rather than losing earlier post-schedule fields.
  const entries = {
    'posts/p-sched': {
      id: 'p-sched',
      slug: 'sched',
      status: 'draft',
      scheduledAt: null,
      data: { title: 'Published base', summary: 'Base summary' },
    },
  };
  let throwUsers = false;
  const plugin = createHandoverPolicyPlugin(
    {
      allowInternalWrites: false,
      publish: {
        draftOnlySources: ['mcp'],
        draftOnlyActors: ['bot@example.test'],
        minPublishRole: 'EDITOR',
        checkEditedBy: true,
      },
      entries: [],
    },
    { id: 'test-handover-post-sched' },
  );
  const pipeline = createHookPipeline([plugin]);
  const ctx = {
    plugin: { id: plugin.id, version: plugin.version },
    storage: {},
    kv: {},
    settings: {},
    site: { name: 'Test Site', url: 'https://site.example', locale: 'en' },
    url: p => `https://site.example${p}`,
    log: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
    content: {
      async get(collection, id) { return entries[`${collection}/${id}`] ?? null; },
      async getRevision() { return null; },
    },
    users: {
      async get(userId) {
        if (throwUsers) throw new Error('Simulated users table outage');
        return ({
          'u-editor': { id: 'u-editor', email: 'ed@example.test', role: Role.EDITOR },
          'u-author': { id: 'u-author', email: 'au@example.test', role: Role.AUTHOR },
        })[userId] ?? null;
      },
    },
  };
  pipeline.contextFactory = { createContext: () => ctx };

  // Editor schedules draft with both title and summary updated from published base.
  const schedOk = await pipeline.runContentPolicy('content:beforeSchedule', {
    content: { ...entries['posts/p-sched'], data: { title: 'Scheduled title', summary: 'Scheduled summary' } },
    collection: 'posts',
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
    scheduledAt: '2027-09-01T10:00:00Z',
  });
  assert.equal(schedOk.cancellation, undefined);
  entries['posts/p-sched'].scheduledAt = '2027-09-01T10:00:00Z';

  // Editor makes a partial post-schedule edit updating only `title`: merged snapshot must keep `Scheduled summary` (not live `Base summary`).
  await pipeline.runContentBeforeSave(
    { title: 'Scheduled title v2' },
    'posts',
    false,
    'p-sched',
    { id: 'u-editor', role: Role.EDITOR },
    { editedBy: ['u-editor'] },
    new Set(['title']),
  );

  // Scheduler publishing the combined post-schedule draft (`Scheduled title v2` + `Scheduled summary`) must succeed!
  const partialMergedPublish = await pipeline.runContentPolicy('content:beforePublish', {
    content: { ...entries['posts/p-sched'], data: { title: 'Scheduled title v2', summary: 'Scheduled summary' } },
    collection: 'posts',
    origin: { source: 'scheduler' },
  });
  assert.equal(partialMergedPublish.cancellation, undefined);

  // Re-schedule and now simulate ctx.users.get() failure during a post-schedule save -> must fail CLOSED!
  const sched2 = await pipeline.runContentPolicy('content:beforeSchedule', {
    content: { ...entries['posts/p-sched'], data: { title: 'Scheduled title v3', summary: 'Scheduled summary' } },
    collection: 'posts',
    origin: { source: 'api' },
    actor: { id: 'u-editor', role: Role.EDITOR, source: 'api' },
    scheduledAt: '2027-09-02T10:00:00Z',
  });
  assert.equal(sched2.cancellation, undefined);
  throwUsers = true;
  await pipeline.runContentBeforeSave(
    { title: 'Edited while users table down' },
    'posts',
    false,
    'p-sched',
    { id: 'u-editor', role: Role.EDITOR },
    { editedBy: ['u-editor'] },
    new Set(['title']),
  );
  throwUsers = false;
  const outagePublish = await pipeline.runContentPolicy('content:beforePublish', {
    content: { ...entries['posts/p-sched'], data: { title: 'Edited while users table down', summary: 'Scheduled summary' } },
    collection: 'posts',
    origin: { source: 'scheduler' },
  });
  assert.equal(outagePublish.cancellation?.pluginId, 'test-handover-post-sched');
});

test('handover-policy admin avoids render-body listener notifications and keys fetched slugs by collection:entryId', async () => {
  const adminSrc = fs.readFileSync(new URL('../src/plugins/handover-policy/admin.tsx', import.meta.url), 'utf8');
  // Render body uses setActiveEditorEntrySilent (zero listener notifications); publishActiveEditorEntry runs only in useEffect.
  assert.match(adminSrc, /function setActiveEditorEntrySilent\(/);
  assert.match(adminSrc, /setActiveEditorEntrySilent\(\{\s*collection,\s*entryId:\s*entry\.id \?\? null,\s*entrySlug:\s*entry\.slug \?\? null,\s*\}\);/);
  assert.match(adminSrc, /const \[fetchedEntry, setFetchedEntry\] = React\.useState<\{ key: string; slug: string \| null \} \| null>/);
  assert.match(adminSrc, /const fetchedSlug = entryKey && fetchedEntry\?\.key === entryKey \? fetchedEntry\.slug : undefined;/);
});
