// Git-backed agency pattern packs CLI: discover, plan, install, update, detach, and remove
// reusable token-bound Astro components, EmDash blockType JSON snippets, and styleguide fixtures
// across client sites without any external cloud dependency.
//
//   npm run patterns:sync -- --list --source <pack-dir> [--json]
//   npm run patterns:sync -- --plan --source <pack-dir> [--site <dir>] [--json]
//   npm run patterns:sync -- --add <slug> --source <pack-dir> [--site <dir>] [--mode synced|detached] [--apply] [--force] [--json]
//   npm run patterns:sync -- --update [--slug <slug>] --source <pack-dir> [--site <dir>] [--apply] [--force] [--json]
//   npm run patterns:sync -- --detach <slug> [--site <dir>] [--apply] [--json]
//   npm run patterns:sync -- --remove <slug> [--site <dir>] [--delete-files] [--apply] [--force] [--json]
//
// Dry-run by default: pass --apply to write files or update baseline-patterns.json.
// Self-contained (Node built-ins only) so it runs identically on EmDash, static, and static-sveltia sites.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const LEDGER_FILE = 'baseline-patterns.json';
export const LEDGER_SCHEMA_VERSION = 1;
export const SUPPORTED_PLATFORMS = Object.freeze(['emdash', 'static']);
export const OWNERSHIP_MODES = Object.freeze(['synced', 'detached']);
const INCOMING_DIR = '.baseline/pattern-incoming';
const BACKUP_DIR = '.baseline/pattern-backups';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const SHA256_RE = /^[a-f0-9]{64}$/;
const CSS_TOKEN_RE = /^--[a-zA-Z0-9_-]+$/;
const SKIP_SCAN_DIRS = new Set(['.git', 'node_modules', '.baseline', 'dist', 'audit']);

/** Compute SHA-256 of LF-normalized UTF-8 text (or raw bytes for binary payloads). */
export function hashNormalizedBytes(bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes, 'utf8');
  let normalized = buffer;
  if (!buffer.includes(0)) {
    try {
      const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(buffer);
      normalized = Buffer.from(text.replaceAll('\r\n', '\n'), 'utf8');
    } catch {
      normalized = buffer;
    }
  }
  return createHash('sha256').update(normalized).digest('hex');
}

function isWithin(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/** Validate a relative POSIX path against traversal, absolute paths, drive letters, and control bytes. */
export function assertSafeRelativePath(relative, label = 'path') {
  if (typeof relative !== 'string' || !relative.length) {
    throw new Error(`Invalid ${label}: must be a non-empty relative path`);
  }
  if (relative.includes('\0') || relative.includes('\\') || relative.includes(':')) {
    throw new Error(`Unsafe ${label} "${relative}": backslashes, drive letters, and null bytes are not allowed`);
  }
  if (relative.startsWith('/') || path.isAbsolute(relative) || path.win32.isAbsolute(relative)) {
    throw new Error(`Unsafe ${label} "${relative}": absolute paths are not allowed`);
  }
  const segments = relative.split('/');
  if (segments.some(part => !part || part === '.' || part === '..')) {
    throw new Error(`Unsafe ${label} "${relative}": path traversal or empty segments are not allowed`);
  }
  return relative;
}

/** Reject target paths that touch VCS, dependencies, databases, secrets, or Baseline ledgers. */
export function isForbiddenTargetPath(relative) {
  const segments = relative.split('/');
  if (segments.some(part => part === '.git' || part === 'node_modules')) return true;
  if (segments.some(part => /^data\.db/i.test(part))) return true;
  if (segments.some(part => /^\.env/i.test(part))) return true;
  if (relative === LEDGER_FILE) return true;
  if (relative === '.baseline' || relative.startsWith('.baseline/')) return true;
  return false;
}

/** Resolve a relative path strictly inside rootDir, rejecting symlink hops and escapes. */
export function resolveContainedPath(rootDir, relative, label = 'path', { mustExist = false, mustBeFile = false } = {}) {
  assertSafeRelativePath(relative, label);
  const absRoot = path.resolve(rootDir);
  if (!fs.existsSync(absRoot)) {
    throw new Error(`Directory does not exist: ${rootDir}`);
  }
  if (fs.lstatSync(absRoot).isSymbolicLink()) {
    throw new Error(`Symlinked root directory is refused: ${rootDir}`);
  }
  const realRoot = fs.realpathSync(absRoot);
  const resolved = path.resolve(realRoot, relative);
  if (!isWithin(realRoot, resolved)) {
    throw new Error(`Unsafe ${label} "${relative}": escapes root directory`);
  }
  let current = realRoot;
  for (const segment of relative.split('/')) {
    current = path.join(current, segment);
    try {
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink()) {
        throw new Error(`Symlinked ${label} path is refused: ${relative}`);
      }
    } catch (error) {
      if (error.code === 'ENOENT') break;
      throw error;
    }
  }
  if (mustExist || mustBeFile) {
    if (!fs.existsSync(resolved)) {
      throw new Error(`Missing ${label} file: ${relative}`);
    }
    const stat = fs.lstatSync(resolved);
    if (stat.isSymbolicLink()) {
      throw new Error(`Symlinked ${label} path is refused: ${relative}`);
    }
    if (mustBeFile && !stat.isFile()) {
      throw new Error(`Expected regular file for ${label}: ${relative}`);
    }
    const realTarget = fs.realpathSync(resolved);
    if (!isWithin(realRoot, realTarget)) {
      throw new Error(`Unsafe ${label} "${relative}": real path escapes root directory`);
    }
  }
  return resolved;
}

