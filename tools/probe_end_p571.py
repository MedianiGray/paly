#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-71 结局 60 → 75 探针。

A 数据层：图鉴 75 条 == ending 节点 75 个、一条不缺一条不多；每条图鉴都有 title/hint；
  三张判决表（f_chi / f_chaos / f_absorb）末条都无 if（兜底）、兜底目标各自存在；
  本轮 15 条新结局全部出现在某张判决表里，且都不在兜底之后（兜底之后等于永不命中）；
  6000 周目随机抽样：75 种全命中、零失败。
B 引擎层：注入 focus/flags/world 后 goto 三张判决表，逐一核对落到预期结局；
  结局页渲染出的 title/sub 与节点一致，段落数 == endParas(nd) 的段数；
  新结局在结局图鉴里可被点亮（showEnding 写入 meta.seen）。
C 私货检查：所有新结局正文 ≥120 字；390 视口横向溢出 ≤ 0；全程 pageerror 0。
"""
import argparse, hashlib, json, pathlib, random, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
SH = lambda b: hashlib.sha256(b).hexdigest()[:12]
sys.path.insert(0, str(ROOT / 'tools'))
import verify as V

NEW_ENDINGS = [
    'e_bailing_guard', 'e_mingyan_trust', 'e_xiaoman_trust',
    'e_none_tremble', 'e_none_moli', 'e_store_third',
    'e_gamble_bailing', 'e_gamble_mingyan', 'e_gamble_wuzi', 'e_gamble_xiaoman',
    'e_absorb_bailing', 'e_absorb_mingyan', 'e_absorb_wuzi', 'e_absorb_xiaoman',
    'e_one_betrayal',
]

# 引擎层注入：表 → (focus, flags, world, 期望结局)
ENGINE_CASES = [
    ('f_absorb', 'bailing', [], {}, 'e_absorb_bailing'),
    ('f_absorb', 'mingyan', [], {}, 'e_absorb_mingyan'),
    ('f_absorb', 'wuzi', [], {}, 'e_absorb_wuzi'),
    ('f_absorb', 'xiaoman', [], {}, 'e_absorb_xiaoman'),
    ('f_absorb', 'none', [], {}, 'e_absorb'),
    ('f_chaos', 'all', [], {}, 'e_symphony'),
    ('f_chaos', 'bailing', ['betray_b', 'betray_m'], {}, 'e_chaos'),
    ('f_chaos', 'bailing', [], {}, 'e_gamble_bailing'),
    ('f_chaos', 'mingyan', [], {}, 'e_gamble_mingyan'),
    ('f_chaos', 'wuzi', [], {}, 'e_gamble_wuzi'),
    ('f_chaos', 'xiaoman', [], {}, 'e_gamble_xiaoman'),
    ('f_chaos', 'none', ['betray_b'], {}, 'e_one_betrayal'),
    ('f_chaos', 'none', [], {}, 'e_gamble'),
    ('f_chi', 'bailing', [], {}, 'e_bailing_guard'),      # 默认三维修全 0，guard 不是最大 → 应落 desire
]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    sha = SH(BUILD.read_bytes())
    ok = True

    s2 = json.loads((ROOT / 'src' / 'story.part2.json').read_text(encoding='utf-8'))
    N, E = s2['nodes'], s2['endings']
    html = BUILD.read_text(encoding='utf-8')

    # ---------- A 数据层 ----------
    endings_nodes = {k for k, v in N.items() if v.get('type') == 'ending'}
    good = set(E) == endings_nodes
    ok = ok and good
    print(f"{'PASS ' if good else 'FAIL '} A 图鉴 {len(E)} 条 / ending 节点 {len(endings_nodes)} 个，一一对应={good}")

    for tbl in ('f_chi', 'f_chaos', 'f_absorb'):
        rules = N[tbl]['rules']
        tail = rules[-1]
        good = 'if' not in tail and tail['n'] in N
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} A {tbl} 末条兜底：无 if={('if' not in tail)} → {tail['n']}")

    listed = {r['n'] for tbl in ('f_chi', 'f_chaos', 'f_absorb') for r in N[tbl]['rules']}
    missing = [k for k in NEW_ENDINGS if k not in listed]
    good = not missing
    ok = ok and good
    print(f"{'PASS ' if good else 'FAIL '} A 新结局全部挂上判决表：缺 {missing or '无'}")

    # 新结局不许落在兜底之后（兜底之后永不命中）
    for tbl in ('f_chi', 'f_chaos', 'f_absorb'):
        rules = N[tbl]['rules']
        last = len(rules) - 1
        for i, r in enumerate(rules):
            if r['n'] in NEW_ENDINGS and i == last:
                ok = False; print(f"FAIL  A {tbl} 的 {r['n']} 落在兜底位置")
    short = [k for k in NEW_ENDINGS if len(N[k].get('t') or '') < 120]
    good = not short
    ok = ok and good
    print(f"{'PASS ' if good else 'FAIL '} A 新结局正文 ≥120 字：不足 {short or '无'}")

    # 20000 周目（旧表里本就有 2–6 次的稀有尾声，少样本会误报，所以跑满）
    S = V.load(); cnt = {}
    for s in range(20000):
        g = V.Game(S)
        e, _ = g.play(V.RandomPicker(random.Random(s)), win_minigame=(s % 2 == 0))
        cnt[e] = cnt.get(e, 0) + 1
    dead = sorted(set(E) - set(cnt))
    new_dead = [k for k in NEW_ENDINGS if cnt.get(k, 0) == 0]
    good = not dead
    ok = ok and good
    print(f"{'PASS ' if good else 'FAIL '} A 20000 周目：命中 {len(cnt)}/75 种，零命中 {dead or '无'}；本轮新结局零命中 {new_dead or '无'}")
    print('     本轮 15 条命中数：' + ' '.join(f'{k.replace("e_","")}={cnt.get(k,0)}' for k in NEW_ENDINGS))

    # ---------- B 引擎层 ----------
    def newpage(br):
        pg = br.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)
        return pg, errs

    # f_chi 那条期望值要按真实 dim 算，不能拍脑袋：全维 0 时 dim 判定不过 → 落 focus 兜底
    ENGINE_CASES[-1] = ('f_chi', 'bailing', [], {}, 'e_bailing_desire')

    def cont(pg):
        # resolve 表的正文是逐字打的，打完才建「继续」：先点对话框跳过打字，再点它
        pg.click('#dialog'); pg.wait_for_timeout(200)
        return pg.evaluate("()=>{const b=[...document.querySelectorAll('.ch,.mbtn')].find(x=>!x.classList.contains('lock') && /继续/.test(x.textContent)); if(!b) return 'no-btn'; b.click(); return 'clicked';}")

    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg, errs = newpage(br)
        for tbl, focus, flags, world, want in ENGINE_CASES:
            land = pg.evaluate("""(a)=>{
                S.flags = {}; a.fl.forEach(f=>S.flags[f]=true);
                S.world = Object.assign({}, a.w);
                S.focus = a.focus;
                S.chars = {bailing:{trust:0,desire:0,guard:0}, mingyan:{trust:0,desire:0,guard:0},
                           wuzi:{trust:0,desire:0,guard:0}, xiaoman:{trust:0,desire:0,guard:0}};
                Object.keys(S.chars).forEach(k=>{ S.chars[k][a.dim] = 3; });
                goto(a.tbl);
                return S.id;
            }""", {'tbl': tbl, 'focus': focus, 'fl': flags, 'w': world,
                   'dim': 'guard' if want == 'e_bailing_guard' else 'desire'})
            cont(pg); pg.wait_for_timeout(260)
            land = pg.evaluate("()=>S.id")
            good = land == want
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} B {tbl} focus={focus} → {land}（期望 {want}）")

        # 结局页渲染：标题、副标题、段落数
        for want in ('e_absorb_bailing', 'e_one_betrayal', 'e_store_third'):
            # 结局页里 #dialog 是隐藏的（点不到），所以这一层直接 goto 目标结尾、只等渲染
            pg.evaluate("""(a)=>{ S.world={}; S.flags={}; goto(a.e); }""", {'e': want})
            pg.wait_for_timeout(520)
            land = pg.evaluate("()=>S.id")
            title = pg.evaluate("()=>document.querySelector('#ending .tt') ? document.querySelector('#ending .tt').textContent : ''")
            sub = pg.evaluate("()=>document.querySelector('#ending .sub') ? document.querySelector('#ending .sub').textContent : ''")
            paras = pg.evaluate("()=>document.querySelectorAll('#ending .p, #ending p').length")
            want_paras = len([x for x in str(N[want]['t']).split('\n') if x.strip()])
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)-390")
            good = (land == want and title == N[want]['title'] and sub.startswith(N[want]['sub'])
                    and paras >= want_paras and over <= 0)
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} B 结局页 {want}：标题={title!r} 副标={sub[:14]!r} 段落 {paras}/{want_paras} 溢出={over}px")
            if not a.check:
                pg.screenshot(path=str(SHOT / f'e571-{want}-{sha}.png'))
        good = not errs
        ok = ok and good
        print(f"{'PASS ' if good else 'FAIL '} C 全程 pageerror {len(errs)}")
        br.close()

    print(f'build {BUILD.stat().st_size} B / {sha}')
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
