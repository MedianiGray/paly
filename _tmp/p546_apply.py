#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-46：条件分支 305 → 382。五节新岔口各六门（30）+ 二十三处各叠两道、一处一道（47）。

产出：改两份 story json；把新用例写进 _tmp/p546_cases.py 供 probe 拼接。
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent

# ---------- 新岔口 ----------
FORKS = [
 dict(nid='b46a', host='p_dawn', nxt='p_dawn2', ch='序章 · 密钥觉醒', bg='dark', sp='白泠',
   t='她把电梯按钮按亮了，负三层那个按钮的灯是冷的，比其他层暗一格。\n「下去之前，先交一样东西给我。」她说，「不是押，是怕你在里头忘了自己带过什么。」\n你把手插进兜里，摸到的不止一样。',
   q='先交哪一样',
   doors=[
    (dict(flag='id_sci'), '科研助手那张临时证', 'b46a1', '把临时证摊在电梯按钮上', '电梯按钮台面上摊开那张临时证，照片一角翘起来，是贴的时候没压平。\n她说这个证能开两道门，第三道不行。她把证翻过来，背面写着两个字母，笔画是新的。',
     {'flags': {'id_sci': True}}, {'flags': {}}),
    (dict(flagsAll=['id_cap', 'askPower']), '财团顾问，加上问过这权力是谁给的', 'b46a2', '用财团那张签字权，顺便把那句话问出去', '你把财团那张签字页掏出来，纸比临时证厚。\n「这权力是谁给的。」你把话问在电梯里，门正好合上，声音没散出去。她看了你一眼，没答，抬手把负三层按了第二遍。',
     {'flags': {'id_cap': True, 'askPower': True}}, {'flags': {'id_cap': True}}),
    (dict(flagsCount={'flags': ['p11_qmed_1', 'p11_qwake_1', 'askRisk'], 'min': 2}), '问过时间、问过醒来、问过风险，凑不满两条', 'b46a3', '把问过的那几条按顺序说一遍', '你把问过的几条按顺序说：先问时间，再问醒来，然后问风险。\n她数你说了几条，数到第三条时打断：「两条就够。问三条的人在里头会想太多。」',
     {'flags': {'p11_qmed_1': True, 'p11_qwake_1': True}}, {'flags': {'p11_qmed_1': True}}),
    (dict(notFlag='brave'), '冲进走廊的那点胆', 'b46a4', '退半步，把外套拢紧', '你退了半步，外套拢紧，袖口那圈胶带贴在腕骨上。\n她说退半步是对的，负三层没风，但走廊尽头那段有，风从下往上灌。她把你的领口压平，压了两下才松手。',
     {'flags': {}}, {'flags': {'brave': True}}),
    (dict(flag='sawChart'), '明焰抽屉里见过那张曲线图', 'b46a5', '把曲线图上的那个坡说给她听', '你把曲线图上的坡说给她听：坡起在第七天，落回在第十一天，中间有一段是平的。\n她听完把电梯里的手扶了一下，扶手是凉的。「那段平的，」她说，「是没人记录。」',
     {'flags': {'sawChart': True}}, {'flags': {}}),
    (dict(flag='sawStar'), '看过她数星轨', 'b46a6', '把她数星轨那次说给她听', '你说她那天数到四十七停下，最后那颗数了两遍。\n她把手从按钮上拿开：「数两遍是因为它在动。」她说完按了负三层，电梯往下走，按钮上的灯一直亮到负二才灭。',
     {'flags': {'sawStar': True}}, {'flags': {}}),
   ]),
 dict(nid='b46b', host='c5a', nxt='b37a', ch='第一章 · 雪色救赎', bg='med', sp='旁白',
   t='护士站只有一盏灯亮着，另一个值班的人趴在桌上睡了。\n她隔着台面问你一句话，问得很轻：「谁让你进来的。」\n台面上摆着三样东西：登记簿、一支按不回去的笔、还有一只装废针头的铁盒。',
   q='怎么答',
   doors=[
    (dict(flag='id_sci'), '科研助手算是这院里的人', 'b46b1', '把临时证从窗口递进去', '你把临时证从窗口递进去，她接了，翻过来看背面。\n「背面这两个字母，」她说，「不是职称。」她把证夹进登记簿，夹在第三页和第四页之间，然后把簿子合上了。',
     {'flags': {'id_sci': True}}, {'flags': {}}),
    (dict(flagsAll=['ask_who', 'tighten_watch']), '问过是谁让进来的，也看过她拧表', 'b46b2', '说你先问过这一句，再报名字', '你说你先问过这一句，才报名字。\n她抬手看表，表冠朝里，和那天拧的方向一样。「表慢两分。」她说，「你现在报，我记的就是慢两分的时间。」',
     {'flags': {'ask_who': True, 'tighten_watch': True}}, {'flags': {'ask_who': True}}),
    (dict(flagsCount={'flags': ['read_stroke', 'reportBailing', 'legalPlan'], 'min': 2}), '看过笔锋、报过白泠、想过合法化，凑不满两条', 'b46b3', '把签名的笔锋学给她看', '你拿那支按不回去的笔，在废纸上写了一个姓，收笔收得快，出头短。\n她看了一眼就伸手压住纸：「这不像你写的。」你说是不像。她把纸抽走，折两折，塞进铁盒。',
     {'flags': {'read_stroke': True, 'reportBailing': True}}, {'flags': {'read_stroke': True}}),
    (dict(notFlag='scarSeen'), '那道疤没看过', 'b46b4', '把袖子放下来，答话时手不抬', '你把袖子放下来，答话的时候手一直没抬。\n她说这样答最好，抬手的都爱比划，比划的人话多。她把手电筒关了，走廊里只剩那盏灯，灯罩上积的灰被照出一圈。',
     {'flags': {}}, {'flags': {'scarSeen': True}}),
    (dict(flag='sawTank'), '水箱边上量过那一截', 'b46b5', '把那截水的宽度比给她看', '你比了一段宽度，从台面这头到那头，比完把手停在中间。\n她点头，从台面底下抽出一张纸，纸上画着一模一样的宽度，中间也停在一半。「你量的和我量的差一指。」她说。',
     {'flags': {'sawTank': True}}, {'flags': {}}),
    (dict(flagsAll=['scarSeen', 'sawChart']), '看过那道疤，也见过那张图', 'b46b6', '把两道证据并在一句话里', '你把两件事并成一句话说：疤是十四年前留下的，图是十一天里画的。\n她听完把手按在登记簿上，按了很久才开口：「这两句话之间，隔着一个人的一辈子。」',
     {'flags': {'scarSeen': True, 'sawChart': True}}, {'flags': {'scarSeen': True}}),
   ]),
 dict(nid='b46c', host='w1a', nxt='w1d', ch='第三章 · 谎花绽放', bg='dark', sp='旁白',
   t='账摊开在桌面上，两本，一本硬皮一本软皮，页脚都卷了。\n她把两本并排推到你面前：「先核哪一笔。」\n桌面上的划痕比上次多一道，新划的那道浅，划到一半就停了。',
   q='先核哪一笔',
   doors=[
    (dict(flag='gamble'), '跟她赌过那一局', 'b46c1', '先核赌局那笔账', '你先翻赌局那笔。她赢了，可账上记的是她输。\n「赌局的钱不走账。」她说，「走账的是赌局的桌子。」你翻到下一页，桌子那栏写着租金，租金和赢的钱一样多。',
     {'flags': {'gamble': True}}, {'flags': {}}),
    (dict(flagsAll=['read_watermark', 'hold_page']), '看过水纹，也扣过那一页', 'b46c2', '先核水纹那一页的背面', '你把那一页对着灯看，水纹在正面，背面也有一道一样的，方向相反。\n她说背面比正面真，正面能描，背面描不了。你把手上的页扣回去，扣的时候留了半指，没压死。',
     {'flags': {'read_watermark': True, 'hold_page': True}}, {'flags': {'read_watermark': True}}),
    (dict(flag='read_stroke'), '看过那笔的笔锋', 'b46c3', '先核笔锋对不上的那一笔', '你翻到那笔改过数的账：原来的数字还看得见，改的那笔收得太快，出头短。\n「写慢的人不会改数。」她说，「改数的人心里有第二遍。」她把那页折起一个角，折得很小，小到只有她自己找得到。',
     {'flags': {'read_stroke': True}}, {'flags': {}}),
    (dict(notFlag='standoffTruth'), '那天没说全的那句', 'b46c4', '先核软皮那本的最后三页', '你先翻软皮那本。最后三页只写了数，没写事，数一行比一行小。\n她看着你翻，一句话没说，等你翻到最末一页才开口：「那三页是我写的。写数不写事，是为了让它变轻。」',
     {'flags': {}}, {'flags': {'standoffTruth': True}}),
    (dict(flag='pact_m'), '跟她定过的那条约定', 'b46c5', '先核约定写在哪儿', '你翻两本都没找到约定的话，只在软皮的封底里摸到一块硬的地方。\n撕开夹层，里面是一张对折的纸，纸上只有一行：「她说的话，一半算数。」下面两个签名，一个签了全名，一个只签了姓。',
     {'flags': {'pact_m': True}}, {'flags': {}}),
    (dict(flag='ask_coin'), '问过那枚硬币', 'b46c6', '先核硬币换过的那一笔', '你翻到硬币那笔：一枚换一张票，票根没留下。\n「硬币不是钱。」她说，「硬币是记数用的。」她把两本账合上，压在桌角，压出一道新印，印子正好压在那笔数上。',
     {'flags': {'ask_coin': True}}, {'flags': {}}),
   ]),
 dict(nid='b46d', host='x6a', nxt='cx16', ch='第四章 · 命运观测者', bg='cold', sp='旁白',
   t='档案室的登记表摊在玻璃板上，第一栏空着，等填一个字：你要查谁。\n笔是带链子的，链子短，写不到纸的右半边。\n柜子后面有人在推车，轮子压过地砖的缝，压一下响一声。',
   q='第一栏填谁',
   doors=[
    (dict(flag='sawScar'), '那道疤', 'b46d1', '填：疤', '你在第一栏写了一个字，写得慢，笔画分得开。\n管档的人看了半天，翻出一本封皮发白的册子：「疤不按人名排，按部位排。」她翻到锁骨那一页，那一页上排着四个编号，最后一个空着。',
     {'flags': {'sawScar': True}}, {'flags': {}}),
    (dict(flag='star_note'), '星图那张便条', 'b46d2', '填：便条', '你填了便条。管档的人先看你的手，再看玻璃板，好像纸条该捏在手上。\n「便条不进册子。」她说，「便条是给人带走的东西。」她还是翻了一本出来，翻到星图那页，页边有两个人的字，一深一浅。',
     {'flags': {'star_note': True}}, {'flags': {}}),
    (dict(flag='owe_mirror'), '欠着的那面镜子', 'b46d3', '填：镜子', '你填了镜子。管档的人没去柜子，先去看了墙角。\n「镜子那本缺封面。」她说，「缺封面的册子，借出记录都写在背面。」她翻到背面，背面没有字，只有一道压痕，压痕是一枚硬币的边。',
     {'flags': {'owe_mirror': True}}, {'flags': {}}),
    (dict(flag='watch_ring'), '看过她表壳上那圈痕', 'b46d4', '填：表', '你填了表。管档的人没翻柜子，先看你的腕子：「表在谁手上。」\n你说在她手上。她点头，翻出一张维修单，单上写着表冠朝里那次的日期，日期比那道疤晚十四年。',
     {'flags': {'watch_ring': True}}, {'flags': {}}),
    (dict(flag='ask_who'), '问过是谁让进来的那句', 'b46d5', '填：引荐人', '你填了引荐人。管档的人抬头看你，看了三秒：「引荐人不进册子，只在借出栏签字。」\n她把登记本翻到最后，最后三页的借出栏都是同一个姓，笔迹一次比一次用力。',
     {'flags': {'ask_who': True}}, {'flags': {}}),
    (dict(flag='ask_blank_rows'), '问过那几行为什么空着', 'b46d6', '填：空行', '你填了空行。管档的人这回没笑，把笔链接过去，让笔落回玻璃板上，落得很轻。\n「空行不进册子。」她说，「进的是未登记。」她翻到未登记那页，页上排着七个编号，前六个划掉了，第七个空着，空得很干净。',
     {'flags': {'ask_blank_rows': True}}, {'flags': {}}),
   ]),
 dict(nid='b46e', host='g2x', nxt='g2z', ch='第五章 · 心渊回廊', bg='dark', sp='旁白',
   t='门缝里的风往上走，走到小腿就散了。\n她把钳子横在膝上，问你：「还剩几步。」\n台阶上去七级，第七级的边角塌了一块，塌的地方能看见里面的钢筋。',
   q='怎么算这几步',
   doors=[
    (dict(flag='ask_pliers'), '回廊第一层问过那把钳子', 'b46e1', '按钳子量过的宽度算步', '你按钳子量过的宽度折算：一步两尺九，七级正好差半步。\n她把钳子立起来对了一下，对完把钳子收回腰后：「差半步的人，最后一级要跨。」她说完自己先跨了一级，落脚很轻。',
     {'flags': {'ask_pliers': True}}, {'flags': {}}),
    (dict(flagsAll=['knowCount', 'cover_light']), '知道有几个人，也知道灯怎么遮', 'b46e2', '按人头算，一人一级', '你按人头算，一人一级，算到第七级正好用完。\n「人头不能进算式。」她说，「人少一个，台阶不会少一级。」她把遮灯的布往上提了一寸，台阶的影子跟着短了一寸。',
     {'flags': {'knowCount': True, 'cover_light': True}}, {'flags': {'knowCount': True}}),
    (dict(flagsCount={'flags': ['trustWuzi', 'calcChamber', 'ledgerOk'], 'min': 2}), '信过吴子、算过舱、对过账，凑不满两条', 'b46e3', '按舱的尺寸折算', '你按舱的尺寸折算，折算到第四级就对不上了，差了两指。\n她说两指是门缝留的，不留这两指，最后一扇打不开。你把两指加回去，算式闭合了，闭合得很干净。',
     {'flags': {'trustWuzi': True, 'calcChamber': True}}, {'flags': {'trustWuzi': True}}),
    (dict(notFlag='calm'), '先关阀再回话的那份稳', 'b46e4', '不数，直接走上去', '你没数，抬脚就上，上到第五级才低头看。\n她在下面没喊你，等你在第七级站住，才开口：「不数的人有两种，一种是走过，一种是没走过。」她说完把钳子递上来，让你拉她。',
     {'flags': {}}, {'flags': {'calm': True}}),
    (dict(flag='investigate'), '查线那条路', 'b46e5', '顺着线走，线到哪儿算到哪儿', '你顺着线走，线在第三级拐了个弯，贴着墙上去，消失在第六级的缝里。\n「线比台阶老实。」她说，「台阶会塌，线不会。」她伸手把线往下拽了拽，拽出一尺多，断口是齐的。',
     {'flags': {'investigate': True}}, {'flags': {}}),
    (dict(flagsAll=['ask_coin', 'ledgerOk']), '问过那枚硬币，也把账对上过', 'b46e6', '按账上记的余量算', '你按账上记的余量算：余三成，够走七级，第八级就没余量了。\n她把硬币放在第七级上，硬币立住没倒。「账上的余量是给活人留的。」她说，「第八级是给不肯回头的人留的。」',
     {'flags': {'ask_coin': True, 'ledgerOk': True}}, {'flags': {'ask_coin': True}}),
   ]),
]

