#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-30 世界层枢纽浏览器实测：三条支各写一套键，汇合后三道门按键放行/跳过。

四态：
  ① 走隧道支 → 隧道那句必须在 `j29t` 门里被念出来；
  ② 走天台支 → `j29t` 那道门必须被跳过（S.id 直接落到 `j29r`），隧道那句一定不出现；
  ③ 键写没写：走完支路以后 S.world 里那一套键必须都在；
  ④ 全程 pageerror 0、390 视口横向溢出 0 px。
"""
import argparse, hashlib, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
SH = lambda b: hashlib.sha256(b).hexdigest()[:12]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    sha = SH(BUILD.read_bytes())
    ok = True
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])

        def run(pick, steps_after=(1, 1, 1)):
            pg = br.new_page(viewport={'width': 390, 'height': 844})
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
            pg.click('#btnNew'); pg.wait_for_timeout(400)
            pg.evaluate("()=>{ S.world={}; goto('j29h'); }")
            pg.wait_for_timeout(500)
            pg.evaluate("()=>finishTyping()"); pg.wait_for_timeout(260)
            pg.evaluate("(i)=>{const bs=[...document.querySelectorAll('#choices .ch')];bs[i].click();}", pick)
            pg.wait_for_timeout(420)
            trail = []
            for _ in range(3):
                pg.evaluate("()=>finishTyping()"); pg.wait_for_timeout(200)
                sid = pg.evaluate("()=>S.id")
                txt = pg.eval_on_selector('#text', 'e=>e.dataset.full||e.textContent||""')
                trail.append((sid, txt))
                pg.evaluate("()=>{const b=[...document.querySelectorAll('#choices .ch')].find(e=>/继续/.test(e.textContent));if(b)b.click();}")
                pg.wait_for_timeout(360)
            world = pg.evaluate("()=>JSON.stringify(S.world||{})")
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            pg.close()
            return trail, world, over, errs

        # ①③ 隧道支
        trail, world, over, errs = run(0)
        seen = {sid for sid, _ in trail}
        texted = ' '.join(t for _, t in trail)
        gate_txt = '竖井' in texted
        keys = ['place:tunnel', 'visit:tunnel', 'event:tunnel_map', 'event:tunnel_lamp', 'event:cable_tag']
        got_keys = all(k in world for k in keys)
        good = gate_txt and got_keys and over <= 0 and not errs
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} 隧道支：门里念出={gate_txt} 键写全={got_keys} 走过={sorted(seen)} 溢出={over}px"
              + (f' pageerror={len(errs)}' if errs else ''))
        if not a.check:
            pg2 = None

        # ②③ 天台支：j29t 必须被跳过
        trail2, world2, over2, errs2 = run(1)
        ids2 = [sid for sid, _ in trail2]
        texted2 = ' '.join(t for _, t in trail2)
        skipped = ('j29t' not in ids2) and ('竖井' not in texted2)
        roof_txt = '引下线' in texted2 or '卡子' in texted2
        got2 = all(k in world2 for k in ['place:roof', 'visit:roof', 'event:roof_watch', 'event:roof_antenna', 'event:night_shift'])
        good2 = skipped and roof_txt and got2 and over2 <= 0 and not errs2
        ok = ok and good2
        print(f"{'PASS ' if good2 else 'FAIL '} 天台支：隧道门被跳过={skipped} 天台门念出={roof_txt} 键写全={got2} 走过={ids2} 溢出={over2}px"
              + (f' pageerror={len(errs2)}' if errs2 else ''))
        if not a.check:
            pg3 = br.new_page(viewport={'width': 390, 'height': 844})
            pg3.goto(BUILD.resolve().as_uri()); pg3.wait_for_timeout(800)
            pg3.click('#btnNew'); pg3.wait_for_timeout(350)
            pg3.evaluate("()=>{ S.world={}; goto('j29h'); }"); pg3.wait_for_timeout(400)
            pg3.evaluate("()=>finishTyping()"); pg3.wait_for_timeout(250)
            pg3.screenshot(path=str(SHOT / f'p530-hub-{sha}.png'))
            pg3.close()

        # 车库支（第三支也要真能走到）
        trail3, world3, over3, errs3 = run(2)
        got3 = all(k in world3 for k in ['place:garage', 'visit:garage', 'event:garage_fixed', 'event:oil_stain',
                                        'event:car_key', 'event:queue_rule', 'event:water_meter'])
        g3 = '水表' in ' '.join(t for _, t in trail3) or '0147' in ' '.join(t for _, t in trail3)
        good3 = got3 and g3 and over3 <= 0 and not errs3
        ok = ok and good3
        print(f"{'PASS ' if good3 else 'FAIL '} 车库支：七键写全={got3} 门里念出={g3} 溢出={over3}px"
              + (f' pageerror={len(errs3)}' if errs3 else ''))
        br.close()
    print(f'build {BUILD.stat().st_size} B / {sha}')
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
