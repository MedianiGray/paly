#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_w554.py —— P5-54 世界状态键 569 → 712（十二节各 12 键）。"""

import argparse, hashlib, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'

# 宿主 → 新节 → 原下一节
SEC = {
 'p_med2': ('b54a', 'qmed'), 'c2': ('b54b', 'b48e'), 'm5b': ('b54c', 'b45c'),
 'z2b': ('b54d', 'b45e'),   'z6b': ('b54e', 'ch2'),  'k8': ('b54f', 'b47d'),
 'w5': ('b54g', 'k9'),      'x3b': ('b54h', 'qx3b'), 'x5g': ('b54i', 'x5m'),
 'g3b': ('b54j', 'g4a'),    'g5a': ('b54k', 'ab1'),  't7': ('b54l', 'b44d'),
}
# 每节一条可核的补句（读的键, 补句开头的字）
WT = {
 'b54a': ('event:k49a_tape_6', '柜门上那道胶带缠六圈的痕'),
 'b54b': ('event:k49c_rate_22', '这池子一分钟十一滴'),
 'b54c': ('event:k49f_time_1640', '那一沓单据上打的也是十六点四十'),
 'b54d': ('event:k49h_stamp_2201', '这次等的八分钟'),
 'b54e': ('event:k49h_page_51_53', '停诊单的页码也是跳着印的'),
 'b54f': ('event:k45d_margin_3', '她留的余量从来不到三成'),
 'b54g': ('event:k49d_batch_4388', '她桌上那盒药批号四三八八'),
 'b54h': ('event:k49i_fold_4', '这叠小票折过四折'),
 'b54i': ('event:k49j_chain_3', '井道那扇门也是先插销后挂锁'),
 'b54j': ('event:k47g_step_bar_kept', '她把发绳放回去的位置'),
 'b54k': ('event:k47g_palm_5', '这四道坑'),
 'b54l': ('event:k49k_hr_49', '四个人里最快的那种'),
}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    b = BUILD.read_bytes(); sha = hashlib.sha256(b).hexdigest()[:12]
    ok = True
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)

        def at(nid, world=None, trusts=None):
            pg.evaluate("""([n,wd,tr])=>{
                S.flags = S.flags || {};
                S.chars = S.chars || {};
                for (const k in S.chars) S.chars[k].trust = 0;
                if (tr) for (const k in tr) S.chars[k].trust = tr[k];
                S.world = Object.assign({}, wd || {});
                S.id = n; goto(n);
                if (typeof finishTyping === 'function') finishTyping();
            }""", [nid, world or {}, trusts or {}])
            pg.wait_for_timeout(240)
            return pg.evaluate("""()=>({txt:(document.getElementById('text').textContent||''),
                keys:Object.keys(S.world||{}), id:S.id})""")

        # ① 十二节原位 + 各写 12 键
        hops = pg.evaluate("(hs)=>hs.map(k=>(STORY.nodes[k]||{}).n)", list(SEC.keys()))
        p1 = hops == [v[0] for v in SEC.values()]; ok = ok and p1
        print(f"{'PASS ' if p1 else 'FAIL '}宿主接新节：{dict(zip(SEC.keys(),hops))}")
        for host, (nid, nxt) in SEC.items():
            pre = {'b54k': {'event:k49j_gap_1cm': 1}}.get(nid)
            r = at(nid, pre)
            own = [k for k in r['keys'] if k.startswith('event:k54')]
            back = pg.evaluate("(n)=>(STORY.nodes[n]||{}).n", nid)
            p2 = len(own) == 12 and back == nxt
            ok = ok and p2
            if not p2:
                print(f"FAIL {nid}: 写键 {len(own)} 个 / 接回 {back}")

        # ② 补句：把读的键塞进 world，看那行出现
        for nid, (k, head) in WT.items():
            wd = {k: 1}
            wd.update({'b54k': {'event:k49j_gap_1cm': 1}}.get(nid, {}))
            r = at(nid, wd)
            p3 = head in r['txt']; ok = ok and p3
            print(f"{'PASS ' if p3 else 'FAIL '}{nid}: 读到 {k} → 补句{'在场' if p3 else '没念'}")
            if not a.check and p3:
                pg.screenshot(path=str(SHOT / f'w554-{nid}-{sha}.png'))

        # ③ 门：g5a 的两个态
        off = at('b54k', {})
        p4 = off['id'] == 'ab1' and '四道浅坑' not in off['txt']
        ok = ok and p4
        print(f"{'PASS ' if p4 else 'FAIL '}没量过一公分门缝 → 跳过 b54k 直接 {off['id']}")

        r = at('b54k', {'event:k49j_gap_1cm': 1})
        p5 = r['id'] == 'b54k' and '四道浅坑' in r['txt']
        ok = ok and p5
        print(f"{'PASS ' if p5 else 'FAIL '}量过一公分 → 进 b54k 并在场（{r['id']}）")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        p6 = over <= 0; ok = ok and p6
        print(f"{'PASS ' if p6 else 'FAIL '}390 视口横向溢出 {over}px")
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
