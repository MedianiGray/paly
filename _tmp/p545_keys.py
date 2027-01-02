import sys,random,collections
sys.path.insert(0,'tools');import verify as V
story=V.load()
H=['p_lift','c3a','m5b','k6','z2b','x6c','g3m','t8']
snap={h:[] for h in H}
rng=random.Random(546)
for i in range(2500):
    G=V.Game(story)
    def hk(g,nid,nd):
        if nid in snap: snap[nid].append(dict(g.world))
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
for h in H:
    s=snap[h];n=len(s) or 1;c=collections.Counter()
    for w in s: c.update(w.keys())
    full=[k for k,v in c.items() if v==len(s)]
    print('##',h,len(s),'满键',len(full))
    print('  ',' '.join(full[:40]))
