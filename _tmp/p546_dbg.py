import sys,random,traceback
sys.path.insert(0,'tools');import verify as V
story=V.load();G=V.Game(story)
seen=[]
def hk(g,nid,nd):
    if nid=='p_save':
        seen.append((sorted(k for k,v in g.flags.items() if v), type(g.flags)))
G.on_node=hk
try: G.play(V.RandomPicker(random.Random(1)))
except Exception: traceback.print_exc()
print(len(seen), seen[:1])
