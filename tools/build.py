#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把分卷剧情与引擎模板合成单文件游戏。

默认（发布用，走豆包图床）：
    python3 tools/build.py            → ../心渊密钥.html

仓库 / GitHub Pages 用（图片走仓库内 assets/ 相对路径）：
    python3 tools/build.py --assets local --out index.html

参数：
    --assets {cdn,local}   图片地址来源（cdn=豆包图床绝对地址，local=assets/ 相对路径）
    --out PATH             输出文件（相对仓库根目录；绝对路径也可）
"""
import json, pathlib, sys, argparse

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
CDN_BASE = 'https://media.doubao.com/space/api/box/stream/download/all_by_mount_point/'


def load(name):
    return json.loads((SRC / name).read_text(encoding='utf-8'))


def merge():
    p1 = load('story.part1.json')
    p2 = load('story.part2.json')
    return {
        'meta': p1['meta'],
        'characters': p1['characters'],
        'nodes': {**p1['nodes'], **p2['nodes']},
        'endings': {**p1.get('endings', {}), **p2['endings']},
        'tech': load('tech.json')['items'],
    }


def asset_map(mode):
    """token → 实际地址。token 形如 __ASSET_bailing_neutral__ / __ASSET_keyvisual__"""
    table = load('assets.cdn.json')
    out = {}
    for key, tokid in table.items():
        token = '__ASSET_' + key.replace('-', '_') + '__'
        out[token] = (CDN_BASE + tokid) if mode == 'cdn' else f'assets/{key}.webp'
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--assets', choices=['cdn', 'local'], default='cdn')
    ap.add_argument('--out', default='../心渊密钥.html')
    args = ap.parse_args()

    story = merge()
    raw = json.dumps(story, ensure_ascii=False, separators=(',', ':'))
    if '</script' in raw:
        sys.exit('story contains </script>')

    tpl = (SRC / 'engine.template.html').read_text(encoding='utf-8')
    if '/*STORY_JSON*/' not in tpl:
        sys.exit('template marker missing')

    html = tpl.replace('/*STORY_JSON*/', raw)
    for token, url in asset_map(args.assets).items():
        html = html.replace(token, url)
    if '__ASSET_' in html:
        sys.exit('unresolved asset tokens left in output')

    out = pathlib.Path(args.out)
    if not out.is_absolute():
        out = (ROOT / out).resolve()
    out.write_text(html, encoding='utf-8')

    print(f'built {out}')
    print(f'  assets={args.assets}  nodes={len(story["nodes"])}  '
          f'endings={len(story["endings"])}  tech={len(story["tech"])}  '
          f'bytes={len(html.encode("utf-8"))}')
    return story


if __name__ == '__main__':
    main()
