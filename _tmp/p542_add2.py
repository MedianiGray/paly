import json,pathlib
P1=pathlib.Path('src/story.part1.json');P2=pathlib.Path('src/story.part2.json')
d1=json.loads(P1.read_text(encoding='utf-8'));d2=json.loads(P2.read_text(encoding='utf-8'))
N={**d1['nodes'],**d2['nodes']}
for f,t,lock,cif in [('qc9','稳住过，也看过那张图','稳住过、看过图，差一样',{'flagsAll':['calm','sawChart']}),
                     ('b38x','名字、账、硬币，凑两条，才敢把三份数摊在一级上','名字、账、硬币，凑不满两条',{'flagsCount':{'flags':['knowX','ledgerOk','ask_coin'],'min':2}})]:
    v=N[f]; tg=[c.get('n') for c in v['choices'] if c.get('n')][0]
    assert all(c.get('t')!=t for c in v['choices'])
    v['choices'].append({'t':t,'if':cif,'lock':lock,'n':tg})
P1.write_text(json.dumps(d1,ensure_ascii=False,indent=1),encoding='utf-8')
P2.write_text(json.dumps(d2,ensure_ascii=False,indent=1),encoding='utf-8')
