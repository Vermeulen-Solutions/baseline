import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

// Template markers ([...], <...>) and undecided values. A real decision may still mention
// the word "placeholder", for example a ban on placeholder imagery.
const UNDECIDED = /\[[^\]]*\]|<[^<>]+>|\b(?:TBD|TODO|to be decided)\b|^\s*placeholder\s*$/i;
const HTML_TAG_NAMES = new Set([
  'a', 'article', 'aside', 'audio', 'blockquote', 'body', 'button', 'canvas', 'caption', 'cite', 'code',
  'col', 'colgroup', 'data', 'datalist', 'dd', 'details', 'dialog', 'div', 'dl', 'dt', 'em', 'fieldset',
  'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'head', 'header', 'hr',
  'html', 'iframe', 'img', 'input', 'kbd', 'label', 'legend', 'li', 'link', 'main', 'mark', 'menu', 'meta',
  'meter', 'nav', 'noscript', 'object', 'ol', 'optgroup', 'option', 'output', 'p', 'picture', 'pre',
  'progress', 'q', 'rp', 'rt', 'ruby', 's', 'samp', 'script', 'search', 'section', 'select', 'slot',
  'small', 'source', 'span', 'strong', 'style', 'sub', 'summary', 'sup', 'svg', 'table', 'tbody', 'td',
  'template', 'textarea', 'tfoot', 'th', 'thead', 'time', 'title', 'tr', 'track', 'u', 'ul', 'var',
  'video', 'wbr', 'path', 'g', 'line', 'circle', 'rect', 'polyline', 'polygon', 'tspan',
]);

