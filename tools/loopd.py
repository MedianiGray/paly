#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""loopd · 工坊自己的驱动循环（不靠任何外部定时任务服务）。

为什么要有它：
  上一轮以前，接棒靠的是外部的"到点提醒"——那是别人的钟，不是工坊的表。
  这个工具把「谁接着干」变成工坊自己的事：队列、开会、开工单、跑闸门、签字、记账，全在仓库里闭环。
  人的位置只有一个：字数棒要有人（或某个模型席）真的写字。其余环节都该自己走。

做什么（一次 tick）：
  1. 读 tools/next.json，没有未关的棒就退出码 3（收工）。
  2. 这一棒还没开会 → 跑 tools/moot.py --apply，把决议写回队列。
  3. 带 cmd 的棒（机制/指标口径）：直接跑它的命令，退出码 0 就关棒 —— 这类工作工坊能自己完成。
  4. 字数棒：写一张工单 docs/orders/<棒 id>.md（含判赢、插位、尺子、上一棒遗留），退出码 4 等执笔。
  5. 每次都跑 verify（快档）并把结果追加到 docs/loop.log：让"跑过没有"有账可查。

用法：
  python3 tools/loopd.py --plan           # 只说这一步会做什么
  python3 tools/loopd.py --once           # 跑一次 tick（cron 每 20 分钟调一次这个）
  python3 tools/loopd.py --watch 1200     # 前台常驻：每 1200 秒一次
  python3 tools/loopd.py --install        # 装进本机 crontab（工坊自己的表）
  python3 tools/loopd.py --uninstall

