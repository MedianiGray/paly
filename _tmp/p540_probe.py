# -*- coding: utf-8 -*-
import json,pathlib
N={**json.load(open('src/story.part1.json',encoding='utf-8'))['nodes'],**json.load(open('src/story.part2.json',encoding='utf-8'))['nodes']}
TEXTS={
'qc9':['序章值班册上，先从你签的那一行说起','问过是谁、推过瓶子、拧过表，凑两条'],
'b5x':['先把财团顾问那张证亮出来','见过吴子，也看她数过星轨'],
'qk2':['二章推对过的那一次，照着再来一遍','序章那三处岔口走过两处'],
'qw2a':['先看还坐在走廊上等的那个人','水箱看过，账也对上了'],
'qk4':['按竞价那回的算法，一笔一笔倒推','问过急不急、看过疤、翻过日志，凑两条'],
'r_store':['照替她保管名单那回的稳妥来','这次心里没底，就照着没底的那份走'],
'x2r':['照查线那回的查法，一条一条查','星图失过手，缺页也问过'],
'qz4b':['按序章值班册的顺序，从头念','问过是谁、看过笔锋、赌过一回'],
'qz5':['这一路稳下来的那份，正好用在这','答应过替她养花，也看她数过星轨'],
'b38x':['先把散落的手套叠齐，再念数','等人的人和见过的人，都在'],
'b40a':['先把手背那道还没好的口子翻过来','照学过分管的那种量法','把单子上数过的那三样拢到一起问','亮出科研助手那张临时证','她那套走法你还没学过'],
'b40b':['账已经对上了，就按对上的那本签','硬币和缺页都问过','竞过价、赢过星图、记过量','二章推对过一次，这次照那次推','那个「急」字没问，就按不急的写法签'],
'b40c':['先看她手腕上那道还没结的伤','量过的舱、查过的线','硬币、年份、名字，凑两条','这次不冲，坐着把四条波形从头看完','替明岩挡过那一下'],
'b40d':['照问缺页那次的问法，先核页码','日志和刻度一起对','序章那几处岔口走过两处的人','顶过他一回，这次照顶过的那回','那个「急」字没问，就按不急的核法'],
}
def onoff(c):
    if 'flag' in c: return {'flags':{c['flag']:True},'trust':0}, {'flags':{},'trust':0}
    if 'notFlag' in c: return {'flags':{},'trust':0}, {'flags':{c['notFlag']:True},'trust':0}
    if 'flagsAll' in c:
        f=c['flagsAll']; return {'flags':{x:True for x in f},'trust':0}, {'flags':{f[0]:True},'trust':0}
    fc=c['flagsCount']; f=fc['flags']; k=fc.get('min',1)
    return {'flags':{x:True for x in f[:k]},'trust':0}, {'flags':{f[0]:True} if k>1 else {},'trust':0}
lines=[]
for fork,texts in TEXTS.items():
    v=N[fork]
    for t in texts:
        m=[c for c in v['choices'] if (c.get('t') or '').startswith(t)]
        assert len(m)==1,(fork,t,len(m))
        c=m[0]; assert c.get('if'), (fork,t)
        on,off=onoff(c['if'])
        phrase=t[:11]
        lines.append(f"    ({fork!r},'',{c['lock']!r},{c['n']!r},{phrase!r},{{}},{on!r},{off!r}),")
print(len(lines),'条')
p=pathlib.Path('tools/probe_cond_ui.py'); s=p.read_text(encoding='utf-8')
head='''    # P5-40 四十条：四个新岔口（b40a 膜的用量 / b40b 签字前 / b40c 四条波形 / b40d 时间戳与页码）
    # 各五道门，外加九处老岔口与井口叉各叠两道
'''
i=s.index('\n]\n')
s=s[:i]+'\n'+head+'\n'.join(lines)+s[i:]
p.write_text(s,encoding='utf-8')
print('探针追加完成')
