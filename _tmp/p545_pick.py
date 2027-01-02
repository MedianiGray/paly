import sys,random,collections
sys.path.insert(0,'tools');import verify as V
story=V.load();nodes=story['nodes']
cnt=collections.Counter();rng=random.Random(545)
for i in range(6000):
    G=V.Game(story)
    G.on_node=lambda g,nid,nd: cnt.update([nid])
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
used={'b43b','b43c','b43d','b43e','b43f','c6b','m6a','x1c2','g1y','t5b','cx1','m4c2','z4c','x1c','g2y','t7'}
ch_order={}
for k,v in nodes.items():
    ch=v.get('ch','')
    if not v.get('choices') and isinstance(v.get('n'),str) and v.get('n') in nodes:
        nxt=nodes[v['n']]
        if cnt[k]>=5900 and not nxt.get('choices') and not nxt.get('game') and k not in used and v.get('n') not in used:
            print(f'{ch[:14]:16s} {k:8s} {cnt[k]:6d} -> {v["n"]:8s} {cnt[v["n"]]:6d}')
