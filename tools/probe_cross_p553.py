#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""probe_cross_p553.py —— P5-53 跨角色事件 35 → 44。

判四件事（每场两态）：
  ① 两人信任都够 → 这一行并排反应念得出来；
  ② 其中一人信任少 1 分 → 这一行消失（不是"人在场"就念）；
  ③ 九个宿主都还在原位、接回原来的下一节；
  ④ pageerror 0、390 视口横向溢出 0px。
"""
import argparse, hashlib, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD, SHOT = ROOT / 'index.html', ROOT / 'docs' / 'screens'
# host: (a, b, min, 前置世界键, 反应句开头)
CASES = {
 'c1':   ('bailing', 'mingyan', 1, {}, '白泠摘笔帽之前先在纸角蹭两下'),
 'b49e': ('mingyan', 'wuzi',    2, {}, '募款箱下面那道锁没锁上'),
 'z2g':  ('bailing', 'mingyan', 2, {}, '白泠把慢两分钟写进记录本'),
 'z6c':  ('bailing', 'wuzi',    1, {}, '三联里第一张早了十五分钟'),
 'k1':   ('mingyan', 'wuzi',    2, {}, '雾子走进雨棚数的是脚步'),
 'b45d': ('wuzi',    'bailing', 2, {}, '白泠数输液余量按毫升'),
 'b45f': ('bailing', 'xiaoman', 3, {}, '小满把糖纸一张一张摊平'),
 'b43d': ('xiaoman', 'wuzi',    1, {}, '小满把小票背面朝上压在糖纸下面'),
 'g0a':  ('bailing', 'mingyan', 4, {}, '雾子量门缝用指关节'),
}
HOSTS = {'c1': 'c1b', 'b49e': 'm1', 'z2g': 'z2c', 'z6c': 'z6b', 'k1': 'b45d',
         'b45d': 'k1b', 'b45f': 'x6g', 'b43d': 'x1g', 'g0a': 'g1a'}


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
        print(f"{'PASS ' if p3 else 'FAIL '}九处宿主仍在原位：{dict(zip(HOSTS.keys(),hops))}")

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
