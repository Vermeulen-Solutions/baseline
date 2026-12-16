import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function globToRegExp(glob) {
  const normalized = glob.replace(/\\/g, '/').replace(/^\.\//, '');
  let regex = '^';
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];
    if (char === '*') {
      if (normalized[i + 1] === '*') {
        if (normalized[i + 2] === '/') {
          regex += '(?:.*/)?';
          i += 2;
        } else {
          regex += '.*';
          i += 1;
        }
      } else {
        regex += '[^/]*';
      }
    } else if (char === '?') {
      regex += '[^/]';
    } else if (/[\\^$.|+()[\]{}]/.test(char)) {
      regex += `\\${char}`;
    } else {
      regex += char;
    }
  }
  regex += '$';
  return new RegExp(regex);
}

export function checkBranchScope({ cwd = process.cwd(), base, head = 'HEAD', allow = [] } = {}) {
  if (!base) throw new Error('Missing required --base <ref>');
  if (!Array.isArray(allow) || allow.length === 0) {
    throw new Error('At least one --allow <glob> pattern is required');
  }
  const matchers = allow.map(globToRegExp);
  const diffOutput = execFileSync('git', ['diff', '--name-only', `${base}..${head}`], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

  const changedFiles = diffOutput
    ? diffOutput.split(/\r?\n/).filter(Boolean).map(file => file.replace(/\\/g, '/'))
    : [];
  const allowed = [];
  const violations = [];
  for (const file of changedFiles) {
    if (matchers.some(re => re.test(file))) allowed.push(file);
    else violations.push(file);
  }
  return {
    status: violations.length === 0 ? 'Pass' : 'Fail',
    base,
    head,
    allow,
    changedFiles,
    allowed,
    violations,
  };
}

function parseArgs(argv) {
  const options = { base: null, head: 'HEAD', allow: [], json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') options.json = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--base' || arg.startsWith('--base=')) {
      const value = arg.includes('=') ? arg.slice('--base='.length) : argv[++i];
      if (!value || value.startsWith('--')) throw new Error('Missing value for --base');
      options.base = value;
    } else if (arg === '--head' || arg.startsWith('--head=')) {
      const value = arg.includes('=') ? arg.slice('--head='.length) : argv[++i];
      if (!value || value.startsWith('--')) throw new Error('Missing value for --head');
      options.head = value;
    } else if (arg === '--allow' || arg.startsWith('--allow=')) {
      const value = arg.includes('=') ? arg.slice('--allow='.length) : argv[++i];
      if (!value || value.startsWith('--')) throw new Error('Missing value for --allow');
      options.allow.push(...value.split(',').map(item => item.trim()).filter(Boolean));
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
      console.log('Usage: node scripts/check-branch-scope.mjs --base <ref> [--head <ref>] --allow <glob> [--allow <glob> ...] [--json]');
      process.exit(0);
    }
    const result = checkBranchScope(options);
    if (options.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.status === 'Pass') {
      console.log(`Branch scope Pass: ${result.changedFiles.length} changed file(s) within allowed globs.`);
    } else {
      console.error(`Branch scope Fail: ${result.violations.length} file(s) outside allowed globs:`);
      for (const file of result.violations) console.error(`  - ${file}`);
    }
    if (result.status === 'Fail') process.exitCode = 1;
  } catch (error) {
    console.error(`Branch scope check failed: ${error.message}`);
    process.exitCode = 1;
  }
}
