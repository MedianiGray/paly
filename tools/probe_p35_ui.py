#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P3-5-a 新增三节点（x1f / x3f / x6f）的浏览器渲染实测。

判据（本棒硬要求）：pageerror 0、390 视口横向溢出 0 px、正文真出现该节点的关键句。
截图文件名带 build 指纹，指纹变了旧图作废。

用法：python3 tools/probe_p35_ui.py [--check]
"""
import argparse, hashlib, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
NODES = [
    ('x1f', {'visit:store': 2}, '划掉十一个字'),
    ('x3f', {'event:star_chart': 1}, '旧笔芯只剩不到一厘米'),
    ('x6f', {'event:pass': 1}, '折两折是给别人看的'),
]


def fingerprint():
    b = BUILD.read_bytes()
    return len(b), hashlib.sha256(b).hexdigest()[:12]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    nbytes, sha = fingerprint()
    ok = True
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(500)
        for nid, world, want in NODES:
            pg.evaluate("""([n,w])=>{ S.world=Object.assign({},w); S.id=n; goto(n); }""", [nid, world])
            pg.wait_for_timeout(320)
            txt = pg.eval_on_selector('#text', 'e=>e.dataset.full||e.textContent||""')
            over = pg.evaluate("""()=>Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - 390""")
            hit = want in txt
            ok = ok and hit and over <= 0
            print(('PASS ' if (hit and over <= 0) else 'FAIL ') + f'{nid} 关键句={hit} 横向溢出={over}px')
            if not a.check:
                pg.screenshot(path=str(SHOT / f'p35-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {nbytes} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
