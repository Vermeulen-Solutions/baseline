import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import { groundScopes, resolveColorVar } from './design-system-color.mjs';

export const DEFAULT_SECTION_SUGGESTIONS = Object.freeze([
  'Editorial band',
  'Feature split',
  'Index / List',
  'Gallery',
  'Pricing',
  'Reviews / Proof',
  'FAQ',
  'Call to action',
  'Comparison',
  'Metrics / Facts',
  'Schedule / Facts',
  'Process',
  'Team',
  'Contact',
  'Custom',
]);

export const SCALE_TOKEN_NAMES = Object.freeze({
  spacing: Object.freeze([
    '--spacing-3xs',
    '--spacing-2xs',
    '--spacing-xs',
    '--spacing-s',
    '--spacing-m',
    '--spacing-l',
    '--spacing-xl',
    '--spacing-2xl',
    '--spacing-3xl',
    '--spacing-content',
    '--spacing-grid',
    '--spacing-section',
  ]),
  text: Object.freeze([
    '--text-step--1',
    '--text-step-0',
    '--text-step-1',
    '--text-step-2',
    '--text-step-3',
    '--text-step-4',
    '--text-step-5',
  ]),
  radius: Object.freeze([
    '--radius-control',
    '--radius-card',
    '--radius-pill',
  ]),
});

/**
 * Finds the nearest measured CSS token (by rendered px) from a candidate list.
 * Ties break deterministically in candidate order. Returns null on empty/invalid input.
 */
export function findNearestToken(valuePx, candidates) {
  const num = Number(valuePx);
  if (!Number.isFinite(num) || num < 0 || !Array.isArray(candidates) || !candidates.length) return null;
  let best = null;
  let bestDist = Infinity;
  for (const item of candidates) {
    if (!item || typeof item.name !== 'string' || !/^--[a-zA-Z0-9_-]{1,64}$/.test(item.name)) continue;
    const px = Number(item.px);
    if (!Number.isFinite(px) || px < 0) continue;
    const dist = Math.abs(px - num);
    if (dist < bestDist) {
      bestDist = dist;
      best = {
        name: item.name,
        px: Math.round(px * 100) / 100,
        delta: Math.round((num - px) * 100) / 100,
        exact: dist < 0.5,
      };
    }
  }
  return best;
}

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

export const ASSUMPTION_TEXT_MAX = 500;

