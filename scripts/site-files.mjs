// Baseline-owned code in a built site: what is current, behind, edited or missing, and adopting it.
//
//   npm run site:files -- --site <path> [--files a,b] [--apply] [--json]
//
// Run from this Baseline checkout. Candidates are the files Baseline ships to the site's platform
// (profiles/file-inventory.json) under src/components, src/lib, src/layouts, src/dev, scripts and
// tests, minus what the site owns (Base.astro, pages, content, config, global.css). Skills are not
// handled here: sync:site-skills keeps their receipts and backups. Each file is compared with
// Baseline's committed HEAD, line endings ignored:
// - current: the site has Baseline's bytes;
// - behind: the site has a version Baseline once committed, or the version recorded the last time
//   this tool adopted it, so nobody edited it there and it can be replaced;
// - edited: the site changed it. It is never replaced; Baseline's version is written beside the
//   site's own under .baseline/incoming/<commit>/ to merge by hand;
// - missing: Baseline has it and the site does not. Adopted only when named with --files, because a
//   new file usually needs wiring;
// - blocked: the incoming version imports a local file or package the site does not have (and that
//   this run does not bring along, so name a file's new dependencies with it).
// Without --files, --apply copies every behind file and writes Baseline's version of every edited one
// to .baseline/incoming/. With --files a,b it touches exactly the named files, behind or missing, and
// leaves every other file alone: a site that is a full Baseline fork would otherwise take Baseline's
// own repository tests. Replaced originals are kept under .baseline/backups/<commit>/, and every
// current or adopted file is recorded with its hash and commit in .baseline/owned-files.json, so the
// next run knows the site never touched them. Nothing else is written. Line endings follow
// Baseline's committed (LF) bytes; Git normalizes them on commit.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { argumentsOf, isMain } from './infrastructure-io.mjs';
import { ownershipOf } from './init-profile.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const RECEIPT = '.baseline/owned-files.json';
const MANAGED = '.baseline/managed-files.json';
const CODE = /^(?:src\/(?:components|lib|layouts|dev)\/|scripts\/|tests\/)/;
const hash = value => createHash('sha256').update(value).digest('hex');
const lf = bytes => bytes.includes(0) ? bytes : Buffer.from(bytes.toString('utf8').replaceAll('\r\n', '\n'));
const git = (args, input) => execFileSync('git', ['-C', ROOT, ...args], { input, stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 128 * 1024 * 1024 });
const knownBlobs = new Map();

/** Read multiple `HEAD:<path>` blobs in one `git cat-file --batch` call. */
function readHeadFiles(sources) {
  const result = new Map();
  if (!sources.length) return result;
  const output = git(['cat-file', '--batch'], sources.map(source => `HEAD:${source}\n`).join(''));
  let offset = 0;
  for (const source of sources) {
    const newline = output.indexOf(0x0a, offset);
    if (newline === -1) throw Error(`Truncated git cat-file header for ${source}`);
    const header = output.toString('utf8', offset, newline).replace(/\r$/, '');
    offset = newline + 1;
    const match = /^([0-9a-f]{40})\s+(\S+)\s+(\d+)$/.exec(header);
    if (!match || match[2] !== 'blob') throw Error(`Unexpected git object for ${source}: ${header}`);
    const size = Number(match[3]);
    result.set(source, output.subarray(offset, offset + size));
    offset += size + 1;
  }
  return result;
}

/** The site's platform: an EmDash dependency, else the static profile from baseline.config.json. */
export function platformOf(site) {
  const pkg = JSON.parse(fs.readFileSync(path.join(site, 'package.json'), 'utf8'));
  if ({ ...pkg.dependencies, ...pkg.devDependencies }.emdash) return 'emdash';
  const config = path.join(site, 'baseline.config.json');
  return fs.existsSync(config) && JSON.parse(fs.readFileSync(config, 'utf8')).platformProfile === 'static-sveltia' ? 'static-sveltia' : 'static';
}

/** Baseline source path → site target for every shipped code file of a platform. */
export function candidates(inventory, platform) {
  const result = [];
  for (const [source, record] of Object.entries(inventory.files)) {
    const kinds = platform === 'emdash' ? ['shared', 'emdash-only'] : ['shared', 'static-overlay', ...(platform === 'static-sveltia' ? ['static-sveltia-overlay'] : [])];
    if (!kinds.includes(record.disposition)) continue;
    if (platform !== 'emdash' && record.disposition === 'shared' && record.static !== 'copy') continue;
    const target = record.target ?? source;
    if (!CODE.test(target) || ownershipOf(target) !== 'shared') continue;
    result.push({ source, target });
  }
  return result.sort((a, b) => a.target.localeCompare(b.target));
}

