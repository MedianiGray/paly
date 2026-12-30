#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""世界层探针：不问"图能不能走到"，只问"哪种玩法能碰到"。
对每个带 wset/wreq/revisit/cross 的节点，跑四种确定性策略（首选项/末选项/随机/全员信任贪心），
列出哪些变体节点真的被走进去过。任何一个变体四种策略都碰不到，就算死内容。
用法：python3 tools/probe_world.py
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
    hits = {}
    for name, picker, n in (('首选项', First({}), 1), ('末选项', Last({}), 1),
                            ('随机', Rand(rng), 300),
                            ('全员信任', First({(k, 'trust'): 3 for k in story['characters']}), 1)):
        hit, worlds = run(story, picker, n)
        hits[name] = hit
        wk = set().union(*[set(w) for w in worlds]) if worlds else set()
        print(f'{name}：走到 {len(hit)} 个节点，世界键 {len(wk)} 个')
    print('\n变体节点探针（✓ = 至少一种玩法真的走进去过）')
    dead = []
    for nid in sorted(variants):
        marks = ''.join('✓' if nid in h else '·' for h in hits.values())
        if '✓' not in marks: dead.append(nid)
        print(f'  {nid:<10} {marks}')
    print('\n死内容：' + ('无' if not dead else ', '.join(dead)))
    return 1 if dead else 0

if __name__ == '__main__':
    sys.exit(main())
