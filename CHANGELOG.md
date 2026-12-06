# Histórico de versões

## 2.0.0 — 26/11/2026

Versão que aplica o plano da auditoria técnica do projeto. O motor, o estado do jogo e a identidade visual foram preservados;
as mudanças são refatorações localizadas e recursos novos, sem backend e sem frameworks. Entre parênteses, o número do achado
(F-xx) ou do item do plano (P1/P2/P3) da auditoria.

### Correções e robustez (P1)
- O jogo não iniciava quando o navegador bloqueava o `localStorage`: agora joga com reserva em memória e avisa (F-01).
- "Novo Sudoku" e a troca de nível descartavam a partida sem perguntar: agora pedem confirmação quando há jogadas (F-02).
- Fontes e símbolo não dependem mais do Google Fonts: Inter e IBM Plex Mono são autohospedadas (F-03). A marca e o ícone da aba continuam vindo do site do autor.
- Removida a cópia quebrada de `browser-tests.py` da raiz; a suíte de navegador ficou hermética e isolada por grupo (F-04, F-13).
- GitHub Actions executa os testes a cada Pull Request e push na `main`; `package.json` com scripts (F-05).
- `count()` e `search()` não travam mais com pistas conflitantes; novo `validate()` e `solve()` exportados (F-06).
- Texto dos Créditos corrigido para refletir as dependências reais (F-03).

### Persistência e dados (P2)
- Armazenamento versionado numa camada única (`sudoku-store.js`); partida da v1 migrada automaticamente; dados de versão futura preservados em cópia (F-07).
- Estatísticas, recordes, sequência, histórico e conquistas; pontuação; preferências (som, anotações, realces, contador de erros, animação do tema).
- Exportar, importar e apagar dados em Configurações (o backup importado é tratado como dado não confiável: só números e valores validados chegam à tela); aviso ao alterar a mesma partida em outra aba (só quando o tabuleiro muda, não por causa do relógio).
- Cronômetro pausa com a aba oculta e com diálogos abertos (F-08).

### Interface e acessibilidade (P2)
- Botões **Anotações** e **Dica** na tela principal; anotações com pelo menos 9 px; ícones em SVG (F-14).
- Layout em duas colunas em telas largas e no celular na horizontal; tabuleiro de até 720 px (F-11).
- Diálogos com nome acessível, foco preso no menu, anotações e conflitos anunciados a leitores de tela, `timer` e `progressbar`, contraste dos números do jogador acima de 4,5:1 (F-15, F-16).
- Valores de reserva para navegadores sem `color-mix()`.
- Tema Dia/Noite: pré-aquecimento adiado (sem tarefa longa na carga) e opção de animação simples (F-10).
- Fanfarra pode ser desligada (F-18); gerações antigas têm o tempo limite cancelado (F-19).

### PWA e descoberta (P2)
- Manifesto, Service Worker (cache por versão, aviso de atualização, limpeza de caches antigos), uso offline e botão de instalar.
- SEO: título, descrição, `canonical`, Open Graph, Twitter Card, JSON-LD, texto de apoio, imagem de pré-visualização (F-17).
- `tools/bump-version.js` mantém a versão única em todos os arquivos; README reescrito e `LICENSE` adicionado (F-12).

### Recursos novos (P3)
- Dicas que ensinam (região, técnica, explicação) sobre as técnicas do avaliador (`sudoku-solver.js`, antes um laço sem registro de passos).
- Nível **Especialista** (trios, *Swordfish*, *XY-Wing*, *XYZ-Wing*) com banco de 300 desafios verificados e simetrias.
- **Desafio diário** determinístico (semente da data, algoritmo `v1` congelado e coberto por arquivo dourado).
- **Compartilhamento por link** (`?p=` e `?d=`), com validação de solução única.
- Pontuação e 13 conquistas.
- `rate()` aceita o nível máximo; `generate()` valida o nível (F-20); calibragem documentada (F-21).

### Verificação
- 44 testes unitários (incluindo verificações independentes de unicidade) e mais de 200 verificações de navegador em 11 grupos, herméticas e isoladas por grupo.
- O novo solver foi comparado ao avaliador antigo em centenas de puzzles (níveis 1 a 3: nenhuma divergência) e cada passo, inclusive o das técnicas novas, foi conferido contra a solução.

## 1.x

Versão inicial: três níveis, anotações, dica, verificação de erros, impressão, salvamento e tema claro/escuro.
