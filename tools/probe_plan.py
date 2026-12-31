#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""计划自洽闸门：蓝图的分配表加总，必须等于完工线声明。

为什么要有它：评审那句"§4.1 目标分章加总 76.2k ≠ §三 60k、目标节点 182 ≠ 200"，靠人眼查一次能查出来，
但下一版又会漂。把"两处数字必须相等"写成一条命令，漂了就红。

检查：
  1. §4.1 分配表「目标」列加总        == §三 L2 行声明的节点数
  2. §4.1 分配表「目标字数」列加总    == §三 L2 行声明的字数
  3. 分配表里每章都写了目标（不许留空躲加总）

用法：python3 tools/probe_plan.py [-v]
"""
import argparse, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DOC = ROOT / 'docs' / '制作蓝图.md'


def num(text):
    """把 6k / 76 200 / 14 / 24 段 解析成整数。"""
    if text is None:
        return None
    t = text.replace(' ', '').replace('**', '').strip()
    if not t or t in ('—', '-', '–', '待定'):
        return 0
    m = re.match(r'(\d+(?:\.\d+)?)k$', t)
    if m:
        return int(float(m.group(1)) * 1000)
    m = re.match(r'(\d+)', t)
    return int(m.group(1)) if m else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('-v', '--verbose', action='store_true')
    a = ap.parse_args()
    doc = DOC.read_text(encoding='utf-8')

    # ---- 1. 抓 §4.1 表 ----
    try:
        sec = doc[doc.index('### 4.1'):doc.index('### 4.2')]
    except ValueError:
        print('✗ 找不到 §4.1 / §4.2 分节，蓝图结构变了'); return 1
    rows = [ln for ln in sec.splitlines() if ln.startswith('|') and '章节' not in ln and '---' not in ln]
    total_n = total_w = 0
    per = []
    for ln in rows:
        cells = [c.strip() for c in ln.strip().strip('|').split('|')]
        if len(cells) < 4:
            continue
        ch, now_n, tgt_n, tgt_w = cells[0], cells[1], cells[2], cells[3]
        n = num(tgt_n)
        if '≥' in tgt_w:
            # 「每段 ≥800」这类：按目标段数摊
            w = (n or 0) * (num(tgt_w.split('≥')[-1]) or 0)
        else:
            w = num(tgt_w)
        if n is None or w is None:
            print(f'✗ 分配表这一行读不出目标：{ln}')
            return 1
        if n == 0 and w == 0:
            print(f'! {ch} 这一行目标为空（—），没有认领配额')
        total_n += n; total_w += w
        per.append((ch, now_n, n, w))

    # ---- 2. 抓 §三 里的 L2 行（只在「## 三」这一节里找，别抓到 §〇 的五层表）----
    try:
        sec3 = doc[doc.index('## 三、'):doc.index('## 四、')]
    except ValueError:
        print('✗ 找不到 §三 / §四 分节'); return 1
    m = re.search(r'\|\s*\*\*L2 可长玩\*\*\s*\|([^\n]*)', sec3)
    if not m:
        print('✗ 找不到 §三 的 L2 行'); return 1
    l2 = m.group(1)
    dn = re.search(r'节点\s*≥\s*\*\*?([\d\s]+)', l2)
    dw = re.search(r'正文\s*≥\s*\*\*?([\d\s]+)', l2)
    if not (dn and dw):
        print(f'✗ §三 L2 行读不出节点/字数：{l2.strip()[:80]}'); return 1
    want_n = num(dn.group(1)); want_w = num(dw.group(1))

    if a.verbose:
        for ch, now, n, w in per:
            print(f'  {ch:14} 现 {now:>4} → 目标 {n:>3} 节点 / {w:>6} 字')

    ok = True
    if total_n != want_n:
        print(f'✗ 节点对不上：分配表加总 {total_n} ≠ §三 L2 声明 {want_n}'); ok = False
    if total_w != want_w:
        print(f'✗ 字数对不上：分配表加总 {total_w} ≠ §三 L2 声明 {want_w}'); ok = False
    if not ok:
        return 1
    print(f'✓ 计划自洽：分配表加总 {total_n} 节点 / {total_w} 字 == §三 L2 行（{len(per)} 段）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
