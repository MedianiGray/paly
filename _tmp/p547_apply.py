#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-47：世界状态键 364 → 455。九章各补一节，共 91 键；结局那节挂跨章 wreq 门。"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent

SECT = []


def sec(nid, ch, bg, sp, t, obs, wset, wtext, n, host, wreq=None, wfail=None):
    d = {'ch': ch, 'bg': bg, 'sp': sp, 't': t, 'obs': obs, 'wset': wset, 'wtext': wtext, 'n': n}
    if wreq:
        d['wreq'] = wreq
        d['wfail'] = wfail
    SECT.append((nid, d, host))


# 序章 · 物件数量：门禁那一套
sec('b47a', '序章 · 密钥觉醒', 'dark', '旁白',
 '门禁那一套东西摊在桌上：一张工牌、两枚磁扣、一张三天的贴条。\n工牌上的照片是一寸的，比底纸小一圈，右侧留了一道白边。挂绳两尺，绕两圈还能垂到胸口。夹子缺了一个口，夹不住布。\n贴条的有效期写到第三天，第三天是周五，周五下午这里不办卡。背面有人签了一个姓，签得很快，签完把笔盖扣回去了。\n登记簿上今天三行字，两行是别人的，第三行空着，等着你写。',
 '序章的尺子是物件数量：一张、两枚、三天、两行——门禁记的是谁进来过，不记谁为什么进来。',
 {'event:k47a_badge_1': 1, 'event:k47a_magnet_2': 1, 'event:k47a_sticker_3d': 1,
  'event:k47a_photo_1inch': 1, 'event:k47a_string_2chi': 1, 'event:k47a_clip_chipped': 1,
  'event:k47a_expire_friday': 1, 'event:k47a_back_surname': 1, 'event:k47a_book_3line': 1,
  'event:k47a_blank_3rd': 1},
 [{'w': ['person:bailing'], 't': '工牌背面那个姓，和白泠签字时的写法是同一套笔画。'},
  {'w': ['place:med'], 't': '贴条上印的楼层是医疗部那层，那一层周五不办卡。'},
  {'w': ['event:k45a_lint_4'], 't': '口袋底那四团棉絮，在这张桌上凑成了第五团。'},
  {'w': ['place:office'], 't': '夹子是从值班室那盒里拿的，盒底还剩三个，都缺了口。'}],
 'p_badge2', host='p_badge')

# 一章 · 滴速与毫升：换药那一盘
sec('b47b', '第一章 · 雪色救赎', 'med', '旁白',
 '换药的盘子端过来，摆在床头柜上，盘底垫了一张吸水纸。\n你按毫升数：碘伏五毫升、手消按三下、酒精棉三片、输液贴两片。棉签一包二十支，抽出来四支，还剩十六支。\n止血带一尺，绕两圈半。体温计夹五分钟，取出来看水银柱停在三十七度二。污物桶半满，桶口的塑料袋翻出来一指宽。\n体温单上四个点连成一条线，中间那两点是平的。',
 '一章的尺子是滴速与毫升：五毫升、三片、两片、五分钟——多出来的都是没算准的那一点。',
 {'event:k47b_iodine_5ml': 1, 'event:k47b_swab_20_4': 1, 'event:k47b_alcohol_3': 1,
  'event:k47b_patch_2': 1, 'event:k47b_tourniquet_1chi': 1, 'event:k47b_temp_372': 1,
  'event:k47b_hold_5min': 1, 'event:k47b_bin_half': 1, 'event:k47b_gel_3': 1,
  'event:k47b_chart_4dot_flat': 1},
 [{'w': ['event:k45b_amp_5ml'], 't': '碘伏那支和安瓿一样高，摆在一起分不出哪支是药。'},
  {'w': ['event:chart_sign_short'], 't': '体温单右下角那个签名只有姓，姓压在那两个平点下面。'},
  {'w': ['person:xiaoman'], 't': '小满进门先把污物桶的袋口压平，压完才看体温单。'},
  {'w': ['event:k45b_batch_4387'], 't': '输液贴的批号尾数也是 4387，和药盒上那串一样。'}],
 'c1a', host='c1b')

