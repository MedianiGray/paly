import sys,random,json
sys.path.insert(0,'tools');import verify as V
story=V.load()
HOST={'b44e':'cx1','b44a':'m4c2','b44f':'z4c','b44b':'x1c','b44c':'g2y','b44d':'t7'}
C={
'b44e':[{'flag':'id_sci'},{'flagsAll':['id_cap','askPower']},{'flagsCount':{'flags':['ask_who','tighten_watch','read_stroke'],'min':2}},
        {'notFlag':'metWuzi'},{'flag':'legalPlan'},{'flagsAll':['scarSeen','sawChart']}],
'b44a':[{'flag':'ledgerOk'},{'flagsAll':['ask_coin','starMapWon']},{'flagsCount':{'flags':['p11_qwake_0','p11_qmed_0','id_sci'],'min':2}},
        {'notFlag':'bidWar'},{'flag':'coverBailing'},{'flagsCount':{'flags':['sawTank','sawLog','sawStar'],'min':2}}],
'b44f':[{'flag':'sawLog'},{'flagsAll':['id_cap','askPower']},{'flagsCount':{'flags':['p11_qwake_1','p11_qc5_0','p11_qmed_1'],'min':2}},
        {'notFlag':'metWuzi'},{'flag':'wound_b5'},{'flagsCount':{'flags':['askRisk','p11_qc5_2','p11_qz2_1'],'min':2}}],
'b44b':[{'flag':'investigate'},{'flagsAll':['acceptWuzi','ask_photo']},{'flagsCount':{'flags':['deduce_ok_w5','deduce_ok_m6','deduce_ok_x6'],'min':2}},
        {'notFlag':'brave'},{'flag':'ask_blank_rows'},{'notFlag':'acceptWuzi'}],
'b44c':[{'flag':'ask_pliers'},{'flagsAll':['knowCount','cover_light']},{'flagsCount':{'flags':['trustWuzi','calcChamber','ledgerOk'],'min':2}},
        {'notFlag':'calm'},{'flag':'investigate'},{'flagsAll':['ask_coin','ledgerOk']}],
'b44d':[{'flag':'knows_pry'},{'flagsAll':['felt_draft','knowCount']},{'flagsCount':{'flags':['ask_pliers','investigate','calcChamber'],'min':2}},
        {'notFlag':'brave'},{'flag':'sharePower'},{'flagsAll':['noticeWound','scarSeen']}],
# 老叉与新叉各补一道
'qc9':[{'flag':'p11_qc5_0'},{'flagsAll':['calm','scarSeen']}],
'b5x':[{'flag':'id_mer'},{'flagsCount':{'flags':['ask_urgent','sawChart','scarSeen'],'min':2}}],
'qk2':[{'flag':'legalPlan'},{'flag':'p11_qc5_2'}],
'qw2a':[{'flag':'coverBailing'},{'flag':'wound_b5'}],
'qk4':[{'flag':'reportBailing'}],
'r_store':[{'flag':'askPower'},{'flag':'metWuzi'}],
'x2r':[{'flag':'id_cap'},{'flag':'brave'}],
'qz4b':[{'flag':'id_sci'}],
'qz5':[{'flag':'askRisk'}],
'b38x':[{'flagsAll':['sawTank','mark_volume']},{'flag':'p11_qmed_0'}],
'b40a':[{'flag':'ask_who'}],
'b40b':[{'flag':'tighten_watch'}],
'b40c':[{'flag':'read_stroke'}],
'b40d':[{'flag':'p11_qc3_1'}],
'b42a':[{'flag':'id_mer'}],
'b42b':[{'flag':'sawTank'}],
'b42c':[{'flag':'sawLog'}],
'b42d':[{'flag':'id_sci'}],
}
hit={f:[0]*len(C[f]) for f in C};arr={f:0 for f in C}
rng=random.Random(5444)
for t in range(12000):
    G=V.Game(story)
    def h(g,nid,nd):
        key={v:k for k,v in HOST.items()}.get(nid,nid)
        if key in C:
            arr[key]+=1
            for i,c in enumerate(C[key]):
                if g.cond(c): hit[key][i]+=1
    G.on_node=h
    try: G.play(V.RandomPicker(rng))
    except Exception: pass
bad=[]
for f in C:
    for i,c in enumerate(C[f]):
        r=hit[f][i]/max(1,arr[f])
        tag='OK ' if 0.05<=r<=0.95 else 'BAD'
        if tag=='BAD':bad.append((f,i,round(r,3)))
        print(f'{tag} {f}#{i} {r:.3f} {json.dumps(c,ensure_ascii=False)}')
print('到达',{f:arr[f] for f in C})
print('BAD',bad)
