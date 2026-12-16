import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  LIMITS,
  UsageError,
  allowedScript,
  detectPlatform,
  extractFromUrl,
  extractMotion,
  formatReport,
  framerAppear,
  framerEffects,
  framerTextEffects,
  gsapCalls,
  moduleMedia,
  pageUrlOf,
  parseCli,
  parseLiteral,
  resolveRefs,
  scriptUrls,
  webflowIx2,
  webflowIx3,
} from '../scripts/extract-motion.mjs';

const CLI = 'scripts/extract-motion.mjs';

test('parseLiteral and resolveRefs keep {ref} and {unparsed} for non-literal values', () => {
  const source = 'const E={out:[0.22,1,0.36,1]};const T={duration:0.6,ease:E.out};x={opacity:0,scale:1,transition:T,delay:1/0,...rest,tag};';
  const start = source.indexOf('x=') + 2;
  const [parsed] = parseLiteral(source, start);
  assert.deepEqual(parsed.delay, { unparsed: '1/0' });
  assert.deepEqual(parsed['...'], { unparsed: '...rest' });
  assert.deepEqual(parsed.tag, { ref: 'tag' });
  assert.deepEqual(parsed.transition, { ref: 'T' });

  const resolved = resolveRefs(source, parsed);
  assert.equal(resolved.transition.duration, 0.6);
  assert.deepEqual(resolved.transition.ease, { unparsed: 'E.out' });
  assert.deepEqual(resolved.tag, { ref: 'tag' });
});

