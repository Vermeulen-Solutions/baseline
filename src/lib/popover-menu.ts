/**
 * Progressive-enhancement controller and pure helpers for the opt-in Baseline
 * PopoverMenu / Dropdown primitive (`src/components/PopoverMenu.astro`).
 *
 * - Framework-free; zero runtime npm dependencies.
 * - Implements the WAI-ARIA Disclosure Popover pattern (never `role="menu"`):
 *   `<button aria-expanded aria-controls popovertarget>` paired with native
 *   `popover="auto"` in the Top Layer, progressive CSS Anchor Positioning
 *   (`anchor-name`, `position-anchor`, `position-area`, `position-try-fallbacks`),
 *   and a safe viewport-clamped positioned fallback for browsers without full
 *   Anchor Positioning or Popover API support and tight 390px/320px viewports.
 * - Supports zero-JS `<details>` disclosure fallback (default) or an optional
 *   direct-link fallback (`fallbackHref`) without duplicating slot markup.
 * - Handles RTL logical alignment, Escape/outside-click/focus-leave dismissal,
 *   trigger focus restoration, ArrowDown/ArrowUp/Home/End panel navigation,
 *   mutual exclusivity, BFCache `pagehide`/`pageshow` cleanup, and `AbortSignal`
 *   teardown across Astro View Transitions.
 */

export type PopoverMenuPlacement = 'bottom' | 'top';
export type PopoverMenuAlign = 'start' | 'end' | 'center';
export type PopoverPositioningMode = 'anchor' | 'fallback';

export interface PopoverMenuLabels {
  /** Visible default label for the trigger when `triggerLabel` and `slot="trigger"` are omitted. */
  trigger: string;
  /** Accessible name for the floating panel (`aria-label` on `role="group"`). */
  panel?: string;
  /** Explicit accessible label for the trigger button/summary (useful for icon-only `slot="trigger"`). */
  triggerAriaLabel?: string;
}

export interface PopoverRectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface PopoverPositionInput {
  triggerRect: PopoverRectLike;
  panelWidth: number;
  panelHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  placement: PopoverMenuPlacement;
  align: PopoverMenuAlign;
  dir: 'ltr' | 'rtl';
  gutter?: number;
  offset?: number;
}

export interface PopoverPositionResult {
  top: number;
  left: number;
  maxWidth: number;
  maxHeight: number;
  placement: PopoverMenuPlacement;
}

export interface PopoverMenuCloseOptions {
  restoreFocus?: boolean;
}

export const VALID_POPOVER_PLACEMENTS: readonly PopoverMenuPlacement[] = Object.freeze([
  'bottom',
  'top',
]);

export const VALID_POPOVER_ALIGNS: readonly PopoverMenuAlign[] = Object.freeze([
  'start',
  'end',
  'center',
]);

export const DEFAULT_POPOVER_MENU_LABELS: Readonly<PopoverMenuLabels> = Object.freeze({
  trigger: 'Options',
});

const DEFAULT_GUTTER_PX = 8;
const DEFAULT_OFFSET_PX = 6;
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/**
 * Resolves localized PopoverMenu labels, falling back to English defaults when
 * any override is omitted or whitespace-only.
 */
export function resolvePopoverMenuLabels(
  overrides?: Partial<PopoverMenuLabels>,
  triggerShorthand?: string,
  panelShorthand?: string,
): PopoverMenuLabels {
  const clean = (value: string | undefined): string =>
    typeof value === 'string' ? value.trim() : '';

  const trigger =
    clean(overrides?.trigger) ||
    clean(triggerShorthand) ||
    DEFAULT_POPOVER_MENU_LABELS.trigger;
  const panel = clean(overrides?.panel) || clean(panelShorthand);
  const triggerAriaLabel = clean(overrides?.triggerAriaLabel);

  const resolved: PopoverMenuLabels = { trigger };
  if (panel) resolved.panel = panel;
  if (triggerAriaLabel) resolved.triggerAriaLabel = triggerAriaLabel;
  return resolved;
}

/**
 * Normalizes a string into an HTML-safe, CSS-selector-safe element ID.
 */
