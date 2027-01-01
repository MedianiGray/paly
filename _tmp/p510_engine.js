
  /* 配线：左边一排端子带编号，右边一排只有颜色；按同色接上，接错三次断线 */
  wire: {
    start(nd){
      const colors = ['#7fd3ff','#ffd76e','#7ee0a8','#ff9fb0'];
      const st = { perm:[2,0,3,1], donePair:[false,false,false,false], sel:-1, wrong:0, done:false, flash:0 };
      mini.state = st;
      $('miniScore').textContent = '0 / 4';
      $('miniFoot').textContent = '先点左边一只端子，再点右边同色的那只。接错三次就断线。';
      const LX=.26, RX=.74, TY=.24, GY=.17;
      const hit=(px,py)=>{
        for (let i=0;i<4;i++){
          const y = TY + i*GY;
          if (Math.hypot((px-LX)*1.55, py-y) < .085) return {side:'L', i};
          if (Math.hypot((px-RX)*1.55, py-y) < .085) return {side:'R', i};
        }
        return null;
      };
      mcv.onclick = e=>{
        if (st.done) return;
        const r = mcv.getBoundingClientRect();
        const px=(e.clientX-r.left)/r.width, py=(e.clientY-r.top)/r.height;
        const h = hit(px,py); if (!h) return;
        if (h.side === 'L'){ if (st.donePair[h.i]) return; st.sel = h.i; st.flash = .35; return; }
        if (st.sel < 0) return;
        if (st.perm[h.i] === st.sel && !st.donePair[h.i]){
          st.donePair[h.i] = true; st.sel = -1; st.flash = 1;
          const n = st.donePair.filter(Boolean).length;
          $('miniScore').textContent = n + ' / 4';
          if (n >= 4){ st.done = true; setTimeout(()=>miniEnd(true), 320); }
        } else {
          st.wrong++; st.flash = -1;
          $('miniScore').textContent = '断线 ' + st.wrong + ' / 3';
          if (st.wrong >= 3){ st.done = true; setTimeout(()=>miniEnd(false), 380); }
        }
      };
      mini.draw = ()=>{
        const c = mctx; c.clearRect(0,0,MW,MH);
        c.fillStyle = '#070a10'; c.fillRect(0,0,MW,MH);
        const bw = Math.min(MW*.34, 120);
        // 接线板两排底座
        c.fillStyle = 'rgba(120,140,170,.10)';
        c.fillRect(MW*LX-bw/2, TY*MH-GY*MH*.62, bw, GY*MH*3.3);
        c.fillRect(MW*RX-bw/2, TY*MH-GY*MH*.62, bw, GY*MH*3.3);
        // 已接上的线
        for (let j=0;j<4;j++){
          if (!st.donePair[st.perm[j]]) continue;
          const i = st.perm[j];
          c.strokeStyle = colors[i]; c.lineWidth = 2.4; c.globalAlpha = .85;
          c.beginPath();
          c.moveTo(MW*LX, MH*(TY+i*GY)); c.lineTo(MW*RX, MH*(TY+j*GY)); c.stroke();
          c.globalAlpha = 1;
        }
        // 端子
        for (let i=0;i<4;i++){
          const y = MH*(TY+i*GY);
          const lit = st.donePair[i];
          c.beginPath(); c.arc(MW*LX, y, lit?7:6, 0, 6.28);
          c.fillStyle = colors[i]; c.globalAlpha = lit?1:.55; c.fill(); c.globalAlpha = 1;
          if (st.sel === i){ c.strokeStyle='#fff'; c.lineWidth=2; c.beginPath(); c.arc(MW*LX,y,11,0,6.28); c.stroke(); }
          c.fillStyle='rgba(210,226,240,.75)'; c.font='11px sans-serif';
          c.fillText('0'+(i+1), MW*LX-34, y+4);
          // 右边：只有颜色，没有编号
          const jy = MH*(TY+i*GY);
          c.beginPath(); c.arc(MW*RX, jy, 6, 0, 6.28);
          c.fillStyle = colors[st.perm[i]]; c.globalAlpha = st.donePair[st.perm[i]]?1:.55; c.fill(); c.globalAlpha = 1;
        }
        c.fillStyle='rgba(160,180,200,.45)'; c.font='11px sans-serif';
        c.fillText('左：编号', MW*LX-34, MH*.14);
        c.fillText('右：颜色', MW*RX-26, MH*.14);
        if (st.flash !== 0){
          c.fillStyle = st.flash>0?'rgba(126,224,168,.10)':'rgba(255,110,110,.16)';
          c.fillRect(0,0,MW,MH); st.flash *= .9; if (Math.abs(st.flash)<.02) st.flash=0;
        }
      };
    }
  },

  /* 对账：五行账，只有一行的小计乘不上，点出那一行 */
  ledger: {
    start(nd){
      const rows = [
        { k:'输液器', n:12, p:35, s:420 },
        { k:'碘伏',   n:8,  p:26, s:208 },
        { k:'胶布',   n:20, p:9,  s:180 },
        { k:'注射器', n:15, p:14, s:200 },
        { k:'棉签',   n:30, p:6,  s:180 }
      ];
      const bad = 3;
      const st = { rows, bad, wrong:0, done:false, flash:0 };
      mini.state = st;
      $('miniScore').textContent = '';
      $('miniFoot').textContent = '数量 × 单价 应当等于小计。点出对不上的那一行，错两次就收账。';
      const yOf = i => MH*.30 + i*(MH*.12);
      mcv.onclick = e=>{
        if (st.done) return;
        const r = mcv.getBoundingClientRect();
        const py = (e.clientY-r.top)/r.height;
        const i = Math.round((py - .30)/.12);
        if (i < 0 || i > 4) return;
        if (i === st.bad){ st.done = true; st.flash = 1; $('miniScore').textContent = '账对上了'; setTimeout(()=>miniEnd(true), 380); }
        else {
          st.wrong++; st.flash = -1; $('miniScore').textContent = '这一行乘得上';
          if (st.wrong >= 2){ st.done = true; setTimeout(()=>miniEnd(false), 380); }
        }
      };
      mini.draw = ()=>{
        const c = mctx; c.clearRect(0,0,MW,MH);
        c.fillStyle = '#0a0b09'; c.fillRect(0,0,MW,MH);
        c.fillStyle = 'rgba(190,200,175,.10)';
        c.fillRect(MW*.06, MH*.20, MW*.88, MH*.66);
        c.fillStyle = 'rgba(214,224,190,.85)'; c.font = 'bold 12px sans-serif';
        c.fillText('摘要', MW*.09, MH*.24); c.fillText('数量', MW*.40, MH*.24);
        c.fillText('单价', MW*.56, MH*.24); c.fillText('小计', MW*.72, MH*.24);
        st.rows.forEach((r,i)=>{
          const y = yOf(i);
          c.strokeStyle = 'rgba(200,210,180,.18)'; c.lineWidth = 1;
          c.beginPath(); c.moveTo(MW*.06, y-MH*.045); c.lineTo(MW*.94, y-MH*.045); c.stroke();
          c.fillStyle = 'rgba(226,232,208,.88)'; c.font = '13px sans-serif';
          c.fillText(r.k, MW*.09, y);
          c.fillText(String(r.n), MW*.40, y);
          c.fillText(String(r.p), MW*.56, y);
          c.fillText(String(r.s), MW*.72, y);
        });
        c.fillStyle = 'rgba(150,165,140,.6)'; c.font = '11px sans-serif';
        c.fillText('本月耗材结算 · 共五行', MW*.09, MH*.88);
        if (st.flash !== 0){
          c.fillStyle = st.flash>0?'rgba(126,224,168,.10)':'rgba(255,110,110,.16)';
          c.fillRect(0,0,MW,MH); st.flash *= .9; if (Math.abs(st.flash)<.02) st.flash=0;
        }
      };
    }
  }