function readJsonFile(filePath, label) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    throw new Error(`Unable to read ${label} (${filePath}): ${error.message}`);
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid JSON in ${label} (${filePath}): ${error.message}`);
  }
}

function atomicWriteText(filePath, content) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const temp = `${filePath}.${randomUUID()}.tmp`;
  const retry = fn => {
    for (let attempt = 0; ; attempt++) {
      try { return fn(); }
      catch (error) {
        if (attempt === 4 || !['EPERM', 'EBUSY', 'EEXIST'].includes(error.code)) throw error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10 * 2 ** attempt);
      }
    }
  };
  let fd;
  try {
    fd = fs.openSync(temp, 'wx');
    try { fs.writeFileSync(fd, content, 'utf8'); }
    finally { fs.closeSync(fd); }
    retry(() => fs.renameSync(temp, filePath));
  } finally {
    if (fd !== undefined) {
      retry(() => {
        try { fs.unlinkSync(temp); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
      });
    }
  }
}

function writeContainedBytes(siteDir, relative, bytes, label = 'target') {
  const resolved = resolveContainedPath(siteDir, relative, label);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, bytes);
  return resolved;
}

/** Detect the target site platform: 'emdash' or 'static' (static-sveltia maps to static family). */
export function detectSitePlatform(siteDir) {
  const absSite = path.resolve(siteDir);
  const pkgPath = path.join(absSite, 'package.json');
  if (fs.existsSync(pkgPath) && fs.lstatSync(pkgPath).isFile()) {
    const pkg = readJsonFile(pkgPath, 'package.json');
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    if (Object.hasOwn(deps, 'emdash')) {
      return { platform: 'emdash', profile: 'emdash' };
    }
  }
  const configPath = path.join(absSite, 'baseline.config.json');
  if (fs.existsSync(configPath) && fs.lstatSync(configPath).isFile()) {
    const cfg = readJsonFile(configPath, 'baseline.config.json');
    if (cfg.platformProfile === 'emdash') return { platform: 'emdash', profile: 'emdash' };
    if (cfg.platformProfile === 'static-sveltia') return { platform: 'static', profile: 'static-sveltia' };
    if (cfg.platformProfile === 'static') return { platform: 'static', profile: 'static' };
  }
  if (fs.existsSync(path.join(absSite, 'src', 'live.config.ts'))) {
    return { platform: 'emdash', profile: 'emdash' };
  }
  return { platform: 'static', profile: 'static' };
}

/** Extract all CSS custom property declarations from the site's src/styles/global.css (and safe local imports). */
export function extractDeclaredCssTokens(siteDir) {
  const absSite = path.resolve(siteDir);
  const tokens = new Set();
  const visited = new Set();

  function scanCss(relative) {
    if (visited.has(relative)) return;
    visited.add(relative);
    let resolved;
    try {
      resolved = resolveContainedPath(absSite, relative, 'stylesheet', { mustExist: true, mustBeFile: true });
    } catch {
      return;
    }
    const raw = fs.readFileSync(resolved, 'utf8');
    const stripped = raw.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of stripped.matchAll(/(?:^|[;\s{])(--[a-zA-Z0-9_-]+)\s*:/gm)) {
      tokens.add(match[1]);
    }
    for (const match of stripped.matchAll(/@import\s+(?:url\(\s*)?['"](\.[^'"]+)['"]\s*\)?/g)) {
      const imported = path.posix.normalize(path.posix.join(path.posix.dirname(relative), match[1]));
      if (imported.startsWith('src/styles/') && imported.endsWith('.css')) {
        scanCss(imported);
      }
    }
  }

  const globalCss = 'src/styles/global.css';
  const hasGlobalCss = fs.existsSync(path.join(absSite, globalCss));
  if (hasGlobalCss) scanCss(globalCss);
  return { hasGlobalCss, tokens };
}

/** Validate a pattern.json manifest object and verify all declared source files and blockType exist safely. */
export function validatePatternManifest(manifest, patternDir) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error('Pattern manifest must be a JSON object');
  }
  const { slug, version, title, description, platforms, files, requiredTokens, blockType } = manifest;

  if (typeof slug !== 'string' || slug.length > 80 || !SLUG_RE.test(slug)) {
    throw new Error(`Invalid pattern slug "${String(slug)}": must be lowercase kebab-case`);
  }
  if (typeof version !== 'string' || !SEMVER_RE.test(version)) {
    throw new Error(`Pattern "${slug}": invalid semver version "${String(version)}"`);
  }
  if (typeof title !== 'string' || !title.trim()) {
    throw new Error(`Pattern "${slug}": title must be a non-empty string`);
  }
  if (typeof description !== 'string' || !description.trim()) {
    throw new Error(`Pattern "${slug}": description must be a non-empty string`);
  }
  if (!Array.isArray(platforms) || platforms.length === 0) {
    throw new Error(`Pattern "${slug}": platforms must be a non-empty array of ${SUPPORTED_PLATFORMS.join(', ')}`);
  }
  const seenPlatforms = new Set();
  for (const platform of platforms) {
    if (!SUPPORTED_PLATFORMS.includes(platform)) {
      throw new Error(`Pattern "${slug}": unsupported platform "${String(platform)}" (expected ${SUPPORTED_PLATFORMS.join(' or ')})`);
    }
    if (seenPlatforms.has(platform)) {
      throw new Error(`Pattern "${slug}": duplicate platform "${platform}"`);
    }
    seenPlatforms.add(platform);
  }

  if (!Array.isArray(files) || files.length === 0) {
    throw new Error(`Pattern "${slug}": files must be a non-empty array of { source, target } entries`);
  }
  const seenTargets = new Set();
  const normalizedFiles = [];
  for (const entry of files) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Pattern "${slug}": each files entry must be an object with source and target`);
    }
    const source = assertSafeRelativePath(entry.source, `pattern "${slug}" source`);
    const target = assertSafeRelativePath(entry.target, `pattern "${slug}" target`);
    if (isForbiddenTargetPath(target)) {
      throw new Error(`Pattern "${slug}": forbidden target path "${target}"`);
    }
    if (seenTargets.has(target)) {
      throw new Error(`Pattern "${slug}": duplicate target path "${target}"`);
    }
    seenTargets.add(target);
    let sourcePath = null;
    if (patternDir) {
      sourcePath = resolveContainedPath(patternDir, source, `pattern "${slug}" source`, { mustExist: true, mustBeFile: true });
    }
    normalizedFiles.push({ source, target, ...(sourcePath ? { sourcePath } : {}) });
  }

  const normalizedTokens = [];
  if (requiredTokens !== undefined) {
    if (!Array.isArray(requiredTokens)) {
      throw new Error(`Pattern "${slug}": requiredTokens must be an array of CSS custom property names`);
    }
    const seenTokens = new Set();
    for (const token of requiredTokens) {
      if (typeof token !== 'string' || !CSS_TOKEN_RE.test(token)) {
        throw new Error(`Pattern "${slug}": invalid requiredToken "${String(token)}" (expected --token-name)`);
      }
      if (!seenTokens.has(token)) {
        seenTokens.add(token);
        normalizedTokens.push(token);
      }
    }
  }

  let normalizedBlockType = null;
  if (blockType !== undefined && blockType !== null) {
    const blockRel = assertSafeRelativePath(blockType, `pattern "${slug}" blockType`);
    if (patternDir) {
      const blockPath = resolveContainedPath(patternDir, blockRel, `pattern "${slug}" blockType`, { mustExist: true, mustBeFile: true });
      const parsed = readJsonFile(blockPath, `pattern "${slug}" blockType`);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error(`Pattern "${slug}": blockType file "${blockRel}" must contain a JSON object`);
      }
      normalizedBlockType = {
        path: blockRel,
        type: typeof parsed.type === 'string' ? parsed.type : (typeof parsed.slug === 'string' ? parsed.slug : (typeof parsed.name === 'string' ? parsed.name : null)),
        label: typeof parsed.label === 'string' ? parsed.label : (typeof parsed.title === 'string' ? parsed.title : null),
      };
    } else {
      normalizedBlockType = { path: blockRel, type: null, label: null };
    }
  }

  return {
    slug,
    version,
    title: title.trim(),
    description: description.trim(),
    platforms: [...seenPlatforms],
    files: normalizedFiles,
    requiredTokens: normalizedTokens,
    blockType: normalizedBlockType,
    patternDir: patternDir ? path.resolve(patternDir) : null,
  };
}

