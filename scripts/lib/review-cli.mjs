import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, watch } from 'node:fs';
import path from 'node:path';
import { captureCommentCrop, captureMotionFilmstrip } from './review-capture.mjs';
import { record } from '../record-motion.mjs';
import {
  cleanVariants,
  isValidRemixId,
  isValidVariantKey,
  listVariantManifests,
  publishVariant,
  verifyVariantRendered,
} from './review-variants.mjs';
import {
  LEARNING_SCOPES,
  applyApprovedLearning,
  applyAssumptionDecision,
  applyRuleRetirement,
  sanitizeLearningInput,
  sanitizeRetirementInput,
  suggestLearnings,
} from './review-learnings.mjs';
import { normalizeRoutesList } from './review-overview.mjs';
import { TOKEN_SCOPES, isActiveStatus, nextStoreTimestamp, readStore, formatText, sanitizeCommentInput, sanitizeAgentActivity, writeWaitHeartbeat, clearWaitHeartbeat, updateComments, applyCommentStatusTransition, applyTokenToCssFile, applyCopyFromComment, applyFocalFromComment, normalizeImportedFindings, writeDiagnostics } from './review-store.mjs';
import { createReviewServer, isLoopbackProxyUrl, normalizeClientHost, probeLoopbackProxy } from './review-http.mjs';

export function formatUpstreamProbeMessage(proxyUrl, probe) {
  const configured = probe?.configuredOrigin || proxyUrl;
  if (probe?.reachable && probe.failedOver && probe.resolvedOrigin) {
    return `Upstream loopback failover: ${configured} refused connection; forwarding to ${probe.resolvedOrigin}`;
  }
  if (probe?.reachable && probe.resolvedOrigin) {
    return `Upstream reachable at ${probe.resolvedOrigin}`;
  }
  let portHint = '';
  try {
    const p = new URL(String(configured)).port;
    if (p) portHint = ` on port ${p}`;
  } catch {}
  const triedList = Array.isArray(probe?.tried) && probe.tried.length ? ` (probed ${probe.tried.join(', ')})` : '';
  return `Upstream not reachable at ${configured}${triedList}. Start your dev server${portHint} (for example "npm run dev") and Studio will connect automatically across IPv4 and IPv6 loopback.`;
}

