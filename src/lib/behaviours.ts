export interface BehaviourContext {
	reducedMotion: boolean;
	signal: AbortSignal;
}

export type BehaviourCleanup = void | (() => void);
export type BehaviourHandler = (element: HTMLElement, context: BehaviourContext) => BehaviourCleanup;
export type BehaviourEntry = readonly [selector: string, handler: BehaviourHandler];

const mountedElements = new WeakMap<BehaviourHandler, WeakSet<Element>>();
const activeDocumentMounts = new WeakMap<Document, number>();

function isReducedMotion(): boolean {
	if (typeof document !== 'undefined' && document.documentElement?.dataset?.baselineReducedMotion === 'true') {
		return true;
	}
	if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
		return false;
	}
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function documentOf(root: ParentNode): Document | null {
	if (typeof Document !== 'undefined' && root instanceof Document) {
		return root;
	}
	if ('ownerDocument' in root && root.ownerDocument) {
		return root.ownerDocument;
	}
	if ('documentElement' in root && typeof (root as Document).querySelectorAll === 'function') {
		return root as Document;
	}
	return null;
}

function isElementTarget(node: Element): node is HTMLElement {
	if (typeof HTMLElement === 'undefined') {
		return typeof node === 'object' && node !== null;
	}
	return node instanceof HTMLElement;
}

/**
 * Mounts declarative progressive-enhancement behaviours onto matching elements inside `root`.
 * Deduplicates `(handler, element)` pairs across repeated calls until cleaned up, exposes an
 * `AbortSignal` and `reducedMotion` preference, and sets `data-behaviours-ready="true"` on the
 * owning `<html>` element while active.
 */
export function mountBehaviours(
	entries: readonly BehaviourEntry[],
	root: ParentNode | undefined = typeof document !== 'undefined' ? document : undefined,
): () => void {
	if (!root) {
		return () => {};
	}

	const reducedMotion = isReducedMotion();
	const controller = new AbortController();
	const cleanups: Array<() => void> = [];
	const bound: Array<{ set: WeakSet<Element>; element: HTMLElement }> = [];
	const doc = documentOf(root);

	if (doc?.documentElement?.dataset) {
		const count = activeDocumentMounts.get(doc) ?? 0;
		activeDocumentMounts.set(doc, count + 1);
		doc.documentElement.dataset.behavioursReady = 'true';
	}

	for (const [selector, handler] of entries) {
		let set = mountedElements.get(handler);
		if (!set) {
			set = new WeakSet<Element>();
			mountedElements.set(handler, set);
		}
		for (const node of root.querySelectorAll(selector)) {
			if (!isElementTarget(node) || set.has(node)) {
				continue;
			}
			set.add(node);
			try {
				const cleanup = handler(node, { reducedMotion, signal: controller.signal });
				bound.push({ set, element: node });
				if (typeof cleanup === 'function') {
					cleanups.push(cleanup);
				}
			} catch (error) {
				set.delete(node);
				if (typeof console !== 'undefined' && typeof console.error === 'function') {
					console.error('[behaviours] handler mount failed:', error);
				}
			}
		}
	}

	let cleaned = false;
	return () => {
		if (cleaned) {
			return;
		}
		cleaned = true;
		controller.abort();
		for (let index = cleanups.length - 1; index >= 0; index -= 1) {
			try {
				cleanups[index]();
			} catch (error) {
				if (typeof console !== 'undefined' && typeof console.error === 'function') {
					console.error('[behaviours] handler cleanup failed:', error);
				}
			}
		}
		for (const item of bound) {
			item.set.delete(item.element);
		}
		if (doc?.documentElement?.dataset) {
			const remaining = Math.max(0, (activeDocumentMounts.get(doc) ?? 1) - 1);
			if (remaining === 0) {
				activeDocumentMounts.delete(doc);
				delete doc.documentElement.dataset.behavioursReady;
			} else {
				activeDocumentMounts.set(doc, remaining);
			}
		}
	};
}

/**
 * Registers progressive-enhancement behaviours across initial document load, Astro View Transitions
 * (`astro:before-swap` / `astro:page-load`), and browser BFCache (`pagehide` / `pageshow`).
 * Returns a disposer that tears down active mounts and removes all lifecycle listeners.
 */
export function registerBehaviours(entries: readonly BehaviourEntry[]): () => void {
	if (typeof document === 'undefined') {
		return () => {};
	}

	let teardown: (() => void) | null = null;
	let disposed = false;

	const hasUnmountedMatch = () => {
		for (const [selector, handler] of entries) {
			const set = mountedElements.get(handler);
			for (const node of document.querySelectorAll(selector)) {
				if (isElementTarget(node) && (!set || !set.has(node))) {
					return true;
				}
			}
		}
		return false;
	};

	const mount = () => {
		if (disposed) {
			return;
		}
		if (teardown) {
			if (!hasUnmountedMatch()) {
				return;
			}
			const prevTeardown = teardown;
			const extraTeardown = mountBehaviours(entries, document);
			teardown = () => {
				extraTeardown();
				prevTeardown();
			};
			return;
		}
		teardown = mountBehaviours(entries, document);
	};

	const unmount = () => {
		if (!teardown) {
			return;
		}
		const fn = teardown;
		teardown = null;
		fn();
	};

	const onDomReady = () => mount();
	const onBeforeSwap = () => unmount();
	const onPageLoad = () => mount();
	const onBehavioursRefresh = () => {
		unmount();
		mount();
	};
	const onPageHide = () => unmount();
	const onPageShow = (event: Event) => {
		if ((event as PageTransitionEvent).persisted) {
			mount();
		}
	};
	let lastReducedMotion = isReducedMotion();
	const onReducedMotionChange = () => {
		const nextReducedMotion = isReducedMotion();
		if (nextReducedMotion === lastReducedMotion) {
			return;
		}
		lastReducedMotion = nextReducedMotion;
		unmount();
		mount();
	};
	const rmMedia =
		typeof window !== 'undefined' && typeof window.matchMedia === 'function'
			? window.matchMedia('(prefers-reduced-motion: reduce)')
			: null;

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
	} else {
		mount();
	}

	document.addEventListener('astro:before-swap', onBeforeSwap);
	document.addEventListener('astro:page-load', onPageLoad);
	document.addEventListener('baseline:behaviours-refresh', onBehavioursRefresh);
	if (typeof window !== 'undefined') {
		window.addEventListener('pagehide', onPageHide);
		window.addEventListener('pageshow', onPageShow);
		window.addEventListener('baseline:reduced-motion', onReducedMotionChange);
		rmMedia?.addEventListener?.('change', onReducedMotionChange);
	}

	return () => {
		if (disposed) {
			return;
		}
		disposed = true;
		document.removeEventListener('DOMContentLoaded', onDomReady);
		document.removeEventListener('astro:before-swap', onBeforeSwap);
		document.removeEventListener('astro:page-load', onPageLoad);
		document.removeEventListener('baseline:behaviours-refresh', onBehavioursRefresh);
		if (typeof window !== 'undefined') {
			window.removeEventListener('pagehide', onPageHide);
			window.removeEventListener('pageshow', onPageShow);
			window.removeEventListener('baseline:reduced-motion', onReducedMotionChange);
			rmMedia?.removeEventListener?.('change', onReducedMotionChange);
		}
		unmount();
	};
}
