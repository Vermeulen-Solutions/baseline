import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'parse5';
import { getViteConfig } from 'astro/config';
import { createServer } from 'vite';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';

function queryAll(node, predicate) {
  const matches = [];
  const walk = (curr) => {
    if (!curr) return;
    if (predicate(curr)) matches.push(curr);
    if (curr.childNodes) {
      for (const child of curr.childNodes) walk(child);
    }
  };
  walk(node);
  return matches;
}

function queryOne(node, predicate) {
  return queryAll(node, predicate)[0] || null;
}

function getAttr(node, name) {
  return node?.attrs?.find(a => a.name === name)?.value;
}

function hasClass(node, className) {
  const classes = (getAttr(node, 'class') || '').split(/\s+/).filter(Boolean);
  return classes.includes(className);
}

function getTextContent(node) {
  if (!node) return '';
  if (node.nodeName === '#text') return node.value;
  return (node.childNodes || []).map(getTextContent).join('');
}

let server;
let container;
let cardMod;
let sectionMod;
let containerMod;
let disclosureMod;
let paginationMod;
let breadcrumbsMod;
let carouselMod;
let popoverMenuMod;
let filterBarMod;

test.before(async () => {
  // Use a minimal CMS-free configuration (configFile: false) so primitive rendering tests retain isolation
  const viteConfig = await getViteConfig({}, { configFile: false })({ command: 'serve', mode: 'development' });
  server = await createServer({
    ...viteConfig,
    server: { middlewareMode: true },
    appType: 'custom',
  });
  container = await AstroContainer.create();

  cardMod = await server.ssrLoadModule('./src/components/Card.astro');
  sectionMod = await server.ssrLoadModule('./src/components/Section.astro');
  containerMod = await server.ssrLoadModule('./src/components/Container.astro');
  disclosureMod = await server.ssrLoadModule('./src/components/Disclosure.astro');
  paginationMod = await server.ssrLoadModule('./src/components/Pagination.astro');
  breadcrumbsMod = await server.ssrLoadModule('./src/components/Breadcrumbs.astro');
  carouselMod = await server.ssrLoadModule('./src/components/Carousel.astro');
  popoverMenuMod = await server.ssrLoadModule('./src/components/PopoverMenu.astro');
  filterBarMod = await server.ssrLoadModule('./src/components/FilterBar.astro');
});

test.after(async () => {
  if (server) {
    const readyPromise = server[Symbol.for('astro.devServerAppReady')];
    if (readyPromise) {
      try { await readyPromise; } catch {}
    }
    await server.close();
  }
});

test('Card renders semantic article, heading hierarchy, clickable parent and attribute proxies', async () => {
  const html = await container.renderToString(cardMod.default, {
    props: {
      title: 'Accessible Card',
      href: '/stories/accessible-design',
      description: 'Comprehensive design system guide',
      action: 'Read story',
      headingLevel: 2,
      titleEdit: { 'data-emdash-field': 'title' },
      descriptionEdit: { 'data-emdash-field': 'description' },
      actionEdit: { 'data-emdash-field': 'action' },
      transitionName: 'story-hero',
    },
    slots: {
      default: '<span class="custom-badge">New</span>',
      media: '<img src="/story.jpg" alt="" />',
    },
  });

  const doc = parse(html);
  const article = queryOne(doc, n => n.tagName === 'article');
  assert.ok(article, 'Card must render a semantic <article>');
  assert.ok(hasClass(article, 'card'), 'Card must have base .card class');
  assert.ok(hasClass(article, 'card--clickable'), 'Card with href must have .card--clickable class');
  assert.ok(hasClass(article, 'focus-parent'), 'Card with href must have .focus-parent class');
  assert.equal(getAttr(article, 'data-editorial-island'), '', 'Card must declare data-editorial-island');

  // Heading check
  const h2 = queryOne(article, n => n.tagName === 'h2');
  assert.ok(h2, 'Card with headingLevel=2 must render an <h2>');
  assert.ok(hasClass(h2, 'card-title'), 'Heading must have .card-title class');
  assert.equal(getAttr(h2, 'data-emdash-field'), 'title', 'Heading must forward titleEdit attributes');
  assert.match(getAttr(h2, 'style') || '', /view-transition-name:\s*story-hero-title/, 'Heading style must receive view-transition-name');
  const media = queryOne(article, n => hasClass(n, 'card-media'));
  assert.ok(media, 'Card with a media slot must render .card-media');
  assert.match(getAttr(media, 'style') || '', /--card-aspect:\s*3 \/ 2;\s*--card-fit:\s*cover;\s*view-transition-name:\s*story-hero-media;\s*view-transition-class:\s*vt-media/, 'Media must keep its frame variables and receive the shared morph name and class');

  // Anchor inside heading
  const link = queryOne(h2, n => n.tagName === 'a');
  assert.ok(link, 'Heading must contain the main navigation link');
  assert.equal(getAttr(link, 'href'), '/stories/accessible-design');
  assert.ok(hasClass(link, 'card-link'), 'Link must have .card-link class');
  assert.ok(hasClass(link, 'clickable-parent'), 'Link must have .clickable-parent class');
  assert.equal(getTextContent(link).trim(), 'Accessible Card');

  // Description & default slot
  const descContainer = queryOne(article, n => hasClass(n, 'card-description'));
  assert.ok(descContainer, 'Card must render .card-description');
  const p = queryOne(descContainer, n => n.tagName === 'p');
  assert.ok(p, 'Description text must be wrapped in a <p>');
  assert.equal(getAttr(p, 'data-emdash-field'), 'description', 'Description paragraph must forward descriptionEdit attributes');
  assert.equal(getTextContent(p).trim(), 'Comprehensive design system guide');

  const customBadge = queryOne(descContainer, n => hasClass(n, 'custom-badge'));
  assert.ok(customBadge, 'Default slot content must be rendered inside .card-description');
  assert.equal(getTextContent(customBadge).trim(), 'New');

  // Action span & actionEdit
  const actionSpan = queryOne(article, n => hasClass(n, 'card-action'));
  assert.ok(actionSpan, 'Card must render .card-action');
  assert.equal(getAttr(actionSpan, 'data-emdash-field'), 'action', 'Action span must forward actionEdit attributes');
  assert.match(getTextContent(actionSpan), /Read story/);
});

