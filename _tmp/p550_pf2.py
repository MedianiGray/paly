import sys,random,collections
sys.path.insert(0,'tools');import verify as V
story=V.load();rng=random.Random(5504)
rec=[]
for i in range(6000):
    G=V.Game(story);cur={}
    def hk(g,nid,nd):
        if nid=='f_chi': cur['focus']=g.focus; cur['flags']=set(g.flags)
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
    if 'focus' in cur: rec.append(cur)
def pf(focus, flags):
    sub=[r for r in rec if r['focus']==focus]
    hit=sum(1 for r in sub if all(f in r['flags'] for f in flags))
    return round(hit/len(sub),3), len(sub), hit
print('bailing choose_Sacrifice&read_stroke', pf('bailing',['choose_Sacrifice','read_stroke']))
print('bailing read_stroke', pf('bailing',['read_stroke']))
print('wuzi deduce_bad_w5', pf('wuzi',['deduce_bad_w5']))
print('xiaoman ask_night_water&seat_pillar', pf('xiaoman',['ask_night_water','seat_pillar']))
print('xiaoman ask_night_water', pf('xiaoman',['ask_night_water']))
print('xiaoman seat_pillar', pf('xiaoman',['seat_pillar']))
print('all id_cap&legalPlan', round(sum(1 for r in rec if {'id_cap','legalPlan'}<=r['flags'])/len(rec),3))
