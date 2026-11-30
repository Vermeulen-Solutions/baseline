// Site-neutral helpers for check-dev-tools.mjs. They hold no starter sample copy, fixed script
// list or exact header string, so the release-isolation check keeps working on customized sites.
import { copyFile, mkdir, readFile, rename, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

const RELATIVE_IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g;

/**
 * Node flags for every process started in a stage with linked dependencies; see keepStageLinks.
 * Integrations such as EmDash inject routes by the path Node loaded them from, so Node must keep the
 * link path too, not only Vite. Not --preserve-symlinks-main: npm's node_modules/.bin entries are
 * relative symlinks, and keeping their path breaks every script started through them (npm run build).
 * The flags also work as NODE_OPTIONS for processes started through npm.
 */
export function stageNodeFlags(platform = process.platform) {
  return platform === 'win32' ? [] : ['--preserve-symlinks'];
}

/** Stage-only config that keeps linked dependency paths inside the stage root; see keepStageLinks. */
export const STAGE_CONFIG_WRAPPER = `// Written by keepStageLinks for this disposable stage only; the site's own config is astro.config.site.mjs.
import config from './astro.config.site.mjs';
export default { ...config, vite: { ...config.vite, resolve: { ...config.vite?.resolve, preserveSymlinks: true } } };
`;

/**
 * Undo keepStageLinks while no process runs in the stage, so tools that read astro.config.mjs as
 * source (audit:site) see the site's own config. Returns whether a wrapper was removed; call
 * keepStageLinks again before the next launch.
 */
export async function releaseStageLinks(stage) {
  let current;
  try { current = await readFile(path.join(stage, 'astro.config.mjs'), 'utf8'); } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  if (current !== STAGE_CONFIG_WRAPPER) return false;
  await rename(path.join(stage, 'astro.config.site.mjs'), path.join(stage, 'astro.config.mjs'));
  return true;
}

/** Link `dependencyRoot/node_modules` into a disposable stage: a junction on Windows, a directory symlink elsewhere. */
export async function linkStageDependencies(dependencyRoot, stage, platform = process.platform) {
  await symlink(path.join(dependencyRoot, 'node_modules'), path.join(stage, 'node_modules'), platform === 'win32' ? 'junction' : 'dir');
}

/**
 * Make a stage with linked dependencies safe for `astro dev` on macOS and Linux. There the link resolves
 * to an absolute path outside the stage, and Astro's dev server reads such a path as root-relative (it
 * prepends the stage root to `/home/...`), so every component style from a dependency fails with
 * "No cached compile metadata". Wrapping the stage's config to set Vite's resolve.preserveSymlinks keeps
 * module paths under the stage; start the stage's processes with stageNodeFlags() as well. A Windows path
 * starts with a drive letter, so Windows is unaffected and its config stays byte-identical. Call this after
 * any step that edits the stage's astro.config.mjs.
 */
export async function keepStageLinks(stage, platform = process.platform) {
  if (platform === 'win32') return;
  // A stage copied from another stage already carries the wrapper and the site config it imports.
  if (await readFile(path.join(stage, 'astro.config.mjs'), 'utf8') === STAGE_CONFIG_WRAPPER) return;
  await rename(path.join(stage, 'astro.config.mjs'), path.join(stage, 'astro.config.site.mjs'));
  await writeFile(path.join(stage, 'astro.config.mjs'), STAGE_CONFIG_WRAPPER);
}

/**
 * Copy every local JavaScript module reachable from `entry` by relative import into `stage`,
 * following imports transitively. Directories that the caller copies whole are skipped, as is
 * anything that resolves outside `root`. Returns the copied paths (POSIX, relative to root).
 */
export async function copyConfigImports(root, stage, entry, { copiedWhole = ['src', 'public', 'seed', 'node_modules'] } = {}, seen = new Set(), copied = []) {
  if (seen.has(entry)) return copied;
  seen.add(entry);
  const source = await readFile(path.join(root, entry), 'utf8');
  for (const [, specifier] of source.matchAll(RELATIVE_IMPORT)) {
    const relative = path.relative(root, path.resolve(root, path.dirname(entry), specifier)).split(path.sep).join('/');
    if (relative.startsWith('..') || path.isAbsolute(relative)) continue;
    if (copiedWhole.some(directory => relative.startsWith(directory + '/'))) continue;
    if (!/\.(mjs|js|cjs)$/.test(relative) || seen.has(relative)) continue;
    await mkdir(path.dirname(path.join(stage, relative)), { recursive: true });
    await copyFile(path.join(root, relative), path.join(stage, relative));
    copied.push(relative);
    await copyConfigImports(root, stage, relative, { copiedWhole }, seen, copied);
  }
  return copied;
}

/**
 * The public home must be the site's own rendered page, never a setup, login or crash response.
 * Sites replace the starter's sample copy, and a schema-only seed has no home entry yet, so the
 * site's own 404 page (with its heading) is accepted alongside a seeded 200. Public pages embed
 * the editor script, which names the login URL, so the verdict uses where the request ended
 * rather than searching the markup for that URL. Returns the observed status.
 */
export async function assertPublicPage(response, message) {
  const html = await response.text();
  assert.ok([200, 404].includes(response.status), `${message}: status ${response.status}`);
  assert.ok(/<h1\b/i.test(html), `${message}: no page heading`);
  const finalPath = new URL(response.url).pathname;
  assert.ok(!finalPath.startsWith('/_emdash/'), `${message}: redirected to ${finalPath}`);
  return response.status;
}

/** True when a Cache-Control value carries the no-store directive, alone or beside stricter ones such as `private`. */
export function forbidsStorage(cacheControl) {
  return /(?:^|,)\s*no-store\s*(?:,|$)/i.test(cacheControl ?? '');
}
