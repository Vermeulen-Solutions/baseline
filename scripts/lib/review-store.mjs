import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { STRESS_PRESETS, VALID_ROUND_ID_RE, normalizeStressPreset, sanitizeCapturePath, sanitizeRoundSnapshotPath } from './review-capture.mjs';
import { REMIX_INTENT_TAGS } from './review-variants.mjs';

export const WAIT_HEARTBEAT_FILE = '.review-wait.json';
export const WAIT_HEARTBEAT_MAX_AGE_MS = 15_000;
export const TOKEN_SCOPES = Object.freeze(['theme', 'dark', 'light', 'root']);

export const QUICK_TAGS = Object.freeze([
  { id: 'keep', label: 'Keep / On track' },
  { id: 'too-generic', label: 'Too generic' },
  { id: 'too-busy', label: 'Too busy' },
  { id: 'too-wordy', label: 'Too wordy' },
  { id: 'wrong-tone', label: 'Wrong tone' },
  { id: 'off-brand', label: 'Off-brand' },
  { id: 'too-much-motion', label: 'Too much motion' },
  { id: 'spacing-off', label: 'Spacing off' },
]);
const ALLOWED_TAGS = new Set(QUICK_TAGS.map((item) => item.id));
export const ALLOWED_DIRECTIONS = new Set(['approve', 'on_track', 'refine', 'rethink']);
export const ALLOWED_STATUSES = new Set(['open', 'acknowledged', 'resolved', 'dismissed']);
export const CLIENT_ALLOWED_COMMENT_KINDS = Object.freeze(['element', 'region', 'copy', 'site']);
export const CLIENT_ALLOWED_DIRECTIONS = Object.freeze(['approve', 'refine']);
const CLIENT_ALLOWED_COMMENT_KIND_SET = new Set(CLIENT_ALLOWED_COMMENT_KINDS);
const CLIENT_ALLOWED_DIRECTION_SET = new Set(CLIENT_ALLOWED_DIRECTIONS);
const ALLOWED_INTERACTION_STATES = new Set([':hover', ':focus', ':focus-visible', ':active']);

export function isActiveStatus(status) {
  return status !== 'resolved' && status !== 'dismissed';
}

export function sanitizeAgentActivity(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const message = String(raw.message ?? '').replace(/[\r\n\t\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
  const updatedAt = typeof raw.updatedAt === 'string' && raw.updatedAt.trim() ? raw.updatedAt.trim().slice(0, 40) : '';
  if (!message || !updatedAt) return null;
  return { message, updatedAt };
}

export function sanitizeTurnaround(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const iso = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : null);
  const ms = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v)) : null);
  const sentAt = iso(raw.sentAt);
  if (!sentAt) return null;
  return {
    sentAt,
    agentListeningAtSend: typeof raw.agentListeningAtSend === 'boolean' ? raw.agentListeningAtSend : null,
    wakeAt: iso(raw.wakeAt),
    firstAckAt: iso(raw.firstAckAt),
    firstProgressAt: iso(raw.firstProgressAt),
    resolvedAt: iso(raw.resolvedAt),
    sendToWakeMs: ms(raw.sendToWakeMs),
    sendToAckMs: ms(raw.sendToAckMs),
    sendToProgressMs: ms(raw.sendToProgressMs),
    sendToResolveMs: ms(raw.sendToResolveMs),
  };
}

export function nextStoreTimestamp(currentStore) {
  let maxMs = 0;
  if (currentStore && typeof currentStore === 'object') {
    for (const raw of [
      currentStore.lastSentAt,
      currentStore.lastVariantRequestAt,
      currentStore.lastAckAt,
      currentStore.lastProgressAt,
      currentStore.lastResolvedAt,
      currentStore.turnaround?.wakeAt,
      currentStore.agentActivity?.updatedAt,
    ]) {
      const ms = raw ? Date.parse(raw) : 0;
      if (ms > maxMs) maxMs = ms;
    }
    const comments = Array.isArray(currentStore.comments) ? currentStore.comments : [];
    for (let i = Math.max(0, comments.length - 8); i < comments.length; i++) {
      const item = comments[i];
      if (!item) continue;
      for (const raw of [item.createdAt, item.updatedAt, item.sentAt, item.reopenedAt]) {
        const ms = raw ? Date.parse(raw) : 0;
        if (ms > maxMs) maxMs = ms;
      }
    }
    const rounds = Array.isArray(currentStore.rounds) ? currentStore.rounds : [];
    const lastRound = rounds.length ? rounds[rounds.length - 1] : null;
    if (lastRound?.createdAt) {
      const ms = Date.parse(lastRound.createdAt) || 0;
      if (ms > maxMs) maxMs = ms;
    }
  }
  return new Date(Math.max(Date.now(), maxMs + 1)).toISOString();
}

export function emptyStore() {
  return {
    version: 1,
    nextId: 1,
    nextLearningId: 1,
    nextRetirementId: 1,
    nextAssumptionId: 1,
    nextSettledId: 1,
    nextRoundNumber: 1,
    revision: 0,
    lastSentAt: null,
    lastSendHadListener: null,
    lastVariantRequestAt: null,
    lastAckAt: null,
    lastProgressAt: null,
    lastResolvedAt: null,
    turnaround: null,
    agentActivity: null,
    direction: null,
    mark: null,
    sendNote: '',
    comments: [],
    learnings: [],
    retirements: [],
    assumptionDecisions: [],
    settledSections: [],
    rounds: [],
  };
}

function normalizeMarkValue(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > 10) return null;
  return Math.round(num * 10) / 10;
}

const RETRYABLE_FS_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);
const SLEEP_BUF = new Int32Array(new SharedArrayBuffer(4));
function sleepSync(ms) {
  try { Atomics.wait(SLEEP_BUF, 0, 0, ms); } catch {}
}

export function waitHeartbeatPathFor(storePath) {
  return path.join(path.dirname(path.resolve(storePath)), WAIT_HEARTBEAT_FILE);
}

export function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

export function writeWaitHeartbeat(storePath, { pid = process.pid, startedAt = null, heartbeatAt = null } = {}) {
  const filePath = waitHeartbeatPathFor(storePath);
  const dir = path.dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const now = new Date().toISOString();
  const payload = {
    pid: Number(pid),
    startedAt: typeof startedAt === 'string' && startedAt.trim() ? startedAt : now,
    heartbeatAt: typeof heartbeatAt === 'string' && heartbeatAt.trim() ? heartbeatAt : now,
  };
  const tmp = path.join(dir, `.review-wait.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`);
  writeFileSync(tmp, JSON.stringify(payload) + '\n', 'utf8');
  const delays = [15, 30, 60, 100];
  try {
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        renameSync(tmp, filePath);
        return payload;
      } catch (error) {
        if (!RETRYABLE_FS_CODES.has(error?.code) || attempt === delays.length) throw error;
        sleepSync(delays[attempt]);
      }
    }
  } catch (error) {
    try { unlinkSync(tmp); } catch {}
    throw error;
  }
  return payload;
}

export function clearWaitHeartbeat(storePath, pid = process.pid) {
  const filePath = waitHeartbeatPathFor(storePath);
  if (!existsSync(filePath)) return false;
  try {
    const raw = readFileSync(filePath, 'utf8');
    const parsed = raw.trim() ? JSON.parse(raw) : null;
    if (parsed && Number.isInteger(parsed.pid) && parsed.pid !== pid && isProcessAlive(parsed.pid)) {
      return false;
    }
  } catch {}
  try {
    unlinkSync(filePath);
    return true;
  } catch {
    return false;
  }
}

export function readWaitHeartbeat(storePath, { maxAgeMs = WAIT_HEARTBEAT_MAX_AGE_MS, nowMs = Date.now(), checkPid = isProcessAlive } = {}) {
  const filePath = waitHeartbeatPathFor(storePath);
  if (!existsSync(filePath)) return { listening: false, heartbeat: null };
  const delays = [10, 25, 50];
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      if (!existsSync(filePath)) return { listening: false, heartbeat: null };
      const raw = readFileSync(filePath, 'utf8');
      if (!raw.trim()) return { listening: false, heartbeat: null };
      const parsed = JSON.parse(raw);
      const pid = Number(parsed?.pid);
      const startedAt = typeof parsed?.startedAt === 'string' ? parsed.startedAt.trim() : '';
      const heartbeatAt = typeof parsed?.heartbeatAt === 'string' ? parsed.heartbeatAt.trim() : '';
      const hbMs = heartbeatAt ? Date.parse(heartbeatAt) : NaN;
      if (!Number.isInteger(pid) || pid <= 0 || !Number.isFinite(hbMs)) {
        return { listening: false, heartbeat: null };
      }
      const ageMs = nowMs - hbMs;
      if (ageMs > maxAgeMs || ageMs < -60_000) {
        return { listening: false, heartbeat: null };
      }
      if (!checkPid(pid)) {
        return { listening: false, heartbeat: null };
      }
      return { listening: true, heartbeat: { pid, startedAt: startedAt || heartbeatAt, heartbeatAt } };
    } catch (error) {
      if (error?.code === 'ENOENT') return { listening: false, heartbeat: null };
      const retryable = RETRYABLE_FS_CODES.has(error?.code) || error?.name === 'SyntaxError';
      if (!retryable || attempt === delays.length) return { listening: false, heartbeat: null };
      sleepSync(delays[attempt]);
    }
  }
  return { listening: false, heartbeat: null };
}

export function readStore(storePath) {
  if (!existsSync(storePath)) return emptyStore();
  const delays = [15, 30, 60, 100];
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      if (!existsSync(storePath)) return emptyStore();
      const raw = readFileSync(storePath, 'utf8');
      if (!raw.trim()) return emptyStore();
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        nextId: Number.isInteger(parsed.nextId) && parsed.nextId > 0 ? parsed.nextId : 1,
        nextLearningId: Number.isInteger(parsed.nextLearningId) && parsed.nextLearningId > 0 ? parsed.nextLearningId : 1,
        nextRetirementId: Number.isInteger(parsed.nextRetirementId) && parsed.nextRetirementId > 0 ? parsed.nextRetirementId : 1,
        nextAssumptionId: Number.isInteger(parsed.nextAssumptionId) && parsed.nextAssumptionId > 0 ? parsed.nextAssumptionId : 1,
        nextSettledId: Number.isInteger(parsed.nextSettledId) && parsed.nextSettledId > 0 ? parsed.nextSettledId : 1,
        nextRoundNumber: Number.isInteger(parsed.nextRoundNumber) && parsed.nextRoundNumber > 0 ? parsed.nextRoundNumber : 1,
        revision: Number.isInteger(parsed.revision) && parsed.revision >= 0 ? parsed.revision : 0,
        lastSentAt: typeof parsed.lastSentAt === 'string' ? parsed.lastSentAt : null,
        lastSendHadListener: typeof parsed.lastSendHadListener === 'boolean' ? parsed.lastSendHadListener : null,
        lastVariantRequestAt: typeof parsed.lastVariantRequestAt === 'string' ? parsed.lastVariantRequestAt : null,
        lastAckAt: typeof parsed.lastAckAt === 'string' ? parsed.lastAckAt : null,
        lastProgressAt: typeof parsed.lastProgressAt === 'string' ? parsed.lastProgressAt : null,
        lastResolvedAt: typeof parsed.lastResolvedAt === 'string' ? parsed.lastResolvedAt : null,
        turnaround: sanitizeTurnaround(parsed.turnaround),
        agentActivity: sanitizeAgentActivity(parsed.agentActivity),
        direction: ALLOWED_DIRECTIONS.has(parsed.direction) ? parsed.direction : null,
        mark: normalizeMarkValue(parsed.mark),
        sendNote: typeof parsed.sendNote === 'string' ? parsed.sendNote : '',
        comments: Array.isArray(parsed.comments) ? parsed.comments : [],
        learnings: Array.isArray(parsed.learnings) ? parsed.learnings : [],
        retirements: Array.isArray(parsed.retirements) ? parsed.retirements : [],
        assumptionDecisions: Array.isArray(parsed.assumptionDecisions) ? parsed.assumptionDecisions : [],
        settledSections: Array.isArray(parsed.settledSections) ? parsed.settledSections : [],
        rounds: Array.isArray(parsed.rounds) ? parsed.rounds : [],
      };
    } catch (error) {
      if (error?.code === 'ENOENT') return emptyStore();
      const retryable = RETRYABLE_FS_CODES.has(error?.code) || error?.name === 'SyntaxError';
      if (!retryable || attempt === delays.length) throw error;
      sleepSync(delays[attempt]);
    }
  }
  return emptyStore();
}

