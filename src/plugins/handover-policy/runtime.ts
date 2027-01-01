import { ContentSaveRejectedError, definePlugin, type PluginContext } from 'emdash';
import { NAV_GROUP, PLUGIN_ID, POLICY, TEXT, type HandoverPolicyConfig, type HandoverPolicyText } from './config.ts';
import {
  effectiveRoleLevel,
  evaluateDeletePolicy,
  evaluatePublishPolicy,
  evaluateSavePolicy,
  hasEmailDraftOnlyActors,
  matchDraftOnlyActor,
  sanitizePolicyReason,
  type EditorRoleEntry,
  type PolicyActor,
  type PublishEvaluationInput,
  type ScheduleApprovalSnapshot,
} from './policy.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

interface LoadedEntryBaseline {
  slug: string | null;
  scheduledAt: string | null;
  data: Record<string, unknown>;
}

const scheduleApprovalKey = (collection: string, id: string) => `schedule-approval:${collection}:${id}`;

async function readScheduleApproval(
  ctx: PluginContext,
  fallbackMap: Map<string, ScheduleApprovalSnapshot>,
  collection: string,
  id: string,
): Promise<ScheduleApprovalSnapshot | null> {
  const key = scheduleApprovalKey(collection, id);
  if (typeof ctx.kv?.get === 'function') {
    try {
      const stored = await ctx.kv.get<ScheduleApprovalSnapshot>(key);
      if (stored && isRecord(stored)) return stored;
    } catch {
      // Fall back to in-memory map if KV read fails.
    }
  }
  return fallbackMap.get(key) ?? null;
}

async function writeScheduleApproval(
  ctx: PluginContext,
  fallbackMap: Map<string, ScheduleApprovalSnapshot>,
  collection: string,
  id: string,
  value: ScheduleApprovalSnapshot,
): Promise<void> {
  const key = scheduleApprovalKey(collection, id);
  fallbackMap.set(key, value);
  if (typeof ctx.kv?.set === 'function') {
    try {
      await ctx.kv.set(key, value);
    } catch (error) {
      ctx.log.warn('Handover policy could not persist schedule approval to kv', { collection, id, error: String(error) });
    }
  }
}

async function deleteScheduleApproval(
  ctx: PluginContext,
  fallbackMap: Map<string, ScheduleApprovalSnapshot>,
  collection: string,
  id: string,
): Promise<void> {
  const key = scheduleApprovalKey(collection, id);
  fallbackMap.delete(key);
  if (typeof ctx.kv?.delete === 'function') {
    try {
      await ctx.kv.delete(key);
    } catch {
      // Ignore cleanup errors.
    }
  }
}

type BaselineLoadResult =
  | { status: 'ok'; baseline: LoadedEntryBaseline }
  | { status: 'unavailable' };

/**
 * Overlay a draft revision onto live entry data (matching EmDash's overlayDraft semantics)
 * so lower-role editors can save copy edits while an admin's staged draft change exists on a
 * locked field. Returns `{ status: 'unavailable' }` when the entry or its staged draft revision
 * cannot be read so save policy can fail closed on locked collections.
 */
async function loadEntryBaseline(
  ctx: PluginContext,
  collection: string,
  id: string,
): Promise<BaselineLoadResult> {
  if (!ctx.content) return { status: 'unavailable' };
  let existing;
  try {
    existing = await ctx.content.get(collection, id);
  } catch (error) {
    ctx.log.warn('Handover policy could not read baseline entry', { collection, id, error: String(error) });
    return { status: 'unavailable' };
  }
  if (!existing) return { status: 'unavailable' };

  const data: Record<string, unknown> = { ...existing.data };
  let slug: string | null = existing.slug;

  if (existing.draftRevisionId && ctx.content.getRevision) {
    let draft;
    try {
      draft = await ctx.content.getRevision(collection, id, existing.draftRevisionId);
    } catch (error) {
      ctx.log.warn('Handover policy could not read staged draft revision', {
        collection,
        id,
        revisionId: existing.draftRevisionId,
        error: String(error),
      });
      return { status: 'unavailable' };
    }
    if (draft?.data) {
      const stagedSlug = draft.data._slug;
      if (typeof stagedSlug === 'string' || stagedSlug === null) slug = stagedSlug;
      for (const [key, value] of Object.entries(draft.data)) {
        if (!key.startsWith('_')) data[key] = value;
      }
    }
  }

  return {
    status: 'ok',
    baseline: {
      slug,
      scheduledAt: typeof existing.scheduledAt === 'string' ? existing.scheduledAt : null,
      data,
    },
  };
}

