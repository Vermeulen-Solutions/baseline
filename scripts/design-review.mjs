#!/usr/bin/env node
// Local browser-native element-pinned review server and CLI for Baseline HTML concepts and local Astro routes.
//
//   npm run design:review -- serve --dir audit/visual-concepts/round-1 [--port 4410] [--store <file>] [--open]
//   npm run design:review -- serve --proxy http://127.0.0.1:4321 [--port 4410] [--store audit/review-comments.json] [--open]
//   npm run design:review -- list [--store <file> | --dir <folder>] [--all] [--json]
//   npm run design:review -- ack <id...> [--store <file> | --dir <folder>] [--note "<text>"]
//   npm run design:review -- resolve <id...> [--store <file> | --dir <folder>] [--note "<text>"]
//   npm run design:review -- dismiss <id...> [--store <file> | --dir <folder>] [--note "<text>"]
//   npm run design:review -- reopen <id...> [--store <file> | --dir <folder>]
//   npm run design:review -- reply <id> "<text>" [--store <file> | --dir <folder>]
//   npm run design:review -- snapshot --id <comment-id> [--url <loopback-url>] [--store <file> | --dir <folder>]
//   npm run design:review -- wait [--store <file> | --dir <folder>] [--timeout <seconds>]
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runDesignReviewCli } from './lib/review-cli.mjs';

export { dealVariantGrammars } from './lib/review-variants.mjs';
export {
  BR_PROTOCOL_PREFIX,
  BR_SHELL_MESSAGE_TYPES,
  BR_CMD_ACTIONS,
  BR_CLIENT_ALLOWED_ACTIONS,
  BR_OVERLAY_MESSAGE_TYPES,
  validateShellMessage,
  validateOverlayMessage,
} from './lib/review-protocol.mjs';
export { safeShellPath, renderReviewShell, normalizeClientLang, renderClientAccessDeniedPage, loadShellCssBundle, loadShellClientBundle } from './lib/review-shell.mjs';
export { readReviewContext, resolveContextAsset, parseDeclaredGrounds, detectPlatformProfile, findNearestToken, SCALE_TOKEN_NAMES, DEFAULT_SECTION_SUGGESTIONS } from './lib/review-context.mjs';
export {
  ASSUMPTION_ACTIONS,
  ASSUMPTION_STATUSES,
  LEARNING_DECISIONS,
  LEARNING_SCOPES,
  LEARNING_STATUSES,
  RETIREMENT_TARGETS,
  applyApprovedLearning,
  applyAssumptionDecision,
  applyRuleRetirement,
  sanitizeAssumptionDecisionInput,
  sanitizeLearningInput,
  sanitizeRetirementInput,
  suggestLearnings,
  validateNonMotifCraftInstinct,
} from './lib/review-learnings.mjs';
export { STRESS_PRESETS, buildCaptureMoodCss, captureMotionFilmstrip, sanitizeCaptureMood, sanitizeRoundHtml, writeRoundSnapshot, resolveRoundSnapshotPath } from './lib/review-capture.mjs';
export { resolveRequest, listHtmlPages, MAX_OVERVIEW_ROUTES, normalizeRoutesList, routeToUrlPath, filterOverviewCards, probeRouteStatuses, extractSitemapPaths, extractNavPaths, discoverProxyPages } from './lib/review-overview.mjs';
export { QUICK_TAGS, CLIENT_ALLOWED_COMMENT_KINDS, CLIENT_ALLOWED_DIRECTIONS, WAIT_HEARTBEAT_FILE, WAIT_HEARTBEAT_MAX_AGE_MS, TOKEN_SCOPES, isActiveStatus, emptyStore, readStore, writeStore, formatText, SECTION_TYPES, COMPASS_NUDGES, sanitizeStyles, normalizeSourcePath, sanitizeSendInput, sanitizeCommentInput, sanitizeDna, sanitizeSettledInput, sanitizeRoundInput, sanitizeLayoutGrammars, sanitizeFocalSpec, sanitizeCompassSpec, computeMotionFilmstripStops, parseMotionTierKeyword, sanitizeMotionSpec, sanitizeAgentActivity, sanitizeTurnaround, waitHeartbeatPathFor, isProcessAlive, writeWaitHeartbeat, clearWaitHeartbeat, readWaitHeartbeat, formatDnaLine, applyTokenToCssFile, applyCopyFromComment, applyFocalFromComment, normalizeImportedFindings, readDiagnostics, writeDiagnostics, redactCommentForClient, redactStoreForClient } from './lib/review-store.mjs';
export {
  loadOverlayBundle,
  TYPES,
  CLIENT_TOKEN_COOKIE,
  isLoopbackProxyUrl,
  loopbackProxyCandidates,
  isRetryableLoopbackError,
  probeLoopbackProxy,
  isLoopbackHost,
  isLoopbackOrigin,
  stripClientTokenCookie,
  isClientBlockedSitePath,
  generateClientToken,
  verifyClientToken,
  parseCookies,
  normalizeClientHost,
  isAllowedHost,
  isAllowedOrigin,
  stripAstroDevToolbar,
  injectOverlay,
  relaxLoopbackCsp,
  createReviewServer,
} from './lib/review-http.mjs';
export { parseArgs, openBrowserCommand, formatUpstreamProbeMessage } from './lib/review-cli.mjs';

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runDesignReviewCli().catch((error) => { console.error(`design:review: ${error.message}`); process.exitCode = 1; });
}
