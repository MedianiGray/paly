# -*- coding: utf-8 -*-
"""P5-25：向引擎 GAMES 里加两种新玩法——spectrum（比色三通道配平）与 busroute（线路复用排布），
并在正文里各挂一个 minigame 节点。只加不删，既有 8 种不动。"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
E = ROOT / 'src' / 'engine.template.html'
s = E.read_text(encoding='utf-8')

GAMES = r"""
  /* 比色：三通道各调一档，凑成比色卡上的标准色——差一格就配不平 */
  spectrum: {
    start(nd){
      const MAX = 7, TGT = [5,3,2], CL = ['#ff6b6b','#7ee0a8','#7fbfff'], NM = ['R','G','B'];
      const st = { cur:[3,3,3], tgt:TGT, budget:8, used:0, done:false, flash:0, max:MAX, cl:CL, nm:NM };
      mini.state = st;
      $('miniScore').textContent = '调节 0 / 8';
      $('miniFoot').textContent = '点柱子上的任意高度，把那条通道设到该档；三根都对上比色卡（R5 · G3 · B2）才算配平。';
      st.lvlAt = y => Math.max(0, Math.min(MAX, Math.round((1 - y/(MH*0.70)) * MAX)));
      st.hit = (x,y)=>{
        if (st.done) return;
        const i = x < MW/3 ? 0 : (x < MW*2/3 ? 1 : 2);
        const lv = st.lvlAt(y);
        if (st.cur[i] === lv) return;                 // 没改动不记一次
        st.cur[i] = lv; st.used++;
        $('miniScore').textContent = '调节 ' + st.used + ' / ' + st.budget;
        if (st.cur.every((v,k)=>v===st.tgt[k])){
          st.done = true; st.flash = 1; setTimeout(()=>miniEnd(true), 320); return;
        }
        if (st.used >= st.budget){ st.done = true; st.flash = -1; setTimeout(()=>miniEnd(false), 380); }
      };
      mcv.onclick = e=>{ const r = mcv.getBoundingClientRect(); st.hit((e.clientX-r.left)/r.width*MW, (e.clientY-r.top)/r.height*MH); };
      mini.draw = (t)=>{
        const c = mctx; c.clearRect(0,0,MW,MH);
        c.fillStyle = '#07090d'; c.fillRect(0,0,MW,MH);
        const y0 = MH*0.20, y1 = MH*0.86, H = y1 - y0;
        c.fillStyle = 'rgba(214,226,240,.88)'; c.font = 'bold 13px sans-serif'; c.textAlign = 'left';
        c.fillText('比色卡：R5 · G3 · B2', MW*0.06, MH*0.115);
        for (let i=0;i<3;i++){
          const cx = MW*(i + 0.5)/3, w = MW*0.20;
          c.fillStyle = 'rgba(18,24,34,.92)'; c.fillRect(cx-w/2, y0, w, H);
          c.strokeStyle = 'rgba(120,150,185,.35)'; c.lineWidth = 1;
          c.strokeRect(cx-w/2, y0, w, H);
          const hh = H*st.cur[i]/st.max;
          c.globalAlpha = .72; c.fillStyle = st.cl[i];
          c.fillRect(cx-w/2, y1-hh, w, hh); c.globalAlpha = 1;
          const ty = y1 - H*st.tgt[i]/st.max;
          c.strokeStyle = 'rgba(240,250,255,.78)'; c.lineWidth = 1.4;
          c.beginPath(); c.moveTo(cx-w/2-5, ty); c.lineTo(cx+w/2+5, ty); c.stroke();
          c.textAlign = 'center';
          c.fillStyle = 'rgba(160,180,205,.78)'; c.font = '10px sans-serif';
          c.fillText('目标 ' + st.tgt[i], cx, y0-7);
          c.fillStyle = 'rgba(228,238,250,.92)'; c.font = 'bold 12px sans-serif';
          c.fillText(st.nm[i] + ' ' + st.cur[i], cx, y1+18);
          c.textAlign = 'left';
        }
        c.fillStyle = 'rgba(150,170,195,.62)'; c.font = '11px sans-serif';
        c.fillText('白线是标准色，色块是现在这一档；点色块换档。', MW*0.06, MH*0.955);
        if (st.flash !== 0){
          c.fillStyle = st.flash>0?'rgba(126,224,168,.12)':'rgba(255,110,110,.16)';
          c.fillRect(0,0,MW,MH); st.flash *= .9; if (Math.abs(st.flash)<.02) st.flash = 0;
        }
      };
    }
  },

  /* 线路复用：三趟巡检梯排进四个时段，同格不许两趟、相邻两趟至少隔一格 */
  busroute: {
    start(nd){
      const COLS = 4, RUNS = ['巡检梯 A','巡检梯 B','巡检梯 C'];
      const st = { cols:COLS, runs:RUNS, pick:[-1,-1,-1], next:0, wrong:0, done:false, flash:0, msg:'轮到 巡检梯 A' };
      mini.state = st;
      $('miniScore').textContent = '待排 3 趟';
      $('miniFoot').textContent = '按顺序点格子给 A、B、C 排时刻：同一格不能两趟；相邻两趟至少隔一格。排错三次交班。';
      st.okp = p => p[0]!==p[1] && p[1]!==p[2] && p[0]!==p[2] &&
                     Math.abs(p[0]-p[1])>=2 && Math.abs(p[1]-p[2])>=2;
      st.hit = (row, col)=>{
        if (st.done) return;
        if (row !== st.next){ st.flash = -.6; st.msg = '按顺序排：先轮到 ' + st.runs[st.next]; return; }
        st.pick[row] = col; st.next++; st.flash = .4;
        if (st.next < 3){
          st.msg = '轮到 ' + st.runs[st.next];
          $('miniScore').textContent = '已排 ' + st.next + ' / 3';
          return;
        }
        if (st.okp(st.pick)){
          st.done = true; st.flash = 1; $('miniScore').textContent = '三趟不撞';
          setTimeout(()=>miniEnd(true), 360);
        } else {
          st.wrong++; st.pick = [-1,-1,-1]; st.next = 0;
          st.msg = '撞了，重排：从 A 开始';
          $('miniScore').textContent = '撞了 · 退 ' + st.wrong + ' / 3';
          if (st.wrong >= 3){ st.done = true; st.flash = -1; setTimeout(()=>miniEnd(false), 420); }
        }
      };
      mcv.onclick = e=>{
        const r = mcv.getBoundingClientRect();
        const x = (e.clientX-r.left)/r.width*MW, y = (e.clientY-r.top)/r.height*MH;
        const gx0 = MW*0.30, gx1 = MW*0.94, gy0 = MH*0.26, gy1 = MH*0.80;
        if (x < gx0 || x > gx1 || y < gy0 || y > gy1) return;
        const col = Math.min(COLS-1, Math.floor((x-gx0)/((gx1-gx0)/COLS)));
        const row = Math.min(2, Math.floor((y-gy0)/((gy1-gy0)/3)));
        st.hit(row, col);
      };
      mini.draw = (t)=>{
        const c = mctx; c.clearRect(0,0,MW,MH);
        c.fillStyle = '#080a0e'; c.fillRect(0,0,MW,MH);
        const gx0 = MW*0.30, gx1 = MW*0.94, gy0 = MH*0.26, gy1 = MH*0.80;
        const cw = (gx1-gx0)/st.cols, rh = (gy1-gy0)/3;
        c.fillStyle = 'rgba(214,226,240,.9)'; c.font = 'bold 13px sans-serif';
        c.fillText('巡检梯排班 · 四个时段', MW*0.05, MH*0.13);
        c.font = '11px sans-serif'; c.textAlign = 'center';
        for (let i=0;i<st.cols;i++){
          c.fillStyle = 'rgba(170,190,210,.75)';
          c.fillText('时段 ' + (i+1), gx0 + cw*(i+0.5), gy0-9);
        }
        c.textAlign = 'left';
        for (let r0=0;r0<3;r0++){
          c.fillStyle = r0===st.next ? 'rgba(127,211,255,.95)' : 'rgba(170,190,210,.7)';
          c.font = '11px sans-serif';
          c.fillText(st.runs[r0], MW*0.05, gy0 + rh*(r0+0.5) + 4);
        }
        for (let r0=0;r0<3;r0++) for (let i=0;i<st.cols;i++){
          const x = gx0 + cw*i, y = gy0 + rh*r0;
          const on = st.pick[r0] === i;
          c.fillStyle = on ? 'rgba(127,211,255,.24)' : 'rgba(18,24,34,.9)';
          c.fillRect(x+1.5, y+1.5, cw-3, rh-3);
          c.strokeStyle = on ? 'rgba(127,211,255,.85)' : 'rgba(120,150,185,.30)';
          c.lineWidth = on ? 1.6 : 1;
          c.strokeRect(x+1.5, y+1.5, cw-3, rh-3);
          if (on){
            c.fillStyle = 'rgba(226,240,252,.95)'; c.font = 'bold 12px sans-serif'; c.textAlign='center';
            c.fillText(['A','B','C'][r0], x+cw/2, y+rh/2+4); c.textAlign='left';
          }
        }
        c.fillStyle = 'rgba(150,170,195,.62)'; c.font = '11px sans-serif';
        c.fillText(st.msg, MW*0.05, MH*0.885);
        c.fillText('同格不许两趟 · 相邻两趟至少隔一格', MW*0.05, MH*0.935);
        if (st.flash !== 0){
          c.fillStyle = st.flash>0?'rgba(126,224,168,.10)':'rgba(255,110,110,.14)';
          c.fillRect(0,0,MW,MH); st.flash *= .92; if (Math.abs(st.flash)<.02) st.flash = 0;
        }
      };
    }
  }
