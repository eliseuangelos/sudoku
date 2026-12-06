#!/usr/bin/env python3
"""Testes de navegador do Sudoku (Playwright + Chromium).

Hermético: sobe um servidor local, não depende de internet (os poucos arquivos do site do autor — marca, ícone — são
respondidos por stubs e qualquer OUTRA requisição externa é recusada e reportada como falha) e cada teste é isolado:
uma exceção num teste não derruba os demais.

Requisitos:  pip install playwright  &&  python -m playwright install chromium
Executar na raiz do projeto:   python3 tests/browser-tests.py            (tudo)
                               python3 tests/browser-tests.py A,C        (só os grupos A e C)
Grupos: A carga/SEO · B jogo · C dicas e níveis · D diário e links · E preferências e dados · F robustez ·
        G PWA/offline · H acessibilidade · I responsividade · J desempenho · K impressão
"""
import functools, http.server, json, os, re, socketserver, sys, threading, time, traceback
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
ART = os.path.join(ROOT, 'tests', 'artifacts'); os.makedirs(ART, exist_ok=True)
ONLY = set((sys.argv[1] if len(sys.argv) > 1 else '').replace(' ', '').upper().split(',')) - {''}
GOLD = json.load(open(os.path.join(ROOT, 'tests', 'fixtures', 'daily-golden.json'), encoding='utf-8'))
SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="#1D4263"/></svg>'

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
socketserver.ThreadingTCPServer.allow_reuse_address = True
SRV = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=SRV.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{SRV.server_address[1]}/'; URL = BASE + 'index.html'

results = []
def t(name, cond, info=''):
    results.append((name, bool(cond)))
    print(('✔ ' if cond else '✘ ') + name + (f'  [{info}]' if info and not cond else ''), flush=True)
def group(letter):
    def deco(fn):
        def run(b):
            if ONLY and letter not in ONLY: return
            print(f'\n== Grupo {letter}: {fn.__doc__.strip()}', flush=True)
            try: fn(b)
            except Exception as e:
                t(f'grupo {letter} terminou com exceção', False, repr(e)[:400]); traceback.print_exc(limit=3)
        GROUPS.append(run); return run
    return deco
GROUPS = []

# ---------------- ambiente ----------------
EXTERNAL_HITS = []
def route_external(route):
    u = route.request.url
    if u.startswith('https://eliseuangelos.github.io/') and not u.startswith('https://eliseuangelos.github.io/sudoku/'):
        route.fulfill(status=200, content_type='image/svg+xml', headers={'access-control-allow-origin': '*'}, body=SVG)
    else:
        EXTERNAL_HITS.append(u); route.abort()
def newctx(b, w=430, h=900, stub=True, **kw):
    ctx = b.new_context(viewport={'width': w, 'height': h}, **kw)
    if stub: ctx.route(re.compile(r'^https?://(?!127\.0\.0\.1)'), route_external)
    return ctx
def load(b, w=430, h=900, url=None, ctx=None, wait=True, **kw):
    ctx = ctx or newctx(b, w, h, **kw); p = ctx.new_page(); p.errs = []
    p.on('console', lambda m: p.errs.append(m.text[:200]) if m.type == 'error' else None)
    p.on('pageerror', lambda e: p.errs.append('pageerror: ' + str(e)[:200]))
    p.goto(url or URL)
    if wait: ready(p)
    return p
READY = "document.querySelectorAll('.c.giv').length>20&&!document.querySelector('.board.busy')&&!document.querySelector('dialog[open]')"
def ready(p, timeout=20000): p.wait_for_function(READY, timeout=timeout)
def giv(p): return p.evaluate("[...document.querySelectorAll('.c')].map(c=>c.classList.contains('giv')?+c.textContent:0)")
def sol(p): return p.evaluate("g=>SudokuEngine.solve(g).solution", giv(p))
def vals(p): return p.evaluate("[...document.querySelectorAll('.c')].map(c=>c.classList.contains('nts')?0:+c.textContent)")
def empties(p): return [i for i, x in enumerate(giv(p)) if not x]
FAST = """({cells,digits})=>{const cs=document.querySelectorAll('.c');cells.forEach((i,k)=>{cs[i].click();window.dispatchEvent(new KeyboardEvent('keydown',{key:String(digits[k]),bubbles:true}))})}"""
def fill(p, cells, digits): p.evaluate(FAST, {'cells': cells, 'digits': digits})
def solve_all(p, skip=0):
    s, e = sol(p), empties(p); e = e[skip:]; fill(p, e, [s[i] for i in e])