test('extracts Framer appear, scroll effects, text tokenization and hidden module media + fonts', () => {
  const html = `<!doctype html>
  <html>
    <head>
      <meta name="generator" content="Framer 1">
      <script id="__framer__appearAnimationsContent" type="application/json">
        {"hero-1":{"desktop":{"initial":{"opacity":0,"y":24,"scale":1},"animate":{"transition":{"duration":0.7,"delay":0.1}}}}}
      </script>
      <script type="module" src="/assets/entry.mjs"></script>
    </head>
    <body>
      <h1 data-framer-appear-id="hero-1" data-framer-name="Hero Title">Hello Motion</h1>
      <img src="https://framerusercontent.com/images/visible.webp" alt="Visible">
    </body>
  </html>`;

  const moduleSource = `
    const E={duration:0.5,ease:[0.16,1,0.3,1]};
    const A={opacity:0,y:32,transition:E};
    const B={effect:{opacity:0,y:12,transition:E},tokenization:"word",startDelay:0.15,delay:0.04,threshold:0.2,trigger:"inView"};
    export const card = {
      __framer__enter:A,
      __framer__exit:{opacity:0,transition:E},
      __framer__animate:{transition:{type:"spring",damping:30,stiffness:250,mass:1}},
      textEffect:B,
      poster:"https://framerusercontent.com/images/visible.webp",
      backgroundVideo:"https://framerusercontent.com/assets/reel.mp4",
      noiseTexture:"https://cdn.example.com/grain.ktx2",
      fontFile:"https://framerusercontent.com/assets/display.woff2"
    };
  `;

  assert.equal(detectPlatform(html), 'framer');
  const appear = framerAppear(html);
  assert.equal(appear.length, 1);
  assert.equal(appear[0].element, 'h1 Hero Title');
  assert.equal(appear[0].text, 'Hello Motion');
  assert.deepEqual(appear[0].initial, { opacity: 0, y: 24 });
  assert.deepEqual(appear[0].transition, { duration: 0.7, delay: 0.1 });

  const effects = [...framerEffects(moduleSource).values()];
  assert.equal(effects.length, 3);
  assert.deepEqual(effects.find((e) => e.kind === 'enter').value, { opacity: 0, y: 32, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] } });
  assert.deepEqual(effects.find((e) => e.kind === 'transition').value, { type: 'spring', damping: 30, stiffness: 250, mass: 1 });

  const textEffects = [...framerTextEffects(moduleSource).values()];
  assert.equal(textEffects.length, 1);
  assert.equal(textEffects[0].value.tokenization, 'word');
  assert.equal(textEffects[0].value.effect.transition.duration, 0.5);

  const media = [...moduleMedia(moduleSource, { pageUrl: 'https://example.com/', markup: html }).values()];
  const video = media.find((m) => m.kind === 'video');
  const texture = media.find((m) => m.kind === 'texture');
  const font = media.find((m) => m.kind === 'font');
  const visible = media.find((m) => m.url.endsWith('visible.webp'));
  assert.equal(video.inMarkup, false);
  assert.deepEqual(video.props, ['backgroundVideo']);
  assert.equal(texture.inMarkup, false);
  assert.deepEqual(texture.props, ['noiseTexture']);
  assert.equal(font.inMarkup, false);
  assert.equal(visible.inMarkup, true);

  const report = extractMotion({ html, page: 'https://example.com/', pageUrl: 'https://example.com/', sources: [moduleSource] });
  const md = formatReport(report);
  assert.match(md, /## Framer page-load animations/);
  assert.match(md, /## Framer scroll and in-view effects/);
  assert.match(md, /## Framer text effects/);
  assert.match(md, /## Media loaded by scripts/);
  assert.match(md, /Plus 1 font files referenced by scripts/);
});

test('extracts Webflow IX2 events, initial states, breakpoints, otherPages and IX3 ScrollTrigger timelines', () => {
  const html = `<!doctype html>
  <html data-wf-site="site123" data-wf-page="pageA">
    <body>
      <div data-w-id="el-1" class="hero-card">Card Copy</div>
    </body>
  </html>`;

  const ix2Source = `Webflow.require("ix2").init({
    site:{mediaQueries:[{key:"main",min:992,max:10000},{key:"small",min:0,max:767}]},
    events:{
      ev1:{id:"ev1",eventTypeId:"SCROLL_INTO_VIEW",target:{id:"pageA|el-1"},mediaQueries:["main"],action:{actionTypeId:"GENERAL_START_ACTION",config:{actionListId:"al-1"}},config:{offset:10}},
      ev2:{id:"ev2",eventTypeId:"MOUSE_CLICK",target:{id:"pageB|el-9"},action:{actionTypeId:"GENERAL_START_ACTION",config:{actionListId:"al-1"}}}
    },
    actionLists:{
      "al-1":{
        useFirstGroupAsInitialState:!0,
        actionItemGroups:[
          {actionItems:[{actionTypeId:"STYLE_OPACITY",config:{value:0}}]},
          {actionItems:[{actionTypeId:"STYLE_OPACITY",config:{value:1,duration:500,easing:"easeOutQuad"}}]}
        ]
      }
    }
  });`;

  const ix3Source = `Webflow.require("ix3").register([
    {id:"ix3-scroll",triggers:[{type:"scroll",target:".panel",scrollTrigger:{start:"top 80%",end:"bottom 20%",scrub:0.5}}],timelineIds:["tl-1"],conditionalPlayback:{reducedMotion:"skip"}},
    {id:"ix3-old",deleted:!0,timelineIds:["tl-1"]}
  ],[
    {id:"tl-1",actions:[{target:".panel",to:{y:0,opacity:1},duration:0.8,ease:"power2.out"}]}
  ]);`;

  assert.equal(detectPlatform(html), 'webflow');
  const ix2 = webflowIx2(ix2Source, html);
  assert.equal(ix2.otherPages, 1);
  assert.equal(ix2.breakpoints.length, 2);
  assert.equal(ix2.events.length, 1);
  assert.equal(ix2.events[0].element, 'div hero-card | Card Copy');
  assert.deepEqual(ix2.events[0].breakpoints, ['main']);
  assert.deepEqual(ix2.events[0].initial, { actionItems: [{ actionTypeId: 'STYLE_OPACITY', config: { value: 0 } }] });
  assert.equal(ix2.events[0].timeline.length, 1);

  const ix3 = webflowIx3(ix3Source);
  assert.equal(ix3.length, 1);
  assert.equal(ix3[0].id, 'ix3-scroll');
  assert.equal(ix3[0].triggers[0].scrollTrigger.scrub, 0.5);
  assert.equal(ix3[0].timelines[0].actions[0].duration, 0.8);
});

test('extracts hand-written GSAP timelines and skips the GSAP library bundle itself', () => {
  const custom = `gsap.timeline({scrollTrigger:{trigger:".band",start:"top 75%"}}).from(".item",{y:40,opacity:0,duration:0.6,stagger:0.08}).to(".badge",{rotation:15,ease:customEase});`;
  const calls = gsapCalls(custom);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].call, 'gsap.timeline');
  assert.equal(calls[0].args[0].scrollTrigger.trigger, '.band');
  assert.equal(calls[0].chain.length, 2);
  assert.equal(calls[0].chain[0].method, 'from');
  assert.deepEqual(calls[0].chain[1].args[1].ease, { ref: 'customEase' });

  const lib = '/*! GSAP 3.12.5 | Copyright GreenSock */\nfunction x(){gsap.to(a,{x:1});}';
  assert.deepEqual(gsapCalls(lib), []);
});

