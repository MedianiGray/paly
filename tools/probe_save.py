#!/usr/bin/env python3
"""存档门禁：槽位保存/读取、存档码导出/导入、坏码拒绝。
判据：导出→清档→导入 与 存档→刷新→读取 两条路径的状态深相等；坏码必须被拒且不抛页面错误。
用法：python3 tools/probe_save.py [--url http://127.0.0.1:8791/index.html]
"""
import argparse, asyncio, json, sys
from playwright.async_api import async_playwright

CHROME = '/usr/local/bin/chromium'

async def run(url):
    fails = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1280, 'height': 900})
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(url); await pg.wait_for_timeout(500)
        await pg.click('#btnNew'); await pg.wait_for_timeout(400)
        await pg.evaluate("""(()=>{S.chars.bailing.trust=6;S.chars.wuzi.trust=4;S.chars.mingyan.trust=7;S.chars.xiaoman.trust=3;
          Object.assign(S.world,{'event:forbidden':1,'event:photo':1,'visit:clinic':2});S.flags.pick='b1';S.rewinds=2;recomputeStages(true);goto('cs');})()""")
        await pg.wait_for_timeout(1000)
        before = json.loads(await pg.evaluate('JSON.stringify(S)'))

        async def open_saves():
            await pg.click('#menuBtn'); await pg.wait_for_timeout(280)
            await pg.click('#savBtn'); await pg.wait_for_timeout(280)

        # 1) 槽位路径：存 1 → 刷新 → 读 1
        await open_saves()
        await pg.click('.slot[data-slot="1"] button[data-act="save"]'); await pg.wait_for_timeout(450)
        await pg.reload(); await pg.wait_for_timeout(500)
        await pg.click('#btnNew'); await pg.wait_for_timeout(300)
        await open_saves()
        await pg.click('.slot[data-slot="1"] button[data-act="load"]'); await pg.wait_for_timeout(1100)
        slot_state = json.loads(await pg.evaluate('JSON.stringify(S)'))
        if slot_state != before: fails.append('槽位读取后状态与保存时不一致：' + str([k for k in before if before[k] != slot_state.get(k)]))

        # 2) 存档码路径：导出 → 清空 → 导入
        await open_saves()
        await pg.click('#codeOut'); await pg.wait_for_timeout(800)
        code = await pg.input_value('#codeArea')
        if not code.startswith('XY1'): fails.append('导出的码格式不对')
        await pg.evaluate('localStorage.clear()')
        await pg.reload(); await pg.wait_for_timeout(500)
        await pg.click('#btnNew'); await pg.wait_for_timeout(300)
        await open_saves()
        await pg.fill('#codeArea', code); await pg.click('#codeIn'); await pg.wait_for_timeout(1200)
        code_state = json.loads(await pg.evaluate('JSON.stringify(S)'))
        if code_state != before: fails.append('码导入后状态与导出时不一致：' + str([k for k in before if before[k] != code_state.get(k)]))

        # 3) 坏码必须被拒（含半截码）
        for bad, why in [('hello', '非码文本'), ('XY1Gxxxx.yyyy', '伪 gzip 段'), ('XY1Jaaaa.zzzz', '伪明文段')]:
            await open_saves()
            await pg.fill('#codeArea', bad); await pg.click('#codeIn'); await pg.wait_for_timeout(450)
            tip = await pg.inner_text('#codeTip')
            if '失败' not in tip: fails.append(f'{why} 未被拒绝：{tip}')
            await pg.click('#closeSaves'); await pg.wait_for_timeout(200)
        await open_saves()
        half = code[:len(code)//2]
        await pg.fill('#codeArea', half); await pg.click('#codeIn'); await pg.wait_for_timeout(450)
        if '失败' not in await pg.inner_text('#codeTip'): fails.append('半截码未被拒绝')

        if errs: fails.append('页面报错：' + '; '.join(errs[:3]))
        await b.close()

    print('码长度:', len(code), '字符')
    print('槽位路径深相等:', '通过' if not any('槽位' in f for f in fails) else '失败')
    print('码路径深相等  :', '通过' if not any('码导入' in f for f in fails) else '失败')
    print('坏码拒绝      :', '通过' if not any('拒绝' in f for f in fails) else '失败')
    if fails:
        print('\n'.join('✗ ' + f for f in fails)); sys.exit(1)
    print('结论：PARAM 全过')

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--url', default='http://127.0.0.1:8791/index.html')
    a = ap.parse_args(); asyncio.run(run(a.url))
