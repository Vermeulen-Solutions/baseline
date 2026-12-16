import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';

const ROOT = process.cwd();
const EVALS_DIR = join(ROOT, 'evals/skills');
const SKILLS_DIR = join(ROOT, '.agents/skills');
const VENDORED = new Set(['impeccable', 'building-emdash-site', 'creating-plugins', 'emdash-cli', 'upgrading-emdash']);

function maintainedSkills() {
  return readdirSync(SKILLS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !VENDORED.has(entry.name))
    .map((entry) => entry.name)
    .sort();
}

function parsePrompt(markdown) {
  const normalized = markdown.replaceAll('\r\n', '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n+([\s\S]+)$/u);
  assert.ok(match, 'prompt.md must start with YAML frontmatter followed by prompt text');
  return { meta: YAML.parse(match[1]), body: match[2].trim() };
}

test('evals/skills/README.md exists and documents the fast eval suite', () => {
  const readme = readFileSync(join(EVALS_DIR, 'README.md'), 'utf8');
  assert.ok(readme.includes('workflow:replay'));
  assert.ok(readme.includes('tests/skill-evals.test.mjs'));
});

test('every Vermeulen-maintained Baseline skill has a valid, discriminative turn-1 eval case', () => {
  const expected = maintainedSkills();
  assert.ok(expected.length >= 10);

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
    const items = criteria.split(/\n(?=\d+\.\s+\*\*)/u).filter((chunk) => /^\d+\.\s+\*\*/u.test(chunk.trim()));
    assert.ok(items.length >= 3 && items.length <= 6, `${skill}: expected 3-6 criteria items, found ${items.length}`);
    for (const item of items) {
      assert.ok(item.includes('Bare run:'), `${skill}: criterion missing discriminative "Bare run:" contrast`);
      const sourceMatch = item.match(/Source:\s*`([^`]+)`\s*›\s*"([^"]+)"/u);
      assert.ok(sourceMatch, `${skill}: criterion missing verbatim Source: \`path\` › "quote" citation`);
      const [, sourcePath, quote] = sourceMatch;
      assert.ok(existsSync(join(ROOT, sourcePath)), `${skill}: cited source file does not exist: ${sourcePath}`);
      const sourceText = readFileSync(join(ROOT, sourcePath), 'utf8').replaceAll('\r\n', '\n');
      assert.ok(sourceText.includes(quote), `${skill}: quoted source excerpt not found verbatim in ${sourcePath}: ${quote}`);
    }
  }
});
