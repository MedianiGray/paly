#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-14 两种新小游戏浏览器实测：量尺（ruler）与排班（roster）。

判据（逐条可跑，不靠看）：
  1. 进节点后 #miniBtn 点得下去、画布真的在画（两帧逐像素 R 通道和不同——
     量尺的画面只有三个呼吸小点会动，抽样步长 97 会整帧漏掉，首测因此假红）；
  2. 按正确解法点下去能赢（出现「共鸣成功」与「继续」）；
  3. 故意错到上限能输（「共鸣偏差」）——输赢不是同一套结果；
  4. 全程 pageerror 0、390 视口横向溢出 0 px。
截图 docs/screens/p514-<game>-<sha>.png
"""
import argparse, hashlib, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'

# 量尺：允差带中心（mm）与尺面映射
RX0, RX1, RMAX = .13, .91, 15
RULER_TARGETS = [11.00, 9.00, 3.00]
nx_mm = lambda mm: RX0 + mm / RMAX * (RX1 - RX0)

# 排班：格子中心（归一化）与交表按钮中心
ERSON_X = lambda i: .15 + i * .163
ERSON_Y = lambda r: .32 + r * .175
SUBMIT = (.50, .887)
# 目标班表：列=周一到周五，[早班, 夜班] 用人下标 0 小满 / 1 阿珍 / 2 阿豪 / 3 店长
ROSTER_SOL = [[1, 0], [0, 1], [3, 2], [2, 0], [3, 1]]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    sha = hashlib.sha256(BUILD.read_bytes()).hexdigest()[:12]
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
            pg.wait_for_timeout(110)

        def score():
            return pg.eval_on_selector('#miniScore', 'e=>e.textContent')

        def mini_text():
            return pg.eval_on_selector('#mini', 'e=>e.textContent')

        pix = """()=>{ const c=document.querySelector('#miniCanvas');
            const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
            let s=0; for(let i=0;i<d.length;i+=4) s+=d[i]; return s; }"""

        def overflow():
            return pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")

        # ---------- 量尺：三处缝量准 -> 赢
        open_game('gxr'); b = box()
        f1 = pg.evaluate(pix); pg.wait_for_timeout(260); f2 = pg.evaluate(pix)
        drew = f1 != f2 and f2 > 0
        for k, mm in enumerate(RULER_TARGETS):
            tap(b, nx_mm(mm), .58)
            s_after = score()
        pg.wait_for_timeout(600)
        txt = mini_text(); over = overflow()
        good = drew and ('共鸣成功' in txt) and over <= 0
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} ruler 赢：在画={drew} 记分={s_after!r} 成功={('共鸣成功' in txt)} 溢出={over}px")
        if not a.check: pg.screenshot(path=str(SHOT / f'p514-ruler-{sha}.png'))

        # ---------- 量尺：连续超差两次 -> 输
        open_game('gxr'); b = box()
        tap(b, nx_mm(0.5), .58); tap(b, nx_mm(0.5), .58)
        pg.wait_for_timeout(700)
        lose = '共鸣偏差' in mini_text()
        ok = ok and lose
        print(f"{'PASS ' if lose else 'FAIL '} ruler 负：两次超差 → 共鸣偏差={lose}")

        # ---------- 排班：按解排满 -> 交表赢
        open_game('x1r'); b = box()
        for i, (early, night) in enumerate(ROSTER_SOL):
            for _ in range(early % 4): tap(b, ERSON_X(i), ERSON_Y(0))
            for _ in range(night % 4): tap(b, ERSON_X(i), ERSON_Y(1))
        s_before = score()
        tap(b, *SUBMIT); pg.wait_for_timeout(650)
        txt = mini_text(); over = overflow()
        good = ('共鸣成功' in txt) and over <= 0
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} roster 赢：排前记分={s_before!r} 成功={('共鸣成功' in txt)} 溢出={over}px")
        if not a.check: pg.screenshot(path=str(SHOT / f'p514-roster-{sha}.png'))

        # ---------- 排班：原样交表两次 -> 输
        open_game('x1r'); b = box()
        tap(b, *SUBMIT); pg.wait_for_timeout(200); tap(b, *SUBMIT)
        pg.wait_for_timeout(750)
        lose = '共鸣偏差' in mini_text()
        ok = ok and lose
        print(f"{'PASS ' if lose else 'FAIL '} roster 负：两次不合规交表 → 共鸣偏差={lose}")

        err = len(errs)
        ok = ok and err == 0
        print(f"{'PASS ' if err == 0 else 'FAIL '} pageerror={err} {errs[:2]}")
        br.close()
    print('指纹', sha)
    print('P5-14 四种态', 'ALL PASS' if ok else '有 FAIL')
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