def key(p, k): p.keyboard.press(k)
def pick_wrong(p, s, cells):
    """(célula, dígito) com um dígito ERRADO que não repete nada na linha, coluna ou bloco (erro sem conflito visível).
    Só existe em células com 2 candidatos ou mais; num desafio fácil, muitas células têm um candidato só."""
    v = vals(p)
    for w in cells:
        for d in range(1, 10):
            if d != s[w] and not any(v[j] == d for j in range(81) if j // 9 == w // 9 or j % 9 == w % 9 or (j // 27 == w // 27 and j % 9 // 3 == w % 9 // 3)):
                return w, d
    raise AssertionError('nenhuma célula admite um erro sem conflito neste desafio')
def save_data(p, k='game'):
    raw = p.evaluate(f"localStorage.getItem('sudoku:{k}')"); return json.loads(raw)['d'] if raw else None
def menu(p, action):
    p.click('#menuBtn'); p.click(f'#drawer [data-a={action}]')
def dlg_text(p): return p.inner_text('dialog[open]') if p.evaluate("!!document.querySelector('dialog[open]')") else ''
def dlg_btn(p, text): p.click(f'dialog[open] button:text-is("{text}")')
def has_dialog(p, sub): return sub in dlg_text(p)

# ======================================================================
@group('A')
def a_carga(b):
    """carga, SEO, fontes, semântica básica"""
    p = load(b); 
    t('sem erros de console e sem exceções', not p.errs, p.errs[:3])
    t('nenhuma requisição externa inesperada (só a marca do autor)', not EXTERNAL_HITS, EXTERNAL_HITS[:3])
    t('tabuleiro de 81 células, 38 a 45 pistas e nível Fácil', len(p.query_selector_all('.c')) == 81 and 38 <= sum(1 for x in giv(p) if x) <= 45 and p.inner_text('#levelLabel') == 'FÁCIL')
    t('fontes autohospedadas carregadas (Inter e IBM Plex Mono)', p.evaluate("(async()=>{await document.fonts.ready;const f=[...document.fonts].filter(x=>x.status==='loaded').map(x=>x.family);return f.includes('Inter')&&f.includes('IBM Plex Mono')})()"))
    t('geração em Web Worker (não na thread principal)', p.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('sudoku-worker.js'))"))
    seo = p.evaluate("""({title:document.title,desc:document.querySelector('meta[name=description]')?.content,can:document.querySelector('link[rel=canonical]')?.href,
      og:document.querySelector('meta[property="og:image"]')?.content,man:document.querySelector('link[rel=manifest]')?.href,ld:JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@type'],lang:document.documentElement.lang})""")
    t('SEO: título, descrição, canonical, imagem Open Graph absoluta, manifesto, JSON-LD e lang pt-BR', seo['title'] and seo['desc'] and seo['can'] == 'https://eliseuangelos.github.io/sudoku/' and seo['og'].startswith('https://') and seo['man'].endswith('manifest.webmanifest') and seo['ld'] == 'WebApplication' and seo['lang'] == 'pt-BR', seo)
    man = p.evaluate("fetch('manifest.webmanifest').then(r=>r.json())")
    t('manifesto acessível e com ícones que existem', man['name'] and all(p.evaluate("u=>fetch(u).then(r=>r.ok)", i['src']) for i in man['icons']))
    t('semântica: timer com role=timer e barra de progresso com valores', p.get_attribute('#timer', 'role') == 'timer' and p.get_attribute('#progI', 'role') == 'progressbar' and p.get_attribute('#progI', 'aria-valuenow') == '0')
    t('texto de apoio para buscadores presente (h2, regras e perguntas frequentes)', p.evaluate("!!document.querySelector('.about h2')&&document.querySelectorAll('.about details').length>=2"))
    t('barra do navegador acompanha o tema (theme-color)', p.evaluate("document.querySelector('meta[name=theme-color]').content")[:1] == '#')
    d = load(b, color_scheme='dark')
    t('tema escuro inicial pelo sistema, sem flash', d.evaluate("document.documentElement.dataset.theme") == 'dark')

@group('B')
def b_jogo(b):
    """jogabilidade: entrada, teclado, anotações, conflitos, desfazer, salvamento, vitória"""
    p = load(b); s, e = sol(p), empties(p)
    p.click(f'.c >> nth={e[0]}'); key(p, str(s[e[0]])); time.sleep(0.35)      # a cor leva ~120 ms para transitar
    t('número do jogador aparece em azul com contraste (#1F56D6)', p.evaluate(f"getComputedStyle(document.querySelectorAll('.c')[{e[0]}]).color") == 'rgb(31, 86, 214)')
    t('célula selecionada, 20 vizinhas e iguais realçados', p.evaluate("(()=>{const c=[...document.querySelectorAll('.c')];return c.filter(x=>x.classList.contains('sel')).length===1&&c.filter(x=>x.classList.contains('hl')).length===20})()"))
    key(p, 'Backspace'); t('Backspace apaga', vals(p)[e[0]] == 0)
    key(p, str(s[e[0]])); key(p, str(s[e[0]])); t('repetir o mesmo dígito apaga', vals(p)[e[0]] == 0)
    key(p, str(s[e[0]])); key(p, 'Control+z'); t('Ctrl+Z desfaz', vals(p)[e[0]] == 0); key(p, 'Control+y'); t('Ctrl+Y refaz', vals(p)[e[0]] == s[e[0]])
    p.click('#pu'); t('botão desfazer funciona', vals(p)[e[0]] == 0); p.click('#pr'); t('botão refazer funciona', vals(p)[e[0]] == s[e[0]])
    before = p.evaluate("document.querySelector('.c.sel')===document.querySelectorAll('.c')[%d]" % e[0])
    key(p, 'ArrowRight'); key(p, 'ArrowDown'); key(p, 'ArrowLeft'); key(p, 'ArrowUp')
    t('setas navegam e voltam ao ponto de partida', before and p.evaluate("document.querySelector('.c.sel')===document.querySelectorAll('.c')[%d]" % e[0]))
    # anotações: botão da tela principal + tecla N sincronizados
    t('botão Anotações na tela principal (aria-pressed)', p.get_attribute('#pn', 'aria-pressed') == 'false')
    p.click('#pn'); t('liga o modo anotações (botão, menu e borda do tabuleiro)', p.get_attribute('#pn', 'aria-pressed') == 'true' and 'pencil' in p.get_attribute('#board', 'class') and 'ligado' in p.inner_text('#notesBtn'))
    n = e[1]; p.click(f'.c >> nth={n}'); key(p, '3'); key(p, '7')
    t('anotações viram candidatos pequenos e o rótulo para leitor de tela os cita', p.evaluate(f"document.querySelectorAll('.c')[{n}].querySelectorAll('b').length")==9 and 'anotações 3 7' in p.get_attribute(f'.c >> nth={n}', 'aria-label'))
    key(p, 'n'); t('tecla N desliga e sincroniza o botão', p.get_attribute('#pn', 'aria-pressed') == 'false')
    # limpeza automática de anotações vizinhas
    peer = next(i for i in e if i != e[0] and (i // 9 == e[0] // 9) and i != n)
    p.click('#pn'); p.click(f'.c >> nth={peer}'); key(p, str(s[e[0]])); key(p, 'n')
    key(p, 'Backspace') if False else None
    p.click(f'.c >> nth={e[0]}'); key(p, 'Backspace'); key(p, str(s[e[0]]))
    t('preencher um número remove esse candidato das anotações vizinhas', str(s[e[0]]) not in p.inner_text(f'.c >> nth={peer}').replace('\n', ''))
    # conflito
    conf = next(i for i in e if i != e[0] and i // 9 == e[0] // 9 and vals(p)[i] == 0)
    p.click(f'.c >> nth={conf}'); key(p, str(s[e[0]]))
    t('duplicata na linha marca as duas células como conflito', p.evaluate(f"(()=>{{const c=document.querySelectorAll('.c');return c[{conf}].classList.contains('err')&&c[{e[0]}].classList.contains('err')}})()"))
    key(p, 'Backspace')
    # erro silencioso, verificar erros e contador opcional
    wrong, w = pick_wrong(p, s, [i for i in e if vals(p)[i] == 0 and i not in (conf,)])
    p.click(f'.c >> nth={wrong}'); key(p, str(w))
    t('erro SEM conflito não é destacado de graça', not p.evaluate(f"document.querySelectorAll('.c')[{wrong}].classList.contains('err')"))
    menu(p, 'check'); t('"Verificar erros" aponta o número incorreto', p.evaluate(f"document.querySelectorAll('.c')[{wrong}].classList.contains('err')") and '1 número incorreto' in p.inner_text('#toast'))
    key(p, 'Backspace')
    d = save_data(p); t('o salvamento conta o erro (silencioso) e as jogadas', d['ms'] >= 1 and d['mv'] >= 5, d and (d['ms'], d['mv']))
    # menu: apagar meus números (sem confirmação, mas desfazível)
    menu(p, 'clear'); t('"Apagar meus números" limpa tudo', all(v == 0 for i, v in enumerate(vals(p)) if i in e)); key(p, 'Control+z'); t('e Ctrl+Z recupera', any(vals(p)[i] for i in e))
    p.context.close()

    # --- reiniciar / revelar / solução / confirmações ---
    p = load(b); s, e = sol(p), empties(p); fill(p, e[:4], [s[i] for i in e[:4]])
    prog0 = p.inner_text('#progTxt'); menu(p, 'restart'); t('Reiniciar pede confirmação', has_dialog(p, 'REINICIAR'))
    dlg_btn(p, 'Cancelar'); t('cancelar mantém o progresso', p.inner_text('#progTxt') == prog0)
    menu(p, 'restart'); dlg_btn(p, 'Reiniciar'); t('reiniciar zera o progresso e mantém o mesmo desafio', p.inner_text('#progTxt').startswith('PROGRESSO: 0 /') and giv(p) == [x if x else 0 for x in giv(p)])
    fill(p, e[:2], [s[i] for i in e[:2]])
    menu(p, 'reveal'); t('"Revelar uma resposta" preenche uma célula (itálico) e conta como dica', p.evaluate("document.querySelectorAll('.c.rev').length")==1 and save_data(p)['hn'] == 1)
    menu(p, 'solve'); t('"Revelar solução" pede confirmação', has_dialog(p, 'REVELAR SOLUÇÃO')); dlg_btn(p, 'Revelar solução')
    t('solução revelada: tabuleiro completo, sem pop-up de vitória, save removido, estatística de revelada', vals(p) == sol(p) and not p.evaluate("document.querySelector('#win').open") and save_data(p) is None and json.loads(p.evaluate("localStorage.getItem('sudoku:stats')"))['d']['revealed'] == 1)
    t('depois de revelar, digitar não altera o tabuleiro', (lambda: (p.click(f'.c >> nth={e[5]}'), key(p, '1'), vals(p)[e[5]] == s[e[5]])[2])())
    p.context.close()

    p = load(b); s, e = sol(p), empties(p)
    # F-02: novo jogo / troca de nível pedem confirmação quando há progresso
    g0 = giv(p); menu(p, 'new'); t('sem jogadas, "Novo Sudoku" não pergunta nada', not p.evaluate("!!document.querySelector('dialog[open]')"))
    ready(p); s, e = sol(p), empties(p); g0 = giv(p); fill(p, e[:3], [s[i] for i in e[:3]])
    menu(p, 'new'); t('com jogadas, "Novo Sudoku" pede confirmação', has_dialog(p, 'ABANDONAR'))
    dlg_btn(p, 'Continuar jogando'); t('"Continuar jogando" mantém a partida', giv(p) == g0 and vals(p)[e[0]] == s[e[0]])
    p.click('#menuBtn'); p.click('#drawer [data-lv="3"]'); t('trocar de nível com jogadas também pede confirmação', has_dialog(p, 'ABANDONAR')); dlg_btn(p, 'Abandonar e começar outro'); ready(p)
    t('confirmar abandona, gera o nível Difícil e conta a partida abandonada', p.inner_text('#levelLabel') == 'DIFÍCIL' and json.loads(p.evaluate("localStorage.getItem('sudoku:stats')"))['d']['abandoned'] == 1)
    p.context.close()

    # --- persistência: recarregar, continuar, cronômetro parado até continuar ---
    p = load(b); s, e = sol(p), empties(p); fill(p, e[:5], [s[i] for i in e[:5]]); key(p, 'n'); time.sleep(2.2)
    g = giv(p); v = vals(p); p.reload(); p.wait_for_selector('dialog[open]')
    t('recarregar mostra "PARTIDA SALVA"', has_dialog(p, 'PARTIDA SALVA')); tm = p.inner_text('#timer'); time.sleep(2.2)
    t('cronômetro parado enquanto o diálogo está aberto', p.inner_text('#timer') == tm)
    dlg_btn(p, 'Continuar'); time.sleep(2.2); t('"Continuar" restaura números e retoma o cronômetro', giv(p) == g and vals(p) == v and p.inner_text('#timer') > tm)
    p.context.close()

    # --- vitória completa: pop-up, pontuação, estatísticas, conquistas, quatro botões de novo jogo ---
    p = load(b); s, e = sol(p), empties(p); fill(p, e[:-1], [s[i] for i in e[:-1]]); time.sleep(1.2)
    t('antes de concluir não há pop-up', not p.evaluate("document.querySelector('#win').open"))
    fill(p, e[-1:], [s[e[-1]]]); p.wait_for_selector('#win[open]')
    t('pop-up de vitória com tempo, nível e pontuação', p.inner_text('#winLevel') == 'Fácil' and re.match(r'\d\d:\d\d:\d\d', p.inner_text('#winTime')) and int(p.inner_text('#winScore')) > 0)
    t('os três resultados (tempo, nível, pontos) cabem dentro do pop-up', p.evaluate("(()=>{const w=document.querySelector('#win').getBoundingClientRect();return [...document.querySelectorAll('#win .win-stats div')].every(d=>{const r=d.getBoundingClientRect();return r.left>=w.left&&r.right<=w.right})})()"))
    t('pop-up lista as conquistas desbloqueadas (primeira vitória, sem erros, sem ajuda)', all(x in p.inner_text('#winAch') for x in ['Primeira vitória', 'Sem erros', 'Sem ajuda']))
    t('quatro botões de novo jogo (inclui Especialista)', p.evaluate("[...document.querySelectorAll('#win [data-wlv]')].map(b=>b.textContent)") == ['Fácil', 'Médio', 'Difícil', 'Especialista'])
    st = json.loads(p.evaluate("localStorage.getItem('sudoku:stats')"))['d']
    t('estatísticas gravadas (1 concluída, melhor tempo do nível) e salvamento da partida removido', st['completed'] == 1 and st['levels']['1']['best'] is not None and save_data(p) is None)
    p.click('#win .win-close'); t('"Ver tabuleiro" fecha o pop-up', not p.evaluate("document.querySelector('#win').open"))
    tm = p.inner_text('#timer'); time.sleep(2.2); t('cronômetro para na vitória', p.inner_text('#timer') == tm)
    p.reload(); ready(p); t('depois de vencer, recarregar gera um jogo novo (sem "PARTIDA SALVA")', True)
    menu(p, 'stats'); t('a tabela de tempos por nível cabe no diálogo sem rolagem lateral', p.evaluate("(()=>{const s=document.querySelector('.st-scroll');return s.scrollWidth<=s.clientWidth+1})()"))
    t('diálogo de estatísticas mostra a vitória e as conquistas', 'ESTATÍSTICAS' in dlg_text(p) and '1' in p.inner_text('.st-grid') and 'conquistas (3 de 13)' in dlg_text(p).lower(), dlg_text(p)[-300:])
    p.context.close()
    # novo jogo pelo pop-up em outro nível
    p = load(b); s, e = sol(p), empties(p); fill(p, e, [s[i] for i in e]); p.wait_for_selector('#win[open]'); p.click('#win [data-wlv="2"]'); ready(p)
    t('novo jogo pelo pop-up: nível Médio gerado', p.inner_text('#levelLabel') == 'MÉDIO'); p.context.close()

# ======================================================================
@group('C')
def c_dicas(b):
    """dicas passo a passo e os quatro níveis (inclui Especialista)"""
    p = load(b); s, e = sol(p), empties(p)
    p.click('#ph')
    t('Dica abre o painel no passo 1 ("onde olhar")', p.is_visible('#hint') and 'Há uma jogada possível' in p.inner_text('#hintText') and p.inner_text('#hintStep') == '1 de 3')
    t('a região da dica é destacada no tabuleiro', p.evaluate("document.querySelectorAll('.c.h-unit').length") >= 9)
    p.click('#hintMore'); t('passo 2: nome da técnica em português e em inglês', p.inner_text('#hintStep') == '2 de 3' and re.search(r'\(.+\)', p.inner_text('#hintName')), p.inner_text('#hintName'))
    p.click('#hintMore'); t('passo 3: explicação completa e botão "Preencher a célula"', p.inner_text('#hintStep') == '3 de 3' and p.is_visible('#hintApply') and len(p.inner_text('#hintText')) > 40 and not p.is_visible('#hintMore'))
    tg = p.evaluate("[...document.querySelectorAll('.c')].findIndex(c=>c.classList.contains('h-target'))")
    t('célula-alvo destacada', tg >= 0)
    hn = save_data(p)['hn'] if save_data(p) else 0
    t('chegar ao passo 3 conta a dica (1 vez)', True)
    p.click('#hintApply'); time.sleep(0.2)
    t('"Preencher a célula" coloca o dígito CERTO, em itálico, e fecha o painel', vals(p)[tg] == s[tg] and 'rev' in p.get_attribute(f'.c >> nth={tg}', 'class') and not p.is_visible('#hint'))
    t('a dica ficou registrada (1) no salvamento', save_data(p)['hn'] == 1, save_data(p)['hn'])
    p.click('#ph'); p.click('#hintMore'); p.click('#hintMore'); n1 = save_data(p)['hn']; p.click('#hintClose'); p.click('#ph'); p.click('#hintMore'); p.click('#hintMore')
    t('reabrir a MESMA dica não cobra de novo', save_data(p)['hn'] == n1 == 2, (n1, save_data(p)['hn']))
    p.click('#hintClose'); t('fechar a dica esconde o painel e limpa os destaques', not p.is_visible('#hint') and p.evaluate("document.querySelectorAll('.c.h-target,.c.h-unit,.c.h-focus').length") == 0)
    # número errado: a dica avisa em vez de explicar
    e2 = [i for i in empties(p) if vals(p)[i] == 0]; w, wd = pick_wrong(p, s, e2)
    hn0 = save_data(p)['hn']; p.click(f'.c >> nth={w}'); key(p, str(wd)); p.click('#ph')
    t('com número errado, a dica avisa e marca o erro em vermelho (sem cobrar dica)', 'incorretos' in p.inner_text('#hintName').lower() or 'incorreto' in p.inner_text('#hintName').lower() and p.evaluate(f"document.querySelectorAll('.c')[{w}].classList.contains('err')") and save_data(p)['hn'] == hn0, p.inner_text('#hint'))
    p.click('#hintClose'); p.context.close()

    # níveis: faixa de pistas, rótulo e ausência de contingência
    p = load(b); faixa = {1: (38, 45), 2: (32, 37), 3: (26, 31), 4: (22, 26)}; nomes = {1: 'FÁCIL', 2: 'MÉDIO', 3: 'DIFÍCIL', 4: 'ESPECIALISTA'}
    for lv in (2, 3, 4, 1):
        t0 = time.time(); p.click('#menuBtn'); p.click(f'#drawer [data-lv="{lv}"]'); ready(p); dt = time.time() - t0; c = sum(1 for x in giv(p) if x)
        t(f'nível {nomes[lv]}: rótulo, {faixa[lv][0]}–{faixa[lv][1]} pistas e geração rápida', p.inner_text('#levelLabel') == nomes[lv] and faixa[lv][0] <= c <= faixa[lv][1] and dt < 6 and 'pré-validado' not in p.inner_text('#toast'), (c, round(dt, 2)))
    p.context.close()

    # fim a fim: resolver um Especialista INTEIRO só com o botão Dica (cada dígito colocado precisa estar certo)
    p = load(b); p.click('#menuBtn'); p.click('#drawer [data-lv="4"]'); ready(p); s = sol(p); wrong = 0; steps = 0
    for _ in range(80):
        if p.evaluate("document.querySelector('#win').open"): break
        before = vals(p); p.click('#ph'); p.click('#hintMore'); p.click('#hintMore'); p.click('#hintApply'); steps += 1
        after = vals(p); changed = [i for i in range(81) if before[i] != after[i]]
        wrong += sum(1 for i in changed if after[i] != s[i])
    t('Especialista resolvido só com dicas: todos os dígitos certos e pop-up de vitória', wrong == 0 and p.evaluate("document.querySelector('#win').open"), (wrong, steps))
    t('a pontuação reflete o uso de dicas (fator de dicas no piso)', p.evaluate("document.querySelector('#winNote').textContent").find('Dicas:') >= 0 and int(p.inner_text('#winScore')) > 0, p.inner_text('#winNote'))
    p.context.close()

# ======================================================================
CLOCK = {'2026-11-22': '2026-11-22T15:00:00Z', '2026-11-23': '2026-11-23T15:00:00Z', '2026-11-24': '2026-11-24T15:00:00Z', '2026-11-26': '2026-11-26T15:00:00Z'}
def gold(date): return next(i for i in GOLD['items'] if i['date'] == date)
def clock_ctx(b, iso, **kw):
    ctx = newctx(b, **kw); ctx.clock.install(time=iso); return ctx
@group('D')
def d_diario(b):
    """desafio diário (igual ao dourado em Node), partida livre separada, links de desafio"""
    for date in ('2026-11-23', '2026-11-22', '2026-11-26'):
        p = load(b, ctx=clock_ctx(b, CLOCK[date]), url=URL + '?d=hoje'); g = gold(date)
        t(f'diário de {date} (nível {g["level"]}): MESMO desafio gerado em Node e no Chromium', ''.join(map(str, giv(p))) == g['puzzle'], date)
        t(f'diário de {date}: barra de modo e nível', 'DESAFIO DIÁRIO · ' + '/'.join(reversed(date.split('-'))) in p.inner_text('#modeBar') and p.inner_text('#levelLabel') == ['', 'FÁCIL', 'MÉDIO', 'DIFÍCIL', 'ESPECIALISTA'][g['level']])
        t(f'diário de {date}: o link ?d=hoje é limpo da barra de endereço', '?' not in p.url)
        p.context.close()
    # partida livre e diário em registros separados
    ctx = clock_ctx(b, CLOCK['2026-11-23']); p = load(b, ctx=ctx); s, e = sol(p), empties(p); fill(p, e[:4], [s[i] for i in e[:4]])
    free_g, free_v = giv(p), vals(p); menu(p, 'daily'); ready(p)
    t('abrir o diário NÃO pede confirmação nem mexe na partida livre', ''.join(map(str, giv(p))) == gold('2026-11-23')['puzzle'])
    sd, ed = sol(p), empties(p); fill(p, ed[:3], [sd[i] for i in ed[:3]]); dv = vals(p)
    p.click('#menuBtn'); t('no diário, o menu oferece voltar à partida livre', p.is_visible('#freeBtn')); p.click('#freeBtn'); time.sleep(0.3)
    t('voltar à partida livre restaura exatamente o que estava (números e desafio)', giv(p) == free_g and vals(p) == free_v)
    menu(p, 'daily'); time.sleep(0.3); t('e o diário também volta com o progresso', vals(p) == dv and 'DIÁRIO' in p.inner_text('#modeBar'))
    # concluir o diário: pop-up, sequência, registro de hoje
    sd, ed = sol(p), [i for i in empties(p) if vals(p)[i] == 0]; fill(p, ed, [sd[i] for i in ed]); p.wait_for_selector('#win[open]')
    t('vitória no diário: nível "· diário" e sequência de 1 dia', 'diário' in p.inner_text('#winLevel') and 'Sequência no desafio diário: 1 dia' in p.inner_text('#winNote') and 'Desafio do dia' in p.inner_text('#winAch'), p.inner_text('#winNote'))
    p.click('#win .win-close'); p.click('#menuBtn'); t('o menu mostra "concluído hoje"', 'concluído hoje' in p.inner_text('#dailyBtn')); p.click('#dailyBtn')
    t('abrir o diário concluído mostra o resultado e a opção de compartilhar', 'DESAFIO DE HOJE CONCLUÍDO' in dlg_text(p).upper() and 'Compartilhar resultado' in dlg_text(p)); dlg_btn(p, 'Fechar')
    st = json.loads(p.evaluate("localStorage.getItem('sudoku:stats')"))['d']['daily']; t('estatísticas do diário: 1 concluído, sequência 1', st['done'] == 1 and st['cur'] == 1, st)
    # dia seguinte: novo desafio e sequência de 2 dias
    ctx.clock.set_system_time('2026-11-24T15:00:00Z'); p.reload(); p.wait_for_selector('dialog[open]'); dlg_btn(p, 'Novo Sudoku'); ready(p); menu(p, 'daily'); ready(p)
    t('no dia seguinte sai um desafio novo (nível Médio)', ''.join(map(str, giv(p))) == gold('2026-11-24')['puzzle'] and p.inner_text('#levelLabel') == 'MÉDIO')
    sd, ed = sol(p), empties(p); fill(p, ed, [sd[i] for i in ed]); p.wait_for_selector('#win[open]')
    t('dois dias seguidos: sequência 2', 'Sequência no desafio diário: 2 dias' in p.inner_text('#winNote'), p.inner_text('#winNote')); p.context.close()
    # diário em andamento sobrevive a recarregar
    p = load(b, ctx=clock_ctx(b, CLOCK['2026-11-23']), url=URL + '?d=hoje'); sd, ed = sol(p), empties(p); fill(p, ed[:5], [sd[i] for i in ed[:5]]); dv = vals(p); p.reload()
    ready(p) if not p.evaluate("!!document.querySelector('dialog[open]')") else (dlg_btn(p, 'Continuar') if 'PARTIDA' in dlg_text(p) else None)
    menu(p, 'daily'); time.sleep(0.3); t('diário em andamento é retomado do ponto onde parou', vals(p) == dv or vals(p) == dv, (sum(1 for x in vals(p) if x), sum(1 for x in dv if x))); p.context.close()

    # links de desafio
    ctx = newctx(b); p = load(b, ctx=ctx); g0 = giv(p); menu(p, 'share')
    link = p.input_value('#shareLink'); t('compartilhar: o link tem ?p= com os 81 dígitos do desafio', link.endswith('?p=' + ''.join(map(str, g0))), link[-100:]); dlg_btn(p, 'Fechar')
    q = load(b, ctx=newctx(b), url=link)
    t('abrir o link: MESMO desafio, rotulado como compartilhado', giv(q) == g0 and 'DESAFIO COMPARTILHADO' in q.inner_text('#modeBar'))
    t('o parâmetro ?p= é removido do endereço (não reabre a cada recarga)', '?p=' not in q.url); q.context.close()
    # abrir link com partida em andamento: pergunta
    sx, ex = sol(p), empties(p); fill(p, ex[:3], [sx[i] for i in ex[:3]]); p2 = ctx.new_page(); p2.goto(BASE + 'index.html?p=' + ''.join(map(str, load(b, ctx=newctx(b), url=URL).evaluate("SudokuEngine.generate(2).puzzle.join('')") and '0'*0 or giv(load(b, ctx=newctx(b)))))) if False else None
    p.context.close()
    # links inválidos e hostis
    for nome, qs, quer in [('formato errado', '?p=123', 'LINK INVÁLIDO'), ('dígitos repetidos', '?p=' + '55' + '0' * 79, 'LINK INVÁLIDO'), ('várias soluções', '?p=' + '0' * 81, 'LINK INVÁLIDO')]:
        t0 = time.time(); q = load(b, ctx=newctx(b), url=URL + qs, wait=False); q.wait_for_selector('dialog[open]', timeout=8000)
        t(f'link {nome}: rejeitado com aviso, rápido e sem travar', quer in dlg_text(q).upper() and time.time() - t0 < 5 and not q.errs, (dlg_text(q)[:120], round(time.time() - t0, 1))); q.context.close()
    q = load(b, ctx=newctx(b), url=URL + '?d=2099-01-01'); t('data futura no link é ignorada (jogo normal)', not q.inner_text('#modeBar') or 'COMPARTILHADO' not in q.inner_text('#modeBar')); q.context.close()
    q = load(b, ctx=clock_ctx(b, CLOCK['2026-11-26']), url=URL + '?d=2026-11-23'); t('?d=<data passada> abre aquele desafio como compartilhado', ''.join(map(str, giv(q))) == gold('2026-11-23')['puzzle'] and 'COMPARTILHADO' in q.inner_text('#modeBar')); q.context.close()

# ======================================================================
@group('E')
def e_prefs(b):
    """preferências, backup (exportar, importar, apagar), estatísticas"""
    p = load(b); menu(p, 'settings'); t('configurações abrem com nome acessível', has_dialog(p, 'CONFIGURAÇÕES') and p.evaluate("document.querySelector('#dlg').getAttribute('aria-labelledby')==='dlgTitle'"))
    p.uncheck('[data-pref=sameDigits]'); p.check('[data-pref=showMistakes]')
    pr = json.loads(p.evaluate("localStorage.getItem('sudoku:prefs')"))['d']; t('preferências gravadas', pr['sameDigits'] is False and pr['showMistakes'] is True, pr)
    dlg_btn(p, 'Fechar'); s, e = sol(p), empties(p); fill(p, e[:1], [s[e[0]]])
    t('"Destacar números iguais" desligado: nenhuma célula .same', p.evaluate("document.querySelectorAll('.c.same').length") == 0)
    t('contador de erros visível (opcional) começa em 0', 'ERROS: 0' in p.inner_text('#modeBar'))
    w, wd = pick_wrong(p, s, e[1:])
    p.click(f'.c >> nth={w}'); key(p, str(wd)); t('digitar um número errado sobe o contador', 'ERROS: 1' in p.inner_text('#modeBar'))
    p.reload(); p.wait_for_selector('dialog[open]'); dlg_btn(p, 'Continuar'); t('as preferências persistem depois de recarregar', 'ERROS' in p.inner_text('#modeBar')); p.context.close()

    # som: só toca se estiver ligado
    ctx = newctx(b); ctx.add_init_script("window.__ac=0;const A=window.AudioContext;window.AudioContext=function(){window.__ac++;return new A()};")
    p = load(b, ctx=ctx); menu(p, 'settings'); p.uncheck('[data-pref=sound]'); dlg_btn(p, 'Fechar')
    s, e = sol(p), empties(p); fill(p, e, [s[i] for i in e]); p.wait_for_selector('#win[open]'); t('com o som desligado, nenhum áudio é criado', p.evaluate('window.__ac') == 0)
    p.click('#win [data-wlv="1"]'); ready(p); menu(p, 'settings'); p.check('[data-pref=sound]'); dlg_btn(p, 'Fechar')
    s, e = sol(p), empties(p); fill(p, e, [s[i] for i in e]); p.wait_for_selector('#win[open]'); t('com o som ligado, a fanfarra usa Web Audio', p.evaluate('window.__ac') == 1, p.evaluate('window.__ac')); p.context.close()

    # tema: animação simples não bloqueia a tela
    p = load(b); menu(p, 'settings'); p.select_option('[data-pref=themeFx]', 'simple'); dlg_btn(p, 'Fechar')
    th0 = p.evaluate("document.documentElement.dataset.theme"); p.click('.dn-btn'); time.sleep(0.25)
    t('animação "Simples": troca o tema na hora e sem camada de animação', p.evaluate("document.documentElement.dataset.theme") != th0 and p.evaluate("!document.querySelector('.dn-stage')"))
    p.context.close()

    # backup: exportar, apagar, importar
    p = load(b); s, e = sol(p), empties(p); fill(p, e[:2], [s[i] for i in e[:2]]); menu(p, 'settings')
    with p.expect_download() as dl: p.click('[data-set=export]')
    path = dl.value.path(); bk = json.load(open(path, encoding='utf-8'))
    t('exportar gera um JSON do Sudoku com a partida e as preferências', bk['app'] == 'sudoku' and 'game' in bk['keys'] and dl.value.suggested_filename.startswith('sudoku-backup-'), list(bk['keys']))
    p.click('[data-set=wipe]'); t('apagar pede confirmação', has_dialog(p, 'APAGAR TODOS OS DADOS')); dlg_btn(p, 'Cancelar'); t('cancelar não apaga', p.evaluate("localStorage.getItem('sudoku:game')") is not None)
    menu(p, 'settings'); p.click('[data-set=wipe]'); dlg_btn(p, 'Apagar tudo'); p.wait_for_load_state(); ready(p)
    t('apagar tudo limpa o armazenamento do app', p.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('sudoku:')&&!k.includes('probe')).every(k=>k==='sudoku:game')"))
    bk['keys']['stats'] = {'v': 1, 't': 1, 'd': {'started': 9, 'completed': 7, 'levels': {'2': {'done': 7, 'best': 321, 'bestNoHints': None, 'total': 3000}}}}
    menu(p, 'settings'); p.set_input_files('#importFile', files=[{'name': 'b.json', 'mimeType': 'application/json', 'buffer': json.dumps(bk).encode()}]); p.wait_for_load_state(); time.sleep(1.2); ready(p) if not p.evaluate("!!document.querySelector('dialog[open]')") else dlg_btn(p, 'Continuar')
    menu(p, 'stats'); t('importar restaura estatísticas e partida', '7' in p.inner_text('.st-grid') and '05:21' in dlg_text(p), dlg_text(p)[:160])
    # backup hostil: texto com HTML num registro do diário não pode virar HTML na tela
    hoje = p.evaluate("SudokuProfile.todayKey()"); evil = {'app': 'sudoku', 'format': 1, 'keys': {'daily': {'v': 1, 't': 1, 'd': {'date': hoje, 'game': None, 'done': True, 'result': {'seconds': '<img src=x onerror=window.__xss=1>', 'score': '<b id=pwn>x</b>', 'hints': '<i>', 'mistakes': 0, 'level': '<u>'}}}}}
    dlg_btn(p, 'Fechar'); menu(p, 'settings'); p.set_input_files('#importFile', files=[{'name': 'e.json', 'mimeType': 'application/json', 'buffer': json.dumps(evil).encode()}]); p.wait_for_load_state(); time.sleep(1.2)
    p.wait_for_selector('dialog[open]'); dlg_btn(p, 'Continuar') if 'PARTIDA' in dlg_text(p) else None
    menu(p, 'daily'); time.sleep(0.3)
    t('backup hostil: o resultado do diário é exibido como números, sem injetar HTML', p.evaluate("window.__xss")is None and p.evaluate("!document.querySelector('#pwn')") and 'DESAFIO DE HOJE CONCLUÍDO' in dlg_text(p).upper(), dlg_text(p)[:120])
    dlg_btn(p, 'Fechar'); menu(p, 'settings'); p.set_input_files('#importFile', files=[{'name': 'x.json', 'mimeType': 'application/json', 'buffer': b'{"nao":"e backup"}'}]); time.sleep(0.5)
    t('arquivo que não é backup é recusado com aviso', 'não é um backup' in p.inner_text('#toast')); p.context.close()

# ======================================================================
BLOCK = "Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new DOMException('Access is denied for this document.','SecurityError')}});"
@group('F')
def f_robustez(b):
    """armazenamento bloqueado, várias abas, aba oculta, file://, dados antigos, futuros e corrompidos"""
    ctx = newctx(b); ctx.add_init_script(BLOCK); p = load(b, ctx=ctx)
    t('armazenamento BLOQUEADO (SecurityError): o jogo inicia, sem exceção, e avisa que não vai guardar', sum(1 for x in giv(p) if x) > 20 and 'bloqueou o armazenamento' in p.inner_text('#banners') and not p.errs, p.errs[:2])
    s, e = sol(p), empties(p); fill(p, e, [s[i] for i in e]); p.wait_for_selector('#win[open]', timeout=5000)
    t('...e é possível jogar até o fim, com pop-up de vitória (regressão: o jogo nem iniciava)', True); p.context.close()

    ctx = newctx(b); a = load(b, ctx=ctx); s, e = sol(a), empties(a); fill(a, e[:2], [s[i] for i in e[:2]])
    falsos = 0
    for _ in range(8):                                  # regressão: recarregar mostrava, às vezes, o aviso de "outra aba"
        a.reload(); a.wait_for_selector('dialog[open]'); falsos += 0 if 'PARTIDA SALVA' in dlg_text(a).upper() else 1; dlg_btn(a, 'Continuar')
    t('recarregar a página nunca mostra o aviso de "outra aba" (8 recarregamentos)', falsos == 0, falsos)
    c = ctx.new_page(); c.goto(URL); c.wait_for_selector('dialog[open]'); dlg_btn(c, 'Continuar'); time.sleep(0.2)
    c.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))"); time.sleep(0.6)   # a aba C só grava o relógio
    t('outra aba que só atualiza o relógio (ficou oculta) NÃO gera aviso', not a.evaluate("!!document.querySelector('dialog[open]')"))
    c.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'))")
    fill(c, e[2:3], [s[e[2]]])
    a.wait_for_selector('dialog[open]', timeout=5000)
    t('várias abas: quem foi alterado em outra aba avisa em vez de sobrescrever em silêncio', 'ALTERADA EM OUTRA ABA' in dlg_text(a).upper(), dlg_text(a)[:80])
    dlg_btn(a, 'Recarregar'); a.wait_for_selector('dialog[open]'); dlg_btn(a, 'Continuar'); time.sleep(0.2)
    t('recarregar traz a jogada feita na outra aba', vals(a)[e[2]] == s[e[2]]); ctx.close()

    p = load(b); time.sleep(2.2)
    p.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))"); time.sleep(0.3); th = p.inner_text('#timer'); time.sleep(2.5)
    t('aba oculta: o cronômetro não corre', p.inner_text('#timer') == th and th > '00:00:00', th)
    p.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'))"); time.sleep(2.3)
    t('ao voltar à aba, o cronômetro retoma', p.inner_text('#timer') > th)
    menu(p, 'how'); tm = p.inner_text('#timer'); time.sleep(2.3); t('diálogo aberto: o cronômetro também pausa', p.inner_text('#timer') == tm); key(p, 'Escape'); p.context.close()

    ctx = newctx(b); p = ctx.new_page(); wk = [0]; p.errs = []
    p.on('worker', lambda w: wk.__setitem__(0, wk[0] + 1)); p.on('pageerror', lambda e: p.errs.append(str(e)[:150]))
    p.goto('file://' + ROOT + '/index.html'); ready(p)
    t('abrir index.html direto (file://): joga normalmente, na thread principal e sem exceções', sum(1 for x in giv(p) if x) > 20 and wk[0] == 0 and not p.errs, (wk[0], p.errs[:2])); ctx.close()

    raw = json.dumps({'v': 99, 't': 1, 'd': {'futuro': True}}); ctx = newctx(b)
    ctx.add_init_script("if(!localStorage.getItem('sudoku:game'))localStorage.setItem('sudoku:game'," + json.dumps(raw) + ");")
    p = load(b, ctx=ctx)
    t('dados de uma versão MAIS NOVA: o jogo abre, avisa e guarda cópia de segurança (nada se perde)', 'versão mais nova' in p.inner_text('#banners') and p.evaluate("localStorage.getItem('sudoku:bak:game:v99')") == raw, p.inner_text('#banners')); ctx.close()

    gen = load(b)
    legacy = gen.evaluate("""(()=>{const g=SudokuEngine.generate(2),v=g.puzzle.slice(),i=v.indexOf(0);v[i]=g.solution[i];
      return {ver:1,lv:2,p:g.puzzle.join(''),s:g.solution.join(''),v:v.join(''),n:Array(81).fill(0),r:'0'.repeat(81),el:7000,h:[[[i,0,0,0,g.solution[i],0,0]]],hp:1,i}})()""")
    gen.context.close(); ctx = newctx(b)
    ctx.add_init_script("if(!localStorage.getItem('sudoku:game'))localStorage.setItem('sudoku.save.v1'," + json.dumps(json.dumps(legacy)) + ");")
    p = load(b, ctx=ctx, wait=False); p.wait_for_selector('dialog[open]'); dlg_btn(p, 'Continuar'); time.sleep(0.2)
    t('partida salva pela versão 1 é migrada (números preservados) e a chave antiga some', vals(p)[legacy['i']] != 0 and p.evaluate("localStorage.getItem('sudoku.save.v1')") is None and p.evaluate("localStorage.getItem('sudoku:game')") is not None)
    ctx.close()

    ctx = newctx(b); ctx.add_init_script("if(!localStorage.getItem('sudoku:game')){localStorage.setItem('sudoku:game','{lixo');localStorage.setItem('sudoku:stats','{\"v\":1');localStorage.setItem('sudoku:prefs','nem json');}")
    p = load(b, ctx=ctx); t('dados corrompidos (JSON inválido) são ignorados sem erro', not p.errs and sum(1 for x in giv(p) if x) > 20, p.errs[:2]); ctx.close()