export function sanitizePopoverMenuId(
  rawId: string | undefined,
  fallbackPrefix = 'popover-menu',
): string {
  if (typeof rawId === 'string' && /^[A-Za-z][\w:.-]*$/.test(rawId.trim())) {
    return rawId.trim();
  }
  const normalized = String(rawId ?? '')
    .trim()
    .replace(/[^A-Za-z0-9_.:-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (/^[A-Za-z]/.test(normalized)) return normalized;
  return normalized ? `${fallbackPrefix}-${normalized}` : fallbackPrefix;
}

/**
 * Produces a strictly valid CSS `<dashed-ident>` for `anchor-name` and
 * `position-anchor` (never contains dots or colons that require escaping).
 */
export function buildPopoverAnchorIdent(safeId: string): string {
  const token = String(safeId ?? '')
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `--pm-${token || 'popover'}`;
}

/**
 * Validates and normalizes block placement, defaulting to `'bottom'`.
 */
export function normalizePopoverPlacement(value?: string | null): PopoverMenuPlacement {
  if (value && (VALID_POPOVER_PLACEMENTS as readonly string[]).includes(value)) {
    return value as PopoverMenuPlacement;
  }
  return 'bottom';
}

/**
 * Validates and normalizes logical inline alignment, defaulting to `'start'`.
 */
export function normalizePopoverAlign(value?: string | null): PopoverMenuAlign {
  if (value && (VALID_POPOVER_ALIGNS as readonly string[]).includes(value)) {
    return value as PopoverMenuAlign;
  }
  return 'start';
}

/**
 * Sanitizes an optional `fallbackHref` navigation URL. Accepts relative paths
 * (`/`, `./`, `../`, `?`, `#`) and credential-free `http:` / `https:` URLs;
 * rejects protocol-relative URLs and unsafe schemes (`javascript:`, `data:`, etc.).
 */
export function sanitizePopoverHref(rawHref: string | undefined | null): string | undefined {
  if (typeof rawHref !== 'string') return undefined;
  const trimmed = rawHref.trim();
  if (!trimmed) return undefined;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return undefined;
  if (trimmed.startsWith('//')) return undefined;
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    trimmed.startsWith('?') ||
    trimmed.startsWith('#')
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    if (parsed.username || parsed.password) return undefined;
    return parsed.href;
  } catch {
    return undefined;
  }
}

/**
 * Returns `true` when `rect` fits completely inside the viewport inset by
 * `gutter` pixels (with a 1px subpixel tolerance).
 */
export function isRectWithinViewport(
  rect: PopoverRectLike,
  viewportWidth: number,
  viewportHeight: number,
  gutter = DEFAULT_GUTTER_PX,
): boolean {
  if (rect.width <= 0 || rect.height <= 0) return false;
  if (viewportWidth <= 0 || viewportHeight <= 0) return false;
  const safeGutter = Math.max(0, gutter);
  const tolerance = 1;
  return (
    rect.left >= safeGutter - tolerance &&
    rect.right <= viewportWidth - safeGutter + tolerance &&
    rect.top >= safeGutter - tolerance &&
    rect.bottom <= viewportHeight - safeGutter + tolerance
  );
}

/**
 * Returns `true` when a CSS-anchor-positioned `panelRect` is visually attached
 * to `triggerRect` (vertically adjacent and horizontally aligned or legitimately
 * clamped via `span-all` on narrow viewports). Catches browser Anchor
 * Positioning quirks such as transformed ancestors detaching the Top Layer
 * popover from its trigger.
 */
export function isAnchoredRectAligned(
  panelRect: PopoverRectLike,
  triggerRect: PopoverRectLike,
  align: PopoverMenuAlign,
  viewportWidth: number,
  gutter = DEFAULT_GUTTER_PX,
): boolean {
  if (panelRect.width <= 0 || panelRect.height <= 0) return false;
  if (triggerRect.width <= 0 || triggerRect.height <= 0) return false;

  const maxGap = 48;
  const verticalOverlapTolerance = 12;
  const isBelow =
    panelRect.top >= triggerRect.bottom - verticalOverlapTolerance &&
    panelRect.top - triggerRect.bottom <= maxGap;
  const isAbove =
    panelRect.bottom <= triggerRect.top + verticalOverlapTolerance &&
    triggerRect.top - panelRect.bottom <= maxGap;
  if (!isBelow && !isAbove) return false;

  const edgeTolerance = Math.max(8, panelRect.width * 0.03);
  const safeGutter = Math.max(0, gutter);

  if (align === 'center') {
    const triggerCenter = triggerRect.left + triggerRect.width / 2;
    const panelCenter = panelRect.left + panelRect.width / 2;
    if (Math.abs(panelCenter - triggerCenter) <= edgeTolerance) return true;
    return (
      triggerCenter - panelRect.width / 2 < safeGutter ||
      triggerCenter + panelRect.width / 2 > viewportWidth - safeGutter
    );
  }

  const alignedToLeftEdge = Math.abs(panelRect.left - triggerRect.left) <= edgeTolerance;
  const alignedToRightEdge = Math.abs(panelRect.right - triggerRect.right) <= edgeTolerance;
  if (alignedToLeftEdge || alignedToRightEdge) return true;

  return (
    triggerRect.left + panelRect.width > viewportWidth - safeGutter &&
    triggerRect.right - panelRect.width < safeGutter
  );
}

/**
 * Computes viewport-clamped physical fixed coordinates (`top`, `left`,
 * `maxWidth`, `maxHeight`, and resolved `placement`) for an anchored floating
 * panel. Handles logical `start` / `end` / `center` alignment in both LTR and
 * RTL, flips vertically when the preferred side lacks room, and clamps tightly
 * on narrow 390px / 320px viewports.
 */
export function computePopoverPosition(input: PopoverPositionInput): PopoverPositionResult {
  const gutter = Math.max(0, input.gutter ?? DEFAULT_GUTTER_PX);
  const offset = Math.max(0, input.offset ?? DEFAULT_OFFSET_PX);
  const viewportWidth = Math.max(0, input.viewportWidth);
  const viewportHeight = Math.max(0, input.viewportHeight);
  const maxWidth = Math.max(0, Math.floor(viewportWidth - gutter * 2));

  const measuredWidth = input.panelWidth > 0 ? input.panelWidth : Math.min(224, maxWidth);
  const effectiveWidth = Math.min(measuredWidth, maxWidth);

  let preferredLeft: number;
  if (input.align === 'center') {
    preferredLeft = input.triggerRect.left + (input.triggerRect.width - effectiveWidth) / 2;
  } else if (
    (input.align === 'start' && input.dir === 'ltr') ||
    (input.align === 'end' && input.dir === 'rtl')
  ) {
    preferredLeft = input.triggerRect.left;
  } else {
    preferredLeft = input.triggerRect.right - effectiveWidth;
  }

  const maxLeft = Math.max(gutter, viewportWidth - gutter - effectiveWidth);
  const left = Math.round(Math.min(Math.max(preferredLeft, gutter), maxLeft));

  const spaceBelow = Math.max(0, Math.floor(viewportHeight - (input.triggerRect.bottom + offset) - gutter));
  const spaceAbove = Math.max(0, Math.floor(input.triggerRect.top - offset - gutter));
  const desiredHeight = input.panelHeight > 0 ? input.panelHeight : 160;

  let placement: PopoverMenuPlacement = input.placement;
  if (input.placement === 'bottom') {
    if (spaceBelow < desiredHeight && spaceAbove > spaceBelow) {
      placement = 'top';
    }
  } else if (spaceAbove < desiredHeight && spaceBelow > spaceAbove) {
    placement = 'bottom';
  }

  let maxHeight: number;
  let top: number;

  if (placement === 'bottom') {
    maxHeight = spaceBelow;
    const effectiveHeight = input.panelHeight > 0 ? Math.min(input.panelHeight, maxHeight) : 0;
    const preferredTop = Math.max(gutter, input.triggerRect.bottom + offset);
    if (effectiveHeight > 0) {
      const maxTop = Math.max(gutter, viewportHeight - gutter - effectiveHeight);
      top = Math.round(Math.min(preferredTop, maxTop));
    } else {
      top = Math.round(preferredTop);
    }
  } else {
    maxHeight = spaceAbove;
    const effectiveHeight = input.panelHeight > 0 ? Math.min(input.panelHeight, maxHeight) : maxHeight;
    top = Math.round(Math.max(gutter, input.triggerRect.top - offset - effectiveHeight));
  }

  return {
    top,
    left,
    maxWidth,
    maxHeight,
    placement,
  };
}

type PopoverElement = HTMLElement & {
  showPopover?: () => void;
  hidePopover?: () => void;
};

type PopoverToggleEvent = Event & {
  newState?: 'open' | 'closed';
  oldState?: 'open' | 'closed';
};

function supportsNativePopover(panel: PopoverElement | null): boolean {
  return Boolean(
    panel &&
      typeof panel.showPopover === 'function' &&
      typeof panel.hidePopover === 'function',
  );
}

/**
 * Feature-detects full CSS Anchor Positioning support required for logical
 * `position-area` and `position-try-fallbacks` placement.
 */
export function supportsCssAnchorPositioning(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return false;
  try {
    return (
      CSS.supports('anchor-name', '--a') &&
      CSS.supports('position-anchor', '--a') &&
      CSS.supports('position-area', 'block-end span-inline-end') &&
      CSS.supports('position-try-fallbacks', 'flip-block')
    );
  } catch {
    return false;
  }
}

function isPopoverCurrentlyOpen(panel: PopoverElement): boolean {
  try {
    if (typeof panel.matches === 'function' && panel.hasAttribute('popover')) {
      return panel.matches(':popover-open');
    }
  } catch {
    // Fallback when selector engine does not implement :popover-open
  }
  return panel.getAttribute('data-open') === 'true';
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.hidden || el.closest?.('[hidden]')) return false;
  try {
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
  } catch {
    // Minimal DOM environment without computed styles
  }
  return true;
}

