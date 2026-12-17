import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ARTIFACT_PATH_PATTERNS = [
  /^audit\/look\//,
  /^audit\/visual-concepts\//,
  /^\.emdash\/checks\//,
];

const SHIPPED_PATH_PATTERNS = [
  /^\.agents\/skills\/(?!baseline-review-loop\/)/,
  /^src\//,
  /^scripts\//,
  /^profiles\//,
  /^seed\//,
  /^public\//,
  /^docs\/(?!plans\/)/,
  /^package(-lock)?\.json$/,
  /^astro\.config\.mjs$/,
  /^AGENTS\.md$/,
  /^\.emdash\/(upstream-skills|impeccable-source|site-skills)\.json$/,
];

function isClientSiteCheckout(cwd) {
  if (existsSync(path.join(cwd, 'PRODUCT.md'))) return true;
  const agentsPath = path.join(cwd, 'AGENTS.md');
  if (!existsSync(agentsPath)) return false;
  try {
    const raw = readFileSync(agentsPath, 'utf8');
    let fence = null;
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*(`{3,}|~{3,})/);
      if (m) {
        if (!fence) fence = m[1];
        else if (m[1][0] === fence[0] && m[1].length >= fence.length) fence = null;
        continue;
      }
      if (!fence && /^## Art Direction Record\s*$/i.test(line)) return true;
    }
  } catch {}
  return false;
}

const isShippedPath = file => SHIPPED_PATH_PATTERNS.some(rule => rule.test(file));
const isAccidentalArtifact = (file, { clientSite = false } = {}) => {
  if (clientSite && /^audit\/visual-concepts\//.test(file)) return false;
  return ARTIFACT_PATH_PATTERNS.some(rule => rule.test(file));
};

function runGit(cwd, args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trimEnd();
}

function tryGit(cwd, args) {
  try {
    return { ok: true, out: runGit(cwd, args) };
  } catch (error) {
    return {
      ok: false,
      out: (error.stdout || '').toString().trimEnd(),
      err: (error.stderr || error.message || '').toString().trimEnd(),
      status: error.status ?? 1,
    };
  }
}

function resolveDefaultBase(cwd) {
  for (const candidate of ['origin/main', 'main', 'origin/master', 'master']) {
    if (tryGit(cwd, ['rev-parse', '--verify', candidate]).ok) return candidate;
  }
  return 'HEAD';
}

function parsePorcelainPaths(statusOutput) {
  if (!statusOutput) return [];
  return statusOutput
    .split(/\r?\n/)
    .filter(Boolean)
    .map(line => line.slice(3).replace(/^.* -> /, '').replace(/\\/g, '/'));
}

function parseArgs(argv) {
  const options = { base: null, json: false, checkGh: true, requirePr: false, cwd: process.cwd() };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') options.json = true;
    else if (arg === '--no-gh') options.checkGh = false;
    else if (arg === '--require-pr') options.requirePr = true;
    else if (arg === '--base' || arg.startsWith('--base=')) {
      const value = arg.includes('=') ? arg.slice('--base='.length) : argv[++i];
      if (!value || value.startsWith('--')) throw new Error('Missing value for --base');
      options.base = value;
    } else if (arg === '--cwd' || arg.startsWith('--cwd=')) {
      const value = arg.includes('=') ? arg.slice('--cwd='.length) : argv[++i];
      if (!value || value.startsWith('--')) throw new Error('Missing value for --cwd');
      options.cwd = path.resolve(value);
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

function inspectRemotePr(cwd, headSha) {
  try {
    const raw = execFileSync(
      'gh',
      ['pr', 'view', '--json', 'number,url,headRefOid,mergeable,reviewDecision,statusCheckRollup'],
      { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const pr = JSON.parse(raw);
    const checks = Array.isArray(pr.statusCheckRollup) ? pr.statusCheckRollup : [];
    const failedChecks = checks.filter(c => {
      const conclusion = String(c.conclusion || c.state || '').toUpperCase();
      return ['FAILURE', 'FAILED', 'ERROR', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED'].includes(conclusion);
    });
    const pendingChecks = checks.filter(c => {
      const status = String(c.status || c.state || '').toUpperCase();
      return ['IN_PROGRESS', 'QUEUED', 'PENDING', 'EXPECTED'].includes(status) && !c.conclusion;
    });
    const shaMatches = !pr.headRefOid || pr.headRefOid === headSha;
    let status = 'Pass';
    const notes = [];
    if (!shaMatches) {
      status = 'Fail';
      notes.push(`PR head ${pr.headRefOid} differs from local HEAD ${headSha}`);
    }
    if (failedChecks.length) {
      status = 'Fail';
      notes.push(`${failedChecks.length} failing CI check(s)`);
    } else if (pendingChecks.length) {
      status = 'Unknown';
      notes.push(`${pendingChecks.length} pending CI check(s)`);
    }
    if (pr.mergeable === 'CONFLICTING') {
      status = 'Fail';
      notes.push('GitHub reports merge conflicts');
    }
    if (pr.reviewDecision === 'CHANGES_REQUESTED') {
      status = 'Fail';
      notes.push('Changes requested in PR review');
    }
    return {
      id: 'remote-pr',
      label: 'Remote PR CI, approvals and threads',
      status,
      detail: notes.length ? notes.join('; ') : `PR #${pr.number || '?'} checks green at head SHA (review threads: Unknown via REST summary)`,
      prNumber: pr.number ?? null,
      prUrl: pr.url ?? null,
      reviewDecision: pr.reviewDecision || 'Unknown',
    };
  } catch {
    return {
      id: 'remote-pr',
      label: 'Remote PR CI, approvals and threads',
      status: 'Unknown',
      detail: 'Unknown: gh CLI unavailable, unauthenticated or no open PR for this branch',
    };
  }
}

