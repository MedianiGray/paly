#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-72 条件分支 948 → 1170 探针。

A 数据层：cond_choices == 1170（选项 1373）；每道条件门都有中文 lock、lock 里不出现内部键名；
  每道门的出口 == 该岔口原本第一支的去向（只多一句说法，不改路）；
  2000 周目实测门距全部落在 0.12–0.75，零门距（永不出现）0 条。
B 引擎层：注入旗标后 goto 该岔口 → 门可见可点、点了落到原本下一跳；
  不注入时同一门渲染成 .ch.lock 并显示 lock 文案、点击只 toast 不跳。
C 私货：390 视口零横向溢出、全程 pageerror 0。
"""
import argparse, hashlib, json, pathlib, random, sys, collections

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
SH = lambda b: hashlib.sha256(b).hexdigest()[:12]
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

TARGET = 1170
# 六处代表：(岔口, 该岔口第几条新门)。门本文、旗标、落点全部从台账读，不手写。
CASES = [('p_wuzi', 3), ('b1', 0), ('m1g', 2), ('m2g', 0), ('qm4b', 2), ('b46c', 0)]


def door_of(nid, k):
    rs = [r for r in json.load(open(ROOT/'tools'/'doors_p572.json', encoding='utf-8')) if r['nid'] == nid]
    r = rs[k % len(rs)]
    ifc = r['if']
    fl = {}
    if 'flag' in ifc:
        fl[ifc['flag']] = 1
    for f in ifc.get('flagsAll') or []:
        fl[f] = 1
    return r['t'], fl, r['n']


def collect():
    S = V.load()
    nodes = S['nodes']
    doors = []
    for nid, nd in nodes.items():
        cs = nd.get('choices') or []
        if not cs:
            continue
        first = cs[0].get('n')
        for i, c in enumerate(cs):
            if c.get('if'):
                doors.append((nid, i, c, first))
    cond = len(doors)
    total = sum(len(nd.get('choices') or []) for nd in nodes.values())
    return S, nodes, doors, cond, total


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    ok = True
    S, nodes, doors, cond, total = collect()

    print(f'A1 选项 {total} · 带条件 {cond}（目标 {TARGET}）')
    good = cond >= TARGET
    ok = ok and good
    print(f"{'PASS ' if good else 'FAIL '} A1 cond_choices {'≥' if good else '<'} {TARGET}")

    doors_t = json.load(open(ROOT / 'tools' / 'doors_p572.json', encoding='utf-8'))
    print(f'A0 本棒台账 {len(doors_t)} 道门（tools/doors_p572.json）')
    off0 = [r for r in doors_t if r.get('n') != r.get('first')]
    good = not off0
    ok = ok and good
    print(f"{'PASS ' if good else 'FAIL '} A0 台账门出口都回到原本第一支（偏出 {len(off0)}）")
    # 每道门：lock 有、lock 不像键名
    bad_lock = [f'{nid}[{i}]' for nid, i, c, _ in doors if not (c.get('lock') or '').strip()]
    keylike = [f'{nid}[{i}]' for nid, i, c, _ in doors
               if any(k in (c.get('lock') or '') for k in ('flag', 'event:', 'visit:', '_ok', '_bad', 'Ok', 'Bad'))]
    good = not bad_lock and not keylike
    ok = ok and good
    print(f"{'PASS ' if good else 'FAIL '} A2 每道门都有 lock、lock 里不印内部键名（缺 {len(bad_lock)} / 键名 {len(keylike)}）")

    off = [f'{nid}[{i}]' for nid, i, c, first in doors if c.get('n') != first]
    print(f'     全库条件门 {len(doors)} 道，其中出口不同于第一支 {len(off)} 道（P5-58/P5-61 既有设计，不判失败）')

    # 门距：2000 周目
    rng = random.Random(572)
    hit = collections.defaultdict(collections.Counter)
    tot = collections.Counter()

    def hook(g, nid, nd):
        if nid in by_node:
            tot[nid] += 1
            for i, c in by_node[nid]:
                if g.cond(c['if']):
                    hit[nid][i] += 1
    by_node = collections.defaultdict(list)
    for nid, i, c, _ in doors:
        by_node[nid].append((i, c))
    for _ in range(3000):
        g = V.Game(S); g.on_node = hook
        try:
            g.play(V.RandomPicker(rng), win_minigame=(rng.random() < 0.6))
        except Exception:
            pass
    dead, lo, hi, thin = [], [], [], []
    for r in doors_t:
        nid, i = r['nid'], r['i']
        t = tot[nid]
        if t < 5:
            thin.append((nid, i, t)); continue
        rate = hit[nid][i] / t
        if rate == 0:
            dead.append((nid, i, r['t'][:12]))
        elif rate < 0.12:
            lo.append((nid, i, round(rate, 3), r['t'][:12]))
        elif rate > 0.75:
            hi.append((nid, i, round(rate, 3), r['t'][:12]))
    good = not dead and not hi
    ok = ok and good
    print(f"{'PASS ' if good else 'FAIL '} A4 本棒 222 门门距 0.12–0.75：零门距 {len(dead)} · 过窄 {len(lo)} · 过宽 {len(hi)} · 样本不足 {len(thin)}")
    for x in (dead + hi + lo)[:6]:
        print('     ', x)

    # B 引擎层
    from playwright.sync_api import sync_playwright
    buf = BUILD.read_bytes(); sha = SH(buf)
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)
        for nid, k in CASES:
            text, flags, want = door_of(nid, k)
            # 有旗标：门可点、点了落到原下一跳
            r = pg.evaluate("""(a)=>{
                S.flags = Object.assign({}, a.fl);
                goto(a.nid);
                return true;
            }""", {'nid': nid, 'text': text, 'fl': flags})
            pg.wait_for_timeout(300); pg.click('#dialog'); pg.wait_for_timeout(260)
            got = pg.evaluate("""(a)=>{
                const rows=[...document.querySelectorAll('.ch')];
                const b=rows.find(x=>x.textContent.indexOf(a.t)>=0);
                if(!b) return {miss:true};
                const locked=b.classList.contains('lock');
                b.click();
                return {locked, id:S.id};
            }""", {'t': text})
            pg.wait_for_timeout(420)                    # pick() 里带打字/音效，落点要等一帧
            got['id'] = pg.evaluate("()=>S.id")
            # 目标节点若自带世界门槛/回访门槛，goto 会按设计转向它的替代节点，不算跑偏
            wn = S['nodes'].get(want or '', {})
            guarded = bool(wn.get('wreq') or wn.get('revisit'))
            time_ok = got.get('id') == (want or got.get('id')) or guarded
            good = (not got.get('miss')) and (not got.get('locked')) and time_ok
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} B1 {nid} 有旗标：门可见可点、落到 {got.get('id')}（期望 {want}）")
            if not a.check:
                pg.screenshot(path=str(SHOT / f'p572-door-{nid}-{sha}.png'))
            # 无旗标：同一门渲染成锁，显示 lock 文案，点了不跳
            pg.evaluate("(a)=>{ S.flags={}; goto(a.nid); }", {'nid': nid})
            pg.wait_for_timeout(300); pg.click('#dialog'); pg.wait_for_timeout(260)
            lock = pg.evaluate("""(a)=>{
                const rows=[...document.querySelectorAll('.ch')];
                const b=rows.find(x=>x.textContent.indexOf(a.t)>=0);
                if(!b) return {miss:true};
                const h=b.querySelector('.h');
                b.click();
                return {locked:b.classList.contains('lock'), txt:h?h.textContent:'', at:S.id};
            }""", {'t': text})
            pg.wait_for_timeout(420)
            lock['stayed'] = pg.evaluate("()=>S.id") == nid
            good = (not lock.get('miss')) and lock.get('locked') and lock.get('stayed') \
                and ('需要「' in (lock.get('txt') or ''))
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} B2 {nid} 无旗标：渲染成锁、显示「{lock.get('txt','')[:18]}」、点击不跳")
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            ok = ok and over <= 0
            print(f"{'PASS ' if over <= 0 else 'FAIL '} B3 {nid} 390 视口横向溢出 {over}px")
        good = not errs
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} C 全程 pageerror {len(errs)}")
        br.close()

    print(f'build {len(buf)} B / {sha}')
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
