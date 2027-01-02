# -*- coding: utf-8 -*-
"""P5-34：条件分支 79 → 99。
再补二十道门，全部落在"前一章真能拿到的旗标"上；每条都指向该岔口已有选项，
既有路径不动。跟 P5-32 的区别：这一轮刻意换了门类——不是只用 calm/brave，
而是用"问过什么"的记忆（ask_*）、"学过什么手法"（learn_tube）、"欠过什么账"（wound_b5）、
"选过什么代价"（deletePower）分开挡。"""
import json, pathlib

R = pathlib.Path(__file__).resolve().parent.parent
F1, F2 = R / 'src/story.part1.json', R / 'src/story.part2.json'

NEW = {
 # p_blast：值班室补签过第七行 → 报编号再说事
 'p_blast': ('p11_qwake_0', '值班册上补签过第七行', 'p_save',
             '照值班册的写法，先报机型编号，再说人'),
 # qmed：把四十七个咖啡袋按月份数过 → 按根数棉签头
 'qmed': ('p11_qwake_1', '把四十七个咖啡袋按月份数过一遍', 'p_answer',
          '先把桶里的棉签头按月份数一遍，再开口'),
 # b3：走廊上先关阀再回话的那点稳 → 把共振速率压到最低
 'b3': ('calm', '在走廊上先关阀再回话的那点稳', 'b4',
        '先把共振的速率压低一层，再往下看'),
 # qc5：问过夜班为什么喝水少
 'qc5': ('ask_urgent', '问过那个「急」字是谁写的', 'c5a',
         '数呼吸之前，先问那个「急」字是不是也写在这张单子上'),
 # qz2：问过那个「急」字是谁写的
 'qz2': ('ask_urgent', '问过那个「急」字是谁写的', 'z2b',
         '先问那个「急」字是不是也在这张便签上'),
 # qm3a：问过那包没标签的是什么
 'qm3a': ('sawTank', '推门看过那个水箱', 'm3b',
          '像看水箱那样，先听这包料在火里响不响'),
 # qm4b：问过那枚硬币是谁留的
 'qm4b': ('ask_coin', '问过那枚硬币是谁留的', 'm4c',
          '先把那枚硬币立在账本边上，再翻第一页'),
 # qm6a：问过为什么把同一型的分开挂
 'qm6a': ('ask_same_type', '问过为什么把同一型的分开挂', 'm6g',
          '先问这三道烫痕是不是也按型号分的先后'),
 # qx1a：问过那四格为什么没人敢签
 'qx1a': ('ask_blank_rows', '问过那四格为什么没人敢签', 'x1m',
          '先问她这本册子最后那几页为什么也没人签'),
 # qx3b：问过借枪的人是谁
 'qx3b': ('ask_borrower', '问过借枪的人是谁', 'x3h',
          '先问涂黑的那三张是不是也借过同一把枪'),
 # x5：学过她捋管子那一下
 'x5': ('learn_tube', '学过她捋管子那一下', 'x5c',
        '照她捋管子的手法，先捏一遍她手腕的脉'),
 # g0：选过删掉她的能力
 'g0': ('deletePower', '选过删掉她的能力', 'g0x',
        '先按普通人的算法把四个人的心跳排一遍'),
 # qg1x：用过粒子共振续她的心跳（欠账）
 'qg1x': ('wound_b5', '用过粒子共振续她的心跳', 'g1m',
         '先按捂住她舱壁那晚的力道，把门缝压到三指'),
 # g3a：选过删掉她的能力（第二处）
 'g3a': ('deletePower', '选过删掉她的能力', 'g3x',
         '既然能力已经删了，就按普通人的顺序点'),
 # g4a：指出过斜缝那道漆是谁撬的
 'g4a': ('knows_pry', '指出过斜缝那道漆是谁撬的', 'g4x',
         '先把撬棍那道斜缝的形状，比给六颗星看'),
 # qt4：推门看过那个水箱
 'qt4': ('sawTank', '推门看过那个水箱', 't5',
         '先把手机扣稳两下，像听水箱那样听它响'),
 # b6x：用过粒子共振续她的心跳（第二处）
 'b6x': ('wound_b5', '用过粒子共振续她的心跳', 'c9',
         '先看自己左手指节上还剩几下，再合病历本'),
 # qc7：记住过她右手虎口那道旧疤
 'qc7': ('scarSeen', '记住过她右手虎口那道旧疤', 'vx1',
         '照记疤那样，先把第二道门把手摸一遍'),
 # x4x：问过杂音那两个频道是谁在用
 'x4x': ('ask_noise_ch', '问过杂音那两个频道是谁在用', 'x5',
         '先听那两个频道还在不在响，再往前爬'),
 # cs_x：冲进走廊看过那片火
 'cs_x': ('brave', '冲进走廊看过那片火', 'sms2',
          '像冲进走廊那次一样，先站到枪口和门之间'),
}

cache = {F1.name: json.loads(F1.read_text(encoding='utf-8')),
         F2.name: json.loads(F2.read_text(encoding='utf-8'))}
WHERE = {}
for name, d in cache.items():
    for k in NEW:
        if k in d['nodes']:
            WHERE[k] = F1 if name == F1.name else F2
assert len(WHERE) == len(NEW), ('找不到节点', [k for k in NEW if k not in WHERE])

for nid, (flag, lock, target, text) in NEW.items():
    f = WHERE[nid]
    N = cache[f.name]['nodes']
    ch = N[nid].get('choices') or []
    assert ch, nid
    assert target in [c['n'] for c in ch], (nid, target, [c['n'] for c in ch])
    assert not any(c.get('if') for c in ch), ('这个岔口原本已有条件选项', nid)
    ch.append({'t': text, 'if': {'flag': flag}, 'lock': lock, 'n': target})
    N[nid]['choices'] = ch

for name, d in cache.items():
    (R / 'src' / name).write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
print('补条件选项', len(NEW), '条')
