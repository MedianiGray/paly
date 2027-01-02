#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-57 结局探针：终章判决表新补的八条结局，两态各跑一遍。

判据：
  A 数据层：八个结局节点在、图鉴清单有、判决表各一条规则、都排在兜底 `e_alone` 之前、
    且八条规则顺序按稀有序递减（先排在前的判据必须是更稀的那个，否则后面那条永远吃不到）；
  B 引擎层：真浏览器里摆状态 → `goto('f_chi')` → 点「继续」必须落到这条结局且印出标题；
    再抽掉一样（一个旗标 / 一个世界键 / 少一档回访），必须**不**落这条；
  C 390 视口不横向溢出。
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


def evk(n, skip=0):
    return {f'event:probe_{i:04d}': 1 for i in range(n + skip)}


# (结局, 旗标, 世界, 少哪一样, 标题)
CASES = [
    ('e_worn_moli',  {'saw_worn_key': 1, 'keepMoli': 1}, {}, ('flag', 'keepMoli'), '钥匙与花'),
    ('e_brand_moli', {'askBrand': 1, 'keepMoli': 1}, {}, ('flag', 'keepMoli'), '胸针压在盆边'),
    ('e_old_pair',   {'askBrand': 1, 'stack_gloves': 1}, {}, ('flag', 'stack_gloves'), '两样旧东西'),
    ('e_widest',     {k: 1 for k in ASKS[:20]}, {}, ('flag', ASKS[19]), '问遍的那一夜'),
    ('e_thicker',    {}, evk(626), ('world', 'event'), '三层的厚'),
    ('e_thick',      {}, evk(622, 0), ('world', 'event'), '一层的厚'),
    ('e_med_thick',  {}, dict(evk(620), **{'visit:med': 3}), ('world', 'visit:med'), '第三次，且记得厚'),
    ('e_med3',       {}, {'visit:med': 3}, ('world', 'visit:med'), '隔一周再来'),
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
        if len([r for r in rules if r.get('n') == eid]) != 1:
            bad.append(f'{eid}: 判决表规则条数不对')
    if 'if' in rules[-1]:
        bad.append('判决表末条必须是无条件兜底')
    idx = {r.get('n'): i for i, r in enumerate(rules)}
    order = [c[0] for c in CASES]
    pos = [idx.get(e, 10 ** 6) for e in order]
    if pos != sorted(pos):
        bad.append(f'稀有序不对：{list(zip(order, pos))}')
    if max(pos) > idx.get('e_alone', -1):
        bad.append('有规则排在兜底之后，永远走不到')
    # 条件判定三种键都得在引擎里
    eng = (ROOT / 'src/engine.template.html').read_text(encoding='utf-8')
    for k in ('c.world', 'c.notWorld', 'c.worldCount'):
        if k not in eng:
            bad.append(f'引擎缺判定 {k}')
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
                const who = ['bailing','mingyan','wuzi','xiaoman'];
                S.chars = S.chars || {};
                for (const k of who){
                    S.chars[k] = S.chars[k] || {trust:0, desire:0, guard:0};
                    for (const d of ['trust','desire','guard']) if (S.chars[k][d] === undefined) S.chars[k][d] = 0;
                }
                S.flags = Object.assign({}, fl);
                S.world = Object.assign({}, wd);
                S.focus = null;
                S.id = 'f_chi'; goto('f_chi');
                if (typeof finishTyping === 'function') finishTyping();
            }""", [flags, world])
            pg.wait_for_timeout(220)
            pg.evaluate("()=>{ if (typeof finishTyping === 'function') finishTyping(); }")
            pg.wait_for_timeout(150)
            pg.evaluate("()=>{const b=document.querySelector('#choices button.ch'); if(b) b.click();}")
            pg.wait_for_timeout(320)
            return pg.evaluate("()=>S.id")

        def body():
            return pg.evaluate("()=>document.body.innerText || ''")

        for eid, flags, world, miss, title in CASES:
            got = jump(dict(flags), dict(world))
            shown = got == eid and title in body()
            kind, key = miss
            sf, sw = dict(flags), dict(world)
            if kind == 'flag':
                sf.pop(key, None)
            else:
                sw.pop(key, None)
                if key == 'event':   # 世界厚度：抽掉一个事件键
                    k = sorted(k for k in sw if k.startswith('event:'))[0]
                    sw.pop(k)
            got2 = jump(sf, sw)
            blocked = got2 != eid
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            passed = shown and blocked and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{eid}: 落对={shown} 少「{key}」就不算={blocked} 溢出={over}px")

        if not a.check:
            for eid, flags, world, _m, _t in CASES:
                if jump(dict(flags), dict(world)) == eid:
                    pg.screenshot(path=str(SHOT / f'end557-{eid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
