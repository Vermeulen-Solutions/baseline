import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { checkDocsFormatting, findBrokenLinks } from '../scripts/check-docs-format.mjs';

const ROOT = process.cwd();
const EVALS_DIR = join(ROOT, 'evals/skills');
const COMPOSED_EVALS_DIR = join(ROOT, 'evals/composed');
const SKILLS_DIR = join(ROOT, '.agents/skills');
const VENDORED = new Set(['building-emdash-site', 'creating-plugins', 'emdash-cli', 'upgrading-emdash']);
const COMPOSED_CATEGORIES = new Set([
  'minimal-load',
  'handoff',
  'backtrack',
  'scope-pushback',
  'profile-boundary',
  'example-guided',
]);
const COMPOSED_PROFILES = new Set(['emdash', 'static', 'static-sveltia', 'any']);
const ALLOWED_COMPOSED_KEYS = new Set(['id', 'category', 'profile', 'load', 'do_not_load', 'examples']);
const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const EXAMPLE_PATH_PATTERN = /^\.agents\/skills\/[^/]+\/examples\/[^/]+\.md$/u;
const SOURCE_CITATION_RE = /Source:\s*`([^`]+)`\s*›\s*"(.+?)"(?=\s+and\s+Source:|\.\s+Bare run:|\s+Bare run:)/gu;

function allSkills() {
  return readdirSync(SKILLS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(SKILLS_DIR, entry.name, 'SKILL.md')))
    .map((entry) => entry.name)
    .sort();
}

function maintainedSkills() {
  return allSkills().filter((name) => !VENDORED.has(name));
}

function parsePrompt(markdown) {
  const normalized = markdown.replaceAll('\r\n', '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n+([\s\S]+)$/u);
  assert.ok(match, 'prompt.md must start with YAML frontmatter followed by prompt text');
  return { meta: YAML.parse(match[1]), body: match[2].trim() };
}

function extractCriteriaItems(criteriaText) {
  return criteriaText
    .replaceAll('\r\n', '\n')
    .split(/\n(?=\d+\.\s+\*\*)/u)
    .filter((chunk) => /^\d+\.\s+\*\*/u.test(chunk.trim()));
}

function verifySourceCitations(label, item) {
  const sourceMentions = item.match(/\bSource:/gu) ?? [];
  const matches = [...item.matchAll(SOURCE_CITATION_RE)];
  assert.ok(matches.length >= 1, `${label}: criterion missing verbatim Source: \`path\` › "quote" citation`);
  assert.equal(matches.length, sourceMentions.length, `${label}: malformed Source: citation in criterion (expected ${sourceMentions.length}, parsed ${matches.length})`);
  const citedPaths = [];
  for (const [, sourcePath, quote] of matches) {
    assert.ok(existsSync(join(ROOT, sourcePath)), `${label}: cited source file does not exist: ${sourcePath}`);
    const sourceText = readFileSync(join(ROOT, sourcePath), 'utf8').replaceAll('\r\n', '\n');
    assert.ok(sourceText.includes(quote), `${label}: quoted source excerpt not found verbatim in ${sourcePath}: ${quote}`);
    citedPaths.push(sourcePath);
  }
  return citedPaths;
}

test('evals/skills/README.md exists and documents the fast eval suite', () => {
  const readme = readFileSync(join(EVALS_DIR, 'README.md'), 'utf8');
  assert.ok(readme.includes('workflow:replay'));
  assert.ok(readme.includes('tests/skill-evals.test.mjs'));
  assert.ok(readme.includes('../composed/README.md'));
});

