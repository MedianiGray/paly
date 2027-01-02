import sys,random,collections,json
sys.path.insert(0,'tools'); import verify as V
story=V.load(); F=['qc9','b5x','qk2','qw2a','qk4','r_store','x2r','qz4b','qz5']
arr=collections.Counter(); flags=collections.defaultdict(collections.Counter); trust=collections.defaultdict(list)
def mk(f):
    def h(g,nid,nd):
        if nid==f:
            arr[nid]+=1
            for x in g.flags: flags[nid][x]+=1
            trust[nid].append(min(c['trust'] for c in g.chars.values()))
    return h
hs={f:mk(f) for f in F}; rng=random.Random(538)
for i in range(20000):
    G=V.Game(story); G.on_node=lambda g,n,d: [hs[x](g,n,d) for x in F if n==x]
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
out={}
for f in F:
    n=arr[f] or 1
    rate={k:v/n for k,v in flags[f].items()}
    out[f]={'arr':arr[f],'mid':sorted([(round(r,3),k) for k,r in rate.items() if 0.05<=r<=0.95]),
            'high':sorted([(round(r,3),k) for k,r in rate.items() if r>0.95])[-6:],
            'low':sorted([(round(r,3),k) for k,r in rate.items() if r<0.05])[-6:],
            'trust':[round(x/n,3) for x in (0,1,2,3,4)] }
    t=collections.Counter()
    for v in trust[f]: t[v]+=1
    out[f]['trust_dist']={k:round(v/n,3) for k,v in sorted(t.items())}
print(json.dumps(out,ensure_ascii=False,indent=0)[:6000])
