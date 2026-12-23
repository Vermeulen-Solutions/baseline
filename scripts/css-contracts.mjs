import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';
import { parseTemplate } from 'astro-eslint-parser';

const SCROLLED_SIZE_PROPERTY = /^(?:(?:padding|margin)(?:-(?:block|top|bottom)(?:-(?:start|end))?)?|gap|row-gap|font-size|line-height|(?:min-|max-)?(?:height|block-size)|border(?:-(?:top|bottom|block|block-start|block-end))?-width)$/;
export const LAYER_ORDER = 'theme, base, vendor, astro, components, utilities';

export function astroStyleInputs(source, file = 'component.astro') {
  const parsed = parseTemplate(source);
  const inputs = [];
  parsed.walk(parsed.result.ast, node => {
    if (node.type === 'JSXElement' && node.openingElement.name?.name === 'style' && node.closingElement) {
      const start = node.openingElement.end;
      inputs.push({ css: source.slice(start, node.closingElement.start), lineOffset: source.slice(0,start).split('\n').length - 1, file });
    }
  });
  return inputs;
}

export function inspectAuthorCSS(css, { file = 'stylesheet.css', lineOffset = 0 } = {}) {
  const issues = [];
  let root;
  const add = (node, message) => issues.push({ file, line: (node?.source?.start?.line || 1) + lineOffset, message });
  try { root = postcss.parse(css, { from:file }); }
  catch (error) { return [{ file, line:(error.line || 1) + lineOffset, message:error.reason || error.message }]; }
  root.walkAtRules('layer', node => {
    if (node.nodes && !node.params.trim()) add(node,'Anonymous author layers are not allowed. Use base or components.');
  });
  root.walkRules(rule => {
    const layers = [];
    for (let node = rule.parent; node; node = node.parent) {
      if (node.type !== 'atrule') continue;
      if (/^(?:-\w+-)?keyframes$/.test(node.name) || node.name === 'theme') return;
      if (node.name === 'layer') layers.unshift(node.params.trim());
    }
    const outer = layers[0]?.split('.')[0];
    if (!['base','components'].includes(outer) || layers.some(x=>!x)) add(rule,`Author selector must belong to base or components: ${rule.selector}`);
  });
  // A component class named like a Tailwind display or position utility also gets that utility wherever it
  // is used: a trial's `.contents` section collapsed to nothing (display: contents) with no warning.
  root.walkRules(rule => {
    for (const name of rule.selector.match(/\.(?:contents|hidden|invisible|collapse|static|fixed|absolute|relative|sticky|table|container|block|inline|flow-root|isolate)(?![\w-])/g) ?? []) {
      add(rule, `${name} is also a Tailwind utility that applies wherever the class is used (${name === '.contents' ? 'display: contents' : 'its display, position or visibility'}); give the component a name of its own: ${rule.selector}`);
    }
  });
  // The production CSS minifier folds `animation: x linear both` and `animation-timeline: view()` of one
  // rule into `animation: linear both x view()`, which browsers reject (the timeline is reset-only in the
  // shorthand): the animation name computes to none and the scroll-driven motion never runs on the
  // built site, while the unminified dev server shows it. Longhands survive minification.
  root.walkRules(rule => {
    const props = new Set();
    rule.each(node => { if (node.type === 'decl') props.add(node.prop.toLowerCase()); });
    if (props.has('animation') && props.has('animation-timeline')) add(rule, `animation shorthand with animation-timeline in one rule is folded by the minifier into a value browsers reject, so the motion never runs on the built site. Write animation-name, animation-timing-function and animation-fill-mode as longhands: ${rule.selector}`);
  });
  // The shell flips data-scrolled on a single scroll threshold. A size change keyed to it moves the
  // content below, scroll anchoring pulls scrollY back across the threshold and the state flips
  // every frame. Size belongs to [data-compact], which the shell sets with hysteresis.
  root.walkRules(/\[data-scrolled[\]=~|^\s]/, rule => {
    rule.each(node => {
      if (node.type === 'decl' && SCROLLED_SIZE_PROPERTY.test(node.prop)) add(node, `[data-scrolled] is paint-only; move ${node.prop} to [data-sticky-header][data-compact]: ${rule.selector}`);
    });
  });
  return issues;
}

/**
 * A sticky element only travels within its parent. A header nested in an element that carries
 * slot="header" sits in a wrapper exactly as tall as itself, so it can never stick. Bounded
 * source heuristic: lowercase wrapper elements only; components and <Fragment> are not inspected.
 */
