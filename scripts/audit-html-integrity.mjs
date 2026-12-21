import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { anchorExempt, scanHTML } from './html-tags.mjs';
import { snapshotSSR } from './snapshot-ssr.mjs';
import { scanDirectoryForLeaks } from './leak-check.mjs';
import { definedCustomProperties, inspectBuiltCssCustomProperties } from './css-contracts.mjs';
export { scanHTML } from './html-tags.mjs';

const origin = 'https://artifact.invalid';
const PREVIEW_HOST_SUFFIXES = ['.workers.dev', '.pages.dev'];

const httpURL = value => {
  try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password && !/\s/.test(value); }
  catch { return false; }
};
const configSiteOrigins = dir => {
  const found = [];
  if (!dir) return found;
  for (const name of ['astro.config.mjs', 'astro.config.mts', 'astro.config.ts', 'astro.config.js']) {
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) continue;
    try {
      const source = fs.readFileSync(file, 'utf8');
      for (const match of source.matchAll(/\bsite\s*:\s*(['"])(https?:\/\/[^'"\s]+)\1/g)) {
        if (httpURL(match[2])) found.push(match[2]);
      }
    } catch {}
    break;
  }
  return found;
};
const isEditorialAbsoluteLink = (href, origins, hosts, canonicalOrigin = null, fallbackProtocol = 'https:', snapshotOrigin = null) => {
  if (!/^(?:https?:)?\/\//i.test(href)) return null;
  try {
    const abs = new URL(href.startsWith('//') ? `${fallbackProtocol}${href}` : href);
    if (!['http:', 'https:'].includes(abs.protocol) || abs.username || abs.password || /\s/.test(href)) return null;
    const host = abs.hostname.toLowerCase();
    const hostPort = abs.host.toLowerCase();
    const isPreview = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]' || PREVIEW_HOST_SUFFIXES.some(suffix => host.endsWith(suffix));
    const matchesCanonical = canonicalOrigin && (
      abs.origin === canonicalOrigin.origin ||
      hostPort === canonicalOrigin.host.toLowerCase() ||
      host === canonicalOrigin.hostname.toLowerCase()
    );
    const isOwnSite = matchesCanonical || origins.has(abs.origin) || hosts.has(hostPort) || hosts.has(host);
    if (snapshotOrigin && abs.origin === snapshotOrigin && !isOwnSite) return null;
    return isPreview || isOwnSite ? abs : null;
  } catch {
    return null;
  }
};
const schemaContext = value => typeof value === 'string' && /^https?:\/\/schema\.org\/?$/.test(value);
function schemaValid(value, inherited = false) {
  if (Array.isArray(value)) return value.length > 0 && value.every(node => schemaValid(node, inherited));
  if (!value || typeof value !== 'object') return false;
  const context = inherited || schemaContext(value['@context']) || (value['@context'] && typeof value['@context'] === 'object' && schemaContext(value['@context']['@vocab']));
  if (!context) return false;
  if (value['@graph']) return schemaValid(value['@graph'], true);
  const types = Array.isArray(value['@type']) ? value['@type'] : [value['@type']];
  return types.length > 0 && types.every(type => typeof type === 'string' && /^(?:https?:\/\/schema\.org\/)?[A-Za-z][\w]*$/.test(type));
}

const leaked = relative => relative.split('/').some(part => /^(?:_styleguide|_form-recovery)(?:[._-]|$)|^(?:__fixtures__|fixtures?|tests?|__tests__|dev-fixtures)(?:\.|$)/i.test(part)) || /\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(relative);

// Count document-level <title> tags while skipping inline <svg><title> elements, comments,
// raw-text elements, quiet containers (including nested ones), and quoted tag attributes.
function countDocumentTitles(html) {
  const RAW_SKIP = new Set(['script', 'style', 'textarea']);
  const QUIET_SKIP = new Set(['template', 'noscript', 'code', 'pre']);
  const pattern = /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<(\/?)([a-z][\w:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  let count = 0;
  let svgDepth = 0;
  let match;
  while ((match = pattern.exec(html))) {
    if (!match[2]) continue;
    const isClose = match[1] === '/';
    const tag = match[2].toLowerCase();
    const selfClose = /\/\s*$/.test(match[3]);
    if (!isClose && RAW_SKIP.has(tag)) {
      const closing = new RegExp(`</${tag}\\s*>`, 'gi');
      closing.lastIndex = pattern.lastIndex;
      const end = closing.exec(html);
      pattern.lastIndex = end ? closing.lastIndex : html.length;
      continue;
    }
    if (!isClose && QUIET_SKIP.has(tag) && !selfClose) {
      const boundary = new RegExp(`<(\\/?)${tag}\\b((?:[^>"']|"[^"]*"|'[^']*')*)>`, 'gi');
      boundary.lastIndex = pattern.lastIndex;
      let depth = 1;
      let next;
      while ((next = boundary.exec(html))) {
        if (next[1]) depth -= 1;
        else if (!/\/\s*$/.test(next[2])) depth += 1;
        if (depth === 0) break;
      }
      pattern.lastIndex = next ? boundary.lastIndex : html.length;
      continue;
    }
    if (tag === 'svg') {
      if (isClose) svgDepth = Math.max(0, svgDepth - 1);
      else if (!selfClose) svgDepth += 1;
    } else if (tag === 'title' && !isClose && svgDepth === 0) {
      count += 1;
      const closing = /<\/title\s*>/gi;
      closing.lastIndex = pattern.lastIndex;
      const end = closing.exec(html);
      pattern.lastIndex = end ? closing.lastIndex : html.length;
    }
  }
  return count;
}

/** Offline HTML validation, including URL/status maps from captured responses. */
export function auditHTMLIntegrity(directory = 'dist', { assetRoot, siteUrl, origins, cwd } = {}) {
  const start = performance.now(), root = path.resolve(directory), files = new Set(), errors = [], pages = new Map();
  const resources = new Map(), pageURLs = new Map();
  const fail = (file, rule, message) => errors.push({ file: pageURLs.get(file) ?? file, rule, message });
  const configuredOrigins = new Set(), configuredHosts = new Set();
  const addSiteOrigin = raw => {
    if (!httpURL(raw)) return;
    const parsed = new URL(raw);
    configuredOrigins.add(parsed.origin);
    configuredHosts.add(parsed.host.toLowerCase());
    configuredHosts.add(parsed.hostname.toLowerCase());
  };
  addSiteOrigin(siteUrl);
  for (const item of origins ?? []) addSiteOrigin(item);
  addSiteOrigin(process.env.SITE_URL);
  for (const found of configSiteOrigins(cwd ?? path.dirname(root))) addSiteOrigin(found);
  if (!fs.statSync(root).isDirectory()) throw new Error('HTML audit requires a build directory');
  const client = fs.existsSync(path.join(root, 'client')) ? path.join(root, 'client') : root;
  const walk = (dir, prefix = '') => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const relative = prefix + entry.name;
      if (entry.isSymbolicLink()) { fail(relative, 'artifact', 'Symlink cannot be audited offline'); continue; }
      if (leaked(relative)) fail(relative, 'leak', 'Developer fixture or test emitted in release');
      if (entry.isDirectory()) walk(path.join(dir, entry.name), relative + '/');
      else files.add(relative);
    }
  };
  // Include server output in the leak check, but never treat it as public files.
  walk(root);
  if (client !== root) {
    const publicFiles = [...files].filter(file => file.startsWith('client/')).map(file => file.slice(7));
    files.clear(); for (const file of publicFiles) files.add(file);
  }
  const markerFile = path.join(root, '.starter-build.json');
  if (fs.existsSync(markerFile)) {
    const marker = JSON.parse(fs.readFileSync(markerFile, 'utf8'));
    if (marker.profile !== 'release' || marker.deployable !== true) fail('.starter-build.json', 'leak', 'Fixture or nondeployable artifact');
  }
  const routeFile = path.join(root, '.starter-routes.json');
  let runtimeRoutes = 0;
  if (fs.existsSync(routeFile)) {
    for (const route of JSON.parse(fs.readFileSync(routeFile, 'utf8'))) {
      if (leaked(route.route.replace(/^\//, ''))) fail(route.route, 'leak', 'Developer route emitted in release manifest');
      if (!route.prerender) runtimeRoutes++;
    }
  }
  const snapshotFile = path.join(root, '.ssr-snapshot.json');
  let snapshot;
  if (fs.existsSync(snapshotFile)) {
    snapshot = JSON.parse(fs.readFileSync(snapshotFile, 'utf8'));
    if (snapshot.version !== 1 || !httpURL(snapshot.origin) || !Array.isArray(snapshot.resources)) throw Error('Invalid SSR snapshot manifest');
    for (const resource of snapshot.resources) {
      if (typeof resource.url !== 'string' || !resource.url.startsWith('/') || resource.url.startsWith('//') || resources.has(resource.url) || !Number.isInteger(resource.status)) throw Error('Invalid SSR resource');
      if (resource.file) {
        if (!/^page-\d+\.html$/.test(resource.file) || !files.has(resource.file)) throw Error('Missing or unsafe SSR snapshot HTML file');
        pageURLs.set(resource.file, resource.url);
      }
      resources.set(resource.url, resource);
    }
  }
  for (const file of files) if (/\.html?$/i.test(file)) {
    const html = fs.readFileSync(path.join(client, file), 'utf8');
    const tags = scanHTML(html);
    const anchors = new Set();
    for (const { name, attrs } of tags) {
      if (attrs.id) anchors.add(attrs.id);
      if (name === 'a' && attrs.name) anchors.add(attrs.name);
    }
    pages.set(file, { html, tags, anchors });
  }
  const routeFor = file => '/' + file.replace(/index\.html?$/i, '');
  const resolveTarget = relative => {
    if (files.has(relative)) return relative;
    const dirIndex = relative.replace(/\/$/, '') + '/index.html';
    if (files.has(dirIndex)) return dirIndex;
    const htmlFile = relative + '.html';
    if (files.has(htmlFile)) return htmlFile;
    return relative === '' && files.has('index.html') ? 'index.html' : null;
  };
  for (const [file, { html, tags }] of pages) {
    let canonical = null, baseTag = null;
    let descriptionCount = 0, canonicalCount = 0, robotsCount = 0;
    const titleCount = countDocumentTitles(html);
    for (const t of tags) {
      if (t.name === 'link' && t.attrs.rel?.toLowerCase().split(/\s+/).includes('canonical')) {
        canonicalCount += 1;
        if (!canonical) canonical = t;
      } else if (!baseTag && t.name === 'base' && t.attrs.href !== undefined) baseTag = t;
      else if (t.name === 'meta') {
        const metaName = t.attrs.name?.toLowerCase();
        if (metaName === 'description') descriptionCount += 1;
        else if (metaName === 'robots') robotsCount += 1;
      }
    }
    if (titleCount > 1) fail(file, 'duplicate-title', `Page defines ${titleCount} <title> elements; keep exactly one`);
    if (descriptionCount > 1) fail(file, 'duplicate-description', `Page defines ${descriptionCount} <meta name="description"> tags; keep at most one`);
    if (canonicalCount > 1) fail(file, 'duplicate-canonical', `Page defines ${canonicalCount} <link rel="canonical"> tags; keep at most one`);
    if (robotsCount > 1) fail(file, 'duplicate-robots', `Page defines ${robotsCount} <meta name="robots"> tags; merge directives into one tag`);
    const canonicalOrigin = canonical && httpURL(canonical.attrs.href) ? new URL(canonical.attrs.href) : null;
    const pageOrigin = canonicalOrigin ? canonicalOrigin.origin : snapshot?.origin ?? origin;
    let base = new URL(pageURLs.get(file) ?? routeFor(file), pageOrigin);
    if (baseTag) { try { base = new URL(baseTag.attrs.href, base); } catch { fail(file, 'link', 'Invalid base href'); } }
    for (const { name, attrs, body } of tags) {
      if (name === 'a' && attrs.href !== undefined) {
        const href = attrs.href.trim();
        const absoluteInternal = isEditorialAbsoluteLink(href, configuredOrigins, configuredHosts, canonicalOrigin, base.protocol, snapshot?.origin ?? null);
        if (absoluteInternal) {
          const relativePath = (absoluteInternal.pathname || '/') + absoluteInternal.search + absoluteInternal.hash;
          fail(file, 'editorial-absolute-link', `Internal link uses an absolute URL (${href}); use root-relative ${relativePath}`);
        }
        try {
          const url = new URL(href, base);
          if (!['http:', 'https:'].includes(url.protocol) || ![pageOrigin, snapshot?.origin].includes(url.origin)) continue;
          if (snapshot) {
            if ((href === '' || href.startsWith('#')) && url.pathname + url.search === pageURLs.get(file)) {
              const frag = url.hash ? decodeURIComponent(url.hash.slice(1)) : '';
              if (frag && !anchorExempt(frag) && !pages.get(file).anchors.has(frag)) fail(file, 'anchor', `Missing anchor: ${href}`);
              continue;
            }
            let key = url.pathname + url.search, hash = url.hash;
            const visited = new Set();
            while (resources.get(key)?.redirect) {
              if (visited.has(key)) throw Error('Redirect loop');
              if (Object.hasOwn(resources.get(key), 'fragment')) hash = resources.get(key).fragment;
              visited.add(key); key = resources.get(key).redirect;
            }
            const resource = resources.get(key);
            if (!resource || resource.status < 200 || resource.status >= 300) { fail(file, 'link', `Broken internal destination: ${href} (HTTP ${resource?.status ?? 'not captured'})`); continue; }
            const frag = hash ? decodeURIComponent(hash.slice(1)) : '';
            if (frag && !anchorExempt(frag) && resource.file && !pages.get(resource.file)?.anchors.has(frag)) fail(file, 'anchor', `Missing anchor: ${href}`);
            continue;
          }
          const relative = decodeURIComponent(url.pathname).replace(/^\//, '');
          if (relative.split('/').includes('..') || relative.includes('\\') || relative.includes('\0')) throw Error('Unsafe path');
          const target = resolveTarget(relative);
          if (!target) { fail(file, 'link', `Missing internal destination: ${href}`); continue; }
          // A directory page linked without its slash costs a redirect: Cloudflare static assets answer
          // /about with a 307 to /about/, and Search Console reports the page as "Page with redirect".
          if (relative !== '' && !relative.endsWith('/') && target === relative + '/index.html') fail(file, 'link-slash', `Link without its trailing slash: ${href} (the page is ${target}; static hosts redirect it)`);
          const frag = url.hash ? decodeURIComponent(url.hash.slice(1)) : '';
          if (frag && !anchorExempt(frag) && pages.has(target) && !pages.get(target).anchors.has(frag)) fail(file, 'anchor', `Missing anchor: ${href}`);
        } catch { fail(file, 'link', `Invalid internal URL: ${href}`); }
      }
      if (name === 'img') {
        if (attrs.alt === undefined) fail(file, 'image-alt', 'Image requires an alt attribute; use alt="" for decorative images');
        else if (attrs.alt !== '' && !attrs.alt.trim()) fail(file, 'image-alt', 'Informative image alt text cannot contain only whitespace');
        const dimensions = /^\d+(?:\.\d+)?$/.test(attrs.width ?? '') && Number(attrs.width) > 0 && /^\d+(?:\.\d+)?$/.test(attrs.height ?? '') && Number(attrs.height) > 0;
        const ratio = attrs.style?.match(/(?:^|;)\s*aspect-ratio\s*:\s*(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?\s*(?:;|$)/i);
        if (!dimensions && !(ratio && Number(ratio[1]) > 0 && Number(ratio[2] ?? 1) > 0)) fail(file, 'image-dimensions', 'Image requires positive width/height or inline aspect-ratio');
      }
      if (name === 'script' && attrs.type?.toLowerCase().trim() === 'application/ld+json') {
        try { if (!schemaValid(JSON.parse(body))) fail(file, 'json-ld', 'Schema.org JSON-LD requires @context and @type (or a typed @graph)'); }
        catch { fail(file, 'json-ld', 'Malformed JSON-LD'); }
      }
      if (name === 'link' && attrs.rel?.toLowerCase().split(/\s+/).includes('canonical')) {
        if (!httpURL(attrs.href) || new URL(attrs.href).hash) fail(file, 'canonical', 'Canonical must be an absolute HTTP(S) URL without fragment');
      }
      if (name === 'meta' && /^og:/i.test(attrs.property ?? '')) {
        if (!/^og:[a-z_]+(?::[a-z_]+)*$/i.test(attrs.property) || !attrs.content?.trim()) fail(file, 'opengraph', 'OpenGraph property/content is invalid');
        else if (/^og:(?:url|image|video|audio)(?::(?:url|secure_url))?$/.test(attrs.property) && !httpURL(attrs.content)) fail(file, 'opengraph', 'OpenGraph URL must be absolute HTTP(S)');
      }
      if (name === 'meta' && /^twitter:image(?::src)?$/i.test(attrs.name ?? attrs.property ?? '')) {
        if (!attrs.content?.trim() || !httpURL(attrs.content)) fail(file, 'twitter-card', 'Twitter image URL must be absolute HTTP(S)');
      }
    }
  }
  if (files.has('llms.txt') && !snapshot) {
    const llms = fs.readFileSync(path.join(client, 'llms.txt'), 'utf8');
    const baseOrigin = snapshot?.origin ?? origin;
    for (const match of llms.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)) {
      const raw = match[1];
      let url;
      try { url = new URL(raw, baseOrigin); } catch { fail('llms.txt', 'llms-link', `Invalid URL in llms.txt: ${raw}`); continue; }
      if (!['http:', 'https:'].includes(url.protocol)) continue;
      const relative = decodeURIComponent(url.pathname).replace(/^\//, '');
      if (relative.split('/').includes('..') || relative.includes('\\') || relative.includes('\0')) continue;
      const target = [relative, relative.replace(/\/$/, '') + '/index.html', relative + '.html'].find(candidate => files.has(candidate)) ?? (relative === '' && files.has('index.html') ? 'index.html' : null);
      if (!target) fail('llms.txt', 'llms-link', `Broken link in llms.txt: ${raw}`);
    }
  }
  for (const leak of scanDirectoryForLeaks(client, { checkLoopbackOrigin: !snapshot && pages.size > 0 })) {
    fail(leak.file, leak.rule, leak.message);
  }
  if (pages.size > 0) {
    const cssRoot = assetRoot ? path.resolve(assetRoot) : client;
    const cssEntries = [];
    const runtimeTexts = [];
    const seenAssets = new Set();
    const resolveLocalAsset = (raw, base) => {
      if (!raw) return null;
      try {
        const url = new URL(raw, base);
        if (url.origin !== base.origin) return null;
        const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '');
        if (!relative || relative.split('/').includes('..') || relative.includes('\\') || relative.includes('\0')) return null;
        const full = path.resolve(cssRoot, relative);
        const rel = path.relative(cssRoot, full);
        if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
        if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
        return { relative: rel.replaceAll('\\', '/'), full };
      } catch {
        return null;
      }
    };
    for (const [file, { html, tags }] of pages) {
      runtimeTexts.push(html);
      let base;
      const pageBase = () => {
        if (!base) {
          const canonical = tags.find(t => t.name === 'link' && t.attrs.rel?.toLowerCase().split(/\s+/).includes('canonical'));
          const pageOrigin = canonical && httpURL(canonical.attrs.href) ? new URL(canonical.attrs.href).origin : snapshot?.origin ?? origin;
          base = new URL(pageURLs.get(file) ?? routeFor(file), pageOrigin);
        }
        return base;
      };
      for (const tag of tags) {
        if (tag.name === 'style' && tag.body) {
          cssEntries.push({ file, css: tag.body });
        } else if (tag.name === 'link' && tag.attrs.rel?.toLowerCase().split(/\s+/).includes('stylesheet')) {
          const asset = resolveLocalAsset(tag.attrs.href, pageBase());
          if (asset && !seenAssets.has(`css:${asset.relative}`)) {
            seenAssets.add(`css:${asset.relative}`);
            cssEntries.push({ file: asset.relative, css: fs.readFileSync(asset.full, 'utf8') });
          }
        } else if (tag.name === 'script' && tag.attrs.src) {
          const asset = resolveLocalAsset(tag.attrs.src, pageBase());
          if (asset && !seenAssets.has(`js:${asset.relative}`)) {
            seenAssets.add(`js:${asset.relative}`);
            runtimeTexts.push(fs.readFileSync(asset.full, 'utf8'));
          }
        }
      }
    }
    if (cssEntries.length) {
      const definedExternal = definedCustomProperties(runtimeTexts);
      for (const issue of inspectBuiltCssCustomProperties(cssEntries, { definedExternal })) {
        fail(issue.file, issue.rule, issue.message);
      }
    }
  }
  return { valid: errors.length === 0, htmlFiles: pages.size, runtimeRoutes, durationMs: performance.now() - start, errors };
}

/** Static artifacts stay offline; Node SSR artifacts capture real public HTML. */
export async function auditBuildIntegrity(directory = 'dist', options = {}) {
  const started = performance.now();
  const cwd = options.cwd ?? process.cwd();
  const artifact = path.resolve(cwd, directory);
  const siteOptions = { cwd, siteUrl: options.siteUrl, origins: options.origins };
  const report = auditHTMLIntegrity(artifact, siteOptions);
  if (!report.valid || report.htmlFiles) return report;
  if (!fs.existsSync(path.join(artifact, 'server/entry.mjs'))) throw Error('No emitted HTML or Node SSR entrypoint to audit');
  const capture = await snapshotSSR({ ...options, directory: artifact });
  const assetRoot = fs.existsSync(path.join(artifact, 'client')) ? path.join(artifact, 'client') : artifact;
  const rendered = auditHTMLIntegrity(capture.directory, { ...siteOptions, assetRoot });
  return { ...rendered, runtimeRoutes: report.runtimeRoutes, ssr: capture, durationMs: performance.now() - started };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const options = { routes: [] };
    let directory, routeSeen = false;
    for (let index = 2; index < process.argv.length; index++) {
      const flag = process.argv[index], value = process.argv[index + 1];
      if (flag === '--route' && value && !value.startsWith('--')) { options.routes.push(value); routeSeen = true; index++; }
      else if (flag === '--timeout-ms' && value && /^\d+$/.test(value) && options.timeoutMs === undefined) { options.timeoutMs = Number(value); index++; }
      else if (flag === '--max-resources' && value && /^\d+$/.test(value) && options.maxResources === undefined) { options.maxResources = Number(value); index++; }
      else if (flag === '--query-link-mode' && ['crawl', 'status-only'].includes(value) && options.queryLinkMode === undefined) { options.queryLinkMode = value; index++; }
      else if (flag === '--site' && value && httpURL(value) && options.siteUrl === undefined) { options.siteUrl = value; index++; }
      else if (!directory && !flag.startsWith('-')) directory = flag;
      else throw Error('Usage: node scripts/audit-html-integrity.mjs [dist] [--route <path>] [--timeout-ms <1-10000>] [--max-resources <2-512>] [--query-link-mode crawl|status-only] [--site <url>]');
    }
    if (!routeSeen) options.routes = ['/'];
    if (options.maxResources !== undefined && (!Number.isSafeInteger(options.maxResources) || options.maxResources < 2 || options.maxResources > 512)) throw Error('SSR resource budget must be an integer between 2 and 512');
    const report = await auditBuildIntegrity(directory, options);
    for (const error of report.errors) console.error(`${error.file} [${error.rule}] ${error.message}`);
    console.log(`HTML integrity: ${report.valid ? 'PASS' : 'FAIL'}; ${report.htmlFiles} HTML files; ${report.durationMs.toFixed(1)}ms.`);
    if (report.ssr) console.log(`SSR capture: ${report.ssr.resources} public responses; snapshots: ${report.ssr.directory}. Representative linked routes only; ${report.runtimeRoutes} runtime route patterns in the build.`);
    process.exitCode = report.valid ? 0 : 1;
  } catch (error) { console.error(`HTML integrity: ${error.message}`); process.exitCode = 1; }
}
