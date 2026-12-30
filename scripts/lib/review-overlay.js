(() => {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const statusScriptEl = document.currentScript?.hasAttribute('data-br-http-status')
    ? document.currentScript
    : document.querySelector('script[data-br-http-status]');
  const parsedHttpStatus = Number(statusScriptEl?.getAttribute('data-br-http-status'));
  if (Number.isInteger(parsedHttpStatus) && parsedHttpStatus >= 400) {
    window.__BR_HTTP_STATUS__ = parsedHttpStatus;
  }
  if (document.querySelector('baseline-review-overlay')) return;


  const OVERLAY_CSS = /*__BR_OVERLAY_CSS__*/'';

  /*__BR_OVERLAY_PROTOCOL__*/

  /*__BR_OVERLAY_DOM__*/

  /*__BR_OVERLAY_STRESS__*/

  class BaselineReviewOverlay extends HTMLElement {}

  /*__BR_OVERLAY_CORE__*/
  /*__BR_OVERLAY_VARIANTS__*/
  /*__BR_OVERLAY_MOOD_SECTIONS__*/
  /*__BR_OVERLAY_FOCAL__*/
  /*__BR_OVERLAY_DIAGNOSTICS__*/
  /*__BR_OVERLAY_EVENTS__*/
  /*__BR_OVERLAY_PICK_MOTION__*/
  /*__BR_OVERLAY_NOTES_TUNER__*/

  const nocapParams = (() => {
    try { return new URLSearchParams(window.location.search); } catch { return null; }
  })();
  const skipOverlay = Boolean(nocapParams && nocapParams.has('__br_nocap'));
  if (skipOverlay) {
    const headlessStress = normalizeStressPreset(nocapParams?.get('__br_stress') || 'real');
    if (headlessStress !== 'real') {
      const runHeadless = () => {
        try { applyStressTransform(document, headlessStress, null); } catch {}
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', runHeadless, { once: true });
      else runHeadless();
    }
    return;
  }
  if (typeof customElements !== 'undefined' && !customElements.get('baseline-review-overlay')) {
    customElements.define('baseline-review-overlay', BaselineReviewOverlay);
  }
  const el = document.createElement('baseline-review-overlay');
  el.setAttribute('data-baseline-review', '');
  (document.documentElement || document.body).appendChild(el);
})();
