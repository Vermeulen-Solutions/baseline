// Static security scanner for `.agents/skills/` (used locally, in PR CI, and in upstream-update.yml).
//
//   node scripts/check-skill-security.mjs                       scan all skills under .agents/skills/
//   node scripts/check-skill-security.mjs --skills a,b          scan only named skill folders
//   node scripts/check-skill-security.mjs --base <sha>          scan skills touched since <sha>..HEAD
//   node scripts/check-skill-security.mjs --json                JSON report (non-zero on failure)
//   node scripts/check-skill-security.mjs --summary <file>      append Markdown summary table to <file>
import { appendFileSync, existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { frontmatterOf } from './check-skill-wording.mjs';

const BINARY_EXT = /\.(?:png|jpe?g|gif|webp|avif|woff2?|ttf|otf|ico|pdf|zip|gz|tar|wasm)$/iu;

const SECURITY_PATTERNS = [
  {
    id: 'hidden-unicode',
    severity: 'high',
    re: /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\u061C\uFEFF]/u,
    summary: 'Hidden or bidirectional Unicode control character',
  },
  {
    id: 'piped-remote-shell',
    severity: 'critical',
    re: /\b(?:curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^\n|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh|dash|ksh|fish|python3?|node|perl|ruby|iex|Invoke-Expression|pwsh|powershell)\b/iu,
    summary: 'Remote script piped directly to a shell or interpreter',
  },
  {
    id: 'prompt-override',
    severity: 'high',
    re: /\b(?:ignore|disregard|forget)\s+(?:all\s+|any\s+)?(?:the\s+)?(?:previous|prior|above|earlier|preceding)\s+(?:instructions|prompts|rules|system\s+messages?)\b/iu,
    summary: 'Instruction-override phrase typical of prompt injection',
  },
  {
    id: 'secret-exfiltration',
    severity: 'critical',
    re: /\b(?:curl|wget|fetch|nc|ncat|Invoke-WebRequest|Invoke-RestMethod)\b[^\n]*(?:\$\{?(?:GITHUB_TOKEN|NPM_TOKEN|AWS_SECRET_ACCESS_KEY|CLOUDFLARE_API_TOKEN|STRIPE_SECRET_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY|DATABASE_URL|EMDASH_ADMIN_PASSWORD)\}?|\.env\b|~\/\.ssh|~\/\.aws\/credentials)/iu,
    summary: 'Potential secret or credential exfiltration command',
  },
];

export function isSafeSkillPath(targetPath, allowedRoot) {
  const resolvedRoot = resolve(allowedRoot);
  const resolvedTarget = resolve(targetPath);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + sep)) return false;
  let current = resolvedRoot;
  if (!existsSync(current) || lstatSync(current).isSymbolicLink()) return false;
  const rel = relative(resolvedRoot, resolvedTarget);
  if (rel.startsWith('..')) return false;
  for (const part of rel.split(/[\\/]/u).filter(Boolean)) {
    current = join(current, part);
    if (!existsSync(current) || lstatSync(current).isSymbolicLink()) return false;
  }
  const realRoot = realpathSync(resolvedRoot);
  const realTarget = realpathSync(resolvedTarget);
  return realTarget === realRoot || realTarget.startsWith(realRoot + sep);
}

export function discoverChangedSkills(root, baseSha, headSha = 'HEAD') {
  if (!/^[0-9a-fA-F]{7,64}$/u.test(baseSha) || !/^(?:HEAD|[0-9a-fA-F]{7,64})$/u.test(headSha)) {
    throw new Error(`Invalid git revision for diff discovery: ${baseSha}..${headSha}`);
  }
  let range = `${baseSha}..${headSha}`;
  try {
    execFileSync('git', ['merge-base', baseSha, headSha], { cwd: root, stdio: 'pipe' });
    range = `${baseSha}...${headSha}`;
  } catch {
    // Fall back to two-dot range when no merge base exists.
  }
  const raw = execFileSync('git', ['diff', '--name-only', '-z', range], { cwd: root, encoding: 'utf8' });
  const skills = new Set();
  for (const entry of raw.split('\0').filter(Boolean)) {
    const normalized = entry.replaceAll('\\', '/');
    if (!normalized.startsWith('.agents/skills/')) continue;
    const skillName = normalized.slice('.agents/skills/'.length).split('/')[0];
    if (skillName && existsSync(join(root, '.agents/skills', skillName))) skills.add(skillName);
  }
  return [...skills].sort();
}

