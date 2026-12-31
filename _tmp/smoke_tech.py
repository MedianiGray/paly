from playwright.sync_api import sync_playwright
import pathlib
f = pathlib.Path('index.html').resolve().as_uri()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width':390,'height':844})
    errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f); pg.wait_for_timeout(1200)
    pg.click('#btnTech'); pg.wait_for_timeout(400)
    txt = pg.inner_text('#overlay')
    print('技术谱页首行:', txt.splitlines()[0])
    print('卡片数:', pg.eval_on_selector_all('.card.tech','els=>els.length'), '| 含未写入:', '未写入' in txt)
    # 点一个已挂载的
    pg.eval_on_selector_all('.card.tech', "els=>{for(const e of els){if(e.querySelector('.cs').textContent.indexOf('正文还没写到')<0){e.click();return}}}")
    pg.wait_for_timeout(400)
    sheet = pg.inner_text('#overlay')
    for kw in ('可核事实','我的推论','能动手','来源'):
        print(f'  {kw}:', kw in sheet)
    pg.click('#closeTech'); pg.wait_for_timeout(300)
    # 开新周目，看正文下的现实对照签
    pg.click('#btnNew'); pg.wait_for_timeout(1500)
    chip = pg.query_selector('#techChip')
    print('正文对照签可见:', chip and 'on' in (chip.get_attribute('class') or ''))
    print('签上文字:', (chip.inner_text().strip()[:40] if chip else '-'))
    pg.screenshot(path='docs/screens/tech-01-技术谱.png')
    pg.click('#techChip button'); pg.wait_for_timeout(500)
    print('点签后四问齐:', all(k in pg.inner_text('#overlay') for k in ('可核事实','我的推论','能动手')))
    pg.screenshot(path='docs/screens/tech-02-四问.png')
    print('JS 错误:', errs[:3] if errs else '无')
    b.close()
