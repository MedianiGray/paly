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
