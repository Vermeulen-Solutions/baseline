/**
 * Progressive-enhancement controller and pure helpers for the opt-in Baseline
 * Modal / Drawer primitive (`src/components/Modal.astro`).
 *
 * - Framework-free; zero runtime npm dependencies.
 * - Wraps native `<dialog>` (`showModal()`) across four geometry variants:
 *   `modal`, `drawer-start`, `drawer-end`, and `sheet-bottom`.
 * - Reuses the pointerdown/pointerup backdrop-drag guard from `SearchDialog`
 *   when native `closedBy` is unavailable so text-selection drags onto the
 *   backdrop never dismiss the dialog.
 * - Manages reference-counted scroll lock with scrollbar-width compensation,
 *   trigger `aria-expanded` synchronization, invoker focus restoration, native
 *   Invoker Commands (`commandfor` / `command`), and `AbortSignal` teardown
 *   across Astro View Transitions and BFCache `pageshow` restoration.
 */

export type ModalVariant = 'modal' | 'drawer-start' | 'drawer-end' | 'sheet-bottom';
export type ModalCloseBehavior = 'any' | 'closerequest' | 'none';

export interface ModalLabels {
  /** Visible and accessible label for the built-in close button. */
  close: string;
  /** Fallback `aria-label` when no `title` prop or `labelledBy` ID is provided. */
  dialog?: string;
}

export interface PointLike {
  clientX: number;
  clientY: number;
}

