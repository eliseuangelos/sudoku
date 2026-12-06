# Publicação e descoberta (SEO)

O que já está no projeto: título e descrição, `canonical`, Open Graph e Twitter Card (imagem em `assets/og/og-image.png`),
JSON-LD `WebApplication`, manifesto PWA, texto de apoio indexável (regras e perguntas frequentes) e `lang="pt-BR"`.

O que depende de você (não dá para fazer de dentro do repositório do Sudoku):

1. **`robots.txt` e `sitemap.xml` na raiz do domínio.** Os buscadores só leem esses arquivos em `https://eliseuangelos.github.io/`,
   ou seja, no repositório do site pessoal (`eliseuangelos.github.io`). Modelos prontos em `docs/site-root/`.
2. **Google Search Console.** Adicione a propriedade de prefixo `https://eliseuangelos.github.io/sudoku/` (ou a do domínio inteiro),
   envie o `sitemap.xml` e peça a indexação da página.
3. **Página do repositório no GitHub** (engrenagem ao lado de "About"): preencha a descrição, marque "Use your GitHub Pages website"
   e inclua tópicos como `sudoku`, `javascript`, `pwa`, `github-pages`, `jogo`, `puzzle`.
4. **Pré-visualização de link.** Depois de publicar, teste o endereço no depurador de links do Facebook/WhatsApp (e, se quiser, no
   validador de cards do X). As imagens ficam em cache nessas plataformas: use o depurador para forçar a atualização.
5. **Imagem de pré-visualização.** `python3 tools/make-og.py` gera de novo `assets/og/og-image.png` (1200×630) com as fontes do projeto.