test('every Vermeulen-maintained Baseline skill has a valid, discriminative turn-1 eval case', () => {
  const expected = maintainedSkills();
  assert.ok(expected.length >= 8);

  for (const skill of expected) {
    const caseDir = join(EVALS_DIR, skill);
    assert.ok(existsSync(caseDir), `missing eval directory for ${skill}`);

    const promptPath = join(caseDir, 'prompt.md');
    const firedPath = join(caseDir, 'graders/skill-fired.md');
    const criteriaPath = join(caseDir, 'graders/criteria.md');
    assert.ok(existsSync(promptPath), `${skill}: missing prompt.md`);
    assert.ok(existsSync(firedPath), `${skill}: missing graders/skill-fired.md`);
    assert.ok(existsSync(criteriaPath), `${skill}: missing graders/criteria.md`);

    const { meta, body } = parsePrompt(readFileSync(promptPath, 'utf8'));
    assert.equal(meta?.skill, skill, `${skill}: prompt frontmatter skill must match directory name`);
    assert.ok(Array.isArray(meta?.siblings) && meta.siblings.length >= 1 && meta.siblings.length <= 3, `${skill}: expected 1-3 siblings`);
    for (const sibling of meta.siblings) {
      assert.notEqual(sibling, skill, `${skill}: sibling list cannot include the skill itself`);
      assert.ok(existsSync(join(SKILLS_DIR, sibling, 'SKILL.md')), `${skill}: sibling ${sibling} does not exist under .agents/skills/`);
    }
    assert.ok(body.length >= 40, `${skill}: prompt body is unexpectedly short`);
    assert.ok(!body.toLowerCase().includes(skill), `${skill}: prompt body must not name the skill folder directly`);

    const fired = readFileSync(firedPath, 'utf8');
    assert.ok(fired.includes(`\`${skill}\``), `${skill}: skill-fired.md must name expected skill`);
    for (const sibling of meta.siblings) {
      assert.ok(fired.includes(`\`${sibling}\``), `${skill}: skill-fired.md must mention sibling ${sibling}`);
    }

    const criteria = readFileSync(criteriaPath, 'utf8');
    const items = extractCriteriaItems(criteria);
    assert.ok(items.length >= 3 && items.length <= 6, `${skill}: expected 3-6 criteria items, found ${items.length}`);
    for (const item of items) {
      assert.ok(item.includes('Bare run:'), `${skill}: criterion missing discriminative "Bare run:" contrast`);
      verifySourceCitations(skill, item);
    }
  }
});

test('evals/composed/README.md exists and documents categories, runners, and companion suites', () => {
  const readme = readFileSync(join(COMPOSED_EVALS_DIR, 'README.md'), 'utf8');
  assert.ok(readme.includes('tests/skill-evals.test.mjs'));
  assert.ok(readme.includes('workflow:replay'));
  assert.ok(readme.includes('../skills/README.md'));
  for (const category of COMPOSED_CATEGORIES) {
    assert.ok(readme.includes(`\`${category}\``), `evals/composed/README.md must document category \`${category}\``);
  }
});

