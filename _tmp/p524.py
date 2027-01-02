# -*- coding: utf-8 -*-
"""P5-24：三处跨周目回访（城市开场 / 急救走廊 / 财团电梯间）。
只在既有节点上加 revisit{across,min,n}，正文一字不动。"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
F = ROOT / 'src' / 'story.part1.json'
d = json.loads(F.read_text(encoding='utf-8'))
N = d['nodes']

NEW = {
 "rv_city": {
  "ch": "序章 · 密钥觉醒", "bg": "city", "sp": "旁白 · 上一周目", "place": "city",
  "t": "电网的脉搏这回你先听见了：路灯在第四秒呼吸一下，你跟着数，数完猜它下一次在第几秒——三次三次预判，两次准。\n"
       "值夜的人还是那几个，自动门的毛病也没修：半秒里开合三次，店员蹲下去看感应器，外卖骑手骂了一句，接着骑；四点半的垃圾车还是晚两分钟，喇叭照旧两声。\n"
       "不一样的是门禁：地下三层这张卡今晚第一次就绿了，没让你多贴那半秒。屏幕上的小字换了一行：「欢迎回来，第 2 次」。\n"
       "巡检屏还是十二个绿点，第三个灭了又亮——它每晚都这样，只是上一回你不知道。",
  "obs": "三次预判两次准、刷卡第一次就绿、屏上写着「第 2 次」——城市一点没变，是门先认了你。",
  "n": "p_wake"
 },
 "rv_lab": {
  "ch": "序章 · 密钥觉醒", "bg": "lab", "sp": "旁白 · 上一周目", "place": "lab",
  "t": "这回她先数完才抬眼。六根，编号 01 到 06，缺的是 04——那根在推车被压断的扶手上，管口朝下，滴着半滴。\n"
       "她把 04 捡起来，插回盒里，念编号：01、02、03——念到 4 停住，重新从 01 念一遍，念完才盖上盒盖。\n"
       "第一句还是那句「你为什么要回来」，只是这次她把话说成了两截：先说「上一回」，顿一下，再说「这一回」。\n"
       "她手背上的碘伏还没干，蹭在裤子上又蹭出一道黄印，位置跟上次差了一指宽。",
  "obs": "缺的是 04 那根、编号从 01 重念、一句话分成上一回与这一回——同一个人，第二次被问同一句话，答法已经不同。",
  "n": "p_med"
 },
 "rv_auction": {
  "ch": "第二章 · 赤金牢笼", "bg": "city", "sp": "旁白 · 上一周目", "place": "auction",
  "t": "电梯这回只刷了一次卡：大堂那关放行，进高层区的第二次刷卡没再跳「访客」，屏幕上多出一格权限，写着「回访」。\n"
       "八十六层还是八十六层，落地窗还是擦得能照见指甲——只是这回指甲剪短了，右手食指有一道磨痕，像数钱数出来的。\n"
       "她没起身，先侧头看了一眼门禁记录，再抬眼看你：「上回你到这儿，我等了四分钟。」\n"
       "四分钟这个数她没查表，说完就翻过面前的纸，纸角压在镇纸下面，压得比上次正。",
  "obs": "刷卡一次、权限多一格「回访」、她记得的四分钟——她记住的不是你来过，是你上回迟了几分钟。",
  "n": "m1"
 },
}

# 三处既有节点：只加 revisit 键
HOOK = {"p_open": ("rv_city", "city"), "p_save": ("rv_lab", "lab"), "ch2": ("rv_auction", "auction")}
for nid, (rv, place) in HOOK.items():
    nd = N[nid]
    assert nd.get('place') == place, (nid, nd.get('place'))
    assert 'revisit' not in nd, nid
    nd['revisit'] = {"across": 1, "min": 9, "n": rv}
for k, v in NEW.items():
    assert k not in N
    N[k] = v

F.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
print('三处回访已挂：', ', '.join(f'{a}→{b}' for a, (b, _) in HOOK.items()))
