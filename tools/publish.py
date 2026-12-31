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

if __name__ == '__main__':
    main()
