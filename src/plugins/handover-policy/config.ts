// Site policy for the handover-policy template. Replace or extend these rules per site and translate
// TEXT into the editors' language. See docs/editor-experience.md and src/plugins/README.md.

export const PLUGIN_ID = 'site-handover-policy';
/** Optional admin sidebar group name; null places the overview page under Plugins. */
export const NAV_GROUP: string | null = null;

/** Role names matching @emdash-cms/auth numeric role levels. */
export const ROLE_LEVELS = {
  SUBSCRIBER: 10,
  CONTRIBUTOR: 20,
  AUTHOR: 30,
  EDITOR: 40,
  ADMIN: 50,
} as const;

export type RoleName = keyof typeof ROLE_LEVELS;
export type ActionSource = 'api' | 'mcp' | 'visual-editor' | 'plugin' | 'scheduler' | 'system';

export interface FieldLockRule {
  /** Field slug to lock, or 'slug' to lock the entry's URL slug. */
  field: string;
  /** Minimum EmDash role required to modify this field. */
  minRole: RoleName;
  /** Optional human-readable label for refusal messages and the editor sidebar. */
  label?: string;
}

export interface BlockLockRule {
  /** Match blocks with this `_type`. Omit to match any block type (or match by `key` alone). */
  type?: string;
  /** Match a specific block instance by its `_key`. */
  key?: string;
  /** Optional human-readable label shown in refusal messages and the sidebar. */
  label?: string;
  /** Minimum EmDash role required to bypass this block rule. */
  minRole: RoleName;
  /** Prevent deleting matching blocks below `minRole`. */
  lockDelete?: boolean;
  /** Prevent moving matching blocks out of their current slot below `minRole`. */
  lockReorder?: boolean;
  /** Block fields that cannot be changed below `minRole` (for example `['ground', 'spacing']`). */
  lockedFields?: readonly string[];
  /**
   * Allowlist mode: only these block fields may change below `minRole`. Every other non-reserved
   * field on the block is treated as locked.
   */
  editableFields?: readonly string[];
}

export interface BlocksFieldLockPolicy {
  /** Name of the EmDash `blocks` field on the entry (for example `'sections'` or `'blocks'`). */
  field: string;
  /** Minimum role required to bypass container-level block rules (`allowAddBlocks`, `allowReorderAll`). */
  minRole?: RoleName;
  /** When false, adding new blocks to this field requires `minRole` (defaults to ADMIN). */
  allowAddBlocks?: boolean;
  /** When false, reordering any existing blocks in this field requires `minRole` (defaults to ADMIN). */
  allowReorderAll?: boolean;
  /** Per-block-type or per-block-key lock rules inside this blocks array. */
  rules: readonly BlockLockRule[];
}

export interface EntryLockRule {
  /** Target collection slug, or '*' to apply to every collection. */
  collection: string;
  /** Optional entry slug allowlist (for example `['home']`). Omit to match every entry in the collection. */
  slugs?: readonly string[];
  /** Optional entry ID allowlist. */
  ids?: readonly string[];
  /** Optional human-readable scope name shown in the admin overview page. */
  label?: string;
  /** When true, also enforce `lockedFields` on initial entry creation (`isNew: true`). Default: false. */
  lockOnCreate?: boolean;
  /** Top-level fields (including `'slug'`) locked below their configured `minRole`. */
  lockedFields?: readonly FieldLockRule[];
  /** Allowlist mode: only these top-level fields may change on updates below `minRole`. */
  editableFields?: {
    fields: readonly string[];
    minRole: RoleName;
  };
  /** Lock policies for one or more EmDash `blocks` fields on matching entries. */
  blocks?: readonly BlocksFieldLockPolicy[];
  /** Prevent trashing/deleting matching entries below `minRole`. */
  lockDelete?: {
    minRole: RoleName;
    reason?: string;
  };
}

