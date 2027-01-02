import hashlib,pathlib
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path('.').resolve();B=ROOT/'index.html';SH=ROOT/'docs'/'screens'
sha=hashlib.sha256(B.read_bytes()).hexdigest()[:12]
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/local/bin/chromium',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':390,'height':844});errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B.as_uri());pg.wait_for_timeout(900);pg.click('#btnNew');pg.wait_for_timeout(400)
    def show(n,fl):
        pg.evaluate("""([n,fl])=>{S.flags=new Set(Object.keys(fl));S.world={};S.id=n;goto(n);
            if(typeof finishTyping==='function')finishTyping();}""",[n,fl]);pg.wait_for_timeout(280)
    for n,fl in [('b48a',{'keepMoli':1,'askList':1}),('b48b',{'ask_who':1,'p11_qc3_1':1}),
                 ('b48c',{'askBrand':1,'read_watermark':1}),('b48d',{'keepMoli':1,'askList':1}),
                 ('b48e',{'askPower':1,'sawChart':1}),('b48f',{'stack_gloves':1,'saw_worn_key':1}),
                 ('b48a3',{'betray_b':1}),('b48f6',{'betray_b':1})]:
        show(n,fl)
        over=pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        pg.screenshot(path=str(SH/f'cond-{n}-{sha}.png'));print(n,'溢出',over)
    print('pageerror',len(errs),sha);br.close()
