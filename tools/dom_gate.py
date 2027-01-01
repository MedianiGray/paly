#!/usr/bin/env python3
# CHECK v1.0 · 第 1 条后半句的机器版：把 B1 的手工验法收成逐页可复跑。
#
# 为什么要有它：静态扫描能看出"源码里有 countdown / 仪式 / 发牌字样"，看不出
# "点下开始之后，操作是不是真的被挡住"。后者只能在真 DOM 里点一下。
#
# 三态，不给假两态：
#   PASS    —— 点到一段 mode='rite' 的窗，窗长 ≥10 个采样（≥400ms），窗内 x / y / timeUsed 同时冻结
#   FAIL    —— 页面有自己的状态出口，但 mode 集合里根本没有 'rite'：这一页没有独立的仪式期状态
#   UNKNOWN —— 有 ready / boot 这类起跑前状态，但字段名与 ascent 不同（x 读出 NaN 等），
#              判不了窗内冻不冻；宁可报 UNKNOWN，也不拿别的页的字段名硬套
#   SKIP    —— 没有 window.__state()，无从取样
#
# 用法：
#   python3 tools/dom_gate.py                    跑全部 games/*.html
#   python3 tools/dom_gate.py --only ascent,tower
#   python3 tools/dom_gate.py --json out.json
#   python3 tools/dom_gate.py --broken ascent    对指定页做一次破坏注入，确认判据会红（跑完自动复原）
import argparse
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOT = os.environ.get('SHOT_PY', os.path.expanduser(
    '~/.doubao/agent_mode/workspace/.skills/html/scripts/shot.py'))

PROBE = r"""
(async function(){
 var sleep=ms=>new Promise(r=>setTimeout(r,ms));
 var S=window.__state, out={page:location.pathname.split('/').pop(), modes:[], samples:0};
 if(!S){out.state='SKIP';out.why='无 window.__state()';return JSON.stringify(out)}
 var btn=document.querySelector('#btnGo,#btnStart,#startBtn,#btn-again,#btn-start');
 if(!btn){var bs=[].slice.call(document.querySelectorAll('button'));
   btn=bs.find(function(b){return /开始|出发|启程|开局|Play|Start/i.test(b.textContent||'')})}
 if(btn){out.via=btn.id||(btn.textContent||'').trim().slice(0,8);btn.click()}else{out.via='(无开始键)'}
 var a=null,b=null,rite=0,seq=[],xs=[],ts=[];
 for(var i=0;i<60;i++){
   var st=S(); out.samples++;
   if(st){
     seq.push(st.mode);
     if(typeof st.x==='number'&&!isNaN(st.x))xs.push(st.x);
     if(typeof st.timeUsed==='number')ts.push(st.timeUsed);
     if(st.mode==='rite'){
       rite++;
       if(!a){a={x:st.x,y:st.y,t:st.timeUsed};
         for(var k=0;k<5;k++){
           window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',code:'Space',keyCode:32,which:32,bubbles:true}));
           await sleep(16);
           window.dispatchEvent(new KeyboardEvent('keyup',{key:' ',code:'Space',keyCode:32,which:32,bubbles:true}));
         }
         var s2=S(); b={x:s2.x,y:s2.y,t:s2.timeUsed};
       }
     }
   }
   await sleep(40);
 }
 out.modes=Array.from(new Set(seq));
 out.rite_samples=rite;
 out.frozen=(a&&b)?{x:a.x===b.x,y:a.y===b.y,t:a.t===b.t}:null;
 out.all_still=(xs.length>1&&ts.length>1)?(xs.every(function(v){return v===xs[0]})&&ts.every(function(v){return v===ts[0]})):null;
 out.final=S();
 return JSON.stringify(out);
})()
"""


def probe(page, js_file):
    r = subprocess.run([sys.executable, SHOT, page, '--eval-file', js_file],
                       cwd=ROOT, capture_output=True, text=True, timeout=180)
    m = re.search(r'eval: (\{.*\})', r.stdout + r.stderr, re.S)
    if not m:
        return {'state': 'ERROR', 'why': '探针无返回', 'raw': (r.stdout + r.stderr)[-300:]}
    try:
        return json.loads(json.loads(m.group(1))['result'])
    except Exception as e:
        return {'state': 'ERROR', 'why': '结果解析失败：%s' % e}


