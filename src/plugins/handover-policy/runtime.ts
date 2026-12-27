import { ContentSaveRejectedError, definePlugin, type PluginContext } from 'emdash';
import { NAV_GROUP, PLUGIN_ID, POLICY, TEXT, type HandoverPolicyConfig, type HandoverPolicyText } from './config.ts';
import {
  evaluateDeletePolicy,
  evaluatePublishPolicy,
  evaluateSavePolicy,
  sanitizePolicyReason,
  type EditorRoleEntry,
} from './policy.ts';

interface LoadedEntryBaseline {
  slug: string | null;
  data: Record<string, unknown>;
}

/**
 * Overlay a draft revision onto live entry data (matching EmDash's overlayDraft semantics)
 * so lower-role editors can save copy edits while an admin's staged draft change exists on a
 * locked field.
 */
async function loadEntryBaseline(
  ctx: PluginContext,
  collection: string,
  id: string,
): Promise<LoadedEntryBaseline | null> {
  if (!ctx.content) return null;
  const existing = await ctx.content.get(collection, id);
  if (!existing) return null;

  let data: Record<string, unknown> = { ...existing.data };
  let slug: string | null = existing.slug;

  if (existing.draftRevisionId && ctx.content.getRevision) {
    const draft = await ctx.content.getRevision(collection, id, existing.draftRevisionId).catch(() => null);
    if (draft?.data) {
      const stagedSlug = draft.data._slug;
      if (typeof stagedSlug === 'string' || stagedSlug === null) slug = stagedSlug;
      for (const [key, value] of Object.entries(draft.data)) {
        if (!key.startsWith('_')) data[key] = value;
      }
    }
  }

  return { slug, data };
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

          const baseline = !event.isNew && event.id
            ? await loadEntryBaseline(ctx, event.collection, event.id)
            : null;

          const decision = evaluateSavePolicy(
            policy,
            {
              collection: event.collection,
              isNew: event.isNew,
              id: event.id,
              previousSlug: baseline?.slug,
              previousData: baseline?.data,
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

          if (decision.pinSlug !== undefined) {
            return { ...event.content, slug: decision.pinSlug };
          }
        },
      },

      'content:beforePublish': {
        priority: 10,
        errorPolicy: 'abort',
        handler: async (event, ctx) => {
          const entryId = typeof event.content.id === 'string' ? event.content.id : undefined;
          const currentSlug = typeof event.content.slug === 'string' ? event.content.slug : null;
          const live = entryId && ctx.content
            ? await ctx.content.get(event.collection, entryId).catch(() => null)
            : null;

          const decision = evaluatePublishPolicy(
            policy,
            {
              action: 'publish',
              collection: event.collection,
              id: entryId,
              slug: currentSlug,
              previousSlug: live?.slug,
              currentSlug,
              origin: event.origin,
              actor: event.actor,
            },
            text,
          );

          if (!decision.allowed) {
            ctx.log.warn('Handover policy cancelled content publish', {
              collection: event.collection,
              id: entryId,
              origin: event.origin.source,
              actorId: event.actor?.id,
            });
            return { cancel: true as const, reason: sanitizePolicyReason(decision.reason) };
          }
        },
      },

      'content:beforeSchedule': {
        priority: 10,
        errorPolicy: 'abort',
        handler: async (event, ctx) => {
          const entryId = typeof event.content.id === 'string' ? event.content.id : undefined;
          const currentSlug = typeof event.content.slug === 'string' ? event.content.slug : null;
          const live = entryId && ctx.content
            ? await ctx.content.get(event.collection, entryId).catch(() => null)
            : null;

          const decision = evaluatePublishPolicy(
            policy,
            {
              action: 'schedule',
              collection: event.collection,
              id: entryId,
              slug: currentSlug,
              previousSlug: live?.slug,
              currentSlug,
              origin: event.origin,
              actor: event.actor,
              scheduledAt: event.scheduledAt,
            },
            text,
          );

          if (!decision.allowed) {
            ctx.log.warn('Handover policy cancelled content schedule', {
              collection: event.collection,
              id: entryId,
              origin: event.origin.source,
              actorId: event.actor?.id,
              scheduledAt: event.scheduledAt,
            });
            return { cancel: true as const, reason: sanitizePolicyReason(decision.reason) };
          }
        },
      },

      'content:beforeDelete': {
        priority: 10,
        errorPolicy: 'abort',
        handler: async (event, ctx) => {
          const existing = ctx.content
            ? await ctx.content.get(event.collection, event.id).catch(() => null)
            : null;

          const decision = evaluateDeletePolicy(
            policy,
            {
              collection: event.collection,
              id: event.id,
              slug: existing?.slug ?? null,
              permanent: event.permanent,
              actor: event.actor,
            },
            text,
          );

          if (!decision.allowed) {
            ctx.log.warn('Handover policy blocked content delete', {
              collection: event.collection,
              id: event.id,
              slug: existing?.slug,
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
        }
      : {},
  });
}

export function createPlugin(options: { adminEntry: string }) {
  return createHandoverPolicyPlugin(POLICY, { adminEntry: options.adminEntry });
}
