import sys,random,collections,json,ast
sys.path.insert(0,'tools');import verify as V
story=V.load();nodes=story['nodes']
mp=json.load(open('_tmp/flaglock.json',encoding='utf-8'))
HOST=['m4','z6','t9b','f2b','c2','k3']
FORKS=['qc9','b5x','qk2','qw2a','qk4','r_store','x2r','qz4b','qz5','b38x','b40a','b40b','b40c','b40d',
      'b42a','b42b','b42c','b42d','b44e','b44a','b44f','b44b','b44c','b44d',
      'b46a','b46b','b46c','b46d','b46e']
ALL=HOST+FORKS
snap={h:collections.Counter() for h in ALL};tot=collections.Counter();rng=random.Random(5481)
for i in range(3000):
    G=V.Game(story)
    def hk(g,nid,nd):
        if nid in snap:
            tot[nid]+=1
            for f in g.flags: snap[nid][f]+=1
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
out={}
for h in ALL:
    n=tot[h] or 1
    used={c['if'].get('flag') for c in (nodes.get(h,{}).get('choices') or []) if c.get('if')}
    used|={c['if'].get('notFlag') for c in (nodes.get(h,{}).get('choices') or []) if c.get('if')}
    cands=[(f,round(v/n,3)) for f,v in snap[h].items() if .06<=v/n<=.94 and f in mp and f not in used]
    cands.sort(key=lambda t:t[1])
    out[h]={'reach':tot[h],'nxt':(nodes.get(h) or {}).get('n'),'cands':cands}
    print(h,'到',tot[h],'→',out[h]['nxt'],'候选',len(cands),'|',' '.join(f'{f}:{c}' for f,c in cands[:8]))
json.dump(out,open('_tmp/p548_cands.json','w',encoding='utf-8'),ensure_ascii=False)
