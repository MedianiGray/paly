# -*- coding: utf-8 -*-
import json, io
files=['src/story.part1.json','src/story.part2.json']
data={f:json.load(open(f,encoding='utf-8')) for f in files}
def where(nid):
    for f in files:
        if nid in data[f]['nodes']: return f
    raise KeyError(nid)

w9m={
 "ch":"第三章 · 谎花绽放","bg":"base","sp":"旁白","type":"minigame","game":"wire","title":"配线",
 "t":"通讯器背面那排端子松了两只，她把后盖翻过来搁在膝上，四只端子按编号排：01 到 04，颜色各不一样。\n「线不许乱。」她说，「乱了自己找一天。」她把跳线递过来，四根，长短一样，两头都是一样的针。\n板上只剩四个空位，右排没有编号，只有颜色。她的规矩只有一句：什么颜色的端子，接什么颜色的孔。",
 "win":{"flags":["wireOk"]},
 "lose":{"flags":["wireBad"]},
 "n":"w1g",
 "obs":"四只端子、四根跳线、两个颜色对不上就断线——她训练别人的方式跟训练自己一样：不看懂，就重接。"}

z9m={
 "ch":"间章 · 对峙（三号监察室）","bg":"review","sp":"旁白","type":"minigame","game":"ledger","title":"对账",
 "t":"核对台上摊着本月耗材结算单，五行，每行三个数：数量、单价、小计。台灯只照半张纸，另一半在阴影里。\n值班的人走之前说了一句：「账对不上就先别交。」他说话时手指头在那五行的第三行停了一下，又收回去。\n你把纸往灯下拖了半寸。数量乘单价，等于小计——五行里只有一行乘不上。",
 "win":{"flags":["ledgerOk"]},
 "lose":{"flags":["ledgerBad"]},
 "n":"z4z",
 "obs":"五行账、三个数一行、只有一行乘不上——核对这件事的力气不在算，在肯不肯把每一行都重新乘一遍。"}

# 配线接在 vx6b（军械间二周目）之后，回原链 w1g
f=where('vx6b'); assert data[f]['nodes']['vx6b']['n']=='w1g'
data[f]['nodes']['vx6b']['n']='w9m'; data[f]['nodes']['w9m']=w9m
# 对账接在 z4a 之后，回原链 z4z
f=where('z4a'); assert data[f]['nodes']['z4a']['n']=='z4z'
data[f]['nodes']['z4a']['n']='z9m'; data[f]['nodes']['z9m']=z9m

for f in files:
    with io.open(f,'w',encoding='utf-8') as fp:
        json.dump(data[f],fp,ensure_ascii=False,indent=1); fp.write('\n')
print('插入 w9m / z9m')