export function hasGuessOutsideCode(raw) {
  return /\[guess\]/i.test(String(raw ?? '').replace(/`[^`]*`/g, ' '));
}

export function stripGuessOutsideCode(raw) {
  return String(raw ?? '').replace(/`[^`]*`|\s*\[guess\]\s*:?\s*/gi, (m) => (m.startsWith('`') ? m : ' '));
}

export function normalizeAssumptionText(raw) {
  const cleaned = stripGuessOutsideCode(raw)
    .replace(/[\r\n\t\x00-\x1f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, ASSUMPTION_TEXT_MAX);
}

function stripCommentsAndFences(markdown) {
  return stripFences(markdown).replace(/<!--[\s\S]*?-->/g, '');
}

function extractH2Body(prose, headingPattern) {
  const match = prose.match(new RegExp(`^##\\s+${headingPattern}\\s*\\r?$`, 'mi'));
  if (!match) return '';
  return prose.slice(match.index + match[0].length).split(/^## /m)[0];
}

function isTemplatePlaceholder(raw) {
  const s = String(raw ?? '').trim();
  return !s || /^\[[^\]\n]+\]$/.test(s);
}

function splitMarkdownTableRow(line) {
  const trimmed = String(line ?? '').trim();
  if (!trimmed.startsWith('|')) return null;
  let inner = trimmed.slice(1);
  if (inner.endsWith('|') && !inner.endsWith('\\|')) inner = inner.slice(0, -1);
  const cells = [];
  let cur = '';
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === '\\' && inner[i + 1] === '|') {
      cur += '|';
      i += 1;
    } else if (inner[i] === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += inner[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isSeparatorRow(cells) {
  return Array.isArray(cells)
    && cells.length >= 2
    && cells.every((c) => /^:?-{2,}:?$/.test(c) || c === '')
    && cells.some((c) => /-{2,}/.test(c));
}

function extractTableDataRows(body, minCols) {
  const lines = body.split(/\r?\n/);
  const parsed = lines.map((line) => splitMarkdownTableRow(line));
  const out = [];
  for (let i = 0; i < parsed.length; i++) {
    const cells = parsed[i];
    if (!cells || cells.length < minCols) continue;
    if (isSeparatorRow(cells)) continue;
    // Skip the header row immediately above a Markdown table separator line
    if (parsed[i + 1] && isSeparatorRow(parsed[i + 1])) continue;
    out.push(cells);
  }
  return out;
}

function parseAssumptions(productMd) {
  if (!productMd) return [];
  const prose = stripCommentsAndFences(productMd);
  const body = extractH2Body(prose, 'Assumptions');
  if (!body) return [];
  const lines = body.split(/\r?\n/);
  const out = [];
  const seen = new Set();
  for (let i = 0; i < lines.length; i++) {
    const first = lines[i].match(/^\s*[-*]\s+(.+)$/)?.[1]?.trim();
    if (!first) continue;
    const parts = [first];
    while (i + 1 < lines.length && /^\s{2,}(?![-*+]\s|\d+\.\s|#)\S/.test(lines[i + 1])) {
      i += 1;
      parts.push(lines[i].trim());
    }
    const item = parts.join(' ');
    const isGuess = hasGuessOutsideCode(item);
    const text = isGuess
      ? normalizeAssumptionText(item)
      : item.replace(/[\r\n\t\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, ASSUMPTION_TEXT_MAX);
    if (isTemplatePlaceholder(text)) continue;
    const dedupeKey = `${isGuess ? 'g' : 'c'}|${text.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push({ text, isGuess });
  }
  return out;
}

function parseDeferredScope(productMd) {
  if (!productMd) return [];
  const prose = stripCommentsAndFences(productMd);
  const body = extractH2Body(prose, 'Capabilities\\s+(?:and|&)\\s+Constraints');
  if (!body) return [];
  const out = [];
  const seen = new Set();
  const pushItem = (raw) => {
    const cleaned = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (isTemplatePlaceholder(cleaned) || /^(?:none|n\/a|—|-)$/i.test(cleaned)) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(cleaned);
  };
  const lines = body.split(/\r?\n/);
  let inNestedBullet = false;
  let inSubheading = false;
  for (const line of lines) {
    if (/^###\s+/.test(line)) {
      inNestedBullet = false;
      inSubheading = /^###\s+(?:Deferred\s+or\s+excluded|Deferred|Excluded|Out\s+of\s+scope)\s*$/i.test(line);
      continue;
    }
    const labelMatch = line.match(/^\s*[-*]\s+(?:\*\*)?(?:Deferred\s+or\s+excluded|Deferred|Excluded|Out\s+of\s+scope)\s*(?::\*\*|\*\*:|:)\s*(.*)$/i);
    if (labelMatch) {
      inNestedBullet = true;
      inSubheading = false;
      const inline = labelMatch[1].trim();
      if (inline && !isTemplatePlaceholder(inline)) {
        for (const part of inline.split(';')) pushItem(part);
      }
      continue;
    }
    if (inNestedBullet) {
      const sub = line.match(/^\s{2,}[-*]\s+(.+)$/)?.[1];
      if (sub) {
        pushItem(sub);
        continue;
      }
      if (line.trim() !== '') inNestedBullet = false;
    }
    if (inSubheading) {
      const item = line.match(/^\s*[-*]\s+(.+)$/)?.[1];
      if (item) pushItem(item);
    }
  }
  return out.slice(0, 12);
}

function classifyEvidenceConfidence(status, source, claim) {
  const st = String(status ?? '');
  const src = String(source ?? '');
  if (/\b(?:restricted|private[- ]only|internal[- ]only|internal only|confidential|nda|expired|do not publish|do not quote|prohibited|anonymous)\b/i.test(st)) {
    return 'restricted';
  }
  if (
    /\b(?:draft|unknown|missing|unverified|unapproved|unconfirmed|pending|assumed|guess|tbd|gap|not\s+(?:verified|approved|confirmed|permitted|supplied|published|sourced)|no\s+(?:evidence|source|proof|testimonials?|quotes?|consent|permission))\b/i.test(st)
    || /\bdo not fabricate\b/i.test(st)
    || hasGuessOutsideCode(claim)
  ) {
    return 'unverified';
  }
  if (/\b(?:approved|verified|confirmed|supplied|permitted|published|factual|sourced)\b/i.test(st)) return 'backed';
  if (!st && src && !/\b(?:unknown|missing|none|tbd|n\/a|no\s+source|unsourced|unverified)\b/i.test(src)) return 'backed';
  return 'unverified';
}

function parseEvidence(productMd) {
  const empty = { items: [], summary: { total: 0, backed: 0, unverified: 0, restricted: 0 } };
  if (!productMd) return empty;
  const prose = stripCommentsAndFences(productMd);
  const body = extractH2Body(prose, 'Evidence\\s+on\\s+Hand');
  if (!body) return empty;
  const items = [];
  for (const cells of extractTableDataRows(body, 2)) {
    const rawClaim = cells[0].replace(/[*`]/g, '').trim();
    if (/^(?:claim(?:\s+or\s+material)?|material|evidence)$/i.test(rawClaim)) continue;
    if (isTemplatePlaceholder(rawClaim)) continue;
    const source = isTemplatePlaceholder(cells[1]) ? '' : cells[1].replace(/[*`]/g, '').trim();
    const status = isTemplatePlaceholder(cells[2]) ? '' : (cells[2] ?? '').replace(/[*`]/g, '').trim();
    const placement = isTemplatePlaceholder(cells[4]) ? '' : (cells[4] ?? '').replace(/[*`]/g, '').trim();
    const confidence = classifyEvidenceConfidence(status, source, rawClaim);
    items.push({
      claim: stripGuessOutsideCode(rawClaim).replace(/\s+/g, ' ').trim().slice(0, 180),
      source: source.slice(0, 120),
      status: status.slice(0, 80),
      ...(placement ? { placement: placement.slice(0, 100) } : {}),
      confidence,
    });
  }
  if (!items.length) {
    for (const line of body.split(/\r?\n/)) {
      const bullet = line.match(/^\s*[-*]\s+(.+)$/)?.[1]?.trim();
      if (!bullet || isTemplatePlaceholder(bullet)) continue;
      const confidence = classifyEvidenceConfidence(bullet, bullet, bullet);
      items.push({
        claim: stripGuessOutsideCode(bullet).replace(/\s+/g, ' ').trim().slice(0, 180),
        source: '',
        status: '',
        confidence,
      });
    }
  }
  const summary = {
    total: items.length,
    backed: items.filter((i) => i.confidence === 'backed').length,
    unverified: items.filter((i) => i.confidence === 'unverified').length,
    restricted: items.filter((i) => i.confidence === 'restricted').length,
  };
  let capped;
  if (items.length <= 12) {
    capped = items;
  } else {
    const priority = { restricted: 0, unverified: 1, backed: 2 };
    capped = items
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => (priority[a.item.confidence] ?? 3) - (priority[b.item.confidence] ?? 3) || a.idx - b.idx)
      .slice(0, 12)
      .sort((a, b) => a.idx - b.idx)
      .map((entry) => entry.item);
  }
  return { items: capped, summary };
}

function parseLeadMessage(productMd) {
  if (!productMd) return null;
  const prose = stripCommentsAndFences(productMd);
  const body = extractH2Body(prose, 'Positioning');
  if (!body) return null;
  const match = body.match(/^\s*[-*]\s+(?:\*\*)?(?:Recommended\s+)?Lead\s+message\s*(?::\*\*|\*\*:|:)\s*(.+)$/mi);
  if (!match) return null;
  const raw = match[1].trim();
  if (isTemplatePlaceholder(raw)) return null;
  let confidence = '';
  if (hasGuessOutsideCode(raw) || /\b(?:assumed|unconfirmed|tentative)\b/i.test(raw)) confidence = 'assumed';
  else if (/\b(?:approved|confirmed)\b/i.test(raw)) confidence = 'approved';
  else if (/\b(?:recommended|draft)\b/i.test(raw)) confidence = 'recommended';
  return {
    text: raw.replace(/\s+/g, ' ').trim().slice(0, 220),
    confidence,
  };
}

function parseOpenQuestions(productMd) {
  if (!productMd) return [];
  const prose = stripCommentsAndFences(productMd);
  const body = extractH2Body(prose, 'Decisions\\s+(?:and|&)\\s+open\\s+questions');
  if (!body) return [];
  const out = [];
  for (const cells of extractTableDataRows(body, 3)) {
    const topic = cells[0].replace(/[*`]/g, '').trim();
    if (/^topic$/i.test(topic)) continue;
    const detail = cells[1].replace(/[*`]/g, '').trim();
    const status = cells[2].replace(/[*`]/g, '').trim();
    if (isTemplatePlaceholder(topic) || isTemplatePlaceholder(detail) || isTemplatePlaceholder(status)) continue;
    if (!/\b(?:assumed|unresolved|open|pending|guess|tbd)\b/i.test(status)) continue;
    out.push({ topic: topic.slice(0, 80), detail: detail.slice(0, 180), status: status.slice(0, 40) });
  }
  return out.slice(0, 6);
}

function parsePlaceholders(productMd) {
  if (!productMd) return [];
  const prose = stripCommentsAndFences(productMd);
  const body = extractH2Body(prose, 'Placeholders');
  if (!body) return [];
  const out = [];
  for (const line of body.split(/\r?\n/)) {
    const item = line.match(/^\s*[-*]\s+(.+)$/)?.[1]?.trim();
    if (!item || isTemplatePlaceholder(item)) continue;
    out.push(item.replace(/\s+/g, ' ').trim().slice(0, 160));
  }
  return out.slice(0, 8);
}

function parseBrief(productMd) {
  if (productMd === null) {
    return {
      present: false,
      hasContent: false,
      leadMessage: null,
      assumptions: [],
      deferred: [],
      evidence: [],
      evidenceSummary: { total: 0, backed: 0, unverified: 0, restricted: 0 },
      openQuestions: [],
      placeholders: [],
    };
  }
  const assumptions = parseAssumptions(productMd);
  const deferred = parseDeferredScope(productMd);
  const { items: evidence, summary: evidenceSummary } = parseEvidence(productMd);
  const leadMessage = parseLeadMessage(productMd);
  const openQuestions = parseOpenQuestions(productMd);
  const placeholders = parsePlaceholders(productMd);
  const hasContent = Boolean(
    assumptions.length
    || deferred.length
    || evidence.length
    || leadMessage
    || openQuestions.length
    || placeholders.length,
  );
  return {
    present: true,
    hasContent,
    leadMessage,
    assumptions,
    deferred,
    evidence,
    evidenceSummary,
    openQuestions,
    placeholders,
  };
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
  const antiHay = (Array.isArray(antiPatterns) ? antiPatterns : []).join(' ; ').toLowerCase();
  const govHay = String(governingIdea ?? '').toLowerCase();
  const l = label.toLowerCase();
  const banned = (antiRe, govRe) => antiRe.test(antiHay) || govRe.test(govHay);
  if (/faq/i.test(l) && banned(/\bfaq\b/i, /\b(?:no|without|forbids?|anti)[^.;]*\bfaq\b/i)) return true;
  if (/pricing/i.test(l) && banned(/\bpricing\b/i, /\b(?:no|without|forbids?|anti)[^.;]*\bpricing\b/i)) return true;
  if (/(?:testimonial|reviews)/i.test(l) && banned(/\b(?:testimonials?|reviews?|social\s+proof|invented\s+proof|fake\s+quotes?)\b|\bno\s+quotes?\b/i, /\b(?:no|without|forbids?|anti)[^.;]*\b(?:testimonials?|reviews?|quotes?|social\s+proof)\b/i)) return true;
  if (/gallery/i.test(l) && banned(/\bgallery\b/i, /\b(?:no|without|forbids?|anti)[^.;]*\bgallery\b/i)) return true;
  if (/feature split/i.test(l) && banned(/\b(?:50\/50|split\s+hero|feature\s+split)\b|\bforbids?[^.;]*split\b/i, /\b(?:no|without|forbids?|anti)[^.;]*(?:50\/50|split)\b/i)) return true;
  if (/comparison/i.test(l) && banned(/\bcomparison\b/i, /\b(?:no|without|forbids?|anti)[^.;]*\bcomparison\b/i)) return true;
  if (/metrics/i.test(l) && banned(/\b(?:metrics?|kpis?|stats?\s+(?:bar|strip|grid|wall|row)|numbers?\s+bar|counter\s+walls?)\b|\bno\s+stats?\b/i, /\b(?:no|without|forbids?|anti)[^.;]*\b(?:metrics?|stats?|kpis?|numbers?\s+bar)\b/i)) return true;
  if (/call to action|\bcta\b/i.test(l) && banned(/\b(?:ctas?|call[- ]to[- ]action)\b/i, /\b(?:no|without|forbids?|anti)[^.;]*\b(?:ctas?|call[- ]to[- ]action)\b/i)) return true;
  return false;
}

function sanitizeGroundColor(raw) {
  const val = String(raw ?? '').trim();
  if (!val || val.length > 120 || /[;{}<>]/.test(val) || /\bvar\s*\(/i.test(val)) return '';
  return val;
}

function formatGroundLabel(slug) {
  const clean = String(slug ?? '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function isInsideConditionalAtRule(node) {
  let cur = node?.parent;
  while (cur) {
    if (cur.type === 'atrule' && /^(?:media|supports|container)$/i.test(cur.name)) return true;
    cur = cur.parent;
  }
  return false;
}

/**
 * Extracts site-declared `[data-ground="<name>"]` grounds and resolved preview
 * `--ground-bg` / `--ground-text` swatch colors from `src/styles/global.css`.
 */
export function parseDeclaredGrounds(projectRoot) {
  const cssPath = path.join(path.resolve(projectRoot), 'src', 'styles', 'global.css');
  const css = readTextIfExists(cssPath);
  if (!css) return [];
  try {
    const rootTokens = {};
    const ast = postcss.parse(css);
    ast.walkAtRules(/^theme$/i, (atRule) => {
      atRule.walkDecls((decl) => {
        if (decl.prop.startsWith('--')) rootTokens[decl.prop] = decl.value.trim();
      });
    });
    ast.walkRules((rule) => {
      if (isInsideConditionalAtRule(rule)) return;
      const sels = rule.selector.split(',').map((s) => s.trim());
      if (!sels.some((s) => /^(:root|html|:where\(:root\))$/i.test(s))) return;
      for (const node of rule.nodes || []) {
        if (node.type === 'decl' && node.prop.startsWith('--')) {
          rootTokens[node.prop] = node.value.trim();
        }
      }
    });
    const scopes = groundScopes(css);
    const out = [];
    for (const [name, values] of Object.entries(scopes)) {
      if (!/^[a-z0-9][a-z0-9_-]{0,59}$/i.test(name)) continue;
      const bg = sanitizeGroundColor(resolveColorVar(values['--ground-bg'] ?? '', values, rootTokens));
      const text = sanitizeGroundColor(resolveColorVar(values['--ground-text'] ?? '', values, rootTokens));
      out.push({
        name,
        label: formatGroundLabel(name),
        bg,
        text,
      });
    }
    return out;
  } catch {
    return [];
  }
}

const VALID_PLATFORM_PROFILES = new Set(['emdash', 'static', 'static-sveltia']);

/**
 * Detects the active Baseline platform profile (`emdash`, `static`, or `static-sveltia`)
 * from `baseline.config.json` or `package.json`.
 */
export function detectPlatformProfile(projectRoot) {
  const root = path.resolve(projectRoot);
  const configRaw = readTextIfExists(path.join(root, 'baseline.config.json'));
  if (configRaw) {
    try {
      const parsed = JSON.parse(configRaw);
      const declared = String(parsed?.platformProfile ?? parsed?.profile ?? '').trim().toLowerCase();
      if (VALID_PLATFORM_PROFILES.has(declared)) return declared;
    } catch {}
  }
  const pkgRaw = readTextIfExists(path.join(root, 'package.json'));
  if (pkgRaw) {
    try {
      const pkg = JSON.parse(pkgRaw);
      const depKeys = [
        ...Object.keys(pkg?.dependencies ?? {}),
        ...Object.keys(pkg?.devDependencies ?? {}),
      ];
      if (depKeys.some((k) => k === 'emdash' || k.startsWith('@emdash-cms/'))) return 'emdash';
      if (depKeys.some((k) => /sveltia/i.test(k)) || existsSync(path.join(root, 'public', 'admin', 'config.yml'))) {
        return 'static-sveltia';
      }
      return 'static';
    } catch {}
  }
  if (existsSync(path.join(root, 'src', 'live.config.ts')) || existsSync(path.join(root, 'seed', 'seed.json'))) {
    return 'emdash';
  }
  if (existsSync(path.join(root, 'public', 'admin', 'config.yml'))) {
    return 'static-sveltia';
  }
  return 'static';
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
  const brief = parseBrief(productMd);
  const assumptions = brief.assumptions;
  const references = parseReferences(referencesMd, root);
  const sectionSuggestions = buildSectionSuggestions(world, antiPatterns, governingIdea);
  const fontOptions = buildFontOptions(typography, faces);
  const grounds = parseDeclaredGrounds(root);
  const platformProfile = detectPlatformProfile(root);

  return {
    present,
    isLaneStub,
    platformProfile,
    grounds,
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
    brief,
    assumptions,
    faces,
    references,
    sectionSuggestions,
    fontOptions,
  };
}