function isTextInputElement(el: HTMLElement | null): boolean {
  if (!el) return false;
  const tag = el.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  const editableHost = el.closest?.<HTMLElement>('[contenteditable]');
  if (editableHost) {
    const value = editableHost.getAttribute('contenteditable')?.trim().toLowerCase();
    if (value === '' || value === 'true' || value === 'plaintext-only') return true;
  }
  return false;
}

function findTopmostOpenModal(): HTMLElement | null {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') {
    return null;
  }
  try {
    const modals = document.querySelectorAll<HTMLElement>('dialog:modal');
    if (modals.length > 0) return modals[modals.length - 1];
  } catch {
    const dialogs = document.querySelectorAll<HTMLElement>('dialog[open]');
    if (dialogs.length > 0) return dialogs[dialogs.length - 1];
  }
  return null;
}

const liveControllers = new Set<PopoverMenuController>();
const activeControllers = new WeakMap<HTMLElement, PopoverMenuController>();

export class PopoverMenuController {
  readonly root: HTMLElement;
  readonly id: string;
  readonly preferredPlacement: PopoverMenuPlacement;
  readonly align: PopoverMenuAlign;
  readonly closeOnSelect: boolean;
  readonly fallbackMode: 'details' | 'link';

  private trigger: HTMLButtonElement | null = null;
  private panel: PopoverElement | null = null;
  private disclosure: HTMLDetailsElement | null = null;
  private fallbackLink: HTMLAnchorElement | null = null;
  private transferredSlotNodes: Node[] = [];
  private originalSlotHost: HTMLElement | null = null;
  private openState = false;
  private positioningMode: PopoverPositioningMode = 'fallback';
  private pointerDownInside = false;
  private pointerDownResetTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingRestoreFocus = false;
  private abortController = new AbortController();

