"""Release guard for raw HTML SEO, locale relationships, schemas and generated forms."""
import json
import re
from html.parser import HTMLParser
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET
from build_seo import ROOT, ORIGIN, LANGUAGES, NOINDEX, IMAGES, localized, route, pages, build


class Document(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.lang = None
        self.links, self.meta, self.controls, self.forms, self.ids = [], {}, [], [], set()
        self.h1 = 0
        self.feed(text)
        self.graph = None
        for payload in re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', text, re.S):
            self.graph = json.loads(payload)['@graph']

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'html': self.lang = a.get('lang')
        if tag == 'link': self.links.append(a)
        if tag == 'meta': self.meta[a.get('name') or a.get('property')] = a.get('content')
        if tag == 'h1': self.h1 += 1
        if a.get('id'): self.ids.add(a['id'])
        if tag == 'form': self.forms.append((a.get('action'), a.get('method')))
        if tag in ('input', 'select', 'textarea', 'option'):
            self.controls.append({key: a[key] for key in ('name', 'type', 'value', 'required') if key in a})


def check():
    documents = {}
    for source in pages():
        page_route = route(source)
        original = Document(source.read_text(encoding='utf-8'))
        for locale in LANGUAGES:
            url_path = localized(page_route, locale)
            path = ROOT / url_path.lstrip('/')
            if url_path.endswith('/'): path /= 'index.html'
            text = path.read_text(encoding='utf-8')
            doc = Document(text)
            documents[ORIGIN + url_path] = doc
            assert doc.lang == locale and doc.h1 == 1, url_path
            assert doc.meta['page-route'] == page_route, url_path
            assert doc.forms == original.forms, (url_path, 'form destinations')
            expected_controls = [{**c, 'value': ORIGIN + localized('/obrigado.html', locale)} if c.get('name') == '_next' else c for c in original.controls]
            assert doc.controls == expected_controls, (url_path, 'form values/constraints')
            canonical = [link['href'] for link in doc.links if link.get('rel') == 'canonical']
            alternatives = {link['hreflang']: link['href'] for link in doc.links if link.get('rel') == 'alternate'}
            if page_route in NOINDEX:
                assert 'noindex' in doc.meta['robots'] and not canonical and not alternatives, url_path
                continue
            assert canonical == [ORIGIN + url_path], (url_path, canonical)
            expected_alternatives = {lang[:2]: ORIGIN + localized(page_route, lang) for lang in LANGUAGES}
            expected_alternatives['x-default'] = ORIGIN + page_route
            assert alternatives == expected_alternatives, (url_path, alternatives)
            assert 'noindex' not in doc.meta.get('robots', ''), url_path
            assert doc.meta['og:url'] == ORIGIN + url_path
            assert doc.meta['og:locale'] == locale.replace('-', '_')
            if page_route in IMAGES:
                assert doc.meta['twitter:card'] == 'summary_large_image'
                assert (ROOT / urlsplit(doc.meta['og:image']).path.lstrip('/')).is_file()
            graph = {node['@id']: node for node in doc.graph}
            entity_ids = list(graph)
            assert len(entity_ids) == len(set(entity_ids)), url_path
            assert graph[ORIGIN + '/#organization']['@type'] == 'Organization'
            page = graph[ORIGIN + url_path + '#webpage']
            assert page['inLanguage'] == locale and page['description'] == doc.meta['description']
            if 'mainEntity' in page:
                entity = graph[page['mainEntity']['@id']]
                assert entity['provider']['@id'] == ORIGIN + '/#organization'
                if 'offers' in entity: assert urlsplit(entity['offers']['url']).fragment in doc.ids
            assert 'aggregateRating' not in json.dumps(doc.graph), 'No invented ratings'
            assert 'michael-claro-founder' not in text, 'Portrait must remain removed'
    sitemap = ET.parse(ROOT / 'sitemap.xml')
    urls = [node.text for node in sitemap.findall('.//{*}loc')]
    expected_urls = {url for url, doc in documents.items() if 'noindex' not in doc.meta.get('robots', '')}
    assert len(urls) == len(set(urls)) and set(urls) == expected_urls
    # Reciprocal, self-inclusive alternatives: every target resolves to its own canonical.
    for url in urls:
        for link in documents[url].links:
            if link.get('rel') == 'alternate':
                target = documents[link['href']]
                assert any(item.get('href') == url for item in target.links if item.get('rel') == 'alternate')
    for path, value in build().items():
        assert path.read_text(encoding='utf-8') == value, 'Stale generated output: ' + str(path)
    print(json.dumps({'publicHtml': len(documents), 'indexableUrls': len(urls),
                      'hreflangReciprocity': 'pass', 'schemas': 'pass', 'localizedForms': 'pass',
                      'reproducibleBuild': 'pass'}, indent=2))


if __name__ == '__main__': check()
