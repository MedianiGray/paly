#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""跨周目回访（revisit.across）浏览器实测：上周目来过 / 没来过，两态必须不同。

判据只有一条：同一个节点，带上一周目到访账时走进回访支（并念出该支独有的一句），
不带时必须原地读原节点。只验「回访支能显示」等于没验——那和「永远显示」分不开。

用法：python3 tools/probe_revisit_ui.py [--check]
"""
import argparse, hashlib, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'

CASES = [
    ('p_open', 'city',    '欢迎回来，第 2 次', 'p_wake'),
    ('p_save', 'lab',     '念到 4 停住',       'p_med'),
    ('ch2',    'auction', '写着「回访」',      'm1'),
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
        errs = []

        def show(nid, base):
            # 每态一个干净页面：同一页连跑两次 goto 会被上一次的打字机与异步渲染串台
            pg = br.new_page(viewport={'width': 390, 'height': 844})
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
            pg.click('#btnNew'); pg.wait_for_timeout(500)
            pg.evaluate("""([n,b])=>{
                S.baseVisits = Object.assign({}, b); S.world = {};
                goto(n);
            }""", [nid, base])
            pg.wait_for_timeout(400)
            txt = pg.eval_on_selector('#text', 'e=>e.dataset.full||e.textContent||""')
            sid = pg.evaluate("()=>S.id")
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)-390")
            if base and not a.check:
                pg.screenshot(path=str(SHOT / f'revisit-{nid}-{sha}.png'))
            pg.close()
            return txt, sid, over

        for nid, place, want, expect_next in CASES:
            txt, sid, over = show(nid, {place: 1})
            hit = want in txt
            went = sid != nid
            txt2, sid2, _ = show(nid, {})
            gone = want not in txt2
            stayed = sid2 == nid
            passed = hit and went and gone and stayed and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{nid}: 来过→进回访支={hit}/{went} 没来过→读原节点={gone}/{stayed} 溢出={over}px")
        print(f'pageerror {len(errs)} · build {nbytes} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
