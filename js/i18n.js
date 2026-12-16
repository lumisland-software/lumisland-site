/* Site-wide locale owner. Public copy only; never translates user input or contracts. */
(() => {
  'use strict';
  const locales = ['pt-PT', 'en-GB', 'es-ES', 'fr-FR', 'de-DE', 'it-IT'];
  const names = ['Português', 'English', 'Español', 'Français', 'Deutsch', 'Italiano'];
  const version = '20261216-5';
  const sourceLocale = 'pt-PT';
  const key = 'lumisland_locale';
  const normalize = value => value.trim().replace(/\s+/g, ' ');
  const ignored = 'script,style,noscript,textarea,[translate="no"],.cookie-banner';
  const attributes = ['aria-label', 'title', 'placeholder', 'alt'];
  const textRecords = new WeakMap();
  const attributeRecords = new WeakMap();
  const linkSources = new WeakMap();
  const cache = new Map([[sourceLocale, {}]]);
  const prefixes = ['', '/en', '/es', '/fr', '/de', '/it'];
  const pageRoute = document.querySelector('meta[name="page-route"]')?.content;
  const publicRoutes = ['/', '/sobre/', '/aurea/', '/oficina/', '/tvde/', '/criacao-de-sites/', '/privacidade.html', '/cookies.html', '/aviso-legal.html', '/obrigado.html', '/404.html'];
  const metaSelector = 'link[rel="canonical"],meta[property^="og:"],meta[name^="twitter:"],script#site-schema';
  const metadataCache = new Map();
  let locale = locales.includes(document.documentElement.lang) ? document.documentElement.lang : sourceLocale;
  let dictionary = {};
  let request = 0;
  let controller;
  let pendingLocale = null;
  let scheduled = false;
  // The URL owns the initial language. Stored preferences never override indexable pages.
  function localePath(next, path = pageRoute) { return prefixes[locales.indexOf(next)] + path; }
  function sourcePath(path) { return path.replace(/^\/(en|es|fr|de|it)(?=\/)/, '') || '/'; }
  function readMetadata(doc) { return [...doc.querySelectorAll(metaSelector)].map(node => node.cloneNode(true)); }
  metadataCache.set(locale, readMetadata(document));

  const box = document.createElement('div');
  box.className = 'site-language';
  box.setAttribute('translate', 'no');
  const select = document.createElement('select');
  select.id = 'site-locale';
  select.setAttribute('aria-label', 'Idioma');
  locales.forEach((value, index) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = names[index];
    option.lang = value;
    select.append(option);
  });
  select.value = locale;
  const status = document.createElement('span');
  status.className = 'locale-status';
  status.setAttribute('role', 'status');
  box.dataset.code = locale.slice(0, 2);
  box.append(select, status);
  const header = document.querySelector('.header-inner');
  if (header) header.append(box);
  else {
    box.classList.add('standalone-language');
    document.body.prepend(box);
  }

  // Generated HTML is already translated. Restore exact Portuguese sources without
  // reverse dictionary guesses, which would confuse identical translated strings.
  const seed = JSON.parse(document.getElementById('page-i18n')?.textContent || '{}');
  const initialWalker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  let textIndex = 0;
  while (initialWalker.nextNode()) {
    const node = initialWalker.currentNode;
    if (!node.parentElement || node.parentElement.closest(ignored) || !node.nodeValue.trim()) continue;
    if (seed.texts?.[textIndex] !== undefined) textRecords.set(node, { source: seed.texts[textIndex], rendered: node.nodeValue });
    textIndex++;
  }
  const attributeSelector = '[aria-label],[title],[placeholder],[alt],meta[name="description"],meta[property="og:title"],meta[property="og:description"],meta[name="twitter:title"],meta[name="twitter:description"]';
  [...document.querySelectorAll(attributeSelector)].filter(node => !node.closest(ignored)).forEach((node, index) => {
    if (!seed.attrs?.[index]) return;
    const records = {};
    Object.entries(seed.attrs[index]).forEach(([attribute, source]) => { records[attribute] = { source, rendered: node.getAttribute(attribute) }; });
    attributeRecords.set(node, records);
  });
  // Capture contact URLs in their original language before any locale change.
  document.querySelectorAll('a[href]').forEach(link => linkSources.set(link, { href: link.getAttribute('href'), locale }));

  function translate(value) { return dictionary[normalize(value)] ?? value; }
  function translateValue(current, record) {
    if (!record || current !== record.rendered) record = { source: current, rendered: current };
    const translated = dictionary[normalize(record.source)];
    record.rendered = translated === undefined ? record.source : record.source.replace(/\S[\s\S]*\S|\S/, translated);
    return record;
  }
  function apply() {
    observer.disconnect();
    const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.parentElement || node.parentElement.closest(ignored) || !node.nodeValue.trim()) continue;
      const record = translateValue(node.nodeValue, textRecords.get(node));
      textRecords.set(node, record);
      if (node.nodeValue !== record.rendered) node.nodeValue = record.rendered;
    }
    document.querySelectorAll(attributeSelector).forEach(element => {
      if (element.closest(ignored)) return;
      const records = attributeRecords.get(element) || {};
      const keys = element.tagName === 'META' ? ['content'] : attributes;
      keys.forEach(attribute => {
        if (!element.hasAttribute(attribute)) return;
        const record = translateValue(element.getAttribute(attribute), records[attribute]);
        records[attribute] = record;
        if (element.getAttribute(attribute) !== record.rendered) element.setAttribute(attribute, record.rendered);
      });
      attributeRecords.set(element, records);
    });
    document.querySelectorAll('a[href]').forEach(link => {
      if (link.hasAttribute('data-locale-link')) return;
      if (!linkSources.has(link)) linkSources.set(link, { href: link.getAttribute('href'), locale: sourceLocale });
      const record = linkSources.get(link);
      const source = record.href;
      const url = new URL(source, location.href);
      const route = sourcePath(url.pathname);
      if (!source.startsWith('#') && (url.origin === location.origin || url.origin === 'https://lumisland.pt') && publicRoutes.includes(route)) {
        link.setAttribute('href', localePath(locale, route) + url.search + url.hash);
        return;
      }
      const field = url.hostname === 'wa.me' ? 'text' : url.protocol === 'mailto:' ? 'subject' : null;
      if (!field || !url.searchParams.has(field)) return;
      if (record.locale !== sourceLocale) {
        const original = Object.entries(cache.get(record.locale) || {}).find(([, value]) => value === url.searchParams.get(field));
        if (original) {
          url.searchParams.set(field, original[0]);
          record.href = url.href;
          record.locale = sourceLocale;
        }
      }
      const value = translate(url.searchParams.get(field));
      url.searchParams.set(field, value);
      link.setAttribute('href', url.href);
    });
    document.querySelectorAll('input[name="_next"]').forEach(input => { input.value = 'https://lumisland.pt' + localePath(locale, '/obrigado.html'); });
    document.querySelectorAll('[data-locale-link]').forEach(link => {
      if (link.dataset.localeLink === locale) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    document.querySelector('.locale-links')?.setAttribute('aria-label', translate('Idioma'));
    if (document.documentElement.lang !== locale) document.documentElement.lang = locale;
    select.value = pendingLocale || locale;
    box.dataset.code = select.value.slice(0, 2);
    select.setAttribute('aria-label', translate('Idioma'));
    observe();
  }

  // External DOM updates (validation, menu labels, animation state) retain their source.
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => { scheduled = false; apply(); });
  });
  function observe() {
    observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: attributes });
  }
  async function changeLocale(next, updateHistory = true) {
    if (!locales.includes(next)) return;
    const sequence = ++request;
    controller?.abort();
    controller = new AbortController();
    pendingLocale = next;
    select.value = next;
    select.setAttribute('aria-busy', 'true');
    status.textContent = translate('A carregar idioma…');
    status.classList.remove('is-error');
    try {
      const loadDictionary = async () => {
        if (cache.has(next)) return;
        const response = await fetch(`/locales/${next}.json?v=${version}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Locale unavailable');
        const data = await response.json();
        if (!data || typeof data !== 'object' || Array.isArray(data) || Object.values(data).some(value => typeof value !== 'string')) throw new Error('Invalid locale');
        cache.set(next, data);
      };
      const loadMetadata = async () => {
        if (!pageRoute || metadataCache.has(next)) return;
        const response = await fetch(localePath(next), { signal: controller.signal });
        if (!response.ok) throw new Error('Page unavailable');
        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        if (doc.documentElement.lang !== next || doc.querySelector('meta[name="page-route"]')?.content !== pageRoute) throw new Error('Invalid localized page');
        metadataCache.set(next, readMetadata(doc));
      };
      // Also load the initial dictionary before translating contact links away from it.
      const initialLocale = document.documentElement.lang;
      if (initialLocale !== sourceLocale && !cache.has(initialLocale)) {
        const response = await fetch(`/locales/${initialLocale}.json?v=${version}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Initial locale unavailable');
        const data = await response.json();
        if (!data || typeof data !== 'object' || Array.isArray(data) || Object.values(data).some(value => typeof value !== 'string')) throw new Error('Invalid initial locale');
        cache.set(initialLocale, data);
      }
      await Promise.all([loadDictionary(), loadMetadata()]);
      if (sequence !== request) return;
      locale = next;
      dictionary = cache.get(next);
      pendingLocale = null;
      apply();
      if (pageRoute) {
        document.querySelectorAll(metaSelector).forEach(node => node.remove());
        metadataCache.get(next)?.forEach(node => document.head.append(node.cloneNode(true)));
        if (updateHistory && location.pathname !== localePath(next)) history.pushState(null, '', localePath(next) + location.search + location.hash);
      }
      try { localStorage.setItem(key, locale); } catch { /* Usable for this page when storage is disabled. */ }
      status.textContent = '';
      window.dispatchEvent(new CustomEvent('lumisland:locale', { detail: locale }));
    } catch (error) {
      if (sequence !== request || error.name === 'AbortError') return;
      pendingLocale = null;
      select.value = locale;
      status.textContent = translate('Não foi possível mudar o idioma. Tente novamente.');
      status.classList.add('is-error');
    } finally {
      if (sequence === request) select.removeAttribute('aria-busy');
    }
  }
  select.addEventListener('change', () => changeLocale(select.value));
  document.querySelectorAll('[data-locale-link]').forEach(link => link.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    changeLocale(link.dataset.localeLink);
  }));
  window.addEventListener('popstate', () => {
    const index = prefixes.findIndex(prefix => prefix && location.pathname.startsWith(prefix + '/'));
    // Successful selections are cached; history restores the matching copy and metadata.
    changeLocale(locales[index < 0 ? 0 : index], false);
  });
  observe();
  if (locale !== sourceLocale) changeLocale(locale, false);
  else apply();
})();
