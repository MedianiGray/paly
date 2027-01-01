#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""跨周目回访浏览器实测：同一个地点，二周目会不会换一副样子。

判据：一周目看到 A 版本、二周目看到 B 版本；两次都不报错、390 视口不横向溢出。
只测二周目等于没测——"永远换"和"永远不换"在单侧都能过关。

用法：python3 tools/probe_across_ui.py [--check]
"""
import argparse, hashlib, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
META_KEY = 'xinyuan.meta.v1'

CASES = [
    ('vx1', 'med', '三张纸同一个时间', '每一轮我都会多写一张'),
    ('vx2', 'forge', '多一块', '这回我替你掀'),
    ('vx3', 'archive', '划掉的不算数', '这两行是我划的'),
    ('vx4', 'store', '放了一年了', '这一回我给你看一半'),
    ('vx5', 'noodle', '赊账不赊蛋', '多的那个不算'),
    ('vx6', 'armory', '撕了就算用完了', '得两个人都会开'),
    ('vx7', 'vault',  '封条三种颜色', '多出来的那只没有封条'),
    ('vx8', 'base',   '十九下，其中两下是闷的', '二十一下，其中三下是闷的'),
]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    b = BUILD.read_bytes(); sha = hashlib.sha256(b).hexdigest()[:12]
    ok = True
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(800)

        def run(nid, visits):
            pg.evaluate("""([key, v])=>{ localStorage.setItem(key, JSON.stringify({visits:v})); }""", [META_KEY, visits])
            pg.reload(); pg.wait_for_timeout(700)
            pg.click('#btnNew'); pg.wait_for_timeout(400)
            pg.evaluate("""(n)=>{ S.world={}; S.id=n; goto(n); }""", nid)
            pg.wait_for_timeout(260)
            txt = pg.eval_on_selector('#text', 'e=>e.dataset.full||e.textContent||""')
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            return txt, over

        for nid, place, first_want, second_want in CASES:
            t1, o1 = run(nid, {})
            t2, o2 = run(nid, {place: 2})
            got1 = first_want in t1 and second_want not in t1
            got2 = second_want in t2 and first_want not in t2
            passed = got1 and got2 and o1 <= 0 and o2 <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{nid}: 一周目原样={got1} 二周目变样={got2} 溢出 {o1}/{o2}px")
            if not a.check and got2:
                pg.screenshot(path=str(SHOT / f'across-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
