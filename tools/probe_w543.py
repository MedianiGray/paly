#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_w543.py —— P5-43 往一章/二章/四章/五章/终章各补一节，共五十八键。

判四件事：
  ① 每节进节点就把自己那组键写满（11 / 12 / 12 / 11 / 12）；
  ② 同节 wtext 就地读**前文别人的**键：空世界 0 行 → 带六键 +6 行（不是读自己写的）；
  ③ 五节串在既有线上：`c6b→b43b`、`m6a→b43c`、`x1c2→b43d`、`g1y→b43e`、`t5b→b43f`；
  ④ pageerror 0、390 视口横向溢出 0px。
"""
import argparse, hashlib, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'
OWN = {
 'b43b': ['event:k43b_drip_60','event:k43b_bottle_3rd','event:k43b_tape_5cm','event:k43b_shift_4_3',
          'event:k43b_bed_7','event:k43b_wrist_2','event:k43b_temp_378','event:k43b_door_2_sounds',
          'event:k43b_tray_6','event:k43b_clock_fast_3','event:k43b_remain_120'],
 'b43c': ['event:k43c_margin_3e8','event:k43c_step_5pct','event:k43c_lot_18s','event:k43c_paddle_7',
          'event:k43c_premium_9','event:k43c_wire_3','event:k43c_stamp_red_blank','event:k43c_book_line_8',
          'event:k43c_crate_4locks','event:k43c_receipt_2','event:k43c_balance_41','event:k43c_coin_2019'],
 'b43d': ['event:k43d_black_2layer','event:k43d_fold_3','event:k43d_staple_2_holes','event:k43d_pencil_5cm',
          'event:k43d_circle_3','event:k43d_calendar_21','event:k43d_back_impress','event:k43d_erase_smudge',
          'event:k43d_edge_trim_3mm','event:k43d_corner_dog','event:k43d_ink_two_blue','event:k43d_sheet_41'],
 'b43e': ['event:k43e_layer_1','event:k43e_bolt_4','event:k43e_plate_2mm','event:k43e_gap_3_fingers',
          'event:k43e_lamp_26_9','event:k43e_step_29','event:k43e_cement_120','event:k43e_seep_chest',
          'event:k43e_chalk_break_3','event:k43e_door_seam_2','event:k43e_tag_11_2_blank'],
 'b43f': ['event:k43f_hr_44','event:k43f_qrs_3','event:k43f_paper_12','event:k43f_alarm_off',
          'event:k43f_clock_slow7','event:k43f_drip_19','event:k43f_second_240','event:k43f_lead_2_loose',
          'event:k43f_battery_2red','event:k43f_print_2','event:k43f_thumb_ink','event:k43f_jump_61'],
}
READS = {'b43b': ['event:drip_11_to_14','event:chart_sign_short','event:bottle_500_ml',
                  'event:chart_tape_root','event:iv_edit_ml','event:pot_leaf_37'],
         'b43c': ['event:father_ledger','event:paid_9400_crossed','event:broker_07','event:tax_3pct',
                  'event:short_320','event:gate_no_7'],
         'b43d': ['event:blackout_2_layer','event:pencil_5_broken','event:back_impression_bu',
                  'event:calendar_21_torn','event:circle_17_three','event:tape_lift_2'],
         'b43e': ['event:seam_2mm','event:tape_join_short_2','event:hinge_oil_top','event:keyhole_burr',
                  'event:doorcard_blank','event:core_open'],
         'b43f': ['event:sugar','event:shoes','event:mirror','event:seam_2mm','event:truth_ready','event:core_open']}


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
            n0 = lines()
            show(nid, {k: 1 for k in READS[nid]})
            n1 = lines()
            p2 = (n1 - n0 == len(READS[nid])); ok = ok and p2
            print(f"{'PASS ' if p2 else 'FAIL '}{nid}: 就地读数 {n0} → {n1} 行（应 +{len(READS[nid])}）")

        hops = pg.evaluate("()=>['c6b','m6a','x1c2','g1y','t5b'].map(k=>(STORY.nodes[k]||{}).n)")
        p3 = hops == ['b43b','b43c','b43d','b43e','b43f']; ok = ok and p3
        print(f"{'PASS ' if p3 else 'FAIL '}五处衔接口：{hops}")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        p4 = over <= 0; ok = ok and p4
        print(f"{'PASS ' if p4 else 'FAIL '}390 视口横向溢出 {over}px")
        if not a.check:
            for nid in OWN:
                show(nid, {k: 1 for k in READS[nid]})
                pg.screenshot(path=str(SHOT / f'w543-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
