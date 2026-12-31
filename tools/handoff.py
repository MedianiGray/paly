#!/usr/bin/env python3
"""接力棒：把"下一步做什么"写成一份机器读、也给人读的文件。

用法：
  python3 tools/handoff.py            # 看当前这一棒（含是否馊了）
  python3 tools/handoff.py --md       # 打印给未来的我看的那份（同时覆写 docs/接力.md）
  python3 tools/handoff.py --tick P2-1 --note "序章做到 14 节点"
  python3 tools/handoff.py --check    # 只做体检：每棒的 done 可判定吗？过期了吗？（CI/收工前跑）
"""
import argparse, datetime, io, json, re, sys

PATH = 'tools/next.json'
MD = 'docs/接力.md'
STALE_HOURS = 72
VAGUE = ('更好', '完善', '优化', '加强', '丰富', '提升', '打磨', '润色')

def load():
    d = json.load(io.open(PATH, encoding='utf-8'))
    return d

def save(d):
    d['updated'] = datetime.datetime.now().astimezone().isoformat(timespec='seconds')
    io.open(PATH, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=1))

def age_hours(d):
    try:
        t = datetime.datetime.fromisoformat(d['updated'])
    except Exception:
        return 1e9
    now = datetime.datetime.now().astimezone()
    if t.tzinfo is None:
        t = t.astimezone()
    return (now - t).total_seconds() / 3600

def current(d):
    for it in d['items']:
        if not it.get('closed'):
            return it
    return None

def verdicts(d):
    out = []
    for it in d['items']:
        if it.get('closed'):
            continue
        done = (it.get('done') or '').strip()
        if not done:
            out.append((it['id'], 'done 是空的：这棒没法判输赢'))
        elif not re.search(r'\d', done) and '`' not in done:
            out.append((it['id'], 'done 里没有数字也没有命令：判不了'))
        elif any(w in done for w in VAGUE):
            out.append((it['id'], 'done 里有形容词式标准（%s）：写坏了' % '/'.join([w for w in VAGUE if w in done])))
    return out

def render_md(d):
    cur = current(d)
    age = age_hours(d)
    L = []
    L.append('# 接力 · 给下一轮的我\n')
    L.append('> 这份文件由 `tools/handoff.py --md` 生成，别手改正文；要改就改 `tools/next.json` 再生成。\n')
    L.append(f"**更新** {d['updated']}（{age:.1f} 小时前）· **阶段** {d['stage']}\n")
    if age > STALE_HOURS:
        L.append(f"> ⚠️ 这棒已经放了 {age/24:.1f} 天，可能馊了：先跑一遍门禁确认现状，再决定接不接。\n")
    L.append('## 我这轮为什么停在这\n')
    L.append(d['why'] + '\n')
    if (d.get('user_note') or '').strip():
        L.append('## 你留给我的话\n')
        L.append('> ' + d['user_note'].strip().replace('\n', '\n> ') + '\n')
    if cur:
        L.append('## 下一棒（唯一）\n')
        L.append(f"**{cur['id']} · {cur['title']}**\n")
        L.append(f"- 为什么先做这个：{cur['why']}")
        L.append(f"- 判赢的标准：{cur['done']}")
        L.append(f"- 收工命令：`{cur['cmd']}`")
        L.append(f"- 预算：{cur['est']}\n")
        L.append('## 开工顺序（照这个来，不要即兴）\n')
        L.append('1. 读 `docs/施工单.md` 和 `docs/水位.md`，确认没有降档项')
        L.append(f"2. 做 {cur['id']}，做完先跑 `{cur['cmd']}`")
        L.append('3. `python3 tools/evolve.py` 重算水位，把新数字写回 `tools/next.json` 的 history')
        L.append('4. `python3 tools/handoff.py --tick %s` 推下一棒，再 commit + push\n' % cur['id'])
    else:
        L.append('## 队列空了\n')
        L.append('P2 全部完成。下一步该做的事：读 `docs/总安排.md` 的 P3，按同样的格式新开一队。\n')
    if d.get('need_user'):
        L.append('## 只有本人能做的（别自己硬闯）\n')
        for x in d['need_user']:
            L.append('- ' + x)
        L.append('')
    if d.get('blocked'):
        L.append('## 卡住了的\n')
        for x in d['blocked']:
            L.append('- ' + x)
        L.append('')
    L.append('## 队列（按顺序，不许跳）\n')
    L.append('| 棒 | 事 | 判赢标准 |')
    L.append('|---|---|---|')
    for it in d['items']:
        mark = '✅' if it.get('closed') else ('▶' if it is cur else '·')
        L.append(f"| {mark} {it['id']} | {it['title']} | {it['done']} |")
    L.append('')
    if d.get('history'):
        L.append('## 最近发生过什么（怕你忘了）\n')
        for h in d['history'][-4:]:
            L.append(f"- {h['at'][:16].replace('T',' ')} · {h.get('id') or h.get('beat') or '?'}：{h.get('note') or h.get('result') or ''}")
        L.append('')
    return '\n'.join(L)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--md', action='store_true')
    ap.add_argument('--tick')
    ap.add_argument('--note', default='')
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--say', help='本人留给下一轮的话（会原样出现在 docs/接力.md 顶部）')
    a = ap.parse_args()
    d = load(); bad = verdicts(d)

    if a.say is not None:
        d['user_note'] = a.say
        save(d); io.open(MD, 'w', encoding='utf-8').write(render_md(d))
        print('已记下，下一轮开工第一眼就会看到：' + a.say)
        return

    if a.tick:
        hit = [x for x in d['items'] if x['id'] == a.tick]
        if not hit:
            print('没有这一棒：' + a.tick); sys.exit(1)
        it = hit[0]
        it['closed'] = True
        d.setdefault('history', []).append({
            'at': datetime.datetime.now().astimezone().isoformat(timespec='seconds'),
            'id': it['id'], 'note': a.note or '（没写备注，下一轮的我只能自己猜）'})
        save(d)
        nxt = current(d)
        print(f'已收 {it["id"]}。下一棒：' + (f'{nxt["id"]} · {nxt["title"]}' if nxt else '队列空了'))
        return

    if a.check:
        age = age_hours(d)
        print(f'更新：{d["updated"]}（{age:.1f} 小时前）')
        if age > STALE_HOURS:
            print(f'✗ 超过 {STALE_HOURS} 小时没更新：棒子馊了')
        for i, why in bad:
            print(f'✗ {i}: {why}')
        if bad or age > STALE_HOURS:
            sys.exit(1)
        print('✓ 接力棒可判、未过期')
        return

    text = render_md(d)
    if a.md:
        io.open(MD, 'w', encoding='utf-8').write(text)
        print('已写入 ' + MD)
    print(text)

if __name__ == '__main__':
    main()
