# -*- coding: utf-8 -*-
"""P5-27：四处旧场景各加一句跨周目回响（recall），每句都指回一句具体的旧话。"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
P1 = ROOT / 'src' / 'story.part1.json'
P2 = ROOT / 'src' / 'story.part2.json'

ADD = {
    'story.part1.json': {
        'c2': [{"who": "bailing", "w": ["person:bailing"],
                "t": "「你那天没回答我。」她把手套一只一只脱下来，摆在膝盖上，「我问你为什么要回来，你只把我往前拖。」"
                     "「现在我大概知道答案了——你数到三十滴才关水，数不清的人不会往回跑。」"}],
        'm7b': [{"who": "mingyan", "w": ["person:mingyan"],
                 "t": "「我上回给过你三分钟。」她把钥匙按在你掌心里，指腹压着那截铜，「你用了两分四十秒。」"
                       "「二十秒是你在楼下等电梯——我等的是这个二十秒。」"}],
    },
    'story.part2.json': {
        'x3a': [{"who": "xiaoman", "w": ["person:xiaoman"],
                 "t": "「我第一天在门口问你的那句话，你到今天才答。」她把兜帽往后推，露出两只耳朵，"
                       "「红色的星轨，你昨晚看见了没有——你现在说的话，跟那晚不一样了。」"}],
        't6': [{"who": "xiaoman", "w": ["person:xiaoman"],
                "t": "「拍卖会那次你举牌，我在楼上数灯。」她说，「数到第九盏才敢呼吸。」"
                      "「现在我数到第九盏，整条街就只剩我脚下这块亮——你说巧不巧。」"}],
    },
}

for name, items in ADD.items():
    f = ROOT / 'src' / name
    d = json.loads(f.read_text(encoding='utf-8'))
    N = d['nodes']
    for nid, rows in items.items():
        assert nid in N, nid
        assert 'recall' not in N[nid], nid
        for r in rows:
            assert r['who'] in ('bailing','mingyan','wuzi','xiaoman'), r['who']
        N[nid]['recall'] = rows
    f.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
print('四处回响已挂：c2 / m7b / x3a / t6')
