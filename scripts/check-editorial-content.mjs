import fs from 'node:fs';
import path from 'node:path';
import { parseFragment } from 'parse5';
import { argumentsOf, bytesOf, isMain, requireFact } from './infrastructure-io.mjs';

const PREVIEW_HOST_SUFFIXES = ['.workers.dev', '.pages.dev'];
const QUIET_HTML_TAGS = new Set(['head', 'script', 'style', 'textarea', 'title', 'template', 'noscript', 'code', 'pre']);

function parseHttpUrl(value) {
  if (typeof value !== 'string' || /\s/.test(value)) return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

function configSiteOrigins(cwd = process.cwd()) {
  const found = [];
  for (const name of ['astro.config.mjs', 'astro.config.mts', 'astro.config.ts', 'astro.config.js']) {
    const file = path.join(cwd, name);
    if (!fs.existsSync(file)) continue;
    try {
      const source = fs.readFileSync(file, 'utf8');
      for (const match of source.matchAll(/\bsite\s*:\s*(['"])(https?:\/\/[^'"\s]+)\1/g)) {
        const parsed = parseHttpUrl(match[2]);
        if (parsed) found.push(parsed);
      }
    } catch {}
    break;
  }
  return found;
}

function resolveSiteContext(input) {
  requireFact(input.siteUrl === undefined || Boolean(parseHttpUrl(input.siteUrl)), 'Unsupported siteUrl');
  requireFact(input.origins === undefined || (Array.isArray(input.origins) && input.origins.every(o => Boolean(parseHttpUrl(o)))), 'Unsupported origins');
  const origins = new Set();
  const hosts = new Set();
  const add = raw => {
    const parsed = typeof raw === 'string' ? parseHttpUrl(raw) : raw;
    if (!parsed) return;
    origins.add(parsed.origin);
    hosts.add(parsed.host.toLowerCase());
    hosts.add(parsed.hostname.toLowerCase());
  };
  add(input.siteUrl);
  for (const origin of input.origins ?? []) add(origin);
  add(process.env.EMDASH_SITE_URL);
  add(process.env.SITE_URL);
  for (const parsed of configSiteOrigins(input.cwd)) add(parsed);
  return { origins, hosts };
}

function isInternalAbsoluteLink(raw, siteContext) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!/^(?:https?:)?\/\//i.test(trimmed)) return false;
  const parsed = parseHttpUrl(trimmed.startsWith('//') ? `https:${trimmed}` : trimmed);
  if (!parsed) return false;
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || PREVIEW_HOST_SUFFIXES.some(suffix => host.endsWith(suffix))) return true;
  return siteContext.origins.has(parsed.origin) || siteContext.hosts.has(parsed.host.toLowerCase()) || siteContext.hosts.has(host);
}

function prose(value,format) {
  if(format==='portable-text') {
    requireFact(Array.isArray(value) && value.length<=5000,'Expected bounded Portable Text blocks');
    let spansChecked=0,textSize=0;
    return value.map((block,index)=>({block,index})).filter(({block})=>block?._type==='block').map(({block,index})=>{
      requireFact(Array.isArray(block.children) && block.children.length<=5000,'Malformed native text block');
      const spans=block.children.filter(child=>child?._type==='span');
      requireFact(spans.every(span=>typeof span.text==='string'),'Malformed native text span');
      spansChecked+=spans.length; textSize+=spans.reduce((size,span)=>size+span.text.length,0);
      requireFact(spansChecked<=20000 && textSize<=2*1024*1024,'Native text bound exceeded');
      const referencedMarks=new Set(spans.flatMap(span=>Array.isArray(span.marks)?span.marks:[]));
      const markLinks=(Array.isArray(block.markDefs)?block.markDefs:[]).filter(def=>referencedMarks.has(def?._key)).map(def=>def?.href??def?.url).filter(href=>typeof href==='string');
      const inlineLinks=block.children.filter(child=>child?._type==='link').map(child=>child?.href??child?.url).filter(href=>typeof href==='string');
      return {index,text:spans.map(span=>span.text).join(''),paragraph:!block.style || block.style==='normal',boldLead:spans[0]?.marks?.includes('strong')===true,nonText:block.children.some(child=>child?._type!=='span'),links:[...markLinks,...inlineLinks]};
    });
  }
  requireFact(format==='html' && typeof value==='string' && value.length<=2*1024*1024,'Expected bounded HTML or Portable Text');
  const pending=[{node:parseFragment(value),quiet:false}], paragraphs=[], extraLinks=[];
  let visited=0;
  while(pending.length) {
    const {node,quiet}=pending.pop(); requireFact(++visited<=20000,'HTML node bound exceeded');
    const nextQuiet=quiet || QUIET_HTML_TAGS.has(node.tagName);
    if(node.tagName==='p' || /^h[1-6]$/.test(node.tagName??'')) {
      const queue=[...(node.childNodes??[])].map(child=>({child,quiet:nextQuiet})), texts=[], links=[]; let nonText=false, count=0;
      while(queue.length) {
        const {child,quiet:childQuiet}=queue.shift(); requireFact(++count<=20000,'HTML paragraph bound exceeded');
        if(child.nodeName==='#text') texts.push(child.value);
        else if(child.tagName==='br') texts.push('\n');
        else {
          const inQuiet=childQuiet || QUIET_HTML_TAGS.has(child.tagName);
          if(!inQuiet && child.tagName==='a') {
            const href=child.attrs?.find(attr=>attr.name==='href')?.value;
            if(typeof href==='string') links.push(href);
          }
          if(['img','video','audio','iframe','svg'].includes(child.tagName)) nonText=true;
          queue.unshift(...(child.childNodes??[]).map(grand=>({child:grand,quiet:inQuiet})));
        }
      }
      const first=(node.childNodes??[]).find(child=>child.nodeName!=='#text' || child.value.trim());
      paragraphs.push({index:paragraphs.length,text:texts.join(''),paragraph:node.tagName==='p',boldLead:['strong','b'].includes(first?.tagName),nonText,links});
    } else {
      if(!nextQuiet && node.tagName==='a') {
        const href=node.attrs?.find(attr=>attr.name==='href')?.value;
        if(typeof href==='string') extraLinks.push(href);
      }
      pending.push(...[...(node.childNodes??[])].reverse().map(child=>({node:child,quiet:nextQuiet})));
    }
  }
  paragraphs.extraLinks=extraLinks;
  return paragraphs;
}
const normalize = blocks => blocks.map(block=>block.text).join('\n').replace(/\s+/gu,' ').trim();

/** Advisory mechanics only: never infer a heading or rewrite source prose. */
export function checkEditorialContent(input) {
  requireFact(input?.reviewVersion===1 && (input.intentionalLineBreaks===undefined || typeof input.intentionalLineBreaks==='boolean'),'Unsupported editorial review input');
  const siteContext=resolveSiteContext(input);
  const blocks=prose(input.value,input.format), findings=[];
  for(const block of blocks) {
    if(!block.text.trim() && !block.nonText) findings.push({index:block.index,code:'empty-text-block'});
    if(!input.intentionalLineBreaks && block.paragraph) {
      if(/\n[\t \r]*\n/.test(block.text)) findings.push({index:block.index,code:'embedded-paragraph-break'});
      if((block.text.match(/\n/g)??[]).length>=3) findings.push({index:block.index,code:'excessive-line-breaks'});
      if(block.boldLead && /\n\s*\S/.test(block.text)) findings.push({index:block.index,code:'possible-flattened-heading'});
    }
    for(const href of block.links ?? []) {
      if(isInternalAbsoluteLink(href,siteContext)) findings.push({index:block.index,code:'editorial-absolute-link'});
    }
  }
  for(const href of blocks.extraLinks ?? []) {
    if(isInternalAbsoluteLink(href,siteContext)) findings.push({code:'editorial-absolute-link'});
  }
  const textPreserved=input.baseline===undefined?null:normalize(blocks)===normalize(prose(input.baseline,input.format));
  if(textPreserved===false) findings.push({code:'text-changed'});
  return {status:findings.length?'review-required':'no-mechanical-findings',blocks:blocks.length,findings,textPreserved,scope:'Advisory text structure only; semantic quality, dates/bylines/media, native save/reload/publication and visual acceptance remain separate'};
}

if(isMain(import.meta.url)) {
  try {
    if(process.argv.length===3 && process.argv[2]==='--help') console.log('Read-only: --input <private JSON> [--site <url>] with reviewVersion:1, format:portable-text|html, value, optional baseline, intentionalLineBreaks, siteUrl, origins. Exit 0 means no mechanical findings, not editorial acceptance; 1 review required; 2 invalid input. No prose values printed or rewritten.');
    else {
      const args=argumentsOf(process.argv.slice(2),['--input','--site']); requireFact(args.input,'Input required');
      const payload=JSON.parse(bytesOf(args.input,4*1024*1024).toString('utf8'));
      if(args.site && payload.siteUrl===undefined) payload.siteUrl=args.site;
      const result=checkEditorialContent(payload);
      console.log(JSON.stringify(result,null,2)); process.exitCode=result.status==='no-mechanical-findings'?0:1;
    }
  } catch { console.error('Editorial review is unverified. Use --help and a bounded supported native/HTML field; private prose withheld.'); process.exitCode=2; }
}
