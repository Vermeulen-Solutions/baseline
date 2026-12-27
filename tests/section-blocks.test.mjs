import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import { getViteConfig } from 'astro/config';
import { createServer } from 'vite';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';

import {
  SECTION_SPACING_VALUES,
  SECTION_WIDTH_VALUES,
  SECTION_BLOCK_ARCHETYPES,
  isSafeSectionSlug,
  normalizeSectionGround,
  normalizeSectionSpacing,
  normalizeSectionVariant,
  normalizeSectionWidth,
  normalizeSectionGap,
  normalizeSectionId,
  resolveSectionBlockProps,
  parseFeatureLines,
  verifyTestimonialItem,
  buildPresentationFields,
  buildEditorialBandBlock,
  buildCollectionListBlock,
  buildTestimonialsProofBlock,
  buildFaqDisclosureBlock,
  buildPricingComparisonBlock,
  buildCtaBandBlock,
  buildSectionBlocksField,
  buildSectionChoiceConfig,
  buildSectionBlockLocks,
  sectionMapLocksFromPolicy,
  buildSectionMapConfig,
} from '../src/lib/section-blocks.ts';
import { validateSeed } from 'emdash/seed';
import { summarizeSectionMap } from '../src/plugins/editor-ui/section-map.ts';
import { evaluateSavePolicy } from '../src/plugins/handover-policy/policy.ts';
import {
  auditDesignTokens,
  auditSeedGroundParity,
  groundScopes,
  paletteScopes,
  paletteContrastPairs,
} from '../scripts/design-system.mjs';
import { inspectGuardrailTree, inspectSourceTree } from '../scripts/css-contracts.mjs';

const cliPath = fileURLToPath(new URL('../scripts/design-system.mjs', import.meta.url));
const starterCss = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');

function queryAll(node, predicate) {
  const matches = [];
  const walk = (curr) => {
    if (!curr) return;
    if (predicate(curr)) matches.push(curr);
    if (curr.childNodes) {
      for (const child of curr.childNodes) walk(child);
    }
  };
  walk(node);
  return matches;
}

function queryOne(node, predicate) {
  return queryAll(node, predicate)[0] || null;
}

function getAttr(node, name) {
  return node?.attrs?.find(a => a.name === name)?.value;
}

function hasAttr(node, name) {
  return Boolean(node?.attrs?.some(a => a.name === name));
}

function hasClass(node, className) {
  return (getAttr(node, 'class') || '').split(/\s+/).filter(Boolean).includes(className);
}

function runTokensCli(cwd, args) {
  const result = spawnSync(process.execPath, [cliPath, ...args], { cwd, encoding: 'utf8' });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
    json: args.includes('--json') && result.stdout ? JSON.parse(result.stdout) : undefined,
  };
}

let server;
let container;
let sectionBlockMod;

test.before(async () => {
  const viteConfig = await getViteConfig({}, { configFile: false })({ command: 'serve', mode: 'development' });
  server = await createServer({
    ...viteConfig,
    server: { middlewareMode: true },
    appType: 'custom',
  });
  container = await AstroContainer.create();
  sectionBlockMod = await server.ssrLoadModule('./src/components/SectionBlock.astro');
});

test.after(async () => {
  if (server) {
    const readyPromise = server[Symbol.for('astro.devServerAppReady')];
    if (readyPromise) {
      try { await readyPromise; } catch {}
    }
    await server.close();
  }
});

