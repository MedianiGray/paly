import sys,random,json
sys.path.insert(0,'tools'); import verify as V
story=V.load()
C={'qk4':[{'flagsAll':['sawTank','read_coin_year']},{'flagsAll':['sawTank','sawStar']},{'flagsAll':['metWuzi','read_coin_year']}],
   'j29':[{'allTrust':3},{'allTrust':4},{'flagsAll':['sawTank','sawStar']},{'flagsAll':['sawLog','knowX']}]}
hit={f:{i:0 for i in range(len(C[f]))} for f in C}; arr={f:0 for f in C}
rng=random.Random(31)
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
