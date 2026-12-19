// Read-only status of every site in a fleet, compared with this checkout's pinned standards.
//
//   npm run fleet:status -- --config <private fleet.json> [--out <STATUS.md>] [--json]
//
// fleet.json: { "sites": [ { "id": "example-site", "path": "../sites/example-site" } ] }
// Paths are relative to the config file. The config and the report belong in private storage;
// this script holds no site data. For each site it reads, without network or writes:
// - Git: remote, branch, HEAD, last commit date, uncommitted files, ahead/behind its upstream as of
//   the last fetch;
// - kind: a generated Baseline project (baseline.config.json), an earlier Baseline copy (Baseline's
//   art-direction gate is present), or another project;
// - hosting from its config files (Wrangler, Netlify, Vercel, Firebase);
// - Astro, EmDash and adapter versions as locked (package-lock.json) or declared, and engines.node;
// - for Baseline sites: each certified dependency and the Node range against standards/baselines/<STANDARD>.json,
//   plus two Workers delivery rules learned on live EmDash 1.5 updates (WORKERS_RULES);
// - when the release pins its distribution: each skill folder and sync/audit helper against the
//   release's content hashes, and the installed Impeccable version (standards-distribution.mjs).
// A site's page in sites/<id>.md next to the config is linked from the report when it exists.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { argumentsOf, cloudflareConfigOf, isMain } from './infrastructure-io.mjs';
import { STANDARD, satisfiesCertified } from './audit-site.mjs';
import { WORKERS_RULES, htmlCacheKeyedPerBuild, removedRuntimeLocals, versionAtLeast } from './workers-rules.mjs';
import { compareDistribution, distributionLags, upstreamSkillNotes } from './standards-distribution.mjs';
import { packageLockEvidence } from './package-lock-evidence.mjs';

export { WORKERS_RULES, htmlCacheKeyedPerBuild, versionAtLeast };

const root = fileURLToPath(new URL('../', import.meta.url));
const readJSON = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

export function loadFleet(configFile) {
  const config = readJSON(configFile);
  if (!config || !Array.isArray(config.sites) || !config.sites.length) throw new Error('fleet config needs a non-empty "sites" array');
  const seen = new Set();
  return config.sites.map(site => {
    if (typeof site?.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(site.id)) throw new Error(`site id must be lowercase letters, digits and hyphens: ${JSON.stringify(site?.id)}`);
    if (seen.has(site.id)) throw new Error(`duplicate site id: ${site.id}`);
    if (typeof site.path !== 'string' || !site.path.trim()) throw new Error(`site ${site.id} needs a path`);
    seen.add(site.id);
    const page = path.join(path.dirname(configFile), 'sites', `${site.id}.md`);
    return { id: site.id, path: path.resolve(path.dirname(configFile), site.path), page: fs.existsSync(page) ? `sites/${site.id}.md` : null, record: siteRecord(site) };
  });
}

