#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""条件选项（带 lock 的岔口）浏览器实测：P5-16 十条 + P5-22 十三条，共二十三条逐条两态。

每条都要在真引擎里跑两遍：
  ① 旗标没拿到 → 那条选项必须**在**，但带 lock 类、且把人话锁文案印出来（玩家知道缺什么）；
  ② 旗标拿到 → 同一条不带 lock，点下去真的走到约定的下一个节点。
只验"拿到就出现"不够：永远出现的选项和永远锁着的选项，在这一条里都算过。

用法：python3 tools/probe_cond_ui.py [--check]
"""
import argparse, hashlib, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'

# (节点, 需要的旗标, 锁文案里的关键短语, 点下去应到的节点, 选项正文短语)
CASES = [
    ('b5',   'brave',          '冲进走廊的那点胆',      'b6',         '先关西区那扇防火门', {'event:memory_seen': 1, 'event:forbidden': 1}),
    ('m3x',  'calm',           '先关阀再救人的那份稳',   'm3a',        '先关掉机舱电瓶的搭铁', {}),
    ('m2a',  'id_cap',         '财团顾问',              'm2b',        '让信托把凭证压在', {}),
    ('m5',   'id_sci',         '科研助手',              'm5b',        '先把流水线的急停', {}),
    ('m7',   'align_plates',   '并齐过号牌',            'c_standoff', '把钥匙穿进号牌上那个孔', {'event:forge_key': 1}),
    ('w2',   'keep_old_ticket','最旧的水票',            'w2a',        '把自己欠过的那一笔', {'event:wound_open': 1}),
    ('w3',   'read_watermark', '水波纹',                'w3a',        '照水票那套看法', {}),
    ('x2',   'sawStar',        '看过她数星轨',           'x2c',        '糖纸有没有折角', {}),
    ('g1a',  'ask_dented',     '凹了的弹壳',            'g1x',        '把两条线之间的宽度量一遍', {}),
    ('t12',  'ask_pliers',     '回廊第一层问过那把钳子',  't13',        '两把钥匙的齿', {}),
    # P5-22 十三条：给此前没有条件选项的岔口各补一条
    ('b2',   'id_cap',         '财团顾问那张签字权',     'b2a',        '用财团那张签字权', {}),
    ('b7',   'legalPlan',      '把它变成合法的',        'chX',        '名单留一份给她', {}),
    ('m1',   'askList',        '问过那份宾客名单',       'm1a',        '按宾客名单挑位置', {}),
    ('m1a',  'sawChart',       '明焰抽屉里见过那张曲线图','m1b',        '把「待送」那张纸条翻过来', {}),
    ('m3',   'askRisk',        '这次的风险有多大',       'm3a',        '先拆座椅安全带', {'event:star_map': 1}),
    ('c1g',  'askPower',       '这权力是谁给的',        'c2',         '把第三格歪掉的铁丝压回去', {}),
    ('qc3',  'ask_same_type',  '同类的人是不是都这样写',  'c3a',        '先看她写的「补」字', {}),
    ('z1m',  'betray_b',       '把事揽到自己身上',       'z1b',        '把她的回答往自己身上引', {}),
    ('w4',   'keepMoli',       '答应过替她养那盆花',     'w4a',        '先问她记不记得窗台上那盆茉莉', {}),
    ('w6',   'acceptWuzi',     '替她保管那份名单',       'w6a',        '把照片背面的字念出来', {'event:brand': 1}),
    ('x1',   'starMapWon',     '赢下那张星图',          'x2',         '记账本上的星号', {}),
    ('x4',   'starMapMissed',  '星图上失过一次手',       'x5',         '先数环道上亮着的灯', {'event:wound_open': 1}),
    ('r_med','ask_coin',       '停尸间问过那枚硬币',      'c_standoff', '把口袋那枚硬币放在她报告边上', {'event:forge_key': 1}),
    # P5-32 十六条：给原本一条条件都没有的岔口各补一条（目标取该岔口已有选项之一）
    ('p_answer','calm','在走廊上先关阀再回话的那点稳','p_lift','按一遍采样盒的卡扣',{}),
    ('p_brief','brave','冲进走廊看过那片火','p_id','要下到多深',{}),
    ('p_id','askRisk','在简报室问过风险有多大','p_badge','各要背多大的雷',{}),
    ('p_wuzi','id_sci','科研助手那张临时证','p_xiaoman','翻过来给她看',{}),
    ('p_xiaoman','metWuzi','瓦砾边叫住过那个清洁工','p_dawn','瓦砾边收进袋里的那块',{}),
    ('p_mingyan','sawStar','看过她数星轨','ch1','昨夜数到停的那颗星',{}),
    ('qw4b','starMapWon','赢下过那张星图','k8','星图上少的那一颗',{}),
    ('w7','ask_missing_file','问过那份缺页的调阅记录','k10','缺的那页页码',{}),
    ('qx5c','keep_old_ticket','还留着那张最旧的水票','x5h','压在锅沿上',{}),
    ('x7','sawStar','看过她数星轨','g0','像看她数星轨那样',{}),
    ('g2a','ask_pliers','问过回廊里那把钳子的下落','g2x','兜里那把钳子还在不在',{}),
    ('j29h','metWuzi','听过雾子教怎么看线缆标签','b29t','先看标签，再看灯',{}),
    ('cs_r','sawLog','翻过医疗部那本值班日志','sms2','摊在两人中间',{}),
    ('f1x','askBrand','问过那枚胸针背面浅了一线的刻字','f2','胸针背面那串浅了一线的数字',{}),
    ('w2x','ask_missing_file','问过档案室缺的那一页','w3','档案室缺页那件事',{}),
    ('w6x','starMapWon','赢下过那张星图','w7','拿赢下来的星图换',{}),
    # P5-34 二十条：换门类再补一层（问过的记忆 / 学过的手法 / 欠过的账 / 选过的代价）
    ('p_blast','p11_qwake_0','值班册上补签过第七行','p_save','先报机型编号',{}),
    ('qmed','p11_qwake_1','四十七个咖啡袋','p_answer','棉签头按月份数一遍',{}),
    ('b3','calm','走廊上先关阀再回话','b4','共振的速率压低一层',{}),
    ('qc5','ask_urgent','那个「急」字是谁写的','c5a','也写在这张单子上',{}),
    ('qz2','ask_urgent','那个「急」字是谁写的','z2b','也在这张便签上',{}),
    ('qm3a','sawTank','推门看过那个水箱','m3b','在火里响不响',{}),
    ('qm4b','ask_coin','那枚硬币是谁留的','m4c','立在账本边上',{}),
    ('qm6a','ask_same_type','为什么把同一型的分开挂','m6g','按型号分的先后',{}),
    ('qx1a','ask_blank_rows','那四格为什么没人敢签','x1m','最后那几页为什么也没人签',{}),
    ('qx3b','ask_borrower','借枪的人是谁','x3h','借过同一把枪',{}),
    ('x5','learn_tube','学过她捋管子那一下','x5c','捏一遍她手腕的脉',{}),
    ('g0','deletePower','选过删掉她的能力','g0x','四个人的心跳排一遍',{}),
    ('qg1x','wound_b5','用过粒子共振续她的心跳','g1m','门缝压到三指',{}),
    ('g3a','deletePower','选过删掉她的能力','g3x','按普通人的顺序点',{}),
    ('g4a','knows_pry','斜缝那道漆是谁撬的','g4x','比给六颗星看',{}),
    ('qt4','sawTank','推门看过那个水箱','t5','像听水箱那样听它响',{}),
    ('b6x','wound_b5','用过粒子共振续她的心跳','c9','左手指节上还剩几下',{}),
    ('qc7','scarSeen','右手虎口那道旧疤','vx1','第二道门把手摸一遍',{}),
    ('x4x','ask_noise_ch','杂音那两个频道是谁在用','x5','那两个频道还在不在响',{}),
    ('cs_x','brave','冲进走廊看过那片火','sms2','站到枪口和门之间',{}),
    # P5-36 二十五条：门换成 allTrust / flagsAll / flagsCount / notFlag 三类一起上
    ('qc9','','四个人的信任都至少一格','c10a','手背上把编号写一遍',{},{'flags':{},'trust':1}),
    ('qc9','mark_volume','在档案上调过卷号','c10a','补个卷标',{},{'flags':{'mark_volume':True},'trust':0}),
    ('qc9','sawTank','推门看过那个水箱','c10a','涂黑那层墨对着灯照一遍',{},{'flags':{'sawTank':True},'trust':0}),
    ('b5x','scarSeen','右手虎口那道旧疤','c6','记住她切回路的顺序',{},{'flags':{'scarSeen':True},'trust':0}),
    ('b5x','','四个人的信任都至少一格','c6','把频率让出去一半',{},{'flags':{},'trust':1}),
    ('qk2','ask_coin','那枚硬币是谁留的','w1b','跟那枚硬币是不是一路来的',{},{'flags':{'ask_coin':True},'trust':0}),
    ('qk2','read_coin_year','认得硬币背面的年份','w1b','认这两位数是几几年的',{},{'flags':{'read_coin_year':True},'trust':0}),
    ('qk2','','硬币、缺页、借枪里至少问过两件','w1b','把这几件事并在一起问',{},{'flags':{'ask_coin':True,'ask_borrower':True},'trust':0}),
    ('qw2a','ask_borrower','问过借枪的人是谁','w2b','借枪那晚是不是也没吃上饭',{},{'flags':{'ask_borrower':True},'trust':0}),
    ('qw2a','saw_worn_key','看过那把磨秃的钥匙','w2b','筷子磨的是哪一头',{},{'flags':{'saw_worn_key':True},'trust':0}),
    ('qw2a','','四个人的信任都至少一格','w2b','先把面拨一半给她',{},{'flags':{},'trust':1}),
    ('qk4','ask_borrower','问过借枪的人是谁','w3','那个人受的伤',{},{'flags':{'ask_borrower':True},'trust':0}),
    ('qk4','ask_missing_file','问过那份缺页的调阅记录','w3','跟药箱一起摆出来',{},{'flags':{'ask_missing_file':True},'trust':0}),
    ('qk4','','硬币和借枪两件事都问过','w3','两件事一起摊开问',{},{'flags':{'ask_coin':True,'ask_borrower':True},'trust':0}),
    ('r_store','starMapMissed','星图上失过一次手','x2','看一眼招牌上的字',{},{'flags':{'starMapMissed':True},'trust':0}),
    ('r_store','','四个人的信任都至少两格','x2','先回柜台把灯关了',{},{'flags':{},'trust':2}),
    ('r_store','','没冲进走廊的那一次','x2','先扶住门再出去',{},{'flags':{},'trust':0},{'flags':{'brave':True},'trust':0}),
    ('x2r','starMapMissed','星图上失过一次手','x3','先把糖纸的折痕认清',{},{'flags':{'starMapMissed':True},'trust':0}),
    ('x2r','','四个人的信任都至少三格','x3','把糖纸摊在膝盖上',{},{'flags':{},'trust':3}),
    ('x2r','ask_coin','那枚硬币是谁留的','x3','硬币还在不在药盒里',{},{'flags':{'ask_coin':True},'trust':0}),
    ('qz4b','metWuzi','瓦砾边叫住过那个清洁工','z4y','先看纸的折向',{},{'flags':{'metWuzi':True},'trust':0}),
    ('qz4b','sawTank','推门看过那个水箱','z4y','先量这三张纸的边距',{},{'flags':{'sawTank':True},'trust':0}),
    ('qz4b','','「急」字和同型分开挂两件事都问过','z4y','一起摆给岑',{},{'flags':{'ask_urgent':True,'ask_same_type':True},'trust':0}),
    ('qz5','ask_missing_file','问过那份缺页的调阅记录','z6y','页码跟这段波形对上',{},{'flags':{'ask_missing_file':True},'trust':0}),
    ('qz5','ask_urgent','那个「急」字是谁写的','z6y','也写在这份记录上',{},{'flags':{'ask_urgent':True},'trust':0}),
]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    b = BUILD.read_bytes(); sha = hashlib.sha256(b).hexdigest()[:12]
    ok = True
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)

        def show(nid, flags, world, trust=0):
            pg.evaluate("""([n,fl,wd,t])=>{
                S.chars = S.chars || {};
                for (const k in S.chars) S.chars[k].trust = t;
                S.flags = Object.assign({}, fl);
                S.world = Object.assign({}, wd);
                S.id = n; goto(n);
                if (typeof finishTyping === 'function') finishTyping();
            }""", [nid, flags, world, trust])
            pg.wait_for_timeout(260)

        def rows():
            return pg.eval_on_selector_all('#choices button.ch',
                """els=>els.map(e=>({t:e.innerText||'', lock:e.classList.contains('lock')}))""")

        def cur():
            return pg.evaluate("()=>S.id")

        for case in CASES:
            nid, flag, lockword, target, phrase, world = case[:6]
            on = case[6] if len(case) > 6 else {'flags': {flag: True}, 'trust': 0}
            off = case[7] if len(case) > 7 else {'flags': {}, 'trust': 0}
            # ① 状态不满足：必须还在，但锁着、且锁文案可见
            show(nid, off.get('flags') or {}, world, off.get('trust') or 0)
            base = cur()
            rs = rows()
            hit = [r for r in rs if phrase in r['t']]
            locked = bool(hit) and hit[0]['lock'] and (lockword in hit[0]['t'])
            # 点它不能走（点了只 toast）
            if hit:
                pg.evaluate("""(ph)=>{
                    const bs=[...document.querySelectorAll('#choices button.ch')];
                    const t=bs.find(x=>(x.innerText||'').includes(ph)); if(t) t.click();
                }""", phrase)
                pg.wait_for_timeout(150)
            stayed = cur() == base
            # ② 状态满足：不锁，点下去到约定节点
            show(nid, on.get('flags') or {}, world, on.get('trust') or 0)
            rs2 = rows()
            hit2 = [r for r in rs2 if phrase in r['t']]
            unlocked = bool(hit2) and not hit2[0]['lock']
            if hit2:
                pg.evaluate("""(ph)=>{
                    const bs=[...document.querySelectorAll('#choices button.ch')];
                    const t=bs.find(x=>(x.innerText||'').includes(ph)); if(t) t.click();
                }""", phrase)
                pg.wait_for_timeout(320)
            went = cur() == target
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            passed = locked and stayed and unlocked and went and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{nid}: 状态不符锁着={locked} 点了没走={stayed} 状态满足解锁={unlocked} 走到{target}={went} 溢出={over}px")
            if not a.check and nid in ('b5', 'm3x', 'w2', 't12'):
                show(nid, {}, world)
                pg.screenshot(path=str(SHOT / f'cond-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