/** Discover and validate all patterns inside a local or Git-checked-out pattern pack directory. */
export function discoverPatternPack(sourceDir, { sourceLabel } = {}) {
  if (!sourceDir || typeof sourceDir !== 'string') {
    throw new Error('--source <pack-dir> is required');
  }
  const absSource = path.resolve(sourceDir);
  if (!fs.existsSync(absSource)) {
    throw new Error(`Pattern pack directory not found: ${sourceDir}`);
  }
  const rootStat = fs.lstatSync(absSource);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error(`Pattern pack source must be a real directory: ${sourceDir}`);
  }

  let packName = sourceLabel ?? null;
  const packMetaPath = path.join(absSource, 'pack.json');
  if (!packName && fs.existsSync(packMetaPath)) {
    if (fs.lstatSync(packMetaPath).isSymbolicLink()) {
      throw new Error('Symlinked pack.json is refused');
    }
    const meta = readJsonFile(packMetaPath, 'pack.json');
    if (typeof meta.name === 'string' && meta.name.trim()) packName = meta.name.trim();
    else if (typeof meta.label === 'string' && meta.label.trim()) packName = meta.label.trim();
  }
  if (!packName) packName = path.basename(absSource);

  const candidateDirs = [];
  const directManifest = path.join(absSource, 'pattern.json');
  if (fs.existsSync(directManifest)) {
    candidateDirs.push(absSource);
  }

  const patternsSubdir = path.join(absSource, 'patterns');
  if (fs.existsSync(patternsSubdir)) {
    const subStat = fs.lstatSync(patternsSubdir);
    if (subStat.isSymbolicLink()) {
      throw new Error('Symlinked patterns/ directory is refused');
    }
    if (subStat.isDirectory()) {
      for (const entry of fs.readdirSync(patternsSubdir, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || SKIP_SCAN_DIRS.has(entry.name)) continue;
        const full = path.join(patternsSubdir, entry.name);
        if (entry.isSymbolicLink()) throw new Error(`Symlinked pattern directory is refused: patterns/${entry.name}`);
        if (entry.isDirectory() && fs.existsSync(path.join(full, 'pattern.json'))) {
          candidateDirs.push(full);
        }
      }
    }
  }

  for (const entry of fs.readdirSync(absSource, { withFileTypes: true })) {
    if (entry.name === 'patterns' || entry.name.startsWith('.') || SKIP_SCAN_DIRS.has(entry.name)) continue;
    const full = path.join(absSource, entry.name);
    if (entry.isSymbolicLink()) {
      if (fs.existsSync(path.join(full, 'pattern.json'))) {
        throw new Error(`Symlinked pattern directory is refused: ${entry.name}`);
      }
      continue;
    }
    if (entry.isDirectory() && fs.existsSync(path.join(full, 'pattern.json'))) {
      candidateDirs.push(full);
    }
  }

  const patterns = new Map();
  for (const dir of candidateDirs) {
    const manifestPath = path.join(dir, 'pattern.json');
    if (fs.lstatSync(manifestPath).isSymbolicLink()) {
      throw new Error(`Symlinked pattern.json is refused: ${manifestPath}`);
    }
    const raw = readJsonFile(manifestPath, manifestPath);
    const validated = validatePatternManifest(raw, dir);
    if (patterns.has(validated.slug)) {
      throw new Error(`Duplicate pattern slug "${validated.slug}" in pack "${packName}"`);
    }
    patterns.set(validated.slug, validated);
  }

  const sorted = [...patterns.values()].sort((a, b) => a.slug.localeCompare(b.slug));
  return {
    sourceDir: absSource,
    sourceLabel: packName,
    patterns: sorted,
    bySlug: new Map(sorted.map(item => [item.slug, item])),
  };
}

/** Read and validate baseline-patterns.json in siteDir (returns an empty ledger if absent). */
export function readPatternLedger(siteDir) {
  const absSite = path.resolve(siteDir);
  const ledgerPath = path.join(absSite, LEDGER_FILE);
  if (!fs.existsSync(ledgerPath)) {
    return { schemaVersion: LEDGER_SCHEMA_VERSION, patterns: {} };
  }
  if (fs.lstatSync(ledgerPath).isSymbolicLink()) {
    throw new Error(`Symlinked ${LEDGER_FILE} is refused`);
  }
  const raw = readJsonFile(ledgerPath, LEDGER_FILE);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.schemaVersion !== LEDGER_SCHEMA_VERSION) {
    throw new Error(`Unsupported ${LEDGER_FILE} schemaVersion (expected ${LEDGER_SCHEMA_VERSION})`);
  }
  if (!raw.patterns || typeof raw.patterns !== 'object' || Array.isArray(raw.patterns)) {
    throw new Error(`Invalid ${LEDGER_FILE}: patterns must be an object keyed by slug`);
  }
  const patterns = {};
  for (const [key, entry] of Object.entries(raw.patterns)) {
    if (!SLUG_RE.test(key) || !entry || typeof entry !== 'object' || entry.slug !== key) {
      throw new Error(`Invalid ${LEDGER_FILE} entry for "${key}"`);
    }
    if (!OWNERSHIP_MODES.includes(entry.mode)) {
      throw new Error(`Invalid ${LEDGER_FILE} mode for "${key}": ${String(entry.mode)}`);
    }
    if (typeof entry.version !== 'string' || !SEMVER_RE.test(entry.version)) {
      throw new Error(`Invalid ${LEDGER_FILE} version for "${key}": ${String(entry.version)}`);
    }
    if (!entry.files || typeof entry.files !== 'object' || Array.isArray(entry.files)) {
      throw new Error(`Invalid ${LEDGER_FILE} files map for "${key}"`);
    }
    const files = {};
    for (const [target, meta] of Object.entries(entry.files)) {
      assertSafeRelativePath(target, `${LEDGER_FILE} target`);
      if (isForbiddenTargetPath(target)) {
        throw new Error(`Forbidden target path in ${LEDGER_FILE}: ${target}`);
      }
      if (!meta || typeof meta !== 'object' || !SHA256_RE.test(meta.sha256 ?? '')) {
        throw new Error(`Invalid SHA-256 hash in ${LEDGER_FILE} for "${key}:${target}"`);
      }
      files[target] = { sha256: meta.sha256 };
    }
    patterns[key] = {
      slug: entry.slug,
      version: entry.version,
      mode: entry.mode,
      sourceLabel: typeof entry.sourceLabel === 'string' && entry.sourceLabel ? entry.sourceLabel : 'unknown',
      installedAt: typeof entry.installedAt === 'string' ? entry.installedAt : '',
      updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : '',
      ...(entry.blockType ? { blockType: entry.blockType } : {}),
      files,
    };
  }
  const result = { schemaVersion: LEDGER_SCHEMA_VERSION, patterns };
  if (raw.sources && typeof raw.sources === 'object' && !Array.isArray(raw.sources)) {
    const sources = {};
    for (const [label, info] of Object.entries(raw.sources)) {
      if (info && typeof info === 'object' && typeof info.path === 'string' && info.path.trim()) {
        sources[label] = { path: info.path.trim() };
      }
    }
    if (Object.keys(sources).length) result.sources = sources;
  }
  return result;
}

