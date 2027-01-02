#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P5-51：跨角色事件 28 → 35。七个宿主各加一句并排反应。

不新增节点，只把 `cross` 挂到既有正文节点上：两句各用**宿主章那把尺子**报数，
一行里两个人同时在场。`min` 是两人信任下限，`w` 是"共同经历过"的世界键。
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
X = {
 'c3b': dict(a='bailing', b='xiaoman', min=3,
   t='她伸手把滴速从二十二调到十八，调完看表，数满六十秒才点头；小满蹲在柜边数瓶子，一排放六瓶，第三排只剩四瓶，她说这一排不够一夜。'),
 'm6b': dict(a='mingyan', b='xiaoman', min=2,
   t='她把两张凭条并排压在桌上，两笔走账都在十六点四十，字迹是同一个人；小满把水票摊在旁边，一张一块五，四十七张叠成十摞，说这一摞是三顿夜宵的钱。'),
 'k1b': dict(a='wuzi', b='xiaoman', min=3,
   t='她先量余量：整箱六只空了两只，出库三条没销；小满把抹布三块叠齐，两块干一块湿，说湿的那块是刚擦过秤盘的。'),
 'z1n': dict(a='mingyan', b='wuzi', min=3,
   t='她把台历翻到十七号，又对了一遍计数器 0157；雾子把送检单抖平，页码 51 跳 53，缺的那页毛边朝装订侧——两个人报的是同一个钟点，差四分钟。'),
 'g2x': dict(a='wuzi', b='bailing', min=4,
   t='她蹲下量门缝，最窄处一公分，手指伸进去能碰到冷风；雾子站着数层标，四块里第四块钉歪了一指，说歪的这一块才是常开的那扇。'),
 't5b': dict(a='xiaoman', b='bailing', min=4, w=['event:k43b_bed_7'],
   t='她把心电纸按在膝上，三张里最后一张心率四十九，比前一张少三个心搏；小满数窗外的灯，二十六盏亮九盏，说数过的数不会自己变。'),
 'm3b': dict(a='bailing', b='mingyan', min=2,
   t='她把药单上的数字念了一遍：五毫升、三片、五分钟；明焰把押金单翻过来，背面那道折痕正压在金额那一行，说钱的事都折在同一处。'),
}


def main():
    files = {}
    for f in ('src/story.part1.json', 'src/story.part2.json'):
        p = ROOT / f
        files[f] = (p, json.loads(p.read_text(encoding='utf-8')))
    n = 0
    for host, cr in X.items():
        f = next(k for k, (p, d) in files.items() if host in d['nodes'])
        nd = files[f][1]['nodes'][host]
        assert 'cross' not in nd, host
        assert nd.get('t'), host
        nd['cross'] = cr
        n += 1
        print(f'{host} 挂 {cr["a"]}×{cr["b"]} min{cr["min"]}')
    for f, (p, d) in files.items():
        p.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
    print('加', n)


if __name__ == '__main__':
    main()
