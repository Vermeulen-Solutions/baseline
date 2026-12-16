import { STATES, contractDigest, declarations, coverageOf, resultOf, reportScopeNotice, validateManifest, validateObservations, validateMigrationReport } from '../standards/schemas/migration-acceptance.mjs';

export function migrationReport(manifest, observations = null, { scope = 'full', runId, generatedAt, verifyArtifact = () => false, collected = false } = {}) {
  if (validateManifest(manifest).length || !['url', 'full'].includes(scope)) throw Error('Invalid migration manifest or scope');
  if (observations && validateObservations(observations, manifest).length) throw Error('Invalid or mismatched observations');
  const observed = new Map((observations?.checks ?? []).map(check => [check.id, check]));
  const checks = declarations(manifest, scope).map(declaration => {
    let status = 'unverified', reason = 'No valid evidence supplied for this declaration.', observedValue = null, evidence = [];
    if (declaration.category === 'url' && declaration.id.endsWith(':excluded')) { status = 'not-applicable'; reason = 'Explicit manifest exclusion; retained in URL coverage.'; }
    else if (scope === 'url' && declaration.category !== 'url') { status = 'not-applicable'; reason = 'Outside URL-only scope; content/editor parity is not certified.'; }
    else {
      const fact = observed.get(declaration.id);
      if (fact) {
        let verified = false;
        try { verified = fact.evidence.every(verifyArtifact); } catch { verified = false; }
        if (verified) { status = fact.status; reason = fact.reason; observedValue = fact.observed; evidence = fact.evidence; }
        else reason = 'Supplied evidence is missing, changed, linked, escaping or over bounds.';
        if (status === 'not-applicable' || declaration.required && status === 'advisory') { status = 'unverified'; reason = 'An observation cannot waive applicability or downgrade required evidence.'; }
      }
    }
    return { ...declaration, status, reason, observed: observedValue, evidence };
  });
  const report = {
    reportVersion: manifest.manifestVersion, toolVersion: `migration-acceptance/${manifest.manifestVersion}`, run: { id: runId, generatedAt }, scope,
    ...(manifest.manifestVersion >= 2 ? { scopeNotice: reportScopeNotice(scope) } : {}),
    mode: observations ? collected && manifest.manifestVersion >= 2 ? 'http-collected' : 'supplied-observations' : 'none',
    binding: { manifestId: manifest.id, manifestSHA256: contractDigest(manifest), sourceCaptureSHA256: manifest.sourceCapture.sha256, targetRevision: manifest.targetRevision, sourceOrigin: manifest.sourceOrigin, targetOrigin: manifest.targetOrigin, productionOrigin: manifest.productionOrigin },
    observationsSHA256: observations ? contractDigest(observations) : null,
    ...(manifest.manifestVersion === 3 ? { content: scope === 'full' ? observations?.content ?? null : null } : {}),
    coverage: coverageOf(manifest, checks), checks, ...resultOf(checks),
  };
  if (validateMigrationReport(report, manifest).length) throw Error('Generated report violates migration contract');
  return report;
}

const PASSED_STATUSES = new Set(['imported', 'verified', 'uploaded', 'passed', 'pass']);
const UPLOADED_STATUSES = new Set(['imported', 'verified', 'uploaded', 'passed', 'pass']);
const IGNORED_STATUSES = new Set(['ignored', 'excluded', 'not-applicable']);
const FAILED_STATUSES = new Set(['failed', 'fail', 'unresolved', 'unsupported']);
const DEFAULT_DIMENSION_GATES = Object.freeze({
  routes: 'blocking',
  'content-types': 'blocking',
  entries: 'blocking',
  media: 'blocking',
  redirects: 'blocking',
  forms: 'blocking',
  locales: 'advisory',
  labels: 'advisory',
  seo: 'advisory',
});
const DIMENSION_ORDER = ['routes', 'content-types', 'entries', 'media', 'redirects', 'forms', 'locales', 'labels', 'seo'];
const DIMENSION_ALIASES = { contentTypes: 'content-types' };

const nonEmpty = value => typeof value === 'string' && value.trim().length > 0;

function originAndPath(value) {
  if (!nonEmpty(value)) return null;
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return null;
  }
}

/**
 * Verify that an uploaded media item points to an uploaded remote HTTP(S) asset
 * rather than a local `public/` path, a `/`-rooted static copy, or the echoed source URL
 * (matching origin and pathname).
 */
export function isUploadedTargetUrl(itemOrTarget, sourceUrl = null) {
  const isObj = itemOrTarget !== null && typeof itemOrTarget === 'object' && !Array.isArray(itemOrTarget);
  const target = isObj ? (itemOrTarget.targetUrl ?? itemOrTarget.target_url ?? itemOrTarget.url) : itemOrTarget;
  if (!nonEmpty(target)) return false;
  const trimmed = target.trim();
  const targetKey = originAndPath(trimmed);
  if (!targetKey) return false;
  const sources = isObj
    ? [itemOrTarget.sourceUrl, itemOrTarget.source_url, itemOrTarget.sourcePath, itemOrTarget.source]
    : [sourceUrl];
  for (const src of sources) {
    if (!nonEmpty(src)) continue;
    const srcTrimmed = src.trim();
    if (srcTrimmed === trimmed) return false;
    const srcKey = originAndPath(srcTrimmed);
    if (srcKey && srcKey === targetKey) return false;
  }
  return true;
}

