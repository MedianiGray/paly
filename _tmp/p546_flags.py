import sys,random,collections
sys.path.insert(0,'tools');import verify as V
story=V.load()
H=['p_med','p_badge','p_dawn','p_wake2','p_brief']
snap={h:collections.Counter() for h in H};tot=collections.Counter()
rng=random.Random(5461)
for i in range(2500):
    G=V.Game(story)
    def hk(g,nid,nd):
        if nid in snap:
            tot[nid]+=1
            for k in g.flags:
                snap[nid][k]+=1
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
for h in H:
    n=tot[h] or 1
    mid=[(k,v/n) for k,v in snap[h].items() if .06<=v/n<=.94]
    mid.sort(key=lambda t:t[1])
    print('##',h,'到达',tot[h],'中段旗标',len(mid))
    print('  ',' '.join(f'{k}:{f:.2f}' for k,f in mid[:34]))