test('presentation prop normalizers accept bounded tokens and reject raw CSS or unsafe strings', () => {
  assert.deepEqual([...SECTION_SPACING_VALUES], ['default', 'medium', 'content', 'tight', 'pause', 'none']);
  assert.deepEqual([...SECTION_WIDTH_VALUES], ['reading', 'content', 'wide']);
  assert.equal(SECTION_BLOCK_ARCHETYPES.length, 6);

  // Slug checks
  assert.equal(isSafeSectionSlug('warm-paper'), true);
  assert.equal(isSafeSectionSlug('slate_2'), true);
  assert.equal(isSafeSectionSlug('#ffffff'), false);
  assert.equal(isSafeSectionSlug('oklch(90% 0.02 80)'), false);
  assert.equal(isSafeSectionSlug('warm; background: red'), false);
  assert.equal(isSafeSectionSlug(''), false);
  assert.equal(isSafeSectionSlug(null), false);

  // Ground normalization
  assert.deepEqual(normalizeSectionGround('default'), {});
  assert.deepEqual(normalizeSectionGround('none'), {});
  assert.deepEqual(normalizeSectionGround('surface'), {});
  assert.deepEqual(normalizeSectionGround('dark'), { dataSurface: 'dark' });
  assert.deepEqual(normalizeSectionGround('LIGHT'), { dataSurface: 'light' });
  assert.deepEqual(normalizeSectionGround('warm-paper'), { dataGround: 'warm-paper' });
  assert.deepEqual(normalizeSectionGround('#112233'), {});
  assert.deepEqual(normalizeSectionGround('rgb(10, 20, 30)'), {});
  assert.deepEqual(normalizeSectionGround('warm-paper', ['default', 'slate']), {});
  assert.deepEqual(normalizeSectionGround('warm-paper', []), {});
  assert.deepEqual(normalizeSectionGround('slate', ['default', 'slate']), { dataGround: 'slate' });

  // Spacing normalization
  assert.deepEqual(normalizeSectionSpacing('default'), { sectionSpacing: 'section' });
  assert.deepEqual(normalizeSectionSpacing('section'), { sectionSpacing: 'section' });
  assert.deepEqual(normalizeSectionSpacing('medium'), { sectionSpacing: 'medium' });
  assert.deepEqual(normalizeSectionSpacing('content'), { sectionSpacing: 'content' });
  assert.deepEqual(normalizeSectionSpacing('none'), { sectionSpacing: 'none' });
  assert.deepEqual(normalizeSectionSpacing('pause'), { sectionSpacing: 'section', dataPause: '' });
  assert.deepEqual(normalizeSectionSpacing('tight'), { sectionSpacing: 'section', dataJoin: 'tight' });
  assert.deepEqual(normalizeSectionSpacing('120px'), { sectionSpacing: 'section' });

  // Variant, width, gap, id normalization
  assert.equal(normalizeSectionVariant('split'), 'split');
  assert.equal(normalizeSectionVariant('default'), undefined);
  assert.equal(normalizeSectionVariant('none'), undefined);
  assert.equal(normalizeSectionVariant('split;color:red'), undefined);
  assert.equal(normalizeSectionVariant('centered', ['split']), undefined);
  assert.equal(normalizeSectionVariant('split', []), undefined);
  assert.equal(normalizeSectionWidth('reading'), 'reading');
  assert.equal(normalizeSectionWidth('wide'), 'wide');
  assert.equal(normalizeSectionWidth('full-bleed'), 'content');
  assert.equal(normalizeSectionGap('m'), 'm');
  assert.equal(normalizeSectionGap('content'), 'content');
  assert.equal(normalizeSectionGap('none'), 'none');
  assert.equal(normalizeSectionGap('s-l'), 's-l');
  assert.equal(normalizeSectionGap('999px'), undefined);
  assert.equal(normalizeSectionGap('calc(100vh)'), undefined);
  assert.equal(normalizeSectionId('faq-section'), 'faq-section');
  assert.equal(normalizeSectionId('123-invalid'), undefined);
  assert.equal(normalizeSectionId('bad id'), undefined);

  assert.deepEqual(
    resolveSectionBlockProps({ ground: 'kraft', spacing: 'pause', variant: 'split', width: 'wide', id: 'intro', labelledBy: 'intro-h' }),
    {
      sectionSpacing: 'section',
      dataGround: 'kraft',
      dataSurface: undefined,
      dataPause: '',
      dataJoin: undefined,
      dataBlockVariant: 'split',
      width: 'wide',
      id: 'intro',
      labelledBy: 'intro-h',
    },
  );
});

test('parseFeatureLines and verifyTestimonialItem enforce quotes.ts and Stars.astro rules', () => {
  assert.deepEqual(parseFeatureLines('- Unlimited seats\n* Daily backups\n  Priority support\n\n'), [
    'Unlimited seats',
    'Daily backups',
    'Priority support',
  ]);
  assert.deepEqual(parseFeatureLines([' A ', '', 'B']), ['A', 'B']);
  assert.deepEqual(parseFeatureLines(null), []);

  const valid = verifyTestimonialItem({
    quote: 'The team delivered ahead of schedule without cutting corners.',
    highlight: 'ahead of schedule',
    author: 'Nadia Weber',
    role: 'Operations Director',
    source_url: 'https://reviews.example.org/entry/42',
    rating: 4.8,
  });
  assert.deepEqual(valid.problems, []);
  assert.equal(valid.highlight, 'ahead of schedule');
  assert.equal(valid.sourceUrl, 'https://reviews.example.org/entry/42');
  assert.equal(valid.verifiedRating, 4.8);

  // Unverifiable star rating (no source_url) and altered highlight must fail verification
  const unverified = verifyTestimonialItem({
    quote: 'Clear documentation and reliable support.',
    highlight: 'world-class support',
    author: 'Marc Rossi',
    rating: 5,
  });
  assert.equal(unverified.highlight, undefined);
  assert.equal(unverified.verifiedRating, undefined);
  assert.ok(unverified.problems.some(msg => msg.includes('not in the quote word for word')));
  assert.ok(unverified.problems.some(msg => msg.includes('source_url')));

  // Unsafe source URL, hostless URL, and out-of-range / near-zero ratings rejected
  const unsafe = verifyTestimonialItem({
    quote: 'Solid work.',
    author: 'Claire Dupont',
    source_url: 'javascript:alert(1)',
    rating: 7,
  });
  assert.equal(unsafe.sourceUrl, undefined);
  assert.equal(unsafe.verifiedRating, undefined);
  assert.ok(unsafe.problems.some(msg => msg.includes('http(s) URL')));
  assert.ok(unsafe.problems.some(msg => msg.includes('0.1 and 5')));

  const hostless = verifyTestimonialItem({
    quote: 'Solid work.',
    author: 'Claire Dupont',
    source_url: 'https://',
    rating: 5,
  });
  assert.equal(hostless.sourceUrl, undefined);
  assert.equal(hostless.verifiedRating, undefined);
  assert.ok(hostless.problems.some(msg => msg.includes('http(s) URL')));

  const tinyRating = verifyTestimonialItem({
    quote: 'Solid work.',
    author: 'Claire Dupont',
    source_url: 'https://reviews.example.org/entry/43',
    rating: 0.01,
  });
  assert.equal(tinyRating.verifiedRating, undefined);
  assert.ok(tinyRating.problems.some(msg => msg.includes('0.1 and 5')));
});

