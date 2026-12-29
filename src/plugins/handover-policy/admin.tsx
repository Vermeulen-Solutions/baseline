import React from 'react';
import { POLICY, ROLE_LEVELS, TEXT, type HandoverPolicyConfig, type HandoverPolicyText, type RoleName } from './config.ts';
import {
  configuredDraftOnlyActors,
  inspectDraftLocks,
  resolveFieldWidgetLock,
  roleLevel,
  summarizeEntryLocks,
  type DraftPatchOperation,
} from './policy.ts';
import './styles.css';

type DraftSnapshot = {
  revision?: string;
  readOnly?: boolean;
  fields: Record<string, unknown>;
};

type DraftPatchResult =
  | { ok: true }
  | { ok: false; code?: 'EDITOR_DRAFT_STALE' | 'EDITOR_DRAFT_READ_ONLY' | 'EDITOR_DRAFT_INVALID'; message?: string };

export type EditorDraftHandle = {
  get(): DraftSnapshot;
  patch?: (operations: readonly DraftPatchOperation[], options: { expectedRevision: string }) => DraftPatchResult;
};

export type EditorPanelProps = {
  collection: string;
  entry: { id?: string; slug?: string | null; data?: Record<string, unknown> };
  editorDraft?: EditorDraftHandle;
  userRole?: number | RoleName | null;
  policy?: HandoverPolicyConfig;
  text?: HandoverPolicyText;
};

export type LockFieldWidgetProps = {
  value: unknown;
  onChange: (value: unknown) => void;
  label: string;
  id: string;
  required?: boolean;
  options?: unknown;
  validation?: unknown;
  minimal?: boolean;
  fieldSlug?: string;
  collection?: string | null;
  entrySlug?: string | null;
  entryId?: string | null;
  minRole?: RoleName;
  userRole?: number | RoleName | null;
  policy?: HandoverPolicyConfig;
  text?: HandoverPolicyText;
};

const roleText = (role: RoleName, text: HandoverPolicyText = TEXT) => text.roleNames[role] ?? role;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

let cachedAuthRole: { role: number; expiresAt: number } | null = null;
let inflightAuthRole: Promise<number> | null = null;
const AUTH_ROLE_CACHE_TTL_MS = 1500;

function resolveAuthMeUrl(): string {
  if (typeof window === 'undefined') return '/_emdash/api/auth/me';
  const pathname = window.location?.pathname ?? '';
  const idx = pathname.indexOf('/_emdash/');
  const prefix = idx > 0 ? pathname.slice(0, idx) : '';
  return `${prefix}/_emdash/api/auth/me`;
}

function fetchCurrentAdminRole(): Promise<number> {
  const now = Date.now();
  if (cachedAuthRole && now < cachedAuthRole.expiresAt) {
    return Promise.resolve(cachedAuthRole.role);
  }
  if (inflightAuthRole) return inflightAuthRole;
  inflightAuthRole = fetch(resolveAuthMeUrl(), { credentials: 'same-origin' })
    .then(async res => {
      if (!res.ok) return ROLE_LEVELS.CONTRIBUTOR;
      const body = await res.json().catch(() => null);
      const rawRole = body?.data?.role ?? body?.data?.user?.role ?? body?.role;
      const resolved = typeof rawRole === 'number' && Number.isFinite(rawRole)
        ? rawRole
        : ROLE_LEVELS.CONTRIBUTOR;
      cachedAuthRole = { role: resolved, expiresAt: Date.now() + AUTH_ROLE_CACHE_TTL_MS };
      return resolved;
    })
    .catch(() => ROLE_LEVELS.CONTRIBUTOR)
    .finally(() => {
      inflightAuthRole = null;
    });
  return inflightAuthRole;
}

