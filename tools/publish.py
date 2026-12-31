#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""一键发布：把"构建 → 同步 → 提交 → 推送 → 核对"这五步合成一条命令。

之前每一步都手打，出错的地方全在这五步里：① 只推 xinyuan 分支不会更新 Pages（Pages 发的是 main 的 xinyuan/ 目录）；
② `rsync --delete` 会把被跟踪的 assets/ 删掉；③ `~/.gitconfig` 会丢，commit 直接失败；④ Pages 换版有延迟，curl 早了会误判。

用法：
  python3 tools/publish.py            # 全流程
  python3 tools/publish.py --no-build # 跳过构建（只改了文档/记录时）
  python3 tools/publish.py --dry      # 只打印将要做的事
"""
import argparse, json, pathlib, re, shutil, subprocess, sys, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
PUB = ROOT.parent / '议事厅-repo'
ID = ['-c', 'user.name=MedianiGray', '-c', 'user.email=medianigray@users.noreply.github.com']
SITE = 'https://medianigray.github.io/paly/'

def sh(cmd, cwd, check=True):
    r = subprocess.run(cmd, cwd=str(cwd), shell=isinstance(cmd, str), capture_output=True, text=True)
    if check and r.returncode:
        print(f"✗ {' '.join(cmd) if isinstance(cmd, list) else cmd}\n{r.stdout[-800:]}{r.stderr[-800:]}")
        sys.exit(1)
    return r

def fetch_bytes(url):
    return len(urllib.request.urlopen(url, timeout=30).read())

def render_blueprint():
    """把 docs/制作蓝图.md 渲染成 Pages 上点得开的页面。

    为什么要有这一步：GitHub 的 blob 链接带中文路径，转发出去经常变成 404/400，
    评审就是在这儿踩空的。页面地址是纯 ASCII、永远解析得到，源码仍在仓库里那一个 .md。
    """
    import markdown
    md_path = ROOT / 'docs' / '制作蓝图.md'
    if not md_path.exists():
        print('  （没有 docs/制作蓝图.md，跳过）'); return
    body = markdown.markdown(md_path.read_text(encoding='utf-8'),
                             extensions=['tables', 'fenced_code', 'sane_lists', 'toc'])
    html = f"""<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>心渊密钥 · 制作蓝图</title>
