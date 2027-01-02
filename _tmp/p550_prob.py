import sys,random,collections,json
sys.path.insert(0,'tools');import verify as V
story=V.load()
rec=[];rng=random.Random(5502);N=8000
for i in range(N):
    G=V.Game(story);cur={}
    def hk(g,nid,nd):
        if nid=='f_chi':
            cur['focus']=g.focus; cur['flags']=set(g.flags); cur['trust']=dict(g.chars or {})
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
    if 'focus' in cur: rec.append(cur)
print('f_chi 样本', len(rec))
fc=collections.Counter(r['focus'] for r in rec)
print('focus 分布', fc)
def p(fn): return round(sum(1 for r in rec if fn(r))/len(rec),3)
cands={
 'A flagsAll id_cap+legalPlan': lambda r: {'id_cap','legalPlan'}<=r['flags'],
 'B focus bailing + choose_Sacrifice': lambda r: r['focus']=='bailing' and 'choose_Sacrifice' in r['flags'],
 'C focus wuzi + deduce_bad_w5': lambda r: r['focus']=='wuzi' and 'deduce_bad_w5' in r['flags'],
 'D focus xiaoman + ask_night_water': lambda r: r['focus']=='xiaoman' and 'ask_night_water' in r['flags'],
 'E focus bailing + choose_Sacrifice + id_cap': lambda r: r['focus']=='bailing' and 'choose_Sacrifice' in r['flags'] and 'id_cap' in r['flags'],
 'F flagsCount betray>=1': lambda r: len({'betray_b','betray_m','betray_w','betray_x'} & r['flags'])>=1,
 'G focus mingyan + id_cap': lambda r: r['focus']=='mingyan' and 'id_cap' in r['flags'],
}
for k,fn in cands.items(): print(k, p(fn))
