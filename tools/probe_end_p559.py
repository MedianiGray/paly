#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-59 结局探针：替兜底桶切的十条新结局，两态各跑一遍。

判据：
  A 数据层：十个结局节点在、图鉴有、判决表各一条、都排在 e_alone 之前、
    且十条都排在已有的 P5-56/P5-57 十四条之后（只吃它们剩下的桶，不许抢老结局的份额）；
  B 引擎层：摆够 → 落到这条；抽掉一样 → 不落这条；
  C 390 视口不溢出。
"""
import argparse, hashlib, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

ASKS = ['ask_advance', 'ask_blank_rows', 'ask_borrower', 'ask_broken_sticks', 'ask_candy_corner',
        'ask_coin', 'ask_dented', 'ask_fake_cam', 'ask_glove_count', 'ask_half_barrel',
        'ask_hollow', 'ask_minutes', 'ask_missing_file', 'ask_missing_seat', 'ask_night_water',
        'ask_noise_ch', 'ask_pending', 'ask_photo', 'ask_pliers', 'ask_same_type',
        'ask_three_sec', 'ask_trim', 'ask_unlabeled', 'ask_urgent', 'ask_who']


def evs(n):
    return {f'event:probe_{i:04d}': 1 for i in range(n)}


# (结局, 旗标, 世界, 少哪一样('flag'|'world'|'med'), 标题)
CASES = [
    ('e_two_short',       {}, dict(evs(620)), ('world', 'event'), '差两格'),
    ('e_once_thin',       {}, dict(evs(600), **{'visit:med': 1}), ('med', ''), '只进去过一次'),
    ('e_twice_full',      {}, dict(evs(618), **{'visit:med': 2}), ('med', ''), '两次，记到最后一格'),
    ('e_twice_thick',     {}, dict(evs(616), **{'visit:med': 2}), ('world', 'event'), '六天，两处'),
    ('e_twice_uncalm',    {}, {'visit:med': 2}, ('med', ''), '两次都没沉住气'),
    ('e_unasked_pending', {}, {'visit:med': 2}, ('flag', 'ask_pending'), '没问的那件'),
    ('e_once_notube',     {}, {'visit:med': 1}, ('med', ''), '那一夜没学会'),
    ('e_twice_eighteen',  {k: 1 for k in ASKS[:18]}, {'visit:med': 2}, ('flag', ASKS[17]), '十八句'),
    ('e_twice_600',       {}, dict(evs(600), **{'visit:med': 2}), ('world', 'event'), '刚过六百'),
    ('e_once_allasked',   {k: 1 for k in ASKS[:19]}, {'visit:med': 1}, ('flag', ASKS[18]), '一次就问完'),
]


def data_layer():
    S = V.load()
    nodes, man, rules = S['nodes'], S['endings'], S['nodes']['f_chi']['rules']
    bad = []
    idx = {r.get('n'): i for i, r in enumerate(rules)}
    old = ['e_worn_moli', 'e_brand_moli', 'e_old_pair', 'e_widest', 'e_thicker', 'e_thick',
           'e_med_thick', 'e_med3', 'e_rulers', 'e_badge', 'e_seat', 'e_ledger', 'e_stack']
    for eid, *_ in CASES:
        if eid not in nodes or nodes[eid].get('type') != 'ending':
            bad.append(f'{eid}: 结局节点不存在')
        if eid not in man:
            bad.append(f'{eid}: 图鉴没有')
        if len([r for r in rules if r.get('n') == eid]) != 1:
            bad.append(f'{eid}: 规则条数不对')
        if idx.get(eid, 10 ** 6) > idx.get('e_alone', -1):
            bad.append(f'{eid}: 排在兜底之后')
        for o in old:
            if o in idx and idx[eid] < idx[o]:
                bad.append(f'{eid}: 抢在老结局 {o} 之前')
    if 'if' in rules[-1]:
        bad.append('末条必须是无条件兜底')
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

        def jump(flags, world):
            pg.evaluate("""([fl,wd])=>{
                const who=['bailing','mingyan','wuzi','xiaoman'];
                S.chars = S.chars || {};
                for (const k of who){
                    S.chars[k] = S.chars[k] || {trust:0,desire:0,guard:0};
                    for (const d of ['trust','desire','guard']) if (S.chars[k][d]===undefined) S.chars[k][d]=0;
                }
                S.flags = Object.assign({}, fl);
                S.world = Object.assign({}, wd);
                S.focus = null;
                S.id = 'f_chi'; goto('f_chi');
                if (typeof finishTyping === 'function') finishTyping();
            }""", [flags, world])
            pg.wait_for_timeout(220)
            pg.evaluate("()=>{ if (typeof finishTyping==='function') finishTyping(); }")
            pg.wait_for_timeout(140)
            pg.evaluate("()=>{const b=document.querySelector('#choices button.ch'); if(b) b.click();}")
            pg.wait_for_timeout(320)
            return pg.evaluate("()=>S.id")

        def body():
            return pg.evaluate("()=>document.body.innerText || ''")

        BASE = {'ask_pending': 1, 'calm': 1, 'learn_tube': 1}
        S0 = V.load(); NEEDABS = {}
        for r in S0['nodes']['f_chi']['rules']:
            if r.get('n') and r.get('if', {}).get('notFlag'):
                NEEDABS[r['n']] = r['if']['notFlag']
        for eid, flags, world, miss, title in CASES:
            fl = dict(BASE); fl.pop(NEEDABS.get(eid, ''), None); fl.update(flags)
            got = jump(fl, dict(world))
            shown = got == eid and title in body()
            kind, key = miss
            sf, sw = dict(fl), dict(world)
            if kind == 'flag':
                if key == NEEDABS.get(eid):
                    sf[key] = 1          # 这条结局要的是「没有」它，所以「差一样」就是把它塞回去
                else:
                    sf.pop(key, None)
            elif kind == 'med':
                sw['visit:med'] = sw.get('visit:med', 0) - 1
            else:
                k = sorted(k for k in sw if k.startswith('event:'))[0]
                sw.pop(k)
            got2 = jump(sf, sw)
            blocked = got2 != eid
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            passed = shown and blocked and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{eid}: 落对={shown} 少[{kind}:{key or 'visit:med'}]就不算={blocked} 溢出={over}px")

        if not a.check:
            for eid, flags, world, _m, _t in CASES:
                if jump(dict(flags), dict(world)) == eid:
                    pg.screenshot(path=str(SHOT / f'end559-{eid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
