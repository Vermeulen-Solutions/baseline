// Checks the wording of Baseline's own skills and agent instructions (docs/skill-writing.md says why).
//
//   npm run check:skills             fail on a finding that is not recorded as known debt
//   npm run check:skills -- --list   also list the known debt
//   npm run check:skills -- --budget per-skill line/word budget, oversized references/examples, and cross-file restatements
//   npm run check:skills -- --json   machine-readable report
//
// Rules:
//   judgment-branch  a branch the agent settles by its own judgment ("when possible", "if needed",
//                    "ideally"). Agents settle these towards the cheaper path, so the step stops
//                    happening. Name the fact that decides it, make the step required, or drop it.
//   shouting         a capitalised command (MUST, NEVER, ALWAYS, CRITICAL). Recent models over-apply
//                    it; say the rule plainly and give the reason.
//   skill-length     a SKILL.md over 500 lines.
//   frontmatter-yaml a SKILL.md whose YAML frontmatter is missing, fails to parse, or sets a
//                    `name` that does not match its skill folder.
//   description      a SKILL.md without a description, longer than 1024 characters, or written in the
//                    first or second person.
//   canvas-contract  one of the four canvas skills missing a link to design-iteration.md or not
//                    stating the HTML/browser default in its description.
//   skill-security   a hidden/bidi Unicode character, piped remote shell execution (`curl ... | sh`),
//                    or a symlink inside `.agents/skills/` (checked across all skills, including
//                    vendored and upstream mirrors).
//   rule-home        a row of the rule-home table in docs/skill-writing.md (section 6) that points at
//                    nothing: its file is gone, the quoted words are no longer in it, or a script or
//                    finding it names does not exist. Each rule has one home, and the table is how a
//                    reader finds it; a pointer that has rotted sends them to the wrong place.
//   copy-drift       a paragraph that stands in two instruction files (the root AGENTS.md and the static
//                    profile's) and no longer reads the same in both. The files are edited by hand, one
//                    at a time, so a sentence added to one never reaches the sites that get the other.
//                    A paragraph that is meant to differ ends with `<!-- differs-by-profile: <reason> -->`.
//
// Text in code spans and fenced blocks is not read, so a phrase quoted as an example belongs in
// backticks. A line that must keep a phrase carries `<!-- wording-ok: <reason> -->`. Findings that
// predate the check are listed in audit/skill-wording-debt.json; an entry that no longer matches
// fails, so the list only shrinks.
import { readFileSync, readdirSync, existsSync, lstatSync, realpathSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import YAML from 'yaml';

export const DEBT_FILE = 'audit/skill-wording-debt.json';
// Vendored skills keep their authors' wording; Baseline only checks what it writes.
const VENDORED = new Set(['building-emdash-site', 'creating-plugins', 'emdash-cli', 'upgrading-emdash']);
const INSTRUCTION_FILES = ['AGENTS.md', 'CLAUDE.md', 'profiles/static/project/AGENTS.md'];

const JUDGMENT = new RegExp([
  String.raw`\b(?:when|if|where|wherever|whenever)\s+(?:possible|practical|practicable|feasible|appropriate|sensible|useful|helpful|relevant|warranted|desired|desirable|convenient)\b`,
  String.raw`\b(?:when|if|where)\s+it\s+(?:helps|makes sense|seems useful)\b`,
  String.raw`\b(?:as|if|when)\s+(?:needed|necessary|appropriate)\b`,
  String.raw`\b(?:ideally|preferably|optionally)\b`,
  String.raw`\bif\s+in\s+doubt\b`,
  String.raw`\b(?:time\s+permitting|if\s+time\s+allows)\b`,
  String.raw`\bat\s+your\s+discretion\b`,
  String.raw`\bfeel\s+free\b`,
  String.raw`\bif\s+you\s+(?:like|wish|prefer)\b`,
].join('|'), 'giu');
const SHOUTING = /\b(?:MUST(?: NOT)?|NEVER|ALWAYS|CRITICAL|IMPORTANT|REQUIRED|DO NOT|DON'T)\b/gu;
const ALLOW = /<!--\s*wording-ok:\s*\S[^>]*-->/u;
const HIDDEN_UNICODE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\u061C\uFEFF]/u;
const PIPED_REMOTE_SHELL = /\b(?:curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^\n|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh|dash|ksh|fish|python3?|node|perl|ruby|iex|Invoke-Expression|pwsh|powershell)\b/iu;
const BINARY_EXT = /\.(?:png|jpe?g|gif|webp|avif|woff2?|ttf|otf|ico|pdf|zip|gz|tar|wasm)$/iu;

// The prose of a Markdown file, line by line, with fenced blocks, code spans and comments blanked
// (line numbers are kept so findings point at the source).
export function proseLines(markdown) {
  const lines = markdown.replaceAll('\r\n', '\n').split('\n');
  let fence = null;
  let frontmatter = lines[0]?.trim() === '---';
  return lines.map((line, index) => {
    if (frontmatter) {
      if (index > 0 && line.trim() === '---') frontmatter = false;
      return { number: index + 1, text: '', raw: line };
    }
    const opening = line.match(/^\s*(`{3,}|~{3,})/u);
    if (fence) {
      if (opening && opening[1][0] === fence[0] && opening[1].length >= fence.length) fence = null;
      return { number: index + 1, text: '', raw: line };
    }
    if (opening) { fence = opening[1]; return { number: index + 1, text: '', raw: line }; }
    const text = line.replace(/<!--.*?-->/gu, ' ').replace(/(`+)[^`]*?\1/gu, ' ');
    return { number: index + 1, text, raw: line };
  });
}

const lineKey = (raw) => createHash('sha256').update(raw.trim().replace(/\s+/gu, ' ')).digest('hex').slice(0, 12);

export function frontmatterOf(markdown) {
  const normalized = markdown.replace(/^\uFEFF/u, '').replaceAll('\r\n', '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)/u);
  if (!match) return null;
  try {
    const parsed = YAML.parse(match[1]);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { valid: false, error: 'frontmatter must be a YAML mapping', name: null, description: null };
    }
    const name = typeof parsed.name === 'string' ? parsed.name.trim() : null;
    const description = typeof parsed.description === 'string' ? parsed.description.replace(/\s+/gu, ' ').trim() : null;
    return { valid: true, error: null, name, description, data: parsed };
  } catch (error) {
    return { valid: false, error: error instanceof Error ? error.message.split('\n')[0] : String(error), name: null, description: null };
  }
}

function skillFolderOf(file) {
  const normalized = file.replaceAll('\\', '/');
  const match = normalized.match(/(?:^|\/)\.agents\/skills\/([^/]+)\/SKILL\.md$/u);
  return match ? match[1] : null;
}

const isTopLevelSkill = (file) => !file.includes('/references/') && !file.includes('/examples/') && !file.includes('/assets/');

export const SKILL_WORD_ADVISORY = 3500;
export const SKILL_WORD_MAX = 5600;
const countWords = (text) => text.trim().split(/\s+/u).filter(Boolean).length;

export function checkMarkdown(file, markdown) {
  const findings = [];
  for (const { number, text, raw } of proseLines(markdown)) {
    if (!text.trim() || ALLOW.test(raw)) continue;
    for (const [rule, pattern] of [['judgment-branch', JUDGMENT], ['shouting', SHOUTING]]) {
      for (const match of text.matchAll(pattern)) {
        findings.push({ file, line: number, rule, match: match[0], key: lineKey(raw) });
      }
    }
  }
  if (/(^|\/)SKILL\.md$/u.test(file) && isTopLevelSkill(file)) {
    const count = markdown.replaceAll('\r\n', '\n').replace(/\n$/u, '').split('\n').length;
    if (count > 500) findings.push({ file, line: 1, rule: 'skill-length', match: `${count} lines`, key: 'length' });
    const words = countWords(markdown);
    if (words > SKILL_WORD_MAX) findings.push({ file, line: 1, rule: 'skill-words', match: `${words} words`, key: 'words' });
    const meta = frontmatterOf(markdown);
    const folder = skillFolderOf(file);
    if (!meta) {
      findings.push({ file, line: 1, rule: 'frontmatter-yaml', match: 'missing YAML frontmatter', key: 'frontmatter-yaml' });
      findings.push({ file, line: 1, rule: 'description', match: 'missing', key: 'description' });
    } else if (!meta.valid) {
      findings.push({ file, line: 1, rule: 'frontmatter-yaml', match: meta.error, key: 'frontmatter-yaml' });
    } else {
      if (folder && meta.name !== folder) {
        findings.push({ file, line: 1, rule: 'frontmatter-yaml', match: `name ${JSON.stringify(meta.name)} does not match folder ${folder}`, key: 'frontmatter-yaml' });
      }
      const description = meta.description;
      if (!description) findings.push({ file, line: 1, rule: 'description', match: 'missing', key: 'description' });
      else if (description.length > 1024) findings.push({ file, line: 1, rule: 'description', match: `${description.length} characters`, key: 'description' });
      else if (/^(?:I|I'm|I'll|We|You|Your)\b/u.test(description)) findings.push({ file, line: 1, rule: 'description', match: description.split(/\s+/u).slice(0, 3).join(' '), key: 'description' });
    }
  }
  return findings;
}

/**
 * Lightweight static security checks across ALL skills under .agents/skills/ (including vendored
 * and upstream mirrors), plus strict YAML validation for every SKILL.md. Never debt-exempted.
 */
export function checkSkillSecurity(root) {
  const findings = [];
  const base = join(root, '.agents/skills');
  if (!existsSync(base)) return findings;
  if (lstatSync(base).isSymbolicLink()) {
    findings.push({ file: '.agents/skills', line: 1, rule: 'skill-security', match: 'symlinked .agents/skills directory', key: 'skill-security' });
    return findings;
  }
  const resolvedBase = realpathSync(base);
  const scanFile = (filePath) => {
    const rel = relative(root, filePath).replaceAll('\\', '/');
    if (BINARY_EXT.test(filePath)) return;
    let text;
    try { text = readFileSync(filePath, 'utf8'); } catch { return; }
    if (/(?:^|\/)\.agents\/skills\/[^/]+\/SKILL\.md$/u.test(rel)) {
      const meta = frontmatterOf(text);
      const folder = skillFolderOf(rel);
      if (!meta) findings.push({ file: rel, line: 1, rule: 'frontmatter-yaml', match: 'missing YAML frontmatter', key: 'frontmatter-yaml' });
      else if (!meta.valid) findings.push({ file: rel, line: 1, rule: 'frontmatter-yaml', match: meta.error, key: 'frontmatter-yaml' });
      else if (folder && meta.name !== folder) {
        findings.push({ file: rel, line: 1, rule: 'frontmatter-yaml', match: `name ${JSON.stringify(meta.name)} does not match folder ${folder}`, key: 'frontmatter-yaml' });
      }
    }
    const lines = text.replaceAll('\r\n', '\n').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = i === 0 ? lines[i].replace(/^\uFEFF/u, '') : lines[i];
      if (HIDDEN_UNICODE.test(line)) {
        findings.push({ file: rel, line: i + 1, rule: 'skill-security', match: 'hidden or bidirectional Unicode control character', key: 'skill-security' });
      }
      if (PIPED_REMOTE_SHELL.test(line)) {
        findings.push({ file: rel, line: i + 1, rule: 'skill-security', match: 'piped remote shell execution', key: 'skill-security' });
      }
    }
  };
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(directory, entry.name);
      const rel = relative(root, full).replaceAll('\\', '/');
      if (entry.isSymbolicLink() || lstatSync(full).isSymbolicLink()) {
        findings.push({ file: rel, line: 1, rule: 'skill-security', match: 'symlink inside .agents/skills', key: 'skill-security' });
        continue;
      }
      const real = realpathSync(full);
      if (real !== resolvedBase && !real.startsWith(resolvedBase + sep)) {
        findings.push({ file: rel, line: 1, rule: 'skill-security', match: 'path escapes .agents/skills', key: 'skill-security' });
        continue;
      }
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) scanFile(full);
    }
  };
  walk(base);
  return findings;
}

export function skillFiles(root) {
  const files = [];
  const base = join(root, '.agents/skills');
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) { if (entry.name !== 'upstream') walk(path); }
      else if (entry.name.endsWith('.md')) files.push(relative(root, path).replaceAll('\\', '/'));
    }
  };
  if (existsSync(base)) {
    for (const skill of readdirSync(base, { withFileTypes: true })) {
      if (!skill.isDirectory() || VENDORED.has(skill.name)) continue;
      const directory = join(base, skill.name);
      if (existsSync(join(directory, 'SKILL.md'))) files.push(relative(root, join(directory, 'SKILL.md')).replaceAll('\\', '/'));
      if (existsSync(join(directory, 'references')) && lstatSync(join(directory, 'references')).isDirectory()) walk(join(directory, 'references'));
      if (existsSync(join(directory, 'examples')) && lstatSync(join(directory, 'examples')).isDirectory()) walk(join(directory, 'examples'));
    }
  }
  for (const file of INSTRUCTION_FILES) if (existsSync(join(root, file))) files.push(file);
  return files.sort();
}

const debtId = (finding) => `${finding.file}|${finding.rule}|${finding.match.toLowerCase()}|${finding.key}`;

export function checkTree(root, debtEntries = []) {
  const findings = skillFiles(root).flatMap((file) => checkMarkdown(file, readFileSync(join(root, file), 'utf8')));
  const debt = new Map();
  for (const entry of debtEntries) debt.set(debtId(entry), (debt.get(debtId(entry)) ?? 0) + 1);
  const remaining = new Map(debt);
  const known = [], fresh = [];
  for (const finding of findings) {
    const id = debtId(finding);
    if ((remaining.get(id) ?? 0) > 0) { remaining.set(id, remaining.get(id) - 1); known.push(finding); }
    else fresh.push(finding);
  }
  const stale = [...remaining].filter(([, count]) => count > 0).map(([id]) => id);
  return { findings, known, fresh, stale };
}

export const RULE_HOMES_FILE = 'docs/skill-writing.md';
const RULE_HOMES_HEADING = /^## .*Each rule has one home/mu;

/**
 * The rows of the rule-home table: | rule | `file` › "quoted words" | `script:name` `finding-name` |.
 * Reads the first table after the section heading; a row whose home cell has no file and quote is reported.
 */
export function ruleHomeRows(markdown) {
  const lines = markdown.replaceAll('\r\n', '\n').split('\n');
  const start = lines.findIndex((line) => RULE_HOMES_HEADING.test(line));
  if (start === -1) return [];
  const rows = [];
  let inTable = false;
  for (let index = start + 1; index < lines.length; index++) {
    const line = lines[index];
    if (/^## /u.test(line)) break;
    if (!line.startsWith('|')) { if (inTable) break; continue; }
    inTable = true;
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 3 || /^-+$/u.test(cells[0].replaceAll(' ', '')) || cells[0] === 'Rule') continue;
    const home = cells[1].match(/`([^`]+)`\s*›\s*"([^"]+)"/u);
    rows.push({ line: index + 1, rule: cells[0], file: home?.[1] ?? null, words: home?.[2] ?? null, names: [...cells[2].matchAll(/`([^`]+)`/gu)].map((match) => match[1]) });
  }
  return rows;
}

/**
 * Findings for rows that point at nothing: `lookup.text(file)` gives a file's text or null,
 * `lookup.script(name)` says whether package.json has the script, `lookup.finding(name)` whether a
 * script under scripts/ holds the finding name as a string.
 */
export function ruleHomeFindings(markdown, lookup, file = RULE_HOMES_FILE) {
  const findings = [];
  const add = (row, match) => findings.push({ file, line: row.line, rule: 'rule-home', match, key: 'rule-home' });
  for (const row of ruleHomeRows(markdown)) {
    if (!row.file) { add(row, `${row.rule}: no home given as \`file\` › "words"`); continue; }
    const text = lookup.text(row.file);
    if (text === null) add(row, `${row.file} does not exist`);
    else if (!text.includes(row.words)) add(row, `${row.file} no longer contains "${row.words}"`);
    for (const name of row.names) {
      if (name.includes(':') ? !lookup.script(name) : !lookup.finding(name)) add(row, `${name} is not ${name.includes(':') ? 'a script in package.json' : 'a finding name in scripts/'}`);
    }
  }
  return findings;
}

/** The rule-home findings of a checkout. */
export function checkRuleHomes(root) {
  const source = join(root, RULE_HOMES_FILE);
  if (!existsSync(source)) return [];
  const scripts = existsSync(join(root, 'package.json')) ? JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts ?? {} : {};
  const scriptDir = join(root, 'scripts');
  const scriptLibDir = join(scriptDir, 'lib');
  const sources = [
    ...(existsSync(scriptDir) ? readdirSync(scriptDir).filter((name) => name.endsWith('.mjs')).map((name) => readFileSync(join(scriptDir, name), 'utf8')) : []),
    ...(existsSync(scriptLibDir) ? readdirSync(scriptLibDir).filter((name) => name.endsWith('.mjs')).map((name) => readFileSync(join(scriptLibDir, name), 'utf8')) : []),
  ];
  return ruleHomeFindings(readFileSync(source, 'utf8'), {
    text: (file) => (existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : null),
    script: (name) => Object.hasOwn(scripts, name),
    finding: (name) => sources.some((text) => text.includes(`'${name}'`) || text.includes(`"${name}"`)),
  });
}

const DIFFERS = /<!--\s*differs-by-profile:\s*\S[^>]*-->/u;
// A sentence this long standing in two files was copied, not written twice.
const COPIED_SENTENCE = 60;

/**
 * The paragraphs, list items and table rows of a Markdown file outside fenced blocks, each as one line of
 * text with the line it starts on. `marked` says the block carries the differs-by-profile comment.
 */
export function proseBlocks(markdown) {
  const blocks = [];
  let current = null;
  let fence = null;
  const close = () => {
    if (current) {
      const text = current.raw.replace(/<!--.*?-->/gu, ' ').replace(/^(?:[-*+]|\d+[.)])\s+/u, '').replace(/\s+/gu, ' ').trim();
      if (text) blocks.push({ line: current.line, text, marked: DIFFERS.test(current.raw) });
    }
    current = null;
  };
  markdown.replaceAll('\r\n', '\n').split('\n').forEach((line, index) => {
    const opening = line.match(/^\s*(`{3,}|~{3,})/u);
    if (fence) { if (opening && opening[1][0] === fence[0] && opening[1].length >= fence.length) fence = null; return; }
    if (opening) { close(); fence = opening[1]; return; }
    if (!line.trim()) { close(); return; }
    const alone = /^(?:#|\|)/u.test(line);
    if (alone || /^\s*(?:[-*+]|\d+[.)])\s/u.test(line)) close();
    if (current) current.raw += ` ${line.trim()}`; else current = { line: index + 1, raw: line.trim() };
    if (alone) close();
  });
  close();
  return blocks;
}

const sentencesOf = (text) => text.split(/(?<=[.!?])\s+/u).map((sentence) => sentence.trim()).filter(Boolean);
const clip = (text, length = 70) => (text.length > length ? `${text.slice(0, length).trimEnd()}…` : text);

/**
 * Findings for paragraphs that stand in two instruction files as copies and no longer match. Two blocks
 * are copies when more than half of the long sentences of either also stand in the other; one shared
 * sentence in two otherwise different paragraphs is a shared clause, not a copy. `files` is
 * [{ file, markdown }]; a finding is reported on the later file and names the earlier one.
 */
export function copyDriftFindings(files) {
  const read = files.map(({ file, markdown }) => ({ file, blocks: proseBlocks(markdown).map((block) => ({ ...block, sentences: sentencesOf(block.text) })) }));
  const long = (sentence) => sentence.length >= COPIED_SENTENCE;
  const findings = [];
  for (let first = 0; first < read.length; first++) {
    for (let second = first + 1; second < read.length; second++) {
      for (const x of read[first].blocks) {
        for (const y of read[second].blocks) {
          if (x.text === y.text || x.marked || y.marked) continue;
          const inX = new Set(x.sentences);
          const inY = new Set(y.sentences);
          const longX = x.sentences.filter(long);
          const longY = y.sentences.filter(long);
          const shared = longX.filter((sentence) => inY.has(sentence)).length;
          if (!shared || (shared * 2 <= longX.length && shared * 2 <= longY.length)) continue;
          const lacks = x.sentences.find((sentence) => !inY.has(sentence));
          const adds = y.sentences.find((sentence) => !inX.has(sentence));
          const where = `${read[first].file}:${x.line}`;
          const match = lacks ? `a copy of ${where} without its sentence '${clip(lacks)}'` : `a copy of ${where} with a sentence it lacks, '${clip(adds)}'`;
          findings.push({ file: read[second].file, line: y.line, rule: 'copy-drift', match, key: 'copy-drift' });
        }
      }
    }
  }
  return findings;
}

/** The copy-drift findings of a checkout: every pair of the instruction files that exist in it. */
export function checkInstructionCopies(root) {
  return copyDriftFindings(INSTRUCTION_FILES.filter((file) => existsSync(join(root, file))).map((file) => ({ file, markdown: readFileSync(join(root, file), 'utf8') })));
}

export const REF_LINE_ADVISORY = 250;

/**
 * Measures maintained skill size (lines and words per skill), flags oversized reference files,
 * and surfaces restated long sentences across different maintained skill markdown files.
 */
export function analyzeSkillBudget(root, { refLineLimit = REF_LINE_ADVISORY } = {}) {
  const maintainedFiles = skillFiles(root).filter((file) => file.startsWith('.agents/skills/'));
  const bySkill = new Map();
  const oversizedReferences = [];
  const sentenceIndex = new Map();
  let totalLines = 0;
  let totalWords = 0;

  for (const file of maintainedFiles) {
    const skillName = file.split('/')[2] || 'unknown';
    const raw = readFileSync(join(root, file), 'utf8');
    const lines = raw.replaceAll('\r\n', '\n').replace(/\n$/u, '').split('\n').length;
    const words = countWords(raw);
    totalLines += lines;
    totalWords += words;
    if (!bySkill.has(skillName)) bySkill.set(skillName, { skill: skillName, files: 0, lines: 0, words: 0 });
    const bucket = bySkill.get(skillName);
    bucket.files += 1;
    bucket.lines += lines;
    bucket.words += words;
    if ((file.includes('/references/') || file.includes('/examples/')) && lines > refLineLimit) {
      oversizedReferences.push({ file, skill: skillName, lines, words });
    }
    for (const block of proseBlocks(raw)) {
      if (block.text.startsWith('#') || block.text.startsWith('|')) continue;
      for (const sentence of sentencesOf(block.text)) {
        const normalized = sentence.toLowerCase().replace(/\s+/gu, ' ').trim();
        if (normalized.length < 80) continue;
        if (!sentenceIndex.has(normalized)) sentenceIndex.set(normalized, []);
        const hits = sentenceIndex.get(normalized);
        if (!hits.some((h) => h.file === file)) hits.push({ file, line: block.line, sample: clip(sentence, 100) });
      }
    }
  }

  const pairMap = new Map();
  for (const hits of sentenceIndex.values()) {
    if (hits.length < 2 || hits.length > 6) continue;
    for (let i = 0; i < hits.length; i++) {
      for (let j = i + 1; j < hits.length; j++) {
        const a = hits[i];
        const b = hits[j];
        const key = `${a.file}|${b.file}`;
        if (!pairMap.has(key)) {
          pairMap.set(key, { fileA: a.file, lineA: a.line, fileB: b.file, lineB: b.line, sharedSentences: 0, samples: [] });
        }
        const pair = pairMap.get(key);
        pair.sharedSentences += 1;
        if (pair.samples.length < 2) pair.samples.push(a.sample);
      }
    }
  }

  const skills = [...bySkill.values()].sort((a, b) => b.lines - a.lines);
  oversizedReferences.sort((a, b) => b.lines - a.lines);
  const duplicates = [...pairMap.values()].sort((a, b) => b.sharedSentences - a.sharedSentences || a.fileA.localeCompare(b.fileA));

  return {
    totalFiles: maintainedFiles.length,
    totalLines,
    totalWords,
    refLineLimit,
    skills,
    oversizedReferences,
    duplicates,
  };
}

const ADVICE = {
  'copy-drift': 'make the two paragraphs the same text, or end the one that is meant to differ with <!-- differs-by-profile: <reason> -->',
  'rule-home': 'point the row at where the rule now lives, or at the new name (docs/skill-writing.md, section 6)',
  'frontmatter-yaml': 'quote YAML scalars containing colons and ensure name matches the skill folder',
  'canvas-contract': 'link site-art-direction/references/design-iteration.md and state the HTML/browser default in description',
  'skill-security': 'remove hidden/bidi Unicode characters, piped remote shell execution, and symlinks inside .agents/skills/',
  'judgment-branch': 'name the fact that decides it, make the step required, or drop it',
  shouting: 'say it plainly and give the reason',
  'skill-length': 'move detail into references/ and keep SKILL.md under 500 lines',
  'skill-words': `move detail into references/ and keep SKILL.md under ${SKILL_WORD_MAX} words (target under ${SKILL_WORD_ADVISORY})`,
  description: 'write a third-person description of up to 1024 characters: what the skill does and when to use it',
};

const NEVER_DEBT_RULES = new Set(['frontmatter-yaml', 'skill-security']);

function main() {
  const args = process.argv.slice(2);
  const root = process.cwd();
  if (args.includes('--budget')) {
    const budget = analyzeSkillBudget(root);
    if (args.includes('--json')) {
      console.log(JSON.stringify(budget, null, 2));
      return;
    }
    console.log(`Maintained skills budget: ${budget.totalFiles} files, ${budget.totalLines} lines, ${budget.totalWords} words`);
    for (const s of budget.skills) {
      console.log(`  ${s.skill.padEnd(28)} ${String(s.files).padStart(2)} files  ${String(s.lines).padStart(4)} lines  ${String(s.words).padStart(5)} words`);
    }
    if (budget.oversizedReferences.length) {
      console.log(`\nOversized references/examples (> ${budget.refLineLimit} lines):`);
      for (const r of budget.oversizedReferences) {
        console.log(`  ${r.file} (${r.lines} lines, ${r.words} words)`);
      }
    }
    if (budget.duplicates.length) {
      console.log(`\nCross-file restatements (${budget.duplicates.length} pair(s) sharing >= 80-char sentences):`);
      for (const d of budget.duplicates.slice(0, 20)) {
        console.log(`  ${d.fileA}:${d.lineA} <-> ${d.fileB}:${d.lineB} (${d.sharedSentences} shared)`);
        if (d.samples[0]) console.log(`    "${d.samples[0]}"`);
      }
    } else {
      console.log('\nCross-file restatements: none found.');
    }
    return;
  }
  const debtFile = join(root, DEBT_FILE);
  const debt = existsSync(debtFile) ? JSON.parse(readFileSync(debtFile, 'utf8')).entries ?? [] : [];
  const filteredDebt = debt.filter((entry) => !NEVER_DEBT_RULES.has(entry.rule));
  const result = checkTree(root, filteredDebt);
  // Rows of the rule-home table that point at nothing, copies that have drifted, invalid YAML
  // frontmatter, and security findings across all skills are never recorded as debt.
  const securityAll = checkSkillSecurity(root);
  const seen = new Set(result.fresh.map((f) => `${f.file}:${f.line}:${f.rule}:${f.match}`));
  const dedupSecurity = securityAll.filter((f) => !seen.has(`${f.file}:${f.line}:${f.rule}:${f.match}`));
  const unrecorded = [...checkRuleHomes(root), ...checkInstructionCopies(root), ...dedupSecurity];
  result.findings.push(...unrecorded);
  result.fresh.push(...unrecorded);
  if (args.includes('--json')) { console.log(JSON.stringify(result, null, 2)); process.exitCode = result.fresh.length || result.stale.length ? 1 : 0; return; }
  const show = (finding) => `  ${finding.file}:${finding.line}  ${finding.rule}  "${finding.match}": ${ADVICE[finding.rule]}`;
  if (args.includes('--list') && result.known.length) console.log(`Known debt (${DEBT_FILE}):\n${result.known.map(show).join('\n')}`);
  if (result.fresh.length) console.log(`Skill wording: ${result.fresh.length} new finding(s):\n${result.fresh.map(show).join('\n')}\nSee docs/skill-writing.md. A line that must keep the phrase carries <!-- wording-ok: <reason> -->.`);
  if (result.stale.length) console.log(`Skill wording: ${result.stale.length} debt entr(y/ies) no longer match; remove them from ${DEBT_FILE}:\n${result.stale.map((id) => '  ' + id).join('\n')}`);
  if (result.fresh.length || result.stale.length) { process.exitCode = 1; return; }
  const wordy = [];
  for (const rel of skillFiles(root).filter((f) => /(^|\/)SKILL\.md$/u.test(f) && isTopLevelSkill(f))) {
    const words = countWords(readFileSync(join(root, rel), 'utf8'));
    if (words > SKILL_WORD_ADVISORY) wordy.push(`${rel} (${words} words)`);
  }
  if (wordy.length) console.log(`Skill word budget (advisory > ${SKILL_WORD_ADVISORY} words): ${wordy.join(', ')}`);
  console.log(`Skill wording: no new findings (${result.known.length} known debt in ${DEBT_FILE}).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