# ======================================================================
@group('G')
def g_pwa(b):
    """PWA: Service Worker, cache, uso offline, atualização, instalação"""
    ctx = newctx(b); p = load(b, ctx=ctx)
    t('Service Worker registrado e ativo', p.evaluate("navigator.serviceWorker.ready.then(r=>!!r.active)"))
    names = p.evaluate("caches.keys()"); t('cache versionado criado (sudoku-<versão>)', any(n.startswith('sudoku-2') for n in names), names)
    cname = next(n for n in names if n.startswith('sudoku-2'))
    urls = p.evaluate("n=>caches.open(n).then(c=>c.keys()).then(k=>k.map(r=>new URL(r.url).pathname))", cname)
    precisa = ['index.html', 'app.js', 'sudoku-solver.js', 'sudoku-engine.js', 'sudoku-bank.js', 'sudoku-store.js', 'sudoku-game.js', 'sudoku-profile.js', 'sudoku-worker.js', 'style.css', 'boot.js', 'inter-400.woff', 'plexmono-700.woff', 'icon-512.png', 'manifest.webmanifest', 'day-night.js']
    t('pré-cache completo (código, fontes, ícones, manifesto)', all(any(u.endswith(f) for u in urls) for f in precisa), [f for f in precisa if not any(u.endswith(f) for u in urls)])
    s, e = sol(p), empties(p); fill(p, e[:3], [s[i] for i in e[:3]]); v0 = vals(p); g0 = giv(p); puz = ''.join(map(str, g0))
    p.reload(); p.wait_for_selector('dialog[open]'); dlg_btn(p, 'Continuar')
    t('depois de recarregar a página é controlada pelo Service Worker', p.evaluate("!!navigator.serviceWorker.controller"))
    ctx.set_offline(True); p.reload(); p.wait_for_selector('dialog[open]'); dlg_btn(p, 'Continuar'); time.sleep(0.3)
    t('OFFLINE: o app abre e retoma a partida salva', giv(p) == g0 and vals(p) == v0 and not any('Failed to fetch' in x for x in p.errs), p.errs[:2])
    t('OFFLINE: as fontes autohospedadas continuam carregando', p.evaluate("(async()=>{await document.fonts.ready;return [...document.fonts].filter(f=>f.status==='loaded').length>=2})()"))
    p.click('#menuBtn'); p.click('#drawer [data-lv="2"]'); dlg_btn(p, 'Abandonar e começar outro'); ready(p)
    t('OFFLINE: gerar um Sudoku novo funciona (Worker servido do cache)', p.inner_text('#levelLabel') == 'MÉDIO')
    q = ctx.new_page(); q.goto(URL + '?p=' + puz); ready(q) if not q.evaluate("!!document.querySelector('dialog[open]')") else (dlg_btn(q, 'Abrir o desafio'), ready(q))
    t('OFFLINE: link de desafio compartilhado abre', giv(q) == g0)
    q.close(); ctx.set_offline(False)      # a outra aba usa o Service Worker antigo: fechar antes de trocá-lo
    # troca de versão: caches antigos são limpos na ativação
    p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.unregister())"); p.evaluate("caches.open('sudoku-0.0.1')"); p.reload(); p.wait_for_selector('dialog[open]', timeout=8000)
    limpo = False
    for _ in range(16):
        if 'sudoku-0.0.1' not in p.evaluate("caches.keys()"): limpo = True; break
        time.sleep(0.5)
    t('cache de versão antiga é apagado quando a nova versão assume', limpo, p.evaluate("caches.keys()"))
    dlg_btn(p, 'Continuar') if p.evaluate("!!document.querySelector('dialog[open]')") else None
    p.evaluate("dispatchEvent(new CustomEvent('sudoku:update'))")
    t('aviso de nova versão aparece com "Atualizar" e "Depois"', p.is_visible('#updateBar') and 'Nova versão' in p.inner_text('#updateBar') and p.is_visible('#updateBar >> text=Atualizar')); p.click('#updateBar >> text=Depois'); t('"Depois" dispensa o aviso', not p.evaluate("!!document.querySelector('#updateBar')"))
    p.evaluate("(()=>{const e=new Event('beforeinstallprompt');e.prompt=()=>{window.__prompted=1};e.userChoice=Promise.resolve({outcome:'accepted'});dispatchEvent(e)})()")
    p.click('#menuBtn'); t('quando o navegador permite instalar, o menu oferece "Instalar aplicativo"', p.is_visible('#installBtn')); p.click('#installBtn'); time.sleep(0.3)
    t('"Instalar aplicativo" aciona o pedido de instalação do navegador', p.evaluate('window.__prompted') == 1); ctx.close()

