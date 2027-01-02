import sys,random,collections,json
sys.path.insert(0,'tools');import verify as V
story=V.load();nodes=story['nodes']
vis=collections.Counter();rng=random.Random(5491)
for i in range(2000):
    G=V.Game(story)
    def hk(g,nid,nd): vis[nid]+=1
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
# 已被前两轮占用的宿主
used={'p_lift','c3','m5b','k1','z2b','x6c','g3m','t8',
      'p_badge','c1b','m4b','k8','z1b','x3f','g4m','t2','f2a',
      'm4','z6','t9b','f2b','c2','k3'}
cand=[]
for nid,nd in nodes.items():
    if nid in used: continue
    if 'choices' in nd or 'game' in nd: continue
    nxt=nd.get('n')
    if not nxt or nxt not in nodes: continue
    if vis[nid]<2000: continue
    ch=(nd.get('ch') or '').split(' · ')[0]
    cand.append((ch,nid,nxt,len(nd.get('t') or '')))
bych=collections.defaultdict(list)
for c in cand: bych[c[0]].append(c)
for k in sorted(bych): print(k, len(bych[k]))
print('总候选', len(cand))
json.dump({'bych':{k:v for k,v in bych.items()}}, open('_tmp/p549_cands.json','w',encoding='utf-8'), ensure_ascii=False)
for k in sorted(bych):
    print('·',k, [(x[1],x[2]) for x in bych[k][:12]])