test('all six semantic EmDash block schema builders emit EmDash 1.8 seed-valid definitions', () => {
  const grounds = ['default', 'warm', 'slate'];
  const editorial = buildEditorialBandBlock({ grounds, variants: ['split', 'centered'] });
  const collectionList = buildCollectionListBlock({ grounds, collections: ['posts', 'events'], taxonomies: ['category'] });
  const testimonials = buildTestimonialsProofBlock({ grounds, maxItems: 6 });
  const faq = buildFaqDisclosureBlock({ grounds, maxItems: 15 });
  const pricing = buildPricingComparisonBlock({ grounds, maxTiers: 4 });
  const cta = buildCtaBandBlock({ grounds });

  const all = [editorial, collectionList, testimonials, faq, pricing, cta];
  assert.deepEqual(all.map(b => b.slug), [...SECTION_BLOCK_ARCHETYPES]);

  const validBlockFieldTypes = new Set([
    'string', 'text', 'url', 'number', 'integer', 'boolean', 'datetime',
    'select', 'multiSelect', 'portableText', 'image', 'file', 'repeater',
  ]);

  for (const def of all) {
    assert.equal(def.currentVersion, 1);
    assert.equal(def.versions.length, 1);
    assert.equal(def.versions[0].version, 1);
    const fields = def.versions[0].fields;
    assert.ok(fields.length > 0);
    for (const field of fields) {
      assert.ok(validBlockFieldTypes.has(field.type), `${def.slug}.${field.slug} uses supported block field type ${field.type}`);
    }
    const groundField = fields.find(f => f.slug === 'ground');
    assert.deepEqual(groundField?.validation?.options, grounds);
    const spacingField = fields.find(f => f.slug === 'spacing');
    assert.deepEqual(spacingField?.validation?.options, [...SECTION_SPACING_VALUES]);
  }

  // Specific contract fields
  assert.ok(editorial.versions[0].fields.some(f => f.slug === 'body' && f.type === 'portableText'));
  assert.ok(editorial.versions[0].fields.some(f => f.slug === 'variant' && f.validation?.options?.includes('split')));
  assert.deepEqual(collectionList.versions[0].fields.find(f => f.slug === 'collection')?.validation?.options, ['posts', 'events']);
  assert.deepEqual(collectionList.versions[0].fields.find(f => f.slug === 'taxonomy')?.validation?.options, ['category']);
  assert.ok(testimonials.versions[0].fields.find(f => f.slug === 'items')?.validation?.subFields?.some(sf => sf.slug === 'source_url' && sf.type === 'url'));
  assert.ok(faq.versions[0].fields.some(f => f.slug === 'exclusive_group'));
  assert.ok(faq.versions[0].fields.some(f => f.slug === 'emit_json_ld' && f.type === 'boolean'));
  assert.ok(pricing.versions[0].fields.find(f => f.slug === 'tiers')?.validation?.subFields?.some(sf => sf.slug === 'highlighted' && sf.type === 'boolean'));
  assert.ok(cta.versions[0].fields.some(f => f.slug === 'primary_url' && f.type === 'url' && f.required === true));

  // Omitting presentation fields when explicitly empty
  assert.deepEqual(buildPresentationFields({ grounds: [], spacings: [] }), []);

  // Blocks collection field helper and real EmDash 1.8 seed validation
  const field = buildSectionBlocksField(all, { slug: 'sections', minItems: 1, maxItems: 12 });
  assert.equal(field.type, 'blocks');
  assert.deepEqual(field.validation.allowedTypes, [...SECTION_BLOCK_ARCHETYPES]);
  assert.equal(field.validation.minItems, 1);
  assert.equal(field.validation.maxItems, 12);

  const seedCheck = validateSeed({
    version: '1',
    blockTypes: all,
    collections: [{ slug: 'pages', label: 'Pages', fields: [field] }],
  });
  assert.equal(seedCheck.valid, true, seedCheck.errors.join('; '));

  // Invalid slugs, unsafe presentation options, empty select option lists, and invalid bounds fail fast
  assert.throws(() => buildEditorialBandBlock({ slug: 'Bad-Slug' }), /Invalid EmDash block type slug/);
  assert.throws(() => buildEditorialBandBlock({ label: '   ' }), /Invalid EmDash block type label/);
  assert.throws(() => buildEditorialBandBlock({ mediaPositions: [] }), /at least one media_position/);
  assert.throws(() => buildCtaBandBlock({ grounds: ['#ff0000'] }), /Invalid ground option/);
  assert.throws(() => buildCollectionListBlock({ collections: [] }), /at least one collection/);
  assert.throws(() => buildCollectionListBlock({ sortOrders: [] }), /at least one sort_order/);
  assert.throws(() => buildCollectionListBlock({ displayStyles: [] }), /at least one display_style/);
  assert.throws(() => buildCollectionListBlock({ maxLimit: Number.NaN }), /Invalid maxLimit/);
  assert.throws(() => buildTestimonialsProofBlock({ maxItems: Number.POSITIVE_INFINITY }), /Invalid maxItems/);
  assert.throws(() => buildSectionBlocksField([]), /at least one allowed block type/);
  assert.throws(() => buildSectionBlocksField(['cta_band'], { minItems: 5, maxItems: 2 }), /cannot exceed maxItems/);
});

