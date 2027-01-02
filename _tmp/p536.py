# -*- coding: utf-8 -*-
"""P5-36：条件分支 99 → 124（二十五道门）。
这一轮门不再只挂 flag：九处岔口上叠了三种门——
  · allTrust>=1/2/3  —— 关系还没走到那一步，这句话说不出口
  · flagsAll / flagsCount —— 两件旧事都问过，才问得动第三件
  · notFlag          —— 走过另一条路的人，换一套写法
全部指向该岔口已有目标，既有路径一条不动。"""
import json, pathlib

R = pathlib.Path(__file__).resolve().parent.parent
F1, F2 = R / 'src/story.part1.json', R / 'src/story.part2.json'

# 节点: [(条件, 锁文案, 目标, 选项正文)]
NEW = {
 'qc9': [
   ({'allTrust': 1}, '四个人的信任都至少一格', 'c10a',
    '按她教的那套，先在自己手背上把编号写一遍'),
   ({'flag': 'mark_volume'}, '在档案上调过卷号', 'c10a',
    '照标卷号的手法，先给这叠纸补个卷标'),
   ({'flag': 'sawTank'}, '推门看过那个水箱', 'c10a',
    '像看水箱那样，把涂黑那层墨对着灯照一遍'),
 ],
 'b5x': [
   ({'flag': 'scarSeen'}, '记住过她右手虎口那道旧疤', 'c6',
    '照记疤那样，先记住她切回路的顺序'),
   ({'allTrust': 1}, '四个人的信任都至少一格', 'c6',
    '先按住自己左手的穴位，把频率让出去一半'),
 ],
 'qk2': [
   ({'flag': 'ask_coin'}, '问过那枚硬币是谁留的', 'w1b',
    '先问这枚弹壳跟那枚硬币是不是一路来的'),
   ({'flag': 'read_coin_year'}, '认得硬币背面的年份', 'w1b',
    '照认硬币年份那样，先认这两位数是几几年的'),
   ({'flagsCount': {'flags': ['ask_coin', 'ask_missing_file', 'ask_borrower'], 'min': 2}},
    '硬币、缺页、借枪里至少问过两件', 'w1b',
    '把这几件事并在一起问：硬币、缺页、借枪'),
 ],
 'qw2a': [
   ({'flag': 'ask_borrower'}, '问过借枪的人是谁', 'w2b',
    '先问她借枪那晚是不是也没吃上饭'),
   ({'flag': 'saw_worn_key'}, '看过那把磨秃的钥匙', 'w2b',
    '照看那把磨秃的钥匙那样，先看她筷子磨的是哪一头'),
   ({'allTrust': 1}, '四个人的信任都至少一格', 'w2b',
    '先把面拨一半给她，再开口'),
 ],
 'qk4': [
   ({'flag': 'ask_borrower'}, '问过借枪的人是谁', 'w3',
    '先问她借枪那个人受的伤，是谁缝的'),
   ({'flag': 'ask_missing_file'}, '问过那份缺页的调阅记录', 'w3',
    '把缺页那件事跟药箱一起摆出来'),
   ({'flagsAll': ['ask_coin', 'ask_borrower']}, '硬币和借枪两件事都问过', 'w3',
    '把硬币和借枪两件事一起摊开问'),
 ],
 'r_store': [
   ({'flag': 'starMapMissed'}, '星图上失过一次手', 'x2',
    '照星图失手那次，先看一眼招牌上的字'),
   ({'allTrust': 2}, '四个人的信任都至少两格', 'x2',
    '先回柜台把灯关了，再出去'),
   ({'notFlag': 'brave'}, '没冲进走廊的那一次', 'x2',
    '按更稳的那一套，先扶住门再出去'),
 ],
 'x2r': [
   ({'flag': 'starMapMissed'}, '星图上失过一次手', 'x3',
    '照星图失手那样，先把糖纸的折痕认清'),
   ({'allTrust': 3}, '四个人的信任都至少三格', 'x3',
    '先蹲下来，把糖纸摊在膝盖上'),
   ({'flag': 'ask_coin'}, '问过那枚硬币是谁留的', 'x3',
    '先问她那枚硬币还在不在药盒里'),
 ],
 'qz4b': [
   ({'flag': 'metWuzi'}, '在瓦砾边叫住过那个清洁工', 'z4y',
    '按瓦砾边学到的那样，先看纸的折向'),
   ({'flag': 'sawTank'}, '推门看过那个水箱', 'z4y',
    '像量水箱那样，先量这三张纸的边距'),
   ({'flagsAll': ['ask_urgent', 'ask_same_type']}, '「急」字和同型分开挂两件事都问过', 'z4y',
    '把「急」字和同型分开挂两件事一起摆给岑'),
 ],
 'qz5': [
   ({'flag': 'ask_missing_file'}, '问过那份缺页的调阅记录', 'z6y',
    '先把缺页那页的页码跟这段波形对上'),
   ({'flag': 'ask_urgent'}, '问过那个「急」字是谁写的', 'z6y',
    '先问那个「急」字是不是也写在这份记录上'),
 ],
}

cache = {F1.name: json.loads(F1.read_text(encoding='utf-8')),
         F2.name: json.loads(F2.read_text(encoding='utf-8'))}
WHERE = {}
for name, d in cache.items():
    for k in NEW:
        if k in d['nodes']:
            WHERE[k] = F1 if name == F1.name else F2
assert len(WHERE) == len(NEW), ('找不到节点', [k for k in NEW if k not in WHERE])

total = 0
for nid, lst in NEW.items():
    f = WHERE[nid]
    N = cache[f.name]['nodes']
    ch = N[nid].get('choices') or []
    assert ch, nid
    tg = [c['n'] for c in ch]
    assert not any(c.get('if') for c in ch), ('这个岔口原本已有条件选项', nid)
    for cond, lock, target, text in lst:
        assert target in tg, (nid, target, tg)
        ch.append({'t': text, 'if': cond, 'lock': lock, 'n': target})
        total += 1
    N[nid]['choices'] = ch

for name, d in cache.items():
    (R / 'src' / name).write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
print('补条件选项', total, '条')
