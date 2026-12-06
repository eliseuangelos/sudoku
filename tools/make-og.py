#!/usr/bin/env python3
"""Gera assets/og/og-image.png (1200×630), a imagem de pré-visualização do link (WhatsApp, Telegram, redes sociais).
Usa as mesmas fontes e cores do jogo. Requer Playwright:  python3 tools/make-og.py"""
import functools, http.server, os, socketserver, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
# desafio de exemplo (o de contingência do nível Fácil) e algumas jogadas do jogador, só para ilustrar
PUZ = '040960200630251847080040106054610370060790001900800402006480700008573620000006930'
SOL = '741968253639251847582347196854612379263794581917835462326489715198573624475126938'
USER = {0: 7, 5: 8, 16: 5, 22: 7, 31: 1, 40: 4}      # índices de células vazias preenchidas pelo "jogador"
SEL = 40
cells = []
for i, ch in enumerate(PUZ):
    cls = ['c']
    if i % 9 % 3 == 2 and i % 9 < 8: cls.append('br')
    if i // 9 % 3 == 2 and i < 72: cls.append('bb')
    if ch != '0': cls.append('g'); txt = ch
    elif i in USER: cls.append('u'); txt = str(USER[i])
    else: txt = ''
    if i == SEL: cls.append('s')
    cells.append(f'<i class="{" ".join(cls)}">{txt}</i>')
html = f'''<!doctype html><html lang="pt-BR"><meta charset="utf-8"><style>
@font-face{{font-family:Inter;font-weight:500;src:url(/assets/fonts/inter-500.woff)}}
@font-face{{font-family:Inter;font-weight:600;src:url(/assets/fonts/inter-600.woff)}}
@font-face{{font-family:Inter;font-weight:700;src:url(/assets/fonts/inter-700.woff)}}
@font-face{{font-family:Mono;font-weight:400;src:url(/assets/fonts/plexmono-400.woff)}}
*{{box-sizing:border-box;margin:0}}
body{{width:1200px;height:630px;background:#F4F7FB;color:#162638;font-family:Inter,sans-serif;display:flex;align-items:center;padding:0 64px;gap:56px;overflow:hidden}}
.l{{flex:1}}
.mark{{width:68px;height:68px;border-radius:16px;overflow:hidden;margin-bottom:28px;box-shadow:0 6px 18px rgba(22,38,56,.18)}}
.mark svg{{width:100%;height:100%;display:block}}
h1{{font-size:66px;line-height:1.06;font-weight:700;color:#1D4263;letter-spacing:-.02em}}
p.s{{margin-top:18px;font-size:30px;font-weight:500;color:#526579}}
.chips{{margin-top:34px;display:flex;flex-wrap:nowrap;gap:10px}}
.chips b{{font-size:21px;font-weight:600;color:#1D4263;border:2px solid #C9D6E3;background:#fff;border-radius:999px;padding:7px 18px;white-space:nowrap}}
.url{{margin-top:40px;font:400 24px Mono,monospace;color:#0B7E82}}
.board{{width:456px;height:456px;flex:none;display:grid;grid-template-columns:repeat(9,1fr);grid-template-rows:repeat(9,1fr);border:4px solid #1D4263;border-radius:16px;overflow:hidden;background:#fff;box-shadow:0 18px 50px rgba(22,38,56,.20)}}
.c{{display:grid;place-items:center;border:1px solid #D5DEE8;font-style:normal;font-size:29px;font-weight:500}}
.c.g{{color:#1D4263;font-weight:700}} .c.u{{color:#1F56D6}} .c.s{{background:#E4ECFD;box-shadow:inset 0 0 0 4px #2563EB}}
.c.br{{border-right:3px solid #1D4263}} .c.bb{{border-bottom:3px solid #1D4263}}
</style><body>
<div class="l"><div class="mark">{open(os.path.join(ROOT, 'favicon.svg'), encoding='utf-8').read()}</div>
<h1>Sudoku online<br>grátis</h1><p class="s">Sem anúncios e sem cadastro</p>
<div class="chips"><b>Fácil</b><b>Médio</b><b>Difícil</b><b>Especialista</b></div>
<div class="url">eliseuangelos.github.io/sudoku</div></div>
<div class="board">{''.join(cells)}</div></body></html>'''
open(os.path.join(os.path.dirname(__file__), '.og-template.html'), 'w', encoding='utf-8').write(html)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    b = pw.chromium.launch(); p = b.new_page(viewport={'width': 1200, 'height': 630})
    p.goto(f'http://127.0.0.1:{srv.server_address[1]}/tools/.og-template.html'); p.evaluate('document.fonts.ready'); p.wait_for_timeout(300)
    out = os.path.join(ROOT, 'assets', 'og', 'og-image.png'); p.screenshot(path=out); b.close()
srv.shutdown(); os.remove(os.path.join(os.path.dirname(__file__), '.og-template.html'))
print('gravado', out, os.path.getsize(out), 'bytes')
