#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-49：世界键 455 → 569。十一节，共 114 键，八章尺子各数一遍没数过的东西。

每个节点：wset 记自己那组数，wtext 四行只读**本节之外**的键（前两棒的节键 + 主线基础键）。
终章那节挂 wreq 门：数过序章门口纸箱封条的人，才在最后一节看见秒表。
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
S = [
 dict(nid='b49a', host='p_open', ch='序章 · 密钥觉醒', bg='dark',
  t='门厅角落那堆纸箱还没拆，五个摞着，最上面那个歪了半寸。\n'
    '箱口封条是新的，胶带绕了六圈，第六圈的接头压在第五圈上。\n'
    '最右边那个箱角磕破了，破口朝里，垫底的报纸露出一角。\n'
    '贴单上收件人那格空着，只写了楼层，和一句「到了打电话」。',
  wset=['box_5','tape_6','corner_broken','label_3line','weight_12kg',
        'order_blank','red_mark_1','hand_truck_1','strap_cut','dust_print'],
  wtext=[(['event:k47a_badge_1'],'纸箱贴单上那个红记号，跟工牌背面盖的是同一种印泥。'),
         (['person:bailing'],'收件人那格空着，可笔迹收得很急，和替她签字的写法一路。'),
         (['event:k45a_lint_4'],'箱子缝里也有棉絮，比口袋底那四团更旧，颜色发灰。'),
         (['place:office'],'手推车停在楼梯口，是从办公区推出来的，轮子上缠着一根线。')]),
 dict(nid='b49b', host='p_save', ch='序章 · 密钥觉醒', bg='dark',
  t='值班室的挂钟慢三分钟，秒针过十二的时候会顿一下。\n'
    '钟面上六十个刻度缺两个，缺的位置在七和八之间。\n'
    '墙上排班表只剩这一周的，四个名字，第三个被划掉又写了一遍。\n'
    '笔筒里插着一支笔，笔帽不见了，笔杆上有牙印。\n'
    '台灯只亮半边，另一边的灯丝早断了。',
  wset=['clock_3min_slow','tick_2missing','roster_4','night_2','pen_1_no_cap',
        'keybox_3','mug_chip','cal_corner_curled','phone_list_5','lamp_half_dead'],
  wtext=[(['event:k47e_counter_0157'],'排班表上的计数器跟间章那台同款，都停在三位数。'),
         (['event:k45e_clock_diff_2min'],'这只钟慢三分钟，跟监察室那台差的那两分钟不是一回事。'),
         (['place:med'],'表上第三个名字后面写着「医疗部」，写完又划，划得很轻。'),
         (['person:wuzi'],'第四个名字不是她的字，可笔画起头的地方跟她一样重。')]),
 dict(nid='b49c', host='ch1', ch='第一章 · 雪色救赎', bg='med',
  t='床尾那台输液泵停在二十二，屏幕上的余量一百八十毫升。\n'
    '管路里有一个气泡，卡在滴斗上面两指的位置，没有往上走。\n'
    '报警灯灭着，消音键上的漆被按掉了一块。\n'
    '背后电池格显示四十，第四格是空的。\n'
    '输液架是第四根，底下那节没锁紧，靠墙立着。',
  wset=['rate_22','left_180ml','bubble_1','mute_paint_worn','tube_2m',
        'tape_3','filter_wet','battery_40','pole_4th','log_2unsigned'],
  wtext=[(['visit:med'],'这台泵是这一层用的，编号开头和医疗部登记的一致。'),
         (['event:k47b_chart_4dot_flat'],'泵的记录纸上也有四个点，最后一个点后面是平的。'),
         (['event:k45b_vial_left_2ml'],'余量一百八十毫升，跟上回剩两毫升的那瓶不是同一批。'),
         (['person:bailing'],'消音键上的漆是被人反复按掉的，按的人指甲很短。')]),
 dict(nid='b49d', host='c4', ch='第一章 · 雪色救赎', bg='med',
  t='抢救车第二层抽屉拉开一半，六个安瓿，两个位子空着。\n'
    '批号 4388，标签蓝边，蓝边压出一道细折痕。\n'
    '有一个安瓿脖颈处磨出白痕，掰过，没掰断。\n'
    '抽屉底托盘分三格，中间那格垫着一片玻璃碴。\n'
    '抽屉里侧贴着一张铅笔写的纸，字迹只剩前两个字。',
  wset=['amp_6','slot_2empty','batch_4388','label_blue_1','neck_scored',
        'tray_3','glass_1','seal_1','exp_9d','note_pencil_2chars'],
  wtext=[(['event:k45b_batch_4387'],'批号 4388，比药柜里那批 4387 晚一号，同一天到的货。'),
         (['event:k47b_iodine_5ml'],'托盘边上还留着碘伏的印，五毫升那瓶就是从这里拿的。'),
         (['place:med'],'抢救车归这层管，车的编号刷在侧面，掉了两个数字。'),
         (['event:blast'],'玻璃碴边缘是新的，断口没灰，不像是那天震下来的。')]),
 dict(nid='b49e', host='ch2', ch='第二章 · 赤金牢笼', bg='warm',
  t='募款箱摆在签到台边上，两道锁，下面那道没锁上。\n'
    '投币口只容得下一枚硬币，口沿磨得发亮。\n'
    '箱里纸币十二张，硬币三枚，最上面那张编号尾数是七。\n'
    '封条贴了一半，另一半翘着，翘的地方留着指纹。\n'
    '箱底贴的日期那格空着，谁也没填。',
  wset=['box_lock_2_one_off','slot_1coin','bill_12','coin_3','top_bill_tail7',
        'seal_half','print_1','date_blank','tape_half','tally_missing'],
  wtext=[(['event:k45c_cash_18k'],'箱里这点钱跟账上那一万八不是一个量级，摆在一起才看得出。'),
         (['event:k47c_receipt_2nd'],'封条翘起那一角，跟第二张收据撕口的方向一致。'),
         (['place:auction'],'签到台是拍卖场的，桌布下沿还印着场次的编号。'),
         (['person:mingyan'],'投币口磨亮的那一圈，是被人反复投同一个方向磨出来的。')]),
 dict(nid='b49f', host='m6', ch='第二章 · 赤金牢笼', bg='warm',
  t='押金单三张，金额一张比一张多，最后一张写着三万。\n'
    '转账凭条两张，时间都是十六点四十，收款方是一串公司名。\n'
    '用途那栏空着，签字那栏只有一个字，写得很快。\n'
    '凭条边上订着两枚钉，一枚锈了，一枚还是亮的。\n'
    '单子背面有一道横折，折在金额那一行上。',
  wset=['deposit_3','deposit_30k','slip_2','time_1640','payee_company',
        'purpose_blank','sign_1char','staple_2_one_rust','fold_on_amount','copy_1'],
  wtext=[(['event:k47c_deposit_2w'],'上一张押金单是两万，这一张三万，隔了不到一周。'),
         (['event:k45c_wire_2'],'凭条两张，跟账上记的两笔走账时间对得上。'),
         (['event:k47c_payee_company'],'收款方那串公司名，和佣金那笔写的是同一家。'),
         (['place:vault'],'单子是从金库那层的抽屉里抽出来的，纸边压出了抽屉的木纹。')]),
 dict(nid='b49g', host='k6', ch='第三章 · 谎花绽放', bg='dark',
  t='登记板挂在军械间门外，横格十四行，填满十一行。\n'
    '空着的那三行，粉笔灰还在槽里，没人擦过。\n'
    '板下粉笔盒剩两截，一截断得很齐。\n'
    '最上面一行写着规矩，一横一竖四条线，第四条被指甲划过。\n'
    '板右角钉着一张出门条，签字那栏空着。',
  wset=['rows_14','blank_3','chalk_2','chalk_cut_even','rule_4line',
        'rule_scratched','out_slip_blank','sign_out_1','weight_40kg','date_only_year'],
  wtext=[(['event:k45d_scale_38kg'],'出门条上写的重量四十公斤，比过秤那次多两公斤。'),
         (['event:k47d_sign_3'],'签字那栏只有一处写得完整，另两处是划的。'),
         (['event:k45d_margin_3'],'规矩里那条余量，划痕正好压在「余」字上。'),
         (['event:shell'],'粉笔盒底压着一枚空弹壳，压在盒底正中。')]),
 dict(nid='b49h', host='z1', ch='间章 · 对峙（三号监察室）', bg='dark',
  t='送检单上的时间是二十二点零一，比楼下那台钟早四分钟。\n'
    '页码从五十一跳到五十三，中间那页不是缺，是被抽走。\n'
    '单据左上角订两枚钉，第二枚只穿了半层纸。\n'
    '签名那栏只一个姓，墨迹蹭开，蹭到日期上。\n'
    '单子右下角有一道湿痕，干了以后纸翘起来。',
  wset=['stamp_2201','page_51_53','page_pulled','staple_half','ink_smudge',
        'sign_surname_1','courier_2','box_no_blank','tape_1','clock_diff_4'],
  wtext=[(['event:k45e_stamp_2154'],'二十二点零一这个时间，比那张 2154 的戳晚了七分钟。'),
         (['event:k47e_page_gap_47_49'],'这里是 51 跳 53，跟送回执那本的跳法一模一样。'),
         (['event:k45e_page_48_missing'],'被抽走那页的毛边朝装订侧，和缺页那本同一种撕法。'),
         (['place:review'],'单子是从监察室那层送下来的，抬头印着三号。')]),
 dict(nid='b49i', host='ch4', ch='第四章 · 雪色救赎（下）', bg='dark',
  t='底片袋里没装底片，装的是五张信纸，纸比袋子老。\n'
    '每张都折过四折，折痕压得实，压到纤维起毛。\n'
    '第二张上有两处涂黑，黑得匀，匀到能看出底下还有字。\n'
    '第三张撕掉一个角，撕口朝里，像先折再撕。\n'
    '第五张背面有一行铅笔字，擦过，擦出一层灰。\n'
    '纸摞的顺序和页码反着，最上面那张是最后一页。',
  wset=['sheet_5','fold_4','black_2','torn_corner_1','ink_edge',
        'paper_older','word_half','order_reversed','clip_1','dust_0',
        'date_old_year','pencil_gray'],
  wtext=[(['event:k45f_black_3_layer'],'这里的涂黑只有两层，第三层是纸本身的黑。'),
         (['event:k47f_black_pierce'],'涂黑那两处迎着灯看，其中一处能透出笔画。'),
         (['event:k45f_fold_2'],'折过四折的纸，压法和那两张底片袋外的一模一样。'),
         (['event:k47a_photo_1inch'],'底片袋是装一寸照的那一款，袋口有夹痕。')]),
 dict(nid='b49j', host='g0x', ch='第五章 · 谎花绽放（下）', bg='dark',
  t='井道墙上刷着层号，从下往上五个，最上面那个漆掉了一半。\n'
    '层标四块，第四块钉得歪，歪了一指。\n'
    '门缝最窄处只剩一公分，手指伸进去能碰到冷风。\n'
    '扶手拆掉了，拆时留下的两个螺栓孔还空着。\n'
    '井道里能听见两种声音，一种在上，一种在下。',
  wset=['level_5','mark_4','mark_4th_skew','gap_1cm','rail_0',
        'bolt_hole_2','lamp_1_dim','dust_4th','palm_1','sound_2','chain_3'],
  wtext=[(['event:k45g_gape_2_fingers'],'这里只剩一公分，比两指那处窄了一半。'),
         (['event:k47g_rise_28cm'],'层号刷的高度，正好跟抬高二十八公分那处对上。'),
         (['event:k47g_vent_9_2'],'格栅九格里有两点亮，这里的灯只剩一点。'),
         (['place:penthouse'],'井道往上通到顶楼，最上面那个层号的漆是新补的。')]),
 dict(nid='b49k', host='ch5', ch='终章 · 星轨尽头', bg='cold',
  t='秒表停在三分整，第二圈的分段被按了两次。\n'
    '心电纸吐出来三张，最后一张上心率四十九。\n'
    '两张纸之间隔两个心搏，第三张少一格。\n'
    '电缆绕两圈挂在架子上，接头朝下，没插。\n'
    '架子脚垫着一张纸，纸上只有一行没写完的时间。',
  wset=['sec_180','lap_2','hr_49','beat_gap_2','paper_3','paper_missing_cell',
        'cable_2','plug_down','clock_12h','foot_paper_1line'],
  wtext=[(['event:k45h_sec_240'],'这只表停在三分整，比那回的两百四十秒短一截。'),
         (['event:k47h_hr_52'],'四十九和五十二之间隔了三个心搏，纸上正好空三格。'),
         (['event:k45h_qrs_3'],'三张纸的 QRS 都是窄的，第三张窄得更多一点。'),
         (['person:bailing'],'架子脚那张纸上的时间是她的写法，收笔快，出头短。')]),
]

