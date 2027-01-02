import json,pathlib

SECT=[]

def sec(nid,ch,bg,sp,t,obs,wset,wtext,n,wreq=None,wfail=None,host=None):
    d={'ch':ch,'bg':bg,'sp':sp,'t':t,'obs':obs,'wset':wset,'wtext':wtext,'n':n}
    if wreq: d['wreq']=wreq; d['wfail']=wfail
    SECT.append((nid,d,host))

# 序章 · 物件数量
sec('b45a','序章 · 密钥觉醒','dark','旁白',
 '外套口袋里的东西，她一样一样掏出来，摆在电梯按钮台面上。\n你数：一枚硬币、两片药、一把钥匙、半张车票、一支笔、四团棉絮——六样，加一件外套本身，七件。\n硬币是 2019 年的，边上一处磕了口。钥匙没有齿，插不进任何一扇门。笔拧开看，墨只剩半管，笔尖歪了一点。\n车票是从中间撕的，撕口不齐，留着的那半张上有一个日期，还有一个被磨掉的站名。',
 '序章的尺子是物件数量：六样、七件、一枚、半张——数得出来的是他带的东西，数不出来的是谁替他收的。',
 {'event:k45a_pocket_6':1,'event:k45a_coin_2019':1,'event:k45a_pill_2':1,
  'event:k45a_key_blank':1,'event:k45a_ticket_half':1,'event:k45a_pen_half_ink':1,
  'event:k45a_tape_2_round':1,'event:k45a_lint_4':1,'event:k45a_nick_on_edge':1},
 [{'w':['place:med'],'t':'这栋楼的电梯只停三个层：负三、负一、一层。医院那层不在里面。'},
  {'w':['person:bailing'],'t':'东西倒出来以后，她先收走了那把没齿的钥匙，收得比收别的快。'},
  {'w':['event:blast'],'t':'外套右肩有一块洗过的痕，洗过的地方比别处硬。'},
  {'w':['place:office'],'t':'托盘是从值班室端出来的，边上缺一个角，缺口磨圆了。'}],
 'p_lift2',host='p_lift')

# 一章 · 滴速与毫升
sec('b45b','第一章 · 雪色救赎','med','旁白',
 '配药室的柜子分十二格，八格有东西，四格空着。空的那四格贴的标签还没撕，写着药名和规格。\n你按毫升数：安瓿五毫升，西林瓶只剩两毫升，空针一毫升，冰袋化了一半。标签三行字，第三行是批号，尾数 4387。\n药盒上有一片是掰开的，掰的口齐，沿着刻痕，剩的半片还在格子里。蓝盖九个，摆得比白盖整齐。有效期十一天，卡着能用到的那天。',
 '一章的尺子是滴速与毫升：五毫升、两毫升、一毫升、半片——剂量从来是算出来的，不是估出来的。',
 {'event:k45b_box_12':1,'event:k45b_amp_5ml':1,'event:k45b_vial_left_2ml':1,
  'event:k45b_label_3_line':1,'event:k45b_expire_11d':1,'event:k45b_pill_half':1,
  'event:k45b_cap_blue_9':1,'event:k45b_batch_4387':1,'event:k45b_syringe_1cc':1,
  'event:k45b_ice_half_melt':1},
 [{'w':['event:identity'],'t':'药盒上贴的编号，和档案封面那串是同一串，中间不差一位。'},
  {'w':['person:wuzi'],'t':'配药单最后一行的签名不像护士写的，笔画收得太快。'},
  {'w':['event:brief'],'t':'值班主任的名字压在排班表最上面，名字底下画了一道线。'},
  {'w':['visit:med'],'t':'这间屋子的门牌是三年前换的，换牌的人把旧的钉回了原处。'}],
 'c3b',host='c3a')

# 二章 · 钱的流向
sec('b45c','第二章 · 赤金牢笼','warm','旁白',
 '账本封皮的夹层里塞着三张收据，折成一样大小，折口朝里。\n你按钱走：拍卖行的抬头、另一家公司的红章、两笔隔天到账的电汇、一万八现金。账本第九行空着，前后两行的数加起来，差一千二。\n第一张的编号是 0417。落账时间写在右上角，21:54，字是后添的，墨比正文亮。买受人那一栏空着，空得干净，连涂改都没有。\n第三张的角焦了，焦到三分之一就停，像有人捏着烧的。',
 '二章的尺子是钱的流向：三张、两笔、一万八、一千二——钱不会凭空少，少的都记在某一行的空处。',
 {'event:k45c_slip_3':1,'event:k45c_fee_5pct':1,'event:k45c_wire_2':1,
  'event:k45c_cash_18k':1,'event:k45c_stamp_red_2':1,'event:k45c_ledger_row_9_blank':1,
  'event:k45c_gap_1200':1,'event:k45c_receipt_0417':1,'event:k45c_time_2154':1,
  'event:k45c_buyer_blank':1},
 [{'w':['place:auction'],'t':'收据抬头写的是拍卖行，落款盖的却是另一家公司的章。'},
  {'w':['event:fire'],'t':'焦掉的第三张上还能看清一个数字，正好是那一千二。'},
  {'w':['visit:auction'],'t':'编号 0417 的拍品在册子上被划掉过一次，笔迹和改价那笔一样。'},
  {'w':['event:shoes'],'t':'夹层最底下压着一张鞋的单子，写的是「旧鞋一双，折价」，没写折给谁。'}],
 'm6',host='m5b')

