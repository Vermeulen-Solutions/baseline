  Object.assign(BaselineReviewOverlay.prototype, {
    _applyShellTunerEdit(edit) {
      if (!edit || !edit.property) return;
      let targetEl = null;
      if (edit.targetSelector === ':root' || edit.targetSelector === 'html') {
        targetEl = document.documentElement;
      } else if (edit.targetSelector) {
        try { targetEl = document.querySelector(edit.targetSelector); } catch {}
      }
      if (!targetEl && this.state.tuneTargetEl?.isConnected) targetEl = this.state.tuneTargetEl;
      if (!targetEl) return;
      this._applyTunerEdit({
        targetEl,
        targetSelector: edit.targetSelector || selectorFor(targetEl),
        property: edit.property,
        unit: edit.unit || '',
        initialDisplay: edit.initialDisplay || '',
      }, edit.value, {
        token: typeof edit.token === 'string' ? edit.token : '',
        cssValue: typeof edit.cssValue === 'string' ? edit.cssValue : '',
      });
      this._postTunerData();
    },

    _setGuides(on) {
      this._guidesOn = Boolean(on);
      if (!this._guidesOn) {
        if (this._guidesEl) { this._guidesEl.remove(); this._guidesEl = null; }
        this._postShellState();
        return;
      }
      if (!this._guidesEl && this.shadowRoot) {
        const layer = document.createElement('div');
        layer.setAttribute('data-br-guides', 'true');
        layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147482000;overflow:hidden;';
        this.shadowRoot.appendChild(layer);
        this._guidesEl = layer;
      }
      this._renderGuides();
      this._postShellState();
    },

    _renderGuides() {
      const layer = this._guidesEl;
      if (!layer || !this._guidesOn) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const frag = document.createDocumentFragment();
      const addBox = (rect, border, labelText, labelBg, corner = 'top-left') => {
        if (rect.width < 12 || rect.height < 8 || rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw) return;
        const box = document.createElement('div');
        box.style.cssText = `position:fixed;left:${Math.round(rect.left)}px;top:${Math.round(rect.top)}px;width:${Math.round(rect.width)}px;height:${Math.round(rect.height)}px;outline:1px dashed ${border};outline-offset:-1px;box-sizing:border-box;`;
        if (labelText) {
          const tag = document.createElement('span');
          tag.textContent = labelText;
          const pos = corner === 'bottom-right' ? 'right:4px;bottom:4px;' : 'left:4px;top:4px;';
          tag.style.cssText = `position:absolute;${pos}font:600 10px/1.2 ui-monospace,monospace;padding:2px 5px;border-radius:4px;background:${labelBg};color:#18181b;max-width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;`;
          box.appendChild(tag);
        }
        frag.appendChild(box);
      };

      const sections = Array.from(document.querySelectorAll('header, main > section, section, footer'))
        .filter((el) => !el.closest('baseline-review-overlay') && el.getBoundingClientRect().height >= 24);
      const topSections = sections.filter((el) => !sections.some((other) => other !== el && other.contains(el)));

      let prevBottom = null;
      for (const sec of topSections) {
        const r = sec.getBoundingClientRect();
        const tag = sec.tagName.toLowerCase();
        const heading = sec.querySelector('h1, h2, h3');
        const name = sec.id ? `${tag}#${sec.id}` : (heading ? `${tag} · ${textFor(heading).slice(0, 26)}` : tag);
        const corner = tag === 'header' ? 'bottom-right' : 'top-left';
        addBox(r, 'rgba(245, 158, 11, 0.72)', `${name} (${Math.round(r.height)}px)`, 'rgba(245, 158, 11, 0.92)', corner);
        if (prevBottom !== null) {
          const gap = Math.round(r.top - prevBottom);
          if (gap > 1 && r.top > 0 && prevBottom < vh) {
            const gapTag = document.createElement('div');
            gapTag.textContent = `${gap}px`;
            gapTag.style.cssText = `position:fixed;right:8px;top:${Math.round(prevBottom + gap / 2 - 8)}px;font:600 10px/1 ui-monospace,monospace;padding:2px 5px;border-radius:999px;background:rgba(56,189,248,0.9);color:#0f172a;`;
            frag.appendChild(gapTag);
          }
        }
        prevBottom = Math.max(prevBottom ?? r.bottom, r.bottom);
      }

      for (const cont of document.querySelectorAll('.container, [data-slot]')) {
        if (cont.closest('baseline-review-overlay')) continue;
        addBox(cont.getBoundingClientRect(), 'rgba(56, 189, 248, 0.55)', '', '');
      }

      layer.textContent = '';
      layer.appendChild(frag);
    },

    _setReducedMotion(on) {
      const next = Boolean(on);
      const id = '__br-reduced-motion';
      let style = document.getElementById(id);
      if (style && !style.isConnected) style = null;
      this._reducedMotion = next;
      if (this._reducedMotion) {
        try { document.documentElement.dataset.baselineReducedMotion = 'true'; } catch {}
        if (!style && document.head) {
          style = document.createElement('style');
          style.id = id;
          style.textContent = '*, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }';
          document.head.appendChild(style);
        }
      } else {
        try { delete document.documentElement.dataset.baselineReducedMotion; } catch {}
        if (style) style.remove();
      }
      try {
        window.dispatchEvent(new CustomEvent('baseline:reduced-motion', { detail: { reduced: this._reducedMotion } }));
      } catch {}
      this._postShellState();
    },

    _highlightOverflow() {
      const vw = window.innerWidth;
      const bad = [];
      for (const el of document.querySelectorAll('body *')) {
        if (el.closest('baseline-review-overlay')) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.right > vw + 1) bad.push(el);
      }
      const target = bad.sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)[0];
      if (!target) return this._notify('No horizontal overflow detected');
      const prev = target.style.outline;
      target.style.outline = '3px solid #ef4444';
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => { target.style.outline = prev; }, 2800);
      this._notify(`Overflow: ${target.tagName.toLowerCase()}${target.className ? '.' + String(target.className).trim().split(/\s+/)[0] : ''}`);
    },

    _runDiagnostics(force = false) {
      if (!this._shellHosted) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw < 100 || vh < 100) return;
      const pane = this._paneName || 'single';
      const issues = [];
      const stressIssues = [];

      const isDiagHidden = (el) => {
        if (!el || el.nodeType !== 1) return true;
        if (el.closest('baseline-review-overlay, astro-dev-toolbar, [data-baseline-review], [data-audit-ignore], [hidden], [inert], [aria-hidden="true"], .sr-only, .visually-hidden, .screen-reader-text, .skip-link, dialog:not([open]), [popover]:not(:popover-open)')) {
          return true;
        }
        const closedDetails = el.closest('details:not([open])');
        if (closedDetails) {
          const sum = el.closest('summary');
          if (!sum || sum.parentElement !== closedDetails) return true;
        }
        for (let a = el; a && a.nodeType === 1 && a !== document.documentElement; a = a.parentElement) {
          const acs = window.getComputedStyle(a);
          if (acs.display === 'none' || acs.visibility === 'hidden' || acs.visibility === 'collapse') return true;
          if (acs.clipPath === 'inset(50%)' || acs.clip === 'rect(0px, 0px, 0px, 0px)' || acs.clip === 'rect(1px, 1px, 1px, 1px)') return true;
          if ((acs.overflow === 'hidden' || acs.overflow === 'clip') && a !== document.body) {
            const ar = a.getBoundingClientRect();
            if (ar.width <= 2 && ar.height <= 2) return true;
          }
        }
        return false;
      };

      const effectiveOpacity = (el) => {
        let op = 1;
        for (let a = el; a && a.nodeType === 1 && a !== document.documentElement; a = a.parentElement) {
          const v = parseFloat(window.getComputedStyle(a).opacity);
          if (Number.isFinite(v)) op *= v;
          if (op <= 0.02) return op;
        }
        return op;
      };

      const isMarqueeOrTicker = (el) => Boolean(
        el && el.closest && el.closest('[data-logo-ticker], .logo-ticker, .marquee, [data-marquee], [data-ticker]'),
      );

      const clipBoundsFor = (el) => {
        let clipLeft = 0;
        let clipRight = vw;
        let clipTop = -Infinity;
        let clipBottom = Infinity;
        let hasClipX = false;
        let hasClipY = false;
        let scrollableX = false;
        let hasEllipsisAncestor = false;
        let hasLineClampAncestor = false;
        for (let a = el.parentElement; a && a.nodeType === 1 && a !== document.body && a !== document.documentElement; a = a.parentElement) {
          const acs = window.getComputedStyle(a);
          if (!hasClipX && (acs.overflowX === 'auto' || acs.overflowX === 'scroll')) {
            scrollableX = true;
          }
          if (acs.overflowX === 'hidden' || acs.overflowX === 'clip') {
            const ar = a.getBoundingClientRect();
            const abl = parseFloat(acs.borderLeftWidth) || 0;
            const abr = parseFloat(acs.borderRightWidth) || 0;
            hasClipX = true;
            clipLeft = Math.max(clipLeft, ar.left + abl);
            clipRight = Math.min(clipRight, ar.right - abr);
            if (acs.textOverflow === 'ellipsis' && acs.whiteSpace === 'nowrap') hasEllipsisAncestor = true;
          }
          if (acs.overflowY === 'hidden' || acs.overflowY === 'clip') {
            const ar = a.getBoundingClientRect();
            const abt = parseFloat(acs.borderTopWidth) || 0;
            const abb = parseFloat(acs.borderBottomWidth) || 0;
            hasClipY = true;
            clipTop = Math.max(clipTop, ar.top + abt);
            clipBottom = Math.min(clipBottom, ar.bottom - abb);
            if ((acs.webkitLineClamp && acs.webkitLineClamp !== 'none') || (acs.lineClamp && acs.lineClamp !== 'none')) {
              hasLineClampAncestor = true;
            }
          }
        }
        return { clipLeft, clipRight, clipTop, clipBottom, hasClipX, hasClipY, scrollableX, hasEllipsisAncestor, hasLineClampAncestor };
      };

      const docClientW = document.documentElement.clientWidth || vw;
      const overflowPx = Math.max(0, Math.round(document.documentElement.scrollWidth - docClientW));
      if (overflowPx > 1) {
        let worstEl = null;
        let worstRight = docClientW + 1;
        for (const el of document.querySelectorAll('body *')) {
          if (el.closest('baseline-review-overlay, astro-dev-toolbar')) continue;
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && r.right > worstRight) {
            worstRight = r.right;
            worstEl = el;
          }
        }
        issues.push({
          code: 'overflow',
          severity: 'error',
          label: `Horizontal overflow +${overflowPx}px @ ${vw}px`,
          detail: `+${overflowPx}px`,
          action: 'highlight-overflow',
          ...(worstEl ? { selector: selectorFor(worstEl) } : {}),
          pane,
        });
        stressIssues.push({ code: 'overflow', label: `Horizontal overflow +${overflowPx}px` });
      } else {
        // Also catch unclipped horizontal overflow hidden behind html/body overflow-x: clip
        // across header, footer, main blocks, and GSAP pin-spacers while skipping intentionally
        // clipped/scrollable wrappers, .bleed full-viewport bands, and non-identity transformed planes.
        let clippedSectionCount = 0;
        const scrollbarSlack = Math.max(0, vw - docClientW);
        const isNonIdentityTransform = (t) => Boolean(
          t && t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)' && t !== 'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)',
        );
        const blocks = document.querySelectorAll('header, footer, main > section, main > article, main > div:not(.pin-spacer), main > .pin-spacer > section');
        const reportedCulprits = new Set();
        for (const sec of blocks) {
          if (clippedSectionCount >= 2 || isDiagHidden(sec) || sec.closest('baseline-review-overlay, astro-dev-toolbar')) continue;
          const scs = window.getComputedStyle(sec);
          if (scs.overflowX === 'auto' || scs.overflowX === 'scroll' || scs.overflowX === 'clip' || scs.overflowX === 'hidden') continue;
          const secIsBleed = sec.matches('.bleed, [data-bleed]');
          const secOverflow = Math.round(sec.scrollWidth - sec.clientWidth);
          if (!secIsBleed && secOverflow <= 4) continue;
          if (secIsBleed && secOverflow <= scrollbarSlack + 4 && sec.scrollWidth <= vw + 4) continue;
          const secRect = sec.getBoundingClientRect();
          const baseRightLimit = Math.min(Math.max(secRect.right, docClientW), vw) + 4;
          let culprit = null;
          let culpritOverflow = 0;
          for (const child of sec.querySelectorAll('*')) {
            if (child.closest('[data-z-plane], baseline-review-overlay, astro-dev-toolbar')) continue;
            if (isDiagHidden(child) || isMarqueeOrTicker(child)) continue;
            const ccs = window.getComputedStyle(child);
            if (isNonIdentityTransform(ccs.transform)) continue;
            const clip = clipBoundsFor(child);
            if (clip.scrollableX) continue;
            const cr = child.getBoundingClientRect();
            if (cr.width <= 0 || cr.height <= 0) continue;
            const bleedAnc = child.closest('.bleed, [data-bleed]');
            const rightLimit = bleedAnc ? vw + 4 : baseRightLimit;
            const visibleRight = clip.hasClipX ? Math.min(cr.right, clip.clipRight) : cr.right;
            const visibleLeft = clip.hasClipX ? Math.max(cr.left, clip.clipLeft) : cr.left;
            const overRight = visibleRight > rightLimit ? Math.round(visibleRight - (rightLimit - 4)) : 0;
            const overLeft = !bleedAnc && visibleLeft < -4 ? Math.round(-visibleLeft) : 0;
            const over = Math.max(overRight, overLeft);
            if (over > culpritOverflow) {
              culpritOverflow = over;
              culprit = child;
            }
          }
          if (culprit && culpritOverflow > 4 && !reportedCulprits.has(culprit)) {
            reportedCulprits.add(culprit);
            clippedSectionCount += 1;
            issues.push({
              code: 'overflow',
              severity: 'error',
              label: `Section horizontal overflow +${culpritOverflow}px in ${labelFor(sec)} @ ${vw}px`,
              detail: `+${culpritOverflow}px`,
              selector: selectorFor(culprit),
              pane,
            });
            stressIssues.push({ code: 'overflow', label: `Section overflow +${culpritOverflow}px` });
          }
        }
      }

      let brokenImages = 0;
      let brokenReported = 0;
      let upscaledReported = 0;
      for (const img of document.querySelectorAll('img')) {
        if (img.closest('baseline-review-overlay, astro-dev-toolbar') || img.hasAttribute('data-br-stress-nomedia')) continue;
        if (isDiagHidden(img)) continue;
        if (img.complete && img.naturalWidth === 0) {
          brokenImages += 1;
          if (brokenReported < 3) {
            brokenReported += 1;
            issues.push({
              code: 'broken-images',
              severity: 'error',
              label: `Broken image in ${labelFor(img)}`,
              detail: '0px',
              selector: selectorFor(img),
              pane,
            });
          }
        } else if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
          const src = img.currentSrc || img.getAttribute('src') || '';
          if (/\.svg(?:$|[?#])|^data:image\/svg\+xml/i.test(src)) continue;
          const r = img.getBoundingClientRect();
          if (r.width >= 48 && r.height >= 24) {
            const upscaledX = r.width > img.naturalWidth * 2 + 1;
            const upscaledY = r.height > img.naturalHeight * 2 + 1;
            const ics = window.getComputedStyle(img);
            const natRatio = img.naturalWidth / img.naturalHeight;
            const renRatio = r.width / r.height;
            const stretchRatio = Math.max(natRatio / renRatio, renRatio / natRatio);
            const isStretched = (!ics.objectFit || ics.objectFit === 'fill') && stretchRatio > 1.5;
            if ((upscaledX || upscaledY || isStretched) && upscaledReported < 3) {
              upscaledReported += 1;
              if (upscaledX || upscaledY) {
                const scale = Math.max(r.width / img.naturalWidth, r.height / img.naturalHeight);
                const ratio = Math.round(scale * 10) / 10;
                issues.push({
                  code: 'upscaled-image',
                  severity: 'warn',
                  label: `Upscaled image (${ratio}×, ${img.naturalWidth}×${img.naturalHeight} → ${Math.round(r.width)}×${Math.round(r.height)}) in ${labelFor(img)}`,
                  detail: `${ratio}×`,
                  selector: selectorFor(img),
                  pane,
                });
              } else {
                const ratio = Math.round(stretchRatio * 10) / 10;
                issues.push({
                  code: 'upscaled-image',
                  severity: 'warn',
                  label: `Stretched image (${ratio}× aspect distortion) in ${labelFor(img)}`,
                  detail: `${ratio}×`,
                  selector: selectorFor(img),
                  pane,
                });
              }
            }
          }
        }
      }

      // Unready / blank shader canvases
      let unreadyCanvasReported = 0;
      const reducedMotionActive = Boolean(
        this._reducedMotion
        || (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
      );
      for (const surface of document.querySelectorAll('[data-shader-surface]')) {
        if (unreadyCanvasReported >= 3) break;
        if (isDiagHidden(surface)) continue;
        const r = surface.getBoundingClientRect();
        if (r.width < 20 || r.height < 20) continue;
        const hasImg = surface.dataset.shaderHasImage === 'true';
        const canvas = surface.querySelector('canvas');
        const canvasVisible = Boolean(canvas && !isDiagHidden(canvas));
        if (hasImg && reducedMotionActive && !canvasVisible) continue;
        const ready = hasImg ? (reducedMotionActive || surface.dataset.shaderTextureReady === 'true') : surface.dataset.shaderReady === 'true';
        const zeroBacking = Boolean(canvasVisible && (canvas.width === 0 || canvas.height === 0));
        // Off-screen ShaderSurface hosts intentionally defer/hibernate WebGL contexts until scrolled near the viewport.
        if (!ready && !zeroBacking && (r.bottom < -200 || r.top > vh + 200)) continue;
        if (!ready || zeroBacking) {
          unreadyCanvasReported += 1;
          issues.push({
            code: 'unready-canvas',
            severity: 'warn',
            label: `Unready shader canvas in ${labelFor(surface)}`,
            detail: zeroBacking ? '0x0' : 'unready',
            selector: selectorFor(surface),
            pane,
          });
        }
      }

      // Clipped text inside overflow: hidden|clip containers or viewport right edge (horizontal + vertical)
      const TEXT_CANDIDATE_SEL = 'h1, h2, h3, h4, h5, h6, p, li, a, button, summary, label, blockquote, figcaption, dt, dd';
      const flaggedClipEls = new Set();
      let clippedTextReported = 0;
      const measureOwnedTextBounds = (el) => {
        let left = Infinity;
        let right = -Infinity;
        let top = Infinity;
        let bottom = -Infinity;
        let charCount = 0;
        if (isSplitTextHost(el)) {
          const splitParts = el.querySelectorAll('.split-line, .split-word, .split-char');
          const nodes = splitParts.length ? splitParts : [el];
          for (const node of nodes) {
            const nr = node.getBoundingClientRect();
            if (nr.width <= 0 || nr.height <= 0) continue;
            left = Math.min(left, nr.left);
            right = Math.max(right, nr.right);
            top = Math.min(top, nr.top);
            bottom = Math.max(bottom, nr.bottom);
          }
          charCount = (el.getAttribute('aria-label') || el.textContent || '').trim().length;
          return { valid: Number.isFinite(left) && right > left, left, right, top, bottom, charCount };
        }
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        let node;
        let nodesChecked = 0;
        while ((node = walker.nextNode()) && nodesChecked < 80) {
          const txt = node.nodeValue || '';
          if (!txt.trim()) continue;
          const parent = node.parentElement;
          if (!parent) continue;
          if (parent !== el) {
            const closestCand = parent.closest(TEXT_CANDIDATE_SEL);
            if (closestCand && closestCand !== el && el.contains(closestCand)) continue;
            if (isDiagHidden(parent)) continue;
          }
          nodesChecked += 1;
          charCount += txt.trim().length;
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) {
            if (rect.width <= 0 || rect.height <= 0) continue;
            left = Math.min(left, rect.left);
            right = Math.max(right, rect.right);
            top = Math.min(top, rect.top);
            bottom = Math.max(bottom, rect.bottom);
          }
        }
        return { valid: Number.isFinite(left) && right > left, left, right, top, bottom, charCount };
      };

      for (const el of document.querySelectorAll(TEXT_CANDIDATE_SEL)) {
        if (clippedTextReported >= 6) break;
        if (isDiagHidden(el) || isMarqueeOrTicker(el)) continue;
        if (effectiveOpacity(el) <= 0.05) continue;
        const cs = window.getComputedStyle(el);
        const selfClipsX = cs.overflowX === 'hidden' || cs.overflowX === 'clip';
        const isIntentionalEllipsis = (cs.textOverflow === 'ellipsis' && selfClipsX)
          || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none')
          || (cs.lineClamp && cs.lineClamp !== 'none');
        if (isIntentionalEllipsis) continue;
        const clip = clipBoundsFor(el);
        if (clip.hasEllipsisAncestor || clip.hasLineClampAncestor || clip.scrollableX) continue;
        const tb = measureOwnedTextBounds(el);
        if (!tb.valid || tb.charCount < 2) continue;
        const elRect = el.getBoundingClientRect();
        const bl = selfClipsX ? (parseFloat(cs.borderLeftWidth) || 0) : 0;
        const br = selfClipsX ? (parseFloat(cs.borderRightWidth) || 0) : 0;
        const effLeft = selfClipsX ? Math.max(clip.clipLeft, elRect.left + bl) : clip.clipLeft;
        const effRight = selfClipsX ? Math.min(clip.clipRight, elRect.right - br) : clip.clipRight;
        if (effRight - effLeft < 16) continue;
        // Skip off-screen carousel/track slides completely outside the visible clip window.
        if (tb.left >= effRight - 2 || tb.right <= effLeft + 2) continue;
        if (clip.hasClipY && (tb.bottom <= clip.clipTop + 2 || tb.top >= clip.clipBottom - 2)) continue;
        const rightOver = Math.round(tb.right - effRight);
        const leftOver = Math.round(effLeft - tb.left);
        const clipPx = Math.max(rightOver, leftOver);
        if (clipPx > 3) {
          flaggedClipEls.add(el);
          clippedTextReported += 1;
          issues.push({
            code: 'clipped-text',
            severity: 'error',
            label: `Clipped text (+${clipPx}px) in ${labelFor(el)}`,
            detail: `+${clipPx}px`,
            selector: selectorFor(el),
            pane,
          });
        }
      }

      // Vertical clipping in fixed-height overflow-y: hidden|clip text boxes
      const flaggedVertRoots = [];
      for (const el of document.querySelectorAll('h1, h2, h3, h4, h5, h6, p, li, a, blockquote, figcaption, dt, dd, div, article, section')) {
        if (clippedTextReported >= 8) break;
        if (flaggedClipEls.has(el) || flaggedVertRoots.some((r) => r.contains(el))) continue;
        if (el.classList.contains('split-line-mask') || isDiagHidden(el) || isMarqueeOrTicker(el)) continue;
        if (effectiveOpacity(el) <= 0.05) continue;
        const cs = window.getComputedStyle(el);
        if (cs.overflowY !== 'hidden' && cs.overflowY !== 'clip') continue;
        if ((cs.webkitLineClamp && cs.webkitLineClamp !== 'none') || (cs.lineClamp && cs.lineClamp !== 'none')) continue;
        if (cs.textOverflow === 'ellipsis' && cs.whiteSpace === 'nowrap') continue;
        if (el.clientHeight < 16 || el.scrollHeight <= el.clientHeight + 4) continue;
        const elRect = el.getBoundingClientRect();
        if (elRect.width < 24 || elRect.right <= 2 || elRect.left >= vw - 2) continue;
        const elClipBottom = elRect.bottom - (parseFloat(cs.borderBottomWidth) || 0);
        const elClipTop = elRect.top + (parseFloat(cs.borderTopWidth) || 0);
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        const blockBounds = new Map();
        let node;
        let checked = 0;
        while ((node = walker.nextNode()) && checked < 60) {
          if (!(node.nodeValue || '').trim()) continue;
          const parent = node.parentElement;
          if (!parent || isDiagHidden(parent)) continue;
          // Skip text inside a nested scrollable or separately clipped/line-clamped container.
          let insideInnerBoundary = false;
          for (let a = parent; a && a !== el; a = a.parentElement) {
            const acs = window.getComputedStyle(a);
            if (acs.overflowY === 'auto' || acs.overflowY === 'scroll' || acs.overflowY === 'hidden' || acs.overflowY === 'clip') {
              insideInnerBoundary = true;
              break;
            }
          }
          if (insideInnerBoundary) continue;
          checked += 1;
          const rawOwner = parent.closest(TEXT_CANDIDATE_SEL);
          const owner = rawOwner && el.contains(rawOwner) ? rawOwner : parent;
          let entry = blockBounds.get(owner);
          if (!entry) {
            const or = owner.getBoundingClientRect();
            entry = { minT: Infinity, maxB: -Infinity, ownerTop: or.top };
            blockBounds.set(owner, entry);
          }
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) {
            if (rect.width <= 0 || rect.height <= 0) continue;
            if (rect.right <= elRect.left + 2 || rect.left >= elRect.right - 2) continue;
            entry.minT = Math.min(entry.minT, rect.top);
            entry.maxB = Math.max(entry.maxB, rect.bottom);
          }
        }
        let maxVertOver = 0;
        for (const entry of blockBounds.values()) {
          if (!Number.isFinite(entry.maxB)) continue;
          const startTop = Math.min(entry.minT, entry.ownerTop);
          if (startTop < elClipBottom - 2 && entry.maxB > elClipTop + 2 && entry.maxB > elClipBottom + 3) {
            maxVertOver = Math.max(maxVertOver, Math.round(entry.maxB - elClipBottom));
          }
        }
        if (maxVertOver > 3) {
          flaggedVertRoots.push(el);
          clippedTextReported += 1;
          issues.push({
            code: 'clipped-text',
            severity: 'error',
            label: `Vertically clipped text (+${maxVertOver}px) in ${labelFor(el)}`,
            detail: `+${maxVertOver}px v`,
            selector: selectorFor(el),
            pane,
          });
        }
      }

      // Stuck invisible elements in viewport (opacity: 0 on self or reveal wrapper ancestor)
      const stuckRoots = [];
      let stuckReported = 0;
      const viewportBottomGuard = vh - Math.min(80, vh * 0.12);
      const findInvisibleHost = (node) => {
        let host = null;
        for (let a = node; a && a.nodeType === 1 && a !== document.body && a !== document.documentElement; a = a.parentElement) {
          const op = parseFloat(window.getComputedStyle(a).opacity);
          if (Number.isFinite(op) && op <= 0.02) host = a;
        }
        return host;
      };
      for (const el of document.querySelectorAll('main > section, section, article, .card, h1, h2, h3, h4, h5, h6, [data-motion-opening]')) {
        if (stuckReported >= 5) break;
        if (stuckRoots.some((root) => root.contains(el))) continue;
        if (isDiagHidden(el)) continue;
        const host = findInvisibleHost(el);
        if (!host || stuckRoots.some((root) => root.contains(host))) continue;
        if (isDiagHidden(host)) continue;
        if (host.closest('[role="tooltip"], [role="menu"], [role="listbox"], .hover-preview, [data-index-preview]')) continue;
        const r = host.getBoundingClientRect();
        if (r.width < 24 || r.height < 16) continue;
        if (r.bottom <= 16 || r.top >= viewportBottomGuard || r.right <= 8 || r.left >= vw - 8) continue;
        const clip = clipBoundsFor(host);
        if (r.right <= clip.clipLeft + 2 || r.left >= clip.clipRight - 2) continue;
        if (clip.hasClipY && (r.bottom <= clip.clipTop + 2 || r.top >= clip.clipBottom - 2)) continue;
        const hasContent = (host.textContent || '').trim().length >= 2 || host.querySelector('img, svg, video, canvas') !== null;
        if (!hasContent) continue;
        const anims = typeof host.getAnimations === 'function' ? host.getAnimations() : [];
        if (anims.some((a) => (a.playState === 'running' || (this.state.motionPaused && a.playState === 'paused')) && (a.effect?.getComputedTiming?.().iterations ?? 1) === 1)) continue;
        stuckRoots.push(host);
        stuckReported += 1;
        issues.push({
          code: 'stuck-invisible',
          severity: 'error',
          label: `Stuck invisible (opacity: 0) in ${labelFor(host)}`,
          detail: 'opacity: 0',
          selector: selectorFor(host),
          pane,
        });
      }

      // Squeezed mobile text columns (<= 480px)
      if (vw <= 480) {
        let squeezedReported = 0;
        const proseLenOf = (node) => {
          const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
          let n;
          let total = 0;
          let steps = 0;
          while ((n = walker.nextNode()) && steps < 60) {
            const p = n.parentElement;
            if (!p || isDiagHidden(p) || p.closest('button, svg')) continue;
            const t = (n.nodeValue || '').replace(/\s+/g, ' ').trim();
            if (!t) continue;
            steps += 1;
            total += t.length;
          }
          return total;
        };
        for (const container of document.querySelectorAll('main, footer, main *, footer *, body > div, body > section')) {
          if (squeezedReported >= 5) break;
          if (!container.children || container.children.length < 2) continue;
          if (container.closest('header, nav, table, baseline-review-overlay, astro-dev-toolbar')) continue;
          if (isDiagHidden(container) || isMarqueeOrTicker(container)) continue;
          const kids = [];
          for (const child of container.children) {
            if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HR|BR|BUTTON|INPUT|LABEL|SVG|IMG)$/.test(child.tagName)) continue;
            if (isDiagHidden(child)) continue;
            const r = child.getBoundingClientRect();
            if (r.width <= 12 || r.height < 24 || r.right <= 2 || r.left >= vw - 2) continue;
            if (child.tagName === 'A') {
              const acs = window.getComputedStyle(child);
              if (acs.display === 'inline' || (child.querySelector('h1, h2, h3, h4, h5, h6, p') === null && r.height < 48)) continue;
            }
            kids.push({ el: child, r });
          }
          if (kids.length < 2) continue;
          let flaggedInParent = false;
          for (let i = 0; i < kids.length && !flaggedInParent; i++) {
            const a = kids[i];
            if (a.r.width >= 150) continue;
            const hasSideBySideSibling = kids.some((b, j) => {
              if (i === j) return false;
              const vOverlap = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
              const minH = Math.min(a.r.height, b.r.height);
              const sideSeparated = a.r.right <= b.r.left + 8 || b.r.right <= a.r.left + 8;
              return minH > 0 && vOverlap >= minH * 0.4 && sideSeparated;
            });
            if (!hasSideBySideSibling) continue;
            if (proseLenOf(a.el) > 18) {
              flaggedInParent = true;
              squeezedReported += 1;
              issues.push({
                code: 'squeezed-column',
                severity: 'warn',
                label: `Squeezed mobile column (${Math.round(a.r.width)}px wide) in ${labelFor(a.el)}`,
                detail: `${Math.round(a.r.width)}px`,
                selector: selectorFor(a.el),
                pane,
              });
            }
          }
        }
      }

      const h1 = document.querySelector('h1');
      let h1Lines = 0;
      let h1Selector = '';
      if (h1 && !isDiagHidden(h1)) {
        h1Selector = selectorFor(h1);
        const hr = h1.getBoundingClientRect();
        const hcs = window.getComputedStyle(h1);
        const fs = parseFloat(hcs.fontSize) || 32;
        const lh = parseFloat(hcs.lineHeight) || (fs * 1.15);
        h1Lines = Math.max(1, Math.round(hr.height / Math.max(1, lh)));
        const hero = h1.closest('section') || document.querySelector('main section');
        const hasPhoto = Boolean(hero && [...hero.querySelectorAll('img')].some((img) => img.getBoundingClientRect().height >= vh * 0.5));
        if (!hasPhoto && vw <= 640 && window.scrollY < 40 && hr.top >= Math.max(120, vh * 0.42)) {
          issues.push({
            code: 'hero-dead-top',
            severity: 'warn',
            label: `Hero heading ${Math.round(hr.top)}px down (${Math.round((hr.top / vh) * 100)}%) @ ${vw}px`,
            detail: `${Math.round(hr.top)}px`,
            selector: h1Selector,
            pane,
          });
        }
        if (vw <= 500 && hr.right > vw + 2 && !flaggedClipEls.has(h1)) {
          issues.push({
            code: 'text-cut',
            severity: 'error',
            label: `Heading clips right edge (+${Math.round(hr.right - vw)}px) @ ${vw}px`,
            detail: `+${Math.round(hr.right - vw)}px`,
            selector: h1Selector,
            pane,
          });
        }
      }
      // Lightweight stress-oriented checks: clipped text, overflowing buttons/links, orphan grid cards, overlapping controls.
      if (this._stressPreset && this._stressPreset !== 'real') {
        let clippedCount = 0;
        let buttonWrapCount = 0;
        for (const el of document.querySelectorAll('body *')) {
          if (isSkippedStressElement(el) || isDiagHidden(el)) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 12 || r.height < 12) continue;
          const cs = window.getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          if ((cs.overflowX === 'hidden' || cs.overflowX === 'clip') && cs.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 3 && el.textContent?.trim()) {
            clippedCount += 1;
            if (clippedCount <= 3 && !flaggedClipEls.has(el)) {
              stressIssues.push({ code: 'clipped-text', label: `Clipped text in ${labelFor(el)}`, selector: selectorFor(el), pane });
            }
          }
          if ((el.tagName === 'BUTTON' || (el.tagName === 'A' && el.closest('header, nav'))) && el.textContent?.trim()) {
            const fs = parseFloat(cs.fontSize) || 14;
            const lh = parseFloat(cs.lineHeight) || (fs * 1.3);
            const pr = el.parentElement?.getBoundingClientRect();
            if (r.height > lh * 2.6 || (pr && pr.width > 0 && r.right > pr.right + 4)) {
              buttonWrapCount += 1;
              if (buttonWrapCount <= 3) stressIssues.push({ code: 'control-wrap', label: `Wrapped/overflowing ${labelFor(el)}`, selector: selectorFor(el), pane });
            }
          }
        }
        // Check multi-column grids for orphan single-card last rows.
        for (const grid of findRepeatableContainers(document)) {
          const cs = window.getComputedStyle(grid);
          if (!cs.display.includes('grid')) continue;
          const cols = cs.gridTemplateColumns ? cs.gridTemplateColumns.split(/\s+/).filter(Boolean).length : 0;
          const kids = Array.from(grid.children).filter((c) => c.getBoundingClientRect().height > 20);
          if (cols >= 2 && kids.length >= 4 && kids.length % cols === 1) {
            stressIssues.push({ code: 'grid-orphan', label: `Orphan item in ${cols}-col grid (${kids.length} items)`, selector: selectorFor(grid), pane });
          }
        }
        // Check overlapping interactive controls inside header/nav.
        const header = document.querySelector('header, [role="banner"]');
        if (header) {
          const ctrls = Array.from(header.querySelectorAll('a, button')).filter((c) => !isSkippedStressElement(c)).slice(0, 24);
          let overlaps = 0;
          for (let i = 0; i < ctrls.length && overlaps < 2; i++) {
            const a = ctrls[i].getBoundingClientRect();
            if (a.width < 4 || a.height < 4) continue;
            for (let j = i + 1; j < ctrls.length; j++) {
              if (ctrls[i].contains(ctrls[j]) || ctrls[j].contains(ctrls[i])) continue;
              const b = ctrls[j].getBoundingClientRect();
              if (b.width < 4 || b.height < 4) continue;
              const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
              const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
              if (ox > 4 && oy > 4) {
                overlaps += 1;
                stressIssues.push({ code: 'overlap', label: `Overlapping controls in header`, selector: selectorFor(ctrls[i]), pane });
                break;
              }
            }
          }
        }
      }
      const consoleErrors = this._recentErrors.length;
      const cls = Math.round((this._clsValue || 0) * 1000) / 1000;
      let loadedFonts = 0;
      const failedFonts = [];
      if (document.fonts) {
        for (const f of document.fonts) {
          if (f.status === 'loaded') loadedFonts += 1;
          else if (f.status === 'error') failedFonts.push(f.family);
        }
      }
      if (failedFonts.length) {
        issues.push({ code: 'fonts', severity: 'warn', label: `Font error: ${[...new Set(failedFonts)].join(', ')}`, detail: 'font', pane });
      }
      const stressPreset = this._stressPreset || 'real';
      const key = `${vw}x${vh}:${stressPreset}:${overflowPx}:${brokenImages}:${consoleErrors}:${h1Lines}:${cls}:${loadedFonts}:${issues.map((i) => i.code + i.label + (i.selector || '')).join('|')}:${stressIssues.map((i) => i.code + i.label).join('|')}`;
      if (!force && key === this._lastDiagnosticsKey) return;
      this._lastDiagnosticsKey = key;
      this._postToShell({
        type: 'baseline-review:diagnostics',
        route: currentRoute(),
        pane,
        width: vw,
        height: vh,
        overflowPx,
        brokenImages,
        consoleErrors,
        h1Lines,
        h1Selector,
        cls,
        loadedFonts,
        stressPreset,
        stressIssues,
        issues,
      });
    }
  });
