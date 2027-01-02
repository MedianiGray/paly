#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-55 条件门浏览器实测：二十处岔口叠的一百二十道门。

判据：
  A 数据层（离线，全 120 条）：门在宿主节点上、目标 n 真存在、带 lock、
    宿主末端仍至少留一条无 if 出路；
  B 引擎层（真浏览器，抽样十二条，覆盖 单旗标 / 两旗标合 / 前置旗标）：
    ① 条件不满足 → 选项仍在（玩家知道缺什么）、带 lock、锁文案可见、点了不走；
    ② 条件满足 → 解锁，点下去真走到约定节点；
  C 溢出：390 视口不横向溢出。
"""
import argparse, hashlib, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'; SHOT = ROOT / 'docs' / 'screens'
sys.path.insert(0, str(ROOT / 'tools')); sys.path.insert(0, str(ROOT / '_tmp'))
import verify as V
from p555_data import GATES

# (宿主, 条件, 锁文案片段, 目标, 选项正文片段, 世界键)
CASES = [
    ('z2d',  {'flag': 'ask_same_type'}, '问过是不是同一型号', 'z4c', '照问型号那套', {}),
    ('qz2',  {'flag': 'spectrumOk'}, '频谱那一关过了', 'z2b', '把两处时间的刻度差', {}),
    ('qm3a', {'flag': 'ask_coin'}, '问过那枚硬币', 'm3b', '当硬币那样数一遍', {}),
    ('x7',   {'flag': 'keep_old_ticket'}, '留着那张旧水票', 'g0', '压在旧水票的折边上', {}),
    ('x5',   {'flag': 'learn_tube'}, '学过捋管子的手法', 'x5c', '先按她的手腕试一遍脉', {}),
    ('w7',   {'flag': 'ask_unlabeled'}, '问过没标签的东西', 'k10', '没写名字的那几页我也记得',
     {'event:wound_open': 1}),
    ('w4',   {'flag': 'metWuzi'}, '见过雾子', 'k7', '把「雾子」先叫一遍再答', {'event:brand': 1}),
    ('w3',   {'flag': 'read_coin_year'}, '读过年份', 'w3a', '哪一年的', {}),
    ('w1',   {'flag': 'mark_volume'}, '量过容量', 'w1b', '大约几指宽', {'event:wound_open': 1}),
    ('t12',  {'flagsAll': ['ask_pliers', 'calm']}, '问过钳子，也沉住气', 't13', '再问一次代价', {}),
    ('g5',   {'flagsAll': ['felt_draft', 'ask_pliers']}, '摸过穿堂风，也问过钳子', 'sms4', '给四个人排前后', {}),
    ('b7',   {'flagsAll': ['calm', 'learn_tube']}, '沉住气，也学过捋管子的手法', 'chX', '顺完再压回抽屉', {}),
]
FLAGSET = {
    'ask_same_type': 1, 'spectrumOk': 1, 'ask_coin': 1, 'keep_old_ticket': 1, 'learn_tube': 1,
    'ask_unlabeled': 1, 'metWuzi': 1, 'read_coin_year': 1, 'mark_volume': 1, 'ask_pliers': 1,
    'calm': 1, 'felt_draft': 1,
}


def data_layer():
    """全 120 道门的数据层断言。"""
    S = V.load()
    bad, n_gate, hosts = [], 0, 0
    for h, gates in GATES.items():
        hosts += 1
        nd = S['nodes'].get(h)
        if not nd:
            bad.append(f'{h}: 宿主不存在'); continue
        chs = nd.get('choices') or []
        plain = [c for c in chs if isinstance(c, dict) and not c.get('if') and not c.get('lock')]
        if not plain:
            bad.append(f'{h}: 末端没有无 if 出路')
        for cond, lock, txt, tgt in gates:
            n_gate += 1
            if not any(isinstance(c, dict) and c.get('t') == txt and c.get('lock') == lock and c.get('if') == cond for c in chs):
                bad.append(f'{h}: 门「{txt}」没找到')
            if tgt not in S['nodes']:
                bad.append(f'{h}: 目标 {tgt} 不存在')
    return n_gate, hosts, bad


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    n_gate, hosts, bad = data_layer()
    print(f'A 数据层：{n_gate} 道门 / {hosts} 处岔口 · 问题 {len(bad)}')
    for x in bad:
        print('  ', x)
    from playwright.sync_api import sync_playwright
    b = BUILD.read_bytes(); sha = hashlib.sha256(b).hexdigest()[:12]
    ok = not bad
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

        def click(phrase):
            pg.evaluate("""(ph)=>{
                const bs=[...document.querySelectorAll('#choices button.ch')];
                const t=bs.find(x=>(x.innerText||'').includes(ph)); if(t) t.click();
            }""", phrase)

        for case in CASES:
            nid, cond, lockword, target, phrase, world = case
            need = dict(FLAGSET)
            for k in list(cond.values()):
                if isinstance(k, list):
                    for f in k: need.setdefault(f, 1)
            for k, v in cond.items():
                if k == 'flag': need[v] = 1
            off = {}
            # ① 条件不满足
            show(nid, off, world)
            base = cur(); rs = rows()
            hit = [r for r in rs if phrase in r['t']]
            locked = bool(hit) and hit[0]['lock'] and (lockword in hit[0]['t'])
            if hit: click(phrase); pg.wait_for_timeout(150)
            stayed = cur() == base
            # ② 条件满足（只给这道门真需要的）
            on = {f: 1 for f in (cond['flagsAll'] if 'flagsAll' in cond else [cond['flag']])}
            show(nid, on, world)
            rs2 = rows(); hit2 = [r for r in rs2 if phrase in r['t']]
            unlocked = bool(hit2) and not hit2[0]['lock']
            if hit2: click(phrase); pg.wait_for_timeout(320)
            went = cur() == target
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            passed = locked and stayed and unlocked and went and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{nid}: 锁着={locked} 没走={stayed} 解锁={unlocked} 到{target}={went} 溢出={over}px")
        # 抽样截图：一处锁住态、一处解锁态
        for nid, cond, _, _, phrase, world in CASES[:2]:
            show(nid, {}, world)
            pg.screenshot(path=str(SHOT / f'cond555-{nid}-lock-{sha}.png'))
            on = {f: 1 for f in (cond['flagsAll'] if 'flagsAll' in cond else [cond['flag']])}
            show(nid, on, world)
            pg.screenshot(path=str(SHOT / f'cond555-{nid}-open-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
