#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_end_p550.py —— P5-50 结局 20 → 24。

判五件事：
  ① 图鉴真的列出 24 张卡（数量不是写死的，从 ENDS 现读）；
  ② 四条新结局的判据两态各证一次：给足条件 → 进这一条；少一样 → 进别的、不进这一条；
  ③ 四条新结局的正文都念得出来（结局页有条数），且标题与 endings 表一致；
  ④ 首页脚注与结局卡上的数字与实际结局数一致（不再写死「十六」）；
  ⑤ pageerror 0、390 视口横向溢出 0px。
"""
import argparse, hashlib, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'

CASES = [
 # (结局 id, 标题, 焦点, 满足判据的旗标, 缺口旗标（少这一个就不该进）)
 ('e_handover',   '交给董事会', 'mingyan', {'id_cap': 1, 'legalPlan': 1}, 'legalPlan'),
 ('e_swap',       '换回来',     'bailing', {'choose_Sacrifice': 1, 'read_stroke': 1}, 'read_stroke'),
 ('e_unforgiven', '不原谅',     'wuzi',    {'deduce_bad_w5': 1}, 'deduce_bad_w5'),
 ('e_kiosk',      '今天卖完了', 'xiaoman', {'ask_night_water': 1, 'seat_pillar': 1}, 'seat_pillar'),
]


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

        def card_count():
            return pg.evaluate("()=>Object.keys(ENDS).length")

        n_end = card_count()
        p0 = n_end == 24; ok = ok and p0
        print(f"{'PASS ' if p0 else 'FAIL '}ENDS 表 {n_end} 条")

        # ① 图鉴卡数
        pg.evaluate("()=>openGallery()"); pg.wait_for_timeout(300)
        cards = pg.evaluate("()=>document.querySelectorAll('#overlay .card').length")
        p1 = cards == n_end; ok = ok and p1
        print(f"{'PASS ' if p1 else 'FAIL '}图鉴卡 {cards} 张（应 {n_end}）")
        pg.evaluate("()=>{const c=document.getElementById('closeGal'); if(c) c.click();}")
        pg.wait_for_timeout(200)

        def run(focus, flags):
            pg.evaluate("""([f,fl])=>{
                S.chars = S.chars || {};
                S.focus = f;
                S.flags = Object.assign({}, fl);
                S.world = S.world || {};
                S.id = 'f_chi'; goto('f_chi');
                if (typeof finishTyping === 'function') finishTyping();
            }""", [focus, flags])
            pg.wait_for_timeout(300)
            pg.evaluate("""()=>{const bs=[...document.querySelectorAll('#choices button.ch')];
                if(bs.length) bs[0].click();}""")
            pg.wait_for_timeout(400)
            return pg.evaluate("()=>({id:S.id, title:(document.getElementById('ending')||{}).textContent||''})")

        for eid, title, focus, need, missing in CASES:
            on = run(focus, dict(need))
            p_on = on['id'] == eid and title in on['title']
            ok = ok and p_on
            print(f"{'PASS ' if p_on else 'FAIL '}{eid}: 条件给足 → {on['id']}（{'标题对上' if title in on['title'] else '标题没对上'}）")
            off_fl = {k: v for k, v in need.items() if k != missing}
            off = run(focus, off_fl)
            p_off = off['id'] != eid and off['id'].startswith('e_')
            ok = ok and p_off
            print(f"{'PASS ' if p_off else 'FAIL '}{eid}: 少 {missing} → {off['id']}（没进这一条）")
            if not a.check and p_on:
                pg.screenshot(path=str(SHOT / f'end-{eid}-{sha}.png'))

        # ④ 首页脚注数字
        pg.evaluate("()=>toTitle()"); pg.wait_for_timeout(400)
        foot = pg.evaluate("()=>{const e=document.getElementById('footLine'); return e?e.textContent:'';}")
        p4 = str(n_end) in (foot or '') and '十六' not in (foot or '')
        ok = ok and p4
        print(f"{'PASS ' if p4 else 'FAIL '}首页脚注：{foot}")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        p5 = over <= 0; ok = ok and p5
        print(f"{'PASS ' if p5 else 'FAIL '}390 视口横向溢出 {over}px")
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