退出码：0 = 干完一件事；3 = 队列空了；4 = 等执笔（工单已写）
"""
import argparse, datetime, json, os, pathlib, subprocess, sys, time

ROOT = pathlib.Path(__file__).resolve().parent.parent
NEXT = ROOT / 'tools' / 'next.json'
ORDERS = ROOT / 'docs' / 'orders'
LOGS = ROOT / 'docs' / 'loop.log'
PY = sys.executable
CRON_TAG = '# xinyuan-loopd'
TZ = datetime.timezone(datetime.timedelta(hours=8))


def now():
    return datetime.datetime.now(TZ).strftime('%Y-%m-%d %H:%M')


def log(msg):
    LOGS.parent.mkdir(parents=True, exist_ok=True)
    with LOGS.open('a', encoding='utf-8') as f:
        f.write(f'- {now()} {msg}\n')


def load():
    return json.loads(NEXT.read_text(encoding='utf-8'))


def current(d):
    return next((x for x in d['items'] if not x.get('closed')), None)


def run(cmd, timeout=1800):
    t0 = time.time()
    r = subprocess.run(cmd, shell=True, cwd=ROOT, capture_output=True, text=True, timeout=timeout)
    tail = ((r.stdout or '').strip().splitlines() or (r.stderr or '').strip().splitlines() or [''])[-1]
    return r.returncode, tail, round(time.time() - t0, 1)


def write_order(beat, d):
    """字数棒：把该写什么、写在哪、怎么验收，写成一张谁接手都能照做的工单。"""
    ORDERS.mkdir(parents=True, exist_ok=True)
    f = ORDERS / f'{beat["id"]}.md'
    sc = (beat.get('council') or {}).get('scenes') or beat.get('scenes') or []
    lines = [f'# 工单 {beat["id"]} · {beat.get("title","")}', '',
             f'- 开单：{now()}（loopd 自动，不依赖外部定时）',
             f'- 判赢：{beat.get("done","")}',
             f'- 验收命令：`{beat.get("cmd","（未写）")}`',
             f'- 为什么：{beat.get("why","")}', '']
    if sc:
        lines.append('## 要写的场次')
        for x in sc:
            lines.append(f'- `{x.get("id")}`（插在 `{x.get("after")}` 后，{x.get("ch")}）：{x.get("what","")}')
        lines.append('')
    lines += ['## 执笔时必须守的', '- 只扩写，不改既有节点文本与既有分支；新节点要带 obs',
              '- 生活感用该角色自己的职业本能去数，不要复用上一章的尺子',
              '- 写完立刻跑验收命令；红了就别提交，改到绿为止', '',
              '## 归档步骤', '1) `python3 tools/verify.py --random 20000`',
              '2) `python3 tools/build.py --assets local --out index.html`',
              '3) 浏览器探针（`tools/probe_*_ui.py`）pageerror 0、390 视口溢出 0px',
              '4) `python3 tools/handoff.py --tick <本棒> --note "<数字/做法>"`',
              '5) 本工具 `--once` 会在下一轮把签字、水位、账本都走完', '']
    f.write_text('\n'.join(lines), encoding='utf-8')
    return f


def tick(dry=False):
    d = load()
    beat = current(d)
    if not beat:
        print('队列空了：没有未关的棒。退出码 3（收工）')
        log('收工：队列空')
        return 3
    print(f'当前一棒：{beat["id"]} {beat.get("title","")}')
    log(f'取棒 {beat["id"]}')
    # ① 会没开就别写：先让四席对撞一遍
    if not beat.get('council'):
        print('还没开会 → 跑 tools/moot.py --apply')
        if dry:
            return 0
        rc, tail, sec = run(f'{PY} tools/moot.py --apply')
        log(f'开会 rc={rc} {tail} ({sec}s)')
        d = load(); beat = current(d) or beat
        beat = current(load()) or beat
        if not (current(load()) or {}).get('council'):
            print(f'会议没给决议（rc={rc}）：{tail} —— 不写工单，交回作者席')
            return 4
    # ② 机制/指标棒：命令能算，工坊自己算完自己签
    if beat.get('cmd') and beat.get('metric'):
        print(f'指标棒：跑 `{beat["cmd"]}`')
        if dry:
            return 0
        rc, tail, sec = run(beat['cmd'])
        log(f'指标命令 rc={rc} {tail} ({sec}s)')
        if rc == 0:
            rc2, tail2, _ = run(f'{PY} tools/close_beat.py --id {beat["id"]}')
            log(f'签字 rc={rc2} {tail2}')
            print(f'已关棒：{tail2}')
            return 0
        print(f'指标还没到线（{tail}）→ 写工单等执笔')
    # ③ 字数棒或未达标：开工单
    if dry:
        print('会开一张工单（--plan 不写）')
        return 4
    f = write_order(beat, d)
    print(f'已开工单：{f.relative_to(ROOT)}（等执笔）')
    log(f'开工单 {beat["id"]}')
    # ④ 顺带跑一遍快档 verify，把"现在是什么样"记成账
    rc, tail, sec = run(f'{PY} tools/verify.py --random 2000')
    log(f'快档 verify rc={rc} {tail} ({sec}s)')
    return 4


def install():
    line = f'*/20 * * * * cd {ROOT} && {PY} tools/loopd.py --once >> docs/loop.log 2>&1 {CRON_TAG}'
    cur = subprocess.run(['crontab', '-l'], capture_output=True, text=True)
    body = '' if cur.returncode != 0 else cur.stdout
    body = '\n'.join(l for l in body.splitlines() if CRON_TAG not in l)
    new = (body + '\n' if body.strip() else '') + line + '\n'
    subprocess.run(['crontab', '-'], input=new, text=True, check=True)
    print('已装进本机 crontab（工坊自己的表，不依赖外部服务）：')
    print('  ' + line)


def uninstall():
    cur = subprocess.run(['crontab', '-l'], capture_output=True, text=True)
    body = '' if cur.returncode != 0 else cur.stdout
    new = '\n'.join(l for l in body.splitlines() if CRON_TAG not in l)
    subprocess.run(['crontab', '-'], input=new + ('\n' if new.strip() else ''), text=True, check=True)
    print('已从本机 crontab 移除 loopd')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--once', action='store_true')
    ap.add_argument('--plan', action='store_true')
    ap.add_argument('--watch', type=int, default=0)
    ap.add_argument('--install', action='store_true')
    ap.add_argument('--uninstall', action='store_true')
    a = ap.parse_args()
    if a.install:
        return install() or 0
    if a.uninstall:
        return uninstall() or 0
    if a.watch:
        print(f'常驻：每 {a.watch}s 一次 tick（Ctrl-C 退出）')
        while True:
            try:
                tick()
            except KeyboardInterrupt:
                return 0
            except Exception as e:
                log(f'异常 {type(e).__name__}: {e}')
                print(f'本轮异常：{e}')
            time.sleep(a.watch)
    return tick(dry=a.plan)


if __name__ == '__main__':
    sys.exit(main())
