#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""探针：接棒会面板在真浏览器里到底能不能读、能不能显示。

不看"应该能"，只看三件可证的事：① `pageerror` 为 0；② 面板里真出现了发言行与决议表；
③ 390 视口横向溢出 0 px。它自己起 http 服务，跑完就关，不留后台进程。

用法： python3 tools/probe_council.py
"""
import asyncio, functools, http.server, json, pathlib, socketserver, sys, threading

ROOT = pathlib.Path(__file__).resolve().parent.parent
COUNCIL = ROOT.parent / '议事厅-repo' / 'council'
SHOTS = ROOT / 'docs' / 'screens'

async def check(port):
    from playwright.async_api import async_playwright
    out, errs = {}, []
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        for tag, w, h in (('桌面', 1280, 900), ('手机', 390, 844)):
            pg = await b.new_page(viewport={'width': w, 'height': h})
            pg.on('pageerror', lambda e: errs.append(f'{tag}: {e}'))
            await pg.goto(f'http://127.0.0.1:{port}/', wait_until='networkidle')
            await pg.click('#btnMoot')
            await pg.wait_for_selector('.mrow', timeout=8000)
            out[tag] = {'rows': await pg.eval_on_selector_all('.mrow', 'e=>e.length'),
                        'tab': await pg.eval_on_selector_all('.mtab tr', 'e=>e.length'),
                        'pill': await pg.text_content('#mootPill'),
                        'overflow': await pg.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth')}
            SHOTS.mkdir(parents=True, exist_ok=True)
            await pg.screenshot(path=str(SHOTS / f'moot-0{1 if tag=="桌面" else 2}-{tag}.png'))
            if tag == '桌面':
                cards = await pg.eval_on_selector_all('.mcard', 'e=>e.map(x=>x.dataset.id)')
                wf = [c for c in cards if c.endswith('-whatif')]
                if wf:
                    await pg.click(f'.mcard[data-id="{wf[0]}"]')
                    await pg.wait_for_timeout(400)
                    out['反证'] = {'pill': await pg.text_content('#mootPill'),
                                   'note': await pg.eval_on_selector_all('.tip', 'e=>e.map(x=>x.textContent).find(t=>t.indexOf("反证会")===0)||""'),
                                   'fail': await pg.eval_on_selector_all('.mfail', 'e=>e.length')}
                    await pg.screenshot(path=str(SHOTS / 'moot-04-反证.png'))
                else:
                    out['反证'] = {'pill': '（没有反证会记录）', 'note': '', 'fail': 0}
            await pg.close()
        await b.close()
    return out, errs

def main():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(COUNCIL))
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(('127.0.0.1', 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    port = srv.server_address[1]
    try:
        out, errs = asyncio.run(check(port))
    finally:
        srv.shutdown()
    ok, bad = [], []
    (ok if not errs else bad).append(f'pageerror {len(errs)} 条{("：" + " / ".join(errs)) if errs else ""}')
    for tag, v in [(k, x) for k, x in out.items() if k != '反证']:
        (ok if v['rows'] >= 4 and v['tab'] >= 3 else bad).append(f"{tag}：发言 {v['rows']} 行 / 决议表 {v['tab']} 行 / 票型 {v['pill']}")
        (ok if v['overflow'] == 0 else bad).append(f"{tag}：横向溢出 {v['overflow']} px")
    w = out.get('反证', {})
    (ok if '搁置' in (w.get('pill') or '') or '否决' in (w.get('pill') or '') else bad).append(
        f"反证会回放：票型 {w.get('pill')}（应为搁置或否决）")
    (ok if w.get('fail', 0) >= 1 else bad).append(f"反证会被拒项 {w.get('fail')} 块（应 ≥1）")
    print('\n'.join('✓ ' + x for x in ok))
    print('\n'.join('✗ ' + x for x in bad))
    print(f"\n探针：{len(ok)} 过 / {len(bad)} 败")
    return 0 if not bad else 1

if __name__ == '__main__':
    sys.exit(main())