/**
 * Resolve roles for every user ID in `event.editedBy`, reusing `actor.role` when the ID matches
 * the acting user and looking up collaborators via `ctx.users.get`. Unknown users resolve to
 * `null` so the policy evaluator fails closed.
 */
async function resolveEditedByRoles(
  ctx: PluginContext,
  actor: { readonly id: string; readonly role: number } | undefined,
  editedBy: readonly string[] | undefined,
): Promise<EditorRoleEntry[] | undefined> {
  if (!editedBy || editedBy.length === 0) return undefined;
  const uniqueIds = [...new Set(editedBy)];
  const resolved: EditorRoleEntry[] = [];

  for (const userId of uniqueIds) {
    if (actor && userId === actor.id) {
      resolved.push({ id: userId, role: actor.role });
      continue;
    }
    if (!ctx.users) {
      resolved.push({ id: userId, role: null });
      continue;
    }
    const user = await ctx.users.get(userId).catch(() => null);
    resolved.push({ id: userId, role: user?.role ?? null });
  }

  return resolved;
}

async function buildPublishEvaluationInput(
  action: 'publish' | 'schedule',
  event: {
    collection: string;
    content: Record<string, unknown>;
    origin: PublishEvaluationInput['origin'];
    actor?: { readonly id: string; readonly role: number; readonly source?: PublishEvaluationInput['origin']['source'] };
  },
  ctx: PluginContext,
  policy: HandoverPolicyConfig,
  fallbackApprovals: Map<string, ScheduleApprovalSnapshot>,
  scheduledAt?: string,
): Promise<PublishEvaluationInput> {
  const entryId = typeof event.content.id === 'string' && event.content.id.length > 0 ? event.content.id : undefined;
  const currentSlug = typeof event.content.slug === 'string' ? event.content.slug : null;
  const currentData = isRecord(event.content.data) ? event.content.data : {};
  const fallbackLiveData = isRecord(event.content.liveData) ? event.content.liveData : undefined;

  let live: { slug: string | null; data?: Record<string, unknown> } | null = null;
  let liveLookupFailed = false;
  if (!entryId || !ctx.content) {
    liveLookupFailed = true;
  } else {
    try {
      live = await ctx.content.get(event.collection, entryId);
    } catch (error) {
      liveLookupFailed = true;
      ctx.log.warn(`Handover policy could not read live entry before ${action}`, {
        collection: event.collection,
        id: entryId,
        error: String(error),
      });
    }
  }
  if (!liveLookupFailed && !live && !fallbackLiveData) {
    liveLookupFailed = true;
  }

  const liveData = live
    ? (isRecord(live.data) ? live.data : (fallbackLiveData ?? {}))
    : fallbackLiveData;

  let scheduleApproval: ScheduleApprovalSnapshot | null = null;
  if (event.origin.source === 'scheduler' && entryId) {
    scheduleApproval = await readScheduleApproval(ctx, fallbackApprovals, event.collection, entryId);
  }

  let actor: PolicyActor | undefined = event.actor;
  let actorLookupFailed = false;
  if (
    event.actor?.id
    && !matchDraftOnlyActor(policy, event.actor)
    && hasEmailDraftOnlyActors(policy)
  ) {
    if (!ctx.users) {
      actorLookupFailed = true;
    } else {
      try {
        const user = await ctx.users.get(event.actor.id);
        if (user && typeof user.email === 'string') {
          actor = { ...event.actor, email: user.email };
        } else {
          actorLookupFailed = true;
        }
      } catch (error) {
        actorLookupFailed = true;
        ctx.log.warn(`Handover policy could not resolve actor email before ${action}`, {
          actorId: event.actor.id,
          error: String(error),
        });
      }
    }
  }

  return {
    action,
    collection: event.collection,
    id: entryId,
    slug: currentSlug,
    previousSlug: live?.slug,
    currentSlug,
    liveData,
    currentData,
    liveLookupFailed,
    actorLookupFailed,
    scheduleApproval,
    origin: event.origin,
    actor,
    ...(scheduledAt === undefined ? {} : { scheduledAt }),
  };
}

