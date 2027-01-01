#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-11 三条路岔口浏览器实测（21 处里抽 8 处，覆盖序/一/二/三/间/四/五/终八段）。

判据：pageerror 0、390 视口横向溢出 0 px、关键句命中、且**真的渲染出三条选项**
（岔口的价值在第三选项，只测正文等于没测这棒）。
"""
import argparse, hashlib, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'
NODES = [
    ('qwake', '四十七个袋子'),
    ('qc3',   '一分钟九次的呼吸'),
    ('qm4b',  '源不明资金'),
    ('qk2',   '第七圈'),
    ('qz2',   '两处时间被改过'),
    ('qx1a',  '今天划掉十一个'),
    ('qg1x',  '三指宽'),
    ('qt4',   '23:59'),
]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    raw = BUILD.read_bytes(); nbytes = len(raw); sha = hashlib.sha256(raw).hexdigest()[:12]
    ok = True
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)
        for nid, want in NODES:
            pg.evaluate("(n)=>{ S.world={}; S.id=n; goto(n); }", nid)
            pg.wait_for_timeout(340)
            pg.evaluate("()=>{ if (typeof finishTyping==='function') finishTyping(); }")  # 打字机没走完时选项还没长出来
            pg.wait_for_timeout(260)
            txt = pg.eval_on_selector('#text', 'e=>e.dataset.full||e.textContent||""')
            nbtn = pg.evaluate("()=>document.querySelectorAll('#choices .ch').length")
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            hit = want in txt; three = nbtn == 3
            good = hit and three and over <= 0
            ok = ok and good
            print(('PASS ' if good else 'FAIL ') + f'{nid} 关键句={hit} 选项数={nbtn} 溢出={over}px')
            if not a.check: pg.screenshot(path=str(SHOT / f'p511-{nid}-{sha}.png'))
        # 第三条路必须真的走得通：点最后一个选项，人物位置要换了
        moved = True
        for nid in ('qwake', 'qk2', 'qt4'):
            pg.evaluate("(n)=>{ S.world={}; S.id=n; goto(n); }", nid)
            pg.wait_for_timeout(300)
            pg.evaluate("()=>{ if (typeof finishTyping==='function') finishTyping(); }")
            pg.wait_for_timeout(200)
            btns = pg.query_selector_all('#choices .ch')
            if len(btns) != 3: moved = False; print('FAIL ' + nid + ' 选项数不是 3'); continue
            btns[2].click()
            pg.wait_for_timeout(500)
            now = pg.evaluate("()=>S.id")
            good = now != nid
            moved = moved and good
            print(('PASS ' if good else 'FAIL ') + f'{nid} 点第三条 → {now}')
        ok = ok and moved
        print(f'pageerror {len(errs)} · build {nbytes} B / {sha}'); ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL')); return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
