# -*- coding: utf-8 -*-
import json, pathlib
P1=pathlib.Path('src/story.part1.json'); P2=pathlib.Path('src/story.part2.json')
d1=json.loads(P1.read_text(encoding='utf-8')); d2=json.loads(P2.read_text(encoding='utf-8'))
N1,N2=d1['nodes'],d2['nodes']
def N(k): return N1.get(k) or N2.get(k)
# 断言：插入点必须是单出边、无 choices
# 真正要改的宿主：都是单出边、无 choices 的节点
EDGES={'k5':'k5b','k7':'cx7','k9':'cx8','t11':'t11g'}
for a,b in EDGES.items():
    v=N(a); assert v and v.get('n')==b and not v.get('choices'), (a,v.get('n'))
    assert N(b), b

SECS={}
SECS['b39a']={'ch':'第三章 · 规矩与余量','bg':N('k5').get('bg','rift'),'sp':'旁白','n':'k5b',
 't':'弹巢推回去的时候，对方把台账转过来，让你看那一列签字。\n「一人一次，签了七行，第八行空着。」他说，「规矩不是写给你看的，是写给第八行看的。」\n你看的不是签字，是签字之间留下的东西：六孔、空膛在第三格、三发有底火压痕、三发干净。',
 'obs':'规矩的载体不是那行空签名，是签名之间剩下的余量：六孔里三发有底火，这才叫「一人一次」有得剩。',
 'wset':{'event:cyl_6':1,'event:cyl_gap_3':1,'event:cyl_rim_3':1,'event:cyl_spin_half':1,
         'event:cyl_axis_oil':1,'event:ledger_rows_7':1,'event:cyl_box_foam':1,'event:lamp_shade_chip':1},
 'wtext':[{'w':['event:cyl_gap_3'],'t':'空膛在第三格，从她那侧数——她敲两下桌沿的时候，数的是同一个格。'},
          {'w':['event:cyl_rim_3'],'t':'三发有底火压痕，三发干净；干净的那三发被擦过，擦的人没擦到底火坑里。'},
          {'w':['event:cyl_axis_oil'],'t':'轴上油只上到一半，另一半干着——转起来会偏半圈，偏过去正好是第三格。'},
          {'w':['event:ledger_rows_7'],'t':'台账七行签字，第八行空着；第七行的墨比第六行淡，笔换过。'}]}
SECS['b39b']={'ch':'第三章 · 规矩与余量','bg':N('k7').get('bg','rift'),'sp':'旁白','n':'cx7',
 't':'灌装间的规矩贴在门上：一次一支，五毫升，不许连推。\n台面上十二支空安瓿排成一排，最后一支斜着倒，瓶底还剩两毫升——规矩是「一次一支」，剩下这两毫升没有规矩管。',
 'obs':'把规矩写成可数的余量：十二支空瓶、五毫升、最后一支剩两毫升——剩下的这部分，才是规矩管不到的地方。',
 'wset':{'event:amp_12':1,'event:amp_5ml':1,'event:amp_left_2ml':1,'event:chain_3_links':1,
         'event:mirror_crack_2cun':1,'event:gown_4_buttons':1,'event:wall_paint_120':1},
 'wtext':[{'w':['event:amp_left_2ml'],'t':'最后一支剩两毫升——按规矩推完五毫升，这两毫升该留在瓶里，可瓶子是空的。'},
          {'w':['event:gown_4_buttons'],'t':'病号服五颗扣子只剩四颗，缺的那颗在最上面——穿的人自己解过，解不动就扯了。'},
          {'w':['event:chain_3_links'],'t':'锁链三节，第三节磨得发亮——链子不长，磨亮的那节刚好到她手腕够得着的地方。'},
          {'w':['event:mirror_crack_2cun'],'t':'镜子左下角裂了两寸，裂纹往上走，走到她下巴的高度就停了。'}]}
