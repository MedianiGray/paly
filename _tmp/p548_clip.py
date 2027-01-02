import sys,random,collections,json,ast
sys.path.insert(0,'tools');import verify as V
story=V.load();nodes=story['nodes']
new=[]
for fk in ['b48a','b48b','b48c','b48d','b48e','b48f']:
    for c in nodes[fk]['choices']:
        if c.get('if'): new.append((fk,c['if'],c['t']))
cases=ast.literal_eval(open('_tmp/p548_cases.py',encoding='utf-8').read().split('=',1)[1].strip())
for c in cases:
    if not c[0].startswith('b48'): new.append((c[0],{'flag':c[1]},c[4]))
def test(cond,flags):
    if 'flag' in cond: return cond['flag'] in flags
    if 'notFlag' in cond: return cond['notFlag'] not in flags
    if 'flagsAll' in cond: return all(f in flags for f in cond['flagsAll'])
    if 'flagsCount' in cond:
        fc=cond['flagsCount']; return sum(1 for f in fc['flags'] if f in flags)>=fc.get('min',1)
    return False
need=collections.defaultdict(list)
for nid,cond,txt in new: need[nid].append((cond,txt))
rate=collections.defaultdict(list);rng=random.Random(5484)
for i in range(4000):
    G=V.Game(story)
    def hk(g,nid,nd):
        if nid in need:
            fl=set(g.flags)
            for cond,txt in need[nid]: rate[(nid,txt)].append((test(cond,fl),len(fl)))
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
bad=[]
for (n2,txt),v in rate.items():
    if not v: bad.append((0,n2,txt[:26],0)); continue
    f=sum(x[0] for x in v)/len(v)
    if not (0.05<=f<=0.95): bad.append((round(f,3),n2,txt[:26],len(v)))
print('门总数',len(rate),'越界',len(bad))
for b in sorted(bad): print(b)
json.dump({f'{k[0]}|{k[1]}':round(sum(x[0] for x in v)/len(v),3) for k,v in rate.items() if v},open('_tmp/p548_clip.json','w',encoding='utf-8'),ensure_ascii=False)