/** Write baseline-patterns.json deterministically and atomically. */
export function writePatternLedger(siteDir, ledger) {
  const absSite = path.resolve(siteDir);
  const ledgerPath = path.join(absSite, LEDGER_FILE);
  if (fs.existsSync(ledgerPath) && fs.lstatSync(ledgerPath).isSymbolicLink()) {
    throw new Error(`Symlinked ${LEDGER_FILE} is refused`);
  }
  const sortedPatterns = {};
  for (const slug of Object.keys(ledger.patterns ?? {}).sort((a, b) => a.localeCompare(b))) {
    const entry = ledger.patterns[slug];
    const sortedFiles = Object.fromEntries(
      Object.entries(entry.files ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    );
    sortedPatterns[slug] = { ...entry, files: sortedFiles };
  }
  const out = {
    schemaVersion: LEDGER_SCHEMA_VERSION,
    ...(ledger.sources && Object.keys(ledger.sources).length
      ? { sources: Object.fromEntries(Object.entries(ledger.sources).sort(([a], [b]) => a.localeCompare(b))) }
      : {}),
    patterns: sortedPatterns,
  };
  atomicWriteText(ledgerPath, JSON.stringify(out, null, 2) + '\n');
  return ledgerPath;
}

function readLocalFileHash(siteDir, target) {
  const resolved = resolveContainedPath(siteDir, target, 'target');
  if (!fs.existsSync(resolved)) return null;
  const stat = fs.lstatSync(resolved);
  if (stat.isSymbolicLink()) throw new Error(`Symlinked target path is refused: ${target}`);
  if (!stat.isFile()) throw new Error(`Target path is not a regular file: ${target}`);
  return hashNormalizedBytes(fs.readFileSync(resolved));
}

function resolveSavedSourceDir(siteDir, ledger, slug) {
  if (!ledger.sources) return null;
  if (slug && ledger.patterns[slug]) {
    const label = ledger.patterns[slug].sourceLabel;
    const saved = ledger.sources[label]?.path;
    if (saved) return path.resolve(siteDir, saved);
  }
  const paths = Object.values(ledger.sources).map(entry => entry.path).filter(Boolean);
  if (paths.length === 1) return path.resolve(siteDir, paths[0]);
  return null;
}

function evaluatePatternEntry({ siteDir, sitePlatform, cssTokens, installed, packPattern }) {
  const slug = packPattern?.slug ?? installed.slug;
  const platforms = packPattern?.platforms ?? null;
  const platformCompatible = platforms ? platforms.includes(sitePlatform) : true;
  const missingTokens = (packPattern?.requiredTokens ?? []).filter(token => !cssTokens.tokens.has(token));
  const warnings = [];
  if (!platformCompatible) {
    warnings.push(`Pattern "${slug}" supports [${platforms.join(', ')}] but site platform is "${sitePlatform}".`);
  }
  if (missingTokens.length) {
    const prefix = cssTokens.hasGlobalCss ? 'Missing required CSS tokens in src/styles/global.css' : 'src/styles/global.css not found; missing required CSS tokens';
    warnings.push(`${prefix}: ${missingTokens.join(', ')}`);
  }

  const files = [];
  let hasModified = false;
  let hasMissingFile = false;
  let hasUpdatable = false;

  if (installed) {
    const incomingByTarget = new Map((packPattern?.files ?? []).map(f => [f.target, f]));
    const allTargets = [...new Set([...Object.keys(installed.files), ...incomingByTarget.keys()])].sort((a, b) => a.localeCompare(b));

    for (const target of allTargets) {
      const recorded = installed.files[target] ?? null;
      const incoming = incomingByTarget.get(target) ?? null;
      const currentHash = readLocalFileHash(siteDir, target);
      const incomingBytes = incoming ? fs.readFileSync(incoming.sourcePath) : null;
      const incomingHash = incomingBytes ? hashNormalizedBytes(incomingBytes) : null;

      if (installed.mode === 'detached') {
        files.push({
          target,
          ...(incoming ? { source: incoming.source } : {}),
          status: currentHash === null ? 'missing-file' : 'detached',
          currentHash,
          recordedHash: recorded?.sha256 ?? null,
          incomingHash,
        });
        continue;
      }

      if (recorded && !incoming && packPattern) {
        files.push({
          target,
          status: currentHash === null ? 'retired-absent' : 'retired',
          currentHash,
          recordedHash: recorded.sha256,
          incomingHash: null,
        });
        continue;
      }

      if (!recorded && incoming) {
        if (currentHash === null) {
          hasUpdatable = true;
          files.push({ target, source: incoming.source, status: 'add', currentHash: null, recordedHash: null, incomingHash });
        } else if (currentHash === incomingHash) {
          hasUpdatable = true;
          files.push({ target, source: incoming.source, status: 'current', currentHash, recordedHash: null, incomingHash });
        } else {
          hasModified = true;
          warnings.push(`Target file "${target}" already exists with local content.`);
          files.push({ target, source: incoming.source, status: 'modified', currentHash, recordedHash: null, incomingHash });
        }
        continue;
      }

      // Present in recorded ledger (and either packPattern is null or incoming exists).
      if (currentHash === null) {
        hasMissingFile = true;
        files.push({
          target,
          ...(incoming ? { source: incoming.source } : {}),
          status: 'missing-file',
          currentHash: null,
          recordedHash: recorded.sha256,
          incomingHash,
        });
        continue;
      }

      if (incomingHash !== null) {
        if (currentHash === incomingHash) {
          files.push({ target, source: incoming.source, status: 'current', currentHash, recordedHash: recorded.sha256, incomingHash });
          if (recorded.sha256 !== incomingHash) hasUpdatable = true;
        } else if (currentHash === recorded.sha256) {
          hasUpdatable = true;
          files.push({ target, source: incoming.source, status: 'updatable', currentHash, recordedHash: recorded.sha256, incomingHash });
        } else {
          hasModified = true;
          warnings.push(`Locally modified file "${target}" will not be overwritten without --force.`);
          files.push({ target, source: incoming.source, status: 'modified', currentHash, recordedHash: recorded.sha256, incomingHash });
        }
      } else {
        // No pack source loaded for this installed pattern: verify local file integrity against ledger.
        if (currentHash === recorded.sha256) {
          files.push({ target, status: 'current', currentHash, recordedHash: recorded.sha256, incomingHash: null });
        } else {
          hasModified = true;
          warnings.push(`Locally modified file "${target}" differs from recorded ledger hash.`);
          files.push({ target, status: 'modified', currentHash, recordedHash: recorded.sha256, incomingHash: null });
        }
      }
    }

    if (installed.mode === 'synced' && packPattern && installed.version !== packPattern.version) {
      hasUpdatable = true;
    }
  } else if (packPattern) {
    for (const file of packPattern.files) {
      const currentHash = readLocalFileHash(siteDir, file.target);
      const incomingHash = hashNormalizedBytes(fs.readFileSync(file.sourcePath));
      files.push({
        target: file.target,
        source: file.source,
        status: currentHash === null ? 'new' : (currentHash === incomingHash ? 'same-on-disk' : 'conflict-on-disk'),
        currentHash,
        recordedHash: null,
        incomingHash,
      });
    }
  }

  let status;
  if (installed && installed.mode === 'detached') {
    status = 'detached';
  } else if (!platformCompatible) {
    status = 'platform-incompatible';
  } else if (installed) {
    if (hasModified) status = 'modified';
    else if (hasMissingFile) status = 'missing-file';
    else if (hasUpdatable) status = 'updatable';
    else if (missingTokens.length) status = 'missing-tokens';
    else status = 'current';
  } else if (missingTokens.length) {
    status = 'missing-tokens';
  } else {
    status = 'available';
  }

  return {
    slug,
    title: packPattern?.title ?? null,
    description: packPattern?.description ?? null,
    installed: Boolean(installed),
    mode: installed?.mode ?? null,
    installedVersion: installed?.version ?? null,
    availableVersion: packPattern?.version ?? null,
    sourceLabel: installed?.sourceLabel ?? null,
    platformCompatible,
    platforms,
    requiredTokens: packPattern?.requiredTokens ?? [],
    missingTokens,
    blockType: packPattern?.blockType ?? installed?.blockType ?? null,
    status,
    ...(status === 'detached' ? { reason: 'detached (skipped)' } : {}),
    warnings,
    files,
  };
}

/** Plan status for every installed and/or available pattern across site and optional pack source. */
export function planPatternSync({ siteDir = '.', sourceDir = null, slug = null, sourceLabel = null } = {}) {
  const absSite = path.resolve(siteDir);
  if (!fs.existsSync(absSite) || !fs.lstatSync(absSite).isDirectory()) {
    throw new Error(`Target site directory not found: ${siteDir}`);
  }
  const ledger = readPatternLedger(absSite);
  const resolvedSource = sourceDir ? path.resolve(sourceDir) : resolveSavedSourceDir(absSite, ledger, slug);
  const pack = resolvedSource ? discoverPatternPack(resolvedSource, { sourceLabel }) : null;
  const siteInfo = detectSitePlatform(absSite);
  const cssTokens = extractDeclaredCssTokens(absSite);

  const slugs = new Set([
    ...Object.keys(ledger.patterns),
    ...(pack ? pack.patterns.map(p => p.slug) : []),
  ]);
  if (slug) {
    if (!slugs.has(slug)) {
      throw new Error(`Pattern "${slug}" was not found in the site ledger or pack source`);
    }
    slugs.clear();
    slugs.add(slug);
  }

  const entries = [...slugs].sort((a, b) => a.localeCompare(b)).map(name =>
    evaluatePatternEntry({
      siteDir: absSite,
      sitePlatform: siteInfo.platform,
      cssTokens,
      installed: ledger.patterns[name] ?? null,
      packPattern: pack?.bySlug.get(name) ?? null,
    }),
  );

  return {
    action: 'plan',
    applied: false,
    site: absSite,
    platform: siteInfo.platform,
    profile: siteInfo.profile,
    source: pack?.sourceDir ?? null,
    sourceLabel: pack?.sourceLabel ?? null,
    ledger: path.join(absSite, LEDGER_FILE),
    patterns: entries,
  };
}

function nowIso() {
  return new Date().toISOString();
}

function saveSourceMapping(ledger, siteDir, sourceDir, label) {
  const rel = path.relative(path.resolve(siteDir), path.resolve(sourceDir)).replaceAll('\\', '/');
  ledger.sources ??= {};
  ledger.sources[label] = { path: rel || '.' };
}

/** Install a pattern from a pack into a target site (dry-run unless apply is true). */
export function addPattern({
  siteDir = '.',
  sourceDir,
  slug,
  mode = 'synced',
  apply = false,
  force = false,
  saveSource = false,
  sourceLabel = null,
} = {}) {
  if (!slug || typeof slug !== 'string') throw new Error('--add requires a pattern <slug>');
  if (!OWNERSHIP_MODES.includes(mode)) {
    throw new Error(`Invalid --mode "${mode}": expected ${OWNERSHIP_MODES.join(' or ')}`);
  }
  const absSite = path.resolve(siteDir);
  if (!fs.existsSync(absSite) || !fs.lstatSync(absSite).isDirectory()) {
    throw new Error(`Target site directory not found: ${siteDir}`);
  }
  const pack = discoverPatternPack(sourceDir, { sourceLabel });
  const pattern = pack.bySlug.get(slug);
  if (!pattern) {
    throw new Error(`Pattern "${slug}" not found in pack "${pack.sourceLabel}"`);
  }

  const ledger = readPatternLedger(absSite);
  if (ledger.patterns[slug] && !force) {
    throw new Error(`Pattern "${slug}" is already installed (mode: ${ledger.patterns[slug].mode}). Use --update or pass --force to reinstall.`);
  }

  const siteInfo = detectSitePlatform(absSite);
  const platformCompatible = pattern.platforms.includes(siteInfo.platform);
  if (!platformCompatible && !force) {
    throw new Error(`Pattern "${slug}" targets [${pattern.platforms.join(', ')}] and is incompatible with site platform "${siteInfo.platform}". Pass --force to override.`);
  }

  // Check for target ownership collisions with other installed patterns and existing untracked files.
  const ownedByOther = new Map();
  for (const [otherSlug, entry] of Object.entries(ledger.patterns)) {
    if (otherSlug === slug) continue;
    for (const target of Object.keys(entry.files)) ownedByOther.set(target, otherSlug);
  }

  const plannedFiles = [];
  for (const file of pattern.files) {
    if (ownedByOther.has(file.target)) {
      throw new Error(`Target "${file.target}" is already managed by pattern "${ownedByOther.get(file.target)}"`);
    }
    const bytes = fs.readFileSync(file.sourcePath);
    const incomingHash = hashNormalizedBytes(bytes);
    const currentHash = readLocalFileHash(absSite, file.target);
    if (currentHash !== null && currentHash !== incomingHash && !force) {
      throw new Error(`Target file "${file.target}" already exists with different content. Pass --force to overwrite.`);
    }
    plannedFiles.push({
      source: file.source,
      target: file.target,
      bytes,
      sha256: incomingHash,
      existed: currentHash !== null,
      action: currentHash === null ? 'create' : (currentHash === incomingHash ? 'keep-identical' : 'overwrite'),
    });
  }

  const cssTokens = extractDeclaredCssTokens(absSite);
  const missingTokens = pattern.requiredTokens.filter(token => !cssTokens.tokens.has(token));
  const warnings = [];
  if (!platformCompatible) {
    warnings.push(`Forced platform override: pattern supports [${pattern.platforms.join(', ')}], site is "${siteInfo.platform}".`);
  }
  if (missingTokens.length) {
    const prefix = cssTokens.hasGlobalCss ? 'Missing required CSS tokens in src/styles/global.css' : 'src/styles/global.css not found; missing required CSS tokens';
    warnings.push(`${prefix}: ${missingTokens.join(', ')}`);
  }

  const timestamp = nowIso();
  if (apply) {
    for (const item of plannedFiles) {
      if (item.existed && item.action === 'overwrite') {
        const prev = fs.readFileSync(resolveContainedPath(absSite, item.target, 'target'));
        writeContainedBytes(absSite, `${BACKUP_DIR}/${slug}/${item.target}`, prev, 'backup');
      }
      writeContainedBytes(absSite, item.target, item.bytes, 'target');
    }
    const prevInstalledAt = ledger.patterns[slug]?.installedAt;
    ledger.patterns[slug] = {
      slug,
      version: pattern.version,
      mode,
      sourceLabel: pack.sourceLabel,
      installedAt: prevInstalledAt || timestamp,
      updatedAt: timestamp,
      ...(pattern.blockType ? { blockType: pattern.blockType } : {}),
      files: Object.fromEntries(plannedFiles.map(item => [item.target, { sha256: item.sha256 }])),
    };
    if (saveSource) saveSourceMapping(ledger, absSite, pack.sourceDir, pack.sourceLabel);
    writePatternLedger(absSite, ledger);
  }

  return {
    action: 'add',
    applied: Boolean(apply),
    slug,
    version: pattern.version,
    mode,
    site: absSite,
    platform: siteInfo.platform,
    source: pack.sourceDir,
    sourceLabel: pack.sourceLabel,
    platformCompatible,
    missingTokens,
    blockType: pattern.blockType,
    warnings,
    files: plannedFiles.map(({ source, target, sha256, action }) => ({ source, target, sha256, action })),
  };
}

/** Update synced patterns from a pack while skipping detached patterns and protecting local edits. */
export function updatePatterns({
  siteDir = '.',
  sourceDir = null,
  slug = null,
  apply = false,
  force = false,
  sourceLabel = null,
} = {}) {
  const absSite = path.resolve(siteDir);
  if (!fs.existsSync(absSite) || !fs.lstatSync(absSite).isDirectory()) {
    throw new Error(`Target site directory not found: ${siteDir}`);
  }
  const ledger = readPatternLedger(absSite);
  const resolvedSource = sourceDir ? path.resolve(sourceDir) : resolveSavedSourceDir(absSite, ledger, slug);
  if (!resolvedSource) {
    throw new Error('--update requires --source <pack-dir> (or a saved source in baseline-patterns.json)');
  }
  const pack = discoverPatternPack(resolvedSource, { sourceLabel });
  const siteInfo = detectSitePlatform(absSite);
  const cssTokens = extractDeclaredCssTokens(absSite);

  const targets = slug ? [slug] : Object.keys(ledger.patterns).sort((a, b) => a.localeCompare(b));
  if (slug && !ledger.patterns[slug]) {
    throw new Error(`Pattern "${slug}" is not installed in ${LEDGER_FILE}`);
  }

  const results = [];
  let ledgerDirty = false;
  const timestamp = nowIso();

  for (const name of targets) {
    const installed = ledger.patterns[name];
    if (installed.mode === 'detached') {
      results.push({
        slug: name,
        mode: 'detached',
        status: 'detached',
        reason: 'detached (skipped)',
        updated: [],
        skippedModified: [],
        missingFiles: [],
        incomingWritten: [],
        warnings: [],
      });
      continue;
    }

    const pattern = pack.bySlug.get(name);
    if (!pattern) {
      results.push({
        slug: name,
        mode: installed.mode,
        status: 'missing-in-pack',
        reason: `Pattern "${name}" not found in pack "${pack.sourceLabel}"`,
        updated: [],
        skippedModified: [],
        missingFiles: [],
        incomingWritten: [],
        warnings: [`Pattern "${name}" is installed as synced but absent from pack "${pack.sourceLabel}".`],
      });
      continue;
    }

    const platformCompatible = pattern.platforms.includes(siteInfo.platform);
    if (!platformCompatible && !force) {
      results.push({
        slug: name,
        mode: installed.mode,
        status: 'platform-incompatible',
        reason: `Pattern "${name}" supports [${pattern.platforms.join(', ')}] but site is "${siteInfo.platform}"`,
        updated: [],
        skippedModified: [],
        missingFiles: [],
        incomingWritten: [],
        warnings: [`Skipped "${name}": incompatible with site platform "${siteInfo.platform}".`],
      });
      continue;
    }

    const missingTokens = pattern.requiredTokens.filter(token => !cssTokens.tokens.has(token));
    const warnings = [];
    if (missingTokens.length) {
      warnings.push(`Missing required CSS tokens: ${missingTokens.join(', ')}`);
    }

    const updated = [];
    const skippedModified = [];
    const missingFiles = [];
    const incomingWritten = [];
    const nextFiles = { ...installed.files };
    let patternChanged = false;

    for (const file of pattern.files) {
      const incomingBytes = fs.readFileSync(file.sourcePath);
      const incomingHash = hashNormalizedBytes(incomingBytes);
      const recorded = installed.files[file.target] ?? null;
      const currentHash = readLocalFileHash(absSite, file.target);

      if (currentHash === incomingHash) {
        if (!recorded || recorded.sha256 !== incomingHash) {
          nextFiles[file.target] = { sha256: incomingHash };
          patternChanged = true;
        }
        continue;
      }

      if (currentHash === null) {
        if (recorded && !force) {
          missingFiles.push(file.target);
          warnings.push(`Managed file "${file.target}" is missing on disk; pass --force to restore it from the pack.`);
          continue;
        }
        updated.push(file.target);
        if (apply) {
          writeContainedBytes(absSite, file.target, incomingBytes, 'target');
        }
        nextFiles[file.target] = { sha256: incomingHash };
        patternChanged = true;
        continue;
      }

      // File exists on disk and differs from incoming.
      const isLocallyModified = !recorded || currentHash !== recorded.sha256;
      if (isLocallyModified && !force) {
        skippedModified.push(file.target);
        const incomingRel = `${INCOMING_DIR}/${name}/${file.target}`;
        if (apply) {
          writeContainedBytes(absSite, incomingRel, incomingBytes, 'incoming');
          incomingWritten.push(incomingRel);
        }
        warnings.push(`Protected locally modified file "${file.target}" (not overwritten; ${apply ? `incoming copy saved at ${incomingRel}` : 'pass --force to overwrite'}).`);
        continue;
      }

      // Unmodified synced file or explicit --force overwrite.
      updated.push(file.target);
      if (apply) {
        const prevBytes = fs.readFileSync(resolveContainedPath(absSite, file.target, 'target'));
        writeContainedBytes(absSite, `${BACKUP_DIR}/${name}/${file.target}`, prevBytes, 'backup');
        writeContainedBytes(absSite, file.target, incomingBytes, 'target');
      }
      nextFiles[file.target] = { sha256: incomingHash };
      patternChanged = true;
    }

    // Retire ledger records for files removed from the pattern only once absent from disk.
    const incomingTargets = new Set(pattern.files.map(f => f.target));
    for (const target of Object.keys(installed.files)) {
      if (incomingTargets.has(target)) continue;
      const currentHash = readLocalFileHash(absSite, target);
      if (currentHash === null) {
        delete nextFiles[target];
        patternChanged = true;
      } else {
        warnings.push(`File "${target}" was retired from pattern "${name}"; kept on disk for manual cleanup.`);
      }
    }

    const blocked = skippedModified.length > 0 || missingFiles.length > 0;
    const versionChanged = installed.version !== pattern.version;
    if (!blocked && versionChanged) {
      patternChanged = true;
    }

    if (apply && patternChanged) {
      ledger.patterns[name] = {
        ...installed,
        version: blocked ? installed.version : pattern.version,
        sourceLabel: pack.sourceLabel,
        updatedAt: timestamp,
        ...(pattern.blockType ? { blockType: pattern.blockType } : {}),
        files: nextFiles,
      };
      ledgerDirty = true;
    }

    const status = skippedModified.length
      ? 'modified'
      : missingFiles.length
        ? 'missing-file'
        : (updated.length || versionChanged)
          ? (apply ? 'updated' : 'updatable')
          : 'current';

    results.push({
      slug: name,
      mode: installed.mode,
      fromVersion: installed.version,
      toVersion: blocked ? installed.version : pattern.version,
      targetVersion: pattern.version,
      status,
      updated,
      skippedModified,
      missingFiles,
      incomingWritten,
      missingTokens,
      warnings,
    });
  }

  if (apply && ledgerDirty) {
    writePatternLedger(absSite, ledger);
  }

  return {
    action: 'update',
    applied: Boolean(apply),
    forced: Boolean(force),
    site: absSite,
    platform: siteInfo.platform,
    source: pack.sourceDir,
    sourceLabel: pack.sourceLabel,
    patterns: results,
  };
}

/** Transition an installed synced pattern to detached (site-owned) without touching site files. */
export function detachPattern({ siteDir = '.', slug, apply = false } = {}) {
  if (!slug || typeof slug !== 'string') throw new Error('--detach requires a pattern <slug>');
  const absSite = path.resolve(siteDir);
  if (!fs.existsSync(absSite) || !fs.lstatSync(absSite).isDirectory()) {
    throw new Error(`Target site directory not found: ${siteDir}`);
  }
  const ledger = readPatternLedger(absSite);
  const existing = ledger.patterns[slug];
  if (!existing) {
    throw new Error(`Pattern "${slug}" is not installed in ${LEDGER_FILE}`);
  }
  const alreadyDetached = existing.mode === 'detached';
  if (apply && !alreadyDetached) {
    ledger.patterns[slug] = {
      ...existing,
      mode: 'detached',
      updatedAt: nowIso(),
    };
    writePatternLedger(absSite, ledger);
  }
  return {
    action: 'detach',
    applied: Boolean(apply) && !alreadyDetached,
    slug,
    site: absSite,
    previousMode: existing.mode,
    mode: 'detached',
    alreadyDetached,
    preservedFiles: Object.keys(existing.files).sort((a, b) => a.localeCompare(b)),
  };
}

/** Remove a pattern from the site ledger, optionally deleting unmodified synced files. */
export function removePattern({
  siteDir = '.',
  slug,
  deleteFiles = false,
  apply = false,
  force = false,
} = {}) {
  if (!slug || typeof slug !== 'string') throw new Error('--remove requires a pattern <slug>');
  const absSite = path.resolve(siteDir);
  if (!fs.existsSync(absSite) || !fs.lstatSync(absSite).isDirectory()) {
    throw new Error(`Target site directory not found: ${siteDir}`);
  }
  const ledger = readPatternLedger(absSite);
  const existing = ledger.patterns[slug];
  if (!existing) {
    throw new Error(`Pattern "${slug}" is not installed in ${LEDGER_FILE}`);
  }

  const deleted = [];
  const protectedFiles = [];
  const missingFiles = [];
  const keptFiles = [];
  const warnings = [];

  for (const [target, meta] of Object.entries(existing.files).sort(([a], [b]) => a.localeCompare(b))) {
    if (!deleteFiles) {
      keptFiles.push(target);
      continue;
    }
    const currentHash = readLocalFileHash(absSite, target);
    if (currentHash === null) {
      missingFiles.push(target);
      continue;
    }
    if (existing.mode === 'detached' && !force) {
      protectedFiles.push(target);
      warnings.push(`Kept site-owned detached file "${target}" (pass --force with --delete-files to delete).`);
      continue;
    }
    if (currentHash !== meta.sha256 && !force) {
      protectedFiles.push(target);
      warnings.push(`Protected locally modified file "${target}" (pass --force with --delete-files to delete).`);
      continue;
    }
    deleted.push(target);
    if (apply) {
      fs.unlinkSync(resolveContainedPath(absSite, target, 'target'));
    }
  }

  if (apply) {
    delete ledger.patterns[slug];
    writePatternLedger(absSite, ledger);
  }

  return {
    action: 'remove',
    applied: Boolean(apply),
    slug,
    mode: existing.mode,
    site: absSite,
    deleteFiles: Boolean(deleteFiles),
    deleted,
    protectedFiles,
    missingFiles,
    keptFiles,
    warnings,
  };
}

/** Dispatch any supported pattern pack action through a single uniform entry point. */
export function applyPatternAction(options = {}) {
  const { action } = options;
  switch (action) {
    case 'list': {
      const pack = discoverPatternPack(options.sourceDir, { sourceLabel: options.sourceLabel });
      return {
        action: 'list',
        applied: false,
        source: pack.sourceDir,
        sourceLabel: pack.sourceLabel,
        patterns: pack.patterns.map(({ slug, version, title, description, platforms, files, requiredTokens, blockType }) => ({
          slug,
          version,
          title,
          description,
          platforms,
          files: files.map(({ source, target }) => ({ source, target })),
          requiredTokens,
          blockType,
        })),
      };
    }
    case 'plan':
      return planPatternSync(options);
    case 'add':
      return addPattern(options);
    case 'update':
      return updatePatterns(options);
    case 'detach':
      return detachPattern(options);
    case 'remove':
      return removePattern(options);
    default:
      throw new Error(`Unknown action "${String(action)}". Use --list, --plan, --add, --update, --detach, or --remove.`);
  }
}

const VALUE_FLAGS = new Set(['--source', '--site', '--add', '--slug', '--mode', '--detach', '--remove', '--source-label']);
const BOOL_FLAGS = new Set(['--list', '--plan', '--update', '--apply', '--force', '--delete-files', '--save-source', '--json', '--help']);

/** Parse CLI arguments strictly, rejecting unknown or duplicate flags and conflicting actions. */
export function parseCliArgs(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const eqIndex = token.indexOf('=');
    const flag = eqIndex === -1 ? token : token.slice(0, eqIndex);
    const inlineValue = eqIndex === -1 ? null : token.slice(eqIndex + 1);

    if (!VALUE_FLAGS.has(flag) && !BOOL_FLAGS.has(flag)) {
      throw new Error(`Unknown argument: ${token}`);
    }
    const key = flag.slice(2);
    if (Object.hasOwn(parsed, key)) {
      throw new Error(`Duplicate argument: ${flag}`);
    }
    if (BOOL_FLAGS.has(flag)) {
      if (inlineValue !== null) throw new Error(`Flag ${flag} does not accept a value`);
      parsed[key] = true;
    } else {
      const value = inlineValue !== null ? inlineValue : argv[++i];
      if (!value || value.startsWith('--')) {
        throw new Error(`Missing value for ${flag}`);
      }
      parsed[key] = value;
    }
  }

  if (parsed.help) return { help: true };

  const actions = [];
  if (parsed.list) actions.push('list');
  if (parsed.plan) actions.push('plan');
  if (parsed.add) actions.push('add');
  if (parsed.update) actions.push('update');
  if (parsed.detach) actions.push('detach');
  if (parsed.remove) actions.push('remove');

  if (actions.length === 0) {
    throw new Error('Specify one action: --list, --plan, --add <slug>, --update, --detach <slug>, or --remove <slug>');
  }
  if (actions.length > 1) {
    throw new Error(`Specify only one action at a time (got: ${actions.map(a => `--${a}`).join(', ')})`);
  }

  const action = actions[0];
  const slug = action === 'add' ? parsed.add : action === 'detach' ? parsed.detach : action === 'remove' ? parsed.remove : (parsed.slug ?? null);

  return {
    help: false,
    action,
    slug,
    sourceDir: parsed.source ?? null,
    siteDir: parsed.site ?? '.',
    mode: parsed.mode ?? 'synced',
    apply: Boolean(parsed.apply),
    force: Boolean(parsed.force),
    deleteFiles: Boolean(parsed['delete-files']),
    saveSource: Boolean(parsed['save-source']),
    sourceLabel: parsed['source-label'] ?? null,
    json: Boolean(parsed.json),
  };
}