export interface PublishPolicyConfig {
  /**
   * Action origins limited to drafts: both `content:beforePublish` and `content:beforeSchedule`
   * are cancelled when `origin.source` or `actor.source` appears here. Default `['mcp']` keeps
   * MCP edits in draft. Because EmDash labels CLI and REST API requests as `'api'` (the same
   * origin as the admin UI), use `CONTRIBUTOR` accounts as the primary defense-in-depth contract
   * for draft-only agents across MCP, CLI, and REST API, and list elevated `EDITOR`/`ADMIN`
   * automation accounts in `draftOnlyActors` or `draftOnlyUserIds`.
   */
  draftOnlySources: readonly ActionSource[];
  /**
   * User IDs or email addresses (case-insensitive) of automation or agent accounts restricted
   * to drafts across every origin (`api`, `mcp`, `visual-editor`, `plugin`, `system`), blocking
   * publish and schedule via MCP, EmDash CLI, REST API, and admin UI even when the account holds
   * `EDITOR` or `ADMIN` role to update existing entries.
   */
  draftOnlyActors?: readonly string[];
  /**
   * Explicit user IDs restricted to drafts across every origin. Merged with `draftOnlyActors`.
   */
  draftOnlyUserIds?: readonly string[];
  /** Optional minimum role required for user-initiated publishing. */
  minPublishRole?: RoleName;
  /**
   * Optional minimum role required for user-initiated scheduling. Defaults to `minPublishRole`
   * when omitted so scheduling cannot bypass publish role limits.
   */
  minScheduleRole?: RoleName;
  /** When true, reject non-scheduler publish/schedule requests that carry no authenticated actor. */
  requireAuthenticatedPublish?: boolean;
  /**
   * Check every user ID listed in `event.editedBy` on saves, not only `event.actor`, matching the
   * EmDash hook contract. Default: true.
   */
  checkEditedBy?: boolean;
}

export interface HandoverPolicyConfig {
  /**
   * When false (default), saves and deletes without an authenticated actor fail closed against
   * matching lock rules. Set true only when server-side plugin jobs must update locked fields.
   */
  allowInternalWrites?: boolean;
  entries: readonly EntryLockRule[];
  publish: PublishPolicyConfig;
}

/**
 * Active handover policy for this site.
 *
 * Out of the box, MCP origins are restricted to drafts (publish and schedule are both refused).
 * For agent tokens used via CLI or REST API (`origin.source === 'api'`), issue `CONTRIBUTOR`
 * accounts as primary defense in depth (they cannot publish or schedule), or add elevated
 * automation user IDs / emails to `publish.draftOnlyActors` / `publish.draftOnlyUserIds`.
 * Add entry/collection rules under `entries` to lock layout fields, URL slugs, delete actions,
 * or specific blocks while leaving copy and media editable for lower roles.
 *
 * Example entry rule:
 * ```ts
 * {
 *   collection: 'pages',
 *   slugs: ['home'],
 *   label: 'Homepage',
 *   lockedFields: [
 *     { field: 'slug', minRole: 'ADMIN', label: 'URL slug' },
 *     { field: 'layout', minRole: 'ADMIN', label: 'Page layout' },
 *   ],
 *   blocks: [
 *     {
 *       field: 'sections',
 *       allowAddBlocks: false,
 *       minRole: 'ADMIN',
 *       rules: [
 *         { type: 'hero', minRole: 'ADMIN', lockDelete: true, lockReorder: true, lockedFields: ['ground', 'spacing'] },
 *       ],
 *     },
 *   ],
 *   lockDelete: { minRole: 'ADMIN', reason: 'The homepage cannot be deleted.' },
 * }
 * ```
 */
export const POLICY: HandoverPolicyConfig = {
  allowInternalWrites: false,
  publish: {
    draftOnlySources: ['mcp'],
    draftOnlyActors: [],
    checkEditedBy: true,
  },
  entries: [],
};

