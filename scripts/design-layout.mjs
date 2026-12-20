#!/usr/bin/env node
// Abstract paired desktop + phone layout grammar helper.
//
//   npm run design:layout -- --kind site --media photo --count 3
//   npm run design:layout -- --kind portfolio --sections wide,pair,detail,rows,finish --avoid salon,proofs --seed 42
//   npm run design:layout -- --kind dashboard --json
//
// Outputs compact CSS grid-template-areas blueprints (desktop and phone) using abstract slots:
//   T = title, C = context, N = menu, W = main work, S = counterpart, D = detail, A = action, L = list/rows.
// Zero HTML templates, zero bundled fonts, zero competing art-direction authority.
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
const DEFAULT_SECTIONS = ['wide', 'pair', 'detail', 'rows', 'finish'];

function usage() {
  return [
    'Usage: npm run design:layout -- [--kind site|product|place|portfolio|software|dashboard]',
    '  [--media photo|work|film|ui|model|data|type|none] [--sections wide,pair,detail,rows,finish]',
    '  [--count 1-6] [--avoid id,id,...] [--seed N] [--list-parts] [--json]',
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
  sections = null,
  count = 3,
  avoid = [],
  seed = 0,
} = {}) {
  if (!VALID_KINDS.has(kind)) throw new Error(`Invalid --kind "${kind}". Use: ${[...VALID_KINDS].join(', ')}.`);
  if (media !== null && !VALID_MEDIA.has(media)) throw new Error(`Invalid --media "${media}". Use: ${[...VALID_MEDIA].join(', ')}.`);
  if (kind === 'dashboard' && media !== null) {
    throw new Error('Dashboards do not filter by --media. Omit --media when using --kind dashboard.');
  }
  const clampedCount = Math.max(1, Math.min(6, Number(count) || 3));
  const avoidSet = new Set(avoid.map((id) => String(id).trim()).filter(Boolean));
  const frames = kind === 'dashboard' ? deskFrames : siteFrames;

  const candidates = styles.filter((row) => {
    if (!row.kinds?.includes(kind)) return false;
    if (media && !row.media?.includes(media)) return false;
    if (avoidSet.has(row.id)) return false;
    return Object.hasOwn(frames, row.id);
  });

  const ordered = ranked(candidates, `${kind}|${media ?? 'any'}|${seed}`, (row) => row.id);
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

  const partList = kind === 'dashboard'
    ? []
    : (sections?.length ? sections : DEFAULT_SECTIONS).filter(Boolean);
  const validParts = new Set(Object.values(patterns).map(([part]) => part));
  for (const part of partList) {
    if (!validParts.has(part)) throw new Error(`Invalid section part "${part}". Valid: ${[...validParts].join(', ')}.`);
  }

  const sequence = partList.length
    ? composition(partList.map((part) => ({ part })), `${kind}|${media ?? 'any'}`, seed).map((step) => {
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

  return { kind, media, seed, openings, sequence };
}

function formatText(result) {
  const lines = [
    `Layout grammars (kind: ${result.kind}, media: ${result.media ?? 'any'}, seed: ${result.seed})`,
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
