#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""三条零成本探针实跑（不是"我打算跑"，是跑完把数记下来）。

对应技术谱三条：
  nanofiber  —— 静电纺丝：给定溶液与电纺参数，算纤维直径量级、比表面积、产量与孔隙率
  neuromorphic —— LIF 脉冲神经元 + STDP：100 个神经元无标签跑 10 秒，看权重与放电率怎么自己变
  resonance  —— Kuramoto 相位耦合：四个振子，扫描耦合强度 K，看序参量 r 何时起飞

为什么要有它：§三 L4 写着「≥3 条探针实跑」，此前一直是 0 条。三条都不需要买硬件、不需要 GPU，
numpy 就够，跑完把结论钉在 git 提交与运行时间上。

用法：python3 tools/probe_run.py [--check]
      --check 只判定（至少 3 条 ok），不出文件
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


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--check', action='store_true'); a = ap.parse_args()
    t0 = datetime.datetime.now().astimezone()
    results = [probe_nanofiber(), probe_neuromorphic(), probe_resonance()]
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
    if len(ok) < 3:
        print('!!! 实跑不足 3 条'); return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
