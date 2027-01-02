import sys,random,collections
sys.path.insert(0,'tools'); import verify as V
story=V.load(); F=['qk4','r_store','x2r','qz4b','qz5']
snap={f:[] for f in F}; rng=random.Random(7)
for i in range(12000):
    G=V.Game(story)
    def h(g,nid,nd):
        if nid in snap: snap[nid].append(g.flags.copy())
    G.on_node=h
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
for f in F:
    s=snap[f]; n=len(s) or 1
    c=collections.Counter()
    for x in s: c.update(x)
    print('##',f,'到达',len(s))
    print('  MID', ' '.join(f'{k}:{v/n:.2f}' for k,v in sorted(c.items(),key=lambda t:-t[1]) if 0.1<=v/n<=0.6)[:1200])
    print('  HIGH',' '.join(f'{k}:{v/n:.2f}' for k,v in sorted(c.items(),key=lambda t:-t[1]) if v/n>0.6)[:600])
