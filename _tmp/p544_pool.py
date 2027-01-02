import sys,random,collections
sys.path.insert(0,'tools');import verify as V
story=V.load()
H={'b44a':'m4c2','b44b':'x1c','b44c':'g2y','b44d':'t7','b44e':'cx1','b44f':'z4c'}
snap={h:[] for h in H.values()};rng=random.Random(544)
for i in range(9000):
    G=V.Game(story)
    def h(g,nid,nd):
        if nid in snap: snap[nid].append(g.flags.copy())
    G.on_node=h
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
for f,h in H.items():
    s=snap[h];n=len(s) or 1;c=collections.Counter()
    for x in s: c.update(x)
    mid=[f'{k}:{v/n:.2f}' for k,v in sorted(c.items(),key=lambda t:-t[1]) if 0.08<=v/n<=0.60]
    print('##',f,h,'到达',len(s))
    print('  ',' '.join(mid[:30]))
    print('  HIGH',' '.join(f'{k}:{v/n:.2f}' for k,v in sorted(c.items(),key=lambda t:-t[1]) if v/n>0.6)[:300])
