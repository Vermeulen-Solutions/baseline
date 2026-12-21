import fs from 'node:fs';
import path from 'node:path';

const TEXT_FILE = /\.(?:html?|css|m?[jt]sx?|cjs|json|xml|txt|md|ya?ml|svg|webmanifest)$/i;
const MAX_BYTES = 4 * 1024 * 1024;
const SKIP_DIRS = new Set(['node_modules', '.git', '.astro', '.emdash', '.baseline']);

const SECRET_PATTERNS = [
  { rule: 'secret-leak', label: 'private key', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/ },
  { rule: 'secret-leak', label: 'GitHub token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/ },
  { rule: 'secret-leak', label: 'GitLab token', re: /\b(?:glpat|glrt)-[A-Za-z0-9_-]{20,}\b/ },
  { rule: 'secret-leak', label: 'npm token', re: /\bnpm_[A-Za-z0-9]{30,}\b/ },
  { rule: 'secret-leak', label: 'Hugging Face token', re: /\bhf_[A-Za-z0-9]{20,}\b/ },
  { rule: 'secret-leak', label: 'AWS access key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { rule: 'secret-leak', label: 'AWS key ID', re: /\b(?:ASIA|AIDA|AROA)[0-9A-Z]{16}\b/ },
  { rule: 'secret-leak', label: 'Stripe live key', re: /\bsk_live_[A-Za-z0-9]{20,}\b/ },
  { rule: 'secret-leak', label: 'Stripe test key', re: /\bsk_test_[A-Za-z0-9]{20,}\b/ },
  { rule: 'secret-leak', label: 'Stripe restricted key', re: /\brk_(?:live|test)_[A-Za-z0-9]{20,}\b/ },
  { rule: 'secret-leak', label: 'webhook signing secret', re: /\bwhsec_[A-Za-z0-9]{20,}\b/ },
  { rule: 'secret-leak', label: 'Anthropic API key', re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
  { rule: 'secret-leak', label: 'OpenAI project API key', re: /\bsk-proj-[A-Za-z0-9_-]{20,}\b/ },
  { rule: 'secret-leak', label: 'SendGrid API key', re: /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{20,}\b/ },
  { rule: 'secret-leak', label: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { rule: 'secret-leak', label: 'Google OAuth token', re: /\bya29\.[0-9A-Za-z_-]{20,}\b/ },
  { rule: 'secret-leak', label: 'age secret key', re: /\bAGE-SECRET-KEY-1?[A-Z0-9]{20,}\b/ },
  { rule: 'secret-leak', label: 'Slack token', re: /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/ },
  { rule: 'secret-leak', label: 'JWT token', re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{10,}\b/ },
  { rule: 'secret-leak', label: 'webhook URL', re: /https:\/\/(?:hooks\.slack\.com\/(?:services|workflows|triggers)\/[A-Za-z0-9/_-]{10,}|(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]{10,}|[A-Za-z0-9.-]{1,120}\.(?:webhook\.office\.com|logic\.azure\.com)\/[^\s"'`<>]{10,})/i },
];

const DB_SCHEME_RE = /^(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?)$/i;
const URL_CREDENTIALS_RE = /\b([a-z][a-z0-9+.-]{0,15}):\/\/([^:\s/@"'`<>]{1,64}):([^@\s/"'`<>]{1,128})@[A-Za-z0-9.-]{1,120}/gi;
const PLACEHOLDER_USER_RE = /^(?:user(?:name)?|example|your[-_]?user|<[^>]*>|\$\{?[^}]*\}?)$/i;
const PLACEHOLDER_PASS_RE = /^(?:pass(?:word|wd)?|secret|token|example|xxx+|\*+|<[^>]*>|\$\{?[^}]*\}?|your[-_]?pass(?:word)?)$/i;

const PRIVATE_HOST_PATTERN = /\b[\w-]+\.ts\.net\b/i;
// Match URL-scoped *.internal, multi-label *.internal (e.g. api.prod.internal, host.docker.internal),
// and *.corp / *.intranet / *.home.arpa without flagging JS property reads like `obj.internal`
// or dot-joined keyword/identifier chains like `...interface.internal.is.lock...`.
const INTERNAL_HOST_PATTERN = /(?:https?:\/\/[A-Za-z0-9-]{1,63}\.internal\b|\b[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){1,6}\.internal(?![A-Za-z0-9_-]|\.[A-Za-z0-9-])|\b[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,6}\.(?:corp|intranet|home\.arpa)(?![A-Za-z0-9_-]|\.[A-Za-z0-9-]))/i;
const LOCAL_USER_PATH_PATTERN = /(?:^|[\s"'=(`>])(?:\/Users\/[A-Za-z0-9._-]+\/|\/home\/[A-Za-z0-9._-]+\/|[A-Za-z]:\\\\Users\\\\[A-Za-z0-9._-]+\\\\|[A-Za-z]:\/Users\/[A-Za-z0-9._-]+\/|[A-Za-z]:\\Users\\[A-Za-z0-9._-]+\\)/;
const LOOPBACK_ORIGIN_PATTERN = /https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?=[/"'\s<>`]|$)/i;

const SENSITIVE_DIR_SEGMENTS = new Set(['.ssh', '.aws', '.gnupg', '.kube', '.docker']);
const SENSITIVE_BASENAMES = new Set([
  '.npmrc',
  '.netrc',
  '.pgpass',
  '.pypirc',
  '.htpasswd',
  'id_rsa',
  'id_dsa',
  'id_ecdsa',
  'id_ed25519',
  'credentials.json',
  'secrets.json',
  'secrets.yaml',
  'secrets.yml',
  'service-account.json',
]);
const SAFE_ENV_BASENAMES = new Set(['.env.example', '.env.sample', '.env.template']);
const SENSITIVE_EXT_RE = /\.(?:pem|key|p12|pfx|jks|keystore|tfvars|tfstate|tfstate\.backup)$/i;

/** Return true when a file path names a credential, key, or environment file that should not ship. */
export function hasSensitiveFilename(filePath) {
  const normalized = String(filePath ?? '').replace(/\\/g, '/').trim();
  if (!normalized) return false;
  const parts = normalized.split('/').filter(Boolean);
  if (!parts.length) return false;
  const base = parts[parts.length - 1].toLowerCase();
  const dirs = parts.slice(0, -1).map((p) => p.toLowerCase());
  if (dirs.some((d) => SENSITIVE_DIR_SEGMENTS.has(d))) return true;
  if (SAFE_ENV_BASENAMES.has(base)) return false;
  if (base === '.env' || base.startsWith('.env.')) return true;
  if (SENSITIVE_BASENAMES.has(base)) return true;
  return SENSITIVE_EXT_RE.test(base);
}

function findCredentialUrlKinds(text) {
  let hasDbUri = false;
  let hasGenericUrlCreds = false;
  URL_CREDENTIALS_RE.lastIndex = 0;
  let match;
  while ((match = URL_CREDENTIALS_RE.exec(text)) !== null) {
    const [, scheme, user, pass] = match;
    if (PLACEHOLDER_USER_RE.test(user) && PLACEHOLDER_PASS_RE.test(pass)) continue;
    if (DB_SCHEME_RE.test(scheme)) hasDbUri = true;
    else hasGenericUrlCreds = true;
    if (hasDbUri && hasGenericUrlCreds) break;
  }
  return { hasDbUri, hasGenericUrlCreds };
}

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
      if (!entry.isFile()) continue;
      if (skipPath?.(relative)) continue;
      if (hasSensitiveFilename(relative)) {
        findings.push({ file: relative, rule: 'secret-leak', message: `Sensitive credential or environment file emitted in ${relative}` });
      }
      if (!TEXT_FILE.test(entry.name)) continue;
      const full = path.join(dir, entry.name);
      const stat = fs.statSync(full);
      if (stat.size > MAX_BYTES) continue;
      const text = fs.readFileSync(full, 'utf8');
      for (const { rule, label, re } of SECRET_PATTERNS) {
        if (re.test(text)) findings.push({ file: relative, rule, message: `Possible ${label} leaked in ${relative}` });
      }
      const { hasDbUri, hasGenericUrlCreds } = findCredentialUrlKinds(text);
      if (hasDbUri) {
        findings.push({ file: relative, rule: 'secret-leak', message: `Possible database connection URI leaked in ${relative}` });
      }
      if (hasGenericUrlCreds) {
        findings.push({ file: relative, rule: 'secret-leak', message: `Possible URL with embedded credentials leaked in ${relative}` });
      }
      if (PRIVATE_HOST_PATTERN.test(text)) {
        findings.push({ file: relative, rule: 'secret-leak', message: `Private tailnet hostname leaked in ${relative}` });
      }
      if (INTERNAL_HOST_PATTERN.test(text)) {
        findings.push({ file: relative, rule: 'secret-leak', message: `Internal hostname leaked in ${relative}` });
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
