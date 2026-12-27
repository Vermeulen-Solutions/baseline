import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { STRESS_PRESETS, VALID_ROUND_ID_RE, normalizeStressPreset, sanitizeCapturePath, sanitizeRoundSnapshotPath } from './review-capture.mjs';
import { REMIX_INTENT_TAGS } from './review-variants.mjs';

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

export function nextStoreTimestamp(currentStore) {
  let maxMs = 0;
  if (currentStore && typeof currentStore === 'object') {
    for (const raw of [currentStore.lastSentAt, currentStore.lastVariantRequestAt, currentStore.agentActivity?.updatedAt]) {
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
    lastVariantRequestAt: null,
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
        lastVariantRequestAt: typeof parsed.lastVariantRequestAt === 'string' ? parsed.lastVariantRequestAt : null,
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
        return [
          `  focal:   focus="${fs.focus}"${beforeTag}${compTag}`,
          fs.src ? `  image:   ${fs.src}` : null,
          contrastLine,
          `  guide:   ${propHint}${scrimHint}`,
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
    const copyLines = Array.isArray(comment.copyChanges) && comment.copyChanges.length
      ? comment.copyChanges.map((item) => `  copy:    ${item.selector}: "${item.before}" -> "${item.after}"`)
      : [];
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
      `#${index + 1} ${comment.id} [${comment.status}] ${comment.page}${vp}${paneTag}${scopeTag}${scrollTag}`,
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
      ...copyLines,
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
  const author = body.author === 'reviewer' ? 'reviewer' : undefined;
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

export const DIAGNOSTICS_FILE_NAME = 'review-diagnostics.json';

export function normalizeImportedFindings(raw, source = 'audit') {
  const src = String(source ?? 'audit').trim().slice(0, 60) || 'audit';
  const rows = [];
  const push = (item, fallbackRoute = '/') => {
    if (!item || typeof item !== 'object') return;
    const msg = String(item.message ?? item.detail ?? item.summary ?? item.issue ?? item.description ?? '').trim().slice(0, 260);
    const rule = String(item.rule ?? item.code ?? item.check ?? item.id ?? 'finding').trim().slice(0, 80);
    if (!msg && !rule) return;
    const rawSev = String(item.severity ?? item.level ?? 'warn').toLowerCase();
    const severity = /^(?:error|fail|p0|p1|high|critical)$/.test(rawSev) ? 'error' : 'warn';
    const route = normalizeRoute(item.route ?? item.path ?? item.page ?? fallbackRoute);
    const selector = String(item.selector ?? item.element ?? '').trim().slice(0, 200);
    rows.push({
      id: `f-${rows.length + 1}`,
      source: String(item.source ?? src).trim().slice(0, 60),
      severity,
      rule,
      route,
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
      for (const item of raw.issues) push(item, raw.route || '/');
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

export function writeDiagnostics(storeDir, payload) {
  const dir = path.resolve(storeDir);
  mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, DIAGNOSTICS_FILE_NAME);
  writeFileSync(filePath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return filePath;
}

export function applyTokenToCssFile({ filePath, varName, value, write = false }) {
  if (!/^--[a-z0-9-]+$/i.test(String(varName || ''))) {
    throw Error(`Invalid CSS custom property name: ${varName}`);
  }
  const cleanVal = String(value ?? '').trim();
  if (!cleanVal || /[\r\n;{}]/.test(cleanVal)) {
    throw Error(`Invalid CSS value for ${varName}`);
  }
  const abs = path.resolve(filePath);
  if (!existsSync(abs)) throw Error(`CSS file not found: ${abs}`);
  const source = readFileSync(abs, 'utf8');
  const escaped = varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${escaped}\\s*:\\s*)([^;\\r\\n}]+)(;)`, 'g');
  const matches = [...source.matchAll(re)];
  if (!matches.length) throw Error(`Token ${varName} not found in ${filePath}`);
  if (matches.length > 1) throw Error(`Token ${varName} appears ${matches.length} times in ${filePath}; edit manually to avoid ambiguity.`);
  const before = matches[0][2].trim();
  const next = source.replace(re, `$1${cleanVal}$3`);
  if (write && next !== source) {
    writeFileSync(abs, next, 'utf8');
  }
  return { file: abs, varName, before, after: cleanVal, changed: next !== source, wrote: Boolean(write && next !== source) };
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
    ...(sectionSelector ? { sectionSelector } : {}),
    ...(sectionLabel ? { sectionLabel } : {}),
    frames: finalFrames,
  };
}
