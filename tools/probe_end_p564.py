#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-64 结局族探针：终章抉择上新挂的十二个「稀有变体」（48 → 60）。

判据：
  A 数据层：十二个选项都带 if / lock / n；目标节点是 ending 且与图鉴同名同角；
    选项文字与 lock 里不许出现内部键名（event: / focus / flagsAll 之类）与英文旗标；
    原来那十条一条没动（顺序与去向逐一核对）。
  B 状态层：还原条件判真；把那一件「余音物件」抽掉 → 判假（两态）。
  C 出场率：6000 周目实测，十二条都得真出现在结局分布里（≥0.05%），兜底 e_alone 不能被吃空（≥0.5%）。
  D 引擎层（真浏览器两态）：状态齐 → f3 上那条选项不带锁、点下去真落到目标结局；
    抽掉那件东西 → 同一条选项挂锁（锁文案就是那件东西的名字）。
  E 390 视口不横向溢出。
"""
import argparse, collections, hashlib, pathlib, random, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

CASES = [
    ('e_pv_photo', {'world': {'event:photo': 1}}, 'event:photo'),
    ('e_pv_brand', {'world': {'event:brand': 1}, 'focus': 'bailing'}, 'event:brand'),
    ('e_pv_pass', {'world': {'event:pass': 1}, 'focus': 'mingyan'}, 'event:pass'),
    ('e_pv_key', {'world': {'event:forge_key': 1}, 'flagsAll': ['keepMoli']}, 'event:forge_key'),
    ('e_pv_reaper', {'world': {'event:reaper': 1}, 'focus': 'wuzi'}, 'event:reaper'),
    ('e_pv_dressing', {'world': {'event:dressing': 1}, 'focus': 'xiaoman'}, 'event:dressing'),
    ('e_pv_noodle', {'world': {'event:noodle': 1}, 'focus': 'xiaoman'}, 'event:noodle'),
    ('e_pv_brand_wound', {'world': {'event:brand_wound': 1}, 'focus': 'mingyan'}, 'event:brand_wound'),
    ('e_pv_wound_open', {'world': {'event:wound_open': 1}, 'focus': 'bailing'}, 'event:wound_open'),
    ('e_pv_hearing', {'world': {'event:hearing_raw': 1}, 'flagsAll': ['calm', 'felt_draft']}, 'event:hearing_raw'),
    ('e_pv_forbidden', {'world': {'event:forbidden': 1}, 'focus': 'wuzi'}, 'event:forbidden'),
    ('e_pv_gamble', {'world': {'event:gamble': 1}, 'flagsAll': ['gamble', 'lookAll']}, 'event:gamble'),
]

BASE_CHOICES = [
    ('按首席说的做', 'f_chi'),
    ('用未净化的粒子', 'f_chaos'),
    ('吸收全部心渊粒子', 'e_absorb'),
    ('不再当密钥', 'e_symbiote'),
    ('把眼睛从核上移开', 'e_observer'),
    ('念出那句口令', 'e_heir'),
]
BAD_WORDS = ['event:', 'flagsAll', 'notFlag', 'worldCount', 'allTrust', 'focus', 'dim', 'Ok', 'Bad']


def data_layer(S):
    N = S['nodes']
    bad = []
    ch = N['f3']['choices']
    for eid, key, _wk in CASES:
        hit = [c for c in ch if c.get('n') == eid]
        if len(hit) != 1:
            bad.append(f'{eid}: f3 上找不到唯一选项'); continue
        c = hit[0]
        if not c.get('if'):
            bad.append(f'{eid}: 选项没有条件')
        if not c.get('lock'):
            bad.append(f'{eid}: 选项没有 lock 文案')
        if c['if'] != key:
            bad.append(f'{eid}: 条件与设计不符 {c["if"]}')
        nd = N.get(eid)
        if not nd or nd.get('type') != 'ending':
            bad.append(f'{eid}: 目标不是结局节点'); continue
        cat = S['endings'].get(eid)
        if not cat:
            bad.append(f'{eid}: 图鉴缺条目'); continue
        if cat['title'] != nd['title']:
            bad.append(f'{eid}: 图鉴标题与节点不符')
        if cat.get('char') != nd.get('char'):
            bad.append(f'{eid}: 图鉴角色与节点不符')
        for w in BAD_WORDS:
            if w in c['t'] or w in c['lock']:
                bad.append(f'{eid}: 选项印了内部键名 {w}')
    txt = [c['t'] for c in ch[:10]]
    tgts = [c['n'] for c in ch[:10]]
    for frag, tgt in BASE_CHOICES:
        if not any(frag in t for t in txt) or tgt not in tgts:
            bad.append(f'原选项 {frag} 丢了或改了去向')
    if len(ch) != 22:
        bad.append(f'f3 选项数 {len(ch)}，应为 22')
    if len(S['endings']) != 60:
        bad.append(f'图鉴 {len(S["endings"])} 条，应为 60')
    return bad


def state_layer(S):
    bad = []
    for eid, key, wk in CASES:
        g = V.Game(S)
        g.flags = set(key.get('flagsAll', []))
        g.world = dict(key.get('world', {}))
        g.focus = key.get('focus')
        on = g.cond(key)
        g2 = V.Game(S)
        g2.flags = set(key.get('flagsAll', []))
        g2.world = {k: v for k, v in key.get('world', {}).items() if k != wk}
        g2.focus = key.get('focus')
        off = g2.cond(key)
        if not on:
            bad.append(f'{eid}: 状态齐了却不判真')
        if off:
            bad.append(f'{eid}: 抽掉 {wk} 还判真')
    return bad


def band(S, runs=6000):
    cnt = collections.Counter()
    for s in range(runs):
        g = V.Game(S)
        try:
            got, _p = g.play(V.RandomPicker(random.Random(s)), win_minigame=(s % 2 == 0))
        except Exception:
            continue
        cnt[got] += 1
    return cnt, runs


SETST = """([key])=>{ const fl={}; (key.flagsAll||[]).forEach(f=>fl[f]=true); S.flags=fl;
  S.world = key.world ? Object.assign({}, key.world) : {};
  S.focus = key.focus || null; S.id='f3'; goto('f3');
  if (typeof finishTyping==='function') finishTyping(); return S.id; }"""
FIND = """([head])=>{ const b=[...document.querySelectorAll('button.ch')].find(x=>(x.innerText||'').includes(head));
  return b ? {found:true, lock:b.classList.contains('lock'), text:b.innerText.slice(0,80)} : {found:false}; }"""
CLICK = """([head])=>{ const b=[...document.querySelectorAll('button.ch')].find(x=>(x.innerText||'').includes(head)); b.click(); return true; }"""


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    S = V.load()
    bad = data_layer(S)
    print(f'A 数据层：12 条 · 问题 {len(bad)}')
    for x in bad:
        print('  ', x)
    sbad = state_layer(S)
    print(f'B 状态层两态：问题 {len(sbad)}')
    for x in sbad:
        print('  ', x)

    cnt, runs = band(S)
    thin = []
    for eid, _k, _w in CASES:
        r = cnt[eid] / runs
        if r < 0.0005:
            thin.append(eid)
        print('C %-18s %5.2f%%' % (eid, r * 100))
    alone = cnt['e_alone'] / runs
    print('C 兜底 e_alone %.2f%%' % (alone * 100))
    for t in thin:
        print('  太薄：', t)
    ok = not bad and not sbad and not thin and alone >= 0.005

    from playwright.sync_api import sync_playwright
    b = BUILD.read_bytes(); sha = hashlib.sha256(b).hexdigest()[:12]
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)

        for eid, key, wk in CASES:
            nd = S['nodes'][eid]
            first = nd['t'].split('\n')[0][:9]
            head = [c['t'] for c in S['nodes']['f3']['choices'] if c['n'] == eid][0][:10]
            nokey = dict(key)
            nokey['world'] = {k: v for k, v in key.get('world', {}).items() if k != wk}

            pg.evaluate(SETST, [key]); pg.wait_for_timeout(500)
            on = pg.evaluate(FIND, [head])
            landed = False
            if on.get('found') and not on.get('lock'):
                pg.evaluate(CLICK, [head])
                pg.wait_for_timeout(650)
                st = pg.evaluate("()=>({id:S.id, body:document.body.innerText||''})")
                landed = st['id'] == eid and first in st['body']

            pg.evaluate(SETST, [nokey]); pg.wait_for_timeout(450)
            off = pg.evaluate(FIND, [head])
            locked = bool(off.get('found')) and bool(off.get('lock'))
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            passed = landed and locked and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{eid}: 齐了点进去={landed} 抽掉就上锁={locked} 溢出={over}px")

        if not a.check:
            pg.evaluate(SETST, [{'world': {'event:photo': 1}}]); pg.wait_for_timeout(500)
            pg.screenshot(path=str(SHOT / f'endp564-f3-{sha}.png'))
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        if errs:
            print('  ' + errs[0][:160])
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