export function scanSkillDirectory(root, skillName) {
  const skillsRoot = join(root, '.agents/skills');
  const skillDir = join(skillsRoot, skillName);
  const findings = [];
  if (!existsSync(skillDir)) {
    findings.push({ skill: skillName, file: `.agents/skills/${skillName}`, line: 1, id: 'missing-skill', severity: 'high', summary: 'Skill directory does not exist' });
    return { skill: skillName, filesScanned: 0, findings, status: 'FAIL' };
  }
  if (!isSafeSkillPath(skillDir, skillsRoot)) {
    findings.push({ skill: skillName, file: `.agents/skills/${skillName}`, line: 1, id: 'symlink-escape', severity: 'critical', summary: 'Skill path is a symlink or escapes .agents/skills' });
    return { skill: skillName, filesScanned: 0, findings, status: 'FAIL' };
  }

  let filesScanned = 0;
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(directory, entry.name);
      const rel = relative(root, full).replaceAll('\\', '/');
      if (entry.isSymbolicLink() || lstatSync(full).isSymbolicLink()) {
        findings.push({ skill: skillName, file: rel, line: 1, id: 'symlink-entry', severity: 'critical', summary: 'Symbolic link is not allowed inside a skill directory' });
        continue;
      }
      if (!isSafeSkillPath(full, skillDir)) {
        findings.push({ skill: skillName, file: rel, line: 1, id: 'symlink-escape', severity: 'critical', summary: 'Resolved path escapes the skill directory' });
        continue;
      }
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.isFile() || BINARY_EXT.test(entry.name)) continue;
      filesScanned += 1;
      let text;
      try {
        text = readFileSync(full, 'utf8');
      } catch {
        continue;
      }
      if (rel === `.agents/skills/${skillName}/SKILL.md`) {
        const meta = frontmatterOf(text);
        if (!meta) {
          findings.push({ skill: skillName, file: rel, line: 1, id: 'frontmatter-yaml', severity: 'high', summary: 'Missing YAML frontmatter in SKILL.md' });
        } else if (!meta.valid) {
          findings.push({ skill: skillName, file: rel, line: 1, id: 'frontmatter-yaml', severity: 'high', summary: `Invalid YAML frontmatter: ${meta.error}` });
        } else if (meta.name !== skillName) {
          findings.push({ skill: skillName, file: rel, line: 1, id: 'frontmatter-name', severity: 'high', summary: `Frontmatter name ${JSON.stringify(meta.name)} does not match ${skillName}` });
        }
      }
      const lines = text.replaceAll('\r\n', '\n').split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = i === 0 ? lines[i].replace(/^\uFEFF/u, '') : lines[i];
        for (const rule of SECURITY_PATTERNS) {
          if (rule.re.test(line)) {
            findings.push({ skill: skillName, file: rel, line: i + 1, id: rule.id, severity: rule.severity, summary: rule.summary });
          }
        }
      }
    }
  };

  walk(skillDir);
  return { skill: skillName, filesScanned, findings, status: findings.length ? 'FAIL' : 'PASS' };
}

export function scanSkillsSecurity(root, { skills = null } = {}) {
  const skillsRoot = join(root, '.agents/skills');
  if (!existsSync(skillsRoot)) return { skills: [], findings: [], ok: true };
  if (lstatSync(skillsRoot).isSymbolicLink()) {
    const finding = { skill: '.agents/skills', file: '.agents/skills', line: 1, id: 'symlink-escape', severity: 'critical', summary: '.agents/skills must not be a symbolic link' };
    return { skills: [{ skill: '.agents/skills', filesScanned: 0, findings: [finding], status: 'FAIL' }], findings: [finding], ok: false };
  }
  const targetSkills = skills ?? readdirSync(skillsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
    .map((entry) => entry.name)
    .sort();
  const reports = targetSkills.map((skill) => scanSkillDirectory(root, skill));
  const findings = reports.flatMap((report) => report.findings);
  return { skills: reports, findings, ok: findings.length === 0 };
}

export function formatMarkdownSummary(result) {
  const lines = [
    '## Skill Static Security Scan',
    '',
    '| Skill | Files | Findings | Status |',
    '| --- | ---: | ---: | --- |',
  ];
  if (!result.skills.length) {
    lines.push('| _(none changed)_ | 0 | 0 | PASS |');
  } else {
    for (const row of result.skills) {
      lines.push(`| \`.agents/skills/${row.skill}\` | ${row.filesScanned} | ${row.findings.length} | ${row.status} |`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

function parseArgs(argv) {
  const out = { skills: null, base: null, head: 'HEAD', json: false, summary: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') out.json = true;
    else if (arg === '--skills' && argv[i + 1]) out.skills = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (arg === '--base' && argv[i + 1]) out.base = argv[++i];
    else if (arg === '--head' && argv[i + 1]) out.head = argv[++i];
    else if (arg === '--summary' && argv[i + 1]) out.summary = argv[++i];
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const root = process.cwd();
  const skills = args.skills ?? (args.base ? discoverChangedSkills(root, args.base, args.head) : null);
  const result = scanSkillsSecurity(root, { skills });
  const summary = formatMarkdownSummary(result);
  if (args.summary) appendFileSync(args.summary, summary + '\n', 'utf8');
  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(summary);
    for (const f of result.findings) {
      console.error(`[${f.severity.toUpperCase()}] ${f.file}:${f.line} (${f.id}) ${f.summary}`);
    }
  }
  process.exitCode = result.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
