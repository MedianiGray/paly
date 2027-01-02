import sys,random,collections
sys.path.insert(0,'tools');import verify as V
story=V.load();cnt=collections.Counter();rng=random.Random(548)
for i in range(4000):
    G=V.Game(story)
    G.on_node=lambda g,nid,nd: cnt.update([nid])
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
for k in ['b43b','b43c','b43d','b43e','b43f','m6a','qm6a','c6b','x1c2','g1y','t5b','b44e','b44a','b44f']:
    print(k,cnt[k])