export function formatReport(report) {
  const lines = [];
  const modeTag = report.applied ? '[applied]' : '[dry-run]';
  if (report.action === 'list') {
    lines.push(`Pattern pack "${report.sourceLabel}" (${report.source}): ${report.patterns.length} pattern(s)`);
    for (const p of report.patterns) {
      const block = p.blockType ? `, blockType: ${p.blockType.path}` : '';
      lines.push(`  - ${p.slug}@${p.version} [${p.platforms.join(', ')}] (${p.files.length} file(s)${block}) : ${p.title}`);
    }
    return lines.join('\n');
  }
  if (report.action === 'plan') {
    lines.push(`Pattern plan for ${report.site} (platform: ${report.platform}${report.sourceLabel ? `, pack: ${report.sourceLabel}` : ''})`);
    if (!report.patterns.length) {
      lines.push('  (no installed or available patterns)');
      return lines.join('\n');
    }
    for (const p of report.patterns) {
      const ver = p.installedVersion && p.availableVersion && p.installedVersion !== p.availableVersion
        ? `${p.installedVersion} -> ${p.availableVersion}`
        : (p.installedVersion ?? p.availableVersion ?? '-');
      const mode = p.mode ? ` [${p.mode}]` : '';
      const detail = p.reason ? ` (${p.reason})` : '';
      lines.push(`  - ${p.slug} (${ver})${mode}: ${p.status}${detail}`);
      for (const warning of p.warnings) lines.push(`      warning: ${warning}`);
    }
    return lines.join('\n');
  }
  if (report.action === 'add') {
    lines.push(`${modeTag} add ${report.slug}@${report.version} (mode: ${report.mode}) -> ${report.site}`);
    for (const f of report.files) lines.push(`  ${f.action}: ${f.target}`);
    for (const w of report.warnings) lines.push(`  warning: ${w}`);
    return lines.join('\n');
  }
  if (report.action === 'update') {
    lines.push(`${modeTag} update patterns in ${report.site} from "${report.sourceLabel}"`);
    if (!report.patterns.length) lines.push('  (no installed patterns)');
    for (const p of report.patterns) {
      const detail = p.reason ? ` (${p.reason})` : '';
      lines.push(`  - ${p.slug} [${p.mode}]: ${p.status}${detail}`);
      for (const f of p.updated) lines.push(`      ${report.applied ? 'updated' : 'would update'}: ${f}`);
      for (const f of p.skippedModified) lines.push(`      protected (modified): ${f}`);
      for (const f of p.missingFiles) lines.push(`      missing on disk: ${f}`);
      for (const w of p.warnings) lines.push(`      warning: ${w}`);
    }
    return lines.join('\n');
  }
  if (report.action === 'detach') {
    lines.push(`${modeTag} detach ${report.slug} in ${report.site}: ${report.previousMode} -> ${report.mode} (${report.preservedFiles.length} file(s) preserved)`);
    return lines.join('\n');
  }
  if (report.action === 'remove') {
    lines.push(`${modeTag} remove ${report.slug} from ${LEDGER_FILE} in ${report.site}`);
    for (const f of report.deleted) lines.push(`  ${report.applied ? 'deleted' : 'would delete'}: ${f}`);
    for (const f of report.protectedFiles) lines.push(`  protected: ${f}`);
    for (const f of report.keptFiles) lines.push(`  kept on disk: ${f}`);
    for (const w of report.warnings) lines.push(`  warning: ${w}`);
    return lines.join('\n');
  }
  return JSON.stringify(report, null, 2);
}

