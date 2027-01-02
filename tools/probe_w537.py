#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_w537.py —— P5-37 往一二四章日常上补的四节。

判四件事：
  ① 每节进节点就把自己那组键写满（8 / 8 / 7 / 7）；
  ② 同章 wtext 就地读：空世界 0 行 → 带键 +2 行；
  ③ 链条读得动：`b37b` 只带 `b37a` 那一键时也要多一行（前一处写、后一处读）；
  ④ pageerror 0、390 视口横向溢出 0px。
"""
import argparse, hashlib, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'
OWN = {
 'b37a': ['event:chart_41_pages','event:drip_11_to_14','event:bottle_500_ml','event:iv_edit_ml',
          'event:chart_staple','event:chart_date_gap','event:chart_sign_short','event:chart_tape_root'],
 'b37b': ['event:pot_tile_chip','event:pot_soil_wet','event:pot_leaf_37','event:pot_bloom_1',
          'event:pot_crack_half','event:pot_tag_3yr','event:window_latch_broken','event:pot_moved_3'],
 'b37c': ['event:trust_3pct2','event:trust_9yr','event:fee_12_monthly','event:fee_payer_blank',
          'event:envelope_tape_short','event:receivable_fingerprint','event:uncle_last_question'],
 'b37d': ['event:calendar_21_torn','event:calendar_stub_2','event:circle_17_three','event:circle_retrace',
          'event:blackout_2_layer','event:back_impression_bu','event:pencil_5_broken'],
}
READS = {
 'b37a': ['person:bailing', 'place:med'],
 'b37b': ['visit:med', 'event:chart_41_pages'],
 'b37c': ['event:father_ledger', 'place:office'],
 'b37d': ['event:sugar', 'place:store'],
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

        for nid, ks in OWN.items():
            show(nid, {})
            got = pg.evaluate("(ks)=>ks.filter(k=>!!(S.world&&S.world[k]))", ks)
            p1 = len(got) == len(ks)
            ok = ok and p1
            print(f"{'PASS ' if p1 else 'FAIL '}{nid}: 写键 {len(got)}/{len(ks)}")
            show(nid, {})
            n0 = lines()
            show(nid, {k: 1 for k in READS[nid]})
            n1 = lines()
            p2 = (n1 - n0 == 2)
            ok = ok and p2
            print(f"{'PASS ' if p2 else 'FAIL '}{nid}: 同章读数 {n0} → {n1} 行（应 +2）")

        # ③ 链条读：只给 b37a 写下的那一键，b37b 也要读出一行
        show('b37b', {})
        n0 = lines()
        show('b37b', {'event:chart_41_pages': 1})
        n1 = lines()
        p3 = (n1 - n0 == 1)
        ok = ok and p3
        print(f"{'PASS ' if p3 else 'FAIL '}b37b 链条读：{n0} → {n1} 行（应 +1，上一节写的病历在这一节被读到）")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        p4 = over <= 0
        ok = ok and p4
        print(f"{'PASS ' if p4 else 'FAIL '}390 视口横向溢出 {over}px")
        if not a.check:
            for nid, wd in (('b37a', {}), ('b37b', {}), ('b37c', {}), ('b37d', {}), ('b37b', {'event:chart_41_pages': 1})):
                show(nid, wd)
                pg.screenshot(path=str(SHOT / f'w537-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)

if __name__ == '__main__':
    main()
