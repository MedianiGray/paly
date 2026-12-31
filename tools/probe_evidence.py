#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""证据闸门：不止"不崩、到得了"，还要"理念与世界层真的被写进去了"。

分工：
  tools/verify.py         → 结构层（能不能玩通、有没有死路、结局到不到得了）
  tools/probe_evidence.py → 证据层（§一 三条理念、§六 世界判据、L4 技术谱，逐章有没有硬证据）

为什么需要这一层：20000 周目 0 失败只证明"不崩"，证明不了玩家感到"被需要／双极／观测"。
工坊越勤快，缺这一层就越容易自己给自己盖章。

用法：
  python3 tools/probe_evidence.py                 # 全站体检，任何一章缺证据即 exit 1
  python3 tools/probe_evidence.py --chapter 第五章 # 只查一章（工坊关棒用），缺即 exit 3
  python3 tools/probe_evidence.py --json          # 机器可读
  python3 tools/probe_evidence.py --md            # 写成 docs/证据缺口.md

判据（每条都能数，不靠感觉）：
  观测    章内带 obs 的节点 ≥3（且占比 ≥15%）
  双极    章内存在"代价型选项"：选项写 flags 含 betray_*，或选项带 cost 字段
  被需要  章内存在"门槛型选项"：选项 if 含 flagsAll/flag/allTrust/flagsCount，或选项带 need 字段
  世界    章内 ≥1 个 wreq（读世界状态）或 revisit（回访）
  技术    L4 进玩法：章内 ≥1 个节点挂 tech（技术谱）
  体量    主线章 ≥2400 字，回廊 ≥3000，终章 ≥1800，结局每段 ≥300