# 三章 · 规矩与余量
sec('b45d','第三章 · 谎花绽放','dark','旁白',
 '库房的秤摆在门内侧，秤盘底下垫着一张旧壳体纸，纸被压得平平的。\n你把那袋弹壳倒上去称：三十八公斤，零头缺二两。她把砝码收回去，一颗一颗放回盒里，放的时候说：「余量不到三成，不出库。」\n架子上六列，每列四层有东西，最上一层空着，空得整齐。标签十九张，两张写错了字，改了没重抄。借出两条，登记簿上还没销。\n本子翻在第七十七页，铅笔剩四厘米，柜门两把锁，一把的钥匙不在。',
 '三章的尺子是规矩与余量：五条、三成、十九张、二两——规矩是拿来卡余量的，不是拿来贴墙的。',
 {'event:k45d_scale_38kg':1,'event:k45d_short_2liang':1,'event:k45d_margin_3':1,
  'event:k45d_shelf_6x4':1,'event:k45d_tag_19':1,'event:k45d_borrow_2':1,
  'event:k45d_book_page_77':1,'event:k45d_pencil_4cm':1,'event:k45d_lock_2':1,
  'event:k45d_tally_12':1},
 [{'w':['event:shell'],'t':'秤盘底下垫的那张壳体纸上，还留着 4387 这四个数。'},
  {'w':['event:vault'],'t':'登记簿前几页记的是库里的东西，笔迹和账本第八行那个人一样。'},
  {'w':['event:pot_leaf_37'],'t':'柜顶那盆花也在册上，写的是「活物一件」，没编号。'},
  {'w':['event:hearing_done'],'t':'借出那两条后面附了一行小字，写着「经核，不予追缴」。'}],
 'k1b',host='k1')

# 间章 · 时间戳与页码
sec('b45e','间章 · 对峙（三号监察室）','dark','旁白',
 '带盒三个，码在桌角，盒子上的时间戳是同一支笔写的：21:54。\n你按时长数：第一盘九十六秒里没有声音，计数器停在三位数上不动，后面接上的那段，说话人换了。卷宗翻到第四十七页，第四十八页缺了，缺口的毛边朝着装订那一侧。\n蓝标贴在带盒侧面，标上写了一个姓。边上有一道铅笔勾，勾得很轻，勾在页码上，不是勾在标题上。\n屋里的两只钟差两分，两只都挂在同一面墙上。',
 '间章的尺子是时间戳与页码：三个、九十六秒、四十七页——时间对不上的地方，页码先缺。',
 {'event:k45e_tape_3':1,'event:k45e_stamp_2154':1,'event:k45e_gap_96s':1,
  'event:k45e_page_47':1,'event:k45e_page_48_missing':1,'event:k45e_counter_3_digit':1,
  'event:k45e_label_blue':1,'event:k45e_pencil_tick':1,'event:k45e_clock_diff_2min':1},
 [{'w':['event:chart_date_gap'],'t':'卷宗上的日期中间断过一天，断口处盖了补骑缝章。'},
  {'w':['event:chart_sign_short'],'t':'签字页只有姓没有名，姓写得比名用力。'},
  {'w':['place:review'],'t':'这间屋子上一回有人来，是审查那一阵，桌上那道划痕还在。'},
  {'w':['event:hearing'],'t':'听证的记录被单独抽出来，夹在带盒下面，没编号。'}],
 'z2g',host='z2b')

