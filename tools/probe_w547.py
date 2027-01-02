#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_w547.py —— P5-47 九章各补一节世界层，共九十一键。

判五件事：
  ① 每节进节点把自己那组键写满（10×8 + 11）；
  ② 同节 wtext 就地读**前文别人的**键：空世界 0 行 → 带四键 +4 行；
  ③ 九节串在既有线上：p_badge→b47a … f2a→b47i；
  ④ b47i 的 wreq 门真拦：没数过七号床的落到 f2b，数过的停在 b47i；
  ⑤ pageerror 0、390 视口横向溢出 0px。
"""
import argparse, hashlib, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'
OWN = {
 'b47a': ['event:k47a_badge_1','event:k47a_magnet_2','event:k47a_sticker_3d','event:k47a_photo_1inch',
          'event:k47a_string_2chi','event:k47a_clip_chipped','event:k47a_expire_friday',
          'event:k47a_back_surname','event:k47a_book_3line','event:k47a_blank_3rd'],
 'b47b': ['event:k47b_iodine_5ml','event:k47b_swab_20_4','event:k47b_alcohol_3','event:k47b_patch_2',
          'event:k47b_tourniquet_1chi','event:k47b_temp_372','event:k47b_hold_5min',
          'event:k47b_bin_half','event:k47b_gel_3','event:k47b_chart_4dot_flat'],
 'b47c': ['event:k47c_paddle_7','event:k47c_deposit_2w','event:k47c_commission_2800',
          'event:k47c_refund_1day','event:k47c_cash_count_3','event:k47c_travel_blank',
          'event:k47c_hammer_2','event:k47c_receipt_2nd','event:k47c_wire_same_day',
          'event:k47c_payee_company'],
 'b47d': ['event:k47d_three_slots','event:k47d_small_2','event:k47d_box_6','event:k47d_seal_latest',
          'event:k47d_old_12km','event:k47d_old_pull60','event:k47d_new_8km','event:k47d_sign_3',
          'event:k47d_night_rule','event:k47d_out_2_unsold'],
 'b47e': ['event:k47e_cal_17','event:k47e_stub_left','event:k47e_tape_60min','event:k47e_counter_0157',
          'event:k47e_phone_2min_fast','event:k47e_batt_41','event:k47e_lead_9s_blank',
          'event:k47e_vol_2_missing_back','event:k47e_staple_3','event:k47e_page_gap_47_49'],
 'b47f': ['event:k47f_lamp_41','event:k47f_lamp_17','event:k47f_photo_11','event:k47f_stance_2row',
          'event:k47f_5th_first','event:k47f_corner_4_3','event:k47f_date_14y','event:k47f_curl_in',
          'event:k47f_black_pierce','event:k47f_pencil_erased'],
 'b47g': ['event:k47g_narrow_leg','event:k47g_rise_28cm','event:k47g_nail_3','event:k47g_light_sliver',
          'event:k47g_vent_9_2','event:k47g_rust_from_hinge','event:k47g_chalk_break_5',
          'event:k47g_palm_5','event:k47g_light_moving','event:k47g_step_bar_kept'],
 'b47h': ['event:k47h_panel_413','event:k47h_pulse_3s','event:k47h_hr_52','event:k47h_spare_2',
          'event:k47h_no_0412','event:k47h_star_7_dim','event:k47h_handle_3worn',
          'event:k47h_same_height','event:k47h_sheet_blank_cell','event:k47h_sign_2'],
 'b47i': ['event:k47i_name_3','event:k47i_name_full','event:k47i_name_crossed','event:k47i_name_surname',
          'event:k47i_date_3','event:k47i_date_diff_1','event:k47i_stamp_half','event:k47i_fold_3',
          'event:k47i_envelope_1','event:k47i_glue_dry','event:k47i_hand_2'],
}
READS = {
 'b47a': ['person:bailing','place:med','event:k45a_lint_4','place:office'],
 'b47b': ['event:k45b_amp_5ml','event:chart_sign_short','person:xiaoman','event:k45b_batch_4387'],
 'b47c': ['event:k45c_receipt_0417','event:fire','place:vault','event:shoes'],
 'b47d': ['event:k45d_margin_3','event:k45d_borrow_2','event:gamble','event:k45d_tag_19'],
 'b47e': ['event:k45e_gap_96s','event:hearing','event:chart_date_gap','event:k45e_label_blue'],
 'b47f': ['event:k45f_black_3_layer','event:k43e_lamp_26_9','event:pot_tag_3yr','event:k43d_sheet_41'],
 'b47g': ['event:k45g_step_7','event:k43e_chalk_break_3','event:k45g_paper_jam','person:wuzi'],
 'b47h': ['event:k45h_sec_240','event:stopwatch_0412','event:k43f_battery_2red','person:mingyan'],
 'b47i': ['event:k45c_receipt_0417','event:k43b_bed_7','event:k45e_page_48_missing','event:sugar'],
}
HOSTS = {'p_badge':'b47a','c1b':'b47b','m4b':'b47c','k8':'b47d','z1b':'b47e',
         'x3f':'b47f','g4m':'b47g','t2':'b47h','f2a':'b47i'}
GATE = {'b47i': {'event:k43b_bed_7': 1}}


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
            exp = len([k for k in READS[nid] if k not in (GATE.get(nid) or {})])   # 门键自带的那行基线里已经有了
            p2 = (n1 - n0 == exp); ok = ok and p2
            print(f"{'PASS ' if p2 else 'FAIL '}{nid}: 就地读数 {n0} → {n1} 行（应 +{exp}）")

        hops = pg.evaluate("(hs)=>hs.map(k=>(STORY.nodes[k]||{}).n)", list(HOSTS.keys()))
        p3 = hops == list(HOSTS.values()); ok = ok and p3
        print(f"{'PASS ' if p3 else 'FAIL '}九处衔接口：{dict(zip(HOSTS.keys(),hops))}")

        show('b47i', {})
        p4a = pg.evaluate("()=>S.id") == 'f2b'
        show('b47i', {'event:k43b_bed_7': 1})
        p4b = pg.evaluate("()=>S.id") == 'b47i'
        p4 = p4a and p4b; ok = ok and p4
        print(f"{'PASS ' if p4 else 'FAIL '}b47i 的 wreq 门：没数过七号床 → f2b（{'是' if p4a else '否'}）；数过 → 停 b47i（{'是' if p4b else '否'}）")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        p5 = over <= 0; ok = ok and p5
        print(f"{'PASS ' if p5 else 'FAIL '}390 视口横向溢出 {over}px")
        if not a.check:
            for nid in OWN:
                show(nid, dict(GATE.get(nid, {}), **{k: 1 for k in READS[nid]}))
                pg.screenshot(path=str(SHOT / f'w547-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
