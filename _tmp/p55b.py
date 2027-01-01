import json,pathlib
R=pathlib.Path('/home/user/Doubao/chats/38462949388107522/心渊密钥')
N={
 ('story.part2.json','x2g','x2d'):{"ch":"第四章 · 命运观测者","bg":"store","sp":"旁白","place":"store",
  "t":"面包架上的价签是她自己写的，用刀裁成一条一条，插在塑料夹里。\n"
      "她把今天的价签换下来，数一遍：十九个，两个被涂改过，涂改的地方用黑笔盖住原价，旁边写新价，新价比原价低两块。\n"
      "「降价的要写清楚为什么。」她说，「不然客人以为快过期了。」她在两个价签背面各写了一个字：「临」。\n"
      "换完她把旧价签收进抽屉，不扔。抽屉里已经攒了一叠，边缘对齐，用橡皮筋捆着。",
  "obs":"旧价签不扔、涂改要盖死——她做事的方式是先让痕迹可控，再让它可见。"},
 ('story.part2.json','x3h','x3b'):{"ch":"第四章 · 命运观测者","bg":"store","sp":"旁白","place":"store",
  "t":"她把糖纸一张一张摊在收银台上，摊平，用指甲压折痕。\n"
      "她数：四十二张。其中十七张画过星图，十一张写过字，剩下十四张是空的。「空的我留着。」她说，「画过的就不能给人了。」\n"
      "画过的那十七张她按星图的样子分了类：三张是同一颗星，五张是同一条轨，九张看不出画的是什么。她把看不出那九张挑出来，单独叠着。\n"
      "叠的时候她把有画的那面朝里，空的那面朝外。",
  "obs":"她连糖纸都分类到「画得出来／画不出来」——画不出来的那些，才是她不敢给人看的。"},
 ('story.part2.json','x6h','x6d'):{"ch":"第四章 · 命运观测者","bg":"store","sp":"旁白","place":"store",
  "t":"关店前她擦柜台，抹布是旧的，边角磨出毛。她擦三遍：第一遍带水，第二遍干擦，第三遍只用指腹抹一遍。\n"
      "她数柜台上留下的痕：四道，都是纸划的，最浅那道是今天新添的。新添那道的方向跟别的不同，是从里往外划的——有人把纸往自己这边拖过。\n"
      "「今天有人在这儿写过东西。」她说完把抹布翻了个面，用干净那边把那道痕擦了两次，没擦掉，就停了。\n"
      "她把抹布搭在水池边，搭成一条，不团着。",
  "obs":"她先看痕的方向再猜动作——她读的是纸的动线，不是纸上的字。"},
 ('story.part1.json','z2g','z2b'):{"ch":"间章 · 对峙（三号监察室）","bg":"office","sp":"旁白","place":"review",
  "t":"监察室的钟比走廊那只慢两分钟，两只钟都挂在同一面墙上，指针差着两格。白泠对了一次表，用手机上的时间。\n"
      "她数：墙上一只、桌上台历一只、手机一只，三个时间读数里有两个一致，慢的那只是墙上的。\n"
      "「这只钟慢了两年。」她说，「没人调。」她在记录本上写了一行：「本室时钟慢 2 分钟，与走廊钟不同步」，写完把时间戳盖在旁边。\n"
      "盖章的时候她压了两下，第一下轻，第二下重。",
  "obs":"她把钟差写进记录——在她这里，时间不准也是要留档的事实。"},
}
files={fn:json.loads((R/'src'/fn).read_text(encoding='utf-8')) for fn in ('story.part1.json','story.part2.json')}
for (fn,nid,after),nd in N.items():
    d=files[fn]; nodes=d['nodes']; tgt=nodes[after]['n']
    assert nid not in nodes and nodes[after].get('n') and not nodes[after].get('choices'), (nid,after)
    node=dict(nd); node['n']=tgt; nodes[nid]=node; nodes[after]['n']=nid
for fn,d in files.items(): (R/'src'/fn).write_text(json.dumps(d,ensure_ascii=False,indent=1),encoding='utf-8')
print('再补 4 节点')
