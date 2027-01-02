import sys,random,json
sys.path.insert(0,'tools'); import verify as V
story=V.load()
C={
'c8a':[{'flag':'scarSeen'},{'flagsAll':['learn_tube','ask_same_type']},{'flagsCount':{'flags':['sawChart','mark_volume','read_stroke'],'min':2}},{'flag':'id_sci'},{'notFlag':'learn_tube'}],
'm7a':[{'flag':'ledgerOk'},{'flagsAll':['ask_coin','read_coin_year']},{'flagsCount':{'flags':['bidWar','starMapWon','mark_volume'],'min':2}},{'flag':'deduce_ok_m6'},{'notFlag':'ask_urgent'}],
'x3c':[{'flag':'noticeWound'},{'flagsAll':['calcChamber','investigate']},{'flagsCount':{'flags':['ask_coin','read_coin_year','knowWuziName'],'min':2}},{'notFlag':'brave'},{'flag':'shieldMingyan'}],
'z5y':[{'flag':'ask_missing_file'},{'flagsAll':['sawLog','mark_volume']},{'flagsCount':{'flags':['hear_sign','hear_expose','hear_log'],'min':2}},{'flag':'defyMingyan'},{'notFlag':'ask_urgent'}],
'qc9':[{'flag':'p11_qwake_0'},{'flagsCount':{'flags':['ask_who','push_bottle','tighten_watch'],'min':2}}],
'b5x':[{'flag':'id_cap'},{'flagsAll':['metWuzi','sawStar']}],
'qk2':[{'flag':'deduce_ok_m6'},{'flagsCount':{'flags':['p11_qc7_0','p11_qc9_1','p11_qm6a_0'],'min':2}}],
'qw2a':[{'flag':'wuziWaiter'},{'flagsAll':['sawTank','ledgerOk']}],
'qk4':[{'flag':'bidWar'},{'flagsCount':{'flags':['ask_urgent','scarSeen','sawLog'],'min':2}}],
'r_store':[{'flag':'acceptWuzi'},{'notFlag':'calm'}],
'x2r':[{'flag':'investigate'},{'flagsAll':['starMapMissed','ask_missing_file']}],
'qz4b':[{'flag':'p11_qwake_0'},{'flagsCount':{'flags':['ask_who','read_stroke','gamble'],'min':2}}],
'qz5':[{'flag':'calm'},{'flagsAll':['keepMoli','sawStar']}],
'j29':[{'flag':'stack_gloves'},{'flagsAll':['wuziWaiter','metWuzi']}]}
hit={f:[0]*len(C[f]) for f in C}; arr={f:0 for f in C}
rng=random.Random(540)
for t in range(14000):
    G=V.Game(story)
    def h(g,nid,nd):
        if nid in C:
            arr[nid]+=1
            for i,c in enumerate(C[nid]):
                if g.cond(c): hit[nid][i]+=1
    G.on_node=h
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
bad=[]
for f in C:
    for i,c in enumerate(C[f]):
        r=hit[f][i]/max(1,arr[f])
        if not (0.05<=r<=0.95): bad.append((f,i,round(r,3),json.dumps(c,ensure_ascii=False)))
        print(f'{"OK " if 0.05<=r<=0.95 else "BAD"} {f}#{i} {r:.3f} {json.dumps(c,ensure_ascii=False)}')
print('到达',{f:arr[f] for f in C})
print('BAD',bad)
