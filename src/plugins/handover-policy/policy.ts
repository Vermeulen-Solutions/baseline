// Pure, deterministic handover policy evaluator (tested in tests/handover-policy.test.mjs).
import {
  ROLE_LEVELS,
  TEXT,
  type ActionSource,
  type BlockLockRule,
  type BlocksFieldLockPolicy,
  type EntryLockRule,
  type HandoverPolicyConfig,
  type HandoverPolicyText,
  type RoleName,
} from './config.ts';

export const MAX_POLICY_REASON_LENGTH = 500;
const RESERVED_BLOCK_KEYS = new Set(['_key', '_type', '_version']);

export interface PolicyActor {
  readonly id?: string;
  readonly email?: string | null;
  readonly role?: number | null;
  readonly source?: ActionSource;
}

export interface EditorRoleEntry {
  readonly id: string;
  readonly role: number | null | undefined;
}

export type PolicyViolationKind =
  | 'field-locked'
  | 'block-deleted'
  | 'block-reordered'
  | 'block-added'
  | 'block-type-changed'
  | 'block-field-locked'
  | 'baseline-unavailable'
  | 'draft-only-origin'
  | 'draft-only-actor'
  | 'role-insufficient'
  | 'auth-required'
  | 'delete-locked';

export interface PolicyViolation {
  kind: PolicyViolationKind;
  message: string;
  field?: string;
  blockKey?: string;
  blockType?: string;
  minRole?: RoleName;
  source?: ActionSource;
  actor?: string;
}

export type PolicyDecision =
  | { allowed: true; violations: readonly [] }
  | { allowed: false; reason: string; violations: readonly PolicyViolation[] };

export type SavePolicyDecision =
  | { allowed: true; pinSlug?: string; violations: readonly [] }
  | { allowed: false; reason: string; violations: readonly PolicyViolation[] };

export interface SaveEvaluationInput {
  collection: string;
  isNew: boolean;
  id?: string | null;
  slug?: string | null;
  previousSlug?: string | null;
  previousData?: Record<string, unknown> | null;
  /** Set when an update could not load the stored baseline entry/draft; fails closed for locked collections. */
  baselineUnavailable?: boolean;
  nextData: Record<string, unknown>;
  nextSlug?: string | null;
  actor?: PolicyActor | null;
  editedByRoles?: readonly EditorRoleEntry[];
}

export interface PublishEvaluationInput {
  action: 'publish' | 'schedule';
  collection: string;
  id?: string | null;
  slug?: string | null;
  previousSlug?: string | null;
  currentSlug?: string | null;
  /** Live entry field values currently stored on the entry (`live.data` / `event.content.liveData`). */
  liveData?: Record<string, unknown> | null;
  /** Staged or restored entry field values about to be published (`event.content.data`). */
  currentData?: Record<string, unknown> | null;
  /** Alias for `liveData` matching `SaveEvaluationInput`. */
  previousData?: Record<string, unknown> | null;
  /** Alias for `currentData` matching `SaveEvaluationInput`. */
  nextData?: Record<string, unknown> | null;
  /** Set when loading the live row failed; fails closed if the collection has locks above the actor's role. */
  liveLookupFailed?: boolean;
  /** Set when resolving `actor.email` for email-based `draftOnlyActors` failed; fails closed. */
  actorLookupFailed?: boolean;
  origin: { readonly source: ActionSource; readonly pluginId?: string };
  actor?: PolicyActor | null;
  editedByRoles?: readonly EditorRoleEntry[];
  scheduledAt?: string;
}

export interface DeleteEvaluationInput {
  collection: string;
  id: string;
  slug?: string | null;
  /** Set when loading the target row failed; fails closed if the collection has delete locks above the actor's role. */
  lookupFailed?: boolean;
  permanent: boolean;
  actor?: PolicyActor | null;
}

export interface EffectiveRoleResult {
  role: number;
  hasAuthenticatedPrincipal: boolean;
  weakestActorId?: string;
  unresolvedEditorIds: readonly string[];
}

export interface ActiveBlockLockSummary {
  index: number;
  key: string;
  type: string;
  label: string;
  minRole: RoleName;
  lockDelete: boolean;
  lockReorder: boolean;
  lockedFields: readonly string[];
  editableFields?: readonly string[];
}

export interface EntryLockSummary {
  hasLocks: boolean;
  lockedFields: readonly { field: string; label: string; minRole: RoleName }[];
  editableFieldsOnly: { fields: readonly string[]; minRole: RoleName } | null;
  deleteLock: { minRole: RoleName; reason?: string } | null;
  blockLocks: readonly {
    field: string;
    allowAddBlocks: boolean;
    allowReorderAll: boolean;
    minRole: RoleName;
    rules: readonly BlockLockRule[];
    activeBlocks: readonly ActiveBlockLockSummary[];
  }[];
  draftOnlySources: readonly ActionSource[];
  draftOnlyActors: readonly string[];
  minPublishRole: RoleName | null;
  minScheduleRole: RoleName | null;
}

