import hashlib,pathlib
ROOT=pathlib.Path('.').resolve()
BUILD=ROOT/'index.html';SHOT=ROOT/'docs'/'screens'
from playwright.sync_api import sync_playwright
b=BUILD.read_bytes();sha=hashlib.sha256(b).hexdigest()[:12]
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/local/bin/chromium',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':390,'height':844});errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(BUILD.as_uri());pg.wait_for_timeout(900)
    pg.click('#btnNew');pg.wait_for_timeout(400)
    def show(n,fl):
        pg.evaluate("""([n,fl])=>{S.flags=Object.assign({},fl);S.world={};S.id=n;goto(n);
            if(typeof finishTyping==='function')finishTyping();}""",[n,fl])
        pg.wait_for_timeout(300)
    for n in ['b42a','b42b','b42c','b42d']:
        show(n,{'scarSeen':True,'ledgerOk':True})
        over=pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        pg.screenshot(path=str(SHOT/f'cond-{n}-{sha}.png'))
        print(n,'溢出',over,'px')
    for n in ['b42c1','b42d2']:
        show(n,{})
        pg.screenshot(path=str(SHOT/f'cond-{n}-{sha}.png'))
    print('pageerror',len(errs),errs[:2],'sha',sha)
    br.close()