test('Card sanitizes unsafe links and preserves non-linked heading', async () => {
  const html = await container.renderToString(cardMod.default, {
    props: {
      title: 'Untrusted Card',
      href: 'javascript:alert(1)',
      headingLevel: 3,
    },
  });

  const doc = parse(html);
  const article = queryOne(doc, n => n.tagName === 'article');
  assert.ok(!hasClass(article, 'card--clickable'), 'Card with unsafe href must not have .card--clickable');
  assert.ok(!hasClass(article, 'focus-parent'), 'Card with unsafe href must not have .focus-parent');

  const h3 = queryOne(article, n => n.tagName === 'h3');
  assert.ok(h3, 'Card must render <h3> by default');
  const link = queryOne(h3, n => n.tagName === 'a');
  assert.equal(link, null, 'Unsafe link must not render an <a> tag');
  assert.equal(getTextContent(h3).trim(), 'Untrusted Card');
});

test('Section renders semantic section with aria-labelledby and layout contracts', async () => {
  const html = await container.renderToString(sectionMod.default, {
    props: {
      labelledBy: 'features-heading',
      spacing: 'content',
      gap: 'var(--spacing-large)',
    },
    slots: {
      default: '<h2 id="features-heading">Key Features</h2><p>Feature list</p>',
    },
  });

  const doc = parse(html);
  const section = queryOne(doc, n => n.tagName === 'section');
  assert.ok(section, 'Must render semantic <section>');
  assert.equal(getAttr(section, 'aria-labelledby'), 'features-heading', 'Must set aria-labelledby');
  assert.equal(getAttr(section, 'data-spacing'), 'content', 'Must declare non-default spacing in data-spacing');
  assert.equal(getAttr(section, 'data-layout'), 'stack', 'Must declare default layout stack');
  assert.ok(hasClass(section, 'section'), 'Must have base .section class');
  assert.match(getAttr(section, 'style') || '', /--container-gap:\s*var\(--spacing-large\)/, 'Must map gap to --container-gap');

  const h2 = queryOne(section, n => n.tagName === 'h2');
  assert.ok(h2);
  assert.equal(getAttr(h2, 'id'), 'features-heading');
});