export function assessMergeReadiness({ cwd = process.cwd(), base = null, checkGh = true, requirePr = false } = {}) {
  const headCheck = tryGit(cwd, ['rev-parse', 'HEAD']);
  if (!headCheck.ok) {
    throw new Error(`Not a Git repository with commits at ${cwd}: ${headCheck.err}`);
  }
  const headSha = headCheck.out;
  const shortSha = headSha.slice(0, 7);
  const branch = tryGit(cwd, ['branch', '--show-current']).out || '(detached)';
  const resolvedBase = base || resolveDefaultBase(cwd);
  const baseCheck = tryGit(cwd, ['rev-parse', '--verify', resolvedBase]);
  if (!baseCheck.ok) {
    throw new Error(`Base ref "${resolvedBase}" not found`);
  }

  const checks = [];

  // 1. Clean working tree
  const statusOut = runGit(cwd, ['status', '--porcelain']);
  const dirtyFiles = parsePorcelainPaths(statusOut);
  checks.push({
    id: 'working-tree',
    label: 'Clean working tree',
    status: dirtyFiles.length === 0 ? 'Pass' : 'Fail',
    detail: dirtyFiles.length === 0
      ? 'No uncommitted changes or untracked files'
      : `Dirty files (${dirtyFiles.length}): ${dirtyFiles.slice(0, 8).join(', ')}`,
    files: dirtyFiles,
  });

  // 2. Diff & accidental scratch/artifact paths
  const clientSite = isClientSiteCheckout(cwd);
  const diffRaw = runGit(cwd, ['diff', '--name-only', `${resolvedBase}...HEAD`]);
  const diffFiles = diffRaw ? diffRaw.split(/\r?\n/).filter(Boolean).map(p => p.replace(/\\/g, '/')) : [];
  const artifactHits = [...new Set([...diffFiles, ...dirtyFiles])].filter(file => isAccidentalArtifact(file, { clientSite }));
  checks.push({
    id: 'artifact-paths',
    label: 'No accidental scratch or audit artifact paths',
    status: artifactHits.length === 0 ? 'Pass' : 'Fail',
    detail: artifactHits.length === 0
      ? `Checked ${diffFiles.length} committed diff path(s)`
      : `Unexpected artifact/scratch paths: ${artifactHits.join(', ')}`,
    files: artifactHits,
  });

  // 3. Branch freshness and merge conflicts against base
  const behindRaw = tryGit(cwd, ['rev-list', '--count', `HEAD..${resolvedBase}`]);
  const behindCount = behindRaw.ok ? Number.parseInt(behindRaw.out, 10) || 0 : 0;
  const mergeTree = tryGit(cwd, ['merge-tree', '--write-tree', resolvedBase, 'HEAD']);
  let conflictStatus = 'Pass';
  let conflictDetail = behindCount === 0
    ? `Up to date with ${resolvedBase} and conflict-free`
    : `Behind ${resolvedBase} by ${behindCount} commit(s); clean merge`;
  if (!mergeTree.ok && mergeTree.status === 1) {
    conflictStatus = 'Fail';
    conflictDetail = `Merge conflicts detected against ${resolvedBase}`;
  } else if (!mergeTree.ok && /unknown option|usage:/i.test(mergeTree.err)) {
    conflictStatus = 'Unknown';
    conflictDetail = `git merge-tree --write-tree unsupported in this Git version; behind ${resolvedBase} by ${behindCount} commit(s)`;
  }
  checks.push({
    id: 'branch-freshness',
    label: 'Branch freshness and mergeability',
    status: conflictStatus,
    detail: conflictDetail,
    behindCount,
  });

  // 4. Standards change note when shipped files changed in Baseline itself
  const hasStandardsRepo = existsSync(path.join(cwd, 'scripts', 'standards-changes.mjs'));
  if (clientSite) {
    checks.push({
      id: 'standards-change-note',
      label: 'Standards change note for shipped files',
      status: 'Pass',
      detail: 'Not applicable (downstream client site checkout)',
    });
  } else if (hasStandardsRepo) {
    const shippedChanges = diffFiles.filter(isShippedPath);
    const noteFiles = diffFiles.filter(f => /^standards\/changes\/[^/]+\.md$/.test(f));
    const diskNotes = existsSync(path.join(cwd, 'standards', 'changes'))
      ? noteFiles
      : [];
    const needsNote = shippedChanges.length > 0 && diskNotes.length === 0;
    checks.push({
      id: 'standards-change-note',
      label: 'Standards change note for shipped files',
      status: needsNote ? 'Fail' : 'Pass',
      detail: shippedChanges.length === 0
        ? 'No shipped files changed in diff'
        : needsNote
          ? `Shipped files changed (${shippedChanges.length}) without a note in standards/changes/`
          : `Found change note(s): ${diskNotes.join(', ')}`,
    });
  } else {
    checks.push({
      id: 'standards-change-note',
      label: 'Standards change note for shipped files',
      status: 'Pass',
      detail: 'Not applicable (no Baseline standards change-note registry in this repository)',
    });
  }

  // 5. Remote PR signals via gh when enabled
  if (checkGh) {
    const remote = inspectRemotePr(cwd, headSha);
    if (requirePr && remote.status === 'Unknown') {
      remote.status = 'Fail';
    }
    checks.push(remote);
  } else {
    checks.push({
      id: 'remote-pr',
      label: 'Remote PR CI, approvals and threads',
      status: 'Unknown',
      detail: 'Skipped remote PR check (--no-gh)',
    });
  }

  const hasFail = checks.some(c => c.status === 'Fail');
  return {
    status: hasFail ? 'Fail' : 'Pass',
    headSha,
    shortSha,
    branch,
    base: resolvedBase,
    diffFileCount: diffFiles.length,
    checks,
  };
}

function printHumanReport(report) {
  console.log(`Merge-readiness audit at ${report.shortSha} (${report.branch} vs ${report.base})`);
  console.log(`Head SHA: ${report.headSha}`);
  for (const check of report.checks) {
    console.log(`[${check.status}] ${check.label}: ${check.detail}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
      console.log('Usage: node scripts/check-merge-readiness.mjs [--base <ref>] [--no-gh] [--require-pr] [--json]');
      process.exit(0);
    }
    const report = assessMergeReadiness(options);
    if (options.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      printHumanReport(report);
    }
    if (report.status === 'Fail') process.exitCode = 1;
  } catch (error) {
    console.error(`Merge-readiness check failed: ${error.message}`);
    process.exitCode = 1;
  }
}
