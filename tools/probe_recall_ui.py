#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""被观测（recall）浏览器实测：门开了才念，门没开一个字都不许出现。

每条 recall 两态：
  ① 世界键齐 → #recallNote 里必须出现那句具体旧话；
  ② 世界键清空 → 那句必须消失（同节点其余正文照旧）。
另加 pageerror 0、390 视口横向溢出 0 px。

用法：python3 tools/probe_recall_ui.py [--check]
"""
import argparse, hashlib, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'

CASES = [
    ('c2',  ['event:blast'],                 '数不清的人不会往回跑', 'c2'),
    ('m7b', ['person:mingyan', 'event:star_map'], '我等的是这个二十秒', 'm7b'),
    ('x3a', ['event:photo'],                 '你现在说的话，跟那晚不一样了', 'x3a'),
    ('t6',  ['event:star_map'],              '数到第九盏才敢呼吸',   't6'),
]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    sha = hashlib.sha256(BUILD.read_bytes()).hexdigest()[:12]
    ok = True
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])

        def show(nid, world):
            pg = br.new_page(viewport={'width': 390, 'height': 844})
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
            pg.click('#btnNew'); pg.wait_for_timeout(500)
            pg.evaluate("""([n,w])=>{ S.world = Object.assign({}, w); for (const k in S.chars) S.chars[k].trust = 6; goto(n); }""", [nid, world])
            pg.wait_for_timeout(420)
            box = pg.eval_on_selector('#recallNote', 'e=>e.className + "|" + e.textContent')
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)-390")
            return box, over, errs, pg

        for nid, keys, want, note_id in CASES:
            box, over, errs, pg = show(nid, {k: 1 for k in keys})
            shown = want in box and 'on' in box.split('|')[0]
            if not a.check:
                pg.screenshot(path=str(SHOT / f'recall-{nid}-{sha}.png'))
            pg.close()

            box2, over2, errs2, pg2 = show(nid, {})
            gone = want not in box2
            pg2.close()

            passed = shown and gone and over <= 0 and over2 <= 0 and not errs and not errs2
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{nid}: 门开→念出={shown} 门关→消失={gone} "
                  f"溢出={over}/{over2}px" + (f' pageerror={len(errs)+len(errs2)}' if (errs or errs2) else ''))
        br.close()
    print(f'build {sha}')
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