# ---------- 叠门：旗标 → (锁文案, 选项文本) ----------
FLAGTEXT = {
 'calm': ('先关阀再救人的那份稳', '先关阀，再答话'),
 'brave': ('冲进走廊的那点胆', '照冲进走廊那次的做法'),
 'scarSeen': ('看过那道疤', '先看那道疤还在不在'),
 'id_sci': ('科研助手那张证', '亮出科研助手那张证'),
 'id_cap': ('财团顾问那张签字权', '用财团那张签字权'),
 'id_mer': ('商人那套算法', '按商人那套算法折算'),
 'ask_who': ('问过是谁让进来的', '先问一句是谁让进来的'),
 'ask_coin': ('问过那枚硬币', '把那枚硬币摆出来'),
 'ask_pliers': ('问过回廊那把钳子', '拿钳子量一遍'),
 'askRisk': ('问过风险有多大', '先把风险问清楚'),
 'askPower': ('问过这权力是谁给的', '先问这权力是谁给的'),
 'ask_urgent': ('问过急到什么程度', '先问急到什么程度'),
 'ask_missing_file': ('问过缺的那份文件', '先问缺的那份文件'),
 'ask_borrower': ('问过借的人是谁', '先问借的人是谁'),
 'ask_blank_rows': ('问过那几行为什么空着', '先问那几行为什么空着'),
 'ask_noise_ch': ('问过响声从哪个声道来', '先问那声从哪来'),
 'ask_same_type': ('问过同类的人是不是都这样写', '问一句同类的人怎么写的'),
 'ask_glove_count': ('问过手套有几副', '先问手套有几副'),
 'learn_tube': ('学过怎么接管', '照学过的那套接管'),
 'metWuzi': ('瓦砾边叫住过那个清洁工', '照清洁工说的那句做'),
 'sawTank': ('水箱边上量过那一截', '照水箱边量过的宽度'),
 'sawLog': ('看过那份值班日志', '照值班日志上写的'),
 'sawStar': ('看过她数星轨', '照她数星轨的方式'),
 'sawChart': ('见过那张曲线图', '照曲线图上那个坡'),
 'mark_volume': ('按毫升标过液面', '照标过的那条线'),
 'ledgerOk': ('把账对上过', '照账上那本对'),
 'read_stroke': ('看过那笔的笔锋', '先看笔锋'),
 'read_coin_year': ('看过硬币上的年份', '先看硬币上的年份'),
 'read_watermark': ('看过水纹', '对着灯看水纹'),
 'hold_page': ('扣过那一页', '把那一页扣半指'),
 'tighten_watch': ('看过她拧表', '先看她拧表那一下'),
 'defyMingyan': ('顶过明焰那句', '照顶明焰那次'),
 'starMapWon': ('赢下过那张星图', '照星图赢的那局'),
 'starMapMissed': ('星图上失过手', '照失手那次重来'),
 'bidWar': ('跟她竞过价', '照竞价那轮'),
 'coverBailing': ('替白泠扛过', '照替她扛那次'),
 'reportBailing': ('报过白泠', '照报她那次'),
 'legalPlan': ('想过把它变成合法的', '先把合法那步想一遍'),
 'keep_old_ticket': ('最旧的那张水票', '掏出最旧那张水票'),
 'investigate': ('查过那条线', '顺着线查一遍'),
 'knowCount': ('知道有几个人', '先按人头点一遍'),
 'calcChamber': ('算过舱的尺寸', '照算过的舱尺寸'),
 'trustWuzi': ('信过吴子', '照吴子说的信一次'),
 'sharePower': ('分过能力', '照分能力那次'),
 'felt_draft': ('感觉过那股风', '先试那股风'),
 'notSure': ('', ''),
}

