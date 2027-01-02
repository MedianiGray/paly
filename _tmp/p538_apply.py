# -*- coding: utf-8 -*-
import json, pathlib
P1=pathlib.Path('src/story.part1.json'); P2=pathlib.Path('src/story.part2.json')
d1=json.loads(P1.read_text(encoding='utf-8')); d2=json.loads(P2.read_text(encoding='utf-8'))
N1,N2=d1['nodes'],d2['nodes']

GATES={
 'qc9':[('照那张给药单再对一遍，才敢把这一句念出来','没看过那张给药单',{'flag':'sawChart'}),
        ('先看手背那道疤，再问一句急不急','疤没看过，急不急也没当面问',{'flagsAll':['scarSeen','ask_urgent']}),
        ('把横过的和稳过的摆到一块，说这不算意外','横过一次、稳过一次，还没凑齐',{'flagsCount':{'flags':['brave','calm','defyMingyan'],'min':2}})],
 'b5x':[('按序章值班室那条路的问法，先问床号','序章没先问过床号',{'flag':'p11_qc3_1'}),
        ('照分管的走法，一截一截量过去','没学过分管怎么走，也没问过是不是同一型号',{'flagsAll':['learn_tube','ask_same_type']}),
        ('那晚的夜水没问出口，这回自己走过去看','那晚的夜水，你已经问过了',{'notFlag':'ask_night_water'})],
 'qk2':[('先看走廊上还坐着的那个人，再要弹壳','吴子不在走廊上等',{'flag':'wuziWaiter'}),
        ('一边等吴子，一边把星图那关的数接着数下去','吴子不在，星图那关也没数下来',{'flagsAll':['wuziWaiter','starMapWon']}),
        ('硬币年份、账、还有 X 这个名字，拢到一块问','这三样手里不到两样',{'flagsCount':{'flags':['knowX','ledgerOk','read_coin_year'],'min':2}})],
 'qw2a':[('账已经对上了，就按对上的那本问','账还没对上',{'flag':'ledgerOk'}),
        ('认过硬币年份，也见过吴子，把两头的数对上','硬币年份没认，或者根本没见着吴子',{'flagsAll':['read_coin_year','metWuzi']}),
        ('记过刻度的、看过日志的，挑着用','刻度、日志、X，手里不到两样',{'flagsCount':{'flags':['knowX','mark_volume','sawLog'],'min':2}})],
 'qk4':[('先记下这一档的量，再问钱的事','这一档的量没记过',{'flag':'mark_volume'}),
        ('水箱看过了，硬币年份也翻过了，一起说','水箱没见过，或者硬币年份还没认',{'flagsAll':['sawTank','read_coin_year']}),
        ('推对过的、替人挡过的、失过手的，凑两条用','推对、挡人、失手，凑不满两条',{'flagsCount':{'flags':['deduce_ok_m6','shieldMingyan','starMapMissed'],'min':2}})],
 'r_store':[('五章那条推错了，正好反过来看','五章那条还没推错',{'flag':'deduce_bad_w5'}),
        ('认得 X，也认过硬币年份，先核这两样','X 和硬币年份，还差一样',{'flagsAll':['knowX','read_coin_year']}),
        ('查过的、量过的、翻过的桶，凑够两件再出去','查、量、翻桶，凑不满两件',{'flagsCount':{'flags':['investigate','calcChamber','flip_barrel'],'min':2}})],
 'x2r':[('二章推错的那一步，这回当尺子用','二章那一步没推错',{'flag':'deduce_bad_m6'}),
        ('推对过一回、缺页也问过，按对上账的姿势走','没推对过，或缺页没问',{'flagsAll':['deduce_ok_w5','ask_missing_file']}),
        ('X、推对的一回、那张照片，凑两条','X、推对、照片，凑不满两条',{'flagsCount':{'flags':['knowX','deduce_ok_w5','ask_photo'],'min':2}})],
 'qz4b':[('顶过他一回，这次照顶过的那回说','还没当面顶过他',{'flag':'defyMingyan'}),
        ('序章那条路走过的，加上记过的量，一起摆','序章没走过那条路，或者量没记过',{'flagsAll':['mark_volume','p11_qwake_1']}),
        ('那晚的话没问出口，就照沈着的那份记','那晚的话，你已经问过了',{'notFlag':'ask_night_water'})],
 'qz5':[('先把手套叠回原样，再说页的事','没叠过那副手套',{'flag':'stack_gloves'}),
        ('日志看过、人也见过，把两处的话并起来','日志没看，或没见着人',{'flagsAll':['sawLog','metWuzi']}),
        ('账、人、水箱，凑两样说','账、人、水箱，凑不满两样',{'flagsCount':{'flags':['ledgerOk','metWuzi','sawTank'],'min':2}})],
}
TGT={'qc9':'c10a','b5x':'c6','qk2':'w1b','qw2a':'w2b','qk4':'w3','r_store':'x2','x2r':'x3','qz4b':'z4y','qz5':'z6y'}
used=set()
for f,gates in GATES.items():
    N=N1 if f in N1 else N2
    v=N[f]; tg=TGT[f]
    assert all(c.get('n')==tg for c in v['choices']), (f,[c.get('n') for c in v['choices']])
    for t,lock,cif in gates:
        assert t not in used; used.add(t)
        v['choices'].append({'t':t,'if':cif,'lock':lock,'n':tg})
