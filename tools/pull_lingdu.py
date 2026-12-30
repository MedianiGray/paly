#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
pull_lingdu.py —— 从灵度工坊的 refs 参考库拉"给养"进本项目。

灵度（github.com/MedianiGray/lingdu，站点 medianigray.github.io/lingdu）是用户自己的信息处理中心，
`data/ref/links.json` 里存着他长期收集的素材条目（date/title/author/url/source/category/why/kind）。
本脚本按"与心渊有关"的判据筛一遍，写成 docs/外部给养.md，让两个项目相互给养：
  灵度收集 → 心渊消费（哪一条能用在叙事/世界/技术/表现哪一层）→ 心渊回写（用了哪条、得到了什么）

用法：python3 tools/pull_lingdu.py [--top 40]
"""
import json, os, re, sys, urllib.request, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'docs', '外部给养.md')
SRC = 'https://raw.githubusercontent.com/MedianiGray/lingdu/main/data/ref/links.json'

WANT_CATS = ('游戏与交互', '建站与前端', 'AI 与大模型', '编程与教程', '网文与小说', '影视与动漫', '思想与心性')
KW = re.compile(r'互动|剧情|叙事|开放世界|游戏|视觉小说|galgame|像素|氛围|世界|角色|立绘|动效|界面|演出|文字')
# 关键词 → 本项目哪一层能吃
LAYER = [
    (r'开放世界|世界|地图|探索|涌现', 'L—世界层'),
    (r'剧情|叙事|角色|对白|结局|线', 'L2 内容'),
    (r'互动|游戏|玩法|机制', 'L3 系统即隐喻'),
    (r'AI|模型|生成|技术|引擎', 'L4 技术映射'),
    (r'界面|动效|网页|前端|演出|视觉|氛围|像素', 'L5 表现'),
]


def layer_of(text):
    hits = [tag for pat, tag in LAYER if re.search(pat, text)]
    return ' / '.join(dict.fromkeys(hits)) or '待判'


def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode('utf-8'))


def main():
    top = 40
    if '--top' in sys.argv:
        top = int(sys.argv[sys.argv.index('--top') + 1])
    try:
        links = fetch(SRC)
        origin = '在线拉取成功：%s' % SRC
    except Exception as e:
        links, origin = [], '拉取失败（%s），本轮跳过' % e

    picks = []
    for e in links:
        t = e.get('t', '') or ''
        blob = ' '.join([t, e.get('c', '') or '', e.get('w', '') or '', e.get('k', '') or ''])
        score = 0
        if (e.get('c') or '') .strip() in WANT_CATS:
            score += 2
        if KW.search(blob):
            score += 3
        if re.search(r'互动|剧情|视觉小说|开放世界|涌现', blob):
            score += 3
        if score >= 5:
            picks.append((score, e))
    picks.sort(key=lambda x: (-x[0], x[1].get('d', '')))

    L = []
    A = L.append
    A('# 外部给养：从灵度 refs 拉来的可用条目')
    A('')
    A('> 自动生成，别手改正文；改判据请改 `tools/pull_lingdu.py`。手工笔记写在文末『手工笔记』一节，脚本会保留。')
    A('> 生成时间 %s　·　%s　·　源库共 %d 条，命中 %d 条，本轮列 %d 条。' %
      (datetime.datetime.now().strftime('%Y-%m-%d %H:%M'), origin, len(links), len(picks), min(top, len(picks))))
    A('')
    A('两个项目的关系：**灵度负责收集与拆解，心渊负责把可用的部分变成可玩的东西。**')
    A('')
    A('| 日期 | 条目 | 作者 | 能用在 | 为什么收（灵度原话，截断） |')
    A('|---|---|---|---|---|')
    for score, e in picks[:top]:
        why = re.sub(r'\s+', ' ', e.get('w', '') or '')[:90]
        A('| %s | [%s](%s) | %s | %s | %s |' %
          (e.get('d', ''), (e.get('t', '') or '')[:38], e.get('u', ''), e.get('a', '') or '—',
           layer_of(' '.join([e.get('t', ''), e.get('c', ''), e.get('w', '')])), why))
    A('')
    A('## 手工笔记（脚本保留）')
    A('')
    if os.path.exists(OUT):
        old = open(OUT, encoding='utf-8').read()
        if '## 手工笔记' in old:
            tail = old.split('## 手工笔记', 1)[1]
            L.extend(tail.strip('\n').splitlines()[2:] or [])
    A('- 例：某条 → 用在了第几章/哪个机制 → 结论（用了之后判据有没有变）')

    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('\n'.join(L) + '\n')
    print('picked %d / %d →' % (len(picks), len(links)), OUT)


if __name__ == '__main__':
    main()