# 叠门分布：每处两道，b40a 一道
STACK_FORKS = ['qc9','b5x','qk2','qw2a','qk4','r_store','x2r','qz4b','qz5',
               'b38x','b40a','b40b','b40c','b40d','b42a','b42b','b42c','b42d',
               'b44e','b44a','b44f','b44b','b44c','b44d']
STACK_ORDER = ['calm', 'learn_tube', 'scarSeen', 'ask_same_type', 'brave', 'mark_volume', 'keep_old_ticket', 'ask_noise_ch', 'ask_coin', 'sawTank', 'metWuzi', 'read_stroke', 'sawLog', 'id_sci', 'ask_who', 'sawStar', 'defyMingyan', 'askRisk', 'askPower', 'ask_urgent', 'ask_missing_file', 'id_cap', 'tighten_watch', 'legalPlan', 'reportBailing', 'coverBailing', 'id_mer']


FORCE = {'b40a': ['sawLog'], 'b40d': ['ledgerOk'], 'b42a': ['brave', 'sawStar'],
         'b42b': ['metWuzi', 'sawTank'], 'b44a': ['ask_missing_file'], 'b44e': ['sawLog', 'ask_urgent'],
         'b44f': ['sawStar'], 'qc9': ['sawLog', 'ask_same_type'], 'qz4b': ['sawStar', 'ask_urgent']}


