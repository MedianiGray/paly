,

  /* 汉明码：七位一帧、翻转一位，靠三个校验圈把错位指出来 */
  hamming: {
    start(nd){
      const syn = b => (b[0]^b[2]^b[4]^b[6]) + 2*(b[1]^b[2]^b[5]^b[6]) + 4*(b[3]^b[4]^b[5]^b[6]);
      const code = d => {
        const b = [0,0,0,0,0,0,0];
        b[2]=d[0]; b[4]=d[1]; b[5]=d[2]; b[6]=d[3];
        b[0]=d[0]^d[1]^d[3]; b[1]=d[0]^d[2]^d[3]; b[3]=d[1]^d[2]^d[3];
        return b;
      };
      const d = [0,1,1,0].map(()=>Math.random()<.5?1:0);
      const bits = code(d);
      const at = Math.floor(Math.random()*7);
      bits[at] ^= 1;
      const st = { bits, at, d, tries:0, budget:3, done:false, flash:0,
                   msg:'三个校验圈亮着，说明这一帧里有错', sh:0 };
      st.syn = syn;
      mini.state = st;
      $('miniScore').textContent = '0 / ' + st.budget;
      $('miniFoot').textContent = '点任意一位把它翻过来。三个校验圈全灭，这一帧才算干净；猜错三位就交班。';
      mcv.onclick = e=>{
        if (st.done) return;
        const r = mcv.getBoundingClientRect();
        const x = (e.clientX-r.left)/r.width*MW, y = (e.clientY-r.top)/r.height*MH;
        const x0 = MW*0.06, x1 = MW*0.94, w = (x1-x0)/7;
        if (y < MH*0.32 || y > MH*0.64 || x < x0 || x > x1) return;
        const i = Math.min(6, Math.floor((x-x0)/w));
        st.bits[i] ^= 1; st.tries++; st.sh = i;
        $('miniScore').textContent = '翻转 ' + st.tries + ' / ' + st.budget;
        if (syn(st.bits) === 0){
          st.done = true; st.flash = 1; st.msg = '三个校验圈全灭';
          setTimeout(()=>miniEnd(true), 340); return;
        }
        const s = syn(st.bits), on = ((s&1)?1:0) + ((s&2)?1:0) + ((s&4)?1:0);
        st.flash = -.5; st.msg = '还亮着 ' + on + ' 个圈';
        if (st.tries >= st.budget){ st.done = true; st.flash = -1; setTimeout(()=>miniEnd(false), 420); }
      };
      mini.draw = (t)=>{
        const c = mctx; c.clearRect(0,0,MW,MH);
        c.fillStyle = '#070a0f'; c.fillRect(0,0,MW,MH);
        const x0 = MW*0.06, x1 = MW*0.94, w = (x1-x0)/7, y0 = MH*0.34, h = MH*0.24;
        c.fillStyle = 'rgba(214,226,240,.92)'; c.font = 'bold 13px sans-serif';
        c.fillText('七位一帧 · 只错了一位', x0, MH*0.135);
        c.fillStyle = 'rgba(150,170,195,.75)'; c.font = '11px sans-serif';
        c.fillText('数据四位 · 校验三位 · 校验圈亮说明这一组对不上', x0, MH*0.185);
        for (let i=0;i<7;i++){
          const x = x0 + w*i, on = st.bits[i] === 1;
          c.fillStyle = on ? 'rgba(127,211,255,.22)' : 'rgba(18,24,34,.92)';
          c.fillRect(x+2, y0, w-4, h);
          c.strokeStyle = on ? 'rgba(127,211,255,.85)' : 'rgba(120,150,185,.34)';
          c.lineWidth = (st.sh === i) ? 2 : 1;
          c.strokeRect(x+2, y0, w-4, h);
          c.textAlign = 'center';
          c.fillStyle = on ? 'rgba(236,248,255,.98)' : 'rgba(150,170,195,.6)';
          c.font = 'bold 15px sans-serif';
          c.fillText(String(st.bits[i]), x+w/2, y0+h/2+6);
          c.fillStyle = 'rgba(150,170,195,.62)'; c.font = '10px sans-serif';
          c.fillText(String(i+1), x+w/2, y0-8);
          c.textAlign = 'left';
        }
        const s = syn(st.bits), cy = MH*0.74, r = Math.min(MW*0.075, MH*0.075);
        ['1','2','4'].forEach((lb, k)=>{
          const cx = MW*(0.20 + k*0.30), on = (s >> k) & 1;
          const br = on ? (.55 + .45*Math.abs(Math.sin((t||0)/380))) : .18;
          c.beginPath(); c.arc(cx, cy, r, 0, 6.283);
          c.fillStyle = on ? 'rgba(255,120,120,' + (0.20+0.16*br).toFixed(2) + ')' : 'rgba(120,150,185,.10)';
          c.fill();
          c.strokeStyle = on ? 'rgba(255,150,150,.92)' : 'rgba(120,150,185,.34)';
          c.lineWidth = on ? 2 : 1; c.stroke();
          c.textAlign = 'center';
          c.fillStyle = on ? 'rgba(255,214,214,.95)' : 'rgba(150,170,195,.5)';
          c.font = 'bold 11px sans-serif';
          c.fillText('第 ' + lb + ' 位校验', cx, cy+r+16);
          if (on){
            c.beginPath(); c.arc(cx, cy, r*0.42, 0, 6.283);
            c.fillStyle = 'rgba(255,190,190,.85)'; c.fill();
          }
          c.textAlign = 'left';
        });
        c.fillStyle = 'rgba(160,180,200,.66)'; c.font = '11px sans-serif';
        c.fillText(st.msg, x0, MH*0.935);
        if (st.flash !== 0){
          c.fillStyle = st.flash>0?'rgba(126,224,168,.10)':'rgba(255,110,110,.14)';
          c.fillRect(0,0,MW,MH); st.flash *= .9; if (Math.abs(st.flash)<.02) st.flash = 0;
        }
      };
    }
  },

  /* 回流焊：三个温区的温度都得落进各自的窗口 */
  reflow: {
    start(nd){
      const T0 = 120, STEP = 16, LV = 8;
      const NM = ['预热区','恒温区','回流区'], CL = ['#7fbfff','#7ee0a8','#ffb46b'];
      const WIN = [[145,160],[170,185],[230,245]];
      const st = { lv:[0,0,0], win:WIN, nm:NM, cl:CL, lvMax:LV-1, used:0, budget:6,
                   done:false, flash:0, msg:'三段的温度都要落进色带里' };
      st.tempOf = v => T0 + v*STEP;
      mini.state = st;
      $('miniScore').textContent = '调温 0 / 6';
      $('miniFoot').textContent = '点柱子上的任意高度给这一段定温：一档 16 °C，从 120 起。三段都落进色带才算这条曲线能过炉。';
      st.okAll = () => st.lv.every((v,k)=>{ const T = st.tempOf(v); return T >= WIN[k][0] && T <= WIN[k][1]; });
      mcv.onclick = e=>{
        if (st.done) return;
        const r = mcv.getBoundingClientRect();
        const x = (e.clientX-r.left)/r.width*MW, y = (e.clientY-r.top)/r.height*MH;
        const x0 = MW*0.09, x1 = MW*0.94;
        if (x < x0 || x > x1 || y < MH*0.24 || y > MH*0.84) return;
        const i = Math.min(2, Math.floor((x-x0)/((x1-x0)/3)));
        const y1 = MH*0.84, y0 = MH*0.24, H = y1-y0;
        const v = Math.max(0, Math.min(st.lvMax, Math.round((1-(y-y0)/H) * st.lvMax)));
        if (st.lv[i] === v) return;
        st.lv[i] = v; st.used++;
        $('miniScore').textContent = '调温 ' + st.used + ' / ' + st.budget;
        if (st.okAll()){
          st.done = true; st.flash = 1; st.msg = '三段都进窗口了';
          setTimeout(()=>miniEnd(true), 360); return;
        }
        if (st.used >= st.budget){
          st.done = true; st.flash = -1;
          st.msg = '六档用完，曲线还是出窗口';
          setTimeout(()=>miniEnd(false), 420);
        }
      };
      mini.draw = (t)=>{
        const c = mctx; c.clearRect(0,0,MW,MH);
        c.fillStyle = '#080a0e'; c.fillRect(0,0,MW,MH);
        const x0 = MW*0.09, x1 = MW*0.94, y0 = MH*0.24, y1 = MH*0.84, H = y1-y0;
        const cw = (x1-x0)/3;
        c.fillStyle = 'rgba(214,226,240,.92)'; c.font = 'bold 13px sans-serif';
        c.fillText('回流焊 · 三段温度', MW*0.06, MH*0.135);
        c.fillStyle = 'rgba(150,170,195,.72)'; c.font = '11px sans-serif';
        c.fillText('一档 ' + 16 + ' °C · 色带是该段允许的窗口', MW*0.06, MH*0.185);
        for (let k=0;k<3;k++){
          const cx = x0 + cw*(k+0.5), bw = cw*0.44;
          c.fillStyle = 'rgba(18,24,34,.92)'; c.fillRect(cx-bw/2, y0, bw, H);
          c.strokeStyle = 'rgba(120,150,185,.32)'; c.lineWidth = 1;
          c.strokeRect(cx-bw/2, y0, bw, H);
          const T0 = 120, STEP = 16, MAXT = 248;
          const yy = T => y1 - (T-100)/(MAXT-100)*H;
          const [lo, hi] = st.win[k];
          c.fillStyle = 'rgba(126,224,168,.16)';
          c.fillRect(cx-bw/2, yy(hi), bw, Math.max(2, yy(lo)-yy(hi)));
          const T = st.tempOf(st.lv[k]);
          c.globalAlpha = .78; c.fillStyle = st.cl[k];
          c.fillRect(cx-bw/2, yy(T), bw, y1-yy(T)); c.globalAlpha = 1;
          c.strokeStyle = 'rgba(240,250,255,.55)'; c.lineWidth = 1.2;
          c.beginPath(); c.moveTo(cx-bw/2-4, yy(T)); c.lineTo(cx+bw/2+4, yy(T)); c.stroke();
          c.textAlign = 'center';
          c.fillStyle = 'rgba(160,180,205,.8)'; c.font = '10px sans-serif';
          c.fillText(lo + '–' + hi + ' °C', cx, yy(hi)-7);
          c.fillStyle = 'rgba(232,242,252,.95)'; c.font = 'bold 12px sans-serif';
          c.fillText(T + ' °C', cx, y1+18);
          c.fillStyle = 'rgba(160,180,205,.66)'; c.font = '10px sans-serif';
          c.fillText(st.nm[k], cx, y0-10);
          c.textAlign = 'left';
        }
        const fx = ((t||0)/1600) % 1;
        c.fillStyle = 'rgba(127,211,255,.12)';
        c.fillRect(x0 + fx*(x1-x0), y0, 2, H);
        c.fillStyle = 'rgba(160,180,200,.66)'; c.font = '11px sans-serif';
        c.fillText(st.msg, MW*0.06, MH*0.925);
        if (st.flash !== 0){
          c.fillStyle = st.flash>0?'rgba(126,224,168,.10)':'rgba(255,110,110,.14)';
          c.fillRect(0,0,MW,MH); st.flash *= .9; if (Math.abs(st.flash)<.02) st.flash = 0;
        }
      };
    }
  },

  /* 排队：单台够不够、开两台够不够、三台是不是浪费——按 Erlang C 算 */
  queue: {
    start(nd){
      const LAM = 1/40, MU = 1/55, LIMIT = 60;
      const erl = c => {
        const a = LAM/MU, rho = LAM/(c*MU);
        if (rho >= 1) return { c, rho, wq: Infinity, lq: Infinity, ok:false };
        let sum = 0, term = 1;
        for (let k=0;k<c;k++){ if (k>0) term *= a/k; sum += term; }
        const last = term * a / c;
        const p0 = 1/(sum + last/(1-rho));
        const C = (last/(1-rho)) * p0;
        const wq = C/(c*MU - LAM), lq = LAM*wq;
        return { c, rho, wq, lq, ok: wq <= LIMIT };
      };
      const rows = [erl(1), erl(2), erl(3)];
      const need = rows.find(r=>r.ok).c;
      const st = { rows, need, pick:-1, tries:0, budget:3, done:false, flash:0,
                   msg:'平均 40 秒来一位、一位要办 55 秒' };
      mini.state = st;
      $('miniScore').textContent = '0 / 3';
      $('miniFoot').textContent = '点一个窗口数定下来：排得动、又不浪费人，才算排对。窗口闲置的时段要有人去理货。';
      mcv.onclick = e=>{
        if (st.done) return;
        const r = mcv.getBoundingClientRect();
        const x = (e.clientX-r.left)/r.width*MW, y = (e.clientY-r.top)/r.height*MH;
        const x0 = MW*0.08, x1 = MW*0.94, cw = (x1-x0)/3;
        if (y < MH*0.28 || y > MH*0.56 || x < x0 || x > x1) return;
        const i = Math.min(2, Math.floor((x-x0)/cw));
        st.pick = i; st.tries++;
        $('miniScore').textContent = '定 ' + st.tries + ' / ' + st.budget;
        if (rows[i].c === st.need){
          st.done = true; st.flash = 1; st.msg = '两台刚好：排得动，人也没白站';
          setTimeout(()=>miniEnd(true), 360); return;
        }
        st.flash = -.5;
        st.msg = rows[i].rho >= 1 ? '一台撑不住：来的人比办得快' : '多开一台，多出来的人手白站一晚';
        if (st.tries >= st.budget){ st.done = true; st.flash = -1; setTimeout(()=>miniEnd(false), 420); }
      };
      mini.draw = (t)=>{
        const c = mctx; c.clearRect(0,0,MW,MH);
        c.fillStyle = '#080a0e'; c.fillRect(0,0,MW,MH);
        const x0 = MW*0.08, x1 = MW*0.94, cw = (x1-x0)/3, y0 = MH*0.30, h = MH*0.26;
        c.fillStyle = 'rgba(214,226,240,.92)'; c.font = 'bold 13px sans-serif';
        c.fillText('收银台 · 开几个窗口', MW*0.06, MH*0.135);
        c.fillStyle = 'rgba(150,170,195,.72)'; c.font = '11px sans-serif';
        c.fillText('λ 一位/40 秒 · μ 一位/55 秒 · 等待上限 ' + LIMIT + ' 秒', MW*0.06, MH*0.185);
        rows.forEach((r, k)=>{
          const x = x0 + cw*k, on = st.pick === k;
          c.fillStyle = on ? 'rgba(127,211,255,.18)' : 'rgba(18,24,34,.9)';
          c.fillRect(x+3, y0, cw-6, h);
          c.strokeStyle = on ? 'rgba(127,211,255,.8)' : 'rgba(120,150,185,.32)';
          c.lineWidth = on ? 1.8 : 1;
          c.strokeRect(x+3, y0, cw-6, h);
          c.textAlign = 'center';
          c.fillStyle = 'rgba(232,242,252,.96)'; c.font = 'bold 14px sans-serif';
          c.fillText(r.c + ' 台', x+cw/2, y0+26);
          c.fillStyle = 'rgba(160,180,205,.8)'; c.font = '10px sans-serif';
          c.fillText('ρ ' + (r.rho>=1 ? '≥1' : r.rho.toFixed(2)), x+cw/2, y0+46);
          c.fillStyle = r.ok ? 'rgba(126,224,168,.95)' : 'rgba(255,150,150,.9)';
          c.fillText('Wq ' + (isFinite(r.wq) ? r.wq.toFixed(0)+'s' : '∞'), x+cw/2, y0+64);
          c.textAlign = 'left';
        });
        const bx = x0, by = MH*0.63, bw = x1-x0, bh = MH*0.10;
        const rho = rows[Math.max(0, st.pick)].rho;
        c.fillStyle = 'rgba(18,24,34,.9)'; c.fillRect(bx, by, bw, bh);
        c.fillStyle = rho>=1 ? 'rgba(255,120,120,.6)' : 'rgba(127,211,255,.5)';
        c.fillRect(bx, by, bw*Math.min(1, rho), bh);
        c.strokeStyle = 'rgba(120,150,185,.32)'; c.lineWidth = 1; c.strokeRect(bx, by, bw, bh);
        c.fillStyle = 'rgba(200,214,232,.85)'; c.font = '10px sans-serif';
        c.fillText('窗口占用率', bx+6, by+bh/2+4);
        const qn = isFinite(rho) ? Math.min(8, Math.round(rho*8)) : 8;
        for (let k=0;k<8;k++){
          const cx = MW*(0.14 + k*0.10), cy = MH*0.83;
          const live = k < qn;
          const bob = live ? Math.sin((t||0)/420 + k*0.9)*2.4 : 0;
          c.beginPath(); c.arc(cx, cy+bob, 4.2, 0, 6.283);
          c.fillStyle = live ? 'rgba(226,240,252,.92)' : 'rgba(120,150,185,.20)';
          c.fill();
        }
        c.fillStyle = 'rgba(160,180,200,.66)'; c.font = '11px sans-serif';
        c.fillText(st.msg, MW*0.06, MH*0.945);
        if (st.flash !== 0){
          c.fillStyle = st.flash>0?'rgba(126,224,168,.10)':'rgba(255,110,110,.14)';
          c.fillRect(0,0,MW,MH); st.flash *= .9; if (Math.abs(st.flash)<.02) st.flash = 0;
        }
      };
    }
  }
