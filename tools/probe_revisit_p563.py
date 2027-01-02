#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-63 回访节点探针：三处「再来一次才说得出」的话（13 → 16）。

判据：
  A 数据层：三个宿主的 revisit 形状合法（place 存在、min 或 across 至少一项、目标是真节点）、
    目标节点的出口接回宿主本来的下一站（回访不是死胡同）、目标节点的章与宿主同章；
  B 触发率：1500 周目实测同周目触发率（x6a 三次 store / w3a 二次 base）；
    跨周目那条要两局才验——先跑一局记账，再带着上一局的账跑第二局，量触发率；
  C 引擎层（真浏览器三态）：次数不够 → 停在宿主；次数够了 → 直接落到回访节点、正文里印出那句；
    跨周目那条用 S.baseVisits 抬账，单独验一次；
  D 390 视口不横向溢出。
"""
import argparse, collections, hashlib, json, pathlib, random, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

HOSTS = [('x6a', 'store', 3, 'rv_store3', 'b46d'),
         ('w3a', 'base', 2, 'rv_base2', 'k6'),
         ('gx1', 'corridor', None, 'rv_corridor', 'gxr')]


def data_layer(S):
    N = S['nodes']; bad = []
    for host, place, mn, tgt, back in HOSTS:
        nd = N.get(host)
        if not nd or not nd.get('revisit'):
            bad.append(f'{host}: 没有 revisit'); continue
        rv = nd['revisit']
        if nd.get('place') != place:
            bad.append(f'{host}: place 不是 {place}')
        if mn and rv.get('min') != mn:
            bad.append(f'{host}: min 不是 {mn}')
        if not mn and rv.get('across') != 1:
            bad.append(f'{host}: 跨周目那条没挂 across=1')
        if rv['n'] not in N:
            bad.append(f'{host}: 目标 {rv["n"]} 不存在'); continue
        if N[rv['n']].get('n') != back:
            bad.append(f'{host}: 回访节点没接回 {back}')
        if N[rv['n']].get('ch') != nd.get('ch'):
            bad.append(f'{host}: 回访节点与宿主不同章')
    return bad


def band(S):
    """触发率＝周目路径里真的出现回访节点的比例（回访在 on_node 之前就跳走，不能拿宿主到达数当分母）。"""
    runs = 1500
    rv_hits = collections.Counter()
    for s in range(runs):
        g = V.Game(S)
        try:
            _got, path = g.play(V.RandomPicker(random.Random(s)), win_minigame=(s % 2 == 0))
        except Exception:
            continue
        for tgt in ('rv_store3', 'rv_base2'):
            if tgt in path:
                rv_hits[tgt] += 1
    # 跨周目那条：先跑一局记到访账，再带账跑第二局
    across_hit = 0; across_runs = 300
    for s in range(across_runs):
        g1 = V.Game(S)
        try:
            _e, path = g1.play(V.RandomPicker(random.Random(s)), win_minigame=True)
        except Exception:
            continue
        prev = collections.Counter()
        for nid in path:
            p = S['nodes'].get(nid, {}).get('place')
            if p:
                prev[p] += 1
        g2 = V.Game(S, prev_visits=dict(prev))
        try:
            _e2, path2 = g2.play(V.RandomPicker(random.Random(s)), win_minigame=True)
        except Exception:
            continue
        if 'rv_corridor' in path2:
            across_hit += 1
    return {t: rv_hits[t] / runs for t in ('rv_store3', 'rv_base2')}, across_hit / across_runs


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    S = V.load()
    bad = data_layer(S)
    print(f'A 数据层：{len(HOSTS)} 处 · 问题 {len(bad)}')
    for x in bad:
        print('  ', x)
    rates, across = band(S)
    for t, r in rates.items():
        print(f'B 同周目触发 {t}: {round(r*100,1)}%')
    print(f'B 跨周目触发 rv_corridor: {round(across*100,1)}%（第二局带上一局的账）')
    ok = not bad and all(r >= 0.15 for r in rates.values()) and across >= 0.5

    from playwright.sync_api import sync_playwright
    b = BUILD.read_bytes(); sha = hashlib.sha256(b).hexdigest()[:12]
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)

        def go(js, arg):
            pg.evaluate(js, arg); pg.wait_for_timeout(220)
            return pg.evaluate("()=>({id:S.id, body:document.body.innerText||''})")

        for host, place, mn, tgt, _back in HOSTS:
            if mn:
                low = go("""([n,p,k])=>{ S.world = {}; S.baseVisits={};
                    if(k>1) S.world['visit:'+p] = k-1; S.id=n; goto(n);
                    if (typeof finishTyping==='function') finishTyping(); }""", [host, place, mn])
                hi = go("""([n,p,k])=>{ S.world = {}; S.baseVisits={};
                    S.world['visit:'+p] = k; S.id=n; goto(n);
                    if (typeof finishTyping==='function') finishTyping(); }""", [host, place, mn])
                stayed = low['id'] == host and hi['id'] == tgt
                printed = (S['nodes'][tgt].get('t') or '')[:10] in hi['body']
            else:
                low = go("""([n])=>{ S.world = {}; S.baseVisits={}; S.id=n; goto(n);
                    if (typeof finishTyping==='function') finishTyping(); }""", [host])
                hi = go("""([n,p])=>{ S.world = {}; S.baseVisits={corridor:2}; S.id=n; goto(n);
                    if (typeof finishTyping==='function') finishTyping(); }""", [host, place])
                stayed = low['id'] == host and hi['id'] == tgt
                printed = (S['nodes'][tgt].get('t') or '')[:10] in hi['body']
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            passed = stayed and printed and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{host}→{tgt}: 不够时留在本节点+够时落点 对={stayed} 印出={printed} 溢出={over}px")

        if not a.check:
            go("""([n,p,k])=>{ S.world={}; S.world['visit:'+p]=k; S.id=n; goto(n);
                if (typeof finishTyping==='function') finishTyping(); }""", ['x6a', 'store', 3])
            pg.screenshot(path=str(SHOT / f'revisit563-store3-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
