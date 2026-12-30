#!/usr/bin/env python3
"""短信探针：每条短信的 4 档文案，到底有没有玩家真能看到。
做法：按引擎同一套规则（信任阈值 + 最高档需世界键）在模拟里算"进节点时的关系阶段"，
随机跑 N 周目，统计每个 sms 节点各档被选中的次数。任何一档 0 次 = 死文案。
用法：python3 tools/probe_sms.py [--runs 20000]
"""
import argparse, random, sys
from collections import defaultdict
import verify

TRUST = [4, 7, 10]
KEYS = {'bailing':'event:forbidden','mingyan':'event:forge_key','wuzi':'event:brand','xiaoman':'event:photo'}

def stage_of(g, who):
    t = g.chars.get(who, {}).get('trust', 0)
    st = 0
    for i, th in enumerate(TRUST):
        if t < th: break
        if i >= 2 and not g.wget(KEYS[who]): break
        st = i + 1
    return st

def main(runs):
    story = verify.load()
    nodes = story['nodes']
    sms = {k: v for k, v in nodes.items() if v.get('type') == 'sms'}
    hits = defaultdict(lambda: defaultdict(int))
    seen_node = defaultdict(int)
    for seed in range(runs):
        rng = random.Random(seed * 7919 + 13)
        g = verify.Game(story)
        def hook(game, sid, nd):
            if nd.get('type') == 'sms':
                who = nd['from']
                seen_node[sid] += 1
                st = stage_of(game, who)
                say = [x for x in nd.get('say', []) if x.get('st', 0) <= st]
                pick = max(say, key=lambda x: x.get('st', 0)) if say else None
                hits[sid][pick.get('st', 0) if pick else -1] += 1
        g.on_node = hook
        try:
            g.play(verify.RandomPicker(rng))
        except Exception:
            continue
    dead = 0
    print(f'随机 {runs} 周目 · 短信节点 {len(sms)} 条')
    for sid in sorted(sms):
        nd = sms[sid]
        variants = sorted(x.get('st', 0) for x in nd.get('say', []))
        row = ' '.join(f'st{v}={hits[sid].get(v, 0)}' for v in variants)
        missing = [v for v in variants if hits[sid].get(v, 0) == 0]
        dead += len(missing)
        print(f'  {sid:6s} {nd["from"]:8s} 进入 {seen_node[sid]:6d} 次 | {row}' + (f'  ✗ 死档 {missing}' if missing else ''))
    print('死文案：' + (f'{dead} 档' if dead else '无'))
    sys.exit(1 if dead else 0)

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--runs', type=int, default=20000)
    main(ap.parse_args().runs)
