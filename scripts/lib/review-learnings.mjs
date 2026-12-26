import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  ASSUMPTION_TEXT_MAX,
  hasGuessOutsideCode,
  normalizeAssumptionText,
  readReviewContext,
  stripGuessOutsideCode,
} from './review-context.mjs';

export const LEARNING_SCOPES = Object.freeze(['section', 'site-settled', 'site-antipattern', 'craft-instinct']);
export const LEARNING_STATUSES = Object.freeze(['proposed', 'approved', 'one_off', 'rejected', 'applied']);
export const LEARNING_DECISIONS = Object.freeze(['approve', 'one_off', 'reject', 'reopen']);
export const RETIREMENT_TARGETS = Object.freeze(['settled', 'antipattern']);
export const ASSUMPTION_ACTIONS = Object.freeze(['confirm', 'reject', 'reopen']);
export const ASSUMPTION_STATUSES = Object.freeze(['confirmed', 'rejected', 'applied']);

const ALLOWED_SCOPES = new Set(LEARNING_SCOPES);
const ALLOWED_RETIREMENT_TARGETS = new Set(RETIREMENT_TARGETS);
const ALLOWED_ASSUMPTION_ACTIONS = new Set(ASSUMPTION_ACTIONS);

const MOTIF_PATTERNS = Object.freeze([
  { label: 'hex color', re: /#[0-9a-f]{3,8}\b/i },
  { label: 'CSS color function', re: /\b(?:oklch|oklab|rgb|rgba|hsl|hsla)\s*\(/i },
  { label: 'palette hue', re: /\b(?:terracotta|cream ground|warm beige|neon|indigo|emerald|cobalt|crimson|pastel|ochre)\b/i },
  { label: 'font family or face style', re: /\b(?:serif|sans-serif|slab|didone|grotesque|monospace|newsreader|inter|fraunces|syne|garamond|bricolage)\b/i },
  { label: 'site layout motif', re: /\b(?:pill header|glass navbar|striped|bento grid|floating dock|split hero|diagonal stripe)\b/i },
]);

const QUICK_TAG_LEARN_TEMPLATES = Object.freeze({
  'too-wordy': {
    rule: 'Trim marketing copy and supporting paragraphs to concise, scannable lines',
    why: 'Repeated owner notes flagged wordiness; shorter copy keeps hierarchy and primary actions clear.',
  },
  'too-busy': {
    rule: 'Reduce competing elements per band and keep one clear focal anchor',
    why: 'Repeated owner notes flagged visual clutter; fewer simultaneous elements improve scan speed.',
  },
  'too-generic': {
    rule: 'Replace stock layout patterns with subject-specific arrangements from the site record',
    why: 'Repeated owner notes flagged generic output; compositions should belong specifically to this site.',
  },
  'spacing-off': {
    rule: 'Verify section padding and element gaps against shared spacing tokens before review',
    why: 'Repeated owner notes flagged uneven spacing across sections.',
  },
  'wrong-tone': {
    rule: 'Align visual mood and copy tone with the recorded Narrative Metaphor',
    why: 'Repeated owner notes flagged tone drift away from the site brief.',
  },
  'off-brand': {
    rule: 'Stay strictly inside the site palette, typography, and visual assets',
    why: 'Repeated owner notes flagged off-brand styling.',
  },
  'too-much-motion': {
    rule: 'Keep motion restrained and reserve animation for primary moments only',
    why: 'Repeated owner notes flagged distracting or excessive movement.',
  },
});

function cleanText(raw, maxLen) {
  return String(raw ?? '').replace(/[\r\n\t\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function cleanSlug(raw) {
  const s = String(raw ?? '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
  return s || '';
}

function normalizePathList(raw, prefix) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw.slice(0, 4)) {
    const p = String(item ?? '').trim().replaceAll('\\', '/').replace(/^\.\//, '');
    if (!p || p.includes('..') || p.includes('\0') || /^file:\/\//i.test(p)) continue;
    if (prefix && !p.startsWith(prefix)) continue;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

/**
 * Prevents site-specific palettes, font families, or layout motifs from leaking into
 * cross-site owner craft instincts.
 */
export function validateNonMotifCraftInstinct(rule, why = '') {
  const combined = `${rule} ${why}`;
  for (const { label, re } of MOTIF_PATTERNS) {
    if (re.test(combined)) {
      return `Craft instincts stay non-motif (found ${label}). Keep site-specific palettes, fonts, and layout motifs in site-settled or site-antipattern instead.`;
    }
  }
  return null;
}

export function sanitizeLearningInput(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Learning payload must be a JSON object.' };
  const rule = cleanText(body.rule, 280);
  const why = cleanText(body.why, 320);
  if (!rule) return { error: 'Learning rule is required.' };
  if (!why) return { error: 'Learning rationale (why) is required so rules are never stored without intent.' };
  const scope = ALLOWED_SCOPES.has(body.scope) ? body.scope : '';
  if (!scope) return { error: `Learning scope must be one of: ${LEARNING_SCOPES.join(', ')}.` };
  if (scope === 'craft-instinct') {
    const motifError = validateNonMotifCraftInstinct(rule, why);
    if (motifError) return { error: motifError };
  }
  const slug = cleanSlug(body.slug);
  const source = cleanText(body.source, 200);
  const sourceGuess = cleanText(body.sourceGuess, ASSUMPTION_TEXT_MAX);
  const avoidNote = cleanText(body.avoidNote, 240);
  const doImages = normalizePathList(body.doImages, 'audit/settled/');
  const avoidImages = normalizePathList(body.avoidImages, 'audit/settled/');
  const evidence = Array.isArray(body.evidence)
    ? Array.from(new Set(body.evidence.map((e) => cleanText(e, 80)).filter(Boolean))).slice(0, 10)
    : [];
  return {
    rule,
    why,
    scope,
    ...(slug ? { slug } : {}),
    ...(source ? { source } : {}),
    ...(sourceGuess ? { sourceGuess } : {}),
    ...(avoidNote ? { avoidNote } : {}),
    ...(doImages.length ? { doImages } : {}),
    ...(avoidImages.length ? { avoidImages } : {}),
    evidence,
  };
}

export function sanitizeRetirementInput(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Retirement payload must be a JSON object.' };
  const target = ALLOWED_RETIREMENT_TARGETS.has(body.target) ? body.target : '';
  if (!target) return { error: `Retirement target must be one of: ${RETIREMENT_TARGETS.join(', ')}.` };
  const match = cleanText(body.match, 280);
  if (!match) return { error: 'Retirement match text is required.' };
  const reason = cleanText(body.reason, 240);
  return { target, match, ...(reason ? { reason } : {}) };
}

export function sanitizeAssumptionDecisionInput(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Assumption decision payload must be a JSON object.' };
  const action = ALLOWED_ASSUMPTION_ACTIONS.has(body.action) ? body.action : '';
  if (!action) return { error: `Assumption action must be one of: ${ASSUMPTION_ACTIONS.join(', ')}.` };
  const text = normalizeAssumptionText(body.text);
  if (!text) return { error: 'Assumption text is required.' };
  const note = cleanText(body.note, 240);
  return { text, action, ...(note ? { note } : {}) };
}

function learningFingerprint(item) {
  return `${item.scope}|${String(item.rule ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;
}

/**
 * Deterministically scans review comments and PRODUCT.md assumptions for 2-strike patterns,
 * keep marks, and unconfirmed [guess] entries, returning de-duplicated draft proposals.
 * Never mutates project files or auto-approves rules.
 */
export function suggestLearnings({ store, projectRoot = process.cwd() } = {}) {
  const existing = new Set((store?.learnings || []).map(learningFingerprint));
  const existingGuesses = new Set(
    (store?.learnings || []).map((l) => String(l.sourceGuess ?? '').toLowerCase().trim()).filter(Boolean),
  );
  const ctx = readReviewContext(projectRoot);
  const settledLower = (ctx.record?.settled || []).map((s) => `${s.title} ${s.text}`.toLowerCase());
  const candidates = [];
  const seen = new Set();

  const pushCandidate = (cand) => {
    const fp = learningFingerprint(cand);
    if (existing.has(fp) || seen.has(fp)) return;
    if (cand.sourceGuess && existingGuesses.has(cand.sourceGuess.toLowerCase().trim())) return;
    seen.add(fp);
    candidates.push(cand);
  };

  const comments = Array.isArray(store?.comments) ? store.comments : [];

  // 1. 2-strike recurring quick tags
  const byTag = new Map();
  for (const c of comments) {
    if (c.status === 'dismissed') continue;
    for (const tag of c.tags || []) {
      if (!QUICK_TAG_LEARN_TEMPLATES[tag]) continue;
      if (!byTag.has(tag)) byTag.set(tag, []);
      byTag.get(tag).push(c.id);
    }
  }
  for (const [tag, ids] of byTag.entries()) {
    if (ids.length < 2) continue;
    const tpl = QUICK_TAG_LEARN_TEMPLATES[tag];
    pushCandidate({
      rule: tpl.rule,
      why: tpl.why,
      scope: 'site-antipattern',
      evidence: ids.slice(0, 6),
    });
  }

  // 2. 2-strike recurring comments on the same section
  const bySection = new Map();
  for (const c of comments) {
    if (c.status === 'dismissed' || c.kind === 'site') continue;
    const key = c.sectionSelector || c.selector;
    if (!key || key === ':root' || key === 'main' || key === 'body') continue;
    if (!bySection.has(key)) bySection.set(key, { label: c.sectionLabel || c.label || key, ids: [], notes: [] });
    const entry = bySection.get(key);
    entry.ids.push(c.id);
    if (c.text) entry.notes.push(c.text);
  }
  for (const [sel, info] of bySection.entries()) {
    if (info.ids.length < 2) continue;
    const slug = cleanSlug(info.label || sel);
    pushCandidate({
      rule: `Lock ${info.label} treatment after recurring review adjustments`,
      why: `Owner flagged ${info.label} ${info.ids.length} times (${info.notes.slice(0, 2).join('; ').slice(0, 140) || 'repeated adjustments'}).`,
      scope: 'site-settled',
      ...(slug ? { slug } : {}),
      evidence: info.ids.slice(0, 6),
    });
  }

  // 3. Explicit keep marks not yet in Settled Treatments
  for (const c of comments) {
    if (c.status === 'dismissed') continue;
    if (!Array.isArray(c.tags) || !c.tags.includes('keep')) continue;
    const targetLabel = c.sectionLabel || c.label || c.selector || 'marked section';
    if (settledLower.some((s) => s.includes(targetLabel.toLowerCase()))) continue;
    const slug = cleanSlug(targetLabel);
    pushCandidate({
      rule: `Preserve ${targetLabel}: ${c.text || 'approved treatment marked Keep'}`,
      why: 'Owner explicitly marked this section Keep during review.',
      scope: 'site-settled',
      ...(slug ? { slug } : {}),
      evidence: [c.id],
    });
  }

  // 4. Unconfirmed [guess] assumptions from PRODUCT.md
  const decidedAssumptions = new Set(
    (store?.assumptionDecisions || []).map((a) => String(a.text ?? '').toLowerCase().replace(/\s+/g, ' ').trim()).filter(Boolean),
  );
  for (const assumption of ctx.assumptions || []) {
    if (!assumption.isGuess) continue;
    if (decidedAssumptions.has(assumption.text.toLowerCase().replace(/\s+/g, ' ').trim())) continue;
    pushCandidate({
      rule: assumption.text,
      why: 'Inferred [guess] recorded in PRODUCT.md; needs owner confirmation to become an active rule or be deleted.',
      scope: 'section',
      sourceGuess: assumption.text,
      evidence: ['PRODUCT.md'],
    });
  }

  return candidates;
}

function findRecordRange(lines) {
  let fence = null;
  let start = -1;
  let end = lines.length;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
      continue;
    }
    if (fence) continue;
    if (start < 0) {
      if (/^## Art Direction Record\s*$/.test(line)) start = i;
    } else if (/^## /.test(line)) {
      end = i;
      break;
    }
  }
  return start >= 0 ? { start, end } : null;
}

function detectEol(text) {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

function advanceHtmlCommentState(line, wasInComment) {
  let inComment = wasInComment;
  let cursor = 0;
  while (cursor < line.length) {
    if (!inComment) {
      const openIdx = line.indexOf('<!--', cursor);
      if (openIdx < 0) break;
      inComment = true;
      cursor = openIdx + 4;
    } else {
      const closeIdx = line.indexOf('-->', cursor);
      if (closeIdx < 0) break;
      inComment = false;
      cursor = closeIdx + 3;
    }
  }
  return inComment;
}

function stripGuessPreservingPrefix(line) {
  const m = line.match(/^(\s*(?:[-*]\s+)?)(.*)$/);
  const prefix = m ? m[1] : '';
  const body = m ? m[2] : line;
  const cleaned = stripGuessOutsideCode(body).replace(/ {2,}/g, ' ').trim();
  return cleaned ? `${prefix}${cleaned}` : '';
}

function updateProductGuess(projectRoot, sourceGuess, action) {
  if (!sourceGuess) return false;
  const productPath = path.join(projectRoot, 'PRODUCT.md');
  if (!existsSync(productPath)) return false;
  const raw = readFileSync(productPath, 'utf8');
  const eol = detectEol(raw);
  const lines = raw.split(/\r?\n/);
  const needle = normalizeAssumptionText(sourceGuess).toLowerCase();
  if (!needle) return false;
  let changed = false;
  let fence = null;
  let inComment = false;
  let inAssumptions = false;
  const next = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (marker && !inComment) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
      next.push(line);
      continue;
    }
    if (fence) {
      next.push(line);
      continue;
    }
    const startsInComment = inComment;
    inComment = advanceHtmlCommentState(line, inComment);
    if (startsInComment || /^\s*<!--/.test(line)) {
      next.push(line);
      continue;
    }
    if (/^##\s+Assumptions\s*$/i.test(line)) {
      inAssumptions = true;
      next.push(line);
      continue;
    }
    if (/^##\s+/.test(line)) {
      inAssumptions = false;
    }
    if (inAssumptions && /^\s*[-*]\s+/.test(line)) {
      const block = [line];
      while (
        i + 1 < lines.length
        && !/^\s*(`{3,}|~{3,})/.test(lines[i + 1])
        && !/^\s*<!--/.test(lines[i + 1])
        && /^\s{2,}(?![-*+]\s|\d+\.\s|#)\S/.test(lines[i + 1])
      ) {
        i += 1;
        block.push(lines[i]);
      }
      const combined = [block[0].replace(/^\s*[-*]\s+/, '').trim(), ...block.slice(1).map((l) => l.trim())].join(' ');
      if (hasGuessOutsideCode(combined) && normalizeAssumptionText(combined).toLowerCase() === needle) {
        changed = true;
        if (action === 'confirm') {
          const updatedFirst = stripGuessPreservingPrefix(block[0]);
          if (updatedFirst) next.push(updatedFirst);
          for (const cont of block.slice(1)) {
            const updatedCont = hasGuessOutsideCode(cont) ? stripGuessPreservingPrefix(cont) : cont;
            if (updatedCont) next.push(updatedCont);
          }
        }
        continue;
      }
      for (const bLine of block) next.push(bLine);
      continue;
    }
    next.push(line);
  }
  if (changed) writeFileSync(productPath, next.join(eol), 'utf8');
  return changed;
}

/**
 * Deterministically applies a human-confirmed or human-rejected [guess] decision to PRODUCT.md.
 * Confirmed items strip [guess]; rejected items are deleted from ## Assumptions.
 */
export function applyAssumptionDecision({ decision, projectRoot = process.cwd() } = {}) {
  if (!decision || typeof decision !== 'object') throw Error('Assumption decision entry is required.');
  if (decision.status !== 'confirmed' && decision.status !== 'rejected') {
    throw Error(`Refusing to apply assumption decision ${decision.id || '(unknown)'} with status "${decision.status}": only human-confirmed or human-rejected decisions can be applied.`);
  }
  const root = path.resolve(projectRoot);
  const productPath = path.join(root, 'PRODUCT.md');
  if (!existsSync(productPath)) {
    throw Error(`Cannot apply assumption decision: PRODUCT.md not found at ${productPath}.`);
  }
  const action = decision.status === 'confirmed' ? 'confirm' : 'reject';
  const updated = updateProductGuess(root, decision.text, action);
  if (!updated) {
    throw Error(`No matching [guess] assumption found in PRODUCT.md for "${decision.text}".`);
  }
  return { applied: true, action: decision.status, touched: ['PRODUCT.md'] };
}

/**
 * Deterministically writes a human-approved learning to AGENTS.md, audit/settled/<slug>.md,
 * PRODUCT.md, or an explicit craft-instincts file. Refuses any learning whose status !== 'approved'.
 */
export function applyApprovedLearning({ learning, projectRoot = process.cwd(), craftInstinctsPath = null, date = new Date().toISOString().slice(0, 10) } = {}) {
  if (!learning || typeof learning !== 'object') throw Error('Learning entry is required.');
  if (learning.status !== 'approved') {
    throw Error(`Refusing to apply learning ${learning.id || '(unknown)'} with status "${learning.status}": only human-approved learnings can be promoted to rules.`);
  }
  const root = path.resolve(projectRoot);
  const touched = [];
  const stripGuessMarkers = (text) => String(text ?? '').replace(/\s*\[guess\]\s*/gi, ' ').replace(/\s{2,}/g, ' ').trim();
  const cleanRule = stripGuessMarkers(learning.rule);
  const rawWhy = stripGuessMarkers(learning.why);
  const cleanWhy = learning.sourceGuess && /needs owner confirmation to become an active rule/i.test(rawWhy)
    ? 'Confirmed by owner from PRODUCT.md assumption.'
    : rawWhy;

  if (learning.scope === 'craft-instinct') {
    const motifError = validateNonMotifCraftInstinct(cleanRule, cleanWhy);
    if (motifError) throw Error(motifError);
    if (!craftInstinctsPath) {
      throw Error('Applying a craft-instinct learning requires --craft-instincts <path> so cross-site files are never modified implicitly.');
    }
    const targetPath = path.resolve(craftInstinctsPath);
    const existing = existsSync(targetPath) ? readFileSync(targetPath, 'utf8') : '# Owner Craft Instincts\n\n## Confirmed\n';
    const eol = detectEol(existing);
    const entry = `- ${cleanRule} (${cleanWhy})`;
    if (!existing.includes(cleanRule)) {
      let updated;
      if (/^## Confirmed\s*$/m.test(existing)) {
        updated = existing.replace(/^## Confirmed\s*$/m, (m) => `${m}${eol}${entry}`);
      } else {
        updated = `${existing.trimEnd()}${eol}${eol}## Confirmed${eol}${entry}${eol}`;
      }
      mkdirSync(path.dirname(targetPath), { recursive: true });
      writeFileSync(targetPath, updated, 'utf8');
      touched.push(targetPath);
    }
    if (learning.sourceGuess && updateProductGuess(root, learning.sourceGuess, 'confirm')) {
      touched.push('PRODUCT.md');
    }
    return { applied: true, scope: learning.scope, touched };
  }

  const agentsPath = path.join(root, 'AGENTS.md');
  if (!existsSync(agentsPath)) throw Error(`Cannot apply learning: AGENTS.md not found at ${agentsPath}.`);
  const rawAgents = readFileSync(agentsPath, 'utf8');
  const eol = detectEol(rawAgents);
  const lines = rawAgents.split(/\r?\n/);
  const range = findRecordRange(lines);
  if (!range) throw Error('Cannot apply learning: no ## Art Direction Record section found in AGENTS.md.');

  if (learning.scope === 'site-antipattern') {
    const idx = lines.findIndex((line, i) => i > range.start && i < range.end && /^\s*- \*\*Site Anti-Patterns:\*\*/.test(line));
    if (idx < 0) throw Error('Cannot apply site-antipattern: no "- **Site Anti-Patterns:**" line inside ## Art Direction Record.');
    const prefixMatch = lines[idx].match(/^(\s*- \*\*Site Anti-Patterns:\*\*[ \t]*)(.*)$/);
    const existingItems = prefixMatch[2].split(';').map((s) => s.trim()).filter(Boolean);
    const formatted = `${cleanRule.replace(/;/g, ',')} (${cleanWhy.replace(/;/g, ',')})`;
    if (!existingItems.some((item) => item.toLowerCase().includes(cleanRule.toLowerCase()))) {
      if (existingItems.length >= 6) {
        throw Error('Site Anti-Patterns already holds 6 rules. Retire or loosen an older anti-pattern before adding another.');
      }
      existingItems.push(formatted);
      lines[idx] = `${prefixMatch[1]}${existingItems.join('; ')}`;
      writeFileSync(agentsPath, lines.join(eol), 'utf8');
      touched.push('AGENTS.md');
    }
  } else {
    // site-settled or section
    let exemplarRel = '';
    if (learning.scope === 'site-settled' && learning.slug) {
      exemplarRel = `audit/settled/${learning.slug}.md`;
      const exemplarFull = path.join(root, exemplarRel);
      mkdirSync(path.dirname(exemplarFull), { recursive: true });
      const title = learning.slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const docLines = [
        `# Settled: ${title}`,
        '',
        `- **Source:** ${learning.source ? `\`${learning.source}\`` : '`src/styles/global.css`'}`,
        `- **Why:** ${cleanWhy}`,
        `- **Do:** ${learning.doImages?.length ? learning.doImages.map((p) => `\`${p}\``).join(', ') : `Settled treatment: ${cleanRule}`}`,
      ];
      if (learning.avoidImages?.length || learning.avoidNote) {
        const imgs = (learning.avoidImages || []).map((p) => `\`${p}\``).join(', ');
        const note = learning.avoidNote ? (imgs ? ` - ${learning.avoidNote}` : learning.avoidNote) : '';
        docLines.push(`- **Avoid:** ${imgs}${note}`);
      }
      docLines.push('');
      writeFileSync(exemplarFull, docLines.join('\n'), 'utf8');
      touched.push(exemplarRel);
    }

    const bulletText = exemplarRel
      ? `  - ${cleanRule} (owner, ${date}) -> \`${exemplarRel}\``
      : `  - ${cleanRule} (${cleanWhy}; owner, ${date})`;
    const settledIdx = lines.findIndex((line, i) => i > range.start && i < range.end && /^\s*- \*\*Settled Treatments:\*\*/.test(line));
    if (settledIdx >= 0) {
      const headerLine = lines[settledIdx];
      const inline = headerLine.replace(/^\s*- \*\*Settled Treatments:\*\*/, '').trim();
      let insertAt = settledIdx + 1;
      while (insertAt < range.end && /^\s+- /.test(lines[insertAt])) insertAt++;
      const existingSlice = lines.slice(settledIdx, insertAt).join('\n');
      if (!existingSlice.toLowerCase().includes(cleanRule.toLowerCase())) {
        if (inline) {
          lines[settledIdx] = '- **Settled Treatments:**';
          lines.splice(settledIdx + 1, 0, `  - ${inline}`, bulletText);
        } else {
          lines.splice(insertAt, 0, bulletText);
        }
        writeFileSync(agentsPath, lines.join(eol), 'utf8');
        touched.push('AGENTS.md');
      }
    } else {
      lines.splice(range.end, 0, '- **Settled Treatments:**', bulletText);
      writeFileSync(agentsPath, lines.join(eol), 'utf8');
      touched.push('AGENTS.md');
    }
  }

  if (learning.sourceGuess && updateProductGuess(root, learning.sourceGuess, 'confirm')) {
    touched.push('PRODUCT.md');
  }
  return { applied: true, scope: learning.scope, touched };
}

/**
 * Removes a human-requested Settled Treatment or Site Anti-Pattern from AGENTS.md.
 */
export function applyRuleRetirement({ retirement, projectRoot = process.cwd() } = {}) {
  if (!retirement || typeof retirement !== 'object') throw Error('Retirement entry is required.');
  const root = path.resolve(projectRoot);
  const agentsPath = path.join(root, 'AGENTS.md');
  if (!existsSync(agentsPath)) throw Error(`Cannot retire rule: AGENTS.md not found at ${agentsPath}.`);
  const rawAgents = readFileSync(agentsPath, 'utf8');
  const eol = detectEol(rawAgents);
  const lines = rawAgents.split(/\r?\n/);
  const range = findRecordRange(lines);
  if (!range) throw Error('Cannot retire rule: no ## Art Direction Record section found in AGENTS.md.');
  const needle = String(retirement.match ?? '').trim().toLowerCase();
  if (!needle) throw Error('Retirement match text cannot be empty.');

  if (retirement.target === 'antipattern') {
    const idx = lines.findIndex((line, i) => i > range.start && i < range.end && /^\s*- \*\*Site Anti-Patterns:\*\*/.test(line));
    if (idx < 0) throw Error('No "- **Site Anti-Patterns:**" line found in ## Art Direction Record.');
    const prefixMatch = lines[idx].match(/^(\s*- \*\*Site Anti-Patterns:\*\*[ \t]*)(.*)$/);
    const items = prefixMatch[2].split(';').map((s) => s.trim()).filter(Boolean);
    const remaining = items.filter((item) => !item.toLowerCase().includes(needle));
    if (remaining.length === items.length) throw Error(`No Site Anti-Pattern matched "${retirement.match}".`);
    if (remaining.length < 2) {
      throw Error('Cannot retire anti-pattern: Site Anti-Patterns must keep at least 2 concrete bans. Add a replacement before retiring this one.');
    }
    lines[idx] = `${prefixMatch[1]}${remaining.join('; ')}`;
    writeFileSync(agentsPath, lines.join(eol), 'utf8');
    return { retired: true, target: 'antipattern', remainingCount: remaining.length };
  }

  if (retirement.target === 'settled') {
    const settledIdx = lines.findIndex((line, i) => i > range.start && i < range.end && /^\s*- \*\*Settled Treatments:\*\*/.test(line));
    if (settledIdx < 0) throw Error('No "- **Settled Treatments:**" entry found in ## Art Direction Record.');
    const inline = lines[settledIdx].replace(/^\s*- \*\*Settled Treatments:\*\*/, '').trim();
    if (inline && inline.toLowerCase().includes(needle)) {
      lines.splice(settledIdx, 1);
      writeFileSync(agentsPath, lines.join(eol), 'utf8');
      return { retired: true, target: 'settled', remainingCount: 0 };
    }
    let endIdx = settledIdx + 1;
    while (endIdx < range.end && /^\s+- /.test(lines[endIdx])) endIdx++;
    const kept = [];
    let removed = 0;
    for (let i = settledIdx + 1; i < endIdx; i++) {
      if (lines[i].toLowerCase().includes(needle)) removed++;
      else kept.push(lines[i]);
    }
    if (!removed) throw Error(`No Settled Treatment matched "${retirement.match}".`);
    if (kept.length === 0 && !inline) {
      lines.splice(settledIdx, endIdx - settledIdx);
    } else {
      lines.splice(settledIdx + 1, endIdx - (settledIdx + 1), ...kept);
    }
    writeFileSync(agentsPath, lines.join(eol), 'utf8');
    return { retired: true, target: 'settled', remainingCount: kept.length };
  }

  throw Error(`Unsupported retirement target "${retirement.target}".`);
}
