#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""close_beat.py —— 判赢达标就当场关棒，把"向上"接成环。

为什么要有它：工坊的 `_auto_fill` 只看 `tools/next.json` 里第一件没关的活。
如果没人把关棒这一步写死，会把同一棒反复立成活、反复开会、反复交单——那不是向上，是原地磨。
所以"判赢"必须可计算、可执行：从 `tools/verify-report.md` 取真数，对着这一棒 `done` 里的
`≥N` 门槛比，够了就把 `closed` 置真、把"现 x / y"改写成真数、往 history 记一条。

用法：
  python3 tools/close_beat.py            # 判当前一棒，够了就关
  python3 tools/close_beat.py --dry      # 只判不写
  python3 tools/close_beat.py --id P2-5  # 判指定的一棒
"""
import json, os, re, sys, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NEXT = os.path.join(ROOT, 'tools', 'next.json')
REPORT = os.path.join(ROOT, 'tools', 'verify-report.md')

CHAP = re.compile(r'序章|间章|第[一二三四五六七八九十]+章|终章|结局|回廊')


def rows():
    """verify-report.md 的分章表 → {名称: (节点数, 字数)}，另加 '合计'。"""
    out = {}
    if not os.path.exists(REPORT):
        return out
    for line in open(REPORT, encoding='utf-8'):
        if not line.startswith('|'):
            continue
        cells = [c.strip() for c in line.strip().strip('|').split('|')]
        if len(cells) != 3:
            continue
        name, n, w = cells
        if name in ('合计',) or CHAP.search(name):
            try:
                out[name] = (int(n), int(w))
            except ValueError:
                pass
    return out


def pick(table, text):
    """判赢那句话点了哪一章就取哪一章，没点就取合计。"""
    hits = [k for k in table if k != '合计' and re.search(re.escape(k.split(' · ')[0]), text)]
    if hits:
        return hits[0], table[hits[0]]
    if '合计' in table:
        return '合计', table['合计']
    return None, (0, 0)


def close_event_beat(cur, d, need, dry):
    """事件池口径：从 probe_world.py 的真输出取数，声明够多且一条都不死才算达标。"""
    import subprocess
    out = subprocess.run([sys.executable, 'tools/probe_world.py'], cwd=ROOT, capture_output=True, text=True).stdout
    m = re.search(r'声明 (\d+) 条，亮过 (\d+) 条，死事件 (\d+) 条', out)
    if not m:
        print('不判：探针没给出事件池数字（输出变了？）'); return 3
    n, lit, dark = map(int, m.groups())
    dead = re.search(r'死内容：(.+)', out)
    dead_txt = dead.group(1).strip() if dead else '无'
    met = n >= need and dark == 0 and dead_txt == '无'
    print(('关棒：' if met else '未达标：') + f"{cur['id']} {cur['title']} —— 事件池声明 {n}（需 {need}）、亮过 {lit}、死事件 {dark}、死内容 {dead_txt}")
    if dry:
        return 0
    tbl = rows()
    nm = pick(tbl, cur.get('title', ''))[0] or pick(tbl, cur.get('done', ''))[0]
    ev_ok, ev_txt = evidence_gate(nm or '合计')   # 结构够了不算完，还要证据够（章名取 title，2027-01-01 修 name 未定义）
    if met and not ev_ok:
        print(f"证据不足，不签字：{cur['id']} {cur['title']} —— {ev_txt}")
        if not dry:
            cur['need_user'] = f'证据缺口：{ev_txt}'
            json.dump(d, open(NEXT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        return 3
    if met and not cur.get('closed'):
        cur['closed'] = True
        d.setdefault('history', []).append({
            'at': datetime.datetime.now().astimezone().isoformat(timespec='seconds'),
            'id': cur['id'], 'beat': cur['id'], 'title': cur['title'],
            'result': f'判赢达标并关棒（事件池 {n} 条全部亮过，死内容 {dead_txt}）',
        })
        d['updated'] = datetime.datetime.now().astimezone().isoformat(timespec='seconds')
        json.dump(d, open(NEXT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        nxt = next((x for x in d['items'] if not x.get('closed')), None)
        print('下一棒：' + (f"{nxt['id']} {nxt['title']}" if nxt else '无（本阶段全部关完，该抬阶段了）'))
    return 0



def close_cmd_beat(cur, d, dry):
    """命令口径的棒：done 里不写字数，就在 cmd 里写一条能跑的命令，退出码 0 才签字。
    这是"凡完成必须有命令"那条元规矩落到关棒环节——不许拿"我实测过"当签字。"""
    import subprocess
    cmd = (cur.get('cmd') or '').strip()
    if not cmd:
        print(f"不判：{cur['id']} {cur['title']} 既不是节点/字数口径，也没有 cmd 可跑")
        return 3
    r = subprocess.run(cmd, shell=True, cwd=ROOT, capture_output=True, text=True)
    tail = (r.stdout or '').strip().splitlines()[-1:] or (r.stderr or '').strip().splitlines()[-1:]
    ok = r.returncode == 0
    print(('关棒：' if ok else '未达标：') + f"{cur['id']} {cur['title']} —— `{cmd}` 退出码 {r.returncode}：{tail[0] if tail else ''}")
    if dry:
        return 0
    if ok and not cur.get('closed'):
        cur['closed'] = True
        d.setdefault('history', []).append({
            'at': datetime.datetime.now().astimezone().isoformat(timespec='seconds'),
            'id': cur['id'], 'beat': cur['id'], 'title': cur['title'],
            'result': f'判赢达标并关棒（`{cmd}` 退出码 0）',
        })
        d['updated'] = datetime.datetime.now().astimezone().isoformat(timespec='seconds')
        json.dump(d, open(NEXT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        nxt = next((x for x in d['items'] if not x.get('closed')), None)
        print('下一棒：' + (f"{nxt['id']} {nxt['title']}" if nxt else '无（本阶段全部关完，该抬阶段了）'))
    return 0 if ok else 3


def evidence_gate(name):
    """证据闸门：字数/节点够了也不签字——那一章还得有理念与世界层的硬证据。
    返回 (ok, 说明)。性质上这是「量变加速 ≠ 升维」的防呆：工坊越勤快，越容易只看结构数。"""
    import subprocess
    base = name.split(' · ')[0].split('·')[0].strip() if name != '合计' else None
    cmd = [sys.executable, 'tools/probe_evidence.py'] + (['--chapter', base] if base else [])
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
    if r.returncode == 0:
        return True, '证据齐'
    miss = [ln.strip() for ln in r.stdout.splitlines() if ln.startswith('|') and '缺 ' in ln]
    detail = ''
    for ln in miss:
        cells = [c.strip() for c in ln.strip('|').split('|')]
        if len(cells) >= 8:
            detail += f"{cells[0]}：{cells[-1]}；"
    return False, detail or '证据闸门未过（明细见 tools/probe_evidence.py 输出）'

def main():
    dry = '--dry' in sys.argv
    want = os.environ.get('ORC_TICK') or None   # 工坊跑管线时把这一棒塞进环境：判赢只判这一棒，别顺手判到下一棒
    if '--id' in sys.argv:
        want = sys.argv[sys.argv.index('--id') + 1]
    d = json.load(open(NEXT, encoding='utf-8'))
    cur = None
    for it in d['items']:
        if want:
            if it['id'] == want:
                cur = it
                break
        elif not it.get('closed'):
            cur = it
            break
    if not cur:
        print('没有要判的棒（全部已关）')
        return 0

    done = cur.get('done', '')
    # 指标棒（next.json 带 metric）不能走事件池：它的数只有一条命令能算（2027-01-01 P4-1 误判成事件池）
    if cur.get('metric'):
        return close_cmd_beat(cur, d, dry)
    # 探针棒写的是「probe_run ≥5 条」，别被事件池口径的「≥N 条」抢走（2027-01-01：P3-5-b 被误判成事件池）
    if cur.get('cmd') and re.search(r'探针|probe', cur.get('title', '') + done + cur['cmd']):
        return close_cmd_beat(cur, d, dry)
    need_ev = [int(x) for x in re.findall(r'≥\s*(\d+)\s*条', done)]
    if need_ev and not re.search(r'节点\s*≥\s*\d+|正文\s*≥\s*\d+', done):
        return close_event_beat(cur, d, need_ev[0], dry)
    if not re.search(r'节点\s*≥\s*\d+|正文\s*≥\s*\d+|≥\s*\d+\s*个\s*place', done):
        # 机制棒（世界层 / 闸门 / 探针）的判赢不是字数：以前这里只会说"不判"，
        # 等于机制类工作永远签不了字。现在改成"跑它自己写的命令"，退出码 0 才算达标。
        return close_cmd_beat(cur, d, dry)
    table = rows()
    # 章名先看 title：done 里会出现「接在第一章后」这种顺带提及，按 done 取会判到别的章上
    # （2027-01-01 就误把间章判成第一章 36 / 9006 并签了字，这行是那次的修正）。
    name, (n, w) = pick(table, cur.get('title', '')) if pick(table, cur.get('title', ''))[0] else pick(table, done)
    if name is None:
        print(f"不判：{cur['id']} 的判赢里点不到具体章节，报告里也没有合计行")
        return 3
    need_n = [int(x) for x in re.findall(r'节点\s*≥\s*(\d+)', done)]
    need_w = [int(x) for x in re.findall(r'正文\s*≥\s*(\d+)', done)]
    need_p = [int(x) for x in re.findall(r'≥\s*(\d+)\s*个\s*place', done)]
    okN = (not need_n) or n >= need_n[0]
    okW = (not need_w) or w >= need_w[0]
    okP = True
    if need_p:
        meta = {}
        for f in ('src/story.part1.json', 'src/story.part2.json'):
            try:
                meta.update((json.load(open(os.path.join(ROOT, f), encoding='utf-8')).get('meta') or {}))
            except Exception:
                pass
        okP = len(meta.get('places') or {}) >= need_p[0]
    met = okN and okW and okP

    # 把「（现 x / y）」改写成真数，不管达没达
    newdone = re.sub(r'（现\s*[^）]*）', f'（现 {n} / {w}）', done)
    tail = f"{name}：节点 {n}（需 {need_n[0] if need_n else '—'}）+ 正文 {w}（需 {need_w[0] if need_w else '—'}）"
    if met:
        print(f"关棒：{cur['id']} {cur['title']} —— {tail} → 判赢达标")
    else:
        print(f"未达标：{cur['id']} {cur['title']} —— {tail}")

    if dry:
        return 0
    cur['done'] = newdone
    if met and not cur.get('closed'):
        cur['closed'] = True
        d.setdefault('history', []).append({
            'at': datetime.datetime.now().astimezone().isoformat(timespec='seconds'),
            'id': cur['id'], 'beat': cur['id'], 'title': cur['title'], 'result': f'判赢达标并关棒（{n} / {w}）',
        })
    d['updated'] = datetime.datetime.now().astimezone().isoformat(timespec='seconds')
    json.dump(d, open(NEXT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    nxt = next((x for x in d['items'] if not x.get('closed')), None)
    print('下一棒：' + (f"{nxt['id']} {nxt['title']}" if nxt else '无（本阶段全部关完，该抬阶段了）'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
