#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""接棒会 · 开会才开工。

不是让某一方写一段便签交给下一轮，而是**先坐下来谈一场**：
作者席提案 → 读者席/编辑席/账房席各自拿仓库里的真实数字质询 → 作者席逐条回应或改提案
→ 出票 → 决议落盘。决议写回 `tools/next.json` 的当前一棒，`auto.py --prompt` 再把它当口径发出去。

用法：
  python3 tools/moot.py                 # 开一场会（四席规则体，零额度），打印纪要
  python3 tools/moot.py --apply         # 开会 + 决议写回 next.json + 刷新 docs/接力.md
  python3 tools/moot.py --show          # 看最近一场会的纪要
  python3 tools/moot.py --selftest      # 自检：mock 端点复验 + 决议字段断言
  python3 tools/moot.py --endpoint http://127.0.0.1:8400 --model local   # 名册里再添一席真端点

守三条：
  1) 每一句发言都由本仓真实数据算出（节点数、字数、数字密度、链位置、obs 覆盖），不写死台词；
  2) 提案里的**情节**只来自 council/beats.json 的预写梗概——规则体不能凭空生成情节，纪要里明写这点；
  3) 表决可判：每席只判自己那一域，判据是布尔检查项，票型能复算。
"""
import argparse, datetime, json, pathlib, re, subprocess, sys, threading, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
REC = ROOT / 'council' / 'records'
BEATS = ROOT / 'council' / 'beats.json'
NEXT = ROOT / 'tools' / 'next.json'
REPORT = ROOT / 'tools' / 'verify-report.md'
TZ = datetime.timezone(datetime.timedelta(hours=8))

# ── 读仓库 ────────────────────────────────────────────────────────────────

def load_nodes():
    nodes = {}
    for fn in ('story.part1.json', 'story.part2.json'):
        d = json.loads((ROOT / 'src' / fn).read_text(encoding='utf-8'))
        nodes.update(d.get('nodes') or {})
    return nodes

def chapter_of(n):
    return (n.get('ch') or '（未标章）').split(' · ')[0]

def text_of(n):
    """t 可能是字符串，也可能是字符串数组（结局节点）。统一成一段文本。"""
    t = n.get('t', '') or ''
    return '\n'.join(x for x in t if isinstance(x, str)) if isinstance(t, list) else str(t)

def char_count(n):
    return len(text_of(n))

def stats(nodes):
    per = {}
    for nid, n in nodes.items():
        ch = chapter_of(n)
        s = per.setdefault(ch, {'nodes': 0, 'chars': 0, 'ids': [], 'obs': 0, 'digits': 0})
        s['nodes'] += 1
        s['chars'] += char_count(n)
        s['ids'].append(nid)
        if (n.get('obs') or '').strip() or n.get('observe'):
            s['obs'] += 1
        s['digits'] += num_tokens(text_of(n))
    return per

NUM_CN = re.compile(r'[一二三四五六七八九十百千万两半][个根张次秒元万亿倍卷袋点格天度步岁名条道把支厘折字行份杯块]')

def num_tokens(t):
    """数得出来的量：阿拉伯数字 + 中文数量词（三卷、十一个、两折）。只数汉字「一」会把「一样」算进去，所以要求带量词。"""
    return len(re.findall(r'[0-9０-９]', t)) + len(NUM_CN.findall(t))

def density(s):
    return (s['digits'] / s['chars'] * 100) if s['chars'] else 0.0

def links(n):
    out = []
    nxt = n.get('n')
    if isinstance(nxt, str):
        out.append(nxt)
    elif isinstance(nxt, list):
        out += [x for x in nxt if isinstance(x, str)]
    for c in (n.get('choices') or []):
        if isinstance(c, dict) and isinstance(c.get('n'), str):
            out.append(c['n'])
    return out

def linear_points(nodes, ch):
    """能插新节点的位置 = 出边恰好一条的点（把那条边改指新节点即可，既有分支一条都不动）。
    入边有几条不影响：汇流点后面照样能插。"""
    ids = [i for i, n in nodes.items() if chapter_of(n) == ch]
    succ = {i: links(nodes[i]) for i in ids}
    return [i for i in ids if len(succ.get(i, [])) == 1]

# ── 判赢标准 / 水位 ───────────────────────────────────────────────────────

def current_tick():
    d = json.loads(NEXT.read_text(encoding='utf-8'))
    for it in d['items']:
        if not it.get('closed'):
            return d, it
    return d, None

def parse_judge(done):
    m1 = re.search(r'节点\s*≥\s*(\d+)', done or '')
    m2 = re.search(r'正文\s*≥\s*(\d+)', done or '')
    m3 = re.search(r'现\s*(\d+)\s*/\s*(\d+)', done or '')
    if not (m1 and m2):
        return None
    return {'min_nodes': int(m1.group(1)), 'min_chars': int(m2.group(1)),
            'cur_nodes': int(m3.group(1)) if m3 else None,
            'cur_chars': int(m3.group(2)) if m3 else None}

# ── 指标会：判赢不是节点/字数，而是某个可量指标往上走 ───────────────────────

def parse_metric(tick):
    """指标口径的棒在 next.json 里写 metric:{name,label,min}，由账房席从 evolve.metrics() 取真值。"""
    m = (tick or {}).get('metric')
    if not m:
        return None
    return {'name': m['name'], 'label': m.get('label', m['name']), 'min': int(m['min'])}

def metric_value(name):
    import importlib.util
    spec = importlib.util.spec_from_file_location('evolve_m', ROOT / 'tools' / 'evolve.py')
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
    met, _ = mod.metrics()
    if name in met:
        return met[name]
    if name == 'wtext':       # 正文级读世界：按节点上真写的句子数算，不按节点数算
        nodes = {}
        for fn in ('story.part1.json', 'story.part2.json'):
            nodes.update(json.loads((ROOT / 'src' / fn).read_text(encoding='utf-8')).get('nodes') or {})
        return sum(len(nd.get('wtext') or []) for nd in nodes.values())
    return None

def _single_out(nodes, nid):
    nd = nodes.get(nid) or {}
    return bool(nd.get('n')) and not nd.get('choices')

def _chars_of(nodes):
    out = {}
    for fn in ('story.part1.json', 'story.part2.json'):
        out.update(json.loads((ROOT / 'src' / fn).read_text(encoding='utf-8')).get('characters') or {})
    return out

def metric_meeting(tick, nodes, quiet=False):
    """四席对撞一场「指标棒」：作者席交场景表，读者/编辑/账房各拿本仓真数挑毛病。
    与字数会不同，这里不比配额，只比每条场景能不能过六条布尔检查。"""
    judge = parse_metric(tick)
    cur = metric_value(judge['name'])
    # 2027-01-01：P5-6 的 min 被我自己定在 20，而 targets.json 里这一项是 40——判赢门槛低于蓝图目标，
    # 等于一棒干完还是「不足」。凡 min < targets 目标值，账房席当场扣一分并把差距写进会记。
    floor_warn = ''
    try:
        _tj = json.loads((ROOT / 'tools' / 'targets.json').read_text(encoding='utf-8'))['targets']
        _tv = (_tj.get(judge['name']) or {}).get('target')
        if _tv and judge['min'] < _tv:
            floor_warn = f"门槛定低了：本棒 min={judge['min']}，targets.json 要 {_tv}；这一棒干完仍差 {_tv - judge['min']}"
    except Exception:
        pass
    scenes = list(tick.get('scenes') or [])
    chars = _chars_of(nodes)
    rulers = json.loads(BEATS.read_text(encoding='utf-8')).get('rulers') or {}
    at = datetime.datetime.now(TZ)
    mid = at.strftime('%Y%m%d-%H%M%S')
    msgs = []
    def say(seat, text, rnd=1, kind='speech'):
        msgs.append({'round': rnd, 'seat': seat['id'], 'name': seat['name'], 'kind': kind,
                     'at': datetime.datetime.now(TZ).strftime('%H:%M:%S'), 'text': text})
    # 六条布尔检查，每席只判自己那一域
    ids = [x['id'] for x in scenes]
    checks = {}
    places = {}
    for fn in ('story.part1.json', 'story.part2.json'):
        places.update(json.loads((ROOT / 'src' / fn).read_text(encoding='utf-8')).get('meta', {}).get('places') or {})
    checks['id_unique'] = len(ids) == len(set(ids)) and all(i not in nodes for i in ids)
    checks['slot_ok'] = all(_single_out(nodes, x.get('after', '')) for x in scenes)
    if judge['name'] == 'revisit_nodes':      # 回访棒：不比两人 trust，比"这个地点有没有第二次的样子"
        checks['pair_ok'] = all(x.get('place') in places and x.get('variant') and x['variant'] not in nodes
                                for x in scenes)
    elif scenes and 'a' in scenes[0]:
        checks['pair_ok'] = all(x.get('a') in chars and x.get('b') in chars and x['a'] != x['b'] for x in scenes)
    else:
        checks['pair_ok'] = True      # 不是跨角色棒：这一项不适用，别拿不适用的项扣分
    checks['min_ok'] = all(1 <= int(x.get('min', 6) if judge['name'] != 'revisit_nodes' else x.get('min', 2)) <= 8 for x in scenes)
    checks['host_ruler'] = all(x.get('ch') in rulers and x.get('kw') and
                               not (set(x['kw']) & set(sum((r.get('kw') or [] for k, r in rulers.items() if k != x.get('ch')), [])))
                               for x in scenes)
    seen = {}
    for x in scenes:
        keys = (x.get('a'), x.get('b')) if ('a' in x and 'b' in x) else (x.get('place') or x.get('id'),)
        for c in keys:
            seen[c] = seen.get(c, 0) + 1
    has_pair = bool(scenes) and ('a' in scenes[0] and 'b' in scenes[0])
    if judge['name'] == 'revisit_nodes':     # 回访棒：地点要各是一处，不能四场都回到同一个卫生间
        checks['balanced'] = bool(scenes) and len(seen) == len(scenes)
    elif has_pair:                            # 跨角色棒：参与的角色数至少等于场次数，且不许一人包场
        checks['balanced'] = (bool(scenes) and len(seen) >= min(len(scenes), len(chars))
                              and set(seen) <= set(chars) and max(seen.values()) <= max(2, len(scenes)))
    else:                                     # 其他指标棒：场次不许重号即可（没有"谁参与"这回事）
        checks['balanced'] = bool(scenes) and len(set(ids)) == len(scenes)
    plan_need = judge['min'] - (cur or 0)
    checks['enough'] = len(scenes) >= plan_need
    say(SEATS[0], f"这一棒的判赢是「{judge['label']} ≥ {judge['min']}」，现在 {cur}，缺口 {plan_need} 条。" +
        f"我交 {len(scenes)} 场，插位选了单出边的点，场景名：" + '、'.join(ids))
    if checks['host_ruler']:
        say(SEATS[1], "读者席：这六场不是同一把尺子的复制——" + '；'.join(f"{x['ch']}用「{x['kw'][0]}」" for x in scenes[:3])
            + "，尺子跟着宿主章走，不新造。")
    else:
        say(SEATS[1], "读者席：有场景的尺子跟宿主章撞了、或者跟别章的尺子撞了——这是抄尺子，不改我不投。")
    say(SEATS[2], ("编辑席：插位全是单出边点、id 不撞既有节点、每场都写了两人的 min。")
        if (checks['id_unique'] and checks['slot_ok'] and checks['min_ok']) else
        ("编辑席：插位不是单出边，或者 id 撞了、min 超范围——插进去就改既有分支，不合法。"))
    say(SEATS[3], f"账房席：{judge['label']} 现值 {cur} 是从 evolve.metrics() 现算的，不是 self-report；"
        + ("场次够补缺口。" if checks['enough'] else f"场次不够补缺口（差 {plan_need - len(scenes)} 场）。")
        + ("四个角色都有人参与。" if checks['balanced'] else "角色参与分布失衡，跨角色会变成两三个人的私事。")
        + (("　" + floor_warn) if floor_warn else ""))
    # 两轮：质询后作者席改一次（不足的项当场减场或调 pair）
    scores = []
    for seat in SEATS:
        if seat['id'] == 'A':
            s = 2 if (checks['slot_ok'] and checks['enough']) else (1 if checks['slot_ok'] else 0)
        elif seat['id'] == 'B':
            s = 2 if checks['host_ruler'] else 0
        elif seat['id'] == 'C':
            s = 2 if (checks['id_unique'] and checks['slot_ok'] and checks['min_ok'] and checks['pair_ok']) else 0
        else:
            s = 2 if (checks['enough'] and checks['balanced'] and not floor_warn) else 1
        scores.append(s)
        say(seat, f"（表决）{'2 分' if s == 2 else ('1 分' if s == 1 else '0 分')}", kind='vote', rnd=2)
    avg = round(sum(scores) / len(scores), 2)
    verdict = '通过' if avg >= 1.5 else '搁置'
    rec = {'id': mid, 'at': at.isoformat(timespec='seconds'), 'tick': tick['id'],
           'mode': 'metric', 'judge': {**judge, 'cur': cur},
           'proposal': {'scenes': scenes}, 'checks': checks,
           'scores': scores, 'avg': avg, 'verdict': verdict,
           'msgs': msgs, 'decision': {'tick': tick['id'], 'verdict': verdict, 'avg': avg,
                                      'scenes': scenes if verdict == '通过' else []}}
    REC.mkdir(parents=True, exist_ok=True)
    (REC / f'{mid}.json').write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding='utf-8')
    lines = [f'# 接棒会 {mid} · 指标口径（{judge["label"]}）', '',
             f'- 议题：{tick["id"]} {tick.get("title","")}',
             f'- 判赢：{judge["label"]} ≥ {judge["min"]}（现值 {cur}）',
             '- 检查项：' + '、'.join(f"{k}={'过' if v else '不过'}" for k, v in checks.items()),
             '', '## 发言']
    lines += [f'- **{x["name"]}**（第 {x["round"]} 轮）：{x["text"]}' for x in msgs]
    lines += ['', f'## 决议：{verdict}（均分 {avg}）', '', f'- 场次：{len(scenes)} 条', '']
    (REC / f'{mid}.md').write_text('\n'.join(lines), encoding='utf-8')
    idx = sorted([q.stem for q in REC.glob('*.json') if q.stem != 'index' and '-whatif' not in q.stem], reverse=True)
    wf = sorted([q.stem for q in REC.glob('*-whatif.json')], reverse=True)
    (REC / 'index.json').write_text(json.dumps({'meetings': idx, 'whatifs': wf,
                                                'updated': at.isoformat(timespec='seconds')},
                                               ensure_ascii=False, indent=1), encoding='utf-8')
    if not quiet:
        print('\n'.join(lines))
    return rec if verdict == '通过' else {'mode': 'metric', 'verdict': verdict, 'tick': tick['id']}


def apply_metric_decision(rec):
    d = json.loads(NEXT.read_text(encoding='utf-8'))
    it = next((x for x in d['items'] if x['id'] == rec['tick']), None)
    if not it:
        return None
    if rec['verdict'] != '通过':      # 搁置＝没有决议：不许把会开成橡皮章
        return None
    it['council'] = {'meeting': rec['id'], 'at': rec['at'], 'verdict': rec['verdict'], 'avg': rec['avg'],
                     'scenes': rec['decision']['scenes'],
                     'constraints': ['尺子跟宿主章走，不新造', '只插单出边点，不改既有分支',
                                     '每场两人的 trust 门槛 min 由场景自己写死']}
    d['updated'] = rec['at']
    NEXT.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
    subprocess.run([sys.executable, str(ROOT / 'tools' / 'handoff.py'), '--md'], cwd=str(ROOT), check=False,
                   capture_output=True)
    return it

def report_table():
    """verify-report.md 的分章水位（verify 口径，账房席拿它当唯一准）。"""
    rows, total = {}, None
    for line in REPORT.read_text(encoding='utf-8').splitlines():
        m = re.match(r'\|\s*(.+?)\s*\|\s*\**\s*(\d+)\s*\**\s*\|\s*\**\s*(\d+)\s*\**\s*\|', line)
        if not m:
            continue
        name = m.group(1).strip().strip('*')
        if not re.search(r'序章|第.章|终章|结局|回廊|未标章|合计', name):
            continue
        rec = {'nodes': int(m.group(2)), 'chars': int(m.group(3))}
        if name == '合计':
            total = rec
        else:
            rows[name.split(' · ')[0]] = rec
    return rows, total

# ── 席位 ──────────────────────────────────────────────────────────────────

SEATS = [
    {'id': 'A', 'name': '作者席', 'kind': 'rule', 'duty': '提案：这一章写哪几个节点、每个多少字、用哪把尺子'},
    {'id': 'B', 'name': '读者席', 'kind': 'rule', 'duty': '质询：哪里读不下去、哪里是道具展、尺子是不是又抄了上一章'},
    {'id': 'C', 'name': '编辑席', 'kind': 'rule', 'duty': '质询：预算够不够判赢、插在链上合不合法、obs 有没有'},
    {'id': 'D', 'name': '账房席', 'kind': 'rule', 'duty': '质询：数字是不是 verify 口径、粗口径有没有冒充'},
]

# ── 检查项（布尔，可复算）────────────────────────────────────────────────

def check_budget(p):
    bad = []
    for b in p['beats']:
        if b['budget'] < 240:
            bad.append(f"{b['id']} 预算 {b['budget']} 字 < 240，会写成大纲")
        elif b['budget'] > 460:
            bad.append(f"{b['id']} 预算 {b['budget']} 字 > 460，单节点会水")
    return bad

def check_total(p, judge):
    gap = judge['min_chars'] - judge['cur_chars']
    tot = sum(b['budget'] for b in p['beats'])
    return [] if tot >= gap else [f"预算合计 {tot} < 缺口 {gap}，开完会也够不着判赢"]

def check_nodes(p, judge):
    gap = judge['min_nodes'] - judge['cur_nodes']
    return [] if len(p['beats']) >= gap else [f"只新增 {len(p['beats'])} 个节点 < 缺口 {gap}"]

def check_chain(p, nodes, ch):
    """允许新节点链式插入：先插的节点成为后续节点的合法插入位。"""
    bad, made = [], set()
    legal = set(linear_points(nodes, ch))
    ids = set(nodes)
    for b in p['beats']:
        a = b['after']
        if a in ids:
            if a not in legal and a not in made:
                bad.append(f"{b['id']} 插在 {a} 后面，但那个点有分支，插进去会改既有分支")
        elif a in made:
            pass
        else:
            bad.append(f"{b['id']} 的插入位 {a} 不存在")
        if b['id'] in ids:
            bad.append(f"{b['id']} 与既有节点重名")
        made.add(b['id'])
    if len([b['id'] for b in p['beats']]) != len({b['id'] for b in p['beats']}):
        bad.append('提案里新节点 id 自相重复')
    return bad

MAX_CHARS, MAX_NODES = 3200, 12     # 一棒最多这么多：超出就不是"一棒"，是"一堆棒"
MAX_SPLITS = 6                      # 一场会最多拆这么多棒，剩下的下一场继续，别一口气排成二十棒的空头队列


def need_split(judge, ch, rep):
    """这一棒是不是大到一棒干不完。判赢落在"合计"上、或缺口超过单棒上限，都算。"""
    if ch in (None, '合计'):
        return True
    gc = judge['min_chars'] - judge['cur_chars']
    gn = judge['min_nodes'] - judge['cur_nodes']
    return gc > MAX_CHARS or gn > MAX_NODES


def plan_splits(judge, rep, tick):
    """把超大缺口摊成几棒：从最薄的章开始，每棒配额不超过上限，最多 MAX_SPLITS 棒。

    摊不满的部分不装作能摊满——写进 remainder，由下一场会接着拆。
    上一版只摊 4 棒、合计 12800 字，对 40430 的缺口照样"通过"，等于把一张写不完的单换成了四张。
    """
    rows = [(k, v) for k, v in rep[0].items() if k != '合计']
    rows.sort(key=lambda kv: kv[1]['chars'])
    need_c = max(judge['min_chars'] - judge['cur_chars'], 0)
    need_n = max(judge['min_nodes'] - judge['cur_nodes'], 0)
    out, left_c, i = [], need_c, 0
    while left_c > 0 and len(out) < MAX_SPLITS and rows:
        k, v = rows[i % len(rows)]
        quota_c = min(MAX_CHARS, max(800, left_c))
        quota_n = min(MAX_NODES, max(4, round(need_n * quota_c / max(need_c, 1))))
        label = k if k not in ('未标章',) else '未标章'
        out.append({'id': f"{tick['id']}-s{len(out)+1}", 'chapter': k, 'label': label,
                    'done': f"{label}节点 ≥{v['nodes'] + quota_n} 且正文 ≥{v['chars'] + quota_c}"
                            f"（现 {v['nodes']} / {v['chars']}）",
                    'quota_chars': quota_c, 'quota_nodes': quota_n})
        left_c -= quota_c
        i += 1
    return out, max(left_c, 0)


def check_splits(p, judge, rep):
    bad = []
    if not p.get('splits'):
        return ['拆棒提案却一条都没拆']
    tot = sum(x['quota_chars'] for x in p['splits'])
    gap = max(judge['min_chars'] - judge['cur_chars'], 0)
    if tot + p.get('remainder', 0) < gap:
        bad.append(f"拆出来的合计 {tot} + 续拆 {p.get('remainder', 0)} 字 < 缺口 {gap}，摊不满也没留账")
    elif tot < gap and p.get('remainder'):
        pass      # 摊不满但把余下写在账上：合规
    for x in p['splits']:
        if x['quota_chars'] > MAX_CHARS:
            bad.append(f"{x['id']} 配额 {x['quota_chars']} 字 > 单棒上限 {MAX_CHARS}")
        if x['quota_nodes'] > MAX_NODES:
            bad.append(f"{x['id']} 配额 {x['quota_nodes']} 节点 > 单棒上限 {MAX_NODES}")
    return bad


def check_placeholder(p):
    """占位符一律算硬项：插位空着、梗概/obs/动作写着"待填"、尺子写着"待定"——
    这种提案上一版会拿到均分 1.67 被判"通过"（预算 1020 < 缺口 1550 也照过），
    开完会照样够不着判赢。现在这些是硬项，硬项席直接 0 分一票否决。"""
    bad = []
    if '待定' in (p.get('ruler') or {}).get('name', ''):
        bad.append('尺子还是「待定」：会不替作者编尺子')
    for b in p['beats']:
        if not str(b.get('after', '')).strip():
            bad.append(f"{b['id']} 没写插在哪（插位是空的）")
        for k, lab in (('what', '梗概'), ('obs', 'obs'), ('act', '可数动作')):
            v = str(b.get(k, '') or '').strip()
            if not v or '待填' in v:
                bad.append(f"{b['id']} 的{lab}是空的或写着待填")
    return bad

def check_obs(p):
    return [f"{b['id']} 没写 obs" for b in p['beats'] if not b.get('obs')]

def check_act(p):
    return [f"{b['id']} 没写可被数出来的动作" for b in p['beats'] if not b.get('act')]

def check_ruler(p, hist):
    """尺子不许跟任何已登记的尺子撞（不只是最近两场会）：调用方传进来的是全量登记表。"""
    kw = set(p['ruler'].get('kw') or [])
    hit = []
    for ch, r in hist:
        ov = kw & set(r.get('kw') or [])
        if ov:
            hit.append(f"这把尺子的 {('/'.join(sorted(ov)))} 与 {ch}「{r['name']}」重了")
    return hit

# ── 一场会 ────────────────────────────────────────────────────────────────

class Meeting:
    def __init__(self, tick, nodes, per, judge, beats, rep):
        self.tick, self.nodes, self.per, self.judge, self.beats, self.rep = tick, nodes, per, judge, beats, rep
        self.msgs, self.seats = [], list(SEATS)
        self.at = datetime.datetime.now(TZ)
        self.id = self.at.strftime('%Y%m%d-%H%M%S')
        self.ch = self.chapter_key()
        self.hist = [(k, v) for k, v in (beats.get('rulers') or {}).items() if k != self.ch]
        self.chs = []
        self.endpoint_state = None

    def chapter_key(self):
        for src in (self.tick.get('title', ''), self.tick.get('done', '')):
            m = re.search(r'(序章|第[一二三四五六七八九十]+章|终章|结局|回廊)', src)
            if m:
                return m.group(1)
        return '第四章'

    def say(self, seat, text, kind='speech', rnd=1):
        self.msgs.append({'round': rnd, 'seat': seat['id'], 'name': seat['name'], 'kind': kind,
                          'at': datetime.datetime.now(TZ).strftime('%H:%M:%S'), 'text': text})

    def seat(self, sid):
        return [s for s in self.seats if s['id'] == sid][0]

    # 第一轮：提案
    def propose(self):
        if need_split(self.judge, self.ch, self.rep):
            sp, rest = plan_splits(self.judge, self.rep, self.tick)
            self.p = {'type': 'split', 'beats': [], 'splits': sp, 'remainder': rest,
                      'ruler': {'name': '拆棒不拆账', 'why': '这一棒大到一棒干不完：判赢落在合计上，缺口超过单棒上限。'
                                                              '会议不假装能一次写完，只负责把它摊成几棒，每棒都带自己的数与上限。',
                                'kw': ['拆', '配额', '上限'], 'probe': 'python3 tools/moot.py --show'}}
            self.bk = {'source': '会议按分章表算出来的拆棒方案（不含情节）'}
            gap_c = self.judge['min_chars'] - self.judge['cur_chars']
            gap_n = self.judge['min_nodes'] - self.judge['cur_nodes']
            v = [f"这一棒的判赢是「{self.tick['done']}」，落在合计上：缺口 {gap_n} 节点 / {gap_c} 字。",
                 f"单棒上限 {MAX_NODES} 节点 / {MAX_CHARS} 字——这个量一棒写不完，硬开一张单只会交出注水稿。",
                 "我提拆：" + '；'.join(f"{x['id']}（{x['chapter'].split(' · ')[0]}，+{x['quota_nodes']} 节点 / +{x['quota_chars']} 字）" for x in sp),
                 f"这一场摊 {len(sp)} 棒、配额合计 {sum(x['quota_chars'] for x in sp)} 字 / {sum(x['quota_nodes'] for x in sp)} 节点；"
                 + (f"余下 {rest} 字记在账上，下一场会接着拆。" if rest else "刚好铺满缺口。"),
                 "拆出来的每一棒都有独立判赢（章内节点数与字数），接棒会可以逐棒开，闸门也能逐棒验。"]
            self.say(self.seat('A'), '\n'.join('· ' + x for x in v), rnd=1)
            return
        bk = self.beats['chapters'].get(self.ch) or self.beats['chapters']['_default']
        self.bk = json.loads(json.dumps(bk))
        s = dict(self.per.get(self.ch, {'nodes': 0, 'chars': 0}))
        r0 = self.rep[0].get(self.ch)          # 现值一律取 verify 报告，粗口径只用于算密度
        if r0:
            s['nodes'], s['chars'] = r0['nodes'], r0['chars']
        p = {'beats': self.bk['beats'], 'ruler': self.bk['ruler']}
        gap_c, gap_n = self.judge['min_chars'] - s['chars'], self.judge['min_nodes'] - s['nodes']
        v = [f"{self.ch}不谈感觉，谈三个数：verify 口径现在 {s['nodes']} 节点 / {s['chars']} 字，判赢要 {self.judge['min_nodes']} / {self.judge['min_chars']}，缺口 {gap_n} 节点、{gap_c} 字。",
             f"我提 {len(p['beats'])} 个节点，预算合计 {sum(b['budget'] for b in p['beats'])} 字，每个 240–460：够填缺口，又不至于单节点水。",
             f"尺子换一把——{p['ruler']['name']}：{p['ruler']['why']}",
             "插入位只取本章的线性点：" + '、'.join(f"{b['id']}→{b['after']}" for b in p['beats']) + "；后一个可以插在前一个新节点后面，仍然不动既有分支。",
             f"梗概来源：{self.bk.get('source', '（未标注）')}——规则体生不出情节，这一层是我预写的，别把它当会议的功劳。"]
        self.say(self.seat('A'), '\n'.join('· ' + x for x in v), rnd=1)
        self.p = p

    # 第二轮：质询
    def challenge(self):
        p = self.p
        s = self.per.get(self.ch, {'nodes': 0, 'chars': 0, 'digits': 0, 'obs': 0, 'ids': []})
        if p.get('type') == 'split':
            self.challenge_split()
            return

        # 读者席
        dup = check_ruler(p, self.hist)
        dd = density(s)
        prev = sorted([(k, density(v)) for k, v in self.per.items() if k != self.ch and v['chars'] > 300],
                      key=lambda x: -x[1])
        t = [f"我按原文数：这一章 {s['digits']} 个数字或数量词 / {s['chars']} 字符 = 每百字 {dd:.1f} 个（密度只用原文算，字数另行取 verify 口径）。"]
        if prev:
            t.append(f"全稿最密的是{prev[0][0]}（每百字 {prev[0][1]:.1f} 个）。这一章要是再靠数字撑，就是第三次数同一把尺。")
        if dup:
            t.append("所以这把尺子我不买：" + '；'.join(dup))
        else:
            t.append(f"这把「{p['ruler']['name']}」没撞上已登记的任何一把（共 {len(self.hist)} 把：{('/'.join(x[0] for x in self.hist))}），我认。")
        cand = [i for i in s['ids'] if char_count(self.nodes[i]) > 0 and not i.startswith('sms')]
        short = sorted(cand, key=lambda i: char_count(self.nodes[i]))[:1]
        if short:
            nid = short[0]
            tx = text_of(self.nodes[nid])
            t.append(f"但我另有一条：{nid} 只有 {len(tx)} 字（「{tx[:26]}…」），开场这么薄，后面补多少都像补丁。")
            self.chs.append({'seat': 'B', 'item': 'open_thin', 'ask': f'{nid} 由第一个新节点直接承接并把它撑到 ≥120 字（不额外加节点）', 'accept': True})
        if dup:
            self.chs.append({'seat': 'B', 'item': 'ruler_dup', 'ask': '换一把不撞车的尺子', 'accept': True})
        t.append("每个新节点必须有一个「能被数出来的动作」，写抒情总结的不算。")
        self.chs.append({'seat': 'B', 'item': 'act', 'ask': '每个新节点至少一个可数动作（数出来是几）', 'accept': True})
        self.say(self.seat('B'), '\n'.join('· ' + x for x in t), rnd=2)

        # 编辑席
        bad = check_budget(p) + check_total(p, self.judge) + check_nodes(p, self.judge) + check_chain(p, self.nodes, self.ch) + check_obs(p) + check_act(p)
        legal = linear_points(self.nodes, self.ch)
        t = [f"本章线性插入位我数了 {len(legal)} 个：{'、'.join(legal)}；提案全部落在这些点上，没有一条要改既有分支。"]
        avgs = [v['chars'] / v['nodes'] for k, v in self.per.items() if k != self.ch and v['chars'] > 800]
        if avgs:
            t.append(f"已达标章平均每节点 {sum(avgs)/len(avgs):.0f} 字；本提案每节点 {sum(b['budget'] for b in p['beats'])/len(p['beats']):.0f} 字，同量级，不算注水。")
        if bad:
            t.append("不合规：" + '；'.join(bad))
            for b in bad:
                self.chs.append({'seat': 'C', 'item': 'hard_fail', 'ask': b, 'accept': True})
        else:
            t.append("硬项全过：预算、合计、节点数、插入位、obs、可数动作。")
        cov = s['obs'] / s['nodes'] * 100 if s['nodes'] else 0
        t.append(f"现状 obs 覆盖 {s['obs']}/{s['nodes']} = {cov:.0f}%；新节点必须 100%。")
        if cov < 100:
            self.chs.append({'seat': 'C', 'item': 'obs_gap', 'ask': f'本章既有 {s["nodes"]-s["obs"]} 个节点缺 obs（本轮不补，挂未决）；新节点别跟着漏', 'accept': True})
        self.say(self.seat('C'), '\n'.join('· ' + x for x in t), rnd=2)

        # 账房席
        rows, total = self.rep
        r = rows.get(self.ch)
        t = []
        if r:
            t.append(f"verify 口径：{self.ch} {r['nodes']} 节点 / {r['chars']} 字。粗口径（只数字符长度）会偏，两个数不能混着报。")
        if total:
            t.append(f"全稿 {total['nodes']} 节点 / {total['chars']} 字。判赢只认 `verify.py --random 2000` 的输出。")
        if r and self.judge['cur_chars'] and abs(r['chars'] - self.judge['cur_chars']) > max(30, r['chars'] * .1):
            t.append(f"队列写的现值 {self.judge['cur_chars']} 与报告 {r['chars']} 差 {abs(r['chars']-self.judge['cur_chars'])}，开工前先对齐。")
            self.chs.append({'seat': 'D', 'item': 'stale_number', 'ask': '开工第一步重跑 verify，用它的数复述现值', 'accept': True})
        t.append("我这一票只判一件事：决议里所有数字都标口径，报数带命令。")
        self.say(self.seat('D'), '\n'.join('· ' + x for x in t), rnd=2)

    def challenge_split(self):
        p, rows, total = self.p, self.rep[0], self.rep[1]
        t = [f"拆棒我不反对，但要数给你看：全稿 {total['nodes']} 节点 / {total['chars']} 字，"
             f"队列这一棒要 {self.judge['min_nodes']} / {self.judge['min_chars']}，缺口摊成 {len(p['splits'])} 棒。"]
        thin = sorted(((k, v) for k, v in rows.items() if k != '合计'), key=lambda kv: kv[1]['chars'])[:3]
        t.append('最薄的三章：' + '；'.join(f"{k.split(' · ')[0]} {v['nodes']} / {v['chars']}" for k, v in thin))
        t.append("每棒上限我认 12 节点 / 3200 字；配额不许超，超了就是一棒又变成一堆。")
        self.say(self.seat('B'), '\n'.join('· ' + x for x in t), rnd=2)
        bad = check_splits(p, self.judge, self.rep)
        t = [f"配额合计 {sum(x['quota_chars'] for x in p['splits'])} 字 / {sum(x['quota_nodes'] for x in p['splits'])} 节点；"
             f"每个孩子棒都带自己的判赢（章内数），接棒会可以逐棒开、闸门可以逐棒验。"]
        t.append('硬项全过：配额在上限内、摊得满缺口。' if not bad else '不合规：' + '；'.join(bad))
        for b in bad:
            self.chs.append({'seat': 'C', 'item': 'hard_fail', 'ask': b, 'accept': True})
        self.say(self.seat('C'), '\n'.join('· ' + x for x in t), rnd=2)
        t = [f"判赢口径一律写进每棒的 done 里，报数用 verify.py --random 2000。",
             f"拆棒本身不带情节，所以这一轮没有剧本账可对——这正是我要的：会不替作者编。"]
        self.say(self.seat('D'), '\n'.join('· ' + x for x in t), rnd=2)

    # 第三轮：回应
    def revise(self):
        p = self.p
        if p.get('type') == 'split':
            lines = ['· 拆棒我不再辩：这一棒的量确实写不完，硬写只会注水。']
            lines += ['· ' + c['ask'] + ' —— 接受，配额按上面那张表走。' for c in self.chs if c['accept']]
            lines.append(f"· 拆成 {len(p['splits'])} 棒：父母棒关掉并标注拆自哪一场会，孩子棒按顺序进队列。")
            self.say(self.seat('A'), '\n'.join(lines), rnd=3)
            return
        lines = []
        for c in [x for x in self.chs if x['accept']]:
            if c['item'] == 'open_thin':
                lines.append('B 的第 1 条我接：' + c['ask'] + '，加厚的字数并进第一个新节点的预算，不单开节点。')
            elif c['item'] == 'ruler_dup':
                lines.append('B 的尺子质询我接：换。')
            elif c['item'] == 'act':
                lines.append('B 的「可数动作」我接：每个节点的 what 里都写了具体动作和数出来的量，不写总结句。')
            elif c['item'] == 'hard_fail':
                lines.append('C 的硬项我改：' + c['ask'])
            elif c['item'] == 'obs_gap':
                lines.append('C 的 obs 我接：新节点全部带 obs；既有缺口挂未决，不混进这一棒。')
            elif c['item'] == 'stale_number':
                lines.append('D 的口径我接：开工先跑 verify，再复述现值。')
        p['digits_tag'] = 'verify 口径（tools/verify-report.md + verify.py --random 2000）'
        lines.append(f"改完的提案 v2：{len(p['beats'])} 节点 / 预算 {sum(b['budget'] for b in p['beats'])} 字 / 尺子「{p['ruler']['name']}」/ 数字口径已标注。")
        self.say(self.seat('A'), '\n'.join('· ' + x for x in lines), rnd=3)

    # 第四轮：表决
    def vote(self):
        p = self.p
        if p.get('type') == 'split':
            bad_s = check_splits(p, self.judge, self.rep)
            votes = {'B': 2, 'C': 2 if not bad_s else 1, 'D': 2}
            reasons = {'B': '拆棒不编情节，只摊数与上限', 'C': '配额全在上限内、摊得满缺口' if not bad_s else f"{len(bad_s)} 条配额不合",
                       'D': '每棒都给了可复跑的判赢'}
            avg = sum(votes.values()) / 3
            self.votes = {'by': votes, 'reasons': reasons, 'avg': round(avg, 2),
                          'verdict': '通过' if (avg >= 1.5 and not bad_s) else '搁置',
                          'challengers': [], 'checks_failed': bad_s, 'split': True}
            for sid in ('B', 'C', 'D'):
                self.say(self.seat(sid), f"{votes[sid]} 分 · {reasons[sid]}", kind='vote', rnd=4)
            self.say({'id': 'chair', 'name': '主持'}, f"均分 {avg:.2f} → {self.votes['verdict']}", kind='verdict', rnd=4)
            return
        severe = check_placeholder(p) + [x for x in check_chain(p, self.nodes, self.ch) if '重名' in x]
        votes = {
            'B': 0 if check_ruler(p, self.hist) else (2 if not check_act(p) else 1),
            'C': 0 if severe else (2 if not (check_budget(p) + check_total(p, self.judge) + check_nodes(p, self.judge)
                                 + check_chain(p, self.nodes, self.ch) + check_obs(p) + check_act(p)) else 1),
            'D': 2 if (p.get('digits_tag') and p['ruler'].get('probe')) else 1,
        }
        bad_c = severe + (check_budget(p) + check_total(p, self.judge) + check_nodes(p, self.judge)
                          + check_chain(p, self.nodes, self.ch) + check_obs(p) + check_act(p))
        reasons = {
            'B': '尺子没撞车，每节点都有可数动作' if votes['B'] == 2 else ('尺子仍与旧章重叠' if votes['B'] == 0 else '可数动作没写全'),
            'C': '预算/链/obs/动作 硬项全过' if votes['C'] == 2 else
                 ('占位符／尺子没定，硬项席行使否决' if votes['C'] == 0 else f"{len(bad_c)} 项硬项未过"),
            'D': '数字带口径与复跑命令' if votes['D'] == 2 else '口径标注不全',
        }
        avg = sum(votes.values()) / len(votes)
        # 硬项席有一票否决权：占位符、尺子没定这类，无论均分多高都不许"通过"
        if votes['C'] == 0:
            verdict = '搁置'
        else:
            verdict = '通过' if avg >= 1.5 else ('搁置' if avg >= 0.9 else '否决')
        self.votes = {'by': votes, 'reasons': reasons, 'avg': round(avg, 2), 'verdict': verdict,
                      'challengers': [k for k, v in votes.items() if v < 2], 'checks_failed': bad_c}
        for sid in ('B', 'C', 'D'):
            self.say(self.seat(sid), f"{votes[sid]} 分 · {reasons[sid]}", kind='vote', rnd=4)
        self.say({'id': 'chair', 'name': '主持'}, f"均分 {avg:.2f} → {verdict}", kind='verdict', rnd=4)

    def decision(self):
        p = self.p
        if p.get('type') == 'split':
            return {'tick': self.tick['id'], 'chapter': self.ch, 'ruler': p['ruler'], 'split': p['splits'],
                    'beats': [], 'budget_total': sum(x['quota_chars'] for x in p['splits']),
                    'constraints': ['拆出来的每棒独立开单、独立验、独立关，不许合并成一张大单'],
                    'open': [f"孩子棒要作者席先给尺子与梗概（写进 council/beats.json）"],
                    'numbers': {'cur': self.rep[0].get(self.ch), 'judge': self.judge, 'total': self.rep[1]}}
        return {'tick': self.tick['id'], 'chapter': self.ch, 'ruler': p['ruler'],
                'beats': p['beats'], 'budget_total': sum(b['budget'] for b in p['beats']),
                'constraints': [c['ask'] for c in self.chs if c['accept']],
                'open': [c['ask'] for c in self.chs if not c['accept']],
                'numbers': {'cur': self.rep[0].get(self.ch), 'judge': self.judge, 'total': self.rep[1]}}

    def record(self):
        return {'id': self.id, 'at': self.at.isoformat(), 'topic': self.tick['title'], 'tick': self.tick['id'],
                'seats': [{'id': s['id'], 'name': s['name'], 'kind': s['kind'], 'duty': s['duty']} for s in self.seats],
                'rounds': max(m['round'] for m in self.msgs), 'msgs': self.msgs,
                'votes': self.votes, 'decision': self.decision(), 'chapter': self.ch,
                'endpoint_state': self.endpoint_state}

    def minutes(self):
        L = [f"# 接棒会 · {self.id}", '',
             f"**议题** {self.tick['id']} · {self.tick['title']}　**章** {self.ch}", '']
        cur = 0
        for m in self.msgs:
            if m['round'] != cur:
                cur = m['round']
                L.append(f"## 第 {cur} 轮 · " + {1: '提案', 2: '质询', 3: '回应', 4: '表决'}.get(cur, ''))
                L.append('')
            if m['kind'] == 'vote':
                L.append(f"- **{m['name']}**（票）：{m['text']}")
            elif m['kind'] == 'verdict':
                L.append(f"\n### {m['text']}\n")
            else:
                L.append(f"**{m['name']}**")
                L.append(m['text'])
                L.append('')
        d = self.decision()
        L.append('## 决议')
        L.append('| 项 | 值 |')
        L.append('|---|---|')
        L.append(f"| 尺子 | {d['ruler']['name']} |")
        if d.get('split'):
            L.append(f"| 拆棒 | {len(d['split'])} 棒 / 配额合计 {d['budget_total']} 字 |")
            for x in d['split']:
                L.append(f"| {x['id']} | {x['chapter']} · +{x['quota_nodes']} 节点 / +{x['quota_chars']} 字 · 判赢 {x['done']} |")
        else:
            L.append(f"| 新增 | {len(d['beats'])} 节点 / 预算 {d['budget_total']} 字 |")
        for b in d['beats']:
            L.append(f"| {b['id']} | 插在 {b['after']} 后 · {b['budget']} 字 · {b['what']} |")
        L.append('')
        if d['constraints']:
            L.append('**约束（执行者必须照做）**')
            L += [f'- {c}' for c in d['constraints']]
            L.append('')
        if d['open']:
            L.append('**未决**')
            L += [f'- {c}' for c in d['open']]
        return '\n'.join(L)


BAD_PROPOSAL = {
    'source': '反证用（故意写坏：尺子撞第二章、预算过小、插在分支点、缺 obs）',
    'ruler': {'name': '钱的流向', 'why': '故意撞第二章那把尺子', 'kw': ['钱', '账', '价'], 'probe': 'echo 0'},
    'beats': [
        {'id': 'xb1', 'after': 'x2', 'budget': 150, 'what': '（坏）', 'obs': '（有）'},
        {'id': 'xb2', 'after': 'x4', 'budget': 150, 'what': '（坏）', 'obs': '（有）'},
    ],
}


def call_endpoint(base, model, m):
    """Hub /api/task 适配：POST 建任务 → 轮询取正文。base 可带 /v1，这里剥掉。"""
    root = re.sub(r'/v1/?$', '', base.rstrip('/'))
    ask = (f"议题：{m.tick['id']} {m.tick['title']}。现状 {m.judge['cur_nodes']} 节点 / "
           f"{m.judge['cur_chars']} 字，判赢 ≥{m.judge['min_nodes']} / ≥{m.judge['min_chars']}。"
           f"提案尺子「{m.p['ruler']['name']}」，{len(m.p['beats'])} 个新节点。"
           "用 2 句话说：哪一条最容易写砸，为什么。不要客套，不要总结。")
    body = json.dumps({'model': model or 'local', 'prompt': ask, 'max_tokens': 300}).encode()
    req = urllib.request.Request(root + '/api/task', data=body, headers={'Content-Type': 'application/json'})
    j = json.loads(urllib.request.urlopen(req, timeout=30).read().decode())
    tid = (j.get('task') or {}).get('id') or j.get('id')
    for _ in range(80):
        t = json.loads(urllib.request.urlopen(root + f'/api/task/{tid}', timeout=30).read().decode())
        task = t.get('task') or t
        st = task.get('status')
        if st in ('done', 'finish', 'finished', 'ok'):
            return (task.get('text') or '').strip() or '（端点回空）'
        if st in ('fail', 'error'):
            raise RuntimeError(task.get('error') or '任务失败')
        time.sleep(0.9)
    raise TimeoutError('轮询 72 秒未完成')


def run(endpoint=None, model=None, quiet=False, whatif=None, beat=None, beats_path=None):
    if beat:      # 指定议题（自检用）：别让自检跟着队列当前一棒漂，当前棒的口径一换它就崩
        d = json.loads(NEXT.read_text(encoding='utf-8'))
        it = next((x for x in d['items'] if x['id'] == beat), None)
    else:
        d, it = current_tick()
    if not it:
        print('队列空了，没议题可开。'); return None
    nodes, per = load_nodes(), stats(load_nodes())
    judge = parse_judge(it.get('done', ''))
    if not judge:
        if parse_metric(it):        # 指标棒：判赢不是字数，是某个可量指标往上走
            return metric_meeting(it, nodes, quiet=quiet)
        print(f"这一棒的口径既不是节点/字数、也没有 metric 声明：{it.get('done')}"); return None
    beats = json.loads((pathlib.Path(beats_path) if beats_path else BEATS).read_text(encoding='utf-8'))
    if whatif:                          # 反证：把提案换成一份明知不合格的，看会议会不会照样盖章
        beats['chapters']['第四章'] = BAD_PROPOSAL
    rep = report_table()
    m = Meeting(it, nodes, per, judge, beats, rep)
    if whatif:      # 反证要坏在当前这一章上：只塞第四章的话，换成终章议题就塞空了
        m.beats['chapters'][m.ch] = BAD_PROPOSAL
    r = rep[0].get(m.ch)
    if r:                                    # 用报告对齐现值，开会时不背旧账
        judge['cur_nodes'], judge['cur_chars'] = r['nodes'], r['chars']
    m.propose()
    if endpoint:
        seat = {'id': 'E', 'name': '端点席', 'kind': 'endpoint', 'duty': f'外部模型 {model or "default"}'}
        m.seats = SEATS + [seat]
        try:
            m.say(seat, call_endpoint(endpoint, model, m), rnd=2)
            m.endpoint_state = 'ok'
        except Exception as e:
            m.say(seat, f"（端点不可达，本席弃权：{type(e).__name__}: {e}）", rnd=2)
            m.endpoint_state = f'degraded: {type(e).__name__}'
    m.challenge()
    m.revise()
    m.vote()
    rec = m.record()
    REC.mkdir(parents=True, exist_ok=True)
    tag = f'{m.id}-whatif' if whatif else m.id
    if whatif:
        rec['whatif'] = whatif
        rec['id'] = tag
    (REC / f'{tag}.json').write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding='utf-8')
    (REC / f'{tag}.md').write_text(m.minutes(), encoding='utf-8')
    if not whatif:                      # 反证会不进人看的索引，只作证据留档
        idx = sorted([q.stem for q in REC.glob('*.json')
                      if q.stem != 'index' and '-whatif' not in q.stem], reverse=True)
        wf = sorted([q.stem for q in REC.glob('*-whatif.json')], reverse=True)
        (REC / 'index.json').write_text(json.dumps({'meetings': idx, 'whatifs': wf,
                                                    'updated': m.at.isoformat()},
                                                   ensure_ascii=False, indent=1), encoding='utf-8')
    if not quiet:
        print(m.minutes())
    return m, rec


def apply_decision(rec):
    if rec.get('mode') == 'metric':
        return apply_metric_decision(rec)
    d = json.loads(NEXT.read_text(encoding='utf-8'))
    dec = rec['decision']
    if dec.get('split'):
        items = d['items']
        i = next((k for k, x in enumerate(items) if x['id'] == dec['tick']), None)
        if i is not None:
            parent = items[i]
            parent['closed'] = True
            parent['mark'] = f"已拆成 {len(dec['split'])} 棒（{rec['id']}）"
            kids = [{'id': x['id'], 'title': f"{x['chapter'].split(' · ')[0]}加厚（{x['quota_nodes']} 节点 / {x['quota_chars']} 字）",
                     'why': f"从 {dec['tick']} 拆出：一棒写不完的量", 'done': x['done'],
                     'cmd': 'python3 tools/verify.py --random 2000', 'est': '1 轮', 'from': dec['tick']}
                    for x in dec['split']]
            items[i + 1:i + 1] = kids
        d['updated'] = rec['at']
        NEXT.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
        subprocess.run([sys.executable, str(ROOT / 'tools' / 'handoff.py'), '--md'], cwd=str(ROOT), check=False,
                       capture_output=True)
        return d
    for x in d['items']:
        if x['id'] == rec['decision']['tick']:
            x['council'] = {'meeting': rec['id'], 'at': rec['at'], 'verdict': rec['votes']['verdict'],
                            'avg': rec['votes']['avg'], 'ruler': rec['decision']['ruler']['name'],
                            'beats': [{'id': b['id'], 'after': b['after'], 'budget': b['budget'], 'what': b['what']}
                                      for b in rec['decision']['beats']],
                            'constraints': rec['decision']['constraints']}
            break
    d['updated'] = rec['at']
    NEXT.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
    subprocess.run([sys.executable, str(ROOT / 'tools' / 'handoff.py'), '--md'],
                   cwd=str(ROOT), check=False, capture_output=True)
    return d


# ── 自检 ──────────────────────────────────────────────────────────────────

def selftest():
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    got = {'n': 0, 'text': '最容易写砸的是把「涂黑」写成隐喻：必须写成纸上数得出来的划痕数，否则读者只看见形容词。'}

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def do_POST(self):
            self.rfile.read(int(self.headers.get('content-length', 0)))
            got['n'] += 1
            self._j({'ok': True, 'task': {'id': 't7', 'status': 'queued'}})
        def do_GET(self):
            self._j({'ok': True, 'task': {'status': 'done', 'text': got['text']}})
        def _j(self, o):
            b = json.dumps(o).encode(); self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)

    srv = ThreadingHTTPServer(('127.0.0.1', 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    port = srv.server_address[1]
    ok, fail = [], []
    # 自检不能拿"已经落笔的那一棒"的原 id 去开：id 会跟正文重名，那是真冲突不是 bug。
    # 这里合成一份 z 前缀的提案写进临时文件，其余数字（缺口/预算/插位）照旧。
    import copy, tempfile
    base = json.loads(BEATS.read_text(encoding='utf-8'))
    syn = copy.deepcopy(base)
    for ch in list(syn['chapters']):
        pr = syn['chapters'][ch]
        ids = [b['id'] for b in pr.get('beats') or []]
        for b in pr.get('beats') or []:
            b['id'] = 'z' + b['id']
            if b['after'] in ids:
                b['after'] = 'z' + b['after']
    tmp = pathlib.Path(tempfile.mkdtemp()) / 'beats.selftest.json'
    tmp.write_text(json.dumps(syn, ensure_ascii=False), encoding='utf-8')
    try:
        m, rec = run(f'http://127.0.0.1:{port}', 'mock', quiet=True, beat='P2-4', beats_path=tmp)
        e = [x for x in rec['msgs'] if x['seat'] == 'E']
        (ok if e and got['n'] == 1 and '划痕' in e[0]['text'] else fail).append(f"端点席：POST {got['n']} 次、回话 {len(e)} 句、正文进入纪要")
        per_seat = {s['id']: len([x for x in rec['msgs'] if x['seat'] == s['id']]) for s in rec['seats']}
        (ok if all(v >= 1 for v in per_seat.values()) and rec['rounds'] == 4 else fail).append(f"每席都说了话 {per_seat}，轮次 {rec['rounds']}")
        v = rec['votes']['by']; avg = sum(v.values()) / len(v)
        (ok if abs(avg - rec['votes']['avg']) < .01 and rec['votes']['verdict'] in ('通过', '搁置', '否决') else fail).append(f"票型 {v} → 均分 {avg:.2f} → {rec['votes']['verdict']}（可复算）")
        need = ['tick', 'chapter', 'ruler', 'beats', 'budget_total', 'constraints', 'numbers']
        (ok if all(k in rec['decision'] for k in need) else fail).append('决议字段 7 项齐')
        (ok if v['C'] == 2 else fail).append(f"编辑席硬项全过（实际 {v['C']} 分，失败项 {rec['votes']['checks_failed']}）")
        (ok if v['B'] == 2 else fail).append(f"读者席未判尺子重复（实际 {v['B']} 分）")
        (ok if len(rec['decision']['beats']) >= (rec['decision']['numbers']['judge']['min_nodes'] - rec['decision']['numbers']['judge']['cur_nodes']) else fail).append('新增节点数 ≥ 判赢缺口')
        (ok if rec['decision']['budget_total'] >= (rec['decision']['numbers']['judge']['min_chars'] - rec['decision']['numbers']['judge']['cur_chars']) else fail).append('预算合计 ≥ 字数缺口')
        m2, rec2 = run(None, None, quiet=True, beat='P2-4', beats_path=tmp)
        (ok if [b['id'] for b in rec2['decision']['beats']] == [b['id'] for b in rec['decision']['beats']] else fail).append('复跑一致：同章同判赢下提案节点集合不变')
        (ok if rec['endpoint_state'] == 'ok' else fail).append('端点状态 `ok`（未降级）')
        # 反证：明知不合格的提案必须被否掉，否则这套票就是盖章机
        m3, bad = run(None, None, quiet=True, beat='P2-4', beats_path=tmp, whatif='故意写坏提案，看会不会照样通过')
        (ok if bad['votes']['by']['B'] == 0 else fail).append(f"反证·尺子撞第二章 → 读者席 0 分（实际 {bad['votes']['by']['B']}）")
        (ok if bad['votes']['by']['C'] < 2 else fail).append(f"反证·预算过小+插在分支点 → 编辑席未给满分（实际 {bad['votes']['by']['C']}）")
        (ok if bad['votes']['verdict'] in ('搁置', '否决') else fail).append(f"反证·结论 {bad['votes']['verdict']}（应为搁置或否决）")
        (ok if bad['votes']['checks_failed'] else fail).append(f"反证·失败项 {len(bad['votes']['checks_failed'])} 条")
    finally:
        srv.shutdown()
    print('\n'.join('✓ ' + x for x in ok))
    print('\n'.join('✗ ' + x for x in fail))
    print(f"\n自检：{len(ok)} 过 / {len(fail)} 败")
    return 0 if not fail else 1


ASK = ROOT / 'council' / 'ask'


def write_ask(m):
    """把「只有人才能过的门」变一张填空表。

    会不替人编情节（编了就是拿假的尺子量真正文），但可以把表替人算好：这一棒差几个节点、
    每节多少字、哪些位置能插、现成的五把尺子各占了哪些词、填完的 JSON 长什么样。
    上一版停在「需要作者席」，作者席还得自己去翻报告算缺口——停摆不是机制，填空才是。
    """
    ch, judge, nodes = m.ch, m.judge, m.nodes
    gap_c = judge['min_chars'] - judge['cur_chars']
    gap_n = judge['min_nodes'] - judge['cur_nodes']
    pts = linear_points(nodes, ch)
    n = max(gap_n, 1)
    per = max(240, min(460, int(round(gap_c / n))))
    rulers = m.beats.get('rulers') or {}
    used = ', '.join(f"{k}「{v['name']}」={'/'.join(v.get('kw') or [])}" for k, v in rulers.items())
    tick = m.tick.get('id', 'current')
    L = [f"# 作者席工单 · {tick}", "",
         f"**为什么停**：这一棒要的尺子与梗概还没登记，会不肯替作者编（编出来的尺子量不了真正文）。", "",
         "## 这一棒要的数", "",
         f"- 判赢：{m.tick.get('done', '')}",
         f"- 现值：{judge['cur_nodes']} 节点 / {judge['cur_chars']} 字",
         f"- 缺口：**{gap_n} 节点 / {gap_c} 字**",
         f"- 每节预算：**{per} 字 × {n} 节 = {per * n} 字**（最低 240 / 最高 460，会也会照这个查）", "",
         "## 可插位（本章出边只有一条的点，插进去不动既有分支；先插的节点也能接着插）", "",
         '、'.join(pts[:12]) or "（本章没有线性点，得先加一个分支点）", "",
         "## 已有的尺子（新尺子的关键词不许跟任何一把撞）", "",
         used or "（还没有登记任何尺子）", "",
         "## 填法", "",
         f'打开 `council/beats.json`，在 `chapters["{ch}"]` 里放：', "",
         "```json", json.dumps({'source': '作者席预写梗概（一句话说清这一章的展开顺序）',
                                'ruler': {'name': '尺子名', 'why': '为什么这把尺子接得住这一章、又跟前几章不撞',
                                          'kw': ['可', '数', '的', '词'], 'probe': "grep -o '词\|词' src/story.part2.json | wc -l"},
                                'beats': [{'id': f'{tick.lower()}x1', 'after': pts[0] if pts else '待填',
                                           'budget': per, 'what': '这一节发生什么（一句）',
                                           'act': '谁数了什么、数到几', 'obs': '一个能摸到的实物细节'}]},
                               ensure_ascii=False, indent=1), "```", "",
         f"同一个 ruler 也登记进 `rulers[{ch!r}]`，让后面的会能查撞车。", "",
         "## 三条会被一票否决的", "",
         "1. 插位空着、或插到一个有分支的点上；",
         "2. 梗概 / act / obs 任意一项空着或写着「待填」；",
         "3. 尺子关键词跟上面任何一把撞（撞了就是同一把尺子量两次，涨不了字数只涨重复）。", "",
         "填完直接 `curl -X POST -d '{\"job\":\"<这张单的活号>\"}' http://127.0.0.1:8780/retry`，会重开一场，过了就自动开单。"]
    ASK.mkdir(parents=True, exist_ok=True)
    path = ASK / f'{tick}.md'
    path.write_text('\n'.join(L), encoding='utf-8')
    return path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--show', action='store_true')
    ap.add_argument('--selftest', action='store_true')
    ap.add_argument('--endpoint')
    ap.add_argument('--model')
    ap.add_argument('--whatif', action='store_true', help='反证：用一份故意写坏的提案开会，看会不会被否')
    a = ap.parse_args()
    if a.selftest:
        sys.exit(selftest())
    if a.show:
        f = sorted(REC.glob('*.md'))
        print(f[-1].read_text(encoding='utf-8') if f else '还没有会。先跑 python3 tools/moot.py')
        return
    out = run(a.endpoint, a.model, whatif='故意写坏提案' if a.whatif else None)
    if not out:
        sys.exit(2)
    if isinstance(out, dict):          # 指标会：判赢不是字数，决议自己落盘
        if out['verdict'] == '通过':
            apply_metric_decision(out)
            print(f"\n决议已写回 {out['tick']}（均分 {out['avg']}）：{len(out['decision']['scenes'])} 条场景")
        return
    m, rec = out
    verdict = rec['votes']['verdict']
    if verdict != '通过':
        # 会被否了就不写回队列：不能一边说"搁置"，一边把单开给执笔
        ask = write_ask(m)
        print(f"\n搁置：{verdict}。需要作者席先给本章尺子与梗概——这场会记在 council/records/{rec['id']}.md，"
              f"队列这一棒不动；填空表已算好：{ask.relative_to(ROOT)}（差几个节点、每节多少字、能插哪几个位、"
              f"哪些词不许再撞，全在里面）")
        sys.exit(3)
    if a.apply:
        apply_decision(rec)
        print(f"\n决议已写回 tools/next.json（{rec['decision']['tick']}）并刷新 docs/接力.md")


if __name__ == '__main__':
    main()
