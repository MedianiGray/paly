import sys,random,collections
sys.path.insert(0,'tools');import verify as V
story=V.load()
H={'b43b':'c6b','b43c':'m6a','b43d':'x1c2','b43e':'g1y','b43f':'t5b'}
snap={h:[] for h in H.values()};rng=random.Random(5431)
for i in range(4000):
    G=V.Game(story)
    def h(g,nid,nd):
        if nid in snap: snap[nid].append(dict(g.world))
    G.on_node=h
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
for f,host in H.items():
    s=snap[host];n=len(s) or 1;c=collections.Counter()
    for w in s: c.update(w.keys())
    ok=[k for k,v in c.items() if v==len(s) and not k.startswith('visit:')]
    print('##',f,host,len(s),len(ok));print('|'.join(ok))
