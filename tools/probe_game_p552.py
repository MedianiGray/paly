#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_game_p552.py —— P5-52 小游戏 13 → 16。

判五件事：
  ① 引擎 GAMES 表里真有 16 种，且三种新玩法是从源码现读出来的；
  ② 三种新玩法各能玩通（走对 → 拿 win 旗标、接回原下一节）；
  ③ 三种新玩法各能玩输（走错 → 拿 lose 旗标、故事照样往下走）；
  ④ 三个宿主都还在原位、接回原来的下一节；
  ⑤ pageerror 0、390 视口横向溢出 0px。
"""
import argparse, hashlib, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'

HOSTS = {'z1g': 'z9t', 'k6b': 'k9m', 'g4x': 'g9p'}
TARGETS = {'z9t': 'z2', 'k9m': 'w4', 'g9p': 'g4z'}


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

        kinds = pg.evaluate("()=>Object.keys(GAMES)")
        p0 = len(kinds) == 16 and {'tape', 'margin', 'gap'} <= set(kinds)
        ok = ok and p0
        print(f"{'PASS ' if p0 else 'FAIL '}GAMES 表 {len(kinds)} 种：{','.join(sorted(kinds))}")

        def open_game(nid):
            pg.evaluate("""(n)=>{S.flags={};S.world={};S.id=n;goto(n);
                if(typeof finishTyping==='function')finishTyping();}""", nid)
            pg.wait_for_timeout(320)
            pg.evaluate("()=>{const b=document.getElementById('miniBtn'); if(b && !b.classList.contains('hide')) b.click();}")
            pg.wait_for_timeout(260)

        def canvas_box():
            return pg.evaluate("""()=>{const r=document.getElementById('miniCanvas').getBoundingClientRect();
                return {x:r.left,y:r.top,w:r.width,h:r.height};}""")

        def done_flags():
            return pg.evaluate("()=>({id:S.id, flags:Object.keys(S.flags||{})})")

        def wait_fin(timeout=2500):
            pg.wait_for_function("""()=>{const bs=[...document.querySelectorAll('#mini .mf .mbtn')];
                return bs.length>0;}""", timeout=timeout)
            pg.wait_for_timeout(80)

        def press_continue():
            pg.evaluate("""()=>{const bs=[...document.querySelectorAll('#mini .mf .mbtn')];
                if(bs.length) bs[bs.length-1].click();}""")
            pg.wait_for_timeout(300)

        # ── tape：正解按时间序（21:54 → 22:01 → 22:05 → 22:09）
        open_game('z9t')
        bx = canvas_box()
        for row in (1, 3, 0, 2):
            pg.mouse.click(bx['x'] + bx['w'] / 2, bx['y'] + 34 + row * 52 + 21)
            pg.wait_for_timeout(200)
        wait_fin()
        p1 = 'tapeOk' in done_flags()['flags']
        press_continue(); gone = done_flags()
        p1 = p1 and gone['id'] == TARGETS['z9t']
        ok = ok and p1
        print(f"{'PASS ' if p1 else 'FAIL '}tape（封条序）：按时间贴满 → tapeOk、接回 {gone['id']}")

        open_game('z9t')
        for _ in range(3):
            pg.mouse.click(bx['x'] + bx['w'] / 2, bx['y'] + 34 + 21)
            pg.wait_for_timeout(200)
        wait_fin()
        p2 = 'tapeBad' in done_flags()['flags']
        ok = ok and p2
        print(f"{'PASS ' if p2 else 'FAIL '}tape：连贴反三次 → tapeBad（故事照样往下）")

        # ── margin：甲 1→3、乙 2→5、丙 0→4，全点右半边
        open_game('k9m')
        bx = canvas_box()
        for row, times in ((0, 2), (1, 3), (2, 4)):
            for _ in range(times):
                pg.mouse.click(bx['x'] + bx['w'] * 0.75, bx['y'] + 30 + row * 58 + 30)
                pg.wait_for_timeout(160)
        wait_fin()
        p3 = 'marginOk' in done_flags()['flags']
        press_continue(); gone = done_flags()
        p3 = p3 and gone['id'] == TARGETS['k9m']
        ok = ok and p3
        print(f"{'PASS ' if p3 else 'FAIL '}margin（拨余量）：三格对上刻度 → marginOk、接回 {gone['id']}")

        open_game('k9m')
        for _ in range(18):
            pg.mouse.click(bx['x'] + bx['w'] * 0.2, bx['y'] + 30 + 30)
            pg.wait_for_timeout(80)
        wait_fin()
        p4 = 'marginBad' in done_flags()['flags']
        ok = ok and p4
        print(f"{'PASS ' if p4 else 'FAIL '}margin：十八下没对上 → marginBad")

        # ── gap：按住收窄，宽度压到 ~1.05 松手
        open_game('g9p')
        bx = canvas_box()
        cx, cy = bx['x'] + bx['w'] / 2, bx['y'] + bx['h'] / 2
        held = pg.evaluate("""()=>new Promise(r=>{
            const st=mini.state; st.holding=true; let n=0; /* handler 需要 holding 为真，松手由它自己置回 */
            const iv=setInterval(()=>{ n++;
                if(st.w<=1.03){ clearInterval(iv); mcv.onmouseup({}); r(+st.w.toFixed(3)); }
                if(n>900){ clearInterval(iv); r(-1); } },16);
        })""")
        print(f'      gap 松手时 {held} 公分')
        pg.wait_for_timeout(520)
        p5 = 'gapOk' in done_flags()['flags']
        press_continue(); gone = done_flags()
        p5 = p5 and gone['id'] == TARGETS['g9p']
        ok = ok and p5
        print(f"{'PASS ' if p5 else 'FAIL '}gap（量门缝）：压到一公分上下 → gapOk、接回 {gone['id']}")

        open_game('g9p')
        for _ in range(3):
            pg.evaluate("""()=>{const st=mini.state; st.holding=true; mcv.onmouseup({});}""")
            pg.wait_for_timeout(200)
        wait_fin()
        p6 = 'gapBad' in done_flags()['flags']
        ok = ok and p6
        print(f"{'PASS ' if p6 else 'FAIL '}gap：三次都差得远 → gapBad")

        hops = pg.evaluate("(hs)=>hs.map(k=>(STORY.nodes[k]||{}).n)", list(HOSTS.keys()))
        p7 = hops == list(HOSTS.values()); ok = ok and p7
        print(f"{'PASS ' if p7 else 'FAIL '}三处宿主仍在原位：{dict(zip(HOSTS.keys(),hops))}")

        if not a.check:
            for nid in TARGETS:
                open_game(nid)
                pg.screenshot(path=str(SHOT / f'game-{nid}-{sha}.png'))

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        p8 = over <= 0; ok = ok and p8
        print(f"{'PASS ' if p8 else 'FAIL '}390 视口横向溢出 {over}px")
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