export interface CreateHandoverPolicyOptions {
  adminEntry?: string;
  id?: string;
  navGroup?: string | null;
  text?: HandoverPolicyText;
}

export function createHandoverPolicyPlugin(
  policy: HandoverPolicyConfig = POLICY,
  options: CreateHandoverPolicyOptions = {},
) {
  const id = options.id ?? PLUGIN_ID;
  const text = options.text ?? TEXT;
  const navGroup = options.navGroup !== undefined ? options.navGroup : NAV_GROUP;
  const fallbackApprovals = new Map<string, ScheduleApprovalSnapshot>();

  return definePlugin({
    id,
    version: '0.1.0',
    capabilities: [
      'content:write',
      'content:revisions:read',
      'hooks.content-policy:register',
      'users:read',
    ],
    hooks: {
      'content:beforeSave': {
        priority: 10,
        errorPolicy: 'abort',
        handler: async (event, ctx) => {
          const editedByRoles = policy.publish.checkEditedBy === false
            ? undefined
            : await resolveEditedByRoles(ctx, event.actor, event.editedBy);

          let baseline: LoadedEntryBaseline | null = null;
          let baselineUnavailable = false;
          if (!event.isNew) {
            if (!event.id) {
              baselineUnavailable = true;
            } else {
              const loaded = await loadEntryBaseline(ctx, event.collection, event.id);
              if (loaded.status === 'ok') baseline = loaded.baseline;
              else baselineUnavailable = true;
            }
          }

          const decision = evaluateSavePolicy(
            policy,
            {
              collection: event.collection,
              isNew: event.isNew,
              id: event.id,
              previousSlug: baseline?.slug,
              previousData: baseline?.data,
              baselineUnavailable,
              nextData: event.content,
              actor: event.actor,
              editedByRoles,
            },
            text,
          );

          if (!decision.allowed) {
            ctx.log.warn('Handover policy rejected content save', {
              collection: event.collection,
              id: event.id,
              actorId: event.actor?.id,
              violations: decision.violations.map(v => v.kind),
            });
            throw new ContentSaveRejectedError(decision.reason);
          }

          if (!event.isNew && event.id) {
            const existingApproval = await readScheduleApproval(ctx, fallbackApprovals, event.collection, event.id);
            if (baseline?.scheduledAt || existingApproval) {
              let saveActor: PolicyActor | undefined = event.actor;
              let emailLookupFailed = false;
              if (saveActor?.id && !matchDraftOnlyActor(policy, saveActor) && hasEmailDraftOnlyActors(policy)) {
                if (!ctx.users) {
                  emailLookupFailed = true;
                } else {
                  try {
                    const user = await ctx.users.get(saveActor.id);
                    if (user && typeof user.email === 'string') {
                      saveActor = { ...saveActor, email: user.email };
                    } else {
                      emailLookupFailed = true;
                    }
                  } catch {
                    emailLookupFailed = true;
                  }
                }
              }
              const actorSource = (saveActor as { readonly source?: PublishEvaluationInput['origin']['source'] } | undefined)?.source;
              const taintedSource = actorSource && policy.publish.draftOnlySources.includes(actorSource)
                ? actorSource
                : undefined;
              const taintedActor = matchDraftOnlyActor(policy, saveActor) ?? (emailLookupFailed ? (saveActor?.id ?? 'unknown-actor') : undefined);
              const baseDraftData = existingApproval?.postScheduleData ?? existingApproval?.approvedData ?? baseline?.data ?? {};
              const mergedPostData: Record<string, unknown> = {
                ...baseDraftData,
                ...Object.fromEntries(Object.entries(event.content).filter(([key]) => key !== 'slug')),
              };
              const effective = effectiveRoleLevel(
                event.actor,
                policy.publish.checkEditedBy === false ? undefined : editedByRoles,
              );
              await writeScheduleApproval(ctx, fallbackApprovals, event.collection, event.id, {
                ...(existingApproval ?? {
                  approvedSlug: baseline?.slug ?? null,
                  approvedData: baseline?.data ?? {},
                  approvedActor: null,
                }),
                postScheduleData: mergedPostData,
                postScheduleRole: effective.role,
                ...(taintedSource ? { taintedByDraftOnlySource: taintedSource } : {}),
                ...(taintedActor ? { taintedByDraftOnlyActor: taintedActor } : {}),
              });
            }
          }

          if (decision.pinSlug !== undefined) {
            return { ...event.content, slug: decision.pinSlug };
          }
        },
      },

      'content:beforePublish': {
        priority: 10,
        errorPolicy: 'abort',
        handler: async (event, ctx) => {
          const input = await buildPublishEvaluationInput('publish', event, ctx, policy, fallbackApprovals);
          const decision = evaluatePublishPolicy(policy, input, text);

          if (!decision.allowed) {
            ctx.log.warn('Handover policy cancelled content publish', {
              collection: event.collection,
              id: input.id,
              origin: event.origin.source,
              actorId: event.actor?.id,
              violations: decision.violations.map(v => v.kind),
            });
            return { cancel: true as const, reason: sanitizePolicyReason(decision.reason) };
          }

          if (input.id) {
            await deleteScheduleApproval(ctx, fallbackApprovals, event.collection, input.id);
          }
        },
      },

      'content:beforeSchedule': {
        priority: 10,
        errorPolicy: 'abort',
        handler: async (event, ctx) => {
          const input = await buildPublishEvaluationInput('schedule', event, ctx, policy, fallbackApprovals, event.scheduledAt);
          const decision = evaluatePublishPolicy(policy, input, text);

          if (!decision.allowed) {
            ctx.log.warn('Handover policy cancelled content schedule', {
              collection: event.collection,
              id: input.id,
              origin: event.origin.source,
              actorId: event.actor?.id,
              scheduledAt: event.scheduledAt,
              violations: decision.violations.map(v => v.kind),
            });
            return { cancel: true as const, reason: sanitizePolicyReason(decision.reason) };
          }

          if (input.id) {
            await writeScheduleApproval(ctx, fallbackApprovals, event.collection, input.id, {
              approvedSlug: input.currentSlug ?? null,
              approvedData: input.currentData ?? {},
              approvedActor: input.actor
                ? { id: input.actor.id, email: input.actor.email ?? null, role: input.actor.role ?? null }
                : null,
            });
          }
        },
      },

      'content:beforeDelete': {
        priority: 10,
        errorPolicy: 'abort',
        handler: async (event, ctx) => {
          let existing: { slug: string | null } | null = null;
          let lookupFailed = false;
          if (!ctx.content) {
            lookupFailed = true;
          } else {
            try {
              existing = await ctx.content.get(event.collection, event.id);
            } catch (error) {
              lookupFailed = true;
              ctx.log.warn('Handover policy could not read entry before delete', {
                collection: event.collection,
                id: event.id,
                error: String(error),
              });
            }
          }

          const decision = evaluateDeletePolicy(
            policy,
            {
              collection: event.collection,
              id: event.id,
              // EmDash's handleContentDelete resolves slug-or-ID after content:beforeDelete while
              // ctx.content.get looks up by ID only. Fall back to event.id as candidate slug so
              // slug-addressed deletes cannot bypass slug-scoped delete locks.
              slug: existing ? existing.slug : event.id,
              lookupFailed,
              permanent: event.permanent,
              actor: event.actor,
            },
            text,
          );

          if (!decision.allowed) {
            ctx.log.warn('Handover policy blocked content delete', {
              collection: event.collection,
              id: event.id,
              slug: existing ? existing.slug : event.id,
              actorId: event.actor?.id,
            });
            return false;
          }
          return true;
        },
      },
    },
    admin: options.adminEntry
      ? {
          entry: options.adminEntry,
          pages: [{ path: '/', label: text.navLabel, icon: 'lock', ...(navGroup ? { group: navGroup } : {}) }],
          fieldWidgets: [
            {
              name: 'locked-text',
              label: text.widgets.lockedTextLabel,
              fieldTypes: ['string', 'slug', 'url', 'text'],
            },
            {
              name: 'locked-choice',
              label: text.widgets.lockedChoiceLabel,
              fieldTypes: ['select', 'string'],
            },
            {
              name: 'read-only',
              label: text.widgets.readOnlyLabel,
              fieldTypes: ['string', 'slug', 'url', 'text', 'number', 'integer', 'boolean', 'select', 'json'],
            },
          ],
        }
      : {},
  });
}

export function createPlugin(options: { adminEntry: string }) {
  return createHandoverPolicyPlugin(POLICY, { adminEntry: options.adminEntry });
}
