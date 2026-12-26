import test from 'node:test';
import assert from 'node:assert/strict';
import { mountBehaviours, registerBehaviours } from '../src/lib/behaviours.ts';

function createFakeEnvironment({ readyState = 'complete', reducedMotion = false } = {}) {
  const docTarget = new EventTarget();
  const winTarget = new EventTarget();
  const dataset = {};
  const elements = new Map();

  const makeElement = (id) => ({ id, dataset: {} });

  const documentMock = {
    readyState,
    documentElement: { dataset },
    ownerDocument: null,
    querySelectorAll(selector) {
      return elements.get(selector) ?? [];
    },
    addEventListener: docTarget.addEventListener.bind(docTarget),
    removeEventListener: docTarget.removeEventListener.bind(docTarget),
    dispatchEvent: docTarget.dispatchEvent.bind(docTarget),
  };

  const windowMock = {
    matchMedia(query) {
      return {
        media: query,
        matches: query === '(prefers-reduced-motion: reduce)' ? reducedMotion : false,
      };
    },
    addEventListener: winTarget.addEventListener.bind(winTarget),
    removeEventListener: winTarget.removeEventListener.bind(winTarget),
    dispatchEvent: winTarget.dispatchEvent.bind(winTarget),
  };

  return {
    documentMock,
    windowMock,
    makeElement,
    setElements(selector, list) {
      elements.set(selector, list);
    },
    withGlobals(fn) {
      const prevDoc = globalThis.document;
      const prevWin = globalThis.window;
      const prevHtmlElement = globalThis.HTMLElement;
      globalThis.document = documentMock;
      globalThis.window = windowMock;
      delete globalThis.HTMLElement;
      try {
        return fn();
      } finally {
        globalThis.document = prevDoc;
        globalThis.window = prevWin;
        globalThis.HTMLElement = prevHtmlElement;
      }
    },
  };
}

test('mountBehaviours mounts matching elements, deduplicates repeated mounts, forwards reducedMotion and aborts/cleans up in reverse order', () => {
  const env = createFakeEnvironment({ reducedMotion: true });
  const a1 = env.makeElement('a1');
  const a2 = env.makeElement('a2');
  const b1 = env.makeElement('b1');
  env.setElements('.alpha', [a1, a2]);
  env.setElements('.beta', [b1]);

  const events = [];
  const signals = [];
  const handlerA = (el, ctx) => {
    events.push(`mount:a:${el.id}:reduced=${ctx.reducedMotion}`);
    signals.push(ctx.signal);
    return () => events.push(`cleanup:a:${el.id}`);
  };
  const handlerB = (el, ctx) => {
    events.push(`mount:b:${el.id}:reduced=${ctx.reducedMotion}`);
    signals.push(ctx.signal);
    return () => events.push(`cleanup:b:${el.id}`);
  };

  env.withGlobals(() => {
    const cleanup1 = mountBehaviours([['.alpha', handlerA], ['.beta', handlerB]], env.documentMock);
    assert.equal(env.documentMock.documentElement.dataset.behavioursReady, 'true');
    assert.deepEqual(events, [
      'mount:a:a1:reduced=true',
      'mount:a:a2:reduced=true',
      'mount:b:b1:reduced=true',
    ]);
    assert.ok(signals.every((signal) => signal.aborted === false));

    // Repeated mount while still active must deduplicate already-mounted (handler, element) pairs.
    const cleanup2 = mountBehaviours([['.alpha', handlerA]], env.documentMock);
    assert.equal(events.length, 3);

    cleanup2();
    assert.equal(env.documentMock.documentElement.dataset.behavioursReady, 'true', 'dataset marker remains while another mount is active');

    cleanup1();
    assert.ok(signals.every((signal) => signal.aborted === true));
    assert.deepEqual(events.slice(3), ['cleanup:b:b1', 'cleanup:a:a2', 'cleanup:a:a1']);
    assert.equal('behavioursReady' in env.documentMock.documentElement.dataset, false);

    // Calling cleanup twice is a safe no-op.
    cleanup1();
    assert.equal(events.length, 6);

    // After cleanup, a new mount binds cleanly again.
    const cleanup3 = mountBehaviours([['.alpha', handlerA]], env.documentMock);
    assert.equal(events.length, 8);
    cleanup3();
  });
});

test('registerBehaviours handles DOMContentLoaded, astro:before-swap, astro:page-load, BFCache pagehide/pageshow and full disposal', () => {
  const env = createFakeEnvironment({ readyState: 'loading', reducedMotion: false });
  const card = env.makeElement('card-1');
  env.setElements('[data-spot]', [card]);

  let mounts = 0;
  let cleanups = 0;
  const entries = [
    ['[data-spot]', (el, ctx) => {
      mounts += 1;
      assert.equal(el.id, 'card-1');
      assert.equal(ctx.reducedMotion, false);
      return () => { cleanups += 1; };
    }],
  ];

  env.withGlobals(() => {
    const dispose = registerBehaviours(entries);
    assert.equal(mounts, 0, 'loading document waits for DOMContentLoaded');

    env.documentMock.dispatchEvent(new Event('DOMContentLoaded'));
    assert.equal(mounts, 1);
    assert.equal(env.documentMock.documentElement.dataset.behavioursReady, 'true');

    // View Transition swap cycle
    env.documentMock.dispatchEvent(new Event('astro:before-swap'));
    assert.equal(cleanups, 1);
    assert.equal('behavioursReady' in env.documentMock.documentElement.dataset, false);

    env.documentMock.dispatchEvent(new Event('astro:page-load'));
    assert.equal(mounts, 2);
    assert.equal(env.documentMock.documentElement.dataset.behavioursReady, 'true');

    // In-place Remix / DOM refresh cycle tears down detached mounts and remounts cleanly
    env.documentMock.dispatchEvent(new Event('baseline:behaviours-refresh'));
    assert.equal(cleanups, 2);
    assert.equal(mounts, 3);
    assert.equal(env.documentMock.documentElement.dataset.behavioursReady, 'true');

    // BFCache hide / non-persisted show / persisted show
    env.windowMock.dispatchEvent(new Event('pagehide'));
    assert.equal(cleanups, 3);

    const nonPersisted = new Event('pageshow');
    nonPersisted.persisted = false;
    env.windowMock.dispatchEvent(nonPersisted);
    assert.equal(mounts, 3, 'non-persisted pageshow must not remount');

    const persisted = new Event('pageshow');
    persisted.persisted = true;
    env.windowMock.dispatchEvent(persisted);
    assert.equal(mounts, 4);

    // Dispose tears down and stops listening
    dispose();
    assert.equal(cleanups, 4);
    env.documentMock.dispatchEvent(new Event('astro:page-load'));
    env.documentMock.dispatchEvent(new Event('baseline:behaviours-refresh'));
    assert.equal(mounts, 4);
  });
});
