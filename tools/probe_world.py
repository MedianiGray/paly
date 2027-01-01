#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""世界层探针：不问"图能不能走到"，只问"哪种玩法能碰到"。

两件事：
  ① 变体节点探针：带 wset/wreq/revisit/cross/wtext 的节点，四种确定性策略（首选项/末选项/随机/全员信任）
     里有没有被真的走进去过；都碰不到就是死内容。
  ② 事件池探针：全库声明过的 `event:*`（节点 wset 点的、wreq 要的、place.events 列的），
     在四种玩法里有没有真的亮过。声明了却一辈子不亮的叫"死事件"——它不是背景，是没接线的灯。

用法：
  python3 tools/probe_world.py            # 人看
  python3 tools/probe_world.py --assert   # 给闸门用：事件池 ≥ MIN_EVENTS 且死事件 0 才 exit 0
"""
import sys, pathlib, random, importlib.util
ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('verify', ROOT/'tools/verify.py')
v = importlib.util.module_from_spec(spec); spec.loader.exec_module(v)

class First(v.GreedyPicker):
    def choose(self, sid, choices, g): return choices[0]
    def deduce(self, nd): return False
class Last(v.GreedyPicker):
    def choose(self, sid, choices, g): return choices[-1]
    def deduce(self, nd): return False
class Rand(v.RandomPicker):
    def deduce(self, nd): return self.rng.random() < .5

def run(story, picker, n=1, prev_visits=None):
    hit, worlds, spoken, crossed = set(), [], set(), set()
    for _ in range(n):
        g = v.Game(story, prev_visits=prev_visits)
        def on_node(game, nid, nd):
            # 正文级读世界：这一句到底会不会真的被念出来
            for i, r in enumerate(nd.get('wtext') or []):
                if game.wtest(game_req(r.get('w') or [])):
                    spoken.add(f'{nid}#{i}')
            # 交叉探针：两人的 trust 都到 min，这段并排反应才会念出来
            cr = nd.get('cross')
            if cr:
                ca = (game.chars.get(cr.get('a')) or {}).get('trust', 0)
                cb = (game.chars.get(cr.get('b')) or {}).get('trust', 0)
                gate = cr.get('w') or []
                gok = all(game.wtest({k: True}) for k in gate)
                if ca >= (cr.get('min') or 6) and cb >= (cr.get('min') or 6) and gok:
                    crossed.add(nid)
        g.on_node = on_node
        try: e, path = g.play(picker, True)
        except Exception: continue
        hit.update(path); worlds.append(dict(g.world))
    return hit, worlds, spoken, crossed


def game_req(keys):
    return {k: True for k in keys}

MIN_EVENTS = 20     # 判赢口径：事件池至少 20 条

def declared_events(story):
    """全库声明过的事件：wset 点亮的、wreq 要的、place.events 里列的，三路合集。"""
    ev = {}
    for nid, nd in story['nodes'].items():
        if not isinstance(nd, dict):
            continue
        for k in (nd.get('wset') or {}):
            if str(k).startswith('event:'):
                ev.setdefault(k, {'set': [], 'req': []})['set'].append(nid)
        for k in (nd.get('wreq') or {}):
            if str(k).startswith('event:'):
                ev.setdefault(k, {'set': [], 'req': []})['req'].append(nid)
    for p, pv in ((story.get('meta') or {}).get('places') or {}).items():
        for e in (pv.get('events') or []):
            ev.setdefault(e, {'set': [], 'req': []})['req'].append('place:' + p)
    return ev


def main():
    story = v.load()
    variants = set()
    for nid, nd in story['nodes'].items():
        if nd.get('wreq') or nd.get('revisit') or nd.get('cross') or nd.get('wtext'):
            variants.add(nid)
            if nd.get('wfail'): variants.add(nd['wfail'])
            if nd.get('revisit', {}).get('n'): variants.add(nd['revisit']['n'])
        if nid in ('r_med', 'r_store'): variants.add(nid)
    rng = random.Random(7)
    hits, fired_all, spoken_all, crossed_all = {}, set(), set(), set()
    prev_visits = {}
    for name, picker, n in (('首选项', First({}), 1), ('末选项', Last({}), 1),
                            ('随机', Rand(rng), 300),
                            ('全员信任', First({(k, 'trust'): 3 for k in story['characters']}), 1)):
        hit, worlds, spoken, crossed = run(story, picker, n, prev_visits=prev_visits)
        spoken_all |= spoken
        crossed_all |= crossed
        hits[name] = hit
        wk = set().union(*[set(w) for w in worlds]) if worlds else set()
        fired_all |= wk
        for w_ in worlds:
            for k, val in w_.items():
                if k.startswith('visit:'):
                    prev_visits[k.split(':', 1)[1]] = max(prev_visits.get(k.split(':', 1)[1], 0), int(val))
        print(f'{name}：走到 {len(hit)} 个节点，世界键 {len(wk)} 个')
    # 二周目：带着上周目的到访账再走一遍——跨周目回访（revisit.across）只有这一轮才认得出来
    # 二周目用「全员信任」那条路线，它走到的点最多，才看得出哪些变体真能亮
    hit2, worlds2, spoken2, crossed2 = run(story, First({(k, 'trust'): 3 for k in story['characters']}), 1, prev_visits=prev_visits)
    hits['二周目'] = hit2
    spoken_all |= spoken2
    crossed_all |= crossed2
    fired_all |= set().union(*[set(w) for w in worlds2]) if worlds2 else set()
    print(f'二周目（带 {len(prev_visits)} 处上周目到访账）：走到 {len(hit2)} 个节点')
    print('\n变体节点探针（✓ = 至少一种玩法真的走进去过）')
    dead = []
    for nid in sorted(variants):
        marks = ''.join('✓' if nid in h else '·' for h in hits.values())
        if '✓' not in marks: dead.append(nid)
        print(f'  {nid:<10} {marks}')
    # ③ 结构探针：带 choices 又带 n，却没有一个选项回到 n —— 引擎只渲染选项，n 就是死路
    orph = [(nid, nd['n']) for nid, nd in story['nodes'].items()
            if (nd.get('choices') or []) and nd.get('n')
            and nd['n'] not in [c.get('n') for c in nd['choices']]]
    print('\n结构探针（带选项又带 n，却没有任何选项回到 n）')
    if orph:
        for nid, tgt in orph:
            print(f'  {nid:<10} n={tgt} 被选项架空')
        dead.append('n-orphan')
    else:
        print('  无 —— 每个带选项的节点，n 都至少有一条选项真的走过去')

    # ④ 正文读世界探针：wtext 的每一句，四种玩法里有没有真的被念出来
    all_w = [(nid, i, r) for nid, nd in story['nodes'].items()
             for i, r in enumerate(nd.get('wtext') or [])]
    silent = [(nid, i, r) for nid, i, r in all_w if f'{nid}#{i}' not in spoken_all]
    print(f"\n正文读世界探针：声明 {len(all_w)} 句，真的念出来 {len(all_w)-len(silent)} 句")
    if silent:
        for nid, i, r in silent:
            print(f'  {nid}#{i} 未念出（要 {r.get("w")}）：' + (r.get('t') or '')[:26])
        dead.append('wtext-silent')
    else:
        print('  每一句都在至少一种玩法里出现过 —— 没有写了却永远不亮的话')

    # ⑤ 交叉探针：cross 写了，两人的 trust 门槛到底有没有同时越过
    all_c = [(nid, nd['cross']) for nid, nd in story['nodes'].items() if nd.get('cross')]
    silent_c = [(nid, cr) for nid, cr in all_c if nid not in crossed_all]
    print(f"\n交叉探针：声明 {len(all_c)} 条并排反应，真的念出来 {len(all_c)-len(silent_c)} 条")
    if silent_c:
        for nid, cr in silent_c:
            print(f'  {nid} 未念出（{cr.get("a")}+{cr.get("b")} 需各 ≥{cr.get("min")}）')
        dead.append('cross-silent')
    else:
        print('  每一段并排反应都在至少一种玩法里真的出现过 —— 不是写给自己看的')

    print('\n死内容：' + ('无' if not dead else ', '.join(dead)))

    # ② 事件池
    ev = declared_events(story)
    lit = sorted(k for k in ev if k in fired_all)
    dark = sorted(k for k in ev if k not in fired_all)
    no_setter = sorted(k for k in ev if not ev[k]['set'])
    print(f"\n事件池：声明 {len(ev)} 条，亮过 {len(lit)} 条，死事件 {len(dark)} 条（门槛 ≥{MIN_EVENTS}）")
    if dark:
        print('  死事件：' + '、'.join(dark))
        print('  其中连 wset 都没人点的（等于只写了名字）：' + ('、'.join(no_setter) if no_setter else '无'))
    if '--assert' in sys.argv:
        ok = (len(ev) >= MIN_EVENTS) and not dark and not dead
        print('事件池结论：' + ('每条都亮过，池子够大' if ok else '还有死事件或池子不够大，不签字'))
        return 0 if ok else 1
    return 1 if (dead or dark) else 0

if __name__ == '__main__':
    sys.exit(main())
