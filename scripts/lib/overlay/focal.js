  Object.assign(BaselineReviewOverlay.prototype, {
    _cssColorToRgba(raw) {
      const val = String(raw || '').trim();
      if (!val || val === 'transparent') return [0, 0, 0, 0];
      const simpleRgba = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(val);
      if (simpleRgba) {
        const aRaw = simpleRgba[4];
        const a = aRaw === undefined ? 1 : (aRaw.endsWith('%') ? parseFloat(aRaw) / 100 : parseFloat(aRaw));
        return [
          Math.max(0, Math.min(255, Math.round(Number(simpleRgba[1])))),
          Math.max(0, Math.min(255, Math.round(Number(simpleRgba[2])))),
          Math.max(0, Math.min(255, Math.round(Number(simpleRgba[3])))),
          Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1,
        ];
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
        return [d[0], d[1], d[2], Math.round((d[3] / 255) * 1000) / 1000];
      } catch {
        return null;
      }
    },

    _parseObjectPosition(imgEl, hostEl = null) {
      const parseToken = (tok, axisSize) => {
        const s = String(tok || '').trim().toLowerCase();
        if (!s || s === 'center') return 50;
        if (s === 'left' || s === 'top') return 0;
        if (s === 'right' || s === 'bottom') return 100;
        if (s.endsWith('%')) {
          const n = parseFloat(s);
          return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 50;
        }
        if (s.endsWith('px') && axisSize > 0) {
          const n = parseFloat(s);
          if (Number.isFinite(n)) return Math.max(0, Math.min(100, Math.round((n / axisSize) * 100)));
        }
        return 50;
      };
      const r = imgEl.getBoundingClientRect();
      let raw = '';
      if (hostEl) {
        const hcs = window.getComputedStyle(hostEl);
        raw = hcs.getPropertyValue('--stage-focus').trim() || hcs.getPropertyValue('--photo-focus').trim() || hcs.getPropertyValue('--card-focus').trim();
      }
      if (!raw) raw = window.getComputedStyle(imgEl).objectPosition || '50% 50%';
      const parts = raw.split(/\s+/).filter(Boolean);
      const x = parseToken(parts[0], r.width);
      const y = parseToken(parts[1] ?? parts[0], r.height);
      return { x, y, raw: `${x}% ${y}%` };
    },

    _resolveImageTarget(rawEl, clientX = NaN, clientY = NaN, { strictClick = false, allowSmall = false } = {}) {
      const isValidImg = (node) => {
        if (!node || node.tagName !== 'IMG' || node.closest?.('baseline-review-overlay')) return false;
        if (allowSmall) return true;
        const r = node.getBoundingClientRect();
        return r.width >= 24 && r.height >= 24;
      };
      const isTextLeaf = (node) => Boolean(node?.matches?.('h1, h2, h3, h4, h5, h6, p, a, button, li, span, strong, em, small, label, blockquote, figcaption'));
      const isDirectTextHit = (node) => {
        if (!isTextLeaf(node)) return false;
        // Stretched card links (.clickable-parent::after / .card-link::after) cover the card image outside the <a> text box;
        // clicking over the photo must pass through to the underlying <img>.
        if (node.matches?.('a, .clickable-parent, .card-link') && Number.isFinite(clientX) && Number.isFinite(clientY)) {
          const nr = node.getBoundingClientRect();
          if (clientX < nr.left || clientX > nr.right || clientY < nr.top || clientY > nr.bottom) return false;
        }
        return true;
      };
      let imgEl = null;
      if (rawEl && rawEl.nodeType === 1 && !rawEl.closest?.('baseline-review-overlay')) {
        if (isValidImg(rawEl)) imgEl = rawEl;
        else {
          const directWrap = rawEl.closest?.('picture, .photo-set__frame, .image-fallback, .media-stage__picture, .card-media');
          if (directWrap) {
            const found = directWrap.querySelector('img');
            if (isValidImg(found)) imgEl = found;
          }
          if (!imgEl) {
            const ms = rawEl.closest?.('.media-stage');
            const insideStageWordsText = strictClick && Boolean(rawEl.closest?.('.media-stage__words')) && isDirectTextHit(rawEl);
            if (ms && !insideStageWordsText) {
              const found = ms.querySelector('.media-stage__picture img, img');
              if (isValidImg(found)) imgEl = found;
            }
          }
          if (!imgEl && !strictClick) {
            const fig = rawEl.closest?.('figure, [data-photo-set], .photo-set__item');
            if (fig) {
              const found = fig.querySelector('img');
              if (isValidImg(found)) imgEl = found;
            }
          }
        }
      }
      if (!imgEl && (!strictClick || !isDirectTextHit(rawEl)) && Number.isFinite(clientX) && Number.isFinite(clientY)) {
        try {
          const stack = document.elementsFromPoint(clientX, clientY) || [];
          for (const node of stack) {
            if (isValidImg(node)) { imgEl = node; break; }
            if (node?.matches?.('.card-media, picture, .photo-set__frame, .image-fallback') || (!strictClick && node?.matches?.('.media-stage'))) {
              const found = node.querySelector('img');
              if (isValidImg(found)) { imgEl = found; break; }
            }
          }
        } catch {}
      }
      if (!imgEl) return null;
      const mediaStage = imgEl.closest?.('.media-stage');
      const photoFrame = imgEl.closest?.('.photo-set__frame');
      const cardMedia = imgEl.closest?.('.card-media');
      const cardHost = cardMedia ? imgEl.closest?.('.card') : null;
      const fallbackWrap = imgEl.closest?.('.image-fallback');
      let component = 'img';
      let hostEl = imgEl;
      if (mediaStage) { component = 'MediaStage'; hostEl = mediaStage; }
      else if (photoFrame) { component = 'PhotoSet'; hostEl = photoFrame; }
      else if (cardMedia && cardHost) { component = 'Card'; hostEl = cardMedia; }
      else if (imgEl.hasAttribute('data-original-src') || fallbackWrap) { component = 'ResponsiveImage'; hostEl = fallbackWrap || imgEl; }

      const pos = this._parseObjectPosition(imgEl, hostEl !== imgEl ? hostEl : null);
      const r = imgEl.getBoundingClientRect();
      const cs = window.getComputedStyle(imgEl);
      const rawSrc = imgEl.getAttribute('data-original-src') || imgEl.getAttribute('src') || imgEl.currentSrc || '';
      const resolvedSrc = imgEl.currentSrc || imgEl.src || rawSrc;
      const pageImgs = Array.from(document.querySelectorAll('img')).filter((n) => !n.closest?.('baseline-review-overlay'));
      const imgIndex = pageImgs.indexOf(imgEl);
      return {
        imgEl,
        hostEl,
        component,
        selector: selectorFor(imgEl),
        hostSelector: hostEl !== imgEl ? selectorFor(hostEl) : '',
        label: labelFor(hostEl || imgEl),
        src: rawSrc.slice(0, 320),
        resolvedSrc: resolvedSrc.slice(0, 512),
        imgIndex,
        objectFit: cs.objectFit || 'fill',
        naturalWidth: imgEl.naturalWidth || 0,
        naturalHeight: imgEl.naturalHeight || 0,
        x: pos.x,
        y: pos.y,
        beforeFocus: pos.raw,
        box: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
        source: sourceFor(hostEl || imgEl),
        ...sectionContextFor(hostEl || imgEl),
      };
    },

    _findMatchingImage({ selector = '', hostSelector = '', src = '', resolvedSrc = '', imgIndex = -1 } = {}) {
      const resolveImg = (node) => {
        if (!node || node.closest?.('baseline-review-overlay')) return null;
        if (node.tagName === 'IMG') return node;
        return node.querySelector?.('img') || null;
      };
      const allImgs = Array.from(document.querySelectorAll('img')).filter((n) => !n.closest?.('baseline-review-overlay'));
      const needles = Array.from(new Set([String(resolvedSrc || '').trim(), String(src || '').trim()].filter(Boolean)));
      const matchesNeedle = (img, needle) => {
        if (!needle) return false;
        const candidates = [img.getAttribute('data-original-src'), img.getAttribute('src'), img.currentSrc, img.src].filter(Boolean);
        return candidates.some((c) => c === needle || c.endsWith(needle) || (needle.length >= 40 && c.startsWith(needle)));
      };
      const matchesSrc = (img) => needles.some((needle) => matchesNeedle(img, needle));
      const pickBest = (nodes) => {
        const imgs = [];
        for (const n of nodes) {
          const hit = resolveImg(n);
          if (hit && !imgs.includes(hit)) imgs.push(hit);
        }
        if (!imgs.length) return null;
        if (imgs.length === 1) return imgs[0];
        for (const needle of needles) {
          const byNeedle = imgs.filter((img) => matchesNeedle(img, needle));
          if (byNeedle.length === 1) return byNeedle[0];
          if (byNeedle.length > 1) {
            if (Number.isInteger(imgIndex) && imgIndex >= 0 && imgIndex < allImgs.length && byNeedle.includes(allImgs[imgIndex])) {
              return allImgs[imgIndex];
            }
          }
        }
        if (Number.isInteger(imgIndex) && imgIndex >= 0 && imgIndex < allImgs.length && imgs.includes(allImgs[imgIndex])) {
          return allImgs[imgIndex];
        }
        const byAnySrc = imgs.filter(matchesSrc);
        if (byAnySrc.length) return byAnySrc[0];
        return imgs[0];
      };
      if (selector) {
        try {
          const hit = pickBest(document.querySelectorAll(selector));
          if (hit) return hit;
        } catch {}
      }
      if (hostSelector) {
        try {
          const hit = pickBest(document.querySelectorAll(hostSelector));
          if (hit) return hit;
        } catch {}
      }
      if (needles.length) {
        const hit = pickBest(allImgs.filter(matchesSrc));
        if (hit) return hit;
      }
      if (Number.isInteger(imgIndex) && imgIndex >= 0 && imgIndex < allImgs.length) {
        return allImgs[imgIndex];
      }
      return null;
    },

    _applyFocalPosition(imgEl, hostEl, x, y) {
      if (!imgEl || !imgEl.isConnected) return;
      const cx = Math.max(0, Math.min(100, Math.round(Number(x))));
      const cy = Math.max(0, Math.min(100, Math.round(Number(y))));
      if (!this._focalOriginals.has(imgEl)) {
        this._focalOriginals.set(imgEl, {
          hostEl: hostEl && hostEl !== imgEl ? hostEl : null,
          imgPos: imgEl.style.objectPosition || '',
          stageFocus: hostEl?.classList?.contains('media-stage') ? hostEl.style.getPropertyValue('--stage-focus') : '',
          photoFocus: hostEl?.classList?.contains('photo-set__frame') ? hostEl.style.getPropertyValue('--photo-focus') : '',
          cardFocus: hostEl?.classList?.contains('card-media') ? hostEl.style.getPropertyValue('--card-focus') : '',
        });
      }
      const focusVal = `${cx}% ${cy}%`;
      imgEl.style.setProperty('object-position', focusVal, 'important');
      if (hostEl?.classList?.contains('media-stage')) {
        hostEl.style.setProperty('--stage-focus', focusVal);
      } else if (hostEl?.classList?.contains('photo-set__frame')) {
        hostEl.style.setProperty('--photo-focus', focusVal);
      } else if (hostEl?.classList?.contains('card-media')) {
        hostEl.style.setProperty('--card-focus', focusVal);
      }
    },

    _restoreFocalOriginals() {
      for (const [imgEl, orig] of this._focalOriginals.entries()) {
        if (imgEl?.isConnected) {
          if (orig.imgPos) imgEl.style.objectPosition = orig.imgPos;
          else imgEl.style.removeProperty('object-position');
        }
        if (orig.hostEl?.isConnected) {
          if (orig.hostEl.classList.contains('media-stage')) {
            if (orig.stageFocus) orig.hostEl.style.setProperty('--stage-focus', orig.stageFocus);
            else orig.hostEl.style.removeProperty('--stage-focus');
          } else if (orig.hostEl.classList.contains('photo-set__frame')) {
            if (orig.photoFocus) orig.hostEl.style.setProperty('--photo-focus', orig.photoFocus);
            else orig.hostEl.style.removeProperty('--photo-focus');
          } else if (orig.hostEl.classList.contains('card-media')) {
            if (orig.cardFocus) orig.hostEl.style.setProperty('--card-focus', orig.cardFocus);
            else orig.hostEl.style.removeProperty('--card-focus');
          }
        }
      }
      this._focalOriginals.clear();
    },

    _splitTopLevelComma(str) {
      const out = [];
      let cur = '';
      let depth = 0;
      for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (ch === '(') depth += 1;
        else if (ch === ')') depth = Math.max(0, depth - 1);
        if (ch === ',' && depth === 0) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      if (cur.trim()) out.push(cur.trim());
      return out;
    },

    _parseGradientStops(rawStops) {
      const parsed = [];
      for (let i = 0; i < rawStops.length; i++) {
        const s = rawStops[i].trim();
        const twoPos = /(-?[\d.]+)%\s+(-?[\d.]+)%$/.exec(s);
        if (twoPos) {
          const colorStr = s.slice(0, twoPos.index).trim();
          const rgba = this._cssColorToRgba(colorStr);
          if (rgba) {
            parsed.push({ rgba, pos: Math.max(0, Math.min(1, parseFloat(twoPos[1]) / 100)) });
            parsed.push({ rgba, pos: Math.max(0, Math.min(1, parseFloat(twoPos[2]) / 100)) });
          }
          continue;
        }
        const posMatch = /(-?[\d.]+)%$/.exec(s);
        const pos = posMatch ? Math.max(0, Math.min(1, parseFloat(posMatch[1]) / 100)) : null;
        const colorStr = posMatch ? s.slice(0, posMatch.index).trim() : s;
        const rgba = this._cssColorToRgba(colorStr);
        if (rgba) parsed.push({ rgba, pos });
      }
      if (!parsed.length) return [];
      if (parsed.length === 1) return [{ rgba: parsed[0].rgba, pos: 0 }];
      if (parsed[0].pos === null) parsed[0].pos = 0;
      if (parsed[parsed.length - 1].pos === null) parsed[parsed.length - 1].pos = 1;
      for (let i = 1; i < parsed.length - 1; i++) {
        if (parsed[i].pos === null) {
          let nextIdx = i + 1;
          while (nextIdx < parsed.length && parsed[nextIdx].pos === null) nextIdx += 1;
          const prevPos = parsed[i - 1].pos;
          const nextPos = parsed[nextIdx]?.pos ?? 1;
          parsed[i].pos = prevPos + ((nextPos - prevPos) * 1) / (nextIdx - (i - 1));
        }
      }
      return parsed;
    },

    _interpolateStops(parsed, tRaw) {
      if (!parsed.length) return null;
      if (parsed.length === 1) return parsed[0].rgba;
      const t = Math.max(0, Math.min(1, tRaw));
      if (t <= parsed[0].pos) return parsed[0].rgba;
      if (t >= parsed[parsed.length - 1].pos) return parsed[parsed.length - 1].rgba;
      for (let i = 0; i < parsed.length - 1; i++) {
        const a = parsed[i];
        const b = parsed[i + 1];
        if (t >= a.pos && t <= b.pos) {
          const span = Math.max(0.0001, b.pos - a.pos);
          const f = (t - a.pos) / span;
          return [
            Math.round(a.rgba[0] + (b.rgba[0] - a.rgba[0]) * f),
            Math.round(a.rgba[1] + (b.rgba[1] - a.rgba[1]) * f),
            Math.round(a.rgba[2] + (b.rgba[2] - a.rgba[2]) * f),
            a.rgba[3] + (b.rgba[3] - a.rgba[3]) * f,
          ];
        }
      }
      return parsed[parsed.length - 1].rgba;
    },

    _sampleSingleGradientAt(layerStr, relX, relY) {
      const s = String(layerStr || '').trim();
      const lower = s.toLowerCase();
      const isLinear = lower.startsWith('linear-gradient(');
      const isRadial = !isLinear && lower.startsWith('radial-gradient(');
      if (!isLinear && !isRadial) return null;
      const prefixLen = isLinear ? 'linear-gradient('.length : 'radial-gradient('.length;
      let depth = 0;
      let end = -1;
      for (let i = prefixLen; i < s.length; i++) {
        if (s[i] === '(') depth += 1;
        else if (s[i] === ')') {
          if (depth === 0) { end = i; break; }
          depth -= 1;
        }
      }
      if (end < 0) return null;
      const args = this._splitTopLevelComma(s.slice(prefixLen, end));
      if (!args.length) return null;

      if (isLinear) {
        let angleDeg = 180; // CSS default: to bottom
        let stopStartIdx = 0;
        const first = args[0].toLowerCase().replace(/\s+/g, ' ').trim();
        if (first.startsWith('to ')) {
          stopStartIdx = 1;
          const dirs = new Set(first.slice(3).split(' '));
          if (dirs.has('top') && dirs.has('right')) angleDeg = 45;
          else if (dirs.has('bottom') && dirs.has('right')) angleDeg = 135;
          else if (dirs.has('bottom') && dirs.has('left')) angleDeg = 225;
          else if (dirs.has('top') && dirs.has('left')) angleDeg = 315;
          else if (dirs.has('top')) angleDeg = 0;
          else if (dirs.has('right')) angleDeg = 90;
          else if (dirs.has('bottom')) angleDeg = 180;
          else if (dirs.has('left')) angleDeg = 270;
        } else if (/^-?[\d.]+(?:deg|rad|turn|grad)$/.test(first)) {
          stopStartIdx = 1;
          const n = parseFloat(first);
          if (first.endsWith('rad')) angleDeg = (n * 180) / Math.PI;
          else if (first.endsWith('turn')) angleDeg = n * 360;
          else if (first.endsWith('grad')) angleDeg = n * 0.9;
          else angleDeg = n;
        }
        const parsed = this._parseGradientStops(args.slice(stopStartIdx));
        if (!parsed.length) return null;
        const rad = (((angleDeg % 360) + 360) % 360) * (Math.PI / 180);
        const ux = Math.sin(rad);
        const uy = -Math.cos(rad);
        const halfLen = 0.5 * (Math.abs(ux) + Math.abs(uy));
        const proj = (relX - 0.5) * ux + (relY - 0.5) * uy;
        const t = 0.5 + proj / (2 * Math.max(0.0001, halfLen));
        return this._interpolateStops(parsed, t);
      }

      // radial-gradient(...)
      let cx = 0.5;
      let cy = 0.5;
      let stopStartIdx = 0;
      const first = args[0].toLowerCase().trim();
      const looksLikeRadialConfig = /\b(circle|ellipse|closest-side|farthest-side|closest-corner|farthest-corner|at)\b/.test(first)
        && !this._cssColorToRgba(first.replace(/\s+-?[\d.]+%$/, ''));
      if (looksLikeRadialConfig) {
        stopStartIdx = 1;
        const atIdx = first.indexOf(' at ');
        if (atIdx >= 0) {
          const posTokens = first.slice(atIdx + 4).trim().split(/\s+/);
          const parseCoord = (tok, fallback) => {
            if (!tok || tok === 'center') return 0.5;
            if (tok === 'left' || tok === 'top') return 0;
            if (tok === 'right' || tok === 'bottom') return 1;
            if (tok.endsWith('%')) {
              const v = parseFloat(tok);
              return Number.isFinite(v) ? Math.max(0, Math.min(1, v / 100)) : fallback;
            }
            return fallback;
          };
          cx = parseCoord(posTokens[0], 0.5);
          cy = parseCoord(posTokens[1] ?? posTokens[0], 0.5);
        }
      }
      const parsed = this._parseGradientStops(args.slice(stopStartIdx));
      if (!parsed.length) return null;
      const rx = Math.max(cx, 1 - cx, 0.5);
      const ry = Math.max(cy, 1 - cy, 0.5);
      const dist = Math.hypot((relX - cx) / rx, (relY - cy) / ry);
      return this._interpolateStops(parsed, dist);
    },

    _scrimLayersForText(textEl, imgEl, textRect) {
      const layers = [];
      const seen = new Set();
      const tx = textRect.left + textRect.width / 2;
      const ty = textRect.top + textRect.height / 2;

      // Find nearest common ancestor containing both imgEl and textEl.
      let commonAncestor = textEl.parentElement;
      while (commonAncestor && commonAncestor !== document.body && !commonAncestor.contains(imgEl)) {
        commonAncestor = commonAncestor.parentElement;
      }
      if (!commonAncestor) commonAncestor = document.body;

      const effectiveOpacity = (el, stopAt) => {
        let op = 1;
        let cur = el;
        while (cur && cur.nodeType === 1 && cur !== stopAt && cur !== document.documentElement) {
          const v = parseFloat(window.getComputedStyle(cur).opacity);
          if (Number.isFinite(v)) op *= Math.max(0, Math.min(1, v));
          cur = cur.parentElement;
        }
        return op;
      };

      const pushBgFromStyle = (cs, rect, opFactor) => {
        if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || opFactor < 0.01) return;
        const bg = this._cssColorToRgba(cs.backgroundColor);
        if (bg && bg[3] * opFactor > 0.015) {
          layers.push([bg[0], bg[1], bg[2], Math.min(1, bg[3] * opFactor)]);
        }
        if (cs.backgroundImage && cs.backgroundImage !== 'none' && rect && rect.width > 4 && rect.height > 4) {
          const relX = Math.max(0, Math.min(1, (tx - rect.left) / rect.width));
          const relY = Math.max(0, Math.min(1, (ty - rect.top) / rect.height));
          const bgLayers = this._splitTopLevelComma(cs.backgroundImage);
          // CSS paints background-image layers from last (bottom) to first (top).
          for (let i = bgLayers.length - 1; i >= 0; i--) {
            const gradRgba = this._sampleSingleGradientAt(bgLayers[i], relX, relY);
            if (gradRgba && gradRgba[3] * opFactor > 0.015) {
              layers.push([gradRgba[0], gradRgba[1], gradRgba[2], Math.min(1, gradRgba[3] * opFactor)]);
            }
          }
        }
      };

      const collectPseudo = (el, pseudo, opBase) => {
        if (!el || el.nodeType !== 1 || el.closest?.('baseline-review-overlay')) return;
        try {
          const pcs = window.getComputedStyle(el, pseudo);
          if (!pcs || pcs.display === 'none' || pcs.visibility === 'hidden') return;
          if (!pcs.content || pcs.content === 'none' || pcs.content === 'normal') return;
          const pz = parseInt(pcs.zIndex, 10);
          if (Number.isFinite(pz) && pz < 0) return;
          const pOp = parseFloat(pcs.opacity);
          const totalOp = opBase * (Number.isFinite(pOp) ? Math.max(0, Math.min(1, pOp)) : 1);
          if (totalOp < 0.01) return;
          const hostRect = el.getBoundingClientRect();
          if (hostRect.width < 4 || hostRect.height < 4) return;
          let pr = hostRect;
          const pw = parseFloat(pcs.width);
          const ph = parseFloat(pcs.height);
          const pLeft = parseFloat(pcs.left);
          const pTop = parseFloat(pcs.top);
          if (Number.isFinite(pw) && pw > 2 && Number.isFinite(ph) && ph > 2) {
            const left = Number.isFinite(pLeft) ? hostRect.left + pLeft : hostRect.left;
            const top = Number.isFinite(pTop) ? hostRect.top + pTop : hostRect.top;
            pr = { left, top, right: left + pw, bottom: top + ph, width: pw, height: ph };
          }
          if (tx < pr.left || tx > pr.right || ty < pr.top || ty > pr.bottom) return;
          pushBgFromStyle(pcs, pr, totalOp);
        } catch {}
      };

      const collectLayer = (el, { includePseudos = true } = {}) => {
        if (!el || el.nodeType !== 1 || seen.has(el) || el === imgEl) return;
        if (el.closest?.('baseline-review-overlay')) return;
        if (el.contains(imgEl)) return;
        seen.add(el);
        const cs = window.getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const op = effectiveOpacity(el, commonAncestor);
        pushBgFromStyle(cs, r, op);
        if (includePseudos) {
          collectPseudo(el, '::before', op);
          collectPseudo(el, '::after', op);
        }
      };

      // 1. Pseudo-element scrims on imgEl's wrapper chain (e.g. .media-stage__picture::after) and commonAncestor::before/::after.
      const imgWrappers = [];
      let wCur = imgEl.parentElement;
      while (wCur && wCur.nodeType === 1 && wCur !== commonAncestor && wCur !== document.body) {
        imgWrappers.push(wCur);
        wCur = wCur.parentElement;
      }
      for (const w of imgWrappers) {
        const wOp = effectiveOpacity(w, commonAncestor);
        collectPseudo(w, '::before', wOp);
        collectPseudo(w, '::after', wOp);
      }
      if (commonAncestor && commonAncestor !== document.body && commonAncestor !== document.documentElement) {
        const caOp = 1;
        const imgZ = (() => {
          const z = parseInt(window.getComputedStyle(imgEl).zIndex, 10);
          return Number.isFinite(z) ? z : 0;
        })();
        const checkCommonPseudo = (pseudo) => {
          try {
            const pcs = window.getComputedStyle(commonAncestor, pseudo);
            if (!pcs || pcs.content === 'none' || pcs.content === 'normal') return;
            const pz = parseInt(pcs.zIndex, 10);
            if (pseudo === '::before' && (!Number.isFinite(pz) || pz < imgZ)) return;
            collectPseudo(commonAncestor, pseudo, caOp);
          } catch {}
        };
        checkCommonPseudo('::before');
        checkCommonPseudo('::after');
      }

      // 2. Sibling / overlay scrim layers inside commonAncestor (including pointer-events: none scrims that elementsFromPoint skips!).
      const textChain = [];
      let tCur = textEl;
      while (tCur && tCur.nodeType === 1 && tCur !== document.body && !tCur.contains(imgEl)) {
        textChain.push(tCur);
        tCur = tCur.parentElement;
      }
      const textChainSet = new Set(textChain);
      const imgBranchZ = (() => {
        let best = 0;
        let cur = imgEl;
        while (cur && cur !== commonAncestor && cur !== document.body) {
          const z = parseInt(window.getComputedStyle(cur).zIndex, 10);
          if (Number.isFinite(z)) best = z;
          cur = cur.parentElement;
        }
        return best;
      })();
      const textBranchZ = (() => {
        let best = 0;
        for (const n of textChain) {
          const z = parseInt(window.getComputedStyle(n).zIndex, 10);
          if (Number.isFinite(z)) best = z;
        }
        return best;
      })();

      if (commonAncestor && commonAncestor !== document.body) {
        const siblings = commonAncestor.querySelectorAll('div, span, aside, figure, section, header');
        for (const node of siblings) {
          if (seen.has(node) || node === imgEl || node.contains(imgEl) || node.contains(textEl) || textEl.contains(node) || textChainSet.has(node)) continue;
          if (node.closest?.('baseline-review-overlay')) continue;
          const r = node.getBoundingClientRect();
          if (r.width < 8 || r.height < 8) continue;
          if (tx < r.left || tx > r.right || ty < r.top || ty > r.bottom) continue;
          const ncs = window.getComputedStyle(node);
          if (ncs.display === 'none' || ncs.visibility === 'hidden') continue;
          const nz = parseInt(ncs.zIndex, 10);
          const afterImg = Boolean(imgEl.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
          const beforeText = Boolean(node.compareDocumentPosition(textEl) & Node.DOCUMENT_POSITION_FOLLOWING);
          const aboveImg = (Number.isFinite(nz) && nz > imgBranchZ) || ((!Number.isFinite(nz) || nz >= imgBranchZ) && afterImg);
          const behindText = (Number.isFinite(nz) && nz < textBranchZ) || ((!Number.isFinite(nz) || nz <= textBranchZ) && (beforeText || ncs.pointerEvents === 'none'));
          if (!aboveImg || !behindText) continue;
          const hasBg = (ncs.backgroundColor && ncs.backgroundColor !== 'rgba(0, 0, 0, 0)' && ncs.backgroundColor !== 'transparent')
            || (ncs.backgroundImage && ncs.backgroundImage !== 'none');
          if (hasBg) collectLayer(node);
        }
      }

      // Also check hit-test elementsFromPoint between imgEl and textEl for any positioned overlays outside commonAncestor.
      try {
        const cx = Math.min(Math.max(0, tx), window.innerWidth - 1);
        const cy = Math.min(Math.max(0, ty), window.innerHeight - 1);
        const stack = document.elementsFromPoint(cx, cy) || [];
        const imgIdx = stack.indexOf(imgEl);
        if (imgIdx > 0) {
          for (let i = imgIdx - 1; i >= 0; i--) {
            const node = stack[i];
            if (node && !node.contains(imgEl) && !textChainSet.has(node) && !textEl.contains(node) && !seen.has(node)) {
              collectLayer(node);
            }
          }
        }
      } catch {}

      // 3. Ancestors of textEl from outermost (below commonAncestor) down to textEl itself.
      for (let i = textChain.length - 1; i >= 0; i--) collectLayer(textChain[i]);
      return layers;
    },

    _sampleImageOverlayContrast(imgEl, hostEl, posX, posY) {
      if (!imgEl || !imgEl.isConnected) {
        return { status: 'no-overlay', tainted: false, needsScrim: false, items: [] };
      }
      const imgRect = imgEl.getBoundingClientRect();
      if (imgRect.width < 16 || imgRect.height < 16) {
        return { status: 'no-overlay', tainted: false, needsScrim: false, items: [] };
      }

      // 1. Discover visible overlay text elements whose bounding box intersects imgRect and paints above imgEl.
      const searchRoot = (hostEl && hostEl !== imgEl ? hostEl : imgEl.closest('section, header, main, article, figure')) || document.body;
      const candidates = Array.from(searchRoot.querySelectorAll('h1, h2, h3, h4, h5, h6, p, a, button, li, span, figcaption, blockquote, dt, dd, label, strong, em, small'));
      const overlayTexts = [];
      const hasDirectText = (el) => Array.from(el.childNodes || []).some((n) => n.nodeType === 3 && n.textContent?.trim());
      for (const el of candidates) {
        if (el.closest?.('baseline-review-overlay') || el === imgEl || el.contains(imgEl)) continue;
        if (!hasDirectText(el) && !isSplitTextHost(el)) continue;
        const txt = textFor(el);
        if (!txt) continue;
        const cs = window.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) continue;
        const tr = el.getBoundingClientRect();
        if (tr.width < 8 || tr.height < 8) continue;
        const ix1 = Math.max(imgRect.left, tr.left);
        const iy1 = Math.max(imgRect.top, tr.top);
        const ix2 = Math.min(imgRect.right, tr.right);
        const iy2 = Math.min(imgRect.bottom, tr.bottom);
        if (ix2 - ix1 < 6 || iy2 - iy1 < 6) continue;
        // Confirm text is painted above imgEl (or inside .media-stage__words over .media-stage__picture).
        let isAbove = Boolean(el.closest?.('.media-stage__words') && imgEl.closest?.('.media-stage') === el.closest?.('.media-stage'));
        if (!isAbove) {
          try {
            const cx = Math.max(0, Math.min(window.innerWidth - 1, (ix1 + ix2) / 2));
            const cy = Math.max(0, Math.min(window.innerHeight - 1, (iy1 + iy2) / 2));
            const stack = document.elementsFromPoint(cx, cy) || [];
            const tIdx = stack.findIndex((n) => n === el || el.contains(n));
            const iIdx = stack.indexOf(imgEl);
            if (tIdx >= 0 && (iIdx < 0 || tIdx < iIdx)) isAbove = true;
          } catch {}
        }
        if (!isAbove) continue;
        overlayTexts.push({ el, txt, cs, rect: { left: ix1, top: iy1, right: ix2, bottom: iy2, width: ix2 - ix1, height: iy2 - iy1 } });
      }
      // Deduplicate nested spans inside headings/paragraphs.
      const filteredTexts = overlayTexts.filter((item) => !overlayTexts.some((other) => other !== item && other.el.contains(item.el) && other.el.tagName !== 'DIV'));
      if (!filteredTexts.length) {
        return { status: 'no-overlay', tainted: false, needsScrim: false, items: [] };
      }

      // 2. Render the image onto an offscreen canvas using exact object-fit + object-position geometry.
      if (!imgEl.complete || imgEl.naturalWidth === 0 || imgEl.naturalHeight === 0) {
        try {
          if (imgEl.loading === 'lazy') imgEl.loading = 'eager';
          if (!imgEl.dataset.brFocalLoadHooked) {
            imgEl.dataset.brFocalLoadHooked = '1';
            imgEl.addEventListener('load', () => {
              delete imgEl.dataset.brFocalLoadHooked;
              if (this._focalTarget?.imgEl === imgEl) this._scheduleFocalContrastSample();
            }, { once: true });
          }
        } catch {}
        return { status: 'no-overlay', tainted: false, loading: true, needsScrim: false, reason: 'Waiting for image to finish loading…', items: [] };
      }
      const maxEdge = 640;
      const scale = Math.min(1, maxEdge / Math.max(imgRect.width, imgRect.height));
      const destW = Math.max(4, Math.round(imgRect.width * scale));
      const destH = Math.max(4, Math.round(imgRect.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = destW;
      canvas.height = destH;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return { status: 'tainted', tainted: true, needsScrim: false, items: [] };

      // Fill container ground behind transparent or letterboxed images.
      const parentBg = this._cssColorToRgba(window.getComputedStyle(imgEl.parentElement || document.body).backgroundColor) || [24, 24, 27, 1];
      ctx.fillStyle = `rgb(${parentBg[0]}, ${parentBg[1]}, ${parentBg[2]})`;
      ctx.fillRect(0, 0, destW, destH);

      const csImg = window.getComputedStyle(imgEl);
      const fit = csImg.objectFit || 'fill';
      const natW = imgEl.naturalWidth;
      const natH = imgEl.naturalHeight;
      let drawW = destW;
      let drawH = destH;
      let offX = 0;
      let offY = 0;
      const pxRatio = Math.max(0, Math.min(1, (Number(posX) || 0) / 100));
      const pyRatio = Math.max(0, Math.min(1, (Number(posY) || 0) / 100));
      if (fit === 'cover') {
        const s = Math.max(destW / natW, destH / natH);
        drawW = natW * s;
        drawH = natH * s;
        offX = (destW - drawW) * pxRatio;
        offY = (destH - drawH) * pyRatio;
      } else if (fit === 'contain') {
        const s = Math.min(destW / natW, destH / natH);
        drawW = natW * s;
        drawH = natH * s;
        offX = (destW - drawW) * pxRatio;
        offY = (destH - drawH) * pyRatio;
      } else if (fit === 'none' || fit === 'scale-down') {
        const naturalScaledW = natW * scale;
        const naturalScaledH = natH * scale;
        if (fit === 'scale-down' && (naturalScaledW > destW || naturalScaledH > destH)) {
          const s = Math.min(destW / natW, destH / natH);
          drawW = natW * s;
          drawH = natH * s;
        } else {
          drawW = naturalScaledW;
          drawH = naturalScaledH;
        }
        offX = (destW - drawW) * pxRatio;
        offY = (destH - drawH) * pyRatio;
      }

      try {
        const imgOpacity = parseFloat(csImg.opacity);
        if (Number.isFinite(imgOpacity) && imgOpacity < 1) ctx.globalAlpha = Math.max(0, imgOpacity);
        if (csImg.filter && csImg.filter !== 'none') ctx.filter = csImg.filter;
        ctx.drawImage(imgEl, offX, offY, drawW, drawH);
        // Probe 1 pixel first to detect CORS canvas taint cleanly.
        ctx.getImageData(0, 0, 1, 1);
      } catch {
        return {
          status: 'tainted',
          tainted: true,
          needsScrim: false,
          reason: 'Cross-origin image blocked pixel sampling (CORS). Focal-point positioning still works live.',
          items: [],
        };
      }

      const relLum = (r, g, b) => {
        const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const contrastBetween = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const rgbToHex = (r, g, b) => '#' + [r, g, b].map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('');

      const items = [];
      for (const entry of filteredTexts.slice(0, 6)) {
        const r = entry.rect;
        const sx = Math.max(0, Math.min(destW - 1, Math.floor((r.left - imgRect.left) * scale)));
        const sy = Math.max(0, Math.min(destH - 1, Math.floor((r.top - imgRect.top) * scale)));
        const sw = Math.max(1, Math.min(destW - sx, Math.ceil(r.width * scale)));
        const sh = Math.max(1, Math.min(destH - sy, Math.ceil(r.height * scale)));
        let data;
        try {
          data = ctx.getImageData(sx, sy, sw, sh).data;
        } catch {
          return {
            status: 'tainted',
            tainted: true,
            needsScrim: false,
            reason: 'Cross-origin image blocked pixel sampling (CORS).',
            items: [],
          };
        }
        const fgRgba = this._cssColorToRgba(entry.cs.color) || [255, 255, 255, 1];
        const scrims = this._scrimLayersForText(entry.el, imgEl, r);
        const fgLum = relLum(fgRgba[0], fgRgba[1], fgRgba[2]);

        const stepX = Math.max(1, Math.floor(sw / 12));
        const stepY = Math.max(1, Math.floor(sh / 6));
        const samples = [];
        for (let py = 0; py < sh; py += stepY) {
          for (let px = 0; px < sw; px += stepX) {
            const idx = (py * sw + px) * 4;
            let br = data[idx];
            let bg = data[idx + 1];
            let bb = data[idx + 2];
            for (const sc of scrims) {
              const a = sc[3];
              br = br * (1 - a) + sc[0] * a;
              bg = bg * (1 - a) + sc[1] * a;
              bb = bb * (1 - a) + sc[2] * a;
            }
            const lum = relLum(br, bg, bb);
            const ratio = contrastBetween(fgLum, lum);
            samples.push({ ratio, r: br, g: bg, b: bb });
          }
        }
        if (!samples.length) continue;
        samples.sort((a, b) => a.ratio - b.ratio);
        const p10Idx = Math.min(samples.length - 1, Math.floor(samples.length * 0.1));
        const worstSample = samples[p10Idx];
        const minRatio = Math.round(worstSample.ratio * 100) / 100;
        const avgRatio = Math.round((samples.reduce((sum, s) => sum + s.ratio, 0) / samples.length) * 100) / 100;
        const fs = parseFloat(entry.cs.fontSize) || 16;
        const fw = parseInt(entry.cs.fontWeight, 10) || 400;
        const isLarge = fs >= 24 || (fs >= 18.66 && fw >= 700);
        const threshold = isLarge ? 3 : 4.5;
        const level = minRatio >= 7 ? 'AAA' : (minRatio >= 4.5 ? 'AA' : (isLarge && minRatio >= 3 ? 'AA Lg' : 'FAIL'));
        items.push({
          label: entry.el.tagName.toLowerCase(),
          text: entry.txt.slice(0, 48),
          minRatio,
          avgRatio,
          threshold,
          level,
          needsScrim: minRatio < threshold,
          scrimDetected: scrims.length > 0,
          textHex: rgbToHex(fgRgba[0], fgRgba[1], fgRgba[2]),
          sampleHex: rgbToHex(worstSample.r, worstSample.g, worstSample.b),
          pane: this._paneName || 'single',
        });
      }
      if (!items.length) {
        return { status: 'no-overlay', tainted: false, needsScrim: false, items: [] };
      }
      const worstRatio = Math.round(Math.min(...items.map((it) => it.minRatio)) * 100) / 100;
      const needsScrim = items.some((it) => it.needsScrim);
      return {
        status: needsScrim ? 'warn' : 'ok',
        tainted: false,
        needsScrim,
        worstRatio,
        items,
      };
    },

    _scheduleFocalContrastSample() {
      clearTimeout(this._focalContrastTimer);
      this._focalContrastTimer = window.setTimeout(() => {
        if (!this._focalTarget?.imgEl?.isConnected) return;
        const t = this._focalTarget;
        const contrast = this._sampleImageOverlayContrast(t.imgEl, t.hostEl, t.x, t.y);
        try {
          window.parent.postMessage({
            type: 'baseline-review:focal-contrast',
            pane: this._paneName || 'single',
            viewport: { width: window.innerWidth, height: window.innerHeight },
            selector: t.selector,
            x: t.x,
            y: t.y,
            focus: `${t.x}% ${t.y}%`,
            contrast,
          }, window.location.origin);
        } catch {}
      }, 45);
    },

    _renderFocalOverlay() {
      if (!this.shadowRoot || !this._focalTarget?.imgEl?.isConnected) return;
      if (!this._focalOverlayEl) {
        const box = document.createElement('div');
        box.className = 'focal-overlay';
        box.setAttribute('data-br-focal-overlay', 'true');
        const reticle = document.createElement('div');
        reticle.className = 'focal-reticle';
        const badge = document.createElement('div');
        badge.className = 'focal-badge';
        box.append(reticle, badge);

        let dragging = false;
        const updateFromEvent = (e) => {
          if (!this._focalTarget?.imgEl?.isConnected) return;
          const r = this._focalTarget.imgEl.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return;
          const nx = Math.max(0, Math.min(100, Math.round(((e.clientX - r.left) / r.width) * 100)));
          const ny = Math.max(0, Math.min(100, Math.round(((e.clientY - r.top) / r.height) * 100)));
          this._focalTarget.x = nx;
          this._focalTarget.y = ny;
          this._applyFocalPosition(this._focalTarget.imgEl, this._focalTarget.hostEl, nx, ny);
          this._layoutFocalOverlay();
          this._scheduleFocalContrastSample();
          try {
            window.parent.postMessage({
              type: 'baseline-review:focal-move',
              pane: this._paneName || 'single',
              selector: this._focalTarget.selector,
              hostSelector: this._focalTarget.hostSelector,
              src: this._focalTarget.src,
              x: nx,
              y: ny,
              focus: `${nx}% ${ny}%`,
            }, window.location.origin);
          } catch {}
        };
        box.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          try { window.getSelection()?.removeAllRanges?.(); } catch {}
          dragging = true;
          try { box.setPointerCapture(e.pointerId); } catch {}
          updateFromEvent(e);
        });
        box.addEventListener('pointermove', (e) => {
          if (!dragging) return;
          e.preventDefault();
          updateFromEvent(e);
        });
        const stopDrag = (e) => {
          if (!dragging) return;
          dragging = false;
          try { box.releasePointerCapture(e.pointerId); } catch {}
        };
        box.addEventListener('pointerup', stopDrag);
        box.addEventListener('pointercancel', stopDrag);
        this.shadowRoot.appendChild(box);
        this._focalOverlayEl = box;
      }
      this._layoutFocalOverlay();
    },

    _observeFocalDisconnection() {
      if (this._focalMutationObserver || typeof MutationObserver !== 'function') return;
      const root = document.body || document.documentElement;
      if (!root) return;
      try {
        const mo = new MutationObserver(() => {
          if (this._focalTarget && !this._focalTarget.imgEl?.isConnected) {
            this._reconcileFocalTarget();
          }
        });
        mo.observe(root, { childList: true, subtree: true });
        this._focalMutationObserver = mo;
      } catch {}
    },

    _reconcileFocalTarget() {
      if (!this._focalTarget) return;
      if (this._focalTarget.imgEl?.isConnected) return;
      const prevSelector = this._focalTarget.selector || '';
      const prevSrc = this._focalTarget.src || '';
      const prevImgIndex = Number.isInteger(this._focalTarget.imgIndex) ? this._focalTarget.imgIndex : -1;
      this._clearFocalOverlay(false);
      if (this._shellHosted) {
        try {
          window.parent.postMessage({
            type: 'baseline-review:focal-cancel',
            reason: 'disconnected',
            pane: this._paneName || 'single',
            selector: prevSelector,
            src: prevSrc,
            imgIndex: prevImgIndex,
          }, window.location.origin);
        } catch {}
      }
    },

    _layoutFocalOverlay() {
      if (!this._focalOverlayEl) return;
      const t = this._focalTarget;
      if (!t || !t.imgEl?.isConnected) {
        this._reconcileFocalTarget();
        if (this._focalOverlayEl) this._focalOverlayEl.hidden = true;
        return;
      }
      const r = t.imgEl.getBoundingClientRect();
      if (r.width < 12 || r.height < 12 || r.bottom < 0 || r.top > window.innerHeight) {
        this._focalOverlayEl.hidden = true;
        return;
      }
      this._focalOverlayEl.hidden = false;
      this._focalOverlayEl.style.left = `${Math.round(r.left)}px`;
      this._focalOverlayEl.style.top = `${Math.round(r.top)}px`;
      this._focalOverlayEl.style.width = `${Math.round(r.width)}px`;
      this._focalOverlayEl.style.height = `${Math.round(r.height)}px`;
      const reticle = this._focalOverlayEl.querySelector('.focal-reticle');
      const badge = this._focalOverlayEl.querySelector('.focal-badge');
      if (reticle) {
        reticle.style.left = `${t.x}%`;
        reticle.style.top = `${t.y}%`;
      }
      if (badge) badge.textContent = `focus ${t.x}% ${t.y}%`;
    },

    _activateFocalTarget(target, { notifyShell = true } = {}) {
      if (!target || !target.imgEl?.isConnected) return;
      this._focalTarget = target;
      this._observeFocalDisconnection();
      this._renderFocalOverlay();
      const contrast = this._sampleImageOverlayContrast(target.imgEl, target.hostEl, target.x, target.y);
      if (notifyShell && this._shellHosted) {
        try {
          window.parent.postMessage({
            type: 'baseline-review:focal-data',
            pane: this._paneName || 'single',
            route: currentRoute(),
            viewport: { width: window.innerWidth, height: window.innerHeight },
            selector: target.selector,
            hostSelector: target.hostSelector,
            label: target.label,
            component: target.component,
            src: target.src,
            resolvedSrc: target.resolvedSrc || target.src,
            imgIndex: Number.isInteger(target.imgIndex) ? target.imgIndex : -1,
            objectFit: target.objectFit,
            naturalWidth: target.naturalWidth,
            naturalHeight: target.naturalHeight,
            x: target.x,
            y: target.y,
            focus: `${target.x}% ${target.y}%`,
            beforeFocus: target.beforeFocus,
            box: target.box,
            source: target.source,
            sectionSelector: target.sectionSelector,
            sectionLabel: target.sectionLabel,
            contrast,
          }, window.location.origin);
        } catch {}
      }
    },

    _applyFocalCommand(data) {
      if (!data) return;
      this._reconcileFocalTarget();
      const wantedIndex = Number.isInteger(data.imgIndex) ? data.imgIndex : -1;
      let imgEl = null;
      if (
        this._focalTarget?.imgEl?.isConnected
        && (!data.selector || this._focalTarget.selector === data.selector)
        && (wantedIndex < 0 || this._focalTarget.imgIndex === wantedIndex)
      ) {
        imgEl = this._focalTarget.imgEl;
      }
      if (!imgEl) {
        imgEl = this._findMatchingImage({
          selector: data.selector || '',
          hostSelector: data.hostSelector || '',
          src: data.src || '',
          resolvedSrc: data.resolvedSrc || '',
          imgIndex: wantedIndex,
        });
      }
      if (!imgEl) {
        if (this._focalTarget && (!data.selector || this._focalTarget.selector === data.selector)) {
          this._clearFocalOverlay(false);
        }
        return;
      }
      const target = this._focalTarget?.imgEl === imgEl
        ? this._focalTarget
        : this._resolveImageTarget(imgEl, NaN, NaN, { allowSmall: true });
      if (!target) return;
      if (Number.isFinite(Number(data.x))) target.x = Math.max(0, Math.min(100, Math.round(Number(data.x))));
      if (Number.isFinite(Number(data.y))) target.y = Math.max(0, Math.min(100, Math.round(Number(data.y))));
      this._applyFocalPosition(target.imgEl, target.hostEl, target.x, target.y);
      if (data.hideOverlay) return;
      this._focalTarget = target;
      this._observeFocalDisconnection();
      this._renderFocalOverlay();
      const contrast = this._sampleImageOverlayContrast(target.imgEl, target.hostEl, target.x, target.y);
      if (this._shellHosted) {
        try {
          window.parent.postMessage({
            type: 'baseline-review:focal-contrast',
            pane: this._paneName || 'single',
            viewport: { width: window.innerWidth, height: window.innerHeight },
            selector: target.selector,
            x: target.x,
            y: target.y,
            focus: `${target.x}% ${target.y}%`,
            contrast,
          }, window.location.origin);
        } catch {}
      }
    },

    _clearFocalOverlay(resetStyles = false) {
      clearTimeout(this._focalContrastTimer);
      if (this._focalMutationObserver) {
        try { this._focalMutationObserver.disconnect(); } catch {}
        this._focalMutationObserver = null;
      }
      if (resetStyles) this._restoreFocalOriginals();
      if (this._focalOverlayEl) {
        this._focalOverlayEl.remove();
        this._focalOverlayEl = null;
      }
      this._focalTarget = null;
    },

    _setFocalPickMode(on) {
      this._focalPickMode = Boolean(on);
      if (this._focalPickMode) {
        if (this.state.pickMode) this._setPickMode(false);
        if (this.state.copyMode) this._setCopyMode(false);
        if (this._remixMode) this._setRemixMode(false);
        if (this.state.tunePickMode) this._setTunePickMode(false);
        this._setPickStylesheet(true);
        if (!this._focalPickStyleEl && document.head) {
          const st = document.createElement('style');
          st.setAttribute('data-baseline-review-focal-pick', '');
          st.textContent = '.clickable-parent::after, .card-link::after { pointer-events: none !important; }';
          document.head.appendChild(st);
          this._focalPickStyleEl = st;
        }
        if (!this._focalMoveHandler) {
          this._focalMoveHandler = (e) => {
            if (!this._focalPickMode) return;
            const raw = document.elementFromPoint(e.clientX, e.clientY);
            const target = this._resolveImageTarget(raw, e.clientX, e.clientY);
            if (!target) {
              this.els.hoverBox.hidden = true;
              this.els.hoverTip.hidden = true;
              return;
            }
            const r = target.imgEl.getBoundingClientRect();
            this.els.hoverBox.hidden = false;
            this.els.hoverBox.style.cssText = `left:${Math.round(r.left)}px;top:${Math.round(r.top)}px;width:${Math.round(r.width)}px;height:${Math.round(r.height)}px;outline:2px solid #38bdf8;background:rgba(56,189,248,0.1);`;
            this.els.hoverTip.textContent = `Focal point: ${target.component} (${target.beforeFocus})`;
            this._positionHoverTip(r);
          };
          this._focalPointerDownHandler = (e) => {
            if (!this._focalPickMode) return;
            if (e.composedPath().some((n) => n?.tagName?.toLowerCase?.() === 'baseline-review-overlay')) return;
            e.preventDefault();
            e.stopPropagation();
            try { window.getSelection()?.removeAllRanges?.(); } catch {}
          };
          this._focalClickHandler = (e) => {
            if (!this._focalPickMode) return;
            if (e.composedPath().some((n) => n?.tagName?.toLowerCase?.() === 'baseline-review-overlay')) return;
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            try { window.getSelection()?.removeAllRanges?.(); } catch {}
            const raw = document.elementFromPoint(e.clientX, e.clientY);
            const target = this._resolveImageTarget(raw, e.clientX, e.clientY);
            if (!target) return;
            this._setFocalPickMode(false);
            this._activateFocalTarget(target, { notifyShell: true });
          };
        }
        window.addEventListener('pointermove', this._focalMoveHandler, true);
        window.addEventListener('pointerdown', this._focalPointerDownHandler, true);
        window.addEventListener('click', this._focalClickHandler, true);
      } else {
        if (this._focalMoveHandler) window.removeEventListener('pointermove', this._focalMoveHandler, true);
        if (this._focalPointerDownHandler) window.removeEventListener('pointerdown', this._focalPointerDownHandler, true);
        if (this._focalClickHandler) window.removeEventListener('click', this._focalClickHandler, true);
        if (this._focalPickStyleEl) {
          this._focalPickStyleEl.remove();
          this._focalPickStyleEl = null;
        }
        if (!this.state.pickMode && !this.state.tunePickMode) this._setPickStylesheet(false);
        this.els.hoverBox.hidden = true;
        this.els.hoverBox.style.cssText = '';
        this.els.hoverTip.hidden = true;
      }
      this._postShellState();
    }
  });
