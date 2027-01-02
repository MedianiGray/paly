import hashlib,pathlib
from playwright.sync_api import sync_playwright
R=pathlib.Path('.').resolve(); B=R/'index.html'; SH=R/'docs'/'screens'
sha=hashlib.sha256(B.read_bytes()).hexdigest()[:12]
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/local/bin/chromium',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':390,'height':844}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B.as_uri()); pg.wait_for_timeout(900); pg.click('#btnNew'); pg.wait_for_timeout(400)
    for nid,fl,t in [('qc9',{},0),('qc9',{},1),('x2r',{},3),('r_store',{'brave':True},0)]:
        pg.evaluate("""([n,fl,t])=>{for(const k in S.chars) S.chars[k].trust=t;S.flags=Object.assign({},fl);S.world={};S.id=n;goto(n);
            if(typeof finishTyping==='function')finishTyping();}""",[nid,fl,t])
        pg.wait_for_timeout(300)
        over=pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        pg.screenshot(path=str(SH/f'cond-{nid}-t{t}-{sha}.png')); print(nid,'trust',t,'溢出',over)
    print('pageerror',len(errs)); br.close()
