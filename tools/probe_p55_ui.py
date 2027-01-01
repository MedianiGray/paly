#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-5 新增节点浏览器渲染实测（第四章 7 节点 / 间章 4 节点，抽 4 个验）。

判据：pageerror 0、390 视口横向溢出 0 px、正文真出现该节点关键句。
"""
import argparse, hashlib, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'
NODES = [
    ('c2g', {}, '同一型不能一起挂'),
    ('m2g', {}, '备用格不能空着放钱'),
    ('k3g', {}, '刮过的能用三个月'),
    ('x1m', {}, '坏了也在运行'),
    ('g2g', {}, '底下是空的'),
    ('c1g', {}, '急字管先做'),
    ('m1g', {}, '09 号被人拿走了'),
    ('w1g', {}, '借条没写还的日期'),
    ('g1g', {}, '剪得齐，说明用的是好钳子'),
    ('x1g', {'visit:store': 2}, '签子是弯的'),
    ('x5h', {'visit:store': 3}, '先进先出'),
    ('z1g', {'event:pass': 1}, '到场时间是空的'),
    ('z4y', {'event:pass': 1}, '别让人一眼看出哪份是我的'),
]

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    nbytes = len(BUILD.read_bytes()); sha = hashlib.sha256(BUILD.read_bytes()).hexdigest()[:12]
    ok = True
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(500)
        for nid, world, want in NODES:
            pg.evaluate("""([n,w])=>{ S.world=Object.assign({},w); S.id=n; goto(n); }""", [nid, world])
            pg.wait_for_timeout(320)
            txt = pg.eval_on_selector('#text', 'e=>e.dataset.full||e.textContent||""')
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            hit = want in txt; ok = ok and hit and over <= 0
            print(('PASS ' if (hit and over <= 0) else 'FAIL ') + f'{nid} 关键句={hit} 横向溢出={over}px')
            if not a.check: pg.screenshot(path=str(SHOT / f'p55-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {nbytes} B / {sha}'); ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL')); return 0 if ok else 1

if __name__ == '__main__': sys.exit(main())