  constructor(root: HTMLElement) {
    this.root = root;
    this.id = root.getAttribute('data-popover-menu-id') || root.id || '';
    this.preferredPlacement = normalizePopoverPlacement(root.getAttribute('data-popover-placement'));
    this.align = normalizePopoverAlign(root.getAttribute('data-popover-align'));
    this.closeOnSelect = root.getAttribute('data-popover-close-on-select') !== 'false';
    this.fallbackMode =
      root.getAttribute('data-popover-fallback-mode') === 'link' ? 'link' : 'details';

    (root as unknown as { __popoverMenuController?: PopoverMenuController }).__popoverMenuController =
      this;
    liveControllers.add(this);
    this.init();
  }

  get isOpen(): boolean {
    return this.openState;
  }

  get isDestroyed(): boolean {
    return this.abortController.signal.aborted;
  }

  get abortSignal(): AbortSignal {
    return this.abortController.signal;
  }

  get currentPositioningMode(): PopoverPositioningMode {
    return this.positioningMode;
  }

  private init(): void {
    this.trigger = this.root.querySelector<HTMLButtonElement>(':scope > [data-popover-trigger]');
    this.disclosure = this.root.querySelector<HTMLDetailsElement>(
      ':scope > [data-popover-disclosure]',
    );
    this.fallbackLink = this.root.querySelector<HTMLAnchorElement>(
      ':scope > [data-popover-fallback]',
    );
    this.panel = this.root.querySelector<PopoverElement>('[data-popover-panel]');

    if (!this.trigger || !this.panel) return;

    const signal = this.abortController.signal;

    // Transfer custom slot="trigger" nodes once from zero-JS fallback element into the enhanced button
    const triggerSlotTarget = this.trigger.querySelector<HTMLElement>('[data-popover-trigger-slot]');
    const fallbackSlotSource = this.root.querySelector<HTMLElement>('[data-popover-fallback-slot]');
    if (
      triggerSlotTarget &&
      fallbackSlotSource &&
      triggerSlotTarget.childNodes.length === 0 &&
      fallbackSlotSource.childNodes.length > 0
    ) {
      this.originalSlotHost = fallbackSlotSource;
      this.transferredSlotNodes = Array.from(fallbackSlotSource.childNodes);
      for (const node of this.transferredSlotNodes) {
        triggerSlotTarget.appendChild(node);
      }
    }

    // Upgrade zero-JS fallback into enhanced popover in place without duplicating slot DOM
    if (this.disclosure) {
      this.disclosure.open = false;
      this.disclosure.hidden = true;
      if (this.panel.parentElement !== this.root) {
        this.root.insertBefore(this.panel, this.disclosure);
      }
    }
    if (this.fallbackLink) {
      this.fallbackLink.hidden = true;
    }

    this.trigger.hidden = false;
    this.trigger.setAttribute('aria-expanded', 'false');

    if (supportsNativePopover(this.panel)) {
      this.panel.setAttribute('popover', 'auto');
      this.panel.hidden = false;
      if (this.panel.id) {
        this.trigger.setAttribute('popovertarget', this.panel.id);
        this.trigger.setAttribute('popovertargetaction', 'toggle');
      }
    } else {
      this.panel.removeAttribute('popover');
      this.panel.hidden = true;
      this.trigger.removeAttribute('popovertarget');
      this.trigger.removeAttribute('popovertargetaction');
    }

    this.panel.removeAttribute('data-open');
    this.panel.setAttribute('data-placement', this.preferredPlacement);
    this.root.setAttribute('data-popover-enhanced', 'true');

    this.bindEvents(signal);
  }

  private bindEvents(signal: AbortSignal): void {
    const trigger = this.trigger!;
    const panel = this.panel!;

    // Track pointer press inside trigger/panel until pointer release (with safety fallback)
    const schedulePointerInsideReset = (delayMs: number) => {
      if (this.pointerDownResetTimer !== null) {
        clearTimeout(this.pointerDownResetTimer);
      }
      this.pointerDownResetTimer = setTimeout(() => {
        this.pointerDownResetTimer = null;
        this.pointerDownInside = false;
      }, delayMs);
    };
    const markPointerInside = () => {
      this.pointerDownInside = true;
      schedulePointerInsideReset(1000);
    };
    const releasePointerInside = () => {
      if (!this.pointerDownInside) return;
      schedulePointerInsideReset(0);
    };
    trigger.addEventListener('pointerdown', markPointerInside, { signal });
    trigger.addEventListener('mousedown', markPointerInside, { signal });
    panel.addEventListener('pointerdown', markPointerInside, { signal });
    panel.addEventListener('mousedown', markPointerInside, { signal });
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerup', releasePointerInside, { signal, passive: true });
      window.addEventListener('pointercancel', releasePointerInside, { signal, passive: true });
      window.addEventListener('mouseup', releasePointerInside, { signal, passive: true });
    }

    // Native Popover API beforetoggle & toggle lifecycle
    panel.addEventListener(
      'beforetoggle',
      (e) => {
        const te = e as PopoverToggleEvent;
        if (te.newState === 'open') {
          this.preparePositionBeforeOpen();
          this.applyOpenState(true);
        } else if (te.newState === 'closed') {
          this.applyOpenState(false);
        }
      },
      { signal },
    );

