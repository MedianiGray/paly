#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-56 结局探针：终章判决表新补的六条结局，两条态各跑一遍。

判据：
  A 数据层：六个结局节点在、图鉴清单里有条目、判决表里各有且仅有一条规则、
    规则位置在兜底 `e_alone` 之前；
  B 引擎层：真浏览器里把 S.flags / 信任 / 焦点摆成「够」的样子，goto('f_chi')
    必须落到这条结局，且结局页印出它的标题；
    再摆成「差一样」的样子，必须**不**落到这条（落到别的结局才算真判据）；
  C 390 视口不横向溢出。
"""
import argparse, hashlib, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

# (结局, 需要的旗标, 需要的信任格, 焦点, 差哪一样, 标题)
CASES = [
    ('e_rulers',    {'measure_gap': 1, 'mark_volume': 1, 'calcChamber': 1, 'count_together': 1}, 0, None, ['count_together', 'calcChamber'], '六把尺子'),
    ('e_all_trust', {}, 11, 'all', 'trust', '四个人都在'),
    ('e_badge',     {'askBrand': 1, 'knowX': 1}, 0, None, 'knowX', '胸针背后的数'),
    ('e_seat',      {'seat_pillar': 1}, 0, None, 'seat_pillar', '柱子那侧的座位'),
    ('e_ledger',    {'ledgerOk': 1, 'legalPlan': 1}, 0, None, 'legalPlan', '按纸面办'),
    ('e_stack',     {'stack_gloves': 1, 'keepMoli': 1}, 0, None, 'keepMoli', '两件旧物'),
]


def data_layer():
    S = V.load()
    nodes, man, rules = S['nodes'], S['endings'], S['nodes']['f_chi']['rules']
    bad = []
    for eid, *_ in CASES:
        if eid not in nodes or nodes[eid].get('type') != 'ending':
            bad.append(f'{eid}: 结局节点不存在')
        if eid not in man:
            bad.append(f'{eid}: 图鉴清单里没有')
        rs = [r for r in rules if r.get('n') == eid]
        if len(rs) != 1:
            bad.append(f'{eid}: 判决表规则 {len(rs)} 条')
    last = rules[-1]
    if 'if' in last:
        bad.append('判决表末条必须是无条件兜底')
    idx = {r.get('n'): i for i, r in enumerate(rules)}
    for eid, *_ in CASES:
        if idx.get(eid, 10 ** 6) > idx.get('e_alone', -1):
            bad.append(f'{eid}: 排在兜底之后，永远走不到')
    return bad


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    bad = data_layer()
    print(f'A 数据层：{len(CASES)} 条新结局 · 问题 {len(bad)}')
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

        def jump(flags, trust, focus):
            pg.evaluate("""([fl,t,fc])=>{
                S.chars = S.chars || {};
                for (const k in S.chars) if (S.chars[k]) S.chars[k].trust = t;
                S.flags = Object.assign({}, fl);
                S.focus = fc || null;
                const who = ['bailing','mingyan','wuzi','xiaoman'];
                for (const k of who){
                    S.chars[k] = S.chars[k] || {trust:0, desire:0, guard:0};
                    for (const d of ['trust','desire','guard']) if (S.chars[k][d] === undefined) S.chars[k][d] = 0;
                }
                S.id = 'f_chi'; goto('f_chi');
                if (typeof finishTyping === 'function') finishTyping();
            }""", [flags, trust, focus])
            pg.wait_for_timeout(200)
            pg.evaluate("()=>{ if (typeof finishTyping === 'function') finishTyping(); }")
            pg.wait_for_timeout(150)
            # 判决表不是直接落：它印一句正文 + 一个「继续」按钮，点了才真落到那条结局
            pg.evaluate("()=>{const b=document.querySelector('#choices button.ch'); if(b) b.click();}")
            pg.wait_for_timeout(320)
            return pg.evaluate("()=>S.id")

        def body():
            return pg.evaluate("()=>document.body.innerText || ''")

        for eid, flags, trust, focus, miss, title in CASES:
            # ① 够：落到这条结局，标题印出来
            got = jump(dict(flags), trust, focus)
            shown = got == eid and title in body()
            # ② 差一样：不许落到这条
            short = dict(flags)
            for m in ([miss] if isinstance(miss, str) else miss):
                short.pop(m, None)
            got2 = jump(short, trust if miss != 'trust' else trust - 1, focus)
            blocked = got2 != eid
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            passed = shown and blocked and over <= 0
            ok = ok and passed
            mlab = miss if isinstance(miss, str) else '+'.join(miss)
            print(f"{'PASS ' if passed else 'FAIL '}{eid}: 落对={shown} 少「{mlab}」就不算={blocked} 溢出={over}px")

        if not a.check:
            for eid, flags, trust, focus, _miss, _title in CASES:
                if jump(dict(flags), trust, focus) == eid:
                    pg.screenshot(path=str(SHOT / f'end556-{eid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
