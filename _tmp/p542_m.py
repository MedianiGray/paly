import sys,random,json
sys.path.insert(0,'tools'); import verify as V
story=V.load()
C={
# 四个新岔口（在宿主上量）
'p_dawn2':[{'flag':'scarSeen'},{'flagsCount':{'flags':['p11_qwake_0','p11_qwake_1','p11_qwake_2'],'min':2}},
           {'flagsAll':['id_cap','askPower']},{'flag':'sawChart'},{'notFlag':'metWuzi'}],
'c4b':[{'flag':'mark_volume'},{'flagsAll':['learn_tube','ask_same_type']},
       {'flagsCount':{'flags':['ask_who','tighten_watch','read_stroke'],'min':2}},{'flag':'id_sci'},{'notFlag':'calm'}],
'k1b':[{'flag':'ledgerOk'},{'flagsAll':['ask_coin','ask_missing_file']},
       {'flagsCount':{'flags':['bidWar','starMapWon','mark_volume'],'min':2}},
       {'flagsCount':{'flags':['warmNight','soloSignal','guideFire'],'min':2}},{'notFlag':'ask_urgent'}],
't10b':[{'flag':'knows_pry'},{'flagsAll':['measure_gap','calcChamber']},
        {'flagsCount':{'flags':['investigate','ask_pliers','felt_draft'],'min':2}},{'notFlag':'brave'},{'flag':'sharePower'}],
# 老岔口再叠
'qc9':[{'flag':'read_stroke'}],
'b5x':[{'flag':'ask_who'},{'flagsAll':['sawLog','mark_volume']}],
'qk2':[{'flag':'read_stroke'},{'flagsCount':{'flags':['p11_qc3_0','p11_qc5_1','p11_qmed_0'],'min':2}}],
'qw2a':[{'flag':'defyMingyan'},{'flagsAll':['id_cap','sawChart']}],
'qk4':[{'flag':'soloSignal'},{'flagsCount':{'flags':['p11_qwake_0','p11_qc3_1','p11_qmed_1'],'min':2}}],
'r_store':[{'flag':'trustWuzi'},{'flagsAll':['ask_photo','noticeWound']}],
'x2r':[{'flag':'calcChamber'},{'flagsCount':{'flags':['knowX','ledgerOk','ask_coin'],'min':2}}],
'qz4b':[{'flag':'p11_qmed_2'},{'flagsAll':['calm','sawTank']}],
'qz5':[{'flag':'p11_qc7_0'},{'flagsCount':{'flags':['p11_qc9_0','p11_qc5_1','p11_qc3_1'],'min':2}}],
'b40a':[{'flag':'metWuzi'},{'flagsAll':['ask_urgent','sawChart']}],
'b40b':[{'flag':'bidWar'},{'flagsCount':{'flags':['ask_who','read_stroke','push_bottle'],'min':2}}],
'b40c':[{'flag':'starMapMissed'},{'flagsAll':['ask_missing_file','ledgerOk']}],
'b40d':[{'flag':'p11_qmed_1'},{'flagsCount':{'flags':['sawStar','sawTank','mark_volume'],'min':2}}],
'b38x':[{'flag':'ledgerOk'},{'flagsAll':['p11_qwake_0','p11_qmed_2']}],
}
hit={f:[0]*len(C[f]) for f in C}; arr={f:0 for f in C}
rng=random.Random(4242)
for t in range(15000):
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
        flag='OK ' if 0.05<=r<=0.95 else 'BAD'
        if flag=='BAD': bad.append((f,i,round(r,3)))
        print(f'{flag} {f}#{i} {r:.3f} {json.dumps(c,ensure_ascii=False)}')
print('到达',{f:arr[f] for f in C})
print('BAD',bad)
