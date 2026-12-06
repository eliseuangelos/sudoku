# Sudoku — Desafio de Lógica

<p align="center">
  <a href="https://eliseuangelos.github.io/sudoku/" target="_blank">
    <img src="https://img.shields.io/badge/ACESSAR_O_JOGO-00D9FF?style=for-the-badge&logo=puzzle&logoColor=050505" alt="Acessar o Sudoku">
  </a>
  <a href="https://eliseuangelos.github.io/" target="_blank">
    <img src="https://img.shields.io/badge/SITE_PESSOAL-111827?style=for-the-badge&logo=googlechrome&logoColor=00D9FF" alt="Site Pessoal">
  </a>
  <a href="https://github.com/eliseuangelos" target="_blank">
    <img src="https://img.shields.io/badge/GITHUB-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub">
  </a>
  <a href="https://linkedin.com/in/eliseu-fernandes-laurindo" target="_blank">
    <img src="https://img.shields.io/badge/LINKEDIN-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="LinkedIn">
  </a>
  <a href="https://github.com/eliseuangelos/sudoku/actions/workflows/ci.yml" target="_blank">
    <img src="https://github.com/eliseuangelos/sudoku/actions/workflows/ci.yml/badge.svg" alt="Resultado dos testes (CI)">
  </a>
</p>

<p align="center"><strong>Um desafio de raciocínio lógico, concentração e estratégia.</strong></p>

---

## Sobre o projeto

O **Sudoku — Desafio de Lógica** é uma aplicação web interativa inspirada no tradicional jogo de Sudoku, em português, sem anúncios, sem cadastro e sem servidor. O tabuleiro 9 × 9 tem quatro níveis de dificuldade, dicas que explicam o raciocínio, um desafio diário igual para todos os jogadores, estatísticas e conquistas, impressão em A4 e funcionamento offline depois da primeira visita.

Tudo roda no navegador, em HTML, CSS e JavaScript puros, e é publicado gratuitamente no GitHub Pages.

