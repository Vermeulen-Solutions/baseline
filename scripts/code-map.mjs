import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

// Read-only AST index for JS/MJS/TS modules (scripts/, src/lib/) with a hard 16,000-char
// (~4k token) output cap so agents can locate definitions, callers and slices in one turn.
export const MAX_OUTPUT_CHARS = 16000;
const DEFAULT_DIRS = ['scripts', 'src/lib'];
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.astro', '.emdash', '.cache', 'playwright-report', 'test-results']);
const CODE_EXTENSIONS = new Set(['.mjs', '.js', '.ts', '.mts', '.cts', '.cjs']);
const MAX_FILES = 1000;
const MAX_FILE_BYTES = 1024 * 1024;

const toPosix = p => p.replaceAll('\\', '/');
const isPlainObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const assert = (cond, msg) => { if (!cond) throw Error(msg); };

function safeResolve(root, targetRel) {
  assert(typeof targetRel === 'string' && targetRel.trim().length > 0, 'Path required');
  assert(!targetRel.includes('\0'), 'Invalid path');
  const resolved = path.resolve(root, targetRel);
  const rel = path.relative(root, resolved);
  assert(!rel.startsWith('..') && !path.isAbsolute(rel), 'Path escapes project root');
  let current = root;
  for (const part of rel ? rel.split(path.sep).filter(Boolean) : []) {
    current = path.join(current, part);
    if (!fs.existsSync(current)) return null;
    assert(!fs.lstatSync(current).isSymbolicLink(), 'Linked paths are unsupported');
  }
  return { resolved, rel: rel ? toPosix(rel) : '.' };
}

function collectFiles(root, dirs) {
  const files = [];
  const seen = new Set();
  function walk(dirAbs) {
    const entries = fs.readdirSync(dirAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
      const full = path.join(dirAbs, entry.name);
      const stat = fs.lstatSync(full);
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory()) {
        walk(full);
      } else if (stat.isFile() && CODE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        const rel = toPosix(path.relative(root, full));
        if (seen.has(rel)) continue;
        if (stat.size > MAX_FILE_BYTES) continue;
        assert(files.length < MAX_FILES, `File bound exceeded (${MAX_FILES})`);
        seen.add(rel);
        files.push({ rel, full, bytes: stat.size });
      }
    }
  }
  for (const dir of dirs) {
    const target = safeResolve(root, dir);
    if (!target || !fs.existsSync(target.resolved)) continue;
    const stat = fs.statSync(target.resolved);
    if (stat.isDirectory()) walk(target.resolved);
    else if (stat.isFile() && CODE_EXTENSIONS.has(path.extname(target.resolved).toLowerCase()) && stat.size <= MAX_FILE_BYTES) {
      if (!seen.has(target.rel)) {
        seen.add(target.rel);
        files.push({ rel: target.rel, full: target.resolved, bytes: stat.size });
      }
    }
  }
  return files;
}

function scriptKindFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.ts' || ext === '.mts' || ext === '.cts') return ts.ScriptKind.TS;
  return ts.ScriptKind.JS;
}

function lineOf(sourceFile, node) {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

function endLineOf(sourceFile, node) {
  return sourceFile.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
}

function hasExportModifier(node) {
  return Boolean(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some(m => m.kind === ts.SyntaxKind.ExportKeyword));
}

function hasDefaultModifier(node) {
  return Boolean(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some(m => m.kind === ts.SyntaxKind.DefaultKeyword));
}

function formatParams(sourceFile, params = []) {
  return params.map(p => {
    const text = p.getText(sourceFile).replace(/\s+/g, ' ').trim();
    return text.length > 48 ? `${text.slice(0, 45)}...` : text;
  }).join(', ');
}

function resolveLocalSpecifier(fromRel, specifier, knownFiles) {
  if (!specifier.startsWith('.')) return null;
  const base = toPosix(path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), specifier)));
  const candidates = [
    base,
    `${base}.mjs`, `${base}.js`, `${base}.ts`, `${base}.mts`,
    `${base}/index.mjs`, `${base}/index.js`, `${base}/index.ts`,
  ];
  for (const candidate of candidates) {
    if (knownFiles.has(candidate)) return candidate;
  }
  return null;
}

