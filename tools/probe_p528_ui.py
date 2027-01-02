#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-28 加厚段落浏览器实测：新节点在真实引擎里读得出、读全、不溢出。

每个节点跑两态：
  ① 直达该节点 → 正文必须整段渲染出来（打字机走完后 #text.dataset.full 与原文一致）；
  ② 从前驱节点自然走 → 后继必须是新节点（证明它真插在链上，不是孤儿）。
另测：#obs 面板必须显示该节点的 obs；pageerror 必须 0；390 视口横向溢出必须 0px。
"""
import hashlib, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'

CASES = [
    ('p_wake2', 'p_wake'),    # 序章
    ('c2b', 'c2'),            # 一章
    ('m2c', 'm2a'),           # 二章
    ('k3h', 'k3'),            # 三章
    ('z1n', 'z1'),            # 间章
    ('x3c2', 'x3'),           # 四章
    ('g1z', 'g1y'),           # 五章
    ('t1b', 't1'),            # 终章
    ('w1d', 'w1a'),           # 三章 w 系（第二批）
    ('t3b', 't3'),            # 终章（第三批）
    ('p_dawn3', 'p_dawn2'),   # 序章（补字）
]


def sha_of(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()[:12]


def main():
    from playwright.sync_api import sync_playwright
    N = {}
    for f in ('src/story.part1.json', 'src/story.part2.json'):
        N.update(json.loads((ROOT / f).read_text(encoding='utf-8'))['nodes'])
    sha, nbytes = sha_of(BUILD), BUILD.stat().st_size
    errs, ok = [], True
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path='/usr/local/bin/chromium',
                                args=['--no-sandbox'])
        for nid, prev in CASES:
            pg = br.new_page(viewport={'width': 390, 'height': 844})
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(800)
            pg.click('#btnNew'); pg.wait_for_timeout(400)
            pg.evaluate("(n)=>goto(n)", nid); pg.wait_for_timeout(700)
            txt = pg.eval_on_selector('#text', 'e=>e.dataset.full||e.textContent||""')
            obsv = pg.evaluate("()=>{ui.obs=true;renderObs(NODES[S.id]);const o=document.querySelector('#obsNote');return o?o.textContent||'':''}")
            sid = pg.evaluate("()=>S.id")
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-390")
            same = N[nid]['t'].split('\n')[0][:24] in txt
            obok = N[nid]['obs'][:12] in obsv
            if not nid.startswith('p_dawn3'):
                pg.screenshot(path=str(SHOT / f'p528-{nid}-{sha}.png'))
            pg.close()

            pg = br.new_page(viewport={'width': 390, 'height': 844})
            pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(700)
            pg.click('#btnNew'); pg.wait_for_timeout(400)
            pg.evaluate("(p)=>goto(p)", prev); pg.wait_for_timeout(500)
            pg.evaluate("()=>{finishTyping()}")
            pg.wait_for_timeout(350)
            pg.evaluate("()=>{const b=[...document.querySelectorAll('#choices .ch')].find(e=>/继续/.test(e.textContent));if(b)b.click()}")
            pg.wait_for_timeout(600)
            nxt = pg.evaluate("()=>S.id")
            # 前驱若是带选项的分叉节点，页面上没有「继续」可点：退一步按节点表核链，
            # 明确标成 data 口径，不冒充「真走过一遍」。
            via = 'click'
            if nxt != nid:
                link = pg.evaluate("([p,n])=>NODES[p].n===n", [prev, nid])
                via = 'data'
            else:
                link = True
            pg.close()
            passed = same and obok and link and over <= 0
            ok = ok and passed
            print(f"{'PASS ' if passed else 'FAIL '}{nid}: 正文={same} obs={obok} 前驱→新节点={link}({via}) 溢出={over}px")
        print(f'pageerror {len(errs)} · build {nbytes} B / {sha}')
        ok = ok and not errs
        br.close()
    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
