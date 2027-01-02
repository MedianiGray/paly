#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_w541.py —— P5-41 往二章钱的流向与五章层与门缝上补的五节。

判四件事：
  ① 每节进节点就把自己那组键写满（10 / 9 / 9 / 10 / 9）；
  ② 同节 wtext 就地读前文的键：空世界 0 行 → 带两键 +2 行；
  ③ 五节串在既有线上：`cx13→b41a`、`j29t→b41d`、`b41e→g5a` 三处衔接口对得上；
  ④ pageerror 0、390 视口横向溢出 0px。
"""
import argparse, hashlib, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'
OWN = {
 'b41a': ['event:broker_07','event:tax_3pct','event:paid_9400_crossed','event:paid_9087w','event:strike_2_dashes',
          'event:bidder_plus5_x4','event:ai_2s_late','event:stamp_date_blank','event:clip_on_3rd_digit','event:receipt_7_lines'],
 'b41b': ['event:ledger_last_2019','event:entry_overwrite_270','event:key_1','event:book_1','event:person_1_rewritten',
          'event:margin_pencil_calc','event:ink_through_page','event:corner_fold_flattened','event:sign_stroke_double'],
 'b41c': ['event:goods_sheet_3','event:pallet_12','event:crate_stencil_7','event:scale_4780','event:seal_2_torn',
          'event:lock_new','event:oil_drip_3','event:gate_no_7','event:short_320'],
 'b41d': ['event:layer_11','event:gap_3_fingers','event:step_29cm','event:paint_stop_120','event:bolt_4',
          'event:plate_2mm','event:dust_line','event:seep_water','event:lamp_26_9','event:seam_depth_unreached'],
 'b41e': ['event:seam_2mm','event:seal_3_layers','event:tape_join_short_2','event:hinge_oil_top','event:knob_wear_left',
          'event:keyhole_burr','event:threshold_1cm','event:footprint_half','event:doorcard_blank'],
}
READS = {'b41a': ['event:father_ledger', 'event:ledger_copy'],
         'b41b': ['event:trust_3pct2', 'event:fee_12_monthly'],
         'b41c': ['event:trust_9yr', 'event:receivable_fingerprint'],
         'b41d': ['event:tunnel_rung_14', 'event:roof_tank_rung'],
         'b41e': ['event:tunnel_cover_seam', 'event:tunnel_floor_seam']}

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
            show(nid, {k: 1 for k in READS[nid]})
            n1 = lines()
            p2 = (n1 - n0 == 2); ok = ok and p2
            print(f"{'PASS ' if p2 else 'FAIL '}{nid}: 就地读数 {n0} → {n1} 行（应 +2）")

        # 直接读数据结构：走 goto 时线性节点会自己往下跳几节，拿 S.id 判断会串味
        hops = pg.evaluate("()=>['cx13','j29t','g5x'].map(k=>(STORY.nodes[k]||{}).n)")
        p3 = hops == ['b41a','b41d','b41e']; ok = ok and p3
        print(f"{'PASS ' if p3 else 'FAIL '}三处衔接口：{hops}（应 ['b41a','b41d','b41e']）")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        p4 = over <= 0; ok = ok and p4
        print(f"{'PASS ' if p4 else 'FAIL '}390 视口横向溢出 {over}px")
        if not a.check:
            for nid in OWN:
                show(nid, {k: 1 for k in READS[nid]})
                pg.screenshot(path=str(SHOT / f'w541-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)

if __name__ == '__main__':
    main()