export function writeStore(storePath, store) {
  const dir = path.dirname(path.resolve(storePath));
  mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.review-comments.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`);
  writeFileSync(tmp, JSON.stringify(store, null, 2) + '\n', 'utf8');
  const delays = [15, 30, 60, 100, 150];
  try {
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        renameSync(tmp, storePath);
        return;
      } catch (error) {
        if (!RETRYABLE_FS_CODES.has(error?.code) || attempt === delays.length) throw error;
        sleepSync(delays[attempt]);
      }
    }
  } catch (error) {
    try { unlinkSync(tmp); } catch {}
    throw error;
  }
}

export function formatText(comments, label = 'review store', storeMeta = null) {
  const headerLines = [];
  if (storeMeta && typeof storeMeta === 'object') {
    const verdictParts = [];
    if (storeMeta.mark !== null && storeMeta.mark !== undefined) verdictParts.push(`mark ${storeMeta.mark}/10`);
    if (storeMeta.direction) {
      const hint = storeMeta.direction === 'rethink'
        ? ' (rethink from scratch: do not polish current layout; explicitly list which active Settled Treatments or soft rules are temporarily loosened for the fresh round)'
        : storeMeta.direction === 'approve'
          ? ' (approved / settled: lock this direction and carry it forward)'
          : '';
      verdictParts.push(`direction ${storeMeta.direction}${hint}`);
    }
    if (verdictParts.length) headerLines.push(`Verdict: ${verdictParts.join(' | ')}`);
    if (storeMeta.sendNote) headerLines.push(`Overall note: ${storeMeta.sendNote}`);
    const approvedLearnings = Array.isArray(storeMeta.learnings)
      ? storeMeta.learnings.filter((l) => l.status === 'approved')
      : [];
    if (approvedLearnings.length) {
      headerLines.push('Approved learnings to apply (human-approved):');
      for (const l of approvedLearnings) {
        headerLines.push(`  - ${l.id} [${l.scope}] ${l.rule} (why: ${l.why}) -> run: npm run design:review -- apply-learning ${l.id}`);
      }
    }
    const openRetirements = Array.isArray(storeMeta.retirements)
      ? storeMeta.retirements.filter((r) => r.status === 'open')
      : [];
    if (openRetirements.length) {
      headerLines.push('Queued rule retirements (human-requested):');
      for (const r of openRetirements) {
        headerLines.push(`  - ${r.id} [${r.target}] ${r.match}${r.reason ? ` (${r.reason})` : ''} -> run: npm run design:review -- retire-rule --id ${r.id}`);
      }
    }
    const pendingAssumptions = Array.isArray(storeMeta.assumptionDecisions)
      ? storeMeta.assumptionDecisions.filter((a) => a.status === 'confirmed' || a.status === 'rejected')
      : [];
    if (pendingAssumptions.length) {
      headerLines.push('Brief assumption decisions (human-decided):');
      for (const a of pendingAssumptions) {
        headerLines.push(`  - ${a.id} [${a.status}] ${a.text}${a.note ? ` (${a.note})` : ''} -> run: npm run design:review -- apply-assumption ${a.id}`);
      }
    }
  }
  const header = headerLines.join('\n');

  const hiddenCount = Array.isArray(storeMeta?.comments)
    ? storeMeta.comments.filter((c) => !isActiveStatus(c.status)).length
    : 0;
  if (!comments.length) {
    if (hiddenCount > 0) {
      const hint = `${hiddenCount} resolved/dismissed; pass --all to view`;
      return header
        ? `${header}\n\n(No open comments; ${hint}.)`
        : `No comments to act on in ${label} (${hint}).`;
    }
    return header ? `${header}\n\n(No element comments.)` : `No comments to act on in ${label}.`;
  }
  const body = comments.map((comment, index) => {
    const vp = comment.viewport ? ` @ ${comment.viewport.width}×${comment.viewport.height}` : '';
    const paneTag = comment.pane ? ` [${comment.pane}]` : '';
    const scopeTag = comment.kind === 'site' || comment.scope === 'shared' ? ' [shared]' : '';
    const authorTag = comment.author === 'client'
      ? (comment.authorName ? ` [client: ${comment.authorName}]` : ' [client]')
      : '';
    const scrollTag = Number.isFinite(comment.scrollY) && comment.scrollY > 0 ? ` scrollY=${comment.scrollY}` : '';
    const box = comment.box ? `${comment.box.width}×${comment.box.height} at ${comment.box.x},${comment.box.y}` : null;
    const region = comment.region ? `${comment.region.width}×${comment.region.height} at ${comment.region.x},${comment.region.y}` : null;
    const nearbyList = Array.isArray(comment.nearby) && comment.nearby.length
      ? comment.nearby.map((item) => item.selector || item.label).filter(Boolean).join(', ')
      : '';
    const groupList = Array.isArray(comment.group) && comment.group.length > 1
      ? comment.group.map((item) => item.selector).filter(Boolean).join(', ')
      : '';
    const styleObj = comment.styles || (Array.isArray(comment.group) ? comment.group[0]?.styles : null);
    const stylesList = styleObj && typeof styleObj === 'object'
      ? Object.entries(styleObj).map(([k, v]) => `${k}=${v}`).join(', ')
      : '';
    const tagsList = Array.isArray(comment.tags) && comment.tags.length
      ? comment.tags.join(', ')
      : '';
    const vd = comment.variantDecision && typeof comment.variantDecision === 'object' ? comment.variantDecision : null;
    const decisionLine = vd
      ? (() => {
        const isIns = vd.mode === 'insert' || comment.kind === 'insert';
        const keyTxt = vd.key ? ` variant ${String(vd.key).toUpperCase()}` : '';
        const lblTxt = vd.variantLabel ? ` (${vd.variantLabel})` : '';
        const gramTxt = vd.grammar ? ` [grammar: ${vd.grammar}]` : '';
        const posTxt = isIns && vd.insertPosition ? ` ${vd.insertPosition} ${comment.sectionLabel || comment.selector || 'anchor'}` : '';
        if (vd.action === 'keep') {
          return `  decision: keep${keyTxt}${lblTxt}${gramTxt} [${isIns ? 'insert' : 'remix'}${posTxt}] — promote this preview into site source and clean up the staged preview`;
        }
        if (vd.action === 'iterate') {
          return `  decision: iterate${keyTxt}${lblTxt}${gramTxt} [${isIns ? 'insert' : 'remix'}${posTxt}]`;
        }
        return `  decision: ${vd.action}${keyTxt} [${isIns ? 'insert' : 'remix'}]`;
      })()
      : null;
    const remixLine = comment.kind === 'remix' && !vd
      ? `  remix:   ${comment.variantCount || 3} variants${Array.isArray(comment.intentTags) && comment.intentTags.length ? ` [${comment.intentTags.join(', ')}]` : ''}\n  guide:   read AGENTS.md Art Direction Record + target .astro source + .agents/skills/site-art-direction/references/section-remix.md; check A/B/C in Dual (1440 + 390) before handing off`
      : null;
    const grammarLines = !vd && (comment.kind === 'remix' || comment.kind === 'insert') && Array.isArray(comment.layoutGrammars) && comment.layoutGrammars.length
      ? [
        `  grammars: build each variant from its dealt design:layout blueprint (${comment.layoutGrammars.length} structurally divergent grammars):`,
        ...comment.layoutGrammars.map((g) => {
          const cols = g.desktopColumns ? ` cols=${g.desktopColumns}` : '';
          const desk = g.desktopAreas ? ` | desktop: ${g.desktopAreas}${cols}` : '';
          const phone = g.phoneAreas ? ` | phone: ${g.phoneAreas}` : '';
          return `    ${String(g.key || '').toUpperCase()}: [${g.part || g.source || 'layout'}] ${g.id}${g.note ? ` — ${g.note}` : ''}${desk}${phone}`;
        }),
      ]
      : [];
    const mediaLine = Array.isArray(comment.mediaAssets) && comment.mediaAssets.length
      ? `  media:   ${comment.mediaAssets.join(' | ')}`
      : null;
    const orderLine = Array.isArray(comment.sectionOrder) && comment.sectionOrder.length
      ? `  order:   ${comment.sectionOrder.map((s, i) => `${i + 1}. ${s.label || s.selector}`).join(' -> ')}`
      : null;
    const insertGround = comment.targetGround || comment.insertSpec?.targetGround || '';
    const insertLine = comment.kind === 'insert' && comment.insertSpec
      ? `  insert:  ${comment.insertSpec.sectionType} (${comment.variantCount || 3} variants) ${comment.insertSpec.position} ${comment.insertSpec.anchorSelector}${comment.insertSpec.anchorLabel ? ` (${comment.insertSpec.anchorLabel})` : ''}\n  guide:   publish previews with variant-publish --mode insert --position ${comment.insertSpec.position} --section "${comment.insertSpec.anchorSelector}" --id <id> --key a|b|c; check in Dual (1440 + 390)`
      : null;
    const focalLines = comment.kind === 'focal' && comment.focalSpec
      ? (() => {
        const fs = comment.focalSpec;
        const compTag = fs.component ? ` [${fs.component}]` : '';
        const beforeTag = fs.beforeFocus && fs.beforeFocus !== fs.focus ? ` (was ${fs.beforeFocus})` : '';
        const c = fs.contrast && typeof fs.contrast === 'object' ? fs.contrast : null;
        let contrastLine = null;
        if (c) {
          if (c.tainted || c.status === 'tainted') {
            contrastLine = '  contrast: unavailable (cross-origin image blocked canvas pixel sampling)';
          } else if (c.status === 'no-overlay' || !Array.isArray(c.items) || !c.items.length) {
            contrastLine = '  contrast: no overlay text detected over image';
          } else {
            const summary = c.needsScrim
              ? `FAIL (${c.worstRatio ?? c.items[0].minRatio}:1 min, scrim needed)`
              : `PASS (${c.worstRatio ?? c.items[0].minRatio}:1 min)`;
            const details = c.items.slice(0, 4).map((it) => (
              `${it.label}${it.text ? ` "${it.text}"` : ''}: ${it.minRatio}:1 ${it.level}${it.pane ? ` [${it.pane}]` : ''}${it.textHex && it.sampleHex ? ` (${it.textHex} on ${it.sampleHex})` : ''}`
            )).join('; ');
            contrastLine = `  contrast: ${summary} — ${details}`;
          }
        }
        const propHint = fs.component === 'MediaStage'
          ? `set focus="${fs.focus}" on this MediaStage`
          : fs.component === 'PhotoSet'
            ? `set focus: "${fs.focus}" on this PhotoSet item`
            : fs.component === 'Card'
              ? `set imageFocus="${fs.focus}" on this Card`
              : fs.component === 'ResponsiveImage'
                ? `set focus="${fs.focus}" on this ResponsiveImage`
                : `set object-position: ${fs.focus} on this image`;
        const scrimHint = c?.needsScrim ? '; add or darken scrim behind failing overlay text' : '';
        const fastFocalSupported = fs.component === 'MediaStage' || fs.component === 'ResponsiveImage' || fs.component === 'Card';
        const sourceIsSelfComponent = Boolean(
          comment.source?.file && fastFocalSupported && new RegExp(`(?:^|/)${fs.component}\\.astro$`, 'i').test(comment.source.file),
        );
        const fastFocalCmd = fastFocalSupported && comment.id
          ? (comment.source?.file && !sourceIsSelfComponent
            ? ` — fast-path: npm run design:review -- apply-focal ${comment.id} --write --resolve`
            : ` — fast-path: npm run design:review -- apply-focal ${comment.id} --file <caller.astro> --line <n> --write --resolve`)
          : '';
        return [
          `  focal:   focus="${fs.focus}"${beforeTag}${compTag}`,
          fs.src ? `  image:   ${fs.src}` : null,
          contrastLine,
          `  guide:   ${propHint}${scrimHint}${fastFocalCmd}`,
        ].filter(Boolean);
      })()
      : [];
    const carryLines = comment.kind === 'carry' && comment.carrySpec
      ? (() => {
        const cs = comment.carrySpec;
        const dnaStr = formatDnaLine(cs.dna);
        const layoutNote = cs.dna?.layoutHint ? ` (do not repeat ${cs.dna.layoutHint})` : '';
        const settledMatch = Array.isArray(storeMeta?.settledSections)
          ? storeMeta.settledSections.find((item) => (cs.fromSettledId && item.id === cs.fromSettledId) || (item.route === cs.fromRoute && item.selector === cs.fromSelector))
          : null;
        const sourceCapture = cs.fromCapture || settledMatch?.capture || '';
        const storeDirHint = (() => {
          if (typeof label !== 'string' || !/\.json$/i.test(label.trim())) return '';
          const rawDir = path.dirname(label.trim()).replace(/\\/g, '/');
          if (!rawDir || rawDir === '.') return '';
          const relFromCwd = path.relative(process.cwd(), path.resolve(rawDir)).replace(/\\/g, '/');
          return relFromCwd && !relFromCwd.startsWith('..') && !path.isAbsolute(relFromCwd) ? relFromCwd : rawDir;
        })();
        const sourceCaptureLine = sourceCapture
          ? `  source-capture: ${sourceCapture}${storeDirHint ? ` (path: ${storeDirHint}/${sourceCapture})` : ' (relative to store directory)'}`
          : null;
        return [
          `  carry:   from ${cs.fromLabel || cs.fromSelector} (${cs.fromRoute || '/'} ${cs.fromSelector}) -> ${cs.targetLabel || cs.targetSelector} (${cs.targetRoute || comment.page || '/'} ${cs.targetSelector})`,
          dnaStr ? `  dna:     ${dnaStr}` : null,
          sourceCaptureLine,
          `  guide:   match this settled section's surface, type, border/radius, and rhythm physics while diverging layout geometry${layoutNote}; keep audit/settled/ exemplar in sync`,
        ].filter(Boolean);
      })()
      : [];
    const revertLines = comment.kind === 'revert' && comment.revertSpec
      ? (() => {
        const rs = comment.revertSpec;
        return [
          `  revert:  section ${rs.sectionLabel || rs.sectionSelector} (${rs.sectionSelector}) -> ${rs.roundLabel || rs.roundId} (${rs.roundId}${rs.snapshotFile ? `, snapshot: ${rs.snapshotFile}` : ''})`,
          Array.isArray(rs.resolvedNoteIds) && rs.resolvedNoteIds.length ? `  reverses: ${rs.resolvedNoteIds.join(', ')}` : null,
          `  guide:   restore only this section's markup and styles to match ${rs.roundLabel || rs.roundId} without rolling back other sections${rs.snapshotFile ? `; inspect ${rs.snapshotFile} for exact prior structure/styles` : ''}`,
        ].filter(Boolean);
      })()
      : [];
    const groundLine = insertGround ? `  ground:  ${insertGround}` : null;
    const cmsLine = comment.promoteToBlock === true ? '  cms:     Editable as CMS block' : null;
    const sourceLine = (() => {
      const s = comment.source;
      if (!s || typeof s !== 'object') return null;
      const loc = s.file ? `${s.file}${s.line ? `:${s.line}${s.column ? `:${s.column}` : ''}` : ''}` : '';
      const island = s.island ? `${s.exportName ? `${s.exportName} @ ` : ''}${s.island}` : '';
      if (loc && island) return `  source:  ${loc} (island: ${island})`;
      if (loc) return `  source:  ${loc}`;
      if (island) return `  source:  island ${island}`;
      return null;
    })();
    const rt = comment.runtime && typeof comment.runtime === 'object' ? comment.runtime : null;
    const stateParts = [];
    if (Array.isArray(rt?.interactionState) && rt.interactionState.length) stateParts.push(rt.interactionState.join(' '));
    if (rt?.mediaState?.colorScheme) stateParts.push(rt.mediaState.colorScheme);
    if (rt?.mediaState?.reducedMotion) stateParts.push('reduced-motion');
    const stateLine = stateParts.length ? `  state:   ${stateParts.join(', ')}` : null;
    const a11yParts = [];
    if (rt?.a11y?.role) a11yParts.push(`role=${rt.a11y.role}`);
    if (rt?.a11y?.ariaLabel) a11yParts.push(`aria-label="${rt.a11y.ariaLabel}"`);
    if (rt?.a11y?.tabindex !== undefined && rt?.a11y?.tabindex !== '') a11yParts.push(`tabindex=${rt.a11y.tabindex}`);
    const a11yLine = a11yParts.length ? `  a11y:    ${a11yParts.join(' ')}` : null;
    const brokenLine = Array.isArray(rt?.brokenImages) && rt.brokenImages.length
      ? `  broken:  ${rt.brokenImages.join('; ')}`
      : null;
    const errorsLine = Array.isArray(rt?.recentErrors) && rt.recentErrors.length
      ? `  errors:  ${rt.recentErrors.join(' | ')}`
      : null;
    const tunerLines = Array.isArray(comment.tunerChanges) && comment.tunerChanges.length
      ? comment.tunerChanges.map((item) => `  change:  ${item.target} { ${item.property}: ${item.before} -> ${item.after}${item.token ? ` [token: ${item.token}]` : ''} }`)
      : [];
    const tunerGuideLine = (() => {
      if (comment.kind !== 'tune' || !Array.isArray(comment.tunerChanges) || !comment.tunerChanges.length) return null;
      const cmds = [];
      let totalEligible = 0;
      for (const item of comment.tunerChanges) {
        if (!/^--[a-z0-9-]+$/i.test(String(item?.property || ''))) continue;
        const val = String(item?.after ?? '').trim();
        if (!val || /[\r\n;{}]/.test(val)) continue;
        totalEligible += 1;
        if (cmds.length >= 3) continue;
        const target = String(item?.target || '');
        const scope = /dark/i.test(target)
          ? 'dark'
          : (/light/i.test(target)
            ? 'light'
            : ((item.property === '--color-link' || item.property.startsWith('--layout-') || item.property.startsWith('--measure-') || item.property.startsWith('--shader-')) ? 'root' : 'theme'));
        cmds.push(`npm run design:review -- apply-token --var ${item.property} --value ${JSON.stringify(val)} --file src/styles/global.css --scope ${scope} --write`);
      }
      if (!cmds.length) return null;
      const extra = totalEligible > cmds.length ? ` (+${totalEligible - cmds.length} more)` : '';
      return `  guide:   fast-path apply: ${cmds.join(' ; ')}${extra}`;
    })();
    const copyLines = Array.isArray(comment.copyChanges) && comment.copyChanges.length
      ? comment.copyChanges.map((item) => `  copy:    ${item.selector}: "${item.before}" -> "${item.after}"`)
      : [];
    const copyGuideLine = comment.kind === 'copy' && Array.isArray(comment.copyChanges) && comment.copyChanges.length && comment.id
      ? (comment.source?.file
        ? `  guide:   fast-path apply: npm run design:review -- apply-copy ${comment.id} --write --resolve`
        : `  guide:   fast-path apply: npm run design:review -- apply-copy ${comment.id} --file <path> --write --resolve`)
      : null;
    const doubtLines = comment.kind === 'doubt'
      ? [
        comment.question ? `  doubt:   ${comment.question}` : null,
        Array.isArray(comment.options) && comment.options.length ? `  options: ${comment.options.join(' | ')}` : null,
        comment.ruleRef ? `  rule:    ${comment.ruleRef}` : null,
        comment.resolution?.choice ? `  call:    ${comment.resolution.choice}${comment.resolution.note ? ` (${comment.resolution.note})` : ''}` : '  call:    (awaiting owner decision)',
      ].filter(Boolean)
      : [];
    const compassLines = comment.kind === 'compass' && comment.compassSpec
      ? (() => {
        const cs = comment.compassSpec;
        const stepBit = cs.step > 1 ? ` · step ${cs.step}` : '';
        const nudgeBit = Array.isArray(cs.nudges) && cs.nudges.length ? ` · nudges: ${cs.nudges.join(', ')}` : '';
        const tokenBits = [];
        if (cs.tokens && typeof cs.tokens === 'object') {
          for (const [k, v] of Object.entries(cs.tokens)) tokenBits.push(`${k}=${v}`);
        }
        if (Number.isFinite(cs.displayScale) && Math.abs(cs.displayScale - 1) > 0.005) tokenBits.push(`displayScale=${cs.displayScale}×`);
        if (Number.isFinite(cs.rhythmScale) && Math.abs(cs.rhythmScale - 1) > 0.005) tokenBits.push(`rhythmScale=${cs.rhythmScale}×`);
        if (Number.isFinite(cs.radiusPx)) tokenBits.push(`--radius-card=${cs.radiusPx}px`);
        if (Number.isFinite(cs.displayWeight)) tokenBits.push(`displayWeight=${cs.displayWeight}`);
        if (cs.displayTracking) tokenBits.push(`displayTracking=${cs.displayTracking}`);
        const fontBits = [];
        if (cs.fontSpec?.display) fontBits.push(`display=${cs.fontSpec.display}`);
        if (cs.fontSpec?.body) fontBits.push(`body=${cs.fontSpec.body}`);
        return [
          `  compass: ${cs.label || cs.quadrant} (Quiet↔Expressive ${cs.x}%, Editorial↔Architectural ${cs.y}%)${stepBit}${nudgeBit}`,
          tokenBits.length ? `  tokens:  ${tokenBits.join(', ')}` : null,
          fontBits.length ? `  fonts:   ${fontBits.join(' | ')}` : null,
          cs.contrast ? `  contrast: min text/page ${cs.contrast}:1` : null,
          '  guide:   update src/styles/global.css tokens and the Art Direction Record in AGENTS.md (keep --color-link >= 4.5:1 on dark grounds and pick a valid check:art-direction Aesthetic Lane: Technical Systems, Product-Led Minimalism, Editorial Paper, Luminous Futurism, Atelier & Craft, Civic & Community, Club & Fixture, or Custom / existing brand — <rationale>); when switching default light/dark ground, align Base.astro default surface prop (surface="dark" or surface="light") and verify with npm run design:tokens, npm run check:art-direction, and 1440px/390px review',
        ].filter(Boolean);
      })()
      : [];
    const motionLines = comment.kind === 'motion' && comment.motionSpec
      ? (() => {
        const ms = comment.motionSpec;
        const speedBit = Number.isFinite(ms.speed) && Math.abs(ms.speed - 1) > 0.01 ? ` (${ms.speed}x slow-mo)` : '';
        const pausedBit = ms.paused ? ' (paused)' : '';
        const tierBit = ms.motionTier ? ` [tier: ${ms.motionTier}]` : '';
        const frames = Array.isArray(ms.frames) ? ms.frames : [];
        const frameStr = frames.length
          ? frames.map((f) => `${f.pinned ? '*' : ''}${f.progressPct}%${f.capture ? ` -> ${f.capture}` : ''}`).join(' | ')
          : '';
        return [
          `  motion:  ${ms.progressPct}% scroll${speedBit}${pausedBit}${tierBit} [${frames.length || 5}-frame filmstrip]`,
          frameStr ? `  frames:  ${frameStr}` : null,
          `  guide:   inspect the ${frames.length || 5}-frame motion filmstrip around ${ms.progressPct}% scroll (especially starred frame *${ms.progressPct}%) and adjust choreography timing, easing, or seam overlap in the target section or motion script`,
        ].filter(Boolean);
      })()
      : [];
    const lines = [
      `#${index + 1} ${comment.id} [${comment.status}] ${comment.page}${vp}${paneTag}${scopeTag}${authorTag}${scrollTag}`,
      `  element: ${comment.selector}${comment.label ? ` (${comment.label})` : ''}`,
      comment.sectionSelector ? `  section: ${comment.sectionSelector}${comment.sectionLabel ? ` (${comment.sectionLabel})` : ''}` : null,
      comment.stressPreset ? `  stress:  ${comment.stressPreset}` : null,
      comment.capture ? `  capture: ${comment.capture}` : null,
      sourceLine,
      comment.elementText ? `  text:    ${comment.elementText}` : null,
      box ? `  box:     ${box}` : null,
      region ? `  region:  ${region}` : null,
      nearbyList ? `  nearby:  ${nearbyList}` : null,
      groupList ? `  group:   ${groupList}` : null,
      stylesList ? `  styles:  ${stylesList}` : null,
      stateLine,
      a11yLine,
      brokenLine,
      errorsLine,
      tagsList ? `  tags:    ${tagsList}` : null,
      decisionLine,
      remixLine,
      ...grammarLines,
      mediaLine,
      orderLine,
      insertLine,
      ...focalLines,
      ...compassLines,
      ...motionLines,
      ...carryLines,
      ...revertLines,
      groundLine,
      cmsLine,
      ...doubtLines,
      ...tunerLines,
      tunerGuideLine,
      ...copyLines,
      copyGuideLine,
      comment.text ? `  note:    ${comment.text}` : null,
    ];
    for (const reply of comment.replies ?? []) {
      lines.push(`  reply:   [${reply.author || 'agent'}] ${reply.text}`);
    }
    return lines.filter(Boolean).join('\n');
  }).join('\n\n');
  return header ? `${header}\n\n${body}` : body;
}