# 四章 · 涂黑与折痕
sec('b45f','第四章 · 命运观测者','cold','旁白',
 '牛皮纸袋里还塞着四张底片，底片泡过药水，边上翘。\n你按涂黑数：一层黑压着一层黑，压了三层，第三层底下还能看出笔画。纸折过两道，折线压在同一行上，那一行被折断了字。\n两张的顺序是颠倒的，日期大的在前。钉孔两个，孔边起了毛，是拆过又钉回去的。背面透墨，正面看不见的地方，反面看得见。\n角卷了一张，卷的方向朝里。胶带黄了，黄到透明，粘不住东西了。',
 '四章的尺子是涂黑与折痕：四张、三层、两道、两个孔——被涂的字没消失，只是排在了后面。',
 {'event:k45f_neg_4':1,'event:k45f_black_3_layer':1,'event:k45f_fold_2':1,
  'event:k45f_hole_2':1,'event:k45f_corner_curl':1,'event:k45f_tape_yellow':1,
  'event:k45f_back_ink':1,'event:k45f_order_swap':1,'event:k45f_eraser_half':1},
 [{'w':['event:chart_41_pages'],'t':'整摞四十一张，这里只有三十九张，缺的两张正好是照片上那两个人。'},
  {'w':['event:pot_tag_3yr'],'t':'纸袋上贴的签是三年一换的那种，换过两回，旧签还压在底下。'},
  {'w':['event:hearing_done'],'t':'后面附了听证结论的复印件，结论页的折痕是折过又摊平的。'},
  {'w':['event:bottle_500_ml'],'t':'底片袋角落写了一行「五百毫升」，和输液单上的规格一样。'}],
 'x6g',host='x6c')

# 五章 · 层与门缝
sec('b45g','第五章 · 心渊回廊','dark','旁白',
 '碎片点回去，墙让开一条缝，两指宽。\n你按层数量：缝后七级台阶，每级抬十八公分，没有扶手。第五级上有一条灰线，横着断在那里。缝里插得进一片纸，插到一半被刮住。\n三颗螺栓把着那扇门，中间那颗螺帽比另两颗新，新的那颗没上漆。两盏灯是暗的，暗得能看清灯罩里的灰。\n缝里的风是温的，带着一点洗衣粉的味道。',
 '五章的尺子是层与门缝：七级、十八公分、两指、一颗新螺帽——能不能过去，先量缝，再量人。',
 {'event:k45g_gape_2_fingers':1,'event:k45g_step_7':1,'event:k45g_rise_18cm':1,
  'event:k45g_no_rail':1,'event:k45g_dust_5th':1,'event:k45g_lamp_2_dim':1,
  'event:k45g_bolt_3':1,'event:k45g_paper_jam':1},
 [{'w':['event:k43e_gap_3_fingers'],'t':'上一道门缝是三指，这一条只剩两指——同一堵墙，缩了一指。'},
  {'w':['person:wuzi'],'t':'他量过这一段，结果写在自己手背上，没写下来。'},
  {'w':['event:shell'],'t':'壳体纸塞进缝里试过，纸边被刮起一条毛。'},
  {'w':['event:vault'],'t':'三颗螺栓里那颗新的，换的时间比门装上的时间晚。'}],
 'g3y',host='g3m')

# 终章 · 秒与心跳
sec('b45h','终章 · 星轨尽头','cold','旁白',
 '走廊尽头的监护仪还开着，屏幕上的数字一格格跳。\n你按秒数：两百四十秒里心率从四十四爬到五十一，又落回去。QRS 三个小格，纸走一尺二。报警响过三次，第三次没响完就断了。\n两个电极是松的，松的那两个贴在锁骨下面。电池一格，红的。墙钟比手钟慢九秒。打印两份，一份没签。\n摇起来的那份卷在托盘侧面，卷的方向朝里。',
 '终章的尺子是秒与心跳：两百四、四十四、三个小格、九秒——时间在这屋里是数出来的，不是等出来的。',
 {'event:k45h_hr_44':1,'event:k45h_beat_51':1,'event:k45h_sec_240':1,
  'event:k45h_qrs_3':1,'event:k45h_alarm_3':1,'event:k45h_lead_2_loose':1,
  'event:k45h_batt_1':1,'event:k45h_clock_slow_9':1,'event:k45h_print_2_unsigned':1},
 [{'w':['event:identity'],'t':'床尾卡片上的编号和他档案里那串是同一串，末尾少一位。'},
  {'w':['event:shell'],'t':'床下压着一只壳体纸叠的盒子，里面三样东西，都没登记。'},
  {'w':['person:mingyan'],'t':'值班的是明焰，交接栏最后一格是她的字，写得很小。'}],
 't9',wreq={'event:k43b_bed_7':1},wfail='t9',host='t8')

def load(f):
    p=pathlib.Path(f);d=json.loads(p.read_text(encoding='utf-8'));return p,d
files={}
for f in ['src/story.part1.json','src/story.part2.json']:
    files[f]=load(f)
where={}
for f,(p,d) in files.items():
    for k in d['nodes']: where[k]=f
adds={f:{} for f in files}
for nid,d,host in SECT:
    f=where[host];nd=files[f][1]['nodes'][host]
    assert nd.get('n')==d['n'],(host,nd.get('n'),d['n'])
    nd['n']=nid;adds[f][nid]=d
for f,new in adds.items():
    files[f][1]['nodes'].update(new)
for f,(p,d) in files.items():
    p.write_text(json.dumps(d,ensure_ascii=False,indent=1),encoding='utf-8')
    print(f,'加',len(adds[f]),'节')
