import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REQUIRED_SECTIONS = ['Scope', 'Agreement', 'Proof', 'Rollout & Rollback', 'Revision History'];
const VALID_CONTRACT_STATUSES = new Set(['Draft', 'Agreed', 'Verified']);
const VALID_PROOF_STATUSES = new Set(['Pass', 'Fail', 'Blocked', 'Unrun']);

function extractSections(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const sections = new Map();
  let current = null;
  for (const line of lines) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) {
      current = heading[1];
      sections.set(current, []);
    } else if (current) {
      sections.get(current).push(line);
    }
  }
  return sections;
}

function parseTableRows(lines) {
  const tableLines = lines.filter(line => /^\s*\|/.test(line));
  if (tableLines.length < 3) return [];
  const splitRow = row => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());
  const headers = splitRow(tableLines[0]);
  const rows = [];
  for (let i = 2; i < tableLines.length; i++) {
    const cells = splitRow(tableLines[i]);
    if (cells.every(cell => !cell)) continue;
    const entry = {};
    headers.forEach((header, idx) => {
      entry[header] = cells[idx] ?? '';
    });
    rows.push(entry);
  }
  return rows;
}

export function validateChangeContract(markdown, fileName = 'contract.md') {
  const errors = [];
  const text = markdown.replace(/\r\n/g, '\n');

  const statusMatch = /^Status:\s*(.+?)\s*$/m.exec(text);
  const contractStatus = statusMatch ? statusMatch[1].trim() : null;
  if (!contractStatus || !VALID_CONTRACT_STATUSES.has(contractStatus)) {
    errors.push(`${fileName}: missing or invalid "Status:" (expected Draft, Agreed or Verified)`);
  }

  const anchorMatch = /^Rollback anchor:\s*(.+?)\s*$/m.exec(text);
  if (!anchorMatch || !anchorMatch[1].trim()) {
    errors.push(`${fileName}: missing "Rollback anchor:" line`);
  }

  const sections = extractSections(text);
  for (const section of REQUIRED_SECTIONS) {
    if (!sections.has(section)) {
      errors.push(`${fileName}: missing required section "## ${section}"`);
    }
  }

  const agreementRows = sections.has('Agreement') ? parseTableRows(sections.get('Agreement')) : [];
  const agreementIds = new Set();
  for (const row of agreementRows) {
    const id = row.ID || row.Id || row.id || '';
    if (!/^A\d+$/.test(id)) {
      errors.push(`${fileName}: Agreement row has invalid ID "${id}" (expected A1, A2, ...)`);
    } else if (agreementIds.has(id)) {
      errors.push(`${fileName}: duplicate Agreement ID "${id}"`);
    } else {
      agreementIds.add(id);
    }
  }
  if (sections.has('Agreement') && agreementIds.size === 0) {
    errors.push(`${fileName}: Agreement table must contain at least one A<n> requirement`);
  }

  const proofRows = sections.has('Proof') ? parseTableRows(sections.get('Proof')) : [];
  const proofIds = new Set();
  const coveredAgreements = new Set();
  for (const row of proofRows) {
    const id = row.ID || row.Id || row.id || '';
    const provesRaw = row.Proves || '';
    const status = (row.Status || '').trim();
    if (!/^P\d+$/.test(id)) {
      errors.push(`${fileName}: Proof row has invalid ID "${id}" (expected P1, P2, ...)`);
    } else if (proofIds.has(id)) {
      errors.push(`${fileName}: duplicate Proof ID "${id}"`);
    } else {
      proofIds.add(id);
    }

    const targets = provesRaw.split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
    if (targets.length === 0) {
      errors.push(`${fileName}: Proof row "${id || '?'}" must name at least one A<n> in Proves`);
    }
    for (const target of targets) {
      if (!agreementIds.has(target)) {
        errors.push(`${fileName}: Proof row "${id || '?'}" references unknown Agreement ID "${target}"`);
      } else {
        coveredAgreements.add(target);
      }
    }

    if (!VALID_PROOF_STATUSES.has(status)) {
      errors.push(`${fileName}: Proof row "${id || '?'}" has invalid Status "${status}" (expected Pass, Fail, Blocked or Unrun)`);
    } else if (contractStatus === 'Verified' && status !== 'Pass') {
      errors.push(`${fileName}: contract Status is Verified while Proof row "${id}" is "${status}"`);
    }
  }

  for (const id of agreementIds) {
    if (!coveredAgreements.has(id)) {
      errors.push(`${fileName}: Agreement "${id}" has no matching Proof row`);
    }
  }

  return {
    file: fileName,
    valid: errors.length === 0,
    contractStatus,
    agreementCount: agreementIds.size,
    proofCount: proofRows.length,
    errors,
  };
}

export function checkContractsDirectory(dirPath = path.join(process.cwd(), 'audit', 'contracts')) {
  if (!existsSync(dirPath)) {
    return { status: 'Pass', checked: 0, results: [], errors: [] };
  }
  const files = readdirSync(dirPath)
    .filter(name => name.endsWith('.md'))
    .sort();
  if (files.length === 0) {
    return { status: 'Pass', checked: 0, results: [], errors: [] };
  }
  const results = files.map(file => {
    const fullPath = path.join(dirPath, file);
    const content = readFileSync(fullPath, 'utf8');
    return validateChangeContract(content, file);
  });
  const errors = results.flatMap(r => r.errors);
  return {
    status: errors.length === 0 ? 'Pass' : 'Fail',
    checked: results.length,
    results,
    errors,
  };
}

function parseArgs(argv) {
  const options = { dir: path.join(process.cwd(), 'audit', 'contracts'), json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') options.json = true;
    else if (arg === '--dir' || arg.startsWith('--dir=')) {
      const value = arg.includes('=') ? arg.slice('--dir='.length) : argv[++i];
      if (!value || value.startsWith('--')) throw new Error('Missing value for --dir');
      options.dir = path.resolve(value);
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
      console.log('Usage: node scripts/check-change-contract.mjs [--dir <path>] [--json]');
      process.exit(0);
    }
    const report = checkContractsDirectory(options.dir);
    if (options.json) {
      console.log(JSON.stringify(report, null, 2));
    } else if (report.checked === 0) {
      console.log('No change contracts found.');
    } else if (report.status === 'Pass') {
      console.log(`Checked ${report.checked} change contract(s): Pass.`);
    } else {
      for (const error of report.errors) console.error(error);
    }
    if (report.status === 'Fail') process.exitCode = 1;
  } catch (error) {
    console.error(`Change-contract check failed: ${error.message}`);
    process.exitCode = 1;
  }
}
