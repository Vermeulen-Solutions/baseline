import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
// A local file is compared by content, not line endings. A Windows checkout with core.autocrlf
// rewrites managed text files to CRLF, while a recorded hash can describe LF bytes (fetched from
// upstream) or CRLF bytes (a site generated from a CRLF checkout). The local hash is therefore the
// recorded or incoming hash whenever the file matches it in either line-ending form.
const localHash = (bytes, ...known) => {
  const raw = hash(bytes);
  if (bytes.includes(0)) return raw;
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return raw; }
  const lf = text.replaceAll('\r\n', '\n');
  const forms = [raw, hash(lf), hash(lf.replaceAll('\n', '\r\n'))];
  return known.find(value => value && forms.includes(value)) ?? raw;
};
const json = value => JSON.stringify(value, null, 2) + '\n';
const coreSkills = ['new-site-workflow', 'site-art-direction', 'astro-site-design'];
const legacySkills = [...coreSkills, 'impeccable'];
const skills = [...legacySkills, 'penpot-site-design', 'openpencil-site-design', 'opendesign-site-design', 'brilliant-site-design', 'site-migration', 'site-copy'];
// Keep this script self-contained: older generated sites cannot acquire new
// module paths through bounded sync. Both provenance URLs identify this one repo;
// downloads always use its canonical name, never a URL supplied by the site.
const repositories = ['https://github.com/Vermeulen-Solutions/baseline', 'https://github.com/Vermeulen-Solutions/emdash-baseline'];
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
function safe(relative) {
  if (typeof relative !== 'string' || /[\\:\0]/.test(relative) || relative.split('/').some(p => !p || p === '.' || p === '..') || path.isAbsolute(relative)) throw new Error('Unsafe update path');
  return relative;
}
async function file(root, relative) {
  const target = path.resolve(root, safe(relative));
  let current = path.parse(target).root;
  for (const part of target.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try { if ((await fs.lstat(current)).isSymbolicLink()) throw new Error('Symlinked update path'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  return target;
}
async function bytes(root, relative) {
  try { return await fs.readFile(await file(root, relative)); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
const readJSON = async (root, relative) => JSON.parse(await fs.readFile(await file(root, relative), 'utf8'));
function selected(target, record, installedSkills) {
  // Installed membership is the update ceiling: upstream cannot add dependencies,
  // new skills, routes, content, settings, admin configuration or package scripts.
  if (!['shared', 'client-calibrated'].includes(record.ownership) || !record.source) return false;
  if (target.startsWith('.agents/skills/')) return installedSkills.some(s => target.startsWith(`.agents/skills/${s}/`)) && record.source === target;
  return /^(src\/(?:components|layouts|lib|dev|assets|styles)\/|scripts\/)/.test(target) && !/emdash|sqlite|schema-budget|live\.config/i.test(target);
}
async function context(root) {
  const config = await readJSON(root, 'baseline.config.json');
  const validSkills = Array.isArray(config.skills) && config.skills.length >= coreSkills.length && config.skills.length <= skills.length && new Set(config.skills).size === config.skills.length && coreSkills.every(s => config.skills.includes(s)) && config.skills.every(s => skills.includes(s));
  if (config.schemaVersion !== 1 || !['static', 'static-sveltia'].includes(config.platformProfile) || config.foundation !== 'static' || config.runtime !== 'static' || !repositories.includes(config.source?.repository) || !/^[a-f0-9]{40}$/.test(config.source.commit ?? '') || !validSkills) throw new Error('sync:baseline requires a generated static Platform Profile');
  const managed = await readJSON(root, '.baseline/managed-files.json');
  if (managed.schemaVersion !== 1 || !managed.files) throw new Error('Unsupported managed-file contract');
  for (const [target, record] of Object.entries(managed.files)) {
    safe(target); if (record.source) safe(record.source);
    if (!digest(record.sha256)) throw new Error('Invalid managed hash');
  }
  return { config, managed };
}

// Deliberately conservative literal-import preflight, not a JavaScript/CSS
// compiler. Keep it self-contained so an older installation can adopt it first.
// New paths and packages require a reviewed additive migration, even when an
// upstream component itself was already in the installed inventory.
async function migrationReasons(root, target, incoming) {
  if (!/\.(?:astro|[cm]?js|ts|css)$/.test(target)) return [];
  const source = String(incoming), reasons = new Set();
  const pkg = await readJSON(root, 'package.json');
  const declared = { ...pkg.dependencies, ...pkg.devDependencies };
  // Comments are not imports: a JSDoc type such as {import('./x.mjs').Options} named a file the
  // site does not need and blocked an otherwise clean update.
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'\\])\/\/[^\n]*/g, '$1');
  const imports = [...code.matchAll(/(?:\b(?:import|export)\s+(?:[^;'"\n]*?\s+from\s*)?|\bimport\s*\(\s*|@import\s+)["']([^"']+)["']/g)].map(match => match[1]);
  for (const specifier of imports) {
    if (/^(?:node:|astro:|virtual:|https?:|data:|#)/.test(specifier)) continue;
    if (specifier.startsWith('.')) {
      const relative = path.posix.normalize(path.posix.join(path.posix.dirname(target), specifier.split(/[?#]/)[0]));
      if (relative.startsWith('../')) { reasons.add('Relative import escapes project: ' + specifier); continue; }
      const candidates = path.posix.extname(relative) ? [relative] : [relative, ...['.ts','.js','.mjs','.astro','/index.ts','/index.js'].map(ext => relative + ext)];
      let found = false;
      for (const candidate of candidates) if (await bytes(root, candidate)) { found = true; break; }
      if (!found) reasons.add('Missing local import: ' + specifier);
    } else if (!specifier.startsWith('/')) {
      const name = specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0];
      if (!Object.hasOwn(declared, name)) reasons.add('Undeclared direct package: ' + name);
    }
  }
  if (target === 'src/styles/global.css' && source.includes('--layout-section-padding:') && !String(await bytes(root,target) ?? '').includes('--layout-section-padding:')) {
    reasons.add('Automatic spacing CSS requires reviewed aliases, editorial boundaries and caller migration');
  }
  if (target !== 'src/styles/global.css') {
    const aliases = new Set(source.match(/--layout-(?:section-padding|container-gap|content-gap|grid-gap)\b/g));
    if (aliases.size) {
      const css = String(await bytes(root, 'src/styles/global.css') ?? '');
      for (const alias of aliases) if (!new RegExp(alias + '\\s*:').test(css)) reasons.add('Missing spacing alias: ' + alias);
    }
  }
  return [...reasons].sort();
}

/** Read immutable upstream bytes as data. Never import or run upstream code. */
export async function stageBaseline({ root = process.cwd(), commit, readSource } = {}) {
  if (!/^[a-f0-9]{40}$/.test(commit ?? '')) throw new Error('--ref must be an immutable 40-character commit SHA');
  const { config, managed } = await context(root);
  const stagedFile = `.baseline/updates/${commit}/stage.json`;
  if (await bytes(root, stagedFile)) throw new Error('This revision is already staged; review or remove its update directory first');
  const fetchSource = readSource ?? (async source => {
    const response = await fetch(`https://raw.githubusercontent.com/Vermeulen-Solutions/baseline/${commit}/${source}`, { signal: AbortSignal.timeout(30000) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Upstream ${source}: HTTP ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  });
  // A managed source that no longer exists at the incoming revision was retired (or moved) upstream.
  // Bounded sync never deletes site files, so it is reported for the owner instead of failing the
  // whole update; `npm run update:plan` and `npm run doctor` name how to remove a retired file.
  const readIncoming = async source => {
    try { const incoming = await fetchSource(source); return incoming == null ? null : Buffer.from(incoming); }
    catch (error) { if (error?.code === 'ENOENT') return null; throw error; }
  };
  const entries = [], retired = [], payloads = new Map();
  const skillQueue = [], skillSeen = new Set();
  const skillLinkPattern = /(?:\[[^\]]*\]\(([^)#?\s]+)(?:[#?][^)]*)?\)|`((?:\.\.?\/|references\/|examples\/|agents\/)[^`\s*<>]+)`)/g;
  const enqueueSkillCandidate = candidate => {
    if (Object.hasOwn(managed.files, candidate) || skillSeen.has(candidate)) return;
    if (!selected(candidate, { ownership: 'shared', source: candidate }, config.skills)) return;
    skillSeen.add(candidate);
    skillQueue.push(candidate);
  };
  const enqueueSkillLinks = (fromTarget, contentBytes) => {
    if (!fromTarget.startsWith('.agents/skills/') || !/\.(?:md|html)$/.test(fromTarget)) return;
    // Skill manifests (agents/openai.yaml) are sibling metadata not linked from Markdown.
    if (/^\.agents\/skills\/[^/]+\/SKILL\.md$/.test(fromTarget)) {
      enqueueSkillCandidate(path.posix.join(path.posix.dirname(fromTarget), 'agents/openai.yaml'));
    }
    const text = String(contentBytes);
    for (const match of text.matchAll(skillLinkPattern)) {
      const raw = match[1] || match[2];
      if (!raw || /^(?:https?:|mailto:|#)/.test(raw) || /[<>*{}$\s\\]/.test(raw)) continue;
      let candidate;
      try { candidate = safe(path.posix.normalize(path.posix.join(path.posix.dirname(fromTarget), raw))); } catch { continue; }
      if (!/\.(?:md|html|ya?ml)$/.test(candidate) || /(?:^|\/)(?:node_modules|\.DS_Store)(?:\/|$)/.test(candidate)) continue;
      enqueueSkillCandidate(candidate);
    }
  };
  for (const [target, record] of Object.entries(managed.files)) {
    if (!selected(target, record, config.skills)) continue;
    const incoming = await readIncoming(record.source);
    if (incoming === null) { retired.push({ target, source: record.source, baseHash: record.sha256, present: await bytes(root, target) !== null }); continue; }
    enqueueSkillLinks(target, incoming);
    const incomingHash = hash(incoming);
    if (incomingHash === record.sha256) continue;
    const current = await bytes(root, target);
    const currentHash = current === null ? null : localHash(current, record.sha256, incomingHash);
    const migration = await migrationReasons(root, target, incoming);
    entries.push({ target, source: record.source, baseHash: record.sha256, currentHash, incomingHash, migrationReasons: migration, conflict: migration.length > 0 || currentHash !== record.sha256 && currentHash !== incomingHash });
    payloads.set(`.baseline/updates/${commit}/files/${target}`, incoming);
  }
  // Seed every skill explicitly opted into in baseline.config.json so newly adopted
  // skills (even those not linked via Markdown from another installed skill) discover
  // their SKILL.md, sibling agents/openai.yaml, and linked references/examples.
  for (const skill of config.skills) enqueueSkillCandidate(`.agents/skills/${skill}/SKILL.md`);
  // Discover newly added/split reference files linked from already-installed skills without
  // widening membership to uninstalled skills or non-skill paths.
  while (skillQueue.length) {
    const candidate = skillQueue.shift();
    const incoming = await readIncoming(candidate);
    if (incoming === null) continue;
    enqueueSkillLinks(candidate, incoming);
    const incomingHash = hash(incoming);
    const current = await bytes(root, candidate);
    const currentHash = current === null ? null : localHash(current, incomingHash);
    entries.push({ target: candidate, source: candidate, baseHash: null, currentHash, incomingHash, added: true, migrationReasons: [], conflict: currentHash !== null && currentHash !== incomingHash });
    payloads.set(`.baseline/updates/${commit}/files/${candidate}`, incoming);
  }
  const stage = { schemaVersion: 1, commit, platformProfile: config.platformProfile, managedHash: hash(await bytes(root, '.baseline/managed-files.json')), configHash: hash(await bytes(root, 'baseline.config.json')), exceptionsHash: hash(await bytes(root, 'audit/design-gate-exceptions.json')), entries, retired };
  // All reads and validation finish before any staging writes.
  for (const [relative, incoming] of payloads) {
    const target = await file(root, relative); await fs.mkdir(path.dirname(target), { recursive: true }); await fs.writeFile(target, incoming, { flag: 'wx' });
  }
  await fs.mkdir(path.dirname(await file(root, stagedFile)), { recursive: true });
  await fs.writeFile(await file(root, stagedFile), json(stage), { flag: 'wx' });
  return stage;
}

export async function applyBaseline({ root = process.cwd(), commit } = {}) {
  if (!/^[a-f0-9]{40}$/.test(commit ?? '')) throw new Error('--apply requires an immutable commit SHA');
  const { config, managed } = await context(root);
  const stage = await readJSON(root, `.baseline/updates/${commit}/stage.json`);
  if (stage.schemaVersion !== 1 || stage.commit !== commit || stage.platformProfile !== config.platformProfile || !Array.isArray(stage.entries) || (stage.retired !== undefined && !Array.isArray(stage.retired))) throw new Error('Invalid update stage');
  for (const [relative, expected] of [['.baseline/managed-files.json', stage.managedHash], ['baseline.config.json', stage.configHash], ['audit/design-gate-exceptions.json', stage.exceptionsHash]]) {
    if (!digest(expected) || hash(await bytes(root, relative)) !== expected) throw new Error('Project metadata changed after staging; restage the update');
  }
  const exceptions = await readJSON(root, 'audit/design-gate-exceptions.json');
  const writes = [], conflicts = [], migrations = {}, seen = new Set(), retired = [];
  for (const entry of stage.entries) {
    safe(entry.target);
    const isAddedSkill = entry.added === true;
    const record = isAddedSkill ? { ownership: 'shared', source: entry.target } : managed.files[entry.target];
    if (seen.has(entry.target) || !record || !selected(entry.target, record, config.skills) || entry.source !== record.source || !digest(entry.incomingHash)) throw new Error('Stage exceeds installed profile membership');
    if (isAddedSkill ? (entry.baseHash !== null || Object.hasOwn(managed.files, entry.target) || !entry.target.startsWith('.agents/skills/')) : entry.baseHash !== record.sha256) throw new Error('Stage exceeds installed profile membership');
    seen.add(entry.target);
    const current = await bytes(root, entry.target);
    const currentHash = current === null ? null : localHash(current, isAddedSkill ? null : record.sha256, entry.incomingHash);
    if (entry.currentHash !== currentHash) throw new Error('Local file changed after staging: ' + entry.target);
    const incoming = await bytes(root, `.baseline/updates/${commit}/files/${entry.target}`);
    if (!incoming || hash(incoming) !== entry.incomingHash) throw new Error('Staged bytes changed: ' + entry.target);
    const migration = await migrationReasons(root, entry.target, incoming);
    if (migration.length) { conflicts.push(entry.target); migrations[entry.target] = migration; continue; }
    if (isAddedSkill ? (currentHash !== null && currentHash !== entry.incomingHash) : (currentHash !== record.sha256 && currentHash !== entry.incomingHash)) { conflicts.push(entry.target); continue; }
    writes.push([entry.target, incoming]);
    managed.files[entry.target] = { ...record, sha256: entry.incomingHash, lastUpdateCommit: commit };
    const gate = exceptions.find(e => e.path === entry.target);
    if (gate && current && gate.sha256 === hash(String(current).replaceAll('\r\n', '\n'))) {
      gate.sha256 = hash(String(incoming).replaceAll('\r\n', '\n'));
      gate.reason = `Shared infrastructure update from Baseline ${commit}; locally calibrated or modified files are excluded.`;
    }
  }
  // Upstream no longer has these sources. The site's file is never deleted here; once the owner has
  // removed it, its record goes too, so later updates stop reporting it.
  for (const item of stage.retired ?? []) {
    safe(item.target);
    const record = managed.files[item.target];
    if (seen.has(item.target) || !record || !selected(item.target, record, config.skills) || item.source !== record.source || item.baseHash !== record.sha256) throw new Error('Stage exceeds installed profile membership');
    seen.add(item.target);
    const present = await bytes(root, item.target) !== null;
    if (!present) delete managed.files[item.target];
    retired.push({ target: item.target, source: item.source, present, record: present ? 'kept' : 'removed' });
  }
  // Preflight every path/hash before applying any update; no force overwrite option.
  for (const [relative, incoming] of writes) {
    const target = await file(root, relative);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, incoming);
  }
  managed.lastSync = { commit, applied: writes.map(([f]) => f), conflicts, migrations, ...(retired.length ? { retired } : {}) };
  const exceptionBytes = json(exceptions);
  if (managed.files['audit/design-gate-exceptions.json']) managed.files['audit/design-gate-exceptions.json'].sha256 = hash(exceptionBytes);
  await fs.writeFile(await file(root, 'audit/design-gate-exceptions.json'), exceptionBytes);
  await fs.writeFile(await file(root, '.baseline/managed-files.json'), json(managed));
  return managed.lastSync;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    if (args.length === 1 && args[0] === '--help') console.log('sync:baseline -- --ref <40-char-SHA> (stage); --apply <SHA> (apply unchanged files, preserve conflicts). Review .baseline/updates/<SHA>/ first.');
    else {
      if (args.length !== 2 || !['--ref', '--apply'].includes(args[0])) throw new Error('Use --ref <SHA> to stage or --apply <SHA> after review');
      console.log(json(await (args[0] === '--ref' ? stageBaseline : applyBaseline)({ commit: args[1] })));
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
