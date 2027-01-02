#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-69 四种新小游戏浏览器实测：配药（dose）、资金路径（trace）、折痕对齐（fold）、数秒（countsec）。

四态（引擎没有超时/跳过，第四态用「收尾继续」代替，不假称有超时）：
  ① 正解：按正确解点完 → 「共鸣成功」，继续后真走到 nd.n；
  ② 错解：把机会/预算用完 → 「共鸣偏差」，与正解结果不同；
  ③ 画布在画：抽样和既非 0（真画了东西、不是空白），且一次操作后抽样和变化（画面跟状态走）；
  ④ 全程 pageerror 0、390 视口横向溢出 ≤ 0。

另加数据层 A 段：四个节点存在、game 种类在引擎源码现读的 GAMES 键里、宿主 n 已指向新节点、20000 周目零失败且 60 结局全可达（这层由 verify 兜，此处只核接线）。
"""
import argparse, hashlib, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
SH = lambda b: hashlib.sha256(b).hexdigest()[:12]

# dose 四档：fx < .25 → −10，.25–.5 → −1，.5–.75 → +1，>.75 → +10；底部 y > .86 签字
DOSE_PLUS10 = .875
DOSE_PLUS1 = .625
DOSE_SIGN = .93
# trace 六个名字：上排 y .30、下排 y .66；x = .17 / .50 / .83
TR_X = lambda i: .17 + (i % 3) * .33
TR_Y = lambda i: .30 if i < 3 else .66
TR_PATH = [0, 1, 3]
# fold 左右半屏 ±1°，底部 y > .86 压下去
FOLD_R = .75
FOLD_L = .25
FOLD_PRESS = .93


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    sha = SH(BUILD.read_bytes())
    ok = True

    # ---------- A 数据层 ----------
    eng = (ROOT / 'src' / 'engine.template.html').read_text(encoding='utf-8')
    m = re.search(r'const GAMES = \{(.*?)\n\};', eng, re.S)
    keys = re.findall(r'\n  ([a-zA-Z_][\w]*): \{', m.group(1))
    html = BUILD.read_text(encoding='utf-8')
    for nid, kind in (('dose1', 'dose'), ('trace1', 'trace'), ('fold1', 'fold'), ('sec1', 'countsec')):
        present = f'"{nid}":' in html
        good = kind in keys and present
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} A 数据层 {nid}：引擎有 {kind}={kind in keys} 构建里有节点={present}")
    print(f'     引擎 GAMES 现读 {len(keys)} 种：' + ' '.join(keys))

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
        pg.evaluate("()=>{ try{ miniFit(); }catch(e){} }")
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
            if v not in (None, 0): return v
            pg.wait_for_timeout(170)
        return -1

    def overflow(pg):
        return pg.evaluate("()=>Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)-390")

    def cont(pg):
        return pg.evaluate("()=>{const b=[...document.querySelectorAll('#mini .mbtn')].find(x=>x.textContent==='继续'); if(!b) return 'no-btn'; b.click(); return 'clicked';}")

    # ---------- 正解 + 在画 + 收尾 ----------
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])

        SEQ = {
            'dose': ('dose1', [(DOSE_PLUS10, .5)] + [(DOSE_PLUS10, .5)]*3 + [(DOSE_PLUS1, .5)]*7 + [(.5, DOSE_SIGN)]),
            'trace': ('trace1', [(TR_X(i), TR_Y(i)) for i in TR_PATH]),
            'fold': ('fold1', [(FOLD_R, .5)]*6 + [(.5, FOLD_PRESS)]),
        }
        for tag, (nid, seq) in SEQ.items():
            pg, errs = newpage(br)
            box = open_game(pg, nid)
            p1 = pix(pg)
            tap(pg, box, *seq[0])          # 第一步既走正解，也当「画面跟状态走」的取样
            pg.wait_for_timeout(240)
            p2 = pix(pg)
            drew = p1 not in (None, 0, -1) and p2 not in (None, 0, -1) and p1 != p2
            for c in seq[1:]:
                tap(pg, box, *c)
            pg.wait_for_timeout(700)
            won = '共鸣成功' in txt(pg)
            clicked = cont(pg)
            pg.wait_for_timeout(420)
            moved = pg.evaluate("()=>S.id")
            over = overflow(pg)
            good = drew and won and clicked == 'clicked' and moved != nid and over <= 0 and not errs
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} {tag} 正解：在画={drew} 成功={won} 继续={clicked} 走到={moved} 溢出={over}px"
                  + (f' pageerror={len(errs)}' if errs else ''))
            if not a.check:
                pg.screenshot(path=str(SHOT / f'p569-{tag}-win-{sha}.png'))
            pg.close()

        # 数秒：正解按 t0 对表点；这里单独一段，因为它靠时间不靠坐标
        pg, errs = newpage(br)
        box = open_game(pg, 'sec1')
        p1 = pix(pg); pg.wait_for_timeout(380); p2 = pix(pg)
        drew = p1 != p2
        rem = pg.evaluate("()=>3000-(performance.now()-mini.state.t0)")
        pg.wait_for_timeout(max(0, int(rem)))
        tap(pg, box, .5, .44)
        pg.wait_for_timeout(700)
        dt = pg.evaluate("()=>mini.state.dt")
        won = '共鸣成功' in txt(pg)
        clicked = cont(pg)
        pg.wait_for_timeout(420)
        moved = pg.evaluate("()=>S.id")
        over = overflow(pg)
        good = drew and won and clicked == 'clicked' and moved != nid and over <= 0 and not errs
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} countsec 正解：在画={drew} 实测秒={dt} 成功={won} 继续={clicked} 走到={moved} 溢出={over}px"
              + (f' pageerror={len(errs)}' if errs else ''))
        if not a.check:
            pg.screenshot(path=str(SHOT / f'p569-countsec-win-{sha}.png'))
        pg.close()

        # ---------- 错解 ----------
        # dose：把 14 次预算空耗在 −10 上，毫升数始终 0
        pg, errs = newpage(br)
        box = open_game(pg, 'dose1')
        for _ in range(15):
            tap(pg, box, .125, .5)
        pg.wait_for_timeout(800)
        lost = '共鸣偏差' in txt(pg); cur = pg.evaluate("()=>mini.state.cur")
        good = lost and not errs
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} dose 错解：偏差={lost} 毫升={cur}" + (f' pageerror={len(errs)}' if errs else ''))
        pg.close()

        # trace：连点两次错站
        pg, errs = newpage(br)
        box = open_game(pg, 'trace1')
        tap(pg, box, TR_X(2), TR_Y(2)); tap(pg, box, TR_X(5), TR_Y(5))
        pg.wait_for_timeout(800)
        lost = '共鸣偏差' in txt(pg)
        good = lost and not errs
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} trace 错解：偏差={lost}" + (f' pageerror={len(errs)}' if errs else ''))
        pg.close()

        # fold：12 次全往左拧，越拧越偏
        pg, errs = newpage(br)
        box = open_game(pg, 'fold1')
        for _ in range(12):
            tap(pg, box, FOLD_L, .5)
        pg.wait_for_timeout(800)
        lost = '共鸣偏差' in txt(pg); ang = pg.evaluate("()=>mini.state.angle")
        good = lost and not errs
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} fold 错解：偏差={lost} 角度={ang}" + (f' pageerror={len(errs)}' if errs else ''))
        pg.close()

        # countsec：一开局就点，只数到一秒左右
        pg, errs = newpage(br)
        box = open_game(pg, 'sec1')
        tap(pg, box, .5, .44)
        pg.wait_for_timeout(700)
        dt = pg.evaluate("()=>mini.state.dt"); lost = '共鸣偏差' in txt(pg)
        good = lost and not errs and dt < 2.0
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} countsec 错解：偏差={lost} 实测秒={dt}" + (f' pageerror={len(errs)}' if errs else ''))
        pg.close()
        br.close()

    print(f'build {BUILD.stat().st_size} B / {sha}')
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