SECS['b39c']={'ch':'第三章 · 规矩与余量','bg':N('k9').get('bg','rift'),'sp':'旁白','n':'cx8',
 't':'她笑着说了三句话，每一句都像真的。\n桌上那杯茶留了三圈水印，一圈比一圈小；椅子一条腿垫着折起来的纸；桌沿胶带起头翘了两指。\n规矩没写在墙上。规矩在她把手藏到椅子底下、比平时深三指的那一下。',
 'obs':'测谎不靠第三句话，靠第三圈水印：一个人说真话时，桌上的东西不会跟着缩。',
 'wset':{'event:lie_hand_hidden':1,'event:lie_eye_still':1,'event:lie_we_pronoun':1,
         'event:hand_3_fingers_deep':1,'event:cup_rings_3':1,'event:chair_leg_paper':1,'event:tape_lift_2':1},
 'wtext':[{'w':['event:cup_rings_3'],'t':'三圈水印，一圈比一圈小——她一直在把杯子往回挪，挪的时候没看杯子。'},
          {'w':['event:chair_leg_paper'],'t':'垫椅腿的纸对折过三次，纸角印着三年前的日期。'},
          {'w':['event:hand_3_fingers_deep'],'t':'手缩到椅子底下，比平时深三指；深的那三指，是她准备开口前的停顿。'}]}
SECS['b39d']={'ch':'终章 · 秒与心跳','bg':N('t11').get('bg','rift'),'sp':'旁白','n':'t11',
 't':'监护仪的心率在四十四停住，跳一下到六十一，又落回四十四。\n血氧八十八闪了三次；QRS 宽了三小格；打印纸走了一尺二，最后一格没打完就断了。\n墙上的钟比监护仪慢七秒——这七秒里，她的心跳少了将近五下。',
 'obs':'秒与心跳对不上时，先怀疑钟：监护仪的七秒偏差，换算成次数就是五次心跳，报出去的却是「稳定」。',
 'wset':{'event:hr_44':1,'event:hr_jump_61':1,'event:spo2_88':1,'event:qrs_3_cells':1,
         'event:papel_1cun2':1,'event:alarm_muted':1,'event:clock_7s_slow':1,'event:drip_19':1},
 'wtext':[{'w':['event:clock_7s_slow'],'t':'钟慢七秒，谁也没校；这七秒摊到四十四跳的心率上，正好是五次。'},
          {'w':['event:qrs_3_cells'],'t':'QRS 宽三小格，采样的护士只看了一眼就说「跟刚才一样」。'},
          {'w':['event:papel_1cun2'],'t':'纸走了一尺二，最后那一格断在半截——报警还没来得及打完，人已经按掉了。'}]}
SECS['b39e']={'ch':'终章 · 秒与心跳','bg':N('t11').get('bg','rift'),'sp':'旁白','n':'t11g',
 't':'除颤器的能量旋到两百，刻度停在两百前一格；充电用了三秒，说明书上写两秒。\n数到三十才按下去——数的人是明岩，他数得比秒表慢半拍。秒表停在四分十二秒，没归零。\n四只手叠在一只手上，最上面那只在抖。',
 'obs':'抢救时最靠不住的是刻度：能量差一格、充电差一秒、秒表没归零——三处小偏差摊在同一只手上，就是抖动。',
 'wset':{'event:defib_200':1,'event:defib_one_notch':1,'event:defib_charge_3s':1,'event:paddle_gel_dry':1,
         'event:count_to_30':1,'event:stopwatch_0412':1,'event:defib_batt_2':1},
 'wtext':[{'w':['event:defib_one_notch'],'t':'旋钮停在两百前一格，谁也没去补那一格——一格是二十焦。'},
          {'w':['event:stopwatch_0412'],'t':'秒表停在四分十二秒，没归零；上一轮的数还在上面，两轮叠着看像是心跳还在跳。'},
          {'w':['event:count_to_30'],'t':'数到三十才按，数的人比秒表慢半拍——慢的那半拍，是他在等她回一个字。'}]}

for k,s in SECS.items():
    tgt=k.split('.')[0]
    d=d1 if tgt in N1 else d2
    d['nodes'][k]=s
    # 改前驱
    for a,b in EDGES.items():
        if s['n']==b and N(a).get('n')==b and k not in ():
            pass
# 改前驱指向新节点
HEAD={'b39a':'k5','b39b':'k7','b39c':'k9','b39d':'t11'}
for sec,pred in HEAD.items():
    v=N(pred); assert v.get('n'), pred
    v['n']=sec
# b39d/b39e 串成一节接一节：t11 → b39d → b39e → t11g
N('b39d')['n']='b39e'; N('b39e')['n']='t11g'
P1.write_text(json.dumps(d1,ensure_ascii=False,indent=1),encoding='utf-8')
P2.write_text(json.dumps(d2,ensure_ascii=False,indent=1),encoding='utf-8')
print('五节落好', {k:len(SECS[k]['wset']) for k in SECS})
