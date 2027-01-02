# -*- coding: utf-8 -*-
"""P5-32：条件分支 63 → 79。十六个岔口各补一条带 if/lock 的选项，目标与既有选项相同，
所以既有路径一条不改；条件只决定这一句能不能说出口。"""
import json, pathlib

R = pathlib.Path(__file__).resolve().parent.parent
F1, F2 = R / 'src/story.part1.json', R / 'src/story.part2.json'

NEW = {
 # (文件, 节点): (旗标, 锁文案, 目标, 选项正文)
 (F1, 'b3'):   ('brave',          '序章里冲进走廊的那点胆',        'b4',
                '先把西区那扇防火门关上，再回来看她'),
 (F1, 'b5x'):  ('askList',        '问过拍卖会那份宾客名单',        'c6',
                '按宾客名单上那个不是编号的名字找'),
 (F1, 'qc5'):  ('calm',           '先关阀再救人的那份稳',          'c5a',
                '先把她袖口的血擦干净，再谈别的'),
 (F1, 'qc7'):  ('sawStar',        '看过她数星轨',                  'vx1',
                '先问她星轨数到第几颗才敢停'),
 (F1, 'qm3a'): ('id_cap',         '财团顾问那张签字权',            'm3b',
                '以财团顾问的身份报出那个编号'),
 (F1, 'qm4b'): ('askRisk',        '问过这次的风险有多大',          'm4c',
                '先问清这一趟会得罪谁，再动手'),
 (F1, 'qm6a'): ('askBrand',       '问过那枚胸针背面的刻字',        'm6g',
                '把胸针背面那个浅了一线的数字指出来'),
 (F1, 'qk2'):  ('keep_old_ticket','留着那张最旧的水票',            'w1b',
                '把自己那张最旧的水票摊在桌上'),
 (F1, 'qk4'):  ('read_watermark', '学会看水票上的水波纹',          'w3',
                '照着水票那套看法，先看纸再看字'),
 (F1, 'qz2'):  ('ask_minutes',    '问过那八分钟去了哪儿',          'z2b',
                '把中间那八分钟单独圈出来问'),
 (F1, 'qz5'):  ('ask_missing_file','问过缺的那一页页码',           'z6y',
                '先要那份缺页的调阅记录'),
 (F2, 'qx1a'): ('sawChart',       '见过她抽屉里那张曲线图',        'x1m',
                '把她抽屉里那张曲线图的走势说出来'),
 (F2, 'qx3b'): ('starMapWon',     '赢下过那张星图',                'x3h',
                '拿赢下来的星图跟她换一句实话'),
 (F2, 'qg1x'): ('ask_dented',     '问过那枚凹了的弹壳',            'g1m',
                '先把那枚凹了的弹壳摆在她面前'),
 (F2, 'qt4'):  ('ask_pliers',     '在回廊第一层问过那把钳子',      't5',
                '提醒她钳子借出去还没还'),
 (F1, 'qmed'): ('made_tourniquet','亲手绑过一次止血带',            'p_answer',
                '先说自己绑过的那一次，手在哪儿停'),
}

cache = {}
for (f, nid), (flag, lock, target, text) in NEW.items():
    if f.name not in cache:
        cache[f.name] = json.loads(f.read_text(encoding='utf-8'))
    N = cache[f.name]['nodes']
    assert nid in N, nid
    ch = N[nid].get('choices') or []
    assert ch, nid
    assert target in [c['n'] for c in ch], (nid, target, [c['n'] for c in ch])
    assert not any(c.get('if') for c in ch), ('这个岔口原来有条件选项', nid)
    ch.append({'t': text, 'if': {'flag': flag}, 'lock': lock, 'n': target})
    N[nid]['choices'] = ch

for name, d in cache.items():
    (R / 'src' / name).write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
print('补条件选项', len(NEW), '条')
