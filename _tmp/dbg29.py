import pathlib
from playwright.sync_api import sync_playwright
B=pathlib.Path('index.html').resolve()
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/local/bin/chromium',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':390,'height':844})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B.as_uri()); pg.wait_for_timeout(900); pg.click('#btnNew'); pg.wait_for_timeout(300)
    pg.evaluate("()=>{S.world={};S.id='g2w';goto('g2w')}"); pg.wait_for_timeout(300)
    pg.click('#miniBtn'); pg.wait_for_timeout(700); pg.evaluate("()=>{try{miniFit()}catch(e){}}"); pg.wait_for_timeout(300)
    box=pg.eval_on_selector('#miniCanvas','e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}')
    print('box',box)
    print('state0',pg.evaluate("()=>JSON.stringify(mini.state&&{lv:mini.state.lv,used:mini.state.used,hasHit:typeof mini.state.hit})"))
    pg.mouse.click(box['x']+0.2317*box['w'], box['y']+0.6686*box['h']); pg.wait_for_timeout(200)
    print('state1',pg.evaluate("()=>JSON.stringify({lv:mini.state.lv,used:mini.state.used,msg:mini.state.msg})"))
    print('errs',errs)
    br.close()
