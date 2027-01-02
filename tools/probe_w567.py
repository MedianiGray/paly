#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-67 世界键探针：941 → 1121，十五处「数一遍」的观测块各 12 键（共 180）。

判据：
  A 数据层：十五块都在、各 12 键、键带 event: 前缀且全局唯一、宿主无 choices 且 `n` 指向该块、
    该块 `n` 接回原目标、每块至少一条 wtext 且引用的键别处写过；
  B 耦合层：四处世界键块每跑必得 180 键，f_chi 的 worldCount 门槛必须同抬——20000 周目要求 60 结局全可达，
    同时十五个宿主到达率 ≥99%（否则块变半死内容，增量也不再是定值）；
  C 引擎层：真浏览器 goto 进每一块，S.world 里必须出现该块 12 个键；每块补句两态（给键出句、不给不出）；
  D 390 视口不溢出。
"""
import argparse, hashlib, pathlib, random, sys, collections

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

SECT = [
 ('p_badge2', 'b67a', 'p_wuzi', 'event:k60a_notice_2', '纸和胶都比规矩活得久'),
 ('p_wake2',  'b67b', 'pws',    'event:b67a_redpen_1', '笔帽上的牙印同一个方向'),
 ('c2c',      'b67c', 'c2a',    'event:k54a_swab_11',   '湿的朝上、干的朝下'),
 ('c1b',      'b67d', 'b47b',   'event:b67c_book_15',   '上一班的人折页'),
 ('c4',       'b67e', 'b49d',   'event:b67c_tape_2wide_2thin', '剪出来的口子是齐的'),
 ('m2b',      'b67f', 'm2g',    'event:k60a_clock_2147', '慢下来的账没人去查'),
 ('m4c',      'b67g', 'vx2',    'event:b66f_pages_120', '两本本子都不是账'),
 ('k6b',      'b67h', 'k9m',    'event:k54a_swab_11',   '能用的朝上，不能用的朝下'),
 ('k3h',      'b67i', 'k3g',    'event:b67h_clock_slow_45', '钉得比钟低一掌'),
 ('z1b',      'b67j', 'b47e',   'event:k54a_labels_5style', '红黄白各一套'),
 ('x3c2',     'b67k', 'x3a',    'event:b66f_struck_7',  '划完还留着原来的字'),
 ('x6q',      'b67l', 'x6r',    'event:b67k_crease_deep', '没验的才折'),
 ('g2b',      'b67m', 'g2g',    'event:k60a_lamps_7',   '黑的还有四支'),
 ('g5x',      'b67n', 'b41e',   'event:b67m_rule_twice', '规矩在门上是量出来的'),
 ('t7b',      'b67o', 't8',     'event:b67j_pocket_4',  '先数个数，再核领子'),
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
        if nodes.get(host, {}).get('choices'):
            bad.append(f'{host}: 宿主带 choices，引擎不会走它的 n')
        if nodes.get(host, {}).get('n') != nid:
            bad.append(f'{host}: n 没指向 {nid}')
        if nd.get('n') != back:
            bad.append(f'{nid}: 没接回 {back}')
    return total, bad


def reach_layer():
    S = V.load(); nodes = S['nodes']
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
            bad.append(f'{host}: 到达率 {r:.1%} < 99%')
    done = len({e for e in ends if e in nodes})
    if done < NEED_END:
        bad.append(f'结局只命中 {done}/{NEED_END}——worldCount 门槛没跟新增键数同步')
    return done, bad


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    total, bad = data_layer()
    print(f'A 数据层：15 块 · {total} 键 · 问题 {len(bad)}')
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

        def body():
            return pg.evaluate("()=>document.body.innerText || ''")

        def go(nid, world=None):
            pg.evaluate("""(arg)=>{ S.world=arg.w||{}; S.id=arg.n; goto(arg.n);
                if (typeof finishTyping==='function') finishTyping(); }""", {'n': nid, 'w': world})
            pg.wait_for_timeout(170); pg.evaluate("()=>finishTyping&&finishTyping()"); pg.wait_for_timeout(110)
            return pg.evaluate("()=>Object.keys(S.world||{})")

        for host, nid, _b, ekey, phrase in SECT:
            got = go(nid)
            mine = [k for k in got if k.startswith('event:' + nid + '_')]
            passed = len(mine) >= 12
            ok = ok and passed
            no_echo = phrase not in body()
            go(nid, {ekey: 1})
            has_echo = phrase in body()
            ok = ok and no_echo and has_echo
            print(f"{'PASS ' if passed and no_echo and has_echo else 'FAIL '}{nid}: 写入 {len(mine)}/12 · 补句 无={no_echo} 有={has_echo}")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        ok = ok and over <= 0
        print(f'D 390 溢出={over}px')

        if not a.check:
            for nid in ('b67n', 'b67o'):
                go(nid)
                pg.wait_for_timeout(150)
                pg.screenshot(path=str(SHOT / f'w567-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