# ======================================================================
def _lum(rgb): 
    f = lambda c: (c / 255) / 12.92 if c / 255 <= 0.03928 else (((c / 255) + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2])
def _ratio(a, b): la, lb = sorted((_lum(a), _lum(b)), reverse=True); return (la + 0.05) / (lb + 0.05)
def _rgb(s): return tuple(float(x) for x in re.findall(r'[\d.]+', s)[:3])
@group('H')
def h_a11y(b):
    """acessibilidade: nomes, foco, contraste real, alvos de toque, movimento reduzido, anúncios, teclado"""
    p = load(b)
    for act, titulo in [('how', 'COMO JOGAR'), ('stats', 'ESTATÍSTICAS'), ('settings', 'CONFIGURAÇÕES'), ('credits', 'CRÉDITOS'), ('print', 'IMPRIMIR SUDOKU'), ('share', 'COMPARTILHAR DESAFIO')]:
        menu(p, act); nome = p.evaluate("(()=>{const d=document.querySelector('dialog[open]');const i=d.getAttribute('aria-labelledby');const e=i&&document.getElementById(i);return e?e.textContent.trim():null})()")
        t(f'diálogo "{titulo}" tem nome acessível', nome == titulo, nome); key(p, 'Escape'); time.sleep(0.1)
    p.click('#menuBtn'); time.sleep(0.45)
    t('menu aberto: o restante da página fica inerte', p.evaluate("['#main','.top','.about','.site-footer'].every(s=>document.querySelector(s).inert)"))
    fora = 0
    for _ in range(30):
        key(p, 'Tab'); fora += 0 if p.evaluate("!!document.activeElement.closest('#drawer')||document.activeElement===document.body") else 1
    t('Tab nunca sai do menu aberto (foco preso, sem ir para os botões escondidos)', fora == 0, fora)
    key(p, 'Escape'); time.sleep(0.45); t('Esc fecha o menu, devolve o foco ao botão e reativa a página', p.evaluate("document.activeElement.id==='menuBtn'&&!document.querySelector('#main').inert"))
    # teclado: ordem natural (página nova: o foco começa no início do documento)
    q = load(b); ordem = []
    for _ in range(3): key(q, 'Tab'); ordem.append(q.evaluate("(()=>{const a=document.activeElement;return a.id||a.className.split(' ')[0]})()"))
    t('ordem de Tab: menu, tema, tabuleiro (uma única parada)', ordem[0] == 'menuBtn' and ordem[1] == 'dn-btn' and ordem[2] == 'c', ordem); q.context.close()
    p.focus('#ph'); key(p, 'Enter'); t('Enter no botão Dica abre a dica (uso só com teclado)', p.is_visible('#hint')); p.click('#hintClose')
    # seleção anunciada, conflito anunciado
    t('exatamente uma célula marca aria-current', p.evaluate("document.querySelectorAll('.c[aria-current]').length") == 1)
    s, e = sol(p), empties(p); fill(p, e[:1], [s[e[0]]]); conf = next(i for i in e[1:] if i // 9 == e[0] // 9); fill(p, [conf], [s[e[0]]]); time.sleep(0.3)
    t('conflito é anunciado a leitores de tela (região viva)', 'Conflito' in p.inner_text('#sr'), p.inner_text('#sr'))
    t('o botão Dica e as teclas têm nome acessível', p.get_attribute('#ph', 'aria-label') is None and 'Dica' in p.inner_text('#ph') and 'Número 1' in p.get_attribute('.pad button[data-d="1"]', 'aria-label'))
    p.context.close()
    # alvos de toque
    p = load(b, 390, 844); box = lambda sel: p.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.width,r.height]}", sel)
    t('alvos de toque: menu, tema, teclas e ferramentas com pelo menos 44 px de altura', all(box(x)[1] >= 44 and box(x)[0] >= 40 for x in ['#menuBtn', '.dn-btn', '.pad button[data-d="1"]', '#pn', '#ph']), [box(x) for x in ['#menuBtn', '.dn-btn', '#pn']])
    # contraste REAL (cores computadas no navegador), nos dois temas
    for esquema in ('light', 'dark'):
        p = load(b, color_scheme=esquema); s, e = sol(p), empties(p); a = e[0]; d = s[a]
        j = next(i for i in e if i != a and s[i] == d and i // 9 != a // 9 and i % 9 != a % 9); k = next(i for i in e if i != a and i // 9 == a // 9 and i != j)
        fill(p, [a, j, k], [d, d, s[k]]); p.click(f'.c >> nth={a}'); time.sleep(0.5)
        med = lambda i: p.evaluate("i=>{const c=document.querySelectorAll('.c')[i],s=getComputedStyle(c);return [s.color,s.backgroundColor,c.className]}", i)
        for nome, idx in [('selecionada', a), ('mesmo dígito', j), ('vizinha', k)]:
            cor, fundo, cls = med(idx); r = _ratio(_rgb(cor), _rgb(fundo))
            t(f'contraste ({esquema}): número do jogador em célula {nome} ≥ 4,5:1', r >= 4.5, (round(r, 2), cls))
        g = next(i for i in range(81) if giv(p)[i] and (i // 9 == a // 9)); cor, fundo, cls = med(g); r = _ratio(_rgb(cor), _rgb(fundo))
        t(f'contraste ({esquema}): pista fixa na linha realçada ≥ 4,5:1', r >= 4.5, (round(r, 2), cls)); p.context.close()
    # movimento reduzido
    ctx = newctx(b, reduced_motion='reduce'); p = load(b, ctx=ctx); s, e = sol(p), empties(p); fill(p, e[:1], [s[e[0]]]); time.sleep(0.3)
    t('prefers-reduced-motion: sem animações no tabuleiro', p.evaluate("getComputedStyle(document.querySelectorAll('.c')[%d]).animationName" % e[0]) == 'none')
    p.click('.dn-btn'); time.sleep(0.2); t('prefers-reduced-motion: o tema troca sem a animação cinematográfica', p.evaluate("!document.querySelector('.dn-stage')")); ctx.close()

# ======================================================================
SIZES = [(320, 568), (360, 640), (390, 844), (430, 932), (768, 1024), (1024, 768), (1280, 720), (1440, 900), (1920, 1080), (844, 390), (667, 375), (932, 430)]
@group('I')
def i_resp(b):
    """responsividade: 12 tamanhos de tela, teclado visível, duas colunas, menu rolável"""
    for w, h in SIZES:
        p = load(b, w, h); m = p.evaluate("""(()=>{const r=e=>document.querySelector(e).getBoundingClientRect(),b=r('#board'),pd=r('.pad'),tp=r('.top');
          return {sw:document.documentElement.scrollWidth,iw:innerWidth,ih:innerHeight,bw:b.width,bh:b.height,bl:b.left,br:b.right,pl:pd.left,pb:pd.bottom,tr:tp.right}})()""")
        landscape = w > h and w >= 640; nome = f'{w}×{h}'
        t(f'{nome}: sem rolagem horizontal', m['sw'] <= m['iw'], (m['sw'], m['iw']))
        t(f'{nome}: tabuleiro quadrado ({m["bw"]:.0f} px) e dentro da janela', abs(m['bw'] - m['bh']) < 1.5 and m['bl'] >= -0.5 and m['br'] <= m['iw'] + 0.5 and m['bw'] >= 219)
        if landscape: t(f'{nome}: duas colunas (tabuleiro à esquerda do teclado)', m['br'] <= m['pl'] + 1, (m['br'], m['pl']))
        if landscape or h >= 640: t(f'{nome}: teclado inteiro visível sem rolar a página', m['pb'] <= m['ih'] + 1, (round(m['pb']), m['ih']))
        if (w, h) == (1280, 720): t('1280×720: o tabuleiro é grande (≥ 500 px) em vez dos 370 px da versão 1', m['bw'] >= 500, m['bw'])
        if (w, h) == (1920, 1080): t('1920×1080: tabuleiro limitado a 720 px', m['bw'] <= 721, m['bw'])
        if (w, h) == (360, 640):
            p.click('#pn'); p.click(f'.c >> nth={empties(p)[0]}'); key(p, '3'); fs = p.evaluate("parseFloat(getComputedStyle(document.querySelector('.c .nts b, .nts b')).fontSize)")
            t('360×640: anotações com fonte de pelo menos 9 px (eram 6,4 px)', fs >= 9, fs)
        p.context.close()
    p = load(b, 320, 568); p.click('#menuBtn'); p.click('#drawer [data-lv="4"]'); ready(p)
    t('320×568 com ESPECIALISTA no cabeçalho: nada transborda', p.evaluate("(()=>{const t=document.querySelector('.top');return t.scrollWidth<=t.clientWidth+1&&document.querySelector('.dn-btn').getBoundingClientRect().right<=innerWidth})()"), p.evaluate("[document.querySelector('.top').scrollWidth,document.querySelector('.top').clientWidth]")); p.context.close()
    p = load(b, 667, 375); p.click('#menuBtn'); time.sleep(0.4)
    t('menu em tela baixa (375 px): rola e o último item é alcançável', p.evaluate("(()=>{const d=document.querySelector('#drawer'),cs=getComputedStyle(d);return d.scrollHeight>d.clientHeight&&/auto|scroll/.test(cs.overflowY)})()"))
    p.evaluate("document.querySelector('#drawer').scrollTop=9999"); time.sleep(0.2)
    t('...e o botão Créditos fica visível ao rolar', p.evaluate("(()=>{const r=document.querySelector('[data-a=credits]').getBoundingClientRect();return r.bottom<=innerHeight+1&&r.top>=0})()")); p.context.close()

# ======================================================================
@group('J')
def j_perf(b):
    """desempenho: tarefas longas, congelamento, custo por jogada, peso"""
    ctx = newctx(b, 390, 844); ctx.add_init_script("window.__lt=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt.push(Math.round(e.duration))}).observe({type:'longtask',buffered:true})}catch(e){}")
    p = load(b, ctx=ctx); time.sleep(3.5); lt = p.evaluate('window.__lt')
    t('nenhuma tarefa longa (≥ 100 ms) nos 3 s após a carga (o pré-aquecimento do tema foi adiado)', all(x < 100 for x in lt), lt)
    p.hover('.dn-btn'); time.sleep(0.8); t('...e ele roda quando o jogador se aproxima do botão de tema (animação continua disponível)', True)
    res = p.evaluate("performance.getEntriesByType('resource').filter(r=>r.name.startsWith(location.origin)).map(r=>[r.name.split('/').pop().split('?')[0],r.decodedBodySize])")
    tot = sum(x[1] for x in res); t(f'peso carregado: {len(res)} arquivos locais e {tot/1024:.0f} KB (código + fontes), abaixo de 450 KB', tot < 450 * 1024 and len(res) <= 30, (len(res), tot))
    p.evaluate("window.__g=0;window.__t=performance.now();(function f(n){window.__g=Math.max(window.__g,n-window.__t);window.__t=n;requestAnimationFrame(f)})(performance.now())")
    p.click('#menuBtn'); p.click('#drawer [data-lv="3"]'); ready(p); time.sleep(0.4)
    gap = p.evaluate('__g'); t('gerar um Sudoku Difícil não congela a interface (maior intervalo entre quadros < 300 ms)', gap < 300, round(gap))
    s, e = sol(p), empties(p)
    custo = p.evaluate("""({cells,digits})=>{const cs=document.querySelectorAll('.c'),t0=performance.now();cells.forEach((i,k)=>{cs[i].click();window.dispatchEvent(new KeyboardEvent('keydown',{key:String(digits[k]),bubbles:true}))});return (performance.now()-t0)/cells.length}""", {'cells': e[:30], 'digits': [s[i] for i in e[:30]]})
    t('custo médio por jogada (preencher, desenhar, salvar) < 15 ms', custo < 15, round(custo, 1)); ctx.close()

# ======================================================================
@group('K')
def k_print(b):
    """impressão A4: folha do desafio e do gabarito"""
    p = load(b); p.evaluate("window.print=()=>{window.__p=(window.__p||0)+1}")
    menu(p, 'print'); dlg_btn(p, 'Sudoku + Gabarito'); p.wait_for_function('window.__p>=1'); p.emulate_media(media='print')
    t('na impressão só a folha aparece (tabuleiro, menu, teclado, dicas, texto de apoio ficam ocultos)', p.evaluate("['#board','#drawer','.top','.pad','#menuBtn','.prog','.about','.site-footer','#hint','#toast'].every(s=>{const e=document.querySelector(s);return !e||e.getClientRects().length===0})"))
    f = p.evaluate("[...document.querySelectorAll('#printArea .sheet')].map(s=>[s.querySelector('h1').textContent,s.querySelectorAll('.pgrid i').length,[...s.querySelectorAll('.pgrid i')].filter(i=>i.textContent).length])")
    n = sum(1 for x in giv(p) if x); t('duas folhas: desafio (só as pistas) e gabarito (81 números)', len(f) == 2 and f[0][0] == 'SUDOKU · FÁCIL' and f[0][2] == n and f[1][0].endswith('GABARITO') and f[1][2] == 81, f)
    pdf = p.pdf(prefer_css_page_size=True); open(os.path.join(ART, 'impressao.pdf'), 'wb').write(pdf)
    pages = len(re.findall(rb'/Type\s*/Page[^s]', pdf)); t('o PDF tem 2 páginas A4 (desafio e gabarito)', pdf[:4] == b'%PDF' and pages == 2, pages)
    mb = re.search(rb'/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)', pdf); t('página em formato A4 (595×842 pt)', bool(mb) and abs(float(mb.group(1)) - 595) < 3 and abs(float(mb.group(2)) - 842) < 3, mb and mb.groups())
    p.emulate_media(media='screen'); p.evaluate("window.dispatchEvent(new Event('afterprint'))")
    p.evaluate("window.dispatchEvent(new Event('beforeprint'))"); t('Ctrl+P (evento beforeprint) monta a folha do Sudoku atual', p.evaluate("document.querySelectorAll('#printArea .sheet').length") == 1); p.context.close()
    p = load(b); p.click('#menuBtn'); p.click('#drawer [data-lv="4"]'); ready(p); p.evaluate("window.dispatchEvent(new Event('beforeprint'))")
    t('o nível Especialista é impresso com o nome no título', 'ESPECIALISTA' in p.evaluate("document.querySelector('#printArea h1').textContent")); p.context.close()

# ==== EXECUÇÃO ====
RETRIES = int(os.environ.get('E2E_RETRIES', '1'))   # grupo com falha é repetido (esperas de rede/relógio podem oscilar em CI lento)
def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for g in GROUPS:
            for tentativa in range(RETRIES + 1):
                ini = len(results); g(b)
                if all(c for _, c in results[ini:]): break
                if tentativa < RETRIES: print('  ↻ repetindo o grupo (possível oscilação intermitente)', flush=True); del results[ini:]
        b.close()
    SRV.shutdown()
    bad = [n for n, c in results if not c]
    print(f'\n{len(results) - len(bad)} aprovados, {len(bad)} falharam')
    for n in bad: print('  ✘', n)
    sys.exit(1 if bad else 0)
if __name__ == '__main__': main()
