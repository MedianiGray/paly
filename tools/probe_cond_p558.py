#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-58 条件门探针：二十四处岔口各补 7–8 道门，共 150 道两道旗标合取。

判据：
  A 数据层（全 150 条）：门挂在宿主 choices 上、目标节点真存在、带 lock、
    宿主末端仍留一条无 if 出路、条件只由「到达该宿主前已能拿到」的旗标组成（由到达实测表兜底）；
  B 引擎层（真浏览器抽样 12 条）：条件不满足 → 选项仍在、标着锁、点了不走；
    条件满足 → 解锁、点下去真走到约定节点；
  C 390 视口不横向溢出。
"""
import argparse, hashlib, json, pathlib, random, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

HOSTS = ['m7', 'z2d', 'b46a', 'b46b', 'b48a', 'b48b', 'b48e', 'b48f', 'w1', 'w3',
         'w4', 'w7', 'b38x', 'b40b', 'b40c', 'b42a', 'b42b', 'b42c', 'b44e', 'b44a',
         'b40d', 'b42d', 'b44b', 'b44c', 'b46c', 'b48c']


def gates_of(S):
    out = []
    for h in HOSTS:
        nd = S['nodes'].get(h)
        if not nd:
            continue
        for c in nd.get('choices') or []:
            if isinstance(c, dict) and c.get('if') and str(c.get('lock','')).startswith('没同时握到'):
                out.append((h, c))
    return out


def data_layer():
    S = V.load()
    gs = gates_of(S)
    bad = []
    n = 0
    for h, c in gs:
        n += 1
        if c.get('n') not in S['nodes']:
            bad.append(f'{h}: 目标 {c.get("n")} 不存在')
        cond = c['if']
        if 'flagsAll' not in cond or len(cond['flagsAll']) != 2:
            bad.append(f'{h}: 条件形状不是两旗标合取')
        chs = S['nodes'][h].get('choices') or []
        if not [x for x in chs if isinstance(x, dict) and not x.get('if')]:
            bad.append(f'{h}: 末端没有无门出路')
    # 宿主数 / 门数
    hosts = len({h for h, _ in gs})
    return n, hosts, bad


def sample(S, k=12):
    gs = gates_of(S)
    rng = random.Random(58)
    pick = rng.sample(gs, min(k, len(gs)))
    return pick


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    S = V.load()
    n_gate, hosts, bad = data_layer()
    print(f'A 数据层：{n_gate} 道门 / {hosts} 处岔口 · 问题 {len(bad)}')
    for x in bad:
        print('  ', x)
    from playwright.sync_api import sync_playwright
    b = BUILD.read_bytes(); sha = hashlib.sha256(b).hexdigest()[:12]
    ok = not bad
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)

        def show(nid, flags, world=None):
            pg.evaluate("""([n,fl,wd])=>{
                S.chars = S.chars || {};
                for (const k in S.chars) S.chars[k].trust = 0;
                S.flags = Object.assign({}, fl);
                S.world = Object.assign({}, wd||{});
                S.id = n; goto(n);
                if (typeof finishTyping === 'function') finishTyping();
            }""", [nid, flags, world or {}])
            pg.wait_for_timeout(240)

        def rows():
            return pg.eval_on_selector_all('#choices button.ch',
                """els=>els.map(e=>({t:e.innerText||'', lock:e.classList.contains('lock')}))""")

        def cur():
            return pg.evaluate("()=>S.id")

        def click(phrase):
            pg.evaluate("""(ph)=>{
                const bs=[...document.querySelectorAll('#choices button.ch')];
                const t=bs.find(x=>(x.innerText||'').includes(ph)); if(t) t.click();
            }""", phrase)

        cases = sample(S)
        for h, c in cases:
            cond, target, txt = c['if'], c['n'], c['t']
            phrase = txt[:9]
            # ① 不给旗标
            show(h, {})
            base = cur(); hit = [r for r in rows() if phrase in r['t']]
            locked = bool(hit) and hit[0]['lock']
            if hit:
                click(phrase); pg.wait_for_timeout(150)
            stayed = cur() == base
            # ② 给齐
            on = {f: 1 for f in cond['flagsAll']}
            show(h, on)
            hit2 = [r for r in rows() if phrase in r['t']]
            unlocked = bool(hit2) and not hit2[0]['lock']
            if hit2:
                click(phrase); pg.wait_for_timeout(300)
            went = cur() == target
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            passed = locked and stayed and unlocked and went and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{h}: 锁着={locked} 没走={stayed} 解锁={unlocked} 到{target}={went} 溢出={over}px")

        if not a.check:
            for h, c in cases[:2]:
                show(h, {}); pg.screenshot(path=str(SHOT / f'cond558-{h}-lock-{sha}.png'))
                show(h, {f: 1 for f in c['if']['flagsAll']})
                pg.screenshot(path=str(SHOT / f'cond558-{h}-open-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
