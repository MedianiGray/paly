import pathlib
p = pathlib.Path('/home/user/Doubao/chats/38462949388107522/心渊密钥/tools/moot.py')
s = p.read_text(encoding='utf-8')

code = '''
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
    return met.get(name)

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
    scenes = list(tick.get('scenes') or [])
    chars = _chars_of(nodes)
    rulers = json.loads(BEATS.read_text(encoding='utf-8')).get('rulers') or {}
    at = datetime.datetime.now(TZ)
    mid = at.strftime('%Y%m%d-%H%M%S')
    msgs = []
    def say(seat, text, rnd=1):
        msgs.append({'round': rnd, 'seat': seat['id'], 'name': seat['name'], 'kind': 'speech',
                     'at': datetime.datetime.now(TZ).strftime('%H:%M:%S'), 'text': text})
    # 六条布尔检查，每席只判自己那一域
    ids = [x['id'] for x in scenes]
    checks = {}
    checks['id_unique'] = len(ids) == len(set(ids)) and all(i not in nodes for i in ids)
    checks['slot_ok'] = all(_single_out(nodes, x.get('after', '')) for x in scenes)
    checks['pair_ok'] = all(x.get('a') in chars and x.get('b') in chars and x['a'] != x['b'] for x in scenes)
    checks['min_ok'] = all(1 <= int(x.get('min', 6)) <= 8 for x in scenes)
    checks['host_ruler'] = all(x.get('ch') in rulers and x.get('kw') and
                               not (set(x['kw']) & set(sum((r.get('kw') or [] for k, r in rulers.items() if k != x.get('ch')), [])))
                               for x in scenes)
    seen = {}
    for x in scenes:
        for c in (x.get('a'), x.get('b')):
            seen[c] = seen.get(c, 0) + 1
    checks['balanced'] = bool(scenes) and set(seen) == set(chars) and max(seen.values()) <= 4
    plan_need = judge['min'] - (cur or 0)
    checks['enough'] = len(scenes) >= plan_need
    say(SEATS[0], f"这一棒的判赢是「{judge['label']} ≥ {judge['min']}」，现在 {cur}，缺口 {plan_need} 条。" +
        f"我交 {len(scenes)} 场，插位选了单出边的点，场景名：" + '、'.join(ids))
    say(SEATS[1], 语 := ("读者席：这六场不是同一把尺子的复制——" + '；'.join(f"{x['ch']}用「{x['kw'][0]}」" for x in scenes[:3]) +
                        "，尺子跟着宿主章走，不新造。") if checks['host_ruler'] else
        ("读者席：有场景的尺子跟宿主章撞了，或者跟别章的尺子撞了——这是抄尺子，不改我不投。"))
    say(SEATS[2], ("编辑席：插位全是单出边点、id 不撞既有节点、每场都写了两人的 min。")
        if (checks['id_unique'] and checks['slot_ok'] and checks['min_ok']) else
        ("编辑席：插位不是单出边，或者 id 撞了、min 超范围——插进去就改既有分支，不合法。"))
    say(SEATS[3], f"账房席：{judge['label']} 现值 {cur} 是从 evolve.metrics() 现算的，不是 self-report；"
        + ("场次够补缺口。" if checks['enough'] else f"场次不够补缺口（差 {plan_need - len(scenes)} 场）。")
        + ("四个角色都有人参与。" if checks['balanced'] else "角色参与分布失衡，跨角色会变成两三个人的私事。"))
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
            s = 2 if (checks['enough'] and checks['balanced']) else 1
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
    (REC / f'{mid}.md').write_text('\\n'.join(lines), encoding='utf-8')
    idx = sorted([q.stem for q in REC.glob('*.json') if q.stem != 'index' and '-whatif' not in q.stem], reverse=True)
    wf = sorted([q.stem for q in REC.glob('*-whatif.json')], reverse=True)
    (REC / 'index.json').write_text(json.dumps({'meetings': idx, 'whatifs': wf,
                                                'updated': at.isoformat(timespec='seconds')},
                                               ensure_ascii=False, indent=1), encoding='utf-8')
    if not quiet:
        print('\\n'.join(lines))
    return rec


def apply_metric_decision(rec):
    d = json.loads(NEXT.read_text(encoding='utf-8'))
    it = next((x for x in d['items'] if x['id'] == rec['tick']), None)
    if not it:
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

'''

anchor = "def report_table():"
assert anchor in s
s = s.replace(anchor, code.strip('\n') + '\n\n' + anchor, 1)

# run() 里：节点/字数口径解析不出来时，先看是不是指标棒
old = "    if not judge:\n        print(f\"这一棒的口径不是节点/字数：{it.get('done')}——需要另一条管线，本会不开这一棒\"); return None"
new = ("    if not judge:\n"
       "        if parse_metric(it):        # 指标棒：判赢不是字数，是某个可量指标往上走\n"
       "            return metric_meeting(it, nodes, quiet=quiet)\n"
       "        print(f\"这一棒的口径既不是节点/字数、也没有 metric 声明：{it.get('done')}\"); return None")
assert old in s; s = s.replace(old, new, 1)

# --apply：指标决议自己一条路
s = s.replace("def apply_decision(rec):",
              "def apply_decision(rec):\n    if rec.get('mode') == 'metric':\n        return apply_metric_decision(rec)", 1)
p.write_text(s, encoding='utf-8')
print('moot.py 已加指标会')