test('editor-ui ChoiceConfig, SECTION_MAP, and handover-policy block locks interoperate end-to-end', () => {
  const blocks = [
    buildEditorialBandBlock({ grounds: ['default', 'warm', 'slate'], variants: ['split'] }),
    buildCtaBandBlock({ grounds: ['default', 'warm', 'slate'] }),
  ];

  const choicesEn = buildSectionChoiceConfig({
    locale: 'en',
    grounds: { warm: 'Warm paper band', slate: 'Slate ink band' },
    variants: { split: 'Split media and text' },
  });
  assert.equal(choicesEn.labels.default, 'Default');
  assert.equal(choicesEn.labels.warm, 'Warm paper band');
  assert.equal(choicesEn.labels.pause, 'Breathing pause before section');

  const choicesFr = buildSectionChoiceConfig({
    locale: 'fr-CH',
    grounds: { warm: 'Bande papier chaud' },
  });
  assert.equal(choicesFr.labels.default, 'Par défaut');
  assert.equal(choicesFr.labels.warm, 'Bande papier chaud');
  assert.equal(choicesFr.labels.tight, 'Relié à la section précédente');

  const blocksLockPolicy = buildSectionBlockLocks({
    field: 'sections',
    minRole: 'ADMIN',
    lockPresentationOn: blocks,
    rules: [{ type: 'cta_band', lockDelete: true, lockReorder: true }],
  });

  const lockBadges = sectionMapLocksFromPolicy(blocksLockPolicy);
  assert.equal(lockBadges.editorial_band, 'Layout locked (Admin)');
  assert.equal(lockBadges.cta_band, 'Layout locked; Structure locked (Admin)');

  const containerReorderPolicy = buildSectionBlockLocks({
    field: 'sections',
    minRole: 'ADMIN',
    allowReorderAll: false,
    lockPresentationOn: [blocks[0]],
  });
  const containerSectionMap = buildSectionMapConfig({ blocks, policy: containerReorderPolicy });
  assert.equal(containerSectionMap.locks?.editorial_band, 'Order locked; Layout locked (Admin)');
  assert.equal(containerSectionMap.locks?.cta_band, 'Order locked (Admin)');

  const sectionMapConfig = buildSectionMapConfig({
    blocks,
    policy: blocksLockPolicy,
    previewPath: entry => (entry.slug === 'home' ? '/' : `/${entry.slug}`),
  });

  // Feed straight into real editor-ui summarizeSectionMap()
  const summary = summarizeSectionMap(
    {
      slug: 'home',
      data: {
        sections: [
          { _key: 'b1', _type: 'editorial_band', heading: 'Our approach', ground: 'warm', spacing: 'pause' },
          { _key: 'b2', _type: 'cta_band', heading: 'Book a visit', ground: 'default', spacing: 'default' },
        ],
      },
    },
    sectionMapConfig,
    choicesEn,
  );
  assert.equal(summary.previewUrl, '/');
  assert.equal(summary.items.length, 2);
  assert.equal(summary.items[0].label, 'Editorial band');
  assert.equal(summary.items[0].ground?.label, 'Warm paper band');
  assert.equal(summary.items[0].spacing?.label, 'Breathing pause before section');
  assert.equal(summary.items[0].lock, 'Layout locked (Admin)');
  assert.equal(summary.items[1].ground?.label, 'Default');
  assert.equal(summary.items[1].spacing?.label, 'Default');
  assert.equal(summary.items[1].lock, 'Layout locked; Structure locked (Admin)');

  // Feed straight into real handover-policy evaluateSavePolicy()
  const handoverConfig = {
    allowInternalWrites: false,
    publish: { draftOnlySources: ['mcp'], checkEditedBy: true },
    entries: [{ collection: 'pages', slugs: ['home'], blocks: [blocksLockPolicy] }],
  };

  const previousData = {
    sections: [
      { _key: 'b1', _type: 'editorial_band', heading: 'Our approach', ground: 'warm', spacing: 'pause' },
      { _key: 'b2', _type: 'cta_band', heading: 'Book a visit', ground: 'slate', spacing: 'default' },
    ],
  };

  // Editor editing copy on locked-presentation block -> ALLOWED
  const copyEdit = evaluateSavePolicy(handoverConfig, {
    collection: 'pages',
    slug: 'home',
    isNew: false,
    actor: { id: 'u1', role: 'EDITOR' },
    previousData,
    nextData: {
      sections: [
        { _key: 'b1', _type: 'editorial_band', heading: 'Updated approach', ground: 'warm', spacing: 'pause' },
        { _key: 'b2', _type: 'cta_band', heading: 'Book a visit', ground: 'slate', spacing: 'default' },
      ],
    },
  });
  assert.equal(copyEdit.allowed, true);

  // Editor changing ground token -> REFUSED
  const groundEdit = evaluateSavePolicy(handoverConfig, {
    collection: 'pages',
    slug: 'home',
    isNew: false,
    actor: { id: 'u1', role: 'EDITOR' },
    previousData,
    nextData: {
      sections: [
        { _key: 'b1', _type: 'editorial_band', heading: 'Our approach', ground: 'slate', spacing: 'pause' },
        { _key: 'b2', _type: 'cta_band', heading: 'Book a visit', ground: 'slate', spacing: 'default' },
      ],
    },
  });
  assert.equal(groundEdit.allowed, false);
  assert.ok(groundEdit.violations.some(v => v.kind === 'block-field-locked' && v.field === 'sections.ground'));

  // Editor deleting locked cta_band -> REFUSED
  const deleteCta = evaluateSavePolicy(handoverConfig, {
    collection: 'pages',
    slug: 'home',
    isNew: false,
    actor: { id: 'u1', role: 'EDITOR' },
    previousData,
    nextData: {
      sections: [previousData.sections[0]],
    },
  });
  assert.equal(deleteCta.allowed, false);
  assert.ok(deleteCta.violations.some(v => v.kind === 'block-deleted'));
});

