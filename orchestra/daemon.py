#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""工坊 · 多 agent 协作台。

不是定时任务：定时任务只会"到点敲一下门"。这里是一个**常驻的活体**：
盘上有任务板，板上一列一列的活；每个活走过一条管线，管线里每一步由一个席位（agent）执行；
机器能干的活它自己干完、干完自动接下一件；只有"写作"这种要人/要模型判断的步骤，它开一张施工单交出去，
拿到回执再往前走；哪一步是身份/资金/登录这类只有本人能过的门，它停下挂到"待人"列，不硬闯。

它自己不需要有人喊"下一步"——板空了会从 `tools/next.json` 里自动生出下一件。

用法：
  python3 orchestra/daemon.py                 # 起服务（前台）
  python3 orchestra/daemon.py --port 8781     # 换端口
  python3 orchestra/daemon.py --once          # 只走一轮（给自检用，不起 HTTP）
  python3 orchestra/daemon.py --selftest      # 自检：起服务→投 ping 活→走完→断言状态与日志

HTTP：
  GET  /state              当前状态（板 + 当前步骤 + 日志尾）
  GET  /journal?n=100      逐条日志
  POST /task               {"type":"gate","title":"……"} 投一件活
  POST /pause | /resume
  POST /retry              {"job":"j…"} 把待复核的活塞回待办
  POST /cancel             {"job":"j…"}
