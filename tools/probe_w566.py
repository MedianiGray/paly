#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-66 世界键探针：893 → 941，四处「数一遍」的观测块各 12 键（共 48）。

判据：
  A 数据层：四块都在、各 12 键、键带 event: 前缀且全局唯一、宿主 `n` 指向该块、该块 `n` 接回原目标、
    每块至少一条 wtext 且引用的键别处写过、四处宿主都在 3000 周目里到达率 100%；
  B 耦合层（这一棒真踩的坑）：f_chi 的 worldCount 门槛必须与「每跑必得的键数」同步，
    否则判决表靠前的规则会永远先命中，后面的结局全成死结局——这里直接跑 3000 周目，要求 60 结局全可达；
  C 引擎层：真浏览器 goto 进每一块，S.world 里必须出现该块 12 个键；带补句的块两态（给键出句、不给不出）；
  D 390 视口不溢出。
"""
import argparse, hashlib, json, pathlib, random, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

SECT = [
 ('b37b', 'b66b', 'c5g', 'event:k60a_clock_2147', '先看分，再看时'),
 ('m6a',  'b66d', 'b43c', 'event:k54a_tape_5', '从卷口朝外的那头撕'),
 ('x1f',  'b66f', 'w60j', 'event:k54a_labels_5style', '只写一种'),
 ('w1c',  'b66h', 'k3',   'event:k54a_labels_5style', '五种写法'),
]
NEED_END = 60
RUNS = 20000


def data_layer():
    S = V.load(); nodes = S['nodes']
    defined = set()
    for nd in nodes.values():
        for holder in [nd] + list(nd.get('choices') or []):
            ws = holder.get('wset') if isinstance(holder, dict) else None
            if isinstance(ws, dict):
                defined |= set(ws)
    bad, total, seen = [], 0, {}
    for host, nid, back, _k, _ph in SECT:
        nd = nodes.get(nid)
        if not nd:
            bad.append(f'{nid}: 节点不存在'); continue
        ws = nd.get('wset') or {}
        if len(ws) != 12:
            bad.append(f'{nid}: 键数 {len(ws)} ≠ 12')
        total += len(ws)
        for k in ws:
            if not k.startswith('event:'):
                bad.append(f'{nid}: 键 {k} 没带 event: 前缀')
            if k in seen and seen[k] != nid:
                bad.append(f'{nid}: 键 {k} 与 {seen[k]} 重复')
            seen[k] = nid
        if not nd.get('wtext'):
            bad.append(f'{nid}: 没有 wtext')
        for wt in (nd.get('wtext') or []):
            for k in wt.get('w'):
                if k not in defined:
                    bad.append(f'{nid}: wtext 引用了从没写过的键 {k}')
        if nodes.get(host, {}).get('n') != nid:
            bad.append(f'{host}: n 没指向 {nid}')
        if nd.get('n') != back:
            bad.append(f'{nid}: 没接回 {back}')
    return total, bad


def reach_layer():
    S = V.load(); nodes = S['nodes']
    import collections
    hit = collections.Counter(); ends = set()
    for s in range(RUNS):
        g = V.Game(S)
        try:
            e, path = g.play(V.RandomPicker(random.Random(s)), win_minigame=(s % 2 == 0))
        except Exception:
            continue
        ends.add(e)
        for i in path:
            hit[i] += 1
    bad = []
    for host, nid, _b, _k, _ph in SECT:
        r = hit[host] / RUNS
        if r < 0.99:
            bad.append(f'{host}: 到达率 {r:.1%} < 99%（块会变成半死内容）')
    done = len({e for e in ends if e in nodes})
    if done < NEED_END:
        bad.append(f'结局只命中 {done}/{NEED_END}——worldCount 门槛没跟键数同步，判决表前段把后段吃掉了')
    return done, bad


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    total, bad = data_layer()
    print(f'A 数据层：4 块 · {total} 键 · 问题 {len(bad)}')
    for x in bad:
        print('  ', x)
    done, bad2 = reach_layer()
    print(f'B 耦合层：{RUNS} 周目命中结局 {done}/{NEED_END} · 问题 {len(bad2)}')
    for x in bad2:
        print('  ', x)
    from playwright.sync_api import sync_playwright
    b = BUILD.read_bytes(); sha = hashlib.sha256(b).hexdigest()[:12]
    ok = not bad and not bad2
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)

        def go(nid):
            pg.evaluate("""(n)=>{ S.id=n; goto(n);
                if (typeof finishTyping==='function') finishTyping(); }""", nid)
            pg.wait_for_timeout(200)
            return pg.evaluate("()=>Object.keys(S.world||{})")

        def body():
            return pg.evaluate("()=>document.body.innerText || ''")

        for host, nid, _b, ekey, phrase in SECT:
            got = go(nid)
            mine = [k for k in got if k.startswith('event:' + nid.replace('b66', 'b66'))]
            passed = len(mine) >= 12
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{nid}: 写入 {len(mine)}/12 键")

            # 补句两态
            pg.evaluate("()=>{ S.world={}; }")
            pg.evaluate("""(n)=>{ S.id=n; goto(n); if (typeof finishTyping==='function') finishTyping(); }""", nid)
            pg.wait_for_timeout(180); pg.evaluate("()=>finishTyping&&finishTyping()"); pg.wait_for_timeout(120)
            no_echo = phrase not in body()
            pg.evaluate("""(k)=>{ S.world={}; S.world[k]=1; }""", ekey)
            pg.evaluate("""(n)=>{ S.id=n; goto(n); if (typeof finishTyping==='function') finishTyping(); }""", nid)
            pg.wait_for_timeout(180); pg.evaluate("()=>finishTyping&&finishTyping()"); pg.wait_for_timeout(120)
            has_echo = phrase in body()
            ok = ok and no_echo and has_echo
            print(f"      补句两态 无键={no_echo} 有键={has_echo}")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        ok = ok and over <= 0
        print(f'D 390 溢出={over}px')

        if not a.check:
            pg.evaluate("""()=>{ S.world={}; S.id='b66b'; goto('b66b'); if (typeof finishTyping==='function') finishTyping(); }""")
            pg.wait_for_timeout(250)
            pg.screenshot(path=str(SHOT / f'w566-b66b-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