export function normalizeRoute(page) {
  const raw = String(page ?? '/').trim().slice(0, 300) || '/';
  if (raw === '*') return '*';
  return /^\/(?:index\.html?)?$/i.test(raw) ? '/' : raw;
}

const ALLOWED_KINDS = new Set(['element', 'group', 'region', 'tune', 'copy', 'remix', 'reorder', 'insert', 'site', 'doubt', 'carry', 'revert', 'focal', 'compass', 'motion']);
const ALLOWED_STRESS_PRESETS = new Set(STRESS_PRESETS);
export const SECTION_TYPES = Object.freeze([
  'Editorial band', 'Feature split', 'Index / List', 'Gallery',
  'Pricing', 'Reviews / Proof', 'FAQ', 'Call to action', 'Comparison', 'Metrics / Facts',
  'Schedule / Facts', 'Process', 'Team', 'Contact', 'Custom',
]);
const ALLOWED_INTENT_TAGS = new Set(REMIX_INTENT_TAGS);
const STYLE_ALLOWLIST = ['fontSize', 'lineHeight', 'fontWeight', 'color', 'backgroundColor', 'padding', 'gap', 'borderRadius'];

export function sanitizeStyles(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out = {};
  for (const key of STYLE_ALLOWLIST) {
    if (raw[key] === undefined || raw[key] === null) continue;
    const val = String(raw[key]).trim().slice(0, 80);
    if (val) out[key] = val;
  }
  return Object.keys(out).length ? out : undefined;
}

function sanitizeBox(raw) {
  if (!raw || !['x', 'y', 'width', 'height'].every((k) => Number.isFinite(Number(raw[k])))) return undefined;
  return { x: Math.round(Number(raw.x)), y: Math.round(Number(raw.y)), width: Math.round(Number(raw.width)), height: Math.round(Number(raw.height)) };
}

export function normalizeSourcePath(raw) {
  const str = String(raw ?? '').trim().replace(/\\/g, '/');
  if (!str) return '';
  const marker = /(?:^|\/)((?:profiles\/[^/]+\/project\/)?src\/.+)$/.exec(str);
  if (marker) return marker[1].slice(0, 260);
  if (/^[A-Za-z]:\//.test(str) || /^\/(?:Users|home|var|tmp|opt|mnt)\//i.test(str)) {
    const parts = str.split('/').filter(Boolean);
    return parts.slice(-3).join('/').slice(0, 260);
  }
  return str.slice(0, 260);
}

function sanitizeSource(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const file = normalizeSourcePath(raw.file);
  const island = normalizeSourcePath(raw.island);
  const exportName = raw.exportName ? String(raw.exportName).trim().slice(0, 80) : '';
  const line = Number.isInteger(Number(raw.line)) && Number(raw.line) > 0 ? Number(raw.line) : undefined;
  const column = Number.isInteger(Number(raw.column)) && Number(raw.column) > 0 ? Number(raw.column) : undefined;
  if (!file && !island) return undefined;
  return {
    ...(file ? { file } : {}),
    ...(line ? { line } : {}),
    ...(column ? { column } : {}),
    ...(island ? { island } : {}),
    ...(exportName ? { exportName } : {}),
  };
}