export function inspectShellSlots(source, file = 'component.astro') {
  const issues = [];
  const text = source.replace(/<!--[\s\S]*?-->/g, comment => comment.replace(/[^\n]/g, ' '));
  for (const match of text.matchAll(/<([a-z][\w-]*)\b([^<>]*?\bslot\s*=\s*["']header["'][^<>]*)>/g)) {
    const [opening, name, attributes] = match;
    if (/(?<![\w-])data-sticky-header(?![\w-])/.test(attributes) || /\/\s*$/.test(attributes)) continue;
    const rest = text.slice(match.index + opening.length);
    let depth = 1, end = rest.length;
    for (const tag of rest.matchAll(new RegExp(`<(/?)${name}(?![\\w-])[^<>]*?(/?)>`, 'g'))) {
      if (tag[2]) continue;
      depth += tag[1] ? -1 : 1;
      if (depth === 0) { end = tag.index; break; }
    }
    if (/(?<![\w-])data-sticky-header(?![\w-])/.test(rest.slice(0, end))) issues.push({ file, line: text.slice(0, match.index).split('\n').length, message: `A sticky header inside <${name} slot="header"> cannot stick: the wrapper is only as tall as its content. Put slot="header" on the header or use <Fragment slot="header">.` });
  }
  return issues;
}

export function inspectSourceTree(rootDir = process.cwd(), roots = ['src','profiles/static/project/src']) {
  const issues = [], files = new Set();
  const visit = filename => {
    if (!fs.existsSync(filename)) return;
    if (fs.lstatSync(filename).isSymbolicLink()) { issues.push({file:filename,line:1,message:'Linked source inputs require explicit review.'}); return; }
    if (fs.statSync(filename).isDirectory()) { for (const name of fs.readdirSync(filename)) visit(path.join(filename,name)); return; }
    if (!/\.(?:astro|css)$/.test(filename) || files.has(filename)) return;
    files.add(filename);
    const file = path.relative(rootDir,filename).replaceAll('\\','/');
    const source = fs.readFileSync(filename,'utf8');
    try {
      if (filename.endsWith('.astro')) issues.push(...inspectShellSlots(source, file));
      const inputs = filename.endsWith('.css') ? [{css:source,file}] : astroStyleInputs(source,file);
      for (const input of inputs) {
        issues.push(...inspectAuthorCSS(input.css,input));
        postcss.parse(input.css).walkAtRules('import',rule=>{
          const imported = rule.params.match(/^(?:url\(\s*)?["']([^"']+)["']/)?.[1];
          if (imported?.startsWith('.')) {
            const target=path.resolve(path.dirname(filename),imported);
            if(!fs.existsSync(target))issues.push({file,line:(rule.source.start.line)+(input.lineOffset || 0),message:'Missing local author import: '+imported});
            else visit(target);
          }
        });
      }
    } catch(error) { issues.push({file,line:error.lineNumber || 1,message:error.message}); }
  };
  for (const dir of roots) visit(path.resolve(rootDir,dir));
  return { files:files.size, issues };
}

export function analyzeFlow(css) {
  let root;
  try { root = postcss.parse(css); } catch { return { verified:false, flowRuleCount:0, flowDuplicateMarginGuard:false }; }
  let count=0, twoSided=false, unknownEdges=false;
  const requiredMedia=new Set(), guardedMedia=new Set();
  root.walkRules(rule=>{
    let ast;
    try { ast=selectorParser().astSync(rule.selector); } catch { return; }
    const declarations=(rule.nodes || []).filter(n=>n.type==='decl');
    let generic=false, ownsFlow=false;
    const ownedMedia=new Set();
    for(const selector of ast.nodes) {
      const tokens=[];
      const collect=node=>{
        if(node.type==='pseudo' && [':not',':has'].includes(node.value))return;
        if(node.nodes)node.nodes.forEach(collect);else tokens.push(node);
      };
      collect(selector);
      const anchor=tokens.findIndex(n=>n.type==='class' && n.value==='flow' || n.type==='attribute' && n.attribute==='data-flow');
      const child=tokens.findIndex((n,i)=>i>anchor && n.type==='combinator' && n.value.trim()==='>');
      if(anchor<0)continue;
      // A class on the target or inside :not/:has is not a flow-owning ancestor.
      if(tokens.slice(0,anchor).some(n=>n.type==='combinator' && ['>','+','~'].includes(n.value.trim())))continue;
      ownsFlow=true;
      tokens.filter(n=>n.type==='tag' && ['img','figure','table','blockquote'].includes(n.value)).forEach(n=>ownedMedia.add(n.value));
      const adjacent=tokens.findIndex((n,i)=>i>child && n.type==='combinator' && ['+','~'].includes(n.value.trim()));
      if(child<0 || adjacent<0)continue;
      let hidden=0;selector.walkAttributes(n=>{if(n.attribute==='hidden')hidden++;});
      const universal=tokens.filter(n=>n.type==='universal').length;
      const tags=tokens.filter(n=>n.type==='tag');
      if(tags.length===0 && (universal>=2 || hidden>=2) && declarations.some(n=>['margin-block-start','margin-top'].includes(n.prop))) {
        generic=true;
        // Count historical physical-margin definitions for drift diagnostics,
        // but do not certify their writing-mode/edge behavior as logical flow.
        if(declarations.some(n=>n.prop==='margin-top'))unknownEdges=true;
      }
      const media=tokens.slice(child+1,adjacent).filter(n=>n.type==='tag' && ['img','figure','table','blockquote'].includes(n.value));
      if(tokens.slice(adjacent+1).some(n=>n.type==='universal') && declarations.some(n=>['margin-block-start','margin-block-end'].includes(n.prop) && /^0(?:px|rem|em)?$/.test(n.value.trim())))media.forEach(n=>guardedMedia.add(n.value));
    }
    if(generic)count++;
    if(ownsFlow && declarations.some(n=>['margin-block','margin-block-end','margin'].includes(n.prop) && !/^0(?:px)?$/.test(n.value.trim()))) {
      twoSided=true;if(!ownedMedia.size)unknownEdges=true;
      ownedMedia.forEach(tag=>requiredMedia.add(tag));
    }
  });
  const guard=twoSided && !unknownEdges && [...requiredMedia].every(tag=>guardedMedia.has(tag));
  return { verified:count>0 && !unknownEdges, flowRuleCount:count, flowDuplicateMarginGuard:!unknownEdges && (guard || (!twoSided && count===1)) };
}

// Token guardrails (advisory). Agents reach for Tailwind's default vocabulary and raw values when a
// named token would do; these findings point at each one. A preceding comment containing
// "token-exempt: <reason>" (CSS) or a "token-exempt: <reason>" note on the same or previous line
// (markup) records a reviewed exception.
const PALETTE = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const COLOR_UTILITY = '(?:bg|text|border(?:-[xytrblse])?|ring|ring-offset|outline|fill|stroke|from|via|to|decoration|divide|placeholder|shadow|accent|caret)';
export const GUARDRAIL_CLASS_RULES = [
  { id: 'default-palette', re: new RegExp(`^${COLOR_UTILITY}-(?:${PALETTE})-\\d{2,3}(?:\\/\\d+)?$`), hint: 'Tailwind default palette; use a semantic colour (bg-surface, text-muted, border-border) or data-surface' },
  { id: 'default-palette', re: new RegExp(`^${COLOR_UTILITY}-(?:white|black)(?:\\/\\d+)?$`), hint: 'raw white/black; use a semantic colour token or data-surface' },
  { id: 'default-text-size', re: /^text-(?:xs|sm|base|lg|xl|[2-9]xl)$/, hint: 'Tailwind default type size; use text-body or text-step-*' },
  { id: 'default-radius', re: /^rounded(?:-[trblse]{1,2})?-(?:xs|sm|md|lg|xl|2xl|3xl|4xl)$/, hint: 'Tailwind default radius; use rounded-control or rounded-card' },
  { id: 'default-shadow', re: /^shadow-(?:2xs|xs|xl|2xl)$/, hint: 'Tailwind default shadow; use shadow-sm, shadow-md or shadow-lg (Baseline tokens)' },
  { id: 'numeric-spacing', re: /^(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|start|end)-(?:[1-9]\d*(?:\.5)?|0\.5)$/, hint: 'numeric spacing multiplier; use a token utility (p-s, gap-content, py-section, gap-m)' },
  { id: 'arbitrary-value', re: /^[a-z][a-z0-9-]*-\[[^\]]+\]$|^\[[^\]]+\]$/, hint: 'arbitrary value; name it as a token or a component rule' },
  { id: 'registry-alias', re: /^(?:bg|text|border|ring|outline)-(?:background|foreground|primary(?:-foreground)?|secondary(?:-foreground)?|muted-foreground|accent(?:-foreground)?|card(?:-foreground)?|popover(?:-foreground)?|input|destructive(?:-foreground)?)$/, hint: 'registry (shadcn-style) alias vocabulary; transmute to Baseline tokens before promoting the component (src/styles/registry-aliases.css is for quarantine only)' },
];
const GAP_NAMES = new Set(['none', 'content', 'grid', 'container', 'section', 'section-m', '3xs', '2xs', 'xs', 's', 'm', 'l', 'xl', '2xl', '3xl', '3xs-2xs', '2xs-xs', 'xs-s', 's-m', 'm-l', 'l-xl', 'xl-2xl', '2xl-3xl', 's-l', 'l-2xl', 'xl-3xl']);
const SPACING_PROPERTY = /^(?:padding|margin|gap|row-gap|column-gap|inset|top|right|bottom|left)(?:-(?:block|inline|top|right|bottom|left)(?:-(?:start|end))?)?$/;
const COLOR_LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(\s*(?!from\b)/i;
const EXEMPT = /token-exempt:\s*\S/;
// A line-height or letter-spacing given as one fixed length (24px, 1.5rem). A calc() that adds to 1em is not one.
const FIXED_LENGTH = /^-?\d*\.?\d+(?:px|rem)$/;
// A selector that names the p element itself: `p`, `.prose p`, `article > p:first-child`. Not `.p-card` or `#top`.
const PARAGRAPH_SELECTOR = /(?:^|[\s>+~,(])p(?=$|[\s.:#[>+~,)])/;
const SCALE_ZERO_VALUE = /\bscale(?:3d)?\(\s*0(?:(?:\s*,\s*0(?:[a-z%]*)?){1,2})?\s*\)/i;
const SCALING_SURFACE_SELECTOR = /(?:\[popover|popover|tooltip|dropdown|combobox|listbox|dialog|\bmenu\b)/i;
const ENTRANCE_KEYFRAME_NAME = /(?:enter|entrance|reveal|open|pop|show|appear|mount|zoom|grow|expand|fade|rise|slide|dialog|menu|popover|tooltip|modal|drawer)/i;
const EXIT_KEYFRAME_NAME = /(?:exit|out|close|hide|leave|dismiss|shrink|collapse)/i;
const CURSOR_KEYWORDS = new Set(['auto', 'default', 'none', 'context-menu', 'help', 'pointer', 'progress', 'wait', 'cell', 'crosshair', 'text', 'vertical-text', 'alias', 'copy', 'move', 'no-drop', 'not-allowed', 'grab', 'grabbing', 'e-resize', 'n-resize', 'ne-resize', 'nw-resize', 's-resize', 'se-resize', 'sw-resize', 'w-resize', 'ew-resize', 'ns-resize', 'nesw-resize', 'nwse-resize', 'col-resize', 'row-resize', 'all-scroll', 'zoom-in', 'zoom-out']);
const HEIGHT_TRANSITION_RE = /(?:^|[\s,])(max-height|max-block-size|height|block-size)(?=$|[\s,])/;
const BACKDROP_TRANSITION_RE = /(?:^|[\s,])(?:-webkit-)?backdrop-filter(?=$|[\s,])/;

function hasScaleTransform(decl) {
  if (decl.prop === 'scale') {
    const v = decl.value.trim().toLowerCase();
    return v !== 'none' && v !== '1' && !/^1\s+1(?:\s+1)?$/.test(v);
  }
  if (decl.prop === 'transform') {
    const matches = [...decl.value.matchAll(/\bscale(?:3d|[XY])?\(([^)]+)\)/gi)];
    return matches.some(m => !/^\s*1(?:\s*,\s*1){0,2}\s*$/.test(m[1]));
  }
  return false;
}

function isInsideFineHoverMedia(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === 'atrule' && p.name === 'media') {
      const params = p.params.toLowerCase();
      if (/\bhover\s*:\s*hover\b/.test(params) && /\bpointer\s*:\s*fine\b/.test(params)) return true;
    }
  }
  return false;
}

function isInsideStartingStyle(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === 'atrule' && p.name === 'starting-style') return true;
  }
  return false;
}

function baseSelectorOf(sel) {
  return String(sel || '')
    .replace(/:(?:hover|focus(?:-visible|-within)?|active|open|popover-open|closed|disabled|checked|target|not\([^)]*\))/gi, '')
    .replace(/\[(?:open|data-[\w-]+(?:=[^\]]*)?)\]/gi, '')
    .trim();
}

