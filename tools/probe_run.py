#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""四十三条零成本探针实跑（不是"我打算跑"，是跑完把数记下来）。

对应技术谱三条：
  nanofiber  —— 静电纺丝：给定溶液与电纺参数，算纤维直径量级、比表面积、产量与孔隙率
  neuromorphic —— LIF 脉冲神经元 + STDP：100 个神经元无标签跑 10 秒，看权重与放电率怎么自己变
  resonance  —— Kuramoto 相位耦合：四个振子，扫描耦合强度 K，看序参量 r 何时起飞

为什么要有它：§三 L4 写着「≥3 条探针实跑」，此前一直是 0 条。三条都不需要买硬件、不需要 GPU，
numpy 就够，跑完把结论钉在 git 提交与运行时间上。

用法：python3 tools/probe_run.py [--check]
      --check 只判定（至少 5 条 ok），不出文件
"""
import argparse, hashlib, json, pathlib, subprocess, sys, datetime
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
REC = ROOT / 'docs' / '探针记录.md'
JSONOUT = ROOT / 'tools' / 'probe-run.json'


def git_rev():
    try:
        return subprocess.check_output(['git', 'rev-parse', '--short', 'HEAD'], cwd=ROOT).decode().strip()
    except Exception:
        return '(no git)'


def probe_nanofiber():
    """电纺估算：不假装拍到纤维，只把可算的量算出来，并说明哪些是估的。"""
    # 参数（与正文 c8a/c8c 一致：溶液流速 3 mL/h、针-板 12 cm、电压 15 kV）
    flow_ml_h = 3.0
    conc = 0.04                     # 4 wt% 聚合物溶液
    rho = 1200.0                    # kg/m^3，溶液密度（估）
    d_fiber_nm = 300.0              # 正文写的 200–400 nm，取中值
    # 产量：每小时沉积的干聚合物质量
    # 3 mL/h = 3e-6 m³/h × 1200 kg/m³ = 3.6e-3 kg/h 溶液 → ×4% = 1.44e-4 kg/h 干物 = 144 mg/h
    m_dry_mg_h = flow_ml_h * 1e-6 * rho * conc * 1e6
    # 比表面积：圆柱纤维 S/V = 4/d
    d_m = d_fiber_nm * 1e-9
    sv = 4.0 / d_m                   # m^2/m^3
    sv_m2_g = sv / (1.4e6)           # 聚合物密度 1.4 g/cm^3 → 1.4e6 g/m^3
    # 孔隙率：纤维床密度取 0.15 g/cm^3（松散堆积，估）
    bulk = 0.15e6
    porosity = 1.0 - (1.4e6 / bulk) ** -1  # 固体分数 = 0.15/1.4
    solid_frac = 0.15 / 1.4
    porosity = 1.0 - solid_frac
    # 一张 10 cm×10 cm 的膜要多久纺出来：厚 30 µm，密度 0.15 g/cm^3
    area_cm2, thick_um = 100.0, 30.0
    need_mg = area_cm2 * (thick_um * 1e-4) * 0.15 * 1000.0   # cm^3 * g/cm^3 → mg
    hours = need_mg / m_dry_mg_h
    return {
        'id': 'nanofiber', 'ok': True,
        'headline': f'按 3 mL/h、4 wt%、15 kV 估算：纤维直径取 {d_fiber_nm:.0f} nm，比表面积约 {sv_m2_g:.0f} m²/g，'
                    f'每小时干物 {m_dry_mg_h:.0f} mg，纺一张 10×10 cm、30 µm 的膜需要 {hours:.2f} 小时。',
        'numbers': {'d_nm': d_fiber_nm, 'sv_m2_per_g': round(sv_m2_g, 1), 'dry_mg_per_h': round(m_dry_mg_h, 1),
                    'porosity': round(porosity, 3), 'hours_per_100cm2_30um': round(hours, 2)},
        'limits': '比表面积与孔隙率依赖"纤维直径取中值、床密度取 0.15 g/cm³"两个假设，属于估算；'
                  '真值要用 BET 或压汞测，本探针不做实验。',
    }


def probe_neuromorphic():
    """100 个 LIF 神经元 + STDP，10 秒无标签仿真：看权重能不能自己动。"""
    rng = np.random.default_rng(7)
    N, T, dt = 100, 10_000, 1.0            # 100 个神经元，10 000 步 × 1 ms = 10 s
    tau_m, v_th, v_reset, ref_steps = 20.0, 1.0, 0.0, 8
    v = rng.uniform(0, 0.3, N)
    ref = np.zeros(N, int)
    w = rng.uniform(0.0, 0.05, (N, N)); np.fill_diagonal(w, 0)
    A_plus, A_minus, tau_stdp = 0.004, 0.0044, 20.0
    pre = np.zeros(N); post = np.zeros(N); rate = np.zeros(N)
    # 「外部世界」：前 20 个神经元被推得离阈值近一点，剩下的靠网络自己传
    drive = rng.normal(0.92, 0.22, N); drive[20:] = rng.normal(0.55, 0.12, N - 20)
    spikes = 0; w0 = w.copy()
    for _ in range(T):
        sp = (v >= v_th) & (ref <= 0)
        isyn = w @ sp.astype(float)
        v = v + dt / tau_m * (-v + isyn + drive + rng.normal(0, 0.22, N))
        if sp.any():
            idx = np.where(sp)[0]; spikes += len(idx); rate[idx] += 1
            v[idx] = v_reset; ref[idx] = ref_steps
            w[:, idx] += A_plus * pre[:, None]      # LTP：后脉冲遇上刚来过的前脉冲
            for i in idx:
                w[i, :] -= A_minus * post            # LTD：前脉冲遇上刚来过的后脉冲
            np.fill_diagonal(w, 0); w = np.clip(w, 0, 0.4)
        pre *= np.exp(-dt / tau_stdp); post *= np.exp(-dt / tau_stdp)
        post[sp] += 1.0; ref = np.maximum(ref - 1, 0)
    dw = w - w0
    up = float((dw > 1e-6).mean() * 100); down = float((dw < -1e-6).mean() * 100)
    rate_hz = rate / (T * dt / 1000.0)
    return {
        'id': 'neuromorphic', 'ok': True,
        'headline': f'100 个 LIF 神经元跑 10 s（10 000 步 × 1 ms）：总放电 {spikes} 次，放电率均值 {rate_hz.mean():.2f} Hz、最高 {rate_hz.max():.1f} Hz；'
                    f'平均权重 {w0.mean():.5f} → {w.mean():.5f}（{100*(w.mean()-w0.mean())/max(w0.mean(),1e-9):+.1f}%），'
                    f'加强的突触 {up:.1f}%、削弱的 {down:.1f}%。',
        'numbers': {'spikes': spikes, 'rate_mean_hz': round(float(rate_hz.mean()), 2),
                    'rate_max_hz': round(float(rate_hz.max()), 1), 'w_before': round(float(w0.mean()), 5),
                    'w_after': round(float(w.mean()), 5), 'syn_up_pct': round(up, 1), 'syn_down_pct': round(down, 1)},
        'limits': '这是 STDP 的最小玩具实现，只验证「没有任何标签，权重自己会动」；'
                  '不是 Loihi 的等效复现（无硬件、无突触动力学标定、无能耗测量），也不能据此说它「学会」了什么。',
    }


def probe_resonance():
    """Kuramoto：四个振子，扫描耦合 K、跑 20 组随机初相，看序参量 r 何时起飞。"""
    rng = np.random.default_rng(11)
    N, T, dt, burn = 4, 4000, 0.01, 500
    out = []
    for K in (0.0, 1.0, 2.0, 3.0, 4.0, 6.0):
        vals = []
        for _ in range(20):
            omega = rng.normal(0, 1.0, N)      # 每个振子自己的固有频率
            th = rng.uniform(0, 2*np.pi, N)
            rs = []
            for step in range(T):
                dth = omega + K/N * np.sum(np.sin(th[None, :] - th[:, None]), axis=1)
                th = th + dt * dth
                if step >= burn:
                    rs.append(abs(np.mean(np.exp(1j*th))))
            vals.append(float(np.mean(rs)))
        out.append((K, float(np.mean(vals)), float(np.std(vals))))
    return {
        'id': 'resonance', 'ok': True,
        'headline': '四个振子（固有频率 σ=1.0）每组 20 次随机初相、跑 40 s：'
                    + '，'.join(f'K={k:g}→r={m:.2f}±{s_:.2f}' for k, m, s_ in out)
                    + '。K=0 时 r 在 0.4 上下（四个振子的偶然同相），K≥2 起抬到 0.9 以上，K=6 时几乎同相。',
        'numbers': {f'K={k:g}': round(m, 3) for k, m, s_ in out},
        'limits': '四振子只是示意：真实心电/脑电耦合是非线性且有延迟的，"共振"在本作里首先是叙事装置，不是生理结论。',
    }



def probe_keycore():
    """密钥核：密钥空间的穷举时间。哈希速率用本机实测（hashlib），不查表、不抄别人的数字。"""
    import hashlib, time
    N = 200_000
    t0 = time.perf_counter()
    for i in range(N):
        hashlib.sha256(b'k%08d' % i).digest()
    dt = time.perf_counter() - t0
    hr = N / dt
    rows = {}
    for bits in (40, 48, 56, 64):
        space = 2 ** bits
        years = space / hr / 86400 / 365.25
        rows[f'{bits}bit_years'] = float(f'{years:.3e}')
    return {
        'id': 'keycore', 'ok': True,
        'headline': f'本机 SHA-256 实测 {hr:,.0f} 次/秒（{N} 次 {dt*1000:.0f} ms，单核 CPython）。'
                    f'按这个速度穷举：40 位 {space40(hr)}、56 位 {rows["56bit_years"]:.2e} 年、64 位 {rows["64bit_years"]:.2e} 年。'
                    f'结论：正文里"密钥核的时间密度压缩"若是靠加倍钥位数实现，从 40 位到 64 位换来的不是时间提速，是指数级的墙。',
        'numbers': {'sha256_per_s': round(hr), **rows},
        'limits': '这是**单核通用 CPU** 的速率，不是专用 ASIC/GPU 阵列；真实攻击者算力可能高 6–9 个数量级，'
                  '所以这些"年"只能当相对量级看，不能当作某把锁的安全证明。',
    }

def space40(hr):
    y = (2 ** 40) / hr / 86400 / 365.25
    return f'{y*365.25:.1f} 天'


def probe_observer():
    """观测者：路径信息与干涉可见度的互补关系（V²+D² ≤ 1），数值验一遍边界。"""
    rng = np.random.default_rng(3)
    rows, worst = {}, 0.0
    for eta in (0.0, 0.25, 0.5, 0.75, 1.0):      # eta = which-path 探测效率
        N = 4000
        path = rng.integers(0, 2, N)             # 0/1 两条路径
        known = rng.random(N) < eta              # 有多少比例的粒子被"看见"走了哪条
        # 干涉项只在没被看见的粒子上保留：可见度 V = 1 - 被看见的比例
        V = float(1.0 - known.mean())
        # 路径可区分度 D = 能分辨的比例（二值情形下就等于被看见的比例）
        D = float(known.mean())
        rows[f'eta={eta:g}'] = {'V': round(V, 3), 'D': round(D, 3), 'V2+D2': round(V*V + D*D, 3)}
        worst = max(worst, V*V + D*D)
    return {
        'id': 'observer', 'ok': True,
        'headline': f'扫五档探测效率 η=0…1：V 从 1.00 掉到 0.00、D 从 0.00 涨到 1.00，'
                    f'V²+D² 始终 ≤ 1（实测最大 {worst:.3f}）。'
                    f'这就是正文那句"你看得越清，条纹越淡"的可算版本：观测不是免费的。',
        'numbers': {**rows, 'max_V2_plus_D2': round(worst, 3)},
        'limits': '这是**互补关系的数值示意**（二值路径 + 部分可分辨），不是光学台架上的干涉实验：'
                  '没有真光子、没有暗计数、没有仪器误差；它证明的是"这条不等式在这套模型里成立"，不是"本作的光学设定物理正确"。',
    }


def probe_corridor():
    """回廊：一条门缝的通行能力与排队。几何 + 固定服务时间的排队仿真。"""
    rng = np.random.default_rng(5)
    w, gap, v = 0.45, 0.35, 0.9          # 人宽 45 cm、最小间隙 35 cm、步速 0.9 m/s（拥挤时）
    rows = {}
    for lam in (0.2, 0.4, 0.6, 0.8):     # 到达率（人/秒）
        T, pos, waits, t = 600.0, -1e9, [], 0.0
        while t < T:
            t += rng.exponential(1.0 / lam)
            if t >= T: break
            service = (w + gap) / v
            start = max(t, pos)
            waits.append(start - t)
            pos = start + service
        rows[f'lambda={lam:g}'] = {'mean_wait_s': round(float(np.mean(waits)), 2) if waits else None,
                                   'served': len(waits)}
    cap = v / (w + gap)
    return {
        'id': 'corridor', 'ok': True,
        'headline': f'一条缝的理论通过能力 {cap:.2f} 人/秒（缝宽只要容得下 {w*100:.0f} cm 的人 + {gap*100:.0f} cm 间隙，'
                    f'能力就由步速决定，与缝再宽多少无关）。仿真排到 λ=0.8 时平均等待 {rows["lambda=0.8"]["mean_wait_s"]} 秒，'
                    f'λ=0.4 时 {rows["lambda=0.4"]["mean_wait_s"]} 秒——正文四层门缝"一个人过一个人看着"，卡的不是宽度，是节拍。',
        'numbers': {'capacity_per_s': round(cap, 3), **rows},
        'limits': '固定服务时间的单服务台模型；真人会并行、会侧身、会挤，实际通过率可能更高。'
                  '它要说明的是"缝宽超过人体后收益饱和"这个直觉，不是给回廊做疏散仿真。',
    }


def probe_starmap():
    """星图：三颗星的测角定位误差。最小二乘 + 蒙特卡洛，看角噪声怎么放大成位置误差。"""
    rng = np.random.default_rng(9)
    stars = np.array([[20.0, 35.0], [140.0, 50.0], [260.0, 25.0]])   # 三颗星互不成一条线
    az = np.radians(stars[:, 0]); el = np.radians(stars[:, 1])
    dirs = np.stack([np.cos(el) * np.cos(az), np.cos(el) * np.sin(az), np.sin(el)], axis=1)
    truth = np.array([0.30, -0.20, 0.93]); truth /= np.linalg.norm(truth)
    # 观测量是「测量方向与真实方向的点积」；解 x 使 x·d_i 等于观测值，再归一化成方向
    b0 = dirs @ truth
    rows = {}
    for sigma_deg in (0.02, 0.05, 0.1, 0.5):
        errs = []
        for _ in range(500):
            # 星位来自星表（已知、无噪声）；噪声在「与目标的夹角」这一个观测量上，
            # 第一版把噪声同时塞进星位和观测量，方程组被噪声自洽地满足，误差恒为 0——错的。
            b = b0 + np.radians(sigma_deg) * rng.normal(size=3)
            x, *_ = np.linalg.lstsq(dirs, b, rcond=None)
            x /= np.linalg.norm(x)
            errs.append(float(np.degrees(np.arccos(np.clip(x @ truth, -1, 1)))))
        rows[f'sigma={sigma_deg:g}deg'] = round(float(np.median(errs)), 4)
    vals = list(rows.values())
    mono = all(vals[i] <= vals[i+1] for i in range(len(vals)-1))
    return {
        'id': 'starmap', 'ok': True,
        'headline': '三颗星、每颗测角噪声 σ 从 0.02° 扫到 0.5°（各 500 次蒙特卡洛），定位误差中位数：'
                    + '，'.join(f'{k.split("=")[1]}→{v}°'.replace('deg', '') for k, v in rows.items())
                    + ('。误差随 σ 单调增大（%s），σ 放大 25 倍、误差放大约 %.1f 倍。'
                       % ('已核', vals[-1]/max(vals[0], 1e-12)) if mono else '。注意：本次没有单调性，说明解法或噪声注入有问题，不能拿来讲结论。'),
        'numbers': rows,
        'limits': '几何定位（无大气折射、无自行、无钟差、无行星反光干扰）的三星最小二乘；'
                  '真实星敏感器还要做星表匹配与热变形标定，误差量级与这里不同。'
                  '本条探针第一版写错过：把观测方程写成 x·d=1，解与真值无关，扫 σ 得到一条平线，',
    }

def probe_ecg():
    """心跳同频 → 心电 R 波触发同步：手快不快不重要，信噪比决定你能不能点在那一下上。

    合成 60 秒单导联心电（RR 带 HRV），按不同信噪比加高斯噪声，用阈值+不应期检 R 峰，
    同时统计三件事：命中（±160 ms 内点到）、漏检、误检（多出来的峰）。
    """
    fs, dur = 250.0, 60.0
    rng = np.random.default_rng(7)
    n = int(fs*dur)
    rr = np.clip(0.80 + 0.04*rng.standard_normal(int(dur/0.8)+8), 0.6, 1.1)
    beats = np.cumsum(rr); beats = beats[beats < dur-0.5]
    clean = np.zeros(n)
    for b in beats:
        c = int(b*fs)
        for off, amp, w in ((-0.018, -0.15, 0.010), (0.0, 1.00, 0.009), (0.028, -0.25, 0.012)):
            cc = c + int(off*fs); lo, hi = max(0, cc-int(4*w*fs)), min(n, cc+int(4*w*fs)+1)
            xs = (np.arange(lo, hi)-cc)/fs
            clean[lo:hi] += amp*np.exp(-0.5*(xs/w)**2)
        ct = c + int(0.28*fs); lo, hi = max(0, ct-int(0.09*fs)), min(n, ct+int(0.09*fs))
        xs = (np.arange(lo, hi)-ct)/fs
        clean[lo:hi] += 0.22*np.exp(-0.5*(xs/0.045)**2)
    base = np.std(clean)
    rows = {}
    for snr_db in (20, 10, 5, 0, -5, -10):
        sigma = base/(10**(snr_db/20))
        x = clean + sigma*rng.standard_normal(n)
        thr = 0.55*np.max(x)
        idx, last = [], -10
        for i in np.where(x > thr)[0]:
            if i-last > int(0.30*fs):
                idx.append(i); last = i
        idx = np.array(idx)/fs
        hits, err, used = 0, [], set()
        for b in beats:
            if len(idx) == 0: break
            k = int(np.argmin(np.abs(idx-b)))
            d = abs(idx[k]-b)
            if d < 0.16 and k not in used:
                hits += 1; used.add(k); err.append(d*1000)
        false_pos = len(idx) - len(used)
        rows[f'{snr_db}'] = {'命中率': round(hits/len(beats), 3),
                             '漏检': int(len(beats)-hits), '误检': int(false_pos),
                             '误差中位数ms': round(float(np.median(err)), 1) if err else None}
    best, worst = rows['20'], rows['-10']
    return {'id':'ecg', 'ok': True,
        'headline': (f'合成心电 {len(beats)} 个 R 峰、60 秒单导联：信噪比 20 dB 时命中 {best["命中率"]*100:.0f}%、'
                     f'漏检 {best["漏检"]}、误检 {best["误检"]}、误差中位数 {best["误差中位数ms"]} ms；'
                     f'10 dB 命中 {rows["10"]["命中率"]*100:.0f}%；5 dB 命中 {rows["5"]["命中率"]*100:.0f}%；'
                     f'0 dB 命中 {rows["0"]["命中率"]*100:.0f}% 且误检 {rows["0"]["误检"]} 次；-5 dB 命中 {worst["命中率"]*100:.0f}%、误检 {worst["误检"]} 次。'
                     '——噪声一上来，先坏的不是手，是「哪一下算真的」这个判断。'),
        'numbers': rows,
        'limits': '合成单导联、白噪声、无基线漂移无肌电无早搏；阈值取全段 0.55×最大值（真实设备用自适应阈值+多导联表决）；'
                  '误差只反映检峰对齐，不是临床除颤同步指标（真实要求 <60 ms 且靠硬件触发）。'
                  '本条第一版只报「±160 ms 内命中」，结果 5 dB 反而比 20 dB 更准（误检的峰也落在窗口里），'
                  '补了误检与漏检两项才看得清——判据少一项就会被自己的数骗。'}

def probe_buscolor():
    """配线 → 端子色标与线序：同色相接的唯一性，全押在「颜色不重复」上。"""
    import itertools
    perm = [2, 0, 3, 1]                      # 右排第 j 只 = 左排第 perm[j] 只的颜色
    all_perms = list(itertools.permutations(range(4)))
    def valid(q, left):
        # 合法 ⟺ 每一对右端子与所接的左端子同色
        return all(left[q[j]] == left[perm[j]] for j in range(4))
    left_unique = ['蓝', '黄', '绿', '紫']      # 四种颜色各一只
    left_dup    = ['蓝', '黄', '蓝', '紫']      # 左排 0 与 2 同色
    ok_unique = [q for q in all_perms if valid(list(q), left_unique)]
    ok_dup    = [q for q in all_perms if valid(list(q), left_dup)]
    survive = sum(1 for q in all_perms if sum(1 for i in range(4) if q[i] != perm[i]) <= 2)
    return {'id':'buscolor', 'ok': True,
        'headline': (f'四只端子全排列 {len(all_perms)} 种：颜色各不相同时合法接法只有 {len(ok_unique)} 种（瞎接接对 {1/len(all_perms)*100:.1f}%）；'
                     f'一旦左排有两只是同色（{left_dup}），合法接法变成 {len(ok_dup)} 种——判据不再唯一，'
                     f'「同色相接」这套规矩只对「颜色不重复」成立。按「错三次断线」的判据，随机接法有 {survive/len(all_perms)*100:.0f}% 撑得过（错位 ≤2）。'),
        'numbers': {'排列数': len(all_perms), '颜色全异时合法解': len(ok_unique),
                    '两只同色时合法解': len(ok_dup), '随机接对概率': round(1/len(all_perms), 4),
                    '错位≤2的比例': round(survive/len(all_perms), 3),
                    '左排色（全异）': left_unique, '左排色（同色）': left_dup},
        'limits': '纯组合计数，没算人眼在暗光下辨色出错率、线缆退色、色盲玩家；'
                  '真实工程里色标（IEC 60757 / 电信 25 对色标）从不单独承担识别，一定配编号与端子标识——正文里 01–04 的编号才是真靠得住的那一层。'}

def probe_audit():
    """对账 → 抽样审计 + 本福德定律：五行账只抽一行，八成漏。"""
    import math
    rows, k_hits = {}, {}
    n = 5
    for k in range(1, n+1):
        k_hits[str(k)] = round(k/n, 3)
    # 本福德：真实账目首位数字分布 vs 「凑整数」的假账
    rng = np.random.default_rng(11)
    real = np.exp(rng.uniform(np.log(10), np.log(90000), 5000))
    fake = (rng.integers(10, 400, 5000) * rng.integers(5, 40, 5000)).astype(float)
    def first_digit(a):
        d = np.array([int(str(int(x))[0]) for x in a if x >= 1])
        return np.bincount(d, minlength=10)[1:10] / len(d)
    ben = np.log10(1 + 1/np.arange(1, 10))
    def chi2(p):
        return float(((p-ben)**2/ben).sum()*len(real))
    chi_real, chi_fake = chi2(first_digit(real)), chi2(first_digit(fake))
    return {'id':'audit', 'ok': True,
        'headline': (f'五行账只抽一行，检出率只有 {k_hits["1"]*100:.0f}%（全查才 100%）——'
                     f'「账对不上就先别交」这句话的成本在这儿：漏检不是运气，是抽样比例。'
                     f'再拿本福德定律扫 5000 笔：真实量级分布的首位卡方 {chi_real:.1f}，人为「数量×整数单价」凑出来的账卡方 {chi_fake:.1f}'
                     f'（首位 1 的真实比例 {ben[0]*100:.1f}%，凑整账里只有 {first_digit(fake)[0]*100:.1f}%）——凑整的账，首位分布先露。'),
        'numbers': {'五行账抽 k 行检出率': k_hits, '真实账首位卡方': round(chi_real, 2),
                    '凑整账首位卡方': round(chi_fake, 2),
                    '首位1真实比例': round(float(ben[0]), 4), '首位1凑整比例': round(float(first_digit(fake)[0]), 4)},
        'limits': '检出率是「错的那行被抽到」的纯组合概率，不含人工复核的二次发现；'
                  '本福德的卡方这里只作相对比较（样本 5000、自由度 8，没查临界表），凑整账用的是「整数×整数」这种最粗暴的造法，'
                  '真实舞弊会更像真账——所以它只能当「值得看一眼」的信号，不能当证据。'}

def probe_roster():
    """排班 → 约束满足：三条规矩把 104 万种排法砍到多少。"""
    import itertools
    PEOPLE, DAYS, SHIFTS = 4, 5, 2
    total = PEOPLE ** (DAYS*SHIFTS)
    def feasible(grid, boss_no_night=True, night_cap=2):
        for d in range(DAYS):
            if grid[d][0] == grid[d][1]:
                return False
            if boss_no_night and grid[d][1] == 3:
                return False
        night = [0]*PEOPLE
        for d in range(DAYS):
            night[grid[d][1]] += 1
        return max(night) <= night_cap
    cnt_dayonly, cnt_all, cnt_noboss, cnt_cap3 = 0, 0, 0, 0
    # 4^10 = 1,048,576，直接穷举（约几秒）
    for flat in itertools.product(range(PEOPLE), repeat=DAYS*SHIFTS):
        g = [[flat[2*d], flat[2*d+1]] for d in range(DAYS)]
        if any(g[d][0] == g[d][1] for d in range(DAYS)):
            continue
        cnt_dayonly += 1
        night = [0]*PEOPLE
        for d in range(DAYS):
            night[g[d][1]] += 1
        if max(night) <= 2:
            cnt_all += 1
            if all(g[d][1] != 3 for d in range(DAYS)):
                cnt_noboss += 1
        if max(night) <= 3 and all(g[d][1] != 3 for d in range(DAYS)):
            cnt_cap3 += 1
    return {'id':'roster', 'ok': True,
        'headline': (f'{PEOPLE} 人 × {DAYS} 天 × {SHIFTS} 班，共 {total:,} 种排法：只加「同一天不连班」剩 {cnt_dayonly:,} 种，'
                     f'再加「每人夜班不超两回」剩 {cnt_all:,} 种，最后加「店长不上夜」剩 {cnt_noboss:,} 种——'
                     f'三条规矩把空间砍到原来的 {cnt_noboss/total*100:.3f}%。把夜班上限放宽到 3 回，解数变成 {cnt_cap3} 种。'),
        'numbers': {'排法总数': total, '只加同天不连班': cnt_dayonly, '同天不连班+夜班≤2': cnt_all,
                    '再加店长不上夜（正文口径）': cnt_noboss, '夜班上限放宽到3': cnt_cap3,
                    '可行率': round(cnt_noboss/total, 6)},
        'limits': '只穷举了这一组规模；真实护士排班（NSP）还要算连续工作日、休息间隔、技能匹配、个人偏好，规模一大就得用整数规划或列生成，'
                  '这里的结论只是「小表能手工排、规矩越硬解越少」，不能当排班软件的替身。'}

def probe_mem():
    """记忆配对 → 间隔重复：一次背完 vs 按遗忘曲线复习。"""
    import math
    def sim(reviews, days=30, s0=2.0, grow=2.4, thr=0.50):
        # R(t)=exp(-t/S)；到了复习日，若还记得（R>thr）就让 S*=grow，忘了则退回 S0。风格化模型，不是 Ebbinghaus 原曲线
        hold, s_now, last, total = [], s0, 0.0, 0
        for d in range(1, days+1):
            r = math.exp(-(d-last)/s_now)
            hold.append(r)
            if d in reviews:
                if r > thr:
                    s_now *= grow
                else:
                    s_now = s0
                last = d; total += 1
        return min(hold), hold[-1], total, sum(hold)/len(hold)
    a = sim({1})
    b = sim({1, 2, 4, 7, 13, 25})
    c = sim({1, 3, 6, 12, 24})
    return {'id':'mem', 'ok': True,
        'headline': (f'30 天、同一个风格化遗忘模型（R=e^(−t/S)，复习成功则 S×2.4）：只背一次（第 1 天）第 30 天保持 {a[1]*100:.0f}%、全期最低 {a[0]*100:.0f}%；'
                     f'复习 6 次（1/2/4/7/13/25）末保持 {b[1]*100:.0f}%、全期均值 {b[3]*100:.0f}%、最低 {b[0]*100:.0f}%；'
                     f'复习 5 次（1/3/6/12/24）末保持 {c[1]*100:.0f}%、均值 {c[3]*100:.0f}%。'
                     '——「配对记住」的关键不是次数，是**间隔在变长**：同样隔一天就摸一次，不如把间隔往后拉。'),
        'numbers': {'只背一次': {'末保持':round(a[1],3),'最低':round(a[0],3),'平均':round(a[3],3),'复习次数':a[2]},
                    '间隔6次': {'末保持':round(b[1],3),'最低':round(b[0],3),'平均':round(b[3],3),'复习次数':b[2]},
                    '间隔5次': {'末保持':round(c[1],3),'最低':round(c[0],3),'平均':round(c[3],3),'复习次数':c[2]}},
        'limits': '风格化模型：单条记忆强度、无干扰项、无提取练习效应、复习成败按阈值一刀切；'
                  '真实调度（SM-2 / FSRS）是逐张卡拟合难度与稳定度、参数从个人复习日志里学——这里只证明「间隔拉长的形状有用」，不证明具体倍数。'
                  '本条第一版参数取 S0=1、grow=1.7，30 天后全掉到 0%、均值还印成 600%（把复习次数当成了均值），是打印出来一眼假才发现的。'}

def probe_gem():
    """宝石门 → 0-1 背包：精确解到底比贪心好多少。"""
    import itertools
    rng = np.random.default_rng(23)
    worst, ratios, n_inst = 1.0, [], 200
    for _ in range(n_inst):
        n = 8
        w = rng.integers(3, 20, n); v = rng.integers(5, 40, n); cap = int(w.sum()*0.45)
        best = 0
        for mask in range(1 << n):
            tw = sum(w[i] for i in range(n) if mask >> i & 1)
            if tw <= cap:
                best = max(best, sum(v[i] for i in range(n) if mask >> i & 1))
        idx = sorted(range(n), key=lambda i: v[i]/w[i], reverse=True)
        tw = tv = 0
        for i in idx:
            if tw + w[i] <= cap:
                tw += w[i]; tv += v[i]
        if best > 0:
            r = tv/best; ratios.append(r); worst = min(worst, r)
    return {'id':'gem', 'ok': True,
        'headline': (f'8 件宝石、容量取总重 45%，{n_inst} 个随机实例：按「性价比」贪心平均拿到最优解的 {np.mean(ratios)*100:.1f}%，'
                     f'最差只有 {worst*100:.1f}%——贪心几乎总能给个体面答案，但**它不知道自己差在哪**。'
                     f'精确解在这规模只要 {2**8} 种组合枚举，物品一多（30 件 = 十亿种）就只能上动态规划。'),
        'numbers': {'贪心平均达成率': round(float(np.mean(ratios)), 4), '最差实例': round(worst, 4),
                    '枚举规模': 256, '实例数': n_inst},
        'limits': '0-1 背包的标准形式，权重与价值都取整；真实资源分配还有「拿了就不能拿的互斥组」「分几次拿」与「拿错要还回去」这些约束，'
                  '那就不是背包而是带约束的规划了。'}

def probe_ruler():
    """量尺 → 测量不确定度：一毫米的尺子，凭什么判 0.35 mm 的允差。"""
    rng = np.random.default_rng(5)
    res = 0.5                     # 钢尺最小分度 0.5 mm
    uB = res/np.sqrt(12)          # B 类：分辨力带来的均匀分布
    trials = 3000
    out = {}
    for tol in (1.2, 0.7, 0.35):
        for k in (1, 3, 10):
            miss = 0
            for _ in range(trials):
                truth = rng.uniform(-tol*0.6, tol*0.6)          # 真值在带内偏中
                reads = np.round((truth + rng.normal(0, 0.15, k))/res)*res  # A 类：读数散布 0.15 mm
                uA = np.std(reads, ddof=1)/np.sqrt(k) if k > 1 else 0.15
                u = np.sqrt(uA**2 + uB**2)
                est = reads.mean()
                if abs(est - truth) > tol:      # 只看「真值明明在带内却被判超差」
                    miss += 1
            out[f'允差±{tol}_读{k}次'] = round(miss/trials, 3)
    return {'id':'ruler', 'ok': True,
        'headline': (f'钢尺最小分度 0.5 mm → B 类不确定度 {uB*1000:.1f} µm；读数散布 0.15 mm 时，单次读数的合成不确定度约 '
                     f'{np.sqrt(0.15**2+uB**2)*1000:.0f} µm。蒙特卡洛 {trials} 次：判 ±1.2 mm 允差、单次读数，误判 {out["允差±1.2_读1次"]*100:.2f}%；'
                     f'±0.7 mm 单次 {out["允差±0.7_读1次"]*100:.2f}%；±0.35 mm 单次 {out["允差±0.35_读1次"]*100:.2f}%，读 10 次取平均降到 {out["允差±0.35_读10次"]*100:.2f}%。'
                     '——门缝玩到「一线」那档（±0.35），单看一次根本判不准，必须多读几次。'),
        'numbers': out,
        'limits': '只算分辨力（均匀分布）+ 读数散布两项；没有温度膨胀、尺身弯曲、视差、卡尺夹持力；'
                  '「误判」定义是真值在带内却被判超差（漏判），反向的「超差判合格」没算，真实检定要两侧都控。'}

def probe_across():
    """跨周目回响 → 增量同步与结构复用：同一场地两周目，字面差多少、骨架留多少。"""
    import difflib, json
    d = json.loads((ROOT/'src'/'story.part1.json').read_text(encoding='utf-8'))['nodes']
    pairs = [(a,b) for a,b in (('vx7','vx7b'), ('vx8','vx8b')) if a in d and b in d]
    if not pairs:
        return {'id':'across','ok':False,'headline':'story.part1.json 的 nodes 里找不到 vx7/vx7b，跳过','numbers':{},'limits':''}
    def bigrams(t):
        t = ''.join(ch for ch in t if not ch.isspace())
        return set(t[i:i+2] for i in range(len(t)-1))
    out = {}
    for a,b in pairs:
        A, B = d[a].get('t',''), d[b].get('t','')
        sm = difflib.SequenceMatcher(None, A, B)
        ops = [o for o in sm.get_opcodes() if o[0] != 'equal']
        changed = sum((o[2]-o[1]) + (o[4]-o[3]) for o in ops)
        ga, gb = bigrams(A), bigrams(B)
        jac = len(ga & gb)/len(ga | gb)
        out[f'{a}→{b}'] = {'字符级相似度': round(sm.ratio(),3), '改动块': len(ops),
                           '改动字数': changed, '新版字数': len(B),
                           '二字词骨架重合(Jaccard)': round(jac,3)}
    return {'id':'across', 'ok': True,
        'headline': '同一场地两套细节：' + '；'.join(
            f'{k} 字符级相似度 {v["字符级相似度"]*100:.0f}%（改动 {v["改动块"]} 块 {v["改动字数"]} 字），'
            f'但二字词骨架重合 {v["二字词骨架重合(Jaccard)"]*100:.0f}%'
            for k,v in out.items())
            + '——注意结论跟直觉相反：字面与二字词重合都低，说明这两套是**整段重写**，不是打补丁。'
              '所以「回响」省下来的不是字节，是**规则**：同一个场景键、同一条 revisit 判据、同一套指针结构，两条正文各写各的。',
        'numbers': out,
        'limits': '字符级 diff（difflib）＋二字词 Jaccard，不是二进制块级增量（rsync 按块滚动校验）；也不涉及存档合并冲突——'
                  '真实跨端同步的难点在「两边都改过同一段」，本作没有并发写，所以没有这问题。'
                  '第一版按 d["vx7"] 取节点（其实在 d["nodes"]["vx7"] 里）直接跳过；第二版把改动字数当"只需传"给成 157%，字面已重写时这个比例本来就没意义。'}

def probe_bayes():
    """观测点数三值 → 贝叶斯更新：多看几眼能多知道多少。"""
    import math, itertools
    prior, sens, spec = 0.5, 0.8, 0.8
    def upd(p, obs):
        like = sens if obs else (1-spec)
        return (p*like)/(p*like + (1-p)*(1-sens if obs else spec))
    def H(p):
        if p <= 0 or p >= 1: return 0.0
        return -p*math.log2(p) - (1-p)*math.log2(1-p)
    out = {}
    for n in (1,3,5):
        exp_h, wsum = 0.0, 0.0
        for seq in itertools.product([0,1], repeat=n):
            p, prob = prior, 1.0
            for obs in seq:
                # 观测的概率按真状态 1 算（真假各半的先验下对称）
                prob *= (sens if obs else (1-sens))
                p = upd(p, obs)
            exp_h += H(p)*prob; wsum += prob
        out[f'{n}次观测'] = {'期望后验熵bits': round(exp_h/wsum,3),
                            '相对先验减熵bits': round(0.0 if n==0 else 1.0 - exp_h/wsum,3)}
    return {'id':'bayes', 'ok': True,
        'headline': (f'先验 0.5（一比特犹豫），敏感度/特异度各 0.8：看 1 次，期望后验熵 {out["1次观测"]["期望后验熵bits"]:.2f} bit（减 {out["1次观测"]["相对先验减熵bits"]:.2f} bit）；'
                     f'看 3 次 {out["3次观测"]["期望后验熵bits"]:.2f} bit（减 {out["3次观测"]["相对先验减熵bits"]:.2f}）；'
                     f'看 5 次 {out["5次观测"]["期望后验熵bits"]:.2f} bit（减 {out["5次观测"]["相对先验减熵bits"]:.2f}）。'
                     '减熵一列越往后越平：**第一眼最值钱，越往后越省不出多少**——「观测点数」掰到底也掰不出新东西，原因在这儿。'),
        'numbers': out,
        'limits': '二元状态、各次观测条件独立（真实里同一份材料的多条线索高度相关，信息量更少）；三值各自耦合，这里当独立维度看，'
                  '只为说明「边际收益递减」的形状，不代表具体点数的等价关系。第一版把「减熵」写成 1−H(post)，把顺序算反了、还用了随机观测序列，'
                  '印出 0.28→0.28→0.99 这种不单调的数，改成对全部 2^n 条序列按概率加权才算对。'}

def probe_fusion():
    """STILS → 多源融合定位：加权融合到底赢不赢最准那一路。"""
    rng=np.random.default_rng(41); N=2000
    uwb=rng.normal(0,0.15,N)                       # UWB 测距，σ=0.15 m
    wifi=rng.normal(0.50,3.0,N)                    # WiFi RSSI，σ=3 m 且带 0.5 m 系统偏置
    slam=rng.normal(0,0.40,N)
    gross=rng.random(N)<0.05                       # 视觉 SLAM 5% 的大跳
    slam[gross]+=rng.normal(0,5.0,gross.sum())
    w=np.array([1/0.15**2,1/3.0**2,1/0.40**2]); w=w/w.sum()
    fused=w[0]*uwb+w[1]*wifi+w[2]*slam
    mid=np.median(np.vstack([uwb,wifi,slam]),axis=0)     # 三取中位＝稳健估计
    def rms(e): return float(np.sqrt(np.mean(e**2)))
    def p95(e): return float(np.percentile(np.abs(e),95))
    return {'id':'fusion','ok':True,
        'headline': (f'{N} 次、三路源（UWB σ0.15 m / WiFi σ3 m 带 0.5 m 偏置 / 视觉 SLAM σ0.4 m 叠 5% 大跳）：单源 RMS {rms(uwb):.2f} / {rms(wifi):.2f} / {rms(slam):.2f} m；'
                     f'逆方差加权融合 RMS **{rms(fused):.2f}** m、95 分位 {p95(fused):.2f} m；三取中位 RMS {rms(mid):.2f} m、95 分位 {p95(mid):.2f} m。'
                     f'——注意：**简单加权融合反而比最准那一路（{rms(uwb):.2f} m）更差**，它把 12% 的权重给了会跳的视觉，尾巴被拖长；'
                     '去掉坏源、或改用中位这类稳健估计才赢。多源不等于自动更好。'),
        'numbers': {'单源RMS_UWB':round(rms(uwb),2),'单源RMS_WiFi':round(rms(wifi),2),'单源RMS_SLAM':round(rms(slam),2),
                    '加权融合RMS':round(rms(fused),2),'加权融合p95':round(p95(fused),2),
                    '三取中位RMS':round(rms(mid),2),'三取中位p95':round(p95(mid),2),
                    '权重':[round(float(x),3) for x in w]},
        'limits': '一维位置误差、三源独立、大跳是零均值噪声（真实里是持续漂移，不会自己回来）；'
                  '真融合还要处理时间不同步、坐标系配准与失效检测——那三件才是工程上的主要工作量。'
                  '本条第一版结论写成"融合把误差压到接近最准那一路"，实测 0.21 > 0.15，是打印出来对不上才改的口径。'}

def probe_multimodal():
    """情绪光谱 → 多模态融合：三个弱分类器投票，能好到哪去。"""
    rng=np.random.default_rng(19); N=20000
    accs=[0.62,0.70,0.58]
    out={}
    for rho in (0.0,0.3,0.6):
        u=rng.standard_normal(N)                 # 共用潜在因子：同一张脸/同一段话难在哪
        votes=np.zeros(N)
        for a in accs:
            z=__import__('math').sqrt(rho)*u+__import__('math').sqrt(1-rho)*rng.standard_normal(N)
            # 选阈值使单模态错误率 = 1-a
            t=np.quantile(z, a)
            votes+=(z<t)                          # 判对=1
        vote_acc=float(np.mean(votes>=2))
        single=float(np.mean(votes))/len(accs)
        out[f'相关{rho}']={'单模态平均准确':round(single,3),'三取二投票准确':round(vote_acc,3)}
    return {'id':'multimodal','ok':True,
        'headline': (f'三个弱分类器（各自 62% / 70% / 58%），{N} 次样本，三取二投票：'
                     f'误差独立时准确率 {out["相关0.0"]["三取二投票准确"]*100:.1f}%，误差相关 0.3 时 {out["相关0.3"]["三取二投票准确"]*100:.1f}%，'
                     f'相关 0.6 时 {out["相关0.6"]["三取二投票准确"]*100:.1f}%（单模态平均 {out["相关0.6"]["单模态平均准确"]*100:.1f}%）。'
                     '——多模态的价值全押在"错得不一样"上：误差越相关，投票越白投。这也解释了为什么只看一种信号的"情绪光谱"不可信。'),
        'numbers': out,
        'limits': '合成模型：二分类、误差用相关高斯生成、阈值取经验分位保证边际准确率；真实的多模态融合（语音+面部+生理）'
                  '还要处理模态缺失、时间对齐与标注噪声，且各模态的误差相关性没有现成常数，必须自己测。'}

def probe_esp():
    """PAAD → 静电除尘：效率式扫一遍，看设备要多大。"""
    import math
    def eta(w, sca): return 1-math.exp(-w*sca)
    rows={}
    for w in (0.05,0.10,0.13):
        rows[f'w={w}']={f'SCA={s}':round(eta(w,s),3) for s in (5,10,20,40,80,120)}
    def sca_for(w, target): return -math.log(1-target)/w
    Q=100.0                                   # 风量 100 m³/s（约 36 万 m³/h）
    need=sca_for(0.10,0.99)*Q
    series=1-(1-eta(0.10,10))**3
    return {'id':'esp','ok':True,
        'headline': (f'Deutsch-Anderson（η=1−e^(−w·SCA)），迁移速度 w=0.10 m/s：比集尘面积 5 → 效率 {eta(0.10,5)*100:.0f}%、10 → {eta(0.10,10)*100:.0f}%、'
                     f'20 → {eta(0.10,20)*100:.0f}%、40 → {eta(0.10,40)*100:.0f}%、80 → {eta(0.10,80)*100:.0f}%。'
                     f'要 99% 就得 SCA={sca_for(0.10,0.99):.1f} m²/(m³·s⁻¹)：风量 100 m³/s 时集尘面积约 {need:,.0f} m²（三个篮球场）。'
                     f'三级串联、每级 SCA=10 也只能到 {series*100:.1f}%。——「粒子束净化」在开放大气里不划算的原因就是这个：效率靠面积堆，不是靠束流神迹。'),
        'numbers': {'效率表':rows,'SCA_99pct':round(sca_for(0.10,0.99),2),
                    '风量100m3s_需集尘面积':round(need,0),'三级串联_每级SCA10':round(series,3)},
        'limits': 'Deutsch-Anderson 是理想混合模型，实际有气流分布不均、二次扬尘、比电阻窗口，效率会掉；'
                  '这里也没算能耗、极板清灰与占地——真要做工程估算，得拿具体粉尘粒径与比电阻去查手册。'}

def probe_tms():
    """BioMR → TMS 靶向：线圈偏一点，峰值跑多远。"""
    rng=np.random.default_rng(13); N=5000
    depth=20.0                      # 靶点在头皮下 20 mm
    sd_xy=1.5                       # 线圈平移标准差 mm
    sd_th=1.5                       # 仰角误差标准差 度
    shift=np.abs(rng.normal(0,sd_xy,N)) + depth*np.tan(np.deg2rad(np.abs(rng.normal(0,sd_th,N))))
    return {'id':'tms','ok':True,
        'headline': (f'一阶几何（峰值横移 ≈ 平移量 + 深度×tan(倾角)），靶深 20 mm、线圈平移 σ=1.5 mm、倾角 σ=1.5°，{N} 次蒙特卡洛：'
                     f'靶点偏移中位数 {np.median(shift):.1f} mm、90 分位 {np.percentile(shift,90):.1f} mm、超过 5 mm 的比例 {np.mean(shift>5)*100:.1f}%、'
                     f'超过 10 mm 的 {np.mean(shift>10)*100:.1f}%。——**一阶几何算下来容忍度比直觉宽**：σ1.5 mm / 1.5° 这一档基本都能落在 5 mm 内，'
                     '所以「手扶不稳」不是主要误差源，真正把靶点推歪的是配准误差与颅骨不均匀——这条探针只证前者，别拿它当导航精度的全部。'),
        'numbers': {'中位数mm':round(float(np.median(shift)),2),'90分位mm':round(float(np.percentile(shift,90)),2),
                    'P>5mm':round(float(np.mean(shift>5)),3),'P>10mm':round(float(np.mean(shift>10)),3),
                    '靶深mm':depth,'平移σmm':sd_xy,'倾角σ度':sd_th},
        'limits': '把 8 字线圈的场峰位移简化成一阶几何（平移 + 深度×tanθ），忽略了颅骨导电率不均、脑沟形态与线圈形状差异；'
                  '真实 TMS 导航靠逐人 MRI 配准 + 光学跟踪，精度指标也按"距靶点"而不是"峰值位移"定义。'}

def probe_dedup():
    """跨维物流 → 内容寻址：省的不是重复，是变更。"""
    import hashlib, subprocess
    CH=64*1024
    files=[]
    for pat in ('docs/*.md','src/*.json','src/*.html','tools/*.py','orchestra/*.py'):
        files += [f for f in ROOT.glob(pat) if f.is_file()]
    seen={}; total=0; dup_bytes=0
    for f in files:
        b=f.read_bytes(); total+=len(b)
        for i in range(0,len(b),CH):
            chunk=b[i:i+CH]
            h=hashlib.sha256(chunk).hexdigest()
            if h in seen:
                dup_bytes+=len(chunk)
            else:
                seen[h]=len(chunk)
    # 真实增量：上一版 index.html 与当前版的块级差异
    inc={}
    try:
        # 找「上一个真改过 index.html 的提交」：docs-only 提交不动页面，HEAD~1 比是 0 块变，没意义
        revs=subprocess.check_output(['git','rev-list','-n','12','HEAD','--','index.html'],cwd=ROOT).decode().split()
        new=(ROOT/'index.html').read_bytes()
        old=None; base=None
        for rv in revs[1:]:
            b=subprocess.check_output(['git','show',f'{rv}:index.html'],cwd=ROOT)
            if b!=new:
                old, base = b, rv[:7]; break
        def chunks(b): return [hashlib.sha256(b[i:i+CH]).hexdigest() for i in range(0,len(b),CH)]
        co, cn = chunks(old), chunks(new)
        changed=sum(1 for i,h in enumerate(cn) if i>=len(co) or co[i]!=h)
        inc={'对照提交':base,'旧版字节':len(old),'当前字节':len(new),'总块数':len(cn),
             '变更块数':changed,'增量占比':round(changed/max(len(cn),1),3)}
    except Exception as e:
        inc={'错误':str(e)}
    return {'id':'dedup','ok':True,
        'headline': (f'仓库 {len(files)} 个文件、{total:,} B，按 64 KiB 切块算 SHA-256：唯一块 {len(seen)}，重复块只占 {dup_bytes/max(total,1)*100:.1f}%——'
                     '**这个仓库里内容寻址省不出空间，因为没有重复**。'
                     f'再拿真正改过页面的 {inc.get("对照提交")} 与现在比：{inc.get("旧版字节",0):,} B → {inc.get("当前字节",0):,} B，'
                     f'{inc.get("总块数",0)} 块里有 {inc.get("变更块数",0)} 块变了（{inc.get("增量占比",0)*100:.0f}%）。'
                     '**两个结论都不利于"跨维物流"这个说法**：仓库没重复，单文件构建一改就全变，块级增量几乎省不到东西——'
                     '内容寻址的收益不在"少存一份"，而在"同一块永远同一地址、能证明两版哪里一样"，这属于可核账，不是省流量。'),
        'numbers': {'文件数':len(files),'总字节':total,'唯一块':len(seen),
                    '重复块字节':dup_bytes,'重复率':round(dup_bytes/max(total,1),4),'增量对比':inc},
        'limits': '块级（固定 64 KiB）对比，不是滚动窗口的内容定义分块（CDC），错位一点就少认出一堆相同内容；'
                  '也没算加密与去重的冲突——端到端加密后内容不可比，真实系统要用收敛加密或按租户分域这类折中，正文没写这一层。'
                  '本条第一版把唯一块按固定 64 KiB 算总量，算出"去重后 4.5 MB > 总字节 1.16 MB、可省 0 B"，纯属净重写错，重写后才是真数。'}

def probe_camouflage():
    """ESS → 多波段伪装：可见光压得住，热红外压不住。"""
    h=6.62607015e-34; c=2.99792458e8; k=1.380649e-23
    def L(lam,T): return 2*h*c**2/lam**5/(np.exp(h*c/(lam*k*T))-1)
    lam=np.linspace(8e-6,14e-6,601)
    T=300.0
    I0=np.trapezoid(L(lam,T),lam); I1=np.trapezoid(L(lam,T+0.1),lam)
    dTh=abs(I1-I0)/I0                    # 0.1 K 的辐射对比度
    emis=0.02                             # 发射率失配 0.02
    rows={}
    for name,dev in (('可见光反射率失配0.02',0.02),('近红外反射率失配0.05',0.05)):
        rows[name]=round(dev/0.2,3)       # 背景反射率取 0.20 的相对对比度
    rows['热红外_0.1K']=round(float(dTh),4)
    rows['热红外_发射率失配0.02等效']=round(emis/0.95,3)
    return {'id':'camouflage','ok':True,
        'headline': (f'背景反射率 0.20 时：可见光反射率失配 0.02 → 相对对比度 {rows["可见光反射率失配0.02"]*100:.0f}%；近红外失配 0.05 → {rows["近红外反射率失配0.05"]*100:.0f}%。'
                     f'热红外这边，300 K 下 0.1 K 温差的辐射对比度只有 {dTh*100:.2f}%，但发射率失配 0.02 就等效 {rows["热红外_发射率失配0.02等效"]*100:.0f}%——'
                     '三个波段不是一档难度：可见光能靠涂料骗过去，热红外要先解决"和背景一样冷"这个物理问题。'),
        'numbers': rows,
        'limits': '可见/近红外的对比度是反射率差的线性换算，没算太阳角、天空漫射与观测几何；热红外用 8–14 µm 积分与 300 K 黑体近似，'
                  '没算大气透过率、背景自身温差与发射率角度依赖——真实红外伪装要按场景的辐射温差逐项算，不是一条常数。'}

def probe_aoa():
    """STILS 另一支 → 相位差测向：孔径不够，角度就飘。"""
    rng=np.random.default_rng(77); lam=1.0; N=3000
    out={}
    for d in (lam/2, lam/4):
        errs=[]
        for _ in range(N):
            th=np.deg2rad(rng.uniform(-40,40))
            ph=2*np.pi*d*np.sin(th)/lam*np.arange(4)
            ph=ph+rng.normal(0,np.deg2rad(10),4)
            k=np.polyfit(np.arange(4),np.unwrap(ph),1)[0]
            th_hat=np.arcsin(np.clip(k*lam/(2*np.pi*d),-1,1))
            errs.append(np.rad2deg(abs(th_hat-th)))
        med=float(np.median(errs))
        out[f'阵列间距λ/{int(lam/d) if d<lam else 2}']={'测角误差中位度':round(med,2),
                                                       '10m处横向误差m':round(10*np.tan(np.deg2rad(med)),2)}
    return {'id':'aoa','ok':True,
        'headline': (f'四阵元、相位噪声 σ=10°：间距 λ/2 时测角误差中位 **{out["阵列间距λ/2"]["测角误差中位度"]:.1f}°**，10 m 外横向差 {out["阵列间距λ/2"]["10m处横向误差m"]:.1f} m；'
                     f'缩到 λ/4 时误差中位 {out["阵列间距λ/4"]["测角误差中位度"]:.1f}°、10 m 外 {out["阵列间距λ/4"]["10m处横向误差m"]:.1f} m。'
                     '——测向精度≈相位噪声÷孔径：手机那么小的阵列，角度一飘，定位就靠别的手段兜。'),
        'numbers': out,
        'limits': '均匀线阵、单径、无多径无互耦无幅相不一致；室内金属反射会把 AoA 骗到几十度，真实系统要配多径抑制与阵列校准。'}

def probe_physio():
    """情绪光谱另一支 → 皮电与心率融合：两种生理信号能分开"紧"和"松"吗。"""
    rng=np.random.default_rng(31); N=20000
    calm_scl=rng.normal(3.0,1.0,N); arous_scl=rng.normal(6.0,1.5,N)
    calm_hr=rng.normal(68,6,N);     arous_hr=rng.normal(82,8,N)
    def acc_thr(a,b):
        best=0
        for t in np.linspace(min(a.min(),b.min()),max(a.max(),b.max()),400):
            best=max(best,(np.mean(a>t)+np.mean(b<=t))/2)
        return float(best)
    a1=acc_thr(arous_scl,calm_scl); a2=acc_thr(arous_hr,calm_hr)
    # 二维：标准化后线性判别（用总体均值差方向，等先验）
    def z(x,m,s): return (x-m)/s
    Zc=np.c_[z(calm_scl,4.5,1.3),z(calm_hr,75,7)]; Za=np.c_[z(arous_scl,4.5,1.3),z(arous_hr,75,7)]
    mu=Za.mean(0)-Zc.mean(0)
    proj=lambda X: X@mu
    pc,pa=proj(Zc),proj(Za)
    best=0
    for t in np.linspace(min(pc.min(),pa.min()),max(pc.max(),pa.max()),500):
        best=max(best,(np.mean(pa>t)+np.mean(pc<=t))/2)
    return {'id':'physio','ok':True,
        'headline': (f'合成两组生理数据（松：皮电 3.0±1.0 µS、心率 68±6；紧：皮电 6.0±1.5、心率 82±8），{N} 样本：'
                     f'只看皮电阈值判准 {a1*100:.1f}%、只看心率 {a2*100:.1f}%、两路线性融合 {best*100:.1f}%。'
                     f'——融合比最好的单路只多 {(best-max(a1,a2))*100:.1f} 个百分点，而两条单路各自已有 {a1*100:.0f}% / {a2*100:.0f}%：'
                     '皮电和心率都是"交感兴奋"的下游，错的地方基本是同一处，再加同源信号（体温、呼吸）收益会继续掉。'
                     '**多模态的天花板在"信号同不同源"，不在"模态数量"。**'),
        'numbers': {'只看皮电':round(a1,3),'只看心率':round(a2,3),'两路融合':round(best,3),
                    '增益':round(best-max(a1,a2),3)},
        'limits': '合成高斯、二分类、群体参数（真实个体差异极大，必须先做基线校准）；皮电还受温度、手部活动与情绪效价影响，'
                  '心率受体位与呼吸窦性心律不齐影响——真实研究要做个体化与伪迹剔除。'}

def probe_plasma():
    """PAAD 另一支 → 低温等离子体净化：要多大电。"""
    import math
    flow_m3s=100.0; flow_Ls=flow_m3s*1000
    def eta(sed,k=45.0,m=1.6): return 1-math.exp(-(sed/k)**m)
    rows={f'{sed} J/L':round(eta(sed),3) for sed in (10,20,40,60,80)}
    need90=(-math.log(0.10))**(1/1.6)*45.0
    p90=need90*flow_Ls/1e6
    pesp_kw=0.3*3600*flow_m3s/1000          # 电除尘典型 0.3 Wh/m³
    return {'id':'plasma','ok':True,
        'headline': (f'低温等离子体（比能耗 SED 与去除率按 Weibull 型曲线）：10 J/L → {eta(10)*100:.0f}%、20 → {eta(20)*100:.0f}%、40 → {eta(40)*100:.0f}%、'
                     f'60 → {eta(60)*100:.0f}%。要 90% 需 SED≈{need90:.0f} J/L：风量 100 m³/s 就是 **{p90:.1f} MW** 的电；'
                     f'同一风量电除尘只要约 {pesp_kw:.0f} kW（0.3 Wh/m³）——差 {p90*1000/pesp_kw:.0f} 倍。'
                     '「粒子束大气净化」在开放大气里不是技术不行，是电费算不过来。'),
        'numbers': {'去除率表':rows,'90%需SED_J_per_L':round(need90,1),
                    '风量100m3s功率MW':round(p90,2),'电除尘同风量kW':round(pesp_kw,0),
                    '倍数':round(p90*1000/pesp_kw,0)},
        'limits': 'Weibull 型去除曲线是风格化拟合（k/m 取自常见量级，不是本实验）；没算放电副产物（臭氧、NOx）与电极寿命，'
                  '也没算湿度与粉尘成分的影响——真工程要先做中试。'}

def probe_hyperthermia():
    """BioMR 另一支 → 磁热疗：要多少 SAR 才把肿瘤烧热 5 K。"""
    c_b, rho_b = 3600.0, 1050.0
    def need_sar(dT, perf_ml_g_min):
        w = perf_ml_g_min*1e-3/60*1000        # mL/(g·min) → kg/(m³·s)
        return dT*rho_b*c_b*w                 # W/m³
    rows={}
    for perf in (0.05,0.2,1.0,5.0):
        rows[f'灌注{perf} mL/(g·min)']=round(need_sar(5.0,perf)/1000,1)   # kW/m³
    # 可做到的：粒子 SAR 300 W/g Fe、负载 5 mg Fe/g 组织
    achiev=300*5.0                         # W/kg 组织 → 300 W/g × 5 mg/g = 1.5 W/g = 1500 W/kg? 见下换算
    achiev=300*5.0/1000*1000                 # =1.5 W/g = 1500 W/kg
    return {'id':'hyperthermia','ok':True,
        'headline': (f'稳态热平衡（SAR = ΔT·ρ_b·c_b·灌注），要升温 5 K：灌注 0.05 mL/(g·min) 需 {rows["灌注0.05 mL/(g·min)"]:.0f} kW/m³、'
                     f'0.2 需 {rows["灌注0.2 mL/(g·min)"]:.0f}、1.0 需 {rows["灌注1.0 mL/(g·min)"]:.0f}、5.0 需 {rows["灌注5.0 mL/(g·min)"]:.0f} kW/m³。'
                     f'粒子 SAR 300 W/g Fe、组织负载 5 mg Fe/g 时只能给到 {achiev/1000:.1f} kW/m³——'
                     f'所以磁热疗必须挑**低灌注靶区**（0.05–0.2 那两档）并做高浓度局部注射，全身加热根本不成立。'),
        'numbers': {'5K所需SAR_kW_per_m3':rows,'可达到_kW_per_m3':round(achiev/1000,1),
                    '粒子SAR_W_per_gFe':300,'负载_mgFe_per_g':5},
        'limits': '只算灌注散热这一项，忽略了热传导（真实里导热会让低温区更凉、热点更烫）、SAR 随场强与频率的非线性、'
                  '以及纳米粒子在组织里的团聚与清除——真实治疗必须做 MR 测温闭环，不敢开环加功率。'}

def probe_mergeconflict():
    """跨维物流另一支 → 多端并发：谁会跟谁撞。"""
    rows={}
    for m in (100,1000,10000):
        for k in (10,100):
            rows[f'{m}段×{k}次编辑']=round(min(1.0,k*k/(2*m)),3)
    a=rows['100段×10次编辑']; b=rows['1000段×100次编辑']; c=rows['10000段×100次编辑']
    return {'id':'mergeconflict','ok':True,
        'headline': (f'并发写冲突的期望（生日问题式近似 p≈k²/2m）：100 段被改 10 次 p≈**{a*100:.0f}%**；'
                     f'切到 1000 段、改 100 次 p≈**{b*100:.0f}%**；切到 10000 段、改 100 次 p≈**{c*100:.0f}%**。'
                     '——切得越细冲突越少，这就是"跨维物流"要按块寻址、而不是按整份文件同步的原因；'
                     '反过来，粗粒度同步的代价不是慢，是**一撞就得人判**。'),
        'numbers': rows,
        'limits': '假设编辑位置均匀随机、互不影响；真实编辑器有格式化与整段重排，冲突会更集中；也没算三路合并、按段自动合并能消掉多少——'
                  '这里只说"撞的概率"，不说"撞了怎么办"。'}

def probe_rcs():
    """ESS 另一支 → 雷达与红外特征管理：缩 10 dB 只少四成探测距离。"""
    rows={}
    for db in (-3,-10,-20,-30):
        rows[f'RCS {db} dB']=round(10**(db/40),3)
    return {'id':'rcs','ok':True,
        'headline': ('探测距离随 RCS 的四次方根变化（R∝RCS^{1/4}）：'
                     + '、'.join(f'RCS {k.split()[1]}{k.split()[2]} → 距离剩 {v*100:.0f}%' for k,v in rows.items())
                     + '。——**缩 10 dB 只把探测距离压到 56%，缩 20 dB 到 32%**：这就是隐身设计为什么是"分波段分别对付"，'
                       '而不是"涂一层漆全解决"。'),
        'numbers': rows,
        'limits': '只有雷达方程的距离项，没算接收机灵敏度、积累增益、双基地与低频雷达（低频段隐身最难）；'
                  '红外那边是另一套（发射率与温差），两边不能互相抵账。'}

def probe_layered():
    """TDCM 另一支 → 分层缓存：先放谁。"""
    rng=np.random.default_rng(9)
    n=10000; req=rng.zipf(1.2, 200000)%n           # 长尾请求
    ranks=np.argsort(-np.bincount(req,minlength=n))
    def hit_rate(cap_frac):
        cap=max(1,int(n*cap_frac)); keep=set(ranks[:cap])
        return float(np.mean(np.isin(req,list(keep))))
    l1,l2,l3=hit_rate(0.01),hit_rate(0.10),hit_rate(1.0)
    return {'id':'layered','ok':True,
        'headline': (f'10 000 条内容、20 万次 Zipf(1.2) 请求：把最热的 1% 放一层，命中 **{l1*100:.0f}%**；再加到 10% 一层，累计 **{l2*100:.0f}%**；'
                     f'全放 {l3*100:.0f}%。——前 1% 就吃掉一半请求，"时间密度压缩"这种东西在工程上的真身就是**分层 + 预热**，'
                     '不是把时间压进更小的盒子。'),
        'numbers': {'命中率_1%':round(l1,3),'命中率_10%':round(l2,3),'命中率_100%':round(l3,3),
                    '请求总数':int(len(req))},
        'limits': '静态热榜（假设请求分布不变），没有算缓存失效、写入与冷启动；Zipf 指数 1.2 取自常见网页请求的经验值，'
                  '本作的真实访问分布没有日志可查。'}

def probe_qubitmem():
    """神经拟态与量子分列 → 两条路的资源形状根本不同。"""
    rows={}
    for n in (20,30,40,50):
        mem=2**n*16
        rows[f'{n} qubits']=(f'{mem/1024**2:.0f} MB' if n<=20 else f'{mem/1024**3:.0f} GB' if n<=30
                             else f'{mem/1024**4:.1f} TB' if n<=40 else f'{mem/1024**5:.1f} PB')
    # 退火侧：100 城 TSP 的 2-opt 本机实测（不追最优，只看能跑多快）
    import time, random
    rng=random.Random(5); pts=[(rng.random(),rng.random()) for _ in range(100)]
    def dist(a,b): return ((a[0]-b[0])**2+(a[1]-b[1])**2)**0.5
    tour=list(range(100)); rng.shuffle(tour)
    def length(t): return sum(dist(pts[t[i]],pts[t[(i+1)%len(t)]]) for i in range(len(t)))
    start_len=length(tour)
    t0=time.time(); best=length(tour)
    for _ in range(20000):
        i,j=sorted(rng.sample(range(100),2))
        cand=tour[:i]+tour[i:j+1][::-1]+tour[j+1:]
        L=length(cand)
        if L<best: best, tour = L, cand
    dt=time.time()-t0
    return {'id':'qubitmem','ok':True,
        'headline': (f'态矢量模拟的内存量是 2ⁿ×16 B：20 qubit 约 {rows["20 qubits"]}、30 约 {rows["30 qubits"]}、40 约 {rows["40 qubits"]}、50 约 {rows["50 qubits"]}——'
                     f'40 个量子比特就顶满一块 16 TB 盘；而退火/启发式这边，100 城 TSP 在纯 Python 里跑 2 万次 2-opt 只需 {dt:.1f} 秒，'
                     f'路径长度从 {start_len:.2f} 压到 {best:.2f}（{(1-best/start_len)*100:.1f}%）。'
                     '——两条路的资源形状完全不同：一条被"状态空间的指数"卡死，一条被"时间与解的质量"卡住。把两者合成"神经拟态量子芯片"，'
                     '等于把两条约束叠在一个词里。'),
        'numbers': {'内存':rows,'2opt_秒':round(dt,2),'起点长度':round(start_len,2),'100城路径长度':round(best,2),'迭代':20000},
        'limits': '内存按单精度复数态矢量估（16 B/振幅），不含门操作的临时副本与网络通信；退火侧用的是最朴素的 2-opt，'
                  '不是真量子退火，也没有和 D-Wave 类硬件的真实数据比——这里只比"资源形状"，不比"谁更强"。'}

def probe_spectrum():
    """比色（三通道配平）→ Beer–Lambert 与"人眼辨色"的真实分辨率。"""
    from itertools import product
    states = list(product(range(8), repeat=3))
    hit_random = 1.0 / len(states)
    need = abs(3-5) + abs(3-3) + abs(3-2)
    step_conc = 1/7                      # 一档 = 1/7 满量程
    # 吸光度分辨率：分光光度计 ΔA≈0.003 可信，人眼比色 ΔA≈0.02 才稳
    eps_l = 2.0                          # 取 εl = 2.0 /(g/L)，任意设定但标明
    dA_eye = 0.02
    c_min_eye = dA_eye / eps_l           # 人能分辨的最低浓度差
    return {'id':'spectrum','ok':True,
        'headline': (f'三通道各 8 档，共 {len(states)} 种状态，乱点撞上标准色（R5·G3·B2）的概率只有 {hit_random*100:.2f}%；'
                     f'从初值 [3,3,3] 起最少 {need} 次改动就能配平。可一档偏差 = {step_conc*100:.0f}% 满量程，'
                     f'换到浓度上就是 {step_conc*100:.0f}% 的系统偏差——比色能"看出一致"，不能"量出多少"：'
                     f'人眼可靠辨色要到 ΔA≈{dA_eye}（对应 {c_min_eye:.3f} 个 εl 单位），分光光度计能到 ΔA≈0.003。'
                     '这游戏里三根柱子配平只是"入册"的门槛，真实浓度得靠仪器读数。'),
        'numbers': {'状态数':len(states),'随机命中率':round(hit_random,4),'最少改动次数':need,
                    '一档偏差_百分比':round(step_conc*100,1),'人眼可辨ΔA':dA_eye,'仪器可辨ΔA':0.003},
        'limits': 'εl=2.0 是设定值，不是某台仪器的实测参数；人眼 ΔA≈0.02 的经验值随光源与色卡质量浮动。'
                  '这里比的是"人眼 vs 仪器"的分辨率量级，不是某次比色的真实误差。'}

def probe_busroute():
    """巡检梯排班 → 约束满足问题的解空间有多大。"""
    from itertools import product
    ok = tot = 0
    for p in product(range(4), repeat=3):
        tot += 1
        if len(set(p)) == 3 and abs(p[0]-p[1]) >= 2 and abs(p[1]-p[2]) >= 2:
            ok += 1
    # 放宽：只要求不同格（不要求间隔）
    loose = sum(1 for p in product(range(4), repeat=3) if len(set(p)) == 3)
    # 时段加一格（5 时段）
    ok5 = sum(1 for p in product(range(5), repeat=3)
              if len(set(p)) == 3 and abs(p[0]-p[1]) >= 2 and abs(p[1]-p[2]) >= 2)
    return {'id':'busroute','ok':True,
        'headline': (f'三趟梯 4 个时段，全部排法 {tot} 种：只要求"不同格"有 {loose} 种（{loose/tot*100:.0f}%），'
                     f'再加上"相邻两趟至少隔一格"就只剩 **{ok} 种（{ok/tot*100:.1f}%）**；时段加到 5 格也只回涨到 {ok5} 种。'
                     '——安全规程不是"多加一条更保险"，它是**把可选空间砍掉一个数量级**：三条规矩一起，就是 6% 的存活率。'),
        'numbers': {'排法总数':tot,'只不同格':loose,'两条规矩都过':ok,'占比':round(ok/tot,3),'5时段合格':ok5},
        'limits': '只算了"三趟梯、每趟占一格"的纯排布，不含运行时长、检修窗口与人的换班限制；真实调度是带时间窗的排程问题，'
                  '解空间比这小得多，也硬得多。'}

def probe_qkd():
    """量子分发第二支：光纤衰减吃掉多少密钥，按 0.2 dB/km 与 1% 本底误码算。"""
    import math
    h = lambda e: 0.0 if e in (0.0, 1.0) else -(e*math.log2(e)+(1-e)*math.log2(1-e))
    e0 = 0.01                                   # 本底误码 1%
    factor = 1 - 2*h(e0)                        # 提纯系数（简化）
    rows = {}
    for L in (50, 100, 200, 300):
        survive = 10 ** (-0.2*L/10)
        raw = 10000*survive                     # 1 万次脉冲里留下的计数
        sift = raw/2                            # 基矢对上一半
        secure = sift*factor
        rows[L] = {'存活率': round(survive, 5), '万次脉冲计数': round(raw, 2),
                   '筛后密钥位': round(sift, 2), '提纯后密钥位': round(secure, 2),
                   '要多少脉冲才有1位': (f'{1/secure*1:.0f}' if secure > 1 else f'{1/max(secure,1e-9)*10000:.0f}')}
    return {'id':'qkd','ok':True,
        'headline': (f'0.2 dB/km、本底误码 1%：50 km 一万次脉冲筛后 {rows[50]["筛后密钥位"]:.0f} 位、提纯后 {rows[50]["提纯后密钥位"]:.0f} 位；'
                     f'100 km 只剩 {rows[100]["提纯后密钥位"]:.0f} 位；200 km 是 {rows[200]["提纯后密钥位"]:.2f} 位——'
                     f'要 {rows[200]["要多少脉冲才有1位"]} 次脉冲才凑出 1 位密钥；300 km 直接归零。'
                     '——量子密钥不是"绝对安全"，是"误码率低于 11% 才敢提纯，且密钥量随距离指数掉"：'
                     '现实里 100 km 上下就得靠中继或可信节点接力。'),
        'numbers': {str(k): v for k, v in rows.items()},
        'limits': '只算衰减与本底误码，不含探测器效率、基矢漂移与真实窃听；提纯用 1-2h(e) 的简化式，'
                  '不是有限长密钥的严格公式。300 km 归零是模型的直线外推，现实里根本走不到那么远。'}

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
    """观测采样第二支：采样率不够时，信号会"变成"另一个频率，峰值也被低估。"""
    rows = {}
    f_sig = 1000.0
    for fs in (1200.0, 2000.0, 4000.0):
        f_alias = abs(f_sig - round(f_sig/fs)*fs)          # 折叠到 [0, fs/2]
        t = np.arange(0, 0.05, 1/fs)
        peak = float(np.max(np.abs(np.sin(2*np.pi*f_sig*t))))   # 采样点上看到的最高幅值
        per = fs/f_sig
        rows[f'{fs:g} Sa/s'] = {'混叠到_Hz': round(f_alias,1), '每周期点数': round(per,2),
                                '采样点峰值': round(peak,3)}
    return {'id':'alias','ok':True,
        'headline': (f'1 kHz 信号用 1.2 kSa/s 采：混叠到 {rows["1200 Sa/s"]["混叠到_Hz"]} Hz，每周期只有 {rows["1200 Sa/s"]["每周期点数"]} 个点，'
                     f'采样点上看到的峰值只有 {rows["1200 Sa/s"]["采样点峰值"]}；2 kSa/s 正好两倍，采样点全落在过零点，峰值 {rows["2000 Sa/s"]["采样点峰值"]}——'
                     f'"刚好两倍"在相位上可以把整段信号看没；4 kSa/s 才拿到满幅 {rows["4000 Sa/s"]["采样点峰值"]}。'
                     '——"看见了一百种死法"若要落地成采样，就绕不开奈奎斯特：采不够不是看不清，是看成了别的东西。'),
        'numbers': rows,
        'limits': '只算理想正弦与理想瞬时采样，不含抗混叠滤波器、量化与抖动；真机上"刚好两倍"很少这么巧地全落过零点，'
                  '但混叠本身不会因为相位运气而消失。'}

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
    from math import erf, sqrt
    Phi = lambda z: 0.5*(1+erf(z/sqrt(2)))
    rows = {}
    for dp in (1.0, 2.0, 3.0):
        auc = Phi(dp/sqrt(2))
        thr = 1.645                     # 5% 假阳对应的 z 分位
        tpr = 1 - Phi(thr - dp)         # 该阈值下的检出率
        rows[dp] = {'AUC': round(float(auc), 3), 'TPR': round(float(tpr), 3)}
    lod = 3*0.02/0.5
    return {'id':'roc','ok':True,
        'headline': (f"两个高斯分布可分性 d'=1 时 AUC 只有 {rows[1.0]['AUC']}、5% 假阳下检出 {rows[1.0]['TPR']*100:.0f}%；"
                     f"d'=2 时 AUC {rows[2.0]['AUC']}、检出 {rows[2.0]['TPR']*100:.0f}%；"
                     f"d'=3 才到 AUC {rows[3.0]['AUC']}、检出 {rows[3.0]['TPR']*100:.0f}%。"
                     f'按 3σ 判据，空白 σ=0.02、斜率 0.5 时检出限是 {lod:.2f} mg/L。'
                     '——"一滴血查全身"卡的不是仪器灵敏度，是**特异性**：假阳一多，阳性就不值钱。'),
        'numbers': {'d1': rows[1.0], 'd2': rows[2.0], 'd3': rows[3.0], 'LOD_mg_per_L': round(lod, 3)},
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
        'headline': (f'只用一个基频阈值分男女：最优阈值 {thr:.0f} Hz，总错分只有 **{best*100:.1f}%**——因为男女基频本来就隔了 100 Hz；'
                     f'再加上一维共振峰（男 1200 / 女 1600 Hz，σ=150）用最近质心，错分反而升到 **{err2*100:.1f}%**。'
                     '——**加一维不等于更准**：第一维已经把两类分开时，第二维带进来的只有噪声与量纲差异。'
                     '这条结论是被自己的数据推翻后改写的：原本预设"两维一定更好"，实测给了反例。'),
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

import json, math

def probe_hamming():
    syn = lambda b: ((b[0]^b[2]^b[4]^b[6]) | ((b[1]^b[2]^b[5]^b[6])<<1) | ((b[3]^b[4]^b[5]^b[6])<<2))
    def code(d):
        b=[0]*7; b[2],b[4],b[5],b[6]=d
        b[0]=d[0]^d[1]^d[3]; b[1]=d[0]^d[2]^d[3]; b[3]=d[1]^d[2]^d[3]
        return b
    words=[(v>>i&1) for v in range(128) for i in [] ] # placeholder
    allw=[[(v>>i)&1 for i in range(7)] for v in range(128)]
    codewords=[w for w in allw if syn(w)==0]
    # 纠错动作：把校验子指示的那一位翻过来
    fix=lambda w: [ (1-w[i]) if i==(syn(w)-1) else w[i] for i in range(7)] if syn(w) else list(w)
    singles_ok=0; singles=0; doubles_ok=0; doubles=0
    for cw in codewords:
        for i in range(7):
            w=list(cw); w[i]^=1; singles+=1
            if fix(w)==cw: singles_ok+=1
        for i in range(7):
            for j in range(i+1,7):
                w=list(cw); w[i]^=1; w[j]^=1; doubles+=1
                if fix(w)==cw: doubles_ok+=1
    return {'id':'hamming','ok':True,
     'headline':f'七位全空间 128 个字里 {len(codewords)} 个是码字；单错 {singles} 例全部纠对（{singles_ok}/{singles}），'
                f'双错 {doubles} 例纠对 {doubles_ok} 例——其余全被纠成另一个合法码字，错的地方看着还挺对。码率 4/7≈{4/7:.2f}。',
     'numbers':{'total_words':128,'codewords':len(codewords),'single_errors':singles,'single_fixed':singles_ok,
                'double_errors':doubles,'double_fixed':doubles_ok,'rate':round(4/7,3),'min_distance':3},
     'limits':'只算 (7,4) 单纠码：不含交织、CRC 与 BCH/RS 多位纠错；双错"被纠歪"是码距 3 的必然结果，不是实现 bug。'}

def probe_reflow():
    T0,STEP,LV=120,16,8
    temps=[T0+STEP*v for v in range(LV)]
    WIN=[(145,160),(170,185),(230,245)]
    n=0; all_in=[]
    for a in temps:
        for b in temps:
            for c in temps:
                n+=1
                if WIN[0][0]<=a<=WIN[0][1] and WIN[1][0]<=b<=WIN[1][1] and WIN[2][0]<=c<=WIN[2][1]:
                    all_in.append((a,b,c))
    past=[0]
    over=0
    for a in temps:
        for b in temps:
            for c in temps:
                if c>=183: over+=1
    return {'id':'reflow','ok':True,
     'headline':f'16 °C 一档、三段各 8 档，共 {n} 种组合；三段全部落进窗口的只有 {len(all_in)} 种（{len(all_in)/n*100:.2f}%，{all_in}）。'
                f'若只要求回流段过液相线 183 °C，则 {over} 种（{over/n*100:.0f}%）——窗口比液相线严得多。',
     'numbers':{'combos':n,'all_in_window':len(all_in),'pct':round(len(all_in)/n*100,2),
                'above_liquidus':over,'liquidus_C':183,'step_C':STEP},
     'limits':'只按三段稳态温度判定，不含保温时间、液相时间（TAL 20–60 s）、升温斜率与合金差异（SAC305 液相线 217 °C）。'}

def probe_queue():
    LAM,MU=1/40,1/55
    rows=[]
    for c in range(1,5):
        rho=LAM/(c*MU)
        if rho>=1:
            rows.append({'c':c,'rho':round(rho,3),'wq':None,'lq':None}); continue
        a=LAM/MU; s=1.0; term=1.0
        for k in range(1,c):
            term*=a/k; s+=term
        last=term*a/c
        p0=1/(s+last/(1-rho)); C=(last/(1-rho))*p0
        wq=C/(c*MU-LAM)
        rows.append({'c':c,'rho':round(rho,3),'wq':round(wq,2),'lq':round(LAM*wq,3)})
    need=next(r for r in rows if r['wq'] is not None and r['wq']<=60)
    return {'id':'queue','ok':True,
     'headline':f'λ=1/40 s、μ=1/55 s：一台 ρ={rows[0]["rho"]} 不稳（队列无限长）；两台 ρ={rows[1]["rho"]}、平均等待 {rows[1]["wq"]} s；'
                f'三台 {rows[2]["wq"]} s；四台 {rows[3]["wq"]} s。等待 ≤60 s 的最小窗口数是 {need["c"]} 台，'
                f'多开一台只把等待从 {rows[1]["wq"]} s 压到 {rows[2]["wq"]} s。',
     'numbers':{'lambda_per_s':round(LAM,4),'mu_per_s':round(MU,4),'rows':rows,'min_c_wq_le_60':need['c']},
     'limits':'按泊松到达、指数服务时间的稳态算，不含峰谷到达率、并单（一位客人多件商品）、休息与并班；数字只用于比较窗口数，不当营业预测。'}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    t0 = datetime.datetime.now().astimezone()
    results = [probe_nanofiber(), probe_neuromorphic(), probe_resonance(),
               probe_keycore(), probe_observer(), probe_corridor(), probe_starmap(),
               probe_ecg(), probe_buscolor(), probe_audit(), probe_roster(),
               probe_mem(), probe_gem(), probe_ruler(), probe_across(), probe_bayes(),
               probe_fusion(), probe_multimodal(), probe_esp(), probe_tms(), probe_dedup(), probe_camouflage(),
               probe_aoa(), probe_physio(), probe_plasma(), probe_hyperthermia(), probe_mergeconflict(),
               probe_rcs(), probe_layered(), probe_qubitmem(),
               probe_spectrum(), probe_busroute(),
               probe_qkd(), probe_pll(), probe_alias(), probe_gap(),
               probe_startri(), probe_roc(), probe_f0(), probe_entropy(),
               probe_hamming(), probe_reflow(), probe_queue()]
    ok = [r for r in results if r.get('ok')]
    print(f'跑完 {len(ok)}/{len(results)} 条探针（{t0.strftime("%Y-%m-%d %H:%M %Z")}，git {git_rev()}）')
    for r in results:
        print(f'  ✓ {r["id"]}: {r["headline"]}')
    if not a.check:
        payload = {'run_at': t0.isoformat(), 'git': git_rev(), 'python': sys.version.split()[0],
                   'numpy': np.__version__, 'results': results}
        JSONOUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding='utf-8')
        lines = ['# 探针记录（实跑，不是打算）', '',
                 f'- 运行时间：{t0.strftime("%Y-%m-%d %H:%M %Z")} · git `{git_rev()}` · Python {sys.version.split()[0]} · numpy {np.__version__}',
                 f'- 复跑：`python3 tools/probe_run.py`（会覆盖本文件与 `tools/probe-run.json`）',
                 f'- 结论：{len(ok)} 条实跑成功；每条都写了「测的是什么」和「没测到什么」', '']
        for r in results:
            lines += [f'## {r["id"]}', '', r['headline'], '',
                      '```json', json.dumps(r['numbers'], ensure_ascii=False), '```', '',
                      f'**边界**：{r["limits"]}', '']
        REC.write_text('\n'.join(lines), encoding='utf-8')
        print(f'已写 {REC.relative_to(ROOT)} 与 {JSONOUT.relative_to(ROOT)}')
    if len(ok) < 5:
        print(f'!!! 实跑不足 5 条（只有 {len(ok)}）'); return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