**Acesse:** [eliseuangelos.github.io/sudoku](https://eliseuangelos.github.io/sudoku/)

## Objetivos do site

- Oferecer uma versão digital e acessível do Sudoku tradicional.
- Estimular raciocínio lógico, concentração, análise e resolução de problemas.
- Disponibilizar diferentes níveis para atender jogadores com experiências distintas.
- Permitir que o usuário acompanhe sua partida e utilize recursos de apoio quando necessário.
- Explorar, como projeto de aprendizagem, a implementação de regras, geração de desafios e interação em JavaScript.

## Funcionalidades

### Tabuleiro e partida

- Tabuleiro clássico com 9 linhas, 9 colunas e regiões de 3 × 3, com realce da linha, da coluna, do bloco e dos números iguais.
- Preenchimento por toque, mouse ou teclado; diferenciação entre valores originais, números do jogador e respostas reveladas.
- Anotações (candidatos) com botão na tela principal e limpeza automática das anotações vizinhas (pode ser desligada).
- Desfazer e refazer, cronômetro com pausa automática (aba oculta ou diálogo aberto) e indicador de progresso.
- Salvamento automático: a partida continua de onde parou, mesmo depois de fechar o navegador.

### Níveis de dificuldade

A dificuldade vem do **raciocínio necessário**, não da quantidade de números iniciais: cada desafio é classificado pela técnica mais difícil de que precisa e só é aceito se a lógica o resolver por completo, com solução única.

| Nível | Técnicas exigidas |
|---|---|
| **Fácil** | Único possível e Posição única (*Naked* e *Hidden Single*) |
| **Médio** | Candidatos bloqueados (*Locked Candidates*, *Pointing* e *Claiming*) |
| **Difícil** | Pares nus e ocultos (*Naked* e *Hidden Pair*) e *X-Wing* |
| **Especialista** | Trios nus e ocultos, *Swordfish*, *XY-Wing* e *XYZ-Wing* |

### Dicas que ensinam

O botão **Dica** (ou a tecla `H`) ajuda em três passos, cada um só se você pedir: **onde olhar** (a região é destacada), **qual técnica** usar e a **explicação completa** com a jogada, que pode ser preenchida por você ou pelo jogo. Se houver um número incorreto no tabuleiro, a dica avisa antes de qualquer outra coisa. Há ainda "Revelar uma resposta", "Verificar erros" e "Revelar solução completa" no menu.

### Desafio diário e compartilhamento

- O **desafio diário** sai da data (fuso de Brasília) e é igual para todos, sem servidor. O nível segue o dia da semana: domingo Especialista, segunda Fácil, terça Médio, quarta Médio, quinta Difícil, sexta Médio e sábado Difícil. A sequência de dias seguidos é registrada.
- Qualquer desafio pode ser **compartilhado por link**: quem abrir resolve exatamente o mesmo Sudoku. Links são validados (solução única) antes de abrir.

### Estatísticas, pontuação e conquistas

Partidas iniciadas, concluídas e abandonadas, percentual de conclusão, sequência de vitórias, melhores tempos e médias por nível, histórico recente e 13 conquistas. A pontuação é `Base × fator de tempo × fator de erros × fator de dicas`: o bônus de tempo tem teto (não premia a pressa), os fatores têm piso (quem usou ajuda ainda pontua) e a solução revelada não pontua. Os erros são contados em silêncio; um contador visível é opcional nas configurações.

### Impressão

Imprime o desafio (e, se quiser, o gabarito) em A4. O resultado pode variar conforme as configurações de impressão do navegador.

### Instalação e uso offline (PWA)

Depois da primeira visita o jogo funciona sem internet e pode ser instalado como aplicativo (Android, desktop e, no iPhone, "Adicionar à Tela de Início"). Quando sai uma versão nova, o jogo avisa e só atualiza quando você aceitar, sem interromper a partida.

### Acessibilidade

Navegação completa por teclado, rótulos para leitores de tela (inclusive anotações e conflitos), diálogos com nome, foco preso no menu aberto, botões e teclas com alvo de toque de pelo menos 44 px de altura, contraste verificado nos dois temas (claro e escuro) e respeito a `prefers-reduced-motion`.

### Privacidade

Sem cadastro, sem cookies, sem rastreadores e sem envio de dados: partidas, estatísticas e preferências ficam só neste navegador. Em **Configurações** é possível exportar um backup em JSON, importá-lo em outro aparelho ou apagar tudo. O símbolo da marca e o ícone da aba vêm do site do autor.

## Regras básicas do Sudoku

O objetivo é preencher as células vazias com números de 1 a 9, sem repetir valores:

1. Em cada linha.
2. Em cada coluna.
3. Em cada bloco de 3 × 3.

## Como jogar

1. Abra o [Sudoku](https://eliseuangelos.github.io/sudoku/).
2. Escolha o nível no menu (☰) ou comece pelo desafio diário.
3. Selecione uma célula vazia e informe o número com o teclado da tela ou o do computador.
4. Use **Anotações** para registrar possibilidades e **Dica** quando travar.
5. Conclua o tabuleiro respeitando as regras e veja o seu resultado.

Os recursos de revelação e solução completa são ferramentas de auxílio e podem reduzir o desafio pessoal da partida.

**Atalhos:** `1`–`9` preenchem · setas navegam · `Backspace`, `Delete` ou `0` apagam · `N` liga as anotações · `H` pede dica · `Ctrl+Z` desfaz · `Ctrl+Y` ou `Ctrl+Shift+Z` refaz · `Esc` fecha menu ou dica.

## Tecnologias utilizadas

| Tecnologia ou recurso | Aplicação |
|---|---|
| HTML5 | Estrutura do tabuleiro, controles, diálogos e texto de apoio. |
| CSS3 | Tema claro e escuro, layout responsivo (uma ou duas colunas), estados e impressão. |
| JavaScript (sem frameworks) | Interação, regras da partida, geração, dicas, estatísticas e PWA. |
| Web Worker | Geração de desafios fora da thread principal. |
| Service Worker | Cache offline e atualização segura. |
| GitHub Pages | Hospedagem estática gratuita. |
| GitHub Actions | Testes automáticos a cada Pull Request e push na `main`. |

## Arquitetura

Scripts clássicos, sem bundler nem etapa de build. Cada arquivo tem uma responsabilidade; só `app.js` toca a interface e só `sudoku-store.js` toca o `localStorage`.

| Arquivo | Responsabilidade |
|---|---|
| `sudoku-solver.js` | Técnicas lógicas como "passos" (colocação ou eliminação), avaliador de dificuldade e explicações em português. |
| `sudoku-engine.js` | Gerar, resolver, validar e classificar; sorteio com semente (determinístico); nível Especialista. |
| `sudoku-bank.js` | 300 desafios-base do nível Especialista (gerados por `tools/build-bank.js`). |
| `sudoku-store.js` | Armazenamento versionado, migração, reserva em memória, exportar/importar. |
| `sudoku-game.js` | Estado da partida: jogadas, histórico, cronômetro, contadores e salvamento validado. |
| `sudoku-profile.js` | Preferências, estatísticas, pontuação, conquistas e desafio diário. |
| `app.js` | Interface: tabuleiro, teclado, dicas, menu, diálogos, compartilhamento e impressão. |
| `boot.js` | Tema Dia/Noite, ano do rodapé e PWA (registro, atualização, instalação). |
| `sudoku-worker.js` | Gera desafios em segundo plano. |
| `sw.js` · `manifest.webmanifest` | Service Worker e manifesto do aplicativo instalável. |
| `day-night/` | Componente de tema do site do autor, usado sem alterações. |

Ordem de carga no `index.html`: solver → engine → bank → store → game → profile → app → day-night → boot.

**Armazenamento (`localStorage`).** Cada chave guarda um envelope `{v, t, d}` (versão do formato, instante e dados): `sudoku:game` (partida livre), `sudoku:daily`, `sudoku:stats`, `sudoku:prefs` e `sudoku:ach`. Dados gravados por uma versão mais nova nunca são apagados em silêncio (ganham cópia `sudoku:bak:…`), e o formato antigo `sudoku.save.v1` é migrado automaticamente. Se o navegador bloquear o armazenamento, o jogo continua com uma reserva em memória e avisa.

**Desafio diário determinístico.** A semente é `sudoku-diario-v1-AAAA-MM-DD`. Para que o desafio de uma data nunca mude, o algoritmo está congelado: `tests/fixtures/daily-golden.json` guarda os desafios de sete datas e os testes (em Node e no Chromium) exigem resultado idêntico. Se um dia for preciso mudar o gerador, crie uma versão nova (`v2`) em vez de alterar a `v1`.

## Execução local

```bash
git clone https://github.com/eliseuangelos/sudoku.git
cd sudoku
python3 -m http.server 8000
```

Acesse `http://localhost:8000/`. Abrir `index.html` direto (`file://`) também funciona para jogar, mas o modo offline (Service Worker) e o Worker de geração só existem em `http://` ou `https://`; sem eles o jogo gera os desafios na thread principal.

## Testes

```bash
node tests/run-tests.js          # testes unitários (testado com Node 22, sem dependências)
python3 tests/browser-tests.py   # testes de navegador (Playwright + Chromium)
python3 tests/browser-tests.py A,C   # só alguns grupos
node tools/bump-version.js --check   # versão consistente em todos os arquivos
```

Os testes de navegador exigem `pip install playwright` e `python -m playwright install chromium`. São herméticos: sobem um servidor local, não dependem da internet e recusam qualquer requisição externa inesperada. São mais de 200 verificações em 11 grupos: carga e SEO, jogabilidade, dicas, desafio diário (idêntico ao gerado em Node), links, preferências e backup, robustez (armazenamento bloqueado, várias abas, `file://`), PWA e offline, acessibilidade, 12 tamanhos de tela, desempenho e impressão. Um grupo com falha é repetido uma vez (`E2E_RETRIES=0` desativa). O GitHub Actions roda tudo a cada Pull Request.

Só o Chromium é testado automaticamente; Firefox, Safari e aparelhos reais valem uma conferência manual a cada versão.

## Publicar uma nova versão

1. Faça as alterações e rode os testes.
2. `node tools/bump-version.js 2.1.0` atualiza o número em `package.json`, `sw.js`, `app.js`, `sudoku-worker.js` e nos `?v=` do `index.html`.
3. Faça o commit e o push na `main`; o GitHub Pages publica sozinho.
4. Quem já usa o jogo vê "Nova versão disponível" e atualiza quando quiser. O cache da versão antiga é apagado na ativação.

Se algum dia o cache do Service Worker causar problema para todos, publique um `sw.js` que se desregistra:

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  self.registration.unregister().then(() => caches.keys()).then(ks => Promise.all(ks.map(k => caches.delete(k))))
));
```

**Ferramentas:** `tools/build-bank.js` (banco do Especialista), `tools/make-golden.js` (arquivo dourado do diário), `tools/make-og.py` (imagem de pré-visualização). Os ícones do aplicativo (`assets/icons`) foram gerados a partir do `favicon.svg`; para usar outra marca, substitua os três PNGs mantendo os tamanhos.

## Estrutura do repositório

```
index.html  style.css  app.js  boot.js
sudoku-solver.js  sudoku-engine.js  sudoku-bank.js  sudoku-store.js  sudoku-game.js  sudoku-profile.js  sudoku-worker.js
sw.js  manifest.webmanifest  favicon.svg
assets/   fonts/ (Inter e IBM Plex Mono, WOFF)  icons/ (PWA)  og/ (imagem de pré-visualização)
day-night/  componente de tema (site do autor)
tests/    run-tests.js  browser-tests.py  helpers.js  fixtures/
tools/    bump-version.js  build-bank.js  make-golden.js  make-og.py
docs/     SEO.md  site-root/ (robots.txt e sitemap.xml para a raiz do domínio)
.github/workflows/ci.yml
```

## Compatibilidade

O código usa recursos modernos do navegador (`<dialog>`, `inert`, `color-mix()`, `dvh`, Service Worker), presentes nas versões atuais de Chrome, Edge, Firefox e Safari desde 2022–2023; há valores de reserva para `color-mix()`. A suíte automática roda no Chromium.

## Fontes e licenças

As fontes **Inter** e **IBM Plex Mono** estão incluídas (subconjunto latino, WOFF) sob a SIL Open Font License 1.1; avisos e texto integral em `assets/fonts/LICENSES.txt`. Do IBM Plex Mono só estavam disponíveis os pesos Regular e Bold, que atendem aos pesos 500 e 600 usados no layout. O código do projeto tem todos os direitos reservados (arquivo `LICENSE`).

## Sobre o autor

Sou **Eliseu Fernandes Laurindo**, profissional com experiência em atividades administrativas e operacionais e estudante autodidata de tecnologia. Comecei a estudar HTML e CSS por volta de 2010 e, desde então, mantenho contato com fundamentos de JavaScript. Na adolescência, experimentei estruturas de jogos digitais; mais tarde, atuei como tutor de uma comunidade internacional e multiplataforma de MMORPG, mantive uma fanpage e desenvolvi scripts e calculadoras para auxiliar jogadores.

Hoje direciono essa curiosidade para projetos próprios de estudo e utilidade prática, explorando também as possibilidades da inteligência artificial. **Não sou desenvolvedor profissional nem possuo formação acadêmica específica em desenvolvimento de software.** Sou estudante e entusiasta de tecnologia e IA; este Sudoku é uma experiência de aprendizagem e experimentação, com apoio de documentação, testes e ferramentas digitais.

- **Projeto:** [Sudoku — Desafio de Lógica](https://eliseuangelos.github.io/sudoku/)
- **Site pessoal:** [eliseuangelos.github.io](https://eliseuangelos.github.io/)
- **GitHub:** [github.com/eliseuangelos](https://github.com/eliseuangelos)
- **LinkedIn:** [linkedin.com/in/eliseu-fernandes-laurindo](https://linkedin.com/in/eliseu-fernandes-laurindo)

---

<p align="center"><em>“Quanto mais aumenta nosso conhecimento, mais evidente fica nossa ignorância.”</em><br><strong>John F. Kennedy</strong></p>