export interface RectLike {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface ModalCloseOptions {
  restoreFocus?: boolean;
}

export const VALID_MODAL_VARIANTS: readonly ModalVariant[] = Object.freeze([
  'modal',
  'drawer-start',
  'drawer-end',
  'sheet-bottom',
]);

export const VALID_MODAL_CLOSE_BEHAVIORS: readonly ModalCloseBehavior[] = Object.freeze([
  'any',
  'closerequest',
  'none',
]);

export const DEFAULT_MODAL_LABELS: Readonly<ModalLabels> = Object.freeze({
  close: 'Close',
});

/**
 * Resolves localized modal labels, falling back to English defaults when any
 * override is omitted or whitespace-only.
 */
export function resolveModalLabels(
  overrides?: Partial<ModalLabels>,
  closeShorthand?: string,
): ModalLabels {
  const closeOverride = typeof overrides?.close === 'string' ? overrides.close.trim() : '';
  const shorthand = typeof closeShorthand === 'string' ? closeShorthand.trim() : '';
  const dialogOverride = typeof overrides?.dialog === 'string' ? overrides.dialog.trim() : '';
  const resolved: ModalLabels = {
    close: closeOverride || shorthand || DEFAULT_MODAL_LABELS.close,
  };
  if (dialogOverride) {
    resolved.dialog = dialogOverride;
  }
  return resolved;
}

/**
 * Normalizes a string into an HTML-safe, CSS-selector-safe element ID.
 */
export function sanitizeModalId(value: string, fallback = 'modal'): string {
  const cleaned = String(value ?? '')
    .trim()
    .replace(/[^A-Za-z0-9_.:-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) return fallback;
  return /^[A-Za-z]/.test(cleaned) ? cleaned : `${fallback}-${cleaned}`;
}

/**
 * Validates and normalizes a modal geometry variant, defaulting to `'modal'`.
 */
export function normalizeModalVariant(value?: string | null): ModalVariant {
  if (value && (VALID_MODAL_VARIANTS as readonly string[]).includes(value)) {
    return value as ModalVariant;
  }
  return 'modal';
}

/**
 * Validates and normalizes a dialog `closedby` policy, defaulting to `'any'`.
 */
export function normalizeModalCloseBehavior(value?: string | null): ModalCloseBehavior {
  if (value && (VALID_MODAL_CLOSE_BEHAVIORS as readonly string[]).includes(value)) {
    return value as ModalCloseBehavior;
  }
  return 'any';
}

/**
 * True when a pointer position lies outside a dialog's border box (i.e. on its
 * `::backdrop`). Degenerate zero-sized rects return `false`.
 */
export function isOutsideDialogRect(point: PointLike, rect: RectLike): boolean {
  if (rect.right <= rect.left || rect.bottom <= rect.top) return false;
  return (
    point.clientX < rect.left ||
    point.clientX > rect.right ||
    point.clientY < rect.top ||
    point.clientY > rect.bottom
  );
}

/**
 * Escapes an attribute value for CSS selector queries, with a fallback when
 * `CSS.escape` is absent (e.g. non-browser unit tests).
 */
function escapeSelectorValue(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return String(value).replace(/["\\]/g, '\\$&');
}

function supportsNativeClosedBy(): boolean {
  return typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;
}

function supportsNativeInvokerCommands(): boolean {
  return (
    typeof HTMLButtonElement !== 'undefined' &&
    'commandForElement' in HTMLButtonElement.prototype
  );
}

function closestElement(target: EventTarget | null, selector: string): HTMLElement | null {
  if (!target || typeof target !== 'object') return null;
  if ('closest' in target && typeof (target as HTMLElement).closest === 'function') {
    return (target as HTMLElement).closest<HTMLElement>(selector);
  }
  const parent = (target as Node).parentElement;
  if (parent && typeof parent.closest === 'function') {
    return parent.closest<HTMLElement>(selector);
  }
  return null;
}

function isDisabledControl(element: HTMLElement): boolean {
  return (
    element.hasAttribute('disabled') ||
    element.getAttribute('aria-disabled') === 'true'
  );
}

function resolveAssociatedForm(element: HTMLElement): HTMLElement | null {
  const nativeForm = (element as HTMLButtonElement | HTMLInputElement).form;
  if (nativeForm) return nativeForm;
  const formId = element.getAttribute('form');
  if (formId && typeof document !== 'undefined') {
    const byId = document.getElementById(formId);
    if (byId && byId.tagName?.toUpperCase() === 'FORM') return byId;
  }
  return closestElement(element, 'form');
}

function isDialogSubmitButton(element: HTMLElement): boolean {
  const tag = element.tagName?.toUpperCase();
  if (tag !== 'BUTTON' && tag !== 'INPUT') return false;
  const type = (element.getAttribute('type') || (tag === 'BUTTON' ? 'submit' : '')).toLowerCase();
  if (type !== 'submit') return false;
  const form = resolveAssociatedForm(element);
  if (!form) return false;
  const method = (element.getAttribute('formmethod') || form.getAttribute('method') || '').toLowerCase();
  return method === 'dialog';
}

function isNavigationalLink(element: HTMLElement): boolean {
  return element.tagName?.toUpperCase() === 'A' && element.hasAttribute('href');
}

function isFocusableTrigger(element: HTMLElement | null): element is HTMLElement {
  if (!element || !element.isConnected || element.hidden || isDisabledControl(element)) {
    return false;
  }
  if (typeof element.closest === 'function' && element.closest('[hidden], [inert]')) {
    return false;
  }
  if (typeof getComputedStyle === 'function' && 'nodeType' in element && element.nodeType === 1) {
    try {
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    } catch {
      // Non-browser test harness element
    }
  }
  return true;
}

function hasStableScrollbarGutter(root: HTMLElement): boolean {
  const inlineGutter = root.style?.getPropertyValue?.('scrollbar-gutter') || '';
  if (inlineGutter.includes('stable')) return true;
  if (typeof getComputedStyle === 'function' && 'nodeType' in root && root.nodeType === 1) {
    try {
      const computed = getComputedStyle(root) as CSSStyleDeclaration & { scrollbarGutter?: string };
      const value = computed.scrollbarGutter || computed.getPropertyValue?.('scrollbar-gutter') || '';
      if (value.includes('stable')) return true;
    } catch {
      // Non-browser test harness
    }
  }
  return false;
}

function isScrollableOverflowY(element: HTMLElement, defaultScrollable: boolean): boolean {
  if (typeof getComputedStyle === 'function' && 'nodeType' in element && element.nodeType === 1) {
    try {
      const overflowY = getComputedStyle(element).overflowY;
      return overflowY === 'auto' || overflowY === 'scroll';
    } catch {
      // Non-browser test harness element
    }
  }
  const inlineOverflowY = element.style?.getPropertyValue?.('overflow-y');
  if (inlineOverflowY) {
    return inlineOverflowY === 'auto' || inlineOverflowY === 'scroll';
  }
  return defaultScrollable;
}

/* ------------------------------------------------------------------ */
/* Browser controller & shared scroll-lock registry                   */
/* ------------------------------------------------------------------ */

const liveControllers = new Set<ModalController>();
const activeControllers = new WeakMap<HTMLDialogElement, ModalController>();
const openModals = new Set<ModalController>();
let scrollLockActive = false;

/**
 * Synchronizes document-level scroll lock and scrollbar-width compensation
 * across all currently open modal dialogs.
 */
export function syncModalScrollLock(measuredScrollbarWidth?: number): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  for (const controller of Array.from(openModals)) {
    if (controller.isDestroyed || !controller.dialog.isConnected || !controller.dialog.open) {
      openModals.delete(controller);
    }
  }
  const root = document.documentElement;
  if (openModals.size > 0) {
    if (!scrollLockActive) {
      const scrollbarWidth = hasStableScrollbarGutter(root)
        ? 0
        : typeof measuredScrollbarWidth === 'number' && Number.isFinite(measuredScrollbarWidth)
          ? Math.max(0, measuredScrollbarWidth)
          : typeof window !== 'undefined' &&
              typeof window.innerWidth === 'number' &&
              typeof root.clientWidth === 'number'
            ? Math.max(0, window.innerWidth - root.clientWidth)
            : 0;
      if (scrollbarWidth > 0) {
        root.style?.setProperty?.('--modal-scrollbar-compensation', `${scrollbarWidth}px`);
      } else {
        root.style?.removeProperty?.('--modal-scrollbar-compensation');
      }
      root.setAttribute('data-modal-scroll-lock', 'true');
      scrollLockActive = true;
    }
  } else if (scrollLockActive || root.hasAttribute('data-modal-scroll-lock')) {
    root.removeAttribute('data-modal-scroll-lock');
    root.style?.removeProperty?.('--modal-scrollbar-compensation');
    scrollLockActive = false;
  }
}

export class ModalController {
  readonly dialog: HTMLDialogElement;
  readonly id: string;
  readonly variant: ModalVariant;
  readonly closedBy: ModalCloseBehavior;
  private readonly initialFocus: string;
  private readonly lifetime = new AbortController();
  private readonly panel: HTMLElement | null;
  private readonly body: HTMLElement | null;
  private bodyResizeObserver: ResizeObserver | null = null;
  private invoker: HTMLElement | null = null;
  private openSynced = false;
  private suppressFocusReturn = false;
  private pressedOutside = false;
  private pressedPointerId: number | null = null;

  constructor(dialog: HTMLDialogElement) {
    this.dialog = dialog;
    this.id = dialog.id || dialog.dataset.modalId || '';
    this.variant = normalizeModalVariant(dialog.dataset.modalVariant);
    this.closedBy = normalizeModalCloseBehavior(
      dialog.dataset.modalClosedby ?? dialog.getAttribute('closedby'),
    );
    this.initialFocus = (dialog.dataset.modalInitialFocus || '').trim();
    this.panel = dialog.querySelector<HTMLElement>('[data-modal-panel]');
    this.body = dialog.querySelector<HTMLElement>('[data-modal-body]');
    liveControllers.add(this);
    this.init();
  }

  get isDestroyed(): boolean {
    return this.lifetime.signal.aborted;
  }

  get abortSignal(): AbortSignal {
    return this.lifetime.signal;
  }

  get isOpen(): boolean {
    return Boolean(this.dialog.open);
  }

  private init(): void {
    const { dialog } = this;
    if (typeof dialog.showModal !== 'function') return;
    const signal = this.lifetime.signal;

    dialog.setAttribute('data-modal-enhanced', 'true');
    this.syncFallbackTriggers(true);

    // Delegated external and built-in `[data-modal-open="<id>"]` triggers, plus
    // fallback for `[commandfor="<id>"][command=...]` when native Invoker Commands are absent.
    if (this.id && typeof document !== 'undefined') {
      document.addEventListener(
        'click',
        (event) => {
          if (event.defaultPrevented) return;
          const trigger = closestElement(event.target, '[data-modal-open]');
          if (trigger && trigger.getAttribute('data-modal-open') === this.id) {
            if (isDisabledControl(trigger)) return;
            event.preventDefault();
            this.open(trigger);
            return;
          }
          if (supportsNativeInvokerCommands()) return;
          const commandTrigger = closestElement(event.target, '[commandfor][command]');
          if (!commandTrigger || commandTrigger.getAttribute('commandfor') !== this.id) return;
          if (isDisabledControl(commandTrigger)) return;
          const cmd = (commandTrigger.getAttribute('command') || '').toLowerCase();
          if (cmd === 'show-modal') {
            event.preventDefault();
            this.open(commandTrigger);
          } else if (cmd === 'close') {
            event.preventDefault();
            this.close();
          } else if (cmd === 'request-close') {
            event.preventDefault();
            if (this.closedBy !== 'none') this.close();
          }
        },
        { signal },
      );
    }

    // Native HTML Invoker Commands (`<button commandfor="<id>" command="show-modal|close">`).
    dialog.addEventListener(
      'command',
      (rawEvent) => {
        const event = rawEvent as Event & {
          command?: string;
          source?: HTMLElement | null;
        };
        if (event.defaultPrevented) return;
        if (event.command === 'show-modal') {
          event.preventDefault();
          this.open(event.source ?? null);
        } else if (event.command === 'close') {
          event.preventDefault();
          this.close();
        } else if (event.command === 'request-close') {
          event.preventDefault();
          if (this.closedBy !== 'none') this.close();
        }
      },
      { signal },
    );

    // Internal `[data-modal-close]` buttons (including built-in close button and custom footer actions).
    dialog.addEventListener(
      'click',
      (event) => {
        if (event.defaultPrevented) return;
        const closeTrigger = closestElement(event.target, '[data-modal-close]');
        if (!closeTrigger || !dialog.contains(closeTrigger)) return;
        if (isDisabledControl(closeTrigger)) return;
        if (isDialogSubmitButton(closeTrigger)) return;

        const returnValue = closeTrigger.getAttribute('data-modal-close');
        const normalizedReturn = returnValue && returnValue !== '' ? returnValue : undefined;

        if (isNavigationalLink(closeTrigger)) {
          // Allow link/fragment navigation to proceed without pulling focus back to the trigger.
          this.close(normalizedReturn, { restoreFocus: false });
          return;
        }

        event.preventDefault();
        this.close(normalizedReturn);
      },
      { signal },
    );

    // Block Escape dismissal when closedBy="none" (fallback for browsers without native closedBy).
    dialog.addEventListener(
      'cancel',
      (event) => {
        if (this.closedBy === 'none') {
          event.preventDefault();
        }
      },
      { signal },
    );

    // Backdrop-drag guard when native `closedby="any"` is unavailable (e.g. Safari/Firefox).
    // Comparing pointerdown and pointerup ensures a text-selection drag that starts inside
    // the dialog and ends on the backdrop never dismisses it.
    if (this.closedBy === 'any') {
      dialog.addEventListener(
        'pointerdown',
        (event) => {
          if (this.usesNativeClosedBy() || !this.isOpen) {
            this.resetPointerGuard();
            return;
          }
          if (event.pointerType === 'mouse' && event.button !== 0) {
            this.resetPointerGuard();
            return;
          }
          const hitBackdrop =
            event.target === dialog &&
            isOutsideDialogRect(event, dialog.getBoundingClientRect());
          this.pressedOutside = hitBackdrop;
          this.pressedPointerId = hitBackdrop ? (event.pointerId ?? null) : null;
        },
        { signal },
      );

      dialog.addEventListener(
        'pointerup',
        (event) => {
          if (this.usesNativeClosedBy() || !this.pressedOutside) return;
          if (
            this.pressedPointerId !== null &&
            event.pointerId !== undefined &&
            event.pointerId !== this.pressedPointerId
          ) {
            return;
          }
          const shouldClose =
            this.isOpen &&
            event.target === dialog &&
            isOutsideDialogRect(event, dialog.getBoundingClientRect());
          this.resetPointerGuard();
          if (shouldClose) this.close();
        },
        { signal },
      );

      dialog.addEventListener(
        'pointercancel',
        () => {
          this.resetPointerGuard();
        },
        { signal },
      );
    }

    // Reconcile state if opened or closed via direct DOM `showModal()`/`close()` calls.
    dialog.addEventListener(
      'toggle',
      (rawEvent) => {
        const event = rawEvent as Event & { newState?: string };
        if (event.newState === 'open' && this.isOpen) {
          if (!this.openSynced) {
            if (!this.invoker) this.invoker = this.resolveInvoker();
            this.onOpened(undefined, false);
          }
        } else if (event.newState === 'closed' && !this.isOpen) {
          this.openSynced = false;
          this.syncTriggerExpanded(false);
          openModals.delete(this);
          syncModalScrollLock();
        }
      },
      { signal },
    );

    dialog.addEventListener('close', () => this.onClosed(), { signal });

    // If the dialog was already open prior to enhancement (rare), sync scroll lock and observers.
    if (this.isOpen) {
      this.onOpened(undefined, false);
    }
  }

  private usesNativeClosedBy(): boolean {
    return supportsNativeClosedBy() && this.dialog.getAttribute('closedby') === this.closedBy;
  }

  private resetPointerGuard(): void {
    this.pressedOutside = false;
    this.pressedPointerId = null;
  }

  private syncFallbackTriggers(enhanced: boolean): void {
    if (!this.id || typeof document === 'undefined') return;
    const escaped = escapeSelectorValue(this.id);
    document.querySelectorAll<HTMLElement>(`[data-modal-fallback="${escaped}"]`).forEach((link) => {
      link.hidden = enhanced;
    });
    document.querySelectorAll<HTMLElement>(`[data-modal-trigger-for="${escaped}"]`).forEach((button) => {
      button.hidden = !enhanced;
    });
  }

  private linkedTriggers(): HTMLElement[] {
    if (!this.id || typeof document === 'undefined') return [];
    const escaped = escapeSelectorValue(this.id);
    const matches = new Set<HTMLElement>();
    document
      .querySelectorAll<HTMLElement>(
        `[data-modal-open="${escaped}"], [commandfor="${escaped}"][command="show-modal"]`,
      )
      .forEach((element) => matches.add(element));
    return Array.from(matches);
  }

  private syncTriggerExpanded(expanded: boolean): void {
    const value = expanded ? 'true' : 'false';
    for (const trigger of this.linkedTriggers()) {
      if (
        trigger.hasAttribute('aria-expanded') ||
        trigger.hasAttribute('data-modal-open') ||
        trigger.getAttribute('aria-haspopup') === 'dialog'
      ) {
        trigger.setAttribute('aria-expanded', value);
      }
    }
    if (this.invoker && this.invoker.hasAttribute('aria-expanded')) {
      this.invoker.setAttribute('aria-expanded', value);
    }
  }

  private resolveInvoker(explicitInvoker?: HTMLElement | null): HTMLElement | null {
    if (explicitInvoker) return explicitInvoker;
    if (typeof document !== 'undefined') {
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        active !== document.body &&
        active !== document.documentElement &&
        !this.dialog.contains(active)
      ) {
        return active;
      }
    }
    return this.linkedTriggers().find((el) => isFocusableTrigger(el)) ?? null;
  }

  private applyInitialFocus(): void {
    const { dialog, panel } = this;
    if (this.initialFocus) {
      if (this.initialFocus === 'panel') {
        try {
          panel?.focus({ preventScroll: true });
        } catch {
          // Focus rejected in detached state
        }
        return;
      }
      try {
        const target = dialog.querySelector<HTMLElement>(this.initialFocus);
        if (target) {
          target.focus({ preventScroll: true });
          return;
        }
      } catch {
        // Invalid author selector: fall back to native dialog focus
      }
    }

    if (typeof document !== 'undefined') {
      const active = document.activeElement;
      if (active && active !== document.body && active !== document.documentElement && dialog.contains(active)) {
        return;
      }
    }

    const fallbackTarget = panel ?? dialog;
    try {
      fallbackTarget.focus({ preventScroll: true });
    } catch {
      // Non-focusable fallback
    }
  }

  open(invoker?: HTMLElement | null): boolean {
    if (this.isDestroyed || this.isOpen) return false;
    if (typeof this.dialog.showModal !== 'function') return false;

    this.invoker = this.resolveInvoker(invoker);
    this.suppressFocusReturn = false;
    this.resetPointerGuard();

    // Measure scrollbar width before showModal() triggers CSS :has(dialog.modal[open]) overflow: hidden.
    const root = typeof document !== 'undefined' ? document.documentElement : null;
    const preOpenScrollbarWidth =
      !scrollLockActive &&
      root &&
      !hasStableScrollbarGutter(root) &&
      typeof window !== 'undefined' &&
      typeof window.innerWidth === 'number' &&
      typeof root.clientWidth === 'number'
        ? Math.max(0, window.innerWidth - root.clientWidth)
        : undefined;

    try {
      this.dialog.showModal();
    } catch {
      this.invoker = null;
      return false;
    }

    this.onOpened(preOpenScrollbarWidth, true);
    return true;
  }

  private onOpened(preOpenScrollbarWidth: number | undefined, applyFocus: boolean): void {
    if (this.openSynced) return;
    this.openSynced = true;
    openModals.add(this);
    syncModalScrollLock(preOpenScrollbarWidth);
    this.syncTriggerExpanded(true);
    this.syncScrollFocusability();
    this.observeScrollContainers();
    if (applyFocus) {
      this.applyInitialFocus();
    }
    this.dispatchStateEvent('baseline:modal-open');
  }

  private syncScrollFocusability(): void {
    if (!this.isOpen) return;

    const { body, panel } = this;
    if (body) {
      const bodyScrollable =
        isScrollableOverflowY(body, true) &&
        typeof body.scrollHeight === 'number' &&
        typeof body.clientHeight === 'number' &&
        body.scrollHeight > body.clientHeight + 1;
      if (bodyScrollable) {
        body.setAttribute('tabindex', '0');
      } else if (body.getAttribute('tabindex') === '0') {
        body.removeAttribute('tabindex');
      }
    }

    if (panel) {
      const panelScrollable =
        isScrollableOverflowY(panel, false) &&
        typeof panel.scrollHeight === 'number' &&
        typeof panel.clientHeight === 'number' &&
        panel.scrollHeight > panel.clientHeight + 1;
      if (panelScrollable) {
        panel.setAttribute('tabindex', '0');
      } else if (panel.getAttribute('tabindex') === '0') {
        panel.setAttribute('tabindex', '-1');
      }
    }
  }

  private resetScrollFocusability(): void {
    if (this.body?.getAttribute('tabindex') === '0') {
      this.body.removeAttribute('tabindex');
    }
    if (this.panel?.getAttribute('tabindex') === '0') {
      this.panel.setAttribute('tabindex', '-1');
    }
  }

  private observeScrollContainers(): void {
    this.disconnectBodyObserver();
    if (typeof ResizeObserver === 'undefined') return;
    try {
      this.bodyResizeObserver = new ResizeObserver(() => this.syncScrollFocusability());
      if (this.body) this.bodyResizeObserver.observe(this.body);
      if (this.panel) this.bodyResizeObserver.observe(this.panel);
      this.bodyResizeObserver.observe(this.dialog);
    } catch {
      // ResizeObserver unavailable
    }
  }

  private disconnectBodyObserver(): void {
    if (this.bodyResizeObserver) {
      this.bodyResizeObserver.disconnect();
      this.bodyResizeObserver = null;
    }
  }

  close(returnValue?: string, options: ModalCloseOptions = {}): boolean {
    if (!this.isOpen) return false;
    this.suppressFocusReturn = options.restoreFocus === false;
    this.resetPointerGuard();
    try {
      if (returnValue !== undefined) {
        this.dialog.close(returnValue);
      } else {
        this.dialog.close();
      }
    } catch {
      return false;
    }
    return true;
  }

  toggle(invoker?: HTMLElement | null): boolean {
    return this.isOpen ? this.close() : this.open(invoker);
  }

  private onClosed(): void {
    this.openSynced = false;
    this.resetPointerGuard();
    this.disconnectBodyObserver();
    this.resetScrollFocusability();
    openModals.delete(this);
    syncModalScrollLock();
    this.syncTriggerExpanded(false);

    const invoker = this.invoker;
    const suppressReturn = this.suppressFocusReturn;
    this.invoker = null;
    this.suppressFocusReturn = false;

    this.dispatchStateEvent('baseline:modal-close');

    if (this.isDestroyed || suppressReturn) return;

    const fallbackTrigger = this.linkedTriggers().find((el) => isFocusableTrigger(el)) ?? null;
    const target = isFocusableTrigger(invoker) ? invoker : fallbackTrigger;
    if (target && (typeof document === 'undefined' || target !== document.activeElement)) {
      try {
        target.focus({ preventScroll: true });
      } catch {
        // Detached during close
      }
    }
  }

  private dispatchStateEvent(name: 'baseline:modal-open' | 'baseline:modal-close'): void {
    if (typeof CustomEvent === 'undefined' || typeof this.dialog.dispatchEvent !== 'function') return;
    try {
      this.dialog.dispatchEvent(
        new CustomEvent(name, {
          bubbles: true,
          detail: {
            id: this.id,
            variant: this.variant,
            returnValue: this.dialog.returnValue ?? '',
          },
        }),
      );
    } catch {
      // CustomEvent construction unavailable in minimal test harness
    }
  }

  destroy(): void {
    if (this.isDestroyed) return;
    this.openSynced = false;
    this.suppressFocusReturn = true;
    this.resetPointerGuard();
    this.disconnectBodyObserver();
    this.resetScrollFocusability();
    this.lifetime.abort();
    if (this.dialog.open) {
      try {
        this.dialog.close();
      } catch {
        // Already detached
      }
    }
    openModals.delete(this);
    syncModalScrollLock();
    this.syncTriggerExpanded(false);
    this.invoker = null;
    this.dialog.removeAttribute('data-modal-enhanced');
    liveControllers.delete(this);
    activeControllers.delete(this.dialog);
  }
}

export function getModalController(
  dialogOrId: HTMLDialogElement | string,
): ModalController | undefined {
  if (typeof dialogOrId === 'string') {
    if (typeof document === 'undefined') return undefined;
    const element = document.getElementById(dialogOrId);
    if (!element) return undefined;
    return activeControllers.get(element as HTMLDialogElement);
  }
  return activeControllers.get(dialogOrId);
}

export function openModal(id: string, invoker?: HTMLElement | null): boolean {
  return getModalController(id)?.open(invoker) ?? false;
}

export function closeModal(
  id: string,
  returnValue?: string,
  options?: ModalCloseOptions,
): boolean {
  return getModalController(id)?.close(returnValue, options) ?? false;
}

export function purgeDisconnectedModals(): void {
  for (const controller of Array.from(liveControllers)) {
    if (!controller.dialog.isConnected) {
      controller.destroy();
    }
  }
  syncModalScrollLock();
}

/**
 * Tears down modal controllers during View Transitions swaps. Persisted dialogs
 * that survive into `newDocument` stay mounted but close cleanly before swap
 * so no top-layer overlay or scroll lock leaks across routes.
 */
export function teardownModals(isSwap = false, newDocument?: Document): void {
  for (const controller of Array.from(liveControllers)) {
    const persistKey = controller.dialog
      .closest?.('[data-astro-transition-persist]')
      ?.getAttribute('data-astro-transition-persist');
    const survives =
      isSwap &&
      Boolean(persistKey) &&
      controller.dialog.isConnected &&
      Boolean(
        newDocument?.querySelector(
          `[data-astro-transition-persist="${escapeSelectorValue(persistKey!)}"]`,
        ),
      );
    if (survives) {
      controller.close(undefined, { restoreFocus: false });
    } else {
      controller.destroy();
    }
  }
  syncModalScrollLock();
}

export function initModals(container: Document | HTMLElement = document): void {
  purgeDisconnectedModals();
  container.querySelectorAll<HTMLDialogElement>('dialog[data-modal-root]').forEach((dialog) => {
    const existing = activeControllers.get(dialog);
    if (existing && !existing.isDestroyed) return;
    activeControllers.set(dialog, new ModalController(dialog));
  });
}

let lifecycleBound = false;
let disconnectObserver: MutationObserver | null = null;

/**
 * Binds Astro View Transitions, BFCache, and DOM-disconnect teardown hooks once
 * per document. Safe to call repeatedly.
 */
export function bindModalLifecycle(): void {
  if (lifecycleBound || typeof document === 'undefined') return;
  lifecycleBound = true;

  document.addEventListener('astro:before-swap', (event) => {
    teardownModals(true, (event as unknown as { newDocument?: Document }).newDocument);
  });

  document.addEventListener('astro:after-swap', () => {
    initModals(document);
  });

  document.addEventListener('astro:page-load', () => {
    initModals(document);
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => {
      for (const controller of Array.from(liveControllers)) {
        if (controller.isOpen) controller.close(undefined, { restoreFocus: false });
      }
      syncModalScrollLock();
    });

    window.addEventListener('pageshow', (event) => {
      if ((event as PageTransitionEvent).persisted) {
        for (const controller of Array.from(liveControllers)) {
          if (controller.isOpen) controller.close(undefined, { restoreFocus: false });
        }
        syncModalScrollLock();
        initModals(document);
      }
    });
  }

  try {
    if (typeof MutationObserver !== 'undefined' && document.documentElement) {
      disconnectObserver = new MutationObserver(() => {
        for (const controller of liveControllers) {
          if (!controller.dialog.isConnected) {
            purgeDisconnectedModals();
            break;
          }
        }
      });
      disconnectObserver.observe(document.documentElement, { childList: true, subtree: true });
    }
  } catch {
    // MutationObserver unavailable: ClientRouter hooks still own teardown.
  }
}
