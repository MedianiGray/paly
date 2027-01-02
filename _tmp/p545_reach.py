import sys,random,collections
sys.path.insert(0,'tools');import verify as V
story=V.load();nodes=story['nodes']
cnt=collections.Counter();rng=random.Random(545)
for i in range(12000):
    G=V.Game(story)
    G.on_node=lambda g,nid,nd: cnt.update([nid])
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
def kind(v):
    if v.get('choices'): return 'choice'
    if v.get('game'): return 'game'
    if v.get('end'): return 'end'
    return 'linear' if isinstance(v.get('n'),str) else 'other'
rows=[]
for k,v in nodes.items():
    if kind(v)=='linear' and cnt[k]>=800:
        rows.append((cnt[k],k,v.get('ch','')[:8],v['n'],kind(nodes.get(v['n'],{}))))
rows.sort()
for r in rows: print(*r)
print('总节点',len(nodes),'到达≥800的线性点',len(rows))
