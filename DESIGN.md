---
version: alpha
name: Lumisland
description: Estúdio independente de design e desenvolvimento em Portugal.
colors:
  primary: "#B7CFEB"
  ink: "#F4F6FB"
  midnight: "#090E17"
  paper: "#111925"
  mist: "#F6FAFF"
  muted: "#BEC8D5"
  link: "#B7CFEB"
typography:
  sans:
    fontFamily: "DM Sans, Arial, sans-serif"
  display:
    fontFamily: "Instrument Serif, Georgia, serif"
  mono:
    fontFamily: "IBM Plex Mono, Consolas, monospace"
spacing:
  page-max: "1320px"
  header-max: "1500px"
---

# Lumisland

## Horizonte

O céu noturno, o fundo escuro e as cores pouco saturadas destacam as ilhas e os
ecrãs dos produtos. O sol e a lua alternam a iluminação apenas na abertura.
O farol liga à Áurea, a garagem à Oficina e a ponte de Lisboa ao Dashboard TVDE.
As imagens e os nomes são ligações HTML disponíveis mesmo sem JavaScript.
As setas e o arrasto horizontal mudam a ilha em destaque.

O botão Explorar projetos conduz ao portefólio da V3. Cada painel e a página
correspondente apresentam as mesmas três capturas do produto. Ao ampliar uma
imagem, as setas navegam entre as capturas e Escape fecha a galeria.
As imagens mantêm a língua original e as legendas seguem a língua escolhida.

## Tipografia e grelha

DM Sans variável dá forma aos títulos, textos e controlos. A Instrument Serif em
itálico dá ênfase à parte final dos títulos. Usar IBM Plex Mono para dados e
legendas curtas. Os ficheiros WOFF2 latinos e as três licenças estão em
`assets/fonts/`. Os títulos devem continuar legíveis nas seis línguas. Abaixo
de 1001 px o menu passa a ser expansível.

## Movimento e som

- `css/atlantic.css` aplica o tema após as camadas base, as regras de idioma
  e as regras de movimento. `js/motion.js` gere progressão, entradas e profundidade.
- `js/atlantic.js` desenha as gaivotas e as estrelas no espaço visível e usa
  coordenadas de 1050 × 700 para as luzes e a água das ilhas. O navegador
  escolhe entre imagens de 780 e 1350 px de largura.
- A animação para fora do ecrã, quando a página perde visibilidade, ao ampliar
  uma captura e quando o visitante seleciona pausa. Com movimento reduzido,
  a cena começa parada e a ilha selecionada aparece imediatamente.
- O som é sintetizado localmente através de Web Audio. Cada destino tem um acorde.
  O som só começa por escolha do visitante e para ao sair ou ocultar a página.
- O menu, o conteúdo e os links de idioma têm alternativas sem JavaScript.
  O aviso de consentimento tem espaço reservado. Os controlos e os campos de
  contacto mantêm foco visível, etiquetas e estados de validação.

## Conteúdo e publicação

O português de Portugal e os catálogos são a fonte das páginas localizadas.
Manter as condições comerciais existentes e a apresentação do fundador sem retrato.
Os céus e as três ilhas são ilustrações criadas para o site. A imagem de
partilha `assets/images/horizonte.jpg` mostra a abertura. As três soluções
partilham imagens dos próprios produtos.
Ver `PRODUCT.md` para o contexto e `README.md` para a validação antes da publicação.
