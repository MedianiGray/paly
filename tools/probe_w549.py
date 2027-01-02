#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_w549.py —— P5-49 八章十一节世界层，共 114 键。

判五件事：
  ① 每节进节点把自己那组键写满（10×9 + 12 + 11）；
  ② 同节 wtext 就地读**本节之外的**键：空世界 0 行 → 带四键 +4 行；
  ③ 十一节串在既有线上：p_open→b49a … ch5→b49k；
  ④ b49k 的 wreq 门真拦：数过纸箱封条（k49a_tape_6）的停在 b49k，没数过的直接落到 t1；
  ⑤ pageerror 0、390 视口横向溢出 0px。
"""
import argparse, hashlib, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'
OWN = {
 'b49a': ['event:k49a_box_5','event:k49a_tape_6','event:k49a_corner_broken','event:k49a_label_3line',
          'event:k49a_weight_12kg','event:k49a_order_blank','event:k49a_red_mark_1',
          'event:k49a_hand_truck_1','event:k49a_strap_cut','event:k49a_dust_print'],
 'b49b': ['event:k49b_clock_3min_slow','event:k49b_tick_2missing','event:k49b_roster_4',
          'event:k49b_night_2','event:k49b_pen_1_no_cap','event:k49b_keybox_3','event:k49b_mug_chip',
          'event:k49b_cal_corner_curled','event:k49b_phone_list_5','event:k49b_lamp_half_dead'],
 'b49c': ['event:k49c_rate_22','event:k49c_left_180ml','event:k49c_bubble_1',
          'event:k49c_mute_paint_worn','event:k49c_tube_2m','event:k49c_tape_3',
          'event:k49c_filter_wet','event:k49c_battery_40','event:k49c_pole_4th',
          'event:k49c_log_2unsigned'],
 'b49d': ['event:k49d_amp_6','event:k49d_slot_2empty','event:k49d_batch_4388',
          'event:k49d_label_blue_1','event:k49d_neck_scored','event:k49d_tray_3',
          'event:k49d_glass_1','event:k49d_seal_1','event:k49d_exp_9d',
          'event:k49d_note_pencil_2chars'],
 'b49e': ['event:k49e_box_lock_2_one_off','event:k49e_slot_1coin','event:k49e_bill_12',
          'event:k49e_coin_3','event:k49e_top_bill_tail7','event:k49e_seal_half',
          'event:k49e_print_1','event:k49e_date_blank','event:k49e_tape_half',
          'event:k49e_tally_missing'],
 'b49f': ['event:k49f_deposit_3','event:k49f_deposit_30k','event:k49f_slip_2','event:k49f_time_1640',
          'event:k49f_payee_company','event:k49f_purpose_blank','event:k49f_sign_1char',
          'event:k49f_staple_2_one_rust','event:k49f_fold_on_amount','event:k49f_copy_1'],
 'b49g': ['event:k49g_rows_14','event:k49g_blank_3','event:k49g_chalk_2','event:k49g_chalk_cut_even',
          'event:k49g_rule_4line','event:k49g_rule_scratched','event:k49g_out_slip_blank',
          'event:k49g_sign_out_1','event:k49g_weight_40kg','event:k49g_date_only_year'],
 'b49h': ['event:k49h_stamp_2201','event:k49h_page_51_53','event:k49h_page_pulled',
          'event:k49h_staple_half','event:k49h_ink_smudge','event:k49h_sign_surname_1',
          'event:k49h_courier_2','event:k49h_box_no_blank','event:k49h_tape_1',
          'event:k49h_clock_diff_4'],
 'b49i': ['event:k49i_sheet_5','event:k49i_fold_4','event:k49i_black_2','event:k49i_torn_corner_1',
          'event:k49i_ink_edge','event:k49i_paper_older','event:k49i_word_half',
          'event:k49i_order_reversed','event:k49i_clip_1','event:k49i_dust_0',
          'event:k49i_date_old_year','event:k49i_pencil_gray'],
 'b49j': ['event:k49j_level_5','event:k49j_mark_4','event:k49j_mark_4th_skew','event:k49j_gap_1cm',
          'event:k49j_rail_0','event:k49j_bolt_hole_2','event:k49j_lamp_1_dim',
          'event:k49j_dust_4th','event:k49j_palm_1','event:k49j_sound_2','event:k49j_chain_3'],
 'b49k': ['event:k49k_sec_180','event:k49k_lap_2','event:k49k_hr_49','event:k49k_beat_gap_2',
          'event:k49k_paper_3','event:k49k_paper_missing_cell','event:k49k_cable_2',
          'event:k49k_plug_down','event:k49k_clock_12h','event:k49k_foot_paper_1line',
          'event:k49k_bolt_3_loose'],
}
READS = {
 'b49a': ['event:k47a_badge_1','person:bailing','event:k45a_lint_4','place:office'],
 'b49b': ['event:k47e_counter_0157','event:k45e_clock_diff_2min','place:med','person:wuzi'],
 'b49c': ['visit:med','event:k47b_chart_4dot_flat','event:k45b_vial_left_2ml','person:bailing'],
 'b49d': ['event:k45b_batch_4387','event:k47b_iodine_5ml','place:med','event:blast'],
 'b49e': ['event:k45c_cash_18k','event:k47c_receipt_2nd','place:auction','person:mingyan'],
 'b49f': ['event:k47c_deposit_2w','event:k45c_wire_2','event:k47c_payee_company','place:vault'],
 'b49g': ['event:k45d_scale_38kg','event:k47d_sign_3','event:k45d_margin_3','event:shell'],
 'b49h': ['event:k45e_stamp_2154','event:k47e_page_gap_47_49','event:k45e_page_48_missing',
          'place:review'],
 'b49i': ['event:k45f_black_3_layer','event:k47f_black_pierce','event:k45f_fold_2',
          'event:k47a_photo_1inch'],
 'b49j': ['event:k45g_gape_2_fingers','event:k47g_rise_28cm','event:k47g_vent_9_2','place:penthouse'],
 'b49k': ['event:k45h_sec_240','event:k47h_hr_52','event:k45h_qrs_3','person:bailing'],
}
HOSTS = {'p_open':'b49a','p_save':'b49b','ch1':'b49c','c4':'b49d','ch2':'b49e','m6':'b49f',
         'k6':'b49g','z1':'b49h','ch4':'b49i','g0x':'b49j','ch5':'b49k'}
GATE = {'b49k': {'event:k49a_tape_6': 1}}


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
            pg.wait_for_timeout(230)

        def lines():
            return pg.evaluate("()=>(document.getElementById('text').textContent||'').split('\\n').filter(x=>x.trim()).length")

        for nid, ks in OWN.items():
            show(nid, dict(GATE.get(nid, {})))
            got = pg.evaluate("(ks)=>ks.filter(k=>!!(S.world&&S.world[k]))", ks)
            p1 = len(got) == len(ks); ok = ok and p1
            print(f"{'PASS ' if p1 else 'FAIL '}{nid}: 写键 {len(got)}/{len(ks)}")
            n0 = lines()
            show(nid, dict(GATE.get(nid, {}), **{k: 1 for k in READS[nid]}))
            n1 = lines()
            exp = len([k for k in READS[nid] if k not in (GATE.get(nid) or {})])
            p2 = (n1 - n0 == exp); ok = ok and p2
            print(f"{'PASS ' if p2 else 'FAIL '}{nid}: 就地读数 {n0} → {n1} 行（应 +{exp}）")

        hops = pg.evaluate("(hs)=>hs.map(k=>(STORY.nodes[k]||{}).n)", list(HOSTS.keys()))
        p3 = hops == list(HOSTS.values()); ok = ok and p3
        print(f"{'PASS ' if p3 else 'FAIL '}十一处衔接口：{dict(zip(HOSTS.keys(),hops))}")

        show('b49k', {})
        p4a = pg.evaluate("()=>S.id") == 't1'
        show('b49k', {'event:k49a_tape_6': 1})
        p4b = pg.evaluate("()=>S.id") == 'b49k'
        p4 = p4a and p4b; ok = ok and p4
        print(f"{'PASS ' if p4 else 'FAIL '}b49k 的 wreq 门：没数过封条 → t1（{'是' if p4a else '否'}）；数过 → 停 b49k（{'是' if p4b else '否'}）")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        p5 = over <= 0; ok = ok and p5
        print(f"{'PASS ' if p5 else 'FAIL '}390 视口横向溢出 {over}px")
        if not a.check:
            for nid in OWN:
                show(nid, dict(GATE.get(nid, {}), **{k: 1 for k in READS[nid]}))
                pg.screenshot(path=str(SHOT / f'w549-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