function useCurrentAdminRole(explicitRole: number | RoleName | null | undefined): number | null {
  const explicitLevel = explicitRole !== undefined && explicitRole !== null ? roleLevel(explicitRole) : null;
  const [fetchedRole, setFetchedRole] = React.useState<number | null>(() => {
    if (explicitLevel !== null) return explicitLevel;
    if (typeof window !== 'undefined' && cachedAuthRole && Date.now() < cachedAuthRole.expiresAt) {
      return cachedAuthRole.role;
    }
    return null;
  });

  React.useEffect(() => {
    if (explicitLevel !== null || typeof window === 'undefined') return;
    let active = true;
    void fetchCurrentAdminRole().then(role => {
      if (active) setFetchedRole(role);
    });
    return () => {
      active = false;
    };
  }, [explicitLevel]);

  return explicitLevel !== null ? explicitLevel : fetchedRole;
}

function detectCollectionFromLocation(explicitCollection?: string | null): string | null {
  if (explicitCollection) return explicitCollection;
  if (typeof window === 'undefined') return null;
  const match = /\/_emdash\/admin\/content\/([^/?#]+)/.exec(window.location?.pathname ?? '');
  return match ? decodeURIComponent(match[1]) : null;
}

function normalizeChoiceOptions(
  options: unknown,
  validation: unknown,
): Array<{ value: string; label: string }> {
  const labelOverrides: Record<string, string> = isRecord(options) && isRecord(options.labels)
    ? Object.fromEntries(Object.entries(options.labels).map(([k, v]) => [k, String(v)]))
    : {};

  const rawList: unknown[] = Array.isArray(options)
    ? options
    : isRecord(options) && Array.isArray(options.choices)
      ? options.choices
      : isRecord(validation) && Array.isArray(validation.options)
        ? validation.options
        : [];

  const seen = new Set<string>();
  const normalized: Array<{ value: string; label: string }> = [];
  for (const item of rawList) {
    if (typeof item === 'string') {
      if (seen.has(item)) continue;
      seen.add(item);
      normalized.push({ value: item, label: labelOverrides[item] ?? item });
    } else if (isRecord(item) && item.value !== undefined && item.value !== null) {
      const val = String(item.value);
      if (seen.has(val)) continue;
      seen.add(val);
      const lbl = labelOverrides[val] ?? (item.label !== undefined && item.label !== null ? String(item.label) : val);
      normalized.push({ value: val, label: lbl });
    }
  }
  return normalized;
}

function formatDisplayValue(value: unknown, emptyText: string): string {
  if (value === null || value === undefined || value === '') return emptyText;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Role-gated text field widget (`widget: "site-handover-policy:locked-text"`).
 * Renders a locked read-only control with an inline lock badge and explanation below `minRole`,
 * and remains a standard editable text input for `ADMIN` (or roles meeting `minRole`).
 */
export function LockedTextField({
  value,
  onChange,
  label,
  id,
  required,
  options,
  fieldSlug,
  collection,
  entrySlug,
  entryId,
  minRole,
  userRole,
  policy = POLICY,
  text = TEXT,
}: LockFieldWidgetProps) {
  const resolvedRole = useCurrentAdminRole(userRole);
  const resolvedCollection = detectCollectionFromLocation(collection);
  const lock = resolveFieldWidgetLock(policy, {
    fieldSlug,
    id,
    label,
    collection: resolvedCollection,
    entrySlug,
    entryId,
    minRole,
    options,
    actorRole: resolvedRole,
  });
  const minRoleDisplay = roleText(lock.minRole, text);
  const strValue = value === null || value === undefined ? '' : String(value);
  const noteId = `${id}-lock-note`;
  const multiline = isRecord(options) && typeof options.rows === 'number' && options.rows > 1;

  return <div className={`site-handover-field${lock.locked ? ' is-locked' : ''}`} data-locked={lock.locked ? 'true' : 'false'}>
    <div className="site-handover-field-head">
      <label htmlFor={id}>{label}{required ? ' *' : ''}</label>
      <span className={`site-handover-badge${lock.locked ? ' is-locked' : ''}`}>
        {lock.locked ? text.lockedFieldBadge(minRoleDisplay) : text.adminEditableBadge(minRoleDisplay)}
      </span>
    </div>
    {multiline ? (
      <textarea
        id={id}
        rows={Number((options as Record<string, unknown>).rows)}
        value={strValue}
        readOnly={lock.locked}
        aria-readonly={lock.locked || undefined}
        aria-describedby={lock.locked ? noteId : undefined}
        onChange={event => {
          if (!lock.locked) onChange(event.target.value);
        }}
      />
    ) : (
      <input
        id={id}
        type="text"
        value={strValue}
        readOnly={lock.locked}
        aria-readonly={lock.locked || undefined}
        aria-describedby={lock.locked ? noteId : undefined}
        onChange={event => {
          if (!lock.locked) onChange(event.target.value);
        }}
      />
    )}
    {lock.locked && (
      <p id={noteId} className="site-handover-field-note">{text.lockedFieldNote(minRoleDisplay)}</p>
    )}
  </div>;
}

/**
 * Role-gated select field widget (`widget: "site-handover-policy:locked-choice"`).
 * Renders a disabled select with an inline lock badge and explanation below `minRole`,
 * and remains an interactive select for `ADMIN` (or roles meeting `minRole`).
 */
export function LockedChoiceField({
  value,
  onChange,
  label,
  id,
  required,
  options,
  validation,
  fieldSlug,
  collection,
  entrySlug,
  entryId,
  minRole,
  userRole,
  policy = POLICY,
  text = TEXT,
}: LockFieldWidgetProps) {
  const resolvedRole = useCurrentAdminRole(userRole);
  const resolvedCollection = detectCollectionFromLocation(collection);
  const lock = resolveFieldWidgetLock(policy, {
    fieldSlug,
    id,
    label,
    collection: resolvedCollection,
    entrySlug,
    entryId,
    minRole,
    options,
    actorRole: resolvedRole,
  });
  const minRoleDisplay = roleText(lock.minRole, text);
  const current = value === null || value === undefined ? '' : String(value);
  const choices = normalizeChoiceOptions(options, validation);
  if (current && !choices.some(choice => choice.value === current)) {
    choices.unshift({ value: current, label: current });
  }
  const noteId = `${id}-lock-note`;

  return <div className={`site-handover-field${lock.locked ? ' is-locked' : ''}`} data-locked={lock.locked ? 'true' : 'false'}>
    <div className="site-handover-field-head">
      <label htmlFor={id}>{label}{required ? ' *' : ''}</label>
      <span className={`site-handover-badge${lock.locked ? ' is-locked' : ''}`}>
        {lock.locked ? text.lockedFieldBadge(minRoleDisplay) : text.adminEditableBadge(minRoleDisplay)}
      </span>
    </div>
    <select
      id={id}
      value={current}
      disabled={lock.locked}
      aria-disabled={lock.locked || undefined}
      aria-describedby={lock.locked ? noteId : undefined}
      onChange={event => {
        if (!lock.locked) onChange(event.target.value || null);
      }}
    >
      {(!required || !current) && <option value="">{text.chooseOption}</option>}
      {choices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
    </select>
    {lock.locked && (
      <p id={noteId} className="site-handover-field-note">{text.lockedFieldNote(minRoleDisplay)}</p>
    )}
  </div>;
}

/**
 * Role-gated read-only display widget (`widget: "site-handover-policy:read-only"`).
 * Renders a static non-editable value display below `minRole` (or for all roles when
 * `options.alwaysReadOnly` is true), and an editable text input for `minRole`+ when string-like.
 */
export function ReadOnlyField({
  value,
  onChange,
  label,
  id,
  required,
  options,
  fieldSlug,
  collection,
  entrySlug,
  entryId,
  minRole,
  userRole,
  policy = POLICY,
  text = TEXT,
}: LockFieldWidgetProps) {
  const resolvedRole = useCurrentAdminRole(userRole);
  const resolvedCollection = detectCollectionFromLocation(collection);
  const lock = resolveFieldWidgetLock(policy, {
    fieldSlug,
    id,
    label,
    collection: resolvedCollection,
    entrySlug,
    entryId,
    minRole,
    options,
    actorRole: resolvedRole,
  });
  const minRoleDisplay = roleText(lock.minRole, text);
  const canEditAsString = !lock.locked && (value === null || value === undefined || typeof value === 'string');
  const noteId = `${id}-lock-note`;

  if (canEditAsString) {
    return <div className="site-handover-field" data-locked="false">
      <div className="site-handover-field-head">
        <label htmlFor={id}>{label}{required ? ' *' : ''}</label>
        <span className="site-handover-badge">{text.adminEditableBadge(minRoleDisplay)}</span>
      </div>
      <input
        id={id}
        type="text"
        value={value === null || value === undefined ? '' : String(value)}
        onChange={event => onChange(event.target.value)}
      />
    </div>;
  }

  return <div className="site-handover-field is-locked" data-locked="true">
    <div className="site-handover-field-head">
      <span className="site-handover-field-label">{label}{required ? ' *' : ''}</span>
      <span className="site-handover-badge is-locked">{text.lockedFieldBadge(minRoleDisplay)}</span>
    </div>
    <output id={id} className="site-handover-readonly-box" aria-describedby={noteId}>
      {formatDisplayValue(value, text.emptyFieldValue)}
    </output>
    <p id={noteId} className="site-handover-field-note">{text.lockedFieldNote(minRoleDisplay)}</p>
  </div>;
}

export type RevertLockedOutcome =
  | { ok: true; revertedCount: number }
  | { ok: false; code: string; message: string };

/**
 * Compute and apply selective `editorDraft.patch()` operations that revert every locked field,
 * locked block edit, and locked `slug` edit back to the saved entry baseline while keeping
 * unlocked copy and media edits intact.
 */
export function revertLockedDraftChanges({
  collection,
  entry,
  editorDraft,
  userRole,
  policy = POLICY,
  text = TEXT,
}: {
  collection: string;
  entry: { id?: string; slug?: string | null; data?: Record<string, unknown> };
  editorDraft?: EditorDraftHandle;
  userRole?: number | RoleName | null;
  policy?: HandoverPolicyConfig;
  text?: HandoverPolicyText;
}): RevertLockedOutcome {
  if (!editorDraft || typeof editorDraft.patch !== 'function') {
    return { ok: false, code: 'UNAVAILABLE', message: text.revertFailedError };
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    let snapshot: DraftSnapshot;
    try {
      snapshot = editorDraft.get();
    } catch {
      return { ok: false, code: 'UNAVAILABLE', message: text.revertFailedError };
    }
    if (snapshot.readOnly) {
      return { ok: false, code: 'EDITOR_DRAFT_READ_ONLY', message: text.revertReadOnlyError };
    }

    const inspection = inspectDraftLocks(
      policy,
      {
        collection,
        id: entry.id,
        savedSlug: entry.slug,
        savedData: entry.data,
        draftFields: snapshot.fields,
        actorRole: userRole,
      },
      text,
    );
    if (!inspection.hasViolations || inspection.revertOperations.length === 0) {
      return { ok: true, revertedCount: 0 };
    }

    const patchResult = editorDraft.patch(inspection.revertOperations, {
      expectedRevision: snapshot.revision ?? '',
    });
    if (patchResult.ok) {
      return { ok: true, revertedCount: inspection.revertOperations.length };
    }
    if (patchResult.code === 'EDITOR_DRAFT_STALE' && attempt === 0) {
      continue;
    }
    if (patchResult.code === 'EDITOR_DRAFT_STALE') {
      return { ok: false, code: 'EDITOR_DRAFT_STALE', message: text.revertStaleError };
    }
    if (patchResult.code === 'EDITOR_DRAFT_READ_ONLY') {
      return { ok: false, code: 'EDITOR_DRAFT_READ_ONLY', message: text.revertReadOnlyError };
    }
    return { ok: false, code: patchResult.code ?? 'EDITOR_DRAFT_INVALID', message: text.revertFailedError };
  }

  return { ok: false, code: 'EDITOR_DRAFT_STALE', message: text.revertStaleError };
}

export function HandoverPolicyPage({ policy = POLICY }: { policy?: HandoverPolicyConfig }) {
  const publish = policy.publish;
  const draftOnlyText = publish.draftOnlySources.length
    ? publish.draftOnlySources.join(', ')
    : TEXT.noneConfigured;
  const draftOnlyActors = configuredDraftOnlyActors(policy);
  const draftOnlyActorsText = draftOnlyActors.length
    ? draftOnlyActors.join(', ')
    : TEXT.noneConfigured;
  const minPublish = publish.minPublishRole ? roleText(publish.minPublishRole) : TEXT.noneConfigured;
  const minSchedule = (publish.minScheduleRole ?? publish.minPublishRole)
    ? roleText((publish.minScheduleRole ?? publish.minPublishRole)!)
    : TEXT.noneConfigured;

  return <article className="site-handover">
    <header>
      <h1>{TEXT.pageHeading}</h1>
      <p className="site-handover-lead">{TEXT.pageIntro}</p>
    </header>

    <section className="site-handover-card">
      <h2>{TEXT.publishSectionHeading}</h2>
      <dl className="site-handover-dl">
        <dt>{TEXT.draftOnlyLabel}</dt>
        <dd>{draftOnlyText}</dd>
        <dt>{TEXT.draftOnlyActorsLabel}</dt>
        <dd>{draftOnlyActorsText}</dd>
        <dt>{TEXT.publishRoleLabel}</dt>
        <dd>{minPublish}</dd>
        <dt>{TEXT.scheduleRoleLabel}</dt>
        <dd>{minSchedule}</dd>
        <dt>{TEXT.editedByLabel}</dt>
        <dd>{publish.checkEditedBy === false ? TEXT.disabled : TEXT.enabled}</dd>
      </dl>
    </section>

    <section className="site-handover-card">
      <h2>{TEXT.entriesSectionHeading}</h2>
      {policy.entries.length === 0 ? (
        <p className="site-handover-muted">{TEXT.noEntryRules}</p>
      ) : (
        <ul className="site-handover-rules">
          {policy.entries.map((rule, index) => {
            const scope = rule.slugs?.length
              ? `${rule.collection}: ${rule.slugs.join(', ')}`
              : rule.ids?.length
                ? `${rule.collection} (${rule.ids.length} IDs)`
                : rule.collection;
            return <li key={`${rule.collection}-${index}`} className="site-handover-rule">
              <div className="site-handover-rule-head">
                <strong>{rule.label || scope}</strong>
                <span className="site-handover-badge">{scope}</span>
              </div>
              {rule.lockedFields && rule.lockedFields.length > 0 && (
                <ul className="site-handover-list">
                  {rule.lockedFields.map(item => (
                    <li key={item.field}>
                      <span>{item.label || item.field}</span>
                      <span className="site-handover-badge">{roleText(item.minRole)}+</span>
                    </li>
                  ))}
                </ul>
              )}
              {rule.editableFields && (
                <p className="site-handover-muted">
                  {TEXT.editableFieldsOnlyNote(rule.editableFields.fields.join(', '), roleText(rule.editableFields.minRole))}
                </p>
              )}
              {rule.lockDelete && (
                <p className="site-handover-muted">{TEXT.deleteProtectedNote(roleText(rule.lockDelete.minRole))}</p>
              )}
              {rule.blocks && rule.blocks.map((blockPolicy, blockIndex) => (
                <div key={`${blockPolicy.field}-${blockIndex}`} className="site-handover-panel-section">
                  <h3>{blockPolicy.field}</h3>
                  {blockPolicy.allowAddBlocks === false && (
                    <p className="site-handover-muted">{TEXT.blockCannotAdd(roleText(blockPolicy.minRole ?? 'ADMIN'))}</p>
                  )}
                  {blockPolicy.allowReorderAll === false && (
                    <p className="site-handover-muted">{TEXT.blockOrderLocked(roleText(blockPolicy.minRole ?? 'ADMIN'))}</p>
                  )}
                  {blockPolicy.rules.length > 0 && (
                    <ul className="site-handover-list">
                      {blockPolicy.rules.map((blockRule, ruleIndex) => (
                        <li key={`${blockRule.type ?? '*'}-${blockRule.key ?? ruleIndex}`}>
                          <span>{blockRule.label || blockRule.type || blockRule.key || '*'}</span>
                          <span className="site-handover-badges">
                            <span className="site-handover-badge">{roleText(blockRule.minRole)}+</span>
                            {blockRule.lockDelete && <span className="site-handover-badge">{TEXT.blockCannotDelete}</span>}
                            {blockRule.lockReorder && <span className="site-handover-badge">{TEXT.blockCannotReorder}</span>}
                            {blockRule.lockedFields?.length ? <span className="site-handover-badge">{TEXT.blockLockedFields(blockRule.lockedFields.join(', '))}</span> : null}
                            {blockRule.editableFields?.length ? <span className="site-handover-badge">{TEXT.blockEditableFields(blockRule.editableFields.join(', '))}</span> : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </li>;
          })}
        </ul>
      )}
    </section>
  </article>;
}

export function HandoverLockPanel({
  collection,
  entry,
  editorDraft,
  userRole,
  policy = POLICY,
  text = TEXT,
}: EditorPanelProps) {
  const resolvedRole = useCurrentAdminRole(userRole);
  const [, setDraftTick] = React.useState(0);
  const lastRevisionRef = React.useRef<string | undefined>(undefined);
  const [feedback, setFeedback] = React.useState<{ kind: 'ok' | 'error'; message: string } | null>(null);

  React.useEffect(() => {
    if (!editorDraft || typeof window === 'undefined') return;
    const checkRevision = () => {
      try {
        const rev = editorDraft.get()?.revision;
        if (rev !== lastRevisionRef.current) {
          lastRevisionRef.current = rev;
          setDraftTick(tick => tick + 1);
        }
      } catch {
        // Ignore transient snapshot read errors while the editor switches entries.
      }
    };
    checkRevision();
    const events = ['input', 'change', 'keyup', 'click', 'pointerup'] as const;
    for (const evt of events) document.addEventListener(evt, checkRevision, true);
    const timer = window.setInterval(checkRevision, 350);
    return () => {
      for (const evt of events) document.removeEventListener(evt, checkRevision, true);
      window.clearInterval(timer);
    };
  }, [editorDraft, entry.id, collection]);

  let draftFields: Record<string, unknown> | undefined;
  let draftReadOnly = false;
  let liveData: Record<string, unknown> | undefined = entry.data;
  try {
    const snap = editorDraft?.get();
    lastRevisionRef.current = snap?.revision;
    draftReadOnly = Boolean(snap?.readOnly);
    if (snap?.fields) {
      draftFields = snap.fields;
      liveData = { ...entry.data, ...snap.fields };
    }
  } catch {
    // Fall back to saved entry data if draft snapshot is unavailable.
  }

  const inspection = inspectDraftLocks(
    policy,
    {
      collection,
      id: entry.id,
      savedSlug: entry.slug,
      savedData: entry.data,
      draftFields,
      actorRole: resolvedRole,
    },
    text,
  );

  const summary = summarizeEntryLocks(policy, { collection, slug: entry.slug, id: entry.id }, liveData);
  const visibleBlockLocks = summary.blockLocks.filter(
    blockPolicy => !blockPolicy.allowAddBlocks || !blockPolicy.allowReorderAll || blockPolicy.activeBlocks.length > 0,
  );

  const violationMessages = [...new Set(inspection.violations.map(v => v.message))];
  const canRevert = typeof editorDraft?.patch === 'function'
    && !draftReadOnly
    && inspection.revertOperations.length > 0;

  const handleRevert = () => {
    const outcome = revertLockedDraftChanges({
      collection,
      entry,
      editorDraft,
      userRole: resolvedRole,
      policy,
      text,
    });
    if (outcome.ok) {
      setFeedback({ kind: 'ok', message: text.revertSuccessNote });
      setDraftTick(tick => tick + 1);
    } else {
      setFeedback({ kind: 'error', message: outcome.message });
    }
  };

  return <div className="site-handover-panel">
    {inspection.hasViolations && (
      <div className="site-handover-alert" role="alert">
        <strong className="site-handover-alert-title">{text.draftWarningHeading}</strong>
        <p className="site-handover-alert-text">{text.draftWarningLead}</p>
        {inspection.slugModified && inspection.savedSlug && (
          <p className="site-handover-alert-slug">
            {text.draftSlugPinnedWarning(
              inspection.savedSlug,
              inspection.draftSlug ?? '',
              roleText(inspection.slugMinRole ?? 'ADMIN', text),
            )}
          </p>
        )}
        <ul className="site-handover-alert-list">
          {violationMessages.map(msg => <li key={msg}>{msg}</li>)}
        </ul>
        {canRevert && (
          <button
            type="button"
            className="site-handover-revert-btn"
            onClick={handleRevert}
          >
            {text.revertLockedButton}
          </button>
        )}
      </div>
    )}

    {!inspection.hasViolations && feedback && (
      <p
        className={`site-handover-feedback${feedback.kind === 'error' ? ' is-error' : ''}`}
        role="status"
        aria-live="polite"
      >
        {feedback.message}
      </p>
    )}

    {inspection.hasViolations && feedback?.kind === 'error' && (
      <p className="site-handover-feedback is-error" role="alert">{feedback.message}</p>
    )}

    {!summary.hasLocks ? (
      <p className="site-handover-muted">{text.noEntryLocks}</p>
    ) : (
      <>
        {summary.lockedFields.length > 0 && (
          <div className="site-handover-panel-section">
            <h3>{text.lockedFieldsHeading}</h3>
            <ul className="site-handover-list">
              {summary.lockedFields.map(item => (
                <li key={item.field}>
                  <span>{item.label}</span>
                  <span className="site-handover-badge">{roleText(item.minRole, text)}+</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {summary.editableFieldsOnly && (
          <div className="site-handover-panel-section">
            <p className="site-handover-muted">
              {text.editableFieldsOnlyNote(summary.editableFieldsOnly.fields.join(', '), roleText(summary.editableFieldsOnly.minRole, text))}
            </p>
          </div>
        )}

        {summary.deleteLock && (
          <div className="site-handover-panel-section">
            <p className="site-handover-muted">{text.deleteProtectedNote(roleText(summary.deleteLock.minRole, text))}</p>
          </div>
        )}

        {visibleBlockLocks.map(blockPolicy => (
          <div key={blockPolicy.field} className="site-handover-panel-section">
            <h3>{text.blocksHeading} ({blockPolicy.field})</h3>
            {!blockPolicy.allowAddBlocks && (
              <p className="site-handover-muted">{text.blockCannotAdd(roleText(blockPolicy.minRole, text))}</p>
            )}
            {!blockPolicy.allowReorderAll && (
              <p className="site-handover-muted">{text.blockOrderLocked(roleText(blockPolicy.minRole, text))}</p>
            )}
            {blockPolicy.activeBlocks.length > 0 && (
              <ul className="site-handover-list">
                {blockPolicy.activeBlocks.map(block => (
                  <li key={`${block.key}-${block.index}`}>
                    <span>{block.index}. {block.label}</span>
                    <span className="site-handover-badges">
                      <span className="site-handover-badge">{roleText(block.minRole, text)}+</span>
                      {block.lockDelete && <span className="site-handover-badge">{text.blockCannotDelete}</span>}
                      {block.lockReorder && <span className="site-handover-badge">{text.blockCannotReorder}</span>}
                      {block.lockedFields.length > 0 && <span className="site-handover-badge">{text.blockLockedFields(block.lockedFields.join(', '))}</span>}
                      {block.editableFields && <span className="site-handover-badge">{text.blockEditableFields(block.editableFields.join(', '))}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </>
    )}

    {(summary.draftOnlySources.length > 0 || summary.draftOnlyActors.length > 0) && (
      <div className="site-handover-panel-section">
        {summary.draftOnlySources.length > 0 && (
          <p className="site-handover-muted">{text.draftOnlyHint(summary.draftOnlySources.join(', '))}</p>
        )}
        {summary.draftOnlyActors.length > 0 && (
          <p className="site-handover-muted">{text.draftOnlyActorsHint(summary.draftOnlyActors.join(', '))}</p>
        )}
      </div>
    )}
  </div>;
}

export const fields = {
  'locked-text': LockedTextField,
  'locked-choice': LockedChoiceField,
  'read-only': ReadOnlyField,
};
export const pages = { '/': HandoverPolicyPage };
export const contentEditorPanels = [
  { id: 'handover-locks', title: TEXT.panelTitle, component: HandoverLockPanel, order: 4 },
];
