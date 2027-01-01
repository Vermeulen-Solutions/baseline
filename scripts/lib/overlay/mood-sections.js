  Object.assign(BaselineReviewOverlay.prototype, {
    _collectPageMedia() {
      const seen = new Set();
      const out = [];
      for (const img of document.querySelectorAll('img')) {
        if (img.closest('baseline-review-overlay')) continue;
        const raw = img.getAttribute('src') || img.currentSrc || '';
        if (!raw || raw.startsWith('data:')) continue;
        const rect = img.getBoundingClientRect();
        if (rect.width < 48 || rect.height < 36) continue;
        const key = raw.slice(0, 320);
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(key);
        if (out.length >= 8) break;
      }
      return out;
    },

    _cssColorToHex(raw) {
      const val = String(raw || '').trim();
      if (!val) return null;
      if (/^#[0-9a-f]{6}$/i.test(val)) return val.toLowerCase();
      if (/^#[0-9a-f]{3}$/i.test(val)) {
        return '#' + val[1] + val[1] + val[2] + val[2] + val[3] + val[3];
      }
      try {
        const probe = document.createElement('span');
        probe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;color:' + val;
        document.body.appendChild(probe);
        const computed = window.getComputedStyle(probe).color;
        probe.remove();
        const canvas = this._colorCanvas || (this._colorCanvas = document.createElement('canvas'));
        canvas.width = 1;
        canvas.height = 1;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return null;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = computed || val;
        ctx.fillRect(0, 0, 1, 1);
        const d = ctx.getImageData(0, 0, 1, 1).data;
        const hex = (n) => n.toString(16).padStart(2, '0');
        return `#${hex(d[0])}${hex(d[1])}${hex(d[2])}`;
      } catch {
        return null;
      }
    },

    _postMoodBaseline() {
      const moodStyle = document.getElementById('__br-mood');
      const prevMoodDisabled = moodStyle ? moodStyle.disabled : false;
      if (moodStyle) moodStyle.disabled = true;
      const colors = {};
      let radiusPx = null;
      let displayBasePx = null;
      let rhythmBasePx = null;
      try {
        const cs = window.getComputedStyle(document.documentElement);
        const tokenOrder = [
          '--color-page',
          '--color-surface',
          '--color-text',
          '--color-muted',
          '--color-action',
          '--color-action-strong',
          '--color-on-action',
          '--color-link',
          '--color-focus',
        ];
        for (const name of tokenOrder) {
          const raw = cs.getPropertyValue(name).trim();
          if (!raw) continue;
          const hex = this._cssColorToHex(raw);
          if (hex) colors[name] = hex;
        }
        const radRaw = cs.getPropertyValue('--radius-card').trim();
        if (radRaw) {
          const probe = document.createElement('div');
          probe.style.cssText = `position:fixed;left:-9999px;top:-9999px;border-radius:${radRaw};`;
          document.body.appendChild(probe);
          const parsed = parseFloat(window.getComputedStyle(probe).borderTopLeftRadius);
          probe.remove();
          if (Number.isFinite(parsed)) radiusPx = Math.round(parsed);
        }
        for (const h of document.querySelectorAll('h1, h2')) {
          if (h.closest('baseline-review-overlay')) continue;
          const base = parseFloat(window.getComputedStyle(h).fontSize);
          if (Number.isFinite(base) && base > 0) {
            displayBasePx = Math.round(base * 100) / 100;
            break;
          }
        }
        for (const s of document.querySelectorAll('main > section, section')) {
          if (s.closest('baseline-review-overlay')) continue;
          const top = parseFloat(window.getComputedStyle(s).paddingTop) || 0;
          if (Number.isFinite(top) && top > 8) {
            rhythmBasePx = Math.round(top * 100) / 100;
            break;
          }
        }
      } finally {
        if (moodStyle) moodStyle.disabled = prevMoodDisabled;
      }
      const scaleTokens = measureScaleTokens();
      this._postToShell({ type: 'baseline-review:mood-data', colors, radiusPx, displayBasePx, rhythmBasePx, scaleTokens });
    },

    _applyMood(mood) {
      this._lastMood = mood && typeof mood === 'object' ? { ...mood } : null;
      const existingStyle = document.getElementById('__br-mood');
      const prevStyleDisabled = existingStyle ? existingStyle.disabled : false;
      const rootVars = [];
      if (mood.colors && typeof mood.colors === 'object') {
        for (const [k, v] of Object.entries(mood.colors)) {
          if (/^--[a-z0-9-]+$/i.test(k) && /^#[0-9a-f]{6}$/i.test(String(v))) {
            rootVars.push(`${k}: ${v} !important;`);
          }
        }
      }
      const safeRadiusToken = typeof mood.radiusToken === 'string' && /^--[a-zA-Z0-9_-]{1,64}$/.test(mood.radiusToken)
        ? mood.radiusToken
        : '';
      if (safeRadiusToken && safeRadiusToken !== '--radius-card') {
        rootVars.push(`--radius-card: var(${safeRadiusToken}) !important;`);
      } else if (typeof mood.radiusPx === 'number' && Number.isFinite(mood.radiusPx)) {
        rootVars.push(`--radius-card: ${Math.max(0, Math.min(48, Math.round(mood.radiusPx)))}px !important;`);
      }

      const rawSpec = mood.fontSpec && typeof mood.fontSpec === 'object' ? mood.fontSpec : null;
      const safeFontVal = (val) => {
        const s = String(val ?? '').trim();
        return s && !/[{};<>]/.test(s) && s.length <= 160 ? s : '';
      };
      const fontSpec = rawSpec && (safeFontVal(rawSpec.display) || safeFontVal(rawSpec.body))
        ? { display: safeFontVal(rawSpec.display), body: safeFontVal(rawSpec.body) }
        : null;
      const fontLinkId = '__br-mood-fonts';
      const link = document.getElementById(fontLinkId);
      if (link) link.remove();
      if (fontSpec) {
        if (fontSpec.display) rootVars.push(`--font-display: ${fontSpec.display} !important;`);
        if (fontSpec.body) rootVars.push(`--font-body: ${fontSpec.body} !important;`);
      }

      const cssLines = [];
      if (rootVars.length) cssLines.push(`:root { ${rootVars.join(' ')} }`);
      if (mood.compass === true && mood.colors && typeof mood.colors === 'object') {
        const safeHex = (val) => (/^#[0-9a-f]{6}$/i.test(String(val ?? '')) ? String(val) : '');
        const pageBg = safeHex(mood.colors['--color-page']);
        const textCol = safeHex(mood.colors['--color-text']);
        const mutedCol = safeHex(mood.colors['--color-muted']);
        const surfaceBg = safeHex(mood.colors['--color-surface']);
        const borderCol = safeHex(mood.colors['--color-border']);
        const actBg = safeHex(mood.colors['--color-action']);
        const onAct = safeHex(mood.colors['--color-on-action']);
        const linkCol = safeHex(mood.colors['--color-link']);
        if (rootVars.length) {
          cssLines.push(`html[data-surface], html[data-palette] { ${rootVars.join(' ')} }`);
        }
        const bodyProps = [];
        if (pageBg) bodyProps.push(`background-color: ${pageBg} !important;`);
        if (textCol) bodyProps.push(`color: ${textCol} !important;`);
        if (bodyProps.length) cssLines.push(`html, body { ${bodyProps.join(' ')} }`);
        // Override named [data-ground] / [data-surface] hero and bands so real Baseline pages diverge across all 4 cards.
        const heroVars = [];
        if (pageBg) heroVars.push(`--ground-bg: ${pageBg} !important;`, `--color-surface: ${pageBg} !important;`, `background-color: ${pageBg} !important;`);
        if (textCol) heroVars.push(`--ground-text: ${textCol} !important;`, `--color-text: ${textCol} !important;`, `color: ${textCol} !important;`);
        if (mutedCol) heroVars.push(`--ground-muted: ${mutedCol} !important;`, `--color-muted: ${mutedCol} !important;`);
        if (borderCol) heroVars.push(`--ground-border: ${borderCol} !important;`, `--color-border: ${borderCol} !important;`);
        if (linkCol) heroVars.push(`--ground-link: ${linkCol} !important;`, `--color-link: ${linkCol} !important;`);
        if (heroVars.length) {
          cssLines.push(`:where(main > section:first-of-type, main > [data-ground]:first-child, main > [data-surface]:first-child, header)[data-ground], :where(main > section:first-of-type, main > [data-ground]:first-child, main > [data-surface]:first-child, header)[data-surface] { ${heroVars.join(' ')} }`);
        }
        const bandVars = [];
        if (surfaceBg) bandVars.push(`--ground-bg: ${surfaceBg} !important;`, `--color-surface: ${surfaceBg} !important;`, `background-color: ${surfaceBg} !important;`);
        if (textCol) bandVars.push(`--ground-text: ${textCol} !important;`, `--color-text: ${textCol} !important;`, `color: ${textCol} !important;`);
        if (mutedCol) bandVars.push(`--ground-muted: ${mutedCol} !important;`, `--color-muted: ${mutedCol} !important;`);
        if (borderCol) bandVars.push(`--ground-border: ${borderCol} !important;`, `--color-border: ${borderCol} !important;`);
        if (linkCol) bandVars.push(`--ground-link: ${linkCol} !important;`, `--color-link: ${linkCol} !important;`);
        if (bandVars.length) {
          cssLines.push(`:where(main > section:not(:first-of-type), main > [data-ground]:not(:first-child), main > [data-surface]:not(:first-child), footer)[data-ground], :where(main > section:not(:first-of-type), main > [data-ground]:not(:first-child), main > [data-surface]:not(:first-child), footer)[data-surface] { ${bandVars.join(' ')} }`);
        }
        if (surfaceBg || borderCol) {
          const surfProps = [];
          if (surfaceBg) surfProps.push(`background-color: ${surfaceBg} !important;`);
          if (borderCol) surfProps.push(`border-color: ${borderCol} !important;`);
          cssLines.push(`:where(article, .card, [data-surface="elevated"], [data-surface="card"]) { ${surfProps.join(' ')} }`);
        }
        if (actBg) {
          cssLines.push(`:where(a.btn, button.btn, .cta, [data-action="primary"]):not(.btn--secondary):not(.btn--ghost):not([data-action="secondary"]) { background-color: ${actBg} !important; border-color: ${actBg} !important;${onAct ? ` color: ${onAct} !important;` : ''} }`);
        }
        if (borderCol || textCol) {
          cssLines.push(`:where(a.btn.btn--secondary, button.btn.btn--secondary, .btn--secondary, [data-action="secondary"]) { background-color: transparent !important;${borderCol ? ` border-color: ${borderCol} !important;` : ''}${textCol ? ` color: ${textCol} !important;` : ''} }`);
        }
        if (linkCol || textCol) {
          cssLines.push(`:where(a.btn.btn--ghost, button.btn.btn--ghost, .btn--ghost) { background-color: transparent !important; border-color: transparent !important; color: ${linkCol || textCol} !important; }`);
        }
      }
      if (fontSpec) {
        if (fontSpec.body) cssLines.push(`body { font-family: ${fontSpec.body} !important; }`);
        if (fontSpec.display) cssLines.push(`h1, h2, h3 { font-family: ${fontSpec.display} !important; }`);
      }
      const dwNum = Number(mood.displayWeight);
      const dtStr = typeof mood.displayTracking === 'string' && /^-?\d+(?:\.\d+)?(?:em|px)$/.test(mood.displayTracking.trim())
        ? mood.displayTracking.trim()
        : '';
      if ((Number.isFinite(dwNum) && dwNum >= 300 && dwNum <= 900) || dtStr) {
        const headProps = [];
        if (Number.isFinite(dwNum) && dwNum >= 300 && dwNum <= 900) headProps.push(`font-weight: ${Math.round(dwNum / 100) * 100} !important;`);
        if (dtStr) headProps.push(`letter-spacing: ${dtStr} !important;`);
        if (headProps.length) cssLines.push(`h1, h2 { ${headProps.join(' ')} }`);
      }

      // Display scale dial (safe on clamp() values by scaling captured baseline px)
      const ds = Number(mood.displayScale);
      const rs = Number(mood.rhythmScale);
      if ((Number.isFinite(ds) && Math.abs(ds - 1) > 0.005) || (Number.isFinite(rs) && Math.abs(rs - 1) > 0.005)) {
        if (existingStyle) existingStyle.disabled = true;
      }
      try {
        if (Number.isFinite(ds) && Math.abs(ds - 1) > 0.005) {
          if (!this._moodHeadBaselines) this._moodHeadBaselines = new WeakMap();
          const headings = document.querySelectorAll('h1, h2');
          headings.forEach((h, idx) => {
            if (h.closest('baseline-review-overlay')) return;
            let base = this._moodHeadBaselines.get(h);
            if (!base) {
              base = parseFloat(window.getComputedStyle(h).fontSize);
              if (Number.isFinite(base) && base > 0) this._moodHeadBaselines.set(h, base);
            }
            if (base) {
              h.setAttribute('data-br-mood-h', String(idx));
              cssLines.push(`[data-br-mood-h="${idx}"] { font-size: ${(base * ds).toFixed(1)}px !important; }`);
            }
          });
        }

        // Vertical rhythm dial (scales section padding-block)
        if (Number.isFinite(rs) && Math.abs(rs - 1) > 0.005) {
          if (!this._moodSecBaselines) this._moodSecBaselines = new WeakMap();
          const secs = document.querySelectorAll('main > section, section');
          secs.forEach((s, idx) => {
            if (s.closest('baseline-review-overlay')) return;
            let base = this._moodSecBaselines.get(s);
            if (!base) {
              const cs = window.getComputedStyle(s);
              base = { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
              this._moodSecBaselines.set(s, base);
            }
            if (base.top > 8 || base.bottom > 8) {
              s.setAttribute('data-br-mood-s', String(idx));
              cssLines.push(`[data-br-mood-s="${idx}"] { padding-top: ${(base.top * rs).toFixed(1)}px !important; padding-bottom: ${(base.bottom * rs).toFixed(1)}px !important; }`);
            }
          });
        }
      } finally {
        if (existingStyle) existingStyle.disabled = prevStyleDisabled;
      }

      const styleId = '__br-mood';
      let style = document.getElementById(styleId);
      if (cssLines.length) {
        if (!style && document.head) {
          style = document.createElement('style');
          style.id = styleId;
          document.head.appendChild(style);
        }
        if (style) {
          style.disabled = false;
          style.textContent = cssLines.join('\n');
        }
      } else if (style) {
        style.remove();
      }
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
      try { window.dispatchEvent(new CustomEvent('baseline:tune', { detail: { property: 'mood', reset: false } })); } catch {}
      if (this._shellHosted) window.requestAnimationFrame(() => this._runDiagnostics(true));
    },

    _resetMood() {
      this._lastMood = null;
      this._moodHeadBaselines = null;
      this._moodSecBaselines = null;
      const style = document.getElementById('__br-mood');
      if (style) style.remove();
      const link = document.getElementById('__br-mood-fonts');
      if (link) link.remove();
      for (const el of document.querySelectorAll('[data-br-mood-h]')) el.removeAttribute('data-br-mood-h');
      for (const el of document.querySelectorAll('[data-br-mood-s]')) el.removeAttribute('data-br-mood-s');
      try { window.dispatchEvent(new CustomEvent('baseline:tune', { detail: { property: 'mood', reset: true } })); } catch {}
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
      if (this._shellHosted) window.requestAnimationFrame(() => this._runDiagnostics(true));
    },

    getStress() {
      return this._stressPreset || 'real';
    },

    setStress(rawPreset) {
      const next = normalizeStressPreset(rawPreset);
      if (next === this._stressPreset && (next === 'real' ? !this._stressSnapshot : true)) return this._stressPreset;
      if (next !== 'real') {
        if (this._activeCopyEdit) this._cancelActiveCopyEdit(true);
        if (this.state?.copyMode) this._setCopyMode(false);
      }
      const res = applyStressTransform(document, next, this._stressSnapshot);
      this._stressPreset = res.preset;
      this._stressSnapshot = res.snapshot;
      // Reset synthetic layout shift accumulated from previous stress mutations.
      try { this._clsObserver?.takeRecords?.(); } catch {}
      this._clsValue = 0;
      this._clsIgnoreUntil = (typeof performance !== 'undefined' ? performance.now() : 0) + 600;
      this._lastDiagnosticsKey = '';
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
      this._layoutPins();
      this._layoutTargetBoxes();
      this._postShellState();
      if (this._shellHosted) {
        this._postSections();
        window.requestAnimationFrame(() => this._runDiagnostics(true));
      }
      return this._stressPreset;
    },

    _setStatePreview(opts = {}) {
      if (opts.focusRings !== undefined) {
        this._focusRingsOn = Boolean(opts.focusRings);
      }
      const focusId = '__br-focus-preview';
      let focusStyle = document.getElementById(focusId);
      if (focusStyle && !focusStyle.isConnected) focusStyle = null;
      if (opts.focusRings) {
        if (!focusStyle && document.head) {
          focusStyle = document.createElement('style');
          focusStyle.id = focusId;
          focusStyle.textContent = 'a:not([data-br-ignore]),button:not([data-br-ignore]),summary,input,select,textarea,[tabindex]:not([tabindex="-1"]){outline:2px solid var(--color-focus, #f59e0b) !important;outline-offset:3px !important;}';
          document.head.appendChild(focusStyle);
        }
      } else if (opts.focusRings === false && focusStyle) {
        focusStyle.remove();
      }
      if (opts.details === 'open') {
        for (const d of document.querySelectorAll('details')) d.open = true;
      } else if (opts.details === 'close') {
        for (const d of document.querySelectorAll('details')) d.open = false;
      }
    },

    _pageSectionNodes() {
      const main = document.querySelector('main');
      const direct = [];
      if (main) {
        for (const child of Array.from(main.children)) {
          if (child.tagName === 'SECTION') direct.push(child);
          else if (isPinSpacer(child) && child.firstElementChild?.tagName === 'SECTION') direct.push(child.firstElementChild);
        }
      }
      if (direct.length >= 2) return direct;
      return Array.from(document.querySelectorAll('main > section, main > .pin-spacer > section, section')).filter((el) => el.parentElement);
    },

    _ensureSectionSnapshot() {
      if (!this._sectionSnapshot) {
        const nodes = this._pageSectionNodes();
        if (!nodes.length) return [];
        const parentGroups = new Map();
        for (const el of nodes) {
          const p = el.parentElement;
          if (!p) continue;
          if (!parentGroups.has(p)) parentGroups.set(p, Array.from(p.children));
        }
        this._sectionSnapshot = { nodes, parentGroups };
      }
      return this._sectionSnapshot.nodes;
    },

    _collectSectionEntries() {
      const snapshotNodes = this._ensureSectionSnapshot();
      const connected = snapshotNodes.filter((el) => el.isConnected);
      const nodes = connected.length === snapshotNodes.length && connected.length > 0
        ? connected
        : this._pageSectionNodes().filter((el) => el.isConnected);
      const rawMaxScroll = (document.documentElement?.scrollHeight || 0) - window.innerHeight;
      return nodes.map((el, idx) => {
        const ctx = sectionContextFor(el);
        const r = el.getBoundingClientRect();
        const topPx = Math.max(0, Math.round(r.top + window.scrollY));
        const ratio = rawMaxScroll > 0
          ? Math.max(0, Math.min(1, Math.round((topPx / rawMaxScroll) * 1000) / 1000))
          : 0;
        return {
          selector: ctx.sectionSelector || selectorFor(el),
          label: ctx.sectionLabel || `Section ${idx + 1}`,
          topPx,
          ratio,
        };
      });
    },

    _postSections() {
      const sections = this._collectSectionEntries();
      this._postToShell({ type: 'baseline-review:sections', sections, route: currentRoute() });
      this._postMotionInfo(sections);
      this._postOutline();
    },

    _postOutline() {
      if (!this._shellHosted || this._clientMode) return;
      const isHidden = (el) => {
        if (el.closest?.('baseline-review-overlay, astro-dev-toolbar, [hidden], [aria-hidden="true"]')) return true;
        for (let cur = el; cur && cur.nodeType === 1; cur = cur.parentElement) {
          const cs = window.getComputedStyle(cur);
          if (cs.display === 'none' || cs.visibility === 'hidden') return true;
        }
        return false;
      };
      const headings = [];
      for (const h of document.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
        if (isHidden(h)) continue;
        const text = textFor(h);
        if (!text) continue;
        const level = Number(h.tagName.slice(1)) || 2;
        headings.push({ level, text });
        if (headings.length >= 60) break;
      }
      const controls = [];
      for (const c of document.querySelectorAll('a, button, [role="button"], input[type="submit"], input[type="button"]')) {
        if (isHidden(c)) continue;
        const label = String(c.getAttribute('aria-label') || textFor(c) || c.getAttribute('value') || '').replace(/\s+/g, ' ').trim();
        if (!label) continue;
        controls.push(label.slice(0, 80));
        if (controls.length >= 60) break;
      }
      this._postToShell({
        type: 'baseline-review:outline',
        route: currentRoute(),
        headings,
        controls,
      });
    },

    _postMotionInfo(precomputedSections = null) {
      if (!this._shellHosted || this._clientMode) return;
      if (window.innerWidth <= 0 || window.innerHeight <= 0) return;
      const rootEl = document.documentElement;
      const cs = typeof window.getComputedStyle === 'function' && rootEl ? window.getComputedStyle(rootEl) : null;
      const motionTokens = [];
      if (cs) {
        for (const prop of ['--motion-scrub', '--motion-parallax', '--lenis-lerp']) {
          const val = cs.getPropertyValue(prop).trim();
          if (val) motionTokens.push(prop);
        }
      }
      const hasMotionRuntime = Boolean(
        window.__baselineMotion
        || window.gsap
        || window.smoothScroll
        || rootEl?.dataset?.motionReady === 'true'
        || rootEl?.classList?.contains('motion-prep')
        || rootEl?.classList?.contains('lenis')
        || document.querySelector('[data-motion-opening], [data-z-sandwich], [data-shader-surface], [data-curtain-stack]'),
      );
      const hasMotionTokens = motionTokens.length > 0;
      const maxScrollY = Math.max(0, (rootEl?.scrollHeight || 0) - window.innerHeight);
      const scrollY = Math.max(0, Math.round(window.scrollY || 0));
      const ratio = maxScrollY > 0 ? Math.max(0, Math.min(1, scrollY / maxScrollY)) : 0;
      const sections = Array.isArray(precomputedSections) ? precomputedSections : this._collectSectionEntries();
      this._postToShell({
        type: 'baseline-review:motion-info',
        route: currentRoute(),
        pane: this._paneName || 'single',
        hasMotionRuntime,
        hasMotionTokens,
        motionTokens,
        maxScrollY,
        scrollY,
        ratio,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        motionSpeed: this.state?.motionSpeed || 1,
        motionPaused: Boolean(this.state?.motionPaused),
        sections,
      });
    },

    _extractSectionDna(selector, fallbackLabel = '') {
      let el = null;
      try { el = selector ? document.querySelector(selector) : null; } catch { el = null; }
      if (!el || !el.isConnected) return null;
      const cs = window.getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const ctx = sectionContextFor(el);

      const primaryFont = (raw) => {
        const first = String(raw || '').split(',')[0] || '';
        return first.replace(/["']/g, '').trim().slice(0, 48);
      };
      const isTransparent = (raw) => !raw || raw === 'transparent' || /^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0(?:\.0+)?\s*\)$/i.test(raw);
      const visibleBgHex = (node) => {
        let cur = node;
        while (cur && cur.nodeType === 1) {
          const bg = window.getComputedStyle(cur).backgroundColor;
          if (!isTransparent(bg)) return this._cssColorToHex(bg) || bg;
          cur = cur.parentElement;
        }
        return this._cssColorToHex(window.getComputedStyle(document.body).backgroundColor) || '#ffffff';
      };

      const groundAttr = el.getAttribute('data-ground') || el.getAttribute('data-surface') || '';
      const bgHex = visibleBgHex(el);
      const textHex = this._cssColorToHex(cs.color) || cs.color;
      let accentHex = '';
      const accentEl = el.querySelector('a.btn, button:not([disabled]), [class*="btn"], a[href]');
      if (accentEl && !accentEl.closest('baseline-review-overlay')) {
        const acs = window.getComputedStyle(accentEl);
        const abg = !isTransparent(acs.backgroundColor) ? this._cssColorToHex(acs.backgroundColor) : null;
        const afg = this._cssColorToHex(acs.color);
        if (abg && abg !== bgHex && abg !== textHex) accentHex = abg;
        else if (afg && afg !== textHex && afg !== bgHex) accentHex = afg;
      }

      const pxRound = (v) => {
        const n = parseFloat(v);
        return Number.isFinite(n) ? `${Math.round(n)}px` : '';
      };
      const padTop = pxRound(cs.paddingTop);
      const padBottom = pxRound(cs.paddingBottom);
      const padInline = pxRound(cs.paddingLeft);

      let gapVal = cs.gap && cs.gap !== 'normal' && parseFloat(cs.gap) > 0 ? pxRound(cs.gap) : '';
      let layoutHint = 'editorial stack';
      const layoutCandidates = [el, ...Array.from(el.querySelectorAll('div, ul, ol')).slice(0, 12)];
      for (const cand of layoutCandidates) {
        if (cand.closest('baseline-review-overlay')) continue;
        const lcs = window.getComputedStyle(cand);
        if (!gapVal && lcs.gap && lcs.gap !== 'normal' && parseFloat(lcs.gap) > 0) {
          gapVal = pxRound(lcs.gap);
        }
        if (layoutHint === 'editorial stack') {
          if (lcs.display.includes('grid')) {
            const cols = lcs.gridTemplateColumns ? lcs.gridTemplateColumns.split(/\s+/).filter((c) => c && c !== 'none').length : 0;
            if (cols >= 2) layoutHint = cols === 2 ? 'split 2-col' : `grid ${cols}-col`;
          } else if (lcs.display.includes('flex') && lcs.flexDirection === 'row' && cand.children.length >= 2) {
            layoutHint = 'horizontal flex';
          }
        }
      }

      const headEl = el.querySelector('h1, h2, h3');
      const bodyEl = el.querySelector('p, li') || el;
      const hcs = headEl ? window.getComputedStyle(headEl) : null;
      const bcs = window.getComputedStyle(bodyEl);
      const dispPx = hcs ? parseFloat(hcs.fontSize) : NaN;
      const bodyPx = parseFloat(bcs.fontSize);
      const ratio = Number.isFinite(dispPx) && Number.isFinite(bodyPx) && bodyPx > 0
        ? `${(dispPx / bodyPx).toFixed(1)}×`
        : '';
      const typeScale = {
        ...(hcs ? {
          displayFamily: primaryFont(hcs.fontFamily),
          displaySize: pxRound(hcs.fontSize),
          displayWeight: String(hcs.fontWeight || ''),
          displayLineHeight: hcs.lineHeight && hcs.lineHeight !== 'normal' ? pxRound(hcs.lineHeight) : '',
        } : {}),
        bodyFamily: primaryFont(bcs.fontFamily),
        bodySize: pxRound(bcs.fontSize),
        bodyLineHeight: bcs.lineHeight && bcs.lineHeight !== 'normal' ? pxRound(bcs.lineHeight) : '',
        ...(ratio ? { ratio } : {}),
      };

      const surfaceProbe = el.querySelector('.card, article, [class*="card"], figure') || el;
      const scs = window.getComputedStyle(surfaceProbe);
      const bWidth = parseFloat(scs.borderTopWidth) || parseFloat(cs.borderTopWidth) || 0;
      const bStyle = parseFloat(scs.borderTopWidth) > 0 ? scs.borderTopStyle : cs.borderTopStyle;
      const bColorRaw = parseFloat(scs.borderTopWidth) > 0 ? scs.borderTopColor : cs.borderTopColor;
      const bColor = this._cssColorToHex(bColorRaw) || bColorRaw;
      const borderStr = bWidth > 0 && bStyle && bStyle !== 'none' ? `${Math.round(bWidth)}px ${bStyle} ${bColor}` : 'none';
      const radPx = Math.round(parseFloat(scs.borderTopLeftRadius) || parseFloat(cs.borderTopLeftRadius) || 0);
      const shadowRaw = scs.boxShadow && scs.boxShadow !== 'none' ? scs.boxShadow : (cs.boxShadow && cs.boxShadow !== 'none' ? cs.boxShadow : '');
      const surface = {
        border: borderStr,
        radius: `${radPx}px`,
        shadow: shadowRaw ? 'elevated' : 'none',
      };

      const mediaNodes = Array.from(el.querySelectorAll('img, video')).filter((m) => {
        if (m.closest('baseline-review-overlay')) return false;
        const mr = m.getBoundingClientRect();
        return mr.width >= 32 && mr.height >= 32;
      });
      let media = { count: 0, treatment: 'Typographic (no media)' };
      if (mediaNodes.length) {
        const first = mediaNodes[0];
        const mr = first.getBoundingClientRect();
        const mcs = window.getComputedStyle(first);
        const ar = mr.height > 0 ? mr.width / mr.height : 0;
        const known = [[16 / 9, '16:9'], [16 / 10, '16:10'], [3 / 2, '3:2'], [4 / 3, '4:3'], [1, '1:1'], [4 / 5, '4:5'], [3 / 4, '3:4']];
        let aspect = '';
        if (ar > 0) {
          const hit = known.find(([val]) => Math.abs(val - ar) < 0.08);
          aspect = hit ? hit[1] : `${ar.toFixed(2)}:1`;
        }
        const mRad = Math.round(parseFloat(mcs.borderTopLeftRadius) || 0);
        const fit = mcs.objectFit && mcs.objectFit !== 'fill' ? mcs.objectFit : 'natural';
        const parts = [`${mediaNodes.length} ${mediaNodes.length === 1 ? 'visual' : 'visuals'}`, aspect, fit, mRad > 0 ? `r ${mRad}px` : 'square'].filter(Boolean);
        media = { count: mediaNodes.length, aspect, radius: `${mRad}px`, fit, treatment: parts.join(' · ') };
      }

      const isOffscreen = r.bottom <= 16 || r.top >= window.innerHeight - 16;
      const targetScrollY = isOffscreen
        ? Math.max(0, Math.round(r.top + window.scrollY - 24))
        : Math.round(window.scrollY);
      const boxTop = isOffscreen
        ? Math.round((r.top + window.scrollY) - targetScrollY)
        : Math.round(r.top);

      return {
        route: currentRoute(),
        selector: ctx.sectionSelector || selector,
        label: fallbackLabel || ctx.sectionLabel || selector,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        scrollY: targetScrollY,
        box: { x: Math.round(r.left), y: boxTop, width: Math.round(r.width), height: Math.round(r.height) },
        source: sourceFor(el),
        dna: {
          ground: {
            ...(groundAttr ? { attr: groundAttr } : {}),
            bg: bgHex,
            text: textHex,
            ...(accentHex ? { accent: accentHex } : {}),
          },
          rhythm: {
            ...(padTop ? { paddingTop: padTop } : {}),
            ...(padBottom ? { paddingBottom: padBottom } : {}),
            ...(padInline ? { paddingInline: padInline } : {}),
            ...(gapVal ? { gap: gapVal } : {}),
          },
          typeScale,
          surface,
          media,
          layoutHint,
        },
      };
    },

    _postSectionDna(selector, fallbackLabel = '') {
      const payload = this._extractSectionDna(selector, fallbackLabel);
      if (!payload) return;
      this._postToShell({ type: 'baseline-review:section-dna', payload });
    },

    _applySectionOrder(orderedSelectors) {
      if (!Array.isArray(orderedSelectors) || !orderedSelectors.length) return;
      this._withMotionAndBehaviourRefresh(() => {
        const nodes = this._ensureSectionSnapshot();
        if (!nodes.length) return;
        const parent = nodes[0].parentElement;
        if (!parent) return;
        const bySel = new Map();
        for (const el of nodes) {
          const ctx = sectionContextFor(el);
          bySel.set(ctx.sectionSelector || selectorFor(el), el);
        }
        const orderedEls = orderedSelectors.map((s) => bySel.get(s)).filter((el) => el && el.parentElement === parent);
        if (!orderedEls.length) return;
        const anchor = orderedEls.reduce((min, el) => (min.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING ? el : min), orderedEls[0]);
        const marker = document.createComment('br-order');
        parent.insertBefore(marker, anchor);
        const frag = document.createDocumentFragment();
        for (const el of orderedEls) frag.appendChild(el);
        parent.insertBefore(frag, marker);
        marker.remove();
      }, { preserveScroll: true });
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
    },

    _resetSectionOrder() {
      if (!this._sectionSnapshot) return;
      this._withMotionAndBehaviourRefresh(() => {
        for (const [parent, children] of this._sectionSnapshot.parentGroups.entries()) {
          for (const child of children) {
            if (child.parentElement === parent) parent.appendChild(child);
          }
        }
      }, { preserveScroll: true });
      if (this._guidesOn) window.requestAnimationFrame(() => this._renderGuides());
    },

    _jumpToSelector(selector, { scrollY = null, label = '', immediate = false } = {}) {
      if (!selector) return null;
      let el = null;
      try { el = document.querySelector(selector); } catch { return null; }
      if (!el || !el.isConnected) return null;
      if (Number.isFinite(Number(scrollY)) && isInsideStickyOrPinned(el)) {
        this._scrollToY(Number(scrollY), { immediate: true });
      } else {
        const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - 64));
        if (immediate) this._scrollToY(top, { immediate: true });
        else this._scrollToY(top, { immediate: false });
      }
      this._highlightSection(selector, label);
      window.cancelAnimationFrame(this._jumpRaf);
      const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const track = (now) => {
        if (!el.isConnected) {
          this.els.hoverBox.hidden = true;
          this.els.hoverTip.hidden = true;
          return;
        }
        this._highlightSection(selector, label);
        const elapsed = (now || Date.now()) - started;
        if (elapsed < 1600) this._jumpRaf = window.requestAnimationFrame(track);
        else {
          this.els.hoverBox.hidden = true;
          this.els.hoverTip.hidden = true;
        }
      };
      this._jumpRaf = window.requestAnimationFrame(track);
      return el;
    },

    _pinDiagnosticTarget(selector, prefillText = '', code = '') {
      const el = this._jumpToSelector(selector, { immediate: true });
      if (el) {
        const r = el.getBoundingClientRect();
        this._openComposer(el, r.left, r.bottom, { prefillText, diagnosticCode: code });
        return;
      }
      if (this._shellHosted) {
        this._postToShell({
          type: 'baseline-review:comment-draft',
          draft: {
            kind: 'element',
            page: currentRoute(),
            selector,
            pane: this._paneName || 'single',
            scrollY: Math.round(window.scrollY),
            viewport: { width: window.innerWidth, height: window.innerHeight },
          },
          title: selector,
          prefillText: String(prefillText || ''),
          diagnosticCode: String(code || ''),
        });
      }
    },

    _highlightSection(selector, labelOverride = '') {
      if (!selector) return;
      let el = null;
      try { el = document.querySelector(selector); } catch { return; }
      if (!el || !el.isConnected) return;
      const r = el.getBoundingClientRect();
      this.els.hoverBox.hidden = false;
      this.els.hoverBox.style.cssText = `left:${Math.round(r.left)}px;top:${Math.round(r.top)}px;width:${Math.round(r.width)}px;height:${Math.round(r.height)}px;outline:2px solid #f59e0b;background:rgba(245,158,11,0.08);`;
      const ctx = sectionContextFor(el);
      this.els.hoverTip.textContent = labelOverride || labelFor(el) || ctx.sectionLabel || selector;
      this._positionHoverTip(r);
    },

    _postTunerData(extra = null) {
      const serializeCtrl = (c) => ({
        targetSelector: c.targetSelector,
        property: c.property,
        label: c.label || c.property,
        ...(c.group ? { group: c.group } : {}),
        min: c.min,
        max: c.max,
        step: c.step,
        unit: c.unit || '',
        value: c.value,
        initialDisplay: c.initialDisplay || `${c.value}${c.unit || ''}`,
        ...(c.inlineToken ? { inlineToken: c.inlineToken } : {}),
      });
      const manifest = readTunerManifest();
      const manifestVars = new Set(manifest.filter((c) => c.property.startsWith('--')).map((c) => c.property));
      const rootTokens = discoverRootTokens(manifestVars).map(serializeCtrl);
      const shaderInfo = discoverShaderSurfaces();
      const shader = {
        present: Boolean(shaderInfo.present),
        count: shaderInfo.count || 0,
        activePreset: shaderInfo.activePreset || 'caustics',
        presets: shaderInfo.presets || SHADER_PRESET_NAMES,
      };
      let element = null;
      if (this.state.tuneTargetEl && this.state.tuneTargetEl.isConnected) {
        const elSel = selectorFor(this.state.tuneTargetEl);
        element = {
          selector: elSel,
          label: labelFor(this.state.tuneTargetEl),
          controls: elementControlsFor(this.state.tuneTargetEl).map(serializeCtrl),
        };
      }
      const changes = Array.from(this._tunerEdits.values()).map((e) => ({
        target: e.target,
        property: e.property,
        before: e.before,
        after: e.after,
        ...(e.token ? { token: e.token } : {}),
      }));
      const scaleTokens = measureScaleTokens();
      this._postToShell({
        type: 'baseline-review:tuner-data',
        controls: manifest.map(serializeCtrl),
        rootTokens,
        shader,
        element,
        changes,
        scaleTokens,
        tunePickMode: Boolean(this.state.tunePickMode),
        ...(extra && typeof extra === 'object' ? extra : {}),
      });
    }
  });