export function configuredDraftOnlyActors(policy: HandoverPolicyConfig): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...(policy.publish.draftOnlyActors ?? []), ...(policy.publish.draftOnlyUserIds ?? [])]) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const dedupeKey = trimmed.includes('@') ? `email:${trimmed.toLowerCase()}` : `id:${trimmed}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push(trimmed);
  }
  return out;
}

export function hasEmailDraftOnlyActors(policy: HandoverPolicyConfig): boolean {
  return (policy.publish.draftOnlyActors ?? []).some(
    entry => typeof entry === 'string' && entry.trim().includes('@'),
  );
}

export function matchDraftOnlyActor(
  policy: HandoverPolicyConfig,
  actor: PolicyActor | null | undefined,
): string | undefined {
  if (!actor) return undefined;
  const actorId = typeof actor.id === 'string' ? actor.id.trim() : '';
  const actorEmail = typeof actor.email === 'string' ? actor.email.trim() : '';
  const actorEmailLower = actorEmail.toLowerCase();

  for (const rawId of policy.publish.draftOnlyUserIds ?? []) {
    if (typeof rawId !== 'string') continue;
    const trimmed = rawId.trim();
    if (trimmed && actorId && actorId === trimmed) return actorId;
  }

  for (const rawEntry of policy.publish.draftOnlyActors ?? []) {
    if (typeof rawEntry !== 'string') continue;
    const trimmed = rawEntry.trim();
    if (!trimmed) continue;
    if (actorId && actorId === trimmed) return actorId;
    if (actorEmail && trimmed.toLowerCase() === actorEmailLower) return actorEmail;
  }

  return undefined;
}

export function roleLevel(role: RoleName | number | null | undefined): number {
  if (typeof role === 'number') return Number.isFinite(role) ? role : 0;
  if (typeof role === 'string' && role in ROLE_LEVELS) return ROLE_LEVELS[role as RoleName];
  return 0;
}

export function roleNameFromLevel(level: number | null | undefined): RoleName | 'UNKNOWN' {
  if (typeof level !== 'number') return 'UNKNOWN';
  for (const [name, value] of Object.entries(ROLE_LEVELS) as [RoleName, number][]) {
    if (value === level) return name;
  }
  return 'UNKNOWN';
}

export function meetsRole(actualLevel: number | null | undefined, minRole: RoleName): boolean {
  return roleLevel(actualLevel) >= ROLE_LEVELS[minRole];
}

/**
 * Compute the effective role across the acting user and every editor listed in `editedBy`.
 * Any unresolved editor fails closed to role 0 so a deleted or missing account never passes
 * a lock check by accident.
 */
export function effectiveRoleLevel(
  actor: PolicyActor | null | undefined,
  editedByRoles?: readonly EditorRoleEntry[],
): EffectiveRoleResult {
  const unresolvedEditorIds: string[] = [];
  const candidates: Array<{ id?: string; role: number }> = [];

  if (actor && typeof actor.role === 'number' && Number.isFinite(actor.role)) {
    candidates.push({ id: actor.id, role: actor.role });
  } else if (actor) {
    return { role: 0, hasAuthenticatedPrincipal: true, weakestActorId: actor.id, unresolvedEditorIds: actor.id ? [actor.id] : [] };
  }

  if (editedByRoles && editedByRoles.length > 0) {
    for (const editor of editedByRoles) {
      if (typeof editor.role === 'number' && Number.isFinite(editor.role)) {
        candidates.push({ id: editor.id, role: editor.role });
      } else {
        unresolvedEditorIds.push(editor.id);
      }
    }
  }

  if (unresolvedEditorIds.length > 0) {
    return {
      role: 0,
      hasAuthenticatedPrincipal: true,
      weakestActorId: unresolvedEditorIds[0],
      unresolvedEditorIds,
    };
  }

  if (candidates.length === 0) {
    return { role: 0, hasAuthenticatedPrincipal: false, unresolvedEditorIds: [] };
  }

  let weakest = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    if (candidates[i].role < weakest.role) weakest = candidates[i];
  }
  return {
    role: weakest.role,
    hasAuthenticatedPrincipal: true,
    weakestActorId: weakest.id,
    unresolvedEditorIds: [],
  };
}

/** Strip forbidden control characters and clamp to EmDash's 500 code-point policy reason limit. */
export function sanitizePolicyReason(reason: string): string {
  let cleaned = '';
  for (const ch of reason) {
    const code = ch.codePointAt(0) ?? 0;
    cleaned += (code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127 ? ' ' : ch;
  }
  let out = '';
  let count = 0;
  for (const ch of cleaned.trim()) {
    if (count++ >= MAX_POLICY_REASON_LENGTH) break;
    out += ch;
  }
  return out.trim() || 'Action blocked by handover policy.';
}

/** Deterministic deep equality for JSON-like CMS values (primitives, arrays, plain objects, Dates). */
export function deepEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false;
  if (left instanceof Date || right instanceof Date) {
    return left instanceof Date && right instanceof Date && Object.is(left.getTime(), right.getTime());
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    for (let i = 0; i < left.length; i++) {
      if (!deepEqual(left[i], right[i])) return false;
    }
    return true;
  }
  const leftObj = left as Record<string, unknown>;
  const rightObj = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftObj).filter(k => leftObj[k] !== undefined);
  const rightKeys = Object.keys(rightObj).filter(k => rightObj[k] !== undefined);
  if (leftKeys.length !== rightKeys.length) return false;
  for (const key of leftKeys) {
    if (!Object.prototype.hasOwnProperty.call(rightObj, key)) return false;
    if (!deepEqual(leftObj[key], rightObj[key])) return false;
  }
  return true;
}

export function matchingEntryRules(
  policy: HandoverPolicyConfig,
  target: { collection: string; slug?: string | null; id?: string | null },
): readonly EntryLockRule[] {
  return policy.entries.filter(rule => {
    if (rule.collection !== '*' && rule.collection !== target.collection) return false;
    const hasSlugs = Array.isArray(rule.slugs) && rule.slugs.length > 0;
    const hasIds = Array.isArray(rule.ids) && rule.ids.length > 0;
    if (!hasSlugs && !hasIds) return true;
    const slugMatch = hasSlugs && typeof target.slug === 'string' && rule.slugs!.includes(target.slug);
    const idMatch = hasIds && typeof target.id === 'string' && rule.ids!.includes(target.id);
    return Boolean(slugMatch || idMatch);
  });
}

type BlockRecord = Record<string, unknown> & { _key?: unknown; _type?: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function blockKeyOf(block: BlockRecord, index: number): string {
  return typeof block._key === 'string' && block._key.length > 0 ? block._key : `__idx_${index}`;
}

function blockTypeOf(block: BlockRecord): string {
  return typeof block._type === 'string' ? block._type : '';
}

function blockMatchesRule(block: BlockRecord, key: string, rule: BlockLockRule): boolean {
  const type = blockTypeOf(block);
  if (rule.type !== undefined && rule.type !== type) return false;
  if (rule.key !== undefined && rule.key !== key) return false;
  return true;
}

function roleDisplay(minRole: RoleName, text: HandoverPolicyText): string {
  return text.roleNames[minRole] ?? minRole;
}

function blockLabelOf(block: BlockRecord, key: string, rule?: BlockLockRule): string {
  return rule?.label || blockTypeOf(block) || key;
}

function formatReasons(violations: readonly PolicyViolation[], unresolved: boolean, minRoleForUnresolved: RoleName | undefined, text: HandoverPolicyText): string {
  const messages = [...new Set(violations.map(v => v.message))];
  if (unresolved && minRoleForUnresolved) {
    messages.unshift(text.reasons.unresolvedEditors(roleDisplay(minRoleForUnresolved, text)));
  }
  return sanitizePolicyReason(messages.join(' '));
}

export function evaluateBlocksDiff(
  field: string,
  previousBlocks: unknown,
  nextBlocks: unknown,
  blockPolicy: BlocksFieldLockPolicy,
  effectiveRole: number,
  text: HandoverPolicyText = TEXT,
): PolicyViolation[] {
  const violations: PolicyViolation[] = [];
  const prevList: BlockRecord[] = Array.isArray(previousBlocks) ? previousBlocks.filter(isRecord) : [];
  const nextList: BlockRecord[] = Array.isArray(nextBlocks) ? nextBlocks.filter(isRecord) : [];
  const containerMinRole: RoleName = blockPolicy.minRole ?? 'ADMIN';

  const prevByKey = new Map<string, { block: BlockRecord; index: number }>();
  prevList.forEach((block, index) => {
    const key = blockKeyOf(block, index);
    if (!prevByKey.has(key)) prevByKey.set(key, { block, index });
  });

  const nextEntriesByKey = new Map<string, Array<{ block: BlockRecord; index: number }>>();
  nextList.forEach((block, index) => {
    const key = blockKeyOf(block, index);
    const list = nextEntriesByKey.get(key);
    if (list) list.push({ block, index });
    else nextEntriesByKey.set(key, [{ block, index }]);
  });

  // 1. Disallowed block additions (including duplicate keys injecting extra blocks).
  if (blockPolicy.allowAddBlocks === false && !meetsRole(effectiveRole, containerMinRole)) {
    const seenKeys = new Set<string>();
    for (let i = 0; i < nextList.length; i++) {
      const nextBlock = nextList[i];
      const key = blockKeyOf(nextBlock, i);
      const isDuplicate = seenKeys.has(key);
      seenKeys.add(key);
      if (!prevByKey.has(key) || isDuplicate) {
        violations.push({
          kind: 'block-added',
          field,
          blockKey: key,
          blockType: blockTypeOf(nextBlock),
          minRole: containerMinRole,
          message: text.reasons.blockAdded(field, roleDisplay(containerMinRole, text)),
        });
      }
    }
  }

  // 2. Container-wide reorder lock (relative order of surviving blocks must stay strictly increasing).
  if (blockPolicy.allowReorderAll === false && !meetsRole(effectiveRole, containerMinRole)) {
    let lastPrevIndex = -1;
    for (let i = 0; i < nextList.length; i++) {
      const nextBlock = nextList[i];
      const key = blockKeyOf(nextBlock, i);
      const prev = prevByKey.get(key);
      if (!prev) continue;
      if (prev.index < lastPrevIndex) {
        violations.push({
          kind: 'block-reordered',
          field,
          blockKey: key,
          blockType: blockTypeOf(prev.block),
          minRole: containerMinRole,
          message: text.reasons.blockReordered(blockTypeOf(prev.block) || key, roleDisplay(containerMinRole, text)),
        });
        break;
      }
      lastPrevIndex = prev.index;
    }
  }

  // 3. Per-block rules evaluated against every previously stored block.
  for (const [key, prev] of prevByKey.entries()) {
    const matchingRules = blockPolicy.rules.filter(
      rule => !meetsRole(effectiveRole, rule.minRole) && blockMatchesRule(prev.block, key, rule),
    );
    if (matchingRules.length === 0) continue;

    const nextEntries = nextEntriesByKey.get(key);
    const prevType = blockTypeOf(prev.block);

    // 3a. Deleted locked block.
    if (!nextEntries || nextEntries.length === 0) {
      const deleteRule = matchingRules.find(rule => rule.lockDelete);
      if (deleteRule) {
        violations.push({
          kind: 'block-deleted',
          field,
          blockKey: key,
          blockType: prevType,
          minRole: deleteRule.minRole,
          message: text.reasons.blockDeleted(blockLabelOf(prev.block, key, deleteRule), roleDisplay(deleteRule.minRole, text)),
        });
      }
      continue;
    }

    // 3a-bis. Duplicated key on a protected block cannot hide edits or duplicate protected slots.
    if (nextEntries.length > 1) {
      const highestRule = matchingRules.reduce((best, rule) => (
        ROLE_LEVELS[rule.minRole] > ROLE_LEVELS[best.minRole] ? rule : best
      ));
      if (!violations.some(v => v.kind === 'block-added' && v.blockKey === key)) {
        violations.push({
          kind: 'block-added',
          field,
          blockKey: key,
          blockType: prevType,
          minRole: highestRule.minRole,
          message: text.reasons.blockAdded(field, roleDisplay(highestRule.minRole, text)),
        });
      }
    }

    const reportedFields = new Set<string>();
    let reportedTypeChange = false;
    let reportedReorder = false;

    for (const next of nextEntries) {
      // 3b. Type mutation under the same _key (blocks trying to bypass type locks or replace a block in place).
      const nextType = blockTypeOf(next.block);
      if (!reportedTypeChange && nextType !== prevType) {
        const strictRule = matchingRules.find(
          rule => rule.lockDelete || rule.lockReorder || (rule.lockedFields?.length ?? 0) > 0 || rule.editableFields !== undefined,
        );
        if (strictRule) {
          reportedTypeChange = true;
          violations.push({
            kind: 'block-type-changed',
            field,
            blockKey: key,
            blockType: prevType,
            minRole: strictRule.minRole,
            message: text.reasons.blockTypeChanged(blockLabelOf(prev.block, key, strictRule), roleDisplay(strictRule.minRole, text)),
          });
          continue;
        }
      }

      // 3c. Reordered / shifted locked block.
      const reorderRule = matchingRules.find(rule => rule.lockReorder);
      if (!reportedReorder && reorderRule && next.index !== prev.index) {
        reportedReorder = true;
        violations.push({
          kind: 'block-reordered',
          field,
          blockKey: key,
          blockType: prevType,
          minRole: reorderRule.minRole,
          message: text.reasons.blockReordered(blockLabelOf(prev.block, key, reorderRule), roleDisplay(reorderRule.minRole, text)),
        });
      }

      // 3d. Field locks (denylist + optional allowlist).
      for (const rule of matchingRules) {
        const blockLabel = blockLabelOf(prev.block, key, rule);
        if (rule.lockedFields) {
          for (const lockedField of rule.lockedFields) {
            if (reportedFields.has(lockedField)) continue;
            if (!deepEqual(prev.block[lockedField], next.block[lockedField])) {
              reportedFields.add(lockedField);
              violations.push({
                kind: 'block-field-locked',
                field: `${field}.${lockedField}`,
                blockKey: key,
                blockType: prevType,
                minRole: rule.minRole,
                message: text.reasons.blockFieldLocked(blockLabel, lockedField, roleDisplay(rule.minRole, text)),
              });
            }
          }
        }
        if (rule.editableFields) {
          const allowSet = new Set(rule.editableFields);
          const allKeys = new Set([...Object.keys(prev.block), ...Object.keys(next.block)]);
          for (const candidateKey of allKeys) {
            if (RESERVED_BLOCK_KEYS.has(candidateKey) || allowSet.has(candidateKey) || reportedFields.has(candidateKey)) continue;
            if (!deepEqual(prev.block[candidateKey], next.block[candidateKey])) {
              reportedFields.add(candidateKey);
              violations.push({
                kind: 'block-field-locked',
                field: `${field}.${candidateKey}`,
                blockKey: key,
                blockType: prevType,
                minRole: rule.minRole,
                message: text.reasons.blockFieldLocked(blockLabel, candidateKey, roleDisplay(rule.minRole, text)),
              });
            }
          }
        }
      }
    }
  }

  return violations;
}

function highestSaveLockRoleForCollection(
  policy: HandoverPolicyConfig,
  collection: string,
  effectiveRole: number,
): RoleName | undefined {
  let highest: RoleName | undefined;
  const bump = (role: RoleName) => {
    if (meetsRole(effectiveRole, role)) return;
    if (!highest || ROLE_LEVELS[role] > ROLE_LEVELS[highest]) highest = role;
  };
  for (const rule of policy.entries) {
    if (rule.collection !== '*' && rule.collection !== collection) continue;
    for (const f of rule.lockedFields ?? []) bump(f.minRole);
    if (rule.editableFields) bump(rule.editableFields.minRole);
    for (const b of rule.blocks ?? []) {
      if (b.allowAddBlocks === false || b.allowReorderAll === false) bump(b.minRole ?? 'ADMIN');
      for (const br of b.rules) bump(br.minRole);
    }
  }
  return highest;
}

export function evaluateSavePolicy(
  policy: HandoverPolicyConfig,
  input: SaveEvaluationInput,
  text: HandoverPolicyText = TEXT,
): SavePolicyDecision {
  const effective = effectiveRoleLevel(
    input.actor,
    policy.publish.checkEditedBy === false ? undefined : input.editedByRoles,
  );
  if (!effective.hasAuthenticatedPrincipal && policy.allowInternalWrites === true) {
    return { allowed: true, violations: [] };
  }

  // Fail closed when an update cannot load the stored baseline and this collection has active save locks.
  if (!input.isNew && (input.baselineUnavailable === true || input.previousData == null)) {
    const requiredRole = highestSaveLockRoleForCollection(policy, input.collection, effective.role);
    if (requiredRole) {
      const message = text.reasons.baselineUnavailable(input.collection, roleDisplay(requiredRole, text));
      const violation: PolicyViolation = { kind: 'baseline-unavailable', minRole: requiredRole, message };
      return {
        allowed: false,
        reason: formatReasons([violation], effective.unresolvedEditorIds.length > 0, requiredRole, text),
        violations: [violation],
      };
    }
    return { allowed: true, violations: [] };
  }

  const targetSlug = input.previousSlug
    ?? input.slug
    ?? input.nextSlug
    ?? (typeof input.nextData.slug === 'string' ? input.nextData.slug : null);
  const rules = matchingEntryRules(policy, { collection: input.collection, slug: targetSlug, id: input.id });
  if (rules.length === 0) return { allowed: true, violations: [] };

  const previousData = input.previousData ?? {};
  const violations: PolicyViolation[] = [];
  let pinSlug: string | undefined;
  let highestRequiredRole: RoleName | undefined;

  const trackRole = (role: RoleName) => {
    if (!highestRequiredRole || ROLE_LEVELS[role] > ROLE_LEVELS[highestRequiredRole]) {
      highestRequiredRole = role;
    }
  };

  for (const rule of rules) {
    // Top-level field locks (including 'slug').
    if (rule.lockedFields) {
      for (const fieldRule of rule.lockedFields) {
        if (meetsRole(effective.role, fieldRule.minRole)) continue;
        const label = fieldRule.label || fieldRule.field;

        if (fieldRule.field === 'slug') {
          if (!input.isNew) {
            const baselineSlug = input.previousSlug ?? input.slug ?? null;
            const slugFieldProvided = Object.prototype.hasOwnProperty.call(input.nextData, 'slug');
            const changedByArg = input.nextSlug !== undefined && input.nextSlug !== baselineSlug;
            const changedByData = slugFieldProvided && !deepEqual(input.nextData.slug, baselineSlug);
            if (changedByArg || changedByData) {
              trackRole(fieldRule.minRole);
              violations.push({
                kind: 'field-locked',
                field: 'slug',
                minRole: fieldRule.minRole,
                message: text.reasons.fieldLocked(label, roleDisplay(fieldRule.minRole, text)),
              });
            } else if (typeof baselineSlug === 'string' && baselineSlug.length > 0) {
              // Neutralize top-level PUT { slug: "..." } updates that EmDash keeps outside event.content.
              pinSlug = baselineSlug;
            }
          } else if (rule.lockOnCreate && (input.nextSlug !== undefined || Object.prototype.hasOwnProperty.call(input.nextData, 'slug'))) {
            trackRole(fieldRule.minRole);
            violations.push({
              kind: 'field-locked',
              field: 'slug',
              minRole: fieldRule.minRole,
              message: text.reasons.fieldLocked(label, roleDisplay(fieldRule.minRole, text)),
            });
          }
          continue;
        }

        const hasIncoming = Object.prototype.hasOwnProperty.call(input.nextData, fieldRule.field);
        if (!hasIncoming) continue;

        if (input.isNew) {
          if (rule.lockOnCreate && input.nextData[fieldRule.field] !== undefined && input.nextData[fieldRule.field] !== null) {
            trackRole(fieldRule.minRole);
            violations.push({
              kind: 'field-locked',
              field: fieldRule.field,
              minRole: fieldRule.minRole,
              message: text.reasons.fieldLocked(label, roleDisplay(fieldRule.minRole, text)),
            });
          }
          continue;
        }

        if (!deepEqual(input.nextData[fieldRule.field], previousData[fieldRule.field])) {
          trackRole(fieldRule.minRole);
          violations.push({
            kind: 'field-locked',
            field: fieldRule.field,
            minRole: fieldRule.minRole,
            message: text.reasons.fieldLocked(label, roleDisplay(fieldRule.minRole, text)),
          });
        }
      }
    }

    // Top-level allowlist mode.
    if (rule.editableFields && !input.isNew && !meetsRole(effective.role, rule.editableFields.minRole)) {
      const allowed = new Set(rule.editableFields.fields);
      const baselineSlug = input.previousSlug ?? input.slug ?? (typeof previousData.slug === 'string' ? previousData.slug : null);
      let reportedSlugViolation = false;
      if (!allowed.has('slug')) {
        if (input.nextSlug !== undefined && input.nextSlug !== baselineSlug) {
          reportedSlugViolation = true;
          trackRole(rule.editableFields.minRole);
          violations.push({
            kind: 'field-locked',
            field: 'slug',
            minRole: rule.editableFields.minRole,
            message: text.reasons.fieldLocked('slug', roleDisplay(rule.editableFields.minRole, text)),
          });
        } else if (typeof baselineSlug === 'string' && baselineSlug.length > 0) {
          pinSlug = baselineSlug;
        }
      }
      for (const key of Object.keys(input.nextData)) {
        if (allowed.has(key)) continue;
        if (key === 'slug') {
          if (!reportedSlugViolation && !deepEqual(input.nextData.slug, baselineSlug)) {
            trackRole(rule.editableFields.minRole);
            violations.push({
              kind: 'field-locked',
              field: 'slug',
              minRole: rule.editableFields.minRole,
              message: text.reasons.fieldLocked('slug', roleDisplay(rule.editableFields.minRole, text)),
            });
          }
          continue;
        }
        if (!deepEqual(input.nextData[key], previousData[key])) {
          trackRole(rule.editableFields.minRole);
          violations.push({
            kind: 'field-locked',
            field: key,
            minRole: rule.editableFields.minRole,
            message: text.reasons.fieldLocked(key, roleDisplay(rule.editableFields.minRole, text)),
          });
        }
      }
    }

    // Blocks array policies.
    if (rule.blocks && !input.isNew) {
      for (const blockPolicy of rule.blocks) {
        if (!Object.prototype.hasOwnProperty.call(input.nextData, blockPolicy.field)) continue;
        if (input.nextData[blockPolicy.field] === undefined) continue;
        const blockViolations = evaluateBlocksDiff(
          blockPolicy.field,
          previousData[blockPolicy.field],
          input.nextData[blockPolicy.field],
          blockPolicy,
          effective.role,
          text,
        );
        for (const violation of blockViolations) {
          if (violation.minRole) trackRole(violation.minRole);
          violations.push(violation);
        }
      }
    }
  }

  if (violations.length > 0) {
    return {
      allowed: false,
      reason: formatReasons(violations, effective.unresolvedEditorIds.length > 0, highestRequiredRole, text),
      violations,
    };
  }

  return pinSlug !== undefined
    ? { allowed: true, pinSlug, violations: [] }
    : { allowed: true, violations: [] };
}

export function evaluatePublishPolicy(
  policy: HandoverPolicyConfig,
  input: PublishEvaluationInput,
  text: HandoverPolicyText = TEXT,
): PolicyDecision {
  const violations: PolicyViolation[] = [];
  const source = input.origin.source;
  const blockedSource = policy.publish.draftOnlySources.includes(source)
    ? source
    : (input.actor?.source && policy.publish.draftOnlySources.includes(input.actor.source) ? input.actor.source : undefined);

  // 1. AI / automation draft-only guard covers BOTH publish and schedule (checks origin and actor source).
  if (blockedSource) {
    const message = input.action === 'schedule'
      ? text.reasons.draftOnlySchedule(blockedSource)
      : text.reasons.draftOnlyPublish(blockedSource);
    violations.push({ kind: 'draft-only-origin', source: blockedSource, message });
    return { allowed: false, reason: sanitizePolicyReason(message), violations };
  }

  // 1b. Actor-level draft-only guard blocks automation accounts across MCP, CLI, REST API, and admin UI.
  const blockedActor = matchDraftOnlyActor(policy, input.actor);
  if (blockedActor) {
    const message = input.action === 'schedule'
      ? text.reasons.draftOnlyActorSchedule(blockedActor)
      : text.reasons.draftOnlyActorPublish(blockedActor);
    violations.push({ kind: 'draft-only-actor', actor: blockedActor, message });
    return { allowed: false, reason: sanitizePolicyReason(message), violations };
  }
  if (input.actorLookupFailed) {
    const message = text.reasons.actorLookupFailed;
    violations.push({ kind: 'draft-only-actor', actor: input.actor?.id, message });
    return { allowed: false, reason: sanitizePolicyReason(message), violations };
  }

  // Scheduled execution firing later on time is already approved when it was scheduled.
  if (source === 'scheduler') {
    return { allowed: true, violations: [] };
  }

  const effective = effectiveRoleLevel(
    input.actor,
    policy.publish.checkEditedBy === false ? undefined : input.editedByRoles,
  );

  // 2. Require authenticated user if configured.
  if (policy.publish.requireAuthenticatedPublish && !effective.hasAuthenticatedPrincipal) {
    violations.push({ kind: 'auth-required', message: text.reasons.authRequiredPublish });
    return { allowed: false, reason: sanitizePolicyReason(text.reasons.authRequiredPublish), violations };
  }

  // 3. Minimum role for publish or schedule (schedule inherits minPublishRole when unset).
  const minRole = input.action === 'schedule'
    ? (policy.publish.minScheduleRole ?? policy.publish.minPublishRole)
    : policy.publish.minPublishRole;

  if (minRole && (effective.hasAuthenticatedPrincipal || policy.allowInternalWrites !== true)) {
    if (!meetsRole(effective.role, minRole)) {
      const message = input.action === 'schedule'
        ? text.reasons.minScheduleRole(roleDisplay(minRole, text))
        : text.reasons.minPublishRole(roleDisplay(minRole, text));
      violations.push({ kind: 'role-insufficient', minRole, message });
      return {
        allowed: false,
        reason: formatReasons(violations, effective.unresolvedEditorIds.length > 0, minRole, text),
        violations,
      };
    }
  }

  // 4. Revision-restore & publish lock enforcement: diff the staged/restored data and slug being
  // published against the current live entry across all locked fields, allowlists, and block rules.
  if (effective.hasAuthenticatedPrincipal || policy.allowInternalWrites !== true) {
    const resolvedLiveData = input.liveData !== undefined ? input.liveData : input.previousData;
    const resolvedCurrentData = input.currentData !== undefined ? input.currentData : input.nextData;

    if (input.liveLookupFailed || (resolvedCurrentData !== undefined && resolvedLiveData == null)) {
      const requiredRole = highestSaveLockRoleForCollection(policy, input.collection, effective.role);
      if (requiredRole) {
        const message = text.reasons.baselineUnavailable(input.collection, roleDisplay(requiredRole, text));
        violations.push({ kind: 'baseline-unavailable', minRole: requiredRole, message });
        return {
          allowed: false,
          reason: formatReasons(violations, effective.unresolvedEditorIds.length > 0, requiredRole, text),
          violations,
        };
      }
    }

    const ruleSet = new Set<EntryLockRule>();
    const candidateSlugs = new Set<string | null | undefined>([
      input.previousSlug,
      input.currentSlug,
      input.slug,
    ]);
    for (const candidateSlug of candidateSlugs) {
      for (const rule of matchingEntryRules(policy, {
        collection: input.collection,
        slug: candidateSlug,
        id: input.id,
      })) {
        ruleSet.add(rule);
      }
    }
    if (candidateSlugs.size === 0) {
      for (const rule of matchingEntryRules(policy, {
        collection: input.collection,
        slug: null,
        id: input.id,
      })) {
        ruleSet.add(rule);
      }
    }

    const rules = [...ruleSet];
    if (rules.length === 0) return { allowed: true, violations: [] };

    const hasSlugPair = input.previousSlug !== undefined && input.currentSlug !== undefined;
    const slugChangedByTopLevel = hasSlugPair && input.previousSlug !== input.currentSlug;
    const baselineSlug = input.previousSlug
      ?? input.slug
      ?? (typeof resolvedLiveData?.slug === 'string' ? resolvedLiveData.slug : null);
    const slugChangedByData = resolvedCurrentData != null
      && Object.prototype.hasOwnProperty.call(resolvedCurrentData, 'slug')
      && !deepEqual(resolvedCurrentData.slug, baselineSlug);
    const slugChanged = slugChangedByTopLevel || slugChangedByData;

    let highestRequiredRole: RoleName | undefined;
    const trackRole = (role: RoleName) => {
      if (!highestRequiredRole || ROLE_LEVELS[role] > ROLE_LEVELS[highestRequiredRole]) {
        highestRequiredRole = role;
      }
    };

    for (const rule of rules) {
      if (rule.lockedFields) {
        for (const fieldRule of rule.lockedFields) {
          if (meetsRole(effective.role, fieldRule.minRole)) continue;
          const label = fieldRule.label || fieldRule.field;

          if (fieldRule.field === 'slug') {
            if (slugChanged) {
              trackRole(fieldRule.minRole);
              violations.push({
                kind: 'field-locked',
                field: 'slug',
                minRole: fieldRule.minRole,
                message: text.reasons.fieldLocked(label, roleDisplay(fieldRule.minRole, text)),
              });
            }
            continue;
          }

          if (resolvedLiveData != null && resolvedCurrentData != null) {
            if (!deepEqual(resolvedCurrentData[fieldRule.field], resolvedLiveData[fieldRule.field])) {
              trackRole(fieldRule.minRole);
              violations.push({
                kind: 'field-locked',
                field: fieldRule.field,
                minRole: fieldRule.minRole,
                message: text.reasons.fieldLocked(label, roleDisplay(fieldRule.minRole, text)),
              });
            }
          }
        }
      }

      if (rule.editableFields && !meetsRole(effective.role, rule.editableFields.minRole)) {
        const allowed = new Set(rule.editableFields.fields);
        if (!allowed.has('slug') && slugChanged) {
          trackRole(rule.editableFields.minRole);
          violations.push({
            kind: 'field-locked',
            field: 'slug',
            minRole: rule.editableFields.minRole,
            message: text.reasons.fieldLocked('slug', roleDisplay(rule.editableFields.minRole, text)),
          });
        }
        if (resolvedLiveData != null && resolvedCurrentData != null) {
          const allKeys = new Set([...Object.keys(resolvedLiveData), ...Object.keys(resolvedCurrentData)]);
          for (const key of allKeys) {
            if (key === 'slug' || allowed.has(key)) continue;
            if (!deepEqual(resolvedCurrentData[key], resolvedLiveData[key])) {
              trackRole(rule.editableFields.minRole);
              violations.push({
                kind: 'field-locked',
                field: key,
                minRole: rule.editableFields.minRole,
                message: text.reasons.fieldLocked(key, roleDisplay(rule.editableFields.minRole, text)),
              });
            }
          }
        }
      }

      if (rule.blocks && resolvedLiveData != null && resolvedCurrentData != null) {
        for (const blockPolicy of rule.blocks) {
          const hasLiveBlocks = Object.prototype.hasOwnProperty.call(resolvedLiveData, blockPolicy.field)
            && resolvedLiveData[blockPolicy.field] !== undefined;
          const hasCurrentBlocks = Object.prototype.hasOwnProperty.call(resolvedCurrentData, blockPolicy.field)
            && resolvedCurrentData[blockPolicy.field] !== undefined;
          if (!hasLiveBlocks && !hasCurrentBlocks) continue;
          const blockViolations = evaluateBlocksDiff(
            blockPolicy.field,
            resolvedLiveData[blockPolicy.field],
            resolvedCurrentData[blockPolicy.field],
            blockPolicy,
            effective.role,
            text,
          );
          for (const violation of blockViolations) {
            if (violation.minRole) trackRole(violation.minRole);
            violations.push(violation);
          }
        }
      }
    }

    if (violations.length > 0) {
      return {
        allowed: false,
        reason: formatReasons(violations, effective.unresolvedEditorIds.length > 0, highestRequiredRole, text),
        violations,
      };
    }
  }

  return { allowed: true, violations: [] };
}

export function evaluateDeletePolicy(
  policy: HandoverPolicyConfig,
  input: DeleteEvaluationInput,
  text: HandoverPolicyText = TEXT,
): PolicyDecision {
  const effective = effectiveRoleLevel(input.actor);
  if (!effective.hasAuthenticatedPrincipal && policy.allowInternalWrites === true) {
    return { allowed: true, violations: [] };
  }

  const rules = input.lookupFailed
    ? policy.entries.filter(rule => rule.collection === '*' || rule.collection === input.collection)
    : matchingEntryRules(policy, {
        collection: input.collection,
        slug: input.slug,
        id: input.id,
      });
  const violations: PolicyViolation[] = [];
  for (const rule of rules) {
    if (!rule.lockDelete) continue;
    if (!meetsRole(effective.role, rule.lockDelete.minRole)) {
      const targetName = rule.label || (input.slug ? `${input.collection}/${input.slug}` : `${input.collection}/${input.id}`);
      const message = rule.lockDelete.reason || text.reasons.deleteLocked(targetName, roleDisplay(rule.lockDelete.minRole, text));
      violations.push({ kind: 'delete-locked', minRole: rule.lockDelete.minRole, message });
    }
  }

  if (violations.length > 0) {
    return {
      allowed: false,
      reason: sanitizePolicyReason(violations.map(v => v.message).join(' ')),
      violations,
    };
  }
  return { allowed: true, violations: [] };
}

/**
 * Pure summary of all active locks for a specific entry, used by the admin editor sidebar panel
 * and unit tests.
 */
export function summarizeEntryLocks(
  policy: HandoverPolicyConfig,
  target: { collection: string; slug?: string | null; id?: string | null },
  data?: Record<string, unknown> | null,
): EntryLockSummary {
  const rules = matchingEntryRules(policy, target);
  const lockedFieldMap = new Map<string, { field: string; label: string; minRole: RoleName }>();
  let editableFieldsOnly: { fields: readonly string[]; minRole: RoleName } | null = null;
  let deleteLock: { minRole: RoleName; reason?: string } | null = null;
  const blockPolicyByField = new Map<string, {
    field: string;
    allowAddBlocks: boolean;
    allowReorderAll: boolean;
    minRole: RoleName;
    rules: BlockLockRule[];
  }>();

  for (const rule of rules) {
    for (const fieldLock of rule.lockedFields ?? []) {
      const existing = lockedFieldMap.get(fieldLock.field);
      if (!existing || ROLE_LEVELS[fieldLock.minRole] > ROLE_LEVELS[existing.minRole]) {
        lockedFieldMap.set(fieldLock.field, {
          field: fieldLock.field,
          label: fieldLock.label || fieldLock.field,
          minRole: fieldLock.minRole,
        });
      }
    }
    if (rule.editableFields) {
      if (!editableFieldsOnly || ROLE_LEVELS[rule.editableFields.minRole] > ROLE_LEVELS[editableFieldsOnly.minRole]) {
        editableFieldsOnly = { fields: [...rule.editableFields.fields], minRole: rule.editableFields.minRole };
      } else if (ROLE_LEVELS[rule.editableFields.minRole] === ROLE_LEVELS[editableFieldsOnly.minRole]) {
        const nextAllowed = new Set(rule.editableFields.fields);
        editableFieldsOnly = {
          fields: editableFieldsOnly.fields.filter(f => nextAllowed.has(f)),
          minRole: editableFieldsOnly.minRole,
        };
      }
    }
    if (rule.lockDelete) {
      if (!deleteLock || ROLE_LEVELS[rule.lockDelete.minRole] > ROLE_LEVELS[deleteLock.minRole]) {
        deleteLock = { minRole: rule.lockDelete.minRole, reason: rule.lockDelete.reason };
      }
    }
    for (const blockPolicy of rule.blocks ?? []) {
      const policyRole: RoleName = blockPolicy.minRole ?? 'ADMIN';
      const existing = blockPolicyByField.get(blockPolicy.field);
      if (!existing) {
        blockPolicyByField.set(blockPolicy.field, {
          field: blockPolicy.field,
          allowAddBlocks: blockPolicy.allowAddBlocks !== false,
          allowReorderAll: blockPolicy.allowReorderAll !== false,
          minRole: policyRole,
          rules: [...blockPolicy.rules],
        });
      } else {
        existing.allowAddBlocks = existing.allowAddBlocks && blockPolicy.allowAddBlocks !== false;
        existing.allowReorderAll = existing.allowReorderAll && blockPolicy.allowReorderAll !== false;
        if (ROLE_LEVELS[policyRole] > ROLE_LEVELS[existing.minRole]) existing.minRole = policyRole;
        existing.rules.push(...blockPolicy.rules);
      }
    }
  }

  const blockLocks: EntryLockSummary['blockLocks'][number][] = [];
  for (const mergedPolicy of blockPolicyByField.values()) {
    const rawBlocks = data?.[mergedPolicy.field];
    const blocks: BlockRecord[] = Array.isArray(rawBlocks) ? rawBlocks.filter(isRecord) : [];
    const activeBlocks: ActiveBlockLockSummary[] = [];

    blocks.forEach((block, index) => {
      const key = blockKeyOf(block, index);
      const type = blockTypeOf(block);
      const matched = mergedPolicy.rules.filter(blockRule => blockMatchesRule(block, key, blockRule));
      if (matched.length === 0) return;

      let minRole: RoleName = matched[0].minRole;
      let lockDelete = false;
      let lockReorder = false;
      const lockedFieldSet = new Set<string>();
      let editableFields: readonly string[] | undefined;
      let label = type || key;

      for (const m of matched) {
        if (ROLE_LEVELS[m.minRole] > ROLE_LEVELS[minRole]) minRole = m.minRole;
        if (m.lockDelete) lockDelete = true;
        if (m.lockReorder) lockReorder = true;
        if (m.label) label = m.label;
        for (const lf of m.lockedFields ?? []) lockedFieldSet.add(lf);
        if (m.editableFields) {
          editableFields = editableFields
            ? editableFields.filter(f => m.editableFields!.includes(f))
            : [...m.editableFields];
        }
      }

      activeBlocks.push({
        index: index + 1,
        key,
        type,
        label,
        minRole,
        lockDelete,
        lockReorder,
        lockedFields: [...lockedFieldSet],
        ...(editableFields ? { editableFields } : {}),
      });
    });

    blockLocks.push({
      field: mergedPolicy.field,
      allowAddBlocks: mergedPolicy.allowAddBlocks,
      allowReorderAll: mergedPolicy.allowReorderAll,
      minRole: mergedPolicy.minRole,
      rules: mergedPolicy.rules,
      activeBlocks,
    });
  }

  const lockedFields = [...lockedFieldMap.values()];
  const hasLocks = lockedFields.length > 0
    || editableFieldsOnly !== null
    || deleteLock !== null
    || blockLocks.some(b => !b.allowAddBlocks || !b.allowReorderAll || b.activeBlocks.length > 0);

  return {
    hasLocks,
    lockedFields,
    editableFieldsOnly,
    deleteLock,
    blockLocks,
    draftOnlySources: policy.publish.draftOnlySources,
    draftOnlyActors: configuredDraftOnlyActors(policy),
    minPublishRole: policy.publish.minPublishRole ?? null,
    minScheduleRole: policy.publish.minScheduleRole ?? policy.publish.minPublishRole ?? null,
  };
}
