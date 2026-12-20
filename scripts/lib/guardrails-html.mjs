// Pure HTML/text/link extractors and guardrail rule evaluators for check-migration-guardrails.mjs.

const MAX_LINKS_CHECKED = 500;

/** @param {string} value */
export function normalizePath(value) {
  const trimmed = value.trim();
  if (trimmed === '' || trimmed === '/') return '/';
  return `/${trimmed.replace(/^\/+/, '').replace(/\/+$/, '')}`;
}
const WORD_CHAR = /[\p{L}\p{N}_]/u;
const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img',
  'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

/** @param {string} html */
export function visibleText(html) {
  const stripped = html
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const attributeText = [
    ...stripped.matchAll(/\b(?:alt|title|aria-label|placeholder|content)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi),
  ].map((match) => match[1] ?? match[2] ?? '');
  const bodyText = stripped.replace(/<[^>]+>/g, ' ');
  return decodeEntities([bodyText, ...attributeText].join(' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/** @param {string} html */
export function extractLinks(html) {
  const cleaned = html
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  /** @type {string[]} */
  const hrefs = [];
  for (const [tag] of cleaned.matchAll(/<a\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi)) {
    const match = tag.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    if (!match) continue;
    const href = decodeEntities(match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (href.length > 0) hrefs.push(href);
  }
  return hrefs;
}

/** @param {string} html @param {string} baseUrl */
export function extractStylesheetUrls(html, baseUrl) {
  const cleaned = html
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  /** @type {string[]} */
  const urls = [];
  for (const [tag] of cleaned.matchAll(/<link\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi)) {
    if (!/\srel\s*=\s*(?:"[^"]*\bstylesheet\b[^"]*"|'[^']*\bstylesheet\b[^']*'|stylesheet\b)/i.test(tag)) continue;
    const hrefMatch = tag.match(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
    if (!hrefMatch) continue;
    const rawHref = decodeEntities(hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '').trim();
    if (!rawHref) continue;
    try {
      urls.push(new URL(rawHref, baseUrl || 'http://localhost/').href);
    } catch {
      urls.push(rawHref);
    }
  }
  return uniqueArray(urls);
}

/** @param {string} html @param {string} documentUrl */
export function extractBaseHref(html, documentUrl) {
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  const match = cleaned.match(/<base\b[^>]*\s+href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
  if (!match) return null;
  const raw = decodeEntities(match[1] ?? match[2] ?? match[3] ?? '').trim();
  if (!raw) return null;
  try {
    return new URL(raw, documentUrl || 'http://localhost/').href;
  } catch {
    return null;
  }
}

/**
 * Strips opening `<a ...>` tags so outbound plain links do not trigger forbidden-host,
 * while nested `<img src="...">` or other resource tags remain visible for scanning.
 * @param {string} html
 */
export function stripAnchorOpenTags(html) {
  return html.replace(/<a\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi, ' ');
}

/**
 * Finds the index of `phrase` in `text` on Unicode word boundaries (`[\p{L}\p{N}_]`),
 * so e.g. `"NaN"` matches `"Revenue: NaN."` but not `"financial"`.
 * @param {string} text
 * @param {string} phrase
 */
export function findWholeWord(text, phrase) {
  const haystack = text.toLowerCase();
  const needle = phrase.toLowerCase();
  if (!needle) return -1;
  const startsWord = WORD_CHAR.test(needle[0] ?? '');
  const endsWord = WORD_CHAR.test(needle[needle.length - 1] ?? '');
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) {
    const before = haystack[at - 1] ?? '';
    const after = haystack[at + needle.length] ?? '';
    if ((!startsWord || !WORD_CHAR.test(before)) && (!endsWord || !WORD_CHAR.test(after))) {
      return at;
    }
  }
  return -1;
}

/**
 * Walks rendered HTML outside hidden/script/style elements to collect text inside
 * `data-emdash-ref` elements and any untagged visible text nodes.
 * @param {string} html
 */
export function extractEditableText(html) {
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[!?][^>]*>/g, ' ')
    .replace(/<(script|style|noscript|template|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');

  /** @type {{ tag: string, editable: boolean, hidden: boolean, rootId: number | null }[]} */
  const stack = [];
  /** @type {string[][]} */
  const blocks = [];
  /** @type {string[]} */
  const typedNodes = [];
  let marked = false;
  let editableNodeCount = 0;

  for (const match of cleaned.matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/g)) {
    const [, closing, rawTag, attributes = '', text] = match;
    const parent = stack.at(-1);

    if (text !== undefined) {
      const value = normalizeText(decodeEntities(text));
      if (!value || parent?.hidden) continue;
      if (parent?.editable && parent.rootId !== null) {
        blocks[parent.rootId].push(value);
        if ((value.match(/\p{L}/gu) ?? []).length >= 2) editableNodeCount += 1;
      } else if ((value.match(/\p{L}/gu) ?? []).length >= 2) {
        typedNodes.push(value);
      }
      continue;
    }

    const tag = rawTag.toLowerCase();
    if (closing) {
      const idx = stack.map((entry) => entry.tag).lastIndexOf(tag);
      if (idx !== -1) stack.length = idx;
      continue;
    }

    const bareAttrs = attributes.replace(/=\s*(?:"[^"]*"|'[^']*')/g, '');
    const hasRef = /(?:^|\s)data-emdash-ref\b/i.test(bareAttrs);
    if (hasRef) marked = true;

    if (VOID_ELEMENTS.has(tag) || attributes.trim().endsWith('/')) continue;

    const editable = Boolean(parent?.editable) || hasRef;
    let rootId = parent?.rootId ?? null;
    if (hasRef && !parent?.editable) {
      rootId = blocks.length;
      blocks.push([]);
    }
    const hidden =
      Boolean(parent?.hidden) ||
      /(?:^|\s)hidden\b/i.test(bareAttrs) ||
      /\saria-hidden\s*=\s*(?:"true"|'true'|true\b)/i.test(attributes) ||
      /\sclass\s*=\s*(?:"[^"]*\b(?:sr-only|visually-hidden)\b[^"]*"|'[^']*\b(?:sr-only|visually-hidden)\b[^']*')/i.test(attributes);

    stack.push({ tag, editable, hidden, rootId });
  }

  return {
    marked,
    editableBlocks: blocks.map((parts) => normalizeText(parts.join(' '))).filter(Boolean),
    editableNodeCount,
    typedNodes,
  };
}

/**
 * Evaluates all rules in `inventory` against `observations`.
 * @param {ReturnType<typeof validateInventory>} inventory
 * @param {ReturnType<typeof buildObservation>[]} observations
 * @param {{ resolveLink?: (targetPath: string, fullUrl: string) => Promise<{ ok: boolean, status?: number, reason?: string }> | { ok: boolean, status?: number, reason?: string } }} [context]
 */
export async function evaluateGuardrails(inventory, observations, context = {}) {
  const rendered = observations.filter((item) => item.passed);
  const results = [];

  for (const rule of inventory.rules) {
    const scope = rule.routes?.length ? rule.routes : inventory.normalizedRoutes;
    const routeLabel = rule.routes?.length ? scope.join(',') : '*';

    if (rule.type === 'editable-text' && inventory.profile !== 'emdash') {
      results.push({
        id: rule.id,
        type: rule.type,
        route: routeLabel,
        routes: scope,
        source: rule.source,
        status: /** @type {'skipped'} */ ('skipped'),
        passed: true,
        observed: 0,
        failures: [],
        detail: `skipped: profile "${inventory.profile}" is static (data-emdash-ref applies only to emdash)`,
      });
      continue;
    }

    const observed = rendered.filter((item) => scope.includes(item.route));
    if (observed.length === 0) {
      const msg = `vacuous: evaluated against 0 rendered routes (scope: ${scope.join(', ')}; fix route errors above first)`;
      results.push(makeResult(rule, routeLabel, scope, false, 0, [msg], msg));
      continue;
    }

    if (rule.type === 'required-text') {
      results.push(evalRequiredText(rule, routeLabel, scope, observed));
    } else if (rule.type === 'forbidden-text') {
      results.push(evalForbiddenText(rule, routeLabel, scope, observed));
    } else if (rule.type === 'required-link') {
      results.push(evalRequiredLink(rule, routeLabel, scope, observed));
    } else if (rule.type === 'links-resolve') {
      results.push(await evalLinksResolve(rule, routeLabel, scope, observed, observations, context.resolveLink));
    } else if (rule.type === 'forbidden-host') {
      results.push(evalForbiddenHost(rule, routeLabel, scope, observed));
    } else if (rule.type === 'editable-text') {
      results.push(evalEditableText(rule, routeLabel, scope, observed));
    }
  }

  return results;
}

function evalRequiredText(rule, routeLabel, scope, observed) {
  /** @type {string[]} */
  const failures = [];
  for (const item of observed) {
    const haystack = item.text.toLowerCase();
    for (const phrase of rule.text ?? []) {
      if (!haystack.includes(phrase.toLowerCase())) {
        failures.push(`"${phrase}" missing on ${item.route} (render it in page copy or readable attributes)`);
      }
    }
  }
  const detail = failures.length === 0
    ? `verified ${rule.text?.length ?? 0} required text item(s) across ${observed.length} route(s)`
    : failures.join('; ');
  return makeResult(rule, routeLabel, scope, failures.length === 0, observed.length, failures, detail);
}

function evalForbiddenText(rule, routeLabel, scope, observed) {
  /** @type {string[]} */
  const failures = [];
  for (const item of observed) {
    for (const phrase of rule.text ?? []) {
      const index = findWholeWord(item.text, phrase);
      if (index >= 0) {
        const start = Math.max(0, index - 30);
        const end = Math.min(item.text.length, index + phrase.length + 30);
        const excerpt = `${start > 0 ? '...' : ''}${item.text.slice(start, end)}${end < item.text.length ? '...' : ''}`;
        failures.push(`"${phrase}" found on ${item.route}: "${excerpt}" (remove or replace forbidden text)`);
      }
    }
  }
  const detail = failures.length === 0
    ? `no forbidden phrases on ${observed.length} route(s)`
    : failures.join('; ');
  return makeResult(rule, routeLabel, scope, failures.length === 0, observed.length, failures, detail);
}

function evalRequiredLink(rule, routeLabel, scope, observed) {
  const failures = [];
  for (const item of observed) {
    const target = linkTarget(rule.href ?? '', item.baseUrl || 'http://localhost/', item.url || 'http://localhost/', false);
    const matched = Boolean(
      target &&
      item.links.some((href) => linkTarget(href, item.baseUrl || 'http://localhost/', item.url || 'http://localhost/', false) === target)
    );
    if (!matched) {
      failures.push(`no <a href="${rule.href}"> rendered on ${item.route} (${item.links.length} links checked; add the required link)`);
    }
  }
  const detail = failures.length === 0
    ? `<a href="${rule.href}"> present on ${observed.length} route(s)`
    : failures.join('; ');
  return makeResult(rule, routeLabel, scope, failures.length === 0, observed.length, failures, detail);
}

async function evalLinksResolve(rule, routeLabel, scope, observed, allObservations, resolveLink) {
  const allow = (rule.allow ?? []).map(normalizePath);
  /** @type {Map<string, { target: string, fullUrl: string, refs: { route: string, href: string }[] }>} */
  const targets = new Map();
  let totalInternal = 0;

  for (const item of observed) {
    const base = item.baseUrl || 'http://localhost/';
    const doc = item.url || 'http://localhost/';
    for (const href of item.links) {
      const resolved = resolveInternalTarget(href, base, doc);
      if (!resolved) continue;
      totalInternal += 1;
      const existing = targets.get(resolved.target);
      if (existing) existing.refs.push({ route: item.route, href });
      else targets.set(resolved.target, { target: resolved.target, fullUrl: resolved.fullUrl, refs: [{ route: item.route, href }] });
    }
  }

  if (totalInternal === 0) {
    const msg = `vacuous: 0 internal <a href> links collected across ${observed.length} route(s); verify navigation rendered`;
    return makeResult(rule, routeLabel, scope, false, observed.length, [msg], msg);
  }

  if (targets.size > MAX_LINKS_CHECKED) {
    const msg = `${targets.size} unique internal targets exceed the bound of ${MAX_LINKS_CHECKED}; split routes or narrow scope`;
    return makeResult(rule, routeLabel, scope, false, observed.length, [msg], msg);
  }

  /** @type {string[]} */
  const failures = [];
  const obsByRoute = new Map(allObservations.map((obs) => [obs.route, obs]));

  for (const entry of targets.values()) {
    const sample = entry.refs[0];
    if (allow.some((prefix) => entry.target === prefix || entry.target.startsWith(`${prefix}/`))) {
      // Allowed prefix still fails if we actually observed a 4xx/5xx or error on that route.
      const obs = obsByRoute.get(entry.target);
      if (obs && !obs.passed) {
        failures.push(`${sample.href} on ${sample.route} failed (${obs.reason})`);
      }
      continue;
    }

    if (resolveLink) {
      const check = await resolveLink(entry.target, entry.fullUrl);
      if (!check.ok) {
        failures.push(`${sample.href} on ${sample.route} failed to resolve (${check.reason ?? `HTTP ${check.status ?? 'error'}`})`);
      }
    } else {
      const obs = obsByRoute.get(entry.target);
      if (!obs) {
        failures.push(`${sample.href} on ${sample.route} is not in observed routes (add to inventory or pass --base-url)`);
      } else if (!obs.passed) {
        failures.push(`${sample.href} on ${sample.route} failed (${obs.reason})`);
      }
    }
  }

  const detail = failures.length === 0
    ? `${totalInternal} internal link(s) across ${targets.size} target(s) resolved non-4xx/5xx`
    : failures.join('; ');
  return makeResult(rule, routeLabel, scope, failures.length === 0, observed.length, failures, detail);
}

function evalForbiddenHost(rule, routeLabel, scope, observed) {
  const hosts = rule.hosts ?? [];
  /** @type {string[]} */
  const failures = [];
  let stylesheetsRead = 0;

  for (const item of observed) {
    const sheets = item.styleSheets ?? [];
    for (const sheet of sheets) {
      if (sheet.css === null) {
        failures.push(`stylesheet ${sheet.url} on ${item.route} unreadable (${sheet.error ?? 'fetch/read failed'})`);
      } else {
        stylesheetsRead += 1;
      }
    }

    const htmlWithoutAnchors = stripAnchorOpenTags(item.html ?? '');
    const corpus = [htmlWithoutAnchors, ...sheets.map((sheet) => sheet.css ?? '')].join('\n');
    for (const url of uniqueArray(extractUrlsFromText(corpus))) {
      const host = url.replace(/^(?:https?:)?\/\//i, '').split(/[/:?#]/)[0].toLowerCase();
      const matched = hosts.find((entry) => host === entry || host.endsWith(`.${entry}`));
      if (matched) {
        failures.push(`${url} on ${item.route} references forbidden host "${matched}" (migrate asset locally)`);
      }
    }
  }

  const detail = failures.length === 0
    ? `0 forbidden host references (${stylesheetsRead} stylesheet(s) scanned)`
    : failures.join('; ');
  return makeResult(rule, routeLabel, scope, failures.length === 0, observed.length, failures, detail);
}

function evalEditableText(rule, routeLabel, scope, observed) {
  /** @type {string[]} */
  const failures = [];
  let matchedCount = 0;
  let editableNodeTotal = 0;

  for (const item of observed) {
    const parsed = extractEditableText(item.html ?? '');
    editableNodeTotal += parsed.editableNodeCount;

    if (!parsed.marked) {
      failures.push(`no data-emdash-ref elements found on ${item.route} (bind content with EmDash edit proxies or RichText)`);
      continue;
    }

    if (rule.text && rule.text.length > 0) {
      const lowerBlocks = parsed.editableBlocks.map((b) => b.toLowerCase());
      const lowerVisible = item.text.toLowerCase();
      for (const phrase of rule.text) {
        const needle = phrase.toLowerCase();
        if (lowerBlocks.some((block) => block.includes(needle))) {
          matchedCount += 1;
        } else if (lowerVisible.includes(needle)) {
          failures.push(`"${phrase}" on ${item.route} is rendered outside any data-emdash-ref element (wrap with an EmDash edit proxy)`);
        } else {
          failures.push(`"${phrase}" missing on ${item.route} (expected inside a data-emdash-ref element)`);
        }
      }
    } else {
      const allow = new Set((rule.allow ?? []).map(normalizeText));
      for (const text of uniqueArray(parsed.typedNodes)) {
        if (!allow.has(normalizeText(text))) {
          failures.push(`"${text}" on ${item.route} is not inside a data-emdash-ref element (move to CMS or add to allow)`);
        }
      }
    }
  }

  const detail = failures.length === 0
    ? rule.text?.length
      ? `${matchedCount} editable text match(es) inside data-emdash-ref across ${observed.length} route(s)`
      : `${editableNodeTotal} editable text node(s) verified across ${observed.length} route(s)`
    : failures.join('; ');
  return makeResult(rule, routeLabel, scope, failures.length === 0, observed.length, failures, detail);
}

/** @param {string} href @param {string} baseUrl @param {string} documentUrl */
function resolveInternalTarget(href, baseUrl, documentUrl) {
  try {
    const parsed = new URL(href, baseUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.origin !== new URL(documentUrl).origin) return null;
    return { target: normalizePath(parsed.pathname), fullUrl: parsed.href };
  } catch {
    return null;
  }
}

/** @param {string} href @param {string} baseUrl @param {string} documentUrl @param {boolean} internalOnly */
export function linkTarget(href, baseUrl, documentUrl, internalOnly = true) {
  const trimmed = href.trim();
  if (!trimmed || /^(?:javascript|data|vbscript):/i.test(trimmed)) return null;
  if (!internalOnly && /^(?:mailto|tel):/i.test(trimmed)) return trimmed.toLowerCase();
  try {
    const parsed = new URL(trimmed, baseUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.origin !== new URL(documentUrl).origin) {
      return internalOnly ? null : `${parsed.origin}${normalizePath(parsed.pathname)}`;
    }
    return normalizePath(parsed.pathname);
  } catch {
    return null;
  }
}

/** @param {string} text */
export function extractUrlsFromText(text) {
  const matches = [
    ...text.matchAll(
      /(?:https?:\\?\/\\?\/[a-z0-9.-]+(?::\d+)?|\\?\/\\?\/[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?)(?:\\?\/[^\s"'<>()\\;,]*)*/gi
    ),
  ];
  return matches.map(([raw]) => raw.replaceAll('\\/', '/').replace(/\\+$/, ''));
}

export function makeResult(rule, routeLabel, scope, passed, observed, failures, detail) {
  return {
    id: rule.id,
    type: rule.type,
    route: routeLabel,
    routes: scope,
    source: rule.source,
    status: /** @type {'passed' | 'failed'} */ (passed ? 'passed' : 'failed'),
    passed,
    observed,
    failures,
    detail: normalizeText(detail),
  };
}

/** @param {string} value */
export function decodeEntities(value) {
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(
      /&(amp|lt|gt|quot|apos|nbsp);/gi,
      (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[name.toLowerCase()] ?? _
    );
}

/** @param {unknown} value @returns {string[]} */
export function toTextList(value) {
  const list = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
  return list.every(isNonEmptyString) ? list.map((item) => item.trim()) : [];
}

/** @param {string} value */
export function normalizeText(value) {
  return value.replace(/\s+/g, ' ').trim();
}

/** @template T @param {T[]} items */
export function uniqueArray(items) {
  return [...new Set(items)];
}

/** @param {unknown} value @returns {value is string} */
export function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
export function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** @param {unknown} error */
