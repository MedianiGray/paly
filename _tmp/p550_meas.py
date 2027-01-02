import sys,random,collections,json
sys.path.insert(0,'tools');import verify as V
story=V.load();nodes=story['nodes']
SEC=['b45a','b45b','b45c','b45d','b45e','b45f','b45g','b45h',
     'b47a','b47b','b47c','b47d','b47e','b47f','b47g','b47h','b47i',
     'b49a','b49b','b49c','b49d','b49e','b49f','b49g','b49h','b49i','b49j','b49k']
vis=collections.Counter();atend=collections.Counter();fl_end=collections.Counter()
rng=random.Random(5501)
N=6000
for i in range(N):
    G=V.Game(story)
    def hk(g,nid,nd):
        if nid in SEC: vis[nid]+=1
        if nid=='f_chi':
            atend[nid]+=1
            for f in g.flags: fl_end[f]+=1
    G.on_node=hk
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
print('到达 f_chi', atend['f_chi'], '/', N)
print('各节到达率', {k: round(vis[k]/N,3) for k in SEC})
top=[(f,round(c/N,3)) for f,c in fl_end.most_common(40)]
print('结局处常见旗标', top)
json.dump({'vis':{k:round(v/N,3) for k,v in vis.items()},'flags':top},open('_tmp/p550_meas.json','w',encoding='utf-8'),ensure_ascii=False)