function sanitizeRuntime(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const interactionState = Array.isArray(raw.interactionState)
    ? Array.from(new Set(raw.interactionState.map((s) => String(s ?? '').trim()).filter((s) => ALLOWED_INTERACTION_STATES.has(s))))
    : undefined;
  let mediaState;
  if (raw.mediaState && typeof raw.mediaState === 'object' && !Array.isArray(raw.mediaState)) {
    const scheme = raw.mediaState.colorScheme === 'dark' || raw.mediaState.colorScheme === 'light' ? raw.mediaState.colorScheme : undefined;
    const reduced = typeof raw.mediaState.reducedMotion === 'boolean' ? raw.mediaState.reducedMotion : undefined;
    const dprNum = Number(raw.mediaState.dpr);
    const dpr = Number.isFinite(dprNum) && dprNum >= 0.5 && dprNum <= 6 ? Math.round(dprNum * 100) / 100 : undefined;
    if (scheme || reduced !== undefined || dpr !== undefined) {
      mediaState = { ...(scheme ? { colorScheme: scheme } : {}), ...(reduced !== undefined ? { reducedMotion: reduced } : {}), ...(dpr !== undefined ? { dpr } : {}) };
    }
  }
  let a11y;
  if (raw.a11y && typeof raw.a11y === 'object' && !Array.isArray(raw.a11y)) {
    const role = raw.a11y.role ? String(raw.a11y.role).trim().slice(0, 60) : '';
    const ariaLabel = raw.a11y.ariaLabel ? String(raw.a11y.ariaLabel).trim().slice(0, 120) : '';
    const tabindex = raw.a11y.tabindex !== undefined && raw.a11y.tabindex !== null && String(raw.a11y.tabindex).trim() !== ''
      ? String(raw.a11y.tabindex).trim().slice(0, 12)
      : '';
    if (role || ariaLabel || tabindex) {
      a11y = { ...(role ? { role } : {}), ...(ariaLabel ? { ariaLabel } : {}), ...(tabindex ? { tabindex } : {}) };
    }
  }
  const brokenImages = Array.isArray(raw.brokenImages)
    ? raw.brokenImages.slice(0, 5).map((item) => String(item ?? '').trim().slice(0, 200)).filter(Boolean)
    : undefined;
  const recentErrors = Array.isArray(raw.recentErrors)
    ? raw.recentErrors.slice(0, 5).map((item) => String(item ?? '').trim().slice(0, 200)).filter(Boolean)
    : undefined;
  const out = {
    ...(interactionState?.length ? { interactionState } : {}),
    ...(mediaState ? { mediaState } : {}),
    ...(a11y ? { a11y } : {}),
    ...(brokenImages?.length ? { brokenImages } : {}),
    ...(recentErrors?.length ? { recentErrors } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

export function sanitizeSendInput(body = {}) {
  const rawDirection = body.direction;
  let direction = null;
  if (rawDirection !== undefined && rawDirection !== null && rawDirection !== '') {
    const candidate = String(rawDirection).trim();
    if (!ALLOWED_DIRECTIONS.has(candidate)) return { error: 'Invalid direction.' };
    direction = candidate;
  }

  const rawMark = body.mark;
  let mark = null;
  if (rawMark !== undefined && rawMark !== null && rawMark !== '') {
    const parsed = Number(rawMark);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10) {
      return { error: 'Mark must be a number between 0 and 10.' };
    }
    mark = Math.round(parsed * 10) / 10;
  }

  const rawNote = body.note !== undefined ? body.note : body.sendNote;
  const sendNote = typeof rawNote === 'string' ? rawNote.trim().slice(0, 600) : '';
  return { direction, mark, sendNote };
}

export function sanitizeCommentInput(body) {
  const text = String(body.text ?? '').trim();
  const tags = Array.isArray(body.tags)
    ? Array.from(new Set(body.tags.map((item) => String(item ?? '').trim()).filter((tag) => ALLOWED_TAGS.has(tag)))).slice(0, QUICK_TAGS.length)
    : undefined;
  const copyChanges = Array.isArray(body.copyChanges)
    ? body.copyChanges.slice(0, 40).map((item) => ({
      selector: String(item?.selector ?? '').trim().slice(0, 400),
      label: item?.label ? String(item.label).trim().slice(0, 120) : '',
      before: String(item?.before ?? '').trim().slice(0, 1000),
      after: String(item?.after ?? '').trim().slice(0, 1000),
    })).filter((item) => item.selector && item.before !== item.after)
    : undefined;
  const isSiteKind = body.kind === 'site' || body.scope === 'shared';
  const page = isSiteKind && (!body.page || body.page === '*') ? '*' : normalizeRoute(body.page);
  const scope = isSiteKind ? 'shared' : undefined;
  const rawStress = typeof body.stressPreset === 'string' ? body.stressPreset.trim().toLowerCase() : '';
  const stressPreset = rawStress && ALLOWED_STRESS_PRESETS.has(rawStress) && rawStress !== 'real' ? rawStress : undefined;
  const selector = String(body.selector ?? (isSiteKind ? 'site' : 'body')).slice(0, 400) || (isSiteKind ? 'site' : 'body');
  const label = body.label ? String(body.label).slice(0, 120) : '';
  const elementText = body.elementText ? String(body.elementText).slice(0, 200) : '';
  const viewport = body.viewport && Number.isFinite(Number(body.viewport.width)) && Number.isFinite(Number(body.viewport.height))
    ? { width: Math.round(Number(body.viewport.width)), height: Math.round(Number(body.viewport.height)) }
    : undefined;
  const box = sanitizeBox(body.box);
  const styles = sanitizeStyles(body.styles);
  const region = sanitizeBox(body.region);
  const nearby = Array.isArray(body.nearby)
    ? body.nearby.slice(0, 6).map((item) => ({
      selector: String(item?.selector ?? '').trim().slice(0, 400),
      label: item?.label ? String(item.label).trim().slice(0, 120) : '',
      elementText: item?.elementText ? String(item.elementText).trim().slice(0, 200) : '',
    })).filter((item) => item.selector)
    : undefined;
  const source = sanitizeSource(body.source);
  const runtime = sanitizeRuntime(body.runtime);
  const pane = ['desktop', 'phone', 'single'].includes(body.pane) ? body.pane : undefined;
  const sectionSelector = typeof body.sectionSelector === 'string' && body.sectionSelector.trim()
    ? body.sectionSelector.trim().slice(0, 260)
    : undefined;
  const sectionLabel = typeof body.sectionLabel === 'string' && body.sectionLabel.trim()
    ? body.sectionLabel.trim().slice(0, 80)
    : undefined;
  const scrollY = body.scrollY !== undefined && Number.isFinite(Number(body.scrollY)) && Number(body.scrollY) >= 0
    ? Math.min(200000, Math.round(Number(body.scrollY)))
    : undefined;
  const capture = sanitizeCapturePath(body.capture);
  const intentTags = Array.isArray(body.intentTags)
    ? Array.from(new Set(body.intentTags.map((item) => String(item ?? '').trim()).filter((tag) => ALLOWED_INTENT_TAGS.has(tag)))).slice(0, REMIX_INTENT_TAGS.length)
    : undefined;
  const variantCount = body.variantCount !== undefined
    ? (Number(body.variantCount) === 2 ? 2 : 3)
    : undefined;
  const mediaAssets = Array.isArray(body.mediaAssets)
    ? body.mediaAssets.slice(0, 8).map((u) => String(u ?? '').trim().slice(0, 320)).filter((u) => u && (/^\//.test(u) || /^https?:\/\//i.test(u)))
    : undefined;
  const sectionOrder = Array.isArray(body.sectionOrder)
    ? body.sectionOrder.slice(0, 40).map((s) => ({
      selector: String(s?.selector ?? '').trim().slice(0, 260),
      label: String(s?.label ?? '').trim().slice(0, 80),
    })).filter((s) => s.selector)
    : undefined;
  const rawTargetGround = String(body.targetGround ?? body.insertSpec?.targetGround ?? '').trim().toLowerCase();
  const targetGround = rawTargetGround && rawTargetGround !== 'default' && /^[a-z0-9][a-z0-9_-]{0,59}$/.test(rawTargetGround)
    ? rawTargetGround
    : undefined;
  const promoteToBlock = body.promoteToBlock === true ? true : undefined;
  const insertSpec = body.insertSpec && typeof body.insertSpec === 'object'
    ? (() => {
      const anchorSelector = String(body.insertSpec.anchorSelector ?? '').trim().slice(0, 260);
      if (!anchorSelector) return undefined;
      const position = body.insertSpec.position === 'before' ? 'before' : 'after';
      const anchorLabel = String(body.insertSpec.anchorLabel ?? '').trim().slice(0, 80);
      const rawType = String(body.insertSpec.sectionType ?? '').replace(/[\r\n\t\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
      const sectionType = rawType || 'Custom';
      return {
        position,
        anchorSelector,
        anchorLabel,
        sectionType,
        ...(targetGround ? { targetGround } : {}),
      };
    })()
    : undefined;
  const group = Array.isArray(body.group) && body.group.length > 1
    ? body.group.slice(0, 20).map((item) => {
      const itemStyles = sanitizeStyles(item?.styles);
      return {
        selector: String(item?.selector ?? '').slice(0, 400),
        label: item?.label ? String(item.label).slice(0, 120) : '',
        elementText: item?.elementText ? String(item.elementText).slice(0, 200) : '',
        box: sanitizeBox(item?.box),
        ...(itemStyles ? { styles: itemStyles } : {}),
      };
    }).filter((item) => item.selector)
    : undefined;
  const tunerChanges = Array.isArray(body.tunerChanges)
    ? body.tunerChanges.slice(0, 40).map((item) => {
      const rawToken = typeof item?.token === 'string' ? item.token.trim() : '';
      const token = /^--[a-zA-Z0-9_-]{1,64}$/.test(rawToken) ? rawToken : undefined;
      return {
        target: String(item?.target ?? '').trim().slice(0, 200),
        property: String(item?.property ?? '').trim().slice(0, 120),
        before: String(item?.before ?? '').trim().slice(0, 120),
        after: String(item?.after ?? '').trim().slice(0, 120),
        ...(token ? { token } : {}),
      };
    }).filter((item) => item.target && item.property)
    : undefined;
  const variantDecision = body.variantDecision && typeof body.variantDecision === 'object'
    ? (() => {
      const action = ['keep', 'iterate', 'discard'].includes(body.variantDecision.action) ? body.variantDecision.action : '';
      const remixId = typeof body.variantDecision.remixId === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(body.variantDecision.remixId)
        ? body.variantDecision.remixId
        : '';
      if (!action || !remixId) return undefined;
      const mode = body.variantDecision.mode === 'insert' ? 'insert' : 'replace';
      const key = typeof body.variantDecision.key === 'string' && /^[a-z]$/i.test(body.variantDecision.key.trim())
        ? body.variantDecision.key.trim().toLowerCase()
        : undefined;
      const variantLabel = typeof body.variantDecision.variantLabel === 'string' && body.variantDecision.variantLabel.trim()
        ? body.variantDecision.variantLabel.trim().slice(0, 60)
        : undefined;
      const grammar = typeof body.variantDecision.grammar === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(body.variantDecision.grammar.trim())
        ? body.variantDecision.grammar.trim()
        : undefined;
      const insertPosition = mode === 'insert'
        ? (body.variantDecision.insertPosition === 'before' ? 'before' : 'after')
        : undefined;
      return {
        action,
        remixId,
        mode,
        ...(key ? { key } : {}),
        ...(variantLabel ? { variantLabel } : {}),
        ...(grammar ? { grammar } : {}),
        ...(insertPosition ? { insertPosition } : {}),
      };
    })()
    : undefined;
  const cleanStr = (v, max = 80) => String(v ?? '').replace(/[\r\n\t\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const layoutGrammars = sanitizeLayoutGrammars(body.layoutGrammars);
  const focalSpec = sanitizeFocalSpec(body.focalSpec);
  const compassSpec = sanitizeCompassSpec(body.compassSpec);
  const motionSpec = sanitizeMotionSpec(body.motionSpec);
  const carrySpec = body.carrySpec && typeof body.carrySpec === 'object'
    ? (() => {
      const fromSelector = cleanStr(body.carrySpec.fromSelector, 260);
      const targetSelector = cleanStr(body.carrySpec.targetSelector || selector, 260);
      if (!fromSelector || !targetSelector) return undefined;
      const fromSettledId = typeof body.carrySpec.fromSettledId === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(body.carrySpec.fromSettledId.trim())
        ? body.carrySpec.fromSettledId.trim()
        : undefined;
      const fromRoute = normalizeRoute(body.carrySpec.fromRoute ?? '/');
      const fromLabel = cleanStr(body.carrySpec.fromLabel, 80) || fromSelector;
      const fromCapture = sanitizeCapturePath(body.carrySpec.fromCapture);
      const targetRoute = normalizeRoute(body.carrySpec.targetRoute ?? page);
      const targetLabel = cleanStr(body.carrySpec.targetLabel, 80) || targetSelector;
      const dna = sanitizeDna(body.carrySpec.dna);
      return {
        ...(fromSettledId ? { fromSettledId } : {}),
        fromRoute,
        fromSelector,
        fromLabel,
        ...(fromCapture ? { fromCapture } : {}),
        ...(dna ? { dna } : {}),
        targetRoute,
        targetSelector,
        targetLabel,
        divergeLayout: true,
      };
    })()
    : undefined;
  const revertSpec = body.revertSpec && typeof body.revertSpec === 'object'
    ? (() => {
      const roundId = typeof body.revertSpec.roundId === 'string' && VALID_ROUND_ID_RE.test(body.revertSpec.roundId.trim())
        ? body.revertSpec.roundId.trim()
        : '';
      const secSel = cleanStr(body.revertSpec.sectionSelector || selector, 260);
      if (!roundId || !secSel) return undefined;
      const roundNumber = Number.isInteger(Number(body.revertSpec.roundNumber)) && Number(body.revertSpec.roundNumber) > 0
        ? Number(body.revertSpec.roundNumber)
        : Number(roundId.replace(/^round-/, '')) || 1;
      const roundLabel = cleanStr(body.revertSpec.roundLabel, 40) || `Round ${roundNumber}`;
      const roundCreatedAt = typeof body.revertSpec.roundCreatedAt === 'string' && body.revertSpec.roundCreatedAt.trim()
        ? body.revertSpec.roundCreatedAt.trim().slice(0, 40)
        : undefined;
      const snapshotFile = sanitizeRoundSnapshotPath(body.revertSpec.snapshotFile);
      const secLbl = cleanStr(body.revertSpec.sectionLabel, 80) || secSel;
      const resolvedNoteIds = Array.isArray(body.revertSpec.resolvedNoteIds)
        ? Array.from(new Set(body.revertSpec.resolvedNoteIds.map((id) => String(id ?? '').trim()).filter((id) => /^c-\d+$/.test(id)))).slice(0, 20)
        : undefined;
      return {
        roundId,
        roundNumber,
        roundLabel,
        ...(roundCreatedAt ? { roundCreatedAt } : {}),
        ...(snapshotFile ? { snapshotFile } : {}),
        sectionSelector: secSel,
        sectionLabel: secLbl,
        ...(resolvedNoteIds?.length ? { resolvedNoteIds } : {}),
      };
    })()
    : undefined;
  const question = body.question !== undefined ? String(body.question ?? '').trim().slice(0, 320) : '';
  const options = Array.isArray(body.options)
    ? Array.from(new Set(body.options.map((o) => String(o ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80)).filter(Boolean))).slice(0, 4)
    : undefined;
  const ruleRef = body.ruleRef !== undefined ? String(body.ruleRef ?? '').trim().slice(0, 140) : '';
  const author = body.author === 'reviewer' || body.author === 'client' ? body.author : undefined;
  const authorName = body.authorName !== undefined
    ? String(body.authorName ?? '').replace(/[\r\n\t\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
    : '';
  if (!text && !question && !tags?.length && !intentTags?.length && !copyChanges?.length && !tunerChanges?.length && !sectionOrder?.length && !insertSpec && !carrySpec && !revertSpec && !focalSpec && !compassSpec && !motionSpec) {
    return { error: 'Comment text is required.' };
  }
  const kind = ALLOWED_KINDS.has(body.kind)
    ? body.kind
    : (compassSpec ? 'compass' : (motionSpec ? 'motion' : (focalSpec ? 'focal' : (carrySpec ? 'carry' : (revertSpec ? 'revert' : (question ? 'doubt' : (copyChanges?.length ? 'copy' : (group?.length > 1 ? 'group' : (region ? 'region' : (tunerChanges?.length ? 'tune' : 'element'))))))))));
  if (kind === 'doubt' && !question && !text) {
    return { error: 'Doubt question is required.' };
  }
  return {
    kind,
    ...(author ? { author } : {}),
    ...(authorName ? { authorName } : {}),
    ...(kind === 'doubt' ? { question: question || text } : {}),
    ...(options?.length ? { options } : {}),
    ...(ruleRef ? { ruleRef } : {}),
    ...(scope ? { scope } : {}),
    ...(stressPreset ? { stressPreset } : {}),
    page,
    selector,
    label,
    elementText,
    viewport,
    box,
    ...(styles ? { styles } : {}),
    ...(source ? { source } : {}),
    ...(runtime ? { runtime } : {}),
    ...(pane ? { pane } : {}),
    ...(sectionSelector ? { sectionSelector } : {}),
    ...(sectionLabel ? { sectionLabel } : {}),
    ...(scrollY !== undefined ? { scrollY } : {}),
    ...(capture ? { capture } : {}),
    ...(intentTags?.length ? { intentTags } : {}),
    ...(variantCount ? { variantCount } : {}),
    ...(layoutGrammars?.length ? { layoutGrammars } : {}),
    ...(mediaAssets?.length ? { mediaAssets } : {}),
    ...(sectionOrder?.length ? { sectionOrder } : {}),
    ...(insertSpec ? { insertSpec } : {}),
    ...(focalSpec ? { focalSpec } : {}),
    ...(compassSpec ? { compassSpec } : {}),
    ...(motionSpec ? { motionSpec } : {}),
    ...(carrySpec ? { carrySpec } : {}),
    ...(revertSpec ? { revertSpec } : {}),
    ...(variantDecision ? { variantDecision } : {}),
    ...(targetGround ? { targetGround } : {}),
    ...(promoteToBlock ? { promoteToBlock } : {}),
    ...(region ? { region } : {}),
    ...(nearby?.length ? { nearby } : {}),
    ...(group?.length > 1 ? { group } : {}),
    ...(tags?.length ? { tags } : {}),
    ...(tunerChanges?.length ? { tunerChanges } : {}),
    ...(copyChanges?.length ? { copyChanges } : {}),
    text,
  };
}

export function updateComments(storePath, updater) {
  const store = readStore(storePath);
  const result = updater(store);
  store.revision += 1;
  writeStore(storePath, store);
  return result;
}

export function applyCommentStatusTransition(store, ids, { status, note = '' }) {
  const updated = [];
  let lastNow = null;
  for (const id of ids) {
    const comment = store.comments.find((item) => item.id === id);
    if (!comment) throw Error(`No comment ${id} in review store`);
    const prev = comment.status;
    const now = nextStoreTimestamp(store);
    lastNow = now;
    comment.status = status;
    comment.updatedAt = now;
    if ((prev === 'resolved' || prev === 'dismissed') && status === 'open') {
      comment.reopenedAt = now;
      delete comment.sentAt;
    }
    if (note) {
      comment.replies = Array.isArray(comment.replies) ? comment.replies : [];
      comment.replies.push({ author: 'agent', text: note, createdAt: now });
    }
    updated.push(`${id}: ${prev} -> ${status}`);
  }
  if (lastNow) {
    const nowMs = Date.parse(lastNow);
    const sentMs = store.turnaround?.sentAt ? Date.parse(store.turnaround.sentAt) : NaN;
    if (status === 'acknowledged') {
      store.lastAckAt = lastNow;
      if (store.turnaround && Number.isFinite(sentMs) && nowMs >= sentMs && !store.turnaround.firstAckAt) {
        store.turnaround.firstAckAt = lastNow;
        store.turnaround.sendToAckMs = Math.max(0, nowMs - sentMs);
      }
    }
    if (status === 'resolved' || status === 'dismissed') {
      if (status === 'resolved') store.lastResolvedAt = lastNow;
      const lastSentMs = store.lastSentAt ? Date.parse(store.lastSentAt) : 0;
      const remainingDispatched = (store.comments || []).some((c) => {
        if (c.kind === 'doubt' || !isActiveStatus(c.status)) return false;
        if (c.status === 'acknowledged' || c.sentAt) return true;
        if (!lastSentMs) return false;
        const eff = Math.max(Date.parse(c.createdAt || '') || 0, Date.parse(c.reopenedAt || '') || 0);
        return eff > 0 && eff <= lastSentMs;
      });
      if (!remainingDispatched) {
        store.agentActivity = null;
        if (store.turnaround && Number.isFinite(sentMs) && nowMs >= sentMs) {
          store.turnaround.resolvedAt = lastNow;
          store.turnaround.sendToResolveMs = Math.max(0, nowMs - sentMs);
        }
      }
    }
  }
  return updated;
}

export const DIAGNOSTICS_FILE_NAME = 'review-diagnostics.json';

export function normalizeImportedFindings(raw, source = 'audit') {
  const src = String(source ?? 'audit').trim().slice(0, 60) || 'audit';
  const rows = [];
  const cleanSelector = (rawSel) => {
    const s = String(rawSel ?? '').trim().slice(0, 200);
    if (!s || s === 'viewport' || s === 'document' || /^stage:/i.test(s) || /^https?:\/\//i.test(s)) return '';
    return s;
  };
  const push = (item, fallbackRoute = '/', overrides = {}) => {
    if (!item || typeof item !== 'object') return;
    const parts = [item.message, item.detail, item.summary, item.issue, item.description, item.note]
      .map((v) => String(v ?? '').trim())
      .filter(Boolean);
    const valStr = String(item.value ?? '').trim();
    const rawMsg = parts.length
      ? (valStr && !parts[0].includes(valStr) ? `${valStr}: ${parts.join(' · ')}` : parts.join(' · '))
      : valStr;
    const msg = String(overrides.message ?? rawMsg).trim().slice(0, 260);
    const explicitRule = String(overrides.rule ?? item.rule ?? item.kind ?? item.code ?? item.check ?? item.id ?? '').trim().slice(0, 80);
    if (!msg && !explicitRule) return;
    const rule = explicitRule || 'finding';
    const rawSev = String(overrides.severity ?? item.severity ?? item.level ?? (item.advisory ? 'warn' : 'warn')).toLowerCase();
    const severity = /^(?:error|fail|p0|p1|high|critical)$/.test(rawSev) ? 'error' : 'warn';
    const route = normalizeRoute(overrides.route ?? item.route ?? item.path ?? item.page ?? fallbackRoute);
    const selector = cleanSelector(overrides.selector ?? item.selector ?? item.element ?? '');
    const vpNum = Number(overrides.viewport ?? item.viewport ?? item.width);
    const viewport = Number.isInteger(vpNum) && vpNum > 0 ? vpNum : undefined;
    rows.push({
      id: `f-${rows.length + 1}`,
      source: String(item.source ?? src).trim().slice(0, 60),
      severity,
      rule,
      route,
      ...(viewport ? { viewport } : {}),
      ...(selector ? { selector } : {}),
      message: msg || rule,
    });
  };
  if (Array.isArray(raw)) {
    for (const item of raw) push(item);
  } else if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.findings)) {
      for (const item of raw.findings) push(item, raw.route || '/');
    }
    if (Array.isArray(raw.issues)) {
      for (const item of raw.issues) {
        if (!item || typeof item !== 'object') continue;
        const sev = item?.severity ?? item?.level ?? (item?.kind ? 'error' : undefined);
        push(item, raw.route || '/', sev ? { severity: sev } : {});
      }
    }
    if (Array.isArray(raw.advisories)) {
      for (const item of raw.advisories) {
        if (!item || typeof item !== 'object') continue;
        const advRule = String(item?.kind ?? item?.rule ?? item?.code ?? item?.check ?? item?.id ?? '').trim();
        const advHasMsg = Boolean(item?.message || item?.detail || item?.summary || item?.issue || item?.description || item?.note || item?.value);
        if (!advRule && !advHasMsg) continue;
        push(item, raw.route || '/', { severity: 'warn', rule: advRule || 'advisory' });
      }
    }
    if (Array.isArray(raw.entries)) {
      for (const entry of raw.entries) {
        if (!entry || typeof entry !== 'object') continue;
        const selector = cleanSelector(entry.sig);
        const rawRule = String(entry.kind ?? entry.rule ?? entry.code ?? entry.check ?? '').trim().slice(0, 80);
        const rawMsg = [entry.message, entry.detail, entry.note, entry.text].map((v) => String(v ?? '').trim()).filter(Boolean).join(' · ');
        if (!rawRule && !rawMsg && !selector) continue;
        const rule = rawRule || 'ui-issue';
        const msg = rawMsg || selector || rule;
        const sev = entry.severity ?? 'error';
        const whereList = Array.isArray(entry.where)
          ? (entry.where.length ? entry.where : null)
          : (typeof entry.where === 'string' && entry.where.trim() ? [entry.where] : null);
        if (whereList) {
          for (const w of whereList) {
            const m = /^\s*(\d+)\s+(.+)$/.exec(String(w ?? ''));
            const viewport = m ? Number(m[1]) : (entry.width ?? entry.viewport);
            const route = m ? m[2].trim() : (entry.route || raw.route || '/');
            push(entry, route, { severity: sev, rule, selector, viewport, message: msg });
          }
        } else {
          push(entry, entry.route || raw.route || '/', { severity: sev, rule, selector, viewport: entry.width ?? entry.viewport, message: msg });
        }
      }
    }
    if (Array.isArray(raw.glitches)) {
      for (const g of raw.glitches) {
        if (!g || typeof g !== 'object') continue;
        const selector = cleanSelector(g.target ?? g.selector);
        const rawRule = String(g.kind ?? g.rule ?? g.code ?? g.check ?? '').trim().slice(0, 80);
        const rawMsg = String(g.detail ?? g.message ?? g.note ?? '').trim() || (g.stage ? `${rawRule || 'motion-glitch'} at ${g.stage}` : '');
        if (!rawRule && !rawMsg && !selector) continue;
        const rule = rawRule || 'motion-glitch';
        const msg = rawMsg || selector || rule;
        push(g, g.route || raw.route || '/', { severity: g.severity ?? 'error', rule, selector, viewport: g.width ?? g.viewport, message: msg });
      }
    }
    if (Array.isArray(raw.routes)) {
      for (const r of raw.routes) {
        const rPath = r?.route || r?.path || '/';
        for (const item of r?.findings || r?.issues || r?.failures || []) push(item, rPath);
      }
    }
  }
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    source: src,
    findings: rows.slice(0, 200),
  };
}

export function readDiagnostics(storeDir) {
  const filePath = path.join(path.resolve(storeDir), DIAGNOSTICS_FILE_NAME);
  if (!existsSync(filePath)) return { version: 1, updatedAt: null, source: null, findings: [] };
  try {
    const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
    return {
      version: 1,
      updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : null,
      source: typeof parsed?.source === 'string' ? parsed.source : null,
      findings: Array.isArray(parsed?.findings) ? parsed.findings : [],
    };
  } catch {
    return { version: 1, updatedAt: null, source: null, findings: [] };
  }
}

export function writeDiagnostics(storeDir, payload, { merge = true } = {}) {
  const dir = path.resolve(storeDir);
  mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, DIAGNOSTICS_FILE_NAME);
  const src = typeof payload?.source === 'string' && payload.source.trim() ? payload.source.trim() : null;
  const incomingFindings = Array.isArray(payload?.findings) ? payload.findings : [];
  let nextPayload = payload;
  if (merge && src) {
    const existing = readDiagnostics(dir);
    const kept = (existing.findings || []).filter((f) => {
      const fSrc = typeof f?.source === 'string' && f.source.trim() ? f.source.trim() : existing.source;
      return fSrc !== src;
    });
    const mergedFindings = [...kept, ...incomingFindings].slice(0, 400);
    const sources = Array.from(new Set([
      ...mergedFindings.map((f) => (typeof f?.source === 'string' && f.source.trim() ? f.source.trim() : src)),
      src,
    ]));
    nextPayload = {
      version: 1,
      updatedAt: payload?.updatedAt || new Date().toISOString(),
      source: src,
      sources,
      findings: mergedFindings,
    };
  }
  writeFileSync(filePath, JSON.stringify(nextPayload, null, 2) + '\n', 'utf8');
  return filePath;
}

function resolveSafeProjectFile(projectRoot, rawFilePath) {
  const raw = String(rawFilePath ?? '').trim();
  if (!raw || raw.includes('\0')) throw Error('Target file path is required.');
  const rootAbs = path.resolve(projectRoot);
  const targetAbs = path.resolve(rootAbs, raw);
  const rel = path.relative(rootAbs, targetAbs);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw Error(`Refusing file outside project root: ${rawFilePath}`);
  }
  const relPosix = rel.replace(/\\/g, '/');
  if (/(?:^|\/)(?:\.git|node_modules)(?:\/|$)/i.test(relPosix)) {
    throw Error(`Refusing protected path: ${relPosix}`);
  }
  if (!existsSync(targetAbs)) throw Error(`Target file not found: ${relPosix}`);
  const st = statSync(targetAbs);
  if (!st.isFile()) throw Error(`Target path is not a file: ${relPosix}`);
  const realRoot = realpathSync(rootAbs);
  const realTarget = realpathSync(targetAbs);
  const realRel = path.relative(realRoot, realTarget);
  if (!realRel || realRel.startsWith('..') || path.isAbsolute(realRel)) {
    throw Error(`Refusing symlink escaping project root: ${rawFilePath}`);
  }
  return { abs: targetAbs, rel: relPosix };
}

function splitTopLevelSelectors(prelude) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < prelude.length; i++) {
    const ch = prelude[i];
    if (ch === '(' || ch === '[') depth += 1;
    else if ((ch === ')' || ch === ']') && depth > 0) depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(prelude.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = prelude.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function isSurfaceContainerSelector(selector, mode) {
  let s = selector.replace(/\s+/g, ' ').trim();
  const wrapper = /^:(?:where|is)\((.*)\)$/i.exec(s);
  if (wrapper) {
    const innerParts = splitTopLevelSelectors(wrapper[1]);
    return innerParts.length > 0 && innerParts.every((p) => isSurfaceContainerSelector(p, mode));
  }
  if (/\[data-(?:ground|palette)/i.test(s)) return false;
  const re = mode === 'dark'
    ? /^(?:(?:html|:root)\s*)?(?:\[data-(?:surface|theme)\s*=\s*["']?dark["']?\]|\.dark)$/i
    : /^(?:(?:html|:root)\s*)?(?:\[data-(?:surface|theme)\s*=\s*["']?light["']?\]|\.light)$/i;
  return re.test(s);
}

function classifyCssBlockScopes(prelude, ancestorPreludes = []) {
  const norm = String(prelude || '').replace(/\s+/g, ' ').trim();
  const ancestors = ancestorPreludes.map((a) => String(a || '').replace(/\s+/g, ' ').trim());
  const scopes = new Set();
  const isTheme = /^@theme(?:\s+static)?$/i.test(norm);
  if (isTheme) scopes.add('theme');
  const selectorParts = splitTopLevelSelectors(norm);
  const isPlainRoot = selectorParts.length > 0 && selectorParts.some((p) => /^(?::where\(\s*)?:root(?:\s*\))?$/i.test(p));
  const hasOtherContext = /\[data-(?:ground|palette)/i.test(norm);
  const allDarkContainer = selectorParts.length > 0 && selectorParts.every((p) => isSurfaceContainerSelector(p, 'dark'));
  const allLightContainer = selectorParts.length > 0 && selectorParts.every((p) => isSurfaceContainerSelector(p, 'light'));
  const hasDarkMedia = ancestors.some((a) => /^@media\b/i.test(a) && /prefers-color-scheme\s*:\s*dark/i.test(a));
  const hasLightMedia = ancestors.some((a) => /^@media\b/i.test(a) && /prefers-color-scheme\s*:\s*light/i.test(a));
  const hasMediaOrContainer = ancestors.some((a) => /^@(?:media|container)\b/i.test(a));
  if (isPlainRoot && !hasMediaOrContainer && !hasDarkMedia && !hasLightMedia && !hasOtherContext) {
    scopes.add('root');
  }
  if (!hasOtherContext) {
    if (allDarkContainer || (isPlainRoot && hasDarkMedia && !hasLightMedia)) {
      scopes.add('dark');
    }
    if (allLightContainer || (isPlainRoot && hasLightMedia && !hasDarkMedia)) {
      scopes.add('light');
    }
  }
  return scopes;
}

function scanCssTokenDeclarations(source, varName) {
  const matches = [];
  const stack = [];
  let preludeStart = 0;
  let preludeParenDepth = 0;
  let preludeBracketDepth = 0;
  let i = 0;
  const len = source.length;
  const isIdentChar = (ch) => /[a-zA-Z0-9_-]/.test(ch);

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end === -1 ? len : end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < len && source[i] !== quote) {
        if (source[i] === '\\') i += 1;
        i += 1;
      }
      i += 1;
      continue;
    }
    if (ch === '(') { preludeParenDepth += 1; i += 1; continue; }
    if (ch === ')') { if (preludeParenDepth > 0) preludeParenDepth -= 1; i += 1; continue; }
    if (ch === '[') { preludeBracketDepth += 1; i += 1; continue; }
    if (ch === ']') { if (preludeBracketDepth > 0) preludeBracketDepth -= 1; i += 1; continue; }
    if (ch === '{') {
      const rawPrelude = source.slice(preludeStart, i).replace(/\/\*[\s\S]*?\*\//g, '').trim();
      const ancestors = stack.map((b) => b.prelude);
      stack.push({
        prelude: rawPrelude,
        scopes: classifyCssBlockScopes(rawPrelude, ancestors),
      });
      i += 1;
      preludeStart = i;
      preludeParenDepth = 0;
      preludeBracketDepth = 0;
      continue;
    }
    if (ch === '}') {
      stack.pop();
      i += 1;
      preludeStart = i;
      preludeParenDepth = 0;
      preludeBracketDepth = 0;
      continue;
    }
    if (ch === ';') {
      i += 1;
      preludeStart = i;
      preludeParenDepth = 0;
      preludeBracketDepth = 0;
      continue;
    }
    if (ch === '-' && next === '-' && stack.length > 0 && preludeParenDepth === 0 && preludeBracketDepth === 0 && source.startsWith(varName, i)) {
      const prevCh = i > 0 ? source[i - 1] : '';
      const afterNameIdx = i + varName.length;
      const afterNameCh = source[afterNameIdx] || '';
      if ((!prevCh || !isIdentChar(prevCh)) && (!afterNameCh || !isIdentChar(afterNameCh))) {
        let j = afterNameIdx;
        while (j < len && /\s/.test(source[j])) j += 1;
        if (source[j] === ':') {
          j += 1;
          while (j < len && /[ \t]/.test(source[j])) j += 1;
          const valStart = j;
          let parenDepth = 0;
          let hitBlockOpen = false;
          while (j < len) {
            const vc = source[j];
            const vn = source[j + 1];
            if (vc === '/' && vn === '*') {
              const end = source.indexOf('*/', j + 2);
              j = end === -1 ? len : end + 2;
              continue;
            }
            if (vc === '"' || vc === "'") {
              const q = vc;
              j += 1;
              while (j < len && source[j] !== q) {
                if (source[j] === '\\') j += 1;
                j += 1;
              }
              j += 1;
              continue;
            }
            if (vc === '(') { parenDepth += 1; j += 1; continue; }
            if (vc === ')') { if (parenDepth > 0) parenDepth -= 1; j += 1; continue; }
            if (parenDepth === 0 && vc === '{') { hitBlockOpen = true; break; }
            if (parenDepth === 0 && (vc === ';' || vc === '}')) break;
            j += 1;
          }
          if (!hitBlockOpen) {
            const rawVal = source.slice(valStart, j);
            const trimmedVal = rawVal.trim();
            const leadingWs = rawVal.length - rawVal.trimStart().length;
            const trailingWs = rawVal.length - rawVal.trimEnd().length;
            const currentBlock = stack[stack.length - 1];
            matches.push({
              valueStart: valStart + leadingWs,
              valueEnd: j - trailingWs,
              before: trimmedVal,
              prelude: currentBlock.prelude,
              scopes: currentBlock.scopes,
            });
            i = j;
            if (source[i] === ';') {
              i += 1;
              preludeStart = i;
              preludeParenDepth = 0;
              preludeBracketDepth = 0;
            }
            continue;
          }
        }
      }
    }
    i += 1;
  }
  return matches;
}

const SHADER_ROOT_TOKENS = new Set([
  '--shader-speed',
  '--shader-intensity',
  '--shader-rig-amplitude',
  '--shader-wipe',
]);

function findRootBlockInsertOffset(source) {
  const stack = [];
  let preludeStart = 0;
  let preludeParenDepth = 0;
  let preludeBracketDepth = 0;
  let i = 0;
  const len = source.length;
  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end === -1 ? len : end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < len && source[i] !== quote) {
        if (source[i] === '\\') i += 1;
        i += 1;
      }
      i += 1;
      continue;
    }
    if (ch === '(') { preludeParenDepth += 1; i += 1; continue; }
    if (ch === ')') { if (preludeParenDepth > 0) preludeParenDepth -= 1; i += 1; continue; }
    if (ch === '[') { preludeBracketDepth += 1; i += 1; continue; }
    if (ch === ']') { if (preludeBracketDepth > 0) preludeBracketDepth -= 1; i += 1; continue; }
    if (ch === '{') {
      const rawPrelude = source.slice(preludeStart, i).replace(/\/\*[\s\S]*?\*\//g, '').trim();
      const ancestors = stack.map((b) => b.prelude);
      stack.push({
        prelude: rawPrelude,
        scopes: classifyCssBlockScopes(rawPrelude, ancestors),
        openIndex: i,
      });
      i += 1;
      preludeStart = i;
      preludeParenDepth = 0;
      preludeBracketDepth = 0;
      continue;
    }
    if (ch === '}') {
      const closed = stack.pop();
      if (closed && closed.scopes.has('root')) {
        return { openIndex: closed.openIndex, closeIndex: i };
      }
      i += 1;
      preludeStart = i;
      preludeParenDepth = 0;
      preludeBracketDepth = 0;
      continue;
    }
    if (ch === ';') {
      i += 1;
      preludeStart = i;
      preludeParenDepth = 0;
      preludeBracketDepth = 0;
      continue;
    }
    i += 1;
  }
  return null;
}

export function applyTokenToCssFile({ filePath, varName, value, scope = null, write = false, projectRoot = null }) {
  if (!/^--[a-z0-9-]+$/i.test(String(varName || ''))) {
    throw Error(`Invalid CSS custom property name: ${varName}`);
  }
  const cleanVal = String(value ?? '').trim();
  if (!cleanVal || /[\r\n;{}]/.test(cleanVal)) {
    throw Error(`Invalid CSS value for ${varName}`);
  }
  let cleanScope = null;
  if (scope !== undefined && scope !== null && String(scope).trim() !== '') {
    cleanScope = String(scope).trim().toLowerCase();
    if (!TOKEN_SCOPES.includes(cleanScope)) {
      throw Error(`Invalid --scope "${scope}". Use one of: ${TOKEN_SCOPES.join(', ')}.`);
    }
  }
  const abs = projectRoot ? resolveSafeProjectFile(projectRoot, filePath).abs : path.resolve(filePath);
  if (!existsSync(abs)) throw Error(`CSS file not found: ${abs}`);
  const source = readFileSync(abs, 'utf8');
  const allMatches = scanCssTokenDeclarations(source, varName);
  if (!allMatches.length) {
    if (cleanScope === 'root' && SHADER_ROOT_TOKENS.has(varName)) {
      const eol = /\r\n/.test(source) ? '\r\n' : '\n';
      const rootBlock = findRootBlockInsertOffset(source);
      let next;
      if (rootBlock) {
        const beforeClose = source.slice(rootBlock.openIndex + 1, rootBlock.closeIndex);
        const lineIndentMatch = /\n([ \t]+)--[a-z0-9-]+/i.exec(beforeClose);
        const closeLineStart = source.lastIndexOf('\n', rootBlock.closeIndex - 1);
        const closeIndent = closeLineStart >= 0 ? (/^[ \t]*/.exec(source.slice(closeLineStart + 1, rootBlock.closeIndex))?.[0] || '') : '';
        const declIndent = lineIndentMatch ? lineIndentMatch[1] : `${closeIndent}  `;
        const trimmedBefore = beforeClose.trimEnd();
        const codeBefore = trimmedBefore.replace(/\/\*[\s\S]*?\*\//g, '').trimEnd();
        const needsSemicolon = Boolean(codeBefore) && !codeBefore.endsWith(';') && !codeBefore.endsWith('{');
        const semiPrefix = needsSemicolon ? ';' : '';
        const insertBody = `${semiPrefix}${eol}${declIndent}${varName}: ${cleanVal};${eol}${closeIndent}`;
        const insertAt = rootBlock.openIndex + 1 + trimmedBefore.length;
        next = source.slice(0, insertAt) + insertBody + source.slice(rootBlock.closeIndex);
      } else {
        const prefix = source.length && !source.endsWith('\n') ? eol : '';
        next = `${source}${prefix}:root {${eol}  ${varName}: ${cleanVal};${eol}}${eol}`;
      }
      if (write && next !== source) {
        writeFileSync(abs, next, 'utf8');
      }
      return {
        file: abs,
        varName,
        scope: 'root',
        before: '(unset)',
        after: cleanVal,
        inserted: true,
        changed: next !== source,
        wrote: Boolean(write && next !== source),
      };
    }
    throw Error(`Token ${varName} not found in ${filePath}`);
  }

  const availableScopes = Array.from(new Set(allMatches.flatMap((m) => [...m.scopes])));
  let targetMatches = allMatches;
  if (cleanScope) {
    targetMatches = allMatches.filter((m) => m.scopes.has(cleanScope));
    if (!targetMatches.length) {
      const hint = availableScopes.length ? ` (available scopes: ${availableScopes.join(', ')})` : '';
      throw Error(`Token ${varName} not found in scope "${cleanScope}" of ${filePath}${hint}.`);
    }
    if (targetMatches.length > 1) {
      throw Error(`Token ${varName} appears ${targetMatches.length} times in scope "${cleanScope}" of ${filePath}; edit manually to avoid ambiguity.`);
    }
  } else if (targetMatches.length > 1) {
    const scopeHint = availableScopes.length
      ? ` (available scopes: ${availableScopes.join(', ')}; pass --scope <${availableScopes.join('|')}>)`
      : '; edit manually to avoid ambiguity';
    throw Error(`Token ${varName} appears ${targetMatches.length} times in ${filePath}${scopeHint}.`);
  }

  const target = targetMatches[0];
  const before = target.before;
  const next = source.slice(0, target.valueStart) + cleanVal + source.slice(target.valueEnd);
  if (write && next !== source) {
    writeFileSync(abs, next, 'utf8');
  }
  return {
    file: abs,
    varName,
    ...(cleanScope ? { scope: cleanScope } : {}),
    before,
    after: cleanVal,
    changed: next !== source,
    wrote: Boolean(write && next !== source),
  };
}

function lineNumberAtOffset(source, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < source.length; i++) {
    if (source.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function findMarkupTextRanges(source, ext) {
  const isMarkup = ['.astro', '.html', '.htm', '.jsx', '.tsx'].includes(ext);
  if (!isMarkup) return [[0, source.length]];
  const ranges = [];
  const len = source.length;
  let i = 0;
  if (ext === '.astro') {
    const fmMatch = /^---[ \t]*\r?\n[\s\S]*?\r?\n---(?=[ \t]*(?:\r?\n|$))/.exec(source);
    if (fmMatch) i = fmMatch[0].length;
  }
  let textStart = i;
  const flushText = (end) => {
    if (end > textStart) ranges.push([textStart, end]);
  };
  while (i < len) {
    if (source.startsWith('<!--', i)) {
      flushText(i);
      const end = source.indexOf('-->', i + 4);
      i = end === -1 ? len : end + 3;
      textStart = i;
      continue;
    }
    if (source[i] === '<' && /[A-Za-z/!]/.test(source[i + 1] || '')) {
      flushText(i);
      const lowerSlice = source.slice(i, i + 10).toLowerCase();
      if (lowerSlice.startsWith('<script') && /[\s>]/.test(source[i + 7] || '')) {
        const endMatch = /<\/script\s*>/i.exec(source.slice(i + 7));
        i = endMatch ? i + 7 + endMatch.index + endMatch[0].length : len;
        textStart = i;
        continue;
      }
      if (lowerSlice.startsWith('<style') && /[\s>]/.test(source[i + 6] || '')) {
        const endMatch = /<\/style\s*>/i.exec(source.slice(i + 6));
        i = endMatch ? i + 6 + endMatch.index + endMatch[0].length : len;
        textStart = i;
        continue;
      }
      // Skip tag interior `<tag attr="..." prop={...}>`
      let j = i + 1;
      let braceDepth = 0;
      let quote = null;
      while (j < len) {
        const ch = source[j];
        if (quote) {
          if (ch === '\\' && braceDepth > 0) { j += 2; continue; }
          if (ch === quote) quote = null;
          j += 1;
          continue;
        }
        if (ch === '"' || ch === "'" || (ch === '`' && braceDepth > 0)) {
          quote = ch;
          j += 1;
          continue;
        }
        if (ch === '{') { braceDepth += 1; j += 1; continue; }
        if (ch === '}') { if (braceDepth > 0) braceDepth -= 1; j += 1; continue; }
        if (braceDepth === 0 && ch === '>') { j += 1; break; }
        j += 1;
      }
      i = j;
      textStart = i;
      continue;
    }
    if (source[i] === '{' && (ext === '.astro' || ext === '.jsx' || ext === '.tsx')) {
      flushText(i);
      let j = i + 1;
      let depth = 1;
      while (j < len && depth > 0) {
        const ch = source[j];
        if (ch === '"' || ch === "'" || ch === '`') {
          const q = ch;
          j += 1;
          while (j < len && source[j] !== q) {
            if (source[j] === '\\') j += 1;
            j += 1;
          }
        } else if (ch === '/' && source[j + 1] === '*') {
          const end = source.indexOf('*/', j + 2);
          j = end === -1 ? len : end + 2;
          continue;
        } else if (ch === '{') depth += 1;
        else if (ch === '}') depth -= 1;
        j += 1;
      }
      i = j;
      textStart = i;
      continue;
    }
    i += 1;
  }
  flushText(len);
  return ranges;
}

function hasSafeCopyBoundaries(source, idx, length) {
  const matched = source.slice(idx, idx + length);
  if (/^[A-Za-z0-9_]/.test(matched) && idx > 0 && /[A-Za-z0-9_]/.test(source[idx - 1])) return false;
  if (/[A-Za-z0-9_]$/.test(matched) && idx + length < source.length && /[A-Za-z0-9_]/.test(source[idx + length])) return false;
  return true;
}

export function applyCopyFromComment({ comment, filePath = null, line = null, write = false, projectRoot = process.cwd() }) {
  if (!comment || typeof comment !== 'object') throw Error('Comment is required.');
  if (comment.kind !== 'copy') throw Error(`Comment ${comment.id || ''} has kind "${comment.kind}"; apply-copy only handles kind "copy".`);
  const copyChanges = Array.isArray(comment.copyChanges) ? comment.copyChanges : [];
  if (!copyChanges.length) throw Error(`Comment ${comment.id || ''} has no copyChanges to apply.`);

  const rawFile = filePath || comment.source?.file;
  if (!rawFile) throw Error(`Comment ${comment.id || ''} has no source.file; pass --file <path> or edit manually.`);
  const { abs, rel } = resolveSafeProjectFile(projectRoot, rawFile);
  const rawLine = line ?? comment.source?.line ?? null;
  const hintLine = rawLine !== null && rawLine !== undefined ? Number(rawLine) : null;
  if (hintLine !== null && (!Number.isInteger(hintLine) || hintLine <= 0)) {
    throw Error(`Invalid line number: ${rawLine}`);
  }
  const ext = path.extname(abs).toLowerCase();
  const isMarkupFile = ['.astro', '.html', '.htm', '.jsx', '.tsx'].includes(ext);

  let current = readFileSync(abs, 'utf8');
  const original = current;
  const fileEol = /\r\n/.test(original) ? '\r\n' : '\n';
  const applied = [];
  const diffLines = [];
  let lineDelta = 0;

  for (const change of copyChanges) {
    const before = String(change?.before ?? '');
    const after = String(change?.after ?? '');
    if (!before) throw Error('Copy change has empty "before" text; refusing ambiguous edit.');
    if (before === after) continue;
    if (isMarkupFile && /[<>{}]/.test(after)) {
      throw Error(`Refusing replacement containing markup/expression characters (<, >, {, }) in ${rel}; edit manually.`);
    }

    const beforeNorm = before.replace(/\r\n/g, '\n').replace(/\n/g, fileEol);
    const afterNorm = after.replace(/\r\n/g, '\n').replace(/\n/g, fileEol);
    const ranges = findMarkupTextRanges(current, ext);
    const occurrences = [];
    for (const [rangeStart, rangeEnd] of ranges) {
      let searchFrom = rangeStart;
      while (searchFrom + beforeNorm.length <= rangeEnd) {
        const idx = current.indexOf(beforeNorm, searchFrom);
        if (idx === -1 || idx + beforeNorm.length > rangeEnd) break;
        if (hasSafeCopyBoundaries(current, idx, beforeNorm.length)) {
          occurrences.push({ index: idx, line: lineNumberAtOffset(current, idx) });
        }
        searchFrom = idx + Math.max(1, beforeNorm.length);
      }
    }

    if (!occurrences.length) {
      const preview = before.length > 60 ? `${before.slice(0, 57)}...` : before;
      throw Error(`Exact text "${preview}" not found in ${rel}; edit manually (copy may be dynamic or CMS-driven).`);
    }

    const effectiveHintLine = hintLine !== null ? hintLine + lineDelta : null;
    let chosen;
    if (occurrences.length === 1) {
      if (effectiveHintLine !== null && Math.abs(occurrences[0].line - effectiveHintLine) > 40) {
        const preview = before.length > 60 ? `${before.slice(0, 57)}...` : before;
        throw Error(`Only match for "${preview}" in ${rel} is at line ${occurrences[0].line}, far from line ${effectiveHintLine}; pass --line ${occurrences[0].line} or edit manually.`);
      }
      chosen = occurrences[0];
    } else {
      if (!effectiveHintLine) {
        const lines = occurrences.map((o) => o.line).join(', ');
        throw Error(`Text appears ${occurrences.length} times in ${rel} (lines ${lines}); pass --line <n> or edit manually.`);
      }
      const ranked = occurrences
        .map((o) => ({ ...o, dist: Math.abs(o.line - effectiveHintLine) }))
        .sort((a, b) => a.dist - b.dist || a.index - b.index);
      if (ranked[0].dist > 15) {
        throw Error(`Text appears ${occurrences.length} times in ${rel} and none are within 15 lines of line ${effectiveHintLine}; edit manually.`);
      }
      if (ranked.length > 1 && ranked[1].dist === ranked[0].dist) {
        throw Error(`Text appears multiple times equidistant from line ${effectiveHintLine} in ${rel}; edit manually.`);
      }
      chosen = ranked[0];
    }

    current = current.slice(0, chosen.index) + afterNorm + current.slice(chosen.index + beforeNorm.length);
    const beforeLinesCount = beforeNorm.split('\n').length;
    const afterLinesCount = afterNorm.split('\n').length;
    lineDelta += afterLinesCount - beforeLinesCount;
    applied.push({ selector: change.selector || '', before, after, line: chosen.line });
    diffLines.push(`- ${rel}:${chosen.line}: "${before}"\n+ ${rel}:${chosen.line}: "${after}"`);
  }

  const changed = current !== original;
  if (write && changed) {
    writeFileSync(abs, current, 'utf8');
  }
  return {
    file: abs,
    relFile: rel,
    changes: applied,
    changed,
    wrote: Boolean(write && changed),
    diff: diffLines.join('\n'),
  };
}

const SUPPORTED_FOCAL_PROPS = Object.freeze({
  MediaStage: 'focus',
  ResponsiveImage: 'focus',
  Card: 'imageFocus',
});

function scanFocalComponentTags(source, targetTagName) {
  const tags = [];
  const len = source.length;
  let i = 0;
  // Skip Astro frontmatter `--- ... ---` at top of file.
  const fmMatch = /^---[ \t]*\r?\n[\s\S]*?\r?\n---(?=[ \t]*(?:\r?\n|$))/.exec(source);
  if (fmMatch) i = fmMatch[0].length;
  while (i < len) {
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      i = end === -1 ? len : end + 3;
      continue;
    }
    if (source[i] === '<') {
      const lowerSlice = source.slice(i, i + 10).toLowerCase();
      if (lowerSlice.startsWith('<script') && /[\s>]/.test(source[i + 7] || '')) {
        const end = source.toLowerCase().indexOf('</script>', i + 7);
        i = end === -1 ? len : end + 9;
        continue;
      }
      if (lowerSlice.startsWith('<style') && /[\s>]/.test(source[i + 6] || '')) {
        const end = source.toLowerCase().indexOf('</style>', i + 6);
        i = end === -1 ? len : end + 8;
        continue;
      }
      if (source.startsWith(`<${targetTagName}`, i)) {
        const afterName = source[i + 1 + targetTagName.length] || '';
        if (/[\s/>]/.test(afterName)) {
          const startIndex = i;
          let j = i + 1 + targetTagName.length;
          let braceDepth = 0;
          let quote = null;
          while (j < len) {
            const ch = source[j];
            if (quote) {
              if (ch === '\\' && braceDepth > 0) { j += 2; continue; }
              if (ch === quote) quote = null;
              j += 1;
              continue;
            }
            if (ch === '"' || ch === "'" || (ch === '`' && braceDepth > 0)) {
              quote = ch;
              j += 1;
              continue;
            }
            if (ch === '{') { braceDepth += 1; j += 1; continue; }
            if (ch === '}') { if (braceDepth > 0) braceDepth -= 1; j += 1; continue; }
            if (braceDepth === 0 && ch === '>') {
              const endIndex = j + 1;
              const rawTag = source.slice(startIndex, endIndex);
              const selfClosing = /\/\s*>$/.test(rawTag);
              tags.push({
                tagName: targetTagName,
                startIndex,
                endIndex,
                startLine: lineNumberAtOffset(source, startIndex),
                endLine: lineNumberAtOffset(source, endIndex - 1),
                selfClosing,
                rawTag,
              });
              i = endIndex;
              break;
            }
            j += 1;
          }
          if (j >= len) break;
          continue;
        }
      }
    }
    i += 1;
  }
  return tags;
}

function findTopLevelTagAttribute(rawTag, tagName, propName) {
  let i = 1 + tagName.length;
  const len = rawTag.length;
  const isIdent = (ch) => /[a-zA-Z0-9_:-]/.test(ch);
  while (i < len) {
    while (i < len && /\s/.test(rawTag[i])) i += 1;
    if (i >= len || rawTag[i] === '>' || (rawTag[i] === '/' && rawTag[i + 1] === '>')) break;
    if (rawTag[i] === '{') {
      // Spread attribute `{...props}` — skip balanced braces
      let depth = 1;
      i += 1;
      while (i < len && depth > 0) {
        const ch = rawTag[i];
        if (ch === '"' || ch === "'" || ch === '`') {
          const q = ch;
          i += 1;
          while (i < len && rawTag[i] !== q) {
            if (rawTag[i] === '\\') i += 1;
            i += 1;
          }
        } else if (ch === '{') depth += 1;
        else if (ch === '}') depth -= 1;
        i += 1;
      }
      continue;
    }
    const attrStart = i;
    while (i < len && isIdent(rawTag[i])) i += 1;
    const name = rawTag.slice(attrStart, i);
    if (!name) { i += 1; continue; }
    let j = i;
    while (j < len && /\s/.test(rawTag[j])) j += 1;
    if (rawTag[j] !== '=') {
      if (name === propName) return { start: attrStart, end: i, kind: 'boolean', raw: rawTag.slice(attrStart, i) };
      i = j;
      continue;
    }
    j += 1;
    while (j < len && /\s/.test(rawTag[j])) j += 1;
    const valStart = j;
    let valEnd = j;
    let kind = 'unquoted';
    if (rawTag[j] === '"' || rawTag[j] === "'") {
      const q = rawTag[j];
      kind = 'string';
      valEnd = j + 1;
      while (valEnd < len && rawTag[valEnd] !== q) valEnd += 1;
      if (valEnd < len) valEnd += 1;
    } else if (rawTag[j] === '{') {
      kind = 'expression';
      let depth = 1;
      valEnd = j + 1;
      while (valEnd < len && depth > 0) {
        const ch = rawTag[valEnd];
        if (ch === '"' || ch === "'" || ch === '`') {
          const q = ch;
          valEnd += 1;
          while (valEnd < len && rawTag[valEnd] !== q) {
            if (rawTag[valEnd] === '\\') valEnd += 1;
            valEnd += 1;
          }
        } else if (ch === '{') depth += 1;
        else if (ch === '}') depth -= 1;
        valEnd += 1;
      }
    } else {
      while (valEnd < len && !/[\s/>]/.test(rawTag[valEnd])) valEnd += 1;
    }
    if (name === propName) {
      return {
        start: attrStart,
        end: valEnd,
        kind,
        raw: rawTag.slice(attrStart, valEnd),
        rawValue: rawTag.slice(valStart, valEnd),
      };
    }
    i = valEnd;
  }
  return null;
}

export function applyFocalFromComment({ comment, filePath = null, line = null, write = false, projectRoot = process.cwd() }) {
  if (!comment || typeof comment !== 'object') throw Error('Comment is required.');
  if (comment.kind !== 'focal' || !comment.focalSpec) {
    throw Error(`Comment ${comment.id || ''} has kind "${comment.kind}"; apply-focal only handles kind "focal".`);
  }
  const focus = String(comment.focalSpec.focus ?? '').trim();
  if (!/^\d{1,3}%\s+\d{1,3}%$/.test(focus)) {
    throw Error(`Invalid focal point "${focus}" on comment ${comment.id || ''}.`);
  }
  const component = String(comment.focalSpec.component ?? '').trim();
  const propName = SUPPORTED_FOCAL_PROPS[component];
  if (!propName) {
    throw Error(`Component "${component || 'unknown'}" is not supported by apply-focal (supports MediaStage, ResponsiveImage, Card); edit manually.`);
  }

  const rawFile = filePath || comment.source?.file;
  if (!rawFile) throw Error(`Comment ${comment.id || ''} has no source.file; pass --file <path> --line <n> or edit manually.`);
  const { abs, rel } = resolveSafeProjectFile(projectRoot, rawFile);
  if (new RegExp(`(?:^|/)${component}\\.astro$`, 'i').test(rel)) {
    throw Error(`Refusing to edit component definition ${rel} directly; pass --file <caller.astro> --line <n> where <${component}> is rendered.`);
  }
  const rawLine = line ?? comment.source?.line ?? null;
  const hintLine = rawLine !== null && rawLine !== undefined ? Number(rawLine) : null;
  if (hintLine !== null && (!Number.isInteger(hintLine) || hintLine <= 0)) {
    throw Error(`Invalid line number: ${rawLine}`);
  }

  const source = readFileSync(abs, 'utf8');
  const tags = scanFocalComponentTags(source, component);
  if (!tags.length) {
    throw Error(`No <${component}> tag found in ${rel}; pass --file <page.astro> --line <n> or edit manually.`);
  }

  const distToSpan = (t, ln) => (ln < t.startLine ? t.startLine - ln : (ln > t.endLine ? ln - t.endLine : 0));
  let target;
  if (tags.length === 1) {
    if (hintLine !== null && distToSpan(tags[0], hintLine) > 40) {
      throw Error(`Only <${component}> in ${rel} is at line ${tags[0].startLine}, far from line ${hintLine}; pass --line ${tags[0].startLine} or edit manually.`);
    }
    target = tags[0];
  } else {
    if (!hintLine) {
      const lines = tags.map((t) => t.startLine).join(', ');
      throw Error(`Found ${tags.length} <${component}> tags in ${rel} (lines ${lines}); pass --line <n> to select one.`);
    }
    const ranked = tags
      .map((t) => ({ ...t, dist: distToSpan(t, hintLine) }))
      .sort((a, b) => a.dist - b.dist || a.startIndex - b.startIndex);
    if (ranked[0].dist > 15) {
      throw Error(`No <${component}> tag within 15 lines of line ${hintLine} in ${rel}; pass --line <n> or edit manually.`);
    }
    if (ranked.length > 1 && ranked[1].dist === ranked[0].dist) {
      throw Error(`Multiple <${component}> tags equidistant from line ${hintLine} in ${rel}; edit manually.`);
    }
    target = ranked[0];
  }

  const existing = findTopLevelTagAttribute(target.rawTag, component, propName);
  let nextTag;
  let beforeDesc = '(none)';
  const replacementAttr = `${propName}="${focus}"`;
  if (existing) {
    if (existing.kind === 'expression') {
      const inner = existing.rawValue.slice(1, -1).trim();
      if (!(/^"[^"]*"$/.test(inner) || /^'[^']*'$/.test(inner))) {
        throw Error(`Existing ${propName}=${existing.rawValue} on <${component}> at ${rel}:${target.startLine} is a dynamic expression; edit its data source manually.`);
      }
    }
    beforeDesc = existing.raw;
    nextTag = target.rawTag.slice(0, existing.start) + replacementAttr + target.rawTag.slice(existing.end);
  } else {
    const closeMatch = /(\s*)(\/?>)$/.exec(target.rawTag);
    if (!closeMatch) throw Error(`Could not locate closing delimiter on <${component}> at ${rel}:${target.startLine}.`);
    const wsBeforeClose = closeMatch[1];
    const closeToken = closeMatch[2];
    const prefix = target.rawTag.slice(0, closeMatch.index);
    const eol = /\r\n/.test(source) ? '\r\n' : '\n';
    if (wsBeforeClose.includes('\n')) {
      const attrIndentMatch = /\n([ \t]+)(?!\/?>)\S/.exec(target.rawTag);
      const tagLineStart = source.lastIndexOf('\n', target.startIndex - 1) + 1;
      const tagIndentMatch = /^[ \t]*/.exec(source.slice(tagLineStart, target.startIndex));
      const propIndent = attrIndentMatch ? attrIndentMatch[1] : `${tagIndentMatch ? tagIndentMatch[0] : ''}  `;
      nextTag = `${prefix}${eol}${propIndent}${replacementAttr}${wsBeforeClose}${closeToken}`;
    } else {
      const sep = closeToken === '/>' ? ' ' : '';
      nextTag = `${prefix} ${replacementAttr}${sep}${closeToken}`;
    }
  }

  const nextSource = source.slice(0, target.startIndex) + nextTag + source.slice(target.endIndex);
  const changed = nextSource !== source;
  if (write && changed) {
    writeFileSync(abs, nextSource, 'utf8');
  }
  const diff = `- ${rel}:${target.startLine} <${component}> ${beforeDesc}\n+ ${rel}:${target.startLine} <${component}> ${replacementAttr}`;
  return {
    file: abs,
    relFile: rel,
    component,
    prop: propName,
    line: target.startLine,
    before: beforeDesc,
    after: replacementAttr,
    changed,
    wrote: Boolean(write && changed),
    diff,
  };
}

function cleanDnaStr(raw, max = 64) {
  return String(raw ?? '').replace(/[\r\n\t\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function sanitizeDna(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out = {};
  if (raw.ground && typeof raw.ground === 'object') {
    const attr = cleanDnaStr(raw.ground.attr, 40);
    const bg = cleanDnaStr(raw.ground.bg, 40);
    const text = cleanDnaStr(raw.ground.text, 40);
    const accent = cleanDnaStr(raw.ground.accent, 40);
    if (attr || bg || text || accent) {
      out.ground = { ...(attr ? { attr } : {}), ...(bg ? { bg } : {}), ...(text ? { text } : {}), ...(accent ? { accent } : {}) };
    }
  }
  if (raw.rhythm && typeof raw.rhythm === 'object') {
    const paddingTop = cleanDnaStr(raw.rhythm.paddingTop, 24);
    const paddingBottom = cleanDnaStr(raw.rhythm.paddingBottom, 24);
    const paddingInline = cleanDnaStr(raw.rhythm.paddingInline, 24);
    const gap = cleanDnaStr(raw.rhythm.gap, 24);
    if (paddingTop || paddingBottom || paddingInline || gap) {
      out.rhythm = {
        ...(paddingTop ? { paddingTop } : {}),
        ...(paddingBottom ? { paddingBottom } : {}),
        ...(paddingInline ? { paddingInline } : {}),
        ...(gap ? { gap } : {}),
      };
    }
  }
  if (raw.typeScale && typeof raw.typeScale === 'object') {
    const displayFamily = cleanDnaStr(raw.typeScale.displayFamily, 48);
    const displaySize = cleanDnaStr(raw.typeScale.displaySize, 24);
    const displayWeight = cleanDnaStr(raw.typeScale.displayWeight, 16);
    const displayLineHeight = cleanDnaStr(raw.typeScale.displayLineHeight, 24);
    const bodyFamily = cleanDnaStr(raw.typeScale.bodyFamily, 48);
    const bodySize = cleanDnaStr(raw.typeScale.bodySize, 24);
    const bodyLineHeight = cleanDnaStr(raw.typeScale.bodyLineHeight, 24);
    const ratio = cleanDnaStr(raw.typeScale.ratio, 16);
    if (displayFamily || displaySize || bodyFamily || bodySize || ratio) {
      out.typeScale = {
        ...(displayFamily ? { displayFamily } : {}),
        ...(displaySize ? { displaySize } : {}),
        ...(displayWeight ? { displayWeight } : {}),
        ...(displayLineHeight ? { displayLineHeight } : {}),
        ...(bodyFamily ? { bodyFamily } : {}),
        ...(bodySize ? { bodySize } : {}),
        ...(bodyLineHeight ? { bodyLineHeight } : {}),
        ...(ratio ? { ratio } : {}),
      };
    }
  }
  if (raw.surface && typeof raw.surface === 'object') {
    const border = cleanDnaStr(raw.surface.border, 64);
    const radius = cleanDnaStr(raw.surface.radius, 32);
    const shadow = cleanDnaStr(raw.surface.shadow, 32);
    if (border || radius || shadow) {
      out.surface = { ...(border ? { border } : {}), ...(radius ? { radius } : {}), ...(shadow ? { shadow } : {}) };
    }
  }
  if (raw.media && typeof raw.media === 'object') {
    const count = Number.isInteger(Number(raw.media.count)) && Number(raw.media.count) >= 0 ? Math.min(99, Number(raw.media.count)) : 0;
    const aspect = cleanDnaStr(raw.media.aspect, 24);
    const radius = cleanDnaStr(raw.media.radius, 24);
    const fit = cleanDnaStr(raw.media.fit, 24);
    const treatment = cleanDnaStr(raw.media.treatment, 64);
    if (count > 0 || aspect || radius || fit || treatment) {
      out.media = { count, ...(aspect ? { aspect } : {}), ...(radius ? { radius } : {}), ...(fit ? { fit } : {}), ...(treatment ? { treatment } : {}) };
    }
  }
  const layoutHint = cleanDnaStr(raw.layoutHint, 60);
  if (layoutHint) out.layoutHint = layoutHint;
  return Object.keys(out).length ? out : undefined;
}

export function formatDnaLine(dna) {
  if (!dna || typeof dna !== 'object') return '';
  const parts = [];
  if (dna.ground) {
    const gBits = [dna.ground.attr ? `[${dna.ground.attr}]` : '', dna.ground.bg, dna.ground.text ? `on/text ${dna.ground.text}` : ''].filter(Boolean);
    if (gBits.length) parts.push(`ground=${gBits.join(' ')}`);
  }
  if (dna.rhythm) {
    const pad = dna.rhythm.paddingTop && dna.rhythm.paddingBottom
      ? (dna.rhythm.paddingTop === dna.rhythm.paddingBottom ? dna.rhythm.paddingTop : `${dna.rhythm.paddingTop}/${dna.rhythm.paddingBottom}`)
      : (dna.rhythm.paddingTop || dna.rhythm.paddingBottom || '');
    const rBits = [pad ? `pad-y ${pad}` : '', dna.rhythm.gap ? `gap ${dna.rhythm.gap}` : ''].filter(Boolean);
    if (rBits.length) parts.push(`rhythm=${rBits.join(', ')}`);
  }
  if (dna.typeScale) {
    const disp = [dna.typeScale.displayFamily, dna.typeScale.displaySize].filter(Boolean).join(' ');
    const body = [dna.typeScale.bodyFamily, dna.typeScale.bodySize].filter(Boolean).join(' ');
    const tBits = [disp, body ? `/ ${body}` : '', dna.typeScale.ratio ? `(${dna.typeScale.ratio})` : ''].filter(Boolean);
    if (tBits.length) parts.push(`type=${tBits.join(' ')}`);
  }
  if (dna.surface) {
    const sBits = [dna.surface.border ? `border ${dna.surface.border}` : '', dna.surface.radius ? `radius ${dna.surface.radius}` : '', dna.surface.shadow && dna.surface.shadow !== 'none' ? `shadow ${dna.surface.shadow}` : ''].filter(Boolean);
    if (sBits.length) parts.push(`surface=${sBits.join(', ')}`);
  }
  if (dna.media) {
    const mStr = dna.media.treatment || (dna.media.count > 0 ? [dna.media.aspect, dna.media.fit, dna.media.radius ? `r ${dna.media.radius}` : ''].filter(Boolean).join(' ') : 'none');
    if (mStr) parts.push(`media=${mStr}`);
  }
  return parts.join(' | ');
}

export function sanitizeSettledInput(body = {}) {
  const selector = cleanDnaStr(body.selector, 260);
  if (!selector) return { error: 'Section selector is required.' };
  const route = normalizeRoute(body.route ?? body.page ?? '/');
  const label = cleanDnaStr(body.label, 80) || selector;
  const viewport = body.viewport && Number.isFinite(Number(body.viewport.width)) && Number.isFinite(Number(body.viewport.height))
    ? { width: Math.round(Number(body.viewport.width)), height: Math.round(Number(body.viewport.height)) }
    : undefined;
  const scrollY = body.scrollY !== undefined && Number.isFinite(Number(body.scrollY)) && Number(body.scrollY) >= 0
    ? Math.min(200000, Math.round(Number(body.scrollY)))
    : undefined;
  const box = sanitizeBox(body.box);
  const source = sanitizeSource(body.source);
  const capture = sanitizeCapturePath(body.capture);
  const dna = sanitizeDna(body.dna);
  const note = cleanDnaStr(body.note, 280);
  return {
    route,
    selector,
    label,
    ...(viewport ? { viewport } : {}),
    ...(scrollY !== undefined ? { scrollY } : {}),
    ...(box ? { box } : {}),
    ...(source ? { source } : {}),
    ...(capture ? { capture } : {}),
    ...(dna ? { dna } : {}),
    ...(note ? { note } : {}),
  };
}

export function sanitizeRoundInput(body = {}) {
  const trigger = body.trigger === 'keep' ? 'keep' : 'send';
  const route = normalizeRoute(body.route ?? body.page ?? '/');
  const viewport = body.viewport && Number.isFinite(Number(body.viewport.width)) && Number.isFinite(Number(body.viewport.height))
    ? { width: Math.round(Number(body.viewport.width)), height: Math.round(Number(body.viewport.height)) }
    : undefined;
  const sections = Array.isArray(body.sections)
    ? body.sections.slice(0, 40).map((s) => ({
      selector: cleanDnaStr(s?.selector, 260),
      label: cleanDnaStr(s?.label, 80),
    })).filter((s) => s.selector)
    : [];
  const summary = cleanDnaStr(body.summary, 160);
  return { trigger, route, ...(viewport ? { viewport } : {}), sections, ...(summary ? { summary } : {}) };
}

export function sanitizeLayoutGrammars(raw) {
  if (!Array.isArray(raw) || !raw.length) return undefined;
  const out = [];
  const seenKeys = new Set();
  for (const item of raw.slice(0, 4)) {
    if (!item || typeof item !== 'object') continue;
    const key = typeof item.key === 'string' && /^[a-z]$/i.test(item.key.trim()) ? item.key.trim().toLowerCase() : '';
    const id = typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(item.id.trim()) ? item.id.trim() : '';
    if (!key || !id || seenKeys.has(key)) continue;
    seenKeys.add(key);
    const source = item.source === 'opening' ? 'opening' : 'section';
    const part = cleanDnaStr(item.part, 32);
    const note = cleanDnaStr(item.note, 140);
    const desktopAreas = cleanDnaStr(item.desktopAreas, 120);
    const phoneAreas = cleanDnaStr(item.phoneAreas, 120);
    const desktopColumns = cleanDnaStr(item.desktopColumns, 80);
    out.push({
      key,
      id,
      source,
      ...(part ? { part } : {}),
      ...(note ? { note } : {}),
      ...(desktopAreas ? { desktopAreas } : {}),
      ...(phoneAreas ? { phoneAreas } : {}),
      ...(desktopColumns ? { desktopColumns } : {}),
    });
  }
  return out.length ? out : undefined;
}

const ALLOWED_FOCAL_COMPONENTS = new Set(['MediaStage', 'PhotoSet', 'Card', 'ResponsiveImage', 'img']);
const ALLOWED_CONTRAST_STATUSES = new Set(['ok', 'warn', 'tainted', 'no-overlay']);
const ALLOWED_CONTRAST_LEVELS = new Set(['AAA', 'AA', 'AA Lg', 'FAIL']);

export function sanitizeFocalSpec(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  let x = Number(raw.x);
  let y = Number(raw.y);
  if ((!Number.isFinite(x) || !Number.isFinite(y)) && typeof raw.focus === 'string') {
    const m = /^\s*(-?\d+(?:\.\d+)?)%\s+(-?\d+(?:\.\d+)?)%\s*$/.exec(raw.focus);
    if (m) {
      x = Number(m[1]);
      y = Number(m[2]);
    }
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  const clampedX = Math.max(0, Math.min(100, Math.round(x)));
  const clampedY = Math.max(0, Math.min(100, Math.round(y)));
  const focus = `${clampedX}% ${clampedY}%`;
  const beforeFocus = cleanDnaStr(raw.beforeFocus, 40);
  const component = ALLOWED_FOCAL_COMPONENTS.has(raw.component) ? raw.component : 'img';
  const rawSrc = typeof raw.src === 'string' ? raw.src.replace(/[\r\n\t\x00-\x1f]+/g, '').trim().slice(0, 320) : '';
  const isSafeFocalSrc = (u) => {
    if (!u || /^\/\//.test(u)) return false;
    if (/^\/(?!\/)/.test(u) || /^https?:\/\//i.test(u)) return true;
    // Allow safe relative paths (e.g. images/hero.jpg or ./assets/hero.webp) without schemes or traversal.
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(u) || /(?:^|\/)\.\.(?:\/|$)/.test(u)) return false;
    return /^(?:\.\/)?[a-zA-Z0-9_@.-][^\s"'<>]*$/.test(u);
  };
  const src = isSafeFocalSrc(rawSrc) ? rawSrc : '';
  const hostSelector = cleanDnaStr(raw.hostSelector, 260);
  const rawHex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : '');

  let contrast;
  if (raw.contrast && typeof raw.contrast === 'object' && !Array.isArray(raw.contrast)) {
    const c = raw.contrast;
    const tainted = c.tainted === true || c.status === 'tainted';
    const items = Array.isArray(c.items)
      ? c.items.slice(0, 8).map((it) => {
        if (!it || typeof it !== 'object') return null;
        const minRatio = Number(it.minRatio);
        if (!Number.isFinite(minRatio) || minRatio < 0) return null;
        const avgRatio = Number.isFinite(Number(it.avgRatio)) && Number(it.avgRatio) >= 0
          ? Math.round(Number(it.avgRatio) * 100) / 100
          : Math.round(minRatio * 100) / 100;
        const threshold = Number(it.threshold) === 3 ? 3 : 4.5;
        const level = ALLOWED_CONTRAST_LEVELS.has(it.level) ? it.level : (minRatio >= 7 ? 'AAA' : (minRatio >= 4.5 ? 'AA' : (threshold === 3 && minRatio >= 3 ? 'AA Lg' : 'FAIL')));
        const pane = ['desktop', 'phone', 'single'].includes(it.pane) ? it.pane : undefined;
        const textHex = rawHex(it.textHex);
        const sampleHex = rawHex(it.sampleHex);
        return {
          label: cleanDnaStr(it.label, 40) || 'text',
          ...(cleanDnaStr(it.text, 60) ? { text: cleanDnaStr(it.text, 60) } : {}),
          minRatio: Math.round(minRatio * 100) / 100,
          avgRatio,
          threshold,
          level,
          needsScrim: it.needsScrim === true || level === 'FAIL',
          ...(it.scrimDetected === true ? { scrimDetected: true } : {}),
          ...(textHex ? { textHex } : {}),
          ...(sampleHex ? { sampleHex } : {}),
          ...(pane ? { pane } : {}),
        };
      }).filter(Boolean)
      : [];
    const needsScrim = !tainted && (c.needsScrim === true || items.some((it) => it.needsScrim));
    const status = ALLOWED_CONTRAST_STATUSES.has(c.status)
      ? c.status
      : (tainted ? 'tainted' : (!items.length ? 'no-overlay' : (needsScrim ? 'warn' : 'ok')));
    const worstRatio = !tainted && items.length
      ? Math.round(Math.min(...items.map((it) => it.minRatio)) * 100) / 100
      : (Number.isFinite(Number(c.worstRatio)) && Number(c.worstRatio) >= 0 ? Math.round(Number(c.worstRatio) * 100) / 100 : undefined);
    contrast = {
      status,
      needsScrim,
      tainted,
      ...(worstRatio !== undefined ? { worstRatio } : {}),
      items,
    };
  }

  return {
    focus,
    x: clampedX,
    y: clampedY,
    ...(beforeFocus ? { beforeFocus } : {}),
    component,
    ...(src ? { src } : {}),
    ...(hostSelector ? { hostSelector } : {}),
    ...(contrast ? { contrast } : {}),
  };
}

export const COMPASS_NUDGES = Object.freeze([
  'warmer',
  'cooler',
  'tighter',
  'more-air',
  'bolder-type',
  'quieter-type',
  'higher-contrast',
  'softer-contrast',
  'sharper-edges',
  'softer-corners',
]);
const ALLOWED_COMPASS_NUDGES = new Set(COMPASS_NUDGES);

export function sanitizeCompassSpec(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const xNum = Number(raw.x);
  const yNum = Number(raw.y);
  if (!Number.isFinite(xNum) || !Number.isFinite(yNum)) return undefined;
  const x = Math.max(0, Math.min(100, Math.round(xNum)));
  const y = Math.max(0, Math.min(100, Math.round(yNum)));
  const defaultQuad = `${x >= 50 ? 'Expressive' : 'Quiet'} ${y >= 50 ? 'Architectural' : 'Editorial'}`;
  const quadrant = cleanDnaStr(raw.quadrant, 48) || defaultQuad;
  const label = cleanDnaStr(raw.label, 80) || quadrant;
  const summary = cleanDnaStr(raw.summary, 180);
  const stepRaw = Number(raw.step);
  const step = Number.isInteger(stepRaw) && stepRaw >= 1 && stepRaw <= 20 ? stepRaw : 1;
  const nudges = Array.isArray(raw.nudges)
    ? Array.from(new Set(raw.nudges.map((n) => String(n ?? '').trim().toLowerCase()).filter((n) => ALLOWED_COMPASS_NUDGES.has(n)))).slice(0, 8)
    : [];
  const tokens = {};
  if (raw.tokens && typeof raw.tokens === 'object' && !Array.isArray(raw.tokens)) {
    let count = 0;
    for (const [k, v] of Object.entries(raw.tokens)) {
      if (count >= 16) break;
      if (!/^--[a-z0-9-]+$/i.test(k)) continue;
      const cleanVal = String(v ?? '').replace(/[\r\n\t\x00-\x1f;{}<>]+/g, '').trim().slice(0, 80);
      if (!cleanVal) continue;
      tokens[k] = cleanVal;
      count += 1;
    }
  }
  const ds = Number(raw.displayScale);
  const displayScale = Number.isFinite(ds) ? Math.max(0.7, Math.min(1.5, Math.round(ds * 100) / 100)) : undefined;
  const rs = Number(raw.rhythmScale);
  const rhythmScale = Number.isFinite(rs) ? Math.max(0.6, Math.min(1.6, Math.round(rs * 100) / 100)) : undefined;
  const rad = Number(raw.radiusPx);
  const radiusPx = Number.isFinite(rad) ? Math.max(0, Math.min(48, Math.round(rad))) : undefined;
  const dw = Number(raw.displayWeight);
  const displayWeight = Number.isFinite(dw) ? Math.max(300, Math.min(900, Math.round(dw / 100) * 100)) : undefined;
  const dtRaw = typeof raw.displayTracking === 'string' ? raw.displayTracking.trim() : '';
  const displayTracking = /^-?\d+(?:\.\d+)?(?:em|px)$/.test(dtRaw) ? dtRaw : undefined;
  const safeFont = (val) => {
    const s = String(val ?? '').replace(/[\r\n\t\x00-\x1f;{}<>]+/g, '').trim().slice(0, 120);
    return s || '';
  };
  let fontSpec;
  if (raw.fontSpec && typeof raw.fontSpec === 'object' && !Array.isArray(raw.fontSpec)) {
    const display = safeFont(raw.fontSpec.display);
    const body = safeFont(raw.fontSpec.body);
    if (display || body) fontSpec = { ...(display ? { display } : {}), ...(body ? { body } : {}) };
  }
  const contrastRaw = Number(raw.contrast);
  const contrast = Number.isFinite(contrastRaw) && contrastRaw >= 1 && contrastRaw <= 21
    ? Math.round(contrastRaw * 100) / 100
    : undefined;
  return {
    x,
    y,
    quadrant,
    label,
    ...(summary ? { summary } : {}),
    step,
    ...(nudges.length ? { nudges } : {}),
    ...(Object.keys(tokens).length ? { tokens } : {}),
    ...(displayScale !== undefined ? { displayScale } : {}),
    ...(rhythmScale !== undefined ? { rhythmScale } : {}),
    ...(radiusPx !== undefined ? { radiusPx } : {}),
    ...(displayWeight !== undefined ? { displayWeight } : {}),
    ...(displayTracking ? { displayTracking } : {}),
    ...(fontSpec ? { fontSpec } : {}),
    ...(contrast !== undefined ? { contrast } : {}),
  };
}

export function computeMotionFilmstripStops(rawProgressPct, count = 5, stepPct = 3) {
  const n = Math.max(3, Math.min(7, Math.round(Number(count) || 5)));
  const step = Math.max(1, Math.min(10, Number(stepPct) || 3));
  const clamped = Math.max(0, Math.min(100, Math.round((Number(rawProgressPct) || 0) * 10) / 10));
  const half = Math.floor(n / 2);
  let start = clamped - half * step;
  const span = (n - 1) * step;
  if (start < 0) start = 0;
  if (start + span > 100) start = Math.max(0, 100 - span);
  const rawStops = [];
  for (let i = 0; i < n; i++) {
    rawStops.push(Math.round(Math.max(0, Math.min(100, start + i * step)) * 10) / 10);
  }
  // Ensure the exact pinned progressPct is represented at the nearest slot so the exact mid-transition frame is captured.
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < rawStops.length; i++) {
    const d = Math.abs(rawStops[i] - clamped);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  rawStops[bestIdx] = clamped;
  // Keep strictly non-decreasing order
  for (let i = bestIdx - 1; i >= 0; i--) {
    if (rawStops[i] > rawStops[i + 1]) rawStops[i] = rawStops[i + 1];
  }
  for (let i = bestIdx + 1; i < rawStops.length; i++) {
    if (rawStops[i] < rawStops[i - 1]) rawStops[i] = rawStops[i - 1];
  }
  return rawStops.map((pct, idx) => ({
    index: idx,
    progressPct: pct,
    label: `${pct}%`,
    pinned: idx === bestIdx,
  }));
}

export function parseMotionTierKeyword(raw) {
  const m = /^\s*[*_`]{0,2}(task|editorial|impression|custom)\b/i.exec(String(raw ?? ''));
  return m ? m[1].toLowerCase() : '';
}

export function sanitizeMotionSpec(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const pNum = Number(raw.progressPct);
  if (!Number.isFinite(pNum)) return undefined;
  const progressPct = Math.max(0, Math.min(100, Math.round(pNum * 10) / 10));
  const sNum = Number(raw.speed);
  const speed = Number.isFinite(sNum) && sNum >= 0.1 && sNum <= 4 ? Math.round(sNum * 100) / 100 : 1;
  const paused = raw.paused === true;
  const motionTier = parseMotionTierKeyword(raw.motionTier);
  const rawPathSpec = typeof raw.pathSpec === 'string' ? raw.pathSpec.trim() : '';
  const pathSpec = rawPathSpec && /^[0-9.,:]{1,120}$/.test(rawPathSpec) ? rawPathSpec : undefined;
  const sectionSelector = cleanDnaStr(raw.sectionSelector, 260);
  const sectionLabel = cleanDnaStr(raw.sectionLabel, 80);
  const rawFrames = Array.isArray(raw.frames) && raw.frames.length
    ? raw.frames.slice(0, 7)
    : computeMotionFilmstripStops(progressPct, 5, 3);
  const frames = [];
  for (let i = 0; i < rawFrames.length; i++) {
    const f = rawFrames[i];
    if (!f || typeof f !== 'object') continue;
    const fp = Number(f.progressPct);
    if (!Number.isFinite(fp)) continue;
    const clampedFp = Math.max(0, Math.min(100, Math.round(fp * 10) / 10));
    const sy = Number(f.scrollY);
    const scrollY = Number.isFinite(sy) && sy >= 0 ? Math.min(200000, Math.round(sy)) : undefined;
    const capture = sanitizeCapturePath(f.capture);
    frames.push({
      index: frames.length,
      progressPct: clampedFp,
      label: cleanDnaStr(f.label, 32) || `${clampedFp}%`,
      pinned: f.pinned === true,
      ...(scrollY !== undefined ? { scrollY } : {}),
      ...(capture ? { capture } : {}),
    });
  }
  const finalFrames = frames.length ? frames : computeMotionFilmstripStops(progressPct, 5, 3);
  if (!finalFrames.some((f) => f.pinned)) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < finalFrames.length; i++) {
      const d = Math.abs(finalFrames[i].progressPct - progressPct);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    }
    finalFrames[bestIdx].pinned = true;
  }
  return {
    progressPct,
    speed,
    ...(paused ? { paused: true } : {}),
    ...(motionTier ? { motionTier } : {}),
    ...(pathSpec ? { pathSpec } : {}),
    ...(sectionSelector ? { sectionSelector } : {}),
    ...(sectionLabel ? { sectionLabel } : {}),
    frames: finalFrames,
  };
}

export function redactCommentForClient(comment) {
  if (!comment || typeof comment !== 'object' || Array.isArray(comment)) return null;
  if (!CLIENT_ALLOWED_COMMENT_KIND_SET.has(comment.kind)) return null;
  const replies = Array.isArray(comment.replies)
    ? comment.replies
      .filter((r) => r && typeof r === 'object' && typeof r.text === 'string' && r.text.trim())
      .map((r) => ({
        author: r.author === 'client' ? 'client' : 'studio',
        text: r.text,
        ...(r.createdAt ? { createdAt: r.createdAt } : {}),
      }))
    : [];
  const copyChanges = Array.isArray(comment.copyChanges) && comment.copyChanges.length
    ? comment.copyChanges.map((item) => ({
      selector: String(item?.selector ?? ''),
      ...(item?.label ? { label: String(item.label) } : {}),
      before: String(item?.before ?? ''),
      after: String(item?.after ?? ''),
    }))
    : undefined;
  return {
    id: comment.id,
    kind: comment.kind,
    status: comment.status,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
    ...(comment.sentAt ? { sentAt: comment.sentAt } : {}),
    ...(comment.reopenedAt ? { reopenedAt: comment.reopenedAt } : {}),
    ...(comment.author === 'client' ? { author: 'client' } : {}),
    ...(comment.authorName ? { authorName: comment.authorName } : {}),
    page: comment.page,
    ...(comment.scope === 'shared' ? { scope: 'shared' } : {}),
    selector: comment.selector,
    ...(comment.label ? { label: comment.label } : {}),
    ...(comment.sectionSelector ? { sectionSelector: comment.sectionSelector } : {}),
    ...(comment.sectionLabel ? { sectionLabel: comment.sectionLabel } : {}),
    ...(comment.elementText ? { elementText: comment.elementText } : {}),
    ...(comment.viewport ? { viewport: comment.viewport } : {}),
    ...(comment.pane ? { pane: comment.pane } : {}),
    ...(comment.scrollY !== undefined ? { scrollY: comment.scrollY } : {}),
    ...(comment.box ? { box: comment.box } : {}),
    ...(comment.region ? { region: comment.region } : {}),
    ...(copyChanges ? { copyChanges } : {}),
    text: typeof comment.text === 'string' ? comment.text : '',
    replies,
  };
}

export function redactStoreForClient(store) {
  const s = store && typeof store === 'object' ? store : emptyStore();
  const comments = Array.isArray(s.comments)
    ? s.comments.map(redactCommentForClient).filter(Boolean)
    : [];
  return {
    version: 1,
    revision: Number.isInteger(s.revision) ? s.revision : 0,
    lastSentAt: typeof s.lastSentAt === 'string' ? s.lastSentAt : null,
    direction: CLIENT_ALLOWED_DIRECTION_SET.has(s.direction) ? s.direction : null,
    sendNote: typeof s.sendNote === 'string' ? s.sendNote : '',
    comments,
  };
}
