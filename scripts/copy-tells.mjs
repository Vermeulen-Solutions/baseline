// Tells of model-written website copy, counted in the text a visitor reads (English and French).
// Used by check:quality (`copy-tell` findings); the guide is
// .agents/skills/site-copy/references/copy-voice.md, which explains each tell and its fix.
//
// One tell proves little. The rules here report only what is a tell on its own (a banned word or
// stock line, template residue, a stale copyright year) and a device used so often on one page that
// it has become a habit (a two-fragment heading three times, a contrast frame five times). Words a
// trade uses literally are allowed per site with the budget's `copyAllow` list; someone else's
// words go in <blockquote>, <q> or [data-copy-ignore] and are never read.

const words = list => list.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'));
const any = list => new RegExp(`(?<![\\p{L}\\p{N}])(?:${words(list).join('|')})(?![\\p{L}\\p{N}])`, 'giu');

// Words that stand in for a fact. Each list is per language; a stem ending in * matches its forms.
const SLOP = {
  en: ['delve', 'delves', 'tapestry', 'testament to', 'realm', 'embark', 'beacon', 'multifaceted', 'paradigm', 'myriad', 'plethora',
    'meticulous', 'meticulously', 'elevate', 'elevates', 'unlock', 'unlocks', 'unleash', 'empower', 'empowers', 'supercharge',
    'seamless', 'seamlessly', 'effortless', 'effortlessly', 'cutting-edge', 'revolutionary', 'transformative', 'holistic',
    'next-level', 'world-class', 'best-in-class', 'game-changer', 'game-changing', 'state-of-the-art', 'synergy', 'reimagine',
    'reimagined', 'robust', 'nestled', 'unparalleled', 'unrivalled', 'unrivaled', 'bespoke', 'curated'],
  fr: ['sublimer', 'sublime', 'subliment', 'incontournable', 'incontournables', "d'exception", 'écrin', 'révolutionnaire',
    'révolutionnaires', 'innovant', 'innovante', 'innovants', 'innovantes', 'de pointe', 'unique en son genre', 'inégalé',
    'inégalée', 'inégalés', 'inégalées', 'hors du commun', 'à la pointe', 'synergie', 'plongez', 'embarquez', 'redéfinir', 'redéfinit', 'magnifier',
    'alliance parfaite', 'harmonie parfaite', 'véritable invitation', 'savoir-faire unique'],
};

