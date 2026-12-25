#!/usr/bin/env node
// Abstract paired desktop + phone layout grammar helper.
//
//   npm run design:layout -- --kind site --media photo --count 3
//   npm run design:layout -- --kind portfolio --tier impression --count 3
//   npm run design:layout -- --kind portfolio --sections wide,pair,detail,rows,finish --avoid salon,proofs --seed 42
//   npm run design:layout -- --kind dashboard --json
//
// Outputs compact CSS grid-template-areas blueprints (desktop and phone) using abstract slots:
//   T = title, C = context, N = menu, W = main work, S = counterpart, D = detail, A = action, L = list/rows.
// Zero HTML templates, zero bundled fonts, zero competing art-direction authority.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { randomInt } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { styles } from './lib/layout-grammars/catalogue.mjs';
import { siteFrames } from './lib/layout-grammars/frame-sites.mjs';
import { deskFrames } from './lib/layout-grammars/frame-desk.mjs';
import { patterns, composition } from './lib/layout-grammars/story-sequence.mjs';
import { ranked } from './lib/craft/style-random.mjs';

const VALID_KINDS = new Set(['site', 'product', 'place', 'portfolio', 'software', 'dashboard']);
const VALID_MEDIA = new Set(['photo', 'work', 'film', 'ui', 'model', 'data', 'type', 'none']);
const VALID_TIERS = new Set(['task', 'editorial', 'impression', 'custom']);
const DEFAULT_SECTIONS = ['wide', 'pair', 'detail', 'rows', 'finish'];

export const IMPRESSION_CADENCES = Object.freeze([
  Object.freeze(['stage', 'diptych', 'index', 'curtain']),
  Object.freeze(['wide', 'stage', 'spread', 'index', 'curtain']),
  Object.freeze(['stage', 'detail', 'diptych', 'index', 'curtain']),
  Object.freeze(['diptych', 'stage', 'index', 'curtain']),
  Object.freeze(['stage', 'spread', 'diptych', 'curtain']),
]);

const IMPRESSION_EXCLUDED_OPENINGS = new Set(['calendar', 'dispatch', 'sampler', 'foldout']);
const IMPRESSION_PRIORITY_OPENINGS = new Set([
  'stage-hud',
  'z-sandwich',
  'asymmetric-diptych',
  'dark-field',
  'editorial-bleed',
  'kinetic-index',
  'horizon',
  'macro',
  'spectrum',
  'showcase',
  'cinema',
  'light',
  'sightline',
]);