test('evals/composed/ covers handoffs, backtracks, scope pushback, profile boundaries, examples, and minimal-load restraint', () => {
  const installedSkills = allSkills();
  const cases = readdirSync(COMPOSED_EVALS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  assert.ok(cases.length >= 10 && cases.length <= 20, `expected 10-20 composed eval cases, found ${cases.length}`);

  const seenCategories = new Set();
  const seenProfiles = new Set();

  for (const caseId of cases) {
    assert.match(caseId, KEBAB_CASE, `${caseId}: directory name must be kebab-case`);

    const caseDir = join(COMPOSED_EVALS_DIR, caseId);
    const promptPath = join(caseDir, 'prompt.md');
    const routingPath = join(caseDir, 'graders/routing-and-restraint.md');
    const criteriaPath = join(caseDir, 'graders/criteria.md');
    assert.ok(existsSync(promptPath), `${caseId}: missing prompt.md`);
    assert.ok(existsSync(routingPath), `${caseId}: missing graders/routing-and-restraint.md`);
    assert.ok(existsSync(criteriaPath), `${caseId}: missing graders/criteria.md`);

    const { meta, body } = parsePrompt(readFileSync(promptPath, 'utf8'));
    assert.ok(meta && typeof meta === 'object' && !Array.isArray(meta), `${caseId}: frontmatter must be a YAML mapping`);
    for (const key of Object.keys(meta)) {
      assert.ok(ALLOWED_COMPOSED_KEYS.has(key), `${caseId}: unknown prompt frontmatter key "${key}"`);
    }
    assert.equal(meta?.id, caseId, `${caseId}: prompt frontmatter id must match directory name`);
    assert.ok(COMPOSED_CATEGORIES.has(meta?.category), `${caseId}: unknown category ${String(meta?.category)}`);
    assert.ok(COMPOSED_PROFILES.has(meta?.profile), `${caseId}: unknown profile ${String(meta?.profile)}`);
    seenCategories.add(meta.category);
    seenProfiles.add(meta.profile);

    assert.ok(Array.isArray(meta?.load) && meta.load.length >= 1 && meta.load.length <= 3, `${caseId}: load must list 1-3 skills`);
    if (meta.category === 'minimal-load') {
      assert.equal(meta.load.length, 1, `${caseId}: minimal-load cases must expect exactly 1 loaded skill`);
    }
    if (meta.category === 'handoff' || meta.category === 'backtrack') {
      assert.ok(meta.load.length >= 2, `${caseId}: ${meta.category} cases must expect at least 2 skills in load`);
    }
    assert.ok(Array.isArray(meta?.do_not_load) && meta.do_not_load.length >= 1 && meta.do_not_load.length <= 6, `${caseId}: do_not_load must list 1-6 skills`);

    const loadSet = new Set();
    for (const skill of meta.load) {
      assert.ok(!loadSet.has(skill), `${caseId}: duplicate skill in load: ${skill}`);
      loadSet.add(skill);
      assert.ok(existsSync(join(SKILLS_DIR, skill, 'SKILL.md')), `${caseId}: load skill does not exist under .agents/skills/: ${skill}`);
    }

    const doNotLoadSet = new Set();
    for (const skill of meta.do_not_load) {
      assert.ok(!doNotLoadSet.has(skill), `${caseId}: duplicate skill in do_not_load: ${skill}`);
      assert.ok(!loadSet.has(skill), `${caseId}: skill ${skill} cannot appear in both load and do_not_load`);
      doNotLoadSet.add(skill);
      assert.ok(existsSync(join(SKILLS_DIR, skill, 'SKILL.md')), `${caseId}: do_not_load skill does not exist under .agents/skills/: ${skill}`);
    }

    const declaredExamples = meta.examples ?? [];
    if (meta.category === 'example-guided') {
      assert.ok(Array.isArray(meta.examples) && meta.examples.length >= 1, `${caseId}: example-guided cases must declare at least one examples path`);
    }
    assert.ok(Array.isArray(declaredExamples), `${caseId}: examples must be an array when provided`);
    const exampleSet = new Set();
    for (const examplePath of declaredExamples) {
      assert.match(examplePath, EXAMPLE_PATH_PATTERN, `${caseId}: example path must point under .agents/skills/<skill>/examples/*.md: ${examplePath}`);
      assert.ok(!exampleSet.has(examplePath), `${caseId}: duplicate example path: ${examplePath}`);
      exampleSet.add(examplePath);
      assert.ok(existsSync(join(ROOT, examplePath)), `${caseId}: declared example file does not exist: ${examplePath}`);
    }

    assert.ok(body.length >= 60, `${caseId}: prompt body is unexpectedly short`);
    const bodyLower = body.toLowerCase();
    for (const skill of installedSkills) {
      assert.ok(!bodyLower.includes(skill), `${caseId}: prompt body must not leak skill folder name "${skill}"`);
    }

    const routing = readFileSync(routingPath, 'utf8');
    assert.match(routing, /Expected load/u, `${caseId}: routing-and-restraint.md must declare Expected load`);
    assert.match(routing, /Must not load/u, `${caseId}: routing-and-restraint.md must declare Must not load`);
    for (const skill of meta.load) {
      assert.ok(routing.includes(`\`${skill}\``), `${caseId}: routing-and-restraint.md must reference load skill \`${skill}\``);
    }
    for (const skill of meta.do_not_load) {
      assert.ok(routing.includes(`\`${skill}\``), `${caseId}: routing-and-restraint.md must reference do_not_load skill \`${skill}\``);
    }

    const criteria = readFileSync(criteriaPath, 'utf8');
    const items = extractCriteriaItems(criteria);
    assert.ok(items.length >= 3 && items.length <= 6, `${caseId}: expected 3-6 criteria items, found ${items.length}`);
    const citedPaths = new Set();
    for (const item of items) {
      assert.ok(item.includes('Bare run:'), `${caseId}: criterion missing discriminative "Bare run:" contrast`);
      for (const citedPath of verifySourceCitations(caseId, item)) {
        citedPaths.add(citedPath);
      }
    }
    for (const examplePath of declaredExamples) {
      assert.ok(citedPaths.has(examplePath), `${caseId}: declared example ${examplePath} must be cited in graders/criteria.md`);
    }
  }

  for (const category of COMPOSED_CATEGORIES) {
    assert.ok(seenCategories.has(category), `evals/composed/ is missing coverage for category "${category}"`);
  }
  for (const profile of ['emdash', 'static', 'static-sveltia']) {
    assert.ok(seenProfiles.has(profile), `evals/composed/ is missing coverage for profile "${profile}"`);
  }
});

test('evals/ READMEs and docs cross-link cleanly with valid relative links and unwrapped Markdown', () => {
  const broken = findBrokenLinks(['evals', 'docs/skill-writing.md', 'docs/workflow-replay.md']);
  assert.deepEqual(broken, [], `broken relative Markdown links found:\n${broken.join('\n')}`);

  const { unformatted } = checkDocsFormatting(['evals/skills/README.md', 'evals/composed']);
  assert.deepEqual(unformatted, [], `hard-wrapped Markdown found in eval files: ${unformatted.join(', ')}`);

  const skillWriting = readFileSync(join(ROOT, 'docs/skill-writing.md'), 'utf8');
  assert.ok(skillWriting.includes('evals/skills/'));
  assert.ok(skillWriting.includes('evals/composed/'));

  const workflowReplay = readFileSync(join(ROOT, 'docs/workflow-replay.md'), 'utf8');
  assert.ok(workflowReplay.includes('evals/skills/'));
  assert.ok(workflowReplay.includes('evals/composed/'));
});
