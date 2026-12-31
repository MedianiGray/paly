#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""正文级读世界（wtext）的浏览器实测（可复跑，钉 build 指纹）。

为什么要有它：`wtext` 是这一版新加的引擎机制，`verify.py` 里的 Python 模拟只证明
"按语义这一句成立"，不证明**引擎真的把它念出来**。元规范说"凡现状必须能反证"，
所以这里直接开浏览器、把世界状态塞进去、调 `goto()`，从 `#text` 里取真字。

用法：
  python3 tools/probe_wtext_ui.py            # 生成 docs/wtext-ui-report.md + 截图
  python3 tools/probe_wtext_ui.py --check    # 只判定；不过 exit 1
依赖：index.html 已构建、playwright + chromium 可用。
"""
import argparse, hashlib, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / 'index.html'
SHOT = ROOT / 'docs' / 'screens'
REPORT = ROOT / 'docs' / 'wtext-ui-report.md'

# (节点, 世界状态, 必须出现的一句, 必须不出现的另一句)
CASES = [
    ('c4', {'event:memory_seen': 1},
     '你刚才看完了那段记忆', '你提前断开了共振'),
    ('c4', {'event:memory_cut': 1},
     '你提前断开了共振', '你刚才看完了那段记忆'),
    ('b2', {'visit:med': 2},
     '这层楼你今天是第二次来了', None),
    ('w5', {'event:mirror': 1},
     '镜子那面墙你照过', None),
    ('z1b', {'visit:med': 1},          # 间章的正文读世界：这一句只在去过医疗部时出现
     '这层楼你走过两次了', None),
]
CONTROL = ('b2', {}, '这层楼你今天是第二次来了')   # 状态清零时这一句必须消失


def fingerprint():
    b = BUILD.read_bytes()
    return len(b), hashlib.sha256(b).hexdigest()[:12]


def render(pg, node, world):
    pg.evaluate("""([node, world])=>{
        S.world = Object.assign({}, world);
        S.id = node;
        goto(node);
        if (window.typing){ clearInterval(window.typing); window.typing = null; }
        document.getElementById('text').dataset.full.split('\\n').forEach(()=>{});
    }""", [node, world])
    pg.wait_for_timeout(260)
    # 打字机可能还没打完，取 dataset.full 里的全文（引擎自己拼的那一整段）
    return pg.eval_on_selector('#text', 'e=>e.dataset.full || e.textContent || ""')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    nbytes, sha = fingerprint()
    rows = {'build_bytes': nbytes, 'build_sha': sha, 'cases': [], 'pass': False}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
        pg = b.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BUILD.resolve().as_uri())
        pg.wait_for_timeout(900)
        pg.click('#btnNew')          # 标题屏上 S 还是 null，先开一个新周目再塞状态
        pg.wait_for_timeout(600)

        ok = True
        for node, world, want, forbid in CASES:
            txt = render(pg, node, world)
            hit = want in txt
            bad = bool(forbid) and forbid in txt
            ok = ok and hit and not bad
            rows['cases'].append({'node': node, 'world': world, 'want': want, 'hit': hit,
                                  'forbid': forbid, 'leaked': bad})
        # 对照组：同一个节点、世界状态清零，那一句必须不出现
        txt0 = render(pg, CONTROL[0], {})
        rows['control'] = {'node': CONTROL[0], 'absent': CONTROL[2] not in txt0,
                           'text_head': txt0[:60]}
        ok = ok and rows['control']['absent']
        rows['shot'] = f'wtext-ui-{sha}.png'
        pg.screenshot(path=str(SHOT / rows['shot']))
        rows['js_errors'] = errs
        rows['pass'] = ok and not errs
        b.close()

    if not a.check:
        lines = [f'# 正文级读世界（wtext）浏览器实测', '',
                 f'- build 指纹：{nbytes} B / sha256 {sha}',
                 f'- 用例：{len(CASES)} 条 + 1 条对照（状态清零必须消失）', '']
        for c in rows['cases']:
            mark = 'PASS' if (c['hit'] and not c['leaked']) else 'FAIL'
            lines.append(f"- {mark} `{c['node']}` world={c['world']} → 「{c['want']}」"
                         + (f"（反向句 `{c['forbid']}` 泄漏：{c['leaked']}）" if c['forbid'] else ''))
        lines.append(f"- 对照：`{rows['control']['node']}` 状态清零后该句消失 = {rows['control']['absent']}")
        lines += ['', f"- JS 错误：{len(rows['js_errors'])}",
                  f"- 判定：{'PASS' if rows['pass'] else 'FAIL'}",
                  '', f'截图（同一指纹）：`{rows["shot"]}`',
                  '', '复跑：`python3 tools/build.py --assets local --out index.html && python3 tools/probe_wtext_ui.py`']
        REPORT.write_text('\n'.join(lines) + '\n', encoding='utf-8')
        for c in rows['cases']:
            print(('PASS ' if (c['hit'] and not c['leaked']) else 'FAIL ') + f"{c['node']} {c['want'][:18]}")
        print(f"对照 {rows['control']['absent']} · JS 错误 {len(rows['js_errors'])} · 判定 {'PASS' if rows['pass'] else 'FAIL'}")
        print(f"截图 docs/screens/{rows['shot']}")
    return 0 if rows['pass'] else 1


if __name__ == '__main__':
    sys.exit(main())
