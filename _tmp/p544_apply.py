# -*- coding: utf-8 -*-
import json,pathlib
P1=pathlib.Path('src/story.part1.json');P2=pathlib.Path('src/story.part2.json')
d1=json.loads(P1.read_text(encoding='utf-8'));d2=json.loads(P2.read_text(encoding='utf-8'))
N={**d1['nodes'],**d2['nodes']}
HO={'b44e':('cx1','c4a'),'b44a':('m4c2','qm4b'),'b44f':('z4c','z5'),'b44b':('x1c','x1r'),'b44c':('g2y','g2b'),'b44d':('t7','t7b')}
for k,(h,b) in HO.items():
    v=N[h];assert v.get('n')==b and not v.get('choices'),(h,v.get('n'))
def mk(nid,t,obs,plain,opts):
    h=N[HO[nid][0]]
    chs=[{'t':plain[0],'n':HO[nid][1]}]+[{'t':o[0],'if':o[1],'lock':o[2],'n':o[3]} for o in opts]
    return {'ch':h.get('ch'),'bg':h.get('bg'),'sp':'旁白','t':t,'obs':obs,'choices':chs}

F={
'b44e':('消防门上一块玻璃，玻璃里映出两个影子，一个是你，一个是门后那个人。\n你没有穿制服，证在口袋里，口袋里还有一支笔。\n推门之前，你要先定下来：用哪一样开口。',
 '一章的尺子是滴速与毫升：开口之前先定"用哪一样"，等于先定这一段要报哪个数。',
 ('不挑身份了，先推门','c4a'),
 [('亮出科研助手那张证',{'flag':'id_sci'},'手里没有那张临时证','b44e1'),
  ('财团那张证，加上问过这权力是谁给的',{'flagsAll':['id_cap','askPower']},'证没带，或那句话没问过','b44e2'),
  ('问过是谁、拧过表、看过笔锋，凑两条',{'flagsCount':{'flags':['ask_who','tighten_watch','read_stroke'],'min':2}},'问人、拧表、笔锋，凑不满两条','b44e3'),
  ('没见过那个人，就按没人指路的走',{'notFlag':'metWuzi'},'那个人你已经见过了','b44e4'),
  ('按那条合法化的计划开口',{'flag':'legalPlan'},'那条合法化的路还没选过','b44e5'),
  ('疤看过，那张曲线图也看过',{'flagsAll':['scarSeen','sawChart']},'疤没看过，或图没看过','b44e6')]),
'b44a':('账摊在膝上，一张纸压着另一张。\n你数：三笔电汇、两联收据、八行账、一道横。\n数完要定一件事：这一笔按哪本账落。',
 '二章的尺子是钱的流向：三笔、两联、八行——账上每多一行，就多一个能被人顺着找回来的口子。',
 ('不核了，把账合上','qm4b'),
 [('账已经对上，就按对上的那本落',{'flag':'ledgerOk'},'账还没对上','b44a1'),
  ('硬币问过，星图也赢下来了',{'flagsAll':['ask_coin','starMapWon']},'硬币没问，或星图没赢','b44a2'),
  ('序章值班室、身份、那张证，凑两条',{'flagsCount':{'flags':['p11_qwake_0','p11_qmed_0','id_sci'],'min':2}},'序章两处、身份、证，凑不满两条','b44a3'),
  ('没经过那场竞价，就按没竞过价算',{'notFlag':'bidWar'},'你已经在竞价场上坐过','b44a4'),
  ('替白泠扛过那一回，照扛过的那本落',{'flag':'coverBailing'},'还没替她扛过','b44a5'),
  ('水箱、日志、星图，亲眼看过两处',{'flagsCount':{'flags':['sawTank','sawLog','sawStar'],'min':2}},'水箱、日志、星图，只看过一处','b44a6')]),
'b44f':('监察室的门牌写着三号，桌上的钟停在整点。\n记录本翻开在一页，页码被撕掉一个角，时间戳盖在右下。\n坐下去之前，先定一样东西核。',
 '间章的尺子是时间戳与页码：门牌一个数、钟一个数、页码一个数——三个数对不上，人才开始说谎。',
 ('不看钟，先坐下','z5'),
 [('先翻值班日志，对那一晚的钟点',{'flag':'sawLog'},'那本值班日志没翻过','b44f1'),
  ('那张证加上问过的权力归属，一起摆',{'flagsAll':['id_cap','askPower']},'证没带，或那句话没问过','b44f2'),
  ('序章走过的那几处，凑两条来说',{'flagsCount':{'flags':['p11_qwake_1','p11_qc5_0','p11_qmed_1'],'min':2}},'序章走过的地方不到两处','b44f3'),
  ('没见过那个人，就按没人教过的问法问',{'notFlag':'metWuzi'},'那个人你已经见过了','b44f4'),
  ('手腕上那道伤还没好，就指着它说',{'flag':'wound_b5'},'那道伤你还没受过','b44f5'),
  ('风险、序章那两页，凑两条来核',{'flagsCount':{'flags':['askRisk','p11_qc5_2','p11_qz2_1'],'min':2}},'风险、序章两页，凑不满两条','b44f6')]),
'b44b':('一叠纸摊在膝盖上，最上面那张右下角缺了一块。\n涂黑盖了两层，折痕压在第三行，订书钉拔过一处。\n翻过去之前，先定先查哪一层。',
 '四章的尺子是涂黑与折痕：两层涂黑、三道折痕、一个缺角——纸面上的痕迹比纸上的字更诚实。',
 ('不查了，把纸翻过去','x1r'),
 [('先查那些线，一条一条捋到断电那晚',{'flag':'investigate'},'那些线还没查过','b44b1'),
  ('替她保管过名单，也问过那张照片',{'flagsAll':['acceptWuzi','ask_photo']},'名单没接过，或照片没问','b44b2'),
  ('二章、五章、六章，推对过两步',{'flagsCount':{'flags':['deduce_ok_w5','deduce_ok_m6','deduce_ok_x6'],'min':2}},'推对过的地方不到两处','b44b3'),
  ('这回不冲，坐着把涂黑下面那层照出来',{'notFlag':'brave'},'这一路都在冲，坐不下来','b44b4'),
  ('那四格为什么没人敢签，先问这个',{'flag':'ask_blank_rows'},'那四格的事没问过','b44b5'),
  ('名单没接下来，就按没接的那份查',{'notFlag':'acceptWuzi'},'名单已经接到手里了','b44b6')]),
'b44c':('第二层的门开着一道缝，缝里透出灯。\n你量：层高写在钢筋上，四颗螺栓、板厚两毫米、缝三指。\n往下走之前，先定先量哪一段。',
 '五章的尺子是层与门缝：四颗、两毫米、三指——过去过不去，从来不是"敢不敢"，是这几个数够不够。',
 ('不量了，往下走','g2b'),
 [('先问那把钳子的下落，再量',{'flag':'ask_pliers'},'回廊那把钳子没问过','b44c1'),
  ('数过的灯、照过的光，一起用',{'flagsAll':['knowCount','cover_light']},'灯没数过，或光没照过','b44c2'),
  ('信过她、算过舱、账对过，凑两条',{'flagsCount':{'flags':['trustWuzi','calcChamber','ledgerOk'],'min':2}},'信任、舱、账，凑不满两条','b44c3'),
  ('这回没稳住，就按没稳住的量',{'notFlag':'calm'},'这一路你太稳了','b44c4'),
  ('先照查线那回的查法捋一遍',{'flag':'investigate'},'那些线还没查过','b44c5'),
  ('硬币问过，账也对上了',{'flagsAll':['ask_coin','ledgerOk']},'硬币没问，或账没对上','b44c6')]),
'b44d':('秒针走到十二，心率四十四。纸走了一尺二，断在最后一格。\n还剩三个分钟。\n这三分钟里，先定看哪一样：一秒、一格、还是一个人的手。',
 '终章的尺子是秒与心跳：三分钟、四十四、一尺二——所有能数的东西都在倒数，挑哪一样数，就是挑怎么告别。',
 ('不挑了，等秒走完','t7b'),
 [('斜缝那道漆是谁撬的，从那儿说起',{'flag':'knows_pry'},'斜缝那道漆是谁撬的，你还不知道','b44d1'),
  ('摸过的那份草稿，数过的灯，一起说',{'flagsAll':['felt_draft','knowCount']},'草稿没摸过，或灯没数过','b44d2'),
  ('钳子、线、舱，凑两条摆出来',{'flagsCount':{'flags':['ask_pliers','investigate','calcChamber'],'min':2}},'钳子、线、舱，凑不满两条','b44d3'),
  ('这回不冲，先数秒',{'notFlag':'brave'},'这一路你都在冲','b44d4'),
  ('选过把能力分出去，就按分出去那份算',{'flag':'sharePower'},'还没选过把能力分出去','b44d5'),
  ('她那道伤和你手背那道，一起摆',{'flagsAll':['noticeWound','scarSeen']},'她的伤没看过，或你手背那道没看过','b44d6')]),
}
for nid,(t,obs,plain,opts) in F.items():
    if nid in d1['nodes']: d1['nodes'][nid]=mk(nid,t,obs,plain,opts)
    else: d2['nodes'][nid]=mk(nid,t,obs,plain,opts)
    N[HO[nid][0]]['n']=nid
print('六叉挂好')
print('Interlude 阶段')

P1.write_text(json.dumps(d1,ensure_ascii=False,indent=1),encoding='utf-8')
P2.write_text(json.dumps(d2,ensure_ascii=False,indent=1),encoding='utf-8')
print('已写入')
