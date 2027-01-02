#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-61 条件门探针：二十处既有岔口再叠 188 道双旗标合取门（条件分支 748 → 936）。

判据：
  A 数据层（全 188 条）：门挂在宿主 choices 上、目标节点真存在、带「没同时握到…」锁、
    条件形状＝两旗标合取、宿主仍留至少一条无 if 出路、两条旗标都不属于机械旗标
    （*Ok/*Bad/deduce_*/abyss_*，那类两两合取恒 25%，是概率筛子不是线索门）；
  B 门距：2000 周目实测每条门在宿主到达时的真实通过率，全 ≥10%，并报 min/中位/max；
  C 引擎层（真浏览器抽样 12 条）：不给旗标 → 选项在、标锁、点了不走；
    给齐 → 解锁、点下去真走到约定节点；
  D 390 视口不横向溢出。
"""
import argparse, collections, hashlib, json, pathlib, random, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

PLAN = json.load(open(ROOT / '_tmp' / 'b61_gates.json', encoding='utf-8'))


def mech(f):
    return f.endswith(('Ok', 'Bad')) or f.startswith('deduce_') or f.startswith('abyss_')


def gates_of(S):
    """本轮的门：宿主在 PLAN 里、且两旗标对与该岔口计划中的某一对相同。"""
    out = []
    for h, rows in PLAN.items():
        nd = S['nodes'].get(h) or {}
        want = {tuple(sorted((a, b))) for _p, a, b in rows}
        for c in nd.get('choices') or []:
            if not isinstance(c, dict) or not c.get('if'):
                continue
            f = c['if'].get('flagsAll')
            if f and tuple(sorted(f)) in want:
                out.append((h, c, tuple(sorted(f))))
    return out


def data_layer(S):
    gs = gates_of(S)
    bad = []
    for h, c, pair in gs:
        if c.get('n') not in S['nodes']:
            bad.append(f'{h}: 目标 {c.get("n")} 不存在')
        if not str(c.get('lock', '')).startswith('没同时握到'):
            bad.append(f'{h}: 没有「没同时握到…」锁')
        if len(c['if'].get('flagsAll') or []) != 2:
            bad.append(f'{h}: 条件不是两旗标合取')
        if any(mech(f) for f in pair):
            bad.append(f'{h}: 用了机械旗标 {pair}')
        chs = S['nodes'][h].get('choices') or []
        if not [x for x in chs if isinstance(x, dict) and not x.get('if')]:
            bad.append(f'{h}: 宿主没有无门出路')
    return gs, bad


def band(S, gs, runs=2000):
    """每条门在宿主到达时的真实通过率。"""
    host_of = collections.defaultdict(list)
    for h, c, pair in gs:
        host_of[h].append(pair)
    seen = {h: [set() for _ in v] for h, v in host_of.items()}
    arrive = collections.Counter()
    for s in range(runs):
        g = V.Game(S)

        def hook(game, nid, nd):
            if nid in seen:
                arrive[nid] += 1
                for i, pair in enumerate(host_of[nid]):
                    if pair[0] in game.flags and pair[1] in game.flags:
                        seen[nid][i].add(s)
        g.on_node = hook
        try:
            g.play(V.RandomPicker(random.Random(s)), win_minigame=(s % 2 == 0))
        except Exception:
            pass
    rates = {}
    for h, pairs in host_of.items():
        n = arrive[h] or 1
        for i, pair in enumerate(pairs):
            rates[(h, pair)] = len(seen[h][i]) / n
    return rates, arrive


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    S = V.load()
    NODES = S['nodes']
    gs, bad = data_layer(S)
    hosts = len({h for h, _c, _p in gs})
    print(f'A 数据层：{len(gs)} 道门 / {hosts} 处岔口 · 问题 {len(bad)}')
    for x in bad:
        print('  ', x)
    rates, arrive = band(S, gs)
    vals = sorted(rates.values())
    low = [k for k, v in rates.items() if v < 0.10]
    print(f'B 门距：最小 {round(vals[0]*100,1)}% · 中位 {round(vals[len(vals)//2]*100,1)}% · 最大 {round(vals[-1]*100,1)}%')
    print(f'  低于 10% 的 {len(low)} 条' + (f'：{low[:3]}' if low else ''))
    print(f'  宿主到达次数（2000 周目）：{dict(arrive)}')
    ok = not bad and not low

    from playwright.sync_api import sync_playwright
    b = BUILD.read_bytes(); sha = hashlib.sha256(b).hexdigest()[:12]
    rng = random.Random(61)
    cases = rng.sample(gs, 12)
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)

        def show(nid, flags):
            pg.evaluate("""([n,fl])=>{
                if (typeof S.chars==='object') for (const k in S.chars) if (S.chars[k]) S.chars[k].trust=0;
                S.flags = Object.assign({}, fl); S.id = n; goto(n);
                if (typeof finishTyping==='function') finishTyping();
            }""", [nid, flags])
            pg.wait_for_timeout(240)

        def rows():
            return pg.eval_on_selector_all('#choices button.ch',
                """els=>els.map(e=>({t:e.innerText||'', lock:e.classList.contains('lock')}))""")

        def cur():
            return pg.evaluate("()=>S.id")

        def click_at(i):
            pg.evaluate("""(i)=>{const bs=[...document.querySelectorAll('#choices button.ch')];
                if(bs[i]) bs[i].click();}""", i)

        for h, c, pair in cases:
            target, txt = c['n'], c['t']
            chs = NODES[h].get('choices') or []
            idx = [i for i, x in enumerate(chs) if isinstance(x, dict) and x.get('if')
                   and tuple(sorted(x['if'].get('flagsAll') or [])) == pair
                   and (x.get('t') or '') == txt]
            idx = idx[0] if idx else -1
            show(h, {})
            base = cur()
            r0 = rows()
            locked = 0 <= idx < len(r0) and r0[idx]['lock'] and txt[:9] in r0[idx]['t']
            if 0 <= idx < len(r0):
                click_at(idx); pg.wait_for_timeout(150)
            stayed = cur() == base
            show(h, {pair[0]: 1, pair[1]: 1})
            r1 = rows()
            unlocked = 0 <= idx < len(r1) and not r1[idx]['lock'] and txt[:9] in r1[idx]['t']
            if 0 <= idx < len(r1):
                click_at(idx); pg.wait_for_timeout(300)
            went = cur() == target
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            passed = locked and stayed and unlocked and went and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{h}: 锁着={locked} 没走={stayed} 解锁={unlocked} 到{target}={went} 溢出={over}px")

        if not a.check:
            for h, c, pair in cases[:2]:
                show(h, {}); pg.screenshot(path=str(SHOT / f'cond561-{h}-lock-{sha}.png'))
                show(h, {pair[0]: 1, pair[1]: 1}); pg.wait_for_timeout(200)
                pg.screenshot(path=str(SHOT / f'cond561-{h}-open-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