def cond_of(flag, kind='flag'):
    if kind == 'flag':
        return {'flag': flag}
    if kind == 'notFlag':
        return {'notFlag': flag}
    raise ValueError(kind)


def main():
    files = {}
    for f in ('src/story.part1.json', 'src/story.part2.json'):
        p = ROOT / f
        files[f] = (p, json.loads(p.read_text(encoding='utf-8')))
    where = {}
    for f, (p, d) in files.items():
        for k in d['nodes']:
            where[k] = f

    ALL = {}
    for f, (p2, d2) in files.items():
        ALL.update(d2['nodes'])
    cases = []
    # ---- 新岔口 ----
    for fk in FORKS:
        f = where[fk['host']]
        nodes = files[f][1]['nodes']
        host = nodes[fk['host']]
        assert host.get('n') == fk['nxt'], (fk['host'], host.get('n'))
        choices = []
        for i, (cond, lock, tid, phrase, body, on, off) in enumerate(fk['doors'], 1):
            choices.append({'if': cond, 'lock': lock, 't': phrase, 'n': tid})
            nodes[tid] = {'ch': fk['ch'], 'bg': fk['bg'], 'sp': '旁白', 't': body, 'n': fk['nxt']}
            cases.append((fk['nid'], cond.get('flag', ''), lock, tid, phrase, {},
                          {'flags': on['flags'], 'trust': 0}, {'flags': off['flags'], 'trust': 0}))
        choices.append({'t': fk['q'] + '，先不交，直接下去', 'n': fk['nxt']})
        nodes[fk['nid']] = {'ch': fk['ch'], 'bg': fk['bg'], 'sp': fk['sp'], 't': fk['t'],
                            'choices': choices}
        host['n'] = fk['nid']
        print('新叉', fk['nid'], '挂到', fk['host'], '→', fk['nxt'], '门', len(fk['doors']))

    # ---- 叠门 ----
    used = {}
    pool = list(STACK_ORDER)
    added = 0
    for i, fork in enumerate(STACK_FORKS):
        f = where[fork]
        nodes = files[f][1]['nodes']
        nd = nodes[fork]
        chs = nd.get('choices') or []
        if not chs:
            print('跳过（无选项）', fork); continue
        target = chs[0]['n']
        exist = {c['if'].get('flag') for c in chs if c.get('if')}
        exist |= {c['if'].get('notFlag') for c in chs if c.get('if')}
        want = 1 if (fork == 'b40a') else 2
        picked = []
        for flag in FORCE.get(fork, []):
            if flag in exist:
                print('  已用过，跳过', fork, flag); continue
            picked.append(flag)
        for j, flag in enumerate(pool):
            if len(picked) >= want:
                break
            if len(picked) >= want:
                break
            if flag in exist or flag in used.get(fork, set()):
                continue
            picked.append(flag)
        # 轮转：不同叉尽量用不同的旗标
        for flag in picked:
            used.setdefault(fork, set()).add(flag)
            lock, txt = FLAGTEXT[flag]
            chs.append({'if': {'flag': flag}, 'lock': lock, 't': txt, 'n': target})
            wgate = (ALL.get(target) or {}).get('wreq') or {}
            cases.append((fork, flag, lock, target, txt, dict(wgate),
                          {'flags': {flag: True}, 'trust': 0}, {'flags': {}, 'trust': 0}))
            added += 1
        pool = pool[len(picked):] + pool[:len(picked)]
        nd['choices'] = chs
    print('叠门共', added)

    for f, (p, d) in files.items():
        p.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
    out = ROOT / '_tmp' / 'p546_cases.py'
    lines = ['CASES_NEW = [']
    for c in cases:
        lines.append('    ' + repr(c) + ',')
    lines.append(']')
    out.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print('用例', len(cases))


if __name__ == '__main__':
    main()
