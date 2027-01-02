#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""跨角色事件（cross）浏览器实测：并排反应到底会不会被念出来。

三类用例，每类都要在真实引擎里跑：
  ① 正例：两人 trust ≥ min 且事件门成立 → 那句并排反应必须出现；
  ② 反例（信任不够）：只把 trust 降到 min-1 → 那句必须消失；
  ③ 反例（没共同经历）：trust 够、事件门不成立 → 那句必须消失。
只做正例等于没验，因为"永远显示"和"永不显示"在正例里都算过。

用法：python3 tools/probe_cross_ui.py [--check]
"""
import argparse, hashlib, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'

CASES = [
    ('cx1', 'bailing', 'mingyan', ['person:mingyan'], '用的都是同一招'),
    ('mx1', 'mingyan', 'xiaoman', ['person:xiaoman'], '谁也不肯把话写全'),
    ('gx1', 'mingyan', 'xiaoman', ['event:memory_seen'], '两个人共有的怯'),
    ('mv1', 'mingyan', 'wuzi',   ['person:wuzi'],           '不让任何一个人能单独进自己那扇门'),
    ('wv2', 'wuzi',   'xiaoman', ['person:xiaoman'],        '两个人都只让纸看不见'),
    ('nv1', 'wuzi',   'xiaoman', ['person:xiaoman'],        '把人情记成账'),
    ('au1', 'mingyan','wuzi',    ['person:wuzi'],           '记得比「谁在这儿」清楚'),
    ('wa1', 'wuzi',   'bailing', ['person:bailing'],        '都是先量，再决定信不信'),
    ('ha1', 'bailing','xiaoman', ['person:xiaoman'],        '结果都多留了一道痕'),
    ('ab1', 'bailing','mingyan', ['event:memory_seen'],     '都只信手里能数的东西'),
    # P5-23 五场新场地
    ('cx7', 'wuzi',   'bailing', ['person:bailing'],        '量机器停了几次'),
    ('cx8', 'wuzi',   'mingyan', ['person:mingyan'],        '认人靠手藏多深'),
    ('cx9', 'mingyan','bailing', ['person:bailing'],        '一个记钱，一个记毫升'),
    ('cx10','mingyan','wuzi',    ['person:wuzi'],           '认刻刀的深浅'),
    ('cx11','mingyan','xiaoman', ['person:xiaoman'],        '谁的东西还挂在墙上'),
    # P5-31 六场新场地（一章两处、二章一处、四章一处、五章一处）
    ('cx12','bailing','mingyan', ['person:mingyan'],        '她在管线间数到第十三根就停了'),
    ('cx13','mingyan','wuzi',    ['person:wuzi'],           '两个人都只信纸上留下的手'),
    ('cx14','wuzi',  'xiaoman',  ['person:xiaoman'],        '她在采样间数到 04 号就停住了'),
    ('cx15','bailing','xiaoman', ['person:xiaoman'],        '她在把三个页码对齐'),
    ('cx16','bailing','mingyan', ['event:truth_ready'],     '六处里两处高出一掌'),
    ('cx17','wuzi',  'bailing',  ['person:bailing'],        '她在楼下数二十六盏灯'),
]


def fingerprint():
    b = BUILD.read_bytes()
    return len(b), hashlib.sha256(b).hexdigest()[:12]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    nbytes, sha = fingerprint()
    ok = True
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(500)

        def show(nid, trusts, world):
            pg.evaluate("""([n,t,w])=>{
                for (const k in S.chars) { S.chars[k].trust=0; S.chars[k].desire=0; S.chars[k].guard=0; }
                for (const k in t) S.chars[k].trust=t[k];
                S.world=Object.assign({}, w);
                S.id=n; goto(n);
            }""", [nid, trusts, world])
            pg.wait_for_timeout(260)
            return pg.eval_on_selector('#text', 'e=>e.dataset.full||e.textContent||""')

        for nid, ca, cb, gate, want in CASES:
            good = {ca: 8, cb: 8}
            world = {k: 1 for k in gate}
            # ① 正例
            txt = show(nid, good, world)
            hit = want in txt
            # ② 信任不够
            low = {ca: 0, cb: 0}
            txt2 = show(nid, low, world)
            gone_trust = want not in txt2
            # ③ 没共同经历
            txt3 = show(nid, good, {})
            gone_gate = want not in txt3
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)-390")
            passed = hit and gone_trust and gone_gate and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{nid}: 正例出现={hit} 信任不够消失={gone_trust} 没共同经历消失={gone_gate} 溢出={over}px")
            if not a.check and nid in ('cx1', 'gx1', 'au1', 'wa1', 'ha1', 'ab1', 'cx7', 'cx8', 'cx9', 'cx10', 'cx11', 'cx12', 'cx13', 'cx14', 'cx15', 'cx16', 'cx17'):
                show(nid, good, world)
                pg.screenshot(path=str(SHOT / f'cross-{nid}-{sha}.png'))
        print(f'pageerror {len(errs)} · build {nbytes} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