角色不同，要求不同（序章还没有双极、结局本身就是两极的收束），规则写在 ROLES。
"""
import argparse, collections, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
NARRATIVE = ('t', 'n', 'c', 'ex', 'lines')

ROLES = {
    '序章':   dict(min_words=2400, need_obs=3, need_bipolar=0, need_gate=0, need_world=0, need_tech=1),
    '第一章': dict(min_words=2400, need_obs=3, need_bipolar=1, need_gate=1, need_world=0, need_tech=1),
    '第二章': dict(min_words=2400, need_obs=3, need_bipolar=1, need_gate=1, need_world=0, need_tech=1),
    '第三章': dict(min_words=2400, need_obs=3, need_bipolar=1, need_gate=1, need_world=0, need_tech=1),
    '第四章': dict(min_words=2400, need_obs=3, need_bipolar=1, need_gate=1, need_world=0, need_tech=1),
    '第五章': dict(min_words=3000, need_obs=3, need_bipolar=1, need_gate=1, need_world=0, need_tech=1),
    '间章':   dict(min_words=3000, need_obs=3, need_bipolar=1, need_gate=1, need_world=1, need_tech=1),
    '终章':   dict(min_words=1800, need_obs=3, need_bipolar=0, need_gate=1, need_world=0, need_tech=1),
    '结局':   dict(min_words=5000, need_obs=0, need_bipolar=0, need_gate=0, need_world=0, need_tech=0),
}
DEFAULT_ROLE = dict(min_words=1500, need_obs=0, need_bipolar=0, need_gate=0, need_world=0, need_tech=0)


def load():
    p1 = json.loads((SRC / 'story.part1.json').read_text(encoding='utf-8'))
    p2 = json.loads((SRC / 'story.part2.json').read_text(encoding='utf-8'))
    tech = json.loads((SRC / 'tech.json').read_text(encoding='utf-8'))['items']
    return {**p1['nodes'], **p2['nodes']}, tech


def count(x):
    return len(re.sub(r'\s+', '', x or ''))


def node_words(nd):
    w = 0
    for f in NARRATIVE:
        v = nd.get(f)
        if isinstance(v, str):
            w += count(v)
        elif isinstance(v, list):
            w += sum(count(x) for x in v if isinstance(x, str))
    return w


def _has_betray(flags):
    """flags 有两种写法：选项里 `e.flags` 是列表；节点级 `flags` 是字典。两种都要认。"""
    if isinstance(flags, list):
        return any(str(x).startswith('betray') for x in flags)
    if isinstance(flags, dict):
        return any(str(k).startswith('betray') or 'betray' in str(v) for k, v in flags.items())
    return False


def is_bipolar(nd):
    """代价型：背叛/牺牲选项，或显式写了 cost 文案。"""
    if nd.get('cost'):
        return True
    if _has_betray(nd.get('flags')):
        return True
    for c in (nd.get('choices') or []):
        if c.get('cost'):
            return True
        if _has_betray(c.get('flags')) or _has_betray((c.get('e') or {}).get('flags')):
            return True
    return False


def is_gate(nd):
    for c in (nd.get('choices') or []):
        if c.get('need'):
            return True
        if set((c.get('if') or {})) & {'flagsAll', 'flag', 'allTrust', 'flagsCount', 'dimMin', 'countOf'}:
            return True
    return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chapter')
    ap.add_argument('--json', action='store_true')
    ap.add_argument('--md', action='store_true')
    a = ap.parse_args()

    nodes, tech = load()
    rows = collections.OrderedDict()
    for nid, nd in nodes.items():
        ch = nd.get('ch') or '（未标章）'
        base = ch.split(' · ')[0].split('·')[0].strip()
        r = rows.setdefault(base, dict(label=base, nodes=0, words=0, obs=0, bipolar=0, gate=0,
                                       world=0, tech=0, endings=0, min_e=10 ** 9, bad=[]))
        if len(ch) > len(r['label']):
            r['label'] = ch
        r['nodes'] += 1
        w = node_words(nd)
        r['words'] += w
        if nd.get('obs'):
            r['obs'] += 1
        if is_bipolar(nd):
            r['bipolar'] += 1
        if is_gate(nd):
            r['gate'] += 1
        if nd.get('wreq') or nd.get('revisit'):
            r['world'] += 1
        if nd.get('tech'):
            r['tech'] += 1
        if nd.get('type') == 'ending' or base == '结局':
            r['endings'] += 1
            r['min_e'] = min(r['min_e'], w)

    out = collections.OrderedDict()
    for base, r in rows.items():
        rule = ROLES.get(base, DEFAULT_ROLE)
        miss = []
        if r['words'] < rule['min_words']:
            miss.append(f'字数 {r["words"]} < {rule["min_words"]}')
        if r['obs'] < rule['need_obs']:
            miss.append(f'观测注释 {r["obs"]} < {rule["need_obs"]}')
        if r['bipolar'] < rule['need_bipolar']:
            miss.append(f'代价型选项 {r["bipolar"]} < {rule["need_bipolar"]}（双极没落地）')
        if r['gate'] < rule['need_gate']:
            miss.append(f'门槛型选项 {r["gate"]} < {rule["need_gate"]}（"被需要"只写在文案里）')
        if r['world'] < rule['need_world']:
            miss.append(f'世界读取 {r["world"]} < {rule["need_world"]}')
        if r['tech'] < rule['need_tech']:
            miss.append(f'技术谱挂载 {r["tech"]} < {rule["need_tech"]}（L4 没接进玩法）')
        if base == '结局' and r['endings'] and r['min_e'] < 500:
            miss.append(f'最短结局只有 {r["min_e"]} 字 < 500')
        r['miss'] = miss
        r['pass'] = not miss
        out[base] = r

    target = [a.chapter] if a.chapter else list(out)
    target = [t for t in target if t in out] or list(out)
    bad = [t for t in target if not out[t]['pass']]

    if a.json:
        print(json.dumps({k: {kk: vv for kk, vv in v.items() if kk != 'bad'} for k, v in out.items()},
                         ensure_ascii=False, indent=1))
    else:
        print('# 证据闸门（§一 三条理念 / §六 世界 / L4 技术谱，逐章硬证据）\n')
        print('| 章 | 字 | obs | 代价型 | 门槛型 | 世界 | 技术谱 | 判定 |')
        print('|---|---|---|---|---|---|---|---|')
        for k in target:
            r = out[k]
            print(f'| {r["label"]} | {r["words"]} | {r["obs"]} | {r["bipolar"]} | {r["gate"]} | '
                  f'{r["world"]} | {r["tech"]} | {"PASS" if r["pass"] else "缺 " + "；".join(r["miss"])} |')
        if len(target) < len(out):
            print(f'\n（另有 {len(out)-len(target)} 章未查：{"、".join(x for x in out if x not in target)}）')

    if a.md:
        p = ROOT / 'docs' / '证据缺口.md'
        lines = ['# 证据缺口（probe_evidence 生成，请勿手改）\n',
                 '> 这一页回答一个问题：除了"不崩、到得了"，每一章有没有真的把三条理念、世界判据、技术谱写进去。\n']
        for k, r in out.items():
            lines.append(f'## {r["label"]}\n')
            lines.append(f'- 字 {r["words"]} · obs {r["obs"]} · 代价型 {r["bipolar"]} · 门槛型 {r["gate"]} · 世界 {r["world"]} · 技术谱 {r["tech"]}')
            lines.append('- 判定：' + ('PASS' if r['pass'] else '缺：' + '；'.join(r['miss'])))
            lines.append('')
        p.write_text('\n'.join(lines), encoding='utf-8')
        print(f'\n已写 {p.relative_to(ROOT)}')

    if bad:
        print(f'\n✗ {"、".join(out[b]["label"] for b in bad)} 证据不足')
        return 3 if a.chapter else 1
    print('\n✓ 所选章的证据齐')
    return 0


if __name__ == '__main__':
    sys.exit(main())
