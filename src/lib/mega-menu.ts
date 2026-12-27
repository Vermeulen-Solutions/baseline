/**
 * Accessible multi-level header navigation controller (`MegaMenu.astro`).
 *
 * Implements the WAI-ARIA Disclosure Navigation pattern (never `role="menu"`):
 * - Zero-JS and mobile (`< 48rem`): native `<details name>` disclosures.
 * - Enhanced desktop (`>= 48rem`): `<button aria-expanded aria-controls>` paired with
 *   native `popover="auto"` (and an attribute-managed fallback when Popover API is absent).
 * - Handles Escape focus return, outside-click dismissal, focus-leave dismissal,
 *   mutual exclusivity, touch-safe hover with a safe-triangle bridge, RTL direction,
 *   responsive desktop/mobile transitions, BFCache restoration, and Astro View Transitions.
 */

export type MegaMenuAlign = 'container' | 'trigger';

export interface MegaMenuItem {
  /** Unique key within this MegaMenu; matches `<slot name={value} />` for expandable items. */
  value: string;
  /** Visible text label for the top-level link or trigger button. */
  label: string;
  /** Optional URL. Alone: renders a direct link. With a named slot: renders a hybrid link + submenu toggle. */
  href?: string;
  /** Marks the active route on a link item (`aria-current="page"`). */
  current?: boolean;
  /** Optional accessible name for the panel when distinct from `label`. */
  panelLabel?: string;
  /** Optional desktop alignment override for this panel. */
  align?: MegaMenuAlign;
}

export interface MegaMenuLabels {
  /** Accessible name for the `<nav>` landmark. */
  nav: string;
  /** Visible label for the mobile menu toggle below `--breakpoint-md`. */
  menuToggle: string;
  /** Label for the mobile close control inside the expanded drawer. */
  closeMenu: string;
  /** Accessible label template for hybrid link + disclosure buttons (`{label}` is replaced). */
  expandSubmenu: string;
}

