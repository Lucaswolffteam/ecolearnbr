"""Teste de XSS no ranking do site EcoLearn e verificação da validação de senha no cadastro.

Uso (a partir da raiz do repositório):
    pip install playwright && python -m playwright install chromium
    python testes/seguranca/xss.py [pasta_do_site]

O resultado é impresso na tela ("executou: False" indica que o código injetado não rodou).
ATENÇÃO: o roteiro faz cadastros de teste. Na versão atual do site, ligada ao Firebase,
esses cadastros criam contas reais no projeto Firebase.
"""
import threading, http.server, functools, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
SITE=sys.argv[1] if len(sys.argv)>1 else str(Path(__file__).resolve().parents[2])
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8767),functools.partial(http.server.SimpleHTTPRequestHandler, directory=SITE));threading.Thread(target=srv.serve_forever,daemon=True).start()
payloads={'img_onerror':'<img src=x onerror="window.__xss=1">','svg_onload':'<svg onload="window.__xss2=1">'}
with sync_playwright() as p:
    b=p.chromium.launch()
    for k,pl in payloads.items():
        pg=b.new_page(); pg.route('**/*',lambda r: r.abort() if 'fonts.g' in r.request.url else r.continue_())
        pg.goto('http://127.0.0.1:8767/index.html')
        pg.evaluate("openAuth('register')"); pg.fill('#rName',pl); pg.fill('#rEmail','x@x.local'); pg.fill('#rPass','Senha1234'); pg.fill('#rPass2','Senha1234')
        pg.locator('#pReg button[type=submit]').click(); pg.wait_for_timeout(300); pg.evaluate('finish()'); pg.wait_for_timeout(500)
        print(k,'executou:',pg.evaluate('!!(window.__xss||window.__xss2)'),'| onde:',pg.evaluate("[...document.querySelectorAll('img[src=x],svg[onload]')].map(e=>e.closest('[id]')?.id)"))
    # weak password / email validation checks
    pg=b.new_page(); pg.route('**/*',lambda r: r.abort() if 'fonts.g' in r.request.url else r.continue_()); pg.goto('http://127.0.0.1:8767/index.html')
    pg.evaluate("openAuth('register')"); pg.fill('#rName','A'); pg.fill('#rEmail','a@a.local'); pg.fill('#rPass','1'); pg.fill('#rPass2','1')
    pg.locator('#pReg button[type=submit]').click(); pg.wait_for_timeout(300)
    print('senha "1" aceita:', pg.locator('#pWelcome').is_visible(), '| aviso:', pg.inner_text('#rHint'))
    b.close()
