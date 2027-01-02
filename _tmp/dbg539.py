import pathlib
from playwright.sync_api import sync_playwright
B=pathlib.Path('index.html').resolve()
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/local/bin/chromium',args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':390,'height':844}); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto(B.as_uri()); pg.wait_for_timeout(800); pg.click('#btnNew'); pg.wait_for_timeout(300)
    print(pg.evaluate("""()=>{
      const nd=STORY.nodes['b39a'];
      S.world={'event:cyl_gap_3':1,'event:ledger_rows_7':1};
      return {hasNd:!!nd, hasWtext:!!(nd&&nd.wtext), n:(nd&&nd.wtext||[]).length,
              lines:wtextLines(nd).length, req:JSON.stringify(keysToReq((nd.wtext||[])[0]?.w||[])),
              t1:document.getElementById('text').textContent.slice(0,80)};
    }"""))
    print('errs',errs)
    br.close()
