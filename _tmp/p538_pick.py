import sys,random,collections,itertools,json
sys.path.insert(0,'tools'); import verify as V
story=V.load(); F=['qc9','b5x','qk2','qw2a','qk4','r_store','x2r','qz4b','qz5']
snap={f:[] for f in F}; rng=random.Random(5381)
for i in range(20000):
    G=V.Game(story)
    def h(g,nid,nd):
        if nid in snap: snap[nid].append(frozenset(g.flags))
    G.on_node=h
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
def rate(f,cond):
    s=snap[f]; n=len(s)
    if not n: return 0
    if 'flag' in cond: k=sum(1 for x in s if cond['flag'] in x)
    elif 'notFlag' in cond: k=sum(1 for x in s if cond['notFlag'] not in x)
    elif 'flagsAll' in cond: k=sum(1 for x in s if all(y in x for y in cond['flagsAll']))
    else:
        fc=cond['flagsCount']; k=sum(1 for x in s if sum(1 for y in fc['flags'] if y in x)>=fc['min'])
    return round(k/n,3)
res={}
for f in F:
    s=snap[f]; n=len(s)
    cnt=collections.Counter()
    for x in s:
        cnt.update(x)
    mid=[k for k,v in cnt.items() if 0.12*n<=v<=0.62*n]
    mid=sorted(mid)[:60]
    A=sorted(((rate(f,{'flag':k}),k) for k in mid))[-8:]
    pairs=[]
    for a,b in itertools.combinations(mid,2):
        r=rate(f,{'flagsAll':[a,b]})
        if 0.1<=r<=0.55: pairs.append((r,a,b))
    pairs.sort(); B=pairs[-6:]
    tri=[]
    for a,b,c in itertools.combinations(mid,3):
        r=rate(f,{'flagsCount':{'flags':[a,b,c],'min':2}})
        if 0.12<=r<=0.7: tri.append((r,a,b,c))
    tri.sort(); C=tri[-5:]
    hi=[k for k,v in cnt.items() if v>=0.55*n]
    D=sorted(((rate(f,{'notFlag':k}),k) for k in hi))[:5]
    res[f]={'n':n,'A':[(r,k) for r,k in A],'B':B,'C':C,'D':D}
print(json.dumps(res,ensure_ascii=False))