"""

ANCHOR = "\n};\n\n/* ============================================================\n   标题 / 菜单 / 图鉴"
assert s.count(ANCHOR) == 1, s.count(ANCHOR)
s = s.replace(ANCHOR, GAMES + ANCHOR)
E.write_text(s, encoding='utf-8')

# ---- 正文：两处各挂一个 minigame 节点（只改前驱 n）----
P1 = ROOT / 'src' / 'story.part1.json'
d = json.loads(P1.read_text(encoding='utf-8'))
N = d['nodes']
N['c4s'] = {
  "ch": "第一章 · 雪色救赎", "bg": "med", "sp": "旁白", "type": "minigame", "game": "spectrum", "c": "bailing",
  "title": "比色",
  "t": "同步过了以后，她没让你起来，转身从柜子最上层抽出一张比色卡，角上用铅笔写着三个数：R5、G3、B2。\n"
       "「三支采样管的颜色要跟这张卡对上。」她把管子插进架子里，拧亮台灯，「单看一支都像对，三支一起看才知道偏在哪条通道。」\n"
       "灯靠得太近，颜色会发白；她用手掌挡了半边灯，另一只手把架子转了个角度。\n"
       "「配平了才敢标浓度。」她说，「标错了，报告就白做。」",
  "win": {"bailing": {"trust": 1}, "flags": ["spectrumOk"]},
  "lose": {"bailing": {"guard": 1}, "flags": ["spectrumBad"]},
  "n": "cx1",
  "obs": "一张卡三个数、三支管拧在同一盏灯下、手挡半边光——比色比的不是眼力，是三通道里哪一条先偏。"
}
N['pws'] = {
  "ch": "序章 · 密钥觉醒", "bg": "city", "sp": "旁白", "type": "minigame", "game": "busroute",
  "title": "三部巡检梯",
  "t": "值班表上贴着一张运行图：三部巡检梯，四个时段。今晚两趟报修，只剩三趟跑，可时段还是四个。\n"
       "规程只有两条：同一个时段不许两条梯子并排停在同一井里；前一趟上来、后一趟才准下，两趟之间至少隔一格。\n"
       "调度台的老式电话响了一声就断，你拿起听筒，里头只有电流声。墙上的钟走到四点二十一。",
  "win": {"flags": ["busOk"]},
  "lose": {"flags": ["busBad"]},
  "n": "qwake",
  "obs": "四格时段、三条梯子、两条不许——电梯这行最老的规矩：同一口井，同一刻只容得下一台。"
}
assert N['c4'].get('n') == 'cx1'
N['c4']['n'] = 'c4s'
assert N['p_wake'].get('n') == 'qwake'
N['p_wake']['n'] = 'pws'
P1.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
print('两种小游戏已入引擎；正文挂 c4s / pws')
