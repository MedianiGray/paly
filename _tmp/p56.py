import json,pathlib
R=pathlib.Path('.')
N={
 ('src/story.part1.json','c3g','c3b'):{
  "ch":"第一章 · 滴速与毫升","bg":"med","sp":"旁白","place":"med",
  "t":"输液架换了新的，新的那支刻度比旧的多两格。白泠把袋子挂上去，看了三秒滴壶。\n"
      "她数滴：二十三滴，比标准慢三滴。「不是血管细，」她说，「是管子在衣服上压过，折了一道。」她顺着管子摸下去，摸到折痕的位置，把管子捋直。\n"
      "「压过的地方会慢，慢的地方会凝。」她把滴速调回二十五滴，然后把调节轮拍了半圈，确认它不再自己往回滑。\n"
      "她在床尾卡上写了时间，写「滴速复调」，写完在旁边补了两个数字：二十三、二十五。",
  "obs":"她数的不是滴，是「哪一段被压过」——管子上的折痕在她这儿就是病因。",
  "choices":[
   {"t":"把她捋管子那一下学到手，自己捏着管子看折痕","n":"c3c",
    "e":{"bailing":{"trust":1},"flags":["learn_tube"]},
    "hint":"「手心别贴上去。」她说，「贴上去就看不见折了。」"},
   {"t":"直接问她：这种慢，最后会落到谁身上","if":{"flag":"brave"},"lock":"需要序章里先冲进走廊的胆子",
    "n":"c3c","e":{"bailing":{"trust":1,"guard":1},"flags":["ask_who"]},
    "hint":"「落到签字的人身上。」她说，「签了字，慢就是你的。」"}]},
 ('src/story.part1.json','m4g','m4'):{
  "ch":"第二章 · 钱的流向","bg":"forge","sp":"旁白","place":"forge",
  "t":"明焰把三张水票摊在铁砧上，纸边压着两颗螺母，怕风。\n"
      "她数票面：一张十块、两张十七块五，合计四十五。她说这钱不是水，是一条线，从井口一直通到上面那层人的杯子里。\n"
      "「一张票换一桶。」她说，「桶漏了不补，票不退。」她把最旧那张对着光，看水印里那道糊了的水波纹，说这一批印得浅，说明印厂的墨省了。\n"
      "她把三张票按新旧叠好，旧的压最下，然后用手掌把整叠压平。",
  "obs":"她数的不是钱，是这条线上每一环各拿多少——票面浅一分，就有人少喝一桶。",
  "choices":[
   {"t":"问她那张最旧的票为什么留着","n":"m4b",
    "e":{"mingyan":{"trust":1},"flags":["keep_old_ticket"]},
    "hint":"「留着，是因为上面写着退票的规矩。」她说，「规矩写在票上，票烧了规矩就没了。」"},
   {"t":"拿过票，把水波纹那面对着自己看","if":{"flag":"calm"},"lock":"需要序章里先关阀再救人的那份稳",
    "n":"m4b","e":{"mingyan":{"trust":1,"desire":1},"flags":["read_watermark"]},
    "hint":"「你看得出来，」她说，「那就别只看一张。」"}]},
 ('src/story.part2.json','w4g','w4a'):{
  "ch":"第三章 · 规矩与余量","bg":"base","sp":"旁白","place":"base",
  "t":"换岗表贴在弹药柜侧面，纸角被胶带压了两层。雾子拿指甲把第二层胶带挑了挑，没挑开。\n"
      "她数格子：二十四格，二十格签了名，四格画着圈。圈的四个都是同一班。「这四格是空的，」她说，「不是没人，是没人敢签。」\n"
      "她把笔帽咬在嘴里，替那四格写上名字，写完在名字后面加了个点——点比字小，是她自己的记号。\n"
      "「余量留一格。」她说，「写满了，下一班就没地方落笔。」",
  "obs":"她替人签名还要留一格空——规矩在她手里不是填满，是留出下一次的余地。",
  "choices":[
   {"t":"问她那四格为什么没人敢签","n":"w4b",
    "e":{"wuzi":{"trust":1},"flags":["ask_blank_rows"]},
    "hint":"「因为签了就要去。」她说，「去了不一定回。」"},
   {"t":"指她咬笔帽的习惯，问她是不是紧张","if":{"flag":"noticeWound"},"lock":"需要先看到她腰侧那道伤",
    "n":"w4b","e":{"wuzi":{"trust":1,"desire":1},"flags":["saw_bite"]},
    "hint":"她把笔帽吐出来：「不是紧张。是手会抖，咬着就不抖。」"}]},
 ('src/story.part2.json','x3m','x3d'):{
  "ch":"第四章 · 命运观测者","bg":"store","sp":"旁白","place":"store",
  "t":"她把压平的纸一张一张翻过来，背面朝上，像发牌。\n"
      "她数：三十三张，其中七张背面也写过字，字被水洇开，只剩下笔画的底。「写过字的纸不能给客人。」她说，「客人会读。」\n"
      "她把那七张单独叠着，叠的时候按洇开的深浅排，浅的在上。「浅的能看清一点。」她说，「能看清，就得我自己留着。」\n"
      "最后她把整叠纸抽出来，掐齐，用剪刀把毛边剪掉，剪得比原来短两毫米。",
  "obs":"她把「会被读到」的纸全部扣下——她怕的不是浪费，是别人顺着字往回找。",
  "choices":[
   {"t":"问她剪掉那两毫米是为什么","n":"x3f",
    "e":{"xiaoman":{"trust":1},"flags":["ask_trim"]},
    "hint":"「边不齐，抽出来会带出下面那张。」她说，「带出来一张，就等于给人看了一张。」"},
   {"t":"学她的办法，把那七张按深浅重排一遍","if":{"flagsCount":{"flags":["xiao_read_as_data","sugar"],"min":1}},
    "lock":"需要先在小满这儿留下过一次「读得懂」的记录",
    "n":"x3f","e":{"xiaoman":{"trust":1,"desire":1},"flags":["sorted_by_stain"]},
    "hint":"她看了一会儿：「你排得比我快。」然后把剪刀递给你。"}]},
 ('src/story.part2.json','g3g','g3y'):{
  "ch":"第五章 · 层与门缝","bg":"corridor","sp":"旁白","place":"corridor",
  "t":"第三层的检修口开着，盖板靠墙立着，门缝里透出一条光，宽度不到两指。\n"
      "她数门缝：三处，两处是直的，一处是斜的。斜的那处是被撬过的痕迹，边上漆掉了一小块。\n"
      "「斜的这道不是门缝，」明焰说，「是有人把盖板压回去的时候压歪了。」她伸手把盖板往上提了半厘米，再放下，缝就直了。\n"
      "她把手指贴在缝口上停了一会儿，说风是从底下上来的，不是从外面进来的。",
  "obs":"她量的不是缝有多宽，是「这道缝是谁的手留下的」——直的是装配，斜的是人。",
  "choices":[
   {"t":"跟着她把手指也贴在缝口","n":"g3b",
    "e":{"mingyan":{"trust":1},"flags":["felt_draft"]},
    "hint":"风是温的。「底下有人。」她说，「活的那种温。」"},
   {"t":"指出斜缝那道漆掉的形状，问她认不认得是谁撬的","if":{"flagsCount":{"flags":["g_ok_b","g_ok_m","g_ok_w","g_ok_x"],"min":2}},
    "lock":"需要回廊里至少两层已经共鸣",
    "n":"g3b","e":{"mingyan":{"trust":1,"guard":1},"flags":["knows_pry"]},
    "hint":"「认得。」她说，「他撬门的时候习惯从下往上，所以漆掉在下沿。」"}]},
}
files={fn:json.loads(pathlib.Path(fn).read_text(encoding='utf-8')) for fn in ('src/story.part1.json','src/story.part2.json')}
for (fn,nid,after),nd in N.items():
    nodes=files[fn]['nodes']; tgt=nodes[after]['n']
    assert nid not in nodes and tgt and not nodes[after].get('choices') and not nodes[after].get('rules'),(nid,after)
    node=dict(nd); node['n']=tgt; nodes[nid]=node; nodes[after]['n']=nid
for fn,d in files.items(): pathlib.Path(fn).write_text(json.dumps(d,ensure_ascii=False,indent=1),encoding='utf-8')
print('P5-6：五个条件岔口入链')
