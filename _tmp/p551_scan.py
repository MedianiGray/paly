import sys,random,collections
sys.path.insert(0,'tools');import verify as V
story=V.load();nodes=story['nodes']
H=['c3b','c1b','m2b','m6b','m3b','k1b','k3h','z2c','z1n','x3d','x1b','g2x','g4y','t5b','t3']
vis=collections.Counter();rng=random.Random(5511)
for i in range(2000):
    G=V.Game(story)
    def hk(g,nid,nd):
        if nid in H: vis[nid]+=1
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
for h in H:
    nd=nodes[h]
    print(h, vis[h], '/2000', nd.get('ch','').split(' · ')[0], 't行', len((nd.get('t') or '').split('\n')), 'n', nd.get('n'), 'cross' if nd.get('cross') else '', 'choices' if 'choices' in nd else '')