def judge(d):
    if d.get('state') in ('SKIP', 'ERROR'):
        return d.get('state'), d.get('why', '')
    modes = d.get('modes') or []
    fr = d.get('frozen')
    if (d.get('rite_samples') or 0) >= 10 and fr and fr.get('x') and fr.get('y') and fr.get('t'):
        return 'PASS', 'rite 窗 %d 采样（≈%dms），窗内 x/y/timeUsed 三项冻结' % (
            d['rite_samples'], d['rite_samples'] * 40)
    if (d.get('rite_samples') or 0) > 0:
        # 出现过仪式期，但不够长或窗内没冻住 —— 这是真达标失败，不是"判不了"。
        # 把保护强度调到 1ms 就会落到这一支：见过 rite、窗却只有一帧、窗内 y/timeUsed 已经在动。
        return 'FAIL', '仪式期太短或窗内没冻住：rite=%s 采样 frozen=%s（要 ≥10 采样且 x/y/timeUsed 全冻）' % (
            d.get('rite_samples'), fr)
    if 'rite' not in modes:
        return 'FAIL', '点到开始后 mode 直接进入 %s，没有独立的仪式期状态（本页未实现“信号前不可操作”）' % (
            '/'.join(modes[:4]) or '?')
    return 'UNKNOWN', '字段名不匹配，判不了窗内冻不冻（modes=%s）' % ('/'.join(modes[:4]) or '?')


def run(pages, js_file):
    rows = []
    for p in pages:
        rel = os.path.relpath(p, ROOT)
        # 先静态看有没有状态出口：没有就不必起浏览器（47 页全起一次要十分钟，cron 跑不起）
        try:
            src = open(p, encoding='utf-8').read()
        except OSError:
            src = ''
        if '__state' not in src:
            rows.append({'page': rel, 'state': 'SKIP', 'why': '源码里没有 window.__state()，取样无从下手',
                         'modes': None, 'rite_ms': 0, 'frozen': None, 'all_still': None, 'via': None})
            print('%-34s %-7s %s' % (rel, 'SKIP', '源码里没有 window.__state()，取样无从下手'))
            continue
        d = probe(rel, js_file)
        state, why = judge(d)
        rows.append({
            'page': rel,
            'state': state,
            'why': why,
            'modes': d.get('modes'),
            'rite_ms': (d.get('rite_samples') or 0) * 40,
            'frozen': d.get('frozen'),
            'all_still': d.get('all_still'),
            'via': d.get('via'),
        })
        print('%-34s %-7s %s' % (rel, state, why))
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='')
    ap.add_argument('--json', default='')
    ap.add_argument('--broken', default='', help='对指定页做破坏注入，验证判据会红')
    a = ap.parse_args()

    all_pages = sorted(glob.glob(os.path.join(ROOT, 'games', '*.html')))
    if a.only:
        keep = {x.strip() for x in a.only.split(',') if x.strip()}
        all_pages = [p for p in all_pages if os.path.basename(p).split('.')[0] in keep]

    fd, js_file = tempfile.mkstemp(suffix='.js')
    os.write(fd, PROBE.encode('utf-8'))
    os.close(fd)

    try:
        if a.broken:
            target = os.path.join(ROOT, 'games', a.broken if a.broken.endswith('.html') else a.broken + '.html')
            bak = target + '.bak'
            shutil.copy(target, bak)
            src = open(target, encoding='utf-8').read()
            n = 0
            for pat, rep in ((r'riteT\s*=\s*0\.9\s*;', 'riteT = 0.001;'),
                             (r'riteT\s*=\s*seq\.length\s*\*\s*0\.62\s*;', 'riteT = 0.001;'),
                             (r'RITE_MS\s*=\s*\d+\s*;', 'RITE_MS = 1;'),
                             (r'rite:\s*0\.9', 'rite: 0.001')):
                new, k = re.subn(pat, rep, src)
                if k:
                    src = new
                    n += k
                    break
            open(target, 'w', encoding='utf-8').write(src)
            print('注入：%s 中 %d 处仪式期时长被改短' % (os.path.basename(target), n))
            rows = run([target], js_file)
            shutil.copy(bak, target)
            os.remove(bak)
            print('已复原：%s' % os.path.basename(target))
            slipped = [r for r in rows if r['state'] == 'PASS']
            print('判据%s' % ('没红——破坏被放过，这条判据抓不住' if slipped
                             else '当场转红（%s），没被放过' % rows[0]['state']))
            return 0 if not slipped else 1

        rows = run(all_pages, js_file)
        cnt = {}
        for r in rows:
            cnt[r['state']] = cnt.get(r['state'], 0) + 1
        print('\n合计 %d 页：%s' % (len(rows), ' ｜ '.join('%s %d' % (k, v) for k, v in sorted(cnt.items()))))
        if a.json:
            json.dump(rows, open(a.json, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            print('已写 %s' % a.json)
    finally:
        os.remove(js_file)
    return 0


if __name__ == '__main__':
    sys.exit(main())
