#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-10 两种新小游戏浏览器实测：配线（wire）与对账（ledger）。

判据（逐条可跑，不靠看）：
  1. 进节点后 #miniBtn 点得下去、画布真的在画（连续两帧像素不全同）；
  2. 按正确解法点下去能赢（miniEnd(true) → 出现「共鸣成功」与「继续」）；
  3. 故意点错到上限能输（miniEnd(false) → 「共鸣偏差」），说明输赢不是同一套结果；
  4. 全程 pageerror 0、390 视口横向溢出 0 px。
截图存 docs/screens/p510-<game>-<sha>.png。
"""
import argparse, hashlib, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'

WIRE_PERM = [2, 0, 3, 1]          # 右排第 j 只的颜色 == 左排第 perm[j] 号
WIRE_LX, WIRE_RX, WIRE_TY, WIRE_GY = .26, .74, .24, .17


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    nbytes = len(BUILD.read_bytes()); sha = hashlib.sha256(BUILD.read_bytes()).hexdigest()[:12]
    ok = True
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)

        def open_game(nid):
            pg.evaluate("(n)=>{ S.world={}; S.id=n; goto(n); }", nid)
            pg.wait_for_timeout(300)
            pg.click('#miniBtn'); pg.wait_for_timeout(350)

        def box():
            return pg.eval_on_selector('#miniCanvas', 'e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}')

        def tap(b, nx, ny):
            pg.mouse.click(b['x'] + nx * b['w'], b['y'] + ny * b['h'])
            pg.wait_for_timeout(90)

        def verdict():
            return (pg.eval_on_selector('#miniScore', 'e=>e.textContent'),
                    pg.evaluate("()=>document.querySelectorAll('#mini .mf .mbtn').length"))

        # ---- 配线：先按正确解法赢一次
        open_game('w9m')
        b = box()
        # 「在画」不能拿 toDataURL().length 比：两张不同画面长度会撞车（首测就撞了）。
        # 取像素抽样和，两帧必须不同。
        pix = """()=>{ const c=document.querySelector('#miniCanvas');
            const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
            let sum=0; for(let i=0;i<d.length;i+=97) sum+=d[i]; return sum; }"""
        frames = pg.evaluate(pix)
        pg.wait_for_timeout(260)
        frames2 = pg.evaluate(pix)
        drew = frames != frames2 and frames2 > 0
        for i in range(4):
            j = WIRE_PERM.index(i)
            tap(b, WIRE_LX, WIRE_TY + i * WIRE_GY)
            tap(b, WIRE_RX, WIRE_TY + j * WIRE_GY)
        pg.wait_for_timeout(600)
        score, btns = verdict()
        win_ok = ('共鸣成功' in pg.eval_on_selector('#miniScore', 'e=>e.closest("#mini").textContent') and btns >= 1)
        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        good = drew and win_ok and over <= 0
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} wire 赢：在画={drew} 记分={score!r} 出现继续按钮={btns>=1} 溢出={over}px")
        if not a.check: pg.screenshot(path=str(SHOT / f'p510-wire-{sha}.png'))

        # ---- 配线：故意接错三次，必须判负
        open_game('w9m'); b = box()
        for k in range(3):
            tap(b, WIRE_LX, WIRE_TY + 0 * WIRE_GY)
            tap(b, WIRE_RX, WIRE_TY + 0 * WIRE_GY)      # 左 01 接右 01（颜色不对）
        pg.wait_for_timeout(700)
        lose_txt = pg.eval_on_selector('#mini', 'e=>e.textContent')
        lose_ok = '共鸣偏差' in lose_txt
        ok = ok and lose_ok
        print(f"{'PASS ' if lose_ok else 'FAIL '} wire 负：三次接错 → 共鸣偏差={lose_ok}")

        # ---- 对账：点出乘不上的那一行（第 4 行）
        open_game('z9m'); b = box()
        tap(b, .5, .30 + 3 * .12)
        pg.wait_for_timeout(600)
        txt = pg.eval_on_selector('#mini', 'e=>e.textContent')
        led_win = '共鸣成功' in txt
        over2 = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        good = led_win and over2 <= 0
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} ledger 赢：共鸣成功={led_win} 溢出={over2}px")
        if not a.check: pg.screenshot(path=str(SHOT / f'p510-ledger-{sha}.png'))

        # ---- 对账：点错两行，必须判负
        open_game('z9m'); b = box()
        tap(b, .5, .30 + 0 * .12); tap(b, .5, .30 + 1 * .12)
        pg.wait_for_timeout(700)
        led_lose = '共鸣偏差' in pg.eval_on_selector('#mini', 'e=>e.textContent')
        ok = ok and led_lose
        print(f"{'PASS ' if led_lose else 'FAIL '} ledger 负：错两次 → 共鸣偏差={led_lose}")

        print(f'pageerror {len(errs)} · build {nbytes} B / {sha}'); ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL')); return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
