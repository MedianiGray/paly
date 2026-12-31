#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""世界层探针：不问"图能不能走到"，只问"哪种玩法能碰到"。

两件事：
  ① 变体节点探针：带 wset/wreq/revisit/cross 的节点，四种确定性策略（首选项/末选项/随机/全员信任）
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

def run(story, picker, n=1):
    hit, worlds = set(), []
    for _ in range(n):
        g = v.Game(story)
        try: e, path = g.play(picker, True)
        except Exception: continue
        hit.update(path); worlds.append(dict(g.world))
    return hit, worlds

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
        if nd.get('wreq') or nd.get('revisit') or nd.get('cross'):
            variants.add(nid)
            if nd.get('wfail'): variants.add(nd['wfail'])
            if nd.get('revisit', {}).get('n'): variants.add(nd['revisit']['n'])
        if nid in ('r_med', 'r_store'): variants.add(nid)
    rng = random.Random(7)
    hits, fired_all = {}, set()
    for name, picker, n in (('首选项', First({}), 1), ('末选项', Last({}), 1),
                            ('随机', Rand(rng), 300),
                            ('全员信任', First({(k, 'trust'): 3 for k in story['characters']}), 1)):
        hit, worlds = run(story, picker, n)
        hits[name] = hit
        wk = set().union(*[set(w) for w in worlds]) if worlds else set()
        fired_all |= wk
        print(f'{name}：走到 {len(hit)} 个节点，世界键 {len(wk)} 个')
    print('\n变体节点探针（✓ = 至少一种玩法真的走进去过）')
    dead = []
    for nid in sorted(variants):
        marks = ''.join('✓' if nid in h else '·' for h in hits.values())
        if '✓' not in marks: dead.append(nid)
        print(f'  {nid:<10} {marks}')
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