"""
import argparse, json, os, pathlib, re, subprocess, sys, threading, time, urllib.parse, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = pathlib.Path(__file__).resolve().parent.parent
ORC = ROOT / 'orchestra'
STATE = ORC / 'state.json'
JOURNAL = ORC / 'journal.jsonl'
SNAP = ORC / 'snapshot.json'
OUTBOX, INBOX = ORC / 'outbox', ORC / 'inbox'
ROLES = json.loads((ORC / 'roles.json').read_text(encoding='utf-8'))['seats']
PIPES = json.loads((ORC / 'pipelines.json').read_text(encoding='utf-8'))['pipelines']
TZ_NOW = lambda: time.strftime('%Y-%m-%dT%H:%M:%S', time.localtime())

def tick_of(job):
    """活身上的棒号：params.tick 是正身，老记录可能只在标题里带。"""
    return str((job.get('params') or {}).get('tick') or job.get('tick') or '')


HUMAN_GATES = ['Permission denied (publickey)', 'Authentication failed', 'git@github.com: Permission denied',
               'fatal: could not read Username', '请输入验证码', 'no such identity',
               '需要作者席', '需要另一条管线']


def now():
    return time.strftime('%H:%M:%S')


class Workshop:
    def __init__(self, auto_fill=True, sandbox=False):
        self.auto = auto_fill
        # 沙箱：自检绝不碰生产状态（上一版自检把 state.json 清空过，把等待中的活弄丢了）
        self.sandbox = sandbox
        if sandbox:
            global STATE, JOURNAL, SNAP, OUTBOX, INBOX
            SB = ORC / '_selftest'
            SB.mkdir(parents=True, exist_ok=True)
            STATE, JOURNAL, SNAP = SB / 'state.json', SB / 'journal.jsonl', SB / 'snapshot.json'
            OUTBOX, INBOX = SB / 'outbox', SB / 'inbox'
            OUTBOX.mkdir(exist_ok=True); INBOX.mkdir(exist_ok=True)
            for f in (STATE, JOURNAL, SNAP):
                if f.exists(): f.unlink()
        self.lock = threading.RLock()
        self.state = self._load()
        self.seq = self.state.get('seq', 0)

    # ── 持久化 ─────────────────────────────────────────────
    def _load(self):
        if STATE.exists():
            try:
                return json.loads(STATE.read_text(encoding='utf-8'))
            except Exception:
                pass
        return {'status': 'running', 'paused_reason': '', 'current': None, 'seq': 0,
                'board': {'todo': [], 'doing': [], 'waiting': [], 'review': [], 'done': [], 'blocked': []},
                'journal': [], 'updated': now(), 'started': TZ_NOW()}

    def save(self):
        with self.lock:
            self.state['updated'] = now()
            self.state['seq'] = self.seq
            self.state['journal'] = self.state['journal'][-300:]
            STATE.write_text(json.dumps(self.state, ensure_ascii=False, indent=1), encoding='utf-8')
            snap = {'updated': now(), 'status': self.state['status'], 'current': self.state['current'],
                    'board': self.state['board'], 'journal': self.state['journal'][-40:],
                    'seats': ROLES, 'counts': {k: len(v) for k, v in self.state['board'].items()}}
            SNAP.write_text(json.dumps(snap, ensure_ascii=False, indent=1), encoding='utf-8')

    def log(self, job, role, kind, text, code=None):
        rec = {'at': now(), 'job': job, 'role': role, 'kind': kind, 'code': code, 'text': text[:1500]}
        with self.lock:
            self.state['journal'].append(rec)
        with JOURNAL.open('a', encoding='utf-8') as f:
            f.write(json.dumps(rec, ensure_ascii=False) + '\n')

    # ── 板 ────────────────────────────────────────────────
    def new_job(self, jtype, title=None, params=None):
        # 每投一件活都重读一次管线表：改了 pipelines.json 不用重启服务，也别让老步骤黏在新活上
        try:
            fresh = json.loads((ORC / 'pipelines.json').read_text(encoding='utf-8'))['pipelines']
        except Exception:
            fresh = PIPES
        pipe = fresh.get(jtype)
        if not pipe:
            return {'error': f'没有这种活：{jtype}'}
        with self.lock:
            self.seq += 1
            jid = f"j{self.seq:03d}"
            params = params or {}
            # expand 活一定带 tick：不带就会让 _auto_fill 的「这一棒已在板」判不出来，同一棒被立两回
            if jtype == 'expand' and not params.get('tick') and title:
                m = re.match(r'\s*(P[0-9]+-[0-9]+)', title)
                if m:
                    params = dict(params, tick=m.group(1))
            job = {'id': jid, 'type': jtype, 'title': title or pipe['title'], 'params': params,
                   'cursor': 0, 'attempts': 0, 'status': 'todo', 'created': now(),
                   'steps': pipe['steps'], 'artifacts': [], 'note': ''}
            self.state['board']['todo'].append(job)
            self.log(jid, '—', 'task', f"投活：{job['title']}（管线 {jtype}，{len(pipe['steps'])} 步）")
        self.save()
        return job

    def _col(self, status):
        return {'todo': 'todo', 'doing': 'doing', 'waiting': 'waiting', 'review': 'review',
                'done': 'done', 'blocked': 'blocked'}[status]

    def _move(self, job, status):
        with self.lock:
            for k, v in self.state['board'].items():
                v[:] = [j for j in v if j['id'] != job['id']]
            job['status'] = status
            self.state['board'][self._col(status)].append(job)

    # ── 管线走一步 ─────────────────────────────────────────
    def tick(self):
        with self.lock:
            if self.state['status'] != 'running':
                return 'paused'
        job = self.state['current']
        if not job:
            job = self._pick()
            if not job:
                w = self._pick_waiting()
                if w:
                    with self.lock:
                        self.state['current'] = w
                    self._move(w, 'doing')
                    self.log(w['id'], '—', 'start', f"接回：{w['title']}（回执到了）")
                    self.save()
                    return self._poll_receipt(w)
            if not job:
                self._auto_fill()
                job = self._pick()
                if not job:
                    return 'empty'
            with self.lock:
                self.state['current'] = job
            self._move(job, 'doing')
            self.log(job['id'], '—', 'start', f"开工：{job['title']}")
            self.save()
            return 'started'

        if job['status'] == 'waiting':
            return self._poll_receipt(job)

        i = job['cursor']
        if i >= len(job['steps']):
            self._finish(job)
            return 'done'
        step = job['steps'][i]
        role = step['role']
        kind = step['kind']

        if kind == 'delegate':
            self._delegate(job, i, step)
            return 'delegated'

        if kind == 'run':
            cmd = step['cmd']
            self.log(job['id'], role, 'run', f"$ {cmd}")
            self._tick, self._job = tick_of(job), job.get('id') or ''
            code, out, err = self._sh(cmd)
            ok = self._judge(step, code, out, err)
            self.log(job['id'], role, 'out' if ok else 'fail',
                     (out.strip().splitlines()[-1] if out.strip() else err.strip().splitlines()[-1] if err.strip() else f'退出码 {code}'), code)
            if ok:
                with self.lock:
                    job['cursor'] = i + 1
                    job['attempts'] = 0
                self.save()
                return 'step ok'
            if step.get('optional'):
                self.log(job['id'], role, 'skip', f"可选步失败，记账不拦车：{step.get('cmd','')[:60]}")
                with self.lock:
                    job['cursor'] = i + 1
                self.save()
                return 'optional fail'
            need = [h for h in HUMAN_GATES if h.lower() in (err + out).lower()]
            if need:
                job['note'] = f"卡在只有本人能过的门：{need[0]}"
                ask = re.search(r'council[/\\]ask[/\\]\S+?\.md', (out or '') + (err or ''))
                if ask:       # 会已经把这棒差什么算成一张填空表，卡片直接给路径，别让人再去翻报告
                    job['ask'] = ask.group(0)
                    job['note'] += f"｜填空表：{job['ask']}"
                self.log(job['id'], role, 'human', job['note'])
                with self.lock:
                    self.state['current'] = None
                self._move(job, 'blocked')
                self.save()
                return 'human'
            if job['attempts'] < int(step.get('retry', 0)):
                with self.lock:
                    job['attempts'] += 1
                self.log(job['id'], role, 'retry', f"重试第 {job['attempts']} 次：{step.get('cmd','')[:60]}")
                self.save()
                return 'retry'
            first = ([x for x in ((out or '') + (err or '')).splitlines() if x.strip()] or [''])[-1][:120]
            job['note'] = f"第 {i+1} 步「{role}」没过：{step.get('expect','exit0')}｜原话：{first}"
            with self.lock:
                self.state['current'] = None
            self._move(job, 'review')
            self.save()
            return 'review'
        return 'unknown step'

    def _judge(self, step, code, out, err):
        exp = step.get('expect', 'exit0')
        if exp == 'exit0':
            return code == 0
        return exp in out or exp in err

    def _sh(self, cmd, timeout=900):
        t0 = time.time()
        try:
            env = dict(os.environ, ORC_TICK=str(getattr(self, '_tick', '') or ''), ORC_JOB=str(getattr(self, '_job', '') or ''))
            r = subprocess.run(cmd, cwd=str(ROOT), shell=True, capture_output=True, text=True, timeout=timeout, env=env)
            return r.returncode, r.stdout, r.stderr
        except subprocess.TimeoutExpired:
            return 124, '', f'超时 {timeout}s'
        finally:
            pass

    # ── 交接：交出去、收回执 ────────────────────────────────
    def _delegate(self, job, i, step):
        OUTBOX.mkdir(parents=True, exist_ok=True)
        INBOX.mkdir(parents=True, exist_ok=True)
        f = OUTBOX / f"{job['id']}-{i+1}.md"
        brief = step.get('brief', '')
        ctx = self._context(job)
        f.write_text(
            f"# 施工单 · {job['id']} 第 {i+1} 步 · {step['role']}\n\n"
            f"**活**：{job['title']}\n\n**要求**：{brief}\n\n## 现场（自动抓的，别背旧账）\n\n{ctx}\n\n"
            f"## 回执\n\n写完后在 `orchestra/inbox/{job['id']}-{i+1}.json` 放一行：\n\n"
            f'```json\n{{"ok": true, "note": "改了哪几个节点 / 字数 / verify 结论"}}\n```\n\n'
            f"回执一落地，工坊自动往下走（闸门会自己跑 verify）。失败就写 ok:false 并说清卡在哪。\n",
            encoding='utf-8')
        self.log(job['id'], step['role'], 'delegate', f"交出去了：orchestra/outbox/{f.name}")
        with self.lock:
            job['status'] = 'waiting'
            job['note'] = f"待产出：orchestra/outbox/{f.name}"
            self.state['current'] = None
        self._move(job, 'waiting')
        job['artifacts'] = list(set(job['artifacts'] + [f"orchestra/outbox/{f.name}"]))
        self.save()

    def _poll_receipt(self, job):
        i = job['cursor']
        r = INBOX / f"{job['id']}-{i+1}.json"
        if not r.exists():
            return 'waiting'
        try:
            data = json.loads(r.read_text(encoding='utf-8'))
        except Exception:
            return 'waiting'
        if data.get('ok'):
            self.log(job['id'], job['steps'][i]['role'], 'receipt', f"回执到了：{data.get('note','')}")
            with self.lock:
                job['cursor'] = i + 1
                job['status'] = 'doing'
                self.state['current'] = job
            self._move(job, 'doing')
            self.save()
            return 'resumed'
        job['note'] = f"执笔回报失败：{data.get('note','')}"
        self.log(job['id'], job['steps'][i]['role'], 'fail', job['note'])
        with self.lock:
            self.state['current'] = None
        self._move(job, 'review')
        self.save()
        return 'receipt fail'

    def _context(self, job):
        """给施工单附现场：水位、当前一棒、会决议。全从文件抓，不凭记忆。"""
        out = []
        try:
            d = json.loads((ROOT / 'tools' / 'next.json').read_text(encoding='utf-8'))
            cur = next((x for x in d['items'] if not x.get('closed')), None)
            if cur:
                out.append(f"- 当前一棒 `{cur['id']}` {cur['title']}，判赢：{cur['done']}")
                c = cur.get('council')
                if c:
                    out.append(f"- 会决议（{c['meeting']}，均分 {c['avg']} → {c['verdict']}）：尺子「{c['ruler']}」")
                    for b in c['beats']:
                        out.append(f"  - `{b['id']}` 插在 `{b['after']}` 后 · {b['budget']} 字 · {b.get('what','')}")
                    for x in c.get('constraints') or []:
                        out.append(f"  - 约束：{x}")
        except Exception as e:
            out.append(f"- （读 next.json 失败：{e}）")
        try:
            rep = (ROOT / 'tools' / 'verify-report.md').read_text(encoding='utf-8').splitlines()
            rows = [l for l in rep if l.startswith('|') and re.search(r'序章|第.章|终章|结局|回廊|合计', l)]
            out.append('\n**verify 口径水位**\n')
            out += rows
        except Exception:
            pass
        return '\n'.join(out)

    def _finish(self, job):
        self.log(job['id'], '—', 'done', f"收工：{job['title']}")
        job['note'] = '已完成：管线全部走完'
        with self.lock:
            self.state['current'] = None
        self._move(job, 'done')
        with self.lock:
            self.state['board']['done'] = self.state['board']['done'][-20:]
        self.save()

    def _pick(self):
        with self.lock:
            t = self.state['board']['todo']
            if not t:
                return None
            job = t.pop(0)
        return job

    def _pick_waiting(self):
        """等待中的活，回执一到就自己接回来。修的是本轮的洞：等待中的活不在 current，
        主循环只认 current，于是回执落地没人捡。"""
        with self.lock:
            w = list(self.state['board']['waiting'])
        for job in w:
            if (INBOX / f"{job['id']}-{job['cursor']+1}.json").exists():
                return job
        return None

    def _auto_fill(self):
        """板空了就自己生一件：从 tools/next.json 取第一个没完的棒，开一张 expand。"""
        if not self.auto:
            return
        try:
            d = json.loads((ROOT / 'tools' / 'next.json').read_text(encoding='utf-8'))
        except Exception:
            return
        cur = next((x for x in d['items'] if not x.get('closed')), None)
        if not cur:
            return
        active = {j.get('params', {}).get('tick') for j in
                  sum([v for v in self.state['board'].values()], [])}
        if cur['id'] in active:
            return
        # 按判赢口径选管线：节点/字数走 expand，事件池走 world；两种都不是就记一条原因停住，不开空头活。
        done_txt = cur.get('done', '')
        if re.search(r'节点\s*≥\s*\d+|正文\s*≥\s*\d+', done_txt):
            jtype = 'expand'
        elif re.search(r'≥\s*\d+\s*条|事件池|事件', done_txt):
            jtype = 'world'
        else:
            if not any(x.get('text', '').startswith(f"立不了：{cur['id']}") for x in self.state.get('journal', [])[-30:]):
                self.log('—', '策划', 'skip', f"立不了：{cur['id']} 的判赢口径两种管线都接不住（{done_txt}）")
                self.save()
            return
        self.log('—', '策划', 'auto', f"板空了，自己立活：{cur['id']} {cur['title']}（管线 {jtype}）")
        self.new_job(jtype, f"{cur['id']} · {cur['title']}", {'tick': cur['id']})

    # ── 人手上的三个动作 ────────────────────────────────────
    def pause(self, why='本人按下暂停'):
        with self.lock:
            self.state['status'] = 'paused'
            self.state['paused_reason'] = why
        self.log('—', '—', 'pause', why)
        self.save()

    def resume(self):
        with self.lock:
            self.state['status'] = 'running'
            self.state['paused_reason'] = ''
            job = self.state['current']
            if job and job['status'] == 'doing':
                self.state['board']['doing'] = [j for j in self.state['board']['doing'] if j['id'] != job['id']]
                self.state['board']['todo'].insert(0, job)
                job['status'] = 'todo'
            self.state['current'] = None
        self.log('—', '—', 'resume', '继续')
        self.save()

    def _refresh_title(self, job):
        """标题从队列里现取：队列会把判赢改小或改判到另一章（比如「（未标章）」改成第三章），
        卡片上还举着旧名字，就等于让人按旧口径去干活。"""
        tick = tick_of(job)
        if not tick:
            return
        try:
            d = json.loads((ROOT / 'tools' / 'next.json').read_text(encoding='utf-8'))
        except Exception:
            return
        for it in d['items']:
            if it['id'] == tick:
                job['title'] = f"{tick} · {it['title']}"
                job['done'] = it.get('done', '')
                return

    def retry(self, jid):
        with self.lock:
            for k in ('review', 'blocked'):
                for j in self.state['board'][k]:
                    if j['id'] == jid:
                        self.state['board'][k].remove(j)
                        j['status'] = 'todo'
                        j['attempts'] = 0
                        self._refresh_title(j)      # 队列改了判赢/标题（比如（未标章）改判第三章），卡片别举着旧名字
                        self.state['board']['todo'].insert(0, j)
                        self.log(jid, '—', 'retry', '人看过之后塞回待办')
                        self.save()
                        return {'ok': True}
        return {'error': f'没有这件活：{jid}'}

    def cancel(self, jid):
        with self.lock:
            for k, v in self.state['board'].items():
                for j in list(v):
                    if j['id'] == jid:
                        v.remove(j)
                        if self.state['current'] and self.state['current']['id'] == jid:
                            self.state['current'] = None
                        self.log(jid, '—', 'cancel', '人取消了这件活')
                        self.save()
                        return {'ok': True}
        return {'error': f'没有这件活：{jid}'}


# ── HTTP ────────────────────────────────────────────────────────────────

def make_handler(ws):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _j(self, o, code=200):
            b = json.dumps(o, ensure_ascii=False).encode()
            self.send_response(code)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(b)))
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(b)

        def do_GET(self):
            u = urllib.parse.urlparse(self.path)
            if u.path == '/state':
                st = dict(ws.state)
                st['counts'] = {k: len(v) for k, v in ws.state['board'].items()}
                st['seats'] = ROLES
                return self._j(st)
            if u.path == '/journal':
                n = int(urllib.parse.parse_qs(u.query).get('n', [100])[0])
                lines = JOURNAL.read_text(encoding='utf-8').splitlines()[-n:] if JOURNAL.exists() else []
                return self._j([json.loads(x) for x in lines if x.strip()])
            if u.path in ('/', '/board'):
                p = ORC / 'board.html'
                b = p.read_bytes()
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.send_header('Content-Length', str(len(b)))
                self.end_headers()
                self.wfile.write(b)
                return
            return self._j({'error': 'not found'}, 404)

        def do_POST(self):
            u = urllib.parse.urlparse(self.path)
            n = int(self.headers.get('content-length', 0))
            body = json.loads(self.rfile.read(n) or b'{}') if n else {}
            if u.path == '/task':
                return self._j(ws.new_job(body.get('type', 'gate'), body.get('title'), body.get('params')))
            if u.path == '/pause':
                ws.pause(body.get('why', '本人按下暂停')); return self._j({'ok': True})
            if u.path == '/resume':
                ws.resume(); return self._j({'ok': True})
            if u.path == '/retry':
                return self._j(ws.retry(body.get('job')))
            if u.path == '/cancel':
                return self._j(ws.cancel(body.get('job')))
            return self._j({'error': 'not found'}, 404)
    return H


def loop(ws, interval=1.5, stop_flag=None):
    while not (stop_flag and stop_flag[0]):
        try:
            ws.tick()
        except Exception as e:
            ws.log('—', '—', 'error', f"tick 崩了：{type(e).__name__}: {e}")
            ws.save()
        time.sleep(interval)


def selftest():
    """起真服务 → 投一件 ping 活 → 等它走完 → 断言板、日志、快照都对。"""
    ws = Workshop(auto_fill=False, sandbox=True)
    ws.state['board'] = {k: [] for k in ws.state['board']}
    ws.state['current'] = None
    ws.state['journal'] = []
    srv = ThreadingHTTPServer(('127.0.0.1', 0), make_handler(ws))
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    stop = [False]
    threading.Thread(target=loop, args=(ws, 0.3, stop), daemon=True).start()
    ok, bad = [], []
    try:
        req = urllib.request.Request(f'http://127.0.0.1:{port}/task', data=json.dumps(
            {'type': 'ping', 'title': '自检活'}).encode(), headers={'Content-Type': 'application/json'})
        jid = json.loads(urllib.request.urlopen(req).read())['id']
        for _ in range(60):
            st = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/state').read())
            if any(x['id'] == jid for x in st['board']['done']):
                break
            time.sleep(0.2)
        st = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/state').read())
        job = [x for x in st['board']['done'] if x['id'] == jid]
        (ok if job else bad).append(f"投的活 {jid} 走到 done（板：{ {k: len(v) for k, v in st['board'].items()} }）")
        (ok if job and job[0]['cursor'] == 3 else bad).append(f"三步全走完（cursor={job[0]['cursor'] if job else '—'}）")
        jr = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/journal?n=50').read())
        mine = [x for x in jr if x['job'] == jid]
        (ok if len(mine) >= 6 else bad).append(f"日志 {len(mine)} 条（开工 + 三步 $ 与输出 + 收工）")
        (ok if any('step3 ok' in x['text'] for x in mine) else bad).append('第三步的真输出进了日志')
        (ok if SNAP.exists() and json.loads(SNAP.read_text(encoding='utf-8'))['counts']['done'] >= 1 else bad).append('快照 snapshot.json 同步写出（页面读它）')
        # 反证：投一件故意会失败的活，应当落进"待复核"而不是悄悄算完
        req = urllib.request.Request(f'http://127.0.0.1:{port}/task', data=json.dumps(
            {'type': 'fault', 'title': '反证：必然不过的闸门', 'params': {}}).encode(),
            headers={'Content-Type': 'application/json'})
        jid2 = json.loads(urllib.request.urlopen(req).read())['id']
        for _ in range(200):
            st = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/state').read())
            if any(x['id'] == jid2 for x in st['board']['review']):
                break
            time.sleep(0.2)
            if any(x['id'] == jid2 for x in st['board']['done']):
                break
        st = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/state').read())
        inrev = any(x['id'] == jid2 for x in st['board']['review'])
        indone = any(x['id'] == jid2 for x in st['board']['done'])
        (ok if inrev else bad).append(f"反证：验不过的活进了「待复核」（review={inrev}, done={indone}）")
        # 回执能自己接回来（本轮修的洞：等待中的活不在 current，主循环没人捡回执）
        req = urllib.request.Request(f'http://127.0.0.1:{port}/task', data=json.dumps(
            {'type': 'receipt', 'title': '自检：回执接回', 'params': {}}).encode(),
            headers={'Content-Type': 'application/json'})
        jid3 = json.loads(urllib.request.urlopen(req).read())['id']
        for _ in range(150):
            st = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/state').read())
            if any(x['id'] == jid3 for x in st['board']['waiting']):
                break
            time.sleep(0.2)
        INBOX.mkdir(exist_ok=True)
        (INBOX / f'{jid3}-1.json').write_text(json.dumps({'ok': True, 'note': 'selftest 回执'}), encoding='utf-8')
        for _ in range(200):
            st = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/state').read())
            if any(x['id'] == jid3 for x in st['board']['done']):
                break
            time.sleep(0.2)
        st = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/state').read())
        got = [x for x in st['board']['done'] if x['id'] == jid3]
        (ok if got and got[0]['cursor'] == 2 else bad).append(
            f"回执落地后自己接回并走完（cursor={got[0]['cursor'] if got else '—'}）")

        # 暂停/继续
        urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{port}/pause', data=b'{}'))
        st = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/state').read())
        (ok if st['status'] == 'paused' else bad).append('暂停生效')
        urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{port}/resume', data=b'{}'))
        st = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/state').read())
        (ok if st['status'] == 'running' else bad).append('继续生效')
    finally:
        stop[0] = True
        srv.shutdown()
    print('\n'.join('✓ ' + x for x in ok))
    print('\n'.join('✗ ' + x for x in bad))
    print(f"\n工坊自检：{len(ok)} 过 / {len(bad)} 败")
    return 0 if not bad else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=8780)
    ap.add_argument('--interval', type=float, default=1.5)
    ap.add_argument('--once', action='store_true')
    ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()
    if a.selftest:
        sys.exit(selftest())
    ws = Workshop()
    if a.once:
        print(ws.tick()); ws.save(); return
    srv = ThreadingHTTPServer(('127.0.0.1', a.port), make_handler(ws))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    print(f"工坊在 127.0.0.1:{a.port} 上开着；看板 orchestra/board.html，状态 orchestra/state.json")
    loop(ws, a.interval)


if __name__ == '__main__':
    main()
