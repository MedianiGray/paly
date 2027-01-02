#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-62 交叉事件探针：十一处两人并排反应（44 → 55）。

判据：
  A 数据层（全 11 条）：两位角色都存在、正文非空、门槛 ≤ 该章既有上限、宿主本来没有 cross；
  B 到达率：3000 周目实测「两人同时 ≥ 门槛」的比例，全 ≥25%（写高了就是死台词）；
  C 引擎层（全 11 条两态）：两人都够 → 正文里真多出这句话；只把其中一个人压到门槛下 →
    这句话必须消失（证明是两个人并排，不是一个人独白）；
  D 390 视口不横向溢出。
"""
import argparse, hashlib, json, pathlib, random, sys, collections

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

PLAN = json.load(open(ROOT / '_tmp' / 'p562_plan.json', encoding='utf-8')) if (ROOT / '_tmp' / 'p562_plan.json').exists() else None
CEIL = {'第一章': 3, '第二章': 3, '第三章': 3, '第四章': 3, '第五章': 4, '终章': 5, '间章': 3}


def ceil_of(ch):
    for k, v in CEIL.items():
        if (ch or '').startswith(k):
            return v
    return 3


def mine(S):
    """本轮新加的十一条：宿主在 _tmp/b62_1.json 快照里没有 cross，现在有。"""
    old = {}
    for f in ('_tmp/b62_1.json', '_tmp/b62_2.json'):
        for nid, nd in json.load(open(ROOT / f, encoding='utf-8'))['nodes'].items():
            if nd.get('cross'):
                old[nid] = True
    out = []
    for nid, nd in S['nodes'].items():
        if nd.get('cross') and nid not in old:
            out.append((nid, nd['cross'], nd.get('ch')))
    out.sort(key=lambda x: x[0])
    return out


def band(S, items, runs=3000):
    arrive = collections.Counter(); both = collections.Counter()
    want = {nid: cr for nid, cr, _ch in items}
    for s in range(runs):
        g = V.Game(S)

        def hook(game, nid, nd):
            cr = want.get(nid)
            if not cr:
                return
            arrive[nid] += 1
            if game.chars[cr['a']].get('trust', 0) >= cr['min'] and game.chars[cr['b']].get('trust', 0) >= cr['min']:
                both[nid] += 1
        g.on_node = hook
        try:
            g.play(V.RandomPicker(random.Random(s)), win_minigame=(s % 2 == 0))
        except Exception:
            pass
    return {nid: (arrive[nid], (both[nid] / arrive[nid]) if arrive[nid] else 0) for nid in want}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    S = V.load(); CH = S['characters']
    items = mine(S)
    bad = []
    for nid, cr, ch in items:
        if cr['a'] not in CH or cr['b'] not in CH:
            bad.append(f'{nid}: 角色不存在')
        if not (cr.get('t') or '').strip():
            bad.append(f'{nid}: 没有正文')
        if cr['min'] > ceil_of(ch):
            bad.append(f'{nid}: 门槛 {cr["min"]} 超过本章既有上限 {ceil_of(ch)}')
    print(f'A 数据层：{len(items)} 条 · 问题 {len(bad)}')
    for x in bad:
        print('  ', x)
    rates = band(S, items)
    low = [(n, round(r * 100, 1)) for n, (arr, r) in rates.items() if r < 0.25]
    print('B 到达率：' + ' · '.join(f'{n} {round(r*100,1)}%' for n, (_a, r) in sorted(rates.items(), key=lambda x: x[1][1])))
    print(f'  低于 25% 的 {len(low)} 条' + (f'：{low}' if low else ''))
    ok = not bad and not low

    from playwright.sync_api import sync_playwright
    b = BUILD.read_bytes(); sha = hashlib.sha256(b).hexdigest()[:12]
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)

        def show(nid, trusts):
            pg.evaluate("""([n,tv])=>{
                for (const k in S.chars) S.chars[k].trust = 0;
                for (const k in tv) S.chars[k].trust = tv[k];
                S.id = n; goto(n);
                if (typeof finishTyping==='function') finishTyping();
            }""", [nid, trusts])
            pg.wait_for_timeout(220)
            return pg.evaluate("()=>document.body.innerText || ''")

        for nid, cr, ch in items:
            body0 = show(nid, {})
            absent = cr['t'][:12] not in body0
            hi = {cr['a']: cr['min'], cr['b']: cr['min']}
            body1 = show(nid, hi)
            present = cr['t'][:12] in body1
            one = {cr['a']: cr['min'], cr['b']: max(0, cr['min'] - 1)}
            body2 = show(nid, one)
            half_gone = cr['t'][:12] not in body2
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            passed = absent and present and half_gone and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{nid}({cr['a']}×{cr['b']} min{cr['min']}): 缺人={absent} 两人={present} 只剩一人={half_gone} 溢出={over}px")

        if not a.check:
            for nid, cr, _ch in items[:2]:
                show(nid, {cr['a']: cr['min'], cr['b']: cr['min']})
                pg.screenshot(path=str(SHOT / f'cross562-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
