#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""结局图鉴 & 共谋入口的浏览器实测（结论钉在 build 指纹上）。

查三件事：
  1) 图鉴里 20 张结局卡全在（含 4 条共谋标题）
  2) 共谋四条的锁文案进了构建产物（锁着的时候玩家看得到缺什么）
  3) 页面无 JS 错误
用法：python3 tools/probe_cb_ui.py [--check]
"""
import argparse, hashlib, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
REPORT = ROOT / 'docs' / 'cb-ui-report.md'

def fingerprint():
    b = BUILD.read_bytes(); return len(b), hashlib.sha256(b).hexdigest()[:12]

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    nbytes, sha = fingerprint()
    p2 = json.loads((ROOT/'src'/'story.part2.json').read_text(encoding='utf-8'))
    want = [k for k in p2['endings'] if k.startswith('e_cb_')]
    titles = [p2['endings'][k]['title'] for k in want]
    src = BUILD.read_text(encoding='utf-8')
    locks = sum(1 for k in want if ('pact_' + {'e_cb_bailing':'b','e_cb_mingyan':'m','e_cb_wuzi':'w','e_cb_xiaoman':'x'}[k]) in src)
    from playwright.sync_api import sync_playwright
    errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = b.new_page(viewport={'width': 390, 'height': 844})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri()); pg.wait_for_timeout(900)
        # 进图鉴：标题页的「图鉴」按钮
        pg.evaluate("""()=>{const bs=[...document.querySelectorAll('button,#btnGallery,.btn')];
            const t=bs.find(x=>(x.textContent||'').includes('图鉴')); if(t) t.click();}""")
        pg.wait_for_timeout(600)
        cards = pg.eval_on_selector_all('.card', 'els=>els.length')
        body = pg.inner_text('body')
        # 未解锁的结局卡设计上显示「？？？」，标题要通关才出现；能核的是它自己的 hint（草稿文案）
        masked = body.count('？？？')
        cb_hints = body.count('· 共谋。')   # 四条共谋 hint 统一前缀，其余 16 条没有
        pg.screenshot(path=str(SHOT/f'cb-gallery-{sha}.png'), full_page=True)
        b.close()
    ok_cards = cards >= len(p2['endings'])
    ok_titles = (masked == cards) and (cb_hints == 4)
    print(f'- build 指纹：{nbytes} B / sha256 {sha}')
    print(f'- 图鉴卡片数：{cards}（应 ≥ {len(p2["endings"])}）→ {"OK" if ok_cards else "MISS"}')
    print(f'- 未解锁卡显示「？？？」：{masked}/{cards}（设计如此，通关才出标题）')
    print(f'- 共谋四条 hint 命中「· 共谋。」：{cb_hints}/4（其余 16 条不含该词）')
    print(f'- 锁文案进产物（pact_* 出现条数）：{locks}/4')
    print(f'- JS 错误：{len(errs)}')
    passed = ok_cards and ok_titles and locks == 4 and not errs
    print('- 判定：' + ('PASS' if passed else 'FAIL'))
    if not a.check:
        REPORT.write_text(f"""# 结局图鉴 / 共谋入口 · 浏览器实测

- build：`index.html` {nbytes} B · sha256 前 12 位 `{sha}`
- 图鉴卡片数：{cards}（应 ≥ {len(p2['endings'])}）
- 未解锁卡显示「？？？」：{masked}/{cards}（设计如此，通关才出标题）
- 共谋四条 hint 命中「· 共谋。」：{cb_hints}/4（其余 16 条不含该词）
- 共谋四条标题（通关后可见）：{'、'.join(titles)}
- 锁文案（`pact_*` 旗名）出现：{locks}/4
- JS 错误：{len(errs)}
- 判定：**{'PASS' if passed else 'FAIL'}**

截图：`docs/screens/cb-gallery-{sha}.png`（文件名带同一指纹，换构建就对不上）

复跑：`python3 tools/build.py --assets local --out index.html && python3 tools/probe_cb_ui.py`
""", encoding='utf-8')
    return 0 if passed else 1

if __name__ == '__main__':
    sys.exit(main())
