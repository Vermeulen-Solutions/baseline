import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { buildCodeMap, summarizeCodeMap, inspectFile, findSymbol, sliceSymbol, MAX_OUTPUT_CHARS } from '../scripts/code-map.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const script = path.join(root, 'scripts/code-map.mjs');

function fixture(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-codemap-'));
  const write = (rel, content) => {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  };
  try { return run(dir, write); }
  finally {
    assert.equal(path.dirname(dir), path.resolve(os.tmpdir()));
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('code-map indexes exports, imports, reverse importers, symbol calls and slices', () => fixture((dir, write) => {
  write('scripts/helper.mjs', [
    'export function formatLabel(value) {',
    '  return String(value).trim();',
    '}',
    'export const MAX_ITEMS = 10;',
  ].join('\n'));
  write('scripts/consumer.mjs', [
    "import { formatLabel as fmt, MAX_ITEMS } from './helper.mjs';",
    'export function run() {',
    '  const out = fmt("hi");',
    '  return `${out}:${MAX_ITEMS}`;',
    '}',
  ].join('\n'));
  write('src/lib/util.ts', 'export const greet = (name: string) => `hello ${name}`;\n');

  const map = buildCodeMap(dir);
  const summary = summarizeCodeMap(map);
  assert.equal(summary.fileCount, 3);
  assert.equal(summary.files[0].file, 'scripts/consumer.mjs');

  const fileInfo = inspectFile(map, 'scripts/helper.mjs');
  assert.equal(fileInfo.found, true);
  assert.deepEqual(fileInfo.exports.map(e => e.name), ['formatLabel', 'MAX_ITEMS']);
  assert.equal(fileInfo.importers.length, 1);
  assert.equal(fileInfo.importers[0].from, 'scripts/consumer.mjs');

  const sym = findSymbol(map, 'formatLabel');
  assert.equal(sym.definitionCount, 1);
  assert.equal(sym.definitions[0].file, 'scripts/helper.mjs');
  assert.equal(sym.referenceCount, 1);
  assert.equal(sym.references[0].file, 'scripts/consumer.mjs');
  assert.deepEqual(sym.references[0].callLines, [3]);

  const slice = sliceSymbol(map, 'scripts/helper.mjs', 'formatLabel');
  assert.equal(slice.found, true);
  assert.equal(slice.startLine, 1);
  assert.equal(slice.endLine, 3);
  assert.match(slice.code, /1: export function formatLabel/);
}));

test('code-map caps both text and JSON output to MAX_OUTPUT_CHARS and rejects escaping paths', () => fixture((dir, write) => {
  const bigLines = Array.from({ length: 400 }, (_, i) => `  const line${i} = "${'x'.repeat(60)}";`).join('\n');
  write('scripts/big.mjs', `export function huge() {\n${bigLines}\n}\n`);

  const textRes = spawnSync(process.execPath, [script, '--root', dir, '--slice', 'scripts/big.mjs', 'huge'], { encoding: 'utf8' });
  assert.equal(textRes.status, 0, textRes.stderr);
  assert.ok(textRes.stdout.length <= MAX_OUTPUT_CHARS + 1, `Expected <= ${MAX_OUTPUT_CHARS}, got ${textRes.stdout.length}`);

  const jsonRes = spawnSync(process.execPath, [script, '--root', dir, '--slice', 'scripts/big.mjs', 'huge', '--json'], { encoding: 'utf8' });
  assert.equal(jsonRes.status, 0, jsonRes.stderr);
  assert.ok(jsonRes.stdout.length <= MAX_OUTPUT_CHARS + 1);
  const parsed = JSON.parse(jsonRes.stdout);
  assert.equal(parsed.truncated, true);
  assert.ok(typeof parsed.code === 'string' && parsed.code.length > 0);

  const escapeRes = spawnSync(process.execPath, [script, '--root', dir, '--dirs', '../outside'], { encoding: 'utf8' });
  assert.equal(escapeRes.status, 1);
  assert.match(escapeRes.stderr, /escapes project root/);
}));

test('code-map supports positional dirs after --summary and normalizes Windows backslash paths', () => fixture((dir, write) => {
  write('scripts/lib/nested.mjs', 'export function ping() { return "pong"; }\n');
  write('src/lib/other.ts', 'export const answer = 42;\n');

  const summaryRes = spawnSync(process.execPath, [script, '--root', dir, '--summary', 'scripts/lib', '--json'], { encoding: 'utf8' });
  assert.equal(summaryRes.status, 0, summaryRes.stderr);
  const parsed = JSON.parse(summaryRes.stdout);
  assert.equal(parsed.fileCount, 1);
  assert.equal(parsed.files[0].file, 'scripts/lib/nested.mjs');

  const map = buildCodeMap(dir);
  assert.equal(inspectFile(map, '.\\scripts\\lib\\nested.mjs').found, true);
  assert.equal(inspectFile(map, 'scripts\\..\\scripts\\lib\\nested.mjs').found, true);
  assert.equal(sliceSymbol(map, 'scripts\\lib\\nested.mjs', 'ping').found, true);
}));