/**
 * Validate every media item counted as uploaded and list all offending entries.
 */
export function checkMediaUploads(mediaItems) {
  const items = Array.isArray(mediaItems) ? mediaItems : (Array.isArray(mediaItems?.media) ? mediaItems.media : []);
  const failures = [];
  let checked = 0;
  let valid = 0;
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    if (!item || typeof item !== 'object') continue;
    const status = typeof item.status === 'string' ? item.status : null;
    const countedAsUploaded = status ? UPLOADED_STATUSES.has(status) : item.uploaded === true;
    if (!countedAsUploaded) continue;
    checked++;
    if (isUploadedTargetUrl(item)) {
      valid++;
      continue;
    }
    const targetUrl = item.targetUrl ?? item.target_url ?? item.url ?? null;
    const sourceUrl = item.sourceUrl ?? item.source_url ?? item.sourcePath ?? item.source ?? null;
    let reason = 'Uploaded media item is missing a valid remote HTTP(S) target URL.';
    if (nonEmpty(targetUrl)) {
      reason = originAndPath(targetUrl)
        ? 'Target URL echoes the source URL (same origin and path).'
        : 'Target URL is a local public/ path, /-rooted static copy, or non-HTTP(S) URL.';
    }
    failures.push({ index, id: item.id ?? null, targetUrl, sourceUrl, reason });
  }
  return { passed: failures.length === 0, checked, valid, failures };
}

/**
 * Every unresolved item must expose non-empty `message` and `suggestedAction`
 * so owners always see why an item stopped and what to do next.
 */
export function checkUnresolvedItems(input) {
  const items = Array.isArray(input) ? input : (Array.isArray(input?.unresolved) ? input.unresolved : []);
  const failures = [];
  let valid = 0;
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    const missing = [];
    if (!nonEmpty(item?.message)) missing.push('message');
    if (!nonEmpty(item?.suggestedAction)) missing.push('suggestedAction');
    if (missing.length) failures.push({ index, id: item?.id ?? null, missing });
    else valid++;
  }
  return { passed: failures.length === 0, total: items.length, valid, failures };
}

export function unresolvedItemsPass(input) {
  return checkUnresolvedItems(input).passed;
}

// Deliberately non-aggregated: each migration dimension keeps its own row and
// status with no combined or overall score or percentage, so 100% route
// coverage never masks missing entries or an unuploaded asset.
export function buildDimensions(inputs, { gates = {} } = {}) {
  if (!inputs || typeof inputs !== 'object') return [];
  const raw = new Map();
  for (const [key, value] of Object.entries(inputs)) {
    if (value === undefined || value === null) continue;
    if (['unresolved', 'checks', 'coverage', 'gates', 'mediaAudit', 'unresolvedCheck'].includes(key)) continue;
    const id = DIMENSION_ALIASES[key] ?? key;
    if (Array.isArray(value) || (typeof value === 'object' && (Array.isArray(value.items) || Number.isInteger(value.discovered)))) {
      raw.set(id, value);
    }
  }
  const ordered = [
    ...DIMENSION_ORDER.filter(id => raw.has(id)),
    ...[...raw.keys()].filter(id => !DIMENSION_ORDER.includes(id)).sort(),
  ];
  return ordered.map(id => {
    const entry = raw.get(id);
    const entryGate = !Array.isArray(entry) ? (entry.blockingOrAdvisory ?? entry.gate) : null;
    const blockingOrAdvisory = gates[id] ?? entryGate ?? DEFAULT_DIMENSION_GATES[id] ?? 'blocking';
    if (!Array.isArray(entry) && !Array.isArray(entry.items)) {
      const discovered = entry.discovered;
      const ignored = entry.ignored ?? 0;
      const denominator = Math.max(0, discovered - ignored);
      const passed = entry.passed ?? 0;
      const status = denominator === 0 ? 'n/a' : (passed >= denominator ? 'pass' : 'fail');
      return { dimension: id, blockingOrAdvisory, discovered, ignored, denominator, passed, status };
    }
    const items = Array.isArray(entry) ? entry : entry.items;
    const discovered = items.length;
    const ignored = items.filter(item => IGNORED_STATUSES.has(item?.status)).length;
    const denominator = Math.max(0, discovered - ignored);
    let passed = 0;
    let failed = 0;
    for (const item of items) {
      const status = item?.status;
      if (IGNORED_STATUSES.has(status)) continue;
      if (PASSED_STATUSES.has(status)) {
        if (id === 'media' && !isUploadedTargetUrl(item)) failed++;
        else passed++;
      } else if (FAILED_STATUSES.has(status)) {
        failed++;
      }
    }
    const status = denominator === 0 ? 'n/a' : (passed === denominator && failed === 0 ? 'pass' : 'fail');
    return { dimension: id, blockingOrAdvisory, discovered, ignored, denominator, passed, status };
  });
}

