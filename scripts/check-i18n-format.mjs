#!/usr/bin/env node
// Static, language-independent checker for locale formatting and date bugs in JS/TS/Astro sources.
//
//   node scripts/check-i18n-format.mjs [--root <dir>] [--dirs src] [--json] [--strict]
//
// Advisory by default (exit 0); pass --strict to exit 1 when findings are present.
// Add `i18n-format-exempt: <reason>` on the same or previous line for a reviewed exception.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const EXEMPT = /i18n-format-exempt:\s*\S/;
const INTL_CTORS = 'NumberFormat|DateTimeFormat|Collator|PluralRules|RelativeTimeFormat|ListFormat|DurationFormat|DisplayNames|Segmenter';
const SOURCE_EXT = /\.(?:mjs|cjs|js|ts|mts|cts|jsx|tsx|astro|html|svelte|vue)$/;
const MARKUP_EXT = /\.(?:astro|html|jsx|tsx|svelte|vue)$/;
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.astro', '.emdash', 'uploads', 'coverage']);

const MONEY_NAME = /\b[a-z_$][\w$]*(?:price|amount|total|cost|fee|subtotal|tax|balance|revenue|salary|discount|payment|invoice|prix|montant|tarif)[a-z0-9_$]*\.toFixed\s*\(\s*2\s*\)/i;
const INTL_NO_LOCALE_METHOD = /\.(?:toLocaleString|toLocaleDateString|toLocaleTimeString)\s*\(\s*\)/g;
const INTL_NO_LOCALE_CTOR = new RegExp(`\\bnew\\s+Intl\\.(?:${INTL_CTORS})\\s*\\(\\s*(?:\\)|undefined\\s*[,)])`, 'g');
const INTL_ANY_CTOR = new RegExp(`\\bnew\\s+Intl\\.(?:${INTL_CTORS})\\s*\\(`, 'g');
const GLUED_CURRENCY_TEMPLATE = /`[^`]*?(?:(?:\$(?!\{)|[€£¥]|(?<![\p{L}])(?:CHF|Fr\.|fr\.)\s?)\$\{[^}]+\}|\$\{[^}]+\}\s?(?:\$(?!\{)|[€£¥]|(?:CHF|Fr\.|fr\.)(?![\p{L}])))[^`]*`/gu;
const GLUED_CURRENCY_CONCAT = /(?<!\/)(?:["']\s*(?:[$€£¥]|CHF|Fr\.|fr\.)\s*["']\s*\+|\+\s*["']\s*(?:[$€£¥]|CHF|Fr\.|fr\.)\s*["'])/g;
const MANUAL_PERCENT_CONCAT = /\*\s*100\s*(?:\)\s*)?\+\s*["'`]\s*%/g;
const MANUAL_PERCENT_TEMPLATE = /\$\{[^}]*\*\s*100[^}]*\}\s*%/g;
const NAIVE_PLURAL = /(?:>\s*1\s*\?\s*["'`]s["'`]\s*:\s*["'`]["'`]|(?:===|!==)\s*1\s*\?\s*["'`](?:|s)["'`]\s*:\s*["'`](?:|s)["'`])/g;
const DATE_ISO_PARSE = /\b(?:new\s+Date|Date\.parse)\s*\(\s*["'`]\d{4}-\d{2}-\d{2}["'`]\s*\)/g;
const DATE_UTC_TODAY = /\.toISOString\s*\(\s*\)\s*(?:\.\s*(?:slice|substring)\s*\(\s*0\s*,\s*10\s*\)|\.\s*split\s*\(\s*["']T["']\s*\)\s*\[\s*0\s*\])/g;
const DATE_MONTH_OVERFLOW = /\.set(?:UTC)?Month\s*\([^)]*\.get(?:UTC)?Month\s*\(\s*\)\s*[+-]/g;
const DATE_MS_DAY_MATH = /\b(?:86400000|86_400_000)\b|\b24\s*\*\s*60\s*\*\s*60\s*\*\s*1000\b/g;
const LOOP_START = /\b(?:for|while)\s*\(|\.(?:map|forEach|filter|reduce|flatMap)\s*\(/;

function preserveLines(text) {
  return text.replace(/[^\n]/g, ' ');
}

function stripCommentsAndStyles(source, isMarkup) {
  let out = source;
  // Remove HTML comments while preserving line numbers.
  if (isMarkup) {
    out = out.replace(/<!--[\s\S]*?-->/g, preserveLines);
    out = out.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, preserveLines);
  }
  // Remove block comments /* ... */ and line comments // ... (avoid stripping http:// or https://).
  out = out.replace(/\/\*[\s\S]*?\*\//g, preserveLines);
  out = out.replace(/(^|[^:\\"'`])\/\/[^\n]*/g, (match, prefix) => prefix + ' '.repeat(match.length - prefix.length));
  return out;
}

function lineAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

function isExempt(rawLines, lineNumber) {
  return EXEMPT.test(rawLines[lineNumber - 1] || '') || EXEMPT.test(rawLines[lineNumber - 2] || '');
}

/**
 * Scan one source file for locale formatting and date-handling hazards.
 * @param {string} source
 * @param {{ file?: string }} [options]
 * @returns {{ file: string, line: number, rule: string, message: string }[]}
 */
export function scanSourceForI18nFormat(source, { file = 'source.js' } = {}) {
  const raw = String(source ?? '').replaceAll('\r\n', '\n');
  const rawLines = raw.split('\n');
  const isMarkup = MARKUP_EXT.test(file);
  const cleaned = stripCommentsAndStyles(raw, isMarkup);
  const cleanedLines = cleaned.split('\n');
  const findings = [];
  const seen = new Set();

  const add = (line, rule, message) => {
    if (isExempt(rawLines, line)) return;
    const key = `${line}:${rule}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push({ file, line, rule, message });
  };

  const scanRegex = (regex, rule, messageFor) => {
    regex.lastIndex = 0;
    for (const match of cleaned.matchAll(regex)) {
      add(lineAt(cleaned, match.index), rule, typeof messageFor === 'function' ? messageFor(match[0]) : messageFor);
    }
  };

  scanRegex(INTL_NO_LOCALE_METHOD, 'intl-no-locale', m => `${m.trim()} omits an explicit locale; pass the active BCP-47 locale so SSR and client output agree`);
  scanRegex(INTL_NO_LOCALE_CTOR, 'intl-no-locale', m => `${m.trim()} omits an explicit locale; pass the active BCP-47 locale instead of relying on the runtime default`);
  scanRegex(GLUED_CURRENCY_TEMPLATE, 'glued-currency', 'template glues a currency symbol or code to an interpolated value; use Intl.NumberFormat(locale, { style: "currency", currency })');
  scanRegex(GLUED_CURRENCY_CONCAT, 'glued-currency', 'string concatenation glues a currency symbol or code to a number; use Intl.NumberFormat(locale, { style: "currency", currency })');
  scanRegex(MANUAL_PERCENT_CONCAT, 'manual-percent', 'manual * 100 + "%" skips locale spacing and separators; use Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 })');
  scanRegex(MANUAL_PERCENT_TEMPLATE, 'manual-percent', 'manual * 100 % template skips locale spacing and separators; use Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 })');
  scanRegex(NAIVE_PLURAL, 'naive-plural', 'naive ternary plural treats 0 as singular in every language (and ignores other plural forms); use Intl.PluralRules(locale)');
  scanRegex(DATE_ISO_PARSE, 'date-iso-parse', m => `${m.trim()} parses a plain YYYY-MM-DD date as UTC midnight, shifting the day west of UTC; split parts or treat it as a calendar date`);
  scanRegex(DATE_UTC_TODAY, 'date-utc-today', 'toISOString() uses UTC clock as "today", which disagrees with local evening/morning dates; format with an explicit timeZone');
  scanRegex(DATE_MONTH_OVERFLOW, 'date-month-overflow', 'setMonth(getMonth() + n) overflows month ends (e.g. Jan 31 becomes Mar 3); clamp to the last day of the target month');
  scanRegex(DATE_MS_DAY_MATH, 'date-ms-day-math', 'adding 86,400,000 ms drifts across DST transitions; add calendar days via date parts or setDate()/Temporal');

  // Line-oriented checks: money toFixed(2) and binary 1024 division with SI byte labels.
  cleanedLines.forEach((line, index) => {
    const num = index + 1;
    if (MONEY_NAME.test(line)) {
      add(num, 'money-to-fixed', '.toFixed(2) on a money-named variable skips locale formatting and currency minor units; use Intl.NumberFormat(locale, { style: "currency", currency })');
    }
    if (/\/\s*1024(?:\b|_)/.test(line) && /\b(?:KB|kB|MB|GB|TB)\b/.test(line) && !/\b(?:KiB|MiB|GiB|TiB)\b/.test(line)) {
      add(num, 'binary-byte-label', 'dividing by 1024 with SI byte labels (kB/MB/GB); use base 1000 for SI units or KiB/MiB/GiB for binary units');
    }
  });

  // Detect `new Intl.*(` constructed inside loops or array iteration callbacks.
  let braceDepth = 0;
  const loopBraceDepths = [];
  let pendingLoop = false;
  cleanedLines.forEach((line, index) => {
    const num = index + 1;
    if (LOOP_START.test(line)) pendingLoop = true;
    const opens = (line.match(/\{/g) || []).length;
    const closes = (line.match(/\}/g) || []).length;
    if (pendingLoop && opens > 0) {
      loopBraceDepths.push(braceDepth + 1);
      pendingLoop = false;
    }
    const inLoop = loopBraceDepths.length > 0;
    if (inLoop) {
      INTL_ANY_CTOR.lastIndex = 0;
      if (INTL_ANY_CTOR.test(line)) {
        add(num, 'intl-in-loop', 'new Intl.*() constructed inside a loop or iteration callback; cache the formatter outside the loop');
      }
    }
    // Single-line arrow callback without braces, e.g. items.map(x => new Intl.NumberFormat(locale).format(x))
    if (pendingLoop && /=>/.test(line)) {
      INTL_ANY_CTOR.lastIndex = 0;
      if (INTL_ANY_CTOR.test(line)) {
        add(num, 'intl-in-loop', 'new Intl.*() constructed inside an iteration callback; cache the formatter outside the loop');
      }
      if (opens === 0) pendingLoop = false;
    }
    braceDepth += opens - closes;
    while (loopBraceDepths.length && braceDepth < loopBraceDepths[loopBraceDepths.length - 1]) loopBraceDepths.pop();
    if (pendingLoop && /;\s*$/.test(line.trim()) && !/\bfor\s*\(/.test(line)) pendingLoop = false;
  });

  // Check <time> elements missing a datetime attribute in markup files.
  if (isMarkup) {
    const withoutScripts = cleaned.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, preserveLines);
    for (const match of withoutScripts.matchAll(/<time(?=[\s>/])([^>]*)>/gi)) {
      const attrs = match[1] || '';
      if (!/\bdatetime\s*=/i.test(attrs) && !/\{\s*\.\.\./.test(attrs)) {
        add(lineAt(withoutScripts, match.index), 'time-missing-datetime', '<time> element is missing a machine-readable datetime attribute');
      }
    }
  }

  return findings.sort((a, b) => a.line - b.line || a.rule.localeCompare(b.rule));
}

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir) || fs.lstatSync(dir).isSymbolicLink()) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walkFiles(full, out);
    } else if (SOURCE_EXT.test(entry.name) && !/\.test\./.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/**
 * Scan one or more directories under root for i18n formatting and date hazards.
 * @param {{ root?: string, dirs?: string[] }} [options]
 */
export function checkI18nFormat({ root = process.cwd(), dirs = ['src'] } = {}) {
  const files = [];
  const findings = [];
  for (const dir of dirs) {
    const abs = path.resolve(root, dir);
    for (const file of walkFiles(abs)) {
      files.push(file);
      const rel = path.relative(root, file).replaceAll('\\', '/');
      const source = fs.readFileSync(file, 'utf8');
      findings.push(...scanSourceForI18nFormat(source, { file: rel }));
    }
  }
  return { files: files.length, findings };
}

function parseArgs(argv) {
  const out = { root: process.cwd(), dirs: ['src'], json: false, strict: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') out.help = true;
    else if (arg === '--json') out.json = true;
    else if (arg === '--strict') out.strict = true;
    else if (arg === '--root') { out.root = argv[++i]; if (!out.root) throw Error('Missing value for --root'); }
    else if (arg === '--dirs') {
      const value = argv[++i];
      if (!value) throw Error('Missing value for --dirs');
      out.dirs = value.split(',').map(s => s.trim()).filter(Boolean);
    } else throw Error(`Unknown option: ${arg}`);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      console.log('Usage: node scripts/check-i18n-format.mjs [--root <dir>] [--dirs src] [--json] [--strict]');
    } else {
      const report = checkI18nFormat({ root: opts.root, dirs: opts.dirs });
      if (opts.json) console.log(JSON.stringify(report, null, 2));
      else {
        for (const f of report.findings) console.log(`  ${f.file}:${f.line}: [${f.rule}] ${f.message}`);
        console.log(`i18n format check (${opts.strict ? 'strict' : 'advisory'}): ${report.findings.length} finding(s) across ${report.files} file(s).`);
      }
      if (opts.strict && report.findings.length) process.exitCode = 1;
    }
  } catch (error) {
    console.error(`[i18n-format] Error: ${error.message}`);
    process.exitCode = 1;
  }
}