test('URL security and script crawling enforce credentials refusal, CDN filtering and module bounds', async () => {
  assert.throws(() => pageUrlOf('https://user:secret@example.com/page'), UsageError);
  assert.throws(() => pageUrlOf('file:///etc/passwd'), UsageError);
  assert.equal(allowedScript('https://user:pass@example.com/app.js', 'https://example.com/'), false);
  assert.equal(allowedScript('https://evil.example.net/tracker.js', 'https://example.com/'), false);
  assert.equal(allowedScript('https://framerusercontent.com/sites/abc/chunk.mjs', 'https://example.com/'), true);

  const html = `<!doctype html>
  <html data-wf-site="abc">
    <head>
      <script src="https://cdn.prod.website-files.com/abc/js/site.js"></script>
      <script src="https://analytics.thirdparty.example/track.js"></script>
    </head>
  </html>`;
  const { urls } = scriptUrls(html, 'webflow', 'https://example.com/');
  assert.deepEqual(urls, ['https://cdn.prod.website-files.com/abc/js/site.js']);

  const framerHtml = `<!doctype html><html lang="en"><head>
    <meta name="generator" content="Framer">
    <script type="module" src="/a.mjs"></script>
    <script type="module" src="/b.mjs"></script>
  </head></html>`;
  const responses = new Map([
    ['https://example.com/', framerHtml],
    ['https://example.com/a.mjs', 'import "./c.mjs"; export const x = {__framer__enter:{opacity:0}};'],
    ['https://example.com/b.mjs', 'export const y = 1;'],
    ['https://example.com/c.mjs', 'export const z = 2;'],
  ]);
  const mockFetch = async (url) => {
    const body = responses.get(url);
    if (!body) return new Response('', { status: 404 });
    return {
      ok: true,
      status: 200,
      url,
      headers: new Headers({ 'content-length': String(Buffer.byteLength(body)) }),
      body: ReadableStream.from([Buffer.from(body)]),
    };
  };

  const report = await extractFromUrl('https://example.com/', { maxModules: 2, fetchImpl: mockFetch });
  assert.equal(report.scripts.read, 2);
  assert.equal(report.scripts.skipped, 1);
  assert.equal(report.framer.effects.length, 1);
  assert.ok(LIMITS.timeoutMs > 0 && LIMITS.maxModules > 0);
});

test('CLI supports --html, --json, --output on tmp files and rejects misuse with exit 2 or missing files with exit 1', () => {
  const dir = mkdtempSync(join(tmpdir(), 'baseline-motion-'));
  const htmlPath = join(dir, 'page.html');
  const outPath = join(dir, 'motion.json');
  try {
    writeFileSync(
      htmlPath,
      `<!doctype html><html data-wf-site="s1" data-wf-page="p1"><body>
        <div data-w-id="box-1" class="box">Box</div>
        <script>Webflow.require("ix2").init({events:{e1:{id:"e1",eventTypeId:"PAGE_LOAD",target:{id:"p1|box-1"},action:{actionTypeId:"GENERAL_START_ACTION",config:{actionListId:"a1"}}}},actionLists:{a1:{actionItemGroups:[{actionItems:[{actionTypeId:"STYLE_OPACITY",config:{value:1,duration:300}}]}]}}});</script>
      </body></html>`,
    );

    const jsonRun = spawnSync(process.execPath, [CLI, '--html', htmlPath, '--json', '--output', outPath], { encoding: 'utf8' });
    assert.equal(jsonRun.status, 0, jsonRun.stderr);
    assert.match(jsonRun.stdout, /Motion report written to/);
    const written = JSON.parse(readFileSync(outPath, 'utf8'));
    assert.equal(written.platform, 'webflow');
    assert.equal(written.webflow.ix2.events.length, 1);
    assert.equal(written.webflow.ix2.events[0].element, 'div box | Box');

    const textRun = spawnSync(process.execPath, [CLI, '--html', htmlPath], { encoding: 'utf8' });
    assert.equal(textRun.status, 0, textRun.stderr);
    assert.match(textRun.stdout, /# Motion inventory/);
    assert.match(textRun.stdout, /## Webflow interactions \(IX2\)/);

    const usageMissing = spawnSync(process.execPath, [CLI], { encoding: 'utf8' });
    assert.equal(usageMissing.status, 2);

    const usageCreds = spawnSync(process.execPath, [CLI, '--url', 'https://user:pass@example.com/'], { encoding: 'utf8' });
    assert.equal(usageCreds.status, 2);
    assert.match(usageCreds.stderr, /credentials/i);

    const missingFile = spawnSync(process.execPath, [CLI, '--html', join(dir, 'nope.html')], { encoding: 'utf8' });
    assert.equal(missingFile.status, 1);
    assert.match(missingFile.stderr, /Could not read --html/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parseCli validates flags cleanly', () => {
  assert.throws(() => parseCli(['--url', 'https://a.example', '--html', 'a.html']), UsageError);
  assert.throws(() => parseCli(['--html', 'a.html', '--max-modules', '0']), UsageError);
  assert.deepEqual(parseCli(['--html', 'a.html', '--json', '--max-modules', '10']), { html: 'a.html', json: true, 'max-modules': 10 });
});
