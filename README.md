# lumisland-site

Site institucional da Lumisland, publicado em `https://lumisland.pt/` pelo GitHub
Pages a partir da raiz da branch `main`. A configuração foi confirmada na API do
GitHub em 23 de setembro de 2026. A publicação ocorre após push autorizado.

## Pré-visualização e verificação

O site continua estático, sem dependências de frontend ou etapa de build.

```powershell
python scripts/preview.py
```

Abrir `http://127.0.0.1:4174/`. O servidor liga apenas à máquina local e não guarda
cache dos ficheiros durante a revisão. `?qa-form=1` substitui o destino do formulário
por um recetor local que não guarda dados nem envia e-mails. `?qa-nojs=1` permite
verificar o conteúdo sem scripts. Estes modos existem apenas no servidor local.

```powershell
python scripts/check_site.py
node --check js/app.js
node --check js/sculpture.js
```

A identidade partilhada está em `css/premium.css`, documentada em `DESIGN.md`.
`QA.md` regista a verificação da repaginação de setembro de 2026.

## Estrutura

- `index.html` — página principal
- `css/styles.css` — estilos
- `js/app.js` — interações e estado de envio do formulário
- `js/analytics.js` — consentimento e eventos de conversão
- `assets/icons/favicon.svg` — favicon
- `404.html` — página de erro
- `robots.txt` e `sitemap.xml` — SEO básico
- `_headers` — cabeçalhos de segurança e cache para Cloudflare Pages

## SEO, idiomas e publicação

Produção atual: GitHub Pages, branch `main`, raiz `/`, domínio `lumisland.pt`.
O site continua estático, sem framework nem novas dependências em runtime.
Os novos testes em `.github/workflows/quality.yml` correm após push e em PRs;
não substituem a validação anterior ao push nem bloqueiam o deploy Pages legado.

Editar as 11 páginas portuguesas e `locales/*.json`, depois executar:

```powershell
python scripts/build_seo.py
python scripts/check_seo.py
python scripts/check_i18n.py
python scripts/check_site.py
node --test scripts/motion.test.mjs
```

`en/`, `es/`, `fr/`, `de/` e `it/` são saídas geradas: não editar diretamente.
Há 66 HTML públicos e 54 URLs indexáveis; 404 e obrigado ficam fora do sitemap.
O gerador atualiza os metadados PT, o JSON-LD, os links de idioma e o sitemap.
`python scripts/build_seo.py --check` falha se alguma saída estiver desatualizada.
As traduções já estão no HTML, incluindo quando JavaScript está desativado.
Cada URL determina o idioma inicial; o seletor mantém o formulário em memória e
atualiza URL, canonical, JSON-LD e navegação. Não guarda campos pessoais no storage.
Os preços continuam a ser os publicados nas páginas de produto; confirmar sempre
qualquer mudança de preço também em `scripts/build_seo.py`.

Testes DOM (ferramenta de desenvolvimento isolada, não publicada no site):

```powershell
$env:LUMISLAND_TEST_MODULES = Join-Path $env:TEMP 'lumisland-test-tools'
npm install --prefix $env:LUMISLAND_TEST_MODULES jsdom@30.1.2 --no-audit --no-fund
node --test scripts/seo.test.cjs
```

O sitemap público é `https://lumisland.pt/sitemap.xml`. Enviar esse endereço nas
propriedades verificadas do Google Search Console e Bing Webmaster Tools e rever
indexação/Core Web Vitals. Não existem credenciais dessas propriedades no projeto;
os testes locais não provam indexação ou posicionamento. O `robots.txt` permite
rastreio sem exigir ficheiros específicos de IA. Não se promete citação em IA.

Após o deploy Pages terminar, `python scripts/check_live.py` compara os 66 HTML,
sitemap, robots e assets alterados com a versão local, e confirma 404 para uma
rota inexistente e os dois retratos removidos. Para a prévia usar
`python scripts/check_live.py --origin http://127.0.0.1:4174`.

## Configuração alternativa no Cloudflare Pages

- Framework preset: `None`
- Build command: deixar vazio
- Build output directory: `/` ou diretório raiz

O formulário é enviado pelo FormSubmit para `contacto@lumisland.pt` e redireciona
para `obrigado.html`. A medição regista os principais passos do funil sem guardar
nome, e-mail, telefone ou mensagem nos eventos:

- clique em chamada para contacto;
- início e envio válido do formulário;
- lead confirmado na página de obrigado;
- clique no endereço de e-mail.

O evento `generate_lead` só é emitido após um envio iniciado no formulário e é
protegido contra duplicação por atualização da página.
