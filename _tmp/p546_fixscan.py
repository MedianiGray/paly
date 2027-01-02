import sys,random,collections,json
sys.path.insert(0,'tools');import verify as V
story=V.load()
H=['b40a','b40d','b42a','b42b','b44a','b44e','b44f','qc9','qz4b','b46a','b46c','b46d']
snap={h:collections.Counter() for h in H};tot=collections.Counter();rng=random.Random(5465)
for i in range(2500):
    G=V.Game(story)
    def hk(g,nid,nd):
        if nid in snap:
            tot[nid]+=1
            for f in g.flags: snap[nid][f]+=1
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
out={}
for h in H:
    n=tot[h] or 1
    cands=[(f,v/n) for f,v in snap[h].items() if .12<=v/n<=.85]
    cands.sort(key=lambda t:-t[1])
    out[h]=cands
    print('##',h,tot[h],len(cands),'|',' '.join(f'{f}:{c:.2f}' for f,c in cands[:14]))
json.dump(out,open('_tmp/p546_fixscan.json','w',encoding='utf-8'),ensure_ascii=False)
