# -*- coding: utf-8 -*-
import json,pathlib
P1=pathlib.Path('src/story.part1.json');P2=pathlib.Path('src/story.part2.json')
d1=json.loads(P1.read_text(encoding='utf-8'));d2=json.loads(P2.read_text(encoding='utf-8'))
N={**d1['nodes'],**d2['nodes']}
G={
'qc9':[('序章那两页走过一处，先说那一处','序章那两页还没走过',{'flag':'p11_qc5_0'},'c10a'),
       ('稳住过，疤也看过','稳住过、疤，差一样',{'flagsAll':['calm','scarSeen']},'c10a')],
'b5x':[('财团的身份还没用过，这次用','手里没有财团那张身份',{'flag':'id_mer'},'c6'),
       ('急、图、疤，凑两条','急、图、疤，凑不满两条',{'flagsCount':{'flags':['ask_urgent','sawChart','scarSeen'],'min':2}},'c6')],
'qk2':[('那条合法化的路走过，就照它排','合法化那条路没选过',{'flag':'legalPlan'},'w1b'),
       ('序章那张瓶单看过，就照它核','序章那张瓶单没看过',{'flag':'p11_qc5_2'},'w1b')],
'qw2a':[('替她扛过那一回，这次照扛过的那回问','还没替她扛过',{'flag':'coverBailing'},'w2b'),
        ('那道伤你受过，就指着它问','那道伤还没受过',{'flag':'wound_b5'},'w2b')],
'qk4':[('报过白泠那一回，就按报过的顺序问','没报过白泠那件事',{'flag':'reportBailing'},'w3')],
'r_store':[('权力归属那句问过，就先问这句','那句话没问过',{'flag':'askPower'},'x2'),
           ('见过吴子，就按他教的顺序看','没见过吴子',{'flag':'metWuzi'},'x2')],
'x2r':[('财团那张证还带着，先亮证','证没带',{'flag':'id_cap'},'x3'),
       ('这一路都在冲，就照冲的那回看一眼','你没怎么冲过',{'flag':'brave'},'x3')],
'qz4b':[('科研助手那张证带着，先亮','手里没有临时证',{'flag':'id_sci'},'z4y')],
'qz5':[('风险问过，就按问过的那回核','风险没问过',{'flag':'askRisk'},'z6y')],
'b38x':[('水箱和量都亲手做过，就按这两样摆','水箱看、量记，差一样',{'flagsAll':['sawTank','mark_volume']},'j29k'),
        ('序章那张单看过，按它对齐','序章那张单没看过',{'flag':'p11_qmed_0'},'j29k')],
'b40a':[('问过是谁，就按问过的那句说','没问过「是谁」',{'flag':'ask_who'},'c8b')],
'b40b':[('拧过那块表，就按拧过的量算','没拧过那块表',{'flag':'tighten_watch'},'mv1')],
'b40c':[('看过她写字的笔锋，按笔锋认','笔锋没看过',{'flag':'read_stroke'},'ha1')],
'b40d':[('序章那张床单看过，按它核页','序章那张床单没看过',{'flag':'p11_qc3_1'},'z6')],
'b42a':[('财团那张身份带着，先摊','手里没有财团那张身份',{'flag':'id_mer'},'p_dawn3')],
'b42b':[('推门看过那个水箱，照水箱的量','水箱没看过',{'flag':'sawTank'},'c5')],
'b42c':[('翻过那本值班日志，按日志立规矩','值班日志没翻过',{'flag':'sawLog'},'k1s')],
'b42d':[('临时证还在，按证上那个号说','手里没有临时证',{'flag':'id_sci'},'t11')],
}
cnt=0
for f,rows in G.items():
    v=N[f]
    for t,lock,cif,tg in rows:
        assert all(c.get('t')!=t for c in v['choices']),(f,t)
        v['choices'].append({'t':t,'if':cif,'lock':lock,'n':tg});cnt+=1
P1.write_text(json.dumps(d1,ensure_ascii=False,indent=1),encoding='utf-8')
P2.write_text(json.dumps(d2,ensure_ascii=False,indent=1),encoding='utf-8')
print('叠门',cnt)
