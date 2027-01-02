import sys,random,collections
sys.path.insert(0,'tools');import verify as V
story=V.load()
W=['event:k43e_gap_3_fingers','event:k43e_layer_1','event:k43f_lead_2_loose','event:k43b_drip_60','event:k43d_black_2_layers','event:k43c_bond_300m']
snap=collections.defaultdict(lambda: collections.Counter());tot=collections.Counter()
rng=random.Random(547)
for i in range(1500):
    G=V.Game(story)
    def hk(g,nid,nd):
        if nid in ('g3m','t8'):
            tot[nid]+=1
            for k in W:
                if k in g.world: snap[nid][k]+=1
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
for nid in ('g3m','t8'):
    print(nid,tot[nid],{k.split(':')[1]:round(snap[nid][k]/max(tot[nid],1),2) for k in W})