test('Container handles standard widths and content-grid breakout layouts', async () => {
  // Standard reading width
  const readingHtml = await container.renderToString(containerMod.default, {
    props: { width: 'reading' },
    slots: { default: '<p>Prose content</p>' },
  });
  const readingDoc = parse(readingHtml);
  const readingDiv = queryOne(readingDoc, n => n.tagName === 'div');
  assert.ok(hasClass(readingDiv, 'container-shell'), 'Standard container must have .container-shell');
  assert.ok(hasClass(readingDiv, 'container-shell--reading'), 'Must have width-specific class .container-shell--reading');
  assert.equal(getAttr(readingDiv, 'data-layout'), 'stack');

  // Breakout content-grid
  const breakoutHtml = await container.renderToString(containerMod.default, {
    props: { breakout: true, gap: 'var(--spacing-grid)' },
    slots: { default: '<p class="content--feature">Featured block</p>' },
  });
  const breakoutDoc = parse(breakoutHtml);
  const breakoutDiv = queryOne(breakoutDoc, n => n.tagName === 'div');
  assert.ok(hasClass(breakoutDiv, 'content-grid'), 'Breakout container must have .content-grid class');
  assert.ok(!hasClass(breakoutDiv, 'container-shell'), 'Breakout container must not have .container-shell');
  assert.equal(getAttr(breakoutDiv, 'data-layout'), 'breakout', 'Breakout container must have data-layout="breakout"');
  assert.match(getAttr(breakoutDiv, 'style') || '', /--content-gap:\s*var\(--spacing-grid\)/);
});

test('Disclosure renders accessible native details and summary with synchronized attributes', async () => {
  const html = await container.renderToString(disclosureMod.default, {
    props: {
      id: 'faq-item-1',
      open: true,
    },
    slots: {
      summary: 'What is Baseline?',
      default: '<p>A multi-profile Astro starter.</p>',
    },
  });

  const doc = parse(html);
  const details = queryOne(doc, n => n.tagName === 'details');
  assert.ok(details, 'Must render native <details>');
  assert.equal(getAttr(details, 'id'), 'faq-item-1');
  assert.equal(getAttr(details, 'data-disclosure'), '');
  assert.equal(getAttr(details, 'data-editorial-island'), '');
  assert.ok(details.attrs.some(a => a.name === 'open'), 'Must have open attribute when open=true');

  const summary = queryOne(details, n => n.tagName === 'summary');
  assert.ok(summary, 'Must render native <summary>');
  assert.equal(getAttr(summary, 'aria-controls'), 'faq-item-1-body', 'Summary must point to body id via aria-controls');
  assert.equal(getTextContent(summary).trim(), 'What is Baseline?');

  const body = queryOne(details, n => getAttr(n, 'id') === 'faq-item-1-body');
  assert.ok(body, 'Must render disclosure body with matching id');
  assert.ok(hasClass(body, 'disclosure__body'), 'Body must have .disclosure__body class');
  assert.equal(getAttr(body, 'data-editorial-content'), '');
  assert.match(getTextContent(body), /A multi-profile Astro starter\./);
});

test('Pagination renders zero-JS nav/ol, rel prev/next, aria-current, ellipses, and non-linked disabled controls', async () => {
  const middleHtml = await container.renderToString(paginationMod.default, {
    props: {
      id: 'archive-pagination',
      currentPage: 5,
      totalPages: 12,
      firstPageUrl: '/posts/',
      urlTemplate: '/posts/page/{page}/',
      labels: {
        nav: 'Pagination des articles',
        previous: 'Précédent',
        next: 'Suivant',
        page: 'Page {page} sur {total}',
        ellipsis: 'Autres pages',
      },
      'data-testid': 'pg-middle',
    },
  });

  const middleDoc = parse(middleHtml);
  assert.equal(queryAll(middleDoc, n => n.tagName === 'script').length, 0, 'Pagination must emit zero script tags');
  const nav = queryOne(middleDoc, n => n.tagName === 'nav');
  assert.ok(nav, 'Pagination must render <nav>');
  assert.equal(getAttr(nav, 'id'), 'archive-pagination');
  assert.equal(getAttr(nav, 'aria-label'), 'Pagination des articles');
  assert.equal(getAttr(nav, 'data-testid'), 'pg-middle');

  const ol = queryOne(nav, n => n.tagName === 'ol');
  assert.ok(ol, 'Pagination must render <ol>');
  assert.equal(getAttr(ol, 'role'), 'list');

  const prevLink = queryOne(nav, n => n.tagName === 'a' && getAttr(n, 'rel') === 'prev');
  assert.ok(prevLink, 'Middle page must render rel="prev" link');
  assert.equal(getAttr(prevLink, 'href'), '/posts/page/4/');

  const nextLink = queryOne(nav, n => n.tagName === 'a' && getAttr(n, 'rel') === 'next');
  assert.ok(nextLink, 'Middle page must render rel="next" link');
  assert.equal(getAttr(nextLink, 'href'), '/posts/page/6/');

  const currentNodes = queryAll(nav, n => getAttr(n, 'aria-current') === 'page');
  assert.equal(currentNodes.length, 1, 'Exactly one item carries aria-current="page"');
  assert.equal(currentNodes[0].tagName, 'span', 'Current page renders as non-linked span');
  assert.match(getTextContent(currentNodes[0]), /Page 5 sur 12/);

  const pageOneLink = queryOne(nav, n => n.tagName === 'a' && getAttr(n, 'href') === '/posts/');
  assert.ok(pageOneLink, 'Page 1 must honor firstPageUrl');
  assert.equal(getAttr(pageOneLink, 'aria-label'), 'Page 1 sur 12');

  const ellipses = queryAll(nav, n => getAttr(n, 'data-pagination-ellipsis') !== undefined);
  assert.equal(ellipses.length, 2, 'Middle page of 12 must render both start and end ellipses');

  // First page: Previous is non-linked disabled control, no dead <a href="#">
  const firstHtml = await container.renderToString(paginationMod.default, {
    props: { currentPage: 1, totalPages: 4, urlTemplate: '?page={page}' },
  });
  const firstDoc = parse(firstHtml);
  assert.equal(queryAll(firstDoc, n => n.tagName === 'a' && getAttr(n, 'rel') === 'prev').length, 0);
  assert.equal(queryAll(firstDoc, n => n.tagName === 'a' && getAttr(n, 'href') === '#').length, 0);
  const disabledPrev = queryOne(firstDoc, n => n.tagName === 'span' && getAttr(n, 'data-pagination-disabled') === 'true');
  assert.ok(disabledPrev, 'Disabled previous control renders as a non-linked span');

  // Single page hidden by default
  const singleHtml = await container.renderToString(paginationMod.default, {
    props: { currentPage: 1, totalPages: 1, urlTemplate: '?page={page}' },
  });
  assert.equal(queryOne(parse(singleHtml), n => n.tagName === 'nav'), null, 'Single-page pagination is hidden by default');
});