    panel.addEventListener(
      'toggle',
      (e) => {
        const te = e as PopoverToggleEvent;
        const nextOpen = te.newState === 'open';
        this.applyOpenState(nextOpen);
        if (nextOpen) {
          this.reposition();
        } else if (this.pendingRestoreFocus) {
          this.pendingRestoreFocus = false;
          this.restoreTriggerFocus();
        }
      },
      { signal },
    );

    // Trigger click (native popovertarget handles toggle when supported; manual toggle otherwise)
    trigger.addEventListener(
      'click',
      (e) => {
        if (supportsNativePopover(panel) && trigger.hasAttribute('popovertarget')) {
          return;
        }
        e.preventDefault();
        this.toggle();
      },
      { signal },
    );

    // Trigger keyboard shortcuts (ArrowDown opens & focuses first item; ArrowUp opens & focuses last)
    trigger.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        if (!this.openState) {
          this.open();
        }
        const focusables = this.getFocusableItems();
        if (focusables.length > 0) {
          const target = e.key === 'ArrowUp' ? focusables[focusables.length - 1] : focusables[0];
          target?.focus();
        }
      },
      { signal },
    );

    // Panel keyboard navigation (ArrowDown / ArrowUp / Home / End without breaking inputs or Tab)
    panel.addEventListener(
      'keydown',
      (e) => {
        if (!this.openState) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.close({ restoreFocus: true });
          return;
        }
        const target = e.target as HTMLElement | null;
        if (isTextInputElement(target)) return;

        if (
          e.key !== 'ArrowDown' &&
          e.key !== 'ArrowUp' &&
          e.key !== 'Home' &&
          e.key !== 'End'
        ) {
          return;
        }
        const focusables = this.getFocusableItems();
        if (focusables.length === 0) return;

        const currentIndex = target ? focusables.indexOf(target) : -1;
        let nextIndex: number;
        if (e.key === 'Home') {
          nextIndex = 0;
        } else if (e.key === 'End') {
          nextIndex = focusables.length - 1;
        } else if (e.key === 'ArrowDown') {
          nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % focusables.length;
        } else {
          nextIndex =
            currentIndex === -1
              ? focusables.length - 1
              : (currentIndex - 1 + focusables.length) % focusables.length;
        }

        e.preventDefault();
        focusables[nextIndex]?.focus();
      },
      { signal },
    );

    // Close on selecting a link or action button inside the panel (unless opted out)
    panel.addEventListener(
      'click',
      (e) => {
        if (!this.openState || !this.closeOnSelect) return;
        const target = e.target as HTMLElement | null;
        if (!target) return;
        if (target.closest?.('[data-popover-keep-open]')) return;

        const link = target.closest?.<HTMLAnchorElement>('a[href]');
        if (link && panel.contains(link)) {
          this.close({ restoreFocus: false });
          return;
        }

        const button = target.closest?.<HTMLButtonElement>('button:not([disabled])');
        if (
          button &&
          panel.contains(button) &&
          button.getAttribute('aria-disabled') !== 'true'
        ) {
          // Defer focus check to a microtask so click handlers that open a Modal or move focus elsewhere win
          this.close({ restoreFocus: false });
          queueMicrotask(() => {
            if (this.isDestroyed || this.openState) return;
            const active = typeof document !== 'undefined' ? document.activeElement : null;
            const modalOpened = Boolean(findTopmostOpenModal());
            if (modalOpened) return;
            if (!active || active === document.body || panel.contains(active)) {
              this.restoreTriggerFocus();
            }
          });
        }
      },
      { signal },
    );

    // Focus-leave dismissal when Tab moves focus completely outside root + panel
    this.root.addEventListener(
      'focusout',
      (e) => {
        if (!this.openState) return;
        const related = (e as FocusEvent).relatedTarget as Node | null;
        if (related && (this.root.contains(related) || panel.contains(related))) {
          return;
        }
        if (this.pointerDownInside) return;
        if (related) {
          this.close({ restoreFocus: false });
          return;
        }
        queueMicrotask(() => {
          if (this.isDestroyed || !this.openState || this.pointerDownInside) return;
          const active = typeof document !== 'undefined' ? document.activeElement : null;
          if (!active || (!this.root.contains(active) && !panel.contains(active))) {
            this.close({ restoreFocus: false });
          }
        });
      },
      { signal },
    );

    // Document-level Escape (capture phase so PopoverMenu inside Modal closes before Modal)
    // and outside-click dismissal for browsers without native Popover API
    if (typeof document !== 'undefined') {
      document.addEventListener(
        'keydown',
        (e) => this.handleDocumentKeyDown(e),
        { signal, capture: true },
      );
      document.addEventListener(
        'pointerdown',
        (e) => this.handleDocumentPointerDown(e),
        { signal },
      );
    }

    // Reposition on resize/scroll and clean up across BFCache
    if (typeof window !== 'undefined') {
      const onResize = () => {
        if (this.openState) this.reposition();
      };
      const onScroll = (event: Event) => {
        if (!this.openState || !this.trigger || !this.panel) return;
        const scrollTarget = event.target as Node | null;
        if (scrollTarget && this.panel.contains(scrollTarget)) return;

        const rect = this.trigger.getBoundingClientRect();
        const vh = window.innerHeight || 0;
        const vw = window.innerWidth || 0;
        if (
          (vh > 0 && (rect.bottom <= 0 || rect.top >= vh)) ||
          (vw > 0 && (rect.right <= 0 || rect.left >= vw))
        ) {
          this.close({ restoreFocus: false });
          return;
        }
        this.reposition({ reprobeAnchor: this.positioningMode !== 'fallback' });
      };

      window.addEventListener('resize', onResize, { signal, passive: true });
      window.addEventListener('scroll', onScroll, { signal, passive: true, capture: true });
      window.addEventListener(
        'pagehide',
        () => {
          if (this.openState) this.close({ restoreFocus: false });
        },
        { signal },
      );
      window.addEventListener(
        'pageshow',
        (event) => {
          if ((event as PageTransitionEvent).persisted) {
            this.close({ restoreFocus: false });
          }
        },
        { signal },
      );
    }
  }

  private handleDocumentKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (!this.openState && !(this.panel && isPopoverCurrentlyOpen(this.panel))) return;

    // Respect an open Modal sitting above this PopoverMenu, while allowing a
    // PopoverMenu inside that Modal to close first without dismissing the Modal.
    const topModal = findTopmostOpenModal();
    if (topModal && !topModal.contains(this.root)) return;

    const active = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    const focusWasInside = Boolean(
      active &&
        (this.root.contains(active) || (this.panel && this.panel.contains(active))),
    );
    const focusOnNonInteractiveHost =
      !active ||
      active === document.body ||
      active === document.documentElement ||
      (typeof active.matches === 'function' && !active.matches(FOCUSABLE_SELECTOR));
    event.preventDefault();
    event.stopPropagation();
    this.close({ restoreFocus: focusWasInside || focusOnNonInteractiveHost });
  }

  private handleDocumentPointerDown(event: Event): void {
    if (!this.openState || !this.panel) return;
    if (supportsNativePopover(this.panel)) return;
    const target = event.target as Node | null;
    if (target && (this.root.contains(target) || this.panel.contains(target))) {
      return;
    }
    this.close({ restoreFocus: false });
  }

  private getFocusableItems(): HTMLElement[] {
    if (!this.panel) return [];
    return Array.from(this.panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) =>
      isElementVisible(el),
    );
  }

  private getDirection(): 'ltr' | 'rtl' {
    try {
      if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
        if (window.getComputedStyle(this.root).direction === 'rtl') return 'rtl';
      }
    } catch {
      // Minimal DOM harness fallback
    }
    const dirAttr = this.root.closest?.('[dir]')?.getAttribute('dir')?.toLowerCase();
    return dirAttr === 'rtl' ? 'rtl' : 'ltr';
  }

  private preparePositionBeforeOpen(): void {
    if (!this.panel) return;
    const canAnchor =
      supportsNativePopover(this.panel) && supportsCssAnchorPositioning();
    if (canAnchor) {
      this.positioningMode = 'anchor';
      this.panel.setAttribute('data-popover-positioning', 'anchor');
      this.panel.setAttribute('data-placement', this.preferredPlacement);
      this.clearFallbackPositionStyles();
    } else {
      this.applyFallbackPosition();
    }
  }

  private getViewportSize(): { width: number; height: number } {
    const docEl = typeof document !== 'undefined' ? document.documentElement : null;
    const width =
      (docEl && docEl.clientWidth > 0 ? docEl.clientWidth : 0) ||
      (typeof window !== 'undefined' && window.innerWidth > 0 ? window.innerWidth : 1024);
    const height =
      (docEl && docEl.clientHeight > 0 ? docEl.clientHeight : 0) ||
      (typeof window !== 'undefined' && window.innerHeight > 0 ? window.innerHeight : 768);
    return { width, height };
  }

  reposition(options: { reprobeAnchor?: boolean } = {}): void {
    if (!this.panel || !this.trigger || typeof window === 'undefined') return;
    const { width: vw, height: vh } = this.getViewportSize();
    const reprobeAnchor = options.reprobeAnchor !== false;

    const canAnchor =
      reprobeAnchor &&
      supportsNativePopover(this.panel) &&
      supportsCssAnchorPositioning();
    if (canAnchor) {
      // First give CSS Anchor Positioning a chance to settle in the Top Layer.
      this.positioningMode = 'anchor';
      this.panel.setAttribute('data-popover-positioning', 'anchor');
      this.clearFallbackPositionStyles();

      const panelRect = this.panel.getBoundingClientRect();
      const triggerRect = this.trigger.getBoundingClientRect();

      if (panelRect.width > 0 && panelRect.height > 0) {
        const fitsViewport = isRectWithinViewport(panelRect, vw, vh, DEFAULT_GUTTER_PX);
        const staysAnchored = isAnchoredRectAligned(
          panelRect,
          triggerRect,
          this.align,
          vw,
          DEFAULT_GUTTER_PX,
        );
        if (fitsViewport && staysAnchored) {
          const actualPlacement: PopoverMenuPlacement =
            panelRect.bottom <= triggerRect.top + 2 ? 'top' : 'bottom';
          this.panel.setAttribute('data-placement', actualPlacement);
          return;
        }
      }
    }

    this.applyFallbackPosition();
  }

  private applyFallbackPosition(): void {
    if (!this.panel || !this.trigger || typeof window === 'undefined') return;
    this.positioningMode = 'fallback';
    this.panel.setAttribute('data-popover-positioning', 'fallback');

    const { width: vw, height: vh } = this.getViewportSize();
    const fallbackMaxWidth = Math.max(0, Math.floor(vw - DEFAULT_GUTTER_PX * 2));

    // Apply the fallback max-width before measuring so max-content panels do not
    // widen after `left` is computed (for example when rem-based gutters grow
    // above DEFAULT_GUTTER_PX at 200% root font size), and clear stale height
    // constraints so re-measurement reflects true wrapped height.
    this.panel.style.setProperty('--popover-menu-computed-max-width', `${fallbackMaxWidth}px`);
    this.panel.style.removeProperty('--popover-menu-computed-max-height');

    const triggerRect = this.trigger.getBoundingClientRect();
    const panelRect = this.panel.getBoundingClientRect();
    const panelWidth =
      this.panel.offsetWidth > 0 ? this.panel.offsetWidth : panelRect.width;
    const baseHeight =
      this.panel.offsetHeight > 0 ? this.panel.offsetHeight : panelRect.height;
    const scrollHeight =
      typeof this.panel.scrollHeight === 'number' && this.panel.scrollHeight > 0
        ? this.panel.scrollHeight
        : 0;
    const clientHeight =
      typeof this.panel.clientHeight === 'number' && this.panel.clientHeight > 0
        ? this.panel.clientHeight
        : baseHeight;
    const verticalChrome = Math.max(0, baseHeight - clientHeight);
    const panelHeight = Math.max(baseHeight, scrollHeight > 0 ? scrollHeight + verticalChrome : 0);

    const pos = computePopoverPosition({
      triggerRect,
      panelWidth,
      panelHeight,
      viewportWidth: vw,
      viewportHeight: vh,
      placement: this.preferredPlacement,
      align: this.align,
      dir: this.getDirection(),
    });

    const clampedMaxWidth = Math.min(
      pos.maxWidth,
      Math.max(0, Math.floor(vw - DEFAULT_GUTTER_PX - pos.left)),
    );

    this.panel.setAttribute('data-placement', pos.placement);
    this.panel.style.setProperty('--popover-menu-top', `${pos.top}px`);
    this.panel.style.setProperty('--popover-menu-left', `${pos.left}px`);
    this.panel.style.setProperty('--popover-menu-computed-max-width', `${clampedMaxWidth}px`);
    this.panel.style.setProperty('--popover-menu-computed-max-height', `${pos.maxHeight}px`);
  }

  private clearFallbackPositionStyles(): void {
    if (!this.panel) return;
    this.panel.style.removeProperty('--popover-menu-top');
    this.panel.style.removeProperty('--popover-menu-left');
    this.panel.style.removeProperty('--popover-menu-computed-max-width');
    this.panel.style.removeProperty('--popover-menu-computed-max-height');
  }

  private restoreTriggerFocus(): void {
    if (!this.trigger || !isElementVisible(this.trigger)) return;
    try {
      this.trigger.focus({ preventScroll: true });
    } catch {
      this.trigger.focus();
    }
  }

  private applyOpenState(nextOpen: boolean): void {
    if (!this.trigger || !this.panel) return;
    const changed = this.openState !== nextOpen;
    this.openState = nextOpen;

    this.trigger.setAttribute('aria-expanded', String(nextOpen));
    if (nextOpen) {
      this.panel.setAttribute('data-open', 'true');
      this.root.setAttribute('data-popover-open', 'true');
    } else {
      this.panel.removeAttribute('data-open');
      this.root.removeAttribute('data-popover-open');
    }

    if (changed) {
      const eventName = nextOpen ? 'baseline:popover-open' : 'baseline:popover-close';
      try {
        this.root.dispatchEvent(
          new CustomEvent(eventName, {
            bubbles: true,
            detail: { id: this.id },
          }),
        );
      } catch {
        // Ignore in minimal environments lacking CustomEvent
      }
    }
  }

  open(): boolean {
    if (this.isDestroyed || !this.panel || !this.trigger) return false;

    // Close sibling non-ancestor popovers for mutual exclusivity across both native and fallback modes
    for (const other of liveControllers) {
      if (other !== this && other.isOpen && !other.root.contains(this.root)) {
        other.close({ restoreFocus: false });
      }
    }

    this.preparePositionBeforeOpen();

    if (supportsNativePopover(this.panel)) {
      if (!isPopoverCurrentlyOpen(this.panel)) {
        try {
          this.panel.showPopover!();
        } catch {
          // Ignore if already open or disconnected
        }
      }
      if (!this.openState) {
        this.applyOpenState(true);
      }
    } else {
      this.panel.hidden = false;
      this.applyOpenState(true);
    }

    this.reposition();
    return true;
  }

  close(options: PopoverMenuCloseOptions = {}): boolean {
    if (!this.panel || !this.trigger) return false;
    const wasOpen = this.openState || isPopoverCurrentlyOpen(this.panel);
    this.pendingRestoreFocus = Boolean(options.restoreFocus);

    if (supportsNativePopover(this.panel)) {
      if (isPopoverCurrentlyOpen(this.panel)) {
        try {
          this.panel.hidePopover!();
        } catch {
          // Ignore if already closed or disconnected
        }
      }
      this.applyOpenState(false);
    } else {
      this.panel.hidden = true;
      this.applyOpenState(false);
    }

    if (options.restoreFocus) {
      this.pendingRestoreFocus = false;
      this.restoreTriggerFocus();
    }

    return wasOpen;
  }

  toggle(): boolean {
    if (this.openState) {
      this.close({ restoreFocus: false });
      return false;
    }
    return this.open();
  }

  destroy(): void {
    this.close({ restoreFocus: false });
    if (this.pointerDownResetTimer !== null) {
      clearTimeout(this.pointerDownResetTimer);
      this.pointerDownResetTimer = null;
    }
    this.clearFallbackPositionStyles();

    // Restore transferred slot nodes if the element is still present
    if (this.originalSlotHost && this.transferredSlotNodes.length > 0) {
      for (const node of this.transferredSlotNodes) {
        this.originalSlotHost.appendChild(node);
      }
      this.transferredSlotNodes = [];
      this.originalSlotHost = null;
    }

    this.abortController.abort();
    liveControllers.delete(this);
    activeControllers.delete(this.root);
    delete (this.root as unknown as { __popoverMenuController?: PopoverMenuController })
      .__popoverMenuController;
  }
}

