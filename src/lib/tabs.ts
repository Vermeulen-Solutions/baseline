export interface TabDefinition {
  value: string;
  label: string;
  panelTabIndex?: 0 | -1;
}

export interface TabsProps {
  id: string;
  label: string;
  items: readonly TabDefinition[];
  defaultValue?: string;
  orientation?: 'horizontal' | 'vertical';
  activation?: 'automatic' | 'manual';
  syncKey?: string;
  persist?: boolean;
  urlParam?: string;
}

const syncRegistries = new Map<string, Set<TabsController>>();
const liveControllers = new Set<TabsController>();

export class TabsController {
  readonly root: HTMLElement;
  readonly id: string;
  readonly syncKey?: string;
  readonly persist?: boolean;
  readonly urlParam?: string;
  readonly orientation: 'horizontal' | 'vertical';
  readonly activation: 'automatic' | 'manual';

  private tabs: HTMLButtonElement[] = [];
  private panels: HTMLElement[] = [];
  private defaultValue: string = '';
  private selectedValue: string = '';
  private abortController: AbortController = new AbortController();

  constructor(root: HTMLElement) {
    this.root = root;
    this.id = root.getAttribute('data-tabs-id') || '';
    this.syncKey = root.getAttribute('data-sync-key') || undefined;
    this.persist = root.getAttribute('data-persist') === 'true';
    this.urlParam = root.getAttribute('data-url-param')?.trim() || undefined;
    this.orientation = (root.getAttribute('data-orientation') as 'vertical' | 'horizontal') || 'horizontal';
    this.activation = (root.getAttribute('data-activation') as 'manual' | 'automatic') || 'automatic';

    (root as unknown as { __tabsController?: TabsController }).__tabsController = this;
    liveControllers.add(this);
    this.init();
  }

  get isDestroyed(): boolean {
    return this.abortController.signal.aborted;
  }

  get abortSignal(): AbortSignal {
    return this.abortController.signal;
  }

  private init() {
    // Find direct tablist tabs and panels (avoid capturing nested tabs)
    const tablist = Array.from(this.root.children).find((child) =>
      child.getAttribute('data-tabs-list') !== null || child.classList.contains('tabs__list')
    ) || this.root.querySelector(`[data-tabs-list="${this.id}"]`);

    if (!tablist) return;

    this.tabs = Array.from(tablist.querySelectorAll<HTMLButtonElement>(`:scope > [role="tab"], :scope > button[data-tab-value]`));

    const panelsContainer = Array.from(this.root.children).find((child) =>
      child.getAttribute('data-tabs-panels') !== null || child.classList.contains('tabs__panels')
    ) || this.root;

    this.panels = Array.from(panelsContainer.querySelectorAll<HTMLElement>(`:scope > [data-tab-panel="${this.id}"], :scope > .tabs__panel[data-tab-value]`));

    if (this.tabs.length === 0) return;

    // Determine initial selection (URL param wins over localStorage so shared links open the linked tab)
    this.defaultValue = this.root.getAttribute('data-default-value') || this.tabs[0].getAttribute('data-tab-value') || '';
    let initialValue = this.defaultValue;

    const urlValue = this.readUrlParam();
    if (urlValue && this.tabs.some((t) => t.getAttribute('data-tab-value') === urlValue)) {
      initialValue = urlValue;
    } else if (this.persist && this.syncKey) {
      try {
        const saved = localStorage.getItem(`baseline:tabs:${this.syncKey}`);
        if (saved && this.tabs.some((t) => t.getAttribute('data-tab-value') === saved)) {
          initialValue = saved;
        }
      } catch {
        // Ignore storage error
      }
    }

    // Register in sync registry
    if (this.syncKey) {
      if (!syncRegistries.has(this.syncKey)) {
        syncRegistries.set(this.syncKey, new Set());
      }
      syncRegistries.get(this.syncKey)!.add(this);
    }

    // Progressive enhancement: mark root as enhanced
    this.root.setAttribute('data-tabs-enhanced', 'true');

    // Attach listeners
    const signal = this.abortController.signal;

    this.tabs.forEach((tab, index) => {
      tab.addEventListener(
        'click',
        (e) => {
          e.preventDefault();
          const val = tab.getAttribute('data-tab-value');
          if (val) this.select(val, { sync: true, focus: true });
        },
        { signal }
      );

      tab.addEventListener(
        'keydown',
        (e) => this.handleKeyDown(e, index),
        { signal }
      );
    });

    if (this.urlParam && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener(
        'popstate',
        () => {
          const next = this.readUrlParam();
          const target = next && this.tabs.some((t) => t.getAttribute('data-tab-value') === next)
            ? next
            : this.defaultValue;
          if (target && target !== this.selectedValue) {
            this.select(target, { sync: false, focus: false, updateUrl: false });
          }
        },
        { signal }
      );
    }

    // Apply initial selection without mutating the incoming URL
    this.select(initialValue, { sync: false, focus: false, updateUrl: false });
  }