test('Breadcrumbs renders zero-JS nav/ol, plain-text current item, aria-hidden separators, and opt-in XSS-safe JSON-LD', async () => {
  const html = await container.renderToString(breadcrumbsMod.default, {
    props: {
      id: 'article-breadcrumbs',
      label: 'Fil d’Ariane',
      separator: 'chevron',
      structuredData: true,
      siteUrl: 'https://example.test',
      items: [
        { label: 'Accueil', href: '/' },
        { label: 'Guides', href: '/guides/' },
        { label: 'Balise </script><script>alert(1)</script>', href: '/guides/wayfinding/' },
      ],
      'data-testid': 'bc-trail',
    },
  });

  const doc = parse(html);
  const nav = queryOne(doc, n => n.tagName === 'nav');
  assert.ok(nav, 'Breadcrumbs must render <nav>');
  assert.equal(getAttr(nav, 'id'), 'article-breadcrumbs');
  assert.equal(getAttr(nav, 'aria-label'), 'Fil d’Ariane');
  assert.equal(getAttr(nav, 'data-testid'), 'bc-trail');

  const items = queryAll(nav, n => n.tagName === 'li');
  assert.equal(items.length, 3, 'List item count matches trail items without extra separator list items');

  const separators = queryAll(nav, n => hasClass(n, 'breadcrumbs__separator'));
  assert.equal(separators.length, 2, 'Two separators rendered between three crumbs');
  for (const sep of separators) {
    assert.equal(getAttr(sep, 'aria-hidden'), 'true');
  }

  const currentNodes = queryAll(nav, n => getAttr(n, 'aria-current') === 'page');
  assert.equal(currentNodes.length, 1);
  assert.equal(currentNodes[0].tagName, 'span', 'Current crumb renders as plain text by default even when href is present');

  const scripts = queryAll(doc, n => n.tagName === 'script');
  assert.equal(scripts.length, 1, 'Exactly one JSON-LD script emitted when structuredData=true');
  assert.equal(getAttr(scripts[0], 'type'), 'application/ld+json');
  const rawJson = getTextContent(scripts[0]);
  assert.ok(!rawJson.includes('</script>'), 'JSON-LD must escape closing script sequences');
  const parsed = JSON.parse(rawJson);
  assert.equal(parsed['@type'], 'BreadcrumbList');
  assert.equal(parsed.itemListElement.length, 3);
  assert.equal(parsed.itemListElement[2].item, 'https://example.test/guides/wayfinding/');

  // Default structuredData=false emits zero script tags and linkCurrent=true links the current crumb
  const linkedHtml = await container.renderToString(breadcrumbsMod.default, {
    props: {
      linkCurrent: true,
      items: [
        { label: 'Home', href: '/' },
        { label: 'Docs', href: '/docs/' },
      ],
    },
  });
  const linkedDoc = parse(linkedHtml);
  assert.equal(queryAll(linkedDoc, n => n.tagName === 'script').length, 0, 'No JSON-LD script emitted by default');
  const currentLink = queryOne(linkedDoc, n => n.tagName === 'a' && getAttr(n, 'aria-current') === 'page');
  assert.ok(currentLink, 'linkCurrent=true renders current crumb as an anchor with aria-current="page"');
  assert.equal(getAttr(currentLink, 'href'), '/docs/');
});

