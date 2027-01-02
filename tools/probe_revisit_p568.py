#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-68 回访探针：16 → 20，四处「上一周目来过」才说得出的话。

判据：
  A 数据层：四个宿主的 revisit 形状合法（place 对得上、目标真节点、目标同章、出口接回宿主原下一站），
    变体把宿主的 wset 原样带上（否则世界账缺键）、变体自己不再挂 revisit（不会套娃）；
  B 跨周目触发：跑两局——第一局记各 place 的到访，第二局把这份账当 prev_visits 带上，
    四处变体的触发率必须 ≥95%（低于说明宿主不稳或 place 没写上）；
  C 引擎层三态：不给 baseVisits → 停在宿主、正文是宿主那句；给 baseVisits[place]=1 → 直接落到变体、正文印出变体那句；
  D 390 视口不溢出。
"""
import argparse, collections, hashlib, pathlib, random, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

HOSTS = [
 ('m3a', 'wood',   'rv_wood2',   'cx9',  'event:fire',         '脚抬高'),
 ('z1',  'review', 'rv_review1', 'b49h', 'event:hearing',      '折痕也是记录'),
 ('z5',  'review', 'rv_review5', 'qz5',  None,                 '这段我见过'),
 ('z6',  'review', 'rv_review6', 'b48b', 'event:hearing_done', '门轴抹过油了'),
]
WEEKS = 400


def data_layer():
    S = V.load(); N = S['nodes']; bad = []
    for host, place, tgt, back, key, _ph in HOSTS:
        h = N.get(host); v = N.get(tgt)
        if not h: bad.append(f'{host}: 宿主不存在'); continue
        if not v: bad.append(f'{tgt}: 变体不存在'); continue
        rv = h.get('revisit') or {}
        if h.get('place') != place:
            bad.append(f'{host}: place={h.get("place")} ≠ {place}')
        if rv.get('n') != tgt:
            bad.append(f'{host}: revisit.n={rv.get("n")} ≠ {tgt}')
        if not rv.get('across') and not rv.get('min'):
            bad.append(f'{host}: revisit 既没有 across 也没有 min')
        if v.get('revisit'):
            bad.append(f'{tgt}: 变体自己也挂 revisit，会套娃')
        if v.get('place') != place:
            bad.append(f'{tgt}: place 没沿用 {place}')
        if v.get('n') != back:
            bad.append(f'{tgt}: 出口 {v.get("n")} 没接回 {back}')
        if v.get('ch') != N[host].get('ch'):
            bad.append(f'{tgt}: 章不同（{v.get("ch")} vs {N[host].get("ch")}）')
        if key and (v.get('wset') or {}).get(key) != (N[host].get('wset') or {}).get(key):
            bad.append(f'{tgt}: 没把宿主的 wset[{key}] 带上')
    return bad


def trigger_layer():
    S = V.load()
    hit = collections.Counter()
    for s in range(WEEKS):
        g1 = V.Game(S)
        _e, path1 = g1.play(V.RandomPicker(random.Random(s * 2)), win_minigame=(s % 2 == 0))
        # 与引擎 meta 同口径：任一带 place 的节点走过一次，就算那个地方被到访一次
        prev = {}
        for nid in path1:
            pl = S['nodes'][nid].get('place')
            if pl:
                prev[pl] = prev.get(pl, 0) + 1
        g2 = V.Game(S, prev_visits=prev)
        _e2, path2 = g2.play(V.RandomPicker(random.Random(s * 2 + 1)), win_minigame=(s % 2 == 0))
        for host, place, tgt, _b, _k, _ph in HOSTS:
            hit['w1host:' + host] += (host in path1)
            hit['jump:' + tgt] += (tgt in path2)
    bad = []
    rates = {}
    for host, place, tgt, _b, _k, _ph in HOSTS:
        base = hit['w1host:' + host] / WEEKS
        rate = hit['jump:' + tgt] / WEEKS
        rates[tgt] = (round(rate, 3), round(base, 3))
        if rate < 0.95:
            bad.append(f'{tgt}: 跨周目触发率 {rate:.1%} < 95%（宿主上局到达 {base:.1%}）')
    return rates, bad


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    bad = data_layer()
    print(f'A 数据层：4 处回访 · 问题 {len(bad)}')
    for x in bad:
        print('  ', x)
    rates, bad2 = trigger_layer()
    print(f'B 跨周目（{WEEKS} 对周目）：' + ' · '.join(f'{k} {v[0]:.0%}（宿主上局 {v[1]:.0%}）' for k, v in rates.items()) + f' · 问题 {len(bad2)}')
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

        def go(host, base, world=None):
            pg.evaluate("""(arg)=>{ S.world = arg.w || {}; S.baseVisits = arg.b; S.id=arg.h; goto(arg.h);
                if (typeof finishTyping==='function') finishTyping(); }""", {'h': host, 'b': base, 'w': world})
            pg.wait_for_timeout(200); pg.evaluate("()=>finishTyping&&finishTyping()"); pg.wait_for_timeout(120)
            return pg.evaluate("()=>document.body.innerText || ''"), pg.evaluate("()=>S.id")

        for host, place, tgt, _b, _k, ph in HOSTS:
            need = {'z5': {'event:forbidden': 1}}.get(host, {})
            txt, sid = go(host, {}, dict(need))
            fresh_ok = (sid == host) and ph not in txt
            txt2, sid2 = go(host, {place: 1}, dict(need))
            again_ok = (sid2 == tgt) and ph in txt2
            ok = ok and fresh_ok and again_ok
            print(f"{'PASS ' if fresh_ok and again_ok else 'FAIL '}{host}→{tgt}: 首次停宿主={fresh_ok} · 带账后落变体={again_ok}")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        ok = ok and over <= 0
        print(f'D 390 溢出={over}px')
        if not a.check:
            go('m3a', {'wood': 1})
            pg.wait_for_timeout(150)
            pg.screenshot(path=str(SHOT / f'rv568-wood2-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
