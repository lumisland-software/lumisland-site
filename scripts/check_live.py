"""Read-only HTTP verification against local source. Never submits forms or sends leads."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import json
from build_seo import ROOT, ORIGIN, LANGUAGES, localized, pages, route


def verify(origin):
    targets = {}
    for page in pages():
        for locale in LANGUAGES:
            url = localized(route(page), locale)
            path = ROOT / url.lstrip('/')
            if url.endswith('/'): path /= 'index.html'
            targets[url] = path
    for asset in ('sitemap.xml', 'robots.txt', 'js/i18n.js', 'js/analytics.js', 'js/motion.js', 'css/motion.css', 'css/i18n.css',
                  'js/atlantic.js', 'css/atlantic.css', 'css/premium.css', 'assets/icons/favicon.svg',
                  'assets/images/farol-1672.webp', 'assets/images/farol-1080.webp',
                  'assets/images/horizonte.jpg', 'js/screens.js', 'assets/ocean/sunset.webp',
                  *(f'assets/screens/{app}-{i}.png' for app in ('aurea','oficina','tvde') for i in range(1,4)),
                  'assets/images/sky-1672.webp',
                  'assets/images/sky-920.webp',
                  'assets/images/night-1672.webp',
                  'assets/images/night-920.webp',
                  'assets/images/lumisland-1350.webp',
                  'assets/images/lumisland-780.webp',
                  'assets/images/oficina-1350.webp',
                  'assets/images/oficina-780.webp',
                  'assets/images/tvde-1350.webp',
                  'assets/images/tvde-780.webp', 'assets/images/lisboa-tvde.webp',
                  'assets/fonts/dm-sans.woff2', 'assets/fonts/instrument-serif.woff2', 'assets/fonts/ibm-plex-mono.woff2'):
        targets['/' + asset] = ROOT / asset

    def check(item):
        url, path = item
        request = Request(origin + url, headers={'User-Agent': 'Mozilla/5.0 LumislandReleaseCheck', 'Cache-Control': 'no-cache'})
        with urlopen(request, timeout=30) as response:
            content = response.read()
            assert response.status == 200, (url, response.status)
            if path.suffix in {'.woff2', '.webp', '.jpg', '.png'}:
                assert content == path.read_bytes(), 'Published media differs: ' + url
            else:
                assert content.decode('utf-8').replace('\r\n', '\n') == path.read_text(encoding='utf-8'), 'Published content differs: ' + url
        return url

    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(check, targets.items()))
    removed = ('/seo-check-nonexistent-20261014', '/assets/images/michael-claro-founder.webp', '/assets/images/michael-claro-founder-v2.webp')
    for path in removed:
        try:
            with urlopen(Request(origin + path, headers={'User-Agent': 'Mozilla/5.0'}), timeout=20) as response:
                raise AssertionError(f'Expected 404: {path}, got {response.status}')
        except HTTPError as error:
            assert error.code == 404, (path, error.code)
    print(json.dumps({'origin': origin, 'exactPublishedFiles': len(results), 'publicHtml': 66,
                      'missingPageAndRemovedPortraits': '404', 'result': 'pass'}, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--origin', default=ORIGIN)
    verify(parser.parse_args().origin.rstrip('/'))