export interface MegaMenuProps {
  id: string;
  items: readonly MegaMenuItem[];
  /** Convenience shorthand for `labels.nav`. */
  label?: string;
  /** Localized strings; omitted keys fall back to English defaults. */
  labels?: Partial<MegaMenuLabels>;
  /** Root landmark tag; use `'div'` only when already wrapped in a site `<nav>`. */
  as?: 'nav' | 'div';
  /** Desktop panel horizontal alignment (`'container'` default or `'trigger'`). */
  align?: MegaMenuAlign;
  /** Open desktop panels on fine mouse pointer hover (`false` for click-only). */
  openOnHover?: boolean;
  /** Delay in milliseconds before opening on hover (default `100`). */
  hoverOpenDelay?: number;
  /** Delay in milliseconds before closing after pointer leaves (default `220`). */
  hoverCloseDelay?: number;
  class?: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface PanelPositionInput {
  triggerRect: RectLike;
  containerRect: RectLike;
  listRect?: RectLike;
  panelWidth: number;
  panelHeight?: number;
  viewportWidth: number;
  viewportHeight: number;
  align: MegaMenuAlign;
  dir: 'ltr' | 'rtl';
  gutter?: number;
  gap?: number;
}

export interface PanelPositionResult {
  top: number;
  left: number;
  maxWidth: number;
  maxHeight: number;
  inlineSize: number | null;
  placement: 'bottom' | 'top';
}

export const DEFAULT_MEGA_MENU_LABELS: Readonly<MegaMenuLabels> = Object.freeze({
  nav: 'Primary navigation',
  menuToggle: 'Menu',
  closeMenu: 'Close menu',
  expandSubmenu: 'Toggle {label} submenu',
});

export const DESKTOP_MEDIA_QUERY = '(min-width: 48rem)';
const FINE_HOVER_MEDIA_QUERY = '(hover: hover) and (pointer: fine)';
const HOVER_CLICK_PROMOTE_MS = 300;
const SAFE_TRIANGLE_MAX_MS = 450;

export function resolveMegaMenuLabels(
  overrides?: Partial<MegaMenuLabels>,
  navLabel?: string,
): MegaMenuLabels {
  const clean = (value: string | undefined, fallback: string): string => {
    const trimmed = typeof value === 'string' ? value.trim() : '';
    return trimmed.length > 0 ? trimmed : fallback;
  };
  return {
    nav: clean(overrides?.nav, clean(navLabel, DEFAULT_MEGA_MENU_LABELS.nav)),
    menuToggle: clean(overrides?.menuToggle, DEFAULT_MEGA_MENU_LABELS.menuToggle),
    closeMenu: clean(overrides?.closeMenu, DEFAULT_MEGA_MENU_LABELS.closeMenu),
    expandSubmenu: clean(overrides?.expandSubmenu, DEFAULT_MEGA_MENU_LABELS.expandSubmenu),
  };
}

export function formatExpandLabel(template: string, itemLabel: string): string {
  const base = template && template.trim().length > 0 ? template : DEFAULT_MEGA_MENU_LABELS.expandSubmenu;
  return base.includes('{label}') ? base.replaceAll('{label}', itemLabel) : `${base} ${itemLabel}`.trim();
}

export function sanitizeMegaMenuId(rawId: string | undefined, fallbackPrefix = 'mega-menu'): string {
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

function crossSign(p: Point, a: Point, b: Point): number {
  return (p.x - b.x) * (a.y - b.y) - (a.x - b.x) * (p.y - b.y);
}

/**
 * Pure geometry test for a safe-triangle hover bridge.
 *
 * Returns `true` when `point` lies within the triangle formed by the pointer's
 * leave `origin` and the near corners of `panelRect` (expanded horizontally by
 * `tolerancePx`), protecting diagonal cursor movement toward an open submenu
 * from prematurely triggering adjacent top-level items.
 */
export function isPointInSafeTriangle(
  point: Point,
  origin: Point,
  panelRect: RectLike,
  tolerancePx = 12,
): boolean {
  if (panelRect.width <= 0 || panelRect.height <= 0) return false;

  const panelBelow = panelRect.top >= origin.y;
  const panelAbove = panelRect.bottom <= origin.y;
  if (!panelBelow && !panelAbove) return false;

  const nearY = panelBelow ? panelRect.top : panelRect.bottom;
  // Require the point to stay between origin and the panel's near edge.
  if (panelBelow && (point.y < origin.y || point.y > nearY)) return false;
  if (panelAbove && (point.y > origin.y || point.y < nearY)) return false;

  const cornerA: Point = { x: panelRect.left - tolerancePx, y: nearY };
  const cornerB: Point = { x: panelRect.right + tolerancePx, y: nearY };

  // Degenerate zero-height triangle (point already on near edge).
  if (Math.abs(nearY - origin.y) < 0.5) {
    return point.x >= cornerA.x && point.x <= cornerB.x;
  }

  const d1 = crossSign(point, origin, cornerA);
  const d2 = crossSign(point, cornerA, cornerB);
  const d3 = crossSign(point, cornerB, origin);

  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

/**
 * Computes viewport-clamped fixed coordinates for an open desktop panel.
 * Operates in physical viewport coordinates so LTR and RTL both clamp accurately.
 */
export function computePanelPosition(input: PanelPositionInput): PanelPositionResult {
  const gutter = Math.max(0, input.gutter ?? 16);
  const gap = Math.max(0, input.gap ?? 8);
  const maxWidth = Math.max(0, Math.floor(input.viewportWidth - gutter * 2));

  const anchorBottom = Math.max(
    input.triggerRect.bottom,
    input.listRect ? input.listRect.bottom : input.triggerRect.bottom,
  );
  const anchorTop = Math.min(
    input.triggerRect.top,
    input.listRect ? input.listRect.top : input.triggerRect.top,
  );

  const belowTop = Math.max(gutter, Math.round(anchorBottom + gap));
  const availableBelow = Math.max(0, Math.floor(input.viewportHeight - belowTop - gutter));
  const availableAbove = Math.max(0, Math.floor(anchorTop - gap - gutter));

  let placement: 'bottom' | 'top' = 'bottom';
  let top = belowTop;
  let maxHeight = availableBelow;

  if (availableBelow < 160 && availableAbove > availableBelow) {
    placement = 'top';
    maxHeight = availableAbove;
    const measuredHeight = input.panelHeight && input.panelHeight > 0 ? input.panelHeight : 0;
    if (measuredHeight > 0) {
      const effectiveHeight = Math.min(measuredHeight, maxHeight);
      top = Math.max(gutter, Math.round(anchorTop - gap - effectiveHeight));
    } else {
      top = gutter;
    }
  }

  let inlineSize: number | null = null;
  let effectiveWidth: number;
  let preferredLeft: number;

  if (input.align === 'container') {
    const baseWidth = input.containerRect.width > 0 ? input.containerRect.width : input.panelWidth;
    effectiveWidth = Math.min(Math.max(baseWidth, 0), maxWidth);
    inlineSize = effectiveWidth > 0 ? Math.round(effectiveWidth) : null;
    preferredLeft = input.containerRect.left;
  } else {
    const measured = input.panelWidth > 0 ? input.panelWidth : Math.min(360, maxWidth);
    effectiveWidth = Math.min(measured, maxWidth);
    preferredLeft =
      input.dir === 'rtl'
        ? input.triggerRect.right - effectiveWidth
        : input.triggerRect.left;
  }

  const maxLeft = Math.max(gutter, input.viewportWidth - gutter - effectiveWidth);
  const left = Math.round(Math.min(Math.max(preferredLeft, gutter), maxLeft));

  return {
    top,
    left,
    maxWidth,
    maxHeight,
    inlineSize,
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

interface ManagedItem {
  value: string;
  itemEl: HTMLElement;
  trigger: HTMLButtonElement;
  disclosure: HTMLDetailsElement;
  summary: HTMLElement;
  panel: PopoverElement;
  align: MegaMenuAlign;
  pendingOpenReason: 'click' | 'hover' | 'keyboard' | null;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

function isPopoverOpen(panel: PopoverElement): boolean {
  try {
    if (typeof panel.matches === 'function' && panel.hasAttribute('popover')) {
      return panel.matches(':popover-open');
    }
  } catch {
    // Fallback when selector engine does not implement :popover-open
  }
  return panel.getAttribute('data-open') === 'true';
}

function supportsNativePopover(panel: PopoverElement): boolean {
  return typeof panel.showPopover === 'function' && typeof panel.hidePopover === 'function';
}

function isElementVisible(el: HTMLElement): boolean {
  return !el.hidden && !el.closest('[hidden]');
}

const liveControllers = new Set<MegaMenuController>();
const activeControllers = new WeakMap<HTMLElement, MegaMenuController>();

export class MegaMenuController {
  readonly root: HTMLElement;
  readonly id: string;
  readonly defaultAlign: MegaMenuAlign;
  readonly openOnHover: boolean;
  readonly hoverOpenDelay: number;
  readonly hoverCloseDelay: number;

  private drawer: HTMLDetailsElement | null = null;
  private mobileToggle: HTMLElement | null = null;
  private mobileClose: HTMLButtonElement | null = null;
  private listEl: HTMLElement | null = null;
  private items: ManagedItem[] = [];
  private mode: 'desktop' | 'mobile' = 'mobile';
  private openItem: ManagedItem | null = null;
  private openedBy: 'click' | 'hover' | 'keyboard' | null = null;
  private openedAt = 0;
  private pointerDownInside = false;
  private pointerDownResetTimer: ReturnType<typeof setTimeout> | null = null;
  private hoverOpenTimer: ReturnType<typeof setTimeout> | null = null;
  private hoverCloseTimer: ReturnType<typeof setTimeout> | null = null;
  private leaveOrigin: Point | null = null;
  private leaveStartedAt = 0;
  private pendingHoverEntry: ManagedItem | null = null;
  private desktopMql: MediaQueryList | null = null;
  private headerResizeObserver: ResizeObserver | null = null;
  private abortController: AbortController = new AbortController();

  constructor(root: HTMLElement) {
    this.root = root;
    this.id = root.getAttribute('data-mega-menu') || root.id || '';
    this.defaultAlign = root.getAttribute('data-align') === 'trigger' ? 'trigger' : 'container';
    this.openOnHover = root.getAttribute('data-open-on-hover') !== 'false';
    const parsedOpen = Number(root.getAttribute('data-hover-open-delay'));
    const parsedClose = Number(root.getAttribute('data-hover-close-delay'));
    this.hoverOpenDelay = Number.isFinite(parsedOpen) && parsedOpen >= 0 ? parsedOpen : 100;
    this.hoverCloseDelay = Number.isFinite(parsedClose) && parsedClose >= 0 ? parsedClose : 220;

    (root as unknown as { __megaMenuController?: MegaMenuController }).__megaMenuController = this;
    liveControllers.add(this);
    this.init();
  }

  get isDestroyed(): boolean {
    return this.abortController.signal.aborted;
  }

  get abortSignal(): AbortSignal {
    return this.abortController.signal;
  }

  get currentMode(): 'desktop' | 'mobile' {
    return this.mode;
  }

  get activePanelValue(): string | null {
    return this.openItem?.value ?? null;
  }

  private init(): void {
    this.drawer = this.root.querySelector<HTMLDetailsElement>(':scope > [data-mega-drawer]');
    this.mobileToggle = this.root.querySelector<HTMLElement>('[data-mega-mobile-toggle]');
    this.mobileClose = this.root.querySelector<HTMLButtonElement>('[data-mega-mobile-close]');
    this.listEl = this.root.querySelector<HTMLElement>('[data-mega-list]');

    if (!this.listEl) return;

    const itemNodes = Array.from(this.listEl.querySelectorAll<HTMLElement>(':scope > [data-mega-item]'));
    for (const itemEl of itemNodes) {
      const value = itemEl.getAttribute('data-mega-item') || '';
      if (!value) continue;
      const trigger =
        Array.from(itemEl.querySelectorAll<HTMLButtonElement>('[data-mega-trigger]')).find(
          (el) => el.getAttribute('data-mega-trigger') === value,
        ) ?? null;
      const disclosure =
        Array.from(itemEl.children).find(
          (el): el is HTMLDetailsElement =>
            el.tagName === 'DETAILS' && el.getAttribute('data-mega-disclosure') === value,
        ) ?? null;
      const summary =
        disclosure
          ? (Array.from(disclosure.children).find((el) =>
              el.hasAttribute('data-mega-summary'),
            ) as HTMLElement | undefined) ?? null
          : null;
      const panel =
        Array.from(itemEl.querySelectorAll<PopoverElement>('[data-mega-panel]')).find(
          (el) => el.getAttribute('data-mega-panel') === value,
        ) ?? null;
      if (!trigger || !disclosure || !summary || !panel) continue;
      const alignAttr = itemEl.getAttribute('data-mega-align');
      const align: MegaMenuAlign = alignAttr === 'trigger' || alignAttr === 'container' ? alignAttr : this.defaultAlign;
      this.items.push({
        value,
        itemEl,
        trigger,
        disclosure,
        summary,
        panel,
        align,
        pendingOpenReason: null,
      });
    }

    const signal = this.abortController.signal;
    this.root.setAttribute('data-mega-menu-enhanced', 'true');

    // Synchronize mobile drawer aria-expanded and Escape / close button
    if (this.drawer && this.mobileToggle) {
      const syncDrawer = () => {
        if (!this.drawer || !this.mobileToggle) return;
        this.mobileToggle.setAttribute('aria-expanded', String(this.drawer.open));
      };
      this.drawer.addEventListener('toggle', syncDrawer, { signal });
      syncDrawer();
    }

    if (this.mobileClose && this.drawer) {
      this.mobileClose.addEventListener(
        'click',
        () => {
          if (!this.drawer) return;
          this.drawer.open = false;
          this.mobileToggle?.focus();
        },
        { signal },
      );
    }

    // Bind item listeners
    for (const entry of this.items) {
      this.bindItem(entry, signal);
    }

    // Top-level keyboard navigation (ArrowRight/Left/Home/End/Escape)
    this.root.addEventListener('keydown', (e) => this.handleRootKeyDown(e), { signal });

    // Close panels when clicking any link inside the menu (e.g. hash links, hybrid links, or ClientRouter nav)
    this.root.addEventListener(
      'click',
      (e) => {
        const target = e.target as HTMLElement | null;
        const anchor = target?.closest?.('a[href]');
        if (!anchor) return;
        if (this.mode === 'desktop' && this.openItem) {
          this.closePanel(this.openItem, { restoreFocus: false });
        } else if (this.mode === 'mobile' && this.drawer?.open) {
          this.drawer.open = false;
        }
      },
      { signal },
    );

    // Document-level listeners for fallback outside-click, Escape, and safe-triangle tracking
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerdown', (e) => this.handleDocumentPointerDown(e), { signal });
      document.addEventListener('pointermove', (e) => this.handleDocumentPointerMove(e), { signal });
      document.addEventListener('keydown', (e) => this.handleDocumentKeyDown(e), { signal });
    }

    // Reposition open panel on resize/scroll/sticky-header compact transitions and handle BFCache restore
    if (typeof window !== 'undefined') {
      const reposition = () => {
        if (this.mode === 'desktop' && this.openItem) {
          this.positionPanel(this.openItem);
        }
      };
      const onScroll = () => {
        if (this.mode !== 'desktop' || !this.openItem) return;
        const rect = this.openItem.trigger.getBoundingClientRect();
        const vh = window.innerHeight || 0;
        if (vh > 0 && (rect.bottom <= 0 || rect.top >= vh)) {
          this.closePanel(this.openItem, { restoreFocus: false });
          return;
        }
        this.positionPanel(this.openItem);
      };
      window.addEventListener('resize', reposition, { signal, passive: true });
      window.addEventListener('scroll', onScroll, { signal, passive: true });

      const headerEl = this.root.closest<HTMLElement>('[data-sticky-header], header, .site-nav') ?? this.root;
      headerEl.addEventListener('transitionend', reposition, { signal });
      if (typeof ResizeObserver === 'function') {
        try {
          this.headerResizeObserver = new ResizeObserver(() => reposition());
          this.headerResizeObserver.observe(headerEl);
        } catch {
          this.headerResizeObserver = null;
        }
      }
      window.addEventListener(
        'pageshow',
        (event) => {
          if ((event as PageTransitionEvent).persisted) {
            this.closeAll({ restoreFocus: false });
            this.syncModeFromMedia();
          }
        },
        { signal },
      );

      if (typeof window.matchMedia === 'function') {
        this.desktopMql = window.matchMedia(DESKTOP_MEDIA_QUERY);
        const onMediaChange = () => this.syncModeFromMedia();
        if (typeof this.desktopMql.addEventListener === 'function') {
          this.desktopMql.addEventListener('change', onMediaChange, { signal });
        }
      }
    }

    this.syncModeFromMedia();
  }

  private isFineHoverPointer(): boolean {
    if (!this.openOnHover) return false;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    try {
      return window.matchMedia(FINE_HOVER_MEDIA_QUERY).matches;
    } catch {
      return true;
    }
  }

  private bindItem(entry: ManagedItem, signal: AbortSignal): void {
    const { itemEl, trigger, disclosure, summary, panel } = entry;

    // Mobile disclosure aria-expanded sync
    const syncDisclosure = () => {
      summary.setAttribute('aria-expanded', String(disclosure.open));
    };
    disclosure.addEventListener('toggle', syncDisclosure, { signal });
    syncDisclosure();

    // Desktop native popover beforetoggle (synchronous) & toggle (async) sync
    panel.addEventListener(
      'beforetoggle',
      (e) => {
        const te = e as PopoverToggleEvent;
        if (this.mode !== 'desktop') return;
        if (te.newState === 'open') {
          this.positionPanel(entry);
          this.applyOpenState(entry, true);
        } else if (te.newState === 'closed') {
          this.applyOpenState(entry, false);
        }
      },
      { signal },
    );

    panel.addEventListener(
      'toggle',
      (e) => {
        const te = e as PopoverToggleEvent;
        if (this.mode !== 'desktop') return;
        const isOpen = te.newState === 'open';
        this.applyOpenState(entry, isOpen);
        if (isOpen) {
          // Second pass once the popover is laid out in the Top Layer so measured width clamps accurately.
          this.positionPanel(entry);
        }
      },
      { signal },
    );

    // Trigger click handling
    trigger.addEventListener(
      'click',
      (e) => {
        if (this.mode !== 'desktop') return;
        this.clearHoverTimers();
        const currentlyOpen = this.openItem === entry && isPopoverOpen(panel);

        // If hover just opened this panel moments before the user clicked the trigger,
        // keep it open and promote it to a deliberate click-open instead of snapping shut.
        if (
          currentlyOpen &&
          this.openedBy === 'hover' &&
          Date.now() - this.openedAt < HOVER_CLICK_PROMOTE_MS
        ) {
          e.preventDefault();
          this.openedBy = 'click';
          return;
        }

        if (supportsNativePopover(panel) && trigger.hasAttribute('popovertarget')) {
          entry.pendingOpenReason = e.detail === 0 ? 'keyboard' : 'click';
          // Let native popovertarget toggle cleanly (avoids light-dismiss-then-reopen race).
          return;
        }

        // Non-popover fallback
        e.preventDefault();
        if (currentlyOpen) {
          this.closePanel(entry, { restoreFocus: false });
        } else {
          this.openPanel(entry, e.detail === 0 ? 'keyboard' : 'click');
        }
      },
      { signal },
    );

    // Track pointerdown/mousedown inside panel/trigger across the full event turn
    // (macrotask reset runs after mousedown + focusout, unlike a microtask which resets too early)
    const markPointerInside = () => {
      this.pointerDownInside = true;
      if (this.pointerDownResetTimer !== null) {
        clearTimeout(this.pointerDownResetTimer);
      }
      this.pointerDownResetTimer = setTimeout(() => {
        this.pointerDownResetTimer = null;
        this.pointerDownInside = false;
      }, 0);
    };
    panel.addEventListener('pointerdown', markPointerInside, { signal });
    panel.addEventListener('mousedown', markPointerInside, { signal });
    trigger.addEventListener('pointerdown', markPointerInside, { signal });
    trigger.addEventListener('mousedown', markPointerInside, { signal });

    // Cancel pending hover-close when keyboard focus enters the open panel (WCAG 1.4.13)
    panel.addEventListener(
      'focusin',
      () => {
        if (this.mode === 'desktop' && this.openItem === entry) {
          this.clearHoverCloseTimer();
          this.leaveOrigin = null;
          this.pendingHoverEntry = null;
        }
      },
      { signal },
    );

    // Focus-leave dismissal: closing when Tab/Shift+Tab moves focus outside this item + panel
    itemEl.addEventListener(
      'focusout',
      (e) => {
        if (this.mode !== 'desktop' || this.openItem !== entry) return;
        const related = (e as FocusEvent).relatedTarget as Node | null;
        if (related && (itemEl.contains(related) || panel.contains(related))) {
          return;
        }
        if (this.pointerDownInside) return;
        if (related) {
          this.closePanel(entry, { restoreFocus: false });
          return;
        }
        // relatedTarget === null (e.g. tabbing out of document): verify asynchronously
        queueMicrotask(() => {
          if (this.isDestroyed || this.mode !== 'desktop' || this.openItem !== entry) return;
          const active = typeof document !== 'undefined' ? document.activeElement : null;
          if (!active || (!itemEl.contains(active) && !panel.contains(active))) {
            this.closePanel(entry, { restoreFocus: false });
          }
        });
      },
      { signal },
    );

    // Hover open/close (strictly mouse-only; touch/pen are ignored)
    trigger.addEventListener(
      'pointerenter',
      (e) => {
        if (this.mode !== 'desktop') return;
        if ((e as PointerEvent).pointerType !== 'mouse') return;
        if (!this.isFineHoverPointer()) return;
        this.handleTriggerPointerEnter(entry, e as PointerEvent);
      },
      { signal },
    );

    trigger.addEventListener(
      'pointerleave',
      (e) => {
        if (this.mode !== 'desktop') return;
        if ((e as PointerEvent).pointerType !== 'mouse') return;
        if (!this.isFineHoverPointer()) return;
        this.handleTriggerPointerLeave(entry, e as PointerEvent);
      },
      { signal },
    );

    panel.addEventListener(
      'pointerenter',
      (e) => {
        if (this.mode !== 'desktop') return;
        if ((e as PointerEvent).pointerType !== 'mouse') return;
        if (this.openItem === entry) {
          this.clearHoverCloseTimer();
          this.leaveOrigin = null;
          this.pendingHoverEntry = null;
        }
      },
      { signal },
    );

    panel.addEventListener(
      'pointerleave',
      (e) => {
        if (this.mode !== 'desktop') return;
        if ((e as PointerEvent).pointerType !== 'mouse') return;
        if (!this.isFineHoverPointer()) return;
        if (this.openItem !== entry || this.openedBy !== 'hover') return;
        if (this.isFocusInsidePanel(entry)) return;
        const related = (e as PointerEvent).relatedTarget as Node | null;
        if (related && (trigger.contains(related) || panel.contains(related))) return;
        this.scheduleHoverClose(entry);
      },
      { signal },
    );
  }

  private isFocusInsidePanel(entry: ManagedItem): boolean {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    return Boolean(active && entry.panel.contains(active));
  }

  private handleTriggerPointerEnter(entry: ManagedItem, event: PointerEvent): void {
    this.clearHoverOpenTimer();

    if (this.openItem === entry) {
      this.clearHoverCloseTimer();
      this.leaveOrigin = null;
      this.pendingHoverEntry = null;
      return;
    }

    // Do not let passive mouse hover hijack a panel explicitly opened by click or keyboard
    // or a hover panel that currently owns keyboard focus inside it.
    if (this.openItem && (this.openedBy !== 'hover' || this.isFocusInsidePanel(this.openItem))) {
      return;
    }

    // If another panel is open and the cursor is still moving inside its safe triangle,
    // defer switching so diagonal movement toward the open submenu does not flicker.
    if (this.openItem && this.leaveOrigin) {
      const openRect = this.openItem.panel.getBoundingClientRect();
      const withinBudget = Date.now() - this.leaveStartedAt < SAFE_TRIANGLE_MAX_MS;
      if (
        withinBudget &&
        isPointInSafeTriangle({ x: event.clientX, y: event.clientY }, this.leaveOrigin, openRect)
      ) {
        this.pendingHoverEntry = entry;
        return;
      }
    }

    this.clearHoverCloseTimer();
    this.leaveOrigin = null;
    this.pendingHoverEntry = null;

    // Switching horizontally between top-level panels feels crisp when already open.
    const delay = this.openItem ? Math.min(this.hoverOpenDelay, 40) : this.hoverOpenDelay;
    if (delay === 0) {
      this.openPanel(entry, 'hover');
      return;
    }
    this.hoverOpenTimer = setTimeout(() => {
      this.hoverOpenTimer = null;
      if (!this.isDestroyed && this.mode === 'desktop') {
        if (this.openItem && (this.openedBy !== 'hover' || this.isFocusInsidePanel(this.openItem))) {
          return;
        }
        this.openPanel(entry, 'hover');
      }
    }, delay);
  }

  private handleTriggerPointerLeave(entry: ManagedItem, event: PointerEvent): void {
    this.clearHoverOpenTimer();
    if (this.pendingHoverEntry === entry) {
      this.pendingHoverEntry = null;
    }

    if (this.openItem !== entry || this.openedBy !== 'hover') return;
    if (this.isFocusInsidePanel(entry)) return;

    const related = event.relatedTarget as Node | null;
    if (related && entry.panel.contains(related)) {
      this.leaveOrigin = null;
      return;
    }

    this.leaveOrigin = { x: event.clientX, y: event.clientY };
    this.leaveStartedAt = Date.now();
    this.scheduleHoverClose(entry);
  }

  private handleDocumentPointerMove(event: PointerEvent): void {
    if (this.mode !== 'desktop' || !this.openItem || !this.leaveOrigin) return;
    if (this.openedBy !== 'hover') {
      this.leaveOrigin = null;
      this.pendingHoverEntry = null;
      return;
    }
    if (event.pointerType !== 'mouse') return;

    const openEntry = this.openItem;
    const target = event.target as Node | null;
    if (target && (openEntry.panel.contains(target) || openEntry.trigger.contains(target))) {
      this.clearHoverCloseTimer();
      this.leaveOrigin = null;
      this.pendingHoverEntry = null;
      return;
    }

    const panelRect = openEntry.panel.getBoundingClientRect();
    const elapsed = Date.now() - this.leaveStartedAt;
    const remainingBudget = SAFE_TRIANGLE_MAX_MS - elapsed;
    const inTriangle =
      remainingBudget > 0 &&
      isPointInSafeTriangle({ x: event.clientX, y: event.clientY }, this.leaveOrigin, panelRect);

    if (inTriangle) {
      // Keep the current panel alive while actively aiming toward it, bounded by SAFE_TRIANGLE_MAX_MS.
      this.scheduleHoverClose(openEntry, Math.max(40, Math.min(this.hoverCloseDelay, remainingBudget)));
      return;
    }

    // Pointer left the safe triangle (or exceeded the grace budget).
    this.leaveOrigin = null;
    if (this.pendingHoverEntry) {
      const next = this.pendingHoverEntry;
      this.pendingHoverEntry = null;
      this.clearHoverCloseTimer();
      this.openPanel(next, 'hover');
    } else if (!this.hoverCloseTimer) {
      this.scheduleHoverClose(openEntry);
    }
  }

  private scheduleHoverClose(entry: ManagedItem, delayMs: number = this.hoverCloseDelay): void {
    this.clearHoverCloseTimer();
    this.hoverCloseTimer = setTimeout(() => {
      this.hoverCloseTimer = null;
      if (this.isDestroyed || this.mode !== 'desktop' || this.openItem !== entry) return;
      if (this.openedBy !== 'hover' || this.isFocusInsidePanel(entry)) return;
      this.leaveOrigin = null;
      if (this.pendingHoverEntry) {
        const next = this.pendingHoverEntry;
        this.pendingHoverEntry = null;
        this.openPanel(next, 'hover');
      } else {
        this.closePanel(entry, { restoreFocus: false });
      }
    }, delayMs);
  }

  private clearHoverOpenTimer(): void {
    if (this.hoverOpenTimer !== null) {
      clearTimeout(this.hoverOpenTimer);
      this.hoverOpenTimer = null;
    }
  }

  private clearHoverCloseTimer(): void {
    if (this.hoverCloseTimer !== null) {
      clearTimeout(this.hoverCloseTimer);
      this.hoverCloseTimer = null;
    }
  }

  private clearHoverTimers(): void {
    this.clearHoverOpenTimer();
    this.clearHoverCloseTimer();
    this.leaveOrigin = null;
    this.pendingHoverEntry = null;
  }

  private handleDocumentPointerDown(event: Event): void {
    if (this.mode !== 'desktop' || !this.openItem) return;
    // Native popover="auto" handles outside light-dismiss itself.
    if (supportsNativePopover(this.openItem.panel)) return;
    const target = event.target as Node | null;
    if (target && (this.openItem.itemEl.contains(target) || this.openItem.panel.contains(target))) {
      return;
    }
    this.closePanel(this.openItem, { restoreFocus: false });
  }

  private handleDocumentKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (this.mode !== 'desktop') return;
    if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
      try {
        if (document.querySelector('dialog:modal')) return;
      } catch {
        if (document.querySelector('dialog[open]')) return;
      }
    }
    const entry = this.openItem ?? this.items.find((item) => isPopoverOpen(item.panel)) ?? null;
    if (!entry) return;
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const focusWasInside = Boolean(
      active && (entry.itemEl.contains(active) || entry.panel.contains(active)),
    );
    event.preventDefault();
    this.closePanel(entry, { restoreFocus: focusWasInside });
  }

  private handleRootKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      if (this.mode === 'mobile') {
        this.handleMobileEscape(event);
      }
      return;
    }

    if (this.mode !== 'desktop') return;

    const target = event.target as HTMLElement | null;
    if (!target) return;

    // ArrowDown from an open trigger moves focus to the first focusable item in its panel.
    if (event.key === 'ArrowDown') {
      const entry = this.items.find((item) => item.trigger === target);
      if (entry && (this.openItem === entry || isPopoverOpen(entry.panel))) {
        const firstFocusable = entry.panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
        if (firstFocusable) {
          event.preventDefault();
          firstFocusable.focus();
        }
      }
      return;
    }

    // Horizontal top-level arrow/Home/End convenience navigation (never alters Tab sequence).
    const topControls = this.getTopLevelControls();
    const index = topControls.indexOf(target);
    if (index === -1) return;

    const isRtl = this.getDirection() === 'rtl';
    const nextKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const prevKey = isRtl ? 'ArrowRight' : 'ArrowLeft';

    let nextIndex: number | null = null;
    if (event.key === nextKey) {
      nextIndex = (index + 1) % topControls.length;
    } else if (event.key === prevKey) {
      nextIndex = (index - 1 + topControls.length) % topControls.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = topControls.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      topControls[nextIndex]?.focus();
    }
  }

  private handleMobileEscape(event: KeyboardEvent): void {
    if (event.defaultPrevented || !this.drawer?.open) return;
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    // If focus is inside an open nested disclosure, close it first and return focus to its summary.
    for (const entry of this.items) {
      if (entry.disclosure.open && active && entry.disclosure.contains(active)) {
        event.preventDefault();
        entry.disclosure.open = false;
        entry.summary.focus();
        return;
      }
    }
    event.preventDefault();
    this.drawer.open = false;
    this.mobileToggle?.focus();
  }

  private getTopLevelControls(): HTMLElement[] {
    if (!this.listEl) return [];
    const controls: HTMLElement[] = [];
    const listItems = Array.from(this.listEl.querySelectorAll<HTMLElement>(':scope > [data-mega-item]'));
    for (const li of listItems) {
      const directLink = li.querySelector<HTMLElement>(':scope > a.mega-menu__link, :scope > .mega-menu__hybrid-bar > a.mega-menu__link');
      if (directLink && isElementVisible(directLink)) controls.push(directLink);
      const trigger = li.querySelector<HTMLElement>(':scope > [data-mega-trigger], :scope > .mega-menu__hybrid-bar > [data-mega-trigger]');
      if (trigger && isElementVisible(trigger)) controls.push(trigger);
    }
    return controls;
  }

  private getDirection(): 'ltr' | 'rtl' {
    try {
      if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
        if (window.getComputedStyle(this.root).direction === 'rtl') return 'rtl';
      }
    } catch {
      // Ignore computed-style errors in minimal environments
    }
    const dirAttr = this.root.closest('[dir]')?.getAttribute('dir')?.toLowerCase();
    return dirAttr === 'rtl' ? 'rtl' : 'ltr';
  }