test('Carousel renders accessible region, zero-JS scrollable track, hidden progressive controls, and validates required props', async () => {
  const html = await container.renderToString(carouselMod.default, {
    props: {
      id: 'works-carousel',
      label: 'Travaux récents',
      layout: 'single',
      align: 'center',
      controlsPosition: 'top',
      showIndicators: true,
      announcerId: 'site-announcer',
      labels: {
        roleDescription: 'carrousel',
        slideRoleDescription: 'diapositive',
        previous: 'Diapositive précédente',
        next: 'Diapositive suivante',
        indicators: 'Choisir une diapositive',
        goToSlide: 'Aller à la diapositive {current} sur {total}',
        status: 'Diapositive {current} sur {total}',
        counter: '{current} / {total}',
      },
    },
    slots: {
      header: '<h2>Travaux</h2>',
      default: '<article><p>Un</p></article><article><p>Deux</p></article>',
    },
  });

  const doc = parse(html);
  const root = queryOne(doc, n => n.tagName === 'section' && getAttr(n, 'id') === 'works-carousel');
  assert.ok(root, 'Carousel renders a semantic <section> by default');
  assert.equal(getAttr(root, 'aria-label'), 'Travaux récents');
  assert.equal(getAttr(root, 'aria-roledescription'), 'carrousel');
  assert.equal(getAttr(root, 'data-carousel-layout'), 'single');
  assert.equal(getAttr(root, 'data-carousel-align'), 'center');
  assert.equal(getAttr(root, 'data-carousel-controls-position'), 'top');
  assert.equal(getAttr(root, 'data-carousel-indicators'), 'true');

  const track = queryOne(root, n => getAttr(n, 'data-carousel-track') !== undefined);
  assert.ok(track, 'Scrollable track must render');
  assert.equal(getAttr(track, 'id'), 'works-carousel-track');
  assert.equal(getAttr(track, 'tabindex'), '0', 'Track must be keyboard-focusable without JS');

  const controls = queryOne(root, n => getAttr(n, 'data-carousel-controls') !== undefined);
  assert.ok(controls, 'Controls toolbar renders');
  assert.equal(getAttr(controls, 'hidden'), '', 'JS-powered controls stay hidden until JS mounts');

  const prevBtn = queryOne(controls, n => getAttr(n, 'data-carousel-prev') !== undefined);
  const nextBtn = queryOne(controls, n => getAttr(n, 'data-carousel-next') !== undefined);
  assert.equal(getAttr(prevBtn, 'aria-label'), 'Diapositive précédente');
  assert.equal(getAttr(prevBtn, 'aria-controls'), 'works-carousel-track');
  assert.equal(getAttr(prevBtn, 'aria-disabled'), 'true');
  assert.equal(getAttr(nextBtn, 'aria-label'), 'Diapositive suivante');
  assert.equal(getAttr(nextBtn, 'aria-controls'), 'works-carousel-track');

  // as="div" emits explicit role="region" and labelledBy suppresses aria-label
  const divHtml = await container.renderToString(carouselMod.default, {
    props: { id: 'div-carousel', as: 'div', labelledBy: 'external-heading' },
    slots: { default: '<div>Slide</div>' },
  });
  const divRoot = queryOne(parse(divHtml), n => n.tagName === 'div' && getAttr(n, 'id') === 'div-carousel');
  assert.ok(divRoot);
  assert.equal(getAttr(divRoot, 'role'), 'region');
  assert.equal(getAttr(divRoot, 'aria-labelledby'), 'external-heading');
  assert.equal(getAttr(divRoot, 'aria-label'), undefined);

  // Missing id or accessible name fails loudly
  await assert.rejects(
    () => container.renderToString(carouselMod.default, { props: { id: '', label: 'Test' } }),
    /explicit "id"/,
  );
  await assert.rejects(
    () => container.renderToString(carouselMod.default, { props: { id: 'unnamed' } }),
    /accessible name/,
  );
});