GATE = {'b49k': {'event:k49a_tape_6': 1}}


def main():
    files = {}
    for f in ('src/story.part1.json', 'src/story.part2.json'):
        p = ROOT / f
        files[f] = (p, json.loads(p.read_text(encoding='utf-8')))
    total = 0
    for sec in S:
        host = sec['host']
        f = next(k for k, (p, d) in files.items() if host in d['nodes'])
        nd = files[f][1]['nodes'][host]
        nxt = nd.get('n')
        assert nxt and nxt in files[f][1]['nodes'] or nxt in {k2 for (p2, d2) in files.values() for k2 in d2['nodes']}, host
        assert 'choices' not in nd, host
        wset = {f'event:k49{chr(97 + S.index(sec))}_{k}': 1 for k in sec['wset']}
        node = {'ch': sec['ch'], 'bg': sec['bg'], 'sp': '旁白', 't': sec['t'],
                'wset': wset,
                'wtext': [{'w': w, 't': t} for w, t in sec['wtext']],
                'n': nxt}
        if sec['nid'] in GATE:
            node['wreq'] = GATE[sec['nid']]
            node['wfail'] = nxt
        files[f][1]['nodes'][sec['nid']] = node
        nd['n'] = sec['nid']
        total += len(wset)
        print(f"{sec['nid']} 挂 {host} → {nxt} · {len(wset)} 键 · wtext {len(sec['wtext'])} 行")
    for f, (p, d) in files.items():
        p.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
    print('本节键合计', total)


if __name__ == '__main__':
    main()
