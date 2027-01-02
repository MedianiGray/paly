import sys,random
sys.path.insert(0,'tools'); import verify as V
story=V.load()
C={'qc9':[{'flagsAll':['calm','sawChart']},{'flagsCount':{'flags':['knowX','ledgerOk','ask_coin'],'min':2}}],
   'b38x':[{'flagsCount':{'flags':['knowX','ledgerOk','ask_coin'],'min':2}},{'flagsAll':['calm','sawChart']}]}
hit={f:[0]*len(C[f]) for f in C};arr={f:0 for f in C};rng=random.Random(7)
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
for f in C:
    for i,c in enumerate(C[f]): print(f,i,round(hit[f][i]/max(1,arr[f]),3),c)