test('PopoverMenu renders zero-JS <details> and fallbackHref modes, localized labels, custom trigger slot, and validates props', async () => {
  const detailsHtml = await container.renderToString(popoverMenuMod.default, {
    props: {
      id: 'locale-menu',
      triggerLabel: 'Langue : FR',
      panelLabel: 'Choisir la langue',
      align: 'end',
      placement: 'top',
    },
    slots: {
      default: '<ul class="popover-menu__list" role="list"><li><a href="/fr/" aria-current="page">Français</a></li><li><a href="/en/">English</a></li></ul>',
    },
  });

  const doc = parse(detailsHtml);
  const root = queryOne(doc, n => n.tagName === 'div' && getAttr(n, 'id') === 'locale-menu');
  assert.ok(root, 'PopoverMenu root renders');
  assert.equal(getAttr(root, 'data-popover-align'), 'end');
  assert.equal(getAttr(root, 'data-popover-placement'), 'top');
  assert.equal(getAttr(root, 'data-popover-fallback-mode'), 'details');
  assert.match(getAttr(root, 'style') || '', /--popover-menu-anchor:\s*--pm-locale-menu/);

  const trigger = queryOne(root, n => n.tagName === 'button' && getAttr(n, 'data-popover-trigger') !== undefined);
  assert.ok(trigger, 'Enhanced trigger button renders hidden until JS mounts');
  assert.equal(getAttr(trigger, 'hidden'), '');
  assert.equal(getAttr(trigger, 'aria-expanded'), 'false');
  assert.equal(getAttr(trigger, 'aria-controls'), 'locale-menu-panel');

  const details = queryOne(root, n => n.tagName === 'details' && getAttr(n, 'data-popover-disclosure') !== undefined);
  assert.ok(details, 'Zero-JS <details> disclosure renders by default');
  const summary = queryOne(details, n => n.tagName === 'summary');
  assert.ok(summary);
  assert.match(getTextContent(summary), /Langue : FR/);

  const panel = queryOne(details, n => getAttr(n, 'id') === 'locale-menu-panel');
  assert.ok(panel, 'Panel renders inside <details> for zero-JS');
  assert.equal(getAttr(panel, 'role'), 'group');
  assert.equal(getAttr(panel, 'aria-label'), 'Choisir la langue');
  assert.ok(!detailsHtml.includes('role="menu"'), 'Must not emit role="menu"');

  // Direct-link fallbackHref mode with custom slot="trigger"
  const linkHtml = await container.renderToString(popoverMenuMod.default, {
    props: {
      id: 'share-menu',
      fallbackHref: '/share/',
      labels: { triggerAriaLabel: 'Partager cette page' },
      showChevron: false,
      closeOnSelect: false,
    },
    slots: {
      trigger: '<span class="icon-only">•••</span>',
      default: '<a href="#copy">Copier le lien</a>',
    },
  });
  const linkDoc = parse(linkHtml);
  const linkRoot = queryOne(linkDoc, n => n.tagName === 'div' && getAttr(n, 'id') === 'share-menu');
  assert.equal(getAttr(linkRoot, 'data-popover-fallback-mode'), 'link');
  assert.equal(getAttr(linkRoot, 'data-popover-close-on-select'), 'false');
  assert.equal(queryOne(linkRoot, n => n.tagName === 'details'), null, 'fallbackHref mode omits <details>');
  const fallbackAnchor = queryOne(linkRoot, n => n.tagName === 'a' && getAttr(n, 'data-popover-fallback') === 'share-menu');
  assert.ok(fallbackAnchor);
  assert.equal(getAttr(fallbackAnchor, 'href'), '/share/');
  assert.equal(getAttr(fallbackAnchor, 'aria-label'), 'Partager cette page');

  // Required props & unsafe fallbackHref validation
  await assert.rejects(
    () => container.renderToString(popoverMenuMod.default, { props: { id: '', triggerLabel: 'Share' } }),
    /explicit "id"/,
  );
  await assert.rejects(
    () => container.renderToString(popoverMenuMod.default, { props: { id: 'no-label' } }),
    /trigger label/,
  );
  await assert.rejects(
    () => container.renderToString(popoverMenuMod.default, { props: { id: 'bad-href', triggerLabel: 'Share', fallbackHref: 'javascript:alert(1)' } }),
    /unsafe or invalid "fallbackHref"/,
  );
});

