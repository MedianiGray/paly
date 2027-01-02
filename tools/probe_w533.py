#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_w533.py —— P5-33 的三支新层与读数节点 j29k。

判四件事：
  ① 进 b33t / b33r / b33g 各写完自己那一组键（7 / 6 / 6）；
  ② 三条路汇到 j29k 后，键一条条被 wtext 读回来：空世界 4 行，满世界 23 行；
  ③ 只带一支的键时，只读回那一支（隧道 7 行 → 11 行）；
  ④ pageerror 0，390 视口横向溢出 0px。
"""
import argparse, hashlib, pathlib, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'
KEYS = {
 'b33t': ['event:tunnel_rung_14','event:tunnel_rung_gap','event:tunnel_cover_seam',
          'event:tunnel_waterline','event:tunnel_tape_join','event:tunnel_lamp_burned',
          'event:tunnel_floor_seam'],
 'b33r': ['event:roof_tank_rung','event:roof_tank_ash','event:roof_parapet_notch',
          'event:roof_paint_patch','event:roof_clip_gap_line','event:roof_lamp_9'],
 'b33g': ['event:garage_brick_corner','event:garage_odo_reading','event:garage_pit_water',
          'event:garage_chalk_120','event:garage_switch_note','event:garage_plate_off'],
}
ALL = [k for v in KEYS.values() for k in v]

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    b = BUILD.read_bytes(); sha = hashlib.sha256(b).hexdigest()[:12]
    ok = True
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)

        def show(nid, world):
            pg.evaluate("""([n,wd])=>{S.world=Object.assign({},wd);S.id=n;goto(n);
                if(typeof finishTyping==='function')finishTyping();}""", [nid, world])
            pg.wait_for_timeout(260)

        def lines():
            return pg.evaluate("()=>(document.getElementById('text').textContent||'').split('\\n').filter(x=>x.trim()).length")

        # ① 三支各写自己的键
        for nid, ks in KEYS.items():
            show(nid, {})
            got = pg.evaluate("(ks)=>ks.filter(k=>!!(S.world&&S.world[k]))", ks)
            pass1 = (len(got) == len(ks))
            ok = ok and pass1
            print(f"{'PASS ' if pass1 else 'FAIL '}{nid}: 写键 {len(got)}/{len(ks)} {'' if pass1 else got}")

        # ② 读数：空世界 4 行 / 满世界 23 行
        show('j29k', {})
        n0 = lines()
        show('j29k', {k: 1 for k in ALL})
        n1 = lines()
        pass2 = (n0 == 4 and n1 == 23)
        ok = ok and pass2
        print(f"{'PASS ' if pass2 else 'FAIL '}j29k: 空世界 {n0} 行（应 4）/ 满世界 {n1} 行（应 23）")

        # ③ 只带隧道那一支
        show('j29k', {k: 1 for k in KEYS['b33t']})
        n2 = lines()
        pass3 = (n2 == 11)
        ok = ok and pass3
        print(f"{'PASS ' if pass3 else 'FAIL '}j29k: 只带隧道 {n2} 行（应 11）")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        pass4 = over <= 0
        ok = ok and pass4
        print(f"{'PASS ' if pass4 else 'FAIL '}390 视口横向溢出 {over}px")
        if not a.check:
            for nid, wd in (('b33t', {}), ('b33r', {}), ('b33g', {}), ('j29k', {k: 1 for k in ALL})):
                show(nid, wd)
                pg.screenshot(path=str(SHOT / f'w533-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)

if __name__ == '__main__':
    main()