/** Class names of one class attribute value or class:list expression, without variants or !. */
export function classTokens(text) {
  return String(text).split(/\s+/).filter(Boolean).map(name => name.replace(/^!|!$/g, '').split(':').pop().replace(/^-/, ''));
}

function rawClassTokens(text) {
  return String(text).split(/\s+/).filter(Boolean).map(name => name.replace(/^!|!$/g, ''));
}

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr', 'Fragment']);

/** Scans Astro template markup to flag nested `<Card>` or `.card` elements (ignoring frontmatter, style, script and comments). */
function inspectNestedCardMarkup(source, file, exempt) {
  const findings = [];
  const text = String(source);
  const lineAt = pos => text.slice(0, pos).split('\n').length - 1;
  let i = 0;
  // Skip Astro frontmatter at top of file.
  if (text.startsWith('---')) {
    const close = text.indexOf('\n---', 3);
    if (close !== -1) i = close + 4;
  }
  const stack = [];
  let cardDepth = 0;

  const isCardTag = (tag, attrs) => {
    if (tag === 'Card') return true;
    for (const match of attrs.matchAll(/\bclass(?::list)?=(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/g)) {
      const values = match[3] !== undefined ? [...match[3].matchAll(/(["'`])((?:(?!\1).)*)\1/g)].map(m => m[2]) : [match[1] ?? match[2]];
      if (values.flatMap(rawClassTokens).includes('card')) return true;
    }
    return false;
  };

  while (i < text.length) {
    if (text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4);
      i = end === -1 ? text.length : end + 3;
      continue;
    }
    if (text.startsWith('{/*', i)) {
      const end = text.indexOf('*/}', i + 3);
      i = end === -1 ? text.length : end + 3;
      continue;
    }
    if (text[i] !== '<') { i++; continue; }

    // Closing tag </Tag>
    const closeMatch = text.slice(i).match(/^<\/([A-Za-z][\w.-]*)\s*>/);
    if (closeMatch) {
      const tag = closeMatch[1];
      for (let s = stack.length - 1; s >= 0; s--) {
        if (stack[s].tag === tag) {
          const popped = stack.splice(s);
          for (const item of popped) if (item.isCard) cardDepth--;
          break;
        }
      }
      i += closeMatch[0].length;
      continue;
    }

    const openStart = text.slice(i).match(/^<([A-Za-z][\w.-]*)(?=[\s/>])/);
    if (!openStart) { i++; continue; }
    const tag = openStart[1];
    let j = i + openStart[0].length;
    let quote = '', brace = 0;
    while (j < text.length) {
      const ch = text[j];
      if (quote) { if (ch === '\\') j++; else if (ch === quote) quote = ''; j++; continue; }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '{') brace++;
      else if (ch === '}' && brace > 0) brace--;
      else if (ch === '>' && brace === 0) break;
      j++;
    }
    if (j >= text.length) break;

    const attrs = text.slice(i + openStart[0].length, j);
    const selfClosing = /\/\s*$/.test(attrs) || VOID_TAGS.has(tag.toLowerCase());
    const lowerTag = tag.toLowerCase();

    if (!selfClosing && (lowerTag === 'style' || lowerTag === 'script')) {
      const endTag = text.toLowerCase().indexOf(`</${lowerTag}>`, j + 1);
      i = endTag === -1 ? text.length : endTag + lowerTag.length + 3;
      continue;
    }

    const card = isCardTag(tag, attrs);
    const lineIndex = lineAt(i);
    if (card && cardDepth >= 1 && !exempt(lineIndex)) {
      findings.push({
        file,
        line: lineIndex + 1,
        rule: 'nested-card-border',
        message: `<${tag === 'Card' ? 'Card' : `${tag} class="...card..."`}> nested inside another card; use a borderless layout container or subtle divider instead of stacking bordered cards`,
      });
    }
    if (!selfClosing) {
      stack.push({ tag, isCard: card });
      if (card) cardDepth++;
    }
    i = j + 1;
  }
  return findings;
}

/** Advisory findings for utility classes and gap props in Astro markup. */
export function inspectMarkupGuardrails(source, file = 'component.astro') {
  const findings = [];
  const lines = String(source).split('\n');
  const exempt = index => EXEMPT.test(lines[index] || '') || EXEMPT.test(lines[index - 1] || '');
  lines.forEach((line, index) => {
    if (exempt(index)) return;
    for (const match of line.matchAll(/\bclass(?::list)?=(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/g)) {
      const values = match[3] !== undefined ? [...match[3].matchAll(/(["'`])((?:(?!\1).)*)\1/g)].map(m => m[2]) : [match[1] ?? match[2]];
      const tokens = values.flatMap(classTokens);
      for (const name of tokens) {
        const rule = GUARDRAIL_CLASS_RULES.find(candidate => candidate.re.test(name));
        if (rule) findings.push({ file, line: index + 1, rule: rule.id, message: `${name}: ${rule.hint}` });
      }
      const raw = values.flatMap(rawClassTokens);
      const rawSet = new Set(raw);
      const hasAlphaMuted = raw.some(t => /^text-muted\/(?:[1-9]\d?)$/.test(t));
      const hasDoubleOpacity = rawSet.has('text-muted') && raw.some(t => /^opacity-(?:[1-9]\d?)$/.test(t));
      if (hasAlphaMuted || hasDoubleOpacity) {
        findings.push({ file, line: index + 1, rule: 'double-dimming', message: 'stacking opacity on text-muted reduces contrast below verified token pairs; adjust --color-muted or use --color-subtle / .text-subtle instead' });
      }
      const hasOutlineNone = raw.some(t => /^(?:focus(?:-visible)?:)?outline-(?:none|0)$/.test(t));
      const hasFocusRecovery = raw.some(t => /(?:^|:)focus-visible:(?:outline(?!-(?:none|0)\b)|ring(?!-(?:0|none)\b))/.test(t) || /(?:^|:)focus:ring(?!-(?:0|none)\b)/.test(t) || t === 'focus-parent');
      if (hasOutlineNone && !hasFocusRecovery) {
        findings.push({ file, line: index + 1, rule: 'unguarded-outline-none', message: 'outline removal without a paired :focus-visible outline/ring recovery hides keyboard focus' });
      }
      if (rawSet.has('bg-action') && (rawSet.has('text-text') || rawSet.has('text-muted')) && !rawSet.has('text-on-action')) {
        findings.push({ file, line: index + 1, rule: 'polarity-mismatch', message: 'bg-action paired with text-text or text-muted instead of text-on-action; use text-on-action on solid action surfaces' });
      }
    }
    for (const match of line.matchAll(/<(Section|Container|Grid)\b[^>]*?\sgap=(?:"([^"]*)"|'([^']*)')/g)) {
      const value = (match[2] ?? match[3]).trim();
      if (value && !GAP_NAMES.has(value) && !/^var\(--(?:spacing|layout)-[a-z0-9-]+\)$/.test(value)) findings.push({ file, line: index + 1, rule: 'raw-gap', message: `<${match[1]} gap="${value}">: use a token name (content, grid, s, m …)` });
    }
  });
  findings.push(...inspectNestedCardMarkup(source, file, exempt));
  return findings;
}

/** Removes var() and url() groups so fallbacks and data URIs are not read as raw values. */
function stripGroups(value) {
  let out = '', depth = 0;
  for (let i = 0; i < value.length; i++) {
    if (depth === 0 && /^(?:var|url)\(/i.test(value.slice(i, i + 4))) { depth = 1; i += value[i + 3] === '(' ? 3 : 2; continue; }
    if (depth) { if (value[i] === '(') depth++; else if (value[i] === ')') depth--; continue; }
    out += value[i];
  }
  return out;
}

/**
 * Advisory findings for raw colour, spacing and z-index values in author CSS. Spacing below 1rem
 * (16px) is the compact scale for control internals and is not reported. Custom property
 * declarations are where raw values belong (token definitions), so they are skipped, as is @theme.
 */
export function inspectCssGuardrails(css, { file = 'stylesheet.css', lineOffset = 0 } = {}) {
  const findings = [];
  let root;
  try { root = postcss.parse(css, { from: file }); } catch { return findings; }
  const inSkippedAtRule = node => {
    for (let p = node.parent; p; p = p.parent) if (p.type === 'atrule' && (p.name === 'theme' || /keyframes$/.test(p.name))) return true;
    return false;
  };
  const isDeclExempt = decl => { const prev = decl.prev(); return prev?.type === 'comment' && EXEMPT.test(prev.text); };
  const hasVisibleFocusRecovery = decls => decls.some(d =>
    (d.prop === 'box-shadow' && !/^(?:none|initial|unset)$/i.test(d.value.trim()))
    || (d.prop === 'outline' && !/^(?:none|0(?:px|rem|em)?)$/i.test(d.value.trim()))
    || (d.prop === 'outline-style' && !/^(?:none|hidden)$/i.test(d.value.trim())),
  );

  // Collect :focus-visible and :has(:focus-visible) recovery rules so outline: none overrides on base or parent-focus targets are not flagged.
  const focusVisibleRecoveryBases = new Set();
  const hasFocusParentSelectors = [];
  const transformOriginBases = new Set();
  const allowDiscreteBases = new Set();
  const glassBases = new Set();
  let hasInterpolateSize = false;
  let hasGrabbingCursor = false;
  const grabCursorDecls = [];
  const backdropRules = [];

  root.walkDecls(decl => {
    if (decl.prop === 'interpolate-size' && /\ballow-keywords\b/i.test(decl.value)) hasInterpolateSize = true;
    if (decl.prop === 'cursor' && /\bgrabbing\b/i.test(decl.value)) hasGrabbingCursor = true;
  });

  // Check entrance keyframes for scale(0) starts and animated backdrop-filter.
  root.walkAtRules(/^(?:-\w+-)?keyframes$/i, atRule => {
    const name = atRule.params.trim();
    const isEntrance = ENTRANCE_KEYFRAME_NAME.test(name) && !EXIT_KEYFRAME_NAME.test(name);
    atRule.walkRules(kfRule => {
      const isStartStop = /\b(?:from|0%)\b/i.test(kfRule.selector);
      kfRule.each(decl => {
        if (decl.type !== 'decl' || isDeclExempt(decl)) return;
        const at = { file, line: (decl.source?.start?.line || 1) + lineOffset };
        if (isEntrance && isStartStop) {
          const isZeroScale = (decl.prop === 'scale' && /^0(?:\s+0(?:\s+0)?)?$/.test(decl.value.trim()))
            || (decl.prop === 'transform' && SCALE_ZERO_VALUE.test(decl.value));
          if (isZeroScale) findings.push({ ...at, rule: 'scale-zero-entrance', message: `@keyframes ${name} starts from ${decl.prop}: ${decl.value.trim()}; start from scale(0.95)–scale(0.97) with opacity: 0 instead of 0` });
        }
        if (/^(?:-webkit-)?backdrop-filter$/i.test(decl.prop)) {
          findings.push({ ...at, rule: 'animated-backdrop-filter', message: `@keyframes ${name} animates ${decl.prop}; keep backdrop-filter static and animate opacity or transform instead` });
        }
      });
    });
  });

  root.walkRules(rule => {
    if (inSkippedAtRule(rule)) return;
    const decls = (rule.nodes || []).filter(n => n.type === 'decl');
    if (decls.some(d => d.prop === 'transform-origin')) {
      for (const sel of rule.selector.split(',').map(s => baseSelectorOf(s))) if (sel) transformOriginBases.add(sel);
    }
    if (decls.some(d => (d.prop === 'transition-behavior' && /\ballow-discrete\b/i.test(d.value)) || (d.prop === 'transition' && /\ballow-discrete\b/i.test(d.value)))) {
      for (const sel of rule.selector.split(',').map(s => baseSelectorOf(s))) if (sel) allowDiscreteBases.add(sel);
    }
    if (decls.some(d => /^(?:-webkit-)?backdrop-filter$/i.test(d.prop) && !/^none$/i.test(d.value.trim()))) {
      for (const sel of rule.selector.split(',').map(s => s.trim())) {
        if (sel) glassBases.add(baseSelectorOf(sel));
      }
      backdropRules.push(rule);
    }
    if (!hasVisibleFocusRecovery(decls)) return;
    for (const sel of rule.selector.split(',').map(s => s.trim())) {
      if (sel.includes(':has(:focus-visible)')) hasFocusParentSelectors.push(sel);
      if (sel.includes(':focus-visible')) focusVisibleRecoveryBases.add(sel.replace(/:focus-visible\b/g, ''));
    }
  });

  // Check @starting-style blocks for scale(0) starts and missing allow-discrete on discrete transitions.
  root.walkAtRules('starting-style', atRule => {
    atRule.each(child => {
      if (child.type !== 'decl' || isDeclExempt(child)) return;
      const isZeroScale = (child.prop === 'scale' && /^0(?:\s+0(?:\s+0)?)?$/.test(child.value.trim()))
        || (child.prop === 'transform' && SCALE_ZERO_VALUE.test(child.value));
      if (isZeroScale) {
        findings.push({
          file,
          line: (child.source?.start?.line || 1) + lineOffset,
          rule: 'scale-zero-entrance',
          message: `${child.prop}: ${child.value.trim()} inside @starting-style; start from scale(0.95)–scale(0.97) with opacity: 0`,
        });
      }
    });
    if (isDeclExempt(atRule)) return;
    const parentRule = atRule.parent?.type === 'rule' ? atRule.parent : null;
    if (!parentRule) return;
    const parentDecls = (parentRule.nodes || []).filter(n => n.type === 'decl');
    const transitions = parentDecls.filter(d => d.prop === 'transition' || d.prop === 'transition-property');
    const touchesDiscrete = transitions.some(d => /(?:^|[\s,])(?:display|overlay)(?=$|[\s,])/.test(d.value));
    const isTopLayer = /(?:dialog|\[popover)/i.test(parentRule.selector);
    if (!touchesDiscrete && !isTopLayer) return;
    const hasAllowDiscreteLocal = parentDecls.some(d => (d.prop === 'transition-behavior' && /\ballow-discrete\b/i.test(d.value)) || (d.prop === 'transition' && /\ballow-discrete\b/i.test(d.value)));
    const bases = parentRule.selector.split(',').map(s => baseSelectorOf(s));
    const hasAllowDiscreteRule = hasAllowDiscreteLocal || bases.some(b => allowDiscreteBases.has(b));
    if (!hasAllowDiscreteRule && transitions.length) {
      findings.push({
        file,
        line: (atRule.source?.start?.line || 1) + lineOffset,
        rule: 'starting-style-discrete',
        message: `@starting-style on ${parentRule.selector.slice(0, 60)} transitions without allow-discrete; add allow-discrete to display/overlay transitions so exit choreography stays visible`,
      });
    }
  });

  // Report nested backdrop-filter rules (glass-on-glass).
  for (const rule of backdropRules) {
    const decl = (rule.nodes || []).find(n => n.type === 'decl' && /^(?:-webkit-)?backdrop-filter$/i.test(n.prop) && !/^none$/i.test(n.value.trim()));
    if (!decl || isDeclExempt(decl)) continue;
    const parts = rule.selector.split(',').map(s => baseSelectorOf(s)).filter(Boolean);
    const nested = parts.find(part => {
      for (const base of glassBases) {
        if (!base || base === part) continue;
        if (part.startsWith(base + ' ') || part.startsWith(base + '>') || part.startsWith(base + ' >')) return true;
      }
      return false;
    });
    if (nested) {
      findings.push({
        file,
        line: (decl.source?.start?.line || 1) + lineOffset,
        rule: 'glass-on-glass',
        message: `${rule.selector.slice(0, 60)}: nested backdrop-filter inside another blurred surface flattens depth and compounds GPU blur cost`,
      });
    }
  }

  root.walkRules(rule => {
    if (inSkippedAtRule(rule)) return;
    const decls = (rule.nodes || []).filter(n => n.type === 'decl');
    const ruleBasePos = { file, line: (rule.source?.start?.line || 1) + lineOffset };
    const selector = rule.selector || '';

    // Rule-level contrast/polarity guardrails
    const mutedColor = decls.find(d => d.prop === 'color' && !isDeclExempt(d) && /var\(\s*--color-muted\b/.test(d.value));
    const dimOpacity = decls.find(d => d.prop === 'opacity' && !isDeclExempt(d) && /^0?\.\d+$/.test(d.value.trim()) && Number(d.value.trim()) > 0 && Number(d.value.trim()) < 1);
    if (mutedColor && dimOpacity && !/:disabled|\[aria-disabled/i.test(selector)) {
      const line = (dimOpacity.source?.start?.line || 1) + lineOffset;
      findings.push({ file, line, rule: 'double-dimming', message: `${selector.slice(0, 60)}: opacity ${dimOpacity.value} stacked on var(--color-muted) reduces contrast below verified token pairs` });
    }

    const solidActionBg = decls.find(d => (d.prop === 'background' || d.prop === 'background-color') && !isDeclExempt(d) && /^var\(\s*--color-action\s*\)$/.test(d.value.trim()));
    const bodyTextOnAction = decls.find(d => d.prop === 'color' && !isDeclExempt(d) && /^var\(\s*--color-(?:text|muted)\s*\)$/.test(d.value.trim()));
    if (solidActionBg && bodyTextOnAction) {
      const line = (bodyTextOnAction.source?.start?.line || ruleBasePos.line) + lineOffset;
      findings.push({ file, line, rule: 'polarity-mismatch', message: `${selector.slice(0, 60)}: var(--color-action) paired with ${bodyTextOnAction.value.trim()}; use var(--color-on-action)` });
    }

    const ruleRecoversFocus = decls.some(d => d.prop === 'box-shadow' && !/^(?:none|initial|unset)$/i.test(d.value.trim()));
    const selectorParts = selector.split(',').map(s => s.trim());
    const selectorHasRecovery = selectorParts.some(part =>
      focusVisibleRecoveryBases.has(part.replace(/:focus-visible\b/g, '').replace(/:focus\b/g, ''))
      || hasFocusParentSelectors.some(parent => part === parent || part.startsWith(parent + ' ') || part.startsWith(parent + '>') || part.startsWith(parent + '~') || part.startsWith(parent + '+')),
    );
    const hasLocalOrigin = decls.some(d => d.prop === 'transform-origin');
    const isScalingSurface = SCALING_SURFACE_SELECTOR.test(selector) && !/::(?:backdrop|before|after)\b/i.test(selector);
    const baseHasOrigin = hasLocalOrigin || selectorParts.some(part => transformOriginBases.has(baseSelectorOf(part)));

    for (const decl of decls) {
      if (decl.prop.startsWith('--')) continue;
      if (isDeclExempt(decl)) continue;
      const value = stripGroups(decl.value);
      const at = { file, line: (decl.source?.start?.line || 1) + lineOffset };
      // Mask gradients use black and transparent as alpha, not as colour.
      if (!decl.prop.includes('mask') && COLOR_LITERAL.test(value)) findings.push({ ...at, rule: 'raw-color', message: `${decl.prop}: ${decl.value.slice(0, 60)}; use a colour token` });
      if (SPACING_PROPERTY.test(decl.prop)) {
        const raw = [...value.matchAll(/(?<![\w.-])(\d*\.?\d+)(px|rem)\b/g)].filter(([, number, unit]) => Number(number) >= (unit === 'px' ? 16 : 1));
        if (raw.length) findings.push({ ...at, rule: 'raw-spacing', message: `${decl.prop}: ${decl.value.slice(0, 60)}; use a spacing token (--spacing-s, --spacing-content …)` });
      }
      if (decl.prop === 'z-index' && /^-?\d+$/.test(decl.value.trim()) && decl.value.trim() !== '0') findings.push({ ...at, rule: 'raw-z-index', message: `z-index: ${decl.value}; use a layering token (--z-layer-1, --z-layer-2, --z-raised, --z-sticky …)` });
      // Three habits the guidance names and nothing checked (astro-site-design/references/interaction-motion.md,
      // docs/design-framework.md). They are not token rules, but they are read from the same declarations.
      if ((decl.prop === 'transition' || decl.prop === 'transition-property') && /(?:^|,)\s*all(?![\w-])/.test(value)) findings.push({ ...at, rule: 'transition-all', message: `${decl.prop}: ${decl.value.slice(0, 60)}; name the properties that change, so a later change to another property does not start animating` });
      if ((decl.prop === 'line-height' || decl.prop === 'letter-spacing') && FIXED_LENGTH.test(value.trim()) && parseFloat(value) !== 0) findings.push({ ...at, rule: 'fixed-text-metric', message: `${decl.prop}: ${decl.value}; ${decl.prop === 'line-height' ? 'use a unitless value, so it follows the font size' : 'use em, so the tracking follows the font size'}` });
      if ((decl.prop === 'text-wrap' || decl.prop === 'text-wrap-style') && /\bbalance\b/.test(value) && PARAGRAPH_SELECTOR.test(decl.parent?.selector ?? '')) findings.push({ ...at, rule: 'balance-on-paragraph', message: `${decl.prop}: balance on a paragraph; use pretty: balance is for headings and short lines, and browsers stop balancing after a few lines` });
      if (((decl.prop === 'outline' && /^(?:none|0(?:px|rem|em)?)$/i.test(value.trim())) || (decl.prop === 'outline-style' && /^none$/i.test(value.trim()))) && !ruleRecoversFocus && !selectorHasRecovery) {
        findings.push({ ...at, rule: 'unguarded-outline-none', message: `${decl.prop}: ${decl.value.trim()} without a paired :focus-visible recovery hides keyboard focus` });
      }
      // Advisory motion, surface, and cursor guardrails.
      if (isInsideStartingStyle(decl) || /@starting-style/.test(selector)) {
        const isZeroScale = (decl.prop === 'scale' && /^0(?:\s+0(?:\s+0)?)?$/.test(decl.value.trim()))
          || (decl.prop === 'transform' && SCALE_ZERO_VALUE.test(decl.value));
        if (isZeroScale) findings.push({ ...at, rule: 'scale-zero-entrance', message: `${decl.prop}: ${decl.value.trim()} inside @starting-style; start from scale(0.95)–scale(0.97) with opacity: 0` });
      }
      if (isScalingSurface && hasScaleTransform(decl) && !baseHasOrigin) {
        findings.push({ ...at, rule: 'missing-transform-origin', message: `${selector.slice(0, 60)} scales without transform-origin; set transform-origin toward the trigger (or center for centered dialogs)` });
      }
      if (decl.prop === 'transition' || decl.prop === 'transition-property') {
        const match = value.match(HEIGHT_TRANSITION_RE);
        if (match && (/^max-/.test(match[1]) || !hasInterpolateSize)) {
          findings.push({ ...at, rule: 'height-transition', message: `${decl.prop} animates ${match[1]}; prefer grid-template-rows: 0fr -> 1fr (or interpolate-size: allow-keywords for native height) instead of max-height or unassisted height transitions` });
        }
        if (BACKDROP_TRANSITION_RE.test(value)) {
          findings.push({ ...at, rule: 'animated-backdrop-filter', message: `${decl.prop} animates backdrop-filter; keep blur static and animate opacity or transform instead` });
        }
      }
      if (decl.prop === 'font-weight' && !/::(?:before|after)\b/i.test(selector) && /:(?:hover|focus|focus-visible|focus-within|active)\b|\[aria-current(?:=(?!["']?false["']?\])[^\]]+)?\]|\[aria-(?:selected|pressed)=["']?true["']?\]|\[data-(?:active|selected)(?:=["']?true["']?)?\]|\[data-state=["']?(?:active|selected)["']?\]/i.test(selector)) {
        findings.push({ ...at, rule: 'font-weight-state-shift', message: `${selector.slice(0, 60)} changes font-weight on hover/selection, shifting sibling layout; style active/hover states with colour, underline, background, or variable-font GRAD instead` });
      }
      if (decl.prop === 'cursor') {
        if (/^\s*none\s*$/i.test(decl.value) && !isInsideFineHoverMedia(decl)) {
          findings.push({ ...at, rule: 'cursor-none-ungated', message: 'cursor: none outside @media (hover: hover) and (pointer: fine) hides the pointer unexpectedly on touch or coarse inputs' });
        }
        if (/url\(/i.test(decl.value)) {
          const stripped = stripGroups(decl.value);
          const tail = stripped.split(',').pop()?.trim().toLowerCase() ?? '';
          if (!CURSOR_KEYWORDS.has(tail)) {
            findings.push({ ...at, rule: 'cursor-url-no-fallback', message: `cursor: ${decl.value.slice(0, 60)} is missing a trailing keyword fallback (e.g. auto or pointer)` });
          }
        }
        if (/\bgrab\b/i.test(decl.value)) grabCursorDecls.push({ at, selector });
      }
    }
  });
  if (!hasGrabbingCursor) {
    for (const { at, selector } of grabCursorDecls) {
      findings.push({ ...at, rule: 'cursor-grab-no-grabbing', message: `${selector.slice(0, 60)} sets cursor: grab without a matching cursor: grabbing rule for active drag feedback` });
    }
  }
  return findings;
}

// Closed token scales. A var() naming a member nobody defines is a typo or a retired name: it
// silently falls back (or resolves to Tailwind's default theme, which is not Baseline's vocabulary),
// so the component drifts from the theme without any error.
export const SCALE_TOKEN_PREFIXES = ['duration', 'ease', 'radius', 'shadow', 'z', 'focus-ring'];
// Documented site override hooks: deliberately undefined in the starter and always read with a
// fallback (docs/design-framework.md). Add a name here only together with its documentation.
export const SCALE_TOKEN_HOOKS = new Set(['--duration-normal']);
const SCALE_REFERENCE = new RegExp(String.raw`var\(\s*(--(?:${SCALE_TOKEN_PREFIXES.join('|')})-[\w-]+)`, 'g');

/** Custom property names declared anywhere in the given texts (CSS, style blocks, inline styles, scripts). */
export function definedCustomProperties(texts) {
  const names = new Set();
  for (const text of texts) {
    for (const match of String(text).matchAll(/(--[\w-]+)\s*:/g)) names.add(match[1]);
    for (const match of String(text).matchAll(/setProperty\(\s*['"`](--[\w-]+)/g)) names.add(match[1]);
  }
  return names;
}

/** Advisory findings for var() references to scale tokens (duration, ease, radius …) that are never defined. */
export function inspectTokenReferences(source, defined, { file = 'stylesheet.css' } = {}) {
  const findings = [];
  String(source).split('\n').forEach((line, index) => {
    for (const match of line.matchAll(SCALE_REFERENCE)) {
      if (!defined.has(match[1]) && !SCALE_TOKEN_HOOKS.has(match[1])) findings.push({ file, line: index + 1, rule: 'undefined-token', message: `${match[1]} is not defined in this project; use a token from the @theme scale (Tailwind's default theme is not Baseline vocabulary)` });
    }
  });
  return findings;
}

/** Advisory guardrail findings for the same source inputs check:css reads. */
/**
 * A data-ground="name" in markup needs a [data-ground="name"] rule with its --ground-* values somewhere in the
 * project's CSS: the shared [data-ground] rule remaps every colour token from them, so an undeclared name leaves
 * the section without a ground of its own (and design:tokens cannot check its contrast).
 */
export function inspectGroundReferences(sources) {
  const declared = new Set();
  for (const { source } of sources) for (const match of source.matchAll(/\[data-ground=(["'])([\w-]+)\1\]/g)) declared.add(match[2]);
  const findings = [];
  for (const { file, source } of sources) {
    if (!file.endsWith('.astro')) continue;
    source.split('\n').forEach((line, index) => {
      for (const match of line.matchAll(/(?<!\[)\bdata-ground=(["'])([\w-]+)\1/g)) {
        if (!declared.has(match[2])) findings.push({ file, line: index + 1, rule: 'undeclared-ground', message: `data-ground="${match[2]}" has no [data-ground="${match[2]}"] rule with its --ground-bg, --ground-text and --ground-scheme; declare it in global.css (docs/design-framework.md, Named grounds)` });
      }
    });
  }
  return findings;
}

export function inspectGuardrailTree(rootDir = process.cwd(), roots = ['src', 'profiles/static/project/src']) {
  const findings = [], seen = new Set();
  const sources = [];
  const visit = filename => {
    if (!fs.existsSync(filename) || seen.has(filename) || fs.lstatSync(filename).isSymbolicLink()) return;
    if (fs.statSync(filename).isDirectory()) { for (const name of fs.readdirSync(filename)) visit(path.join(filename, name)); return; }
    if (!/\.(?:astro|css)$/.test(filename)) return;
    seen.add(filename);
    const file = path.relative(rootDir, filename).replaceAll('\\', '/');
    const source = fs.readFileSync(filename, 'utf8');
    sources.push({ file, source });
    try {
      if (filename.endsWith('.astro')) findings.push(...inspectMarkupGuardrails(source, file));
      const inputs = filename.endsWith('.css') ? [{ css: source, file }] : astroStyleInputs(source, file);
      for (const input of inputs) findings.push(...inspectCssGuardrails(input.css, input));
    } catch { /* Parse errors are reported by the contract check itself. */ }
  };
  for (const dir of roots) visit(path.resolve(rootDir, dir));
  // Definitions may also live in scripts that write inline styles (--card-aspect, --vt-name …).
  const scripts = [];
  const collectScripts = filename => {
    if (!fs.existsSync(filename) || fs.lstatSync(filename).isSymbolicLink()) return;
    if (fs.statSync(filename).isDirectory()) { for (const name of fs.readdirSync(filename)) collectScripts(path.join(filename, name)); return; }
    if (/\.(?:ts|mjs|js)$/.test(filename)) scripts.push(fs.readFileSync(filename, 'utf8'));
  };
  for (const dir of roots) collectScripts(path.resolve(rootDir, dir));
  const defined = definedCustomProperties([...sources.map(item => item.source), ...scripts]);
  for (const { file, source } of sources) findings.push(...inspectTokenReferences(source, defined, { file }));
  findings.push(...inspectGroundReferences(sources));
  return { files: seen.size, findings };
}

/**
 * Inspect built CSS sheets for `var(--name)` references that lack both a fallback value and any
 * declaration in the emitted CSS or caller-supplied runtime definitions (inline styles, scripts).
 */
export function inspectBuiltCssCustomProperties(cssEntries, {
  definedExternal = new Set(),
  ignorePrefixes = ['--tw-', '--color-kumo-', '--text-color-kumo-', '--pswp-'],
  ignoreNames = new Set(['--vt-name']),
} = {}) {
  const entries = (cssEntries ?? []).map((entry, index) => typeof entry === 'string'
    ? { file: `bundle-${index}.css`, css: entry }
    : { file: entry.file ?? `bundle-${index}.css`, css: String(entry.css ?? '') });
  const declared = new Set(definedExternal);
  for (const { css } of entries) {
    for (const match of css.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) declared.add(match[1]);
    for (const match of css.matchAll(/@property\s+(--[a-zA-Z0-9_-]+)\b/g)) declared.add(match[1]);
  }
  const findings = [];
  const seen = new Set();
  for (const { file, css } of entries) {
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of stripped.matchAll(/\bvar\(\s*(--[a-zA-Z0-9_-]+)\s*\)/g)) {
      const name = match[1];
      if (declared.has(name) || SCALE_TOKEN_HOOKS.has(name) || ignoreNames.has(name) || ignorePrefixes.some(prefix => name.startsWith(prefix))) continue;
      const key = `${file}:${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push({ file, rule: 'undefined-css-var', message: `${name} is referenced without a fallback and is not defined in the built CSS` });
    }
  }
  return findings;
}
