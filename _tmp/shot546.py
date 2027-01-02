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
    for n,fl in [('b46a',{'id_sci':1,'askPower':1}),('b46b',{'ask_who':1,'id_sci':1}),
                 ('b46c',{'read_stroke':1,'read_watermark':1}),('b46d',{'sawScar':1,'ask_who':1}),
                 ('b46e',{'ask_pliers':1,'investigate':1}),('b46a1',{}),('b46d6',{'ask_blank_rows':1})]:
        show(n,fl)
        over=pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        pg.screenshot(path=str(SH/f'cond-{n}-{sha}.png'));print(n,'溢出',over)
    print('pageerror',len(errs),sha);br.close()
