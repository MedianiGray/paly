#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""自动接棒：把 tools/next.json 的当前一棒，变成一段可以直接交给新会话执行的提示词。

用法：
  python3 tools/auto.py            # 看当前一棒（人读）
  python3 tools/auto.py --prompt   # 输出给新会话的完整指令（机器/定时任务读）
  python3 tools/auto.py --check    # 队列空则退出码 3（定时任务据此收工）
"""
import argparse, datetime, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
NEXT = ROOT / 'tools' / 'next.json'
REPO = '/home/user/Doubao/chats/38462949388107522/心渊密钥'
PUB = '/home/user/Doubao/chats/38462949388107522/议事厅-repo'
PAGES = 'https://medianigray.github.io/paly/xinyuan/'


def load():
    return json.loads(NEXT.read_text(encoding='utf-8'))


def snapshot():
    """粗口径水位：节点数 + 每章 t 长度。正式数字以 verify 为准，这里只为让提示词不背旧账。"""
    nodes = {}
    for fn in ('story.part1.json', 'story.part2.json'):
        d = json.loads((ROOT / 'src' / fn).read_text(encoding='utf-8'))
        nodes.update(d.get('nodes') or {})
    per = {}
    for n in nodes.values():
        ch = n.get('ch', '（未标章）')
        per[ch] = per.get(ch, 0) + len(n.get('t', '') or '')
    total = sum(per.values())
    top = '、'.join(f'{k.split(" · ")[0]} {v}' for k, v in sorted(per.items(), key=lambda x: -x[1])[:5])
    return f'节点 {len(nodes)} / 正文约 {total} 字（粗口径；{top}）'


def current(d):
    for it in d['items']:
        if not it.get('closed'):
            return it
    return None


def human(d, it):
    L = []
    L.append(f"阶段：{d.get('stage')}　更新：{d.get('updated')}")
    L.append(f"为什么做这一棒：{d.get('why','')}")
    if not it:
        L.append("队列空了：下一阶段要重新立棒。")
        return '\n'.join(L)
    L.append("")
    L.append(f"当前一棒：{it['id']} · {it['title']}")
    L.append(f"判赢标准：{it['done']}")
    L.append(f"验收命令：{it.get('cmd','')}")
    L.append(f"预估：{it.get('est','')}")
    hist = d.get('history') or []
    if hist:
        L.append("")
        L.append("最近收的棒：")
        for h in hist[-3:]:
            L.append(f"  - {h['id']}　{h['at'][:16]}　{h['note']}")
    return '\n'.join(L)


def council_block(it):
    """把接棒会的决议塞进提示词：开工的口径是会议定的，不是我临时想的。"""
    c = it.get('council')
    if not c:
        return ("【接棒会决议】这一棒还没开会。先跑 `python3 tools/moot.py --apply` 让四席把提案撞一遍，"
                "拿到决议（尺子、节点计划、约束）再开工；会没开就写，等于没有对撞。\n\n")
    L = [f"【接棒会决议】会议 {c.get('meeting','')} · 票型均分 {c.get('avg')} → {c.get('verdict')}",
         f"尺子：{c.get('ruler','')}（这一章的生活感靠它数，别退回上一章那把）",
         "节点计划（插在既有链上，不改既有分支；预算按 meeting 给的字数来）："]
    for b in (c.get('beats') or []):
        L.append(f"  - {b['id']}：插在 {b['after']} 后 · 约 {b['budget']} 字 · {b.get('what','')}")
    cons = c.get('constraints') or []
    if cons:
        L.append("会上的硬约束（逐条照做，做完在总结里回执）：")
        L += [f"  - {x}" for x in cons]
    L.append("")
    return '\n'.join(L) + '\n'


def prompt(d, it):
    if not it:
        return ("心渊密钥（paly/xinyuan）的接力队列已空。"
                "请只回一句话：队列已空，需要重新立棒。不要改任何文件。")
    return f"""你是接棒执行者。仓库在 `{REPO}`（git remote `origin` = github.com/MedianiGray/paly，分支 `xinyuan`，SSH 已配好，无需向用户索要任何授权或验证码）。

【这一棒】{it['id']} · {it['title']}
【判赢标准】{it['done']}
【验收命令】{it.get('cmd','python3 tools/verify.py --random 20000')}
{council_block(it)}【当前水位】{snapshot()}
【阶段背景】{d.get('why','')}

执行顺序（不要跳步）：
1. `cd {REPO}`，读 `docs/接力.md` 与 `docs/阶段性总结.md` 最后一节，确认上一棒的口径与教训。
2. 读 `src/story.part1.json` / `src/story.part2.json` 里这一章的节点，按判赢标准扩写：新增节点插在既有链上，不改既有分支；每个新节点要有 `obs`（观测者注释）；生活感必须可数，且用属于该角色的职业本能去数（序章数物件、第二章数钱、第三章数规矩与余量——不要复用同一把尺子）。
3. 改完跑 `python3 tools/verify.py --random 20000`，必须 `ALL CHECKS PASSED` 且该章字数/节点数达标；不达标就继续补，不要提交。
4. `python3 tools/build.py --assets local --out index.html` 重建单文件。
5. 用 Playwright 无头浏览器（chromium 在 `/usr/local/bin/chromium`，本地服务 `python3 -m http.server 8794`）渲染新增节点截图，存 `docs/screens/`；要求 `pageerror` 0、390 视口横向溢出 0 px。
6. `python3 tools/handoff.py --tick {it['id']} --note "<节点数 / 字数 / 关键做法>"`，再 `python3 tools/evolve.py` 刷新水位。
7. 在 `docs/阶段性总结.md` 末尾追加这一棒的收工小节（数字必须来自脚本输出）。
8. 提交并推送：`git add -A && git commit -m "feat({it['id']}): ..." && git push origin HEAD:xinyuan`；然后把 `index.html` 同步到 `{PUB}/xinyuan/index.html`，在那边 `git add xinyuan/index.html && git commit && git fetch && git rebase origin/main && git push origin HEAD:main`，等 60 秒后 `curl -s {PAGES} | wc -c` 确认字节数与本地一致。

硬约束：不改既有分支与既有节点文本（只扩写）；不新增依赖；不删任何设定；不向用户索要登录、验证码、device flow；任何一步失败就停下，把失败原因和已完成的步骤写清楚，不要假报成功。
完成后用 200 字以内汇报：这一棒的数字（节点/字数/verify 结论）、新增了什么、下一棒是什么。"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--prompt', action='store_true')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    d = load(); it = current(d)
    if a.check:
        if it is None:
            print('队列已空'); sys.exit(3)
        hist = d.get('history') or []
        if hist:
            try:
                last = datetime.datetime.fromisoformat(hist[-1]['at'])
                age = (datetime.datetime.now(last.tzinfo) - last).total_seconds() / 60
                if age < 90:
                    print(f"刚收过棒（{int(age)} 分钟前），跳过本次触发"); sys.exit(4)
            except Exception:
                pass
        print(it['id']); return
    print(prompt(d, it) if a.prompt else human(d, it))


if __name__ == '__main__':
    main()