  private readUrlParam(): string | null {
    if (!this.urlParam || typeof window === 'undefined' || !window.location?.search) return null;
    try {
      return new URLSearchParams(window.location.search).get(this.urlParam);
    } catch {
      return null;
    }
  }

  private writeUrlParam(value: string) {
    if (!this.urlParam || typeof window === 'undefined' || !window.location?.href || !window.history?.replaceState) return;
    try {
      const url = new URL(window.location.href);
      const current = url.pathname + url.search + url.hash;
      if (value === this.defaultValue) {
        url.searchParams.delete(this.urlParam);
      } else {
        url.searchParams.set(this.urlParam, value);
      }
      const next = url.pathname + url.search + url.hash;
      if (next !== current) {
        window.history.replaceState(window.history.state, '', next);
      }
    } catch {
      // Ignore history/URL error in restricted environments
    }
  }

  private handleKeyDown(e: KeyboardEvent, index: number) {
    const isHorizontal = this.orientation === 'horizontal';
    const nextKey = isHorizontal ? 'ArrowRight' : 'ArrowDown';
    const prevKey = isHorizontal ? 'ArrowLeft' : 'ArrowUp';

    let targetIndex: number | null = null;

    if (e.key === nextKey) {
      targetIndex = (index + 1) % this.tabs.length;
    } else if (e.key === prevKey) {
      targetIndex = (index - 1 + this.tabs.length) % this.tabs.length;
    } else if (e.key === 'Home') {
      targetIndex = 0;
    } else if (e.key === 'End') {
      targetIndex = this.tabs.length - 1;
    } else if (this.activation === 'manual' && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      const val = this.tabs[index].getAttribute('data-tab-value');
      if (val) this.select(val, { sync: true, focus: true });
      return;
    }

    if (targetIndex !== null) {
      e.preventDefault();
      const targetTab = this.tabs[targetIndex];
      const val = targetTab.getAttribute('data-tab-value');
      if (val) {
        if (this.activation === 'automatic') {
          this.select(val, { sync: true, focus: true });
        } else {
          // In manual activation, arrow keys move focus without selecting
          this.tabs.forEach((t) => t.setAttribute('tabindex', '-1'));
          targetTab.setAttribute('tabindex', '0');
          targetTab.focus();
        }
      }
    }
  }