export function parseArgs(argv) {
  if (!argv.length || argv.includes('--help') || argv.includes('-h')) return { help: true };
  const [command, ...rest] = argv;
  if (!['serve', 'list', 'ack', 'resolve', 'dismiss', 'reopen', 'reply', 'progress', 'snapshot', 'variants', 'variant-publish', 'variant-clean', 'apply-token', 'apply-copy', 'apply-focal', 'learnings', 'propose-learning', 'suggest-learnings', 'apply-learning', 'apply-assumption', 'retire-rule', 'raise-doubt', 'import-findings', 'wait'].includes(command)) {
    throw Error(`Unknown subcommand "${command}". Use serve, list, ack, resolve, dismiss, reopen, reply, progress, snapshot, variants, variant-publish, variant-clean, apply-token, apply-copy, apply-focal, learnings, propose-learning, suggest-learnings, apply-learning, apply-assumption, retire-rule, raise-doubt, import-findings or wait.`);
  }
  const KNOWN_VALUE_FLAGS = new Set(['--dir', '--proxy', '--routes', '--compare-url', '--port', '--client-token', '--client-host', '--id', '--key', '--label', '--summary', '--grammar', '--route', '--section', '--section-label', '--mode', '--position', '--html', '--css', '--url', '--store', '--var', '--value', '--file', '--line', '--rule', '--why', '--scope', '--slug', '--source', '--evidence', '--target', '--match', '--reason', '--craft-instincts', '--selector', '--question', '--options', '--rule-ref', '--note', '--timeout', '--clip']);
  const KNOWN_BOOL_FLAGS = new Set(['--strict-port', '--no-capture', '--client-share', '--blind', '--write', '--resolve', '--open', '--all', '--json', '--verify', '--strict', '--clear']);
  const out = { command, port: 4410, strictPort: false, noCapture: false, clientShare: false, all: false, json: false, open: false, positional: [] };
  for (let i = 0; i < rest.length; i++) {
    const rawToken = rest[i];
    let flag = rawToken;
    let inlineVal;
    if (rawToken.startsWith('--')) {
      const eqIdx = rawToken.indexOf('=');
      if (eqIdx > 2) {
        flag = rawToken.slice(0, eqIdx);
        inlineVal = rawToken.slice(eqIdx + 1);
      }
    }
    const value = ({ allowCssCustomProp = false } = {}) => {
      if (inlineVal !== undefined) {
        if (inlineVal === '') throw Error(`Missing value for ${flag}`);
        return inlineVal;
      }
      const next = rest[++i];
      if (next === undefined) throw Error(`Missing value for ${flag}`);
      if (allowCssCustomProp) {
        const nextFlag = next.includes('=') ? next.slice(0, next.indexOf('=')) : next;
        if (KNOWN_VALUE_FLAGS.has(nextFlag) || KNOWN_BOOL_FLAGS.has(nextFlag)) throw Error(`Missing value for ${flag}`);
        return next;
      }
      if (next.startsWith('--')) throw Error(`Missing value for ${flag}`);
      return next;
    };
    if (flag === '--dir') out.dir = value();
    else if (flag === '--proxy') out.proxy = value();
    else if (flag === '--routes') out.routes = normalizeRoutesList(value());
    else if (flag === '--compare-url') out.compareUrl = value();
    else if (flag === '--port') out.port = Number(value());
    else if (flag === '--strict-port') out.strictPort = true;
    else if (flag === '--no-capture') out.noCapture = true;
    else if (flag === '--client-share') out.clientShare = true;
    else if (flag === '--client-token') out.clientToken = value();
    else if (flag === '--client-host') out.clientHost = value();
    else if (flag === '--id') out.id = value();
    else if (flag === '--key') out.key = value();
    else if (flag === '--label') out.label = value();
    else if (flag === '--summary') out.summary = value();
    else if (flag === '--grammar') out.grammar = value();
    else if (flag === '--blind') out.blind = true;
    else if (flag === '--route') out.route = value();
    else if (flag === '--section') out.section = value();
    else if (flag === '--section-label') out.sectionLabel = value();
    else if (flag === '--mode') out.mode = value();
    else if (flag === '--position') out.position = value();
    else if (flag === '--html') out.html = value();
    else if (flag === '--css') out.css = value();
    else if (flag === '--url') out.url = value();
    else if (flag === '--store') out.store = value();
    else if (flag === '--var') out.varName = value({ allowCssCustomProp: true });
    else if (flag === '--value') out.value = value({ allowCssCustomProp: true });
    else if (flag === '--file') out.file = value();
    else if (flag === '--line') out.line = Number(value());
    else if (flag === '--rule') out.rule = value();
    else if (flag === '--why') out.why = value();
    else if (flag === '--scope') out.scope = value();
    else if (flag === '--slug') out.slug = value();
    else if (flag === '--source') out.source = value();
    else if (flag === '--evidence') out.evidence = value().split(',').map((s) => s.trim()).filter(Boolean);
    else if (flag === '--target') out.target = value();
    else if (flag === '--match') out.match = value();
    else if (flag === '--reason') out.reason = value();
    else if (flag === '--craft-instincts') out.craftInstincts = value();
    else if (flag === '--selector') out.selector = value();
    else if (flag === '--question') out.question = value();
    else if (flag === '--options') out.options = value().split('|').map((s) => s.trim()).filter(Boolean);
    else if (flag === '--rule-ref') out.ruleRef = value();
    else if (flag === '--write') out.write = true;
    else if (flag === '--resolve') out.resolve = true;
    else if (flag === '--clear') out.clear = true;
    else if (flag === '--note') out.note = value();
    else if (flag === '--timeout') out.timeout = Number(value());
    else if (flag === '--clip') out.clip = value();
    else if (flag === '--open') out.open = true;
    else if (flag === '--all') out.all = true;
    else if (flag === '--json') out.json = true;
    else if (flag === '--verify') out.verify = true;
    else if (flag === '--strict') out.strict = true;
    else if (!rawToken.startsWith('--')) out.positional.push(rawToken);
    else throw Error(`Unknown option "${rawToken}" for ${command}.` + (command === 'reply' ? ' Usage: reply <id> "<text>" (or --note "<text>").' : ''));
  }
  if (out.open && command !== 'serve') throw Error('--open is only supported with serve.');
  if (out.strictPort && command !== 'serve') throw Error('--strict-port is only supported with serve.');
  if ((out.clientShare || out.clientToken !== undefined || out.clientHost !== undefined) && command !== 'serve') {
    throw Error('--client-share, --client-token and --client-host are only supported with serve.');
  }
  if (!out.clientShare && (out.clientToken !== undefined || out.clientHost !== undefined)) {
    throw Error('--client-token and --client-host require --client-share.');
  }
  if (out.dir && out.store === undefined && command !== 'serve') out.store = path.join(out.dir, 'review-comments.json');
  if (command === 'serve') {
    if (Boolean(out.dir) === Boolean(out.proxy)) throw Error('serve requires exactly one of --dir <folder> or --proxy <loopback-url>.');
    if (out.proxy && !isLoopbackProxyUrl(out.proxy)) throw Error('--proxy must be a loopback http:// URL (127.0.0.1, localhost or [::1]).');
    if (out.compareUrl && !/^https?:\/\//i.test(out.compareUrl)) throw Error('--compare-url must be an http:// or https:// URL.');
    if (!Number.isInteger(out.port) || out.port < 1024 || out.port > 65535) throw Error('--port must be an integer between 1024 and 65535.');
    if (out.mode && out.mode !== 'explore' && out.mode !== 'harden' && out.mode !== 'client') {
      throw Error('serve --mode must be client, explore or harden.');
    }
    if (out.clientShare) {
      if (out.mode && out.mode !== 'client') throw Error('--client-share enforces --mode client.');
      if (out.clientToken !== undefined) {
        const tok = String(out.clientToken).trim();
        if (tok.length < 8 || tok.length > 256 || /[\s;,"\x00-\x1f]/.test(tok)) {
          throw Error('--client-token must be 8-256 printable non-whitespace characters.');
        }
        out.clientToken = tok;
      }
      if (out.clientHost !== undefined) {
        const host = normalizeClientHost(out.clientHost);
        if (!host) throw Error('--client-host must be a valid hostname (optional :port).');
        out.clientHost = host;
      }
    }
    out.reviewMode = out.clientShare
      ? 'client'
      : (out.mode || (out.dir && /visual-concepts/i.test(String(out.dir)) ? 'explore' : 'harden'));
    out.store = out.store ?? (out.dir ? path.join(out.dir, 'review-comments.json') : path.join('audit', 'review-comments.json'));
  } else {
    out.store = out.store ?? path.join('audit', 'review-comments.json');
  }
  if ((command === 'resolve' || command === 'reopen' || command === 'ack' || command === 'dismiss') && out.positional.length === 0) {
    throw Error(`${command} requires one or more comment ids.`);
  }
  if (command === 'reply') {
    if (out.note && out.positional.length >= 1) {
      out.id = out.positional[0];
      out.text = out.note.trim();
    } else if (out.positional.length >= 2) {
      out.id = out.positional[0];
      out.text = out.positional.slice(1).join(' ').trim();
    } else {
      throw Error('reply requires <id> and <text> (or --note "<text>").');
    }
    if (!out.text) throw Error('reply text cannot be empty.');
  }
  if (command === 'progress') {
    out.text = (out.note || out.positional.join(' ')).replace(/[\r\n\t\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!out.clear && !out.text) {
      throw Error('progress requires a step message (e.g. progress "Editing Hero.astro") or --clear.');
    }
  }
  if (command === 'snapshot') {
    if (!out.id && out.positional.length > 0) out.id = out.positional[0];
    if (!out.id) throw Error('snapshot requires --id <comment-id>.');
    if (out.url && !isLoopbackProxyUrl(out.url)) throw Error('--url must be a loopback http:// URL (127.0.0.1, localhost or [::1]).');
    if (out.clip !== undefined && !/\.(mp4|webm|gif)$/i.test(out.clip)) throw Error('--clip must point to a .mp4, .webm, or .gif file.');
  } else if (out.clip !== undefined) {
    throw Error('--clip is only supported with snapshot.');
  }
  if (command === 'variant-publish') {
    if (typeof out.key === 'string') out.key = out.key.trim().toLowerCase();
    if (!out.id || !isValidRemixId(out.id)) throw Error('variant-publish requires a valid --id <remix-id>.');
    if (!out.key || !isValidVariantKey(out.key)) throw Error('variant-publish requires --key <a-z>.');
    if (!out.html) throw Error('variant-publish requires --html <file>.');
    if (out.mode && out.mode !== 'replace' && out.mode !== 'insert') throw Error('--mode must be replace or insert.');
    if (out.position && out.position !== 'before' && out.position !== 'after') throw Error('--position must be before or after.');
    if (out.url && !isLoopbackProxyUrl(out.url)) throw Error('--url must be a loopback http:// URL (127.0.0.1, localhost or [::1]).');
  }
  if (command === 'variant-clean' && !out.all && (!out.id || !isValidRemixId(out.id))) {
    throw Error('variant-clean requires --id <remix-id> or --all.');
  }
  if (command === 'apply-token') {
    if (!out.varName || !/^--[a-z0-9-]+$/i.test(out.varName)) throw Error('apply-token requires --var <--token-name>.');
    if (out.value === undefined || !String(out.value).trim()) throw Error('apply-token requires --value "<css-value>".');
    if (!out.file) throw Error('apply-token requires --file <path-to-css>.');
    if (out.scope !== undefined && !TOKEN_SCOPES.includes(String(out.scope).trim().toLowerCase())) {
      throw Error(`apply-token --scope must be one of: ${TOKEN_SCOPES.join(', ')}.`);
    }
  }
  if (command === 'apply-copy' || command === 'apply-focal') {
    if (!out.id && out.positional.length > 0) out.id = out.positional[0];
    if (!out.id) throw Error(`${command} requires <comment-id> (or --id <comment-id>).`);
    if (out.line !== undefined && (!Number.isInteger(out.line) || out.line <= 0)) {
      throw Error('--line must be a positive integer.');
    }
    if (out.resolve && !out.write) {
      throw Error(`${command} --resolve requires --write so a dry-run is never marked resolved.`);
    }
  }
  if (command === 'propose-learning') {
    if (!out.rule || !out.rule.trim()) throw Error('propose-learning requires --rule "<text>".');
    if (!out.why || !out.why.trim()) throw Error('propose-learning requires --why "<reason>".');
    if (!out.scope || !LEARNING_SCOPES.includes(out.scope)) throw Error(`propose-learning requires --scope <${LEARNING_SCOPES.join('|')}>.`);
  }
  if (command === 'apply-learning') {
    if (!out.id && out.positional.length > 0) out.id = out.positional[0];
    if (!out.id) throw Error('apply-learning requires <learning-id> (or --id <learning-id>).');
  }
  if (command === 'apply-assumption') {
    if (!out.id && out.positional.length > 0) out.id = out.positional[0];
    if (!out.all && !out.id) throw Error('apply-assumption requires <assumption-id>, --id <assumption-id>, or --all.');
  }
  if (command === 'retire-rule') {
    if (!out.id && out.positional.length > 0 && /^ret-\d+$/.test(out.positional[0])) out.id = out.positional[0];
    if (!out.id && (!out.target || !out.match)) {
      throw Error('retire-rule requires --id <ret-id> or both --target <settled|antipattern> and --match "<text>".');
    }
  }
  if (command === 'raise-doubt') {
    if (!out.question || !out.question.trim()) throw Error('raise-doubt requires --question "<text>".');
  }
  if (command === 'import-findings') {
    if (!out.file) throw Error('import-findings requires --file <path-to-json>.');
  }
  if (command === 'wait' && out.timeout !== undefined && (!Number.isFinite(out.timeout) || out.timeout <= 0)) {
    throw Error('--timeout must be a positive number of seconds.');
  }
  return out;
}


export function openBrowserCommand(url, platform = process.platform) {
  if (platform === 'win32') return { command: 'cmd.exe', args: ['/c', 'start', '', url] };
  if (platform === 'darwin') return { command: 'open', args: [url] };
  return { command: 'xdg-open', args: [url] };
}


async function waitCommand(options) {
  const resolvedStore = path.resolve(options.store);
  const storeDir = path.dirname(resolvedStore);
  const storeName = path.basename(resolvedStore);
  const startedAt = new Date().toISOString();
  writeWaitHeartbeat(resolvedStore, { pid: process.pid, startedAt, heartbeatAt: startedAt });

  let cleaned = false;
  const cleanupHeartbeat = () => {
    if (cleaned) return;
    cleaned = true;
    clearWaitHeartbeat(resolvedStore, process.pid);
  };
  const onSigInt = () => {
    cleanupHeartbeat();
    process.exit(130);
  };
  const onSigTerm = () => {
    cleanupHeartbeat();
    process.exit(143);
  };
  process.on('exit', cleanupHeartbeat);
  process.on('SIGINT', onSigInt);
  process.on('SIGTERM', onSigTerm);

  const heartbeatInterval = setInterval(() => {
    try {
      writeWaitHeartbeat(resolvedStore, { pid: process.pid, startedAt, heartbeatAt: new Date().toISOString() });
    } catch {}
  }, 2500);
  heartbeatInterval.unref?.();

  let notifyWake = null;
  const wakeNow = () => {
    if (notifyWake) {
      const fn = notifyWake;
      notifyWake = null;
      fn();
    }
  };
  let waitWatcher = null;
  let wakeDebounce = null;
  try {
    mkdirSync(storeDir, { recursive: true });
    waitWatcher = watch(storeDir, (_eventType, filename) => {
      const changed = filename ? String(filename) : '';
      if (!changed || changed === storeName || changed.startsWith('.review-comments.')) {
        clearTimeout(wakeDebounce);
        wakeDebounce = setTimeout(wakeNow, 60);
      }
    });
    waitWatcher.unref?.();
  } catch {
    waitWatcher = null;
  }

  const sleepWithWake = (ms) => new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      if (notifyWake === done) notifyWake = null;
      resolve();
    }, ms);
    notifyWake = done;
  });

  try {
    const start = readStore(resolvedStore);
    const startSent = start.lastSentAt;
    let startVariantReq = start.lastVariantRequestAt;
    const deadline = options.timeout ? Date.now() + options.timeout * 1000 : Infinity;

    while (Date.now() <= deadline) {
      const current = readStore(resolvedStore);
      const hasNewSend = current.lastSentAt !== startSent;
      const hasNewVariantRequest = current.lastVariantRequestAt !== startVariantReq;
      if (hasNewSend) {
        let storeOut = current;
        try {
          storeOut = updateComments(resolvedStore, (latest) => {
            if (latest.turnaround && latest.turnaround.sentAt === current.lastSentAt && !latest.turnaround.wakeAt) {
              const now = nextStoreTimestamp(latest);
              const sentMs = Date.parse(latest.turnaround.sentAt);
              latest.turnaround.wakeAt = now;
              if (Number.isFinite(sentMs)) {
                latest.turnaround.sendToWakeMs = Math.max(0, Date.parse(now) - sentMs);
              }
            }
            return latest;
          });
        } catch {}
        const open = storeOut.comments.filter((c) => isActiveStatus(c.status));
        if (options.json) {
          console.log(JSON.stringify({ reason: 'send', store: storeOut, comments: open }, null, 2));
        } else {
          console.log(formatText(open, options.store, storeOut));
        }
        return;
      }
      if (hasNewVariantRequest) {
        const startVariantMs = startVariantReq ? Date.parse(startVariantReq) : 0;
        const dispatched = current.comments.filter((c) => {
          if (!isActiveStatus(c.status)) return false;
          if (c.kind !== 'insert' && c.kind !== 'remix') return false;
          if (!c.sentAt) return false;
          const sentMs = Date.parse(c.sentAt) || 0;
          return !startVariantMs || sentMs > startVariantMs;
        });
        if (!dispatched.length) {
          startVariantReq = current.lastVariantRequestAt;
          await sleepWithWake(200);
          continue;
        }
        const ids = dispatched.map((c) => c.id);
        if (options.json) {
          console.log(JSON.stringify({
            reason: 'variant-request',
            ids,
            lastVariantRequestAt: current.lastVariantRequestAt,
            comments: dispatched,
          }, null, 2));
        } else {
          const hasDecision = dispatched.some((c) => Boolean(c.variantDecision));
          const header = hasDecision
            ? `Scoped realtime variant decision (${ids.join(', ')}): apply this variant decision immediately without acting on other unsent draft notes.`
            : `Scoped realtime variant request (${ids.join(', ')}): generate these variants immediately without acting on other unsent draft notes.`;
          console.log(`${header}\n\n${formatText(dispatched, options.store, null)}`);
        }
        return;
      }
      await sleepWithWake(200);
    }
    throw Error(`Timed out after ${options.timeout}s waiting for review feedback in ${options.store}.`);
  } finally {
    clearInterval(heartbeatInterval);
    clearTimeout(wakeDebounce);
    try { waitWatcher?.close(); } catch {}
    process.off('exit', cleanupHeartbeat);
    process.off('SIGINT', onSigInt);
    process.off('SIGTERM', onSigTerm);
    cleanupHeartbeat();
  }
}