# 二章 · 钱的流向：号牌与押金
sec('b47c', '第二章 · 赤金牢笼', 'warm', '旁白',
 '号牌是木头的，七号，背面用铅笔写了三笔，写得很轻，凑近才看见。\n你按钱数：押金两万、佣金两千八、退回一天到账、现金点三遍。差旅报销一张，金额空着，只签了名。\n落槌响两下，第二下比第一下轻。收据第二联留在这里，第一联被撕走了，撕口朝上。\n当天有一笔电汇出去，收款人一栏写的是公司名，不是人名。',
 '二章的尺子是钱的流向：两万、两千八、一天、三遍——钱走哪条路，号牌背面写着。',
 {'event:k47c_paddle_7': 1, 'event:k47c_deposit_2w': 1, 'event:k47c_commission_2800': 1,
  'event:k47c_refund_1day': 1, 'event:k47c_cash_count_3': 1, 'event:k47c_travel_blank': 1,
  'event:k47c_hammer_2': 1, 'event:k47c_receipt_2nd': 1, 'event:k47c_wire_same_day': 1,
  'event:k47c_payee_company': 1},
 [{'w': ['event:k45c_receipt_0417'], 't': '那张 0417 的收据和这一张是同一本，联号差着十一张。'},
  {'w': ['event:fire'], 't': '押金收据的角没焦，焦的是另一张——这里没起火。'},
  {'w': ['place:vault'], 't': '号牌背面那三笔铅笔痕，和库房登记簿改数的那三笔一样轻。'},
  {'w': ['event:shoes'], 't': '差旅报销那张贴在最后，事由写的是「送鞋一双」。'}],
 'cx13', host='m4b')

# 三章 · 规矩与余量：军械间那面墙
sec('b47d', '第三章 · 谎花绽放', 'dark', '旁白',
 '军械间那面墙上钉着两张表，新的压在旧的上面，只钉了一个角。\n你按规矩数：口径三格、最小那格两枚、空弹箱六只、封条最新一张还没撕。旧表写跑十二公里、引体六十；新表是八公里、四十。\n登记簿上今天三处签名，一处是别人的名字，一处只写了一个字，一处空着。灯下那张纸写「夜不校枪」，纸边卷了。\n出库栏有两条没销，销日期那一栏空着。',
 '三章的尺子是规矩与余量：三格、六只、十二公里、两条——规矩贴在墙上，余量记在本子上。',
 {'event:k47d_three_slots': 1, 'event:k47d_small_2': 1, 'event:k47d_box_6': 1,
  'event:k47d_seal_latest': 1, 'event:k47d_old_12km': 1, 'event:k47d_old_pull60': 1,
  'event:k47d_new_8km': 1, 'event:k47d_sign_3': 1, 'event:k47d_night_rule': 1,
  'event:k47d_out_2_unsold': 1},
 [{'w': ['event:k45d_margin_3'], 't': '余量那条规矩写在铁皮上，和这里两张表用的是同一支笔。'},
  {'w': ['event:k45d_borrow_2'], 't': '出库没销的那两条，正是他那边借出去的两条。'},
  {'w': ['event:gamble'], 't': '桌上那道新划痕还在，划到一半就停，停的位置对着「夜不校枪」那张纸。'},
  {'w': ['event:k45d_tag_19'], 't': '标签十九张里有两张写错字，这里墙上也有一张改过没重抄。'}],
 'k8h', host='k8')

# 间章 · 时间戳与页码：台历与卷宗
sec('b47e', '间章 · 对峙（三号监察室）', 'dark', '旁白',
 '台历翻在十七号，前一页撕掉了，只剩下装订的纸根。\n你按时长数：磁带六十分钟，计数器走到 0157；手机上的时间比墙钟快两分，电量剩四十一格。录音第一段开头有九秒是空的。\n卷宗两册，一册缺封底，订书钉三枚，装订线一尺。第三册的页码从四十七跳到四十九，缺的那页毛边朝里。\n桌上的笔搁在台历上，笔尖没盖，墨已经干了。',
 '间章的尺子是时间戳与页码：六十分钟、0157、两分、四十七——时间对不上的地方，页码先缺，人后缺。',
 {'event:k47e_cal_17': 1, 'event:k47e_stub_left': 1, 'event:k47e_tape_60min': 1,
  'event:k47e_counter_0157': 1, 'event:k47e_phone_2min_fast': 1, 'event:k47e_batt_41': 1,
  'event:k47e_lead_9s_blank': 1, 'event:k47e_vol_2_missing_back': 1, 'event:k47e_staple_3': 1,
  'event:k47e_page_gap_47_49': 1},
 [{'w': ['event:k45e_gap_96s'], 't': '这一段的空只有九秒，上一盘空了九十六秒，两段空都落在同一句之后。'},
  {'w': ['event:hearing'], 't': '缺封底那册正是听证记录，封底被裁了，裁口平得像尺子划的。'},
  {'w': ['event:chart_date_gap'], 't': '四十七到四十九中间那一天，卷宗上的日期也断过一次。'},
  {'w': ['event:k45e_label_blue'], 't': '蓝标贴在第二册脊上，标下压着旧标，旧标上还有另一个姓。'}],
 'z1g', host='z1b')