test('FilterBar renders zero-JS form and links modes, multi-facet controls, custom empty slot, and validates props', async () => {
  const formHtml = await container.renderToString(filterBarMod.default, {
    props: {
      id: 'dir-filter',
      targetId: 'dir-list',
      mode: 'form',
      action: '/directory/',
      label: 'Filtres du répertoire',
      labels: {
        sort: 'Trier par',
        apply: 'Appliquer',
        reset: 'Réinitialiser',
        count: '{visible} sur {total} éléments',
        emptyTitle: 'Aucun résultat',
      },
      facets: [
        {
          param: 'category',
          label: 'Catégorie',
          options: [
            { value: 'all', label: 'Tous' },
            { value: 'guide', label: 'Guides', count: 4 },
          ],
        },
      ],
      sortOptions: [
        { value: 'default', label: 'Par défaut' },
        { value: 'title-asc', label: 'Titre A-Z', by: 'title', direction: 'asc', type: 'text' },
      ],
      initialFilters: { category: 'guide' },
      initialTotal: 10,
      initialVisible: 4,
    },
  });

  const formDoc = parse(formHtml);
  const formRoot = queryOne(formDoc, n => n.tagName === 'section' && getAttr(n, 'id') === 'dir-filter');
  assert.ok(formRoot, 'FilterBar form root renders');
  assert.equal(getAttr(formRoot, 'aria-label'), 'Filtres du répertoire');
  assert.equal(getAttr(formRoot, 'data-filter-bar-mode'), 'form');
  assert.equal(getAttr(formRoot, 'data-filter-bar-has-active'), 'true');

  const formEl = queryOne(formRoot, n => n.tagName === 'form');
  assert.ok(formEl);
  assert.equal(getAttr(formEl, 'method'), 'get');
  assert.equal(getAttr(formEl, 'action'), '/directory/');

  const pressedBtn = queryOne(formRoot, n => n.tagName === 'button' && getAttr(n, 'data-filter-value') === 'guide');
  assert.ok(pressedBtn);
  assert.equal(getAttr(pressedBtn, 'aria-pressed'), 'true');
  assert.equal(getAttr(pressedBtn, 'aria-controls'), 'dir-list');

  const countNode = queryOne(formRoot, n => getAttr(n, 'data-filter-bar-count') !== undefined);
  assert.match(getTextContent(countNode), /4 sur 10 éléments/);

  const resetAnchor = queryOne(formRoot, n => n.tagName === 'a' && getAttr(n, 'data-filter-bar-reset') !== undefined);
  assert.ok(resetAnchor);
  assert.equal(getAttr(resetAnchor, 'href'), '/directory/');
  assert.equal(getAttr(resetAnchor, 'hidden'), undefined, 'Reset link visible when initial filter active');

  // Links mode with multi-facet + custom empty slot + zero-JS sort form
  const linksHtml = await container.renderToString(filterBarMod.default, {
    props: {
      id: 'archive-links',
      mode: 'links',
      action: '/archive/',
      as: 'nav',
      label: 'Archive filters',
      facets: [
        {
          param: 'type',
          label: 'Type',
          options: [
            { value: 'all', label: 'All' },
            { value: 'note', label: 'Notes' },
          ],
        },
        {
          param: 'tag',
          label: 'Tags',
          multiple: true,
          options: [
            { value: 'css', label: 'CSS' },
            { value: 'a11y', label: 'Accessibility' },
          ],
        },
      ],
      initialFilters: { type: 'note', tag: ['css'] },
      initialTotal: 5,
      initialVisible: 0,
    },
    slots: {
      default: '<ul role="list"><li data-filter-bar-item data-facet-type="note" data-facet-tag="a11y">Item</li></ul>',
      empty: '<p class="custom-empty">Custom empty state</p>',
    },
  });
  const linksDoc = parse(linksHtml);
  const linksRoot = queryOne(linksDoc, n => n.tagName === 'nav' && getAttr(n, 'id') === 'archive-links');
  assert.ok(linksRoot, 'FilterBar nav root renders in links mode');
  const currentNote = queryOne(linksRoot, n => n.tagName === 'a' && getAttr(n, 'data-filter-value') === 'note');
  assert.equal(getAttr(currentNote, 'aria-current'), 'true');
  const a11yLink = queryOne(linksRoot, n => n.tagName === 'a' && getAttr(n, 'data-filter-value') === 'a11y');
  assert.equal(getAttr(a11yLink, 'href'), '/archive/?type=note&tag=css&tag=a11y', 'Multi-facet link preserves active facets');
  const emptyWrap = queryOne(linksRoot, n => getAttr(n, 'data-filter-bar-empty') !== undefined);
  assert.equal(getAttr(emptyWrap, 'hidden'), undefined, 'Empty state renders unhidden when initialVisible is 0');
  assert.match(getTextContent(emptyWrap), /Custom empty state/);

  // Zero-JS action query preservation, empty-value select All option, single button + checkbox facet Apply preservation, and non-colliding emptyId attribute
  const edgeHtml = await container.renderToString(filterBarMod.default, {
    props: {
      id: 'edge-filter',
      mode: 'form',
      action: '/search?q=astro&category=stale',
      emptyId: 'external-empty',
      initialFilters: { category: 'guides' },
      facets: [
        {
          param: 'category',
          label: 'Category',
          control: 'buttons',
          options: [
            { value: 'all', label: 'All' },
            { value: 'guides', label: 'Guides' },
          ],
        },
        {
          param: 'day',
          label: 'Day',
          control: 'select',
          options: [
            { value: '', label: 'Any day' },
            { value: 'Mon', label: 'Monday' },
          ],
        },
        {
          param: 'tag',
          label: 'Tags',
          multiple: true,
          options: [{ value: 'a11y', label: 'A11y' }],
        },
      ],
    },
  });
  const edgeDoc = parse(edgeHtml);
  const edgeRoot = queryOne(edgeDoc, n => n.tagName === 'section' && getAttr(n, 'id') === 'edge-filter');
  assert.equal(getAttr(edgeRoot, 'data-filter-bar-empty-id'), 'external-empty');
  assert.equal(getAttr(edgeRoot, 'data-filter-bar-empty'), undefined, 'Root must not collide with internal data-filter-bar-empty');
  assert.equal(getAttr(edgeRoot, 'data-filter-bar-single-button-facet'), 'category');
  const edgeForm = queryOne(edgeRoot, n => n.tagName === 'form');
  assert.equal(getAttr(edgeForm, 'action'), '/search', 'Query string split from GET form action');
  const preservedQ = queryOne(edgeForm, n => n.tagName === 'input' && getAttr(n, 'type') === 'hidden' && getAttr(n, 'name') === 'q');
  assert.ok(preservedQ, 'Unrelated action query parameter emitted as hidden input');
  assert.equal(getAttr(preservedQ, 'value'), 'astro');
  const staleHidden = queryOne(edgeForm, n => n.tagName === 'input' && getAttr(n, 'type') === 'hidden' && getAttr(n, 'name') === 'category');
  assert.equal(staleHidden, null, 'Managed facet param from action is not duplicated as hidden input');
  const emptyValOpt = queryOne(edgeForm, n => n.tagName === 'option' && getAttr(n, 'value') === '');
  assert.ok(emptyValOpt && getAttr(emptyValOpt, 'selected') !== undefined, 'Empty-value All select option receives selected attribute');
  const applyBtn = queryOne(edgeForm, n => n.tagName === 'button' && getAttr(n, 'data-filter-bar-submit') !== undefined);
  assert.equal(getAttr(applyBtn, 'name'), 'category');
  assert.equal(getAttr(applyBtn, 'value'), 'guides');

  // Prop validation errors
  await assert.rejects(
    () => container.renderToString(filterBarMod.default, { props: { id: '' } }),
    /explicit "id"/,
  );
  await assert.rejects(
    () => container.renderToString(filterBarMod.default, { props: { id: 'bad-action', action: 'javascript:alert(1)' } }),
    /unsafe or invalid "action"/,
  );
  await assert.rejects(
    () => container.renderToString(filterBarMod.default, {
      props: {
        id: 'bad-opt',
        mode: 'links',
        facets: [{ param: 'cat', label: 'Cat', options: [{ value: 'x', label: 'X', href: 'data:text/html,x' }] }],
      },
    }),
    /unsafe or invalid "href"/,
  );
  await assert.rejects(
    () => container.renderToString(filterBarMod.default, {
      props: {
        id: 'dup-facet',
        facets: [
          { param: 'cat', label: 'Cat 1', options: [] },
          { param: 'cat', label: 'Cat 2', options: [] },
        ],
      },
    }),
    /duplicate facet param/,
  );
  await assert.rejects(
    () => container.renderToString(filterBarMod.default, {
      props: {
        id: 'sort-collision',
        sortParam: 'cat',
        facets: [{ param: 'cat', label: 'Cat', options: [] }],
        sortOptions: [{ value: 'default', label: 'Default' }],
      },
    }),
    /collides with a facet param/,
  );
});
