import sys,random,json
sys.path.insert(0,'tools'); import verify as V
story=V.load()
C={
'qc9':[{'flag':'sawChart'},{'flagsAll':['scarSeen','ask_urgent']},{'flagsCount':{'flags':['brave','calm','defyMingyan'],'min':2}}],
'b5x':[{'flag':'p11_qc3_1'},{'flagsAll':['learn_tube','ask_same_type']},{'notFlag':'ask_night_water'}],
'qk2':[{'flag':'wuziWaiter'},{'flagsAll':['wuziWaiter','starMapWon']},{'flagsCount':{'flags':['knowX','ledgerOk','read_coin_year'],'min':2}}],
'qw2a':[{'flag':'ledgerOk'},{'flagsAll':['read_coin_year','metWuzi']},{'flagsCount':{'flags':['knowX','mark_volume','sawLog'],'min':2}}],
'qk4':[{'flag':'mark_volume'},{'flagsAll':['sawTank','ask_photo']},{'flagsCount':{'flags':['deduce_ok_m6','shieldMingyan','starMapMissed'],'min':2}}],
'r_store':[{'flag':'deduce_bad_w5'},{'flagsAll':['knowX','read_coin_year']},{'flagsCount':{'flags':['investigate','calcChamber','flip_barrel'],'min':2}}],
'x2r':[{'flag':'deduce_bad_m6'},{'flagsAll':['deduce_ok_w5','ask_missing_file']},{'flagsCount':{'flags':['knowX','deduce_ok_w5','ask_photo'],'min':2}}],
'qz4b':[{'flag':'defyMingyan'},{'flagsAll':['mark_volume','p11_qwake_1']},{'notFlag':'ask_night_water'}],
'qz5':[{'flag':'stack_gloves'},{'flagsAll':['sawLog','metWuzi']},{'flagsCount':{'flags':['ledgerOk','metWuzi','sawTank'],'min':2}}],
'j29':[{'allTrust':1},{'allTrust':2},{'flagsAll':['learn_tube','ask_same_type']},{'flagsCount':{'flags':['sawTank','sawStar','sawLog'],'min':2}},{'notFlag':'brave'}]}
hit={f:{i:0 for i in range(len(C[f]))} for f in C}; arr={f:0 for f in C}
rng=random.Random(2027)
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
        r=hit[f][i]/max(1,arr[f]); tag='OK ' if 0.05<=r<=0.95 else 'BAD'
        if tag=='BAD': bad.append((f,i,round(r,3)))
        print(f'{tag} {f}#{i} {r:.3f} {json.dumps(c,ensure_ascii=False)}')
print('到达',{f:arr[f] for f in C}); print('BAD',bad)
