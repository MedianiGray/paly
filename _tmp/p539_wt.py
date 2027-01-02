# -*- coding: utf-8 -*-
"""把五节里"读自己刚写的键"的 wtext 改成读前文别人的键——不然 wset 在渲染前就写了，那几行永远亮着。"""
import json, pathlib
P1=pathlib.Path('src/story.part1.json'); P2=pathlib.Path('src/story.part2.json')
d1=json.loads(P1.read_text(encoding='utf-8')); d2=json.loads(P2.read_text(encoding='utf-8'))
N={**d1['nodes'],**d2['nodes']}
NEW={
'b39a':[{'w':['event:father_ledger'],'t':'你想起父亲那本账：也是一行一行写，写到最后给自己留一行空。'},
        {'w':['event:ledger_copy'],'t':'抄件上同一列字距更紧，抄的人写到第七行手开始抖。'}],
'b39b':[{'w':['event:chart_41_pages'],'t':'病房那四十一页也是这么对的：三瓶五百毫升，一支一支勾。'},
        {'w':['event:iv_edit_ml'],'t':'那张单子上滴速从 11 改成 14，改的人也没把原数涂干净——两毫升剩在瓶里，就是这个道理。'}],
'b39c':[{'w':['event:pot_crack_half'],'t':'她窗台上那盆的裂纹也是裂到一半：裂到这里，就是不肯再往下。'},
        {'w':['event:pot_leaf_37'],'t':'三十七片叶黄三片，她数得比谁都清楚——说谎的人，往往最会数别人的账。'}],
'b39d':[{'w':['event:papel_1cun2'],'t':'纸走一尺二就断，跟病历上那页撕走一半一样：断在半截的东西，最容易被当成完整。'}],
'b39e':[{'w':['event:chart_sign_short'],'t':'那张病历签名只签了姓，笔画断在第三下——停在半截的手，和这只抖着的手是同一种。'}],
}
for k,lines in NEW.items():
    d=d1 if k in d1['nodes'] else d2
    d['nodes'][k]['wtext']=lines
# b39d 原来读自己键的两行撤掉；b39e 同理
P1.write_text(json.dumps(d1,ensure_ascii=False,indent=1),encoding='utf-8')
P2.write_text(json.dumps(d2,ensure_ascii=False,indent=1),encoding='utf-8')
print('替换完成', {k:len(v) for k,v in NEW.items()})
