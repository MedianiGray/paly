#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
paly 最小验收口 · CHECK.md 七条可查层的机器版
挂版本：CHECK v1.0（与根目录 CHECK.md 的条款数须一致）

用法：
  python3 tools/gate.py                     # 全量判，已知欠账按 baseline 记账
  python3 tools/gate.py --list              # 只列明细（每条判在哪个文件）
  python3 tools/gate.py --update-baseline   # 把当前欠账写成 baseline（仅用于首次接闸）
  python3 tools/gate.py --no-baseline       # 硬判（全部欠账都算错）

退出码：0 全绿；3 有新增欠账；4 baseline 里有"已修好但没删"的陈旧条目；5 条款数与 CHECK.md 不一致

设计要点（来自 daometa docs/242、244 的教训）：
  1. 三态：PASS / KNOWN（已知欠账）/ NEW（新增欠账）。**KNOWN 不计入 PASS**，只在结论行分开报。
  2. baseline 只许减不许增：新增欠账即红；某条修好了却没从 baseline 删，也红（防豁免变永久）。
  3. 反向判据必须带词边界：`soundOn` 里含 `undO`，`undo` 不区分大小写会把 24 个项目误判成"兼职"。
"""

import os
import re
import sys
import json
import glob

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
GAMES = os.path.join(ROOT, 'games')
BASELINE = os.path.join(HERE, 'baseline.json')
CHECK_VERSION = 'CHECK v1.0'

# 七条 = CHECK.md「可查层（机器能判，七条）」逐条字面对应
# (编号, 人话, 必须全有 [(正则, 说明)], 必须全无 [(正则, 说明)])
CLAUSES = [
    ('1', '开场有仪式：存在起跑信号，信号前不可操作',
     [(r'countdown|倒计时|开跑|getready|\bready\b|3\s*,\s*2\s*,\s*1', '起跑信号')], []),
    ('2', '每次操作两种反馈：粒子（或位移）与震屏（或抖动）并存',
     [(r'particle|粒子|burst|spark|emitter', '粒子/位移类'),
      (r'shake|震|抖|jitter', '震屏/抖动类')], []),
    ('3', '结束给等级加数据：评级函数含 GODLIKE 与 INVINCIBLE 两词',
     [(r'godlike', 'GODLIKE'), (r'invincible', 'INVINCIBLE')], []),
    ('4', '有声音且零外部文件：现场合成，不引 mp3/wav/CDN',
     [(r'audiocontext|oscillator|createosc|\btone\(', '现场合成音频')],
     [(r'\.mp3\b|\.wav\b|\.ogg\b', '外部音频文件'),
      (r'cdn\.|unpkg|jsdelivr', 'CDN 外链')]),
    ('5', '记录不止一个最高值：paly.<名字>.runs 且截断到五条',
     [(r'paly\.[\w.\-]+\.runs|(RUNS|SAVE)_KEY', 'runs 键'),
      (r'slice\(\s*-\s*5\s*\)|slice\(\s*0\s*,\s*5\s*\)|splice\([^)]*\b5\b|length\s*>\s*5', '截断五条')], []),
    ('6', '标题标 Pro Max：<title> 带 Pro Max',
     [(r'<title>[^<]*pro\s*max', 'title 带 Pro Max')], []),
    ('7', '不兼职：撤销/悔棋/undo/道具/商店/皮肤/签到一律不许出现',
     [], [(r'\bundo\b', 'undo'), (r'悔棋|撤销', '悔棋/撤销'),
          (r'道具|商店|皮肤|签到', '道具/商店/皮肤/签到')]),
]

# 第 0 条硬线：不死页、不空壳（CHECK.md 的 L0 地板）
FLOOR = [
    (r'<script', '含脚本（非死页）'),
]


def scan_one(path):
    """返回 {clause_id: [失败原因...]}"""
    s = open(path, encoding='utf-8', errors='ignore').read()
    miss = {}
    for rx, why in FLOOR:
        if not re.search(rx, s, re.I):
            miss.setdefault('0', []).append('缺' + why)
    if len(s.encode('utf-8')) < 2048:
        miss.setdefault('0', []).append('文件过小（<2KB，疑似空壳）')
    for cid, _desc, musts, nones in CLAUSES:
        bad = [w for rx, w in musts if not re.search(rx, s, re.I)]
        bad += [w for rx, w in nones if re.search(rx, s, re.I)]
        if bad:
            miss[cid] = bad
    return miss


def load_baseline():
    if not os.path.isfile(BASELINE):
        return {}
    j = json.load(open(BASELINE, encoding='utf-8'))
    out = {}
    for it in j.get('known', []):
        out[it['file']] = set(it['clauses'])
    return out


def dump_baseline(known):
    items = [{'file': f, 'clauses': sorted(cs)} for f, cs in sorted(known.items()) if cs]
    doc = {
        'check_version': CHECK_VERSION,
        'note': '已知欠账：每条都是"某项目在某条款上暂未达标"。只许减不许增；修好后须从这里删掉，否则 gate 报陈旧条目。',
        'known': items,
    }
    with open(BASELINE, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
        f.write('\n')
    return doc


def main():
    args = sys.argv[1:]
    files = sorted(glob.glob(os.path.join(GAMES, '*.html')))
    if not files:
        print('gate: games/ 下没有 html，判据无从跑起')
        return 3

    # 条款数与 CHECK.md 一致性：改判据不跟脚本，脚本就要自己报出来
    ck = os.path.join(ROOT, 'CHECK.md')
    if os.path.isfile(ck):
        txt = open(ck, encoding='utf-8').read()
        seg = txt.split('可查层（机器能判，七条）')[-1].split('###')[0]
        n_seg = len(re.findall(r'^\|\s*\d+\s*\|', seg, re.M))
        if n_seg and n_seg != len(CLAUSES):
            print('gate: CHECK.md 写了 %d 条，脚本实现了 %d 条 → 判据与实现不一致' % (n_seg, len(CLAUSES)))
            return 5

    baseline = load_baseline()
    fresh = {}          # file -> 当前实际失败条款
    detail = []
    for p in files:
        name = os.path.basename(p)
        miss = scan_one(p)
        if miss:
            fresh[name] = set(miss.keys())
        detail.append((name, miss))

    if '--list' in args:
        for name, miss in detail:
            if not miss:
                continue
            print('%-22s 缺 %s' % (name, ','.join(sorted(miss))))
            for cid in sorted(miss):
                print('        %s: %s' % (cid, '；'.join(miss[cid])))
        print('共 %d 个项目，%d 个七条全过' % (len(files), len(files) - len(fresh)))
        return 0

    if '--update-baseline' in args:
        # baseline 只能用"干净工作区"生成：拿脏状态生成，会把测试时的坏文件记成永久豁免
        if os.path.isdir(os.path.join(ROOT, '.git')) and '--force' not in args:
            import subprocess
            dirty = [l for l in subprocess.run(
                ['git', '-C', ROOT, 'status', '--porcelain'],
                capture_output=True, text=True).stdout.splitlines()
                if 'tools/' not in l and 'CHECK.md' not in l]
            if dirty:
                print('gate: 工作区有未提交改动，拒绝用它生成 baseline（会记成永久豁免）：')
                for l in dirty[:6]:
                    print('   ', l)
                print('gate: 确认无误后加 --force 重跑')
                return 6
        dump_baseline(fresh)
        print('gate: baseline 已重写，%d 个项目 / %d 条欠账'
              % (len(fresh), sum(len(v) for v in fresh.values())))
        return 0

    hard = '--no-baseline' in args
    known_ok, new_bad, stale = [], [], []
    for name, miss in detail:
        for cid in sorted(miss.keys()):
            if not hard and cid in baseline.get(name, set()):
                known_ok.append((name, cid))
            else:
                new_bad.append((name, cid, '；'.join(miss[cid])))
    if not hard:
        for name, cs in baseline.items():
            remain = fresh.get(name, set())
            for cid in sorted(cs - remain):
                stale.append((name, cid))

    total = len(files)
    clean = total - len(fresh)
    print('gate: %s · %d 个项目 · 七条全过 %d/%d · 已知欠账 %d 条 · 新增 %d 条 · 陈旧 %d 条'
          % (CHECK_VERSION, total, clean, total, len(known_ok), len(new_bad), len(stale)))
    for n, c, why in new_bad[:12]:
        print('  NEW  %-20s 第%s条  %s' % (n, c, why))
    for n, c in stale[:8]:
        print('  STALE %-19s 第%s条 已达标，请从 baseline 删掉' % (n, c))
    if new_bad:
        return 3
    if stale:
        return 4
    print('gate: PASS（已知欠账不计入合格，只是"暂时记着"）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