  syncModeFromMedia(): void {
    const isDesktop = this.desktopMql ? this.desktopMql.matches : false;
    this.setMode(isDesktop ? 'desktop' : 'mobile');
  }

  setMode(nextMode: 'desktop' | 'mobile'): void {
    const previousMode = this.mode;
    this.mode = nextMode;
    this.root.setAttribute('data-mega-menu-mode', nextMode);
    this.clearHoverTimers();

    if (nextMode === 'desktop') {
      if (this.drawer) this.drawer.open = true;
      if (this.mobileClose) this.mobileClose.hidden = true;

      for (const entry of this.items) {
        entry.disclosure.open = false;
        entry.disclosure.hidden = true;
        entry.trigger.hidden = false;
        entry.trigger.setAttribute('aria-expanded', 'false');

        // Move panel out of <details> into the <li> immediately after trigger/bar so DOM Tab order follows trigger -> panel.
        if (entry.panel.parentElement !== entry.itemEl) {
          entry.itemEl.insertBefore(entry.panel, entry.disclosure);
        }

        if (supportsNativePopover(entry.panel)) {
          entry.panel.setAttribute('popover', 'auto');
          entry.panel.hidden = false;
          entry.trigger.setAttribute('popovertarget', entry.panel.id);
          entry.trigger.setAttribute('popovertargetaction', 'toggle');
        } else {
          entry.panel.removeAttribute('popover');
          entry.panel.hidden = true;
          entry.trigger.removeAttribute('popovertarget');
          entry.trigger.removeAttribute('popovertargetaction');
        }
        entry.panel.removeAttribute('data-open');
      }
      this.openItem = null;
      this.openedBy = null;
    } else {
      // Transitioning to mobile: close desktop popovers and restore nested <details> disclosures.
      this.closeAll({ restoreFocus: false });

      if (this.mobileClose) this.mobileClose.hidden = false;

      for (const entry of this.items) {
        entry.trigger.hidden = true;
        entry.trigger.setAttribute('aria-expanded', 'false');
        entry.trigger.removeAttribute('popovertarget');
        entry.trigger.removeAttribute('popovertargetaction');

        entry.panel.removeAttribute('popover');
        entry.panel.removeAttribute('data-open');
        entry.panel.hidden = false;
        this.clearPanelPositionStyles(entry.panel);

        if (entry.panel.parentElement !== entry.disclosure) {
          entry.disclosure.appendChild(entry.panel);
        }

        entry.disclosure.hidden = false;
        entry.summary.setAttribute('aria-expanded', String(entry.disclosure.open));
      }

      if (this.drawer && previousMode === 'desktop') {
        this.drawer.open = false;
      }
    }
  }

