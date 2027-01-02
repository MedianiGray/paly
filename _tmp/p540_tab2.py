import sys,random,collections
sys.path.insert(0,'tools'); import verify as V
story=V.load(); F=['m6','m7a','mv1','vx7','cx13','m2b']
snap={f:[] for f in F}; rng=random.Random(41)
for i in range(8000):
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
    if s: print('  MID', ' '.join(f'{k}:{v/n:.2f}' for k,v in sorted(c.items(),key=lambda t:-t[1]) if 0.12<=v/n<=0.6)[:900])