function parseModule(file) {
  const source = fs.readFileSync(file.full, 'utf8');
  const sf = ts.createSourceFile(file.rel, source, ts.ScriptTarget.Latest, true, scriptKindFor(file.rel));
  const lineCount = source.length === 0 ? 0 : source.split(/\r?\n/).length;
  const exports = [];
  const declarations = [];
  const imports = [];

  for (const stmt of sf.statements) {
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      const spec = stmt.moduleSpecifier.text;
      const line = lineOf(sf, stmt);
      const names = [];
      const clause = stmt.importClause;
      if (clause?.name) names.push({ local: clause.name.text, imported: 'default' });
      if (clause?.namedBindings) {
        if (ts.isNamespaceImport(clause.namedBindings)) {
          names.push({ local: clause.namedBindings.name.text, imported: '*' });
        } else if (ts.isNamedImports(clause.namedBindings)) {
          for (const el of clause.namedBindings.elements) {
            names.push({ local: el.name.text, imported: el.propertyName?.text ?? el.name.text });
          }
        }
      }
      imports.push({ specifier: spec, line, names, isTypeOnly: Boolean(clause?.isTypeOnly) });
      continue;
    }

    if (ts.isExportDeclaration(stmt) && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
      const line = lineOf(sf, stmt);
      const spec = stmt.moduleSpecifier.text;
      const names = [];
      if (stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
        for (const el of stmt.exportClause.elements) {
          names.push({ local: el.propertyName?.text ?? el.name.text, imported: el.name.text });
          exports.push({ name: el.name.text, kind: 're-export', line, endLine: endLineOf(sf, stmt), signature: `from '${spec}'` });
        }
      } else {
        exports.push({ name: '*', kind: 're-export', line, endLine: endLineOf(sf, stmt), signature: `from '${spec}'` });
      }
      imports.push({ specifier: spec, line, names, isTypeOnly: Boolean(stmt.isTypeOnly), isReExport: true });
      continue;
    }

    if (ts.isExportDeclaration(stmt) && stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
      const line = lineOf(sf, stmt);
      for (const el of stmt.exportClause.elements) {
        exports.push({ name: el.name.text, kind: 'export', line, endLine: line, signature: el.propertyName ? `as ${el.propertyName.text}` : '' });
      }
      continue;
    }

    const exported = hasExportModifier(stmt);
    const isDefault = hasDefaultModifier(stmt);
    const line = lineOf(sf, stmt);
    const endLine = endLineOf(sf, stmt);

    if (ts.isFunctionDeclaration(stmt)) {
      const name = stmt.name?.text ?? (isDefault ? 'default' : null);
      if (name) {
        const prefix = stmt.modifiers?.some(m => m.kind === ts.SyntaxKind.AsyncKeyword) ? 'async ' : '';
        const sig = `${prefix}function ${name}(${formatParams(sf, stmt.parameters)})`;
        const entry = { name, kind: 'function', line, endLine, exported, signature: sig };
        declarations.push(entry);
        if (exported) exports.push(entry);
      }
    } else if (ts.isClassDeclaration(stmt)) {
      const name = stmt.name?.text ?? (isDefault ? 'default' : null);
      if (name) {
        const entry = { name, kind: 'class', line, endLine, exported, signature: `class ${name}` };
        declarations.push(entry);
        if (exported) exports.push(entry);
      }
    } else if (ts.isInterfaceDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt) || ts.isEnumDeclaration(stmt)) {
      const kind = ts.isInterfaceDeclaration(stmt) ? 'interface' : ts.isTypeAliasDeclaration(stmt) ? 'type' : 'enum';
      const entry = { name: stmt.name.text, kind, line, endLine, exported, signature: `${kind} ${stmt.name.text}` };
      declarations.push(entry);
      if (exported) exports.push(entry);
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name)) continue;
        const name = decl.name.text;
        const init = decl.initializer;
        let kind = 'const';
        let sig = name;
        if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
          const isAsync = Boolean(init.modifiers?.some(m => m.kind === ts.SyntaxKind.AsyncKeyword));
          kind = 'function';
          sig = `${isAsync ? 'async ' : ''}(${formatParams(sf, init.parameters)}) => ...`;
        } else if (init && ts.isClassExpression(init)) {
          kind = 'class';
          sig = `class ${name}`;
        }
        const entry = { name, kind, line: lineOf(sf, decl), endLine: endLineOf(sf, decl), exported, signature: sig };
        declarations.push(entry);
        if (exported) exports.push(entry);
      }
    }
  }

  return { rel: file.rel, bytes: file.bytes, lines: lineCount, exports, declarations, imports, sourceFile: sf, source };
}