test('SectionBlock.astro SSR maps bounded props onto Baseline contracts and strips unsafe spreads', async () => {
  // Grounded + pause + variant + wide container + edit proxy forwarding
  const html = await container.renderToString(sectionBlockMod.default, {
    props: {
      ground: 'warm-paper',
      spacing: 'pause',
      variant: 'split',
      width: 'wide',
      id: 'story-band',
      labelledBy: 'story-heading',
      class: 'custom-hook',
      'data-emdash-field': 'sections.0',
    },
    slots: {
      default: '<h2 id="story-heading">Story</h2><p>Body text</p>',
    },
  });

  const doc = parse(html);
  const section = queryOne(doc, n => n.tagName === 'section');
  assert.ok(section);
  assert.equal(getAttr(section, 'id'), 'story-band');
  assert.equal(getAttr(section, 'aria-labelledby'), 'story-heading');
  assert.equal(getAttr(section, 'data-ground'), 'warm-paper');
  assert.equal(hasAttr(section, 'data-surface'), false);
  assert.equal(hasAttr(section, 'data-pause'), true);
  assert.equal(hasAttr(section, 'data-join'), false);
  assert.equal(getAttr(section, 'data-block-variant'), 'split');
  assert.equal(getAttr(section, 'data-emdash-field'), 'sections.0');
  assert.ok(hasClass(section, 'section'));
  assert.ok(hasClass(section, 'section-block'));
  assert.ok(hasClass(section, 'custom-hook'));

  const inner = queryOne(section, n => n.tagName === 'div');
  assert.ok(inner);
  assert.ok(hasClass(inner, 'container-shell--wide'));

  // Built-in dark surface + tight join + reading measure + fallback aria-label
  const darkHtml = await container.renderToString(sectionBlockMod.default, {
    props: {
      ground: 'dark',
      spacing: 'tight',
      width: 'reading',
      label: 'Closing announcement',
    },
    slots: { default: '<p>Announcement</p>' },
  });
  const darkSection = queryOne(parse(darkHtml), n => n.tagName === 'section');
  assert.equal(getAttr(darkSection, 'data-surface'), 'dark');
  assert.equal(hasAttr(darkSection, 'data-ground'), false);
  assert.equal(getAttr(darkSection, 'data-join'), 'tight');
  assert.equal(getAttr(darkSection, 'aria-label'), 'Closing announcement');
  assert.ok(hasClass(queryOne(darkSection, n => n.tagName === 'div'), 'container-shell--reading'));

  // Full-bleed container={false} and breakout={true}
  const noContainerHtml = await container.renderToString(sectionBlockMod.default, {
    props: { container: false, spacing: 'none', labelledBy: 'hero-h' },
    slots: { default: '<h2 id="hero-h">Stage</h2>' },
  });
  const noContainerSection = queryOne(parse(noContainerHtml), n => n.tagName === 'section');
  assert.equal(getAttr(noContainerSection, 'data-spacing'), 'none');
  assert.equal(queryOne(noContainerSection, n => hasClass(n, 'container-shell')), null);

  const breakoutHtml = await container.renderToString(sectionBlockMod.default, {
    props: { breakout: true, labelledBy: 'essay-h' },
    slots: { default: '<h2 id="essay-h">Essay</h2>' },
  });
  assert.ok(queryOne(parse(breakoutHtml), n => hasClass(n, 'content-grid')));

  // Sanitization: raw inline style, raw gap lengths, unsafe ground/variant, empty allowlists,
  // and smuggled data-* / aria-labelledby attributes are rejected
  const hostileHtml = await container.renderToString(sectionBlockMod.default, {
    props: {
      ground: '#ff00aa',
      variant: 'foo; background: red',
      gap: '999px',
      style: 'background: red; padding: 999px',
      'aria-labelledby': 'smuggled-heading',
      'data-ground': 'smuggled',
      'data-surface': 'dark',
      'data-spacing': 'none',
      'data-pause': '',
      'data-join': 'tight',
      'data-block-variant': 'smuggled',
      'data-palette': 'smuggled',
      'data-layout': 'custom',
      labelledBy: 'bad heading id',
    },
    slots: { default: '<p>Safe content</p>' },
  });
  const hostileSection = queryOne(parse(hostileHtml), n => n.tagName === 'section');
  const hostileInner = queryOne(hostileSection, n => n.tagName === 'div');
  assert.equal(hasAttr(hostileSection, 'style'), false, 'raw inline style must be stripped');
  assert.equal(hasAttr(hostileInner, 'style'), false, 'raw non-token gap must not emit inline style');
  assert.equal(hasAttr(hostileSection, 'data-ground'), false, 'unsafe and smuggled data-ground must be omitted');
  assert.equal(hasAttr(hostileSection, 'data-surface'), false, 'smuggled data-surface must be omitted');
  assert.equal(hasAttr(hostileSection, 'data-spacing'), false, 'smuggled data-spacing must be omitted');
  assert.equal(hasAttr(hostileSection, 'data-pause'), false, 'smuggled data-pause must be omitted');
  assert.equal(hasAttr(hostileSection, 'data-join'), false, 'smuggled data-join must be omitted');
  assert.equal(hasAttr(hostileSection, 'data-block-variant'), false, 'unsafe and smuggled variant must be omitted');
  assert.equal(hasAttr(hostileSection, 'data-palette'), false, 'smuggled data-palette must be omitted');
  assert.equal(getAttr(hostileSection, 'data-layout'), 'stack', 'smuggled data-layout must not override Section default');
  assert.equal(hasAttr(hostileSection, 'aria-labelledby'), false, 'invalid and smuggled aria-labelledby must be omitted');

  // Empty allowlists fail closed and valid token gaps pass through cleanly
  const emptyAllowlistHtml = await container.renderToString(sectionBlockMod.default, {
    props: {
      ground: 'warm',
      allowedGrounds: [],
      variant: 'split',
      allowedVariants: [],
      gap: 'm',
    },
    slots: { default: '<p>Restricted</p>' },
  });
  const emptyAllowlistSection = queryOne(parse(emptyAllowlistHtml), n => n.tagName === 'section');
  const emptyAllowlistInner = queryOne(emptyAllowlistSection, n => n.tagName === 'div');
  assert.equal(hasAttr(emptyAllowlistSection, 'data-ground'), false, 'empty allowedGrounds must fail closed');
  assert.equal(hasAttr(emptyAllowlistSection, 'data-block-variant'), false, 'empty allowedVariants must fail closed');
  assert.match(getAttr(emptyAllowlistInner, 'style') || '', /--content-gap:var\(--spacing-m\)/);
});

