#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_w545.py —— P5-45 八章各补一节世界层，共七十四键。

判五件事：
  ① 每节进节点把自己那组键写满（9/10/10/10/9/9/8/9）；
  ② 同节 wtext 就地读**前文别人的**键：空世界 0 行 → 带键 +N 行；
  ③ 八节串在既有线上：p_lift→b45a、c3a→b45b、m5b→b45c、k1→b45d、z2b→b45e、x6c→b45f、g3m→b45g、t8→b45h；
  ④ b45h 的 wreq 门真拦：没数过七号床的走 wfail 到 t9，数过的停在 b45h；
  ⑤ pageerror 0、390 视口横向溢出 0px。
"""
import argparse, hashlib, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'
OWN = {
 'b45a': ['event:k45a_pocket_6','event:k45a_coin_2019','event:k45a_pill_2','event:k45a_key_blank',
          'event:k45a_ticket_half','event:k45a_pen_half_ink','event:k45a_tape_2_round',
          'event:k45a_lint_4','event:k45a_nick_on_edge'],
 'b45b': ['event:k45b_box_12','event:k45b_amp_5ml','event:k45b_vial_left_2ml','event:k45b_label_3_line',
          'event:k45b_expire_11d','event:k45b_pill_half','event:k45b_cap_blue_9',
          'event:k45b_batch_4387','event:k45b_syringe_1cc','event:k45b_ice_half_melt'],
 'b45c': ['event:k45c_slip_3','event:k45c_fee_5pct','event:k45c_wire_2','event:k45c_cash_18k',
          'event:k45c_stamp_red_2','event:k45c_ledger_row_9_blank','event:k45c_gap_1200',
          'event:k45c_receipt_0417','event:k45c_time_2154','event:k45c_buyer_blank'],
 'b45d': ['event:k45d_scale_38kg','event:k45d_short_2liang','event:k45d_margin_3','event:k45d_shelf_6x4',
          'event:k45d_tag_19','event:k45d_borrow_2','event:k45d_book_page_77','event:k45d_pencil_4cm',
          'event:k45d_lock_2','event:k45d_tally_12'],
 'b45e': ['event:k45e_tape_3','event:k45e_stamp_2154','event:k45e_gap_96s','event:k45e_page_47',
          'event:k45e_page_48_missing','event:k45e_counter_3_digit','event:k45e_label_blue',
          'event:k45e_pencil_tick','event:k45e_clock_diff_2min'],
 'b45f': ['event:k45f_neg_4','event:k45f_black_3_layer','event:k45f_fold_2','event:k45f_hole_2',
          'event:k45f_corner_curl','event:k45f_tape_yellow','event:k45f_back_ink',
          'event:k45f_order_swap','event:k45f_eraser_half'],
 'b45g': ['event:k45g_gape_2_fingers','event:k45g_step_7','event:k45g_rise_18cm','event:k45g_no_rail',
          'event:k45g_dust_5th','event:k45g_lamp_2_dim','event:k45g_bolt_3','event:k45g_paper_jam'],
 'b45h': ['event:k45h_hr_44','event:k45h_beat_51','event:k45h_sec_240','event:k45h_qrs_3',
          'event:k45h_alarm_3','event:k45h_lead_2_loose','event:k45h_batt_1',
          'event:k45h_clock_slow_9','event:k45h_print_2_unsigned'],
}
READS = {
 'b45a': ['place:med','person:bailing','event:blast','place:office'],
 'b45b': ['event:identity','person:wuzi','event:brief','visit:med'],
 'b45c': ['place:auction','event:fire','visit:auction','event:shoes'],
 'b45d': ['event:shell','event:vault','event:pot_leaf_37','event:hearing_done'],
 'b45e': ['event:chart_date_gap','event:chart_sign_short','place:review','event:hearing'],
 'b45f': ['event:chart_41_pages','event:pot_tag_3yr','event:hearing_done','event:bottle_500_ml'],
 'b45g': ['event:k43e_gap_3_fingers','person:wuzi','event:shell','event:vault'],
 'b45h': ['event:identity','event:shell','person:mingyan'],
}
GATE = {'b45h': {'event:k43b_bed_7': 1}}   # 过 wreq 门的入场键，写键/读数测试必须带上
HOSTS = {'p_lift':'b45a','c3a':'b45b','m5b':'b45c','k1':'b45d','z2b':'b45e',
         'x6c':'b45f','g3m':'b45g','t8':'b45h'}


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
            p2 = (n1 - n0 == len(READS[nid])); ok = ok and p2
            print(f"{'PASS ' if p2 else 'FAIL '}{nid}: 就地读数 {n0} → {n1} 行（应 +{len(READS[nid])}）")

        hops = pg.evaluate("(hs)=>hs.map(k=>(STORY.nodes[k]||{}).n)", list(HOSTS.keys()))
        p3 = hops == list(HOSTS.values()); ok = ok and p3
        print(f"{'PASS ' if p3 else 'FAIL '}八处衔接口：{dict(zip(HOSTS.keys(),hops))}")

        show('b45h', {})
        p4a = pg.evaluate("()=>S.id") == 't9'
        show('b45h', {'event:k43b_bed_7': 1})
        p4b = pg.evaluate("()=>S.id") == 'b45h'
        p4 = p4a and p4b; ok = ok and p4
        print(f"{'PASS ' if p4 else 'FAIL '}b45h 的 wreq 门：没数过七号床 → t9（{'是' if p4a else '否'}）；数过 → 停 b45h（{'是' if p4b else '否'}）")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        p5 = over <= 0; ok = ok and p5
        print(f"{'PASS ' if p5 else 'FAIL '}390 视口横向溢出 {over}px")
        if not a.check:
            for nid in OWN:
                show(nid, dict(GATE.get(nid, {}), **{k: 1 for k in READS[nid]}))
                pg.screenshot(path=str(SHOT / f'w545-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
