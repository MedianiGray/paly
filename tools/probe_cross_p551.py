#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_cross_p551.py —— P5-51 跨角色事件 28 → 35。

判四件事（每场两态）：
  ① 两人信任都够、且共同经历过的世界键在 → 这一行并排反应念得出来；
  ② 其中一人信任差 1 → 这一行不出现（不是只靠"人在场"就念）；
  ③ 七个宿主都还在原位、接回原来的下一节；
  ④ pageerror 0、390 视口横向溢出 0px。
"""
import argparse, hashlib, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'
# host: (a, b, min, 需要的前置世界键, 反应句开头 12 字)
CASES = {
 'c3b': ('bailing', 'xiaoman', 3, {}, '她伸手把滴速从二十二调到十八'),
 'm6b': ('mingyan', 'xiaoman', 2, {}, '她把两张凭条并排压在桌上'),
 'k1b': ('wuzi', 'xiaoman', 3, {}, '她先量余量：整箱六只空了两只'),
 'z1n': ('mingyan', 'wuzi', 3, {}, '她把台历翻到十七号'),
 'g2x': ('wuzi', 'bailing', 4, {}, '她蹲下量门缝，最窄处一公分'),
 't5b': ('xiaoman', 'bailing', 4, {'event:k43b_bed_7': 1}, '她把心电纸按在膝上'),
 'm3b': ('bailing', 'mingyan', 2, {}, '她把药单上的数字念了一遍'),
}
HOSTS = {'c3b': 'c3g', 'm6b': 'b37c', 'k1b': 'b42c', 'z1n': 'z1m',
         'g2x': 'b46e', 't5b': 'b43f', 'm3b': 'm3g'}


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

        def show(nid, trusts, world):
            pg.evaluate("""([n,tr,wd])=>{
                S.chars = S.chars || {};
                for (const k in S.chars) S.chars[k].trust = (tr[k] || 0);
                S.flags = S.flags || {};
                S.world = Object.assign({}, wd);
                S.id = n; goto(n);
                if (typeof finishTyping === 'function') finishTyping();
            }""", [nid, trusts, world])
            pg.wait_for_timeout(280)
            return pg.evaluate("()=>(document.getElementById('text').textContent||'')")

        for host, (ca, cb, mn, world, head) in CASES.items():
            on = show(host, {ca: mn, cb: mn}, dict(world))
            p1 = head in on; ok = ok and p1
            print(f"{'PASS ' if p1 else 'FAIL '}{host}: 两人信任≥{mn} → 并排反应在场（{'念出' if p1 else '没念出'}）")
            off = show(host, {ca: mn, cb: mn - 1}, dict(world))
            p2 = head not in off; ok = ok and p2
            print(f"{'PASS ' if p2 else 'FAIL '}{host}: {cb} 少 1 分 → 这一行消失（{'消失' if p2 else '还在'}）")
            if not a.check and p1:
                pg.screenshot(path=str(SHOT / f'cross-{host}-{sha}.png'))

        hops = pg.evaluate("(hs)=>hs.map(k=>(STORY.nodes[k]||{}).n)", list(HOSTS.keys()))
        p3 = hops == list(HOSTS.values()); ok = ok and p3
        print(f"{'PASS ' if p3 else 'FAIL '}七处宿主仍在原位：{dict(zip(HOSTS.keys(),hops))}")

        over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
        p4 = over <= 0; ok = ok and p4
        print(f"{'PASS ' if p4 else 'FAIL '}390 视口横向溢出 {over}px")
        print(f'pageerror {len(errs)} · build {len(b)} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    raise SystemExit(0 if ok else 1)


if __name__ == '__main__':
    main()
