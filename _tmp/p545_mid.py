import sys,random,collections,json
sys.path.insert(0,'tools');import verify as V
story=V.load();snap=[];rng=random.Random(549)
for i in range(2000):
    G=V.Game(story)
    def hk(g,nid,nd):
        if nid=='g3m': snap.append(dict(g.world))
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
c=collections.Counter()
for w in snap: c.update(w.keys())
n=len(snap)
mid=[(k,v/n) for k,v in c.items() if .3<=v/n<=.75 and not k.startswith('place:') and not k.startswith('person:')]
mid.sort(key=lambda t:-t[1])
print(n,len(mid))
for k,f in mid[:30]: print(f'{f:.2f}',k)
