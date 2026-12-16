import fs from 'node:fs';
import path from 'node:path';

const TEXT_FILE = /\.(?:html?|css|m?[jt]sx?|cjs|json|xml|txt|md|ya?ml|svg|webmanifest)$/i;
const MAX_BYTES = 4 * 1024 * 1024;
const SKIP_DIRS = new Set(['node_modules', '.git', '.astro', '.emdash', '.baseline']);

const SECRET_PATTERNS = [
  { rule: 'secret-leak', label: 'private key', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/ },
  { rule: 'secret-leak', label: 'GitHub token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/ },
  { rule: 'secret-leak', label: 'npm token', re: /\bnpm_[A-Za-z0-9]{30,}\b/ },
  { rule: 'secret-leak', label: 'AWS access key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { rule: 'secret-leak', label: 'Stripe live key', re: /\bsk_live_[A-Za-z0-9]{20,}\b/ },
  { rule: 'secret-leak', label: 'Stripe test key', re: /\bsk_test_[A-Za-z0-9]{20,}\b/ },
  { rule: 'secret-leak', label: 'Slack token', re: /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/ },
  { rule: 'secret-leak', label: 'JWT token', re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{10,}\b/ },
];

const PRIVATE_HOST_PATTERN = /\b[\w-]+\.ts\.net\b/i;
const LOCAL_USER_PATH_PATTERN = /(?:^|[\s"'=(`>])(?:\/Users\/[A-Za-z0-9._-]+\/|\/home\/[A-Za-z0-9._-]+\/|[A-Za-z]:\\\\Users\\\\[A-Za-z0-9._-]+\\\\|[A-Za-z]:\/Users\/[A-Za-z0-9._-]+\/|[A-Za-z]:\\Users\\[A-Za-z0-9._-]+\\)/;
const LOOPBACK_ORIGIN_PATTERN = /https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?=[/"'\s<>`]|$)/i;

/**
 * Scan emitted text files for accidentally baked secrets, private hosts, developer home paths,
 * and (when auditing static output rather than a loopback SSR capture) leftover local origins.
 */
export function scanDirectoryForLeaks(rootDir, {
  checkLoopbackOrigin = true,
  checkLocalPaths = true,
  skipPath = null,
} = {}) {
  const findings = [];
  const root = path.resolve(rootDir);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) return findings;

  const visit = (dir, prefix = '') => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        visit(path.join(dir, entry.name), relative);
        continue;
      }
      if (!entry.isFile() || !TEXT_FILE.test(entry.name)) continue;
      if (skipPath?.(relative)) continue;
      const full = path.join(dir, entry.name);
      const stat = fs.statSync(full);
      if (stat.size > MAX_BYTES) continue;
      const text = fs.readFileSync(full, 'utf8');
      for (const { rule, label, re } of SECRET_PATTERNS) {
        if (re.test(text)) findings.push({ file: relative, rule, message: `Possible ${label} leaked in ${relative}` });
      }
      if (PRIVATE_HOST_PATTERN.test(text)) {
        findings.push({ file: relative, rule: 'secret-leak', message: `Private tailnet hostname leaked in ${relative}` });
      }
      if (checkLocalPaths && LOCAL_USER_PATH_PATTERN.test(text)) {
        findings.push({ file: relative, rule: 'secret-leak', message: `Developer home directory path leaked in ${relative}` });
      }
      if (checkLoopbackOrigin && LOOPBACK_ORIGIN_PATTERN.test(text)) {
        findings.push({ file: relative, rule: 'origin-leak', message: `Local loopback origin leaked in ${relative}` });
      }
    }
  };

  visit(root);
  return findings;
}
