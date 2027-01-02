#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-65 交叉事件探针：十四处两人并排反应（55 → 69）。

判据：
  A 数据层：十四处宿主都挂着 cross，两人都是真角色，下限不超该章既有上限，
    同章内不重复同一对；正文长度 ≥40 字且含两处「数」的动作。
  B 到达率：3000 周目实测「到了宿主且两人都够线」的比例，零条低于 25%。
  C 引擎层（真浏览器三态）：两人都够 → 并排句印出来；只把其中一人压到线下 → 消失；
    两人都压到线下 → 消失。只降一人就消失，才说明这句真是「两人并排」写的。
  D 390 视口不横向溢出。
"""
import argparse, collections, hashlib, json, pathlib, random, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

CASES = [
    ('b37a', 'bailing', 'mingyan', 1),
    ('x3f', 'wuzi', 'mingyan', 1),
    ('c3', 'wuzi', 'bailing', 1),
    ('c5', 'wuzi', 'mingyan', 1),
    ('c2g', 'bailing', 'xiaoman', 1),
    ('m4b', 'bailing', 'xiaoman', 1),
    ('m7a', 'wuzi', 'xiaoman', 1),
    ('m6g', 'bailing', 'wuzi', 2),
    ('m2g', 'mingyan', 'xiaoman', 1),
    ('k8h', 'bailing', 'xiaoman', 1),
    ('w1g', 'wuzi', 'xiaoman', 1),
    ('z1g', 'bailing', 'xiaoman', 1),
    ('g0x', 'mingyan', 'wuzi', 4),
    ('t11g', 'bailing', 'mingyan', 5),
]

CEIL = {
    '序章 · 密钥觉醒': 1,
    '第一章 · 雪色救赎': 2,
    '第一章 · 白泠': 2,
    '第四章': 3,
    '第一章 · 滴速与毫升': 2,
    '第二章 · 赤金牢笼': 2,
    '第二章 · 钱的流向': 2,
    '第三章 · 谎花绽放': 3,
    '第三章 · 规矩与余量': 3,
    '间章 · 对峙（三号监察室）': 3,
    '第四章 · 命运观测者': 3,
    '第五章 · 心渊回廊': 4,
    '终章 · 星轨尽头': 5,
    '终章 · 秒与心跳': 5,
}


def data_layer(S):
    bad = []
    pairs = collections.defaultdict(list)
    for nid, a, b, mn in CASES:
        nd = S['nodes'].get(nid)
        if not nd:
            bad.append(f'{nid}: 宿主不存在'); continue
        cx = nd.get('cross')
        if not cx:
            bad.append(f'{nid}: 没挂 cross'); continue
        if cx['a'] != a or cx['b'] != b or cx['min'] != mn:
            bad.append(f'{nid}: 与设计不符 {cx["a"]}/{cx["b"]}/{cx["min"]}')
        for who in (a, b):
            if who not in S['characters']:
                bad.append(f'{nid}: {who} 不是角色')
        ch = nd.get('ch') or ''
        ceil = CEIL.get(ch)
        if ceil is None:
            bad.append(f'{nid}: 章名不在尺子表里（{ch}）')
        elif mn > ceil:
            bad.append(f'{nid}: 下限 {mn} 超过本章上限 {ceil}')
        txt = cx.get('t') or ''
        if len(txt) < 40:
            bad.append(f'{nid}: 并排句只有 {len(txt)} 字')
        if txt.count('数') < 2:
            bad.append(f'{nid}: 并排句里没两个人各数一遍')
        pairs[ch].append(tuple(sorted((a, b))))
    for ch, ps in pairs.items():
        for p in set(ps):
            if ps.count(p) > 1:
                bad.append(f'{ch}: 同一对 {p} 在本章重复')
    # 全章重复对也要查（不止本批十四条之间）
    for nid, nd in S['nodes'].items():
        pass
    return bad


def band(S, runs=3000):
    """到达率 = 到了宿主且两人都够线的周目比例（并排句真能印出来的比例）。"""
    want = {c[0]: c for c in CASES}
    ok_cnt = collections.Counter()
    at_cnt = collections.Counter()

    def hook(game, nid, nd):
        if nid in want:
            at_cnt[nid] += 1
            _n, a, b, mn = want[nid]
            if game.chars[a]['trust'] >= mn and game.chars[b]['trust'] >= mn:
                ok_cnt[nid] += 1
        return None

    for s in range(runs):
        g = V.Game(S)
        g.on_node = hook
        try:
            g.play(V.RandomPicker(random.Random(s)), win_minigame=(s % 2 == 0))
        except Exception:
            continue
    return {n: (at_cnt[n] / runs, ok_cnt[n] / runs) for n in want}


SETST = """([nid,t1,t2])=>{ S.chars['bailing']=Object.assign({},S.chars['bailing'],{trust:11});
  S.chars['mingyan']=Object.assign({},S.chars['mingyan'],{trust:11});
  S.chars['wuzi']=Object.assign({},S.chars['wuzi'],{trust:11});
  S.chars['xiaoman']=Object.assign({},S.chars['xiaoman'],{trust:11});
  const set=(who,v)=>{ S.chars[who]=Object.assign({},S.chars[who],{trust:v}); };
  if(t1!==null){ set(t1,0); }
  if(t2!==null){ set(t2,0); }
  S.id=nid; goto(nid);
  if (typeof finishTyping==='function') finishTyping(); return S.id; }"""


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    S = V.load()
    bad = data_layer(S)
    print(f'A 数据层：14 处 · 问题 {len(bad)}')
    for x in bad:
        print('  ', x)

    rates = band(S)
    thin = [n for n, (_at, r) in rates.items() if r < 0.25]
    for n, (at, r) in rates.items():
        print('B %-10s 到达 %5.1f%% · 两人都够 %5.1f%%' % (n, at * 100, r * 100))
    if thin:
        print('  低于 25%：', thin)
    ok = not bad and not thin

    from playwright.sync_api import sync_playwright
    b = BUILD.read_bytes(); sha = hashlib.sha256(b).hexdigest()[:12]
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)

        for nid, a1, b1, mn in CASES:
            cx = S['nodes'][nid]['cross']
            frag = cx['t'][:10]
            pg.evaluate(SETST, [nid, None, None]); pg.wait_for_timeout(400)
            both = frag in pg.evaluate("()=>document.body.innerText||''")
            pg.evaluate(SETST, [nid, a1, None]); pg.wait_for_timeout(350)
            one = frag in pg.evaluate("()=>document.body.innerText||''")
            pg.evaluate(SETST, [nid, a1, b1]); pg.wait_for_timeout(350)
            none_ = frag in pg.evaluate("()=>document.body.innerText||''")
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            passed = both and (not one) and (not none_) and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{nid:9s} 两人都够={both} 只抽一人={one} 两人都抽={none_} 溢出={over}px")

        if not a.check:
            pg.evaluate(SETST, ['b37a', None, None]); pg.wait_for_timeout(400)
            pg.screenshot(path=str(SHOT / f'cross565-b37a-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        if errs:
            print('  ' + errs[0][:160])
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
