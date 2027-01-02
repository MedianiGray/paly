# -*- coding: utf-8 -*-
"""P5-32：条件分支 63 → 79。
十六条带 if/lock 的选项，挂在原本一条条件都没有的岔口上；每条都指向该岔口已有选项之一，
所以既有路径与既有分支一条不改，条件只决定"这句话现在说不说得出口"。
旗标全部取自前面章节能真拿到的（后面 verify 抽样会报自然解锁率）。"""
import json, pathlib

R = pathlib.Path(__file__).resolve().parent.parent
F1, F2 = R / 'src/story.part1.json', R / 'src/story.part2.json'

# 节点: (旗标, 锁文案, 目标, 选项正文)
NEW = {
 'p_answer':  ('calm',            '在走廊上先关阀再回话的那点稳',      'p_lift',
               '先按一遍采样盒的卡扣，把话讲得不带抖'),
 'p_brief':   ('brave',           '冲进走廊看过那片火',                'p_id',
               '先问清楚这活儿要下到多深，再谈名义'),
 'p_id':      ('askRisk',         '在简报室问过风险有多大',            'p_badge',
               '先问这三张表各要背多大的雷，再挑'),
 'p_wuzi':    ('id_sci',          '拿着科研助手那张临时证',            'p_xiaoman',
               '把科研助手的临时证翻过来给她看，问她认不认这个'),
 'p_xiaoman': ('metWuzi',         '在瓦砾边叫住过那个清洁工',          'p_dawn',
               '先问她刚才在瓦砾边收进袋里的那块是什么'),
 'p_mingyan': ('sawStar',         '看过她数星轨',                      'ch1',
               '先抬头找她昨夜数到停的那颗星'),
 'qw4b':      ('starMapWon',      '赢下过那张星图',                    'k8',
               '问她那张星图上少的那一颗，是不是就是巷口等的那颗'),
 'w7':        ('ask_missing_file','问过那份缺页的调阅记录',            'k10',
               '把调阅记录里缺的那页页码报给她'),
 'qx5c':      ('keep_old_ticket', '还留着那张最旧的水票',              'x5h',
               '把自己那张最旧的水票压在锅沿上，让她看波纹'),
 'x7':        ('sawStar',         '看过她数星轨',                      'g0',
               '把糖纸对着灯举起，像看她数星轨那样一行一行看'),
 'g2a':       ('ask_pliers',      '问过回廊里那把钳子的下落',          'g2x',
               '先问她兜里那把钳子还在不在，再伸手'),
 'j29h':      ('metWuzi',         '听过雾子教怎么看线缆标签',          'b29t',
               '走管线隧道——先看标签，再看灯，这是她教的顺序'),
 'cs_r':      ('sawLog',          '翻过医疗部那本值班日志',            'sms2',
               '先把值班日志摊在两人中间，让枪口对着纸'),
 'f1x':       ('askBrand',        '问过那枚胸针背面浅了一线的刻字',    'f2',
               '问他胸针背面那串浅了一线的数字，是谁刻的'),
 'w2x':       ('ask_missing_file','问过档案室缺的那一页',              'w3',
               '把档案室缺页那件事摆出来，问她知不知道'),
 'w6x':       ('starMapWon',      '赢下过那张星图',                    'w7',
               '拿赢下来的星图换她一句旧照片的实话'),
}

cache = {F1.name: json.loads(F1.read_text(encoding='utf-8')),
         F2.name: json.loads(F2.read_text(encoding='utf-8'))}
WHERE = {}
for name, d in cache.items():
    for k in NEW:
        if k in d['nodes']:
            WHERE[k] = F1 if name == F1.name else F2
assert len(WHERE) == len(NEW), ('有节点找不到', [k for k in NEW if k not in WHERE])

for nid, (flag, lock, target, text) in NEW.items():
    f = WHERE[nid]
    if f.name not in cache:
        cache[f.name] = json.loads(f.read_text(encoding='utf-8'))
    N = cache[f.name]['nodes']
    assert nid in N, nid
    ch = N[nid].get('choices') or []
    assert ch, nid
    tg = [c['n'] for c in ch]
    assert target in tg, (nid, target, tg)
    assert not any(c.get('if') for c in ch), ('这个岔口原本已有条件选项', nid)
    ch.append({'t': text, 'if': {'flag': flag}, 'lock': lock, 'n': target})
    N[nid]['choices'] = ch

for name, d in cache.items():
    (R / 'src' / name).write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
print('补条件选项', len(NEW), '条')