export function buildCodeMap(rootDir = process.cwd(), { dirs = DEFAULT_DIRS } = {}) {
  const root = path.resolve(rootDir);
  assert(fs.existsSync(root) && !fs.lstatSync(root).isSymbolicLink() && fs.statSync(root).isDirectory(), 'Invalid project root');
  const files = collectFiles(root, dirs);
  const knownFiles = new Set(files.map(f => f.rel));
  const modules = new Map();
  const reverseImports = new Map();
  for (const rel of knownFiles) reverseImports.set(rel, []);

  for (const file of files) {
    const mod = parseModule(file);
    modules.set(file.rel, mod);
  }
  for (const mod of modules.values()) {
    for (const imp of mod.imports) {
      const target = resolveLocalSpecifier(mod.rel, imp.specifier, knownFiles);
      imp.resolved = target;
      if (target && reverseImports.has(target)) {
        reverseImports.get(target).push({ from: mod.rel, line: imp.line, names: imp.names, isReExport: Boolean(imp.isReExport) });
      }
    }
  }
  return { root, dirs, modules, reverseImports };
}

function capText(text, maxChars = MAX_OUTPUT_CHARS, hint = 'Narrow the query with --dirs, --file, --symbol, or --slice.') {
  if (text.length <= maxChars) return { text, truncated: false };
  const suffix = `\n\n[Truncated at ${maxChars} chars (~${Math.round(maxChars / 4)} tok) of ${text.length} total. ${hint}]`;
  const keep = Math.max(0, maxChars - suffix.length);
  const cut = text.lastIndexOf('\n', keep);
  return { text: `${text.slice(0, cut > keep * 0.5 ? cut : keep)}${suffix}`, truncated: true };
}

function capJson(obj, maxChars = MAX_OUTPUT_CHARS, hint = 'Narrow the query with --dirs, --file, --symbol, or --slice.') {
  const full = JSON.stringify(obj, null, 2);
  if (full.length <= maxChars) return full;
  if (isPlainObject(obj)) {
    const trimmed = { ...obj, truncated: true, originalChars: full.length, hint };
    for (const key of Object.keys(trimmed)) {
      if (Array.isArray(trimmed[key]) && trimmed[key].length > 0) {
        let arr = [...trimmed[key]];
        while (arr.length > 0 && JSON.stringify({ ...trimmed, [key]: arr }, null, 2).length > maxChars) {
          arr = arr.slice(0, Math.floor(arr.length * 0.7));
        }
        trimmed[key] = arr;
        trimmed[`${key}TruncatedFrom`] = obj[key].length;
        if (JSON.stringify(trimmed, null, 2).length <= maxChars) return JSON.stringify(trimmed, null, 2);
      }
    }
    for (const key of Object.keys(trimmed)) {
      if (typeof trimmed[key] === 'string' && trimmed[key].length > 500) {
        const orig = trimmed[key];
        let keep = Math.min(orig.length, maxChars);
        while (keep > 0) {
          trimmed[key] = `${orig.slice(0, keep)}\n... [truncated]`;
          const candidate = JSON.stringify(trimmed, null, 2);
          if (candidate.length <= maxChars) return candidate;
          keep = Math.floor(keep * 0.75);
        }
      }
    }
    return JSON.stringify({ truncated: true, originalChars: full.length, hint }, null, 2);
  }
  return JSON.stringify({ truncated: true, originalChars: full.length, hint }, null, 2);
}