  openPanel(entryOrValue: ManagedItem | string, reason: 'click' | 'hover' | 'keyboard' = 'click'): boolean {
    if (this.mode !== 'desktop') return false;
    const entry =
      typeof entryOrValue === 'string'
        ? this.items.find((item) => item.value === entryOrValue)
        : entryOrValue;
    if (!entry) return false;

    // Enforce mutual exclusivity within this menu and across sibling MegaMenu instances
    if (this.openItem && this.openItem !== entry) {
      this.closePanel(this.openItem, { restoreFocus: false });
    }
    for (const other of liveControllers) {
      if (other !== this && other.currentMode === 'desktop' && other.activePanelValue !== null) {
        other.closeAll({ restoreFocus: false });
      }
    }

    entry.pendingOpenReason = reason;
    this.positionPanel(entry);

    if (supportsNativePopover(entry.panel)) {
      if (!isPopoverOpen(entry.panel)) {
        try {
          entry.panel.showPopover!();
        } catch {
          // Ignore if already open or disconnected
        }
      }
      // In minimal DOM harnesses where showPopover doesn't fire toggle, apply state directly.
      if (this.openItem !== entry) {
        this.applyOpenState(entry, true);
      }
    } else {
      entry.panel.hidden = false;
      this.applyOpenState(entry, true);
    }

    this.positionPanel(entry);
    return true;
  }