export interface HandoverPolicyText {
  navLabel: string;
  pageHeading: string;
  pageIntro: string;
  panelTitle: string;
  publishSectionHeading: string;
  entriesSectionHeading: string;
  draftOnlyLabel: string;
  draftOnlyActorsLabel: string;
  publishRoleLabel: string;
  scheduleRoleLabel: string;
  editedByLabel: string;
  enabled: string;
  disabled: string;
  noneConfigured: string;
  noEntryRules: string;
  noEntryLocks: string;
  lockedFieldsHeading: string;
  editableFieldsOnlyNote: (fields: string, minRole: string) => string;
  deleteProtectedNote: (minRole: string) => string;
  blocksHeading: string;
  blockCannotDelete: string;
  blockCannotReorder: string;
  blockCannotAdd: (minRole: string) => string;
  blockOrderLocked: (minRole: string) => string;
  blockLockedFields: (fields: string) => string;
  blockEditableFields: (fields: string) => string;
  draftOnlyHint: (sources: string) => string;
  draftOnlyActorsHint: (actors: string) => string;
  chooseOption: string;
  emptyFieldValue: string;
  lockedFieldBadge: (minRole: string) => string;
  lockedFieldNote: (minRole: string) => string;
  adminEditableBadge: (minRole: string) => string;
  draftWarningHeading: string;
  draftWarningLead: string;
  draftSlugPinnedWarning: (savedSlug: string, draftSlug: string, minRole: string) => string;
  revertLockedButton: string;
  revertSuccessNote: string;
  revertStaleError: string;
  revertReadOnlyError: string;
  revertFailedError: string;
  widgets: {
    lockedTextLabel: string;
    lockedChoiceLabel: string;
    readOnlyLabel: string;
  };
  roleNames: Readonly<Record<RoleName, string>>;
  reasons: {
    fieldLocked: (field: string, minRole: string) => string;
    blockDeleted: (block: string, minRole: string) => string;
    blockReordered: (block: string, minRole: string) => string;
    blockAdded: (field: string, minRole: string) => string;
    blockTypeChanged: (block: string, minRole: string) => string;
    blockFieldLocked: (block: string, field: string, minRole: string) => string;
    unresolvedEditors: (minRole: string) => string;
    baselineUnavailable: (collection: string, minRole: string) => string;
    draftOnlyPublish: (source: string) => string;
    draftOnlySchedule: (source: string) => string;
    draftOnlyActorPublish: (actor: string) => string;
    draftOnlyActorSchedule: (actor: string) => string;
    actorLookupFailed: string;
    minPublishRole: (minRole: string) => string;
    minScheduleRole: (minRole: string) => string;
    authRequiredPublish: string;
    deleteLocked: (target: string, minRole: string) => string;
  };
}

