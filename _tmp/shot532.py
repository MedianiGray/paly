import hashlib,pathlib
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path('.').resolve(); B=ROOT/'index.html'; SH=ROOT/'docs'/'screens'
sha=hashlib.sha256(B.read_bytes()).hexdigest()[:12]
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/local/bin/chromium',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':390,'height':844}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B.as_uri()); pg.wait_for_timeout(900); pg.click('#btnNew'); pg.wait_for_timeout(400)
    for nid,fl in [('p_answer',{}),('j29h',{}),('x7',{}),('f1x',{'askBrand':True})]:
        pg.evaluate("""([n,fl])=>{S.flags=Object.assign({},fl);S.world={};S.id=n;goto(n);
            if(typeof finishTyping==='function')finishTyping();}""",[nid,fl])
        pg.wait_for_timeout(300)
        over=pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        pg.screenshot(path=str(SH/f'cond-{nid}-{sha}.png'))
        print(nid,'溢出',over,'px')
    print('pageerror',len(errs)); br.close()
