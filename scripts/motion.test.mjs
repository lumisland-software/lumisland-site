import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../js/motion.js', import.meta.url), 'utf8');
const hub = target => Object.assign(target, {
  listeners: new Map(),
  addEventListener(type, callback) {
    const callbacks = this.listeners.get(type) || [];
    callbacks.push(callback); this.listeners.set(type, callbacks);
  },
  emit(type, event = {}) { this.listeners.get(type)?.forEach(callback => callback(event)); }
});
function element() {
  const classes = new Set(); const values = new Map();
  return {
    classList: { add: (...names) => names.forEach(name => classes.add(name)), remove: name => classes.delete(name), contains: name => classes.has(name), toggle: (name, on) => on ? classes.add(name) : classes.delete(name) },
    style: { setProperty: (name, value) => values.set(name, value), removeProperty: name => values.delete(name), get: name => values.get(name) },
    parentElement: { closest: () => null },
    closest: () => null,
    contains(other) { return other === this; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
    animations: [],
    animate(frames, options) {
      const animation = { frames, options, cancelled: false, cancel() { this.cancelled = true; this.oncancel?.(); } };
      this.animations.push(animation); return animation;
    }
  };
}
function setup({ reduce = false, fine = true, intersection = true } = {}) {
  const root = element(); root.scrollHeight = 2000;
  const header = element(), surface = element(), title = element(), legal = element();
  legal.closest = () => true;
  surface.closest = selector => selector === '.motion-surface' ? surface : null;
  const document = hub({ documentElement: root, body: element(), activeElement: null, hidden: false,
    querySelector: () => header,
    querySelectorAll(selector) {
      if (selector === '.project-surface, .solution-stage' || selector === '.solution-stage') return [surface];
      return [title, legal];
    }
  });
  const media = new Map();
  const raf = new Map(); let id = 0; const observers = [];
  class IntersectionObserver {
    constructor(callback) { this.callback = callback; this.targets = new Set(); observers.push(this); }
    observe(target) { this.targets.add(target); }
    unobserve(target) { this.targets.delete(target); }
    disconnect() { this.targets.clear(); }
    enter(target) { this.callback([{ target, isIntersecting: true }]); }
  }
  const context = hub({ document, innerHeight: 800, innerWidth: 1280, scrollY: 0,
    getComputedStyle: () => ({ getPropertyValue: name => name === '--motion-enter' ? '480ms' : 'ease-out' }),
    matchMedia(query) {
      if (!media.has(query)) media.set(query, hub({ matches: query.includes('reduced-motion') ? reduce : query.includes('pointer: fine') ? fine : false }));
      return media.get(query);
    },
    requestAnimationFrame: callback => { raf.set(++id, callback); return id; },
    cancelAnimationFrame: handle => raf.delete(handle),
    ResizeObserver: class { observe() {} }
  });
  if (intersection) context.IntersectionObserver = IntersectionObserver;
  context.window = context;
  vm.runInNewContext(source, context);
  const flush = () => { const callbacks = [...raf.values()]; raf.clear(); callbacks.forEach(callback => callback()); };
  const change = (query, matches) => { const item = media.get(query); item.matches = matches; item.emit('change'); };
  return { context, document, root, header, surface, title, legal, raf, observers, flush, change };
}
const reducedQuery = '(prefers-reduced-motion: reduce)';

test('content stays visible without observer support and legal copy is excluded', () => {
  const fallback = setup({ intersection: false });
  assert.equal(fallback.title.animations.length, 0);
  assert.equal(fallback.title.style.get('opacity'), undefined);
  const normal = setup();
  assert.ok(normal.observers[0].targets.has(normal.title));
  assert.ok(!normal.observers[0].targets.has(normal.legal));
});

test('pointer bursts coalesce; leaving before a frame prevents stale effects', () => {
  const s = setup();
  for (let x = 20; x < 200; x += 20) s.document.emit('pointermove', { target: s.surface, pointerType: 'mouse', clientX: x, clientY: 100 });
  assert.equal(s.raf.size, 1); s.flush();
  assert.equal(s.surface.style.get('--light-x'), '45.00%');
  assert.ok(s.surface.classList.contains('is-lit'));
  s.document.emit('pointermove', { target: s.surface, pointerType: 'mouse', clientX: 400, clientY: 0 });
  s.document.emit('pointerout', { relatedTarget: null }); s.flush();
  assert.ok(!s.surface.classList.contains('is-lit'));
  assert.equal(s.surface.style.get('--surface-rx'), undefined);
});

test('touch and coarse pointers never schedule decorative pointer work', () => {
  for (const options of [{ fine: false }, { reduce: true }, {}]) {
    const s = setup(options);
    s.document.emit('pointermove', { target: s.surface, pointerType: options.fine === false ? 'mouse' : 'touch', clientX: 1, clientY: 1 });
    assert.equal(s.raf.size, 0);
  }
});

test('live reduced-motion changes cancel entrances, observers and pending pointer work', () => {
  const s = setup(); s.observers[0].enter(s.title);
  assert.equal(s.title.animations.length, 1);
  s.document.emit('pointermove', { target: s.surface, pointerType: 'mouse', clientX: 100, clientY: 40 });
  s.change(reducedQuery, true);
  assert.equal(s.raf.size, 0);
  assert.ok(s.title.animations[0].cancelled);
  assert.equal(s.observers[0].targets.size, 0);
  s.change(reducedQuery, false);
  assert.ok(!s.observers.at(-1).targets.has(s.title));
});

test('focus and language changes reveal content immediately without changing copy', () => {
  const s = setup(); s.observers[0].enter(s.title);
  s.document.emit('focusin', { target: s.title });
  assert.ok(s.title.animations[0].cancelled);
  const second = setup(); second.observers[0].enter(second.title);
  second.context.emit('lumisland:locale');
  assert.ok(second.title.animations[0].cancelled);
});

test('progress is clamped, adapts to document size and stops while hidden', () => {
  const s = setup(); s.context.scrollY = 600;
  s.context.emit('scroll'); s.flush();
  assert.equal(s.header.style.get('--reading-progress'), '0.5000');
  assert.ok(s.header.classList.contains('is-scrolled'));
  s.root.scrollHeight = 700; s.context.emit('resize'); s.flush();
  assert.equal(s.header.style.get('--reading-progress'), '0.0000');
  s.context.emit('scroll'); s.document.hidden = true; s.document.emit('visibilitychange');
  assert.equal(s.raf.size, 0);
  s.context.emit('scroll'); assert.equal(s.raf.size, 0);
});

test('page lifecycle cancels old observers and restores progressive enhancement', () => {
  const s = setup(); s.observers[0].enter(s.title);
  s.context.emit('pagehide');
  assert.ok(s.title.animations[0].cancelled);
  assert.equal(s.observers[0].targets.size, 0);
  s.context.emit('pageshow'); s.flush();
  assert.ok(!s.observers.at(-1).targets.has(s.title));
  assert.equal(s.header.style.get('--reading-progress'), '0.0000');
});
