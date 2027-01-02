#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""剧情图与可玩性验证器（不依赖浏览器）。

检查项：
  A. 结构：所有跳转目标存在、无孤立节点、无死路、无环
  B. 条件：每个分支点至少有一条可选分支；锁选项都有 lock 文案
  C. 数值：好感不越界，结局判定规则可终止
  D. 可达性：20000 次随机周目 + 12 条定向策略，验证每个结局都能真正走到
用法：python3 tools/verify.py [--random 20000]
"""
import io, json, pathlib, random, argparse, sys, collections

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
DIMS = ('trust', 'desire', 'guard')

def load():
    p1 = json.loads((SRC/'story.part1.json').read_text(encoding='utf-8'))
    p2 = json.loads((SRC/'story.part2.json').read_text(encoding='utf-8'))
    return {
        'meta': p1['meta'],
        'characters': p1['characters'],
        'nodes': {**p1['nodes'], **p2['nodes']},
        'endings': {**p1.get('endings', {}), **p2['endings']},
        'tech': json.loads((SRC/'tech.json').read_text(encoding='utf-8'))['items'],
    }

class Game:
    def __init__(self, story, chars=None, flags=None, focus=None, prev_visits=None):
        self.story = story
        self.chars = chars or {k: {d: 0 for d in DIMS} for k in story['characters']}
        self.flags = flags or set()
        self.world = {}
        self.prev_visits = dict(prev_visits or {})      # 上周目到访账（跨周目回访用）
        self.visits = {}
        self.on_node = None      # 探针钩子：(game, node_id, node) -> None
        self.focus = focus

    # ---------- 世界层（与引擎同一套语义） ----------
    def wget(self, k):
        v = self.world.get(k, 0)
        return v if isinstance(v, (int, float)) else (1 if v else 0)

    def wapply(self, ws):
        if not ws:
            return
        for k, v in ws.items():
            if isinstance(v, (int, float)) and not isinstance(v, bool):
                self.world[k] = v
            elif isinstance(v, str):
                if v.startswith('+'):
                    try: self.world[k] = self.wget(k) + float(v[1:] or 1)
                    except ValueError: self.world[k] = self.wget(k) + 1
                else:
                    try: self.world[k] = float(v)
                    except ValueError: self.world[k] = 1
            else:
                self.world[k] = 1 if v else 0

    def wtest(self, req):
        if not req:
            return True
        for k, c in req.items():
            v = self.wget(k)
            if c is False:
                if v: return False
            elif c is True:
                if not v: return False
            elif isinstance(c, (int, float)) and not isinstance(c, bool):
                if v < c: return False
            elif isinstance(c, dict):
                if 'min' in c and v < c.get('min', 1): return False
            elif isinstance(c, str):
                if not v: return False
        return True

    # ---------- 与引擎一一对应 ----------
    def apply(self, e):
        if not e:
            return
        for k, v in e.items():
            if k == 'flags':
                self.flags |= set(v)
            elif k == 'set':
                for kk, vv in v.items():
                    self.flags.add(kk)
                    if kk == 'focus':
                        self.focus = vv
            elif k in self.chars:
                for d, dv in v.items():
                    self.chars[k][d] = max(0, min(12, self.chars[k][d] + dv))

    def all_trust_min(self):
        return min(c['trust'] for c in self.chars.values())

    def cond(self, c):
        if not c:
            return True
        if 'allTrust' in c and self.all_trust_min() < c['allTrust']:
            return False
        if 'flag' in c and c['flag'] not in self.flags:
            return False
        if 'notFlag' in c and c['notFlag'] in self.flags:
            return False
        if 'flagsAll' in c and not all(f in self.flags for f in c['flagsAll']):
            return False
        if 'flagsCount' in c:
            fc = c['flagsCount']
            n = sum(1 for f in fc.get('flags', []) if f in self.flags)
            if n < fc.get('min', 1):
                return False
        if c.get('worldCount'):
            wc = c['worldCount']; pre = wc.get('prefix', '')
            n = sum(1 for k in self.world if k.startswith(pre))
            if n < wc.get('min', 1):
                return False
        if c.get('world'):
            for k, need in c['world'].items():
                if self.wget(k) < need:
                    return False
        if c.get('notWorld'):
            for k, need in c['notWorld'].items():
                if self.wget(k) >= need:
                    return False
        if 'focus' in c:
            if self.focus != c['focus']:
                return False
            if c.get('dim'):
                ch = self.chars.get(c['focus'])
                if not ch:
                    return False
                key = c['dim']
                others = [ch[d] for d in DIMS if d != key]
                if ch[key] < max(others):
                    return False
        return True

    def play(self, picker, win_minigame=True, trace=False, max_step=600):
        # 2027-01-02 P5-28：正文加厚后最长单周目路径 310 步（原 300 的环检测阈值误报），抬到 600；
        # 该值只用于抓死循环，600 已远超任何可达路径长度。
        sid = self.story['meta']['start']
        path = []
        for _ in range(max_step):
            nd = self.story['nodes'].get(sid)
            if nd is None:
                raise KeyError('dangling node: ' + str(sid))
            path.append(sid)
            rv = nd.get('revisit')
            ok_session = bool(rv and nd.get('place')) and self.wget('visit:' + nd['place']) >= rv.get('min', 2)
            ok_across = bool(rv and rv.get('across')) and self.prev_visits.get(nd['place'], 0) >= rv['across']
            if rv and nd.get('place') and (ok_session or ok_across):
                sid = nd['revisit']['n']; continue
            if nd.get('wreq') and not self.wtest(nd['wreq']):
                sid = nd['wfail']; continue
            if nd.get('wset'):
                self.wapply(nd['wset'])
            if self.on_node:
                self.on_node(self, sid, nd)
            t = nd.get('type')
            if t == 'ending':
                return sid, path
            if t == 'chapter':
                sid = nd['n']; continue
            if t == 'minigame':
                self.apply(nd['win'] if win_minigame else nd['lose'])
                sid = nd['n']; continue
            if t == 'deduce':
                right = picker.deduce(nd)
                self.apply(nd['e_ok'] if right else nd['e_bad'])
                self.flags.add(('deduce_ok_' if right else 'deduce_bad_') + sid)
                sid = nd['n']; continue
            if t == 'resolve':
                for r in nd['rules']:
                    if self.cond(r.get('if')):
                        sid = r['n']; break
                else:
                    raise KeyError('resolve without default: ' + sid)
                continue
            if not nd.get('choices'):
                if nd.get('n'):
                    sid = nd['n']; continue
                raise ValueError('dead end, node without exit: ' + sid)
            choices = [c for c in nd.get('choices', []) if self.cond(c.get('if'))]
            if not choices:
                raise ValueError('dead end, no eligible choice: ' + sid)
            ch = picker.choose(sid, choices, self)
            self.apply(ch.get('e'))
            if ch.get('wset'):
                self.wapply(ch['wset'])
            sid = ch['n']
        raise RuntimeError('runaway path (>%d steps): %s' % (max_step, path[-6:]))

class RandomPicker:
    def __init__(self, rng): self.rng = rng
    def choose(self, sid, choices, g): return self.rng.choice(choices)
    def deduce(self, nd): return self.rng.random() < 0.5

class SeedPicker(RandomPicker):
    """固定种子的随机走向：当贪心策略被更稀的判据抢先吃掉时，用它给出可复跑的一条实路。"""
    def __init__(self, seed): super().__init__(random.Random(seed))


def find_seed(story, want, limit=5000):
    """给一条固定种子的实路：可达性就是「找得到一条走得通的」，找不到才算 MISS。"""
    for s in range(limit):
        for win in (True, False):
            g = Game(story)
            try:
                got, path = g.play(SeedPicker(s), win_minigame=win)
            except Exception:
                continue
            if got == want:
                return SeedPicker(s), win, len(path)
    return None, True, 0


class ForcedPicker:
    """按节点 id 硬指选项文本，其余交给随机；用给那些"必须绕开若干条泛化条才到得了"的稀有结局指路。"""
    def __init__(self, force, focus=None, seed=2027):
        import random as _r
        self.force = force; self.focus = focus; self.rng = _r.Random(seed)

    def choose(self, sid, choices, g):
        if sid == 'f2' and self.focus:
            for c in choices:
                if (c.get('e') or {}).get('set', {}).get('focus') == self.focus:
                    return c
        if sid in self.force:
            for c in choices:
                if self.force[sid] in c.get('t', ''):
                    return c
        return self.rng.choice(choices)

    def deduce(self, nd): return True


class GreedyPicker:
    """按权重给每个选项打分，最大化目标角色的指定维度。"""
    def __init__(self, weights, deduce_right=True, force_focus=None, force=None):
        self.w = weights; self.deduce_right = deduce_right; self.force_focus = force_focus
        self.force = force or {}
    def score(self, ch):
        s = 0.0
        e = ch.get('e') or {}
        for k, v in e.items():
            if k in ('flags', 'set'):
                continue
            for d, dv in v.items():
                s += dv * self.w.get((k, d), 0)
        return s
    def choose(self, sid, choices, g):
        if sid in self.force:
            for c in choices:
                if self.force[sid] in c.get('t',''):
                    return c
        if self.force_focus and sid == 'f2':
            for c in choices:
                if (c.get('e') or {}).get('set', {}).get('focus') == self.force_focus:
                    return c
        return max(choices, key=self.score)
    def deduce(self, nd): return self.deduce_right

def world_stats(story):
    keys, refs, revisits, crosses = set(), 0, 0, 0
    texts = 0      # 正文级读世界（wtext）：不拦路，只在正文里补一句
    for nid, nd in story['nodes'].items():
        for holder in [nd] + list(nd.get('choices') or []):
            ws = holder.get('wset')
            if isinstance(ws, dict):
                keys.update(ws.keys())
        if nd.get('wreq'): refs += 1
        if nd.get('revisit'): revisits += 1
        if nd.get('cross'): crosses += 1
        if nd.get('wtext'): texts += 1
    return len(keys), refs, revisits, crosses, texts

def recall_stats(story):
    items = nodes = 0
    for nd in story['nodes'].values():
        rs = nd.get('recall') or []
        if rs:
            nodes += 1; items += len(rs)
    return items, nodes

def _engine_games():
    """引擎 GAMES 表里真实存在的 kind。
    2027-01-02：原先这里手写四个 kind，新增 wire / ledger 时闸门报"未知小游戏"——
    白名单手维护，等于让校验去追引擎。改成从 src/engine.template.html 现读，闸门只认引擎。"""
    import re as _re
    try:
        src = (SRC/'engine.template.html').read_text(encoding='utf-8')
    except OSError:
        return {'heartbeat', 'gem', 'star', 'mem'}
    m = _re.search(r'const GAMES = \{(.*?)\n\};', src, _re.S)
    return set(_re.findall(r'^  ([A-Za-z_][\w]*): \{', m.group(1), _re.M)) if m else {'heartbeat', 'gem', 'star', 'mem'}


ENGINE_GAMES = _engine_games()

NARRATIVE = ('t', 'n', 'c', 'ex', 'lines')
def chapter_stats(story):
    """按 ch 字段分章统计：节点数 / 正文（与水位同一把尺子）"""
    import re
    def count(x): return len(re.sub(r'\s+', '', x or ''))
    rows = collections.OrderedDict()
    for nd in story['nodes'].values():
        ch = nd.get('ch') or '（未标章）'
        words = 0
        for fld in NARRATIVE:
            v = nd.get(fld)
            if isinstance(v, str):
                words += count(v)
            elif isinstance(v, list):
                words += sum(count(x) for x in v if isinstance(x, str))
        base = ch.split(' · ')[0].split('·')[0].strip()     # 章节卡写「第一章」，正文写「第一章 · 雪色救赎」→ 合并
        r = rows.setdefault(base, {'nodes': 0, 'words': 0, 'label': base})
        if len(ch) > len(r['label']):
            r['label'] = ch
        r['nodes'] += 1; r['words'] += words
    return rows

def sms_stats(story):
    items = 0
    for nd in story['nodes'].values():
        if nd.get('type') == 'sms':
            items += 1
    variants = sum(len(nd.get('say') or []) for nd in story['nodes'].values() if nd.get('type') == 'sms')
    return items, variants

def stage_rules_check(path='src/engine.template.html'):
    """关系阶段表：每人 4 档称呼、3 条信任阈值必须递增，且最高档要绑世界键"""
    import re
    errs = []
    try:
        html = io.open(path, encoding='utf-8').read()
    except OSError:
        return errs
    m = re.search(r'const STAGE = \{(.*?)\n\};', html, re.S)
    if not m:
        return ['引擎里找不到 STAGE 关系阶段表']
    body = m.group(1)
    for who in ('bailing', 'mingyan', 'wuzi', 'xiaoman'):
        row = re.search(who + r":\s*\{[^}]*names:\[(.*?)\][^}]*trust:\[(.*?)\][^}]*key:'([^']+)'", body)
        if not row:
            errs.append(f'STAGE 缺少 {who} 的完整定义')
            continue
        names = [x.strip() for x in row.group(1).split(',') if x.strip()]
        trust = [int(x) for x in row.group(2).replace(' ', '').split(',') if x]
        if len(names) != 4:
            errs.append(f'STAGE.{who}: 称呼档位应为 4，实际 {len(names)}')
        if len(trust) != 3 or trust != sorted(trust):
            errs.append(f'STAGE.{who}: 信任阈值应为 3 个递增数，实际 {trust}')
        if not row.group(3):
            errs.append(f'STAGE.{who}: 最高档没绑世界键（会变成白送的称呼）')
    return errs

def engine_syntax_check(path='src/engine.template.html'):
    """引擎 JS 语法闸门：把最大的 <script> 抽出来交 node --check。

    2027-01-02 真踩过：往 GAMES 里加一条小游戏时漏了一个逗号，整段脚本挂掉，
    页面白屏，可 build.py 照旧"built ... bytes=530594"，一个字都不报。
    这种坏只有开浏览器才看得见——所以把语法检查提到这一层：不开浏览器也能拦住。
    """
    import re, shutil, subprocess, tempfile
    if not shutil.which('node'):
        return []          # 没装 node 就跳过，不假装查过（报告里这一行会缺）
    try:
        html = io.open(path, encoding='utf-8').read()
    except OSError:
        return [f'读不到引擎 {path}']
    blocks = re.findall(r'<script[^>]*>(.*?)</script>', html, re.S)
    if not blocks:
        return ['引擎里没有 <script>']
    js = max(blocks, key=len)
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8') as f:
        f.write(js); name = f.name
    try:
        r = subprocess.run(['node', '--check', name], capture_output=True, text=True)
    finally:
        pathlib.Path(name).unlink(missing_ok=True)
    if r.returncode != 0:
        lines = [x.strip() for x in (r.stderr or '').strip().splitlines() if x.strip()]
        pick = [x for x in lines if 'SyntaxError' in x or 'ReferenceError' in x]
        detail = pick[0] if pick else (lines[0] if lines else '未知错误')
        return ['引擎 JS 语法不过（node --check）：' + detail]
    return []

def tech_checks(story, reach):
    """技术谱：每条四问齐、来源可核、挂载节点真实可达；引擎真的把四问渲染出来。"""
    errs = []
    items = story.get('tech') or {}
    if len(items) < 10:
        errs.append(f'技术谱只有 {len(items)} 条，少于 10 条')
    mounted = 0
    for tid, t in items.items():
        for f in ('name', 'hook', 'real', 'gap', 'probe', 'src'):
            if not (t.get(f) or '').strip():
                errs.append(f'技术谱 {tid} 缺字段 {f}')
        if not str(t.get('src', '')).startswith('http'):
            errs.append(f'技术谱 {tid} 的来源不是可点开的公开链接：{t.get("src")!r}')
        nodes = t.get('nodes') or []
        if t.get('status') == 'mounted':
            mounted += 1
            if not nodes:
                errs.append(f'技术谱 {tid} 标了 mounted 却没挂任何节点')
        if t.get('status') != 'mounted':
            # 未证的条目不许从分母里悄悄扣掉：必须写清"算分母"和"哪一棒认领"
            if t.get('denominator') != 'counted':
                errs.append(f'技术谱 {tid} 未挂载却标 denominator={t.get("denominator")!r}（必须 counted，不许扣分母）')
            if not (t.get('owner_beat') or '').strip():
                errs.append(f'技术谱 {tid} 未挂载却没有认领棒 owner_beat')
            elif not any(x.get('id') == t['owner_beat'] for x in (json.loads((ROOT/'tools'/'next.json').read_text(encoding='utf-8')).get('items') or [])):
                errs.append(f'技术谱 {tid} 的认领棒 {t["owner_beat"]} 不在队列里')
        for n in nodes:
            if n not in story['nodes']:
                errs.append(f'技术谱 {tid} 挂在不存在的节点 {n}')
            elif reach and n not in reach:
                errs.append(f'技术谱 {tid} 挂在走不到的节点 {n}')
            else:
                back = story['nodes'][n].get('tech') or []
                back = back if isinstance(back, list) else [back]
                if tid not in back:
                    errs.append(f'技术谱 {tid} 说挂在 {n}，但 {n} 的 tech 里没有它（单向挂载）')
    # 反向单向挂载：节点正文写 tech:['x']，但 tech.json 的 x.nodes 没登记这个节点 ——
    # 面板上覆盖节点数会少算，闸门却全绿。这一条是 2027-01-01 审计出来的。
    reg = {tid: set(t.get('nodes') or []) for tid, t in items.items()}
    for nid, nd in story['nodes'].items():
        for tid in (nd.get('tech') or []):
            if tid not in items:
                errs.append(f'{nid} 的 tech 里有不存在的技术谱条目 {tid}')
            elif nid not in reg[tid]:
                errs.append(f'单向挂载：{nid} 挂了 {tid}，但 tech.json 的 {tid}.nodes 里没有它')
    if mounted < 8:
        errs.append(f'技术谱只有 {mounted} 条挂进正文（要求 ≥8，目标 10）')
    # 探针实跑：§三 L4 写着「≥3 条探针实跑」，此前一直是 0 条。这里要求条目里真有 probe_run，
    # 且记录文件存在、里面能找到该条目的 id —— 不许只在 tech.json 里写个 status: run 就算跑过。
    rec = ROOT / 'docs' / '探针记录.md'
    rec_txt = rec.read_text(encoding='utf-8') if rec.exists() else ''
    ran = [tid for tid, t in items.items() if (t.get('probe_run') or {}).get('status') == 'run']
    for tid in ran:
        if not rec_txt:
            errs.append(f'技术谱 {tid} 标了探针已跑，但没有 docs/探针记录.md')
        elif f'## {tid}' not in rec_txt:
            errs.append(f'技术谱 {tid} 标了探针已跑，但记录里找不到那一节')
    if len(ran) < 5:
        errs.append(f'探针实跑只有 {len(ran)} 条（要求 ≥5，2027-01-01 从 3 抬上来）')
    tpl = (SRC / 'engine.template.html').read_text(encoding='utf-8')
    for needle in ('function renderTech', 'function openTechSheet', 'function openTechIndex', 'STORY.tech'):
        if needle not in tpl:
            errs.append(f'引擎缺技术谱实现：{needle}')
    return errs

def structural_checks(story):
    errs, nodes = [], story['nodes']
    ids = set(nodes)
    # 从起点走一遍：走不到的节点是死节点。只看"这一章有几个节点"会把接反的边放过——
    # 节点都在、字都写了，可玩家一步也走不到（第一章那次就是这样：10 个新节点全成孤岛，报告还显示 20 节点）。
    start = (story.get('meta') or {}).get('start')
    seen, stack = set(), [n for n in ([start] if isinstance(start, str) else (start or [])) if n in ids]
    while stack:
        cur = stack.pop()
        if cur in seen:
            continue
        seen.add(cur)
        nd = nodes[cur]
        outs = [nd.get('n')] if nd.get('n') else []
        outs += [c.get('n') for c in nd.get('choices', [])]
        outs += [r.get('n') for r in nd.get('rules', [])]
        if nd.get('wfail'):
            outs.append(nd['wfail'])        # 世界层不满足时走的分支也是真边：漏了它，失败支及其后续全成孤岛
        rv = nd.get('revisit')
        if isinstance(rv, dict) and rv.get('n'):
            outs.append(rv['n'])            # 回访支（二周目换一段）也是真边
        for o in outs:
            if o in ids and o not in seen:
                stack.append(o)
    dead = sorted(ids - seen)
    if dead:
        errs.append(f'死节点 {len(dead)} 个（从起点走不到）：' + '、'.join(dead[:12]))
    def ref(where, tid):
        if tid not in ids:
            errs.append(f'{where} 指向不存在的节点 {tid}')
    for nid, nd in nodes.items():
        t = nd.get('type')
        if 'n' in nd and nd['n']:
            ref(nid, nd['n'])
        for i, ch in enumerate(nd.get('choices', [])):
            ref(f'{nid}.choices[{i}]', ch['n'])
        for i, r in enumerate(nd.get('rules', [])):
            ref(f'{nid}.rules[{i}]', r['n'])
        if t == 'resolve' and not (nd.get('rules') and 'n' in nd['rules'][-1]):
            errs.append(f'{nid}: resolve 缺少兜底规则')
        if t == 'ending' and nd.get('n'):
            errs.append(f'{nid}: 结局节点不应有出口')
        if t == 'minigame':
            if nd.get('game') not in ENGINE_GAMES:
                errs.append(f'{nid}: 未知小游戏 {nd.get("game")}（引擎 GAMES 里没有这个 kind）')
        if t == 'deduce':
            if not (isinstance(nd.get('answer'), int) and 0 <= nd['answer'] < len(nd.get('lines', []))):
                errs.append(f'{nid}: deduce answer 越界')
        if t == 'sms':
            who = nd.get('from')
            if who not in story['characters']:
                errs.append(f'{nid}: sms 的发信人 {who} 不存在')
            say = nd.get('say') or []
            if not say:
                errs.append(f'{nid}: sms 没有任何文案')
            else:
                sts = [x.get('st', 0) for x in say]
                if sts[0] != 0:
                    errs.append(f'{nid}: sms 缺少 st=0 的兜底文案（低关系阶段会没话可说）')
                if sts != sorted(sts) or len(set(sts)) != len(sts):
                    errs.append(f'{nid}: sms 的 st 必须严格递增且不重复，实际 {sts}')
                if any(v > 3 for v in sts):
                    errs.append(f'{nid}: sms 的 st 超出 0..3 关系阶段')
                for i, x in enumerate(say):
                    if not (x.get('t') or '').strip():
                        errs.append(f'{nid}.say[{i}]: 没有正文')
            if not nd.get('n'):
                errs.append(f'{nid}: sms 没有后继节点')
        if t in (None, 'deduce') and not (nd.get('t') or '').strip():
            errs.append(f'{nid}: 正文为空')
        for i, ch in enumerate(nd.get('choices', [])):
            if ch.get('if') and not ch.get('lock'):
                errs.append(f'{nid}.choices[{i}]: 条件分支缺少 lock 文案')
    # 世界层：引用完整性 + 不许读空键
    written = set()
    for nid, nd in nodes.items():
        for holder in [nd] + list(nd.get('choices') or []):
            ws = holder.get('wset')
            if isinstance(ws, dict):
                written.update(ws.keys())
    for nid, nd in nodes.items():
        if nd.get('wreq'):
            if not nd.get('wfail'):
                errs.append(f'{nid}: 有 wreq 却没有 wfail 兜底')
            else:
                ref(nid + '.wfail', nd['wfail'])
            for k in nd['wreq']:
                if k not in written:
                    errs.append(f'{nid}: 读了从没被写过的世界键 {k}')
        if nd.get('revisit'):
            if not nd.get('place'):
                errs.append(f'{nid}: 有 revisit 却没有 place（判不了"来过几次"）')
            if nd['revisit'].get('n'):
                ref(nid + '.revisit', nd['revisit']['n'])
        cr = nd.get('cross')
        if cr:
            for who in (cr.get('a'), cr.get('b')):
                if who not in story['characters']:
                    errs.append(f'{nid}: cross 里的角色 {who} 不存在')
            if not cr.get('t'):
                errs.append(f'{nid}: cross 没有正文')
        for i, r in enumerate(nd.get('recall') or []):
            if not (r.get('t') or '').strip():
                errs.append(f'{nid}.recall[{i}]: 没有台词')
            if not r.get('w'):
                errs.append(f'{nid}.recall[{i}]: 没有绑定世界键（就不算"被观测"）')
            else:
                for k in r['w']:
                    if k not in written:
                        errs.append(f'{nid}.recall[{i}]: 读了从没被写过的世界键 {k}')
            if r.get('who') and r['who'] not in story['characters']:
                errs.append(f'{nid}.recall[{i}]: who={r["who"]} 不存在')
        if nd.get('place') and nd['place'] not in (story['meta'].get('places') or {}):
            errs.append(f'{nid}: place={nd["place"]} 不在 places 表里')

    # 正向可达
    seen, stack = set(), [story['meta']['start']]
    while stack:
        nid = stack.pop()
        if nid in seen:
            continue
        seen.add(nid)
        nd = nodes[nid]
        outs = [c['n'] for c in nd.get('choices', [])] + [r['n'] for r in nd.get('rules', [])]
        if nd.get('n'):
            outs.append(nd['n'])
        if nd.get('wfail'):
            outs.append(nd['wfail'])
        if nd.get('revisit', {}).get('n'):
            outs.append(nd['revisit']['n'])
        stack.extend(outs)
    for nid in ids - seen:
        errs.append(f'不可达节点 {nid}')
    # 反向：能到结局的节点
    back = collections.defaultdict(set)
    for nid, nd in nodes.items():
        outs = [c['n'] for c in nd.get('choices', [])] + [r['n'] for r in nd.get('rules', [])]
        if nd.get('n'):
            outs.append(nd['n'])
        if nd.get('wfail'):
            outs.append(nd['wfail'])
        if nd.get('revisit', {}).get('n'):
            outs.append(nd['revisit']['n'])
        for o in outs:
            back[o].add(nid)
    ends = {nid for nid, nd in nodes.items() if nd.get('type') == 'ending'}
    to_end, stack = set(ends), list(ends)
    while stack:
        nid = stack.pop()
        for p in back[nid]:
            if p not in to_end:
                to_end.add(p); stack.append(p)
    for nid in seen - to_end:
        errs.append(f'死路节点（走不到结局）{nid}')
    # 环检测
    color = {}
    def dfs(u, path):
        color[u] = 1
        nd = nodes[u]
        outs = [c['n'] for c in nd.get('choices', [])] + [r['n'] for r in nd.get('rules', [])]
        if nd.get('n'):
            outs.append(nd['n'])
        if nd.get('wfail'):
            outs.append(nd['wfail'])
        if nd.get('revisit', {}).get('n'):
            outs.append(nd['revisit']['n'])
        for v in outs:
            if color.get(v) == 1:
                errs.append(f'存在环: {"→".join(path + [v])}')
            elif color.get(v) is None:
                dfs(v, path + [v])
        color[u] = 2
    for nid in ids:
        if color.get(nid) is None:
            dfs(nid, [nid])
    return errs, seen, ends

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--random', type=int, default=20000)
    args = ap.parse_args()
    story = load()
    errs, reach, ends = structural_checks(story)
    errs += stage_rules_check()
    errs += engine_syntax_check()
    errs += tech_checks(story, reach)
    out = []
    out.append('# 心渊密钥 · 验证报告\n')
    out.append(f"- 节点 {len(story['nodes'])} · 结局 {len(story['endings'])} · 角色 {len(story['characters'])}")
    out.append(f"- 结构检查：{'通过' if not errs else str(len(errs)) + ' 处问题'}")

    # 随机周目
    rng = random.Random(20261231)
    dist = collections.Counter()
    fails = []
    for i in range(args.random):
        g = Game(story)
        try:
            e, path = g.play(RandomPicker(rng), win_minigame=(rng.random() < 0.6))
            dist[e] += 1
        except Exception as ex:
            fails.append(str(ex))
            if len(fails) > 5:
                break
    out.append(f"- 随机周目 {args.random} 次：失败 {len(fails)} 次，命中结局 {len(dist)} 种")
    wk, wr, rv, cx, wt = world_stats(story)
    # L3 判据（2027-01-01 改口径）：门槛型读世界会拦路，正文型读世界只改冷暖。
    # 原判据「读状态节点 ≥30%」= 62 个门禁，等同于把一本小说改成迷宫，已撤回；
    # 改成两档分别计，谁也不许顶替谁：门槛 wreq ≥8（不得下降）、正文 wtext ≥30。
    L3 = [('状态键', wk, 40), ('门槛型读世界 wreq', wr, 8), ('正文型读世界 wtext', wt, 30),
          ('回访节点', rv, 2), ('交叉事件', cx, 2)]
    for nm, val, floor in L3:
        if val < floor:
            fails.append(f'L3 {nm} 只有 {val}（判据 ≥{floor}）')
    out.append(f"- 世界层：状态键 {wk} · 读状态（门槛 wreq）{wr} · 读状态（正文 wtext）{wt} · 回访 {rv} · 交叉 {cx}")
    _tech = story.get('tech') or {}
    _m = sum(1 for t in _tech.values() if t.get('status') == 'mounted')
    _pend = [f"{k}({t.get('owner_beat','?')})" for k, t in _tech.items() if t.get('status') != 'mounted']
    out.append(f"- 探针实跑：{sum(1 for t in _tech.values() if (t.get('probe_run') or {}).get('status')=='run')} 条（docs/探针记录.md）")
    out.append(f"- 技术谱：{len(_tech)} 条 · 已挂正文 {_m} 条 · 待执笔 {len(_pend)} 条（分母不扣：{', '.join(_pend) if _pend else '无'}）· 覆盖节点 {len({n for t in _tech.values() for n in (t.get('nodes') or [])})}")
    rc_items, rc_nodes = recall_stats(story)
    out.append(f"- 被观测：recall {rc_items} 条 / {rc_nodes} 个节点")
    out.append('')
    out.append('| 章 | 节点 | 正文 |')
    out.append('|---|---|---|')
    total_nodes = total_words = 0
    for ch, r in chapter_stats(story).items():
        out.append(f"| {r['label']} | {r['nodes']} | {r['words']} |")
        total_nodes += r['nodes']; total_words += r['words']
    out.append(f"| **合计** | **{total_nodes}** | **{total_words}** |")
    sms_items, sms_vars = sms_stats(story)
    out.append(f"- 章间短信：{sms_items} 条 · {sms_vars} 档文案（按关系阶段切换）")
    # 定向策略：每个结局至少一条可行路径
    targets = {
        'e_bailing_trust':  (GreedyPicker({('bailing','trust'):3, ('bailing','desire'):1, ('bailing','guard'):1}, True, 'bailing'), True),
        'e_bailing_desire': (GreedyPicker({('bailing','desire'):3, ('bailing','trust'):-2}, True, 'bailing'), False),
        'e_mingyan_guard':  (GreedyPicker({('mingyan','guard'):3, ('mingyan','desire'):-2, ('mingyan','trust'):-2}, True, 'mingyan', {'f3':'牺牲'}), True),
        'e_mingyan_desire': (GreedyPicker({('mingyan','desire'):3, ('mingyan','guard'):-1}, True, 'mingyan'), False),
        'e_wuzi_trust':     (GreedyPicker({('wuzi','trust'):3, ('wuzi','desire'):1}, True, 'wuzi'), True),
        'e_wuzi_desire':    (GreedyPicker({('wuzi','desire'):3, ('wuzi','trust'):-2}, True, 'wuzi'), False),
        'e_xiaoman_guard':  (GreedyPicker({('xiaoman','guard'):3, ('xiaoman','desire'):1}, True, 'xiaoman'), True),
        # P5-71：新条 e_xiaoman_trust（trust 为最大维且不 calm）会抢在 desire 兜底之前，
        # 要走到「欲望」这一支必须把 trust 一起压低，否则 desire 拱不过 trust，永远被劫走。
        'e_xiaoman_desire': (GreedyPicker({('xiaoman','desire'):3, ('xiaoman','guard'):-1, ('xiaoman','trust'):-3}, True, 'xiaoman'), False),
        'e_symphony':       (GreedyPicker({(k,'trust'):1 for k in story['characters']}, True, 'all', {'f2':'四个人中间','f3':'未净化'}), True),
        # P5-71：f_absorb 里四条 focus 分支吃掉了所有「恋着某个人」的吸收局，
        # 兜底的 e_absorb 只剩 focus=all/none，所以这条路要把 f2 钉在「谁也没走向」那一格。
        'e_absorb':         (GreedyPicker({}, True, 'all', {'f3':'吸收'}), True),
        'e_alone':          ('SEED', True),
        # P5-59 十条新结局只切兜底桶：同样各给一条可复跑实路
        'e_two_short':      ('SEED', True), 'e_once_thin':   ('SEED', True),
        'e_twice_full':     ('SEED', True), 'e_twice_thick': ('SEED', True),
        'e_twice_uncalm':   ('SEED', True), 'e_unasked_pending': ('SEED', True),
        'e_once_notube':    ('SEED', True), 'e_twice_eighteen':  ('SEED', True),
        'e_twice_600':      ('SEED', True), 'e_once_allasked':   ('SEED', True),
        # P5-56 六条新结局：各一条定向路径（判据各用一把不同尺子）
        'e_rulers':         ('SEED', False),
        'e_all_trust':      (GreedyPicker({(k,'trust'):3 for k in story['characters']}, True, 'all',
                                                    {'f2':'四个人中间'}), True),
        'e_badge':          ('SEEDFIX', 16547, 60000),
        'e_seat':           ('SEED', False),
        'e_ledger':         ('SEED', True),
        # e_stack 要「叠好的手套 / 记下来的花 / 磨掉漆的密码盘」里任两样，
        # 随机撞上的机会已低到 find_seed 在 12000 次里都搜不到，改按三处原选项定向走。
        # e_stack（三样里任两样）埋在 17–28 那串泛化条之后，随机撞上只剩个位数；
        # 指路要同时：拿「叠好的手套」+「磨掉漆的密码盘」而不拿 keepMoli / askBrand / seat_pillar，
        # 焦点挂在「谁也没走向」那一格，并且手里有 calm（否则先被 e_none_tremble 截走）。
        # e_stack / e_heir 是「三样旧物凑两样」「雾子三处记忆全拿」这种极端组合，随机落在个位数；
        # 定向贪心绕不开前面二十几条泛化条，改用实测种子（_tmp 里 30000 局扫出来的），
        # 种子失效才回退到深搜。
        'e_stack':          ('SEEDFIX', 7555, 60000),
        # P5-57 八条新结局：判据换到世界键 / 世界广度 / 回访深度 / 旧物四类，各给一条可复跑实路
        'e_worn_moli':      ('SEED', False),
        'e_brand_moli':     ('SEED', False, 12000),
        'e_old_pair':       ('SEED', True),
        'e_widest':         ('SEED', True),
        'e_thicker':        ('SEED', False),
        'e_thick':          ('SEED', False),
        'e_med_thick':      ('SEED', False),
        'e_med3':           ('SEED', False),
        'e_gamble':         (GreedyPicker({}, True, None, {'f2':'谁也没走向','f3':'未净化'}), True),
        'e_chaos':          (GreedyPicker({}, True, None, {'f2':'谁也没走向','f3':'未净化','b7':'复印','w7':'通讯记录','x7':'扫描'}), True),
        'e_symbiote':       (GreedyPicker({}, True, None, {'b5':'续她的心跳','m5':'挡在她前面','w3':'对准自己','f3':'不再当密钥'}), True),
        'e_observer':       (GreedyPicker({}, True, None, {'f3':'把眼睛'}), True),
        'e_heir':           (GreedyPicker({}, True, None, {'w1':'不该先流血','w2':'这道烙印','w3':'自己算转动','w4':'里面是什么','f3':'口令'}), True),
        # 共谋四线：章末答应越界（pact_*）→ 终章 focus+dim=desire → 直落共谋结局
        'e_cb_bailing':     (GreedyPicker({('bailing','desire'):3, ('bailing','trust'):-2}, True, 'bailing', {'b7':'越界','f3':'越界'}), False),
        'e_cb_mingyan':     (GreedyPicker({('mingyan','desire'):3, ('mingyan','guard'):-2}, True, 'mingyan', {'m7':'越界','f3':'越界'}), False),
        'e_cb_wuzi':        (GreedyPicker({('wuzi','desire'):3, ('wuzi','trust'):-2}, True, 'wuzi', {'w7':'越界','f3':'越界'}), False),
        'e_cb_xiaoman':     (GreedyPicker({('xiaoman','desire'):3, ('xiaoman','guard'):-2}, True, 'xiaoman', {'x7':'越界','f3':'越界'}), False),
    }
    rows = []
    for want, spec in targets.items():
        picker, win = spec[0], spec[1]
        nseed = 0
        lim = 5000
        if spec[0] == 'SEED' and len(spec) == 3:
            win, lim = spec[1], spec[2]
        if spec[0] == 'SEEDFIX':
            sd, lim = spec[1], spec[2]
            rr = random.Random(sd)
            g = Game(story)
            got, path = g.play(RandomPicker(rr), win_minigame=(rr.random() < 0.6))
            if got == want:
                rows.append((want, got, True, len(path)))
                continue
            picker, win, nseed = find_seed(story, want, lim)
            if picker is None:
                rows.append((want, None, False, 0)); continue
        if picker == 'SEED':
            picker, win, nseed = find_seed(story, want, lim)
            if picker is None:
                rows.append((want, None, False, 0)); continue
        g = Game(story)
        got, path = g.play(picker, win_minigame=win)
        ok = (got == want)
        # chaos 需要「非 all」时选赌局；这里用单独策略兜一下
        if not ok and want == 'e_chaos':
            pass
        rows.append((want, got, ok, len(path)))
    out.append('\n## 定向可达性\n')
    out.append('| 目标结局 | 实际走到 | 结果 | 步数 |')
    out.append('|---|---|---|---|')
    for want, got, ok, steps in rows:
        out.append(f'| {want} | {got} | {"OK" if ok else "MISS"} | {steps} |')
    missing = [w for w, g, ok, s in rows if not ok]
    # 随机分布
    out.append(f'\n## 随机周目结局分布（{args.random} 次）\n')
    out.append('| 结局 | 次数 | 占比 |')
    out.append('|---|---|---|')
    for k, v in dist.most_common():
        out.append(f'| {k} | {v} | {v/args.random*100:.2f}% |')
    unreached = [k for k in story['endings'] if k not in dist]
    out.append(f"\n- 随机周目未出现的结局：{', '.join(unreached) if unreached else '无'}")

    txt = '\n'.join(out)
    (ROOT/'tools'/'verify-report.md').write_text(txt, encoding='utf-8')
    print(txt)
    if errs or fails or missing:
        print('\n!!! 未通过：', errs[:5], fails[:2], missing)
        return 1
    print('\nALL CHECKS PASSED')
    return 0

if __name__ == '__main__':
    sys.exit(main())
