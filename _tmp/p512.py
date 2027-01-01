# -*- coding: utf-8 -*-
import json, io
files=['src/story.part1.json','src/story.part2.json']
data={f:json.load(open(f,encoding='utf-8')) for f in files}
def where(nid):
    for f in files:
        if nid in data[f]['nodes']: return f
    raise KeyError(nid)

mv1={
 "ch":"第二章 · 赤金牢笼","bg":"vault","sp":"旁白","place":"vault",
 "t":"结算第二页压在算盘底下，退回的两亿一按凭证编号排，编到 04 就断了——第五张不在。\n账房先生数了三遍，三遍都是同一个数，他还是数了第四遍，数完把算盘往回推了一格。\n明焰把断号那张的存根抽出来看，看了一眼就放回去：「这张在我办公室，不在库里。」\n她按指纹，机器读了两秒才亮，第二秒的时候她把手抬起来又按下去。",
 "obs":"凭证从 01 排到 04 就断——两个人在同一间屋里各算一遍，是为了谁也不替谁担这个断号。",
 "cross":{"a":"mingyan","b":"wuzi","min":1,"w":["person:wuzi"],
   "t":"雾子那边也有一扇要两个人才开得开的门：枪库三道锁，插销、挂锁、横杠，缺一道她就站在门口等人。一个把钱的门分成指纹和匙齿，一个把枪的门分成三道插销——同一代人学的同一件事：不让任何一个人能单独进自己那扇门。"},
 "n":"m7b"}

wv2={
 "ch":"第三章 · 谎花绽放","bg":"archive","sp":"旁白","place":"archive",
 "t":"通行证第二次插进去，绿灯亮了两秒才弹出来，弹出的声音比第一次闷。\n她把登记本翻到 JC- 那一行，空号后面的借阅栏和归还栏都填着时间，只是没有编号——填的人先写了时间，编号留到最后，最后忘了。\n她数这一页剩下的空格：四个，四个都空着借阅人，只有时间。她把笔帽扣上，扣了两下才响。",
 "obs":"四行只有时间没有编号——档案室的账记的是「什么时候动过」，不是「谁动过」。",
 "cross":{"a":"wuzi","b":"xiaoman","min":1,"w":["person:xiaoman"],
   "t":"小满那边也有一本只涂一半的册子：名字涂掉，姓留着，涂到最后一笔力道会轻。一个在登记本上把两行划整格，一个在预言册上把名涂成灰——两个人都只让纸看不见，人还在。"},
 "n":"w6b"}

nv1={
 "ch":"第三章 · 谎花绽放","bg":"noodle","sp":"旁白","place":"noodle",
 "t":"碗收走的时候老板用抹布把桌角抹了两遍，第二遍抹的是同一块地方。\n赊账纸他没再拿出来，只把铁盒盖扣上，扣之前把零钱按面值码了一遍：一块的十一枚，五毛的四枚，最上面压着一枚发绿的。\n「她欠的三碗，昨天划掉一碗。」他说话的时候在看门外，「我说不用还，她说要还。」\n灶上的水又开了，他没去关，让它在锅里滚。",
 "obs":"十一枚一块、四枚五毛——他数零钱的方式跟记账一样：先码小面值，把不值钱的先数清楚。",
 "cross":{"a":"wuzi","b":"xiaoman","min":3,"w":["person:xiaoman"],
   "t":"小满的记账本上有过一笔「他来过三次」，写在她自己那页，没跟别人的账混。一个把欠写成三碗再一碗碗划，一个把来过写成次数——两个人都把人情记成账，谁也不肯先开口要。"},
 "n":"k1"}

for host,node in (('m7a',mv1),('w6a',wv2),('vx5',nv1)):
    f=where(host); tgt=data[f]['nodes'][host]['n']; assert tgt
    nid={'m7a':'mv1','w6a':'wv2','vx5':'nv1'}[host]
    assert nid not in data[f]['nodes']
    data[f]['nodes'][host]['n']=nid
    data[f]['nodes'][nid]=node
    print('插入',host,'->',nid,'->',tgt)

for f in files:
    with io.open(f,'w',encoding='utf-8') as fp:
        json.dump(data[f],fp,ensure_ascii=False,indent=1); fp.write('\n')
