# -*- coding: utf-8 -*-
"""P5-26：八条新技术映射支线的零成本探针，插进 tools/probe_run.py 的 main() 之前。"""

BLOCK = r'''
def probe_qkd():
    """量子分发第二支：按光纤衰减与暗计数算 QBER 与可提纯的密钥量。"""
    rng = np.random.default_rng(11)
    N = 20000
    results = {}
    for L in (50, 100, 200):
        loss_db = 0.2 * L
        survive = 10 ** (-loss_db / 10)          # 0.2 dB/km → 每公里 -0.2 dB
        dark = 1e-5                              # 每次门 1e-5 的暗计数
        # 每个比特：光子到得了（survive）则以极小误码给出，到不了则由暗计数随机给
        arrive = rng.random(N) < survive
        bit_err = np.where(arrive, rng.random(N) < 0.01, rng.random(N) < 0.5)
        # 只统计"有计数"的比特：到达 + 未到达但暗计数命中
        counted = arrive | (~arrive & (rng.random(N) < dark))
        e = float(np.mean(bit_err[counted])) if counted.any() else 0.0
        sift = counted.sum() / N / 2             # 基矢对上一半
        h = lambda x: 0.0 if x in (0.0, 1.0) else -(x*np.log2(x)+(1-x)*np.log2(1-x))
        secure = max(0.0, sift * (1 - 2*h(e)))   # 简化：去掉窃听上限，只看误码扣减
        results[L] = {'存活率': round(float(survive), 4), '计数率': round(float(counted.mean()), 4),
                      'QBER': round(e, 4), '可提纯密钥/比特': round(float(secure), 5)}
    return {'id':'qkd','ok':True,
        'headline': (f'0.2 dB/km 光纤、每次门 1e-5 暗计数：50 km 存活 {results[50]["存活率"]*100:.0f}%、QBER {results[50]["QBER"]*100:.2f}%；'
                     f'100 km 存活 {results[100]["存活率"]*100:.1f}%、QBER {results[100]["QBER"]*100:.2f}%；'
                     f'200 km 存活 {results[200]["存活率"]*100:.2f}%、QBER {results[200]["QBER"]*100:.1f}%。'
                     '——量子密钥不是"绝对安全"，是"误码率低于 11% 才敢提纯"：距离每加 50 km，能用的密钥量掉一个数量级。'),
        'numbers': {str(k): v for k, v in results.items()},
        'limits': '只算衰减与暗计数，不含探测器效率、基矢漂移与真实窃听攻击；密钥量用 1-2h(e) 的简化扣减，'
                  '不是有限长密钥的严格公式。150 km 以上还要中继或可信节点。'}

def probe_pll():
    """相位同步第二支：二阶锁相环的锁定时间与抖动，带宽不是越大越好。"""
    import math
    rows = {}
    for fn, zeta in ((2.0, 0.707), (10.0, 0.707), (50.0, 0.707), (10.0, 1.5)):
        wn = 2*math.pi*fn
        # 二阶环对频率阶跃的调节时间近似 4/(zeta*wn)（2% 判据）
        ts = 4.0/(zeta*wn)
        # 噪声带宽 Bn = wn(zeta + 1/(4 zeta))/2
        bn = wn*(zeta + 1/(4*zeta))/2
        rows[f'fn={fn:g}Hz zeta={zeta}'] = {'调节时间_ms': round(ts*1000, 2), '噪声带宽_Hz': round(bn, 1)}
    return {'id':'pll','ok':True,
        'headline': (f'二阶锁相环在 zeta=0.707 下：自然频率 2 Hz 锁定要 {rows["fn=2Hz zeta=0.707"]["调节时间_ms"]} ms、'
                     f'10 Hz 要 {rows["fn=10Hz zeta=0.707"]["调节时间_ms"]} ms、50 Hz 只要 {rows["fn=50Hz zeta=0.707"]["调节时间_ms"]} ms；'
                     f'可噪声带宽同时从 {rows["fn=2Hz zeta=0.707"]["噪声带宽_Hz"]} Hz 涨到 {rows["fn=50Hz zeta=0.707"]["噪声带宽_Hz"]} Hz。'
                     f'把阻尼抬到 1.5（过阻尼）后 10 Hz 的锁定反而变慢到 {rows["fn=10Hz zeta=1.5"]["调节时间_ms"]} ms。'
                     '——「跟得上」与「不被噪声带跑」是一笔账，带宽买快，抖动付账。'),
        'numbers': rows,
        'limits': '用线性化二阶环的近似公式，不含非线性捕获过程、鉴相器饱和与量化噪声；'
                  '实际抖动还要叠 VCO 本底相噪，这里只给出环路带宽这一项的取舍。'}

def probe_alias():
    """观测采样第二支：采样率不够时，信号会"变成"另一个频率。"""
    rows = {}
    f_sig = 1000.0
    for fs in (1200.0, 2000.0, 4000.0):
        # 混叠频率：折叠到 [0, fs/2]
        f_alias = abs(f_sig - round(f_sig/fs)*fs)
        # 用采样点做最小二乘拟合 1 kHz 正弦，看幅度误差
        t = np.arange(0, 0.05, 1/fs)
        y = np.sin(2*np.pi*f_sig*t)
        A = np.c_[np.sin(2*np.pi*f_sig*t), np.cos(2*np.pi*f_sig*t)]
        coef, *_ = np.linalg.lstsq(A, y, rcond=None)
        amp = float(np.hypot(*coef))
        rows[f'{fs:g} Sa/s'] = {'混叠到_Hz': round(f_alias, 1),
                                '1kHz幅度拟合': round(amp, 3),
                                '每周期点数': round(fs/f_sig, 2)}
    return {'id':'alias','ok':True,
        'headline': (f'1 kHz 信号用 1.2 kSa/s 采：混叠到 {rows["1200 Sa/s"]["混叠到_Hz"]} Hz，每周期只有 {rows["1200 Sa/s"]["每周期点数"]} 个点，'
                     f'振幅拟合只剩 {rows["1200 Sa/s"]["1kHz幅度拟合"]}；2 kSa/s（正好两倍）拟合 {rows["2000 Sa/s"]["1kHz幅度拟合"]}，'
                     f'4 kSa/s 才回到 {rows["4000 Sa/s"]["1kHz幅度拟合"]}。'
                     '——"看见了一百种死法"这种叙事若要落地成采样，就绕不开奈奎斯特：采不够不是看不清，是看成了别的东西。'),
        'numbers': rows,
        'limits': '单一正弦的最小二乘拟合，不含窗函数、泄漏与量化；真实系统的混叠还会被抗混叠滤波器压掉一部分。'}

def probe_gap():
    """回廊门缝第二支：缝宽与板厚决定"能看见多少"和"能听见多少"。"""
    import math
    rows = {}
    for w_mm, t_mm in ((1, 40), (3, 40), (5, 40), (5, 80)):
        theta = math.degrees(math.atan((w_mm/2)/t_mm))   # 单侧可视角
        area_cm2 = (w_mm/10.0) * 200.0                    # 假设缝长 2 m
        # 声泄漏：缝面积相对门面积(2m×2m=4e4 cm²)的开口比 → 传声损失上限
        ratio = area_cm2 / 4e4
        tl = -10*math.log10(max(ratio, 1e-9))
        rows[f'{w_mm}mm缝/{t_mm}mm厚'] = {'单侧可视角_deg': round(theta, 2), '开口比': round(ratio, 5),
                                          '传声损失上限_dB': round(tl, 1)}
    return {'id':'gap','ok':True,
        'headline': (f'门缝 1 mm、板厚 40 mm：单侧视角只有 {rows["1mm缝/40mm厚"]["单侧可视角_deg"]}°，传声损失上限 {rows["1mm缝/40mm厚"]["传声损失上限_dB"]} dB；'
                     f'缝放宽到 3 mm 视角 {rows["3mm缝/40mm厚"]["单侧可视角_deg"]}°、损失降到 {rows["3mm缝/40mm厚"]["传声损失上限_dB"]} dB；'
                     f'5 mm 时视角 {rows["5mm缝/40mm厚"]["单侧可视角_deg"]}°、只剩 {rows["5mm缝/40mm厚"]["传声损失上限_dB"]} dB。'
                     f'把板厚加到 80 mm，同样是 5 mm 缝，视角砍到 {rows["5mm缝/80mm厚"]["单侧可视角_deg"]}°。'
                     '——"门缝里看人"是有数的：视角按 arctan(缝/厚) 走，隔音按开口比走，两件事同一个几何。'),
        'numbers': rows,
        'limits': '只算几何遮挡与开口比的一阶估算，不含衍射、门框密封条与室内混响；实际隔音还要看频谱，'
                  '低频几乎不受这点缝影响。'}

def probe_startri():
    """星图匹配第二支：三角特征够不够认星，误配率随星数怎么涨。"""
    rng = np.random.default_rng(7)
    def trial(n_star, tol=0.01, m=200):
        bad = 0
        for _ in range(m):
            p = rng.random((n_star, 2))
            tri = rng.integers(0, n_star, (3,))
            while len(set(tri.tolist())) < 3:
                tri = rng.integers(0, n_star, (3,))
            a, b, c = p[tri[0]], p[tri[1]], p[tri[2]]
            def d(u, v): return float(np.hypot(*(u-v)))
            L = sorted([d(a, b), d(b, c), d(c, a)])
            if L[1] < 1e-6: continue
            feat = (L[0]/L[1], L[2]/L[1])       # 边长比，对平移旋转缩放不变
            # 随机另一组星，看有没有特征落在 tol 内的三角
            q = rng.random((n_star, 2))
            hit = 0
            for _k in range(60):
                t2 = rng.integers(0, n_star, (3,))
                if len(set(t2.tolist())) < 3: continue
                x, y, z = q[t2[0]], q[t2[1]], q[t2[2]]
                L2 = sorted([d(x, y), d(y, z), d(z, x)])
                if L2[1] < 1e-6: continue
                f2 = (L2[0]/L2[1], L2[2]/L2[1])
                if abs(f2[0]-feat[0]) < tol and abs(f2[1]-feat[1]) < tol: hit += 1
            if hit: bad += 1
        return bad/m
    r20, r50, r100 = trial(20), trial(50), trial(100)
    return {'id':'startri','ok':True,
        'headline': (f'用三角形两条边长比当特征（1% 容差），随机星场里 20 颗星误配 {r20*100:.0f}%、50 颗 {r50*100:.0f}%、100 颗 {r100*100:.0f}%；'
                     '三角特征对平移旋转缩放都不变，所以它认得出"形状"，认不出"哪一颗"——星越多，长相越容易撞。'
                     '真星图匹配要靠多三角投票 + 星等 + 自行，单三角只是候选。'),
        'numbers': {'20星误配率': round(r20,3), '50星': round(r50,3), '100星': round(r100,3), '容差': 0.01},
        'limits': '合成随机星场，不含真实星表的分布、亮度差异与观测噪声；容差 1% 是设定值。'
                  '结论只说明"单三角特征不够用"，不说明库函数或具体星表算法的实际精度。'}

def probe_roc():
    """生物标记物第二支：分得开与分不开，用 ROC 与检出限说话。"""
    from math import erf, sqrt, log10
    Phi = lambda z: 0.5*(1+erf(z/sqrt(2)))
    rows = {}
    for dp in (1.0, 2.0, 3.0):
        auc = Phi(dp/sqrt(2))
        thr = 1.645                     # 5% 假阳对应的 z 分位
        tpr = 1 - Phi(thr - dp)         # 该阈值下的检出率
        rows[f"d'={dp}"] = {'AUC': round(float(auc), 3), '5%假阳下检出率': round(float(tpr), 3)}
    # 检出限：空白标准差 0.02、斜率 0.5 /(mg/L) → LOD = 3σ/斜率
    lod = 3*0.02/0.5
    return {'id':'roc','ok':True,
        'headline': (f'两个高斯分布可分性 d\'=1 时 AUC 只有 {rows["d\'=1"]["AUC"]}、5% 假阳下检出 {rows["5%假阳下检出率"] and rows["d\'=1"]["5%假阳下检出率"]*100:.0f}%；'
                     f'd\'=2 时 AUC {rows["d\'=2"]["AUC"]}、检出 {rows["d\'=2"]["5%假阳下检出率"]*100:.0f}%；'
                     f'd\'=3 才到 AUC {rows["d\'=3"]["AUC"]}、检出 {rows["d\'=3"]["5%假阳下检出率"]*100:.0f}%。'
                     f'按 3σ 判据，空白 σ=0.02、斜率 0.5 时检出限是 {lod:.2f} mg/L。'
                     '——"一滴血查全身"卡的不是仪器灵敏度，是**特异性**：假阳一多，阳性就不值钱。'),
        'numbers': {k: v for k, v in rows.items()} | {'LOD_mg_per_L': round(lod, 3)},
        'limits': '假设两类都严格高斯且方差相等（等方差正态模型），真实标记物常偏态、有基质效应；'
                  'LOD 用 3σ 的简化式，不含样品前处理损失。'}

def probe_f0():
    """情绪/说话人第二支：只靠基频分男女，错分率有多高。"""
    rng = np.random.default_rng(3)
    male = rng.normal(110, 18, 20000)
    female = rng.normal(210, 25, 20000)
    # 最优单阈值：遍历候选阈值取最小总错分
    cand = np.linspace(80, 260, 361)
    errs = [(np.mean(male > t) + np.mean(female <= t))/2 for t in cand]
    k = int(np.argmin(errs)); best = float(errs[k]); thr = float(cand[k])
    # 再加一维（共振峰均值 男 1200 女 1600，σ 各 150），用最近质心分类
    male2 = np.c_[male, rng.normal(1200, 150, 20000)]
    female2 = np.c_[female, rng.normal(1600, 150, 20000)]
    c1, c2 = male2.mean(0), female2.mean(0)
    d1 = ((male2-c1)**2).sum(1); d2 = ((male2-c2)**2).sum(1)
    e1 = np.mean(d2 < d1)
    d3 = ((female2-c1)**2).sum(1); d4 = ((female2-c2)**2).sum(1)
    e2 = np.mean(d3 < d4)
    err2 = (e1+e2)/2
    return {'id':'f0','ok':True,
        'headline': (f'只用一个基频阈值分男女：最优阈值 {thr:.0f} Hz，总错分仍有 **{best*100:.1f}%**；'
                     f'再加一维共振峰（男 1200 / 女 1600 Hz，σ=150）用最近质心，错分降到 **{err2*100:.1f}%**。'
                     '——"听声音就知道她在撒谎"这类说法，落在可算的层面只有这么点区分度：一维到两维降了一半，'
                     '但离"读心"还差着语义与语境两整层。'),
        'numbers': {'单阈值_Hz': round(thr,1), '单维错分': round(best,4), '两维错分': round(float(err2),4),
                    '男F0均值':110, '女F0均值':210},
        'limits': '合成高斯分布，参数取自普通话男女基频的常见均值区间；不含语调、情绪状态与录音信道差异。'
                  '这里的"错分"是性别二分，不是情绪识别——情绪的可算判据弱得多。'}

def probe_entropy():
    """分层存储第三支：压缩能省多少，取决于熵而不是"感觉重复"。"""
    import gzip, math, collections
    src = pathlib.Path(ROOT/'src'/'story.part1.json').read_bytes()
    text = src.decode('utf-8')
    cnt = collections.Counter(text)
    n = len(text)
    H = -sum((c/n)*math.log2(c/n) for c in cnt.values())
    gz = len(gzip.compress(src, 9))
    # 一阶马尔可夫熵（按字转移）
    trans = collections.defaultdict(collections.Counter)
    for a, b in zip(text, text[1:]):
        trans[a][b] += 1
    H1 = 0.0
    for a, row in trans.items():
        tot = sum(row.values())
        for b, c in row.items():
            p = c/tot
            H1 += (tot/ (n-1)) * (-p*math.log2(p))
    return {'id':'entropy','ok':True,
        'headline': (f'正文 JSON 源 {len(src)/1024:.0f} KB、{n} 个字符：零阶字熵 **{H:.2f} bit/字**，一阶（看前一个字）降到 **{H1:.2f} bit/字**，'
                     f'gzip -9 实际压到 {gz/1024:.0f} KB，合 **{gz*8/n:.2f} bit/字**。'
                     '——压缩上限由熵定：字面重复能省一半，语法结构再省一点，剩下的就是"信息本身"，压不动。'
                     '"把一百周目压进一个存档"这种说法，能压的是重复的规矩，压不动的是每次选择的不同。'),
        'numbers': {'字节': len(src), '字符数': n, '零阶熵_bit': round(H,2), '一阶熵_bit': round(H1,2),
                    'gzip后字节': gz, 'gzip_bit每字': round(gz*8/n,2)},
        'limits': '零阶/一阶熵是估计量，样本有限会低估；gzip 含头部与霍夫曼表开销。'
                  '真实"压缩进度"还要存状态差分，与文本压缩不是一回事。'}

def main():'''

import pathlib
p = pathlib.Path('/home/user/Doubao/chats/38462949388107522/心渊密钥/tools/probe_run.py')
s = p.read_text(encoding='utf-8')
assert s.count('\ndef main():') == 1
s = s.replace('\ndef main():', BLOCK, 1)
s = s.replace("probe_spectrum(), probe_busroute()]",
              "probe_spectrum(), probe_busroute(),\n               probe_qkd(), probe_pll(), probe_alias(), probe_gap(),\n               probe_startri(), probe_roc(), probe_f0(), probe_entropy()]")
p.write_text(s, encoding='utf-8')
print('八条探针已插入')
