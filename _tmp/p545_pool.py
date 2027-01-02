import sys,random,collections
sys.path.insert(0,'tools');import verify as V
story=V.load()
H=['p_lift','c3a','m5b','k6','z2b','x6c','g3m','t8']
snap={h:[] for h in H}
rng=random.Random(545)
for i in range(3000):
    G=V.Game(story)
    def hk(g,nid,nd):
        if nid in snap: snap[nid].append(len(g.world))
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
for h in H: print(h,'到达',len(snap[h]),'键数中位',sorted(snap[h])[len(snap[h])//2] if snap[h] else '-')