  closePanel(
    entryOrValue: ManagedItem | string,
    options: { restoreFocus?: boolean } = {},
  ): boolean {
    const entry =
      typeof entryOrValue === 'string'
        ? this.items.find((item) => item.value === entryOrValue)
        : entryOrValue;
    if (!entry) return false;

    this.clearHoverTimers();

    if (supportsNativePopover(entry.panel)) {
      if (isPopoverOpen(entry.panel)) {
        try {
          entry.panel.hidePopover!();
        } catch {
          // Ignore if already closed or disconnected
        }
      }
      this.applyOpenState(entry, false);
    } else {
      entry.panel.hidden = true;
      this.applyOpenState(entry, false);
    }

    if (options.restoreFocus && isElementVisible(entry.trigger)) {
      entry.trigger.focus();
    }
    return true;
  }

  closeAll(options: { restoreFocus?: boolean } = {}): void {
    this.clearHoverTimers();
    const current = this.openItem;
    for (const entry of this.items) {
      if (this.mode === 'desktop') {
        if (supportsNativePopover(entry.panel) && isPopoverOpen(entry.panel)) {
          try {
            entry.panel.hidePopover!();
          } catch {
            // Ignore
          }
        } else if (!supportsNativePopover(entry.panel)) {
          entry.panel.hidden = true;
        }
        this.applyOpenState(entry, false);
      } else {
        entry.disclosure.open = false;
      }
    }
    if (this.mode === 'mobile' && this.drawer) {
      this.drawer.open = false;
    }
    if (options.restoreFocus && current && isElementVisible(current.trigger)) {
      current.trigger.focus();
    }
  }