export function getPopoverMenuController(
  rootOrId: HTMLElement | string,
): PopoverMenuController | undefined {
  const root =
    typeof rootOrId === 'string'
      ? typeof document !== 'undefined'
        ? document.getElementById(rootOrId)
        : null
      : rootOrId;
  if (!root) return undefined;
  return (
    activeControllers.get(root) ||
    (root as unknown as { __popoverMenuController?: PopoverMenuController }).__popoverMenuController
  );
}

export function openPopoverMenu(rootOrId: HTMLElement | string): boolean {
  return getPopoverMenuController(rootOrId)?.open() ?? false;
}

export function closePopoverMenu(
  rootOrId: HTMLElement | string,
  options?: PopoverMenuCloseOptions,
): boolean {
  return getPopoverMenuController(rootOrId)?.close(options) ?? false;
}

export function togglePopoverMenu(rootOrId: HTMLElement | string): boolean {
  return getPopoverMenuController(rootOrId)?.toggle() ?? false;
}

export function closeAllPopoverMenus(options?: PopoverMenuCloseOptions): void {
  for (const controller of Array.from(liveControllers)) {
    if (controller.isOpen) {
      controller.close(options);
    }
  }
}

export function purgeDisconnectedPopoverMenus(): void {
  for (const controller of Array.from(liveControllers)) {
    if (!controller.root.isConnected) {
      controller.destroy();
    }
  }
}

