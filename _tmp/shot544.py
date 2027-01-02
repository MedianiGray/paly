import hashlib,pathlib
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path('.').resolve();BUILD=ROOT/'index.html';SHOT=ROOT/'docs'/'screens'
b=BUILD.read_bytes();sha=hashlib.sha256(b).hexdigest()[:12]
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/local/bin/chromium',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':390,'height':844});errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(BUILD.as_uri());pg.wait_for_timeout(900);pg.click('#btnNew');pg.wait_for_timeout(400)
    def show(n,fl):
        pg.evaluate("""([n,fl])=>{S.flags=Object.assign({},fl);S.world={};S.id=n;goto(n);
            if(typeof finishTyping==='function')finishTyping();}""",[n,fl]);pg.wait_for_timeout(280)
    for n in ['b44e','b44a','b44f','b44b','b44c','b44d']:
        show(n,{'ledgerOk':True,'id_sci':True})
        over=pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        pg.screenshot(path=str(SHOT/f'cond-{n}-{sha}.png'))
        print(n,'溢出',over)
    for n in ['b44a2','b44d4']:
        show(n,{});pg.screenshot(path=str(SHOT/f'cond-{n}-{sha}.png'))
    print('pageerror',len(errs),errs[:2],sha);br.close()
