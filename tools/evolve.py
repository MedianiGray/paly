#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
evolve.py —— 把"向上"变成可计算的东西，而不是一句口号。

它做三件事：
  1. 量水位：从 src/story.part*.json 与 docs/ 里量出各指标，对照 tools/targets.json 的目标算达成率。
  2. 查年龄：技术映射表多久没回填了？超过 stale_days 就判"过期"，防止它变成死表。
  3. 抬门槛：任何指标一旦达标（--bump），当场把目标上调一档并写进『上调日志』，不让目标锁死。

输出：docs/水位.md（自动生成，每次都覆盖，除『上调日志』一节保留）
用法：
  python3 tools/evolve.py            # 只量、只写水位
  python3 tools/evolve.py --bump     # 达标项自动上调目标并记录
"""
import json, re, os, sys, glob, subprocess, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TGT = os.path.join(ROOT, 'tools', 'targets.json')
OUT = os.path.join(ROOT, 'docs', '水位.md')
MAP = os.path.join(ROOT, 'docs', '技术映射.md')

SKIP_KEYS = {'n', 'win', 'lose', 'ok', 'bad', 'e_ok', 'e_bad', 'char', 'sp', 'bg', 'ch', 'type', 'dim'}
NARRATIVE = ('t', 'n', 'c', 'ex', 'lines')


def load(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def story():
    nodes, endings, meta = {}, {}, {}
    for f in sorted(glob.glob(os.path.join(ROOT, 'src', 'story.part*.json'))):
        d = load(f)
        nodes.update(d.get('nodes') or {})
        endings.update(d.get('endings') or {})
        meta.update(d.get('meta') or {})
    return nodes, endings, meta


def count(s):
    return len(re.sub(r'\s+', '', s or ''))


def metrics():
    nodes, endings, meta = story()
    words = 0
    choices = cond = obs = echo = 0
    games = set()
    for k, v in nodes.items():
        for fld in NARRATIVE:
            val = v.get(fld)
            if isinstance(val, str):
                words += count(val)
            elif isinstance(val, list):
                for x in val:
                    if isinstance(x, str):
                        words += count(x)
        if v.get('obs'):
            obs += 1
        if v.get('echo'):
            echo += 1
        if v.get('game'):
            games.add(v['game'])
        for c in (v.get('choices') or []):
            choices += 1
            if c.get('if') or c.get('cond'):
                cond += 1
    # 世界层（去锚后的开放世界判据）
    wkeys, wrefs, revisits, crosses, recalls = set(), 0, 0, 0, 0
    for k, v in nodes.items():
        for holder in [v] + list(v.get('choices') or []):
            ws = holder.get('wset')
            if isinstance(ws, dict):
                wkeys.update(ws.keys())
        if v.get('wreq'):
            wrefs += 1
        if v.get('revisit') or v.get('type') == 'revisit':
            revisits += 1
        if v.get('cross'):
            crosses += 1
        recalls += len(v.get('recall') or [])
    return {
        'words': words, 'nodes': len(nodes), 'choices': choices, 'cond_choices': cond,
        'obs': obs, 'endings': len(endings), 'game_types': len(games),
        'mapping_rows': mapping_rows(),
        'world_keys': len(wkeys), 'world_refs': wrefs,
        'revisit_nodes': revisits, 'cross_events': crosses, 'recall_items': recalls,
    }, {'echo_nodes': echo, 'meta': meta}


def mapping_rows():
    if not os.path.exists(MAP):
        return 0
    txt = open(MAP, encoding='utf-8').read()
    return len(re.findall(r'^\|\s*\d+\s*\|', txt, flags=re.M))


def doc_age(path):
    """某份活文档最后一次被改动距今多少天（按 git 提交日期，最稳）。"""
    rel = os.path.relpath(path, ROOT)
    try:
        out = subprocess.check_output(['git', '-C', ROOT, 'log', '-1', '--format=%cs', '--', rel],
                                      stderr=subprocess.DEVNULL).decode().strip()
        if out:
            y, m, d = map(int, out.split('-'))
            last = datetime.date(y, m, d)
            return last, (datetime.date.today() - last).days
    except Exception:
        pass
    if os.path.exists(path):
        last = datetime.date.fromtimestamp(os.path.getmtime(path))
        return last, (datetime.date.today() - last).days
    return None, None


def mapping_age():
    return doc_age(MAP)


def last_commit():
    try:
        out = subprocess.check_output(['git', '-C', ROOT, 'log', '-1', '--format=%h %cs %s'],
                                      stderr=subprocess.DEVNULL).decode('utf-8', 'ignore').strip()
        return out
    except Exception:
        return '—'


def keep_log():
    """保留已有水位文件里的『上调日志』一节。"""
    if not os.path.exists(OUT):
        return []
    txt = open(OUT, encoding='utf-8').read()
    if '## 上调日志' not in txt:
        return []
    tail = txt.split('## 上调日志', 1)[1]
    return [l for l in tail.splitlines() if l.strip().startswith('-')]


def main():
    bump = '--bump' in sys.argv
    t = load(TGT)
    now, extra = metrics()
    rows, bumps = [], []
    lowest = None

    # 第一遍：达标先抬门槛（水位表要显示抬过之后的目标，不能自欺）
    if bump:
        for key, spec in t['targets'].items():
            cur = now.get(key)
            if cur is None or spec['target'] is None:
                continue
            if cur >= spec['target']:
                old = spec['target']
                new = old + int(spec.get('step', max(1, int(old * 0.25))))
                spec['target'] = new
                bumps.append(f"- {datetime.date.today()} 上调『{spec['label']}』：{old} → {new}{spec.get('unit','')}（当时实测 {cur}，已达标，门槛抬高）")

    # 第二遍：按当前目标算水位
    for key, spec in t['targets'].items():
        cur = now.get(key)
        if cur is None:
            continue
        tgt = spec['target']
        rate = cur / tgt if tgt else 0
        state = '✅ 达标' if cur >= tgt else ('⚠️ 过半' if rate >= 0.5 else '❌ 不足')
        rows.append((spec['label'], cur, tgt, rate, state, spec.get('unit', '')))
        if cur < tgt and (lowest is None or rate < lowest[3]):
            lowest = (spec['label'], cur, tgt, rate, state, spec.get('unit', ''))

    if bumps:
        t['updated'] = str(datetime.date.today())
        with open(TGT, 'w', encoding='utf-8') as f:
            json.dump(t, f, ensure_ascii=False, indent=2)
            f.write('\n')

    last_map, age = mapping_age()
    stale = t.get('stale_days', 90)
    map_state = '—' if age is None else ('✅ 新鲜' if age <= stale else '⚠️ 该回填了（已 %d 天）' % age)

    lines = []
    A = lines.append
    A('# 水位（自动生成，别手改正文）')
    A('')
    A('> 由 `tools/evolve.py` 生成；目标在 `tools/targets.json`，达标会自动抬门槛。')
    A('> 生成时间 %s　·　最近提交：%s' % (datetime.datetime.now().strftime('%Y-%m-%d %H:%M'), last_commit()))
    A('')
    A('**口径**：正文字数 = 叙述与对白（`t/n/c/ex/lines`，含短信行），不含选项提示与注释。'
      '早期记录的 6771 字是另一把尺子（含结局标题、漏算短信行），两者差 <8%，不影响"体量不足"这个结论。')
    A('')
    A('## 一、指标水位')
    A('')
    A('| 指标 | 现在 | 目标 | 达成率 | 状态 |')
    A('|---|---|---|---|---|')
    for label, cur, tgt, rate, state, unit in rows:
        A('| %s | %d%s | %d%s | %d%% | %s |' % (label, cur, unit, tgt, unit, round(rate * 100), state))
    A('')
    A('## 二、活文档体检（90 天不回填＝死表）')
    A('')
    A('| 活文档 | 最后改动 | 距今 | 状态 |')
    A('|---|---|---|---|')
    for rel in t.get('active_docs', ['docs/技术映射.md']):
        pth = os.path.join(ROOT, rel)
        last, dd = doc_age(pth)
        st = '—' if dd is None else ('✅ 新鲜' if dd <= stale else '⚠️ 该回填了')
        A('| `%s` | %s | %s | %s |' % (rel, last or '—', ('%d 天' % dd) if dd is not None else '—', st))
    A('| 跨周目回响节点 | — | %d 个 | 机制在位 |' % extra['echo_nodes'])
    A('')
    A('## 三、下一件该做的事')
    A('')
    if lowest:
        A('达成率最低：**%s**（%d/%d，%d%%）。按蓝图，先补这一项，别去动已经过线的部分。' %
          (lowest[0], lowest[1], lowest[2], round(lowest[3] * 100)))
    expired = []
    for rel in t.get('active_docs', []):
        last, dd = doc_age(os.path.join(ROOT, rel))
        if dd is not None and dd > stale:
            expired.append('%s（%d 天）' % (rel, dd))
    if expired:
        A('')
        A('而且这些活文档已经过期，超过 %d 天阈值，这一轮必须先联网核一遍再谈别的：%s' % (stale, '、'.join(expired)))
    A('')
    A('手写清单（`targets.json` 的 `manual`，脚本量不到、但同样要往上走）：')
    A('')
    A('| 项 | 现在 | 目标 | 说明 |')
    A('|---|---|---|---|')
    for k, v in (t.get('manual') or {}).items():
        A('| %s | %s | %s | %s |' % (v['label'], v['now'], v['target'], v.get('note', '')))
    A('')
    A('## 上调日志')
    A('')
    log = [l for l in keep_log() if '尚无上调' not in l] + bumps
    if log:
        for l in log:
            A(l)
    else:
        A('- 尚无上调：所有指标都还没到线。到线那天由 `evolve.py --bump` 自动写进来。')
    A('')

    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')

    print('\n'.join(lines[:40]))
    print('... written to', OUT)
    if bumps:
        print('BUMPED:', len(bumps))


if __name__ == '__main__':
    main()
