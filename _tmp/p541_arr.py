import sys,random,collections
sys.path.insert(0,'tools'); import verify as V
story=V.load(); F=['cx13','vx7','m6','j29t','g5x']
arr=collections.Counter(); rng=random.Random(41)
for i in range(8000):
    G=V.Game(story)
    def h(g,nid,nd):
        if nid in F: arr[nid]+=1
    G.on_node=h
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
print(dict(arr))
