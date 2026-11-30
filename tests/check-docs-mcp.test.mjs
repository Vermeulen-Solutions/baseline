import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main, parseArgs, endpoints } from '../scripts/check-docs-mcp.mjs';

const scratch = () => mkdtempSync(path.join(os.tmpdir(), 'docs-mcp-check-'));

// A minimal MCP server: JSON for initialize/tools/list, SSE for the search call.
const fakeFetch = () => {
  const calls = [];
  const fetchImpl = async (endpoint, request) => {
    const { method, id } = JSON.parse(request.body);
    calls.push({ endpoint, method });
    const json = (payload, type = 'application/json') => new Response(
      type === 'text/event-stream' ? `event: message\ndata: ${JSON.stringify(payload)}\n\n` : JSON.stringify(payload),
      { status: 200, headers: { 'content-type': type, 'mcp-session-id': 'session-1' } },
    );
    if (method === 'initialize') return json({ jsonrpc: '2.0', id, result: { serverInfo: { name: `fake ${new URL(endpoint).host}`, version: '1.0.0' } } });
    if (method === 'notifications/initialized') return new Response('', { status: 202 });
    if (method === 'tools/list') return json({ jsonrpc: '2.0', id, result: { tools: [{ name: 'search_docs', inputSchema: { properties: { query: { type: 'string' } }, required: ['query'] } }] } });
    return json({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify({ search_results: [{ source_url: `${endpoint}/page` }] }) }] } }, 'text/event-stream');
  };
  return { calls, fetchImpl };
};

const sink = () => { let text = ''; return { write: chunk => { text += chunk; }, get text() { return text; } }; };

test('docs MCP check: a default run prints results to stdout and writes no file', async () => {
  const cwd = scratch();
  try {
    const receipt = path.join(cwd, 'audit', 'native-images-starter-20261005', 'docs-mcp-check.json');
    mkdirSync(path.dirname(receipt), { recursive: true });
    writeFileSync(receipt, '["historical"]\n');
    const { fetchImpl } = fakeFetch();
    const stdout = sink();
    const results = await main([], { fetchImpl, cwd, stdout, stderr: sink() });
    assert.equal(results.length, endpoints.length);
    assert.deepEqual(JSON.parse(stdout.text), results);
    assert.equal(results[0].tool, 'search_docs');
    assert.deepEqual(results[0].sources, [`${endpoints[0]}/page`]);
    assert.equal(readFileSync(receipt, 'utf8'), '["historical"]\n', 'the dated receipt is untouched');
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

test('docs MCP check: --out writes a new file, creating its folder', async () => {
  const cwd = scratch();
  try {
    const out = path.join('audit', 'docs-mcp-20261130', 'docs-mcp-check.json');
    const results = await main(['--out', out], { fetchImpl: fakeFetch().fetchImpl, cwd, stdout: sink(), stderr: sink() });
    assert.deepEqual(JSON.parse(readFileSync(path.join(cwd, out), 'utf8')), results);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

test('docs MCP check: an existing audit receipt is refused before any request unless --overwrite is given', async () => {
  const cwd = scratch();
  try {
    const out = 'audit/native-images-starter-20261005/docs-mcp-check.json';
    mkdirSync(path.join(cwd, path.dirname(out)), { recursive: true });
    writeFileSync(path.join(cwd, out), '["historical"]\n');
    const { calls, fetchImpl } = fakeFetch();
    await assert.rejects(main(['--out', out], { fetchImpl, cwd, stdout: sink(), stderr: sink() }), /Refusing to overwrite existing audit receipt/);
    await assert.rejects(main([`--out=./audit/../${out}`], { fetchImpl, cwd, stdout: sink(), stderr: sink() }), /Refusing/);
    assert.equal(calls.length, 0, 'no network request before the refusal');
    assert.equal(readFileSync(path.join(cwd, out), 'utf8'), '["historical"]\n');

    await main(['--out', out, '--overwrite'], { fetchImpl, cwd, stdout: sink(), stderr: sink() });
    assert.equal(JSON.parse(readFileSync(path.join(cwd, out), 'utf8')).length, endpoints.length);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

test('docs MCP check: an existing file outside audit/ may be replaced', async () => {
  const cwd = scratch();
  try {
    writeFileSync(path.join(cwd, 'scratch.json'), 'old\n');
    writeFileSync(path.join(cwd, 'auditing.json'), 'old\n');
    await main(['--out', 'scratch.json'], { fetchImpl: fakeFetch().fetchImpl, cwd, stdout: sink(), stderr: sink() });
    await main(['--out', 'auditing.json'], { fetchImpl: fakeFetch().fetchImpl, cwd, stdout: sink(), stderr: sink() });
    assert.notEqual(readFileSync(path.join(cwd, 'scratch.json'), 'utf8'), 'old\n');
    assert.notEqual(readFileSync(path.join(cwd, 'auditing.json'), 'utf8'), 'old\n', 'a sibling name that only starts with "audit" is not under audit/');
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

test('docs MCP check: arguments are validated', () => {
  assert.deepEqual(parseArgs([]), { out: null, overwrite: false, help: false });
  assert.deepEqual(parseArgs(['--out', 'a.json', '--overwrite']), { out: 'a.json', overwrite: true, help: false });
  assert.throws(() => parseArgs(['--out']), /--out needs a file path/);
  assert.throws(() => parseArgs(['--out', '--overwrite']), /--out needs a file path/);
  assert.throws(() => parseArgs(['--overwrite']), /only applies with --out/);
  assert.throws(() => parseArgs(['--write']), /Unknown argument/);
});
