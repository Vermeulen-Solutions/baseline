import React from 'react';
import { POLICY, TEXT, type HandoverPolicyConfig, type RoleName } from './config.ts';
import { configuredDraftOnlyActors, summarizeEntryLocks } from './policy.ts';
import './styles.css';

type EditorPanelProps = {
  collection: string;
  entry: { id?: string; slug?: string | null; data?: Record<string, unknown> };
  editorDraft?: { get(): { fields: Record<string, unknown> } };
  policy?: HandoverPolicyConfig;
};

const roleText = (role: RoleName) => TEXT.roleNames[role] ?? role;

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

export function HandoverLockPanel({ collection, entry, editorDraft, policy = POLICY }: EditorPanelProps) {
  let liveData: Record<string, unknown> | undefined = entry.data;
  try {
    const draftFields = editorDraft?.get()?.fields;
    if (draftFields) liveData = { ...entry.data, ...draftFields };
  } catch {
    // Fall back to saved entry data if draft snapshot is unavailable.
  }

  const summary = summarizeEntryLocks(policy, { collection, slug: entry.slug, id: entry.id }, liveData);
  const visibleBlockLocks = summary.blockLocks.filter(
    blockPolicy => !blockPolicy.allowAddBlocks || !blockPolicy.allowReorderAll || blockPolicy.activeBlocks.length > 0,
  );

  return <div className="site-handover-panel">
    {!summary.hasLocks ? (
      <p className="site-handover-muted">{TEXT.noEntryLocks}</p>
    ) : (
      <>
        {summary.lockedFields.length > 0 && (
          <div className="site-handover-panel-section">
            <h3>{TEXT.lockedFieldsHeading}</h3>
            <ul className="site-handover-list">
              {summary.lockedFields.map(item => (
                <li key={item.field}>
                  <span>{item.label}</span>
                  <span className="site-handover-badge">{roleText(item.minRole)}+</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {summary.editableFieldsOnly && (
          <div className="site-handover-panel-section">
            <p className="site-handover-muted">
              {TEXT.editableFieldsOnlyNote(summary.editableFieldsOnly.fields.join(', '), roleText(summary.editableFieldsOnly.minRole))}
            </p>
          </div>
        )}

        {summary.deleteLock && (
          <div className="site-handover-panel-section">
            <p className="site-handover-muted">{TEXT.deleteProtectedNote(roleText(summary.deleteLock.minRole))}</p>
          </div>
        )}

        {visibleBlockLocks.map(blockPolicy => (
          <div key={blockPolicy.field} className="site-handover-panel-section">
            <h3>{TEXT.blocksHeading} ({blockPolicy.field})</h3>
            {!blockPolicy.allowAddBlocks && (
              <p className="site-handover-muted">{TEXT.blockCannotAdd(roleText(blockPolicy.minRole))}</p>
            )}
            {!blockPolicy.allowReorderAll && (
              <p className="site-handover-muted">{TEXT.blockOrderLocked(roleText(blockPolicy.minRole))}</p>
            )}
            {blockPolicy.activeBlocks.length > 0 && (
              <ul className="site-handover-list">
                {blockPolicy.activeBlocks.map(block => (
                  <li key={`${block.key}-${block.index}`}>
                    <span>{block.index}. {block.label}</span>
                    <span className="site-handover-badges">
                      <span className="site-handover-badge">{roleText(block.minRole)}+</span>
                      {block.lockDelete && <span className="site-handover-badge">{TEXT.blockCannotDelete}</span>}
                      {block.lockReorder && <span className="site-handover-badge">{TEXT.blockCannotReorder}</span>}
                      {block.lockedFields.length > 0 && <span className="site-handover-badge">{TEXT.blockLockedFields(block.lockedFields.join(', '))}</span>}
                      {block.editableFields && <span className="site-handover-badge">{TEXT.blockEditableFields(block.editableFields.join(', '))}</span>}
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
          <p className="site-handover-muted">{TEXT.draftOnlyHint(summary.draftOnlySources.join(', '))}</p>
        )}
        {summary.draftOnlyActors.length > 0 && (
          <p className="site-handover-muted">{TEXT.draftOnlyActorsHint(summary.draftOnlyActors.join(', '))}</p>
        )}
      </div>
    )}
  </div>;
}

export const pages = { '/': HandoverPolicyPage };
export const contentEditorPanels = [
  { id: 'handover-locks', title: TEXT.panelTitle, component: HandoverLockPanel, order: 4 },
];
