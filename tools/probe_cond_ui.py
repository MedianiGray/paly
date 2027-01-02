#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""条件选项（带 lock 的岔口）浏览器实测：P5-16 十条 + P5-22 十三条，共二十三条逐条两态。

每条都要在真引擎里跑两遍：
  ① 旗标没拿到 → 那条选项必须**在**，但带 lock 类、且把人话锁文案印出来（玩家知道缺什么）；
  ② 旗标拿到 → 同一条不带 lock，点下去真的走到约定的下一个节点。
只验"拿到就出现"不够：永远出现的选项和永远锁着的选项，在这一条里都算过。

用法：python3 tools/probe_cond_ui.py [--check]
"""
import argparse, hashlib, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'

# (节点, 需要的旗标, 锁文案里的关键短语, 点下去应到的节点, 选项正文短语)
CASES = [
    ('b5',   'brave',          '冲进走廊的那点胆',      'b6',         '先关西区那扇防火门', {'event:memory_seen': 1, 'event:forbidden': 1}),
    ('m3x',  'calm',           '先关阀再救人的那份稳',   'm3a',        '先关掉机舱电瓶的搭铁', {}),
    ('m2a',  'id_cap',         '财团顾问',              'm2b',        '让信托把凭证压在', {}),
    ('m5',   'id_sci',         '科研助手',              'm5b',        '先把流水线的急停', {}),
    ('m7',   'align_plates',   '并齐过号牌',            'c_standoff', '把钥匙穿进号牌上那个孔', {'event:forge_key': 1}),
    ('w2',   'keep_old_ticket','最旧的水票',            'w2a',        '把自己欠过的那一笔', {'event:wound_open': 1}),
    ('w3',   'read_watermark', '水波纹',                'w3a',        '照水票那套看法', {}),
    ('x2',   'sawStar',        '看过她数星轨',           'x2c',        '糖纸有没有折角', {}),
    ('g1a',  'ask_dented',     '凹了的弹壳',            'g1x',        '把两条线之间的宽度量一遍', {}),
    ('t12',  'ask_pliers',     '回廊第一层问过那把钳子',  't13',        '两把钥匙的齿', {}),
    # P5-22 十三条：给此前没有条件选项的岔口各补一条
    ('b2',   'id_cap',         '财团顾问那张签字权',     'b2a',        '用财团那张签字权', {}),
    ('b7',   'legalPlan',      '把它变成合法的',        'chX',        '名单留一份给她', {}),
    ('m1',   'askList',        '问过那份宾客名单',       'm1a',        '按宾客名单挑位置', {}),
    ('m1a',  'sawChart',       '明焰抽屉里见过那张曲线图','m1b',        '把「待送」那张纸条翻过来', {}),
    ('m3',   'askRisk',        '这次的风险有多大',       'm3a',        '先拆座椅安全带', {'event:star_map': 1}),
    ('c1g',  'askPower',       '这权力是谁给的',        'c2',         '把第三格歪掉的铁丝压回去', {}),
    ('qc3',  'ask_same_type',  '同类的人是不是都这样写',  'c3a',        '先看她写的「补」字', {}),
    ('z1m',  'betray_b',       '把事揽到自己身上',       'z1b',        '把她的回答往自己身上引', {}),
    ('w4',   'keepMoli',       '答应过替她养那盆花',     'w4a',        '先问她记不记得窗台上那盆茉莉', {}),
    ('w6',   'acceptWuzi',     '替她保管那份名单',       'w6a',        '把照片背面的字念出来', {'event:brand': 1}),
    ('x1',   'starMapWon',     '赢下那张星图',          'x2',         '记账本上的星号', {}),
    ('x4',   'starMapMissed',  '星图上失过一次手',       'x5',         '先数环道上亮着的灯', {'event:wound_open': 1}),
    ('r_med','ask_coin',       '停尸间问过那枚硬币',      'c_standoff', '把口袋那枚硬币放在她报告边上', {'event:forge_key': 1}),
    # P5-32 十六条：给原本一条条件都没有的岔口各补一条（目标取该岔口已有选项之一）
    ('p_answer','calm','在走廊上先关阀再回话的那点稳','p_lift','按一遍采样盒的卡扣',{}),
    ('p_brief','brave','冲进走廊看过那片火','p_id','要下到多深',{}),
    ('p_id','askRisk','在简报室问过风险有多大','p_badge','各要背多大的雷',{}),
    ('p_wuzi','id_sci','科研助手那张临时证','p_xiaoman','翻过来给她看',{}),
    ('p_xiaoman','metWuzi','瓦砾边叫住过那个清洁工','p_dawn','瓦砾边收进袋里的那块',{}),
    ('p_mingyan','sawStar','看过她数星轨','ch1','昨夜数到停的那颗星',{}),
    ('qw4b','starMapWon','赢下过那张星图','k8','星图上少的那一颗',{}),
    ('w7','ask_missing_file','问过那份缺页的调阅记录','k10','缺的那页页码',{}),
    ('qx5c','keep_old_ticket','还留着那张最旧的水票','x5h','压在锅沿上',{}),
    ('x7','sawStar','看过她数星轨','g0','像看她数星轨那样',{}),
    ('g2a','ask_pliers','问过回廊里那把钳子的下落','g2x','兜里那把钳子还在不在',{}),
    ('j29h','metWuzi','听过雾子教怎么看线缆标签','b29t','先看标签，再看灯',{}),
    ('cs_r','sawLog','翻过医疗部那本值班日志','sms2','摊在两人中间',{}),
    ('f1x','askBrand','问过那枚胸针背面浅了一线的刻字','f2','胸针背面那串浅了一线的数字',{}),
    ('w2x','ask_missing_file','问过档案室缺的那一页','w3','档案室缺页那件事',{}),
    ('w6x','starMapWon','赢下过那张星图','w7','拿赢下来的星图换',{}),
    # P5-34 二十条：换门类再补一层（问过的记忆 / 学过的手法 / 欠过的账 / 选过的代价）
    ('p_blast','p11_qwake_0','值班册上补签过第七行','p_save','先报机型编号',{}),
    ('qmed','p11_qwake_1','四十七个咖啡袋','p_answer','棉签头按月份数一遍',{}),
    ('b3','calm','走廊上先关阀再回话','b4','共振的速率压低一层',{}),
    ('qc5','ask_urgent','那个「急」字是谁写的','c5a','也写在这张单子上',{}),
    ('qz2','ask_urgent','那个「急」字是谁写的','z2b','也在这张便签上',{}),
    ('qm3a','sawTank','推门看过那个水箱','m3b','在火里响不响',{}),
    ('qm4b','ask_coin','那枚硬币是谁留的','m4c','立在账本边上',{}),
    ('qm6a','ask_same_type','为什么把同一型的分开挂','m6g','按型号分的先后',{}),
    ('qx1a','ask_blank_rows','那四格为什么没人敢签','x1m','最后那几页为什么也没人签',{}),
    ('qx3b','ask_borrower','借枪的人是谁','x3h','借过同一把枪',{}),
    ('x5','learn_tube','学过她捋管子那一下','x5c','捏一遍她手腕的脉',{}),
    ('g0','deletePower','选过删掉她的能力','g0x','四个人的心跳排一遍',{}),
    ('qg1x','wound_b5','用过粒子共振续她的心跳','g1m','门缝压到三指',{}),
    ('g3a','deletePower','选过删掉她的能力','g3x','按普通人的顺序点',{}),
    ('g4a','knows_pry','斜缝那道漆是谁撬的','g4x','比给六颗星看',{}),
    ('qt4','sawTank','推门看过那个水箱','t5','像听水箱那样听它响',{}),
    ('b6x','wound_b5','用过粒子共振续她的心跳','c9','左手指节上还剩几下',{}),
    ('qc7','scarSeen','右手虎口那道旧疤','vx1','第二道门把手摸一遍',{}),
    ('x4x','ask_noise_ch','杂音那两个频道是谁在用','x5','那两个频道还在不在响',{}),
    ('cs_x','brave','冲进走廊看过那片火','sms2','站到枪口和门之间',{}),
    # P5-36 二十五条：门换成 allTrust / flagsAll / flagsCount / notFlag 三类一起上
    ('qc9','','四个人的信任都至少一格','c10a','手背上把编号写一遍',{},{'flags':{},'trust':1}),
    ('qc9','mark_volume','在档案上调过卷号','c10a','补个卷标',{},{'flags':{'mark_volume':True},'trust':0}),
    ('qc9','sawTank','推门看过那个水箱','c10a','涂黑那层墨对着灯照一遍',{},{'flags':{'sawTank':True},'trust':0}),
    ('b5x','scarSeen','右手虎口那道旧疤','c6','记住她切回路的顺序',{},{'flags':{'scarSeen':True},'trust':0}),
    ('b5x','','四个人的信任都至少一格','c6','把频率让出去一半',{},{'flags':{},'trust':1}),
    ('qk2','ask_coin','那枚硬币是谁留的','w1b','跟那枚硬币是不是一路来的',{},{'flags':{'ask_coin':True},'trust':0}),
    ('qk2','read_coin_year','认得硬币背面的年份','w1b','认这两位数是几几年的',{},{'flags':{'read_coin_year':True},'trust':0}),
    ('qk2','','硬币、缺页、借枪里至少问过两件','w1b','把这几件事并在一起问',{},{'flags':{'ask_coin':True,'ask_borrower':True},'trust':0}),
    ('qw2a','ask_borrower','问过借枪的人是谁','w2b','借枪那晚是不是也没吃上饭',{},{'flags':{'ask_borrower':True},'trust':0}),
    ('qw2a','saw_worn_key','看过那把磨秃的钥匙','w2b','筷子磨的是哪一头',{},{'flags':{'saw_worn_key':True},'trust':0}),
    ('qw2a','','四个人的信任都至少一格','w2b','先把面拨一半给她',{},{'flags':{},'trust':1}),
    ('qk4','ask_borrower','问过借枪的人是谁','w3','那个人受的伤',{},{'flags':{'ask_borrower':True},'trust':0}),
    ('qk4','ask_missing_file','问过那份缺页的调阅记录','w3','跟药箱一起摆出来',{},{'flags':{'ask_missing_file':True},'trust':0}),
    ('qk4','','硬币和借枪两件事都问过','w3','两件事一起摊开问',{},{'flags':{'ask_coin':True,'ask_borrower':True},'trust':0}),
    ('r_store','starMapMissed','星图上失过一次手','x2','看一眼招牌上的字',{},{'flags':{'starMapMissed':True},'trust':0}),
    ('r_store','','四个人的信任都至少两格','x2','先回柜台把灯关了',{},{'flags':{},'trust':2}),
    ('r_store','','没冲进走廊的那一次','x2','先扶住门再出去',{},{'flags':{},'trust':0},{'flags':{'brave':True},'trust':0}),
    ('x2r','starMapMissed','星图上失过一次手','x3','先把糖纸的折痕认清',{},{'flags':{'starMapMissed':True},'trust':0}),
    ('x2r','','四个人的信任都至少三格','x3','把糖纸摊在膝盖上',{},{'flags':{},'trust':3}),
    ('x2r','ask_coin','那枚硬币是谁留的','x3','硬币还在不在药盒里',{},{'flags':{'ask_coin':True},'trust':0}),
    ('qz4b','metWuzi','瓦砾边叫住过那个清洁工','z4y','先看纸的折向',{},{'flags':{'metWuzi':True},'trust':0}),
    ('qz4b','sawTank','推门看过那个水箱','z4y','先量这三张纸的边距',{},{'flags':{'sawTank':True},'trust':0}),
    ('qz4b','','「急」字和同型分开挂两件事都问过','z4y','一起摆给岑',{},{'flags':{'ask_urgent':True,'ask_same_type':True},'trust':0}),
    ('qz5','ask_missing_file','问过那份缺页的调阅记录','z6y','页码跟这段波形对上',{},{'flags':{'ask_missing_file':True},'trust':0}),
    ('qz5','ask_urgent','那个「急」字是谁写的','z6y','也写在这份记录上',{},{'flags':{'ask_urgent':True},'trust':0}),
    # P5-38 三十一条：九处老岔口各再叠三道（单旗标 / 两旗标合 / 三旗标凑两条），
    # 外加井口新叉 b38x 的四道（按日志的层 / 分管的叠法 / 只看亲眼过的 / 不逞能照念）
    ('qc9','sawChart','没看过那张给药单','c10a','照那张给药单再对一遍',{},{'flags':{'sawChart':True},'trust':0}),
    ('qc9','','疤没看过','c10a','先看手背那道疤',{},{'flags':{'scarSeen':True,'ask_urgent':True},'trust':0},{'flags':{'scarSeen':True},'trust':0}),
    ('qc9','','横过一次、稳过一次','c10a','把横过的和稳过的摆到一块',{},{'flags':{'brave':True,'calm':True},'trust':0},{'flags':{'brave':True},'trust':0}),
    ('b5x','p11_qc3_1','序章没先问过床号','c6','按序章值班室那条路的问法',{},{'flags':{'p11_qc3_1':True},'trust':0}),
    ('b5x','','没学过分管怎么走','c6','照分管的走法',{},{'flags':{'learn_tube':True,'ask_same_type':True},'trust':0},{'flags':{'learn_tube':True},'trust':0}),
    ('b5x','','那晚的夜水，你已经问过了','c6','那晚的夜水没问出口',{},{'flags':{},'trust':0},{'flags':{'ask_night_water':True},'trust':0}),
    ('qk2','wuziWaiter','吴子不在走廊上等','w1b','先看走廊上还坐着的那个人',{},{'flags':{'wuziWaiter':True},'trust':0}),
    ('qk2','','星图那关也没数下来','w1b','一边等吴子，一边把星图那关的数接着数下去',{},{'flags':{'wuziWaiter':True,'starMapWon':True},'trust':0},{'flags':{'wuziWaiter':True},'trust':0}),
    ('qk2','','这三样手里不到两样','w1b','硬币年份、账、还有 X 这个名字',{},{'flags':{'knowX':True,'ledgerOk':True},'trust':0},{'flags':{'knowX':True},'trust':0}),
    ('qw2a','ledgerOk','账还没对上','w2b','账已经对上了，就按对上的那本问',{},{'flags':{'ledgerOk':True},'trust':0}),
    ('qw2a','','或者根本没见着吴子','w2b','认过硬币年份，也见过吴子',{},{'flags':{'read_coin_year':True,'metWuzi':True},'trust':0},{'flags':{'read_coin_year':True},'trust':0}),
    ('qw2a','','刻度、日志、X，手里不到两样','w2b','记过刻度的、看过日志的，挑着用',{},{'flags':{'knowX':True,'sawLog':True},'trust':0},{'flags':{'knowX':True},'trust':0}),
    ('qk4','mark_volume','这一档的量没记过','w3','先记下这一档的量',{},{'flags':{'mark_volume':True},'trust':0}),
    ('qk4','','或者硬币年份还没认','w3','水箱看过了，硬币年份也翻过了',{},{'flags':{'sawTank':True,'read_coin_year':True},'trust':0},{'flags':{'sawTank':True},'trust':0}),
    ('qk4','','推对、挡人、失手，凑不满两条','w3','推对过的、替人挡过的、失过手的',{},{'flags':{'deduce_ok_m6':True,'shieldMingyan':True},'trust':0},{'flags':{'deduce_ok_m6':True},'trust':0}),
    ('r_store','deduce_bad_w5','五章那条还没推错','x2','五章那条推错了，正好反过来看',{},{'flags':{'deduce_bad_w5':True},'trust':0}),
    ('r_store','','X 和硬币年份，还差一样','x2','认得 X，也认过硬币年份',{},{'flags':{'knowX':True,'read_coin_year':True},'trust':0},{'flags':{'knowX':True},'trust':0}),
    ('r_store','','查、量、翻桶，凑不满两件','x2','查过的、量过的、翻过的桶',{},{'flags':{'investigate':True,'calcChamber':True},'trust':0},{'flags':{'investigate':True},'trust':0}),
    ('x2r','deduce_bad_m6','二章那一步没推错','x3','二章推错的那一步，这回当尺子用',{},{'flags':{'deduce_bad_m6':True},'trust':0}),
    ('x2r','','没推对过，或缺页没问','x3','推对过一回、缺页也问过',{},{'flags':{'deduce_ok_w5':True,'ask_missing_file':True},'trust':0},{'flags':{'deduce_ok_w5':True},'trust':0}),
    ('x2r','','X、推对、照片，凑不满两条','x3','X、推对的一回、那张照片',{},{'flags':{'knowX':True,'deduce_ok_w5':True},'trust':0},{'flags':{'knowX':True},'trust':0}),
    ('qz4b','defyMingyan','还没当面顶过他','z4y','顶过他一回，这次照顶过的那回说',{},{'flags':{'defyMingyan':True},'trust':0}),
    ('qz4b','','序章没走过那条路','z4y','序章那条路走过的，加上记过的量',{},{'flags':{'mark_volume':True,'p11_qwake_1':True},'trust':0},{'flags':{'mark_volume':True},'trust':0}),
    ('qz4b','','那晚的话，你已经问过了','z4y','那晚的话没问出口',{},{'flags':{},'trust':0},{'flags':{'ask_night_water':True},'trust':0}),
    ('qz5','stack_gloves','没叠过那副手套','z6y','先把手套叠回原样',{},{'flags':{'stack_gloves':True},'trust':0}),
    ('qz5','','日志没看，或没见着人','z6y','日志看过、人也见过',{},{'flags':{'sawLog':True,'metWuzi':True},'trust':0},{'flags':{'sawLog':True},'trust':0}),
    ('qz5','','账、人、水箱，凑不满两样','z6y','账、人、水箱，凑两样说',{},{'flags':{'ledgerOk':True,'metWuzi':True},'trust':0},{'flags':{'ledgerOk':True},'trust':0}),
    ('b38x','','或 X 这个名字还没认下','b38a','按那本日志的层对齐',{},{'flags':{'sawLog':True,'knowX':True},'trust':0},{'flags':{'sawLog':True},'trust':0}),
    ('b38x','','没学过分管怎么走','b38b','照分管的走法，一截一截往上叠',{},{'flags':{'learn_tube':True,'ask_same_type':True},'trust':0},{'flags':{'learn_tube':True},'trust':0}),
    ('b38x','','三处你只亲眼看过一处','b38c','只拿你亲眼看过的那几处',{},{'flags':{'sawTank':True,'sawStar':True},'trust':0},{'flags':{'sawTank':True},'trust':0}),
    ('b38x','','这会儿站不住','b38d','不逞能：站在井口',{},{'flags':{},'trust':0},{'flags':{'brave':True},'trust':0}),
    # P5-40 四十条：四个新岔口（b40a 膜的用量 / b40b 签字前 / b40c 四条波形 / b40d 时间戳与页码）
    # 各五道门，外加九处老岔口与井口叉各叠两道
    ('qc9','','序章值班册上没签过第一行','c10a','序章值班册上，先从你签',{},{'flags': {'p11_qwake_0': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('qc9','','问人、推瓶、拧表，凑不满两条','c10a','问过是谁、推过瓶子、拧',{},{'flags': {'ask_who': True, 'push_bottle': True}, 'trust': 0},{'flags': {'ask_who': True}, 'trust': 0}),
    ('b5x','','手里没有财团那张证','c6','先把财团顾问那张证亮出',{},{'flags': {'id_cap': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('b5x','','吴子没见着，或星轨没看过','c6','见过吴子，也看她数过星',{},{'flags': {'metWuzi': True, 'sawStar': True}, 'trust': 0},{'flags': {'metWuzi': True}, 'trust': 0}),
    ('qk2','','二章还没推对过','w1b','二章推对过的那一次，照',{},{'flags': {'deduce_ok_m6': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('qk2','','序章那三处只走过一处','w1b','序章那三处岔口走过两处',{},{'flags': {'p11_qc7_0': True, 'p11_qc9_1': True}, 'trust': 0},{'flags': {'p11_qc7_0': True}, 'trust': 0}),
    ('qw2a','','吴子不在走廊上等','w2b','先看还坐在走廊上等的那',{},{'flags': {'wuziWaiter': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('qw2a','','水箱没看，或账没对上','w2b','水箱看过，账也对上了',{},{'flags': {'sawTank': True, 'ledgerOk': True}, 'trust': 0},{'flags': {'sawTank': True}, 'trust': 0}),
    ('qk4','','没经过那场竞价','w3','按竞价那回的算法，一笔',{},{'flags': {'bidWar': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('qk4','','急、疤、日志，凑不满两条','w3','问过急不急、看过疤、翻',{},{'flags': {'ask_urgent': True, 'scarSeen': True}, 'trust': 0},{'flags': {'ask_urgent': True}, 'trust': 0}),
    ('r_store','','没答应过替她保管名单','x2','照替她保管名单那回的稳',{},{'flags': {'acceptWuzi': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('r_store','','这一路你太稳了，稳到不用这份','x2','这次心里没底，就照着没',{},{'flags': {}, 'trust': 0},{'flags': {'calm': True}, 'trust': 0}),
    ('x2r','','没查过那些线','x3','照查线那回的查法，一条',{},{'flags': {'investigate': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('x2r','','星图没失手，或缺页没问','x3','星图失过手，缺页也问过',{},{'flags': {'starMapMissed': True, 'ask_missing_file': True}, 'trust': 0},{'flags': {'starMapMissed': True}, 'trust': 0}),
    ('qz4b','','序章值班册没按顺序念过','z4y','按序章值班册的顺序，从',{},{'flags': {'p11_qwake_0': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('qz4b','','问人、笔锋、赌，凑不满两条','z4y','问过是谁、看过笔锋、赌',{},{'flags': {'ask_who': True, 'read_stroke': True}, 'trust': 0},{'flags': {'ask_who': True}, 'trust': 0}),
    ('qz5','','还没稳住过','z6y','这一路稳下来的那份，正',{},{'flags': {'calm': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('qz5','','花没答应过养，或星轨没看过','z6y','答应过替她养花，也看她',{},{'flags': {'keepMoli': True, 'sawStar': True}, 'trust': 0},{'flags': {'keepMoli': True}, 'trust': 0}),
    ('b38x','','没叠过那副手套','j29k','先把散落的手套叠齐，再',{},{'flags': {'stack_gloves': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('b38x','','吴子没在等，或没见过','j29k','等人的人和见过的人，都',{},{'flags': {'wuziWaiter': True, 'metWuzi': True}, 'trust': 0},{'flags': {'wuziWaiter': True}, 'trust': 0}),
    ('b40a','','手背上那道疤没让她看过','b40a1','先把手背那道还没好的口',{},{'flags': {'scarSeen': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('b40a','','没学过分管怎么走，也没问过是不是同一型号','b40a2','照学过分管的那种量法',{},{'flags': {'learn_tube': True, 'ask_same_type': True}, 'trust': 0},{'flags': {'learn_tube': True}, 'trust': 0}),
    ('b40a','','单子上的数，手里不到两样','b40a3','把单子上数过的那三样拢',{},{'flags': {'sawChart': True, 'mark_volume': True}, 'trust': 0},{'flags': {'sawChart': True}, 'trust': 0}),
    ('b40a','','手里没有那张临时证','b40a4','亮出科研助手那张临时证',{},{'flags': {'id_sci': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('b40a','','她那套走法你已经学过了','b40a5','她那套走法你还没学过',{},{'flags': {}, 'trust': 0},{'flags': {'learn_tube': True}, 'trust': 0}),
    ('b40b','','账还没对上','b40b1','账已经对上了，就按对上',{},{'flags': {'ledgerOk': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('b40b','','硬币没问，或缺页没问','b40b2','硬币和缺页都问过',{},{'flags': {'ask_coin': True, 'ask_missing_file': True}, 'trust': 0},{'flags': {'ask_coin': True}, 'trust': 0}),
    ('b40b','','竞价、星图、量，凑不满两条','b40b3','竞过价、赢过星图、记过',{},{'flags': {'bidWar': True, 'starMapWon': True}, 'trust': 0},{'flags': {'bidWar': True}, 'trust': 0}),
    ('b40b','','二章还没推对过','b40b4','二章推对过一次，这次照',{},{'flags': {'deduce_ok_m6': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('b40b','','那个「急」字，你已经问过了','b40b5','那个「急」字没问，就按',{},{'flags': {}, 'trust': 0},{'flags': {'ask_urgent': True}, 'trust': 0}),
    ('b40c','','她手腕那道伤还没看过','b40c1','先看她手腕上那道还没结',{},{'flags': {'noticeWound': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('b40c','','舱没量过，或线没查过','b40c2','量过的舱、查过的线',{},{'flags': {'calcChamber': True, 'investigate': True}, 'trust': 0},{'flags': {'calcChamber': True}, 'trust': 0}),
    ('b40c','','硬币、年份、名字，凑不满两条','b40c3','硬币、年份、名字，凑两',{},{'flags': {'ask_coin': True, 'read_coin_year': True}, 'trust': 0},{'flags': {'ask_coin': True}, 'trust': 0}),
    ('b40c','','这一路你都在冲，坐不下来','b40c4','这次不冲，坐着把四条波',{},{'flags': {}, 'trust': 0},{'flags': {'brave': True}, 'trust': 0}),
    ('b40c','','还没替明岩挡过那一下','b40c5','替明岩挡过那一下',{},{'flags': {'shieldMingyan': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('b40d','','缺页那件事没问过','b40d1','照问缺页那次的问法，先',{},{'flags': {'ask_missing_file': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('b40d','','日志没看，或刻度没记','b40d2','日志和刻度一起对',{},{'flags': {'sawLog': True, 'mark_volume': True}, 'trust': 0},{'flags': {'sawLog': True}, 'trust': 0}),
    ('b40d','','序章那几处岔口，只走过一处','b40d3','序章那几处岔口走过两处',{},{'flags': {'p11_qc9_1': True, 'p11_qc7_0': True}, 'trust': 0},{'flags': {'p11_qc9_1': True}, 'trust': 0}),
    ('b40d','','还没当面顶过他','b40d4','顶过他一回，这次照顶过',{},{'flags': {'defyMingyan': True}, 'trust': 0},{'flags': {}, 'trust': 0}),
    ('b40d','','那个「急」字，你已经问过了','b40d5','那个「急」字没问，就按',{},{'flags': {}, 'trust': 0},{'flags': {'ask_urgent': True}, 'trust': 0}),
    # P5-42 四十九条：四个新岔口（b42a 序章物件数 / b42b 一章进门先看什么 /
    # b42c 三章立规矩 / b42d 终章四分钟先看哪样）各五道门，外加老岔口与 P5-38/P5-40 新叉共二十九道
    ('b42a','scarSeen','手背上那道口子还没让她看过','b42a1','先看手背那道还没好的口子',{},{'flags':{'scarSeen':True},'trust':0},{'flags':{},'trust':0}),
    ('b42a','','值班室问人数那一回，没走中间那条','b42a2','按值班室问人数的那回',{},{'flags':{'p11_qmed_1':True},'trust':0},{'flags':{},'trust':0}),
    ('b42a','','证没带，或那句话没问过','b42a3','先用那张证问一句',{},{'flags':{'id_cap':True,'askPower':True},'trust':0},{'flags':{'id_cap':True},'trust':0}),
    ('b42a','','那张给药单没看过','b42a4','先把那张给药单上的数',{},{'flags':{'sawChart':True},'trust':0},{'flags':{},'trust':0}),
    ('b42a','','那个人你已经见过了','b42a5','还没见过那个人',{},{'flags':{},'trust':0},{'flags':{'metWuzi':True},'trust':0}),
    ('b42b','mark_volume','这一档的量没记过','b42b1','先记下这一档的量',{},{'flags':{'mark_volume':True},'trust':0},{'flags':{},'trust':0}),
    ('b42b','','没学过分管怎么走，也没问过是不是同一型号','b42b2','照学过的走法，从接头开始',{},{'flags':{'learn_tube':True,'ask_same_type':True},'trust':0},{'flags':{'learn_tube':True},'trust':0}),
    ('b42b','','问人、拧表、笔锋，凑不满两条','b42b3','问过是谁、拧过表、看过笔锋',{},{'flags':{'ask_who':True,'read_stroke':True},'trust':0},{'flags':{'ask_who':True},'trust':0}),
    ('b42b','','手里没有那张临时证','b42b4','把那张临时证摊在台面上',{},{'flags':{'id_sci':True},'trust':0},{'flags':{},'trust':0}),
    ('b42b','','这一路你太稳了，稳到不用这份','b42b5','这次心里没底',{},{'flags':{},'trust':0},{'flags':{'calm':True},'trust':0}),
    ('b42c','ledgerOk','账还没对上','b42c1','账对上了，就按对上的那本立规矩',{},{'flags':{'ledgerOk':True},'trust':0},{'flags':{},'trust':0}),
    ('b42c','','硬币没问，或缺页没问','b42c2','硬币和缺页都问过',{},{'flags':{'ask_coin':True,'ask_missing_file':True},'trust':0},{'flags':{'ask_coin':True},'trust':0}),
    ('b42c','','竞价、星图、量，凑不满两条','b42c3','竞过价、赢过星图、记过量',{},{'flags':{'bidWar':True,'starMapWon':True},'trust':0},{'flags':{'bidWar':True},'trust':0}),
    ('b42c','','暖夜、独发、指火，凑不满两条','b42c4','暖过夜、独发过信号、指过火',{},{'flags':{'warmNight':True,'soloSignal':True},'trust':0},{'flags':{'warmNight':True},'trust':0}),
    ('b42c','','那个「急」字，你已经问过了','b42c5','那个「急」字没问，就按不急的写',{},{'flags':{},'trust':0},{'flags':{'ask_urgent':True},'trust':0}),
    ('b42d','knows_pry','斜缝那道漆是谁撬的，你还不知道','b42d1','斜缝那道漆是谁撬的，你知道',{},{'flags':{'knows_pry':True},'trust':0},{'flags':{},'trust':0}),
    ('b42d','','门缝没量过，或舱没算过','b42d2','量过的门缝、算过的舱',{},{'flags':{'measure_gap':True,'calcChamber':True},'trust':0},{'flags':{'measure_gap':True},'trust':0}),
    ('b42d','','查线、钳子、草稿，凑不满两条','b42d3','查过的、问过的那把钳子',{},{'flags':{'investigate':True,'felt_draft':True},'trust':0},{'flags':{'investigate':True},'trust':0}),
    ('b42d','','这一路你都在冲，数不下来','b42d4','这回不冲，先数秒',{},{'flags':{},'trust':0},{'flags':{'brave':True},'trust':0}),
    ('b42d','','还没选过把能力分出去','b42d5','选过把能力分出去',{},{'flags':{'sharePower':True},'trust':0},{'flags':{},'trust':0}),
    ('qc9','read_stroke','没看过她写字的笔锋','c10a','看她写字时的笔锋',{},{'flags':{'read_stroke':True},'trust':0},{'flags':{},'trust':0}),
    ('qc9','','稳住过、看过图，差一样','c10a','稳住过，也看过那张图',{},{'flags':{'calm':True,'sawChart':True},'trust':0},{'flags':{'calm':True},'trust':0}),
    ('b5x','ask_who','没问过「是谁」','c6','先问一句「是谁」',{},{'flags':{'ask_who':True},'trust':0},{'flags':{},'trust':0}),
    ('b5x','','日志没翻，或量没记','c6','翻过日志，也记过量',{},{'flags':{'sawLog':True,'mark_volume':True},'trust':0},{'flags':{'sawLog':True},'trust':0}),
    ('qk2','read_stroke','笔锋没看过','w1b','照她写字的笔锋认这一笔',{},{'flags':{'read_stroke':True},'trust':0},{'flags':{},'trust':0}),
    ('qk2','','序章那几处只走过一处','w1b','序章值班室那几处走过两处',{},{'flags':{'p11_qc3_0':True,'p11_qc5_1':True},'trust':0},{'flags':{'p11_qc3_0':True},'trust':0}),
    ('qw2a','defyMingyan','还没当面顶过他','w2b','顶过他一回，这次照顶过的那回说',{},{'flags':{'defyMingyan':True},'trust':0},{'flags':{},'trust':0}),
    ('qw2a','','证没带，或图没看过','w2b','那张证和那张曲线图，一起摊',{},{'flags':{'id_cap':True,'sawChart':True},'trust':0},{'flags':{'id_cap':True},'trust':0}),
    ('qk4','soloSignal','没独发过信号','w3','独发过一次信号，照那次的量法',{},{'flags':{'soloSignal':True},'trust':0},{'flags':{},'trust':0}),
    ('qk4','','序章走过的地方不到两处','w3','序章走过两处，按那两处说',{},{'flags':{'p11_qwake_0':True,'p11_qmed_1':True},'trust':0},{'flags':{'p11_qwake_0':True},'trust':0}),
    ('r_store','trustWuzi','还没信过她','x2','信过她一回，这回按信的那份走',{},{'flags':{'trustWuzi':True},'trust':0},{'flags':{},'trust':0}),
    ('r_store','','照片没问，或伤没看','x2','问过那张照片，也看过她那道伤',{},{'flags':{'ask_photo':True,'noticeWound':True},'trust':0},{'flags':{'ask_photo':True},'trust':0}),
    ('x2r','calcChamber','舱没算过','x3','算过那间舱，就按算出来的走',{},{'flags':{'calcChamber':True},'trust':0},{'flags':{},'trust':0}),
    ('x2r','','名字、账、硬币，凑不满两条','x3','名字、账、硬币，凑两条',{},{'flags':{'knowX':True,'ask_coin':True},'trust':0},{'flags':{'knowX':True},'trust':0}),
    ('qz4b','p11_qmed_2','序章那条没选过','z4y','序章值班室选了最后那条，照那条说',{},{'flags':{'p11_qmed_2':True},'trust':0},{'flags':{},'trust':0}),
    ('qz4b','','稳住过、水箱，差一样','z4y','稳住过，也看过水箱',{},{'flags':{'calm':True,'sawTank':True},'trust':0},{'flags':{'calm':True},'trust':0}),
    ('qz5','scarSeen','那道疤没看过','z6y','虎口那道旧疤还在，照那回再问一遍',{},{'flags':{'scarSeen':True},'trust':0},{'flags':{},'trust':0}),
    ('qz5','','序章走过的地方不到两处','z6y','序章走过两处，按那两处核',{},{'flags':{'p11_qc9_0':True,'p11_qc5_1':True},'trust':0},{'flags':{'p11_qc9_0':True},'trust':0}),
    ('b40a','metWuzi','没见过吴子','c8b','见过吴子，按他教的看法看这片膜',{},{'flags':{'metWuzi':True},'trust':0},{'flags':{},'trust':0}),
    ('b40a','','急没问，或图没看','c8b','问过急不急，也看过那张图',{},{'flags':{'ask_urgent':True,'sawChart':True},'trust':0},{'flags':{'ask_urgent':True},'trust':0}),
    ('b40b','bidWar','没经过那场竞价','mv1','按竞价那回的算法，一笔一笔倒推',{},{'flags':{'bidWar':True},'trust':0},{'flags':{},'trust':0}),
    ('b40b','','问人、笔锋、推瓶，凑不满两条','mv1','问过是谁、看过笔锋、推过瓶子',{},{'flags':{'ask_who':True,'push_bottle':True},'trust':0},{'flags':{'ask_who':True},'trust':0}),
    ('b40c','starMapMissed','星图没失手','ha1','星图失过手，这次先把错的那条划掉',{},{'flags':{'starMapMissed':True},'trust':0},{'flags':{},'trust':0}),
    ('b40c','','缺页没问，或账没对上','ha1','缺页问过，账也对上了',{},{'flags':{'ask_missing_file':True,'ledgerOk':True},'trust':0},{'flags':{'ask_missing_file':True},'trust':0}),
    ('b40d','p11_qmed_1','序章那条没选过','z6','序章值班室选了中间那条，照中间那条核',{},{'flags':{'p11_qmed_1':True},'trust':0},{'flags':{},'trust':0}),
    ('b40d','','星图、水箱、量，凑不满两条','z6','星图、水箱、量，凑两条',{},{'flags':{'sawStar':True,'mark_volume':True},'trust':0},{'flags':{'sawStar':True},'trust':0}),
    ('b38x','ledgerOk','账还没对上','j29k','账已经对上了，按对上的那本摆',{},{'flags':{'ledgerOk':True},'trust':0},{'flags':{},'trust':0}),
    ('b38x','','序章那两处没都走过','j29k','序章两处都走过，才敢把数对上',{},{'flags':{'p11_qwake_0':True,'p11_qmed_2':True},'trust':0},{'flags':{'p11_qwake_0':True},'trust':0}),
    ('b38x','','名字、账、硬币，凑不满两条','j29k','名字、账、硬币，凑两条，才敢把三份数摊在一级上',{},{'flags':{'knowX':True,'ask_coin':True},'trust':0},{'flags':{'knowX':True},'trust':0}),
    # P5-46 七十七道：五个新岔口（b46a 序章先交什么 / b46b 一章怎么答那句话 / b46c 三章先核哪一笔 /
    # b46d 四章第一栏填谁 / b46e 五章还剩几步）各六门，另二十三处各叠两道、b40a 一道
    ('b46a', 'id_sci', '科研助手那张临时证', 'b46a1', '把临时证摊在电梯按钮上', {}, {'flags': {'id_sci': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46a', '', '财团顾问，加上问过这权力是谁给的', 'b46a2', '用财团那张签字权，顺便把那句话问出去', {}, {'flags': {'id_cap': True, 'askPower': True}, 'trust': 0}, {'flags': {'id_cap': True}, 'trust': 0}),
    ('b46a', '', '问过时间、问过醒来、问过风险，凑不满两条', 'b46a3', '把问过的那几条按顺序说一遍', {}, {'flags': {'p11_qmed_1': True, 'p11_qwake_1': True}, 'trust': 0}, {'flags': {'p11_qmed_1': True}, 'trust': 0}),
    ('b46a', '', '冲进走廊的那点胆', 'b46a4', '退半步，把外套拢紧', {}, {'flags': {}, 'trust': 0}, {'flags': {'brave': True}, 'trust': 0}),
    ('b46a', 'sawChart', '明焰抽屉里见过那张曲线图', 'b46a5', '把曲线图上的那个坡说给她听', {}, {'flags': {'sawChart': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46a', 'sawStar', '看过她数星轨', 'b46a6', '把她数星轨那次说给她听', {}, {'flags': {'sawStar': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46b', 'id_sci', '科研助手算是这院里的人', 'b46b1', '把临时证从窗口递进去', {}, {'flags': {'id_sci': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46b', '', '问过是谁让进来的，也看过她拧表', 'b46b2', '说你先问过这一句，再报名字', {}, {'flags': {'ask_who': True, 'tighten_watch': True}, 'trust': 0}, {'flags': {'ask_who': True}, 'trust': 0}),
    ('b46b', '', '看过笔锋、报过白泠、想过合法化，凑不满两条', 'b46b3', '把签名的笔锋学给她看', {}, {'flags': {'read_stroke': True, 'reportBailing': True}, 'trust': 0}, {'flags': {'read_stroke': True}, 'trust': 0}),
    ('b46b', '', '那道疤没看过', 'b46b4', '把袖子放下来，答话时手不抬', {}, {'flags': {}, 'trust': 0}, {'flags': {'scarSeen': True}, 'trust': 0}),
    ('b46b', 'sawTank', '水箱边上量过那一截', 'b46b5', '把那截水的宽度比给她看', {}, {'flags': {'sawTank': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46b', '', '看过那道疤，也见过那张图', 'b46b6', '把两道证据并在一句话里', {}, {'flags': {'scarSeen': True, 'sawChart': True}, 'trust': 0}, {'flags': {'scarSeen': True}, 'trust': 0}),
    ('b46c', 'gamble', '跟她赌过那一局', 'b46c1', '先核赌局那笔账', {}, {'flags': {'gamble': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46c', '', '看过水纹，也扣过那一页', 'b46c2', '先核水纹那一页的背面', {}, {'flags': {'read_watermark': True, 'hold_page': True}, 'trust': 0}, {'flags': {'read_watermark': True}, 'trust': 0}),
    ('b46c', 'read_stroke', '看过那笔的笔锋', 'b46c3', '先核笔锋对不上的那一笔', {}, {'flags': {'read_stroke': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46c', '', '那天没说全的那句', 'b46c4', '先核软皮那本的最后三页', {}, {'flags': {}, 'trust': 0}, {'flags': {'standoffTruth': True}, 'trust': 0}),
    ('b46c', 'pact_m', '跟她定过的那条约定', 'b46c5', '先核约定写在哪儿', {}, {'flags': {'pact_m': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46c', 'ask_coin', '问过那枚硬币', 'b46c6', '先核硬币换过的那一笔', {}, {'flags': {'ask_coin': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46d', 'sawScar', '那道疤', 'b46d1', '填：疤', {}, {'flags': {'sawScar': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46d', 'star_note', '星图那张便条', 'b46d2', '填：便条', {}, {'flags': {'star_note': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46d', 'owe_mirror', '欠着的那面镜子', 'b46d3', '填：镜子', {}, {'flags': {'owe_mirror': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46d', 'watch_ring', '看过她表壳上那圈痕', 'b46d4', '填：表', {}, {'flags': {'watch_ring': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46d', 'ask_who', '问过是谁让进来的那句', 'b46d5', '填：引荐人', {}, {'flags': {'ask_who': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46d', 'ask_blank_rows', '问过那几行为什么空着', 'b46d6', '填：空行', {}, {'flags': {'ask_blank_rows': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46e', 'ask_pliers', '回廊第一层问过那把钳子', 'b46e1', '按钳子量过的宽度算步', {}, {'flags': {'ask_pliers': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46e', '', '知道有几个人，也知道灯怎么遮', 'b46e2', '按人头算，一人一级', {}, {'flags': {'knowCount': True, 'cover_light': True}, 'trust': 0}, {'flags': {'knowCount': True}, 'trust': 0}),
    ('b46e', '', '信过吴子、算过舱、对过账，凑不满两条', 'b46e3', '按舱的尺寸折算', {}, {'flags': {'trustWuzi': True, 'calcChamber': True}, 'trust': 0}, {'flags': {'trustWuzi': True}, 'trust': 0}),
    ('b46e', '', '先关阀再回话的那份稳', 'b46e4', '不数，直接走上去', {}, {'flags': {}, 'trust': 0}, {'flags': {'calm': True}, 'trust': 0}),
    ('b46e', 'investigate', '查线那条路', 'b46e5', '顺着线走，线到哪儿算到哪儿', {}, {'flags': {'investigate': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46e', '', '问过那枚硬币，也把账对上过', 'b46e6', '按账上记的余量算', {}, {'flags': {'ask_coin': True, 'ledgerOk': True}, 'trust': 0}, {'flags': {'ask_coin': True}, 'trust': 0}),
    ('qc9', 'sawLog', '看过那份值班日志', 'c10a', '照值班日志上写的', {}, {'flags': {'sawLog': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qc9', 'ask_same_type', '问过同类的人是不是都这样写', 'c10a', '问一句同类的人怎么写的', {}, {'flags': {'ask_same_type': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b5x', 'ask_same_type', '问过同类的人是不是都这样写', 'c6', '问一句同类的人怎么写的', {}, {'flags': {'ask_same_type': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b5x', 'brave', '冲进走廊的那点胆', 'c6', '照冲进走廊那次的做法', {}, {'flags': {'brave': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qk2', 'brave', '冲进走廊的那点胆', 'w1b', '照冲进走廊那次的做法', {}, {'flags': {'brave': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qk2', 'mark_volume', '按毫升标过液面', 'w1b', '照标过的那条线', {}, {'flags': {'mark_volume': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qw2a', 'keep_old_ticket', '最旧的那张水票', 'w2b', '掏出最旧那张水票', {}, {'flags': {'keep_old_ticket': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qw2a', 'ask_noise_ch', '问过响声从哪个声道来', 'w2b', '先问那声从哪来', {}, {'flags': {'ask_noise_ch': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qk4', 'ask_coin', '问过那枚硬币', 'w3', '把那枚硬币摆出来', {}, {'flags': {'ask_coin': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qk4', 'sawTank', '水箱边上量过那一截', 'w3', '照水箱边量过的宽度', {}, {'flags': {'sawTank': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('r_store', 'read_stroke', '看过那笔的笔锋', 'x2', '先看笔锋', {}, {'flags': {'read_stroke': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('r_store', 'sawLog', '看过那份值班日志', 'x2', '照值班日志上写的', {}, {'flags': {'sawLog': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('x2r', 'sawLog', '看过那份值班日志', 'x3', '照值班日志上写的', {}, {'flags': {'sawLog': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('x2r', 'id_sci', '科研助手那张证', 'x3', '亮出科研助手那张证', {}, {'flags': {'id_sci': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qz4b', 'sawStar', '看过她数星轨', 'z4y', '照她数星轨的方式', {}, {'flags': {'sawStar': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qz4b', 'ask_urgent', '问过急到什么程度', 'z4y', '先问急到什么程度', {}, {'flags': {'ask_urgent': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qz5', 'defyMingyan', '顶过明焰那句', 'z6y', '照顶明焰那次', {}, {'flags': {'defyMingyan': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qz5', 'askPower', '问过这权力是谁给的', 'z6y', '先问这权力是谁给的', {}, {'flags': {'askPower': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b38x', 'askPower', '问过这权力是谁给的', 'j29k', '先问这权力是谁给的', {}, {'flags': {'askPower': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b38x', 'ask_urgent', '问过急到什么程度', 'j29k', '先问急到什么程度', {}, {'flags': {'ask_urgent': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40a', 'sawLog', '看过那份值班日志', 'c8b', '照值班日志上写的', {}, {'flags': {'sawLog': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40b', 'id_cap', '财团顾问那张签字权', 'mv1', '用财团那张签字权', {}, {'flags': {'id_cap': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40b', 'legalPlan', '想过把它变成合法的', 'mv1', '先把合法那步想一遍', {}, {'flags': {'legalPlan': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40c', 'legalPlan', '想过把它变成合法的', 'ha1', '先把合法那步想一遍', {}, {'flags': {'legalPlan': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40c', 'reportBailing', '报过白泠', 'ha1', '照报她那次', {}, {'flags': {'reportBailing': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40d', 'ledgerOk', '把账对上过', 'z6', '照账上那本对', {}, {'flags': {'ledgerOk': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40d', 'coverBailing', '替白泠扛过', 'z6', '照替她扛那次', {}, {'flags': {'coverBailing': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42a', 'brave', '冲进走廊的那点胆', 'p_dawn3', '照冲进走廊那次的做法', {}, {'flags': {'brave': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42a', 'sawStar', '看过她数星轨', 'p_dawn3', '照她数星轨的方式', {}, {'flags': {'sawStar': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42b', 'metWuzi', '瓦砾边叫住过那个清洁工', 'c5', '照清洁工说的那句做', {}, {'flags': {'metWuzi': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42b', 'scarSeen', '看过那道疤', 'c5', '先看那道疤还在不在', {}, {'flags': {'scarSeen': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42c', 'brave', '冲进走廊的那点胆', 'k1s', '照冲进走廊那次的做法', {}, {'flags': {'brave': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42c', 'mark_volume', '按毫升标过液面', 'k1s', '照标过的那条线', {}, {'flags': {'mark_volume': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42d', 'keep_old_ticket', '最旧的那张水票', 't11', '掏出最旧那张水票', {}, {'flags': {'keep_old_ticket': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42d', 'ask_noise_ch', '问过响声从哪个声道来', 't11', '先问那声从哪来', {}, {'flags': {'ask_noise_ch': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44e', 'sawLog', '看过那份值班日志', 'c4a', '照值班日志上写的', {}, {'flags': {'sawLog': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44e', 'ask_urgent', '问过急到什么程度', 'c4a', '先问急到什么程度', {}, {'flags': {'ask_urgent': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44a', 'ask_missing_file', '问过缺的那份文件', 'qm4b', '先问缺的那份文件', {}, {'flags': {'ask_missing_file': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44a', 'metWuzi', '瓦砾边叫住过那个清洁工', 'qm4b', '照清洁工说的那句做', {}, {'flags': {'metWuzi': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44f', 'sawStar', '看过她数星轨', 'z5', '照她数星轨的方式', {'event:forbidden': 1}, {'flags': {'sawStar': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44f', 'id_sci', '科研助手那张证', 'z5', '亮出科研助手那张证', {'event:forbidden': 1}, {'flags': {'id_sci': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44b', 'ask_who', '问过是谁让进来的', 'x1r', '先问一句是谁让进来的', {}, {'flags': {'ask_who': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44b', 'sawStar', '看过她数星轨', 'x1r', '照她数星轨的方式', {}, {'flags': {'sawStar': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44c', 'defyMingyan', '顶过明焰那句', 'g2b', '照顶明焰那次', {}, {'flags': {'defyMingyan': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44c', 'askRisk', '问过风险有多大', 'g2b', '先把风险问清楚', {}, {'flags': {'askRisk': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44d', 'askPower', '问过这权力是谁给的', 't7b', '先问这权力是谁给的', {}, {'flags': {'askPower': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44d', 'ask_urgent', '问过急到什么程度', 't7b', '先问急到什么程度', {}, {'flags': {'ask_urgent': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    # P5-44 六十一条：六个新岔口（b44e 一章开口 / b44a 二章按哪本账落 / b44f 间章先核哪一样 /
    # b44b 四章先查哪一层 / b44c 五章先量哪一段 / b44d 终章三分钟先看哪样）各六门，另二十五处各叠一道
    ('b44e','id_sci','手里没有那张临时证','b44e1','亮出科研助手那张证',{},{'flags':{'id_sci':True},'trust':0},{'flags':{},'trust':0}),
    ('b44e','','证没带，或那句话没问过','b44e2','财团那张证，加上问过这权力',{},{'flags':{'id_cap':True,'askPower':True},'trust':0},{'flags':{'id_cap':True},'trust':0}),
    ('b44e','','问人、拧表、笔锋，凑不满两条','b44e3','问过是谁、拧过表、看过笔锋',{},{'flags':{'ask_who':True,'read_stroke':True},'trust':0},{'flags':{'ask_who':True},'trust':0}),
    ('b44e','','那个人你已经见过了','b44e4','没见过那个人，就按没人指路的走',{},{'flags':{},'trust':0},{'flags':{'metWuzi':True},'trust':0}),
    ('b44e','','那条合法化的路还没选过','b44e5','按那条合法化的计划开口',{},{'flags':{'legalPlan':True},'trust':0},{'flags':{},'trust':0}),
    ('b44e','','疤没看过，或图没看过','b44e6','疤看过，那张曲线图也看过',{},{'flags':{'scarSeen':True,'sawChart':True},'trust':0},{'flags':{'scarSeen':True},'trust':0}),
    ('b44a','ledgerOk','账还没对上','b44a1','账已经对上，就按对上的那本落',{},{'flags':{'ledgerOk':True},'trust':0},{'flags':{},'trust':0}),
    ('b44a','','硬币没问，或星图没赢','b44a2','硬币问过，星图也赢下来了',{},{'flags':{'ask_coin':True,'starMapWon':True},'trust':0},{'flags':{'ask_coin':True},'trust':0}),
    ('b44a','','序章两处、身份、证，凑不满两条','b44a3','序章值班室、身份、那张证',{},{'flags':{'p11_qwake_0':True,'id_sci':True},'trust':0},{'flags':{'p11_qwake_0':True},'trust':0}),
    ('b44a','','你已经在竞价场上坐过','b44a4','没经过那场竞价，就按没竞过价算',{},{'flags':{},'trust':0},{'flags':{'bidWar':True},'trust':0}),
    ('b44a','','还没替她扛过','b44a5','替白泠扛过那一回',{},{'flags':{'coverBailing':True},'trust':0},{'flags':{},'trust':0}),
    ('b44a','','水箱、日志、星图，只看过一处','b44a6','水箱、日志、星图，亲眼看过两处',{},{'flags':{'sawTank':True,'sawStar':True},'trust':0},{'flags':{'sawTank':True},'trust':0}),
    ('b44f','sawLog','那本值班日志没翻过','b44f1','先翻值班日志，对那一晚的钟点',{},{'flags':{'sawLog':True},'trust':0},{'flags':{},'trust':0}),
    ('b44f','','证没带，或那句话没问过','b44f2','那张证加上问过的权力归属',{},{'flags':{'id_cap':True,'askPower':True},'trust':0},{'flags':{'id_cap':True},'trust':0}),
    ('b44f','','序章走过的地方不到两处','b44f3','序章走过的那几处，凑两条',{},{'flags':{'p11_qwake_1':True,'p11_qc5_0':True},'trust':0},{'flags':{'p11_qwake_1':True},'trust':0}),
    ('b44f','','那个人你已经见过了','b44f4','没见过那个人，就按没人教过的问法问',{},{'flags':{},'trust':0},{'flags':{'metWuzi':True},'trust':0}),
    ('b44f','','那道伤你还没受过','b44f5','手腕上那道伤还没好',{},{'flags':{'wound_b5':True},'trust':0},{'flags':{},'trust':0}),
    ('b44f','','风险、序章两页，凑不满两条','b44f6','风险、序章那两页，凑两条',{},{'flags':{'askRisk':True,'p11_qc5_2':True},'trust':0},{'flags':{'askRisk':True},'trust':0}),
    ('b44b','investigate','那些线还没查过','b44b1','先查那些线',{},{'flags':{'investigate':True},'trust':0},{'flags':{},'trust':0}),
    ('b44b','','名单没接过，或照片没问','b44b2','替她保管过名单，也问过那张照片',{},{'flags':{'acceptWuzi':True,'ask_photo':True},'trust':0},{'flags':{'acceptWuzi':True},'trust':0}),
    ('b44b','','推对过的地方不到两处','b44b3','二章、五章、六章，推对过两步',{},{'flags':{'deduce_ok_w5':True,'deduce_ok_m6':True},'trust':0},{'flags':{'deduce_ok_w5':True},'trust':0}),
    ('b44b','','这一路都在冲，坐不下来','b44b4','这回不冲',{},{'flags':{},'trust':0},{'flags':{'brave':True},'trust':0}),
    ('b44b','','那四格的事没问过','b44b5','那四格为什么没人敢签',{},{'flags':{'ask_blank_rows':True},'trust':0},{'flags':{},'trust':0}),
    ('b44b','','名单已经接到手里了','b44b6','名单没接下来，就按没接的那份查',{},{'flags':{},'trust':0},{'flags':{'acceptWuzi':True},'trust':0}),
    ('b44c','ask_pliers','回廊那把钳子没问过','b44c1','先问那把钳子的下落',{},{'flags':{'ask_pliers':True},'trust':0},{'flags':{},'trust':0}),
    ('b44c','','灯没数过，或光没照过','b44c2','数过的灯、照过的光',{},{'flags':{'knowCount':True,'cover_light':True},'trust':0},{'flags':{'knowCount':True},'trust':0}),
    ('b44c','','信任、舱、账，凑不满两条','b44c3','信过她、算过舱、账对过',{},{'flags':{'trustWuzi':True,'calcChamber':True},'trust':0},{'flags':{'trustWuzi':True},'trust':0}),
    ('b44c','','这一路你太稳了','b44c4','这回没稳住',{},{'flags':{},'trust':0},{'flags':{'calm':True},'trust':0}),
    ('b44c','','那些线还没查过','b44c5','先照查线那回的查法',{},{'flags':{'investigate':True},'trust':0},{'flags':{},'trust':0}),
    ('b44c','','硬币没问，或账没对上','b44c6','硬币问过，账也对上了',{},{'flags':{'ask_coin':True,'ledgerOk':True},'trust':0},{'flags':{'ask_coin':True},'trust':0}),
    ('b44d','knows_pry','斜缝那道漆是谁撬的，你还不知道','b44d1','斜缝那道漆是谁撬的，从那儿说起',{},{'flags':{'knows_pry':True},'trust':0},{'flags':{},'trust':0}),
    ('b44d','','草稿没摸过，或灯没数过','b44d2','摸过的那份草稿，数过的灯',{},{'flags':{'felt_draft':True,'knowCount':True},'trust':0},{'flags':{'felt_draft':True},'trust':0}),
    ('b44d','','钳子、线、舱，凑不满两条','b44d3','钳子、线、舱，凑两条',{},{'flags':{'ask_pliers':True,'investigate':True},'trust':0},{'flags':{'ask_pliers':True},'trust':0}),
    ('b44d','','这一路你都在冲','b44d4','这回不冲，先数秒',{},{'flags':{},'trust':0},{'flags':{'brave':True},'trust':0}),
    ('b44d','','还没选过把能力分出去','b44d5','选过把能力分出去',{},{'flags':{'sharePower':True},'trust':0},{'flags':{},'trust':0}),
    ('b44d','','她的伤没看过，或你手背那道没看过','b44d6','她那道伤和你手背那道',{},{'flags':{'noticeWound':True,'scarSeen':True},'trust':0},{'flags':{'noticeWound':True},'trust':0}),
    ('qc9','','序章那两页还没走过','c10a','序章那两页走过一处',{},{'flags':{'p11_qc5_0':True},'trust':0},{'flags':{},'trust':0}),
    ('qc9','','稳住过、疤，差一样','c10a','稳住过，疤也看过',{},{'flags':{'calm':True,'scarSeen':True},'trust':0},{'flags':{'calm':True},'trust':0}),
    ('b5x','','手里没有财团那张身份','c6','财团的身份还没用过',{},{'flags':{'id_mer':True},'trust':0},{'flags':{},'trust':0}),
    ('b5x','','急、图、疤，凑不满两条','c6','急、图、疤，凑两条',{},{'flags':{'ask_urgent':True,'sawChart':True},'trust':0},{'flags':{'ask_urgent':True},'trust':0}),
    ('qk2','','合法化那条路没选过','w1b','那条合法化的路走过',{},{'flags':{'legalPlan':True},'trust':0},{'flags':{},'trust':0}),
    ('qk2','','序章那张瓶单没看过','w1b','序章那张瓶单看过',{},{'flags':{'p11_qc5_2':True},'trust':0},{'flags':{},'trust':0}),
    ('qw2a','','还没替她扛过','w2b','替她扛过那一回',{},{'flags':{'coverBailing':True},'trust':0},{'flags':{},'trust':0}),
    ('qw2a','','那道伤还没受过','w2b','那道伤你受过',{},{'flags':{'wound_b5':True},'trust':0},{'flags':{},'trust':0}),
    ('qk4','','没报过白泠那件事','w3','报过白泠那一回',{},{'flags':{'reportBailing':True},'trust':0},{'flags':{},'trust':0}),
    ('r_store','','那句话没问过','x2','权力归属那句问过',{},{'flags':{'askPower':True},'trust':0},{'flags':{},'trust':0}),
    ('r_store','','没见过吴子','x2','见过吴子，就按他教的顺序看',{},{'flags':{'metWuzi':True},'trust':0},{'flags':{},'trust':0}),
    ('x2r','','证没带','x3','财团那张证还带着',{},{'flags':{'id_cap':True},'trust':0},{'flags':{},'trust':0}),
    ('x2r','','你没怎么冲过','x3','这一路都在冲',{},{'flags':{'brave':True},'trust':0},{'flags':{},'trust':0}),
    ('qz4b','','手里没有临时证','z4y','科研助手那张证带着',{},{'flags':{'id_sci':True},'trust':0},{'flags':{},'trust':0}),
    ('qz5','','风险没问过','z6y','风险问过',{},{'flags':{'askRisk':True},'trust':0},{'flags':{},'trust':0}),
    ('b38x','','水箱看、量记，差一样','j29k','水箱和量都亲手做过',{},{'flags':{'sawTank':True,'mark_volume':True},'trust':0},{'flags':{'sawTank':True},'trust':0}),
    ('b38x','','序章那张单没看过','j29k','序章那张单看过',{},{'flags':{'p11_qmed_0':True},'trust':0},{'flags':{},'trust':0}),
    ('b40a','','没问过「是谁」','c8b','问过是谁，就按问过的那句说',{},{'flags':{'ask_who':True},'trust':0},{'flags':{},'trust':0}),
    ('b40b','','没拧过那块表','mv1','拧过那块表，就按拧过的量算',{},{'flags':{'tighten_watch':True},'trust':0},{'flags':{},'trust':0}),
    ('b40c','','笔锋没看过','ha1','看过她写字的笔锋',{},{'flags':{'read_stroke':True},'trust':0},{'flags':{},'trust':0}),
    ('b40d','','序章那张床单没看过','z6','序章那张床单看过',{},{'flags':{'p11_qc3_1':True},'trust':0},{'flags':{},'trust':0}),
    ('b42a','','手里没有财团那张身份','p_dawn3','财团那张身份带着',{},{'flags':{'id_mer':True},'trust':0},{'flags':{},'trust':0}),
    ('b42b','','水箱没看过','c5','推门看过那个水箱',{},{'flags':{'sawTank':True},'trust':0},{'flags':{},'trust':0}),
    ('b42c','','值班日志没翻过','k1s','翻过那本值班日志',{},{'flags':{'sawLog':True},'trust':0},{'flags':{},'trust':0}),
    ('b42d','','手里没有临时证','t11','临时证还在',{},{'flags':{'id_sci':True},'trust':0},{'flags':{},'trust':0}),
    ('b48a', 'keepMoli', '答应过替她养那盆花', 'b48a1', '那盆花还没死，就把这一笔算在花上', {}, {'flags': {'keepMoli': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48a', 'askList', '问过那份宾客名单', 'b48a2', '按名单上第几个排的，就按第几个算', {}, {'flags': {'askList': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48a', 'betray_b', '把事揽到自己身上', 'b48a3', '揽到自己身上，就按自己身上算', {}, {'flags': {'betray_b': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48a', 'wound_b5', '用过粒子共振续她的心跳', 'b48a4', '照续心跳那回的分寸，一分不多', {}, {'flags': {'wound_b5': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48a', 'read_stroke', '没看过她写字的笔锋', 'b48a5', '先看她那笔的笔锋，再说算谁的', {}, {'flags': {'read_stroke': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48a', 'stack_gloves', '没叠过那副手套', 'b48a6', '先把手套叠回原样，再谈这一笔', {}, {'flags': {'stack_gloves': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48b', 'ask_who', '没问过「是谁」', 'b48b1', '先问一句是谁说的，再落笔', {}, {'flags': {'ask_who': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48b', 'p11_qc3_1', '序章没先问过床号', 'b48b2', '按序章那种问法先问床号，再记', {}, {'flags': {'p11_qc3_1': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48b', 'keepMoli', '答应过替她养那盆花', 'b48b3', '那盆花的时辰也算，先记花', {}, {'flags': {'keepMoli': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48b', 'betray_b', '把事揽到自己身上', 'b48b4', '记成自己揽的那一件，别记人', {}, {'flags': {'betray_b': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48b', 'askList', '问过那份宾客名单', 'b48b5', '按名单顺序记，不按时间记', {}, {'flags': {'askList': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48b', 'stack_gloves', '没叠过那副手套', 'b48b6', '按叠手套那套，一层一层记', {}, {'flags': {'stack_gloves': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48c', 'askBrand', '问过那枚胸针背面的刻字', 'b48c1', '先认那枚胸针背面的数，再起', {}, {'flags': {'askBrand': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48c', 'read_watermark', '水波纹', 'b48c2', '照水票那套看法，先看纸的背', {}, {'flags': {'read_watermark': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48c', 'saw_worn_key', '看过那把磨秃的钥匙', 'b48c3', '先看那把磨秃的钥匙，再起舱', {}, {'flags': {'saw_worn_key': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48c', 'read_stroke', '没看过她写字的笔锋', 'b48c4', '先看她签字的笔锋，再起', {}, {'flags': {'read_stroke': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48c', 'ask_who', '没问过「是谁」', 'b48c5', '先问一句是谁定的次序，再起', {}, {'flags': {'ask_who': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48c', 'keepMoli', '答应过替她养那盆花', 'b48c6', '先起那盆花边上编号的那个', {}, {'flags': {'keepMoli': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48d', 'askBrand', '问过那枚胸针背面的刻字', 'b48d1', '先念胸针背面那个号对上的名字', {}, {'flags': {'askBrand': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48d', 'keepMoli', '答应过替她养那盆花', 'b48d2', '先念那盆花的主人', {}, {'flags': {'keepMoli': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48d', 'askList', '问过那份宾客名单', 'b48d3', '按名单次序念，不按纸上次序念', {}, {'flags': {'askList': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48d', 'read_watermark', '水波纹', 'b48d4', '对着灯看纸背，背上有字就先念背上的', {}, {'flags': {'read_watermark': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48d', 'betray_b', '把事揽到自己身上', 'b48d5', '先念自己揽下的那一个', {}, {'flags': {'betray_b': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48d', 'saw_worn_key', '看过那把磨秃的钥匙', 'b48d6', '先念钥匙磨秃那家人的', {}, {'flags': {'saw_worn_key': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48e', 'askPower', '这权力是谁给的', 'b48e1', '先问这瓶是谁批的，再算', {}, {'flags': {'askPower': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48e', 'sawChart', '明焰抽屉里见过那张曲线图', 'b48e2', '照那张曲线图上那个坡，先算在坡上', {}, {'flags': {'sawChart': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48e', 'askRisk', '这次的风险有多大', 'b48e3', '先把风险问清楚，再算谁的', {}, {'flags': {'askRisk': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48e', 'id_sci', '科研助手', 'b48e4', '先亮证，再算这瓶', {}, {'flags': {'id_sci': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48e', 'id_cap', '财团顾问', 'b48e5', '用财团那张签字权，先落这一笔', {}, {'flags': {'id_cap': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48e', 'p11_qwake_1', '四十七个咖啡袋', 'b48e6', '照咖啡袋那回的数法，先数袋子再算瓶', {}, {'flags': {'p11_qwake_1': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48f', 'stack_gloves', '没叠过那副手套', 'b48f1', '先把手套叠回去，再答这格谁动过', {}, {'flags': {'stack_gloves': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48f', 'saw_worn_key', '看过那把磨秃的钥匙', 'b48f2', '先看那把磨秃的钥匙，再答', {}, {'flags': {'saw_worn_key': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48f', 'read_watermark', '水波纹', 'b48f3', '照水票那套看法，对着灯看格底的纸', {}, {'flags': {'read_watermark': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48f', 'keepMoli', '答应过替她养那盆花', 'b48f4', '先问那盆花还在不在，再答这格', {}, {'flags': {'keepMoli': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48f', 'askList', '问过那份宾客名单', 'b48f5', '按名单次序说，谁先动过这格', {}, {'flags': {'askList': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b48f', 'betray_b', '把事揽到自己身上', 'b48f6', '揽到自己身上，说这格是你动的', {}, {'flags': {'betray_b': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qc9', 'wound_b5', '用过粒子共振续她的心跳', 'c10a', '照续心跳那次的分寸', {}, {'flags': {'wound_b5': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qc9', 'ask_who', '没问过「是谁」', 'c10a', '先问一句「是谁」', {}, {'flags': {'ask_who': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b5x', 'read_stroke', '没看过她写字的笔锋', 'c6', '先看她写字时的笔锋', {}, {'flags': {'read_stroke': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b5x', 'askPower', '这权力是谁给的', 'c6', '先问这权力是谁给的', {}, {'flags': {'askPower': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qk2', 'stack_gloves', '没叠过那副手套', 'w1b', '先把手套叠回原样', {}, {'flags': {'stack_gloves': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qk2', 'read_watermark', '水波纹', 'w1b', '照水票那套看法', {}, {'flags': {'read_watermark': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qw2a', 'askList', '问过那份宾客名单', 'w2b', '按那份宾客名单的次序', {}, {'flags': {'askList': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qw2a', 'keepMoli', '答应过替她养那盆花', 'w2b', '答应过的那盆花，先算在花上', {}, {'flags': {'keepMoli': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qk4', 'betray_b', '把事揽到自己身上', 'w3', '把这件事揽到自己身上', {}, {'flags': {'betray_b': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qk4', 'sawChart', '明焰抽屉里见过那张曲线图', 'w3', '照那张曲线图上那个坡', {}, {'flags': {'sawChart': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('r_store', 'askBrand', '问过那枚胸针背面的刻字', 'x2', '先认胸针背面那串数', {}, {'flags': {'askBrand': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('r_store', 'saw_worn_key', '看过那把磨秃的钥匙', 'x2', '先看那把磨秃的钥匙', {}, {'flags': {'saw_worn_key': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('x2r', 'p11_qc3_1', '序章没先问过床号', 'x3', '按序章那种问法先问床号', {}, {'flags': {'p11_qc3_1': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('x2r', 'p11_qmed_1', '序章那条没选过', 'x3', '照序章中间那条核', {}, {'flags': {'p11_qmed_1': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qz4b', 'legalPlan', '把它变成合法的', 'z4y', '先把合法那步想一遍', {}, {'flags': {'legalPlan': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qz4b', 'askRisk', '这次的风险有多大', 'z4y', '先把风险问清楚', {}, {'flags': {'askRisk': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qz5', 'id_sci', '科研助手', 'z6y', '亮出科研助手那张证', {}, {'flags': {'id_sci': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qz5', 'id_cap', '财团顾问', 'z6y', '用财团那张身份签字', {}, {'flags': {'id_cap': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b38x', 'p11_qwake_1', '四十七个咖啡袋', 'j29k', '按咖啡袋那回的数法', {}, {'flags': {'p11_qwake_1': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b38x', 'sawStar', '看过她数星轨', 'j29k', '照她数星轨的方式', {}, {'flags': {'sawStar': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40a', 'calm', '先关阀再救人的那份稳', 'c8b', '先关阀，再答话', {}, {'flags': {'calm': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40a', 'ask_urgent', '那个「急」字是谁写的', 'c8b', '先看那个「急」字是谁写的', {}, {'flags': {'ask_urgent': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40b', 'defyMingyan', '还没当面顶过他', 'mv1', '照顶过他那回说', {}, {'flags': {'defyMingyan': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40b', 'scarSeen', '右手虎口那道旧疤', 'mv1', '先看那道旧疤还在不在', {}, {'flags': {'scarSeen': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40c', 'sawLog', '翻过医疗部那本值班日志', 'ha1', '照值班日志上写的', {}, {'flags': {'sawLog': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40c', 'sawTank', '推门看过那个水箱', 'ha1', '照水箱边量过的宽度', {}, {'flags': {'sawTank': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40d', 'metWuzi', '瓦砾边叫住过那个清洁工', 'z6', '照清洁工说的那句做', {}, {'flags': {'metWuzi': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b40d', 'ask_same_type', '同类的人是不是都这样写', 'z6', '问一句同类的人怎么写的', {}, {'flags': {'ask_same_type': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42a', 'askPower', '这权力是谁给的', 'p_dawn3', '先问这权力是谁给的', {}, {'flags': {'askPower': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42a', 'askRisk', '这次的风险有多大', 'p_dawn3', '先把风险问清楚', {}, {'flags': {'askRisk': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42b', 'read_stroke', '没看过她写字的笔锋', 'c5', '先看她写字时的笔锋', {}, {'flags': {'read_stroke': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42b', 'ask_who', '没问过「是谁」', 'c5', '先问一句「是谁」', {}, {'flags': {'ask_who': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42c', 'ask_missing_file', '问过那份缺页的调阅记录', 'k1s', '先问缺的那页在谁手上', {}, {'flags': {'ask_missing_file': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42c', 'ask_coin', '停尸间问过那枚硬币', 'k1s', '把那枚硬币摆出来', {}, {'flags': {'ask_coin': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42d', 'trustWuzi', '还没信过她', 't11', '照信过她那回走', {}, {'flags': {'trustWuzi': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b42d', 'ledgerOk', '账还没对上', 't11', '照账上那本对', {}, {'flags': {'ledgerOk': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44e', 'p11_qc3_1', '序章没先问过床号', 'c4a', '按序章那种问法先问床号', {}, {'flags': {'p11_qc3_1': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44e', 'sawChart', '明焰抽屉里见过那张曲线图', 'c4a', '照那张曲线图上那个坡', {}, {'flags': {'sawChart': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44a', 'stack_gloves', '没叠过那副手套', 'qm4b', '先把手套叠回原样', {}, {'flags': {'stack_gloves': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44a', 'read_watermark', '水波纹', 'qm4b', '照水票那套看法', {}, {'flags': {'read_watermark': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44f', 'betray_b', '把事揽到自己身上', 'z5', '把这件事揽到自己身上', {'event:forbidden': 1}, {'flags': {'betray_b': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44f', 'keepMoli', '答应过替她养那盆花', 'z5', '答应过的那盆花，先算在花上', {'event:forbidden': 1}, {'flags': {'keepMoli': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44b', 'calcChamber', '舱没算过', 'x1r', '照算过的舱尺寸', {}, {'flags': {'calcChamber': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44b', 'askBrand', '问过那枚胸针背面的刻字', 'x1r', '先认胸针背面那串数', {}, {'flags': {'askBrand': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44c', 'askList', '问过那份宾客名单', 'g2b', '按那份宾客名单的次序', {}, {'flags': {'askList': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44c', 'saw_worn_key', '看过那把磨秃的钥匙', 'g2b', '先看那把磨秃的钥匙', {}, {'flags': {'saw_worn_key': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44d', 'investigate', '那些线还没查过', 't7b', '顺着线走，线到哪儿算到哪儿', {}, {'flags': {'investigate': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b44d', 'wound_b5', '用过粒子共振续她的心跳', 't7b', '照续心跳那次的分寸', {}, {'flags': {'wound_b5': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46a', 'p11_qmed_1', '序章那条没选过', 'b46a1', '照序章中间那条核', {}, {'flags': {'p11_qmed_1': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46a', 'id_cap', '财团顾问', 'b46a1', '用财团那张身份签字', {}, {'flags': {'id_cap': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46b', 'legalPlan', '把它变成合法的', 'b46b1', '先把合法那步想一遍', {}, {'flags': {'legalPlan': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46b', 'p11_qwake_1', '四十七个咖啡袋', 'b46b1', '按咖啡袋那回的数法', {}, {'flags': {'p11_qwake_1': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46c', 'id_sci', '科研助手', 'b46c1', '亮出科研助手那张证', {}, {'flags': {'id_sci': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46c', 'sawStar', '看过她数星轨', 'b46c1', '照她数星轨的方式', {}, {'flags': {'sawStar': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46d', 'defyMingyan', '还没当面顶过他', 'b46d1', '照顶过他那回说', {}, {'flags': {'defyMingyan': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46d', 'scarSeen', '右手虎口那道旧疤', 'b46d1', '先看那道旧疤还在不在', {}, {'flags': {'scarSeen': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46e', 'ask_urgent', '那个「急」字是谁写的', 'b46e1', '先看那个「急」字是谁写的', {}, {'flags': {'ask_urgent': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b46e', 'sawLog', '翻过医疗部那本值班日志', 'b46e1', '照值班日志上写的', {}, {'flags': {'sawLog': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('qc9', 'calm', '先关阀再救人的那份稳', 'c10a', '先关阀，再答话', {}, {'flags': {'calm': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
    ('b5x', 'metWuzi', '瓦砾边叫住过那个清洁工', 'c6', '照清洁工说的那句做', {}, {'flags': {'metWuzi': True}, 'trust': 0}, {'flags': {}, 'trust': 0}),
]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    b = BUILD.read_bytes(); sha = hashlib.sha256(b).hexdigest()[:12]
    ok = True
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)

        def show(nid, flags, world, trust=0):
            pg.evaluate("""([n,fl,wd,t])=>{
                S.chars = S.chars || {};
                for (const k in S.chars) S.chars[k].trust = t;
                S.flags = Object.assign({}, fl);
                S.world = Object.assign({}, wd);
                S.id = n; goto(n);
                if (typeof finishTyping === 'function') finishTyping();
            }""", [nid, flags, world, trust])
            pg.wait_for_timeout(260)

        def rows():
            return pg.eval_on_selector_all('#choices button.ch',
                """els=>els.map(e=>({t:e.innerText||'', lock:e.classList.contains('lock')}))""")

        def cur():
            return pg.evaluate("()=>S.id")

        for case in CASES:
            nid, flag, lockword, target, phrase, world = case[:6]
            on = case[6] if len(case) > 6 else {'flags': {flag: True}, 'trust': 0}
            off = case[7] if len(case) > 7 else {'flags': {}, 'trust': 0}
            # ① 状态不满足：必须还在，但锁着、且锁文案可见
            show(nid, off.get('flags') or {}, world, off.get('trust') or 0)
            base = cur()
            rs = rows()
            hit = [r for r in rs if phrase in r['t']]
            locked = bool(hit) and hit[0]['lock'] and (lockword in hit[0]['t'])
            # 点它不能走（点了只 toast）
            if hit:
                pg.evaluate("""(ph)=>{
                    const bs=[...document.querySelectorAll('#choices button.ch')];
                    const t=bs.find(x=>(x.innerText||'').includes(ph)); if(t) t.click();
                }""", phrase)
                pg.wait_for_timeout(150)
            stayed = cur() == base
            # ② 状态满足：不锁，点下去到约定节点
            show(nid, on.get('flags') or {}, world, on.get('trust') or 0)
            rs2 = rows()
            hit2 = [r for r in rs2 if phrase in r['t']]
            unlocked = bool(hit2) and not hit2[0]['lock']
            if hit2:
                pg.evaluate("""(ph)=>{
                    const bs=[...document.querySelectorAll('#choices button.ch')];
                    const t=bs.find(x=>(x.innerText||'').includes(ph)); if(t) t.click();
                }""", phrase)
                pg.wait_for_timeout(320)
            went = cur() == target
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            passed = locked and stayed and unlocked and went and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{nid}: 状态不符锁着={locked} 点了没走={stayed} 状态满足解锁={unlocked} 走到{target}={went} 溢出={over}px")
            if not a.check and nid in ('b5', 'm3x', 'w2', 't12'):
                show(nid, {}, world)
                pg.screenshot(path=str(SHOT / f'cond-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