const HELP_TEXT = [
  'Usage: npm run patterns:sync -- <action> [options]',
  '',
  'Actions (dry-run by default; pass --apply to write changes):',
  '  --list --source <pack-dir>                                 Validate and list patterns in a pack',
  '  --plan [--source <pack-dir>] [--site <dir>]                Show status of installed and available patterns',
  '  --add <slug> --source <pack-dir> [--site <dir>] [--mode synced|detached] [--save-source] [--apply] [--force]',
  '  --update [--slug <slug>] --source <pack-dir> [--site <dir>] [--apply] [--force]',
  '  --detach <slug> [--site <dir>] [--apply]                   Hand off a synced pattern to permanent site ownership',
  '  --remove <slug> [--site <dir>] [--delete-files] [--apply] [--force]',
  '',
  'Options:',
  '  --source <dir>        Local or Git-checked-out pattern pack directory',
  '  --source-label <name> Override recorded source label in baseline-patterns.json',
  '  --save-source         Record relative source path in baseline-patterns.json',
  '  --site <dir>          Target site directory (default: .)',
  '  --mode <mode>         Ownership mode on --add: synced (default) or detached',
  '  --delete-files        With --remove, delete unmodified synced files',
  '  --apply               Write files and update baseline-patterns.json',
  '  --force               Override local modifications, platform mismatch, or existing files',
  '  --json                Emit machine-readable JSON output',
  '  --help                Show this help text',
].join('\n');

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const args = parseCliArgs(process.argv.slice(2));
    if (args.help) {
      console.log(HELP_TEXT);
    } else {
      const report = applyPatternAction(args);
      console.log(args.json ? JSON.stringify(report, null, 2) : formatReport(report));
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
