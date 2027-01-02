import hashlib,pathlib
from playwright.sync_api import sync_playwright
R=pathlib.Path('.').resolve(); B=R/'index.html'
sha=hashlib.sha256(B.read_bytes()).hexdigest()[:12]
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/local/bin/chromium',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':390,'height':844}); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto(B.as_uri()); pg.wait_for_timeout(900); pg.click('#btnNew'); pg.wait_for_timeout(400)
    for nid,fl in (('b38x',{}),('b38c',{'sawTank':1,'sawStar':1}),('b38d',{})):
        pg.evaluate("""([n,f])=>{S.flags=f;S.id=n;goto(n);if(typeof finishTyping==='function')finishTyping();
            document.getElementById('choices')&&null;}""",[nid,fl]); pg.wait_for_timeout(300)
        over=pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        pg.screenshot(path=str(R/'docs'/'screens'/f'cond-{nid}-{sha}.png'))
        print(nid,'溢出',over,'px')
    print('pageerror',len(errs),'| sha',sha)
    br.close()
