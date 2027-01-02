import sys,random,collections,json
sys.path.insert(0,'tools');import verify as V
story=V.load();nodes=story['nodes']
H=['p_badge','c1b','m4b','k8','z1b','x3f','g4m','t2','f2a','c2b','m7b','g3y','t9b','x5d']
snap={h:[] for h in H};tot=collections.Counter();rng=random.Random(5471)
for i in range(2000):
    G=V.Game(story)
    def hk(g,nid,nd):
        if nid in snap: tot[nid]+=1; snap[nid].append(dict(g.world))
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
out={}
for h in H:
    s=snap[h];n=len(s) or 1;c=collections.Counter()
    for w in s: c.update(w.keys())
    full=[k for k,v in c.items() if v==len(s)] if s else []
    out[h]={'reach':tot[h],'nxt':(nodes.get(h) or {}).get('n'),'full':len(full)}
    print(h,'到达',tot[h],'→',(nodes.get(h) or {}).get('n'),'满键',len(full),'|',' '.join(full[-8:]))
json.dump(out,open('_tmp/p547_scan.json','w',encoding='utf-8'),ensure_ascii=False)
