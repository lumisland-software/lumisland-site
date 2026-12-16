/* DOM integration tests: external dev-only jsdom, no browser/network/form submission. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { JSDOM } = createRequire(path.resolve(process.env.LUMISLAND_TEST_MODULES, 'package.json'))('jsdom');
const root = path.resolve(__dirname, '..');
const script = fs.readFileSync(path.join(root, 'js/i18n.js'), 'utf8');
const languages = ['pt-PT', 'en-GB', 'es-ES', 'fr-FR', 'de-DE', 'it-IT'];
const prefixes = ['', '/en', '/es', '/fr', '/de', '/it'];
const routes = ['/', '/aurea/', '/oficina/', '/tvde/', '/criacao-de-sites/', '/sobre/', '/privacidade.html', '/cookies.html', '/aviso-legal.html', '/obrigado.html', '/404.html'];
const file = url => {
  const name = new URL(url, 'https://lumisland.pt').pathname;
  return path.join(root, name, name.endsWith('/') ? 'index.html' : '');
};
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
async function settle(window) {
  for (let i = 0; i < 30; i++) {
    await tick();
    if (!window.document.querySelector('#site-locale').hasAttribute('aria-busy')) { await tick(); return; }
  }
  throw new Error('Locale did not settle');
}
async function open(url, options = {}) {
  const dom = new JSDOM(fs.readFileSync(file(url), 'utf8'), { url: 'https://lumisland.pt' + url, runScripts: 'outside-only' });
  const w = dom.window;
  w.localStorage.setItem('lumisland_locale', 'it-IT'); // URL wins over old preference.
  w.fetch = async target => {
    if (options.fail?.(target)) return { ok: false };
    const text = fs.readFileSync(file(target), 'utf8');
    return { ok: true, text: async () => text, json: async () => JSON.parse(text) };
  };
  w.eval(script);
  await settle(w);
  return dom;
}
async function change(w, locale) {
  const select = w.document.getElementById('site-locale');
  select.value = locale;
  select.dispatchEvent(new w.Event('change'));
  await settle(w);
}
function copy(doc) {
  const ignored = 'script,style,noscript,textarea,[translate="no"],.cookie-banner';
  const walker = doc.createTreeWalker(doc.documentElement, 4);
  const text = [];
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (!n.parentElement?.closest(ignored) && n.nodeValue.trim()) text.push(n.nodeValue.trim().replace(/\s+/g, ' '));
  }
  return text;
}
function attributes(doc) {
  return [...doc.querySelectorAll('[aria-label],[title],[placeholder],[alt]')]
    .filter(n => !n.closest('[translate="no"],.cookie-banner'))
    .map(n => Object.fromEntries(['aria-label', 'title', 'placeholder', 'alt'].filter(a => n.hasAttribute(a)).map(a => [a, n.getAttribute(a)])));
}

test('all 66 pages: static translation equals runtime copy, every locale round-trip matches its HTML', async () => {
  for (const route of routes) {
    for (let initial = 0; initial < languages.length; initial++) {
      const dom = await open(prefixes[initial] + route);
      try {
        const w = dom.window;
        assert.equal(w.document.documentElement.lang, languages[initial]);
        assert.equal(w.document.getElementById('site-locale').value, languages[initial]);
        // Each generated page hydrates and can return to PT without losing the exact source.
        const targets = initial === 0 ? languages : ['pt-PT', languages[initial]];
        for (const locale of targets) {
          await change(w, locale);
          const currentPath = prefixes[languages.indexOf(locale)] + route;
          const expected = new JSDOM(fs.readFileSync(file(currentPath), 'utf8'));
          assert.deepEqual(copy(w.document), copy(expected.window.document), route + ': ' + languages[initial] + ' => ' + locale);
          assert.deepEqual(attributes(w.document), attributes(expected.window.document), 'translated accessible copy: ' + currentPath);
          assert.equal(w.location.pathname, currentPath);
          assert.equal(w.document.documentElement.lang, locale);
          const canonical = w.document.querySelector('[rel="canonical"]');
          if (canonical) assert.equal(canonical.href, 'https://lumisland.pt' + currentPath);
          assert.equal(w.document.querySelector('#site-schema')?.textContent, expected.window.document.querySelector('#site-schema')?.textContent);
          const actualLinks = [...w.document.querySelectorAll('a[href]')].map(a => new URL(a.href, w.location.href).href);
          const expectedLinks = [...expected.window.document.querySelectorAll('a[href]')].map(a => new URL(a.getAttribute('href'), w.location.href).href);
          assert.deepEqual(actualLinks, expectedLinks, 'localized navigation/contact links: ' + currentPath);
          expected.window.close();
        }
      } finally { dom.window.close(); }
    }
  }
});

test('fields, dynamic errors, hash/query and back/forward survive locale changes without storing form data', async () => {
  const dom = await open('/en/criacao-de-sites/?campaign=test#contacto');
  const w = dom.window;
  try {
    const name = w.document.querySelector('[name="nome"]');
    const message = w.document.querySelector('textarea');
    name.value = 'Synthetic local test';
    message.value = 'Only in DOM';
    const error = w.document.createElement('span');
    error.textContent = 'Preencha este campo para continuar.';
    name.after(error);
    await change(w, 'fr-FR');
    assert.equal(name.value, 'Synthetic local test');
    assert.equal(message.value, 'Only in DOM');
    assert.equal(error.textContent, JSON.parse(fs.readFileSync(path.join(root, 'locales/fr-FR.json')))['Preencha este campo para continuar.']);
    assert.equal(w.location.search + w.location.hash, '?campaign=test#contacto');
    assert.equal(w.document.querySelector('[name="_next"]').value, 'https://lumisland.pt/fr/obrigado.html');
    assert.deepEqual(Object.keys(w.sessionStorage), []);
    assert.deepEqual(Object.keys(w.localStorage), ['lumisland_locale']);
    w.history.back();
    await new Promise(resolve => w.addEventListener('popstate', resolve, { once: true }));
    await settle(w);
    assert.equal(w.document.documentElement.lang, 'en-GB');
    assert.equal(name.value, 'Synthetic local test');
    w.history.forward();
    await new Promise(resolve => w.addEventListener('popstate', resolve, { once: true }));
    await settle(w);
    assert.equal(w.document.documentElement.lang, 'fr-FR');
  } finally { w.close(); }
});

test('failed locale/page fetch keeps content and URL, recovery works', async () => {
  let fail = true;
  const dom = await open('/en/aurea/', { fail: url => fail && url === '/it/aurea/' });
  try {
    const w = dom.window;
    const before = copy(w.document);
    await change(w, 'it-IT');
    assert.equal(w.location.pathname, '/en/aurea/');
    assert.equal(w.document.documentElement.lang, 'en-GB');
    assert.deepEqual(copy(w.document), before);
    assert.ok(w.document.querySelector('.locale-status.is-error'));
    fail = false;
    await change(w, 'it-IT');
    assert.equal(w.location.pathname, '/it/aurea/');
    assert.equal(w.document.querySelector('.locale-status').textContent, '');
  } finally { dom.window.close(); }
});

test('rapid locale changes keep only the latest choice', async () => {
  const dom = await open('/en/aurea/');
  try {
    const w = dom.window;
    const originalFetch = w.fetch;
    let release;
    const delay = new Promise(resolve => { release = resolve; });
    w.fetch = async target => { if (target.includes('/it')) await delay; return originalFetch(target); };
    const slow = change(w, 'it-IT');
    await change(w, 'pt-PT');
    release();
    await slow;
    await tick();
    assert.equal(w.document.documentElement.lang, 'pt-PT');
    assert.equal(w.location.pathname, '/aurea/');
    assert.equal(w.document.querySelector('#site-locale').value, 'pt-PT');
  } finally { dom.window.close(); }
});

test('cookie copy and policy URL track the locale, rejection remains local', async () => {
  const dom = await open('/en/sobre/');
  try {
    const w = dom.window;
    w.eval(fs.readFileSync(path.join(root, 'js/analytics.js'), 'utf8'));
    if (!w.document.querySelector('.cookie-banner')) w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    await change(w, 'fr-FR');
    assert.equal(w.document.querySelector('[data-consent-learn-more]').getAttribute('href'), '/fr/cookies.html');
    assert.equal(w.document.querySelector('[data-consent="rejected"]').textContent, 'Refuser');
    w.document.querySelector('[data-consent="rejected"]').click();
    assert.equal(w.localStorage.getItem('lumisland_cookie_consent'), 'rejected');
    assert.equal(w.document.querySelector('.cookie-banner'), null);
    assert.equal(w.document.querySelector('script[data-meta-pixel]'), null);
  } finally { dom.window.close(); }
});

test('island navigation keeps localized routes and labels when canvas is unavailable', async () => {
  const dom = await open('/');
  try {
    const w = dom.window;
    const get = selector => w.document.querySelector(selector);
    w.matchMedia = () => ({ matches: false, addEventListener() {} });
    w.cancelAnimationFrame = () => {};
    w.HTMLCanvasElement.prototype.getContext = () => null;
    w.eval(fs.readFileSync(path.join(root, 'js/atlantic.js'), 'utf8'));
    assert.equal(get('.motion-toggle').hidden, true);
    assert.equal(get('.sound-toggle').hidden, true);
    get('.prev-isle').click();
    assert.equal(get('.sky-word.current').textContent, 'TVDE');
    const destination = () => get('.destination:not([hidden]) a').getAttribute('href');
    assert.equal(destination(), '/tvde/');
    assert.equal(get('.night-toggle').getAttribute('aria-pressed'), 'true');
    get('.night-toggle').click();
    assert.equal(get('.studio-hero').classList.contains('night'), false);
    get('.night-toggle').click();
    await change(w, 'en-GB');
    assert.equal(get('.next-isle').getAttribute('aria-label'), 'Next island');
    assert.equal(get('.night-toggle').getAttribute('aria-pressed'), 'true');
    assert.equal(destination(), '/en/tvde/');
    get('.next-isle').click();
    const links = [...w.document.querySelectorAll('a.isle')];
    assert.deepEqual(links.map(a => a.getAttribute('href')), ['/en/aurea/', '/en/oficina/', '/en/tvde/']);
    assert.equal(links[0].getAttribute('aria-label'), 'Get to know Áurea');
    assert.equal(destination(), '/en/aurea/');
    assert.equal(get('.studio-hero').classList.contains('night'), true);
    assert.equal(get('.isle[data-place=here] img').getAttribute('src'), '/assets/images/lumisland-780.webp');
    w.eval(fs.readFileSync(path.join(root, 'js/screens.js'), 'utf8'));
    assert.equal(w.document.querySelectorAll('.screens img').length, 9);
    get('.screen-next').click();
    const shot = () => get('.screen-slide:not([hidden]) img');
    assert.equal(shot().getAttribute('src'), '/assets/screens/aurea-2.png');
    assert.equal(shot().alt, 'Daily overview');
    await change(w, 'pt-PT');
    assert.equal(destination(), '/aurea/');
    assert.equal(shot().alt, 'Painel diário');
    get('.screen-next').click();
    assert.equal(shot().getAttribute('src'), '/assets/screens/aurea-3.png');
    get('.screen-next').click();
    assert.equal(shot().getAttribute('src'), '/assets/screens/aurea-1.png');
  } finally { dom.window.close(); }
});