  private applyOpenState(entry: ManagedItem, isOpen: boolean): void {
    if (isOpen) {
      const alreadyOpen = this.openItem === entry;
      // Ensure no stale sibling remains marked open
      for (const other of this.items) {
        if (other !== entry) {
          other.trigger.setAttribute('aria-expanded', 'false');
          other.panel.removeAttribute('data-open');
        }
      }
      entry.trigger.setAttribute('aria-expanded', 'true');
      entry.panel.setAttribute('data-open', 'true');
      this.openItem = entry;
      if (!alreadyOpen || entry.pendingOpenReason) {
        this.openedBy = entry.pendingOpenReason ?? this.openedBy ?? 'click';
        this.openedAt = Date.now();
      }
      entry.pendingOpenReason = null;
    } else {
      entry.trigger.setAttribute('aria-expanded', 'false');
      entry.panel.removeAttribute('data-open');
      entry.pendingOpenReason = null;
      if (this.openItem === entry) {
        this.openItem = null;
        this.openedBy = null;
      }
    }
  }

  private positionPanel(entry: ManagedItem): void {
    if (typeof window === 'undefined') return;
    const containerEl =
      this.root.closest<HTMLElement>('.site-nav, header, [data-sticky-header]') ?? this.root;
    const triggerRect = entry.trigger.getBoundingClientRect();
    const containerRect = containerEl.getBoundingClientRect();
    const listRect = this.listEl?.getBoundingClientRect();
    const panelRect = entry.panel.getBoundingClientRect();
    const panelWidth = entry.panel.offsetWidth > 0 ? entry.panel.offsetWidth : panelRect.width;
    const panelHeight = entry.panel.offsetHeight > 0 ? entry.panel.offsetHeight : panelRect.height;

    const pos = computePanelPosition({
      triggerRect,
      containerRect,
      listRect,
      panelWidth,
      panelHeight,
      viewportWidth: window.innerWidth || 1024,
      viewportHeight: window.innerHeight || 768,
      align: entry.align,
      dir: this.getDirection(),
    });

    entry.panel.setAttribute('data-placement', pos.placement);
    entry.panel.style.setProperty('--mega-menu-panel-top', `${pos.top}px`);
    entry.panel.style.setProperty('--mega-menu-panel-left', `${pos.left}px`);
    entry.panel.style.setProperty('--mega-menu-panel-max-width', `${pos.maxWidth}px`);
    entry.panel.style.setProperty('--mega-menu-panel-max-height', `${pos.maxHeight}px`);
    if (pos.inlineSize !== null) {
      entry.panel.style.setProperty('--mega-menu-panel-inline-size', `${pos.inlineSize}px`);
    } else {
      entry.panel.style.removeProperty('--mega-menu-panel-inline-size');
    }
  }