// Optional hand-kept facts per site: what update tooling cannot read from a checkout.
export const SITE_STATUSES = ['live', 'preview', 'candidate', 'archived'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export function siteRecord(site) {
  const fail = message => { throw new Error(`site ${site.id}: ${message}`); };
  const text = (value, name) => { if (value !== undefined && (typeof value !== 'string' || !value.trim() || value.length > 300)) fail(`${name} must be a short string`); return value ?? null; };
  const status = site.status ?? 'live';
  if (!SITE_STATUSES.includes(status)) fail(`status must be one of ${SITE_STATUSES.join(', ')}`);
  const hosting = site.hosting ?? null;
  if (hosting !== null && (typeof hosting !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(hosting))) fail('hosting must be lowercase letters, digits and hyphens');
  const origins = site.origins ?? [];
  if (!Array.isArray(origins) || origins.some(origin => typeof origin !== 'string' || !/^https?:\/\/[^\s/]+/.test(origin))) fail('origins must be a list of http(s) URLs');
  let adopted = null;
  if (site.adopted !== undefined) {
    if (!/^\d+\.\d+\.\d+$/.test(site.adopted?.standards ?? '')) fail('adopted.standards must be a version like 0.3.0');
    if (site.adopted.date !== undefined && !DATE.test(site.adopted.date)) fail('adopted.date must be YYYY-MM-DD');
    adopted = { standards: site.adopted.standards, date: site.adopted.date ?? null };
  }
  let deploy = null;
  if (site.deploy !== undefined) {
    if (!DATE.test(site.deploy?.date ?? '')) fail('deploy.date must be YYYY-MM-DD');
    deploy = { date: site.deploy.date, version: text(site.deploy.version, 'deploy.version'), rollback: text(site.deploy.rollback, 'deploy.rollback'), log: text(site.deploy.log, 'deploy.log') };
  }
  return { status, hosting, origins, adopted, deploy };
}

function git(dir, args) { try { return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } }

export function repositoryName(url) {
  if (!url) return null;
  const match = /github\.com[:/](.+?)(?:\.git)?\/?$/.exec(url);
  return match ? match[1] : url.replace(/^.*@/, '');
}

function gitState(dir) {
  if (git(dir, ['rev-parse', '--is-inside-work-tree']) !== 'true') return null;
  const counts = git(dir, ['rev-list', '--left-right', '--count', '@{u}...HEAD']);
  const [behind, ahead] = counts ? counts.split(/\s+/).map(Number) : [null, null];
  return {
    repository: repositoryName(git(dir, ['remote', 'get-url', 'origin'])),
    branch: git(dir, ['branch', '--show-current']) || null,
    head: git(dir, ['rev-parse', '--short', 'HEAD']),
    lastCommit: git(dir, ['log', '-1', '--format=%cs']),
    uncommitted: (git(dir, ['status', '--porcelain']) ?? '').split('\n').filter(Boolean).length,
    ahead, behind,
  };
}

export function hostingOf(dir) {
  const has = name => fs.existsSync(path.join(dir, name));
  if (cloudflareConfigOf(dir).kind) return 'cloudflare';
  if (has('netlify.toml')) return 'netlify';
  if (has('vercel.json')) return 'vercel';
  if (has('firebase.json')) return 'firebase';
  return null;
}

export function kindOf(dir) {
  const config = readJSON(path.join(dir, 'baseline.config.json'));
  if (config) return { kind: 'baseline', profile: config.platformProfile ?? null, baselineCommit: config.source?.commit ?? null };
  if (fs.existsSync(path.join(dir, 'scripts/check-art-direction.mjs'))) return { kind: 'baseline-copy', profile: fs.existsSync(path.join(dir, 'node_modules/emdash')) || readJSON(path.join(dir, 'package.json'))?.dependencies?.emdash ? 'emdash' : null, baselineCommit: null };
  return { kind: 'other', profile: null, baselineCommit: null };
}

// The locked version from package-lock.json or pnpm-lock.yaml when observed, otherwise the declared range without its prefix.
export function versionsOf(dir, names) {
  const pkg = readJSON(path.join(dir, 'package.json')) ?? {};
  const evidence = packageLockEvidence(dir, pkg.packageManager);
  const lock = evidence.status === 'observed' ? null : readJSON(path.join(dir, 'package-lock.json'));
  const declared = { ...pkg.dependencies, ...pkg.devDependencies };
  const out = {};
  for (const name of names) {
    if (!declared[name]) continue;
    out[name] = evidence.status === 'observed'
      ? (evidence.entries.get(name)?.version ?? String(declared[name]).replace(/^[\^~=]/, ''))
      : (lock?.packages?.[`node_modules/${name}`]?.version ?? String(declared[name]).replace(/^[\^~=]/, ''));
  }
  return { versions: out, engines: pkg.engines?.node ?? null, hasLockfile: evidence.status === 'observed' || Boolean(lock) };
}

export function compareWithStandard(site, manifest) {
  const profile = manifest.runtimeProfiles['node-sqlite'];
  const behind = [];
  for (const [name, range] of Object.entries(profile.dependencies)) {
    const observed = site.versions[name];
    if (observed && !satisfiesCertified(observed, range)) behind.push(`${name} ${observed} (certified ${range})`);
  }
  // A Workers site pins the EmDash adapter to exactly the core version.
  const adapter = site.versions['@emdash-cms/cloudflare'];
  if (adapter && adapter !== profile.dependencies.emdash) behind.push(`@emdash-cms/cloudflare ${adapter} (needs ${profile.dependencies.emdash})`);
  const astroAdapter = site.versions['@astrojs/cloudflare'];
  if (astroAdapter && site.versions.emdash && versionAtLeast(site.versions.emdash, WORKERS_RULES.emdashFrom) && !versionAtLeast(astroAdapter, WORKERS_RULES.adapterMinimum)) behind.push(`@astrojs/cloudflare ${astroAdapter} (EmDash ${WORKERS_RULES.emdashFrom}+ on Workers needs ${WORKERS_RULES.adapterMinimum} or newer)`);
  if (site.cloudflareConfig === 'both') behind.push("both a Wrangler file and cloudflare.config.ts: cf ignores the Wrangler file, while Wrangler and Baseline's D1/R2 tools still read it (keep one; docs/cloudflare-cli.md)");
  if (site.htmlCacheKeyedPerBuild === false) behind.push('HTML edge cache keyed by URL only (key it per build, or retain previous build assets on deploy, before the next deploy)');
  if (site.removedRuntimeLocals?.length) behind.push(`reads locals.runtime.ctx/env/cf/caches, which throw on Workers with Astro 6+: ${site.removedRuntimeLocals.join(', ')} (use locals.cfContext)`);
  const compact = value => String(value).replaceAll(/\s/g, '');
  if (site.engines && compact(site.engines) !== compact(profile.nodeEngineRange)) behind.push(`Node range ${site.engines} (certified ${profile.nodeEngineRange})`);
  return { standard: manifest.standardsVersion, current: behind.length === 0, behind };
}

export function siteStatus({ id, path: dir, page = null, record = siteRecord({ id }) }, manifest) {
  if (!fs.existsSync(dir)) return { id, path: dir, page, record, missing: true };
  const kind = kindOf(dir);
  const names = ['astro', 'emdash', '@emdash-cms/cloudflare', '@astrojs/cloudflare', '@astrojs/node', '@astrojs/netlify', 'wrangler', ...Object.keys(manifest.runtimeProfiles['node-sqlite'].dependencies)];
  const { versions, engines, hasLockfile } = versionsOf(dir, [...new Set(names)]);
  const hosting = hostingOf(dir) ?? record.hosting ?? null;
  const status = { id, path: dir, page, record, ...kind, hosting, versions, engines, hasLockfile, git: gitState(dir), cloudflareConfig: hosting === 'cloudflare' ? cloudflareConfigOf(dir).kind : null, htmlCacheKeyedPerBuild: hosting === 'cloudflare' ? htmlCacheKeyedPerBuild(dir) : null, removedRuntimeLocals: hosting === 'cloudflare' ? removedRuntimeLocals(dir) : null };
  status.standards = kind.kind === 'other' ? null : compareWithStandard(status, manifest);
  if (status.standards && manifest.distribution) {
    status.distribution = compareDistribution(dir, manifest.distribution, kind.profile === 'emdash' ? 'emdash' : 'static');
    status.standards.distributionBehind = distributionLags(status.distribution);
    status.standards.upstreamNotes = upstreamSkillNotes(status.distribution);
    status.standards.current = status.standards.current && status.standards.distributionBehind.length === 0;
  }
  // The record names the release a site was last brought to; its notes are what an update reads next.
  if (status.standards && record.adopted && record.adopted.standards !== manifest.standardsVersion) {
    status.standards.recordBehind = [`fleet record says standards ${record.adopted.standards}: follow the release notes after it, then record ${manifest.standardsVersion}`];
    status.standards.current = false;
  }
  return status;
}

export function notCheckedFor(sites, manifest = null) {
  const list = Array.isArray(sites) ? sites : [];
  const present = list.filter(site => !site.missing);
  const withOrigins = list.filter(site => site.record?.origins?.length).map(site => site.id);
  const missing = list.filter(site => site.missing).map(site => site.id);
  const noGit = present.filter(site => !site.git).map(site => site.id);
  const noUpstream = present.filter(site => site.git && (!site.git.repository || (site.git.ahead === null && site.git.behind === null))).map(site => site.id);
  const noLock = present.filter(site => site.hasLockfile === false).map(site => site.id);
  const nonBaseline = present.filter(site => !site.standards).map(site => site.id);
  const items = [
    {
      check: 'live-checks',
      reason: 'Live HTTP and deploy checks are not run by fleet:status (reads local checkouts only; run check:live per origin).',
      ...(withOrigins.length ? { sites: withOrigins } : {}),
    },
    {
      check: 'git-remote-fetch',
      reason: 'Git remotes are not fetched; ahead/behind counts reflect each checkout\'s last local fetch.',
    },
    {
      check: 'credentials-and-secrets',
      reason: 'Hosting, CMS, and repository credentials or secrets are absent or not read; remote bindings and production secrets are unchecked.',
    },
  ];
  if (missing.length) items.push({ check: 'missing-checkouts', reason: 'Local checkout folder was not found on disk.', sites: missing });
  if (noGit.length) items.push({ check: 'git-missing-repo', reason: 'Checkout is not a Git repository.', sites: noGit });
  if (noUpstream.length) items.push({ check: 'git-untracked-upstream', reason: 'Git origin remote or upstream tracking branch is missing (ahead/behind unavailable).', sites: noUpstream });
  if (noLock.length) items.push({ check: 'lockfile-missing', reason: 'No supported package-lock.json or pnpm-lock.yaml found; dependency versions reflect declared package.json ranges instead of locked installs.', sites: noLock });
  if (nonBaseline.length) items.push({ check: 'non-baseline-projects', reason: 'Not a Baseline project; excluded from Baseline standards comparison.', sites: nonBaseline });
  if (manifest && !manifest.distribution) items.push({ check: 'distribution-pins', reason: 'Standards manifest has no distribution pins; skill and helper hashes were not compared.' });
  return items;
}

export function fleetStatus(configFile, { baselineRoot = root } = {}) {
  const manifest = readJSON(path.join(baselineRoot, `standards/baselines/${STANDARD.version}.json`));
  if (!manifest) throw new Error(`standards baseline ${STANDARD.version} not found in this checkout`);
  const sites = loadFleet(configFile).map(site => siteStatus(site, manifest));
  return { generatedAt: new Date().toISOString(), standard: STANDARD.version, sites, notChecked: notCheckedFor(sites, manifest) };
}

const cell = value => value === null || value === undefined || value === '' ? '-' : String(value).replaceAll('|', '\\|');

function gitCell(g) {
  if (!g) return 'not a Git repository';
  return `${g.branch ?? 'detached'} ${g.head} (${g.lastCommit})${g.uncommitted ? `, ${g.uncommitted} uncommitted` : ''}${g.ahead ? `, ${g.ahead} unpushed` : ''}${g.behind ? `, ${g.behind} to pull` : ''}`;
}

function skillsCell(site) {
  const d = site.distribution;
  if (!d) return 'not pinned';
  const parts = [];
  if (d.skills.differs.length) parts.push(`${d.skills.differs.length} differ`);
  if (d.skills.missing.length) parts.push(`${d.skills.missing.length} missing`);
  const upstream = d.skills.upstreamDiffers?.length ?? 0;
  if (!parts.length) return upstream ? `current (${d.skills.current.length}), ${upstream} upstream` : `current (${d.skills.current.length})`;
  if (upstream) parts.push(`${upstream} upstream`);
  return parts.join(', ');
}

function helpersCell(site) {
  const d = site.distribution;
  if (!d) return 'not pinned';
  if (!d.tools.current.length && !d.tools.differs.length) return 'none installed';
  return d.tools.differs.length ? `${d.tools.differs.length} differ` : `current (${d.tools.current.length})`;
}

export function markdownStatus(report) {
  const link = site => site.page ? `[${cell(site.id)}](${site.page})` : cell(site.id);
  const baseline = report.sites.filter(site => site.missing || site.standards);
  const others = report.sites.filter(site => !site.missing && !site.standards);
  const current = baseline.filter(site => site.standards?.current).length;
  const lines = [
    '# Fleet status',
    '',
    `Generated ${report.generatedAt.slice(0, 16).replace('T', ' ')} UTC against Baseline standards ${report.standard}, from local checkouts (Git ahead/behind as of each checkout's last fetch).`,
    '',
    `**${current} of ${baseline.length} Baseline sites match standards ${report.standard}.**`,
    '',
    '## Baseline sites',
    '',
    '| Site | Kind | Hosting | Astro | EmDash | Dependencies | Skills | Helpers | Git |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const site of baseline) {
    if (site.missing) { lines.push(`| ${link(site)} | missing | - | - | - | - | - | - | folder not found |`); continue; }
    const kind = site.kind === 'baseline' ? `${site.profile ?? 'generated'}` : `copy${site.profile ? ` (${site.profile})` : ''}`;
    const dependencies = site.standards.behind.length ? `behind: ${site.standards.behind.length}` : 'current';
    lines.push(`| ${link(site)} | ${cell(kind)} | ${cell(site.hosting)} | ${cell(site.versions.astro)} | ${cell(site.versions.emdash)} | ${dependencies} | ${skillsCell(site)} | ${helpersCell(site)} | ${cell(gitCell(site.git))} |`);
  }
  const behind = baseline.filter(site => site.standards && !site.standards.current);
  if (behind.length) {
    lines.push('', `## What each site needs for ${report.standard}`, '');
    for (const site of behind) {
      lines.push(`### ${site.id}`, '');
      for (const item of site.standards.behind) lines.push(`- ${item}`);
      for (const item of site.standards.distributionBehind ?? []) lines.push(`- ${item}`);
      for (const item of site.standards.recordBehind ?? []) lines.push(`- ${item}`);
      lines.push('');
    }
    lines.pop();
  }
  const informational = baseline.filter(site => site.standards?.upstreamNotes?.length);
  if (informational.length) {
    lines.push('', '## Upstream skill notes (informational)', '', 'Upstream-mirrored EmDash skills track `emdash-cms/emdash` by commit rather than npm semver and do not block standards parity.', '');
    for (const site of informational) {
      lines.push(`- **${site.id}**: ${site.standards.upstreamNotes.join('; ')}`);
    }
  }
  const recorded = report.sites.filter(site => site.record && (site.record.origins.length || site.record.deploy || site.record.adopted || site.record.status !== 'live'));
  if (recorded.length) {
    lines.push('', '## Deployments', '', 'From the fleet record (hand-kept): what a checkout cannot show.', '', '| Site | Status | Origins | Adopted | Last deploy | Rollback |', '| --- | --- | --- | --- | --- | --- |');
    for (const site of recorded) {
      const { status, origins, adopted, deploy } = site.record;
      const deployed = deploy ? `${deploy.date}${deploy.version ? ` (${deploy.version})` : ''}${deploy.log ? `, log: ${deploy.log}` : ''}` : null;
      lines.push(`| ${link(site)} | ${status} | ${cell(origins.join(', '))} | ${cell(adopted ? `${adopted.standards}${adopted.date ? ` (${adopted.date})` : ''}` : null)} | ${cell(deployed)} | ${cell(deploy?.rollback)} |`);
    }
  }
  if (others.length) {
    lines.push('', '## Other projects', '', 'Not built from Baseline; listed for the record, not compared.', '', '| Site | Hosting | Astro | Git |', '| --- | --- | --- | --- |');
    for (const site of others) lines.push(`| ${link(site)} | ${cell(site.hosting)} | ${cell(site.versions.astro)} | ${cell(gitCell(site.git))} |`);
  }
  const notChecked = report.notChecked ?? notCheckedFor(report.sites ?? []);
  if (notChecked.length) {
    lines.push('', '## Not checked and why', '');
    for (const item of notChecked) {
      const target = item.sites?.length ? ` (${item.sites.join(', ')})` : '';
      lines.push(`- **${item.check}**: ${item.reason}${target}`);
    }
  }
  return lines.join('\n') + '\n';
}

if (isMain(import.meta.url)) {
  try {
    const args = argumentsOf(process.argv.slice(2), ['--config', '--out'], ['--json']);
    if (!args.config) throw new Error('Usage: npm run fleet:status -- --config <fleet.json> [--out <STATUS.md>] [--json]');
    const report = fleetStatus(path.resolve(args.config));
    if (args.json) console.log(JSON.stringify(report, null, 2));
    const markdown = markdownStatus(report);
    if (args.out) fs.writeFileSync(path.resolve(args.out), markdown);
    if (!args.json) process.stdout.write(markdown);
  } catch (error) {
    console.error(`[fleet-status] ${error.message}`);
    process.exitCode = 1;
  }
}