<style>
:root{{--bg:#080d15;--fg:#cfe0f0;--dim:#7c93a8;--line:rgba(120,180,230,.16);--accent:#7fd3ff}}
*{{box-sizing:border-box}}
body{{margin:0;background:var(--bg);color:var(--fg);font:15px/1.95 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;
padding:28px 18px 80px;max-width:920px;margin:0 auto}}
h1{{font-size:26px;letter-spacing:.04em;margin:0 0 18px;color:#e8f3ff}}
h2{{font-size:19px;margin:38px 0 12px;padding-bottom:8px;border-bottom:1px solid var(--line);color:#dcecff}}
h3{{font-size:16px;margin:26px 0 8px;color:#c8e2ff}}
blockquote{{margin:14px 0;padding:10px 14px;border-left:2px solid rgba(127,211,255,.45);background:rgba(127,211,255,.05);color:#a9c4d8}}
code{{background:rgba(127,211,255,.10);padding:1px 5px;border-radius:4px;font-size:13px;color:#9be2ff}}
pre{{background:rgba(12,20,32,.9);border:1px solid var(--line);border-radius:10px;padding:14px;overflow:auto}}
pre code{{background:none;padding:0;color:#b9d6ea;font-size:12.5px;line-height:1.8}}
table{{width:100%;border-collapse:collapse;margin:14px 0;font-size:13px}}
th,td{{border:1px solid var(--line);padding:7px 9px;text-align:left;vertical-align:top}}
th{{background:rgba(127,211,255,.07);color:#cfe6ff;font-weight:500;white-space:nowrap}}
a{{color:var(--accent);text-decoration:none;border-bottom:1px dotted rgba(127,211,255,.4)}}
.foot{{margin-top:44px;padding-top:14px;border-top:1px solid var(--line);color:var(--dim);font-size:12px}}
@media(max-width:520px){{body{{padding:18px 12px 60px}}table{{font-size:12px}}th,td{{padding:5px 6px}}}}
</style></head><body>
{body}
<div class="foot">源文件：仓库 <code>xinyuan</code> 分支 <code>docs/制作蓝图.md</code>（本页由 <code>tools/publish.py</code> 渲染，勿手改）。
　游戏：<a href="../xinyuan/">medianigray.github.io/paly/xinyuan/</a>　记录：<a href="./">council/</a>　工坊：<a href="../orchestra/">orchestra/</a></div>
</body></html>"""
    dst = PUB / 'council' / 'blueprint.html'
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(html, encoding='utf-8')
    print(f'  council/blueprint.html {len(html.encode("utf-8"))} 字节')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--no-build', action='store_true')
    ap.add_argument('--dry', action='store_true')
    a = ap.parse_args()
    steps = []

    if not a.no_build:
        steps.append(('构建单文件', lambda: sh([sys.executable, 'tools/build.py', '--assets', 'local', '--out', 'index.html'], ROOT)))
    steps.append(('同步 index.html 到 Pages 仓', lambda: shutil.copy2(ROOT / 'index.html', PUB / 'xinyuan' / 'index.html')))
    steps.append(('同步会议记录到 council/records（只覆盖同名文件，不删别的）', sync_records))
    steps.append(('渲染制作蓝图 → council/blueprint.html（别人点得开的中文路径）', render_blueprint))
    steps.append(('同步工坊看板到 orchestra/（只覆盖同名文件）', sync_orchestra))
    steps.append(('心渊仓提交推送 xinyuan 分支', commit_xinyuan))
    steps.append(('Pages 仓提交推送 main 分支', commit_pub))
    steps.append(('核对线上字节数', verify_online))

    for name, fn in steps:
        if a.dry:
            print('·', name); continue
        print('▸', name, flush=True)
        fn()
    print('✓ 发布完成' if not a.dry else '(dry run)')

def sync_records():
    src, dst = ROOT / 'council' / 'records', PUB / 'council' / 'records'
    dst.mkdir(parents=True, exist_ok=True)
    for f in list(src.glob('*.json')) + list(src.glob('*.md')):
        shutil.copy2(f, dst / f.name)

def sync_orchestra():
    src = ROOT / 'orchestra'
    if not src.exists():
        print('  （没有 orchestra/，跳过）'); return
    dst = PUB / 'orchestra'; dst.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src / 'board.html', dst / 'index.html')
    if (src / 'snapshot.json').exists():
        shutil.copy2(src / 'snapshot.json', dst / 'snapshot.json')

def commit_xinyuan():
    sh(['git', 'add', '-A'], ROOT)
    if sh(['git', 'status', '--porcelain'], ROOT).stdout.strip():
        sh(['git'] + ID + ['commit', '-q', '-m', 'chore(publish): 同步正文与会议记录'], ROOT)
    sh(['git', 'push', '-q', 'origin', 'HEAD:xinyuan'], ROOT)

def commit_pub():
    sh(['git', 'fetch', '-q', 'origin'], PUB)
    sh(['git', 'rebase', '-q', 'origin/main'], PUB, check=False)
    sh(['git', 'add', 'xinyuan/index.html', 'council'], PUB)
    if (PUB / 'orchestra').exists():
        sh(['git', 'add', 'orchestra'], PUB)
    if sh(['git', 'status', '--porcelain'], PUB).stdout.strip():
        sh(['git'] + ID + ['commit', '-q', '-m', 'publish: 心渊 + 接棒会记录'], PUB)
    sh(['git', 'push', '-q', 'origin', 'HEAD:main'], PUB)

def verify_online():
    want = (ROOT / 'index.html').stat().st_size
    for i in range(6):
        try:
            got = fetch_bytes(SITE + 'xinyuan/')
            if got == want:
                print(f"  xinyuan/ {got} 字节 = 本地 {want} ✓")
                break
        except Exception as e:
            print(f"  第 {i+1} 次取失败：{e}")
        time.sleep(15)
    else:
        print(f"  ⚠️ Pages 字节数仍不一致（本地 {want}），稍后自己再 curl 一次")
    try:
        n = len(json.loads(urllib.request.urlopen(SITE + 'council/records/index.json', timeout=20).read())['meetings'])
        print(f"  council/records/index.json 可读，{n} 场会 ✓")
    except Exception as e:
        print(f"  ⚠️ council 记录取不到：{e}")
    try:
        print(f"  council/blueprint.html {fetch_bytes(SITE + 'council/blueprint.html')} 字节 ✓")
    except Exception as e:
        print(f"  ⚠️ council 记录取不到：{e}")

if __name__ == '__main__':
    main()