  private clearPanelPositionStyles(panel: HTMLElement): void {
    panel.removeAttribute('data-placement');
    panel.style.removeProperty('--mega-menu-panel-top');
    panel.style.removeProperty('--mega-menu-panel-left');
    panel.style.removeProperty('--mega-menu-panel-max-width');
    panel.style.removeProperty('--mega-menu-panel-max-height');
    panel.style.removeProperty('--mega-menu-panel-inline-size');
  }

  destroy(): void {
    this.closeAll({ restoreFocus: false });
    if (this.pointerDownResetTimer !== null) {
      clearTimeout(this.pointerDownResetTimer);
      this.pointerDownResetTimer = null;
    }
    if (this.headerResizeObserver) {
      this.headerResizeObserver.disconnect();
      this.headerResizeObserver = null;
    }
    this.abortController.abort();
    liveControllers.delete(this);
    activeControllers.delete(this.root);
    delete (this.root as unknown as { __megaMenuController?: MegaMenuController }).__megaMenuController;
  }
}

export function getMegaMenuController(root: HTMLElement): MegaMenuController | undefined {
  return (
    activeControllers.get(root) ||
    (root as unknown as { __megaMenuController?: MegaMenuController }).__megaMenuController
  );
}

export function purgeDisconnectedMegaMenus(): void {
  for (const controller of Array.from(liveControllers)) {
    if (!controller.root.isConnected) {
      controller.destroy();
    }
  }
}

