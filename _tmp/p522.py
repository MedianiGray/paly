# -*- coding: utf-8 -*-
"""P5-22：给十三处没有条件选项的岔口，各补一条带 if/lock 的选项。只挂旗标，不动三值。"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
P1 = ROOT / 'src' / 'story.part1.json'
P2 = ROOT / 'src' / 'story.part2.json'
d1 = json.loads(P1.read_text(encoding='utf-8'))
d2 = json.loads(P2.read_text(encoding='utf-8'))

adds1 = {
    'b2': {"t": "用财团那张签字权，把这个男孩转进私人疗养院", "if": {"flag": "id_cap"},
           "lock": "序章里得先拿到财团顾问那张签字权",
           "e": {"flags": ["move_boy"]}, "n": "b2a",
           "hint": "签字权第二天就用上了。男孩的名字进了另一份表，没进事故名单。"},
    'b7': {"t": "名单留一份给她，另一份按合法流程往上递", "if": {"flag": "legalPlan"},
           "lock": "得先在医疗部说过「把它变成合法的」",
           "e": {"flags": ["list_sent_legal"]}, "n": "chX",
           "hint": "两份都递出去了。一份在流程里走，一份在她抽屉里躺着。"},
    'm1': {"t": "按宾客名单挑位置，专挑第七排靠柱子那张椅", "if": {"flag": "askList"},
           "lock": "得先问过那份宾客名单",
           "e": {"flags": ["seat_pillar"]}, "n": "m1a",
           "hint": "靠柱子能看见两个出口，也看不见主持台的一半。"},
    'm1a': {"t": "把「待送」那张纸条翻过来，看背面有没有字", "if": {"flag": "sawChart"},
            "lock": "需要你在明焰抽屉里见过那张曲线图",
            "e": {"flags": ["note_back"]}, "n": "m1b",
            "hint": "背面有一行铅笔字，写了日期，比纸条本身旧三个月。"},
    'm3': {"t": "先拆座椅安全带，剪成两条当止血带", "if": {"flag": "askRisk"},
           "lock": "需要你问过那句「这次的风险有多大」",
           "e": {"flags": ["made_tourniquet"]}, "n": "m3a",
           "hint": "安全带是编的，剪开不散。她的手腕上多了一道两道。"},
    'c1g': {"t": "把第三格歪掉的铁丝压回去，再核对编号", "if": {"flag": "askPower"},
            "lock": "需要你在序章问过「这权力是谁给的」",
            "e": {"flags": ["rack_fixed"]}, "n": "c2",
            "hint": "铁丝压回去以后，编号才排成一条直线。她看了一眼，没说话。"},
    'qc3': {"t": "先看她写的「补」字，最后一横是不是往上挑", "if": {"flag": "ask_same_type"},
            "lock": "需要你问过「同类的人是不是都这样写」",
            "e": {"flags": ["read_stroke"]}, "n": "c3a",
            "hint": "往上挑。和她的处方签一个笔势。"},
    'z1m': {"t": "把她的回答往自己身上引，替她认下那三条", "if": {"flag": "betray_b"},
            "lock": "需要你先在医疗部把事揽到自己身上",
            "e": {"flags": ["take_blame"]}, "n": "z1b",
            "hint": "她抬了一下眼。笔录上「本人的回答」那一栏，第一次不是她写的字。"},
}
adds2 = {
    'w4': {"t": "先问她记不记得窗台上那盆茉莉", "if": {"flag": "keepMoli"},
           "lock": "需要你在医疗部答应过替她养那盆花",
           "e": {"flags": ["asked_moli"]}, "n": "w4a",
           "hint": "她愣了半秒，说「白的那朵开了没有」。这一秒比迷宫外面任何回答都真。"},
    'w6': {"t": "把照片背面的字念出来给她听", "if": {"flag": "acceptWuzi"},
           "lock": "需要你先答应过雾子，替她保管那份名单",
           "e": {"flags": ["read_photo_back"]}, "n": "w6a",
           "hint": "背面写着年月日，还有一行「她第一次叫父亲」。"},
    'x1': {"t": "问她记账本上的星号，是不是照星图那么摆的", "if": {"flag": "starMapWon"},
           "lock": "需要你在拍卖会上赢下那张星图",
           "e": {"flags": ["star_note"]}, "n": "x2",
           "hint": "她把本子转过来，六个星号摆成一条斜线，和星图一样偏了三度。"},
    'x4': {"t": "先数环道上亮着的灯，数到第几盏黑影才动", "if": {"flag": "starMapMissed"},
           "lock": "需要你在星图上失过一次手，知道看错是什么感觉",
           "e": {"flags": ["counted_lamps"]}, "n": "x5",
           "hint": "亮灯十七盏，黑影在第九盏之后开始动。你记的不是死法，是节拍。"},
    'r_med': {"t": "把口袋那枚硬币放在她报告边上，压住纸角", "if": {"flag": "ask_coin"},
              "lock": "需要你在停尸间问过那枚硬币",
              "e": {"flags": ["coin_on_report"]}, "n": "c_standoff",
              "hint": "硬币压着纸角，她把报告抽走的时候，硬币留在了桌上。"},
}

allnodes = dict(d1['nodes']); allnodes.update(d2['nodes'])
cnt = 0
for d, adds in ((d1, adds1), (d2, adds2)):
    for k, opt in adds.items():
        assert k in d['nodes'], k
        assert opt['n'] in allnodes, opt['n']
        d['nodes'][k]['choices'].append(opt)
        cnt += 1

P1.write_text(json.dumps(d1, ensure_ascii=False, indent=1), encoding='utf-8')
P2.write_text(json.dumps(d2, ensure_ascii=False, indent=1), encoding='utf-8')
print('新增条件选项', cnt, '条')