export function summarizeCodeMap(map, { limit = 60 } = {}) {
  const rows = [...map.modules.values()]
    .map(m => ({
      file: m.rel,
      lines: m.lines,
      bytes: m.bytes,
      exports: m.exports.length,
      localImports: m.imports.filter(i => i.resolved).length,
      importers: map.reverseImports.get(m.rel)?.length ?? 0,
    }))
    .sort((a, b) => b.lines - a.lines || a.file.localeCompare(b.file));
  const totalLines = rows.reduce((s, r) => s + r.lines, 0);
  const totalExports = rows.reduce((s, r) => s + r.exports, 0);
  return { mode: 'summary', dirs: map.dirs, fileCount: rows.length, totalLines, totalExports, files: rows.slice(0, limit), omittedFiles: Math.max(0, rows.length - limit) };
}

export function inspectFile(map, targetPath) {
  const norm = path.posix.normalize(toPosix(targetPath)).replace(/^\.\//, '');
  const mod = map.modules.get(norm);
  if (!mod) return { mode: 'file', file: norm, found: false, exports: [], imports: [], importers: [] };
  return {
    mode: 'file',
    file: mod.rel,
    found: true,
    lines: mod.lines,
    bytes: mod.bytes,
    exports: mod.exports.map(e => ({ name: e.name, kind: e.kind, line: e.line, endLine: e.endLine, signature: e.signature })),
    imports: mod.imports.map(i => ({ specifier: i.specifier, resolved: i.resolved, line: i.line, names: i.names.map(n => n.imported) })),
    importers: (map.reverseImports.get(mod.rel) ?? []).map(r => ({ from: r.from, line: r.line, names: r.names.map(n => n.imported) })),
  };
}

function findIdentifierLines(sourceFile, targetName, skipLines = new Set()) {
  const hits = [];
  const seenLines = new Set();
  function visit(node) {
    if (ts.isIdentifier(node) && node.text === targetName) {
      const line = lineOf(sourceFile, node);
      if (!skipLines.has(line) && !seenLines.has(line)) {
        seenLines.add(line);
        hits.push(line);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return hits;
}

export function findSymbol(map, symbolName) {
  const definitions = [];
  const references = [];
  for (const mod of map.modules.values()) {
    const defLines = new Set();
    for (const decl of mod.declarations) {
      if (decl.name === symbolName) {
        defLines.add(decl.line);
        definitions.push({ file: mod.rel, line: decl.line, endLine: decl.endLine, kind: decl.kind, exported: decl.exported, signature: decl.signature });
      }
    }
    for (const imp of mod.imports) {
      for (const binding of imp.names) {
        if (binding.imported === symbolName || binding.local === symbolName) {
          const skip = new Set([imp.line, ...defLines]);
          const callLines = findIdentifierLines(mod.sourceFile, binding.local, skip);
          references.push({ file: mod.rel, importLine: imp.line, from: imp.resolved ?? imp.specifier, localName: binding.local, callLines: callLines.slice(0, 12), callLineCount: callLines.length });
        }
      }
    }
  }
  definitions.sort((a, b) => Number(b.exported) - Number(a.exported) || a.file.localeCompare(b.file) || a.line - b.line);
  references.sort((a, b) => a.file.localeCompare(b.file) || a.importLine - b.importLine);
  return { mode: 'symbol', symbol: symbolName, definitionCount: definitions.length, referenceCount: references.length, definitions, references };
}

export function sliceSymbol(map, targetPath, symbolName, { maxLines = 180 } = {}) {
  const norm = path.posix.normalize(toPosix(targetPath)).replace(/^\.\//, '');
  const mod = map.modules.get(norm);
  if (!mod) return { mode: 'slice', file: norm, symbol: symbolName, found: false, code: '' };
  const decl = mod.declarations.find(d => d.name === symbolName);
  if (!decl) {
    return {
      mode: 'slice',
      file: mod.rel,
      symbol: symbolName,
      found: false,
      availableSymbols: mod.declarations.map(d => `${d.name}:${d.line}`).slice(0, 40),
      code: '',
    };
  }
  const allLines = mod.source.split(/\r?\n/);
  const start = decl.line;
  const rawEnd = decl.endLine;
  const cappedEnd = Math.min(rawEnd, start + maxLines - 1);
  const numbered = allLines.slice(start - 1, cappedEnd).map((text, idx) => `${start + idx}: ${text}`).join('\n');
  return {
    mode: 'slice',
    file: mod.rel,
    symbol: symbolName,
    found: true,
    kind: decl.kind,
    exported: decl.exported,
    startLine: start,
    endLine: rawEnd,
    shownEndLine: cappedEnd,
    truncatedLines: cappedEnd < rawEnd,
    code: numbered,
  };
}

function formatText(result) {
  if (result.mode === 'summary') {
    const lines = [
      `Code map summary (${result.fileCount} files, ${result.totalLines} lines, ${result.totalExports} exports; dirs: ${result.dirs.join(', ')})`,
      '',
      'lines | exports | importers | file',
      '----- | ------- | --------- | ----',
      ...result.files.map(f => `${String(f.lines).padStart(5)} | ${String(f.exports).padStart(7)} | ${String(f.importers).padStart(9)} | ${f.file}`),
    ];
    if (result.omittedFiles > 0) lines.push('', `(+${result.omittedFiles} smaller files omitted; pass --file or --dirs to inspect.)`);
    return lines.join('\n');
  }
  if (result.mode === 'file') {
    if (!result.found) return `File not found in indexed dirs: ${result.file}`;
    const lines = [`${result.file} (${result.lines} lines, ${result.bytes} B)`, ''];
    lines.push(`Exports (${result.exports.length}):`);
    for (const e of result.exports) lines.push(`  L${e.line}-${e.endLine} [${e.kind}] ${e.name}${e.signature ? ` — ${e.signature}` : ''}`);
    lines.push('', `Imports (${result.imports.length}):`);
    for (const i of result.imports) lines.push(`  L${i.line} ${i.resolved ?? i.specifier}${i.names.length ? ` { ${i.names.join(', ')} }` : ''}`);
    lines.push('', `Imported by (${result.importers.length}):`);
    for (const r of result.importers) lines.push(`  ${r.from}:L${r.line}${r.names.length ? ` { ${r.names.join(', ')} }` : ''}`);
    return lines.join('\n');
  }
  if (result.mode === 'symbol') {
    const lines = [`Symbol: ${result.symbol} (${result.definitionCount} defs, ${result.referenceCount} importing files)`, ''];
    lines.push('Definitions:');
    for (const d of result.definitions) lines.push(`  ${d.file}:L${d.line}-${d.endLine} [${d.exported ? 'export ' : ''}${d.kind}] ${d.signature}`);
    lines.push('', 'Importers / references:');
    for (const r of result.references) {
      const calls = r.callLines.length ? ` (uses: L${r.callLines.join(', L')}${r.callLineCount > r.callLines.length ? ', ...' : ''})` : '';
      lines.push(`  ${r.file}:L${r.importLine} from ${r.from}${calls}`);
    }
    return lines.join('\n');
  }
  if (result.mode === 'slice') {
    if (!result.found) {
      const avail = result.availableSymbols?.length ? `\nAvailable: ${result.availableSymbols.join(', ')}` : '';
      return `Symbol '${result.symbol}' not found in ${result.file}.${avail}`;
    }
    const header = `${result.file}:L${result.startLine}-${result.shownEndLine}${result.truncatedLines ? ` (truncated from L${result.endLine})` : ''} [${result.exported ? 'export ' : ''}${result.kind}]`;
    return `${header}\n${result.code}`;
  }
  return '';
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const usage = [
    'Usage: npm run code:map -- [--root <dir>] [--dirs <d1,d2>] [--json]',
    '  (default) | --summary [dir...]  Compact file table sorted by line count',
    '  --file <path>                   Exports, imports and reverse importers for one file',
    '  --symbol <name>                 Definitions and importing/calling files for a symbol',
    '  --slice <path> <symbol>         Line-numbered source slice for one declaration',
    `All text and JSON outputs are hard-capped at ${MAX_OUTPUT_CHARS} chars (~4k tok).`,
  ].join('\n');

  try {
    let root = process.cwd(), json = false, dirs = DEFAULT_DIRS, mode = 'summary', fileArg = null, symbolArg = null;
    const summaryDirs = [];
    const args = process.argv.slice(2);
    for (let i = 0; i < args.length; i++) {
      const flag = args[i];
      if (flag === '--help' || flag === '-h') { console.log(usage); process.exit(0); }
      else if (flag === '--json') json = true;
      else if (flag === '--root') { root = args[++i]; assert(root && !root.startsWith('--'), 'Missing value for --root'); }
      else if (flag === '--dirs') { const raw = args[++i]; assert(raw && !raw.startsWith('--'), 'Missing value for --dirs'); dirs = raw.split(',').map(s => s.trim()).filter(Boolean); }
      else if (flag === '--summary') {
        mode = 'summary';
        while (i + 1 < args.length && !args[i + 1].startsWith('-')) {
          summaryDirs.push(args[++i]);
        }
      }
      else if (flag === '--file') { mode = 'file'; fileArg = args[++i]; assert(fileArg && !fileArg.startsWith('--'), 'Missing path for --file'); }
      else if (flag === '--symbol') { mode = 'symbol'; symbolArg = args[++i]; assert(symbolArg && !symbolArg.startsWith('--'), 'Missing name for --symbol'); }
      else if (flag === '--slice') {
        mode = 'slice';
        fileArg = args[++i];
        symbolArg = args[++i];
        assert(fileArg && symbolArg && !fileArg.startsWith('--') && !symbolArg.startsWith('--'), 'Usage: --slice <path> <symbol>');
      } else {
        throw Error(`Unknown argument: ${flag}`);
      }
    }

    if (mode === 'summary' && summaryDirs.length > 0) {
      dirs = summaryDirs;
    }

    if ((mode === 'file' || mode === 'slice') && fileArg) {
      const normalized = path.posix.normalize(toPosix(fileArg)).replace(/^\.\//, '');
      const topDir = normalized.split('/')[0];
      if (topDir && !dirs.includes(topDir)) dirs = [...dirs, topDir];
    }

    const map = buildCodeMap(root, { dirs });
    let result;
    if (mode === 'summary') result = summarizeCodeMap(map);
    else if (mode === 'file') result = inspectFile(map, fileArg);
    else if (mode === 'symbol') result = findSymbol(map, symbolArg);
    else result = sliceSymbol(map, fileArg, symbolArg);

    if (json) {
      console.log(capJson(result));
    } else {
      console.log(capText(formatText(result)).text);
    }
    if ((mode === 'file' || mode === 'slice') && !result.found) process.exitCode = 1;
  } catch (error) {
    console.error(`code:map failed: ${error.message}\n${usage}`);
    process.exitCode = 1;
  }
}
