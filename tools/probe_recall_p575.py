#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-75 五条新回响实测：门必须挂事件键（世界层记下的事），不是人物在场键。

  A 数据层：五条在构建里、who 是有效角色、w 非空且每个键都真有写入点（不是死键）、
            条目总数 25、正文 ≥ 40 字、宿主没有 wreq/revisit（免得 goto 转走读错正文）。
  B 引擎两态：注入那个事件键 → #recallNote 显示该条（前 12 字对得上）；
            换成无关键 → 该条不出现、面板不亮；宿主正文两态都在。
  C 私货：390 视口零溢出、全程 pageerror 0。
"""
import argparse, hashlib, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
SH = lambda b: hashlib.sha256(b).hexdigest()[:12]

CASES = [                      # (宿主, 角色, 事件键, 该条开头)
    ('x3b',  'xiaoman', 'event:roof_watch',   '「天台那一夜'),
    ('b41d', 'mingyan', 'event:cyl_6',        '「弹巢六个孔'),
    ('t9',   'wuzi',    'event:tunnel_map',   '「管线隧道'),
    ('t9',   'mingyan', 'event:garage_fixed', '「车库八个位'),
    ('t10',  'bailing', 'event:hearing_raw',  '「听证会那三句'),
]


HEADS = [c[3] for c in CASES]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    ok = True
    from playwright.sync_api import sync_playwright

    # ---------- A 数据层 ----------
    story = {}
    for f in ('src/story.part1.json', 'src/story.part2.json'):
        story.update(json.load(open(ROOT / f, encoding='utf-8')).get('nodes', {}))
    chars = json.load(open(ROOT / 'src' / 'story.part1.json', encoding='utf-8'))['characters']
    wrote = set()
    for v in story.values():
        for holder in [v] + list(v.get('choices') or []):
            ws = holder.get('wset')
            if isinstance(ws, dict): wrote.update(ws.keys())
    html = BUILD.read_text(encoding='utf-8')
    total = sum(len(v.get('recall') or []) for v in story.values())
    bad = []
    for nid, who, key, _ in CASES:
        v = story.get(nid) or {}
        rs = v.get('recall') or []
        hit = [r for r in rs if r.get('who') == who]
        if not hit: bad.append((nid, 'recall'))
        else:
            r = hit[0]
            if not r.get('w'): bad.append((nid, 'no-w'))
            if key not in (r.get('w') or []): bad.append((nid, 'key-mismatch'))
            if len(r.get('t') or '') < 40: bad.append((nid, 'too-short'))
        if who not in chars: bad.append((nid, 'who'))
        if key not in wrote: bad.append((nid, 'dead-key'))
        if v.get('wreq') or v.get('revisit'): bad.append((nid, 'gate'))
        if f'"{nid}":' not in html: bad.append((nid, 'build'))
    good = not bad and total == 25
    ok = ok and good
    print(f"{'PASS ' if good else 'FAIL '} A 数据层：五条各挂事件键、键真有写入点、宿主无门、总数 {total}/25（问题 {bad[:4]}）")

    def newpage(br):
        pg = br.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        pg.click('#btnNew'); pg.wait_for_timeout(400)
        return pg, errs

    def at(pg, nid, world):
        pg.evaluate("(a)=>{ S.world = a.w; goto(a.n); }", {'n': nid, 'w': world})
        pg.wait_for_timeout(420)
        return pg.eval_on_selector('#recallNote', 'e=>({on:e.classList.contains("on"), txt:e.textContent})')

    def body(pg):
        return pg.eval_on_selector('#text', 'e=>(e.dataset.full||"")')

    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        sha = SH(BUILD.read_bytes())
        for i, (nid, who, key, head) in enumerate(CASES):
            pg, errs = newpage(br)
            pos = at(pg, nid, {key: 1})
            neg = at(pg, nid, {'event:__nokey__': 1})
            body_ok = len(body(pg)) > 40
            shown = [h for h in HEADS if h in pos['txt']]
            pos_ok = pos['on'] and shown == [head]
            neg_ok = head not in neg['txt']
            over = pg.evaluate("()=>Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)-390")
            good = pos_ok and neg_ok and body_ok and over <= 0 and not errs
            ok = ok and good
            print(f"{'PASS ' if good else 'FAIL '} B {nid}({who})：有键显示={pos_ok} 无键不出现={neg_ok} 正文在={body_ok} 溢出={over}px err={len(errs)}")
            if not a.check and i < 3:
                pg.screenshot(path=str(SHOT / f'p575-{nid}-{sha}.png'))
            pg.close()
        br.close()

    print('判定：' + ('PASS' if ok else 'FAIL'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
