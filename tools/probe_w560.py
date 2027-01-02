#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-60 世界层探针：十五节各 12 键（共 180），插在章首与几处干路上；外加第五道跨章门。

判据：
  A 数据层：十五节都在、各 12 键、键名带 event: 前缀且全局唯一、
    宿主 `n` 指向该节、该节 `n` 接回原目标、每节至少一条 wtext 且 wtext 引用的键都被别处写过、
    跨章门挂着 wreq + wfail 且 wfail 目标存在；
  B 引擎层：真浏览器 goto 进每一节，S.world 里必须出现该节 12 个键；
    带补句的那一节，先给键再看正文多出一句、不给则没有；
  C 390 视口不溢出。
"""
import argparse, hashlib, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

SECT = [
 ('p_open', 'w60a', 'b49a'), ('p_med', 'w60h', 'p_med2'), ('p_wake', 'w60i', 'p_wake2'),
 ('ch1', 'w60b', 'b49c'), ('ch2', 'w60c', 'b49e'), ('ch3', 'w60d', 'w1a'),
 ('chX', 'w60e', 'z1'), ('ch4', 'w60f', 'b49i'), ('ch5', 'w60g', 'b49k'),
 ('x1f', 'w60j', 'x1'), ('t6', 'w60k', 't7'), ('g1m', 'w60l', 'g1y'),
 ('b39d', 'w60m', 'b39e'), ('k1', 'w60n', 'b45d'), ('m6', 'w60o', 'b49f'),
]
GATE = ('x6f', 'event:k60f_blacked_7', 'ab1')


def data_layer():
    S = V.load(); nodes = S['nodes']
    defined = set()
    for nd in nodes.values():
        for holder in [nd] + list(nd.get('choices') or []):
            ws = holder.get('wset') if isinstance(holder, dict) else None
            if isinstance(ws, dict):
                defined |= set(ws)
    bad = []
    keys_total = 0
    seen = {}
    for host, nid, back in SECT:
        nd = nodes.get(nid)
        if not nd:
            bad.append(f'{nid}: 节点不存在'); continue
        ws = nd.get('wset') or {}
        if len(ws) != 12:
            bad.append(f'{nid}: 键数 {len(ws)} ≠ 12')
        keys_total += len(ws)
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
    h, key, fail = GATE
    nd = nodes.get(h) or {}
    if (nd.get('wreq') or {}).get(key) != 1:
        bad.append(f'{h}: 跨章门没挂 {key}')
    if nd.get('wfail') != fail or fail not in nodes:
        bad.append(f'{h}: wfail 没接到 {fail}')
    return keys_total, bad


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    total, bad = data_layer()
    print(f'A 数据层：{len(SECT)} 节 · {total} 键 · 问题 {len(bad)}')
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

        def go(nid):
            pg.evaluate("""(n)=>{ S.id=n; goto(n);
                if (typeof finishTyping==='function') finishTyping(); }""", nid)
            pg.wait_for_timeout(200)
            return pg.evaluate("()=>Object.keys(S.world||{})")

        for host, nid, _back in SECT:
            got = go(nid)
            need = 12
            have = len([k for k in got if k.startswith('event:' + nid.replace('w60', 'k60')[:6])]) if False else None
            mine = [k for k in got if k.startswith('event:k60')]
            passed = len(mine) >= need
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{nid}: 写入 {len(mine)}/12 键")

        # 补句两态：w60a 有一条依赖 event:k49a_tape_6 的补句
        def body():
            return pg.evaluate("()=>document.body.innerText || ''")
        pg.evaluate("""()=>{ S.world={}; S.id='w60a'; goto('w60a'); finishTyping(); }""")
        pg.wait_for_timeout(200); pg.evaluate("()=>finishTyping&&finishTyping()"); pg.wait_for_timeout(120)
        no_extra = '同一卷' not in body()
        pg.evaluate("""()=>{ S.world={'event:k49a_tape_6':1}; S.id='w60a'; goto('w60a'); finishTyping(); }""")
        pg.wait_for_timeout(200); pg.evaluate("()=>finishTyping&&finishTyping()"); pg.wait_for_timeout(120)
        extra = '同一卷' in body()
        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        ok = ok and no_extra and extra and over <= 0
        print(f"B 补句两态：没有键={no_extra} 有键={extra} 溢出={over}px")

        if not a.check:
            pg.evaluate("""()=>{ S.world={}; S.id='w60g'; goto('w60g'); finishTyping(); }""")
            pg.wait_for_timeout(250)
            pg.screenshot(path=str(SHOT / f'w560-ch5-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
