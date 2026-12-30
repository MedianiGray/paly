#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""被观测探针：证明"角色记得你"不是写在文档里的承诺。

对每条 recall（节点 + 第 i 条），跑四种玩法与 400 次随机周目，
统计"这条台词真的被渲染出来过几次"。任何一条 0 次，就是死台词。

用法：python3 tools/probe_recall.py [--runs 400]
"""
import sys, pathlib, random, argparse, collections, importlib.util
ROOT = pathlib.Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('verify', ROOT / 'tools/verify.py')
v = importlib.util.module_from_spec(spec); spec.loader.exec_module(v)

def collect(story):
    items = []
    for nid, nd in story['nodes'].items():
        for i, r in enumerate(nd.get('recall') or []):
            items.append({'node': nid, 'i': i, 'who': r.get('who', ''), 'w': r.get('w') or [], 't': r.get('t', '')})
    return items

def run_once(story, picker, hits, counters):
    g = v.Game(story)
    def hook(game, nid, nd):
        for i, r in enumerate(nd.get('recall') or []):
            if game.wtest({k: True for k in (r.get('w') or [])}):
                hits[(nid, i)] += 1
                counters[('node', nid)] += 1
    g.on_node = hook
    try:
        g.play(picker, True)
    except Exception as ex:
        return str(ex)

class First(v.GreedyPicker):
    def choose(self, sid, choices, g): return choices[0]
    def deduce(self, nd): return False
class Last(v.GreedyPicker):
    def choose(self, sid, choices, g): return choices[-1]
    def deduce(self, nd): return False
class Rand(v.RandomPicker):
    def deduce(self, nd): return self.rng.random() < .5

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--runs', type=int, default=400)
    args = ap.parse_args()
    story = v.load()
    items = collect(story)
    hits = collections.Counter()
    counters = collections.Counter()

    for name, picker, n in (('首选项', First({}), 1), ('末选项', Last({}), 1),
                            ('全员信任', First({(k, 'trust'): 3 for k in story['characters']}), 1)):
        run_once(story, picker, hits, counters)
        print(f'{name}：走到节点触发 recall {sum(1 for k in hits if hits[k])} 条')

    rng = random.Random(20261231)
    for _ in range(args.runs):
        run_once(story, Rand(rng), hits, counters)

    print(f'\n随机 {args.runs} 周目后，逐条命中：')
    dead = []
    for it in items:
        key = (it['node'], it['i'])
        c = hits[key]
        if c == 0: dead.append(it)
        print(f"  {it['node']:<8} #{it['i']}  {it['who'] or '-':<8} {'/'.join(it['w']):<22} 命中 {c:>4} 次")
    print('\n死台词：' + ('无' if not dead else ', '.join(f"{d['node']}#{d['i']}" for d in dead)))
    print("合计：%d 条 recall，%d 条至少被触发一次" % (len(items), sum(1 for it in items if hits[(it['node'], it['i'])])))
    return 0 if not dead else 1

if __name__ == '__main__':
    sys.exit(main())