function sanitizeConcreteSyntax(raw) {
  return String(raw ?? '')
    // Backticked CSS attribute selectors (`[data-ground="slate"]`, `html[data-motion-ready="true"]`, `:not([hidden])`)
    // and PascalCase Astro/JSX component tags (`<ResponsiveImage>`, `<ClientRouter />`) or HTML/SVG tags (`<details>`).
    .replace(/`([^`]+)`/g, (_, inner) => {
      const cleaned = inner
        .replace(/\[([A-Za-z_-][\w-]*)(?:[~|^$*]?=[^\]]+)?\]/g, (m, attr) => (/^(?:tbd|todo|placeholder)$/i.test(attr) ? m : 'selector'))
        .replace(/<\/?([A-Za-z][A-Za-z0-9.]*)(?:\s[^<>]*)?\/?>/g, (m, tag) => (
          /^[A-Z]/.test(tag) || HTML_TAG_NAMES.has(tag.toLowerCase()) ? 'tag' : m
        ));
      return `\`${cleaned}\``;
    })
    // Astro dynamic route segments such as `/editions/[id]/` or `src/pages/posts/[...slug].astro`.
    .replace(/\/\[(?:\.\.\.)?[A-Za-z_][A-Za-z0-9_-]*\](?=\/|\.[A-Za-z0-9]+|`|$|\s|[),;:])/g, '/:param');
}

const isUndecided = value => UNDECIDED.test(sanitizeConcreteSyntax(value));
const stripInlineCode = value => String(value ?? '').replace(/`[^`]*`/g, ' ');
const isGuess = value => /\[guess\]/i.test(stripInlineCode(value));
const isNonGuessUndecided = value => isUndecided(String(value ?? '').replace(/\[guess\]/gi, ''));

/** Fails whenever an unconfirmed `[guess]` marker remains inside `## Art Direction Record`. */
export function validateConfirmedPreferences(markdown) {
  const errors = [];
  for (const line of recordSection(markdown)) {
    if (!isGuess(line)) continue;
    const boldLabel = line.match(/^\s*-\s+\*\*([^*]+?):\*\*/)?.[1]?.trim();
    const plainLabel = line.match(/^\s*-\s+([^:]+?):/)?.[1]?.trim();
    const label = boldLabel || plainLabel || line.trim().slice(0, 60);
    errors.push(`Unconfirmed "[guess]" in Art Direction Record (${label}): ask the owner to confirm or reject it, then remove "[guess]" to confirm or delete the line.`);
  }
  return errors;
}

export function validateRecord(markdown) {
  // A schema example inside a fenced block does not count as a decision.
  let fence = null;
  const prose = markdown.split(/\r?\n/).filter(line => {
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
      return false;
    }
    return !fence;
  }).join('\n');
  const sections = [...prose.matchAll(/^## Art Direction Record\s*\r?$/gm)];
  if (sections.length !== 1) return ['Expected exactly one real ## Art Direction Record section.'];
  const section = prose.slice(sections[0].index + sections[0][0].length).split(/^## /m)[0];
  const errors = [];
  // A second record body elsewhere in the file (for example one pasted into the middle of a
  // sentence, so its heading is not at the start of a line) leaves the section above valid while
  // the newer decision goes unchecked. Found on a real site: the gate kept passing on a stale record.
  // A redesign keeps the direction it replaces for the record: a body under a `## Superseded …` or
  // `## Previous …` heading is history, not a second decision.
  const live = prose.split(/^(?=## )/m).filter(part => !/^## (Superseded|Previous)\b/i.test(part)).join('');
  const bodies = [...live.matchAll(/^\s*- \*\*Aesthetic Lane:\*\*/gm)].length;
  if (bodies > 1) errors.push(`Found ${bodies} record bodies (lines starting "- **Aesthetic Lane:**"). Keep exactly one, under the ## Art Direction Record heading; move a direction a redesign replaces under a "## Superseded Art Direction Record (<date>)" heading, or remove it.`);
  if (/\S[^\n]*## Art Direction Record[ \t]*$/m.test(prose)) errors.push('A line ends with "## Art Direction Record" in the middle of other text: a record was pasted into a sentence. Restore that sentence and keep the record in its own section.');
  const field = name => {
    const matches = [...section.matchAll(new RegExp(`^\\s*- \\*\\*${name}:\\*\\*[ \t]*(.*)$`, 'gm'))];
    const value = matches[0]?.[1]?.trim() ?? '';
    if (matches.length !== 1 || !value || (isGuess(value) ? isNonGuessUndecided(value) : isUndecided(value))) {
      errors.push(`${name} must have one concrete, non-placeholder value.`);
    }
    return value;
  };
  const lane = field('Aesthetic Lane');
  if (!/^(Technical Systems|Product-Led Minimalism|Editorial Paper|Luminous Futurism|Atelier & Craft|Civic & Community|Club & Fixture)(?:\s*[—:;-].+)?$/.test(lane)
      && !/^Custom \/ existing brand\s*[—:;-]\s*\S.+$/.test(lane)) {
    errors.push('Aesthetic Lane must name a reference lane, or Custom / existing brand with a rationale.');
  }
  field('Narrative Metaphor');
  const type = field('Typography Pairing');
  if (!/Display:\s*\S.+?[,;]\s*Body:\s*\S/i.test(type)) errors.push('Typography Pairing must name Display and Body families.');
  // Token Physics has nested fields instead of a scalar value.
  const physics = [...section.matchAll(/^\s*- \*\*Token Physics:\*\*\s*$/gm)];
  if (physics.length !== 1) errors.push('Expected one Token Physics block.');
  const physicsBlock = physics.length === 1 ? section.slice(physics[0].index + physics[0][0].length).split(/^\s*- \*\*/m)[0] : '';
  for (const name of ['Canvas', 'Action/Accent', 'Borders', 'Spatial Density']) {
    const matches = [...physicsBlock.matchAll(new RegExp(`^ +[-] ${name}:[ \\t]*(.*)$`, 'gm'))];
    const value = matches[0]?.[1]?.trim() ?? '';
    if (matches.length !== 1 || !value || (isGuess(value) ? isNonGuessUndecided(value) : isUndecided(value))) errors.push(`Token Physics needs a concrete ${name}.`);
  }
  const anti = field('Site Anti-Patterns').split(';').map(value => value.trim()).filter(Boolean);
  if (anti.length < 2 || anti.length > 6) errors.push('Site Anti-Patterns needs two to six concrete items separated by semicolons.');
  errors.push(...validateConfirmedPreferences(markdown));
  return errors;
}

/**
 * A record that still holds a lane's defaults. `design:tokens --init-client` (and --write-record) write the
 * lane's generic values with a marker comment (design-system.mjs LANE_DEFAULTS_MARKER); the record is only
 * structurally valid until the site's own decisions replace them. Checked by every --require-* run.
 */
export function validateRecordDecided(markdown) {
  const marked = recordSection(markdown).some(line => /<!--\s*art-direction-record:\s*lane defaults\b/i.test(line));
  return marked ? ['The Art Direction Record still holds the lane\'s defaults written by design:tokens (the marker comment under its heading). Replace every line with this site\'s decisions (site-art-direction/references/world-building.md), then delete the comment.'] : [];
}

// The site's world and its decisions (site-art-direction/references/world-building.md). Decisions are
// required for a new direction; the World block itself is optional so stark utility, typographic,
// software, or bespoke WebGL/2.5D briefs are never forced to invent physical-world checklists.
export const WORLD_PARTS = Object.freeze(['Source object', 'Inventory', 'Objects', 'Surfaces', 'Type', 'Motion', 'Photographs', 'Feature']);
export const WORLD_BAR = Object.freeze({ inventory: 3, decisions: 3 });
export const TACTILE_LANES = Object.freeze(['Atelier & Craft', 'Civic & Community', 'Club & Fixture']);

/** Returns the matched tactile lane name when the Art Direction Record chooses a tactile world-building lane, else null. */
export function tactileLane(markdown) {
  const line = recordSection(markdown).find(entry => /^\s*- \*\*Aesthetic Lane:\*\*/.test(entry));
  if (!line) return null;
  const value = line.replace(/^\s*- \*\*Aesthetic Lane:\*\*/, '').trim();
  return TACTILE_LANES.find(lane => value.startsWith(lane) && (value.length === lane.length || /^[\s—:;-]/.test(value.slice(lane.length)))) ?? null;
}

/** True when the Art Direction Record declares a `- **World:**` block. */
export function hasWorldBlock(markdown) {
  return recordSection(markdown).some(entry => /^\s*- \*\*World:\*\*\s*$/.test(entry));
}

// Words the starter and the platform own. A record often mentions them in backticks beside its world
// motions (the page-transition style, the arrival attribute, the smooth-scroll library, the motion
// query), and none of them is a @keyframes name of the site's world: sprint records that named
// `lift` or `data-arrive` failed the world-motion floor for an animation that was never promised.
export const NOT_A_WORLD_MOTION = Object.freeze(['fade', 'lift', 'curtain', 'wipe', 'iris', 'blinds', 'slide', 'stack', 'lenis', 'view', 'scroll', 'data-arrive', 'data-reveal', 'data-scroll', 'prefers-reduced-motion', 'no-preference', 'reduce', 'transitionstyle', 'siteshell', 'clientrouter', 'animation-timeline', 'animation-name', 'view-transition', 'infinite', 'linear', 'both', 'forwards']);

// A motion is written as its name and what it belongs to: `door-opens`: the cellar door, or
// `door-opens` (the cellar door). When the line uses that form, only those names count, so a
// backticked word inside a description is not read as a promise. A line without it (an older record
// that lists names with commas) keeps every backticked identifier.
const motionNamesIn = value => {
  const found = [...String(value).matchAll(/`([A-Za-z_-][\w-]*)`(\s*[:(])?/g)].filter(match => !NOT_A_WORLD_MOTION.includes(match[1].toLowerCase()));
  const described = found.filter(match => match[2]);
  return [...new Set((described.length ? described : found).map(match => match[1]))];
};

// How much motion the site carries, decided from the client's own words and required at Stage 4 (--require-references).
// task: quiet CSS only. editorial: refined CSS entrances & transitions. impression: GSAP + ScrollTrigger choreography (opt-in Lenis / Interlude / CSS scene).
// custom: bespoke expressive motion (2.5D fixed-stage parallax, WebGL/Three.js, View Transitions, or CSS timelines).
export const MOTION_TIERS = Object.freeze(['task', 'editorial', 'impression', 'custom']);

const recordSection = markdown => {
  const lines = stripFences(markdown).split(/\r?\n/);
  const start = lines.findIndex(line => /^## Art Direction Record\s*$/.test(line));
  if (start < 0) return [];
  const end = lines.findIndex((line, index) => index > start && /^## /.test(line));
  return lines.slice(start + 1, end < 0 ? undefined : end);
};

/** The record's Motion Tier: 'task', 'editorial', 'impression' or 'custom'; null when the record has no such line; 'invalid' for another word. */
export function motionTier(markdown) {
  const line = recordSection(markdown).find(entry => /^\s*- \*\*Motion Tier:\*\*/.test(entry));
  if (!line) return null;
  const word = (line.replace(/^\s*- \*\*Motion Tier:\*\*/, '').trim().match(/^[A-Za-z]+/) ?? [''])[0].toLowerCase();
  return MOTION_TIERS.includes(word) ? word : 'invalid';
}

/**
 * Reads whether `## Art Direction Record` explicitly opts into Lenis smooth scrolling or Interlude
 * page transitions, respecting negations ("no Lenis", "without Interlude") and ignoring
 * `Site Anti-Patterns` bans and rejected `Easy:` clauses inside `Decisions`.
 */
export function impressionOptIns(markdown) {
  const lines = recordSection(markdown)
    .filter(line => !/^\s*- \*\*Site Anti-Patterns:\*\*/i.test(line))
    .map(line => line.replace(/\bEasy:\s*.*?(?=\bOurs:|$)/gi, ' '));
  const plain = lines.join('\n').replace(/`+/g, '');
  const checkOptIn = (tokenRegex) => {
    let positive = false;
    let negated = false;
    for (const match of plain.matchAll(tokenRegex)) {
      const before = plain.slice(Math.max(0, match.index - 48), match.index);
      const clause = before.split(/[.;,!?\n|—–()]/).at(-1) ?? '';
      if (/\b(?:no|not|never|without|omit(?:s|ted|ting)?|skip(?:s|ped|ping)?|exclude[ds]?|avoid(?:s|ed|ing)?|drop(?:s|ped)?|sans|pas\s+d[e'’]|aucun[e]?)\b/i.test(clause)) {
        negated = true;
      } else {
        positive = true;
      }
    }
    return positive && !negated;
  };
  return {
    lenis: checkOptIn(/\b(?:lenis|smoothscroll(?:\.astro)?)\b|--lenis\b/gi),
    interlude: checkOptIn(/\b(?:interlude|pagecurtain|page-curtain)(?:\.astro|-src)?\b|\[data-(?:interlude|page-curtain)\]|--(?:interlude-src|transitions)\b/gi),
  };
}

/** With required: a new direction records its tier and the client's words that decide it. A tier that is present is always checked. */
export function validateMotionTier(markdown, { required = false } = {}) {
  const line = recordSection(markdown).find(entry => /^\s*- \*\*Motion Tier:\*\*/.test(entry));
  const form = '- **Motion Tier:** task | editorial | impression | custom — "<the client\'s words or architectural rationale>"';
  if (!line) return required ? [`Motion Tier: add the line ${form} to the record (site-art-direction, "Record the motion tier").`] : [];
  const tier = motionTier(markdown);
  if (tier === 'invalid') return [`Motion Tier: the first word must be task, editorial, impression or custom (${form}).`];
  const reason = line.replace(/^\s*- \*\*Motion Tier:\*\*\s*[A-Za-z]+/, '').replace(/^[\s—–:-]+/, '').trim();
  if (reason.length < 12 || /^[<\[]/.test(reason)) return [`Motion Tier: after "${tier}", quote the client's words or rationale that decide it (${form}).`];
  return [];
}

// How the pages are laid out. `columns` uses .column-grid with 12-column start lines, `intrinsic` uses
// Grid/Container/lists for uniform or reading pages, and `freeform` fits fixed stages, posters, shaders,
// diagonal compositions, or raw utilitarian layouts.
export const LAYOUT_GRIDS = Object.freeze(['columns', 'intrinsic', 'freeform']);

/** The record's Layout Grid: 'columns', 'intrinsic' or 'freeform'; null when absent; 'invalid' for another word. */
export function layoutGrid(markdown) {
  const line = recordSection(markdown).find(entry => /^\s*- \*\*Layout Grid:\*\*/.test(entry));
  if (!line) return null;
  const word = (line.replace(/^\s*- \*\*Layout Grid:\*\*/, '').trim().match(/^[A-Za-z]+/) ?? [''])[0].toLowerCase();
  return LAYOUT_GRIDS.includes(word) ? word : 'invalid';
}

/** With required: records its layout grid. A Layout Grid line that is present is always checked. */
export function validateLayoutGrid(markdown, { required = false } = {}) {
  const line = recordSection(markdown).find(entry => /^\s*- \*\*Layout Grid:\*\*/.test(entry));
  const form = '- **Layout Grid:** columns — <where pieces start, by column number> | intrinsic — <why the pages are equal items or one reading column> | freeform — <how the stage, poster, or utility layout is structured>';
  if (!line) return required ? [`Layout Grid: add the line ${form} to the record (site-art-direction, "Record the layout grid").`] : [];
  const grid = layoutGrid(markdown);
  if (grid === 'invalid') return [`Layout Grid: the first word must be columns, intrinsic or freeform (${form}).`];
  const detail = line.replace(/^\s*- \*\*Layout Grid:\*\*\s*[A-Za-z]+/, '').replace(/^[\s—–:-]+/, '').trim();
  if (detail.length < 12 || /^[<\[]/.test(detail)) return [`Layout Grid: after "${grid}", say ${grid === 'columns' ? 'where the pieces start, by column' : grid === 'freeform' ? 'how the freeform layout is structured' : 'why the pages need no column grid'} (${form}).`];
  // A columns decision names lines, or every section ends up wherever the first page put it.
  if (grid === 'columns' && !/\d/.test(detail)) return [`Layout Grid: say where the pieces start by column number for this site's composition (${form}).`];
  return [];
}

// The header every page shares: capsule, hairline, bar, world, minimal (plain single-line links),
// overlay (bar-free transparent corner anchors over full-bleed stages), or none (frameless cover).
export const HEADER_KINDS = Object.freeze(['capsule', 'hairline', 'bar', 'world', 'minimal', 'overlay', 'none']);

/** The record's Header kind; null when the record has no such line; 'invalid' for another word. */
export function headerKind(markdown) {
  const line = recordSection(markdown).find(entry => /^\s*- \*\*Header:\*\*/.test(entry));
  if (!line) return null;
  const word = (line.replace(/^\s*- \*\*Header:\*\*/, '').trim().match(/^[A-Za-z]+/) ?? [''])[0].toLowerCase();
  return HEADER_KINDS.includes(word) ? word : 'invalid';
}

/** With required: records its header. A Header line that is present is always checked. */
export function validateHeader(markdown, { required = false } = {}) {
  const line = recordSection(markdown).find(entry => /^\s*- \*\*Header:\*\*/.test(entry));
  const form = '- **Header:** capsule | hairline | bar | world | minimal | overlay | none — <for world, the thing from the inventory the header is built like; otherwise why this treatment fits>';
  if (!line) return required ? [`Header: add the line ${form} to the record (site-art-direction, "Signature header & navigation archetype").`] : [];
  const kind = headerKind(markdown);
  if (kind === 'invalid') return [`Header: the first word must be capsule, hairline, bar, world, minimal, overlay or none (${form}).`];
  const detail = line.replace(/^\s*- \*\*Header:\*\*\s*[A-Za-z]+/, '').replace(/^[\s—–:-]+/, '').trim();
  if (detail.length < 12 || /^[<\[]/.test(detail)) return [`Header: after "${kind}", ${kind === 'world' ? 'name the thing from the inventory the header is built like' : 'say why this archetype fits'} (${form}).`];
  return [];
}

// Where the world comes from. Trial sites for unrelated trades shared one look because each took its
// devices from the same written list; a world taken from this client's photographs and from saved
// pictures of the trade's real things (design:world) differs from site to site. The record names
// those files, and the gate checks that they are there.
export const SOURCE_BAR = Object.freeze({ total: 4, client: 2, world: 2 });
export const WORLD_SOURCES_DIR = 'audit/world/';
export const SETTLED_DIR = 'audit/settled/';

const KNOWN_REPO_ROOTS = '(?:src|audit|public|profiles|docs|scripts|tests)';

function stripFences(markdown) {
  let fence = null;
  return String(markdown ?? '').split(/\r?\n/).filter(line => {
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
      return false;
    }
    return !fence;
  }).join('\n');
}

function normalizeRepoPath(raw) {
  return String(raw ?? '').trim().replaceAll('\\', '/').replace(/^\.\//, '').replace(/[.,;:]+$/, '');
}

function extractRepoPaths(line, { bareSettledOnly = false } = {}) {
  const paths = [];
  const seen = new Set();
  const add = raw => {
    const clean = normalizeRepoPath(raw);
    if (!clean || /^(?:https?|file):\/\//i.test(clean) || clean.startsWith('/') || clean.startsWith('.')) return;
    if (!clean.includes('/') || !/\.[A-Za-z0-9]{1,8}$/.test(clean)) return;
    if (seen.has(clean)) return;
    seen.add(clean);
    paths.push(clean);
  };
  const text = String(line ?? '');
  for (const match of text.matchAll(/`([^`\s]+)`/g)) {
    const normalized = normalizeRepoPath(match[1]);
    if (/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)+\.[A-Za-z0-9]{1,8}$/.test(normalized)) add(normalized);
  }
  const slashText = text.replaceAll('\\', '/');
  const barePattern = bareSettledOnly
    ? /(?:^|[\s(,;:>→—–-])((?:\.\/)?audit\/settled\/[^\s`),;]+\.md)(?=$|[\s),;:>—–-]|[.,;:](?:$|\s))/g
    : new RegExp(`(?:^|[\\s(,;:>→—–-])((?:\\.\\/)?${KNOWN_REPO_ROOTS}\\/[^\\s\`),;]+\\.[A-Za-z0-9]{1,8})(?=$|[\\s),;:>—–-]|[.,;:](?:$|\\s))`, 'g');
  for (const match of slashText.matchAll(barePattern)) add(match[1]);
  return paths;
}

/** Entries under `- **Settled Treatments:**` inside `## Art Direction Record` (inline and/or indented bullets). */
export function settledTreatments(markdown) {
  const section = recordSection(markdown);
  const at = section.findIndex(line => /^\s*- \*\*Settled Treatments:\*\*/.test(line));
  if (at < 0) return [];
  const entries = [];
  const inline = section[at].replace(/^\s*- \*\*Settled Treatments:\*\*/, '').trim();
  if (inline) entries.push(inline);
  for (const line of section.slice(at + 1)) {
    if (/^\s*- \*\*/.test(line) || !/^\s+- /.test(line)) break;
    const item = line.replace(/^\s+- /, '').trim();
    if (item) entries.push(item);
  }
  return entries;
}

/** Validates structural file references and optional Why rationale inside an `audit/settled/<slug>.md` exemplar record. */
export function validateSettledExemplar(filePath, exemplarMarkdown, { exists = () => true, requireWhy = false } = {}) {
  const prose = stripFences(exemplarMarkdown);
  const field = name => (prose.match(new RegExp(`^\\s*- (?:\\*\\*)?${name}:(?:\\*\\*)?[ \\t]*(.*)$`, 'mi'))?.[1] ?? '').trim();
  const errors = [];

  const sourceVal = field('Source');
  const sourcePaths = extractRepoPaths(sourceVal);
  if (/file:\/\//i.test(sourceVal)) {
    errors.push(`${filePath}: Source must use a repo-relative path (not a file:// URL).`);
  } else if (!sourceVal || isUndecided(sourceVal) || !sourcePaths.length) {
    errors.push(`${filePath}: Source must cite an existing component or template file (for example \`src/components/Card.astro\`).`);
  } else {
    for (const p of sourcePaths) {
      if (!exists(p)) errors.push(`${filePath}: Source cites \`${p}\`, which does not exist on disk.`);
    }
  }

  const whyLineMatch = prose.match(/^\s*- (?:\*\*)?(?:Why|Intent):(?:\*\*)?[ \t]*(.*)$/mi);
  if (whyLineMatch) {
    const whyVal = whyLineMatch[1].trim();
    if (!whyVal || isUndecided(whyVal)) {
      errors.push(`${filePath}: Why needs a concrete one-line rationale explaining why this treatment won and when it applies.`);
    }
  } else if (requireWhy) {
    errors.push(`${filePath}: Why is required under --strict-rationale so future passes know why this settled treatment won and when it applies.`);
  }

  const doVal = field('Do');
  const doPaths = extractRepoPaths(doVal);
  if (/file:\/\//i.test(doVal)) {
    errors.push(`${filePath}: Do must use repo-relative capture paths (not a file:// URL).`);
  } else if (!doVal || isUndecided(doVal) || !doPaths.length) {
    errors.push(`${filePath}: Do must cite at least one existing capture path (390 and 1440 screenshots).`);
  } else {
    for (const p of doPaths) {
      if (!exists(p)) errors.push(`${filePath}: Do cites \`${p}\`, which does not exist on disk.`);
    }
  }

  const avoidLineMatch = prose.match(/^\s*- (?:\*\*)?Avoid:(?:\*\*)?[ \t]*(.*)$/mi);
  if (avoidLineMatch) {
    const avoidVal = avoidLineMatch[1].trim();
    if (/file:\/\//i.test(avoidVal)) {
      errors.push(`${filePath}: Avoid must use a repo-relative capture path (not a file:// URL).`);
    } else if (!avoidVal || isUndecided(avoidVal)) {
      errors.push(`${filePath}: Avoid needs a concrete capture path or one-line note (omit the line when no failed variant exists).`);
    } else {
      for (const p of extractRepoPaths(avoidVal)) {
        if (!exists(p)) errors.push(`${filePath}: Avoid cites \`${p}\`, which does not exist on disk.`);
      }
    }
  }

  return errors;
}

/** Validates cited repo paths and `audit/settled/<slug>.md` exemplars under `- **Settled Treatments:**`. */
export function validateSettledTreatments(markdown, { exists = () => true, readFile = null, requireWhy = false } = {}) {
  const entries = settledTreatments(markdown);
  if (!entries.length) return [];
  const errors = [];
  const checkedExemplars = new Set();
  for (const entry of entries) {
    if (isUndecided(entry)) {
      errors.push(`Settled Treatments contains an unresolved placeholder: ${entry}`);
      continue;
    }
    if (/file:\/\//i.test(entry)) {
      errors.push(`Settled Treatments must use repo-relative paths instead of a file:// URL: ${entry}`);
      continue;
    }
    for (const file of extractRepoPaths(entry, { bareSettledOnly: true })) {
      if (!exists(file)) {
        errors.push(`Settled Treatments cites \`${file}\`, which does not exist on disk. Save the exemplar or update the path.`);
        continue;
      }
      if (file.startsWith(SETTLED_DIR) && file.endsWith('.md') && readFile && !checkedExemplars.has(file)) {
        checkedExemplars.add(file);
        errors.push(...validateSettledExemplar(file, readFile(file), { exists, requireWhy }));
      }
    }
  }
  return errors;
}

/** Advisory warnings for existing `audit/settled/<slug>.md` exemplars that omit `- **Why:**`. */
export function settledExemplarWarnings(markdown, { exists = () => true, readFile = null } = {}) {
  if (!readFile) return [];
  const warnings = [];
  const checked = new Set();
  for (const entry of settledTreatments(markdown)) {
    for (const file of extractRepoPaths(entry, { bareSettledOnly: true })) {
      if (!file.startsWith(SETTLED_DIR) || !file.endsWith('.md') || !exists(file) || checked.has(file)) continue;
      checked.add(file);
      const prose = stripFences(readFile(file));
      if (!/^\s*- (?:\*\*)?(?:Why|Intent):(?:\*\*)?[ \t]*\S/mi.test(prose)) {
        warnings.push(`${file}: omitting "- **Why:**" leaves future passes without the intent behind this settled treatment.`);
      }
    }
  }
  return warnings;
}

/** The files the record's World › Sources line names, in backticks. */
export function worldSources(markdown) {
  const line = recordSection(markdown).find(entry => /^\s+- Sources:/.test(entry));
  if (!line) return null;
  return [...new Set([...line.matchAll(/`([^`\s]+\.[A-Za-z0-9]{2,5})`/g)].map(match => match[1].replaceAll('\\', '/').replace(/^\.\//, '')))];
}

/** With required: a new direction names its sources. A Sources line that is present is always checked. */
export function validateSources(markdown, { required = false, exists = () => true } = {}) {
  const line = recordSection(markdown).find(entry => /^\s+- Sources:/.test(entry));
  const sources = worldSources(markdown);
  const form = '"  - Sources: `<file>`: <what the picture shows> → <what the site builds from it>; …" in the World block';
  if (!sources) return required ? [`World: add ${form} (site-art-direction/references/world-building.md, step 1). Name at least ${SOURCE_BAR.client} of the client's photographs and at least ${SOURCE_BAR.world} pictures saved by "npm run design:world -- get" under ${WORLD_SOURCES_DIR}.`] : [];
  const errors = [];
  const missing = sources.filter(file => !exists(file));
  if (missing.length) errors.push(`World: Sources names ${missing.map(file => `\`${file}\``).join(', ')}, which ${missing.length === 1 ? 'is' : 'are'} not in the site. Write each path from the site's folder, as the file is saved.`);
  const isSheetArtifact = file => /^audit\/world\/(?:search-[a-z]+-.+\.png|faces-\d+\.png)$/i.test(file);
  const sheetsCited = sources.filter(isSheetArtifact);
  if (sheetsCited.length) {
    errors.push(`World: Sources cites generated sheet${sheetsCited.length === 1 ? '' : 's'} ${sheetsCited.map(file => `\`${file}\``).join(', ')} instead of saved photographs. Download picked images with "npm run design:world -- get <tile refs>" and cite those files.`);
  }
  const found = sources.filter(file => exists(file) && !isSheetArtifact(file));
  const world = found.filter(file => file.startsWith(WORLD_SOURCES_DIR));
  const client = found.filter(file => !file.startsWith(WORLD_SOURCES_DIR));
  const noClientPhotos = /\bno\s+client\s+photo(?:graph)?s?\b/i.test(line ?? '');
  if (noClientPhotos) {
    if (found.length < SOURCE_BAR.total || world.length < SOURCE_BAR.total) {
      errors.push(`World: Sources records no client photographs and ${world.length} saved pictures under ${WORLD_SOURCES_DIR}; save and name at least ${SOURCE_BAR.total} pictures under ${WORLD_SOURCES_DIR}.`);
    }
  } else if (found.length < SOURCE_BAR.total || world.length < SOURCE_BAR.world || client.length < SOURCE_BAR.client) {
    errors.push(`World: Sources names ${client.length} of the client's photographs and ${world.length} saved pictures under ${WORLD_SOURCES_DIR}; name at least ${SOURCE_BAR.client} and ${SOURCE_BAR.world}, each as a file in backticks. Find and visually pick pictures of the trade's real things with "npm run design:world -- search \\"<thing1>; <thing2>\\" --source all" and "-- get <tile refs or IDs>", or state "no client photographs" if none were supplied.`);
  }
  return errors;
}

// The display face is chosen by looking. Every trial site took its display face from memory (three club
// sites the same Didone, three restaurants the same soft serif) and justified it afterwards. design:world
// faces shows a shortlist with the site's own display line and records the faces in audit/world/faces.md;
// the face in the record is one of them.
export const FACES_FILE = 'audit/world/faces.md';

/** The display family the record's Typography Pairing names, without "Variable" and without its rationale. */
export function displayFace(markdown) {
  const line = recordSection(markdown).find(entry => /^\s*- \*\*Typography Pairing:\*\*/.test(entry));
  const family = line?.match(/Display:\s*([^,(;\[]+)/)?.[1].replace(/["'`*]/g, '').replace(/\s+Variable\s*$/i, '').trim();
  return family || null;
}

/** The third voice the record names after Display and Body (Utility, Mono, Labels or Third), or null. */
export function thirdFace(markdown) {
  const line = recordSection(markdown).find(entry => /^\s*- \*\*Typography Pairing:\*\*/.test(entry));
  // "No third voice: labels are set in the reading face" names no family: a role that is denied is not read.
  const family = line?.match(/(?<!\b(?:no|without|pas de|sans|aucune?)\s+)\b(?:Utility|Mono|Labels?|Third(?: voice)?):\s*([^,(;\[]+)/i)?.[1].replace(/["'`*]/g, '').replace(/\s+Variable\s*$/i, '').trim();
  if (!family || /^(none|no|aucune?)\b/i.test(family)) return null;
  // The reading face used again for labels is not a third voice either.
  const body = line.match(/Body:\s*([^,(;\[]+)/)?.[1].replace(/["'`*]/g, '').replace(/\s+Variable\s*$/i, '').trim();
  return body && body.toLowerCase() === family.toLowerCase() ? null : family;
}

/** With required: a new direction has looked at a specimen sheet, and its display face and any third voice are on one. */
export function validateFaces(markdown, { required = false, facesText = null } = {}) {
  if (facesText === null) return required ? [`Type: no specimen sheet yet. Run npm run design:world -- faces <kind of lettering> --text "<the site's display line>" and choose the display face by looking at the sheet it makes (site-art-direction/references/world-building.md, step 2.3). It writes ${FACES_FILE}.`] : [];
  const family = displayFace(markdown);
  if (!family) return [];
  const looked = [...facesText.matchAll(/^- (.+?) \(`[a-z0-9-]+`\):/gm)].map(match => match[1].toLowerCase());
  const third = thirdFace(markdown);
  const errors = [];
  if (third && third.toLowerCase() !== family.toLowerCase() && !looked.includes(third.toLowerCase())) errors.push(`Type: the third voice "${third}" is on no specimen sheet in ${FACES_FILE}. A third voice is for a world whose pictures show small lettering made another way (a typed form, a stamped number, a chalked price). Name that picture, run npm run design:world -- faces <the kind that matches it: typewriter, stencil, hand, inscribed> --text "<one of the site's labels>" and choose from the sheet. With no such picture, remove the third voice and set the labels in the reading face.`);
  if (looked.includes(family.toLowerCase())) return errors;
  return [...errors, `Type: the display face "${family}" is on no specimen sheet in ${FACES_FILE}. Put it on one beside other faces with npm run design:world -- faces <kind of lettering> --text "<the site's display line>" --include "${family}", look at the sheet, and keep it only if it is the best match for the lettering in the site's pictures.`];
}

/** The @keyframes names the record's World › Motion line promises (audit:composition checks they run). */
export function worldMotionNames(markdown) {
  const line = recordSection(markdown).find(entry => /^\s+- Motion:/.test(entry));
  return line ? motionNamesIn(line.replace(/^\s+- Motion:/, '')) : [];
}

export function validateWorld(markdown, { requireWorld = false } = {}) {
  const section = recordSection(markdown);
  if (!section.length) return ['World: no ## Art Direction Record section.'];
  const block = name => {
    const at = section.findIndex(line => new RegExp(`^\\s*- \\*\\*${name}:\\*\\*\\s*$`).test(line));
    if (at < 0) return null;
    const items = [];
    for (const line of section.slice(at + 1)) {
      if (/^\s*- \*\*/.test(line) || !/^\s+- /.test(line)) break;
      items.push(line.replace(/^\s+- /, '').trim());
    }
    return items;
  };
  const errors = [];
  const world = block('World');
  if (world) {
    for (const part of WORLD_PARTS) {
      const item = world.find(entry => entry.toLowerCase().startsWith(part.toLowerCase() + ':'));
      const value = item?.slice(part.length + 1).trim() ?? '';
      if (!value || isUndecided(value)) errors.push(`World: "${part}" needs a concrete value.`);
      else if (part === 'Inventory') {
        const count = value.split(';').map(v => v.trim()).filter(Boolean).length;
        if (count < WORLD_BAR.inventory) errors.push(`World: the inventory lists ${count} things; list at least ${WORLD_BAR.inventory}, separated by semicolons.`);
      }
    }
  } else if (requireWorld) {
    const lane = tactileLane(markdown);
    errors.push(`World: ${lane ? `lane "${lane}"` : 'this direction'} requires a "- **World:**" block built from real material (site-art-direction/references/world-building.md). Gather contact sheets with "npm run design:world -- search \\"<thing1>; <thing2>; <thing3>; <thing4>\\" --source all", pick by eye with "-- get", and record Source object, Sources, Inventory, Objects, Surfaces, Type, Motion, Photographs and Feature.`);
  }
  const decisions = block('Decisions');
  if (!decisions) errors.push('Decisions: add the "- **Decisions:**" block with the easy version and ours for the look, the feature and the content.');
  else {
    const valid = decisions.filter(entry => /\bEasy:\s*\S.+\bOurs:\s*\S/.test(entry) && !isUndecided(entry));
    if (valid.length < WORLD_BAR.decisions) errors.push(`Decisions: ${valid.length} entr${valid.length === 1 ? 'y' : 'ies'} with "Easy: … Ours: …"; write at least ${WORLD_BAR.decisions} (the look, the feature, the content).`);
  }
  return errors;
}

export function validateCssAlignment(markdown, css) {
  if (!css) return [];
  const laneMatch = String(markdown ?? '').match(/^\s*- \*\*Aesthetic Lane:\*\*[ \t]*(Technical Systems|Product-Led Minimalism|Editorial Paper|Luminous Futurism)\b/m);
  if (!laneMatch) return [];
  const isUntouchedNeutralPage = /--color-page\s*:\s*oklch\(\s*99%\s+0\.004\s+250\s*\)/i.test(css);
  const isUntouchedNeutralAction = /--color-action\s*:\s*oklch\(\s*43%\s+0\.14\s+250\s*\)/i.test(css);
  if (isUntouchedNeutralPage && isUntouchedNeutralAction) {
    const slug = laneMatch[1].toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return [`src/styles/global.css still has the untouched neutral starter palette while AGENTS.md declares "${laneMatch[1]}". Run: npm run design:tokens -- --lane ${slug} --write`];
  }
  return [];
}

// Reference research (site-art-direction/references/reference-research.md): candidates found and
// captured, each scored on one scorecard, at least three selected above the bar, and the chosen
// concept scored on the same card at or above the selected references' median on the design lines.
// The photographs line is scored and reported but left out of the concept bar: a concept cannot
// change the owner's camera, and two trials stalled under a bar their phone photographs held down.
export const REFERENCE_DIMENSIONS = Object.freeze(['first screen', 'specificity', 'type', 'photographs', 'composition', 'craft', 'phone', 'fit']);
export const DESIGN_DIMENSIONS = Object.freeze(REFERENCE_DIMENSIONS.filter(d => d !== 'photographs'));
const designTotal = score => DESIGN_DIMENSIONS.reduce((sum, d) => sum + score.scores[d], 0);
export const REFERENCE_BAR = Object.freeze({ total: 17, specificity: 2, fit: 2, candidates: 8, sites: 5, selected: 3, searches: 3, studyCraft: 3, conceptGap: 2, conceptRounds: 3 });
export const EXCELLENCE_DIMENSIONS = Object.freeze(['first screen', 'type', 'composition', 'craft']);
export const REFERENCES_FILE = 'audit/references/references.md';

function tableRows(markdown, heading) {
  const start = markdown.search(new RegExp(`^###\\s+${heading}\\s*$`, 'mi'));
  if (start < 0) return null;
  const body = markdown.slice(start).split(/\r?\n/).slice(1);
  const rows = [];
  for (const line of body) {
    if (/^#{1,3}\s/.test(line)) break;
    if (!/^\s*\|/.test(line) || /^\s*\|[\s:|-]+\|\s*$/.test(line)) continue;
    rows.push(line.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim()));
  }
  // The first row is the header; a later table under the same heading (one per round) repeats it.
  const header = (rows[0] ?? []).join('|').toLowerCase();
  return rows.slice(1).filter(row => row.join('|').toLowerCase() !== header);
}

function scoreRow(cells, label, errors) {
  const scores = cells.slice(0, REFERENCE_DIMENSIONS.length).map(Number);
  if (scores.length < REFERENCE_DIMENSIONS.length || scores.some(s => !Number.isInteger(s) || s < 0 || s > 3)) {
    errors.push(`${label}: each of ${REFERENCE_DIMENSIONS.join(', ')} needs a score from 0 to 3.`);
    return null;
  }
  const total = Number(cells[REFERENCE_DIMENSIONS.length]);
  const sum = scores.reduce((a, b) => a + b, 0);
  if (total !== sum) errors.push(`${label}: total ${cells[REFERENCE_DIMENSIONS.length]} should be ${sum}.`);
  return { scores: Object.fromEntries(REFERENCE_DIMENSIONS.map((d, i) => [d, scores[i]])), total: sum };
}

const median = values => { const s = [...values].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };

/**
 * Reconciles stated brief adjectives against what owner-supplied references actually show.
 * Required at Stage 4 (`requireReconciliation`) whenever `### Candidates` contains `owner` rows;
 * always validated when the `### Brief vs. references` heading is present.
 */
export function validateBriefReconciliation(markdown, { hasOwnerRefs = false, requireReconciliation = false } = {}) {
  const text = stripFences(markdown);
  const match = text.match(/^###\s+Brief vs\. references\s*$/mi);
  if (!match) {
    if (hasOwnerRefs && requireReconciliation) {
      return ['Missing ### Brief vs. references: owner references were supplied, so reconcile stated brief adjectives against what those references actually show (or record "- **No contradiction:** <reason>") before concepts (site-art-direction/references/reference-research.md).'];
    }
    return [];
  }
  const body = text.slice(match.index + match[0].length).split(/^#{1,3}\s/m)[0];
  const bullets = body.split(/\r?\n/).map(line => line.match(/^\s*-\s+(.+)$/)?.[1]?.trim()).filter(Boolean);
  if (!bullets.length) {
    return ['Brief vs. references: list each contradiction as "- **Said:** ... | **Shown:** ... | **Resolution:** ..." or record "- **No contradiction:** <one-line confirmation>".'];
  }
  const errors = [];
  for (const bullet of bullets) {
    const aligned = bullet.match(/^(?:\*\*)?No contradiction:(?:\*\*)?[ \t]*(.*)$/i);
    if (aligned) {
      const note = aligned[1].trim();
      if (isGuess(note)) errors.push('Brief vs. references: unresolved "[guess]" in No contradiction. Ask the owner to confirm alignment before locking concepts.');
      else if (note.length < 12 || isUndecided(note)) errors.push('Brief vs. references: No contradiction needs a concrete confirmation (at least 12 characters, no placeholders).');
      continue;
    }
    const pair = bullet.match(/^(?:\*\*)?Said:(?:\*\*)?[ \t]*(.+?)\s*(?:\||;)\s*(?:\*\*)?Shown:(?:\*\*)?[ \t]*(.+?)\s*(?:\||;)\s*(?:\*\*)?Resolution:(?:\*\*)?[ \t]*(.+)$/i);
    if (!pair) {
      errors.push('Brief vs. references: each entry must use "- **Said:** <brief words> | **Shown:** <observed visual trait> | **Resolution:** <confirmed choice>" (or "- **No contradiction:** <confirmation>").');
      continue;
    }
    const [said, shown, resolution] = [pair[1].trim(), pair[2].trim(), pair[3].trim()];
    if (isGuess(resolution)) {
      errors.push(`Brief vs. references: unresolved "[guess]" in Resolution ("${resolution}"). Ask the owner which direction wins before locking concepts, then replace "[guess]" with their confirmed choice.`);
    } else if (isGuess(said) || isGuess(shown)) {
      errors.push('Brief vs. references: unresolved "[guess]" in Said/Shown. Record observed brief wording and reference traits directly.');
    } else if (!said || !shown || !resolution || isUndecided(said) || isUndecided(shown) || isUndecided(resolution)) {
      errors.push('Brief vs. references: Said, Shown, and Resolution each need a concrete value (replace placeholders).');
    }
  }
  return errors;
}

/**
 * @param {string} markdown the references file
 * @param {{ capturedImages?: (dir: string) => number, exists?: (path: string) => boolean, readFile?: (path: string) => string, deferBar?: boolean, notes?: string[], requireMeasured?: boolean }} [io]
 */
export function validateReferences(markdown, io = {}) {
  const text = String(markdown ?? '');
  const errors = [];
  const field = name => (text.match(new RegExp(`^\\s*- \\*\\*${name}:\\*\\*[ \\t]*(.*)$`, 'mi'))?.[1] ?? '').trim();
  const fieldBlock = name => {
    const match = text.match(new RegExp(`^[ \\t]*- \\*\\*${name}:\\*\\*[ \\t]*(.*)$`, 'mi'));
    if (!match) return null;
    const parts = [];
    const inline = match[1].trim();
    if (inline) parts.push(inline);
    const after = text.slice(match.index + match[0].length).replace(/^\r?\n/, '');
    for (const line of after.split(/\r?\n/)) {
      if (!line.trim()) break;
      if (/^[ \t]*-[ \t]+\*\*/.test(line) || /^#{1,4}\s/.test(line)) break;
      const sub = line.match(/^[ \t]{2,}(?:[-*+]|\d+[.)])?[ \t]*(.+)$/);
      if (!sub) break;
      parts.push(sub[1].trim());
    }
    return parts.join(' ').trim();
  };
  for (const name of ['Brief', 'Judged by']) {
    const value = field(name);
    if (!value || isUndecided(value)) errors.push(`${name} needs a concrete value.`);
  }
  const traitsBlock = fieldBlock('Traits & analogs');
  if (traitsBlock !== null) {
    if (!traitsBlock || isUndecided(traitsBlock) || traitsBlock.length < 12) errors.push('Traits & analogs needs 3-5 concrete visible traits paired with cross-field analogs (replace placeholders).');
  } else if (io.requireMeasured && io.notes) {
    io.notes.push('Advisory: record "- **Traits & analogs:**" (3-5 literal visible traits paired with cross-field analogs) before searching to avoid trade defaults.');
  }
  const searches = [...(fieldBlock('Searches') ?? '').matchAll(/"[^"]{3,}"|“[^”]{3,}”/g)];
  if (searches.length < REFERENCE_BAR.searches) errors.push(`Searches needs at least ${REFERENCE_BAR.searches} quoted queries actually run.`);

  const candidates = tableRows(text, 'Candidates');
  if (!candidates) return [...errors, 'Missing the ### Candidates table.'];
  const parsed = [];
  for (const cells of candidates) {
    const [id, source, kind, ...rest] = cells;
    const label = `Candidate ${id || '?'}`;
    // A URL may carry a note after it (the studio a case study comes from), as audit:composition reads it.
    if (!id || !source || !/^(https?:\/\/\S+(\s.*)?|[\w./-]+)$/.test(source)) { errors.push(`${label}: needs an id and a URL or path.`); continue; }
    if (!/^(site|study|prompt|template|system|owner)$/.test(kind)) errors.push(`${label}: kind must be site, study, prompt, template, system or owner.`);
    const score = scoreRow(rest, label, errors);
    const verdict = rest[REFERENCE_DIMENSIONS.length + 1] ?? '';
    // "not selected: <reason>" is a candidate above the bar that was left out for a reason (the same idea as another).
    if (!/^(selected|owner|(rejected|not selected):\s*\S.{3,})$/i.test(verdict)) errors.push(`${label}: verdict must be selected, owner, "rejected: <reason>" or "not selected: <reason>".`);
    parsed.push({ id, source, kind, score, verdict: verdict.toLowerCase().split(':')[0] });
  }
  if (parsed.length < REFERENCE_BAR.candidates) errors.push(`Found ${parsed.length} candidates; judge at least ${REFERENCE_BAR.candidates}.`);
  const realSite = c => c.kind === 'site' || c.kind === 'study';
  if (parsed.filter(realSite).length < REFERENCE_BAR.sites) errors.push(`At least ${REFERENCE_BAR.sites} candidates must be real sites (kind site or study).`);

  const selected = parsed.filter(c => c.verdict === 'selected');
  if (selected.length < REFERENCE_BAR.selected) errors.push(`Selected ${selected.length}; select at least ${REFERENCE_BAR.selected} above the bar, searching again if too few pass.`);
  if (selected.filter(realSite).length < 2) errors.push('At least two selected references must be real sites.');
  // One selected real site should set an unmistakable benchmark (3/3 on first screen, type, composition, or craft)
  // suited to the brief's genre — from stark typographic utility to rich layered visuals.
  const exemplar = selected.filter(realSite).filter(c => EXCELLENCE_DIMENSIONS.some(d => (c.score?.scores?.[d] ?? 0) >= REFERENCE_BAR.studyCraft));
  if (!exemplar.length) errors.push(`Select at least one real site that scores ${REFERENCE_BAR.studyCraft} on first screen, type, composition, or craft: it sets the level the design aims at for this genre.`);
  const readValidDigestJson = (filePath) => {
    if (!io.exists || !io.exists(filePath)) return null;
    if (!io.readFile) return {};
    try {
      const parsedDigest = JSON.parse(io.readFile(filePath));
      return (parsedDigest && typeof parsedDigest === 'object' && parsedDigest.viewport && Array.isArray(parsedDigest.type) && (Array.isArray(parsedDigest.ink) || Array.isArray(parsedDigest.fill))) ? parsedDigest : null;
    } catch { return null; }
  };
  const isKineticDigest = (digestObj) => {
    const mr = digestObj?.motionRuntime;
    if (!mr || typeof mr !== 'object') return false;
    const libs = Array.isArray(mr.libraries) ? mr.libraries : [];
    const activeTriggers = Number.isFinite(mr.activeScrollTriggers) ? mr.activeScrollTriggers : null;
    if (activeTriggers !== null && activeTriggers > 0) return true;
    if ((mr.pinnedStageCount ?? 0) > 0 || (mr.cssScrollDriven ?? 0) > 0) return true;
    if (libs.some((lib) => lib !== 'GSAP' && lib !== 'ScrollTrigger')) return true;
    if (libs.includes('GSAP') && activeTriggers === null) return true;
    return false;
  };
  const isNonEmptyFile = (filePath) => {
    if (!io.exists || !io.exists(filePath)) return false;
    if (!io.readFile) return true;
    try { return io.readFile(filePath).trim().length >= 40; } catch { return false; }
  };
  let measuredByArtifact = 0;
  let digestsWithMotionRuntime = 0;
  let kineticBenchmarksMeasured = 0;
  const blockedRealSites = [];
  const unmeasuredRealSites = [];
  const SESSION_BLOCK_PATTERN = /\b(?:offline|no\s+(?:network|internet|chromium|playwright|browser)|chromium\s+(?:missing|unavailable|not\s+installed)|browser\s+(?:missing|unavailable)|headless\s+(?:unavailable|disabled)|air-?gapped|sandbox\s+blocks?\s+(?:network|outbound)|network\s+(?:disabled|unavailable|blocked))\b/i;
  let hasSessionBlock = false;
  for (const c of selected) {
    if (!c.score) continue;
    if (c.score.total < REFERENCE_BAR.total) errors.push(`Candidate ${c.id} is selected with ${c.score.total}/24; the bar is ${REFERENCE_BAR.total}.`);
    if (c.score.scores.specificity < REFERENCE_BAR.specificity) errors.push(`Candidate ${c.id} is selected with specificity ${c.score.scores.specificity}; the bar is ${REFERENCE_BAR.specificity}.`);
    if (c.score.scores.fit < REFERENCE_BAR.fit) errors.push(`Candidate ${c.id} is selected with fit ${c.score.scores.fit}; the bar is ${REFERENCE_BAR.fit}.`);
    const section = text.match(new RegExp(`^####\\s+${c.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[^\\n]*\\n([\\s\\S]*?)(?=^#{2,4}\\s|(?![\\s\\S]))`, 'm'))?.[1] ?? '';
    const sub = name => (section.match(new RegExp(`^\\s*- \\*\\*${name}:\\*\\*[ \\t]*(.*)$`, 'mi'))?.[1] ?? '').trim();
    if (!section) { errors.push(`Selected ${c.id} needs its own #### ${c.id} section.`); continue; }
    for (const name of ['Idea we take', 'What we refuse']) if (!sub(name) || isUndecided(sub(name))) errors.push(`Selected ${c.id}: ${name} needs a concrete value.`);
    const captured = sub('Captured').replace(/`/g, '');
    const capturedDir = captured.replaceAll('\\', '/').replace(/\/+$/, '');
    if (!captured) errors.push(`Selected ${c.id}: Captured needs the folder of its screenshots.`);
    else if (io.capturedImages && io.capturedImages(captured) < 2) errors.push(`Selected ${c.id}: ${captured} needs at least two screenshots (wide and phone).`);

    // Verify cited digest/layers files exist whenever named, and track measured evidence on selected real sites.
    const digestLine = sub('Digest');
    const howMadeLine = sub('How it is made');
    const digestSlash = digestLine.replaceAll('\\', '/');
    const howMadeSlash = howMadeLine.replaceAll('\\', '/');
    const rawCitedDigest = digestSlash.match(/`?(?:\.\/)?(audit\/references\/[^\s`),;]+)`?/)?.[1] ?? null;
    const rawCitedLayers = howMadeSlash.match(/`?(?:\.\/)?(audit\/references\/[^\s`),;]+\.md)`?/)?.[1] ?? null;
    const citedDigest = rawCitedDigest ? rawCitedDigest.replace(/[.,;:]+$/, '') : null;
    const citedLayers = rawCitedLayers ? rawCitedLayers.replace(/[.,;:]+$/, '') : null;
    if (digestLine && isUndecided(digestLine)) errors.push(`Selected ${c.id}: Digest has an unresolved placeholder.`);
    if (citedDigest && io.exists && !io.exists(citedDigest)) {
      errors.push(`Selected ${c.id}: Digest cites ${citedDigest}, which does not exist. Run "npm run design:world -- digest <url> --out audit/references/${c.id}/digest".`);
    }
    if (citedLayers && io.exists && !io.exists(citedLayers)) {
      errors.push(`Selected ${c.id}: How it is made cites ${citedLayers}, which does not exist. Run "npm run design:world -- layers <url> --out ${citedLayers}".`);
    }
    if (realSite(c)) {
      const digestJsonCandidates = [
        ...(citedDigest ? [citedDigest.endsWith('.json') ? citedDigest : citedDigest.endsWith('.md') ? citedDigest.replace(/[^/]+\.md$/, 'digest.json') : `${citedDigest.replace(/\/+$/, '')}/digest.json`] : []),
        ...(capturedDir ? [`${capturedDir}/digest/digest.json`] : []),
        `audit/references/${c.id}/digest/digest.json`,
      ];
      const layersCandidates = [
        ...(citedLayers ? [citedLayers] : []),
        ...(capturedDir ? [`${capturedDir}/layers.md`] : []),
        `audit/references/${c.id}/layers.md`,
      ];
      const blockedLines = [digestLine, howMadeLine]
        .map(line => line.replace(/^`+|`+$/g, '').trim())
        .filter(line => /^blocked:\s*\S.{11,}/i.test(line) && !isUndecided(line));
      const parsedDigest = digestJsonCandidates.map(readValidDigestJson).find(Boolean) ?? null;
      if (parsedDigest || layersCandidates.some(isNonEmptyFile)) {
        measuredByArtifact += 1;
        if (parsedDigest?.motionRuntime && typeof parsedDigest.motionRuntime === 'object') {
          digestsWithMotionRuntime += 1;
          if (isKineticDigest(parsedDigest)) kineticBenchmarksMeasured += 1;
        }
      } else if (blockedLines.length) {
        blockedRealSites.push(c.id);
        if (blockedLines.some(line => SESSION_BLOCK_PATTERN.test(line))) hasSessionBlock = true;
      } else {
        unmeasuredRealSites.push(c.id);
      }
    }
  }
  if (io.requireMeasured && selected.some(realSite) && measuredByArtifact === 0) {
    if (blockedRealSites.length > 0 && unmeasuredRealSites.length > 0 && !hasSessionBlock) {
      const nextId = unmeasuredRealSites[0];
      errors.push(`Selected real site${blockedRealSites.length === 1 ? '' : 's'} (${blockedRealSites.join(', ')}) recorded "blocked:", but ${unmeasuredRealSites.join(', ')} remain unmeasured: run "npm run design:world -- digest <url> --out audit/references/${nextId}/digest" on another selected real site, record "blocked: <reason>" on each unmeasurable site, or state a session-wide block (offline / browser unavailable).`);
    } else if (blockedRealSites.length === 0) {
      const firstId = (exemplar[0] ?? selected.find(realSite))?.id ?? 'a';
      errors.push(`Measure at least one selected real site before concepts: run "npm run design:world -- digest <url> --out audit/references/${firstId}/digest" (or "layers" for layered craft worlds) and record "- **Digest:** audit/references/${firstId}/digest/digest.md — <measured facts>" under #### ${firstId} (or "- **Digest:** blocked: <reason>" when a bot wall or offline session prevents capture).`);
    }
  }

  if (io.requireKineticBenchmark && selected.some(realSite) && !hasSessionBlock && digestsWithMotionRuntime > 0 && kineticBenchmarksMeasured === 0) {
    errors.push('Motion Tier: impression requires at least one selected live kinetic showcase benchmark whose digest.json reports active motion (active ScrollTrigger instances, pinned/sticky stages, CSS scroll-driven timelines, or a motion runtime such as SplitText, Flip, Lenis, Webflow IX3, Framer Motion, or Three.js). Fetch https://gsap.com/showcase/ directly for live studio URLs and run "npm run design:world -- digest <url> --out audit/references/<id>/digest".');
  }
  // Strictly non-blocking when omitted; when present, every entry must cite an existing Captured screenshot/folder and a concrete Why not reason.
  const antiRefMatch = text.match(/^###\s+Anti-references\s*$/mi);
  if (antiRefMatch) {
    const antiBody = text.slice(antiRefMatch.index + antiRefMatch[0].length).split(/^#{1,3}\s/m)[0];
    const checkAntiCaptured = (rawValue, prefix = 'Anti-references') => {
      const cleaned = normalizeRepoPath(rawValue.trim().replace(/`/g, '').split(/\s+[—–-]\s+/)[0]);
      if (!cleaned || isUndecided(cleaned)) {
        errors.push(`${prefix}: Captured needs a concrete screenshot file or folder path.`);
        return;
      }
      const isImageFile = /\.(png|jpe?g|webp|avif)$/i.test(cleaned);
      if (isImageFile) {
        if (io.exists && !io.exists(cleaned)) {
          errors.push(`${prefix}: Captured cites ${cleaned}, which does not exist.`);
        }
      } else if (io.capturedImages) {
        if (io.capturedImages(cleaned) < 1) {
          errors.push(`${prefix}: Captured folder ${cleaned} needs at least one screenshot.`);
        }
      } else if (io.exists && !io.exists(cleaned)) {
        errors.push(`${prefix}: Captured cites ${cleaned}, which does not exist.`);
      }
    };
    const subEntries = [...antiBody.matchAll(/^####\s+([^\n]+)\n([\s\S]*?)(?=^####\s|(?![\s\S]))/gm)];
    if (subEntries.length) {
      for (const [, heading, body] of subEntries) {
        const label = heading.trim();
        const capMatches = [...body.matchAll(/^\s*- (?:\*\*)?Captured:(?:\*\*)?[ \t]*(.*)$/gmi)];
        if (!capMatches.length) {
          errors.push(`Anti-references: ${label} needs a Captured screenshot file or folder path.`);
        } else {
          for (const m of capMatches) checkAntiCaptured(m[1], 'Anti-references');
        }
        const whyMatches = [...body.matchAll(/^\s*- (?:\*\*)?Why not:(?:\*\*)?[ \t]*(.*)$/gmi)];
        if (!whyMatches.length) {
          errors.push(`Anti-references: ${label} needs a concrete Why not one-line reason.`);
        } else {
          for (const m of whyMatches) {
            const reason = m[1].trim();
            if (!reason || isUndecided(reason)) errors.push('Anti-references: Why not needs a concrete one-line reason.');
          }
        }
      }
    } else {
      const capMatches = [...antiBody.matchAll(/^\s*- (?:\*\*)?Captured:(?:\*\*)?[ \t]*(.*)$/gmi)];
      const whyMatches = [...antiBody.matchAll(/^\s*- (?:\*\*)?Why not:(?:\*\*)?[ \t]*(.*)$/gmi)];
      if (!capMatches.length) errors.push('Anti-references: Captured needs a concrete screenshot file or folder path.');
      for (const m of capMatches) checkAntiCaptured(m[1]);
      if (!whyMatches.length) errors.push('Anti-references: Why not needs a concrete one-line reason.');
      for (const m of whyMatches) {
        const reason = m[1].trim();
        if (!reason || isUndecided(reason)) errors.push('Anti-references: Why not needs a concrete one-line reason.');
      }
    }
  }

  errors.push(...validateBriefReconciliation(text, {
    hasOwnerRefs: parsed.some(c => c.kind === 'owner'),
    requireReconciliation: Boolean(io.requireMeasured),
  }));

  const bar = median(selected.filter(c => c.score && c.kind !== 'owner').map(c => designTotal(c.score)));
  const concepts = tableRows(text, 'Concepts against the bar');
  if (!concepts) {
    // On Motion Tier: impression, Stage 4 skips standalone HTML audit/visual-concepts/ and folds direction
    // comparison into two live Astro variants in the Stage 4.5 Kinetic Sandbox, so ### Concepts against the bar
    // is deferred at Stage 4 (--require-references, io.deferBar) and required by Stage 5 (--require-comparison).
    if (io.tier === 'impression' && io.deferBar) {
      if (io.notes) {
        io.notes.push(
          'Stage 4.5 Kinetic Sandbox: score the two live Astro opening/stage variants in ### Concepts against the bar before Stage 5 (--require-comparison).',
        );
      }
      return errors;
    }
    return [...errors, 'Missing the ### Concepts against the bar table: score each concept on the same card.'];
  }
  // "chosen: <reason>", "chosen — <reason>" or "chosen (<reason>)" reads as chosen. A Stage 5 score of a built
  // page of the chosen direction is "built: <route> <note>": one trial marked every built row "not chosen"
  // because the table allowed one "chosen" row, though each was the chosen direction.
  const scored = concepts.map(([name, ...rest]) => {
    const raw = (rest[REFERENCE_DIMENSIONS.length + 1] ?? '').trim();
    const verdict = raw.toLowerCase().split(/\s*[:—–(]\s*|\s+-\s+/)[0].trim();
    const route = verdict === 'built' ? raw.replace(/^built\s*(?:[:—–(]|\s-\s)?\s*/i, '').match(/^\/\S*/)?.[0] : undefined;
    return { name, score: scoreRow(rest, `Concept ${name || '?'}`, errors), verdict, route };
  });
  const chosen = scored.filter(c => c.verdict === 'chosen');
  const built = scored.filter(c => c.verdict === 'built');
  if (scored.length - built.length < 2) errors.push('Score at least two concepts against the bar.');
  if (chosen.length !== 1) errors.push('Mark exactly one concept "chosen" (the others "not chosen") in the verdict column; a reason may follow after a colon, a dash or in brackets. A scored built page of the chosen direction is "built: <route>".');
  for (const b of built) if (!b.route) errors.push(`Concept row ${b.name || '?'}: a built row names its page, for example "built: / round 2".`);
  // The bar is judged on the home page as it now stands (its last built row), else on the chosen concept.
  // Other built pages are reported against it, never failed: STUDIO_LEVEL is a home-page measure too.
  const homeBuilt = built.filter(b => b.route === '/');
  const judged = homeBuilt.length ? [homeBuilt.at(-1)] : chosen;
  const lastPerRoute = new Map(built.filter(b => b.route && b.route !== '/').map(b => [b.route, b]));
  for (const other of lastPerRoute.values()) {
    if (!other.score || !io.notes) continue;
    const design = designTotal(other.score);
    const weak = DESIGN_DIMENSIONS.filter(d => other.score.scores[d] < 2);
    if (design < bar) io.notes.push(`Advisory: the built page ${other.route} scores ${design}/${DESIGN_DIMENSIONS.length * 3} on the design lines, under the selected references' median of ${bar}.`);
    if (weak.length) io.notes.push(`Advisory: the built page ${other.route} scores under 2 on ${weak.join(', ')}.`);
  }
  for (const c of judged) {
    if (!c.score) continue;
    const label = c.verdict === 'built' ? `The built page ${c.route}` : 'The chosen concept';
    const design = designTotal(c.score);
    // A recorded gap: after three scored rounds, a concept within two points of the bar may stand when the
    // record names what holds it down outside the layout (stand-in photographs, missing owner material) and
    // what would close it. One trial re-scored its built page eight times and plateaued a point or two under:
    // every reviewer named the stand-in photographs, which no layout change can fix.
    const gap = text.match(/^###\s+Gap to the bar[^\n]*\n([\s\S]*?)(?=^#{2,3}\s|(?![\s\S]))/m)?.[1]?.trim() ?? '';
    const recordedGap = bar - design <= REFERENCE_BAR.conceptGap && scored.length >= REFERENCE_BAR.conceptRounds && gap.length >= 60;
    // The bar may be reached in the built page (Stage 5), so before Stage 5 a concept under it is reported,
    // not failed (io.deferBar); the Stage 5 gate (--require-comparison) enforces it. Otherwise the gate the
    // build starts from stays red for the whole build, which reads like a stop.
    const barIssues = [];
    if (design < bar && !recordedGap) barIssues.push(`${label} scores ${design}/${DESIGN_DIMENSIONS.length * 3} on the design lines (photographs aside), under the selected references' median of ${bar}: raise it, in a concept or in the built page scored with the Stage 5 comparison. After ${REFERENCE_BAR.conceptRounds} scored rounds, a concept within ${REFERENCE_BAR.conceptGap} points may stand with a ### Gap to the bar section naming what holds it down outside the layout and what would close it.`);
    const weak = DESIGN_DIMENSIONS.filter(d => c.score.scores[d] < 2);
    if (weak.length) barIssues.push(`${label} scores under 2 on ${weak.join(', ')}.`);
    if (io.deferBar && io.notes) io.notes.push(...barIssues);
    else errors.push(...barIssues);
  }
  return errors;
}

// Stage 5 comparison pass (new-site-workflow/references/design-critique.md): each representative
// page captured beside the selected references on one sheet, a fresh reviewer naming what the
// references do that the page does not, and those additions built, for one or two rounds.
// On Motion Tier: impression, round 1 caps changes to 1-3 structural, scale, or medium moves (subtractions count).
export const COMPARISON_BAR = Object.freeze({ additions: 5 });
export const IMPRESSION_COMPARISON_BAR = Object.freeze({ minMoves: 1, maxMoves: 3 });

/**
 * @param {string} markdown the references file
 * @param {{ exists?: (file: string) => boolean, tier?: string | null }} [io]
 */
export function validateComparison(markdown, io = {}) {
  const rows = tableRows(String(markdown ?? ''), 'Built against the references');
  if (!rows) return ['Missing the ### Built against the references table: compare each representative page with the references on a sheet and build what they do that it does not.'];
  const errors = [];
  const rounds = new Map();
  for (const [page, round, sheet, theyDo, weBuilt] of rows) {
    const cleanPage = (page ?? '').replace(/`/g, '').trim();
    const label = `Comparison ${cleanPage || '?'} round ${round || '?'}`;
    if (!cleanPage || !cleanPage.startsWith('/')) { errors.push(`${label}: page must be a route such as /.`); continue; }
    if (!/^[12]$/.test(round ?? '')) errors.push(`${label}: round must be 1 or 2.`);
    const sheetPath = (sheet ?? '').replace(/`/g, '');
    if (!sheetPath) errors.push(`${label}: name the comparison sheet.`);
    else if (io.exists && !io.exists(sheetPath)) errors.push(`${label}: the sheet ${sheetPath} does not exist.`);
    for (const [name, value] of [['the references do', theyDo], ['we built', weBuilt]]) if (!value || isUndecided(value) || value.length < 12) errors.push(`${label}: "${name}" needs a concrete description.`);
    const key = `${cleanPage}|${round}`;
    rounds.set(key, (rounds.get(key) ?? 0) + 1);
  }
  const pages = new Set([...rounds.keys()].map(key => key.split('|')[0]));
  if (!pages.size) errors.push('Compare at least the home page.');
  for (const page of pages) {
    const first = rounds.get(`${page}|1`) ?? 0;
    if (io.tier === 'impression') {
      if (first < IMPRESSION_COMPARISON_BAR.minMoves) {
        errors.push(`Comparison ${page}: round 1 records ${first} moves; record ${IMPRESSION_COMPARISON_BAR.minMoves} to ${IMPRESSION_COMPARISON_BAR.maxMoves} structural, scale, or medium moves (subtractions count).`);
      } else if (first > IMPRESSION_COMPARISON_BAR.maxMoves) {
        errors.push(`Comparison ${page}: round 1 records ${first} moves; cap Motion Tier: impression to at most ${IMPRESSION_COMPARISON_BAR.maxMoves} structural, scale, or medium moves (subtractions count) instead of piling on extra parts.`);
      }
    } else if (first < COMPARISON_BAR.additions) {
      errors.push(`Comparison ${page}: round 1 builds ${first} addition${first === 1 ? '' : 's'}; build the ${COMPARISON_BAR.additions} biggest differences the reviewer named.`);
    }
  }
  return errors;
}

/** The routes the comparison table names: the site's representative pages. */
export function comparisonPages(markdown) {
  const rows = tableRows(String(markdown ?? ''), 'Built against the references') ?? [];
  return [...new Set(rows.map(([page]) => (page ?? '').replace(/`/g, '').trim()).filter(page => page?.startsWith('/')))];
}

// Stage 5, before a page's markup (new-site-workflow/references/build-verify-launch.md): what each text
// that comes from a content field, a data file or a translation does when it is longer than the sample.
// A trial agent read the rule, wrote nothing down and passed every gate, so the choice is a table.
export const TEXT_OUTCOMES = Object.freeze(['wraps', 'cut to <a number> lines', 'disclosure']);

/**
 * @param {string} markdown the references file
 * @param {{ pages?: string[] }} [io] the representative pages; each needs at least one row
 */
export function validateTextOutcomes(markdown, io = {}) {
  const rows = tableRows(String(markdown ?? ''), 'Texts that can be longer');
  if (!rows) return ['Missing the ### Texts that can be longer table: for each representative page, list the texts that come from a content field, a data file or a translation, each with what it does when it is longer (new-site-workflow/references/build-verify-launch.md, Stage 5).'];
  const errors = [];
  const listed = new Set();
  for (const [page, text, source, outcome] of rows) {
    const cleanPage = (page ?? '').replace(/`/g, '').trim();
    const label = `Text ${cleanPage || '?'} "${text || '?'}"`;
    if (!cleanPage || !cleanPage.startsWith('/')) { errors.push(`${label}: page must be a route such as /.`); continue; }
    listed.add(cleanPage);
    for (const [name, value] of [['text', text], ['comes from', source]]) if (!value || isUndecided(value)) errors.push(`${label}: "${name}" needs a concrete value.`);
    const choice = (outcome ?? '').replace(/`/g, '').trim();
    if (/^cut to \d+ lines?\b/i.test(choice)) {
      if (!/\s\/\S*/.test(choice)) errors.push(`${label}: a text that is cut names the route of the page that shows it in full; when the item has no page of its own, it wraps.`);
    } else if (!/^(?:wraps|disclosure)\b/i.test(choice)) errors.push(`${label}: "when longer" begins with one of: ${TEXT_OUTCOMES.join(', ')}.`);
  }
  if (!listed.size) errors.push('Texts that can be longer: list the texts of at least the home page.');
  for (const page of io.pages ?? []) if (!listed.has(page)) errors.push(`Texts that can be longer: ${page} has no rows; list its texts that come from a content field, a data file or a translation.`);
  return errors;
}

export function isVisualPath(file) {
  return /^(src|public)\//.test(file.replaceAll('\\', '/'));
}

export function matchesException(file, content, exceptions) {
  const entry = exceptions.find(item => item.path === file);
  return Boolean(entry?.reason?.trim() && entry.sha256 === createHash('sha256').update(String(content).replaceAll('\r\n', '\n')).digest('hex'));
}

export function matchesDeletionException(file, previousContent, exceptions) {
  return exceptions.some(item => item.path === file && item.deleted === true)
    && matchesException(file, previousContent, exceptions);
}

export function formatRecordDiagnostics(markdown, errors, { recheck = 'npm run check:art-direction -- --require-record' } = {}) {
  const expected = [
    '## Art Direction Record',
    '- **Aesthetic Lane:** <reference lane, or Custom / existing brand — rationale>',
    '- **Narrative Metaphor:** <concrete visual narrative>',
    '- **Typography Pairing:** Display: <family>, Body: <family>, Utility: <family> (the third voice, when the World has one)',
    '- **Token Physics:**',
    '  - Canvas: <concrete surface>',
    '  - Action/Accent: <concrete action color>',
    '  - Borders: <concrete border treatment>',
    '  - Spatial Density: <concrete spacing approach>',
    '- **Site Anti-Patterns:** <first ban>; <second ban>; <optional third ban>',
    '- **Motion Tier:** [required at Stage 4] <task | editorial | impression | custom — rationale>',
    '- **Layout Grid:** [optional] <columns — lines | intrinsic — why | freeform — structure>',
    '- **Header:** [optional] <capsule | hairline | bar | world | minimal | overlay | none — rationale>',
  ];
  let fence = null, inRecord = false;
  const received = [];
  markdown.split(/\r?\n/).forEach((line, index) => {
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
      return;
    }
    if (fence) return;
    if (/^## /.test(line)) inRecord = /^## Art Direction Record\s*$/.test(line);
    if (inRecord && line.trim()) received.push(`- AGENTS.md:${index + 1}: ${line}`);
  });
  return [
    'Art direction gate: FAIL',
    'Expected vs Received — required record structure diff (+ expected, - received):',
    ...(received.length ? received : ['- AGENTS.md: no real Art Direction Record found outside code fences']),
    ...expected.map(line => '+ ' + line),
    'Invalid fields:', ...errors.map(error => `  - ${error}`),
    'Remediation: edit AGENTS.md with concrete decisions in this structure; angle-bracket examples are not valid decisions.',
    `Recheck: ${recheck}`,
  ].join('\n');
}

export function validateCritiqueReport(markdown, { allowDegraded = false, tier = null } = {}) {
  const text = String(markdown ?? '');
  const problems = [];
  const isDegraded = /(?:^|\n)⚠️?\s*DEGRADED:\s*single-context/i.test(text);
  const isDualAgent = /(?:^|\n)Method:\s*dual-agent/i.test(text);
  if (!isDualAgent && !isDegraded) {
    problems.push('missing provenance line ("Method: dual-agent (...)" or "⚠️ DEGRADED: single-context (<reason>)")');
  } else if (isDegraded && !allowDegraded) {
    problems.push('single-context critique cannot certify quality without an independent blind reviewer subagent (run dual-agent Assessment A + B, or pass --allow-degraded for offline single-agent fallback)');
  } else if (isDegraded && /\b(?:9\d|100)%\s*[—-]\s*Excellent\b|\bExcellent\b/i.test(text)) {
    problems.push('single-context critique may not self-certify as "Excellent" without an independent reviewer');
  }
  const hasNielsenTable = /\|\s*Heuristic\s*\|/i.test(text);
  const hasFeelTable = /\|\s*(?:Feel\s+axis|Spatial\s*(?:&|and)\s*kinetic\s+axis|Kinetic\s+axis|Studio\s+axis)\s*\|/i.test(text);
  if (tier === 'impression') {
    if (!hasFeelTable && !hasNielsenTable) {
      problems.push('missing Studio Spatial & Kinetic Feel Check table (| # | Feel axis | Verdict | ... |)');
    }
  } else if (!hasNielsenTable) {
    problems.push('missing Nielsen heuristic scoring table (| # | Heuristic | Score | ... |)');
  }
  if (!/specificity/i.test(text)) {
    problems.push('missing design specificity verdict');
  }
  if (tier !== 'impression' && !/cognitive[\s-]+load/i.test(text)) {
    problems.push('missing cognitive-load assessment');
  }
  if (!/persona/i.test(text)) {
    problems.push('missing persona red flags check');
  }
  if (!/Questions skipped:\s*\S+|\?\s*$/m.test(text)) {
    problems.push('missing closing questions or "Questions skipped: <n> priority issues" line');
  }
  return problems;
}

function main() {
  const args = process.argv.slice(2);
  const baseIndex = args.indexOf('--base');
  const base = baseIndex >= 0 ? args[baseIndex + 1] : 'HEAD';
  if (!base || base.startsWith('-')) throw new Error('--base requires a Git revision.');
  const git = (...gitArgs) => execFileSync('git', gitArgs, { encoding: 'utf8' }).split('\0').filter(Boolean);
  const agentsMd = existsSync('AGENTS.md') ? readFileSync('AGENTS.md', 'utf8') : '';
  const recordErrors = validateRecord(agentsMd);
  // Any --require-* flag asks for that check whatever changed: without this, a fresh site with no
  // visual change passed --require-references through the changed-files shortcut below.
  if (args.includes('--changed') && !args.some(arg => arg.startsWith('--require-'))) {
    let gitReady = true;
    try { execFileSync('git', ['rev-parse', '--verify', base], { stdio: 'pipe' }); }
    catch (error) {
      if (baseIndex >= 0) throw error;
      gitReady = false;
    }
    const walk = directory => existsSync(directory) ? readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
      const file = join(directory, entry.name).replaceAll('\\', '/');
      if (entry.isSymbolicLink()) throw new Error('Visual source may not be symlinked: ' + file);
      return entry.isDirectory() ? walk(file) : [file];
    }) : [];
    // Fresh generated projects have no Git history yet. Check every visual file
    // against exact starter exceptions rather than silently skipping the gate.
    // Without a valid record, a diff against the base only sees work that is not committed
    // (or not in this push) yet: committed client pages then pass unchecked. Check every
    // tracked visual file against the exact exceptions until a record exists.
    const wholeTree = gitReady && recordErrors.length > 0;
    const emptyTree = wholeTree ? execFileSync('git', ['hash-object', '-t', 'tree', '--stdin'], { input: '', encoding: 'utf8' }).trim() : null;
    const changed = [...new Set(gitReady ? [
      ...git('diff', '--relative', '--name-only', '-z', base, '--', '.'),
      ...(wholeTree ? git('diff', '--relative', '--name-only', '-z', emptyTree, '--', '.') : []),
      ...git('ls-files', '--others', '--exclude-standard', '-z', '--', '.'),
    ] : [...walk('src'), ...walk('public')])].filter(isVisualPath);
    if (!changed.length) { console.log('Art direction gate: no visual source changes.'); return; }
    const exceptionsPath = 'audit/design-gate-exceptions.json';
    const exceptions = existsSync(exceptionsPath) ? JSON.parse(readFileSync(exceptionsPath, 'utf8')) : [];
    const uncovered = changed.filter(file => {
      if (existsSync(file)) return !matchesException(file, readFileSync(file), exceptions);
      try {
        const previous = execFileSync('git', ['show', `${base}:${file}`], { encoding: 'utf8' });
        return !matchesDeletionException(file, previous, exceptions);
      } catch { return true; }
    });
    if (!uncovered.length) { console.log('Art direction gate: exact infrastructure exceptions cover these changes.'); return; }
    console.log(`Art direction gate: checking record for ${uncovered.join(', ')}`);
  }
  const css = existsSync('src/styles/global.css') ? readFileSync('src/styles/global.css', 'utf8') : null;
  const errors = [...recordErrors, ...validateCssAlignment(agentsMd, css)];
  if (args.some(arg => arg.startsWith('--require-'))) errors.push(...validateRecordDecided(agentsMd));
  // A new direction (Stage 4) needs judged references; a record that names the file keeps it valid.
  const requireRefs = args.includes('--require-references');
  const namesReferences = /^\s*- \*\*References:\*\*[ \t]*\S/m.test(agentsMd);
  const tactile = Boolean(tactileLane(agentsMd));
  const declaredWorld = hasWorldBlock(agentsMd);
  const worldExpected = declaredWorld || tactile;
  const recordedTierEarly = motionTier(agentsMd);
  if (requireRefs || namesReferences) {
    if (!existsSync(REFERENCES_FILE)) errors.push(`Reference research is missing: write ${REFERENCES_FILE} (site-art-direction/references/reference-research.md).`);
    else {
      const capturedImages = dir => {
        if (!existsSync(dir)) return 0;
        try {
          if (!statSync(dir).isDirectory()) return /\.(png|jpe?g|webp|avif)$/i.test(dir) ? 1 : 0;
        } catch { return 0; }
        return readdirSync(dir, { recursive: true }).filter(name => /\.(png|jpe?g|webp|avif)$/i.test(String(name))).length;
      };
      const text = readFileSync(REFERENCES_FILE, 'utf8');
      // Before Stage 5 (no --require-comparison and no comparison table yet) the concept bar is reported, not failed.
      const deferBar = !args.includes('--require-comparison') && !/^###\s+Built against the references\s*$/m.test(text);
      const notes = [];
      errors.push(...validateReferences(text, {
        capturedImages,
        exists: existsSync,
        readFile: (file) => readFileSync(file, 'utf8'),
        deferBar,
        notes,
        tier: recordedTierEarly,
        requireMeasured: requireRefs,
        requireKineticBenchmark: requireRefs && recordedTierEarly === 'impression',
      }).map(error => `${REFERENCES_FILE}: ${error}`));
      for (const note of notes) console.log(note.startsWith('Advisory:') ? note : `Concept bar, enforced at Stage 5 (--require-comparison): ${note}`);
    }
    // The same new direction writes its anti-template decisions and, for tactile lanes, builds its World.
    errors.push(...validateWorld(agentsMd, { requireWorld: requireRefs && tactile }).map(error => `AGENTS.md: ${error}`));
  } else if (recordedTierEarly === 'impression' && !existsSync(REFERENCES_FILE)) {
    errors.push(`AGENTS.md: Motion Tier: impression requires judged reference benchmarks in ${REFERENCES_FILE} (including at least one live kinetic showcase benchmark); add "- **References:** ${REFERENCES_FILE}" and verify with --require-references.`);
  }
  // Motion Tier is required at Stage 4 (--require-references) and validated whenever present; Layout Grid and Header are validated whenever present.
  // Any record declaring a World block (and tactile lanes at Stage 4) must back it with verified Sources and faces.md.
  errors.push(...validateMotionTier(agentsMd, { required: requireRefs }).map(error => `AGENTS.md: ${error}`));
  errors.push(...validateLayoutGrid(agentsMd, { required: false }).map(error => `AGENTS.md: ${error}`));
  errors.push(...validateHeader(agentsMd, { required: false }).map(error => `AGENTS.md: ${error}`));
  errors.push(...validateSources(agentsMd, { required: declaredWorld || (requireRefs && worldExpected), exists: existsSync }).map(error => `AGENTS.md: ${error}`));
  errors.push(...validateFaces(agentsMd, { required: requireRefs && worldExpected, facesText: existsSync(FACES_FILE) ? readFileSync(FACES_FILE, 'utf8') : null }).map(error => `AGENTS.md: ${error}`));
  const requireWhy = args.includes('--strict-rationale');
  errors.push(...validateSettledTreatments(agentsMd, { exists: existsSync, readFile: file => readFileSync(file, 'utf8'), requireWhy }).map(error => (error.startsWith(SETTLED_DIR) ? error : `AGENTS.md: ${error}`)));
  if (!requireWhy) {
    for (const w of settledExemplarWarnings(agentsMd, { exists: existsSync, readFile: file => readFileSync(file, 'utf8') })) {
      console.log(`Advisory: ${w}`);
    }
  }
  if (requireRefs && worldExpected) {
    const citedWorld = (worldSources(agentsMd) ?? []).some(file => file.startsWith(WORLD_SOURCES_DIR));
    const hasContactSheet = existsSync('audit/world') && readdirSync('audit/world').some(name => /^search-.*\.png$/i.test(name));
    if (citedWorld && !hasContactSheet) {
      console.log('Advisory: no contact sheet (audit/world/search-*.png) found; use "npm run design:world -- search" contact sheets to pick world objects by eye before downloading.');
    }
  }
  // Stage 5: the built pages compared with the references; a file that has the table keeps it valid.
  const recordedTier = motionTier(agentsMd);
  const referencesText = existsSync(REFERENCES_FILE) ? readFileSync(REFERENCES_FILE, 'utf8') : '';
  if (args.includes('--require-comparison') || /^###\s+Built against the references\s*$/m.test(referencesText)) {
    errors.push(...validateComparison(referencesText, { exists: existsSync, tier: recordedTier }).map(error => `${REFERENCES_FILE}: ${error}`));
  }
  // Stage 5 too: what each text does when it is longer. Asked for at the gate; a file that has the table
  // keeps it valid. A site that passed Stage 5 before this table existed is not asked for it again.
  if (args.includes('--require-comparison') || /^###\s+Texts that can be longer\s*$/mi.test(referencesText)) {
    errors.push(...validateTextOutcomes(referencesText, { pages: comparisonPages(referencesText) }).map(error => `${REFERENCES_FILE}: ${error}`));
  }
  // Stage 5 critique pass: when requested with --require-critique, verify audit/critique/<slug>.md exists
  // and follows the design-critique.md structure for each representative route in the comparison table
  // (or audit/critique/home.md when none is listed).
  if (args.includes('--require-critique')) {
    const allowDegraded = args.includes('--allow-degraded');
    const pages = comparisonPages(referencesText);
    const expected = pages.length ? pages : ['/'];
    for (const route of expected) {
      const slug = route.replace(/^\/+|\/+$/g, '').replace(/[^A-Za-z0-9]+/g, '-') || 'home';
      const critiquePath = join('audit', 'critique', `${slug}.md`);
      if (!existsSync(critiquePath)) {
        errors.push(`Critique report is missing for ${route}: write ${critiquePath} (new-site-workflow/references/design-critique.md).`);
      } else {
        for (const issue of validateCritiqueReport(readFileSync(critiquePath, 'utf8'), { allowDegraded, tier: recordedTier })) {
          errors.push(`${critiquePath}: ${issue} (new-site-workflow/references/design-critique.md).`);
        }
      }
    }
  }
  const recheckFlags = requireRefs ? '--require-record --require-references' : '--require-record';
  if (recordErrors.length) { console.error(formatRecordDiagnostics(agentsMd, errors, { recheck: `npm run check:art-direction -- ${recheckFlags}` })); process.exitCode = 1; }
  else if (errors.length) {
    console.error(['Art direction gate: FAIL', ...errors.map(error => `  - ${error}`), `Recheck: npm run check:art-direction -- ${recheckFlags}`].join('\n'));
    process.exitCode = 1;
  }
  else {
    console.log('Art direction record is structurally valid.');
    if (args.includes('--require-comparison') && !args.includes('--require-critique')) console.log('👉 Next Step (Stage 5, then 6): the dual-assessment design critique of each representative page, then the full route set (new-site-workflow/references/design-critique.md), and verify with --require-critique.');
    else console.log('👉 Next Step (Stage 4.5): Audit tokens with npm run design:tokens, calibrate building blocks on /_styleguide, and record findings in audit/component-calibration.md before implementing pages.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
