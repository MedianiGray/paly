#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""技术谱的浏览器实测（可复跑，不靠"我实测过"这句话）。

为什么要有它：元规范写着"凡现状必须能反证"。上一条消息里"浏览器里实测过"是自述，
源码里只能搜到字段名，10 张卡与四问面板没法从源码复核。这个脚本把结论钉在
**某一次 build 的指纹**（字节数 + sha256 前 12 位）上，换一版构建指纹就变，报告对不上就是没跑。

用法：
  python3 tools/probe_techui.py            # 生成 docs/tech-ui-report.md + 截图
  python3 tools/probe_techui.py --check    # 只判定，不出文件；不过 exit 1
依赖：index.html 已构建、playwright + chromium 可用。
"""
import argparse, hashlib, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
REPORT = ROOT / 'docs' / 'tech-ui-report.md'


def fingerprint():
    b = BUILD.read_bytes()
    return len(b), hashlib.sha256(b).hexdigest()[:12]


def probe():
    from playwright.sync_api import sync_playwright
    nbytes, sha = fingerprint()
    tech = json.loads((ROOT / 'src' / 'tech.json').read_text(encoding='utf-8'))['items']
    want_cards = len(tech)
    pend = [k for k, v in tech.items() if v.get('status') != 'mounted']
    rows = {'build_bytes': nbytes, 'build_sha': sha, 'tech_total': want_cards, 'pending': pend}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = b.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri())
        pg.wait_for_timeout(1000)
        rows['title_button'] = pg.query_selector('#btnTech') is not None

        pg.click('#btnTech'); pg.wait_for_timeout(350)
        sheet = pg.inner_text('#overlay')
        rows['cards'] = pg.eval_on_selector_all('.card.tech', 'els=>els.length')
        rows['tech_index_header'] = sheet.splitlines()[0] if sheet else ''
        rows['pending_marked'] = sum(1 for k in pend if '未写入' in sheet)
        pg.screenshot(path=str(SHOT / f'tech-ui-index-{sha}.png'))

        pg.eval_on_selector_all('.card.tech', """els=>{
            for (const e of els){
                const cs = e.querySelector('.cs');
                if (cs && cs.textContent.indexOf('正文还没写到') < 0){ e.click(); return; }
            }
        }""")
        pg.wait_for_timeout(350)
        d = pg.inner_text('#overlay')
        rows['sheet_title'] = d.splitlines()[0] if d else ''
        for kw, key in (('可核事实', 'tag_fact'), ('我的推论', 'tag_infer'), ('能动手', 'tag_probe'), ('来源', 'src_link')):
            rows[key] = kw in d
        rows['href'] = pg.eval_on_selector('#overlay a', 'a=>a.getAttribute("href")') if pg.query_selector('#overlay a') else None
        pg.screenshot(path=str(SHOT / f'tech-ui-sheet-{sha}.png'))
        pg.click('#closeTech'); pg.wait_for_timeout(250)

        pg.click('#btnNew'); pg.wait_for_timeout(1400)
        chip = pg.query_selector('#techChip')
        rows['chip_visible'] = bool(chip) and 'on' in (chip.get_attribute('class') or '')
        rows['chip_text'] = chip.inner_text().strip() if chip else ''
        pg.screenshot(path=str(SHOT / f'tech-ui-chip-{sha}.png'))

        # 图鉴底部的技术谱入口
        pg.keyboard.press('Escape')
        pg.wait_for_timeout(200)
        rows['gallery_entry'] = pg.evaluate("() => { try { openGallery(); return document.getElementById('techBtn') !== null; } catch(e) { return 'ERR:' + e.message; } }")
        rows['js_errors'] = errs
        b.close()
    rows['ok'] = (
        rows.get('cards') == want_cards
        and rows.get('pending_marked') == len(pend)
        and all(rows.get(k) for k in ('tag_fact', 'tag_infer', 'tag_probe', 'src_link'))
        and rows.get('chip_visible')
        and rows.get('gallery_entry') is True
        and not errs
    )
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    if not BUILD.exists():
        print('✗ 先构建：python3 tools/build.py --assets local --out index.html'); return 1
    try:
        r = probe()
    except Exception as e:
        print(f'✗ 探针跑不起来：{e}'); return 1
    lines = [
        '# 技术谱 · 浏览器实测（probe_techui.py 生成，勿手改）\n',
        f'- 构建指纹：**{r["build_bytes"]} 字节 / sha256: {r["build_sha"]}**（指纹变了这条记录就作废，重跑）',
        f'- 技术谱卡片：**{r["cards"]} / {r["tech_total"]}** 张',
        f'- 待执笔标记：{r["pending_marked"]} / {len(r["pending"])} 条（{", ".join(r["pending"])}）',
        f'- 四问面板：标签 {", ".join(k for k in ("tag_fact", "tag_infer", "tag_probe") if r.get(k))}；来源链接 {r.get("href")}',
        f'- 正文对照签：可见 {r.get("chip_visible")}；文字「{r.get("chip_text")}」',
        f'- 图鉴入口：{r.get("gallery_entry")}',
        f'- JS 错误：{r.get("js_errors") or "0"}',
        f'- 判定：{"PASS" if r["ok"] else "FAIL"}',
        f'\n截图（文件名带同一指纹）：`tech-ui-index-{r["build_sha"]}.png`、`tech-ui-sheet-{r["build_sha"]}.png`、`tech-ui-chip-{r["build_sha"]}.png`',
        f'\n复跑：`python3 tools/build.py --assets local --out index.html && python3 tools/probe_techui.py`',
    ]
    txt = '\n'.join(lines)
    print(txt)
    if not a.check:
        REPORT.write_text(txt + '\n', encoding='utf-8')
        print(f'\n已写 {REPORT.relative_to(ROOT)}')
    return 0 if r['ok'] else 1


if __name__ == '__main__':
    sys.exit(main())