test('seed-to-CSS [data-ground] parity passes when declared and fails with exact fix hint when undeclared', () => {
  // Starter repo itself has zero false positives
  const starterParity = auditSeedGroundParity(starterCss, { rootDir: process.cwd() });
  assert.equal(starterParity.valid, true);
  assert.equal(starterParity.missingGrounds.length, 0);

  const cssWithGrounds = `${starterCss}
@layer base {
  [data-ground="warm"] {
    --ground-bg: oklch(95% 0.02 80);
    --ground-text: oklch(22% 0.02 60);
    --ground-scheme: light;
  }
  [data-ground="slate"] {
    --ground-bg: oklch(22% 0.02 250);
    --ground-text: oklch(96% 0.005 250);
    --ground-action: oklch(78% 0.12 245);
    --ground-on-action: oklch(18% 0.02 250);
    --ground-scheme: dark;
  }
}
`;

  const passingSeed = {
    version: '1',
    blockTypes: [
      buildEditorialBandBlock({ grounds: ['default', 'none', 'surface', 'light', 'dark', 'warm', 'slate'] }),
    ],
    collections: [
      {
        slug: 'pages',
        label: 'Pages',
        fields: [
          { slug: 'section_ground', label: 'Hero ground', type: 'select', validation: { options: ['default', 'warm'] } },
          buildSectionBlocksField(['editorial_band']),
        ],
      },
    ],
  };

  const failingSeed = {
    version: '1',
    blockTypes: [
      buildEditorialBandBlock({ grounds: ['default', 'warm', 'terracotta'] }),
    ],
    collections: [
      {
        slug: 'pages',
        label: 'Pages',
        fields: [
          { slug: 'section_ground', label: 'Hero ground', type: 'select', validation: { options: ['default', 'forest'] } },
        ],
      },
    ],
  };

  const dir = mkdtempSync(join(tmpdir(), 'section-kit-ground-parity-'));
  try {
    mkdirSync(join(dir, 'src/styles'), { recursive: true });
    mkdirSync(join(dir, 'seed'), { recursive: true });
    writeFileSync(join(dir, 'src/styles/global.css'), cssWithGrounds);

    // Passing CLI run
    writeFileSync(join(dir, 'seed/seed.json'), JSON.stringify(passingSeed, null, 2));
    const passRes = runTokensCli(dir, ['--json']);
    assert.equal(passRes.status, 0, passRes.stderr || passRes.stdout);
    assert.equal(passRes.json.valid, true);
    assert.equal(passRes.json.seedGroundParity.valid, true);
    assert.equal(passRes.json.seedGroundParity.applicability, 'applicable');
    assert.deepEqual(passRes.json.seedGroundParity.missingGrounds, []);

    // Failing CLI run with exact fix hints
    writeFileSync(join(dir, 'seed/seed.json'), JSON.stringify(failingSeed, null, 2));
    const failRes = runTokensCli(dir, ['--json']);
    assert.equal(failRes.status, 1);
    assert.equal(failRes.json.valid, false);
    assert.equal(failRes.json.seedGroundParity.valid, false);
    assert.deepEqual(failRes.json.seedGroundParity.missingGrounds.map(m => m.name).sort(), ['forest', 'terracotta']);
    assert.ok(failRes.json.seedGroundParity.issues.some(msg => msg.includes('[data-ground="terracotta"]')));
    assert.ok(failRes.json.seedGroundParity.issues.some(msg => msg.includes('[data-ground="forest"]')));

    // Console output also reports the missing [data-ground] block clearly
    const failConsole = runTokensCli(dir, []);
    assert.equal(failConsole.status, 1);
    assert.match(failConsole.stderr, /\[data-ground="terracotta"\]/);
    assert.match(failConsole.stderr, /\[data-ground="forest"\]/);

    // Static profile site skips seed ground parity cleanly
    writeFileSync(join(dir, 'baseline.config.json'), JSON.stringify({ foundation: 'static' }));
    const staticRes = auditSeedGroundParity(cssWithGrounds, { rootDir: dir });
    assert.equal(staticRes.valid, true);
    assert.equal(staticRes.applicability, 'not-applicable');

    // Malformed seed JSON reports a clean error instead of throwing
    rmSync(join(dir, 'baseline.config.json'));
    writeFileSync(join(dir, 'seed/seed.json'), '{ not valid json');
    const badJson = auditSeedGroundParity(cssWithGrounds, { rootDir: dir });
    assert.equal(badJson.valid, false);
    assert.match(badJson.issues[0], /Could not parse/);

    // :where(), comma-separated, and unquoted [data-ground] rules are recognized; incomplete
    // [data-ground] rules missing --ground-bg/--ground-text fail parity cleanly
    const edgeGroundCss = `${starterCss}
@layer base {
  :where([data-ground="linen"]), [data-ground=sand] {
    --ground-bg: oklch(95% 0.02 80);
    --ground-text: oklch(22% 0.02 60);
    --ground-scheme: light;
  }
  [data-ground="incomplete"] {
    border-block-start: 1px solid var(--color-border);
  }
}
`;
    assert.deepEqual(Object.keys(groundScopes(edgeGroundCss)).sort(), ['incomplete', 'linen', 'sand']);
    const edgeParityPass = auditSeedGroundParity(edgeGroundCss, {
      seed: { version: '1', blockTypes: [buildEditorialBandBlock({ grounds: ['default', 'linen', 'sand'] })] },
    });
    assert.equal(edgeParityPass.valid, true);

    const edgeParityIncomplete = auditSeedGroundParity(edgeGroundCss, {
      seed: { version: '1', blockTypes: [buildEditorialBandBlock({ grounds: ['default', 'incomplete'] })] },
    });
    assert.equal(edgeParityIncomplete.valid, false);
    assert.equal(edgeParityIncomplete.incompleteGrounds.length, 1);
    assert.match(edgeParityIncomplete.issues[0], /missing --ground-bg and --ground-text/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('curated brand palette presets (html[data-palette]) are detected and WCAG-audited in design:tokens', () => {
  // Neutral starter stays free of invented palettes
  const starterAudit = auditDesignTokens(starterCss);
  assert.deepEqual(starterAudit.palettes, []);

  const passingPaletteCss = `${starterCss}
@layer base {
  html[data-palette="harvest"] {
    --color-page: oklch(97% 0.015 80);
    --color-surface: oklch(99% 0.008 80);
    --color-text: oklch(22% 0.03 55);
    --color-muted: oklch(44% 0.03 55);
    --color-action: oklch(40% 0.13 42);
    --color-on-action: oklch(99% 0.005 80);
    --color-focus: oklch(46% 0.15 42);
  }
  html[data-palette="harvest"][data-surface="dark"] {
    --color-surface: oklch(18% 0.025 55);
    --color-text: oklch(96% 0.008 80);
    --color-muted: oklch(76% 0.015 70);
    --color-link: oklch(80% 0.12 65);
    --color-focus: oklch(82% 0.14 65);
  }
  [data-palette="coastal"] {
    --color-action: oklch(38% 0.13 220);
    --color-on-action: oklch(99% 0.004 220);
    --color-focus: oklch(46% 0.15 220);
  }
}
`;

  const failingPaletteCss = `${starterCss}
@layer base {
  html[data-palette="washed"] {
    --color-page: oklch(96% 0.01 80);
    --color-surface: oklch(98% 0.008 80);
    --color-text: oklch(78% 0.02 80);
    --color-muted: oklch(82% 0.02 80);
    --color-action: oklch(86% 0.08 80);
    --color-on-action: oklch(96% 0.005 80);
    --color-focus: oklch(88% 0.06 80);
  }
}
`;

  const scopes = paletteScopes(passingPaletteCss);
  assert.deepEqual(Object.keys(scopes).sort(), ['coastal', 'harvest']);
  assert.ok(paletteContrastPairs(passingPaletteCss, {}).length >= 18);

  const dir = mkdtempSync(join(tmpdir(), 'section-kit-palettes-'));
  try {
    mkdirSync(join(dir, 'src/styles'), { recursive: true });

    writeFileSync(join(dir, 'src/styles/global.css'), passingPaletteCss);
    const passRes = runTokensCli(dir, ['--json']);
    assert.equal(passRes.status, 0, passRes.stderr || passRes.stdout);
    assert.equal(passRes.json.valid, true);
    assert.equal(passRes.json.palettes.length, 2);
    assert.equal(passRes.json.palettes.every(p => p.valid), true);
    const harvest = passRes.json.palettes.find(p => p.name === 'harvest');
    assert.ok(harvest.contrast.some(c => c.id === 'palette harvest:text-on-page' && c.status === 'pass'));
    assert.ok(harvest.contrast.some(c => c.id === 'palette harvest dark:text-on-surface' && c.status === 'pass'));

    writeFileSync(join(dir, 'src/styles/global.css'), failingPaletteCss);
    const failRes = runTokensCli(dir, ['--json']);
    assert.equal(failRes.status, 1);
    assert.equal(failRes.json.valid, false);
    assert.equal(failRes.json.palettes.length, 1);
    assert.equal(failRes.json.palettes[0].name, 'washed');
    assert.equal(failRes.json.palettes[0].valid, false);
    assert.ok(failRes.json.errors.some(e => e.includes('palette washed:text-on-page')));
    assert.ok(failRes.json.errors.some(e => e.includes('palette washed:on-action-on-action')));
    assert.ok(failRes.json.errors.some(e => e.includes('data-palette="washed"')));

    // Nested CSS (&[data-surface="dark"]), reversed attribute order, unquoted selectors,
    // :where(...) wrappers, and dark-surface action overrides are all detected and WCAG-checked
    const advancedPaletteCss = `${starterCss}
@layer base {
  html[data-palette="autumn"] {
    --color-page: oklch(97% 0.015 80);
    &[data-surface="dark"] {
      --color-surface: oklch(88% 0.01 80);
      --color-text: oklch(85% 0.01 80);
      --color-action: oklch(87% 0.02 80);
      --color-on-action: oklch(86% 0.02 80);
    }
  }
  html[data-surface=dark][data-palette='reversed'] {
    --color-surface: oklch(88% 0.01 80);
    --color-text: oklch(84% 0.01 80);
  }
  :where(html[data-palette="wrapped"]) [data-surface="dark"] {
    --color-surface: oklch(18% 0.02 250);
    --color-text: oklch(96% 0.005 250);
  }
  [data-palette=unquoted] {
    --color-text: oklch(86% 0.01 80);
  }
}
`;
    const advancedAudit = auditDesignTokens(advancedPaletteCss);
    assert.deepEqual(advancedAudit.palettes.map(p => p.name).sort(), ['autumn', 'reversed', 'unquoted', 'wrapped']);
    assert.equal(advancedAudit.valid, false);
    assert.ok(advancedAudit.errors.some(e => e.includes('palette autumn dark:text-on-surface')));
    assert.ok(advancedAudit.errors.some(e => e.includes('palette autumn dark:on-action-on-action')));
    assert.ok(advancedAudit.errors.some(e => e.includes('palette reversed dark:text-on-surface')));
    assert.ok(advancedAudit.errors.some(e => e.includes('palette unquoted:text-on-page')));
    assert.equal(advancedAudit.palettes.find(p => p.name === 'wrapped')?.valid, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('SectionBlock.astro passes strict CSS contracts and token guardrails with zero findings', () => {
  const sourceReport = inspectSourceTree(process.cwd(), ['src/components/SectionBlock.astro']);
  assert.deepEqual(sourceReport.issues, []);

  const guardrailReport = inspectGuardrailTree(process.cwd(), ['src/components/SectionBlock.astro']);
  assert.deepEqual(guardrailReport.findings, []);
});
