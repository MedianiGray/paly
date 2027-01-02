import sys,random,json
sys.path.insert(0,'tools'); import verify as V
story=V.load()
C={'m7a':[{'flagsAll':['ask_coin','ask_missing_file']},{'flagsAll':['ask_coin','ledgerOk']},{'flagsAll':['bidWar','mark_volume']}],
   'z5y':[{'flagsCount':{'flags':['p11_qc9_1','p11_qc7_0','p11_qc3_1'],'min':2}},{'flagsAll':['ask_urgent','mark_volume']},{'flagsCount':{'flags':['hear_sign','p11_qz2_1','p11_qc3_1'],'min':2}}]}
hit={f:[0]*len(C[f]) for f in C}; arr={f:0 for f in C}
rng=random.Random(55)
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
for f in C:
    for i,c in enumerate(C[f]):
        print(f'{f}#{i} {hit[f][i]/max(1,arr[f]):.3f} {json.dumps(c,ensure_ascii=False)}')
