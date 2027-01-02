import json,pathlib
P1=pathlib.Path('src/story.part1.json'); P2=pathlib.Path('src/story.part2.json')
d1=json.loads(P1.read_text(encoding='utf-8')); d2=json.loads(P2.read_text(encoding='utf-8'))
N={**d1['nodes'],**d2['nodes']}
PLAIN={'b40a':('不问了，把手收回来，让她接着贴','c8b'),
 'b40b':('不问了，把字签下去','mv1'),
 'b40c':('什么都不问，坐着等她说下一句','ha1'),
 'b40d':('不核了，把便条折起来收进口袋','z6')}
for k,(t,nxt) in PLAIN.items():
    v=N[k]
    assert all(c.get('t')!=t for c in v['choices'])
    v['choices'].insert(0,{'t':t,'n':nxt})
    print(k,'补一条无条件出路',len(v['choices']))
P1.write_text(json.dumps(d1,ensure_ascii=False,indent=1),encoding='utf-8')
P2.write_text(json.dumps(d2,ensure_ascii=False,indent=1),encoding='utf-8')
