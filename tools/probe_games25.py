#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-25 两种新小游戏浏览器实测：比色（spectrum）与巡检梯排班（busroute）。

四态（引擎里没有超时/跳过按钮，第四态用「收尾继续」代替，不假称有超时）：
  ① 正解：按正确解点下去 → 「共鸣成功」；
  ② 错解：把预算/容错用完 → 「共鸣偏差」，且与正解结果不同；
  ③ 画布在画：两帧逐像素 R 通道和不同（不是一张静止的图）；
  ④ 收尾：赢了以后点「继续」，真走到 nd.n 指定的节点；
另加全程 pageerror 0、390 视口横向溢出 0 px。
"""
import argparse, hashlib, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'

SH = lambda b: hashlib.sha256(b).hexdigest()[:12]

# spectrum：三列中心 x=(i+.5)/3，档位 L → y=(1-L/7)*0.70（归一化画布）
SP_COL = lambda i: (i + 0.5) / 3
SP_Y = lambda L: (1 - L / 7) * 0.70
SP_WIN = [(0, 5), (1, 3), (2, 2)]
SP_FAIL = [(0, 1), (0, 2), (0, 4), (0, 6), (0, 0), (0, 2), (0, 4), (0, 6)]

# busroute：四列三行
BR_X = lambda c: 0.30 + (0.94 - 0.30) / 4 * (c + 0.5)
BR_Y = lambda r: 0.26 + (0.80 - 0.26) / 3 * (r + 0.5)
BR_WIN = [(0, 0), (1, 3), (2, 1)]
BR_FAIL = [[(0, 0), (1, 1), (2, 2)]] * 3


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    sha = SH(BUILD.read_bytes())
    ok = True

    def newpage(br):
        pg = br.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)
        return pg, errs

    def open_game(pg, nid):
        pg.evaluate("(n)=>{ S.world={}; S.id=n; goto(n); }", nid)
        pg.wait_for_timeout(300)
        pg.click('#miniBtn'); pg.wait_for_timeout(620)
        pg.evaluate("()=>{ try{ miniFit(); }catch(e){} }")   # 只在这里定一次尺寸：miniFit 会重置画布，取像素时再调等于自己擦掉
        pg.wait_for_timeout(320)
        return pg.eval_on_selector('#miniCanvas', 'e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}')

    def tap(pg, box, fx, fy):
        pg.mouse.click(box['x'] + fx * box['w'], box['y'] + fy * box['h'])
        pg.wait_for_timeout(90)

    def txt(pg):
        return pg.eval_on_selector('#mini', 'e=>e.textContent')

    def pix(pg):
        for _ in range(6):
            v = pg.evaluate("""()=>{
                const e=document.getElementById('miniCanvas');
                if(!e || !e.width || !e.height) return null;
                const c=e.getContext('2d'); const w=e.width|0, h=e.height|0;
                const d=c.getImageData(0,0,w,h).data; let s=0;
                for(let i=0;i<d.length;i+=4*3) s+=d[i]; return s; }""")
            if v not in (None, 0): return v    # 刚 start 时画布还没画第一帧，0 当未就绪
            pg.wait_for_timeout(160)
        return -1

    def overflow(pg):
        return pg.evaluate("()=>Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)-390")

    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])

        # ① 正解 + ③ 画布在画 + ④ 收尾继续
        for tag, nid, seq, fx in (
            ('spectrum', 'c4s', SP_WIN, lambda s: (SP_COL(s[0]), SP_Y(s[1]))),
            ('busroute', 'pws', BR_WIN, lambda s: (BR_X(s[1]), BR_Y(s[0]))),
        ):
            pg, errs = newpage(br)
            box = open_game(pg, nid)
            p1 = pix(pg); pg.wait_for_timeout(420); p2 = pix(pg)
            drew = p1 != p2
            for s in seq:
                tap(pg, box, *fx(s))
            pg.wait_for_timeout(600)
            won = '共鸣成功' in txt(pg)
            nid_after = pg.evaluate("()=>{const b=[...document.querySelectorAll('#mini .mbtn')].find(x=>x.textContent==='继续'); if(!b) return 'no-btn'; b.click(); return 'clicked';}")
            pg.wait_for_timeout(400)
            moved = pg.evaluate("()=>S.id")
            over = overflow(pg)
            good = drew and won and nid_after == 'clicked' and moved != nid and over <= 0 and not errs
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} {tag} 正解：在画={drew} 成功={won} 继续={nid_after} 走到={moved} 溢出={over}px"
                  + (f' pageerror={len(errs)}' if errs else ''))
            if not a.check:
                pg.screenshot(path=str(SHOT / f'p525-{tag}-win-{sha}.png'))
            pg.close()

        # ② 错解
        for tag, nid, clicks, fx in (
            ('spectrum', 'c4s', SP_FAIL, lambda s: (SP_COL(s[0]), SP_Y(s[1]))),
            ('busroute', 'pws', [c for rnd in BR_FAIL for c in rnd], lambda s: (BR_X(s[1]), BR_Y(s[0]))),
        ):
            pg, errs = newpage(br)
            box = open_game(pg, nid)
            for s in clicks:
                tap(pg, box, *fx(s))
            pg.wait_for_timeout(700)
            lost = '共鸣偏差' in txt(pg)
            good = lost and not errs
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} {tag} 错解：偏差={lost}"
                  + (f' pageerror={len(errs)}' if errs else ''))
            pg.close()
        br.close()
    print(f'build {sha}')
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