const MOTION_TIER_RE = /^\s*-\s*\*\*Motion Tier:?\*\*:?\s*`?(task|editorial|impression|custom)\b/im;

export function detectMotionTier(agentsPath = path.join(process.cwd(), 'AGENTS.md')) {
  if (!agentsPath || !existsSync(agentsPath)) return null;
  try {
    const content = readFileSync(agentsPath, 'utf8');
    const match = MOTION_TIER_RE.exec(content);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

function fnvHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function usage() {
  return [
    'Usage: npm run design:layout -- [--kind site|product|place|portfolio|software|dashboard]',
    '  [--media photo|work|film|ui|model|data|type|none] [--tier task|editorial|impression|custom]',
    '  [--sections wide,pair,detail,rows,finish] [--count 1-6] [--avoid id,id,...] [--seed N] [--list-parts] [--json]',
    'Slot legend: T title, C context, N menu, W main work, S counterpart, D detail, A action, L list/rows, . empty.',
  ].join('\n');
}

function toGridAreas(matrix) {
  return matrix
    .split('/')
    .map((row) => `"${row.split('').join(' ')}"`)
    .join(' ');
}

export function selectLayouts({
  kind = 'site',
  media = null,
  tier = undefined,
  sections = null,
  count = 3,
  avoid = [],
  seed = 0,
  cwd = process.cwd(),
} = {}) {
  if (!VALID_KINDS.has(kind)) throw new Error(`Invalid --kind "${kind}". Use: ${[...VALID_KINDS].join(', ')}.`);
  if (media !== null && !VALID_MEDIA.has(media)) throw new Error(`Invalid --media "${media}". Use: ${[...VALID_MEDIA].join(', ')}.`);
  if (kind === 'dashboard' && media !== null) {
    throw new Error('Dashboards do not filter by --media. Omit --media when using --kind dashboard.');
  }
  const resolvedTier =
    tier === undefined
      ? detectMotionTier(path.join(cwd, 'AGENTS.md'))
      : tier === null
        ? null
        : String(tier).trim().toLowerCase();
  if (resolvedTier !== null && !VALID_TIERS.has(resolvedTier)) {
    throw new Error(`Invalid --tier "${tier}". Use: ${[...VALID_TIERS].join(', ')}.`);
  }

  const clampedCount = Math.max(1, Math.min(6, Number(count) || 3));
  const avoidSet = new Set(avoid.map((id) => String(id).trim()).filter(Boolean));
  const frames = kind === 'dashboard' ? deskFrames : siteFrames;
  const isImpressionSite = resolvedTier === 'impression' && kind !== 'dashboard';

  const candidates = styles.filter((row) => {
    if (!row.kinds?.includes(kind)) return false;
    if (media && !row.media?.includes(media)) return false;
    if (avoidSet.has(row.id)) return false;
    if (isImpressionSite && (row.family === 'character' || IMPRESSION_EXCLUDED_OPENINGS.has(row.id))) {
      return false;
    }
    return Object.hasOwn(frames, row.id);
  });

  const seedKey = `${kind}|${media ?? 'any'}|${seed}`;
  const ordered = isImpressionSite
    ? [
        ...ranked(
          candidates.filter((row) => IMPRESSION_PRIORITY_OPENINGS.has(row.id)),
          seedKey,
          (row) => row.id,
        ),
        ...ranked(
          candidates.filter((row) => !IMPRESSION_PRIORITY_OPENINGS.has(row.id)),
          seedKey,
          (row) => row.id,
        ),
      ]
    : ranked(candidates, seedKey, (row) => row.id);

  const openings = ordered.slice(0, clampedCount).map((row) => {
    const frame = frames[row.id];
    return {
      id: row.id,
      family: row.family,
      hint: row.hint,
      opening: row.opening,
      turn: row.turn,
      phoneNote: row.phone,
      order: frame.order ?? null,
      cue: frame.cue ?? null,
      desktop: {
        columns: frame.wide?.[0] ?? null,
        areas: frame.wide?.[1] ? toGridAreas(frame.wide[1]) : null,
        rows: frame.wide?.[2] ?? null,
      },
      phone: {
        columns: frame.narrow?.[0] ?? null,
        areas: frame.narrow?.[1] ? toGridAreas(frame.narrow[1]) : null,
        rows: frame.narrow?.[2] ?? null,
      },
    };
  });

  const defaultCadence = isImpressionSite
    ? IMPRESSION_CADENCES[(fnvHash(`${kind}|${media ?? 'any'}`) + (Number(seed) >>> 0)) % IMPRESSION_CADENCES.length]
    : DEFAULT_SECTIONS;

  const partList = kind === 'dashboard'
    ? []
    : (sections?.length ? sections : defaultCadence).filter(Boolean);
  const validParts = new Set(Object.values(patterns).map(([part]) => part));
  for (const part of partList) {
    if (!validParts.has(part)) throw new Error(`Invalid section part "${part}". Valid: ${[...validParts].join(', ')}.`);
  }

  const sequence = partList.length
    ? composition(partList.map((part) => ({ part })), `${kind}|${media ?? 'any'}|${resolvedTier ?? 'default'}`, seed).map((step) => {
        const [, note, wide, narrow] = patterns[step.pattern];
        return {
          part: step.part,
          pattern: step.pattern,
          mirror: step.mirror,
          note,
          desktopAreas: toGridAreas(wide),
          phoneAreas: toGridAreas(narrow),
        };
      })
    : [];

  return { kind, media, tier: resolvedTier, seed, openings, sequence };
}

function formatText(result) {
  const tierSuffix = result.tier ? `, tier: ${result.tier}` : '';
  const lines = [
    `Layout grammars (kind: ${result.kind}, media: ${result.media ?? 'any'}${tierSuffix}, seed: ${result.seed})`,
    'Slots: T title · C context · N menu · W main work · S counterpart · D detail · A action · L list/rows · . empty',
    '',
    `## Opening candidates (${result.openings.length})`,
  ];
  if (!result.openings.length) {
    lines.push('No openings matched the filters. Relax --media or --avoid.');
  }
  for (const op of result.openings) {
    lines.push(
      '',
      `### ${op.id} (${op.family}) — ${op.hint}`,
      `  Desktop: grid-template-columns: ${op.desktop.columns}; grid-template-areas: ${op.desktop.areas}; grid-template-rows: ${op.desktop.rows};`,
      `  Phone:   grid-template-columns: ${op.phone.columns}; grid-template-areas: ${op.phone.areas}; grid-template-rows: ${op.phone.rows};`,
      `  Opening: ${op.opening}`,
      `  Turn:    ${op.turn}`,
      `  Phone:   ${op.phoneNote}`,
    );
  }
  if (result.sequence.length) {
    lines.push('', `## Middle & closing sequence (${result.sequence.length} sections)`);
    for (const [i, step] of result.sequence.entries()) {
      lines.push(
        `  ${i + 1}. [${step.part}] ${step.pattern}${step.mirror ? ' (mirror)' : ''} — ${step.note}`,
        `     Desktop: ${step.desktopAreas}`,
        `     Phone:   ${step.phoneAreas}`,
      );
    }
  }
  return lines.join('\n');
}

function main() {
  const { values } = parseArgs({
    options: {
      kind: { type: 'string', default: 'site' },
      media: { type: 'string' },
      tier: { type: 'string' },
      sections: { type: 'string' },
      count: { type: 'string', default: '3' },
      avoid: { type: 'string' },
      seed: { type: 'string' },
      'list-parts': { type: 'boolean' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(usage());
    return;
  }
  if (values['list-parts']) {
    const grouped = {};
    for (const [id, [part, note]] of Object.entries(patterns)) (grouped[part] ??= []).push(`${id} (${note})`);
    for (const [part, list] of Object.entries(grouped)) console.log(`${part}: ${list.join('; ')}`);
    return;
  }
  const seed = values.seed === undefined ? randomInt(2 ** 31) : Number(values.seed);
  if (!Number.isInteger(seed) || seed < 0) throw new Error('--seed must be a non-negative integer.');
  const result = selectLayouts({
    kind: values.kind,
    media: values.media ?? null,
    tier: values.tier ?? undefined,
    sections: values.sections ? values.sections.split(',').map((s) => s.trim()).filter(Boolean) : null,
    count: Number(values.count),
    avoid: values.avoid ? values.avoid.split(',') : [],
    seed,
  });
  console.log(values.json ? JSON.stringify(result, null, 2) : formatText(result));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(`design:layout: ${error.message}`);
    process.exitCode = 1;
  }
}
