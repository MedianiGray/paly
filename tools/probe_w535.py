#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_w535.py —— P5-35 三支的再下一层（b35t / b35r / b35g）。

判四件事：
  ① 进层就写满自己那八个键；
  ② 同一条支上一层的键在这里被读到（空世界 0 行 → 带键 3 行）；
  ③ 读数不越支：拿天台那组键进隧道层，一行也读不出来；
  ④ pageerror 0、390 视口横向溢出 0px。
"""
import argparse, hashlib, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'
LAYER = {
 'b35t': (['event:tunnel_pump_off','event:tunnel_pipe_7','event:tunnel_sump_depth',
           'event:tunnel_rust_line','event:tunnel_ladder_missing','event:tunnel_graffiti_3',
           'event:tunnel_valve_seal','event:tunnel_lamp_13'],
          ['event:tunnel_rung_14','event:tunnel_waterline','event:tunnel_tape_join']),
 'b35r': (['event:roof_tank_sludge','event:roof_tank_lid_bolt','event:roof_drain_clog',
           'event:roof_anchor_4','event:roof_wire_cut','event:roof_tar_patch',
           'event:roof_hoe','event:roof_door_weld'],
          ['event:roof_tank_rung','event:roof_tank_ash','event:roof_paint_patch']),
 'b35g': (['event:garage_sump_pump','event:garage_tire_flat_all','event:garage_jack',
           'event:garage_drain_grid','event:garage_spare_key','event:garage_paint_match',
           'event:garage_bulb','event:garage_note_2'],
          ['event:garage_pit_water','event:garage_odo_reading','event:garage_switch_note']),
}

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

        for nid, (own, prev) in LAYER.items():
            # ① 写键
            show(nid, {})
            got = pg.evaluate("(ks)=>ks.filter(k=>!!(S.world&&S.world[k]))", own)
            p1 = len(got) == len(own)
            ok = ok and p1
            print(f"{'PASS ' if p1 else 'FAIL '}{nid}: 写键 {len(got)}/{len(own)}")
            # ② 本支上一层被读到（0 行 → 3 行）
            show(nid, {})
            n0 = lines()
            show(nid, {k: 1 for k in prev})
            n1 = lines()
            p2 = (n1 - n0 == 3)
            ok = ok and p2
            print(f"{'PASS ' if p2 else 'FAIL '}{nid}: 上一层读数 {n0} → {n1} 行（应 +3）")

        # ③ 不越支：天台那组键进隧道层读不出来
        show('b35t', {})
        base = lines()
        show('b35t', {k: 1 for k in LAYER['b35r'][1] + LAYER['b35r'][0]})
        cross = lines()
        p3 = (cross == base)
        ok = ok and p3
        print(f"{'PASS ' if p3 else 'FAIL '}b35t 读天台键：{base} → {cross} 行（应不变，读数不越支）")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        p4 = over <= 0
        ok = ok and p4
        print(f"{'PASS ' if p4 else 'FAIL '}390 视口横向溢出 {over}px")
        if not a.check:
            for nid, wd in (('b35t', {}), ('b35r', {}), ('b35g', {}),
                            ('b35t', {k: 1 for k in LAYER['b35t'][1]})):
                show(nid, wd)
                pg.screenshot(path=str(SHOT / f'w535-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)

if __name__ == '__main__':
    main()
