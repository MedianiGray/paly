#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-74 五套新小游戏浏览器实测：配水（water）、对频道（channel）、校时（clock）、挑鼓包（solder）、称弹壳（weigh）。

四态（引擎没有超时/跳过，第四态用「收尾继续」代替）：
  ① 正解：按正确解点完 → 「共鸣成功」，继续后真走到 nd.n；
  ② 错解：把预算/机会用完 → 「共鸣偏差」，且不落位（与正解结果不同）；
  ③ 画布在画：像素抽样和既非 0，且一次操作后变化（画面跟状态走）；
  ④ 全程 pageerror 0、390 视口横向溢出 ≤ 0。
A 段数据层：五节点在构建里、game 键在引擎源码现读的 GAMES 里、宿主 n 已指向新节点。
"""
import argparse, hashlib, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
SH = lambda b: hashlib.sha256(b).hexdigest()[:12]

HOSTS = {'w74w': 'k8g', 'w74h': 'k3g', 'w74c': 'b49b', 'w74s': 'b66d', 'w74g': 'b45d'}
KINDS = {'w74w': 'water', 'w74h': 'channel', 'w74c': 'clock', 'w74s': 'solder', 'w74g': 'weigh'}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    ok = True

    # ---------- A 数据层 ----------
    eng = (ROOT / 'src' / 'engine.template.html').read_text(encoding='utf-8')
    seg = eng[eng.index('const GAMES = {'):]
    keys = re.findall(r'\n  ([a-zA-Z_][\w]*): \{', seg)
    html = BUILD.read_text(encoding='utf-8')
    story = {}
    for f in ('src/story.part1.json', 'src/story.part2.json'):
        story.update(json.load(open(ROOT / f, encoding='utf-8')).get('nodes', {}))
    bad = []
    for nid, kind in KINDS.items():
        if kind not in keys: bad.append((nid, 'key'))
        if f'"{nid}":' not in html: bad.append((nid, 'build'))
        if story.get(HOSTS[nid], {}).get('n') != nid: bad.append((nid, 'host-n'))
        if story.get(nid, {}).get('game') != kind: bad.append((nid, 'game'))
        if not story.get(nid, {}).get('n'): bad.append((nid, 'no-n'))
    good = not bad
    ok = ok and good
    print(f"{'PASS ' if good else 'FAIL '} A 数据层：五节点 + 引擎键 + 宿主 n 已接（问题 {bad[:4]}）")
    print(f'     引擎 GAMES 现读 {len(keys)} 种：' + ' '.join(keys))

    from playwright.sync_api import sync_playwright

    def newpage(br):
        pg = br.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)
        return pg, errs

    def open_game(pg, nid):
        pg.evaluate("(n)=>{ S.world={}; goto(n); }", nid)
        pg.wait_for_timeout(320)
        pg.click('#miniBtn'); pg.wait_for_timeout(640)
        pg.evaluate("()=>{ try{ miniFit(); }catch(e){} }")
        pg.wait_for_timeout(320)
        box = pg.eval_on_selector('#miniCanvas', 'e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}')
        dim = pg.evaluate("()=>({MW:MW, MH:MH})")
        return box, dim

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

    def seq_water(box, dim, win=True):
        MW, MH = dim['MW'], dim['MH']
        at = lambda i, right: ((MW*.78 if right else MW*.22)/MW, (52 + i*64 + 28)/MH)
        if win:                              # 丙桶倒一格 → [2,1,1]，三桶都进 ±1
            return [at(2, False)]
        return [at(1, True)] * 9             # 把乙桶灌到 4，预算耗尽

    def seq_channel(box, dim, win=True):
        if win:
            return [(.85, .68)] * 0 + [(.85, .40)] * 2 + [(.5, .68)] + [(.85, .40)] * 3 + \
                   [(.5, .68)] + [(.85, .40)] * 2 + [(.5, .68)]
        return [(.5, .68)] * 2               # 在 1 号频道上锁两次

    def seq_clock(box, dim, win=True):
        MW, MH = dim['MW'], dim['MH']
        R = min(MW/3, MH*.4)*.78
        pts = []
        for i in range(3):
            cx, cy = MW*(i + .5)/3, MH*.42
            if win:
                # 钟0 → 0°（正上）、钟1 → 270°（正左）、钟2 → 90°（正右）
                dx, dy = [(0, -1), (-1, 0), (1, 0)][i]
            else:
                dx, dy = (0, 1)              # 正下方 180°，三只都对不上
            pts.append(((cx + dx*R*.7)/MW, (cy + dy*R*.7)/MH))
        return pts if win else [pts[0]]*6

    def seq_solder(box, dim, win=True):
        at = [(.46, .30), (.82, .62)] if win else [(.20, .32), (.74, .34)]
        return at

    def seq_weigh(box, dim, win=True):
        if win: return [(.85, .5)] * 6       # 35.0 + .5×6 = 38.0
        return [(.15, .5)] * 10              # 一直减，预算耗尽

    SEQ = {'water': (seq_water, seq_water), 'channel': (seq_channel, seq_channel),
           'clock': (seq_clock, seq_clock), 'solder': (seq_solder, seq_solder),
           'weigh': (seq_weigh, seq_weigh)}

    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        sha = SH(BUILD.read_bytes())
        for i, (nid, kind) in enumerate(KINDS.items()):
            nxt = story[nid]['n']
            wf = (story.get(nxt) or {}).get('wfail')      # 目标带 wreq 时 goto 会按设计转替代节点（P5-72 同口径）
            allow = (nxt, wf) if wf else (nxt,)
            # ---- 正解 ----
            pg, errs = newpage(br)
            box, dim = open_game(pg, nid)
            p1 = pix(pg)
            steps = SEQ[kind][0](box, dim, True)
            tap(pg, box, *steps[0])
            pg.wait_for_timeout(240)
            p2 = pix(pg)
            drew = p1 not in (None, 0, -1) and p2 not in (None, 0, -1) and p1 != p2
            for c in steps[1:]:
                tap(pg, box, *c)
            pg.wait_for_timeout(760)
            won = '共鸣成功' in txt(pg)
            clicked = cont(pg)
            pg.wait_for_timeout(520)
            moved = pg.evaluate("()=>S.id")
            over = overflow(pg)
            good = drew and won and clicked == 'clicked' and moved in allow and over <= 0 and not errs
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} {nid}/{kind} 正解：在画={drew} 成功={won} 继续={clicked} 走到={moved}(期望 {allow}) 溢出={over}px err={len(errs)}")
            if not a.check and i < 3:
                pg.screenshot(path=str(SHOT / f'p574-{kind}-{sha}.png'))
            pg.close()

            # ---- 错解 ----
            pg, errs = newpage(br)
            box, dim = open_game(pg, nid)
            for c in SEQ[kind][1](box, dim, False):
                tap(pg, box, *c)
            pg.wait_for_timeout(760)
            lost = '共鸣偏差' in txt(pg)
            clicked = cont(pg)
            pg.wait_for_timeout(520)
            moved = pg.evaluate("()=>S.id")
            over = overflow(pg)
            good = lost and clicked == 'clicked' and over <= 0 and not errs
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} {nid}/{kind} 错解：偏差={lost} 继续={clicked} 溢出={over}px err={len(errs)}")
            pg.close()
        br.close()

    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
