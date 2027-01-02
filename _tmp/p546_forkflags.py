import sys,random,json,collections
sys.path.insert(0,'tools');import verify as V
story=V.load();nodes=story['nodes']
mp=json.load(open('_tmp/flaglock.json',encoding='utf-8'))
forks=[k for k,v in nodes.items() if any(c.get('if') for c in (v.get('choices') or []))]
print('岔口',len(forks))
snap={k:collections.Counter() for k in forks};tot=collections.Counter()
rng=random.Random(5462)
for i in range(2500):
    G=V.Game(story)
    def hk(g,nid,nd):
        if nid in snap:
            tot[nid]+=1
            for f in g.flags: snap[nid][f]+=1
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
out={}
for k in forks:
    n=tot[k] or 1
    used={c['if'].get('flag') for c in nodes[k].get('choices') or [] if c.get('if',{}).get('flag')}
    mid=[f for f,c in snap[k].items() if .06<=c/n<=.94 and f in mp and f not in used]
    mid.sort(key=lambda f:-(snap[k][f]/n))
    out[k]={'reach':tot[k],'cands':[(f,round(snap[k][f]/n,3)) for f in mid]}
    print(k,'到达',tot[k],'可用候选',len(mid),out[k]['cands'][:6])
json.dump(out,open('_tmp/fork_cands.json','w',encoding='utf-8'),ensure_ascii=False)
