#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-29 三种新小游戏浏览器实测：汉明码（hamming）、回流焊窗口（reflow）、排队窗口（queue）。

四态（引擎里没有超时/跳过按钮，第四态用「收尾继续」代替，不假称有超时）：
  ① 正解：按正确解点下去 → 「共鸣成功」，且继续后真走到 nd.n；
  ② 错解：把机会用完 → 「共鸣偏差」，与正解结果不同；
  ③ 画布在画：两帧逐像素抽样和不同（不是一张静止的图）；
  ④ 全程 pageerror 0、390 视口横向溢出 0 px。
"""
import argparse, hashlib, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
SH = lambda b: hashlib.sha256(b).hexdigest()[:12]

# hamming：七格 x 从 0.06 到 0.94，行区间 y 0.32–0.64
HM_X = lambda i: 0.06 + (0.94 - 0.06) / 7 * (i + 0.5)
HM_Y = 0.48
# reflow：三列 x 从 0.09 到 0.94，列高 y 0.24–0.84，档位 v → y
RF_X = lambda i: 0.09 + (0.94 - 0.09) / 3 * (i + 0.5)
RF_Y = lambda v: 0.24 + (1 - v / 7) * 0.60
RF_WIN = [(0, 2), (1, 4), (2, 7)]                    # 152 / 184 / 232 °C
RF_FAIL = [(0, 1), (0, 3), (0, 5), (0, 6), (0, 7), (0, 1)]
# queue：三个标签 x 0.08–0.94，行区间 y 0.28–0.56；正确是 2 台
QU_X = lambda i: 0.08 + (0.94 - 0.08) / 3 * (i + 0.5)
QU_Y = 0.42
QU_WIN = [1]                                         # 2 台
QU_FAIL = [0, 2, 0]                                  # 1 台不稳、3 台浪费、再点 1 台用完三次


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
        pg.wait_for_timeout(320)
        pg.click('#miniBtn'); pg.wait_for_timeout(640)
        pg.evaluate("()=>{ try{ miniFit(); }catch(e){} }")   # 只在开局定一次尺寸，取像素时再调等于自己擦帧
        pg.wait_for_timeout(320)
        return pg.eval_on_selector('#miniCanvas', 'e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}')

    def tap(pg, box, fx, fy):
        pg.mouse.click(box['x'] + fx * box['w'], box['y'] + fy * box['h'])
        pg.wait_for_timeout(110)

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
            if v not in (None, 0): return v
            pg.wait_for_timeout(170)
        return -1

    def overflow(pg):
        return pg.evaluate("()=>Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)-390")

    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])

        # ①③④ 正解 + 在画 + 收尾
        for tag, nid, click_win in (
            ('hamming', 'k1s', lambda pg, box: tap(pg, box, HM_X(pg.evaluate("()=>mini.state.at")), HM_Y)),
            ('reflow', 'g2w', lambda pg, box: [tap(pg, box, RF_X(i), RF_Y(v)) for i, v in RF_WIN]),
            ('queue', 't1q', lambda pg, box: [tap(pg, box, QU_X(i), QU_Y) for i in QU_WIN]),
        ):
            pg, errs = newpage(br)
            box = open_game(pg, nid)
            p1 = pix(pg); pg.wait_for_timeout(430); p2 = pix(pg)
            drew = p1 != p2
            click_win(pg, box)
            pg.wait_for_timeout(650)
            won = '共鸣成功' in txt(pg)
            clicked = pg.evaluate("()=>{const b=[...document.querySelectorAll('#mini .mbtn')].find(x=>x.textContent==='继续'); if(!b) return 'no-btn'; b.click(); return 'clicked';}")
            pg.wait_for_timeout(420)
            moved = pg.evaluate("()=>S.id")
            over = overflow(pg)
            good = drew and won and clicked == 'clicked' and moved != nid and over <= 0 and not errs
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} {tag} 正解：在画={drew} 成功={won} 继续={clicked} 走到={moved} 溢出={over}px"
                  + (f' pageerror={len(errs)}' if errs else ''))
            if not a.check:
                pg.screenshot(path=str(SHOT / f'p529-{tag}-win-{sha}.png'))
            pg.close()

        # ② 错解（三种各来一次，都要落到「共鸣偏差」）
        pg, errs = newpage(br)
        box = open_game(pg, 'k1s')
        at = pg.evaluate("()=>mini.state.at")
        for i in [k for k in range(7) if k != at][:3]:
            tap(pg, box, HM_X(i), HM_Y)
        pg.wait_for_timeout(760)
        lost = '共鸣偏差' in txt(pg)
        ok = ok and lost and not errs
        print(f"{'PASS ' if lost and not errs else 'FAIL '} hamming 错解：偏差={lost}" + (f' pageerror={len(errs)}' if errs else ''))
        pg.close()

        for tag, nid, clicks in (('reflow', 'g2w', RF_FAIL), ('queue', 't1q', QU_FAIL)):
            pg, errs = newpage(br)
            box = open_game(pg, nid)
            for c in clicks:
                if tag == 'reflow':
                    tap(pg, box, RF_X(c[0]), RF_Y(c[1]))
                else:
                    tap(pg, box, QU_X(c), QU_Y)
            pg.wait_for_timeout(760)
            lost = '共鸣偏差' in txt(pg)
            good = lost and not errs
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} {tag} 错解：偏差={lost}" + (f' pageerror={len(errs)}' if errs else ''))
            pg.close()
        br.close()
    print(f'build {BUILD.stat().st_size} B / {sha}')
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
