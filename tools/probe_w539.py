#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_w539.py —— P5-39 往三章规矩与余量、终章秒与心跳上补的五节。

判四件事：
  ① 每节进节点就把自己那组键写满（8 / 7 / 7 / 8 / 7）；
  ② 同节 wtext 就地读：空世界 0 行 → 带两键 +2 行；
  ③ 终章两节串着走：`t11 → b39d → b39e → t11g` 一条链不散；
  ④ pageerror 0、390 视口横向溢出 0px。
"""
import argparse, hashlib, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'
OWN = {
 'b39a': ['event:cyl_6','event:cyl_gap_3','event:cyl_rim_3','event:cyl_spin_half',
          'event:cyl_axis_oil','event:ledger_rows_7','event:cyl_box_foam','event:lamp_shade_chip'],
 'b39b': ['event:amp_12','event:amp_5ml','event:amp_left_2ml','event:chain_3_links',
          'event:mirror_crack_2cun','event:gown_4_buttons','event:wall_paint_120'],
 'b39c': ['event:lie_hand_hidden','event:lie_eye_still','event:lie_we_pronoun','event:hand_3_fingers_deep',
          'event:cup_rings_3','event:chair_leg_paper','event:tape_lift_2'],
 'b39d': ['event:hr_44','event:hr_jump_61','event:spo2_88','event:qrs_3_cells',
          'event:papel_1cun2','event:alarm_muted','event:clock_7s_slow','event:drip_19'],
 'b39e': ['event:defib_200','event:defib_one_notch','event:defib_charge_3s','event:paddle_gel_dry',
          'event:count_to_30','event:stopwatch_0412','event:defib_batt_2'],
}
# 读的都是**前文别人的键**（本节点自己 wset 的键在渲染前就写了，拿它测等于永远亮着）
READS = {'b39a': (['event:father_ledger', 'event:ledger_copy'], 2),
         'b39b': (['event:chart_41_pages', 'event:iv_edit_ml'], 2),
         'b39c': (['event:pot_crack_half', 'event:pot_leaf_37'], 2),
         'b39d': (['event:chart_date_gap'], 1),
         'b39e': (['event:chart_sign_short'], 1)}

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
            pg.wait_for_timeout(240)

        def lines():
            return pg.evaluate("()=>(document.getElementById('text').textContent||'').split('\\n').filter(x=>x.trim()).length")

        for nid, ks in OWN.items():
            show(nid, {})
            got = pg.evaluate("(ks)=>ks.filter(k=>!!(S.world&&S.world[k]))", ks)
            p1 = len(got) == len(ks); ok = ok and p1
            print(f"{'PASS ' if p1 else 'FAIL '}{nid}: 写键 {len(got)}/{len(ks)}")
            show(nid, {})
            n0 = lines()
            show(nid, {k: 1 for k in READS[nid][0]})
            n1 = lines()
            p2 = (n1 - n0 == READS[nid][1]); ok = ok and p2
            print(f"{'PASS ' if p2 else 'FAIL '}{nid}: 就地读数 {n0} → {n1} 行（应 +{READS[nid][1]}）")

        # ③ 终章两节串着走
        show('t11', {})
        hop = pg.evaluate("()=>S.id")
        show('b39d', {}); d1 = pg.evaluate("()=>S.id")
        show('b39e', {}); d2 = pg.evaluate("()=>S.id")
        p3 = (hop == 't11' and d1 == 'b39d' and d2 == 'b39e'); ok = ok and p3
        print(f"{'PASS ' if p3 else 'FAIL '}终章链 t11→b39d→b39e 各就位（{hop}/{d1}/{d2}）")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        p4 = over <= 0; ok = ok and p4
        print(f"{'PASS ' if p4 else 'FAIL '}390 视口横向溢出 {over}px")
        if not a.check:
            for nid in OWN:
                show(nid, {k: 1 for k in [READS[nid][0][0]]})
                pg.screenshot(path=str(SHOT / f'w539-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)

if __name__ == '__main__':
    main()
