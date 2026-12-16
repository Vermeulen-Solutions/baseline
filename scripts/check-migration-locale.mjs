import fs from 'node:fs/promises';
import { argumentsOf, isMain } from './infrastructure-io.mjs';

const limit = 2 * 1024 * 1024;
function locale(value) {
  if (typeof value !== 'string' || value.length > 80) return null;
  try { return Intl.getCanonicalLocales(value)[0] || null; } catch { return null; }
}

/** Inspect native metadata, never a custom data.locale field or rendered prose. */
export function checkMigrationLocale(input, expected) {
  const expectedLocale = locale(expected);
  if (!expectedLocale) throw new Error('Use a valid expected locale such as fr or en-GB.');
  const samples = Array.isArray(input) ? input : [input];
  if (!samples.length || samples.length > 100) throw new Error('Provide between 1 and 100 native content readbacks.');
  const result = { status: 'passed', expectedLocale, checked: samples.length, missingLocale: 0, mismatchedLocale: 0, invalidItems: 0 };
  for (const sample of samples) {
    if (sample && typeof sample === 'object' && Object.hasOwn(sample, 'success') && sample.success !== true) {
      result.invalidItems++; continue;
    }
    // Native CLI content get, a ContentResponse, or a successful REST envelope.
    const item = sample?.success === true ? sample.data?.item : sample?.item ?? sample;
    if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.id !== 'string' || !item.id.trim()) {
      result.invalidItems++; continue;
    }
    const actual = locale(item.locale);
    if (!actual) result.missingLocale++;
    else if (actual !== expectedLocale) result.mismatchedLocale++;
  }
  if (result.invalidItems || result.missingLocale || result.mismatchedLocale) result.status = 'failed';
  return result;
}

// A single readback, a CLI/REST list ({ items }) or a REST envelope around either.
function itemsOf(input) {
  const unwrap = value => value && typeof value === 'object' && !Array.isArray(value) && value.success === true ? value.data : value;
  const value = unwrap(input);
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' && Array.isArray(value.items)) return value.items;
  return [value];
}

/**
 * Cross-locale linkage on native readbacks. EmDash links translations with one shared
 * translation group per source entry (`translationGroup` in CLI/REST responses, the
 * `translation_group` column in raw rows); a fresh, unlinked row gets its own ID as its group.
 * Every non-default-locale item must share a group with a default-locale item in the samples,
 * and a group may hold one item per locale. Counts only, never IDs or content.
 */
export function checkTranslationGroups(input, defaultLocale) {
  const expectedDefault = locale(defaultLocale);
  if (!expectedDefault) throw new Error('Use a valid default locale such as fr or en-GB.');
  const samples = Array.isArray(input) ? input.flatMap(itemsOf) : itemsOf(input);
  if (!samples.length || samples.length > 1000) throw new Error('Provide between 1 and 1000 native content readbacks.');
  const result = { status: 'passed', defaultLocale: expectedDefault, checked: samples.length, groups: 0, defaultItems: 0, translatedItems: 0, invalidItems: 0, missingLocale: 0, missingGroup: 0, unlinkedTranslations: 0, duplicateLocaleGroups: 0 };
  const items = [];
  for (const sample of samples) {
    if (sample && typeof sample === 'object' && Object.hasOwn(sample, 'success') && sample.success !== true) { result.invalidItems++; continue; }
    const item = sample?.success === true ? sample.data?.item : sample?.item ?? sample;
    if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.id !== 'string' || !item.id.trim()) { result.invalidItems++; continue; }
    const itemLocale = locale(item.locale);
    const raw = item.translationGroup ?? item.translation_group;
    const group = typeof raw === 'string' && raw.trim() ? raw : null;
    if (!itemLocale) { result.missingLocale++; continue; }
    if (!group) { result.missingGroup++; continue; }
    // Collections keep separate groups, so the same group string in two collections is two groups.
    items.push({ id: item.id, locale: itemLocale, group: JSON.stringify([typeof item.type === 'string' ? item.type : null, group]), ownGroup: group === item.id });
  }
  const groups = new Map();
  for (const item of items) (groups.get(item.group) ?? groups.set(item.group, []).get(item.group)).push(item);
  result.groups = groups.size;
  for (const members of groups.values()) {
    const locales = members.map(member => member.locale);
    if (new Set(locales).size !== locales.length) result.duplicateLocaleGroups++;
    const hasDefault = locales.includes(expectedDefault);
    for (const member of members) {
      if (member.locale === expectedDefault) { result.defaultItems++; continue; }
      result.translatedItems++;
      if (member.ownGroup || !hasDefault) result.unlinkedTranslations++;
    }
  }
  if (result.invalidItems || result.missingLocale || result.missingGroup || result.unlinkedTranslations || result.duplicateLocaleGroups) result.status = 'failed';
  return result;
}

async function readSample(file) {
  if ((await fs.lstat(file)).isSymbolicLink()) throw new Error('Use a regular JSON sample file.');
  const handle = await fs.open(file, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > limit) throw new Error('Use a regular JSON sample no larger than 2 MiB.');
    const bytes = Buffer.alloc(limit + 1);
    let total = 0;
    while (total < bytes.length) {
      const part = await handle.read(bytes, total, bytes.length - total, null);
      if (!part.bytesRead) break;
      total += part.bytesRead;
    }
    if (total > limit) throw new Error('Sample exceeds 2 MiB.');
    try { return JSON.parse(bytes.subarray(0, total).toString('utf8').replace(/^\uFEFF/, '')); }
    catch { throw new Error('Sample must be valid native content JSON.'); }
  } finally { await handle.close(); }
}

if (isMain(import.meta.url)) {
  try {
    if (process.argv.length === 3 && process.argv[2] === '--help') {
      console.log('Read-only native import sample check: --input <private JSON> --expected-locale <fr|en|...>. With --groups --default-locale <locale> instead, checks that every non-default-locale item shares a translation group with a default-locale item and that no group holds two items of one locale. No writes, credentials or content values are printed. A pass covers only the supplied samples.');
    } else {
      const options = argumentsOf(process.argv.slice(2), ['--input', '--expected-locale', '--default-locale'], ['--groups']);
      if (options.groups) {
        if (!options.input || !options['default-locale'] || options['expected-locale']) throw new Error('Use --groups --input <private JSON> --default-locale <locale>.');
        const result = checkTranslationGroups(await readSample(options.input), options['default-locale']);
        console.log(JSON.stringify(result, null, 2));
        process.exitCode = result.status === 'passed' ? 0 : 1;
      } else {
        if (!options.input || !options['expected-locale'] || options['default-locale']) throw new Error('Use --input <private JSON> --expected-locale <locale>.');
        const result = checkMigrationLocale(await readSample(options.input), options['expected-locale']);
        console.log(JSON.stringify(result, null, 2));
        process.exitCode = result.status === 'passed' ? 0 : 1;
      }
    }
  } catch {
    // JSON parser/system errors must never echo source content or credentials.
    console.error(JSON.stringify({ status: 'error', message: 'Locale check could not run. Use --help; check the expected locale and a regular valid JSON input of at most 2 MiB.' }));
    process.exitCode = 1;
  }
}