# 四章 · 涂黑与折痕：环道的灯与照片
sec('b47f', '第四章 · 命运观测者', 'cold', '旁白',
 '环道上一共四十一盏灯，亮着十七盏，暗的那片正好对着档案室的门。\n你按涂黑数：照片十一张，站两排，第一排第五个是她。相角四个，三个粘着，一个翘起来。背面一行日期，日期比那道疤晚十四年。\n相纸卷了一边，卷的方向朝里。有一处涂黑，涂得很重，重到笔尖把纸划破，破了的地方对着灯能透光。\n背面有铅笔写的两个数，写完擦过，擦到只剩一道灰。',
 '四章的尺子是涂黑与折痕：四十一盏、十七盏、十一张、一处——灯亮着的地方有人看着，涂黑的地方有人不想被看着。',
 {'event:k47f_lamp_41': 1, 'event:k47f_lamp_17': 1, 'event:k47f_photo_11': 1,
  'event:k47f_stance_2row': 1, 'event:k47f_5th_first': 1, 'event:k47f_corner_4_3': 1,
  'event:k47f_date_14y': 1, 'event:k47f_curl_in': 1, 'event:k47f_black_pierce': 1,
  'event:k47f_pencil_erased': 1},
 [{'w': ['event:k45f_black_3_layer'], 't': '这一处只有一层黑，比底片那三层薄，薄到能看出笔是斜着走的。'},
  {'w': ['event:k43e_lamp_26_9'], 't': '回廊那边二十六盏亮九盏，这里四十一盏亮十七盏——两处的比例差不多。'},
  {'w': ['event:pot_tag_3yr'], 't': '相角上贴的签是三年一换的那种，换过两回，旧签还压在底下。'},
  {'w': ['event:k43d_sheet_41'], 't': '四十一张那一摞里缺两张，缺的正是照片上第一排的两个。'}],
 'vx4', host='x3f')

# 五章 · 层与门缝：第五层那段
sec('b47g', '第五章 · 心渊回廊', 'dark', '旁白',
 '第五层比下面四层窄，窄了一条腿的宽度。踏杆还在，抬起来二十八公分一级。\n你按层数量：门框上三颗钉，缝里透一缕光，光的方向从上往下斜。顶上有个通风口，格栅九格，两格堵着。\n铁锈一片，从门轴往下走，走到第五层那条灰线就断了。灰线断的地方有一个手掌印，印子朝下，五指分开。\n缝里那缕光在动，动得很慢，是有人在上一层走。',
 '五章的尺子是层与门缝：二十八公分、三颗钉、九格、一缕光——量完缝，才配谈过去不过得去。',
 {'event:k47g_narrow_leg': 1, 'event:k47g_rise_28cm': 1, 'event:k47g_nail_3': 1,
  'event:k47g_light_sliver': 1, 'event:k47g_vent_9_2': 1, 'event:k47g_rust_from_hinge': 1,
  'event:k47g_chalk_break_5': 1, 'event:k47g_palm_5': 1, 'event:k47g_light_moving': 1,
  'event:k47g_step_bar_kept': 1},
 [{'w': ['event:k45g_step_7'], 't': '上一段是七级，这一段只剩五级，第七级的边角塌在那里没人补。'},
  {'w': ['event:k43e_chalk_break_3'], 't': '底下的灰线断在第三层，这里的断在第五层——一根线断了两次。'},
  {'w': ['event:k45g_paper_jam'], 't': '那片纸还夹在缝里，位置没动，边上起的毛比上次长了一点。'},
  {'w': ['person:wuzi'], 't': '手掌印的大小和他的一样，印子朝下，说明他是从上面按下来的。'}],
 'g4y', host='g4m')

