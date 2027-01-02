import sys,random,collections
sys.path.insert(0,'tools');import verify as V
story=V.load()
H={'b43a':'p_wake2','b43b':'c6b','b43c':'m6a','b43d':'x1c2','b43e':'g1y','b43f':'t5b'}
snap={h:[] for h in H.values()};rng=random.Random(543)
for i in range(8000):
    G=V.Game(story)
    def h(g,nid,nd):
        if nid in snap: snap[nid].append(dict(g.world))
    G.on_node=h
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
for f,host in H.items():
    s=snap[host];n=len(s) or 1;c=collections.Counter()
    for w in s: c.update(w.keys())
    print('##',f,host,'到达',len(s),'键数',len(c))
    print('  ',' '.join(f'{k}:{v/n:.2f}' for k,v in sorted(c.items(),key=lambda t:-t[1])[15:45]))