function blobKnown(bytes, commit, source) {
  const blob = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  const key = `${commit}:${blob}`;
  if (knownBlobs.has(key)) return knownBlobs.get(key);
  let known = false;
  try {
    if (git(['cat-file', '-t', blob]).toString('utf8').trim() === 'blob') {
      if (source) {
        known = Boolean(git(['log', '-1', '--format=%H', `--find-object=${blob}`, 'HEAD', '--', source]).toString('utf8').trim());
      }
      if (!known) {
        known = Boolean(git(['log', '-1', '--format=%H', `--find-object=${blob}`, 'HEAD']).toString('utf8').trim());
      }
    }
  } catch {}
  knownBlobs.set(key, known);
  return known;
}

/** Local imports and packages the incoming bytes need that the site lacks. */
export function missingImports(target, incoming, has, declared) {
  if (!/\.(?:astro|[cm]?js|ts|css)$/.test(target)) return [];
  const reasons = [];
  // Real import statements only: comments (JSDoc `import('…')` types) and strings in tests are not imports.
  const code = incoming.toString('utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const specifiers = [
    ...code.matchAll(/^\s*(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/gm),
    ...code.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm),
    ...code.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g),
    ...code.matchAll(/^\s*@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/gm),
  ].map(match => match[1]);
  for (const specifier of specifiers) {
    if (/^(?:node:|astro:|virtual:|https?:|data:|#|\/)/.test(specifier)) continue;
    if (!specifier.startsWith('.') && !/^(?:@[\w.-]+\/)?[\w.-]+(?:\/.*)?$/.test(specifier)) continue;
    if (specifier.startsWith('.')) {
      const relative = path.posix.normalize(path.posix.join(path.posix.dirname(target), specifier.split(/[?#]/)[0]));
      const options = path.posix.extname(relative) ? [relative] : [relative, ...['.ts', '.js', '.mjs', '.astro', '/index.ts', '/index.js'].map(ext => relative + ext)];
      if (!options.some(has)) reasons.push('local ' + specifier);
    } else {
      const name = specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0];
      if (!declared.has(name)) reasons.push('package ' + name);
    }
  }
  return [...new Set(reasons)];
}

export function plan(site, { files = [] } = {}) {
  const inventory = JSON.parse(git(['show', 'HEAD:profiles/file-inventory.json']).toString('utf8'));
  const commit = git(['rev-parse', 'HEAD']).toString().trim();
  const platform = platformOf(site);
  const receiptFile = path.join(site, RECEIPT);
  const receipt = fs.existsSync(receiptFile) ? JSON.parse(fs.readFileSync(receiptFile, 'utf8')) : { schemaVersion: 1, files: {} };
  const pkg = JSON.parse(fs.readFileSync(path.join(site, 'package.json'), 'utf8'));
  const declared = new Set(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }));
  const all = candidates(inventory, platform);
  const unknown = files.filter(file => !all.some(entry => entry.target === file));
  if (unknown.length) throw Error('Not a Baseline-owned code file for this platform: ' + unknown.join(', '));
  const incomingBySource = readHeadFiles(all.map(entry => entry.source));
  const entries = all.map(({ source, target }) => {
    const incoming = incomingBySource.get(source);
    const local = path.join(site, target);
    if (!fs.existsSync(local)) return { source, target, status: 'missing', incoming };
    const current = lf(fs.readFileSync(local));
    if (current.equals(incoming)) return { source, target, status: 'current', incoming };
    const recorded = receipt.files?.[target]?.sha256 === hash(current);
    return { source, target, status: recorded || blobKnown(current, commit, source) ? 'behind' : 'edited', incoming };
  });
  // Named files are exactly what this run adopts; without names, every behind file is, plus any
  // missing Baseline-owned scripts/lib/ sibling module those behind files import transitively.
  const named = files.length ? new Set(files) : null;
  const entryByTarget = new Map(entries.map(entry => [entry.target, entry]));
  const adopting = new Set(entries.filter(entry => named ? named.has(entry.target) && ['behind', 'missing'].includes(entry.status) : entry.status === 'behind').map(entry => entry.target));
  const has = file => adopting.has(file) || fs.existsSync(path.join(site, file));
  if (!named) {
    for (let changed = true; changed;) {
      changed = false;
      for (const entry of entries) {
        if (!adopting.has(entry.target) || !/\.(?:astro|[cm]?js|ts|css)$/.test(entry.target)) continue;
        for (const reason of missingImports(entry.target, entry.incoming, has, declared)) {
          if (!reason.startsWith('local ')) continue;
          const relative = path.posix.normalize(path.posix.join(path.posix.dirname(entry.target), reason.slice(6).split(/[?#]/)[0]));
          const options = path.posix.extname(relative) ? [relative] : [relative, ...['.ts', '.js', '.mjs', '.astro', '/index.ts', '/index.js'].map(ext => relative + ext)];
          for (const candidate of options) {
            const dep = entryByTarget.get(candidate);
            if (dep && dep.status === 'missing' && dep.target.startsWith('scripts/lib/') && !adopting.has(dep.target)) {
              adopting.add(dep.target);
              changed = true;
            }
          }
        }
      }
    }
  }
  // Blocking one file can block another that imports it, in any order: repeat until nothing changes.
  for (let changed = true; changed;) {
    changed = false;
    for (const entry of entries) {
      if (!adopting.has(entry.target)) continue;
      const needs = missingImports(entry.target, entry.incoming, has, declared);
      if (needs.length) { entry.status = 'blocked'; entry.needs = needs; adopting.delete(entry.target); changed = true; }
    }
  }
  return { site, platform, commit, entries, adopting: [...adopting].sort(), named: named ? [...named].sort() : null, receipt };
}

export function apply(result) {
  const { site, commit, entries, adopting, named, receipt } = result;
  const short = commit.slice(0, 12);
  const write = (file, bytes) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, bytes); };
  const written = [];
  for (const entry of entries) {
    if (entry.status === 'edited' && (!named || named.includes(entry.target))) write(path.join(site, '.baseline/incoming', short, entry.target), entry.incoming);
    if (!adopting.includes(entry.target)) continue;
    const local = path.join(site, entry.target);
    if (fs.existsSync(local)) write(path.join(site, '.baseline/backups', short, entry.target), fs.readFileSync(local));
    write(local, entry.incoming); written.push(entry.target);
  }
  receipt.schemaVersion = 1;
  receipt.baseline = { repository: 'https://github.com/Vermeulen-Solutions/baseline', commit };
  receipt.files ??= {};
  for (const entry of entries) {
    if (entry.status === 'current' || written.includes(entry.target)) receipt.files[entry.target] = { source: entry.source, sha256: hash(entry.incoming), commit: entry.status === 'current' && receipt.files[entry.target]?.sha256 === hash(entry.incoming) ? receipt.files[entry.target].commit : commit };
  }
  receipt.files = Object.fromEntries(Object.entries(receipt.files).sort(([a], [b]) => a.localeCompare(b)));
  write(path.join(site, RECEIPT), JSON.stringify(receipt, null, 2) + '\n');
  // A static site's sync:baseline keeps its own record of the files it manages. Record the new
  // bytes there too, or its next run would read this update as a local edit.
  const managedPath = path.join(site, MANAGED);
  if (written.length && fs.existsSync(managedPath)) {
    const managed = JSON.parse(fs.readFileSync(managedPath, 'utf8'));
    const files = managed.files ?? managed;
    let touched = false;
    for (const entry of entries) {
      if (!written.includes(entry.target) || !files[entry.target]) continue;
      files[entry.target].sha256 = hash(entry.incoming);
      files[entry.target].lastUpdateCommit = commit;
      touched = true;
    }
    if (touched) write(managedPath, JSON.stringify(managed, null, 2) + '\n');
  }
  return written;
}

function summary(result) {
  const groups = {};
  for (const entry of result.entries) (groups[entry.status] ??= []).push(entry.needs ? `${entry.target} (needs ${entry.needs.join(', ')})` : entry.target);
  return { site: result.site, platform: result.platform, baseline: result.commit, adopting: result.adopting, ...Object.fromEntries(Object.entries(groups).map(([status, list]) => [status, status === 'current' ? list.length : list])) };
}

if (isMain(import.meta.url)) {
  try {
    const args = argumentsOf(process.argv.slice(2), ['--site', '--files'], ['--apply', '--json', '--help']);
    if (args.help || !args.site) { console.log('site:files -- --site <path> [--files a,b] [--apply] [--json]\n  --apply alone replaces every behind file; with --files it writes only the named files.'); process.exitCode = args.help ? 0 : 1; }
    else {
      const result = plan(path.resolve(args.site), { files: args.files ? args.files.split(',').map(file => file.trim()).filter(Boolean) : [] });
      const report = summary(result);
      if (args.apply) report.written = apply(result);
      console.log(args.json ? JSON.stringify(report, null, 2) : Object.entries(report).map(([key, value]) => `${key}: ${Array.isArray(value) ? (value.length ? '\n  ' + value.join('\n  ') : '-') : value}`).join('\n'));
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