// Stock lines that fit any business.
const STOCK = {
  en: [/in today's (?:fast-paced|digital|ever-changing) world/giu, /unlock the (?:power|potential) of/giu, /the future of [\p{L} ]{2,30} is here/giu,
    /say goodbye to/giu, /whether you're an? [\p{L} -]{2,30} or/giu, /join (?:thousands|hundreds) of/giu, /trusted by (?:teams|businesses|customers) (?:worldwide|everywhere)/giu,
    /imagine a world where/giu, /ready to (?:transform|elevate|take) your/giu, /look no further/giu, /one-stop shop/giu, /at your fingertips/giu,
    /in (?:just )?a few clicks/giu, /(?:it's|is) not just an? [\p{L} -]{2,30}, it's an?/giu, /where [\p{L} ]{2,25} meets [\p{L} ]{2,25}/giu, /in the heart of/giu],
  fr: [/dans un monde en (?:constante|perpétuelle) évolution/giu, /à l'ère du numérique/giu, /ne cherchez plus/giu, /n'attendez plus/giu,
    /que vous soyez (?:un |une )?[\p{L} -]{2,30} ou/giu, /bien plus qu'une? (?:simple )?/giu, /plus qu'une? simple/giu, /laissez-vous (?:séduire|tenter|porter|surprendre)/giu,
    /à portée de (?:main|clic)/giu, /en quelques clics/giu, /(?:votre|un) partenaire de confiance/giu, /n'hésitez pas à/giu, /au cœur de/giu,
    /où [\p{L} ]{2,25} rencontre [\p{L} ]{2,25}/giu, /alliant [\p{L} ]{2,30} et [\p{L} ]{2,30}/giu, /nous vous accompagnons/giu],
};

// The design process's own words, printed for visitors: the record's field names and the steps of the
// workflow. A page built from a recorded world can end up naming its own machinery (a heading that is a rule
// sentence, a caption that calls a photograph "the source object"); on another project an owner marked such a
// page among the lowest of ten rounds. Two-word phrases only, so ordinary uses of "world" or "object" pass.
const PROCESS = {
  en: ['source object', 'signature moment', 'signature moments', 'governing idea', 'art direction record', 'aesthetic lane',
    'narrative metaphor', 'token physics', 'motion tier', 'pinned scene', 'named motion', 'named motions', 'world motion',
    'world motions', 'made world', "the world's objects", 'display treatment', 'working feature', 'page archetype',
    'section object', 'easy version', 'first screen', 'reference research'],
  fr: ['objet source', 'moment signature', 'moments signature', 'idée directrice', 'métaphore narrative', 'scène épinglée',
    'mouvement nommé', 'mouvements nommés', 'monde construit', 'objets du monde', 'archétype de page', 'version facile', 'premier écran'],
};

// Left behind by a template or a conversation: the strongest single tell.
const RESIDUE = [/lorem ipsum/giu, /\[(?:company|client|business|your) name\]/giu, /\[nom (?:de l'entreprise|du client)\]/giu, /\{\{[^}]{1,40}\}\}/gu,
  /\bcertainly!/giu, /i hope this helps/giu, /\bas an ai\b/giu, /\[NEED[^\]]*\]/gu, /\*\*[^*\n]{1,60}\*\*/gu, /^#{1,4} /gmu,
  any(['coming soon', 'under construction', 'bientôt disponible', 'en construction'])];

// Sincerity and soft mood words said instead of shown: counted, reported only as a habit.
const VIRTUE = {
  en: ['honest', 'honestly', 'genuinely', 'truly', 'thoughtful', 'thoughtfully', 'carefully', 'intentional', 'intentionally', 'authentic', 'passionate', 'quiet', 'quietly', 'unhurried', 'whisper', 'whispers'],
  fr: ['authentique', 'authenticité', 'sincère', 'sincèrement', 'véritablement', 'soigneusement', 'passionné', 'passionnée', 'passion', 'bienveillant',
    'bienveillante', 'bienveillance', 'minutieux', 'minutieuse', 'avec soin', 'feutré', 'feutrée', 'murmure', 'murmures'],
};

// Contrast frames: suppress "not X but Y" and it comes back as "rather than", so they count together.
const CONTRAST = {
  en: [/\b(?:not|isn't|aren't|wasn't|don't|doesn't)\b[^.!?\n]{1,50}\bbut\b/giu, /\brather than\b/giu, /\binstead of\b/giu, /\bwithout the\b/giu, /\bmore than just\b/giu],
  fr: [/\bn(?:e\s|')[^.!?\n]{1,30}\bpas\b[^.!?\n]{1,50}\bmais\b/giu, /\bplutôt que\b/giu, /\bau lieu d(?:e\b|')/giu, /\bpas seulement\b/giu, /\bnon pas\b/giu, /\bpas de [^.!?\n]{1,30}, (?:mais|juste)\b/giu],
};

// "No forms. No waiting." / « Pas de formulaire. Pas d'attente. »
// The next item is a lookahead, so a run of three is two matches and a run of four three.
const NEGATION_RUN = {
  en: /(?:^|(?<=[.!?]\s))No\s[^.!?\n]{1,30}[.,]\s(?=No\s)/gmu,
  fr: /(?:^|(?<=[.!?]\s))(?:Pas d(?:e\s|')|Ni\s|Sans\s)[^.!?\n]{1,30}[.,]\s(?=Pas d(?:e\s|')|Ni\s|Sans\s)/gmu,
};

// Generic UX microcopy tells that leave the visitor guessing (EN and FR).
const MICROCOPY_PHRASES = {
  en: [/click here/giu, /learn more/giu, /are you sure\s*\?/giu, /something went wrong/giu, /an error occurred/giu],
  fr: [/cliquez ici/giu, /en savoir plus/giu, /êtes-vous sûre?s?\s*\?/giu, /une erreur est survenue/giu, /une erreur s'est produite/giu],
};

// Vague labels checked only when matched against the full text of a button or link control.
export const VAGUE_CONTROL_LABELS = Object.freeze({
  en: new Set([
    'ok', 'submit', 'send', 'sign up', 'click here', 'learn more', 'read more',
    'see more', 'find out more', 'discover more', 'get started', 'explore more',
    'view more', 'more info', 'continue',
  ]),
  fr: new Set([
    'ok', 'envoyer', 'valider', "s'inscrire", 'cliquez ici', 'en savoir plus',
    'lire la suite', 'voir plus', 'découvrir', 'découvrir plus', 'commencer',
    "plus d'infos", 'plus d’infos', 'continuer',
  ]),
});

// Naive parenthesized plurals such as "file(s)", "fichier(s)", "inscrit(e)s".
const NAIVE_PLURAL_PARENS = /(?<![\p{L}\p{N}])[\p{L}]{2,}(?:\((?:ies|es|s)\)|\(e\)s)(?![\p{L}\p{N}])/gu;

const MINOR_TITLE_WORDS = new Set([
  'of', 'the', 'and', 'for', 'in', 'on', 'to', 'a', 'an', 'at', 'by', 'or', 'vs',
  'de', 'du', 'des', 'et', 'la', 'le', 'les', 'à', 'en', 'pour', 'au', 'aux', 'un', 'une', 'ou', 'par', 'sur', 'avec', 'sans',
]);

const NUMBERS = {
  en: '(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|a hundred|\\d+)',
  fr: '(?:un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|vingt|trente|quarante|cinquante|cent|mille|\\d+)',
};

// How often a device may appear on one page before it reads as a habit.
export const HABIT = Object.freeze({
  'two-fragment heading': 3,
  'number-pair heading': 2,
  'contrast frame': 5,
  'negation run': 3,
  'virtue word': 3,
  'em dash': 6,
  exclamation: 3,
  tricolon: 2,
});

export function languageOf(lang) {
  const code = String(lang ?? '').trim().toLowerCase().split('-')[0];
  return code === 'fr' || code === 'en' ? code : null;
}

const context = (text, index, length) => text.slice(Math.max(0, index - 30), index + length + 30).replace(/\s+/g, ' ').trim();

// Headings in two short sentences ("A tree falls. It stays.").
export function isTwoFragment(heading) {
  const parts = heading.trim().split(/(?<=[.!?])\s+/u).filter(Boolean);
  return parts.length === 2 && parts.every(part => /[.!?]$/u.test(part) || part === parts[1]) && parts.every(part => part.split(/\s+/u).length <= 6);
}

// Headings built on a pair of counts ("Four projects, four problems", « Un tronc, onze mois »).
export function isNumberPair(heading, language) {
  const n = NUMBERS[language];
  const match = heading.trim().match(new RegExp(`^(${n})\\s+[\\p{L}'’-]+(?:\\s+[\\p{L}'’-]+)?\\s*[,.;:]\\s*(${n})\\s+[\\p{L}'’-]+`, 'iu'));
  if (!match) return false;
  // In French "un" and "une" are also articles: « Un ours, un tigre » is a list, not a pair of counts.
  return language !== 'fr' || ![match[1], match[2]].every(word => /^une?$/iu.test(word));
}

function isTitleCaseHeading(heading) {
  const rawTokens = heading.trim().split(/[\s/]+/u).filter(Boolean);
  if (rawTokens.length < 3) return false;
  let eligible = 0;
  let capitalized = 0;
  for (const rawToken of rawTokens) {
    let token = rawToken.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '');
    const elided = /^(?:[dlcmnstj]|qu)'/iu.test(token);
    token = token.replace(/^(?:[dlcmnstj]|qu)'/iu, '');
    if (!token) continue;
    if (/^[\d.,:%+-]+$/u.test(token)) continue;
    if (/^[\p{Lu}\d]{2,}$/u.test(token) && /\p{Lu}{2}/u.test(token)) continue;
    if (/\p{Ll}\p{Lu}/u.test(token)) continue;
    const startsUpper = /^\p{Lu}/u.test(token);
    if (MINOR_TITLE_WORDS.has(token.toLowerCase()) && !(elided && startsUpper)) continue;
    eligible++;
    if (/^\p{Lu}\p{Ll}/u.test(token)) capitalized++;
  }
  return eligible >= 3 && capitalized >= 3 && (capitalized / eligible) >= 0.8;
}

function hasConsecutiveCluster(counts, runLen = 5, tolerance = 2) {
  if (counts.length < runLen) return false;
  for (let i = 0; i <= counts.length - runLen; i++) {
    const slice = counts.slice(i, i + runLen);
    if (Math.max(...slice) - Math.min(...slice) <= tolerance) return true;
  }
  return false;
}

function countWords(s) {
  return (s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).length;
}

function splitProseBody(text, headings) {
  if (!headings.length) return text;
  const headingSet = new Set(headings.map(h => h.toLowerCase()));
  return text
    .split(/\r?\n/u)
    .filter(line => {
      const trimmed = line.replace(/\s+/g, ' ').trim();
      return trimmed && !headingSet.has(trimmed.toLowerCase());
    })
    .join('\n');
}

const SUPERLATIVE_CLAIM_RE = /(?<![\p{L}\p{N}])(?:#\s*1|number\s+one|numéro\s+1|world's\s+(?:fastest|leading|best)|best[\s-]+in[\s-]+class|industry[\s-]+leading|unmatched|revolutionary|award[\s-]+winning|100\s*%\s*guaranteed|zero\s+downtime|révolutionnaire|inégalée?s?|garanti(?:e|es|s)?\s+à\s+100\s*%|le\s+meilleur|la\s+meilleure)(?![\p{L}\p{N}])/giu;
const ENUMERATED_HASH_PREFIX_RE = /(?<![\p{L}\p{N}])(?:step|item|issue|episode|part|track|bench|banc|lot|phase|stage|round|rule|finding|slide|plate|card|row|col|column|chapter|volume|vol|no|num|etape|étape|chapitre|partie|salle|chambre|poste|ticket|case|note|sample|specimen|prototype|channel|canal)\s*$/iu;
const METRIC_CLAIM_RE = /(?<![\p{L}\p{N}])(?:\d{1,3}\s*%\s+(?:faster|cheaper|more|less|plus\s+rapide|moins\s+cher)|\d+x\s+(?:faster|better|more|plus\s+rapide)|trusted\s+by\s+\d+[+,kKmM]?)(?![\p{L}\p{N}])/giu;
const AWARD_CUE_RE = /(?:19|20)\d{2}|(?<![\p{L}\p{N}])(?:prize|prix|red\s+dot|d&ad|webby|aiga|architizer|dezeen|michelin|gault|academy|pulitzer|nobel|cannes|jury|federation|association|institute)(?![\p{L}\p{N}])/iu;
const SOURCE_CUE_RE = /(?:according\s+to|source\s*:|study|benchmark|report|survey|20\d{2}|audit|mesuré|selon|étude|rapport)/iu;

/**
 * The tells on one page.
 * @param {{ text: string, headings?: (string | { level?: number, text?: string })[], controls?: string[], lang?: string, year?: number, allow?: string[] }} page
 * @returns {{ tell: string, value: string, count: number, detail: string, advisory?: boolean }[]}
 */
export function copyTells({ text: raw, headings: rawHeadings = [], controls: rawControls = [], lang, year = new Date().getFullYear(), allow = [] }) {
  // Typographic apostrophes and quotes read as plain ones, so one rule matches both.
  const plain = s => String(s ?? '').replace(/[‘’ʼ]/gu, "'").replace(/[“”]/gu, '"');
  const text = plain(raw);
  const headingEntries = rawHeadings
    .map(h => {
      if (typeof h === 'string') return { level: null, text: plain(h).replace(/\s+/g, ' ').trim() };
      return { level: Number.isInteger(h?.level) ? h.level : null, text: plain(h?.text ?? '').replace(/\s+/g, ' ').trim() };
    })
    .filter(h => Boolean(h.text));
  const headings = headingEntries.map(h => h.text);
  const language = languageOf(lang);
  const allowed = new Set(allow.map(a => plain(a).toLowerCase().replace(/\s+/g, ' ').trim()).filter(Boolean));
  const found = [];
  const each = (tell, regex, fix) => {
    const hits = new Map();
    for (const match of text.matchAll(regex)) {
      const key = match[0].toLowerCase().replace(/\s+/g, ' ').trim();
      if (allowed.has(key)) continue;
      const hit = hits.get(key) ?? { count: 0, first: match };
      hit.count++;
      hits.set(key, hit);
    }
    for (const [key, hit] of hits) found.push({ tell, value: `"${key}"`, count: hit.count, detail: `${fix}: …${context(text, hit.first.index, hit.first[0].length)}…` });
  };
  for (const regex of RESIDUE) each('residue', regex, 'template or conversation left on the page');
  each('microcopy plural', NAIVE_PLURAL_PARENS, 'avoid parenthesized plurals; write the real singular and plural forms using Intl.PluralRules');
  if (language) {
    each('slop word', any(SLOP[language]), 'say the fact it stands in for (a figure, a step, a material)');
    for (const regex of STOCK[language]) each('stock line', regex, 'a line that fits any business: replace it with a fact from the brief');
    each('process word', any(PROCESS[language]), "a word from the design notes, not the visitor's: name the thing as the client and their customers would");
    for (const regex of MICROCOPY_PHRASES[language]) each('microcopy tell', regex, 'replace generic interface copy with the specific action, consequence, or fix');
    const vagueSet = VAGUE_CONTROL_LABELS[language];
    const controlHits = new Map();
    for (const rawLabel of rawControls) {
      const label = plain(rawLabel).replace(/\s+/g, ' ').trim();
      const rawKey = label.toLowerCase();
      const strippedKey = label.replace(/[\s→›»➜↗.!?:;,…]+$/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (!strippedKey || allowed.has(rawKey) || allowed.has(strippedKey) || !vagueSet.has(strippedKey)) continue;
      controlHits.set(strippedKey, (controlHits.get(strippedKey) ?? 0) + 1);
    }
    for (const [key, count] of controlHits) found.push({ tell: 'vague control', value: `"${key}"`, count, detail: `label the control with a verb and the real object instead of "${key}"` });
  }
  const copyright = [...text.matchAll(/(?:©|\(c\)|copyright)\s*(?:\d{4}\s*[–-]\s*)?(\d{4})/giu)].map(m => Number(m[1]));
  if (copyright.length && Math.max(...copyright) < year) found.push({ tell: 'stale year', value: `© ${Math.max(...copyright)}`, count: 1, detail: `the copyright line is older than ${year}` });
  if (!language) return found;

  // Title Case headings (skip proper-noun/entity titles in h3+ list items such as ensemble/event names with &, parentheses, or honorifics)
  const ENTITY_NAME_CUE_RE = /(?:\s&\s|\([^)]+\)|\b(?:St|Ste|Dr|Mr|Mrs|Ms|Prof)\.\s)/u;
  const titleCaseHits = new Map();
  for (const entryObj of headingEntries) {
    const h = entryObj.text;
    const hLower = h.toLowerCase();
    if (allowed.has(hLower) || [...allowed].some(a => hLower.includes(a))) continue;
    if (entryObj.level !== null && entryObj.level >= 3 && ENTITY_NAME_CUE_RE.test(h)) continue;
    if (isTitleCaseHeading(h)) {
      const entry = titleCaseHits.get(h) ?? { count: 0 };
      entry.count++;
      titleCaseHits.set(h, entry);
    }
  }
  for (const [headingText, info] of titleCaseHits) {
    found.push({
      tell: 'title-case-heading',
      value: `"${headingText}"`,
      count: info.count,
      detail: 'Use sentence case for headings instead of Title Case',
    });
  }

  const habit = (tell, count, examples, fix) => {
    if (count >= HABIT[tell]) found.push({ tell, value: `${count} on the page`, count, detail: `${fix}${examples.length ? `: ${examples.slice(0, 3).map(e => `"${e}"`).join(', ')}` : ''}` });
  };
  const fragments = headings.filter(isTwoFragment);
  habit('two-fragment heading', fragments.length, fragments, 'spend the "X. Y." shape once; name the part, or write one plain sentence');
  const pairs = headings.filter(h => isNumberPair(h, language));
  habit('number-pair heading', pairs.length, pairs, 'say what the section holds instead of pairing two counts');
  const contrast = CONTRAST[language].flatMap(regex => [...text.matchAll(regex)].map(m => m[0]));
  habit('contrast frame', contrast.length, contrast, 'state the positive fact alone; "rather than" and "instead of" count with "not X but Y"');
  // Items that follow one another are one run: « Pas de X. Pas de Y. Sans Z. » counts once.
  const negations = [];
  let runEnd = -1;
  for (const match of text.matchAll(NEGATION_RUN[language])) {
    if (match.index === runEnd) negations[negations.length - 1] += ' ' + match[0].trim();
    else negations.push(match[0].trim());
    runEnd = match.index + match[0].length;
  }
  habit('negation run', negations.length, negations, 'keep one run of refusals, where each is one a buyer can check');
  const virtue = [...text.matchAll(any(VIRTUE[language]))].map(m => m[0]).filter(w => !allowed.has(w.toLowerCase()));
  habit('virtue word', virtue.length, [...new Set(virtue)], 'show it with a fact or an admission; a page never calls itself honest or passionate');
  habit('em dash', (text.match(/—/gu) ?? []).length, [], 'use a colon, brackets or a full stop for most of them');
  habit('exclamation', (text.match(/[^\s!]\s?!(?!\S)/gu) ?? []).length, [], 'body copy states; it does not exclaim');

  // Sentence-length monotony & tricolon habit on normalized body prose
  const prose = splitProseBody(text, headings);
  // Mask periods inside common abbreviations (Dr., St., p.m., e.g., etc.) so sentence splitters do not create false short fragments.
  const maskedProse = prose
    .replace(/\b(?:Dr|Mr|Mrs|Ms|Prof|St|Ste|Sr|Jr|vs|etc|No|Vol|Fig|ch)\.(?=\s)/giu, m => m.slice(0, -1) + '\u00b7')
    .replace(/\b(?:a\.m|p\.m|e\.g|i\.e)\.(?=\s|$|[),;])/giu, m => m.replace(/\./g, '\u00b7'));
  const rawSentences = maskedProse
    .split(/[.!?]+(?:\s+|$)/u)
    .map(s => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const sentenceWordCounts = rawSentences.map(countWords).filter(n => n >= 2);
  if (sentenceWordCounts.length >= 6) {
    const n = sentenceWordCounts.length;
    const mu = sentenceWordCounts.reduce((a, b) => a + b, 0) / n;
    const variance = sentenceWordCounts.reduce((a, b) => a + (b - mu) ** 2, 0) / n;
    const stdev = Math.sqrt(variance);
    const cv = mu > 0 ? stdev / mu : 0;
    if (mu >= 8 && mu <= 24 && (cv < 0.22 || hasConsecutiveCluster(sentenceWordCounts, 5, 2))) {
      found.push({
        tell: 'sentence-monotony',
        value: `${n} uniform sentences`,
        count: 1,
        detail: `Sentences cluster tightly around ${Math.round(mu)} words (stdev ${stdev.toFixed(1)}); vary short and long beats`,
      });
    }
  }

  // Tricolon habit: staccato triad runs (3+ consecutive 1-4 word sentences ending in . or !) + paired rhetorical triads
  const punctuatedSentences = [...maskedProse.matchAll(/([^.!?\n][^.!?\n]*?)([.!?])(?=\s|$)/gu)]
    .map(m => ({ text: m[1].replace(/\s+/g, ' ').trim(), punct: m[2], words: countWords(m[1]) }))
    .filter(s => s.words >= 1);
  let staccatoRuns = 0;
  let runIdx = 0;
  while (runIdx < punctuatedSentences.length) {
    const s = punctuatedSentences[runIdx];
    const isShort = s.words <= 4 && (s.punct === '.' || s.punct === '!') && !allowed.has(s.text.toLowerCase());
    if (!isShort) { runIdx++; continue; }
    let end = runIdx + 1;
    while (
      end < punctuatedSentences.length &&
      punctuatedSentences[end].words <= 4 &&
      (punctuatedSentences[end].punct === '.' || punctuatedSentences[end].punct === '!') &&
      !allowed.has(punctuatedSentences[end].text.toLowerCase())
    ) {
      end++;
    }
    if (end - runIdx >= 3) staccatoRuns += Math.floor((end - runIdx) / 3);
    runIdx = end;
  }
  const pairedRe = /(?<![\p{L}\p{N}])([^.!?\n,;()]{1,40}),\s+([^.!?\n,;()]{1,40}),?\s+(?:and|et)\s+([^.!?\n,;()]{1,40})(?=[.!?\n,;)]|$)/giu;
  let pairedTriads = 0;
  for (const m of prose.matchAll(pairedRe)) {
    const full = m[0].toLowerCase().replace(/\s+/g, ' ').trim();
    if (allowed.has(full)) continue;
    const limbs = [m[1].trim(), m[2].trim(), m[3].trim()];
    if (limbs.every(limb => { const wc = countWords(limb); return wc >= 1 && wc <= 4; })) {
      pairedTriads++;
    }
  }
  const tricolonCount = staccatoRuns + pairedTriads;
  if (tricolonCount >= HABIT.tricolon) {
    found.push({
      tell: 'tricolon',
      value: `${tricolonCount} three-part list(s)`,
      count: tricolonCount,
      detail: 'Break up repeated three-beat lists and staccato triads',
    });
  }

  // Advisory unverified claims
  const claimHits = new Map();
  const hasHashSeries = /(?<![\p{L}\p{N}])#\s*2(?![\p{L}\p{N}])/u.test(text);
  const recordClaim = (match, requireSourceCue, requireAwardCue) => {
    const key = match[0].toLowerCase().replace(/\s+/g, ' ').trim();
    if (allowed.has(key)) return;
    if (/^#\s*1$/.test(key)) {
      const before = text.slice(Math.max(0, match.index - 24), match.index);
      if (hasHashSeries || ENUMERATED_HASH_PREFIX_RE.test(before)) return;
    }
    const start = Math.max(0, match.index - 120);
    const end = Math.min(text.length, match.index + match[0].length + 120);
    const windowText = text.slice(start, end);
    if (requireAwardCue && AWARD_CUE_RE.test(windowText)) return;
    if (requireSourceCue && SOURCE_CUE_RE.test(windowText)) return;
    const hit = claimHits.get(key) ?? { count: 0, first: match };
    hit.count++;
    claimHits.set(key, hit);
  };
  for (const match of text.matchAll(SUPERLATIVE_CLAIM_RE)) {
    const isAward = /^award[\s-]+winning$/i.test(match[0]);
    recordClaim(match, false, isAward);
  }
  for (const match of text.matchAll(METRIC_CLAIM_RE)) {
    recordClaim(match, true, false);
  }
  for (const [key, hit] of claimHits) {
    found.push({
      tell: 'unverified-claim',
      value: `"${key}"`,
      count: hit.count,
      detail: `attribute this claim to a source or replace with a specific measured figure: …${context(text, hit.first.index, hit.first[0].length)}…`,
      advisory: true,
    });
  }

  return found;
}