export function teardownPopoverMenus(
  preservePersisted = true,
  newDocument?: Document,
): void {
  for (const controller of Array.from(liveControllers)) {
    if (!controller.root.isConnected) {
      controller.destroy();
      continue;
    }
    const persistEl = controller.root.closest('[data-astro-transition-persist]');
    const persistKey = persistEl?.getAttribute('data-astro-transition-persist');
    const escapedPersistKey = persistKey
      ? typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(persistKey)
        : persistKey.replace(/["\\]/g, '\\$&')
      : '';
    const willSurvive =
      preservePersisted &&
      Boolean(escapedPersistKey) &&
      Boolean(newDocument?.querySelector(`[data-astro-transition-persist="${escapedPersistKey}"]`));

    if (willSurvive) {
      // Close open popovers cleanly before swap even when the surrounding header persists.
      controller.close({ restoreFocus: false });
    } else {
      controller.destroy();
    }
  }
}

export function initPopoverMenus(container: Document | HTMLElement = document): void {
  purgeDisconnectedPopoverMenus();
  const roots = container.querySelectorAll<HTMLElement>('[data-popover-menu]');
  roots.forEach((root) => {
    const existing = activeControllers.get(root);
    if (existing) {
      if (existing.isDestroyed || !root.isConnected) {
        existing.destroy();
        const controller = new PopoverMenuController(root);
        activeControllers.set(root, controller);
      }
    } else {
      const controller = new PopoverMenuController(root);
      activeControllers.set(root, controller);
    }
  });
}

let lifecycleBound = false;
let disconnectObserver: MutationObserver | null = null;

function setupDisconnectObserver(): void {
  try {
    if (disconnectObserver) {
      disconnectObserver.disconnect();
    }
    disconnectObserver = new MutationObserver(() => {
      purgeDisconnectedPopoverMenus();
    });
    const rootNode = document.documentElement || document.body;
    if (rootNode) {
      disconnectObserver.observe(rootNode, { childList: true, subtree: true });
    }
  } catch {
    // Ignore MutationObserver errors in minimal environments
  }
}

export function bindPopoverMenuLifecycle(): void {
  if (typeof document === 'undefined' || lifecycleBound) return;
  lifecycleBound = true;

  document.addEventListener('astro:before-swap', (event) => {
    const newDoc = (event as unknown as { newDocument?: Document }).newDocument;
    teardownPopoverMenus(true, newDoc);
  });

  document.addEventListener('astro:after-swap', () => {
    purgeDisconnectedPopoverMenus();
    setupDisconnectObserver();
  });

  document.addEventListener('astro:page-load', () => {
    initPopoverMenus(document);
    setupDisconnectObserver();
  });

  setupDisconnectObserver();
}
