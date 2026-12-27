  const QUICK_TAGS = [
    { id: 'keep', label: 'Keep / On track' },
    { id: 'too-generic', label: 'Too generic' },
    { id: 'too-busy', label: 'Too busy' },
    { id: 'too-wordy', label: 'Too wordy' },
    { id: 'wrong-tone', label: 'Wrong tone' },
    { id: 'off-brand', label: 'Off-brand' },
    { id: 'too-much-motion', label: 'Too much motion' },
    { id: 'spacing-off', label: 'Spacing off' },
  ];

  const DIRECTIONS = [
    { id: 'approve', label: 'Approve / Settled' },
    { id: 'on_track', label: 'On track' },
    { id: 'refine', label: 'Close, refine' },
    { id: 'rethink', label: 'Rethink from scratch' },
  ];

  const SKIP_COPY_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'IMG', 'SVG', 'VIDEO', 'AUDIO', 'CANVAS', 'IFRAME']);

  const STRESS_PRESETS = new Set(['real', 'long-copy', 'short-copy', 'no-media', 'many-items', 'empty']);

  const STRESS_COPY = {
    en: {
      headingTail: [
        'for everyday teams',
        'with clear pricing',
        'across every device',
        'built to last',
      ],
      navTail: [
        'and full details',
        'for your team',
        'available today',
        'overview',
      ],
      bodySentences: [
        'Every section stays clear when editorial teams add longer titles, extra metadata, or seasonal announcements before a launch.',
        'Visitors can scan the key details quickly, compare available options without guessing, and reach the right next step on mobile or desktop.',
        'Consistent spacing, reliable contrast, and flexible card heights keep the page balanced even when real content grows over time.',
        'Teams publish updates directly from the CMS while keeping headings readable, actions unmistakable, and navigation easy to follow.',
      ],
      shortFallbacks: ['Key overview', 'Explore details', 'Local service', 'Ready today'],
    },
    fr: {
      headingTail: [
        'pour chaque équipe',
        'avec des délais clairs',
        'sur tous les écrans',
        'pensé pour durer',
      ],
      navTail: [
        'et détails complets',
        'pour votre équipe',
        'disponible ici',
        'aperçu général',
      ],
      bodySentences: [
        'Chaque section reste équilibrée lorsque les équipes ajoutent des titres plus longs, des précisions pratiques ou des annonces saisonnières.',
        'Les visiteurs repèrent rapidement les informations essentielles, comparent les possibilités sans hésitation et passent à l’action facilement.',
        'Des espacements réguliers, un contraste fiable et des cartes souples préservent la hiérarchie même quand le contenu réel s’allonge.',
        'Les publications se font simplement depuis le CMS tout en gardant des titres lisibles, des boutons clairs et une navigation fluide.',
      ],
      shortFallbacks: ['Vue d’ensemble', 'Voir le détail', 'Service local', 'Disponible ici'],
    },
  };

  function stripTrailingDangling(str, lang = 'en') {
    const stopWords = lang === 'fr'
      ? /\s+(?:de|du|des|et|ou|pour|avec|sur|dans|les|la|le|un|une|au|aux|en|par)$/i
      : /\s+(?:for|with|and|or|to|of|the|a|an|in|on|at|by|from|into)$/i;
    let out = String(str || '').replace(/[,:;–—-]+$/g, '').trim();
    for (let i = 0; i < 3; i++) {
      const next = out.replace(stopWords, '').replace(/[,:;–—-]+$/g, '').trim();
      if (next === out) break;
      out = next;
    }
    return out;
  }

  function normalizeStressPreset(raw) {
    const val = String(raw ?? '').trim().toLowerCase();
    return STRESS_PRESETS.has(val) ? val : 'real';
  }

  function detectStressLang(doc = document) {
    const lang = String(doc?.documentElement?.getAttribute?.('lang') || '').trim().toLowerCase();
    return lang.startsWith('fr') ? 'fr' : 'en';
  }

  function truncateWordBoundary(raw, maxLen = 36) {
    const clean = String(raw || '').replace(/[<>&"']/g, '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    const sliced = clean.slice(0, maxLen);
    const lastSpace = sliced.lastIndexOf(' ');
    const cut = lastSpace >= Math.floor(maxLen * 0.45) ? sliced.slice(0, lastSpace) : sliced;
    return `${cut.replace(/[\s,.;:–—-]+$/g, '')}…`;
  }

  function makeNoMediaSvgUri(width, height, altText = '', lang = 'en') {
    const w = Math.max(120, Math.min(1600, Math.round(Number(width) || 640)));
    const h = Math.max(90, Math.min(1200, Math.round(Number(height) || 400)));
    const label = lang === 'fr' ? 'Média manquant' : 'No media';
    const sub = truncateWordBoundary(altText, 36);
    const fs = Math.max(13, Math.min(28, Math.round(Math.min(w, h) * 0.08)));
    const subFs = Math.max(10, Math.min(Math.round(fs * 0.62), Math.floor((w * 0.84) / Math.max(12, sub.length * 0.56))));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">`
      + `<rect width="${w}" height="${h}" fill="#27272a"/>`
      + `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" fill="none" stroke="#52525b" stroke-width="2" stroke-dasharray="8 6"/>`
      + `<line x1="0" y1="0" x2="${w}" y2="${h}" stroke="#3f3f46" stroke-width="1.5"/>`
      + `<line x1="${w}" y1="0" x2="0" y2="${h}" stroke="#3f3f46" stroke-width="1.5"/>`
      + `<text x="50%" y="${sub ? '47%' : '51%'}" dominant-baseline="middle" text-anchor="middle" fill="#e4e4e7" font-family="system-ui,sans-serif" font-size="${fs}" font-weight="600">${label}</text>`
      + (sub ? `<text x="50%" y="58%" dominant-baseline="middle" text-anchor="middle" fill="#a1a1aa" font-family="system-ui,sans-serif" font-size="${subFs}">${sub}</text>` : '')
      + `</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function isSkippedStressElement(el) {
    if (!el || el.nodeType !== 1) return true;
    const tag = el.tagName.toUpperCase();
    if (/^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|OPTION|SVG|MATH|TEMPLATE)$/.test(tag)) return true;
    if (el.closest?.('baseline-review-overlay, [data-baseline-review], svg')) return true;
    return false;
  }

  function shouldExpandText(trimmed) {
    if (!trimmed || trimmed.length < 2) return false;
    // Skip pure numbers, prices, timestamps, or punctuation-only strings.
    if (/^[\d\s.,:;+%$€£¥₹CHF/\\()[\]{}<>@#&*!?–—-]+$/i.test(trimmed)) return false;
    return /[a-zA-ZÀ-ÖØ-öø-ÿ]/.test(trimmed);
  }

  function isHeaderBrandWordmark(el) {
    if (!el || el.nodeType !== 1) return false;
    // Keep site brand wordmark links intact so narrow phone headers do not break mid-word.
    if (el.closest?.('.brand, .site-brand, .wordmark, .site-title, .site-logo, [class*="brand"], [class*="wordmark"], [class*="site-title"], [class*="site-name"]')) {
      return true;
    }
    const header = el.closest?.('header, [role="banner"]');
    if (!header) return false;
    const link = el.closest?.('a[href]');
    if (link && header.contains(link)) {
      if (link.closest?.('ul, ol, menu')) return false;
      const href = String(link.getAttribute('href') || '').trim();
      const cls = String(link.className || '');
      if (/^#(?:main|content|main-content)/i.test(href) || /\bskip\b/i.test(cls)) return false;
      if (/^(?:\/(?:#(?:top)?)?|\.\/(?:#(?:top)?)?|\/?index\.html?(?:#(?:top)?)?|\/[a-z]{2}(?:-[a-z]{2})?\/?(?:#(?:top)?)?|#top|#)$/i.test(href)) return true;
      if (/\b(?:logo|brand|wordmark|home|site-title|site-name)\b/i.test(cls)) return true;
      if (/\bhome\b/i.test(String(link.getAttribute('aria-label') || ''))) return true;
      return false;
    }
    const container = el.closest?.('span, strong, p, div');
    if (container && header.contains(container) && !container.closest?.('ul, ol, menu')) {
      const cls = String(container.className || '');
      if (/\b(?:logo|brand|wordmark|site-title|site-name)\b/i.test(cls)) return true;
    }
    return false;
  }

  function isCompactHeaderMenuToggle(el) {
    if (!el || el.nodeType !== 1) return false;
    const header = el.closest?.('header, [role="banner"]');
    if (!header) return false;
    const ctrl = el.closest?.('button, summary, [role="button"], label, a[href^="#"]');
    if (!ctrl || !header.contains(ctrl)) return false;
    if (ctrl.closest?.('ul, ol')) return false;
    const txt = String(ctrl.textContent || '').replace(/\s+/g, ' ').trim();
    if (txt.length > 24) return false;
    if (ctrl.tagName === 'A') {
      const href = String(ctrl.getAttribute('href') || '').trim();
      return txt.length <= 16 && /^#(?:menu|nav|navigation|drawer|mobile[-_]?nav)\b/i.test(href);
    }
    if (ctrl.tagName === 'SUMMARY' && ctrl.closest?.('details')) return true;
    if (
      ctrl.hasAttribute('aria-controls')
      || ctrl.hasAttribute('aria-expanded')
      || ctrl.hasAttribute('aria-haspopup')
      || ctrl.hasAttribute('popovertarget')
      || ctrl.hasAttribute('data-menu-toggle')
      || ctrl.hasAttribute('data-nav-toggle')
      || ctrl.hasAttribute('data-mobile-nav')
      || ctrl.hasAttribute('data-drawer-toggle')
    ) {
      return true;
    }
    const meta = `${ctrl.className || ''} ${ctrl.id || ''} ${ctrl.getAttribute('aria-label') || ''}`;
    if (
      /(?:^|[\s_-])(?:hamburger|burger|(?:menu|nav|mobile|drawer)[-_](?:toggle|btn|button|trigger|open|close|control)|(?:open|close|toggle)[-_]?(?:menu|nav|drawer))(?=$|[\s_-])/i.test(meta)
      || /(?:^|\s)menu(?=$|\s)/i.test(meta)
    ) {
      return true;
    }
    if (txt.length <= 16 && /^(?:menu|nav|navigation|close|fermer|ouvrir|menü|menú|toggle(?:\s+menu)?|open\s+menu|close\s+menu)$/i.test(txt)) {
      return true;
    }
    return false;
  }

  function expandTextRealistic(raw, el, idx, lang) {
    const bank = STRESS_COPY[lang] || STRESS_COPY.en;
    const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
    const lead = match ? match[1] : '';
    const trimmed = match ? match[2] : raw.trim();
    const trail = match ? match[3] : '';
    if (!shouldExpandText(trimmed)) return raw;
    if (isHeaderBrandWordmark(el) || isCompactHeaderMenuToggle(el)) return raw;
    const tag = (el?.tagName || '').toUpperCase();
    const inNavOrBtn = tag === 'A' || tag === 'BUTTON' || Boolean(el?.closest?.('nav, header, [role="banner"], button'));
    const isHeading = /^H[1-6]$/.test(tag) || Boolean(el?.closest?.('h1,h2,h3,h4,h5,h6'));
    const targetLen = Math.max(trimmed.length + 12, Math.round(trimmed.length * 1.8));
    if (inNavOrBtn && trimmed.length <= 36) {
      const tail = bank.navTail[idx % bank.navTail.length];
      return `${lead}${trimmed} ${tail}${trail}`;
    }
    if (isHeading) {
      let out = trimmed;
      let cursor = idx;
      // Add complete short natural clauses without slicing mid-phrase.
      while (out.length < targetLen && cursor < idx + 3) {
        const clause = bank.headingTail[cursor % bank.headingTail.length];
        out += ` ${clause}`;
        cursor += 1;
      }
      return `${lead}${stripTrailingDangling(out, lang)}${trail}`;
    }
    let out = trimmed;
    let cursor = idx;
    while (out.length < targetLen && cursor < idx + 6) {
      const s = bank.bodySentences[cursor % bank.bodySentences.length];
      const sep = /[.!?…]$/.test(out) ? ' ' : '. ';
      out += sep + s;
      cursor += 1;
    }
    return `${lead}${out}${trail}`;
  }

  function compressTextRealistic(raw, el, idx, lang) {
    const bank = STRESS_COPY[lang] || STRESS_COPY.en;
    const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
    const lead = match ? match[1] : '';
    const trimmed = match ? match[2] : raw.trim();
    const trail = match ? match[3] : '';
    if (!shouldExpandText(trimmed)) return raw;
    if (isHeaderBrandWordmark(el) || isCompactHeaderMenuToggle(el)) return raw;
    const words = trimmed.split(/\s+/).filter(Boolean);
    const tag = (el?.tagName || '').toUpperCase();
    const inNavOrBtn = tag === 'A' || tag === 'BUTTON' || Boolean(el?.closest?.('nav, button'));
    const maxWords = inNavOrBtn ? 2 : (words.length >= 6 ? 3 : 2);
    if (words.length <= maxWords) return raw;
    let slice = words.slice(0, maxWords).join(' ').replace(/[,:;–—-]+$/, '');
    if (slice.length < 3) slice = bank.shortFallbacks[idx % bank.shortFallbacks.length];
    return `${lead}${slice}${trail}`;
  }

  function findRepeatableContainers(doc) {
    const root = doc.querySelector('main') || doc.body;
    if (!root) return [];
    const candidates = Array.from(root.querySelectorAll('ul, ol, div, section, [class*="grid"], [class*="list"]'));
    const matched = [];
    for (const el of candidates) {
      if (isSkippedStressElement(el)) continue;
      if (el.closest?.('nav, header, footer, form, table, select')) continue;
      if (el.tagName === 'SECTION' && el.parentElement === root) {
        const secKids = Array.from(el.children).filter((c) => c.tagName === 'SECTION');
        if (secKids.length < 2) continue;
      }
      const children = Array.from(el.children).filter((c) => !isSkippedStressElement(c));
      if (children.length < 2 || children.length > 24) continue;
      const firstTag = children[0].tagName;
      if (/^(H[1-6]|SCRIPT|STYLE|BR|HR|INPUT|LABEL|BUTTON)$/.test(firstTag)) continue;
      const sameTag = children.filter((c) => c.tagName === firstTag).length;
      if (sameTag !== children.length) continue;
      // Prefer genuine card/list items rather than top-level wrapper divs containing sections/h1.
      if (el.tagName === 'DIV' && children.some((c) => c.tagName === 'MAIN' || c.tagName === 'HEADER' || c.tagName === 'FOOTER' || c.querySelector?.('h1'))) {
        continue;
      }
      // Exclude pure CTA/button/link clusters (e.g., Hero primary + secondary buttons).
      const allActionLinks = children.every((c) => c.tagName === 'A' || c.tagName === 'BUTTON');
      if (allActionLinks && !children.some((c) => c.querySelector?.('img, picture, video, figure, h1, h2, h3, h4, h5, h6, p, ul, ol'))) {
        continue;
      }
      const isList = el.tagName === 'UL' || el.tagName === 'OL';
      const isCardGroup = children.every((c) => /^(ARTICLE|LI|FIGURE)$/.test(c.tagName) || /card|item|post|entry|tile|member|feature|plan|quote/i.test(String(c.className || '')));
      const cs = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' ? window.getComputedStyle(el) : null;
      const isGridOrFlex = Boolean(cs && (cs.display.includes('grid') || cs.display.includes('flex')));
      if (!isList && !isCardGroup && !isGridOrFlex) continue;
      matched.push(el);
    }
    // Keep only outermost non-nested containers so transforms don't double-apply.
    return matched.filter((el) => !matched.some((other) => other !== el && other.contains(el)));
  }

  function restoreStressSnapshot(snapshot) {
    if (!snapshot) return;
    for (const entry of snapshot.clonedNodes || []) {
      try { entry.remove(); } catch {}
    }
    for (const entry of snapshot.emptiedContainers || []) {
      try {
        if (!entry.nodes || !entry.nodes.length) continue;
        if (entry.hadAttr) entry.el.setAttribute('data-br-stress-empty', entry.attrVal);
        else entry.el.removeAttribute('data-br-stress-empty');
        entry.el.textContent = '';
        for (const child of entry.nodes) entry.el.appendChild(child);
      } catch {}
    }
    for (const entry of snapshot.textNodes || []) {
      try { entry.node.nodeValue = entry.value; } catch {}
    }
    for (const entry of snapshot.sources || []) {
      try {
        for (const [attr, prev] of entry.attrs) {
          if (prev.present) entry.el.setAttribute(attr, prev.value);
          else entry.el.removeAttribute(attr);
        }
      } catch {}
    }
    for (const entry of snapshot.images || []) {
      try {
        for (const [attr, prev] of entry.attrs) {
          if (prev.present) entry.img.setAttribute(attr, prev.value);
          else entry.img.removeAttribute(attr);
        }
      } catch {}
    }
    if (snapshot.rootHadAttr) {
      document.documentElement.setAttribute('data-br-stress', snapshot.rootAttrVal);
    } else {
      document.documentElement.removeAttribute('data-br-stress');
    }
  }

  function applyStressTransform(doc, rawPreset, prevSnapshot = null) {
    if (prevSnapshot) restoreStressSnapshot(prevSnapshot);
    const preset = normalizeStressPreset(rawPreset);
    if (preset === 'real' || !doc?.body) return { preset: 'real', snapshot: null };

    const snapshot = {
      preset,
      lang: detectStressLang(doc),
      rootHadAttr: doc.documentElement.hasAttribute('data-br-stress'),
      rootAttrVal: doc.documentElement.getAttribute('data-br-stress') || '',
      textNodes: [],
      images: [],
      sources: [],
      clonedNodes: [],
      emptiedContainers: [],
    };
    doc.documentElement.setAttribute('data-br-stress', preset);

    if (preset === 'long-copy' || preset === 'short-copy') {
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent || isSkippedStressElement(parent)) return NodeFilter.FILTER_REJECT;
          return node.nodeValue && node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        },
      });
      const nodes = [];
      let cur;
      while ((cur = walker.nextNode())) nodes.push(cur);
      nodes.forEach((node, idx) => {
        const before = node.nodeValue;
        const after = preset === 'long-copy'
          ? expandTextRealistic(before, node.parentElement, idx, snapshot.lang)
          : compressTextRealistic(before, node.parentElement, idx, snapshot.lang);
        if (after !== before) {
          snapshot.textNodes.push({ node, value: before });
          node.nodeValue = after;
        }
      });
    } else if (preset === 'no-media') {
      const saveAttrs = (el, names) => names.map((name) => [name, { present: el.hasAttribute(name), value: el.getAttribute(name) }]);
      const imgs = Array.from(doc.querySelectorAll('img'));
      for (const img of imgs) {
        if (isSkippedStressElement(img)) continue;
        const rawSrc = img.getAttribute('src') || '';
        const alt = img.getAttribute('alt') || '';
        const cls = String(img.className || '');
        if (/\b(logo|icon|badge|mark)\b/i.test(alt) || /\b(logo|icon|badge|mark)\b/i.test(cls)) continue;
        const r = img.getBoundingClientRect();
        const attrW = Number(img.getAttribute('width')) || 0;
        const attrH = Number(img.getAttribute('height')) || 0;
        const estW = r.width || img.naturalWidth || attrW;
        const estH = r.height || img.naturalHeight || attrH;
        const isSvgAsset = /\.svg(?:[?#]|$)/i.test(rawSrc) || /^data:image\/svg\+xml/i.test(rawSrc);
        if (isSvgAsset && Math.max(estW, estH) < 120) continue;
        if (estW > 0 && estH > 0 && Math.max(estW, estH) < 64) continue;
        if (img.closest?.('header a[href="/"], header a[href="./"], header a[href="index.html"]') && estW > 0 && estW < 220 && estH < 80) continue;

        const pic = img.closest?.('picture');
        if (pic) {
          for (const source of pic.querySelectorAll('source')) {
            if (!snapshot.sources.some((s) => s.el === source)) {
              snapshot.sources.push({ el: source, attrs: saveAttrs(source, ['srcset', 'sizes']) });
              source.removeAttribute('srcset');
              source.removeAttribute('sizes');
            }
          }
        }
        snapshot.images.push({ img, attrs: saveAttrs(img, ['src', 'srcset', 'sizes', 'style', 'data-br-stress-nomedia']) });
        const svgW = estW || 640;
        const svgH = estH || 400;
        img.setAttribute('src', makeNoMediaSvgUri(svgW, svgH, alt, snapshot.lang));
        img.removeAttribute('srcset');
        img.removeAttribute('sizes');
        img.setAttribute('data-br-stress-nomedia', '1');
        if (!img.style.aspectRatio && svgW > 0 && svgH > 0) {
          img.style.aspectRatio = `${Math.round(svgW)} / ${Math.round(svgH)}`;
        }
      }
    } else if (preset === 'many-items') {
      const containers = findRepeatableContainers(doc);
      for (const container of containers) {
        const origChildren = Array.from(container.children).filter((c) => !isSkippedStressElement(c));
        const targetTotal = Math.min(24, Math.max(origChildren.length + 4, Math.ceil(origChildren.length * 2.5)));
        const addCount = Math.max(0, targetTotal - origChildren.length);
        for (let i = 0; i < addCount; i++) {
          const clone = origChildren[i % origChildren.length].cloneNode(true);
          if (clone.id) clone.removeAttribute('id');
          for (const idEl of clone.querySelectorAll?.('[id]') || []) idEl.removeAttribute('id');
          clone.setAttribute('data-br-stress-clone', '1');
          container.appendChild(clone);
          snapshot.clonedNodes.push(clone);
        }
      }
    } else if (preset === 'empty') {
      const containers = findRepeatableContainers(doc);
      for (const container of containers) {
        if (container.querySelector?.('h1')) continue;
        if (container.closest?.('[class*="hero"], #hero') && Array.from(container.children).every((c) => c.tagName === 'A' || c.tagName === 'BUTTON')) continue;
        snapshot.emptiedContainers.push({
          el: container,
          nodes: Array.from(container.childNodes),
          hadAttr: container.hasAttribute('data-br-stress-empty'),
          attrVal: container.getAttribute('data-br-stress-empty') || '',
        });
        container.textContent = '';
        container.setAttribute('data-br-stress-empty', '1');
      }
    }
    return { preset, snapshot };
  }

  const ICONS = {
    comment: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3.5A1.5 1.5 0 0 1 4.5 2h7A1.5 1.5 0 0 1 13 3.5v6A1.5 1.5 0 0 1 11.5 11H7l-3 2.5V11h-.5A1.5 1.5 0 0 1 2 9.5v-6Z"/></svg>',
    tune: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/><circle cx="5.5" cy="4.5" r="1.4" fill="currentColor"/><circle cx="10.5" cy="8" r="1.4" fill="currentColor"/><circle cx="7" cy="11.5" r="1.4" fill="currentColor"/></svg>',
    editText: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.2 2.3a1.6 1.6 0 0 1 2.3 2.3L6 12.1 2.8 13l.9-3.2 7.5-7.5Z"/></svg>',
    pause: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 3.5v9M10 3.5v9"/></svg>',
    notes: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 4h10M3 8h10M3 12h6"/></svg>',
    copy: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V3.5A1 1 0 0 0 9.5 2.5h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/></svg>',
    send: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 2.5 7 9M13.5 2.5l-4 11-2.5-4.5L2.5 6.5l11-4Z"/></svg>',
    collapse: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 6 3 3 3-3M4 11.5h8"/></svg>',
    expand: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 10 3-3 3 3"/></svg>',
  };

  function rawCopyText(el) {
    if (!el) return '';
    return String(el.innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 1000);
  }

  function normalizeRoute(p) {
    const raw = String(p || '/').split('?')[0].split('#')[0] || '/';
    return /^\/(?:index\.html?)?$/i.test(raw) ? '/' : raw;
  }

  function currentRoute() {
    return normalizeRoute(window.location.pathname);
  }

  function pageHref(page) {
    const clean = String(page || '').replace(/^\/+/, '');
    return !clean || /^index\.html?$/i.test(clean) ? '/' : '/' + clean;
  }

  function formatMarkdown(comments, meta = null) {
    const headerParts = [];
    if (meta && meta.mark !== null && meta.mark !== undefined) headerParts.push(`Mark: ${meta.mark}/10`);
    if (meta && meta.direction) headerParts.push(`Direction: ${meta.direction}`);
    const headerLines = [];
    if (headerParts.length) headerLines.push(`**${headerParts.join(' | ')}**`);
    if (meta && meta.sendNote) headerLines.push(`Overall note: ${meta.sendNote}`);
    const header = headerLines.join('\n');

    const body = comments.map((c, idx) => {
      const box = c.box ? ` (${c.box.width}×${c.box.height})` : '';
      const vp = c.viewport ? ` @ ${c.viewport.width}×${c.viewport.height}` : '';
      const grp = Array.isArray(c.group) && c.group.length > 1 ? ` (+${c.group.length - 1} more)` : '';
      const styleObj = c.styles || (Array.isArray(c.group) && c.group[0]?.styles);
      const styleStr = styleObj && typeof styleObj === 'object' ? Object.entries(styleObj).map(([k, v]) => `${k}=${v}`).join(', ') : '';
      const styleLine = styleStr ? `\n   styles:  ${styleStr}` : '';
      const srcLoc = c.source?.file ? `${c.source.file}${c.source.line ? `:${c.source.line}${c.source.column ? `:${c.source.column}` : ''}` : ''}` : (c.source?.island || '');
      const sourceLine = srcLoc ? `\n   source:  ${srcLoc}` : '';
      const regionLine = c.region ? `\n   region:  ${c.region.width}×${c.region.height} at ${c.region.x},${c.region.y}` : '';
      const nearbyStr = Array.isArray(c.nearby) && c.nearby.length ? c.nearby.map((n) => n.selector || n.label).filter(Boolean).join(', ') : '';
      const nearbyLine = nearbyStr ? `\n   nearby:  ${nearbyStr}` : '';
      const tagsStr = Array.isArray(c.tags) && c.tags.length ? c.tags.join(', ') : '';
      const tagsLine = tagsStr ? `\n   tags:    ${tagsStr}` : '';
      const tunerStr = Array.isArray(c.tunerChanges) && c.tunerChanges.length
        ? c.tunerChanges.map((t) => `${t.target} ${t.property}: ${t.before} -> ${t.after}`).join('; ')
        : '';
      const tunerLine = tunerStr ? `\n   changes: ${tunerStr}` : '';
      const copyStr = Array.isArray(c.copyChanges) && c.copyChanges.length
        ? c.copyChanges.map((ch) => `"${ch.before}" -> "${ch.after}"`).join('; ')
        : '';
      const copyLine = copyStr ? `\n   copy:    ${copyStr}` : '';
      const stressLine = c.stressPreset ? `\n   stress:  ${c.stressPreset}` : '';
      const scopeTag = c.kind === 'site' || c.scope === 'shared' ? ' [shared]' : '';
      const textLine = c.text ? `\n   ${c.text}` : '';
      return `${idx + 1}. [${c.id}] ${c.page}${vp}${scopeTag} — \`${c.selector}\`${grp}${box}${stressLine}${sourceLine}${styleLine}${regionLine}${nearbyLine}${tagsLine}${tunerLine}${copyLine}${textLine}`;
    }).join('\n\n');
    return header ? (body ? `${header}\n\n${body}` : header) : body;
  }