export function teardownMegaMenus(preservePersisted = true, newDocument?: Document): void {
  for (const controller of Array.from(liveControllers)) {
    if (!controller.root.isConnected) {
      controller.destroy();
      continue;
    }
    const persistEl = controller.root.closest('[data-astro-transition-persist]');
    const persistKey = persistEl?.getAttribute('data-astro-transition-persist');
    const willSurvive =
      preservePersisted &&
      Boolean(persistKey) &&
      Boolean(newDocument?.querySelector(`[data-astro-transition-persist="${persistKey}"]`));

    if (willSurvive) {
      // Even when the header persists across a View Transition, close any open panel cleanly.
      controller.closeAll({ restoreFocus: false });
    } else {
      controller.destroy();
    }
  }
}

export function initMegaMenus(container: Document | HTMLElement = document): void {
  purgeDisconnectedMegaMenus();
  const roots = container.querySelectorAll<HTMLElement>('[data-mega-menu]');
  roots.forEach((root) => {
    const existing = activeControllers.get(root);
    if (existing) {
      if (existing.isDestroyed || !root.isConnected) {
        existing.destroy();
        const controller = new MegaMenuController(root);
        activeControllers.set(root, controller);
      }
    } else {
      const controller = new MegaMenuController(root);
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
      purgeDisconnectedMegaMenus();
    });
    const rootNode = document.documentElement || document.body;
    if (rootNode) {
      disconnectObserver.observe(rootNode, { childList: true, subtree: true });
    }
  } catch {
    // Ignore MutationObserver errors in minimal environments
  }
}

export function bindMegaMenuLifecycle(): void {
  if (typeof document === 'undefined' || lifecycleBound) return;
  lifecycleBound = true;

  document.addEventListener('astro:before-swap', (event) => {
    const newDoc = (event as unknown as { newDocument?: Document }).newDocument;
    teardownMegaMenus(true, newDoc);
  });

  document.addEventListener('astro:after-swap', () => {
    purgeDisconnectedMegaMenus();
    setupDisconnectObserver();
  });

  document.addEventListener('astro:page-load', () => {
    initMegaMenus(document);
    setupDisconnectObserver();
  });

  setupDisconnectObserver();
}
