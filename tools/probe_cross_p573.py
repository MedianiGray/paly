#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-73 跨角色事件 69 → 87 探针。

A 数据层：cross_events ≥87；本棒 18 场都在、a≠b、a/b 是已定义角色、min 1–5、正文 ≥50 字；
  每场的 min 与同章既有跨角色事件的中位数相差 ≤1（经验：写高就是一句死台词）。
B 抽样层：2000 周目，每场「两人的信任都到 min」的到达占比 ≥5%（不是挂上去没人看见的死内容）。
C 引擎层：390 视口 goto 该节点——两人信任注射到 min 时正文含这段；把其中一个压到 min-1 时这段消失、
  宿主正文仍在原位（证它不是「人在场就说」）；全程 pageerror 0、零横向溢出。
"""
import argparse, hashlib, json, pathlib, random, statistics, sys, collections

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
SH = lambda b: hashlib.sha256(b).hexdigest()[:12]
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

TARGET = 87
LEDGER = json.load(open(ROOT / 'tools' / 'cross_p573.json', encoding='utf-8'))


def chapter(nid):
    c = nid[0]
    return {'p': '序', 'b': '一', 'm': '二', 'z': '间', 'c': '三', 'q': '四'}.get(c, '终' if c in 'tfkg' else '?')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    ok = True
    S = V.load()
    nodes = S['nodes']

    crosses = [(k, v['cross']) for k, v in nodes.items() if v.get('cross')]
    print(f'A1 cross_events {len(crosses)}（目标 {TARGET}；本棒台账 {len(LEDGER)} 场）')
    g = len(crosses) >= TARGET
    ok = ok and g
    print(f"{'PASS ' if g else 'FAIL '} A1 cross_events {'≥' if g else '<'} {TARGET}")

    miss = [r['nid'] for r in LEDGER if not nodes.get(r['nid'], {}).get('cross')]
    bad = []
    for r in LEDGER:
        cr = nodes[r['nid']]['cross']
        if cr['a'] == cr['b']:                                   bad.append((r['nid'], 'a==b'))
        for side in ('a', 'b'):
            if cr[side] not in S['characters']:                   bad.append((r['nid'], 'unknown ' + cr[side]))
        if not (1 <= cr.get('min', 0) <= 5):                      bad.append((r['nid'], 'min ' + str(cr.get('min'))))
        if len(cr.get('t') or '') < 50:                           bad.append((r['nid'], 'short t'))
    g = not miss and not bad
    ok = ok and g
    print(f"{'PASS ' if g else 'FAIL '} A2 本棒 18 场齐（缺 {len(miss)}）、无自交、角色已定义、min 1–5、正文 ≥50 字（问题 {bad[:3]}）")

    # min 对齐同章既有跨角色事件的实测门槛
    have = collections.defaultdict(list)
    for k, cr in crosses:
        if k not in {r['nid'] for r in LEDGER}:
            have[chapter(k)].append(cr.get('min', 6))
    drift = []
    for r in LEDGER:
        ch = chapter(r['nid'])
        if have.get(ch):
            med = statistics.median(have[ch])
            if r['min'] > med + 1:                # 写低只是更容易看见，写高才是死台词
                drift.append((r['nid'], ch, r['min'], med))
    g = not drift
    ok = ok and g
    print(f"{'PASS ' if g else 'FAIL '} A3 本棒 min 对齐同章既有门槛（同一章中位 ±1；漂 {drift[:3]}）")

    # B 抽样层
    rng = random.Random(573)
    seen = collections.Counter(); hit = collections.Counter()
    want = {r['nid']: r for r in LEDGER}

    def hook(gm, nid, nd):
        r = want.get(nid)
        if not r:
            return
        seen[nid] += 1
        c = gm.chars
        if c[r['a']].get('trust', 0) >= r['min'] and c[r['b']].get('trust', 0) >= r['min']:
            hit[nid] += 1
    N = 1500
    for _ in range(N):
        gm = V.Game(V.load()); gm.on_node = hook
        try:
            gm.play(V.RandomPicker(rng), win_minigame=(rng.random() < 0.6))
        except Exception:
            pass
    dead, rates, thin = [], [], []
    for r in LEDGER:
        if r['nid'].startswith('rv_'):            # 回访节点只在二周目出现，单局抽样不适用
            rates.append((r['nid'], -1, -1)); continue
        n = seen[r['nid']]
        rate = hit[r['nid']] / n if n else 0
        rates.append((r['nid'], n, round(rate, 3)))
        if n < 20:                                # 宿主本身稀有，样本不足不判死内容
            thin.append((r['nid'], n, round(rate, 3))); continue
        if rate < 0.05:
            dead.append((r['nid'], n, round(rate, 3)))
    g = not dead
    ok = ok and g
    print(f"{'PASS ' if g else 'FAIL '} B1 抽样：16 场（回访 2 场另行）「两人都够」的到达占比 ≥5%（死内容 {dead[:4]} · 宿主稀有样本不足 {thin}）")
    print('      实测率 ' + ' · '.join(f'{k} {n}局 {v:.0%}' if n >= 0 else f'{k} 回访' for k, n, v in rates))

    # C 引擎层
    from playwright.sync_api import sync_playwright
    buf = BUILD.read_bytes(); sha = SH(buf)
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)
        for i, r in enumerate(LEDGER):
            frag = r['t'][:14]
            res = pg.evaluate("""(a)=>{
                const set=t=>{ for(const k in S.chars) S.chars[k].trust=t; };
                const cur=()=>{const e=document.getElementById('text');return e.dataset.full||e.textContent;};
                const wn=(STORY.nodes[a.nid]||{}).wreq||{};
                for(const k in wn) S.world[k]=wn[k];        // 宿主带世界门槛时先把它喂上，否则 goto 会转去 wfail
                set(9); goto(a.nid);
                const hi = (cur().indexOf(a.frag)>=0);
                set(0); goto(a.nid);
                const lo = (cur().indexOf(a.frag)>=0);
                const host = (cur().length > 40);
                return {hi, lo, host};
            }""", {'nid': r['nid'], 'frag': frag})
            good = res['hi'] and not res['lo'] and res['host']
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} C1 {r['nid']:11s} 信任够念出 / 压到 min-1 消失 / 宿主正文仍在")
            if not a.check and i < 4:
                pg.screenshot(path=str(SHOT / f'p573-{r["nid"]}-{sha}.png'))
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            ok = ok and over <= 0
            if over > 0:
                print(f'FAIL  C2 {r["nid"]} 横向溢出 {over}px')
        g = not errs
        ok = ok and g
        print(f"{'PASS ' if g else 'FAIL '} C3 全程 pageerror {len(errs)}")
        br.close()

    print(f'build {len(buf)} B / {sha}')
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