# 终章 · 秒与心跳：面板与编号
sec('b47h', '终章 · 星轨尽头', 'cold', '旁白',
 '面板上排着四百一十三个编号，每个编号下面一格，格格里写血型。\n你按秒数：脉冲三秒一次，心跳五十二下，备用电剩两格。编号末四位是 0412，和停掉的那只秒表一样。\n星轨亮七颗，第七颗比别的暗，暗得像是刚被点过又没点透。舱门把手三处磨亮，磨的位置都在同一个高度。\n记录表有一格空着，签字栏两个名字，一个签了全名，一个只签了姓。',
 '终章的尺子是秒与心跳：四百一十三、三秒、五十二、七颗——数得出来的都在撑，数不出来的在等。',
 {'event:k47h_panel_413': 1, 'event:k47h_pulse_3s': 1, 'event:k47h_hr_52': 1,
  'event:k47h_spare_2': 1, 'event:k47h_no_0412': 1, 'event:k47h_star_7_dim': 1,
  'event:k47h_handle_3worn': 1, 'event:k47h_same_height': 1, 'event:k47h_sheet_blank_cell': 1,
  'event:k47h_sign_2': 1},
 [{'w': ['event:k45h_sec_240'], 't': '那二百四十秒里心率爬到五十一，这里五十二，多出来的一下没人记。'},
  {'w': ['event:stopwatch_0412'], 't': '编号末四位和那只停掉的秒表一样，秒表停在 04:12。'},
  {'w': ['event:k43f_battery_2red'], 't': '那边电池剩两格是红的，这边的备用电也剩两格，灯是黄的。'},
  {'w': ['person:mingyan'], 't': '签字栏只签姓的那个是明焰，姓写得比名用力。'}],
 't3', host='t2')

# 结局 · 余音名字
sec('b47i', '结局 · 余音', 'cold', '旁白',
 '最后那页纸上有三个名字。第一个写全了，第二个划掉了，第三个只剩一个姓。\n日期写了三处，两处一致，第三处差一天。落款单位盖了半枚章，印章压到纸边就断了。纸张折过三折，折痕都压在同一行字上。\n装信封一只，封口没粘，胶水干了，干成一道透明的痕。字迹是两种，一种写得慢，一种写得快。\n写全的那个名字下面，有人用指甲轻轻划了一道。',
 '结局的尺子是余音名字：三个、两处、半枚、三折——名字留得下来的，都是别人替他写的。',
 {'event:k47i_name_3': 1, 'event:k47i_name_full': 1, 'event:k47i_name_crossed': 1,
  'event:k47i_name_surname': 1, 'event:k47i_date_3': 1, 'event:k47i_date_diff_1': 1,
  'event:k47i_stamp_half': 1, 'event:k47i_fold_3': 1, 'event:k47i_envelope_1': 1,
  'event:k47i_glue_dry': 1, 'event:k47i_hand_2': 1},
 [{'w': ['event:k45c_receipt_0417'], 't': '半枚章和那张 0417 收据上的红章是同一枚，缺口对得上。'},
  {'w': ['event:k43b_bed_7'], 't': '第三个只剩姓的那个名字，写法和七号床腕带上那道没写名字的一样。'},
  {'w': ['event:k45e_page_48_missing'], 't': '缺的那一页正是写名字的那一页，毛边朝装订侧。'},
  {'w': ['event:sugar'], 't': '信封里没别的东西，只有一粒糖，糖纸是折过的。'}],
 'f2b', host='f2a', wreq={'event:k43b_bed_7': 1}, wfail='f2b')


def main():
    files = {}
    for f in ('src/story.part1.json', 'src/story.part2.json'):
        p = ROOT / f
        files[f] = (p, json.loads(p.read_text(encoding='utf-8')))
    where = {}
    for f, (p, d) in files.items():
        for k in d['nodes']:
            where[k] = f
    add = {f: {} for f in files}
    for nid, d, host in SECT:
        f = where[host]
        nd = files[f][1]['nodes'][host]
        assert nd.get('n') == d['n'], (host, nd.get('n'), d['n'])
        nd['n'] = nid
        add[f][nid] = d
    for f, new in add.items():
        files[f][1]['nodes'].update(new)
    for f, (p, d) in files.items():
        p.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
        print(f, '加', len(add[f]), '节')
    print('键合计', sum(len(d['wset']) for _, d, _ in SECT))


if __name__ == '__main__':
    main()