export const TEXT: HandoverPolicyText = {
  navLabel: 'Handover policy',
  pageHeading: 'Handover policy',
  pageIntro: 'Locks and publishing safeguards active on this site. Lower-role editors keep editing copy and media while protected structure stays locked.',
  panelTitle: 'Handover locks',
  publishSectionHeading: 'Publishing and automation guard',
  entriesSectionHeading: 'Collection and block locks',
  draftOnlyLabel: 'Draft-only sources (publish and schedule blocked)',
  draftOnlyActorsLabel: 'Draft-only accounts (blocked across MCP, CLI, REST, and admin)',
  publishRoleLabel: 'Minimum publish role',
  scheduleRoleLabel: 'Minimum schedule role',
  editedByLabel: 'Check all collaborative editors (editedBy)',
  enabled: 'Enabled',
  disabled: 'Disabled',
  noneConfigured: 'None',
  noEntryRules: 'No collection or block lock rules are configured yet. Edit src/plugins/handover-policy/config.ts to add entry or block locks.',
  noEntryLocks: 'All fields on this entry are unlocked under the current handover policy.',
  lockedFieldsHeading: 'Locked fields',
  editableFieldsOnlyNote: (fields, minRole) => `Only these fields can be edited below ${minRole}: ${fields}.`,
  deleteProtectedNote: minRole => `Deletion is protected below ${minRole}.`,
  blocksHeading: 'Protected sections',
  blockCannotDelete: 'Cannot delete',
  blockCannotReorder: 'Order locked',
  blockCannotAdd: minRole => `Adding new sections requires ${minRole}.`,
  blockOrderLocked: minRole => `Reordering sections requires ${minRole}.`,
  blockLockedFields: fields => `Locked fields: ${fields}`,
  blockEditableFields: fields => `Editable fields: ${fields}`,
  draftOnlyHint: sources => `Draft-only guard active for: ${sources}.`,
  draftOnlyActorsHint: actors => `Draft-only accounts: ${actors}.`,
  chooseOption: 'Choose an option',
  emptyFieldValue: 'Not set',
  lockedFieldBadge: minRole => `Locked (${minRole}+)`,
  lockedFieldNote: minRole => `Managed by ${minRole}. Your role cannot edit this field.`,
  adminEditableBadge: minRole => `${minRole}+ lock`,
  draftWarningHeading: 'Locked changes detected',
  draftWarningLead: 'Unsaved edits touch protected fields or sections. Revert the locked changes below to save your other copy and media edits.',
  draftSlugPinnedWarning: (savedSlug, draftSlug, minRole) => `URL slug is locked to "${savedSlug}" (${minRole}+). Saving will discard "${draftSlug}" unless an ${minRole} updates it.`,
  revertLockedButton: 'Revert locked changes',
  revertSuccessNote: 'Locked changes reverted. Your unlocked edits were kept.',
  revertStaleError: 'The form changed while reverting. Select Revert locked changes again.',
  revertReadOnlyError: 'The editor is currently read-only.',
  revertFailedError: 'Could not revert one or more locked fields automatically. Undo the locked field edit manually.',
  widgets: {
    lockedTextLabel: 'Locked text (role-gated)',
    lockedChoiceLabel: 'Locked select (role-gated)',
    readOnlyLabel: 'Read-only display (role-gated)',
  },
  roleNames: {
    SUBSCRIBER: 'Subscriber',
    CONTRIBUTOR: 'Contributor',
    AUTHOR: 'Author',
    EDITOR: 'Editor',
    ADMIN: 'Admin',
  },
  reasons: {
    fieldLocked: (field, minRole) => `Changing "${field}" requires ${minRole} role.`,
    blockDeleted: (block, minRole) => `Removing section "${block}" requires ${minRole} role.`,
    blockReordered: (block, minRole) => `Reordering section "${block}" requires ${minRole} role.`,
    blockAdded: (field, minRole) => `Adding new sections to "${field}" requires ${minRole} role.`,
    blockTypeChanged: (block, minRole) => `Changing the type of section "${block}" requires ${minRole} role.`,
    blockFieldLocked: (block, field, minRole) => `Changing "${field}" on section "${block}" requires ${minRole} role.`,
    unresolvedEditors: minRole => `Every editor in this save must hold ${minRole} role to modify locked fields.`,
    baselineUnavailable: (collection, minRole) => `Unable to verify existing "${collection}" entry against handover locks. ${minRole} role is required.`,
    draftOnlyPublish: source => `Publishing from "${source}" is disabled by handover policy. Save a draft for human review.`,
    draftOnlySchedule: source => `Scheduling from "${source}" is disabled by handover policy. Save a draft for human review.`,
    draftOnlyActorPublish: actor => `Publishing by draft-only account "${actor}" is disabled by handover policy. Save a draft for human review.`,
    draftOnlyActorSchedule: actor => `Scheduling by draft-only account "${actor}" is disabled by handover policy. Save a draft for human review.`,
    actorLookupFailed: 'Unable to verify account identity against handover draft-only rules.',
    minPublishRole: minRole => `Publishing requires ${minRole} role.`,
    minScheduleRole: minRole => `Scheduling publication requires ${minRole} role.`,
    authRequiredPublish: 'Publishing requires an authenticated user.',
    deleteLocked: (target, minRole) => `Deleting "${target}" requires ${minRole} role.`,
  },
};
