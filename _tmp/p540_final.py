import sys,random,json
sys.path.insert(0,'tools'); import verify as V
story=V.load()
F=['b40a','b40b','b40c','b40d']
N={**json.load(open('src/story.part1.json',encoding='utf-8'))['nodes'],**json.load(open('src/story.part2.json',encoding='utf-8'))['nodes']}
rates={f:{i:0 for i in range(5)} for f in F}; arr={f:0 for f in F}; alllock={f:0 for f in F}
rng=random.Random(400)
for t in range(16000):
    G=V.Game(story)
    def h(g,nid,nd):
        if nid in F:
            arr[nid]+=1
            hs=[g.cond(c['if']) for c in N[nid]['choices'] if c.get('if')]
            for i,x in enumerate(hs):
                if x: rates[nid][i]+=1
            if not any(hs): alllock[nid]+=1
    G.on_node=h
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
for f in F:
    n=max(1,arr[f])
    print(f,'到达',arr[f],'| 五门解锁率',[round(rates[f][i]/n,3) for i in range(5)],'| 五门全锁次数',alllock[f])
