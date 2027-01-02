import pathlib
p=pathlib.Path('tools/probe_cond_ui.py'); s=p.read_text(encoding='utf-8')
add = '''    # P5-38 三十一条：九处老岔口各再叠三道（单旗标 / 两旗标合 / 三旗标凑两条），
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
'''
i=s.index('\n]\n')
s=s[:i]+'\n'+add.rstrip('\n')+s[i:]
p.write_text(s,encoding='utf-8')
print('追加完成')
