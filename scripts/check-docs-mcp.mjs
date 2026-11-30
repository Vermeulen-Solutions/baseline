// Read-only transport check; no client configuration or CMS content is changed.
// Results go to stdout. A file is written only with an explicit `--out <path>`;
// an existing file under audit/ (a dated evidence receipt) is never replaced
// unless `--overwrite` is also given, so a routine run cannot relabel history.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const endpoints = ['https://mcp.docs.astro.build/mcp', 'https://docs.emdashcms.com/mcp'];

const usage = 'Usage: npm run check:docs-mcp [-- --out <path> [--overwrite]]';

export function parseArgs(argv) {
  const options = { out: null, overwrite: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--overwrite') options.overwrite = true;
    else if (arg === '--out' || arg.startsWith('--out=')) {
      const value = arg === '--out' ? argv[++index] : arg.slice('--out='.length);
      if (!value || value.startsWith('--')) throw new Error(`--out needs a file path. ${usage}`);
      options.out = value;
    } else throw new Error(`Unknown argument: ${arg}. ${usage}`);
  }
  if (options.overwrite && !options.out) throw new Error(`--overwrite only applies with --out. ${usage}`);
  return options;
}

// Decide whether `out` may be written; throws before any network request when it may not.
export async function outputPlan(out, { cwd = process.cwd(), overwrite = false } = {}) {
  const target = path.resolve(cwd, out);
  const relative = path.relative(path.resolve(cwd, 'audit'), target);
  const underAudit = relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
  const exists = await fs.stat(target).then(() => true, error => {
    if (error.code === 'ENOENT') return false;
    throw error;
  });
  if (exists && underAudit && !overwrite) {
    throw new Error(`Refusing to overwrite existing audit receipt ${path.relative(cwd, target)}; choose a new path, or add --overwrite if replacing that receipt is intended.`);
  }
  return { target, underAudit, exists };
}

export async function writeResults(plan, results, { overwrite = false } = {}) {
  await fs.mkdir(path.dirname(plan.target), { recursive: true });
  // 'wx' keeps the refusal honest if an audit file appears between the check and the write.
  const flag = plan.underAudit && !overwrite ? 'wx' : 'w';
  await fs.writeFile(plan.target, JSON.stringify(results, null, 2) + '\n', { flag });
}

export async function checkEndpoint(endpoint, fetchImpl = fetch) {
  let session;
  const call = async (method, params, id = 1) => {
    const response = await fetchImpl(endpoint, { method: 'POST', headers: {
      'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
      ...(session ? { 'Mcp-Session-Id': session } : {}),
    }, body: JSON.stringify({ jsonrpc: '2.0', ...(id === null ? {} : { id }), method, params }), signal: AbortSignal.timeout(60000) });
    session = response.headers.get('mcp-session-id') || session;
    const body = await response.text();
    if (!response.ok) throw new Error(`${response.status}: ${body.slice(0, 300)}`);
    if (!body) return {};
    return response.headers.get('content-type')?.includes('text/event-stream')
      ? JSON.parse(body.split('\n').filter(line => line.startsWith('data: ')).at(-1).slice(6))
      : JSON.parse(body);
  };
  const init = await call('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'starter-docs-check', version: '1.0' } });
  await call('notifications/initialized', {}, null);
  const inventory = await call('tools/list', {}, 2);
  const tool = inventory.result.tools.find(tool => /search|ask/i.test(tool.name));
  if (!tool) throw new Error(`${endpoint}: no search or ask tool in ${inventory.result.tools.map(tool => tool.name).join(', ')}`);
  const args = {};
  for (const [key, property] of Object.entries(tool.inputSchema?.properties || {})) {
    if (property.type === 'string' && (tool.inputSchema.required?.includes(key) || /query|question/i.test(key))) {
      args[key] = endpoint.includes('astro') ? 'Astro getImage responsive images with Cloudflare Images binding' : 'EmDash Astro image optimization and storage-backed image endpoint';
    }
  }
  const answer = await call('tools/call', { name: tool.name, arguments: args }, 3);
  const sources = new Set();
  for (const block of answer.result?.content || []) {
    if (block.type !== 'text') continue;
    try {
      for (const item of JSON.parse(block.text).search_results || []) if (item.source_url) sources.add(item.source_url);
    } catch {
      for (const item of block.text.matchAll(/source="([^"]+)"/g)) sources.add(item[1]);
    }
  }
  return { endpoint, server: init.result.serverInfo, tool: tool.name, arguments: args, isError: answer.result?.isError === true, sources: [...sources] };
}

export async function main(argv = process.argv.slice(2), { fetchImpl = fetch, cwd = process.cwd(), stdout = process.stdout, stderr = process.stderr } = {}) {
  const options = parseArgs(argv);
  if (options.help) {
    stdout.write(`${usage}\nPrints the results as JSON. --out writes them to a new file; an existing file under audit/ needs --overwrite.\n`);
    return null;
  }
  const plan = options.out ? await outputPlan(options.out, { cwd, overwrite: options.overwrite }) : null;
  const results = [];
  for (const endpoint of endpoints) results.push(await checkEndpoint(endpoint, fetchImpl));
  if (plan) {
    await writeResults(plan, results, { overwrite: options.overwrite });
    stderr.write(`Wrote ${path.relative(cwd, plan.target) || plan.target}\n`);
  }
  stdout.write(JSON.stringify(results, null, 2) + '\n');
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