export async function runDesignReviewCli() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log([
      'Usage:',
      '  npm run design:review -- serve --dir <folder> [--port 4410] [--mode explore|harden|client] [--routes /,/about] [--strict-port] [--client-share [--client-token <secret>] [--client-host <hostname>]] [--store <file>] [--open]',
      '  npm run design:review -- serve --proxy <loopback-url> [--port 4410] [--mode explore|harden|client] [--routes /,/about] [--strict-port] [--client-share [--client-token <secret>] [--client-host <hostname>]] [--store <file>] [--open]',
      '  npm run design:review -- list [--store <file> | --dir <folder>] [--all] [--json]',
      '  npm run design:review -- ack <id...> [--store <file> | --dir <folder>] [--note "<text>"]',
      '  npm run design:review -- resolve <id...> [--store <file> | --dir <folder>] [--note "<text>"]',
      '  npm run design:review -- dismiss <id...> [--store <file> | --dir <folder>] [--note "<text>"]',
      '  npm run design:review -- reopen <id...> [--store <file> | --dir <folder>]',
      '  npm run design:review -- reply <id> "<text>" [--store <file> | --dir <folder>]',
      '  npm run design:review -- progress "<step>" [--clear] [--store <file> | --dir <folder>]',
      '  npm run design:review -- snapshot --id <comment-id> [--url <loopback-url>] [--clip <out.mp4|webm|gif>] [--store <file> | --dir <folder>]',
      '  npm run design:review -- variants [--store <file> | --dir <folder>] [--json]',
      '  npm run design:review -- variant-publish --id <remix-id> --key <a-z> --html <file> [--css <file>] [--label "..."] [--summary "..."] [--grammar "<id>"] [--blind] [--route "/"] [--section "<selector>"] [--section-label "..."] [--mode replace|insert] [--position before|after] [--verify] [--strict] [--url http://127.0.0.1:<port>/] [--store <file> | --dir <folder>]',
      '  npm run design:review -- variant-clean (--id <remix-id> | --all) [--store <file> | --dir <folder>]',
      '  npm run design:review -- apply-token --var <--token> --value "<css-value>" --file <path> [--scope <theme|dark|light|root>] [--write]',
      '  npm run design:review -- apply-copy <id> [--file <path>] [--line <n>] [--write] [--resolve] [--note "<text>"] [--store <file> | --dir <folder>]',
      '  npm run design:review -- apply-focal <id> [--file <path>] [--line <n>] [--write] [--resolve] [--note "<text>"] [--store <file> | --dir <folder>]',
      '  npm run design:review -- wait [--store <file> | --dir <folder>] [--timeout <seconds>] [--json]',
    ].join('\n'));
    return;
  }

  if (options.command === 'serve') {
    if (options.dir && (!existsSync(options.dir) || !statSync(options.dir).isDirectory())) {
      throw Error(`--dir ${options.dir} is not a folder.`);
    }
    const upstreamProbe = options.proxy ? await probeLoopbackProxy(options.proxy) : null;
    const server = createReviewServer({
      ...options,
      initialResolvedProxy: upstreamProbe?.resolvedOrigin || null,
      fallbackPort: !options.strictPort,
    });
    const shutdown = () => {
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 1500).unref();
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    server.on('listening', () => {
      const boundPort = server.address()?.port ?? options.port;
      const target = options.dir
        ? path.resolve(options.dir)
        : (upstreamProbe?.resolvedOrigin || options.proxy);
      const reviewUrl = options.clientShare
        ? `http://127.0.0.1:${boundPort}/__review/shell?mode=client&token=${encodeURIComponent(server.clientToken)}`
        : (options.reviewMode === 'client'
          ? `http://127.0.0.1:${boundPort}/__review/shell?mode=client`
          : `http://127.0.0.1:${boundPort}/`);
      const portNote = boundPort !== options.port ? ` (requested ${options.port} was busy)` : '';
      console.log(`Serving review for ${target} on ${reviewUrl}${portNote} (store: ${path.resolve(options.store)}, pid: ${process.pid})`);
      if (upstreamProbe) {
        const msg = formatUpstreamProbeMessage(options.proxy, upstreamProbe);
        if (upstreamProbe.reachable) console.log(msg);
        else console.warn(msg);
      }
      if (options.clientShare) {
        if (options.clientHost) {
          console.log(`Client share URL: https://${options.clientHost}/__review/shell?mode=client&token=${encodeURIComponent(server.clientToken)}`);
        } else {
          console.log(`Cloudflare Tunnel quickstart: cloudflared tunnel --url http://127.0.0.1:${boundPort}`);
          console.log(`Then share: https://<tunnel-hostname>/__review/shell?mode=client&token=${encodeURIComponent(server.clientToken)}`);
        }
      }
      if (options.open && server.getSseClientCount() === 0) {
        const { command, args } = openBrowserCommand(reviewUrl);
        spawn(command, args, { stdio: 'ignore', detached: true }).unref();
      }
    });
    server.on('error', (error) => {
      console.error(error.code === 'EADDRINUSE' ? `Port ${options.port} is in use: pick another with --port.` : error.message);
      process.exitCode = 1;
    });
    return;
  }

  if (options.command === 'list') {
    const store = readStore(options.store);
    const shown = store.comments.filter((c) => options.all || isActiveStatus(c.status));
    console.log(options.json ? JSON.stringify({ store: options.store, ...store, comments: shown }, null, 2) : formatText(shown, options.store, store));
    return;
  }

  if (options.command === 'resolve' || options.command === 'reopen' || options.command === 'ack' || options.command === 'dismiss') {
    const statusMap = { resolve: 'resolved', reopen: 'open', ack: 'acknowledged', dismiss: 'dismissed' };
    const nextStatus = statusMap[options.command];
    const changes = updateComments(options.store, (store) => applyCommentStatusTransition(store, options.positional, {
      status: nextStatus,
      note: options.note || '',
    }));
    for (const line of changes) console.log(line);
    return;
  }

  if (options.command === 'progress') {
    const result = updateComments(options.store, (store) => {
      if (options.clear) {
        store.agentActivity = null;
        return null;
      }
      const now = nextStoreTimestamp(store);
      store.agentActivity = sanitizeAgentActivity({ message: options.text, updatedAt: now });
      store.lastProgressAt = now;
      if (store.turnaround?.sentAt && !store.turnaround.firstProgressAt) {
        const sentMs = Date.parse(store.turnaround.sentAt);
        const nowMs = Date.parse(now);
        if (Number.isFinite(sentMs) && nowMs >= sentMs) {
          store.turnaround.firstProgressAt = now;
          store.turnaround.sendToProgressMs = Math.max(0, nowMs - sentMs);
        }
      }
      return store.agentActivity;
    });
    console.log(result ? `progress: ${result.message}` : 'progress: cleared');
    return;
  }

  if (options.command === 'reply') {
    updateComments(options.store, (store) => {
      const comment = store.comments.find((item) => item.id === options.id);
      if (!comment) throw Error(`No comment ${options.id} in ${options.store}`);
      comment.replies = Array.isArray(comment.replies) ? comment.replies : [];
      const now = nextStoreTimestamp(store);
      comment.replies.push({ author: 'agent', text: options.text, createdAt: now });
      comment.updatedAt = now;
    });
    console.log(`${options.id}: reply added`);
    return;
  }

  if (options.command === 'snapshot') {
    const store = readStore(options.store);
    const comment = store.comments.find((item) => item.id === options.id);
    if (!comment) throw Error(`No comment ${options.id} in ${options.store}`);
    const baseUrl = options.url || `http://127.0.0.1:${options.port}`;
    const targetDir = path.dirname(path.resolve(options.store));
    if (options.clip) {
      if (comment.kind !== 'motion' || !comment.motionSpec) {
        throw Error(`snapshot --clip requires a kind: "motion" comment with motionSpec (${options.id} is "${comment.kind}").`);
      }
      const frameStops = Array.isArray(comment.motionSpec.frames) && comment.motionSpec.frames.length >= 2
        ? comment.motionSpec.frames.map((f) => f.progressPct).join(',')
        : '';
      let pathSpec = comment.motionSpec.pathSpec || frameStops;
      if (!pathSpec || (!pathSpec.includes(',') && pathSpec !== 'linear' && pathSpec !== 'scrub')) {
        const pct = Number.isFinite(Number(comment.motionSpec.progressPct)) ? Number(comment.motionSpec.progressPct) : 100;
        pathSpec = `0,${pct}`;
      }
      const clipRes = await record({
        base: baseUrl,
        route: comment.page || '/',
        path: pathSpec,
        out: path.resolve(options.clip),
        width: comment.viewport?.width || 1440,
        height: comment.viewport?.height || 900,
      });
      console.log(`${options.id}: saved ${clipRes.format} clip (${clipRes.out})${clipRes.note ? ` — ${clipRes.note}` : ''}`);
      return;
    }
    if (comment.kind === 'motion' && comment.motionSpec) {
      const result = await captureMotionFilmstrip({ baseUrl, comment, storeDir: targetDir });
      if (!result.ok) throw Error(`Filmstrip snapshot failed (${result.reason}).`);
      updateComments(options.store, (latest) => {
        const target = latest.comments.find((item) => item.id === options.id);
        if (target && target.motionSpec) {
          target.motionSpec.frames = result.frames;
          if (result.capture) target.capture = result.capture;
          target.updatedAt = new Date().toISOString();
        }
      });
      console.log(`${options.id}: saved ${result.frames.length} frames (${result.capture})`);
      return;
    }
    const result = await captureCommentCrop({ baseUrl, comment, storeDir: targetDir });
    if (!result.ok) throw Error(`Snapshot failed (${result.reason}).`);
    updateComments(options.store, (latest) => {
      const target = latest.comments.find((item) => item.id === options.id);
      if (target) {
        target.capture = result.capture;
        target.updatedAt = new Date().toISOString();
      }
    });
    console.log(`${options.id}: saved ${result.capture}`);
    return;
  }

  if (options.command === 'variants') {
    const list = listVariantManifests(path.dirname(path.resolve(options.store)));
    if (options.json) {
      console.log(JSON.stringify({ variants: list }, null, 2));
    } else if (!list.length) {
      console.log('No active section remixes.');
    } else {
      for (const m of list) {
        const chosen = m.chosen ? ` chosen=${m.chosen}` : '';
        const cms = m.promoteToBlock === true ? ' [cms-block]' : '';
        const blindTag = m.blind === true ? ' [blind]' : '';
        console.log(`${m.id} [${m.status}] ${m.route} ${m.sectionLabel || m.sectionSelector}${chosen}${cms}${blindTag}`);
        for (const v of m.variants || []) console.log(`  ${v.key}: ${v.label}${v.grammar ? ` [grammar: ${v.grammar}]` : ''}${v.summary ? ` - ${v.summary}` : ''}`);
      }
    }
    return;
  }

  if (options.command === 'variant-publish') {
    const html = readFileSync(path.resolve(options.html), 'utf8');
    const css = options.css ? readFileSync(path.resolve(options.css), 'utf8') : '';
    const manifest = publishVariant({
      storeDir: path.dirname(path.resolve(options.store)),
      id: options.id,
      key: options.key,
      label: options.label,
      summary: options.summary,
      grammar: options.grammar || '',
      blind: options.blind ? true : undefined,
      route: options.route || '/',
      sectionSelector: options.section || '',
      sectionLabel: options.sectionLabel || '',
      mode: options.mode || 'replace',
      insertPosition: options.position || 'after',
      html,
      css,
    });
    const published = manifest.variants.find((v) => v.key === options.key);
    const allWarnings = [...(published?.warnings || [])];
    if (options.verify || options.strict) {
      const renderCheck = await verifyVariantRendered({
        html,
        css,
        remixId: options.id,
        key: options.key,
        url: options.url || null,
        sectionSelector: options.section || '',
      });
      if (renderCheck.skipped) allWarnings.push(`Rendered check skipped (${renderCheck.reason}).`);
      else allWarnings.push(...renderCheck.warnings);
    }
    console.log(`${manifest.id}:${options.key} published (${manifest.variants.length} variant(s))`);
    if (options.verify) {
      console.log(`Verified rendered variant at 390px and 1440px (${allWarnings.length} warning(s)).`);
    }
    for (const w of allWarnings) console.warn(`Warning: ${w}`);
    if (options.strict && allWarnings.length > 0) {
      throw Error(`variant-publish --strict failed with ${allWarnings.length} warning(s).`);
    }
    return;
  }

  if (options.command === 'variant-clean') {
    const res = cleanVariants({
      storeDir: path.dirname(path.resolve(options.store)),
      id: options.id || null,
      all: Boolean(options.all),
    });
    console.log(`Cleaned variants: ${res.removed}`);
    return;
  }

  if (options.command === 'apply-token') {
    const res = applyTokenToCssFile({
      filePath: options.file,
      varName: options.varName,
      value: options.value,
      scope: options.scope || null,
      write: Boolean(options.write),
    });
    const mode = options.write ? (res.wrote ? 'UPDATED' : 'UNCHANGED') : 'DRY-RUN';
    const scopeTag = res.scope ? ` [scope: ${res.scope}]` : '';
    console.log(`[${mode}] ${res.file}${scopeTag}: ${res.varName}: ${res.before} -> ${res.after}`);
    return;
  }

  if (options.command === 'apply-copy') {
    const store = readStore(options.store);
    const comment = store.comments.find((item) => item.id === options.id);
    if (!comment) throw Error(`No comment ${options.id} in ${options.store}`);
    const res = applyCopyFromComment({
      comment,
      filePath: options.file || null,
      line: options.line ?? null,
      write: Boolean(options.write),
      projectRoot: process.cwd(),
    });
    const mode = options.write ? (res.wrote ? 'UPDATED' : 'UNCHANGED') : 'DRY-RUN';
    console.log(`[${mode}] ${res.relFile} (${res.changes.length} change${res.changes.length === 1 ? '' : 's'})`);
    if (res.diff) console.log(res.diff);
    if (options.write && options.resolve) {
      const note = options.note || `Applied copy edit to ${res.relFile} via apply-copy`;
      const changes = updateComments(options.store, (latest) => applyCommentStatusTransition(latest, [options.id], { status: 'resolved', note }));
      for (const line of changes) console.log(line);
    }
    return;
  }

  if (options.command === 'apply-focal') {
    const store = readStore(options.store);
    const comment = store.comments.find((item) => item.id === options.id);
    if (!comment) throw Error(`No comment ${options.id} in ${options.store}`);
    const res = applyFocalFromComment({
      comment,
      filePath: options.file || null,
      line: options.line ?? null,
      write: Boolean(options.write),
      projectRoot: process.cwd(),
    });
    const mode = options.write ? (res.wrote ? 'UPDATED' : 'UNCHANGED') : 'DRY-RUN';
    console.log(`[${mode}] ${res.relFile}:${res.line} <${res.component}> ${res.before} -> ${res.after}`);
    if (res.diff) console.log(res.diff);
    if (options.write && options.resolve) {
      const note = options.note || `Applied ${res.after} on <${res.component}> in ${res.relFile}:${res.line} via apply-focal`;
      const changes = updateComments(options.store, (latest) => applyCommentStatusTransition(latest, [options.id], { status: 'resolved', note }));
      for (const line of changes) console.log(line);
    }
    return;
  }

  if (options.command === 'learnings') {
    const store = readStore(options.store);
    const items = store.learnings.filter((l) => options.all || (l.status !== 'rejected' && l.status !== 'one_off' && l.status !== 'applied'));
    const retirements = store.retirements.filter((r) => options.all || r.status === 'open');
    if (options.json) {
      console.log(JSON.stringify({ learnings: items, retirements }, null, 2));
    } else if (!items.length && !retirements.length) {
      console.log('No active learnings or rule retirements.');
    } else {
      for (const l of items) {
        console.log(`${l.id} [${l.status}] (${l.scope}) ${l.rule}`);
        console.log(`  why: ${l.why}`);
        if (l.evidence?.length) console.log(`  evidence: ${l.evidence.join(', ')}`);
      }
      for (const r of retirements) {
        console.log(`${r.id} [${r.status}] retire ${r.target}: ${r.match}`);
      }
    }
    return;
  }

  if (options.command === 'propose-learning') {
    const clean = sanitizeLearningInput({
      rule: options.rule,
      why: options.why,
      scope: options.scope,
      slug: options.slug,
      source: options.source,
      evidence: options.evidence || [],
    });
    if (clean.error) throw Error(clean.error);
    const created = updateComments(options.store, (store) => {
      const now = new Date().toISOString();
      const learning = {
        id: `l-${store.nextLearningId}`,
        status: 'proposed',
        createdAt: now,
        updatedAt: now,
        ...clean,
      };
      store.nextLearningId += 1;
      store.learnings.push(learning);
      return learning;
    });
    console.log(`${created.id}: proposed [${created.scope}] ${created.rule} (awaiting human decision in Studio Shell)`);
    return;
  }

  if (options.command === 'suggest-learnings') {
    const store = readStore(options.store);
    const candidates = suggestLearnings({ store, projectRoot: process.cwd() });
    if (options.write && candidates.length) {
      const staged = updateComments(options.store, (latest) => {
        const fresh = suggestLearnings({ store: latest, projectRoot: process.cwd() });
        const now = new Date().toISOString();
        const added = [];
        for (const cand of fresh) {
          const item = {
            id: `l-${latest.nextLearningId}`,
            status: 'proposed',
            createdAt: now,
            updatedAt: now,
            ...cand,
          };
          latest.nextLearningId += 1;
          latest.learnings.push(item);
          added.push(item);
        }
        return added;
      });
      if (options.json) console.log(JSON.stringify({ staged }, null, 2));
      else console.log(`Staged ${staged.length} learning proposal(s) for owner review in Studio Shell.`);
      return;
    }
    if (options.json) {
      console.log(JSON.stringify({ candidates }, null, 2));
    } else if (!candidates.length) {
      console.log('No recurring review patterns or unconfirmed guesses to propose.');
    } else {
      for (const c of candidates) {
        console.log(`[${c.scope}] ${c.rule}`);
        console.log(`  why: ${c.why}`);
      }
      console.log(`Run with --write to stage ${candidates.length} proposal(s) for owner review.`);
    }
    return;
  }

  if (options.command === 'apply-learning') {
    const store = readStore(options.store);
    const learning = store.learnings.find((item) => item.id === options.id);
    if (!learning) throw Error(`No learning ${options.id} in ${options.store}`);
    const result = applyApprovedLearning({
      learning,
      projectRoot: process.cwd(),
      craftInstinctsPath: options.craftInstincts || null,
    });
    updateComments(options.store, (latest) => {
      const target = latest.learnings.find((item) => item.id === options.id);
      if (target) {
        const now = new Date().toISOString();
        target.status = 'applied';
        target.appliedAt = now;
        target.updatedAt = now;
      }
    });
    console.log(`${options.id}: applied [${result.scope}] -> ${result.touched.join(', ') || 'no changes needed'}`);
    return;
  }

  if (options.command === 'apply-assumption') {
    const store = readStore(options.store);
    const targets = options.all
      ? store.assumptionDecisions.filter((item) => item.status === 'confirmed' || item.status === 'rejected')
      : store.assumptionDecisions.filter((item) => item.id === options.id);
    if (!targets.length) {
      if (options.all) {
        console.log('No pending confirmed or rejected brief assumptions to apply.');
        return;
      }
      throw Error(`No assumption decision ${options.id} in ${options.store}`);
    }
    const appliedIds = [];
    let firstError = null;
    try {
      for (const decision of targets) {
        const result = applyAssumptionDecision({ decision, projectRoot: process.cwd() });
        appliedIds.push({ id: decision.id, action: result.action, touched: result.touched });
      }
    } catch (error) {
      firstError = error;
    } finally {
      if (appliedIds.length) {
        updateComments(options.store, (latest) => {
          const now = new Date().toISOString();
          for (const entry of appliedIds) {
            const target = latest.assumptionDecisions.find((item) => item.id === entry.id);
            if (target) {
              target.status = 'applied';
              target.appliedAt = now;
              target.updatedAt = now;
            }
          }
        });
      }
    }
    for (const entry of appliedIds) {
      console.log(`${entry.id}: applied [${entry.action}] -> ${entry.touched.join(', ')}`);
    }
    if (firstError) throw firstError;
    return;
  }

  if (options.command === 'retire-rule') {
    let retirement;
    if (options.id) {
      const store = readStore(options.store);
      retirement = store.retirements.find((r) => r.id === options.id);
      if (!retirement) throw Error(`No retirement ${options.id} in ${options.store}`);
    } else {
      const clean = sanitizeRetirementInput({ target: options.target, match: options.match, reason: options.reason });
      if (clean.error) throw Error(clean.error);
      retirement = clean;
    }
    const result = applyRuleRetirement({ retirement, projectRoot: process.cwd() });
    if (options.id) {
      updateComments(options.store, (latest) => {
        const target = latest.retirements.find((r) => r.id === options.id);
        if (target) {
          target.status = 'applied';
          target.appliedAt = new Date().toISOString();
        }
      });
    }
    console.log(`Retired ${result.target} rule (${result.remainingCount} remaining).`);
    return;
  }

  if (options.command === 'raise-doubt') {
    const clean = sanitizeCommentInput({
      kind: 'doubt',
      author: 'reviewer',
      page: options.route || '/',
      selector: options.selector || 'main',
      label: options.label || options.selector || 'Reviewer doubt',
      question: options.question,
      options: options.options || [],
      ruleRef: options.ruleRef || options.rule || '',
      text: options.note || '',
    });
    if (clean.error) throw Error(clean.error);
    const created = updateComments(options.store, (store) => {
      const now = new Date().toISOString();
      const comment = {
        id: `c-${store.nextId}`,
        status: 'open',
        createdAt: now,
        updatedAt: now,
        replies: [],
        ...clean,
      };
      store.nextId += 1;
      store.comments.push(comment);
      return comment;
    });
    console.log(`${created.id}: raised doubt on ${created.page} (${created.selector}) — awaiting owner call in Studio Shell`);
    return;
  }

  if (options.command === 'import-findings') {
    const buf = readFileSync(path.resolve(options.file));
    let text;
    if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
      text = buf.subarray(2).toString('utf16le');
    } else if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
      const swapped = Buffer.allocUnsafe(buf.length - 2);
      for (let i = 2; i + 1 < buf.length; i += 2) {
        swapped[i - 2] = buf[i + 1];
        swapped[i - 1] = buf[i];
      }
      text = swapped.toString('utf16le');
    } else {
      text = buf.toString('utf8').replace(/^\uFEFF/, '');
    }
    const raw = JSON.parse(text);
    const normalized = normalizeImportedFindings(raw, options.source || path.basename(options.file, path.extname(options.file)));
    const written = writeDiagnostics(path.dirname(path.resolve(options.store)), normalized);
    console.log(`Imported ${normalized.findings.length} finding(s) from ${normalized.source} -> ${written}`);
    return;
  }

  if (options.command === 'wait') {
    await waitCommand(options);
  }
}