  select(value: string, options: { sync?: boolean; focus?: boolean; updateUrl?: boolean } = {}) {
    const { sync = true, focus = false, updateUrl = true } = options;
    const matchedTab = this.tabs.find((t) => t.getAttribute('data-tab-value') === value);
    if (!matchedTab) return;

    this.selectedValue = value;

    // Update tabs
    this.tabs.forEach((tab) => {
      const isSelected = tab === matchedTab;
      tab.setAttribute('aria-selected', String(isSelected));
      tab.setAttribute('tabindex', isSelected ? '0' : '-1');
      if (isSelected && focus) {
        tab.focus();
      }
    });

    // Update panels
    this.panels.forEach((panel) => {
      const isMatch = panel.getAttribute('data-tab-value') === value;
      if (isMatch) {
        panel.removeAttribute('hidden');
      } else {
        panel.setAttribute('hidden', '');
      }
    });

    // Handle persistence
    if (this.persist && this.syncKey) {
      try {
        localStorage.setItem(`baseline:tabs:${this.syncKey}`, value);
      } catch {
        // Ignore storage error
      }
    }

    if (updateUrl) {
      this.writeUrlParam(value);
    }

    // Synchronize peer tabs with the same syncKey without stealing focus
    if (sync && this.syncKey) {
      const peers = syncRegistries.get(this.syncKey);
      if (peers) {
        for (const peer of Array.from(peers)) {
          if (!peer.root.isConnected || peer.isDestroyed) {
            peer.destroy();
          } else if (peer !== this && peer.selectedValue !== value) {
            peer.select(value, { sync: false, focus: false, updateUrl: false });
          }
        }
      }
    }
  }

  destroy() {
    this.abortController.abort();
    liveControllers.delete(this);
    activeControllers.delete(this.root);
    delete (this.root as unknown as { __tabsController?: TabsController }).__tabsController;
    if (this.syncKey && syncRegistries.has(this.syncKey)) {
      const set = syncRegistries.get(this.syncKey)!;
      set.delete(this);
      if (set.size === 0) {
        syncRegistries.delete(this.syncKey);
      }
    }
  }
}

const activeControllers = new WeakMap<HTMLElement, TabsController>();

/**
 * Retrieves the TabsController instance associated with a tab root element.
 */
export function getTabsController(root: HTMLElement): TabsController | undefined {
  return activeControllers.get(root) || (root as unknown as { __tabsController?: TabsController }).__tabsController;
}

/**
 * Destroys any registered controller whose root element is no longer connected to the DOM.
 */
export function purgeDisconnectedTabs(): void {
  for (const controller of Array.from(liveControllers)) {
    if (!controller.root.isConnected) {
      controller.destroy();
    }
  }
}

/**
 * Teardown all registered tabs controllers, preserving persisted elements only if
 * a matching counterpart exists in the destination document.
 */
export function teardownTabs(preservePersisted = true, newDocument?: Document) {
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

    if (!willSurvive) {
      controller.destroy();
    }
  }
}

/**
 * Returns number of active controllers registered for a given syncKey.
 */
export function getActiveSyncCount(syncKey: string): number {
  purgeDisconnectedTabs();
  return syncRegistries.get(syncKey)?.size ?? 0;
}

/**
 * Scans and initializes all tabs within a given container.
 */
export function initTabs(container: Document | HTMLElement = document) {
  purgeDisconnectedTabs();
  const elements = container.querySelectorAll<HTMLElement>('[data-tabs-id]');
  elements.forEach((el) => {
    const existing = activeControllers.get(el);
    if (existing) {
      if (existing.isDestroyed || !el.isConnected) {
        existing.destroy();
        const controller = new TabsController(el);
        activeControllers.set(el, controller);
      }
    } else {
      const controller = new TabsController(el);
      activeControllers.set(el, controller);
    }
  });
}

let disconnectObserver: MutationObserver | null = null;

function setupDisconnectObserver() {
  try {
    if (disconnectObserver) {
      disconnectObserver.disconnect();
    }
    disconnectObserver = new MutationObserver(() => {
      purgeDisconnectedTabs();
    });
    const rootNode = document.documentElement || document.body;
    if (rootNode) {
      disconnectObserver.observe(rootNode, { childList: true, subtree: true });
    }
  } catch {}
}

// Lifecycle hooks for Astro ClientRouter navigation and DOM reconciliation
if (typeof document !== 'undefined') {
  document.addEventListener('astro:before-swap', (event) => {
    const newDoc = (event as unknown as { newDocument?: Document }).newDocument;
    teardownTabs(true, newDoc);
  });

  document.addEventListener('astro:after-swap', () => {
    purgeDisconnectedTabs();
    setupDisconnectObserver();
  });

  document.addEventListener('astro:page-load', () => {
    setupDisconnectObserver();
  });

  setupDisconnectObserver();
}
