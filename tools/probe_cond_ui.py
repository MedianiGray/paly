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

        def show(nid, flags, world):
            pg.evaluate("""([n,fl,wd])=>{
                S.chars = S.chars || {};
                S.flags = Object.assign({}, fl);
                S.world = Object.assign({}, wd);
                S.id = n; goto(n);
                if (typeof finishTyping === 'function') finishTyping();
            }""", [nid, flags, world])
            pg.wait_for_timeout(260)

        def rows():
            return pg.eval_on_selector_all('#choices button.ch',
                """els=>els.map(e=>({t:e.innerText||'', lock:e.classList.contains('lock')}))""")

        def cur():
            return pg.evaluate("()=>S.id")

        for nid, flag, lockword, target, phrase, world in CASES:
            # ① 没旗标：必须还在，但锁着、且锁文案可见
            show(nid, {}, world)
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
            # ② 给了旗标：不锁，点下去到约定节点
            show(nid, {flag: True}, world)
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
            print(f"{'PASS ' if passed else 'FAIL '}{nid}: 缺旗标锁着={locked} 点了没走={stayed} 有旗标解锁={unlocked} 走到{target}={went} 溢出={over}px")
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
