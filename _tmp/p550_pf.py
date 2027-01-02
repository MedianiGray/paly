import sys,random,collections
sys.path.insert(0,'tools');import verify as V
story=V.load();rng=random.Random(5503)
rec=[]
for i in range(6000):
    G=V.Game(story);cur={}
    def hk(g,nid,nd):
        if nid=='f_chi': cur['focus']=g.focus; cur['flags']=set(g.flags)
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
    if 'focus' in cur: rec.append(cur)
fl=collections.Counter()
for r in rec:
    for f in r['flags']: fl[f]+=1
for focus in ('bailing','wuzi','xiaoman','mingyan'):
    sub=[r for r in rec if r['focus']==focus]
    print('==',focus,len(sub))
    cand=[]
    for f,c in fl.items():
        p=sum(1 for r in sub if f in r['flags'])/len(sub)
        if 0.05<=p<=0.6: cand.append((round(p,3),f))
    print(sorted(cand)[:14])
