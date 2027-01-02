# -*- coding: utf-8 -*-
import json,pathlib
P1=pathlib.Path('src/story.part1.json');P2=pathlib.Path('src/story.part2.json')
d1=json.loads(P1.read_text(encoding='utf-8'));d2=json.loads(P2.read_text(encoding='utf-8'))
N={**d1['nodes'],**d2['nodes']}
existing=set()
for v in N.values():
    for h in [v]+list(v.get('choices') or []):
        if isinstance(h.get('wset'),dict): existing|=set(h['wset'])
HOST={'b43b':('c6b','c7'),'b43c':('m6a','qm6a'),'b43d':('x1c2','x1g'),'b43e':('g1y','g1z'),'b43f':('t5b','t6')}
for k,(h,b) in HOST.items():
    v=N[h]; assert v.get('n')==b and not v.get('choices'), (h,v.get('n'))

def S(nid,keys,t,obs,wtext):
    bad=[k for k in keys if k in existing]
    assert not bad, bad
    return {'ch':N[HOST[nid][0]].get('ch'),'bg':N[HOST[nid][0]].get('bg'),'sp':'旁白','t':t,'obs':obs,
            'wset':{k:1 for k in keys},'wtext':[{'w':[k],'t':x} for k,x in wtext]}

SEC={
'b43b':( ['event:k43b_drip_60','event:k43b_bottle_3rd','event:k43b_tape_5cm','event:k43b_shift_4_3',
          'event:k43b_bed_7','event:k43b_wrist_2','event:k43b_temp_378','event:k43b_door_2_sounds',
          'event:k43b_tray_6','event:k43b_clock_fast_3','event:k43b_remain_120'],
 '输液单第二联压在托盘底下，六格里四个格子有东西。\n你按班次数：三个班、四个人。七号床的腕带缠了两道，一道写了名字，一道没写。\n滴壶一分钟六十下落，墙钟比手钟快三秒。第三瓶挂在左边第二个钩上，只剩一百二十毫升没走完。门轴响两声，人进来之前先响一声。',
 '一章的尺子是滴速与毫升：六十滴、一百二、三瓶、四段胶带——数落在一分钟里，才叫日常。',
 [('event:drip_11_to_14','单子上的滴速改过：14 那一格压在 11 上面，改的人没签名。'),
  ('event:chart_sign_short','每张单子上的签名都只签一个姓。'),
  ('event:bottle_500_ml','瓶子都是五百毫升装的，第三瓶却只剩一百二。'),
  ('event:chart_tape_root','单子根部那条胶带是后贴的，撕口朝里。'),
  ('event:iv_edit_ml','有人把 350 改成 250，改的时候连笔锋都跟着抖了一下。'),
  ('event:pot_leaf_37','窗台上那盆花，叶子数过三十七片。')]),
'b43c':( ['event:k43c_margin_3e8','event:k43c_step_5pct','event:k43c_lot_18s','event:k43c_paddle_7',
          'event:k43c_premium_9','event:k43c_wire_3','event:k43c_stamp_red_blank','event:k43c_book_line_8',
          'event:k43c_crate_4locks','event:k43c_receipt_2','event:k43c_balance_41','event:k43c_coin_2019'],
 '保证金单据压着三枚硬币，最上面那枚是 2019 年的。\n你算一遍：三亿保证金、5% 一跳、1.8 秒落槌、07 号牌、9% 溢价。三笔电汇，红章压在日期上，日期栏空着。\n账本第八行留空。钢箱四道锁，三道朝里。收据两联，红的那联被撕走了。余额 41%。',
 '二章的尺子是钱的流向：保证金、跳价、溢价、余额——她的本能是把每一笔都算到小数点后，生活感就落在这几个数上。',
 [('event:father_ledger','父亲那本账上，佣金 0.7%、税 3%，两行字压着一道横。'),
  ('event:paid_9400_crossed','九千四百万写成一行，又被那道横划成九千零八十七万二千。'),
  ('event:broker_07','经手人一栏写的是 07，跟牌子上的号一样。'),
  ('event:tax_3pct','税和实付摆在一张纸上，两个数都改过一次。'),
  ('event:short_320','清单和地磅差三百二十，正好一箱。'),
  ('event:gate_no_7','货栈的七号门今天晚上没开。')]),
'b43d':( ['event:k43d_black_2layer','event:k43d_fold_3','event:k43d_staple_2_holes','event:k43d_pencil_5cm',
          'event:k43d_circle_3','event:k43d_calendar_21','event:k43d_back_impress','event:k43d_erase_smudge',
          'event:k43d_edge_trim_3mm','event:k43d_corner_dog','event:k43d_ink_two_blue','event:k43d_sheet_41'],
 '一叠四十一张观测记录。\n你顺手摸一遍：涂黑盖了两层，下层还能透出字；纸折过三次，折痕压在第三行；订书钉两个眼，钉被拔过；角上折了个三角又压平。\n铅笔削到只剩五厘米，圈了三个，第三个圈重描过。日历撕掉二十一页，根还留着。页边裁过三毫米，背面有上一页压出的印子，橡皮蹭出的灰没擦净。两种蓝，一种偏紫。',
 '四章的尺子是涂黑与折痕：四十一张、三层涂黑、三处折痕——数的是痕迹，不是内容，因为这个人只肯在纸的背面留话。',
 [('event:blackout_2_layer','涂黑下面还有一层，灯斜着照才看得见。'),
  ('event:pencil_5_broken','那支铅笔也是削到五厘米就断在这儿。'),
  ('event:back_impression_bu','背面那个「不」字，是上一页压过来的。'),
  ('event:calendar_21_torn','日历停在二十一页那一天，后面的没撕。'),
  ('event:circle_17_three','十七号那天圈了三次，最后一遍描得最重。'),
  ('event:tape_lift_2','胶带翘起两毫米，翘的方向朝门。')]),
'b43e':( ['event:k43e_layer_1','event:k43e_bolt_4','event:k43e_plate_2mm','event:k43e_gap_3_fingers',
          'event:k43e_lamp_26_9','event:k43e_step_29','event:k43e_cement_120','event:k43e_seep_chest',
          'event:k43e_chalk_break_3','event:k43e_door_seam_2','event:k43e_tag_11_2_blank'],
 '回廊第一层的门禁册摊在膝上，第一层那一页只写了三行。\n你按层数：层高写在钢筋上，每块板四颗螺栓，板厚两毫米，缝三指。最下一道踏杆离地两尺九，新水泥抹到一米二就停手。\n侧壁渗水，水痕从坑底往上量到胸口。灰线画到第三层断了。门缝两毫米。标签十一个，两个是空的。二十六盏灯，亮九盏。',
 '五章的尺子是层与门缝：一层、四颗、两毫米、三指——他数的是能不能过去，不是好不好看。',
 [('event:seam_2mm','上一道门也是两毫米，指甲插进去正好一节。'),
  ('event:tape_join_short_2','胶带接头短两指，短的那截被人剪了。'),
  ('event:hinge_oil_top','合页的油只上上面那片，下面那片干着。'),
  ('event:keyhole_burr','锁孔边上还有毛刺，是新的。'),
  ('event:doorcard_blank','门牌是空的，一个字没写。'),
  ('event:core_open','核心舱那扇开过，门口的灰被踩出一条路。')]),
'b43f':( ['event:k43f_hr_44','event:k43f_qrs_3','event:k43f_paper_12','event:k43f_alarm_off',
          'event:k43f_clock_slow7','event:k43f_drip_19','event:k43f_second_240','event:k43f_lead_2_loose',
          'event:k43f_battery_2red','event:k43f_print_2','event:k43f_thumb_ink','event:k43f_jump_61'],
 '心电图纸走了一尺二，断在最后一格。\n你数秒：还有二百四十秒；心率四十四，中间跳到六十一又落回来；QRS 宽三小格；滴壶数到十九滴；墙钟慢七秒。\n报警按掉了，灯还亮着。两个电极贴松了，一个掉了。电池两格红，第三格在闪。打了两份，一份没签字。你拇指上还有印泥。',
 '终章的尺子是秒与心跳：二百四十秒、四十四、六十一、十九滴——时间被切成能数的格子，告别才有刻度。',
 [('event:sugar','糖纸还压在钱包夹层里，折痕朝里。'),
  ('event:shoes','鞋跟磨掉的那一块，还是去年冬天磨的。'),
  ('event:mirror','镜子上的裂纹停在那个高度，没再往上走。'),
  ('event:seam_2mm','门缝还是两毫米，一秒也没变宽。'),
  ('event:truth_ready','那份东西早就备好了，只等一个签字。'),
  ('event:core_open','核心舱开着，里面还是温的。')]),
}
for nid,(keys,t,obs,wt) in SEC.items():
    node=S(nid,keys,t,obs,wt)
    N[HOST[nid][0]]['n']=nid
    if nid in d1['nodes']: d1['nodes'][nid]=node
    else: d2['nodes'][nid]=node
P1.write_text(json.dumps(d1,ensure_ascii=False,indent=1),encoding='utf-8')
P2.write_text(json.dumps(d2,ensure_ascii=False,indent=1),encoding='utf-8')
print('五节落好', sum(len(x[0]) for x in SEC.values()),'键')
