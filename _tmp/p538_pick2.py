import sys,random,collections,itertools,json
sys.path.insert(0,'tools'); import verify as V
story=V.load(); F=['qc9','b5x','qk2','qw2a','qk4','r_store','x2r','qz4b','qz5']
snap={f:[] for f in F}; rng=random.Random(99)
for i in range(14000):
    G=V.Game(story)
    def h(g,nid,nd):
        if nid in snap: snap[nid].append(frozenset(g.flags))
    G.on_node=h
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
USED={'qc9':{'mark_volume','sawTank'},'b5x':{'scarSeen'},'qk2':{'ask_coin','read_coin_year','ask_missing_file','ask_borrower'},
 'qw2a':{'ask_borrower','saw_worn_key'},'qk4':{'ask_borrower','ask_missing_file','ask_coin'},
 'r_store':{'starMapMissed','brave'},'x2r':{'starMapMissed','ask_coin'},'qz4b':{'metWuzi','sawTank','ask_urgent','ask_same_type'},
 'qz5':{'ask_missing_file','ask_urgent'}}
def rest(f,cond):
    s=snap[f]; n=len(s)
    if not n: return 0
    if 'flag' in cond: k=sum(1 for x in s if cond['flag'] in x)
    elif 'notFlag' in cond: k=sum(1 for x in s if cond['notFlag'] not in x)
    elif 'flagsAll' in cond: k=sum(1 for x in s if all(y in x for y in cond['flagsAll']))
    else:
        fc=cond['flagsCount']; k=sum(1 for x in s if sum(1 for y in fc['flags'] if y in x)>=fc['min'])
    return round(k/n,3)
pick={}
for f in F:
    s=snap[f]; n=len(s)
    cnt=collections.Counter()
    for x in s: cnt.update(x)
    pool=[k for k,v in cnt.items() if 0.18*n<=v<=0.62*n and k not in USED[f]]
    pool=sorted(pool,key=lambda k:-cnt[k])[:14]
    singles=[(rest(f,{'flag':k}),{'flag':k}) for k in pool]
    singles=[(r,c) for r,c in singles if 0.15<=r<=0.6]
    pairs=[]
    for a,b in itertools.combinations(pool,2):
        r=rest(f,{'flagsAll':[a,b]}); 
        if 0.08<=r<=0.5: pairs.append((r,{'flagsAll':[a,b]}))
    tri=[]
    for a,b,c in itertools.combinations(pool,3):
        r=rest(f,{'flagsCount':{'flags':[a,b,c],'min':2}})
        if 0.1<=r<=0.6: tri.append((r,{'flagsCount':{'flags':[a,b,c],'min':2}}))
    nt=[]
    high=[k for k,v in cnt.items() if v>=0.5*n and k not in USED[f]]
    for k in high: 
        r=rest(f,{'notFlag':k})
        if 0.1<=r<=0.6: nt.append((r,{'notFlag':k}))
    picks=[]
    for cand in (sorted(singles,key=lambda t:t[0])[len(singles)//2:len(singles)//2+1], sorted(pairs,key=lambda t:t[0])[len(pairs)//2:len(pairs)//2+1],
                 sorted(tri,key=lambda t:t[0])[len(tri)//2:len(tri)//2+1], sorted(nt,key=lambda t:t[0])[len(nt)//2:len(nt)//2+1]):
        if cand: picks.append({'rate':cand[0][0],'if':cand[0][1]})
    pick[f]=picks
print(json.dumps(pick,ensure_ascii=False,indent=1))