print('九叉三十门挂好')

CH=N2['j29']['ch']; BG=N2['j29']['bg']; SP='旁白'
assert N2['j29']['n']=='j29k'
N2['j29']['n']='b38x'
CH0=CH
N2['b38x']={'ch':CH0,'bg':BG,'sp':SP,
 't':'三份数摊在同一级踏杆上：支架二十七根、卡子十九个、水表 0147。\n二十七是数出来的，十九是数出来的，零一四七是抄下来的——三个数各说各的层，谁也不认谁。\n要往下走，得先定一件事：这三个数按哪一层摆。',
 'obs':'汇合处不写答案：三份不同口径的数摆在同一级踏杆上，先定层再读数，读数才有意义。',
 'choices':[
  {'t':'不摆，把纸折起来，下到井底去读','n':'j29k'},
  {'t':'按那本日志的层对齐：它记在第几层，就摆在第几层','if':{'flagsAll':['sawLog','knowX']},'lock':'日志没看过，或 X 这个名字还没认下','n':'b38a'},
  {'t':'照分管的走法，一截一截往上叠，叠到对不上为止','if':{'flagsAll':['learn_tube','ask_same_type']},'lock':'没学过分管怎么走，也没问过是不是同一型号','n':'b38b'},
  {'t':'只拿你亲眼看过的那几处，凑够两处就够对齐','if':{'flagsCount':{'flags':['sawTank','sawStar','sawLog'],'min':2}},'lock':'三处你只亲眼看过一处','n':'b38c'},
  {'t':'不逞能：站在井口，把三份数照原样念一遍','if':{'notFlag':'brave'},'lock':'这一路你横着走过来了，这会儿站不住','n':'b38d'}],
 'wtext':[]}
N2['b38a']={'ch':CH0,'bg':BG,'sp':SP,'n':'j29k',
 't':'你按日志的层数把纸挪开。第一层写的是支架，第二层写的是卡子，第三层只留半行——车库那一段的页码被撕了。\n三份数于是各归各位，中间空出一层。空的那一层，正好是三个人都没下去过的那一层。',
 'obs':'用旧日志的层级给三份新数归位，撕掉的页码成了唯一的空层——缺的那层比记下的更说明问题。',
 'wtext':[{'w':['event:tunnel_map'],'t':'隧道那份落在第一层：支架二十七根，一根不差。'},
          {'w':['event:roof_tank_rung'],'t':'水箱那份落在第二层：十一级，只有第八级磨亮。'},
          {'w':['event:garage_odo_reading'],'t':'车库那份没有层可落，只剩里程表那六位，十位陷得最深。'}]}
N2['b38b']={'ch':CH0,'bg':BG,'sp':SP,'n':'j29k',
 't':'你把三份数当成三截管子，从井口往上叠。第一截二十七根，叠到第六根就短了；第二截十九个，叠到第十个开始有亮；第三截零一四七，叠上去只够到膝盖。\n三截对不上，不是谁数错了——是量的东西不一样。',
 'obs':'对不上先怀疑口径而不是怀疑人：三截长短不一，恰恰证明它们各自量的是不同的东西。',
 'wtext':[{'w':['event:tunnel_rung_gap'],'t':'第一截是按间距量的：一尺一寸，只有这一截有间距。'},
          {'w':['event:roof_clip_gap_line'],'t':'第二截是按缺口量的：缺的卡子都在新漆两头。'},
          {'w':['event:garage_pit_water'],'t':'第三截量的是水面，不是深度——一尺四，往上量的。'}]}
N2['b38c']={'ch':CH0,'bg':BG,'sp':SP,'n':'j29k',
 't':'你把没亲眼看过的那几行划掉。剩下来的数不多，可每一个都能在眼睛底下重数一遍。\n划完以后纸薄了一层，倒是第一次能一口气看完。',
 'obs':'划掉没亲眼看过的，等于给自己减负：能重数的才叫证据，剩下的只是听来的。',
 'wtext':[{'w':['place:tunnel'],'t':'隧道你去过，那一份留着。'},
          {'w':['place:roof'],'t':'天台你去过，那一份留着。'},
          {'w':['place:garage'],'t':'车库你去过，那一份留着。'}]}
N2['b38d']={'ch':CH0,'bg':BG,'sp':SP,'n':'j29k',
 't':'你没往上叠，也没划掉什么。就站在井口，把三份数照着纸上的顺序念了一遍。\n念到车库那一段时声音低下去——那一尺四是往下量的，念出来就成了往上。',
 'obs':'同一组数，念的次序一变方向就变：往下量的水深，念成往上就成了高度。',
 'wtext':[{'w':['event:tunnel_waterline'],'t':'井壁水痕停在四尺，是往下数到胸口的位置。'},
          {'w':['event:garage_pit_water'],'t':'坑里一尺四，是从坑底往上量的——同是一个数，方向翻过来。'}]}
P1.write_text(json.dumps(d1,ensure_ascii=False,indent=1),encoding='utf-8')
P2.write_text(json.dumps(d2,ensure_ascii=False,indent=1),encoding='utf-8')
print('新叉 b38x 挂好，四节 b38a/b/c/d')
