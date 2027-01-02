#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-70 三处真门槛探针（读世界状态的门槛节点 17 → 20）。

三处门槛都不是「进块必写」那种假门，钥匙都由别处的**某个选项**写：
  b70a @ z1b（间章）· wreq {event:memory_cut: false} —— 第一章 b3 选「主动断开共振」才写这把钥匙，
        门是**否定式**：断过的人过不去。这是全仓第一道否定门（前 17 处全是肯定门）。
  b70b @ x6r（第四章）· wreq {event:bid_won: 1} —— 第二章 m2a 选「继续加价」才写。
  b70c @ t7b（终章） · wreq {event:memory_seen: 1} —— 第一章 b3 选「把这段记忆看完」才写。

四段：
  A 数据层：三个门槛节点在构建里、wreq 键都有真实写入点、wfail 都兜底并接回同一个原下一跳、
    全仓 wreq 计数到 20；
  B 模拟器两态：把起点临时改到宿主，钥匙在 / 不在各跑一次，看第二跳是真门还是 wfail，
    并且两条路都会走到同一个原下一跳；
  C 浏览器两态：注入 S.world 后 goto 宿主，看 S.id 落到门槛节点还是 wfail，再点「继续」走到原下一跳；
  D 全程 pageerror 0、390 视口横向溢出 ≤ 0。
"""
import argparse, collections, hashlib, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
SH = lambda b: hashlib.sha256(b).hexdigest()[:12]
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

CASES = [
    # (门槛节点, 宿主, 原下一跳, 钥匙, 值, 过门时的 world, 挡门时的 world)
    ('b70a', 'z1b', 'b67j', 'event:memory_cut', False,
     {},                                  # 没断过 → 过门
     {'event:memory_cut': 1}),            # 断过 → 被挡
    ('b70b', 'x6r', 'b37d', 'event:bid_won', 1,
     {'event:bid_won': 1},
     {}),
    ('b70c', 't7b', 'b67o', 'event:memory_seen', 1,
     {'event:memory_seen': 1},
     {}),
]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    sha = SH(BUILD.read_bytes())
    ok = True

    # ---------- A 数据层 ----------
    s1 = json.loads((ROOT / 'src' / 'story.part1.json').read_text(encoding='utf-8'))['nodes']
    s2 = json.loads((ROOT / 'src' / 'story.part2.json').read_text(encoding='utf-8'))['nodes']
    alln = {**s1, **s2}
    written = collections.Counter()
    for nid, v in alln.items():
        for k in (v.get('wset') or {}): written[k] += 1
        for c in (v.get('choices') or []):
            for k in (c.get('wset') or {}): written[k] += 1
    n_wreq = sum(1 for v in alln.values() if v.get('wreq'))
    html = BUILD.read_text(encoding='utf-8')
    for gid, host, nxt, key, val, w_in, w_out in CASES:
        nd = alln.get(gid) or {}
        present = f'"{gid}":' in html
        has_w = written[key] > 0
        wf = nd.get('wfail')
        good = (present and has_w and bool(wf) and alln.get(wf, {}).get('n') == nxt
                and nd.get('n') == nxt and alln.get(host, {}).get('n') == gid
                and len(nd.get('t') or '') >= 250)
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} A {gid}@{host}：构建里有={present} 钥匙写入 {written[key]} 处 "
              f"过门 n={nd.get('n')} 挡门 wfail={wf}→{alln.get(wf,{}).get('n')} 正文 {len(nd.get('t') or '')} 字")
    good = n_wreq == 20
    ok = ok and good
    print(f"{'PASS ' if good else 'FAIL '} A 全仓 wreq 节点 {n_wreq}（目标 20）")

    # ---------- B 模拟器两态 ----------
    S = V.load()
    for gid, host, nxt, key, val, w_in, w_out in CASES:
        outs = {}
        for tag, w in (('过门', w_in), ('挡门', w_out)):
            S2 = dict(S); S2['meta'] = dict(S['meta'], start=host)
            g = V.Game(S2); g.world = dict(w)
            seen = []
            g.on_node = lambda gm, sid, nd: seen.append(sid)
            g.play(V.RandomPicker(__import__('random').Random(7)), win_minigame=True, max_step=600)
            outs[tag] = seen[1] if len(seen) > 1 else None
        pass_gate = outs['过门'] == gid
        blocked = outs['挡门'] == alln[gid]['wfail']
        good = pass_gate and blocked
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} B {gid} 第二跳：钥匙在={outs['过门']} 钥匙不在={outs['挡门']}")

    # 再验「两条路都走到同一个原下一跳」：把起点设到门槛节点本身，一律走 n
    for gid, host, nxt, key, val, w_in, w_out in CASES:
        S2 = dict(S); S2['meta'] = dict(S['meta'], start=gid)
        g = V.Game(S2); g.world = dict(w_in)
        seen = []
        g.on_node = lambda gm, sid, nd: seen.append(sid)
        g.play(V.RandomPicker(__import__('random').Random(9)), win_minigame=True, max_step=600)
        good = seen[1] == nxt
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} B {gid} 过后接回：{seen[1]}（应 {nxt}）")

    # ---------- C 浏览器两态 ----------
    def newpage(br):
        pg = br.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)
        return pg, errs

    def go_world(pg, host, world):
        pg.evaluate("(a)=>{ S.world=Object.assign({}, a.w); S.id=a.h; goto(a.h); }",
                    {'h': host, 'w': world})
        pg.wait_for_timeout(380)
        return pg.evaluate("()=>S.id")

    def cont(pg):
        # 正文是逐字打的，打完才长「继续」——先点一下对话框跳过打字（引擎的 finishTyping），再点。
        # 线性节点的按钮是 `.ch`（小游戏结束后的才是 `.mbtn`）；锁着的选项也是 `.ch`，必须排掉。
        pg.click('#dialog'); pg.wait_for_timeout(220)
        r = pg.evaluate("()=>{const b=[...document.querySelectorAll('.ch,.mbtn')].find(x=>!x.classList.contains('lock') && /继续/.test(x.textContent)); if(!b) return 'no-btn'; b.click(); return 'clicked';}")
        return pg.evaluate("()=>mini.state? 'mini' : (window.typing? 'typing':'idle')") if r != 'clicked' else r
        pg.wait_for_timeout(400)
        return r

    def overflow(pg):
        return pg.evaluate("()=>Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)-390")

    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        for gid, host, nxt, key, val, w_in, w_out in CASES:
            pg, errs = newpage(br)
            go_world(pg, host, w_in)              # 停在宿主，先点一次「继续」才谈得上进门
            txt_in = pg.evaluate("()=>document.body.innerText.length")
            c1 = cont(pg); land_in = pg.evaluate("()=>S.id")
            cont(pg); after_in = pg.evaluate("()=>S.id")
            go_world(pg, host, w_out)
            c2 = cont(pg); land_out = pg.evaluate("()=>S.id")
            cont(pg); after_out = pg.evaluate("()=>S.id")
            over = overflow(pg)
            good = (land_in == gid and after_in == nxt and land_out == alln[gid]['wfail']
                    and after_out == nxt and c1 == 'clicked' and c2 == 'clicked'
                    and over <= 0 and not errs and txt_in > 0)
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} C {gid}：钥匙在→{land_in}→{after_in} / 钥匙不在→{land_out}→{after_out} "
                  f"溢出={over}px" + (f' pageerror={len(errs)}' if errs else ''))
            if not a.check:
                pg.screenshot(path=str(SHOT / f'w570-{gid}-{sha}.png'))
            pg.close()
        br.close()

    print(f'build {BUILD.stat().st_size} B / {sha}')
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
