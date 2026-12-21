import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanSourceForI18nFormat, checkI18nFormat } from '../scripts/check-i18n-format.mjs';

const rules = (source, file = 'component.astro') => scanSourceForI18nFormat(source, { file }).map(f => [f.line, f.rule]);

test('reports missing locale in toLocale* and Intl constructors', () => {
  const source = [
    'const a = count.toLocaleString();',
    'const b = when.toLocaleDateString();',
    'const c = when.toLocaleTimeString();',
    'const d = new Intl.NumberFormat();',
    'const e = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });',
    'const ok1 = count.toLocaleString(locale);',
    'const ok2 = new Intl.NumberFormat("fr-CH", { style: "currency", currency: "CHF" });',
  ].join('\n');
  assert.deepEqual(rules(source, 'format.ts'), [
    [1, 'intl-no-locale'],
    [2, 'intl-no-locale'],
    [3, 'intl-no-locale'],
    [4, 'intl-no-locale'],
    [5, 'intl-no-locale'],
  ]);
});

test('reports glued currency literals including CHF and fr., money toFixed(2), manual percent, naive plural and binary byte labels', () => {
  const source = [
    'const a = `$${price}`;',
    'const b = `${amount} CHF`;',
    'const c = "fr. " + total;',
    'const d = itemPrice.toFixed(2);',
    'const e = (ratio * 100) + "%";',
    'const f = `${ratio * 100}%`;',
    'const g = count > 1 ? "s" : "";',
    'const h = `${(bytes / 1024).toFixed(1)} MB`;',
    'const okBytes = `${(bytes / 1024).toFixed(1)} MiB`;',
    'const okRatio = ratio.toFixed(2);',
    '// i18n-format-exempt: legacy API payload',
    'const exemptPrice = itemPrice.toFixed(2);',
  ].join('\n');
  assert.deepEqual(rules(source, 'pricing.ts'), [
    [1, 'glued-currency'],
    [2, 'glued-currency'],
    [3, 'glued-currency'],
    [4, 'money-to-fixed'],
    [5, 'manual-percent'],
    [6, 'manual-percent'],
    [7, 'naive-plural'],
    [8, 'binary-byte-label'],
  ]);
});

test('reports Intl constructors inside loops and iteration callbacks', () => {
  const source = [
    'const fmt = new Intl.NumberFormat(locale);',
    'const ok = items.map(x => fmt.format(x));',
    'const bad1 = items.map(x => new Intl.NumberFormat(locale).format(x));',
    'for (const row of rows) {',
    '  out.push(new Intl.DateTimeFormat(locale).format(row.date));',
    '}',
  ].join('\n');
  assert.deepEqual(rules(source, 'list.ts'), [
    [3, 'intl-in-loop'],
    [5, 'intl-in-loop'],
  ]);
});

test('reports date traps and time elements without datetime, while ignoring comments and scripts', () => {
  const source = [
    '---',
    'const d1 = new Date("2026-12-24");',
    'const d2 = new Date().toISOString().slice(0, 10);',
    'd1.setMonth(d1.getMonth() + 1);',
    'const tomorrow = Date.now() + 86400000;',
    '// new Date("2026-01-01")',
    'const okDate = new Date("2026-12-24T12:00:00Z");',
    '---',
    '<time>Yesterday</time>',
    '<time datetime={iso}>{label}</time>',
    '<time {...props}>{label}</time>',
    '<!-- <time>commented</time> -->',
  ].join('\n');
  assert.deepEqual(rules(source, 'EventCard.astro'), [
    [2, 'date-iso-parse'],
    [3, 'date-utc-today'],
    [4, 'date-month-overflow'],
    [5, 'date-ms-day-math'],
    [9, 'time-missing-datetime'],
  ]);
});

test('checkI18nFormat scans directories recursively and skips node_modules and tests', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'i18n-fmt-'));
  try {
    fs.mkdirSync(path.join(dir, 'src/lib'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'src/node_modules/pkg'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src/lib/date.ts'), 'export const d = new Date("2026-05-01");\n');
    fs.writeFileSync(path.join(dir, 'src/lib/date.test.ts'), 'export const d = new Date("2026-05-01");\n');
    fs.writeFileSync(path.join(dir, 'src/node_modules/pkg/index.js'), 'export const d = new Date("2026-05-01");\n');
    const result = checkI18nFormat({ root: dir, dirs: ['src'] });
    assert.equal(result.files, 1);
    assert.deepEqual(result.findings.map(f => [f.file, f.rule]), [['src/lib/date.ts', 'date-iso-parse']]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