const cell = value => String(value).replace(/[&<>|`\r\n]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '|': '&#124;', '`': '&#96;', '\r': ' ', '\n': ' ' })[char]);

export function dimensionsMarkdown(dimensions, { mediaAudit = null, unresolvedCheck = null } = {}) {
  const lines = [];
  if (Array.isArray(dimensions) && dimensions.length) {
    lines.push(
      'Per-dimension coverage:', '',
      '| dimension | blocking-or-advisory | discovered | ignored | denominator | passed | status |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      ...dimensions.map(row => `| ${cell(row.dimension)} | ${cell(row.blockingOrAdvisory)} | ${row.discovered} | ${row.ignored} | ${row.denominator} | ${row.passed} | ${cell(row.status)} |`),
      '',
    );
  }
  if (mediaAudit && mediaAudit.failures?.length) {
    lines.push(
      `Media upload validation failed (${mediaAudit.failures.length}):`, '',
      ...mediaAudit.failures.map(f => `- ${cell(f.id ?? `item-${f.index}`)}: ${cell(f.reason)} (target: \`${cell(f.targetUrl ?? 'missing')}\`)`),
      '',
    );
  }
  if (unresolvedCheck) {
    lines.push(`Unresolved owner visibility: **${unresolvedCheck.passed ? 'pass' : 'fail'}** (${unresolvedCheck.valid}/${unresolvedCheck.total} actionable).`, '');
    if (unresolvedCheck.failures?.length) {
      lines.push(
        ...unresolvedCheck.failures.map(f => `- ${cell(f.id ?? `item-${f.index}`)}: missing ${f.missing.join(', ')}.`),
        '',
      );
    }
  }
  return lines.join('\n');
}

export function migrationMarkdown(report, options = {}) {
  const lines = [
    '# Migration acceptance report', '',
    `Scope: **${report.scope}**. Result: **${report.result}**. Exit: **${report.exitCode}**.`, '',
    'Evaluates hash-checked observations; producer and HTTP collection details are retained in the evidence artifacts. Content/editor parity needs separate evidence. Supplied observations are attestations; integrity alone does not prove their truth or completeness.', '',
    ...(report.mode === 'http-collected' ? ['Mode: live bounded HTTP collection. No credentialed CMS reads, editor or provider acceptance actions were performed.', ''] : []),
    ...(report.scope === 'url' ? ['Content and editor parity are outside this result; provider acceptance was not assessed.', ''] : []),
    ...(report.scopeNotice ? [report.scopeNotice, ''] : []),
    `Manifest: \`${report.binding.manifestSHA256}\`. Target revision: ${cell(report.binding.targetRevision)}.`, '',
    `URLs: ${report.coverage.urls.total}; retained ${report.coverage.urls.retained}, redirected ${report.coverage.urls.redirected}, removed ${report.coverage.urls.removed}, excluded ${report.coverage.urls.excluded}.`, '',
    `Checks: ${STATES.map(state => `${state} ${report.coverage.checks[state]}`).join(', ')}.`, '',
    ...(report.content ? [
      'Offline content reconciliation (counts only; no editorial values or entity IDs):', '',
      '| Inventory | Type | Locale | Status | Count |', '| --- | --- | --- | --- | --- |',
      ...['source', 'target', 'expectedTarget'].flatMap(side => report.content[side].map(c => `| ${side} | ${cell(c.entityType ?? 'unknown')} | ${cell(c.locale ?? 'unknown')} | ${cell(c.status ?? 'unknown')} | ${c.total} |`)), '',
      ...report.content.findings.map(f => `- ${f.state}: ${f.code} (${f.count}).`), '',
    ] : []),
    '| Check | Category | Required in scope | State | Reason |', '| --- | --- | --- | --- | --- |',
    ...report.checks.map(check => `| ${cell(check.id)} | ${check.category} | ${check.required ? 'yes' : 'no'} | ${check.status} | ${cell(check.reason)} |`), '',
    ...(() => {
      const inputs = options.inputs ?? null;
      const dimensions = options.dimensions ?? (inputs ? buildDimensions(inputs, { gates: options.gates }) : null);
      const mediaAudit = options.mediaAudit ?? (inputs?.media ? checkMediaUploads(inputs.media) : null);
      const unresolvedCheck = options.unresolvedCheck ?? (inputs?.unresolved !== undefined ? checkUnresolvedItems(inputs.unresolved) : null);
      const section = dimensionsMarkdown(dimensions, { mediaAudit, unresolvedCheck });
      return section ? [section.trimEnd(), ''] : [];
    })(),
    'This is a local report, not an automatic publication-safe summary. Review and sanitize URLs, identifiers and reasons before sharing.', '',
  ];
  return lines.join('\n');
}
