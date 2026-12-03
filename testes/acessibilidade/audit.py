"""Primeira auditoria (26/11/2026) de acessibilidade do site EcoLearn com axe-core (WCAG 2.0/2.1, níveis A e AA).

Uso (a partir da raiz do repositório):
    pip install playwright && python -m playwright install chromium
    npm install axe-core@4.14.1 --prefix testes/acessibilidade
    python testes/acessibilidade/audit.py [pasta_do_site]

Gera testes/acessibilidade/axe_resultado_novo.json.
ATENÇÃO: o roteiro faz um cadastro de teste. Na versão atual do site, ligada ao Firebase,
esse cadastro cria uma conta real (a11y@teste.local) no projeto Firebase.
"""
import json, threading, http.server, functools, sys, os
from pathlib import Path
from playwright.sync_api import sync_playwright
AQUI=Path(__file__).resolve().parent
SITE=sys.argv[1] if len(sys.argv)>1 else str(AQUI.parents[1])
AXE_JS=os.environ.get('AXE_JS', str(AQUI/'node_modules'/'axe-core'/'axe.min.js'))
SAIDA=AQUI/'axe_resultado_novo.json'
H=functools.partial(http.server.SimpleHTTPRequestHandler, directory=SITE)
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8765),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
AXE=open(AXE_JS,encoding='utf-8').read()
TAGS=['wcag2a','wcag2aa','wcag21a','wcag21aa']
out={}
def run(page,label):
    page.add_script_tag(content=AXE)
    r=page.evaluate("t=>axe.run(document,{runOnly:{type:'tag',values:t},resultTypes:['violations','incomplete']})",TAGS)
    out[label]={'violations':[{'id':v['id'],'impact':v['impact'],'help':v['help'],'tags':[t for t in v['tags'] if t.startswith('wcag') and t[4:5].isdigit()],'nodes':len(v['nodes']),'sample':[n['target'] for n in v['nodes'][:3]],'summary':v['nodes'][0].get('failureSummary','')[:300]} for v in r['violations']],
                'incomplete':[{'id':v['id'],'nodes':len(v['nodes'])} for v in r['incomplete']],
                'passes':len(r.get('passes',[]))}
with sync_playwright() as p:
    b=p.chromium.launch()
    for w,h,name in [(1280,800,'desktop'),(360,740,'mobile')]:
        pg=b.new_page(viewport={'width':w,'height':h})
        pg.route('**/*',lambda r: r.abort() if 'fonts.g' in r.request.url else r.continue_())
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8765/index.html#inicio'); pg.wait_for_timeout(500)
        if name=='desktop':
            run(pg,'1_inicial')
            pg.evaluate("openAuth('register')")
            pg.wait_for_timeout(300); run(pg,'2_modal_cadastro')
            pg.fill('#rName','Teste A11y'); pg.fill('#rEmail','a11y@teste.local'); pg.fill('#rPass','Senha1234'); pg.fill('#rPass2','Senha1234')
            pg.locator('#pReg button[type=submit]').click(); pg.wait_for_timeout(400)
            run(pg,'3_boas_vindas')
            pg.locator('#pWelcome button').last.click(); pg.wait_for_timeout(400)
            run(pg,'4_plataforma_logado')
        sw=pg.evaluate('document.documentElement.scrollWidth'); out.setdefault('layout',{})[name]={'viewport':w,'scrollWidth':sw}
        out.setdefault('jserrors',{})[name]=errs
    # keyboard: tab through first 25 focusable and record focus visibility
    pg=b.new_page(viewport={'width':1280,'height':800}); pg.route('**/*',lambda r: r.abort() if 'fonts.g' in r.request.url else r.continue_())
    pg.goto('http://127.0.0.1:8765/index.html'); seq=[]
    for i in range(25):
        pg.keyboard.press('Tab')
        seq.append(pg.evaluate("()=>{const e=document.activeElement;const s=getComputedStyle(e);return [e.tagName,(e.innerText||e.id||'').trim().slice(0,30),s.outlineStyle!=='none'&&s.outlineWidth!=='0px'||s.boxShadow!=='none']}"))
    out['keyboard']=seq
    b.close()
json.dump(out,open(SAIDA,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
for k,v in out.items():
    if isinstance(v,dict) and 'violations' in v:
        print(k,'viol:',[(x['id'],x['impact'],x['nodes']) for x in v['violations']],'incomplete:',[(x['id'],x['nodes']) for x in v['incomplete']])
print(out['layout'],out['jserrors'])
for s in out['keyboard']: print(s)
