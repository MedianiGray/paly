# -*- coding: utf-8 -*-
import json, pathlib
P1=pathlib.Path('src/story.part1.json'); P2=pathlib.Path('src/story.part2.json')
d1=json.loads(P1.read_text(encoding='utf-8')); d2=json.loads(P2.read_text(encoding='utf-8'))
N={**d1['nodes'],**d2['nodes']}
def put(k,node):
    if k in d1['nodes']: d1['nodes'][k]=node
    else: d2['nodes'][k]=node
HOST={'b41a':('cx13','m4c2'),'b41b':('vx7','m7b'),'b41c':('m6','m6a'),'b41d':('j29t','j29g'),'b41e':('g5x','g5a')}
for k,(h,b) in HOST.items():
    v=N[h]; assert v.get('n')==b and not v.get('choices'), (h,v.get('n'),bool(v.get('choices')))
SP='旁白'
S={}
S['b41a']=('b41a','cx13','第二章 · 钱的流向',
 '成交单在她手里过了一遍，红笔在四个数上各点一下：落槌价、佣金、税、实付。\n四行对齐，末位齐得像拿尺子量过；实付那行先写了九千四百万，又划掉，改成九千零八十七万二千。\n对面那台 AI 的报价牌收得比人慢两秒。你数的是这两秒里，账房先生动了几笔。',
 '二章的尺子是钱的流向：四个数、两道横、两秒的慢——钱怎么走，看的是谁的手先动。',
 {'event:broker_07':1,'event:tax_3pct':1,'event:paid_9400_crossed':1,'event:paid_9087w':1,
  'event:strike_2_dashes':1,'event:bidder_plus5_x4':1,'event:ai_2s_late':1,'event:stamp_date_blank':1,
  'event:clip_on_3rd_digit':1,'event:receipt_7_lines':1},
 [{'w':['event:father_ledger'],'t':'你想起父亲那本账：也是四行对齐，只是他的佣金那行永远空着。'},
  {'w':['event:ledger_copy'],'t':'抄件上那两道横压得更紧，抄的人知道划掉的数还能被照出来。'}])
S['b41b']=('b41b','vx7','第二章 · 钱的流向',
 '旧账翻在最后一条那页。2019 那一年的字比前面都小，最后一条被改过：原来的「二百七十万」描成「一百七十万」，描的笔画压着原字。\n页角折过又压平，压得不彻底。\n清单上三样东西写得挤：钥匙一把、账一本、人一个——「人一个」被划掉又重写，重写的那遍墨更浓。',
 '二章的第二把尺子：改过的数、折过的角、重写的字——钱在纸上留的痕，比在账上留的深。',
 {'event:ledger_last_2019':1,'event:entry_overwrite_270':1,'event:key_1':1,'event:book_1':1,'event:person_1_rewritten':1,
  'event:margin_pencil_calc':1,'event:ink_through_page':1,'event:corner_fold_flattened':1,'event:sign_stroke_double':1},
 [{'w':['event:trust_3pct2'],'t':'三厘二、一年一结、走了九年——那笔数是干净的，干净到没人愿意再提。'},
  {'w':['event:fee_12_monthly'],'t':'十二笔同额的咨询费，收款方空着；跟这本旧账一样，空的那栏才是要紧的。'}])
S['b41c']=('b41c','m6','第二章 · 钱的流向',
 '西门的货栈只开了一扇门。九千万压在这批货上，货没动，封条动过。\n托盘十二个，四排三列；木箱上的模板字刷得歪，「第柒」的柒少了一点。\n地磅的读数牌停在 4 780 公斤，比清单少了三百二十——少的那三百二十，正好是一箱的量。',
 '二章的第三把尺子：货没动，封条动了——钱的流向和货的流向不是一条线。',
 {'event:goods_sheet_3':1,'event:pallet_12':1,'event:crate_stencil_7':1,'event:scale_4780':1,'event:seal_2_torn':1,
  'event:lock_new':1,'event:oil_drip_3':1,'event:gate_no_7':1,'event:short_320':1},
 [{'w':['event:trust_9yr'],'t':'走了九年的那笔信托，也是从"货没动"开始说的。'},
  {'w':['event:receivable_fingerprint'],'t':'应收那栏的指印还在，跟这扇门上的手印一样，都按在关不严的地方。'}])
S['b41d']=('b41d','j29t','第五章 · 层与门缝',
 '竖井往下十一层，每一层的层高都写在同一根钢筋上：粉笔一道一道，最下面那道离地面两尺九。\n层与层之间的缝三指宽，缝里塞着旧水泥；有一层的缝被新水泥抹过，抹到一米二就停手。\n你把手伸进那道缝，指尖够不到底——够不到，说明这层不是最后一层。',
 '五章的尺子是层与门缝：数层高、量缝宽、看谁抹到一半就停手——停手的地方就是有人下过的地方。',
 {'event:layer_11':1,'event:gap_3_fingers':1,'event:step_29cm':1,'event:paint_stop_120':1,'event:bolt_4':1,
  'event:plate_2mm':1,'event:dust_line':1,'event:seep_water':1,'event:lamp_26_9':1,'event:seam_depth_unreached':1},
 [{'w':['event:tunnel_rung_14'],'t':'隧道那份数是十四根踏杆，间距一尺一寸——层高两尺九，跟这一层对得上。'},
  {'w':['event:roof_tank_rung'],'t':'水箱那边十一级，只有第八级磨亮；这里十一层，磨亮的是第几层，看不出来。'}])
S['b41e']=('b41e','g5x','第五章 · 层与门缝',
 '门缝两毫米，光从缝里进来，落在地上是一条断掉的线——断的地方正好对应门后那一格地面。\n封条三层，最外面那层是新的，胶带接头短了两指；合页上过油，油只上在上面那一片。\n锁孔里有毛刺，新配的钥匙；门槛磨掉一厘米，磨的位置偏左——偏左，说明开门的人习惯用左手。',
 '五章的第二把尺子：门缝、封条、合页、门槛——门不会说话，磨痕会。',
 {'event:seam_2mm':1,'event:seal_3_layers':1,'event:tape_join_short_2':1,'event:hinge_oil_top':1,'event:knob_wear_left':1,
  'event:keyhole_burr':1,'event:threshold_1cm':1,'event:footprint_half':1,'event:doorcard_blank':1},
 [{'w':['event:tunnel_cover_seam'],'t':'井口铁板的缝三指，跟这道两毫米的门缝不是一回事：一个漏人，一个漏光。'},
  {'w':['event:tunnel_floor_seam'],'t':'地面那道宽缝对得上这条断线——缝和线一起看，才知道门后那一格是不是空的。'}])
for k,(nid,host,ch,t,obs,ws,wt) in S.items():
    h=d1['nodes'].get(host) or d2['nodes'].get(host)
    put(nid,{'ch':ch,'bg':h.get('bg'),'sp':SP,'t':t,'obs':obs,'wset':ws,'wtext':wt,'n':HOST[k][1]})
    h['n']=nid
P1.write_text(json.dumps(d1,ensure_ascii=False,indent=1),encoding='utf-8')
P2.write_text(json.dumps(d2,ensure_ascii=False,indent=1),encoding='utf-8')
print('五节落好',{k:len(S[k][5]) for k in S})
