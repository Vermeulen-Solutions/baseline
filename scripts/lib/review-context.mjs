import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

export const DEFAULT_SECTION_SUGGESTIONS = Object.freeze([
  'Editorial band',
  'Feature split',
  'Index / List',
  'Gallery',
  'Proof',
  'Schedule / Facts',
  'Process',
  'Team',
  'Contact',
  'Custom',
]);

const ASSET_CONTENT_TYPES = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
});

const ALLOWED_ASSET_ROOTS = Object.freeze(['audit/settled', 'audit/references']);

function stripFences(markdown) {
  let fence = null;
  return String(markdown ?? '')
    .split(/\r?\n/)
    .filter((line) => {
      const marker = line.match(/^\s*(`{3,}|~{3,})/);
      if (marker) {
        if (!fence) fence = marker[1];
        else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
        return false;
      }
      return !fence;
    })
    .join('\n');
}

function readTextIfExists(filePath) {
  try {
    if (!existsSync(filePath)) return null;
    return readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

function recordLines(markdown) {
  const prose = stripFences(markdown);
  const live = prose
    .split(/^(?=## )/m)
    .filter((part) => !/^## (?:Superseded|Previous)\b/i.test(part))
    .join('');
  const match = live.match(/^## Art Direction Record\s*\r?$/m);
  if (!match) return [];
  const start = match.index + match[0].length;
  const body = live.slice(start).split(/^## /m)[0];
  return body.split(/\r?\n/);
}

function scalarField(lines, name) {
  const re = new RegExp(`^\\s*- \\*\\*${name}:\\*\\*[ \\t]*(.*)$`);
  const found = lines.find((line) => re.test(line));
  if (!found) return '';
  return found.replace(re, '$1').trim();
}

function blockItems(lines, name) {
  const re = new RegExp(`^\\s*- \\*\\*${name}:\\*\\*[ \\t]*(.*)$`);
  const at = lines.findIndex((line) => re.test(line));
  if (at < 0) return [];
  const out = [];
  const inline = lines[at].replace(re, '$1').trim();
  if (inline) out.push(inline);
  for (const line of lines.slice(at + 1)) {
    if (/^\s*- \*\*/.test(line) || !/^\s+- /.test(line)) break;
    const item = line.replace(/^\s+- /, '').trim();
    if (item) out.push(item);
  }
  return out;
}

function cleanFontName(raw) {
  if (!raw) return '';
  return String(raw)
    .replace(/["'`*]/g, '')
    .replace(/\s+Variable\s*$/i, '')
    .trim();
}

function parseTypography(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return { raw: '', display: '', body: '', utility: '' };
  const display = cleanFontName(text.match(/\bDisplay:\s*([^,(;\[]+)/i)?.[1] ?? '');
  const body = cleanFontName(text.match(/\bBody:\s*([^,(;\[]+)/i)?.[1] ?? '');
  const utilityMatch = text.match(/(?<!\b(?:no|without|pas de|sans|aucune?)\s+)\b(?:Utility|Mono|Labels?|Third(?: voice)?):\s*([^,(;\[]+)/i);
  const utilityCandidate = cleanFontName(utilityMatch?.[1] ?? '');
  const utility = utilityCandidate && !/^(?:none|no|aucune?)\b/i.test(utilityCandidate) && utilityCandidate.toLowerCase() !== body.toLowerCase()
    ? utilityCandidate
    : '';
  return { raw: text, display, body, utility };
}

function extractContextImagePaths(text, projectRoot, allowedPrefix) {
  const found = [];
  const add = (candidate) => {
    const normalized = String(candidate ?? '').trim().replaceAll('\\', '/').replace(/^\.\//, '');
    if (!normalized.startsWith(allowedPrefix)) return;
    const ext = path.extname(normalized).toLowerCase();
    if (!ASSET_CONTENT_TYPES[ext]) return;
    if (found.includes(normalized)) return;
    if (resolveContextAsset(projectRoot, normalized)) found.push(normalized);
  };
  for (const m of String(text ?? '').matchAll(/`([^`\s]+)`/g)) add(m[1]);
  const slash = String(text ?? '').replaceAll('\\', '/');
  const bare = new RegExp(`(?:^|[\\s(,;:>→—–-])((?:\\.\\/)?${allowedPrefix.replace('/', '\\/')}[^\\s\`),;]+\\.(?:png|jpe?g|webp|avif|gif|svg))`, 'gi');
  for (const m of slash.matchAll(bare)) add(m[1]);
  return found;
}

function parseSettledExemplar(projectRoot, exemplarPath) {
  const normalized = String(exemplarPath ?? '').replaceAll('\\', '/').replace(/^\.\//, '');
  if (!normalized.startsWith('audit/settled/') || !normalized.endsWith('.md')) return null;
  const fullPath = path.resolve(projectRoot, normalized);
  const settledRoot = path.resolve(projectRoot, 'audit/settled');
  if (!fullPath.startsWith(settledRoot + path.sep)) return null;
  const content = readTextIfExists(fullPath);
  if (!content) return null;
  const prose = stripFences(content);
  const field = (name) => (prose.match(new RegExp(`^\\s*- (?:\\*\\*)?${name}:(?:\\*\\*)?[ \\t]*(.*)$`, 'mi'))?.[1] ?? '').trim();
  const heading = prose.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? '';
  const avoidRaw = field('Avoid');
  const doImages = extractContextImagePaths(field('Do'), projectRoot, 'audit/settled/');
  const avoidImages = extractContextImagePaths(avoidRaw, projectRoot, 'audit/settled/');
  const avoidNote = avoidRaw
    .replace(/`[^`]+`/g, '')
    .replace(/(?:^|\s)audit\/settled\/[^\s,;]+/gi, '')
    .replace(/^[\s—–:-]+/, '')
    .trim();
  return {
    title: heading.replace(/^Settled:\s*/i, ''),
    source: field('Source'),
    why: field('Why') || field('Intent'),
    tokens: field('Tokens'),
    doImages,
    avoidImages,
    avoidNote,
  };
}

function parseDecisions(items) {
  return items.map((raw) => {
    const match = raw.match(/^(?:([A-Za-z0-9 &/-]{2,40})\.\s*)?Easy:\s*(.+?)\s+Ours:\s*(.+)$/i);
    if (!match) return { category: '', easy: '', ours: '', raw };
    return {
      category: (match[1] ?? '').trim(),
      easy: match[2].trim().replace(/\.$/, ''),
      ours: match[3].trim(),
      raw,
    };
  });
}

function parseWorld(items) {
  if (!items.length) return null;
  const findPart = (name) => {
    const prefix = `${name.toLowerCase()}:`;
    const found = items.find((item) => item.toLowerCase().startsWith(prefix));
    return found ? found.slice(prefix.length).trim() : '';
  };
  const splitList = (val) => val
    .split(/[;,]/)
    .map((part) => part.replace(/\([^)]*\)/g, '').replace(/`[^`]*`/g, '').trim())
    .filter((part) => part.length >= 2 && part.length <= 60);
  const inventoryRaw = findPart('Inventory');
  const objectsRaw = findPart('Objects');
  const surfacesRaw = findPart('Surfaces');
  const motionRaw = findPart('Motion');
  return {
    sourceObject: findPart('Source object'),
    inventory: inventoryRaw ? splitList(inventoryRaw) : [],
    objects: objectsRaw ? splitList(objectsRaw) : [],
    surfaces: surfacesRaw,
    motion: motionRaw,
  };
}

function parseAssumptions(productMd) {
  if (!productMd) return [];
  const prose = stripFences(productMd);
  const match = prose.match(/^##\s+Assumptions\s*\r?$/mi);
  if (!match) return [];
  const body = prose.slice(match.index + match[0].length).split(/^## /m)[0];
  const out = [];
  for (const line of body.split(/\r?\n/)) {
    const item = line.match(/^\s*[-*]\s+(.+)$/)?.[1]?.trim();
    if (!item) continue;
    const isGuess = /\[guess\]/i.test(item.replace(/`[^`]*`/g, ' '));
    out.push({
      text: item.replace(/\s*\[guess\]\s*/gi, ' ').replace(/\s+/g, ' ').trim(),
      isGuess,
    });
  }
  return out;
}

function parseFaces(facesMd) {
  if (!facesMd) return [];
  const seen = new Set();
  const out = [];
  for (const match of String(facesMd).matchAll(/^- (.+?)\s+\(`([a-z0-9-]+)`\):\s*(.*)$/gm)) {
    const family = cleanFontName(match[1]);
    const slug = match[2].trim();
    const note = match[3].trim();
    if (!family || seen.has(family.toLowerCase())) continue;
    seen.add(family.toLowerCase());
    out.push({ family, slug, note });
  }
  return out;
}

function parseReferences(referencesMd, projectRoot) {
  if (!referencesMd) return [];
  const prose = stripFences(referencesMd);
  const start = prose.search(/^###\s+Selected\s*$/mi);
  const block = start >= 0 ? prose.slice(start).split(/\r?\n/).slice(1).join('\n').split(/^###\s+/m)[0] : prose;
  const rows = [];
  for (const line of block.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length < 2) continue;
    if (cells.every((c) => /^[-: ]+$/.test(c))) continue;
    if (/^(?:id|name|reference|candidate|site)$/i.test(cells[0])) continue;
    const images = extractContextImagePaths(line, projectRoot, 'audit/references/');
    const label = cells[0].replace(/[*`]/g, '').trim();
    const note = cells.slice(1).filter((c) => c && !/^https?:\/\//i.test(c) && !/audit\/references\//i.test(c)).slice(0, 2).join(' · ').slice(0, 160);
    if (label) rows.push({ label, note, images });
  }
  return rows.slice(0, 8);
}

function toChipLabel(raw) {
  const cleaned = String(raw ?? '')
    .replace(/^[-*•\d.)\s]+/, '')
    .replace(/\s*[:—–-]\s+.*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 2 || cleaned.length > 40) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function isBannedByRecord(label, antiPatterns, governingIdea) {
  const hay = `${antiPatterns.join(' ')} ${governingIdea}`.toLowerCase();
  const l = label.toLowerCase();
  if (/faq/i.test(l) && /\bno\s+faq|\bforbids?[^.;]*faq|\banti[^.;]*faq/i.test(hay)) return true;
  if (/pricing/i.test(l) && /\bno\s+pricing|\bforbids?[^.;]*pricing/i.test(hay)) return true;
  if (/testimonial/i.test(l) && /\bno\s+testimonial|\bforbids?[^.;]*testimonial/i.test(hay)) return true;
  if (/gallery/i.test(l) && /\bno\s+gallery|\bforbids?[^.;]*gallery/i.test(hay)) return true;
  if (/feature split/i.test(l) && /\bno\s+50\/50|\bforbids?[^.;]*split/i.test(hay)) return true;
  return false;
}

function buildSectionSuggestions(world, antiPatterns, governingIdea) {
  const out = [];
  const seen = new Set();
  const add = (label, source) => {
    const clean = toChipLabel(label);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    if (source === 'default' && isBannedByRecord(clean, antiPatterns, governingIdea)) return;
    seen.add(key);
    out.push({ label: clean, source });
  };
  if (world) {
    for (const item of [...world.inventory, ...world.objects]) {
      if (out.length >= 8) break;
      add(item, 'world');
    }
  }
  for (const fallback of DEFAULT_SECTION_SUGGESTIONS) {
    add(fallback, 'default');
  }
  return out;
}

function buildFontOptions(typography, faces) {
  const out = [{ id: '', label: 'Keep site fonts', display: '', body: '', source: 'site' }];
  const seen = new Set();
  const bodyFallback = typography.body ? `"${typography.body}", system-ui, sans-serif` : '';
  if (typography.display) {
    const key = `${typography.display}|${typography.body}`.toLowerCase();
    seen.add(key);
    out.push({
      id: 'site-record',
      label: typography.body ? `Record: ${typography.display} + ${typography.body}` : `Record: ${typography.display}`,
      display: `"${typography.display}", Georgia, serif`,
      body: bodyFallback,
      source: 'record',
    });
  }
  for (const face of faces) {
    const key = `${face.family}|${typography.body}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `face:${face.slug}`,
      label: typography.body ? `${face.family} + ${typography.body}` : face.family,
      display: `"${face.family}", system-ui, sans-serif`,
      body: bodyFallback,
      source: 'faces',
    });
  }
  return out;
}

/**
 * Safely resolves an image asset under `audit/settled/` or `audit/references/` inside `projectRoot`.
 * Rejects traversal, symlink escape, and non-image extensions.
 */
export function resolveContextAsset(projectRoot, rawRelPath) {
  const rel = String(rawRelPath ?? '').trim().replaceAll('\\', '/').replace(/^\/+/, '');
  if (!rel || rel.includes('\0') || rel.includes('..')) return null;
  const matchedRoot = ALLOWED_ASSET_ROOTS.find((prefix) => rel === prefix || rel.startsWith(`${prefix}/`));
  if (!matchedRoot) return null;
  const ext = path.extname(rel).toLowerCase();
  const contentType = ASSET_CONTENT_TYPES[ext];
  if (!contentType) return null;
  const resolvedRoot = path.resolve(projectRoot);
  const allowedDir = path.resolve(resolvedRoot, matchedRoot);
  const target = path.resolve(resolvedRoot, rel);
  if (!target.startsWith(allowedDir + path.sep)) return null;
  if (!existsSync(target)) return null;
  try {
    const realAllowed = realpathSync(allowedDir);
    const realTarget = realpathSync(target);
    if (!realTarget.startsWith(realAllowed + path.sep)) return null;
    if (!statSync(realTarget).isFile()) return null;
    return { filePath: realTarget, contentType, relPath: rel };
  } catch {
    return null;
  }
}

/**
 * Reads the site's design harness context from AGENTS.md, PRODUCT.md, audit/settled/,
 * audit/world/faces.md, and audit/references/references.md for Studio Shell display.
 */
export function readReviewContext(projectRoot = process.cwd()) {
  const root = path.resolve(projectRoot);
  const agentsMd = readTextIfExists(path.join(root, 'AGENTS.md'));
  const productMd = readTextIfExists(path.join(root, 'PRODUCT.md'));
  const facesMd = readTextIfExists(path.join(root, 'audit', 'world', 'faces.md'));
  const referencesMd = readTextIfExists(path.join(root, 'audit', 'references', 'references.md'));

  const lines = agentsMd ? recordLines(agentsMd) : [];
  const present = lines.length > 0;
  const isLaneStub = lines.some((line) => /<!--\s*art-direction-record:\s*lane defaults\b/i.test(line));
  const typography = parseTypography(scalarField(lines, 'Typography Pairing'));
  const physicsItems = blockItems(lines, 'Token Physics');
  const physicsValue = (key) => {
    const re = new RegExp(`^${key}:\\s*(.*)$`, 'i');
    const found = physicsItems.find((item) => re.test(item));
    return found ? found.replace(re, '$1').trim() : '';
  };
  const antiPatterns = scalarField(lines, 'Site Anti-Patterns')
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean);
  const decisions = parseDecisions(blockItems(lines, 'Decisions'));
  const world = parseWorld(blockItems(lines, 'World'));
  const settledItems = blockItems(lines, 'Settled Treatments');
  const settled = settledItems.map((text) => {
    const mdMatch = text.match(/`?((?:\.\/)?audit\/settled\/[^\s`),;]+\.md)`?/i);
    const exemplarPath = mdMatch ? mdMatch[1].replace(/^\.\//, '') : '';
    const exemplar = exemplarPath ? parseSettledExemplar(root, exemplarPath) : null;
    return {
      text,
      exemplarPath,
      ...(exemplar ?? { title: '', source: '', why: '', tokens: '', doImages: [], avoidImages: [], avoidNote: '' }),
    };
  });

  const governingIdea = scalarField(lines, 'Governing Idea');
  const faces = parseFaces(facesMd);
  const assumptions = parseAssumptions(productMd);
  const references = parseReferences(referencesMd, root);
  const sectionSuggestions = buildSectionSuggestions(world, antiPatterns, governingIdea);
  const fontOptions = buildFontOptions(typography, faces);

  return {
    present,
    isLaneStub,
    record: {
      lane: scalarField(lines, 'Aesthetic Lane'),
      metaphor: scalarField(lines, 'Narrative Metaphor'),
      governingIdea,
      signatureMoments: scalarField(lines, 'Signature Moments'),
      motionTier: scalarField(lines, 'Motion Tier'),
      layoutGrid: scalarField(lines, 'Layout Grid'),
      header: scalarField(lines, 'Header'),
      typography,
      tokenPhysics: {
        canvas: physicsValue('Canvas'),
        action: physicsValue('Action/Accent'),
        borders: physicsValue('Borders'),
        density: physicsValue('Spatial Density'),
      },
      antiPatterns,
      decisions,
      world,
      settled,
    },
    assumptions,
    faces,
    references,
    sectionSuggestions,
    fontOptions,
  };
}
