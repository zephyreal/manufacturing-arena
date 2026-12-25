"""四个项目一张榜：网站后端。

页面放在 web/，算分在另一个服务 judge.py 里，这里管账号、排队、总榜和老师页面。
只能开一个进程（uvicorn 默认就是），因为排队线程在这个进程里。
"""
import contextlib
import csv
import hashlib
import hmac
import io
import json
import logging
import math
import os
import re
import secrets
import socket
import sqlite3
import threading
import time
import unicodedata
from collections import OrderedDict
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlparse

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel, Field

import store
from store import MODULES, db, now

ROOT = Path(__file__).resolve().parent
WEB = ROOT / 'web'
BASE = '/' + os.environ.get('BASE_PATH', '/').strip('/')
BASE = BASE if BASE == '/' else BASE + '/'             # 例如 /arena/
SOCKET = os.environ.get('JUDGE_SOCKET', '/tmp/arena-judge.sock')
SESSION = 12 * 3600
MAX_CODE = 40_000
TRIES_A_DAY = 40                                       # 报错不算次数，但一天也不能无限提交
NAMES = {'gomoku': '五子棋', 'car': '无人车', 'plc': 'PLC', 'arm': '机械臂'}
RIVALS = json.loads((ROOT / 'rivals.json').read_text(encoding='utf-8'))
log = logging.getLogger('uvicorn.error')


# ---------- 算分服务 ----------
class JudgeDown(Exception):
    """算分服务没开，或者算到一半断了（began=True）。"""
    def __init__(self, message, began):
        super().__init__(message)
        self.began = began


def judge(job, tell=None, timeout=330):
    s, began = socket.socket(socket.AF_UNIX), False
    s.settimeout(timeout)
    try:
        with s:
            s.connect(SOCKET)
            began = True
            s.sendall((json.dumps(job, ensure_ascii=False) + '\n').encode())
            with s.makefile('rb') as lines:
                for raw in lines:
                    m = json.loads(raw)
                    if m['event'] in ('done', 'wrong', 'crash'):
                        return m
                    if tell:
                        tell(m)
    except (OSError, ValueError) as e:
        raise JudgeDown(str(e), began) from None
    raise JudgeDown('没有回应', began)


def points(module, raw, level, k=1.0):
    """和 web/engine/referee.js 里的 points 一样：A 是 60 分的水平，B×k 是 100 分的水平。"""
    a, b = level[0], level[1] * k
    if module == 'gomoku':
        s = 60 * raw / a if raw <= a else 60 + 40 * (raw - a) / (b - a)
    else:
        s = 60 + 40 * math.log(a / raw) / math.log(a / b) if raw <= a else 60 * a / raw
    return math.floor(min(max(s, 0), 120) * 10 + .5) / 10


def scale(c, module):
    """老师换过参考程序时，新旧 100 分水平的比值。"""
    return float(store.settings(c).get('k_' + module) or 1)


class Queue(threading.Thread):
    """一份一份地算。简单的项目先算，五子棋慢，最多让 90 秒。"""

    def __init__(self):
        super().__init__(daemon=True, name='queue')
        self.wake, self.stop, self.live, self.ok, self.saved = threading.Event(), False, {}, True, ''

    def take(self):
        late = (datetime.now() - timedelta(seconds=90)).isoformat(timespec='milliseconds')
        with db(write=True) as c:
            r = c.execute("SELECT s.* FROM subs s JOIN users u ON u.id=s.user_id WHERE s.status='queued' AND u.disabled=0 "
                          "ORDER BY (s.module='gomoku' AND s.created>?), s.id LIMIT 1", (late,)).fetchone()
            if not r:
                return None
            c.execute("UPDATE subs SET status='running' WHERE id=?", (r['id'],))
            return {**dict(r), 'k': scale(c, r['module'])}

    def run(self):
        while not self.stop:
            job = None
            try:
                job = self.take()
                if not job:
                    self.daily()
                    self.wake.wait(3)
                    self.wake.clear()
                    continue
                self.one(job)
            except Exception:
                log.exception('排队线程出错')
                if job:
                    self.finish(job, 'crash', error='平台出了点问题，这次不算次数，请再提交一次。')
                time.sleep(1)

    def daily(self):
        """每天第一次空闲时备份一次数据库。"""
        today = f'{datetime.now():%Y%m%d}'
        if self.saved != today:
            self.saved = today
            if not list((store.DATA / 'backups').glob(f'arena-{today}-*')):
                store.backup()

    def one(self, job):
        self.live[job['id']] = (0, 0)
        tried = job['tries'] + 1
        try:
            m = judge({'kind': 'code', 'module': job['module'], 'code': job['code'], 'k': job['k']},
                      lambda e: e['event'] == 'progress' and self.live.__setitem__(job['id'], (e['at'], e['of'])))
            self.ok = True
        except JudgeDown as e:
            log.warning('算分服务没有回应：%s', e)
            self.ok = False
            tried -= not e.began                        # 根本没连上，不算试过
            m = {'event': 'crash'}
        finally:
            self.live.pop(job['id'], None)
        if m['event'] == 'done':
            return self.finish(job, 'done', result=m['result'])
        if m['event'] == 'wrong':
            return self.finish(job, 'wrong', error=m['message'], line=m.get('line'))
        if m.get('message'):
            log.warning('第 %s 份没算成：%s', job['id'], m['message'])
        if tried < 2:                                   # 平台的问题：放回队里再算一次
            with db(write=True) as c:
                c.execute("UPDATE subs SET status='queued', tries=? WHERE id=?", (tried, job['id']))
            return time.sleep(.5 if self.ok else 3)
        self.finish(job, 'crash', error='平台出了点问题，这次不算次数，请再提交一次。')

    @staticmethod
    def finish(job, status, *, result=None, error=None, line=None):
        with db(write=True) as c:
            if not result:
                c.execute('UPDATE subs SET status=?, error=?, line=?, finished=? WHERE id=?', (status, error, line, now(), job['id']))
                return
            trace = result.pop('trace', None)
            score = result['score']
            if result.get('raw') is not None:           # 算分期间老师可能换了参考程序
                score = points(job['module'], result['raw'], result['level'], scale(c, job['module']))
            c.execute('UPDATE subs SET status=?, score=?, result=?, finished=? WHERE id=?', (status, score, json.dumps(result, ensure_ascii=False), now(), job['id']))
            u = c.execute('SELECT role FROM users WHERE id=?', (job['user_id'],)).fetchone()
            if u and u['role'] == 'student':
                store.keep_best(c, job['user_id'], job['module'], score, 'code', sub_id=job['id'], trace=trace)


queue = Queue()


@contextlib.asynccontextmanager
async def life(_):
    store.migrate()
    store.recover()
    queue.start()
    yield
    queue.stop = True
    queue.wake.set()


app = FastAPI(title='四个项目一张榜', docs_url=None, redoc_url=None, openapi_url=None, lifespan=life)


# ---------- 请求检查和响应头 ----------
PAGE_POLICY = ("default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; "
               "base-uri 'none'; form-action 'self'; frame-ancestors 'self'")


@app.middleware('http')
async def guard(request: Request, call_next):
    path = request.url.path
    if path.startswith('/api/') and request.method not in ('GET', 'HEAD'):
        origin = request.headers.get('origin')
        if request.headers.get('x-app-request') != '1' or (origin and urlparse(origin).netloc != request.headers.get('host')):
            return JSONResponse({'detail': '请求来源不对，请刷新页面再试。'}, 403)
        size = request.headers.get('content-length', '0')
        if not size.isdigit() or int(size) > 200_000 or 'transfer-encoding' in request.headers:
            return JSONResponse({'detail': '内容太大了。'}, 413)
    r = await call_next(request)
    r.headers['X-Content-Type-Options'] = 'nosniff'
    r.headers['Referrer-Policy'] = 'same-origin'
    r.headers['X-Frame-Options'] = 'SAMEORIGIN'
    r.headers.setdefault('Content-Security-Policy', PAGE_POLICY)
    if path.startswith('/api/'):
        r.headers['Cache-Control'] = 'no-store'
    return r


@app.exception_handler(RequestValidationError)
async def bad_request(_, e):
    return JSONResponse({'detail': '有内容没填，或者填得不对。'}, 422)


# ---------- 账号 ----------
hashing = threading.Semaphore(2)                       # 每次校验密码要用 16 MB 内存，全班同时登录时排个队


def throttle(bucket, limit, window=600, count=True, say='操作太频繁了，过几分钟再试。'):
    with db(write=True) as c:
        t = time.time()
        c.execute('DELETE FROM throttle WHERE stamp<?', (t - 86400,))
        if c.execute('SELECT COUNT(*) FROM throttle WHERE bucket=? AND stamp>?', (bucket, t - window)).fetchone()[0] >= limit:
            raise HTTPException(429, say)
        if count:
            c.execute('INSERT INTO throttle VALUES(?,?)', (bucket, t))


def ip(request):
    return request.client.host if request.client else '-'


def visitor(request: Request):
    """登录了返回账号，没登录返回 None。"""
    token = request.cookies.get('arena_session')
    if not token:
        return None
    with db() as c:
        r = c.execute('SELECT u.id, u.no, u.name, u.role, u.phone FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>? AND u.disabled=0',
                      (hashlib.sha256(token.encode()).hexdigest(), time.time())).fetchone()
    return dict(r) if r else None


def member(u=Depends(visitor)):
    if not u:
        raise HTTPException(401, '请先登录。')
    return u


def teacher(u=Depends(member)):
    if u['role'] != 'teacher':
        raise HTTPException(403, '只有老师能用。')
    return u


def sign_in(request, user_id):
    token = secrets.token_urlsafe(32)
    with db(write=True) as c:
        c.execute('DELETE FROM sessions WHERE expires<?', (time.time(),))
        c.execute('INSERT INTO sessions VALUES(?,?,?)', (hashlib.sha256(token.encode()).hexdigest(), user_id, time.time() + SESSION))
    r = JSONResponse({'ok': True})
    r.set_cookie('arena_session', token, max_age=SESSION, path=BASE, httponly=True, samesite='strict', secure=request.url.scheme == 'https')
    return r


class Login(BaseModel):
    no: str = Field(min_length=1, max_length=30)
    password: str = Field(min_length=1, max_length=128)


class Register(Login):
    name: str = Field(min_length=1, max_length=20)
    phone: str = Field(max_length=30)
    code: str = Field(max_length=40)


class NewPassword(BaseModel):
    old: str = Field(max_length=128)
    new: str = Field(max_length=128)


def tidy_name(name):
    name = re.sub(r'\s+', ' ', name).strip()
    if not name or any(ord(ch) < 32 or ord(ch) in (0x200b, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069, 0xfeff) for ch in name):
        raise HTTPException(400, '请填写姓名。')
    return name


def tidy_no(no):
    no = no.strip()
    if not re.fullmatch(r'[A-Za-z0-9_-]{2,20}', no):
        raise HTTPException(400, '学号是 2 到 20 位的数字或字母。')
    return no


def tidy_phone(phone):
    p = re.sub(r'[\s()\-]', '', unicodedata.normalize('NFKC', phone))
    p = re.sub(r'^(?:\+?86|0086)(?=1\d{10}$)', '', p)
    if not re.fullmatch(r'1[3-9]\d{9}|\+[1-9]\d{6,14}', p):
        raise HTTPException(400, '手机号不对，应该是 11 位数字。')
    return p


def strong(password):
    if len(password) < 8:
        raise HTTPException(400, '密码至少 8 位。')
    return password


@app.post('/api/register')
def register(x: Register, request: Request):
    throttle('register:' + ip(request), 200, 3600)      # 整个教室共用一个外网地址，放宽一些
    no, name, phone = tidy_no(x.no), tidy_name(x.name), tidy_phone(x.phone)
    strong(x.password)
    with db() as c:
        want = store.settings(c)['class_code']
    if not want:
        raise HTTPException(403, '老师还没有开放注册。')
    if not hmac.compare_digest(want.upper().encode(), x.code.strip().upper().encode()):
        throttle('code:' + ip(request), 60)
        raise HTTPException(403, '班级码不对，请问一下老师。')
    with hashing:
        stored = store.hash_password(x.password)
    try:
        with db(write=True) as c:
            user_id = c.execute('INSERT INTO users(no,name,password,created,phone) VALUES(?,?,?,?,?)', (no, name, stored, now(), phone)).lastrowid
    except sqlite3.IntegrityError as e:
        what = '手机号' if 'phone' in str(e) else '学号'
        raise HTTPException(409, f'这个{what}已经注册过了，直接用学号登录就行。忘了密码，点登录窗口里的“忘了密码”。') from None
    return sign_in(request, user_id)


@app.post('/api/login')
def login(x: Login, request: Request):
    no = x.no.strip()
    # 同一个地方连错 10 次就歇一会儿；别处的人乱试，不会把本人也锁在外面
    buckets = ((f'login:{no}@{ip(request)}', 10), (f'login:{no}', 60), ('login-ip:' + ip(request), 200))
    for bucket, limit in buckets:
        throttle(bucket, limit, count=False)
    with db() as c:
        u = c.execute('SELECT * FROM users WHERE no=?', (no,)).fetchone()
    with hashing:
        fine = store.check_password(x.password, u['password'] if u else store.NOBODY)
    if not u or not fine:
        for bucket, _ in buckets:
            throttle(bucket, 10 ** 9)
        raise HTTPException(401, '学号或密码不对。')
    if u['disabled']:
        raise HTTPException(403, '这个账号停用了，请找老师。')
    return sign_in(request, u['id'])


@app.post('/api/logout')
def logout(request: Request):
    with db(write=True) as c:
        c.execute('DELETE FROM sessions WHERE token=?', (hashlib.sha256(request.cookies.get('arena_session', '').encode()).hexdigest(),))
    r = JSONResponse({'ok': True})
    r.delete_cookie('arena_session', path=BASE)
    return r


@app.post('/api/password')
def change_password(x: NewPassword, request: Request, u=Depends(member)):
    throttle(f'password:{u["id"]}', 10)
    strong(x.new)
    with db() as c:
        stored = c.execute('SELECT password FROM users WHERE id=?', (u['id'],)).fetchone()['password']
    with hashing:
        if not store.check_password(x.old, stored):
            raise HTTPException(403, '现在的密码不对。')
        fresh = store.hash_password(x.new)
    with db(write=True) as c:
        c.execute('UPDATE users SET password=? WHERE id=?', (fresh, u['id']))
        c.execute('DELETE FROM sessions WHERE user_id=?', (u['id'],))
    return sign_in(request, u['id'])


class Phone(BaseModel):
    phone: str = Field(max_length=30)
    password: str = Field(max_length=128)


@app.post('/api/phone')
def change_phone(x: Phone, u=Depends(member)):
    """换手机号要输密码：手机号能用来找回密码，不能让别人在没退出的电脑上随手改掉。"""
    throttle(f'password:{u["id"]}', 10)
    phone = tidy_phone(x.phone)
    with db() as c:
        stored = c.execute('SELECT password FROM users WHERE id=?', (u['id'],)).fetchone()['password']
    with hashing:
        if not store.check_password(x.password, stored):
            raise HTTPException(403, '密码不对。')
    try:
        with db(write=True) as c:
            c.execute('UPDATE users SET phone=? WHERE id=?', (phone, u['id']))
    except sqlite3.IntegrityError:
        raise HTTPException(409, '这个手机号已经有别的账号在用了。') from None
    return {'ok': True}


class Recover(BaseModel):
    no: str = Field(min_length=1, max_length=30)
    phone: str = Field(max_length=30)
    password: str = Field(max_length=128)


@app.post('/api/recover')
def recover(x: Recover, request: Request):
    """忘了密码：学号和手机号都对，就换成新密码，顺便登录。老师账号不能这样找回，要在服务器上重设。"""
    no, phone = x.no.strip(), tidy_phone(x.phone)
    strong(x.password)
    # 先记一次再核对，同时试很多个也绕不过次数。改成功了会清掉
    for bucket, limit in ((f'recover:{no}', 5), ('recover-ip:' + ip(request), 200)):
        throttle(bucket, limit, 3600, say='试的次数太多了，过一小时再来，或者请老师重置密码。')
    with db() as c:
        u = c.execute("SELECT id, no, disabled FROM users WHERE no=? AND phone=? AND role='student'", (no, phone)).fetchone()
    if not u:
        raise HTTPException(400, '学号和手机号对不上，检查一下有没有填错。')
    if u['disabled']:
        raise HTTPException(403, '这个账号停用了，请找老师。')
    with hashing:
        fresh = store.hash_password(x.password)
    with db(write=True) as c:
        c.execute('UPDATE users SET password=? WHERE id=?', (fresh, u['id']))
        c.execute('DELETE FROM sessions WHERE user_id=?', (u['id'],))
        store.unlock(c, u['no'])
        note(c, u, 'recovered', u['no'])
    return sign_in(request, u['id'])


# ---------- 页面要的数据 ----------
def masked(name):
    return name[0] + '＊' * min(len(name) - 1, 2) if len(name) > 1 else name


def half_hidden(phone):
    """138****0001：自己认得出来，旁边的人看不全。"""
    return phone and f'{phone[:-8]}****{phone[-4:]}'


def board(c, u, conf):
    full = u is not None or conf['guest_names'] == '1'
    rows = []
    for p in store.ranking(c):
        r = {'name': p['name'] if full else masked(p['name']), 'scores': p['scores'], 'total': p['total']}
        if u and p['id'] == u['id']:
            r['me'] = True
        rows.append(r)
    if conf['bots'] == '1':
        rows += [{'name': b['name'], 'bot': True, 'scores': {m: [s, 'fill'] for m, s in b['scores'].items()}, 'total': round(sum(b['scores'].values()), 1)} for b in RIVALS['bots']]
    rows.append({'name': '参考程序', 'ref': True, 'scores': {m: [100, 'code'] for m in MODULES}, 'total': 400})
    rows.sort(key=lambda r: -r['total'])                # 稳定排序：同分的，先到的学生在前
    return rows


def sub_view(r):
    out = {k: r[k] for k in ('id', 'module', 'status', 'score', 'error', 'line', 'created')}
    out['result'] = json.loads(r['result']) if r['result'] else None
    if r['status'] == 'running':
        out['at'], out['of'] = queue.live.get(r['id'], (0, 0))
    return out


def used_today(c, user_id, module):
    today = datetime.now().strftime('%Y-%m-%d')
    done, tried = c.execute("SELECT COALESCE(SUM(status IN ('done','queued','running')),0), COUNT(*) FROM subs WHERE user_id=? AND module=? AND created>=?",
                            (user_id, module, today)).fetchone()
    return done, tried


@app.get('/api/state')
def state(u=Depends(visitor)):
    with db() as c:
        conf = store.settings(c)
        out = {'me': u and {**{k: u[k] for k in ('no', 'name', 'role')}, 'phone': half_hidden(u['phone'])}, 'open': conf['open'] == '1', 'daily': int(conf['daily']),
               'k': {m: float(conf.get('k_' + m) or 1) for m in MODULES}, 'board': board(c, u, conf)}
        if u:
            mine = {m: {} for m in MODULES}
            for r in c.execute('SELECT module, vals, score FROM fills WHERE user_id=?', (u['id'],)):
                mine[r['module']]['fill'] = {'values': json.loads(r['vals']), 'score': r['score']}
            for r in c.execute('SELECT module, code, updated FROM drafts WHERE user_id=?', (u['id'],)):
                mine[r['module']]['draft'] = r['code']
            for r in c.execute('SELECT module, score, kind FROM best WHERE user_id=?', (u['id'],)):
                mine[r['module']]['best'] = [r['score'], r['kind']]
            for m in MODULES:
                mine[m]['left'] = max(0, out['daily'] - used_today(c, u['id'], m)[0])
                r = c.execute('SELECT * FROM subs WHERE user_id=? AND module=? ORDER BY id DESC LIMIT 1', (u['id'], m)).fetchone()
                if r:
                    mine[m]['last'] = sub_view(r)
            out['mine'] = mine
    return out


@app.get('/api/ghost')
def ghost(score: float = 0, u=Depends(visitor)):
    """无人车的影子车：比你高一点、而且跑完了的那一圈。"""
    with db() as c:
        conf = store.settings(c)
        rows = c.execute("SELECT u.name, b.score, b.trace FROM best b JOIN users u ON u.id=b.user_id WHERE b.module='car' AND b.trace IS NOT NULL AND b.score>? "
                      "AND u.disabled=0 AND u.role='student' AND u.id<>? ORDER BY b.score, b.reached DESC LIMIT 12", (score, u['id'] if u else 0)).fetchall()
    found = []
    for r in rows:
        trace = json.loads(r['trace'])
        if trace['done']:
            found.append((r['score'], r['name'] if u or conf['guest_names'] == '1' else masked(r['name']), trace))
            break
    if conf['bots'] == '1':
        found += [(b['scores']['car'], b['name'], b['trace']) for b in RIVALS['bots'] if b['scores']['car'] > score and b['trace']['done']]
    found.append((100, RIVALS['reference']['name'], RIVALS['reference']['trace']))
    best = min((f for f in found if f[0] > score), key=lambda f: f[0], default=found[-1])
    return {'name': best[1], 'score': best[0], 'trace': best[2]}


# ---------- 填空 ----------
def number(v, lo, hi):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or not lo <= v <= hi:
        raise HTTPException(422, '填的数超出范围了。')
    return v


def tidy_values(module, v):
    try:
        if module == 'gomoku':
            return {'three': number(v['three'], 0, 99999), 'rush': number(v['rush'], 0, 99999), 'defense': number(v['defense'], 0, 10)}
        if module == 'car':
            return {'look': number(v['look'], 1, 20), 'straight': number(v['straight'], 1, 30), 'corner': number(v['corner'], 1, 30)}
        if module == 'plc' and v['kind'] in ('all', 'red', 'green') and v['motor'] in ('stop', 'run'):
            return {'kind': v['kind'], 'hold': number(v['hold'], .2, 5), 'motor': v['motor']}
        if module == 'arm' and ''.join(sorted(v['order'])) == 'ABCDE' and v['go'] in ('0', '1'):
            return {'z': number(v['z'], 15, 80), 'order': v['order'], 'go': v['go']}
    except (KeyError, TypeError):
        pass
    raise HTTPException(422, '填的内容不对。')


class Fill(BaseModel):
    module: str
    values: dict


seen_fills = OrderedDict()                              # 同样的数，结果一定一样，不用重算


@app.post('/api/fill')
def fill(x: Fill, u=Depends(member)):
    if x.module not in MODULES:
        raise HTTPException(422, '没有这个项目。')
    vals = tidy_values(x.module, x.values)
    key = x.module + json.dumps(vals, sort_keys=True)
    got = seen_fills.get(key)
    if not got:
        throttle(f'fill:{u["id"]}', 60, 60)
        try:
            m = judge({'kind': 'fill', 'module': x.module, 'values': vals}, timeout=40)
        except JudgeDown:
            raise HTTPException(503, '算分服务没有回应，成绩暂时没记上，过一会儿再运行一次。') from None
        if m['event'] != 'done':
            raise HTTPException(503, '这次没算成，过一会儿再运行一次。')
        got = seen_fills[key] = m['result']
        while len(seen_fills) > 2000:
            seen_fills.popitem(last=False)
    up = False
    if u['role'] == 'student':
        with db(write=True) as c:
            c.execute('INSERT INTO fills(user_id,module,vals,score,updated) VALUES(?,?,?,?,?) ON CONFLICT(user_id,module) DO UPDATE SET '
                      'times=times+1, updated=excluded.updated, vals=CASE WHEN excluded.score>=score THEN excluded.vals ELSE vals END, score=MAX(score,excluded.score)',
                      (u['id'], x.module, json.dumps(vals), got['score'], now()))
            up = store.keep_best(c, u['id'], x.module, got['score'], 'fill', vals=vals, trace=got.get('trace'))
    return {'score': got['score'], 'up': up}


# ---------- 函数 ----------
class Code(BaseModel):
    module: str
    code: str = Field(max_length=MAX_CODE * 2)


def tidy_code(x):
    if x.module not in MODULES:
        raise HTTPException(422, '没有这个项目。')
    code = x.code.replace('\r\n', '\n').replace('\r', '\n').replace('\x00', '')
    if len(code.encode('utf-8', 'replace')) > MAX_CODE:
        raise HTTPException(413, '代码太长了，最多 40 KB。')
    return code


@app.put('/api/draft')
def save_draft(x: Code, u=Depends(member)):
    code = tidy_code(x)
    with db(write=True) as c:
        c.execute('INSERT INTO drafts VALUES(?,?,?,?) ON CONFLICT(user_id,module) DO UPDATE SET code=excluded.code, updated=excluded.updated', (u['id'], x.module, code, now()))
    return {'ok': True}


@app.post('/api/submit')
def submit(x: Code, u=Depends(member)):
    code = tidy_code(x)
    if not code.strip():
        raise HTTPException(400, '还没有写代码。')
    with db(write=True) as c:
        conf = store.settings(c)
        if u['role'] == 'student':
            if conf['open'] != '1':
                raise HTTPException(403, '老师暂停了提交。')
            if c.execute("SELECT 1 FROM subs WHERE user_id=? AND status IN ('queued','running')", (u['id'],)).fetchone():
                raise HTTPException(409, '你有一份还在算，等它出分再提交。')
            done, tried = used_today(c, u['id'], x.module)
            if done >= int(conf['daily']):
                raise HTTPException(429, f'这个项目今天已经算了 {done} 次，明天再来。试跑不限次数。')
            if tried >= max(TRIES_A_DAY, int(conf['daily'])):
                raise HTTPException(429, '今天提交太多次了。先在页面上试跑通过，明天再提交。')
        sub_id = c.execute('INSERT INTO subs(user_id,module,code,created) VALUES(?,?,?,?)', (u['id'], x.module, code, now())).lastrowid
        c.execute('INSERT INTO drafts VALUES(?,?,?,?) ON CONFLICT(user_id,module) DO UPDATE SET code=excluded.code, updated=excluded.updated', (u['id'], x.module, code, now()))
    queue.wake.set()
    return {'id': sub_id}


def find_sub(c, sub_id, u):
    r = c.execute('SELECT * FROM subs WHERE id=?', (sub_id,)).fetchone()
    if not r or (r['user_id'] != u['id'] and u['role'] != 'teacher'):
        raise HTTPException(404, '没有这份提交。')
    return r


@app.get('/api/submission/{sub_id}')
def submission(sub_id: int, u=Depends(member)):
    with db() as c:
        r = find_sub(c, sub_id, u)
        out = sub_view(r)
        if r['status'] == 'queued':
            out['ahead'] = c.execute("SELECT COUNT(*) FROM subs WHERE status='running' OR (status='queued' AND id<?)", (r['id'],)).fetchone()[0]
        b = c.execute('SELECT sub_id FROM best WHERE user_id=? AND module=?', (r['user_id'], r['module'])).fetchone()
        out['best'] = bool(b and b['sub_id'] == r['id'])
        out['left'] = max(0, int(store.settings(c)['daily']) - used_today(c, r['user_id'], r['module'])[0])
    if not queue.ok and r['status'] == 'queued':
        out['down'] = True
    return out


@app.get('/api/history/{module}')
def history(module: str, u=Depends(member)):
    with db() as c:
        return [sub_view(r) for r in c.execute('SELECT * FROM subs WHERE user_id=? AND module=? ORDER BY id DESC LIMIT 30', (u['id'], module))]


@app.get('/api/code/{sub_id}')
def code_of(sub_id: int, u=Depends(member)):
    with db() as c:
        r = find_sub(c, sub_id, u)
        return {'code': r['code'], 'module': r['module']}


# ---------- 老师 ----------
def note(c, u, action, target=''):
    c.execute('INSERT INTO audit(user_id,action,target,created) VALUES(?,?,?,?)', (u['id'], action, str(target), now()))


@app.get('/api/teacher/overview')
def overview(u=Depends(teacher)):
    with db() as c:
        conf = store.settings(c)
        rank = {p['id']: (i + 1, p) for i, p in enumerate(store.ranking(c))}
        students = []
        for r in c.execute("SELECT u.id, u.no, u.name, u.phone, u.disabled, u.created, (SELECT COUNT(*) FROM subs s WHERE s.user_id=u.id) subs, "
                           "(SELECT COALESCE(SUM(times),0) FROM fills f WHERE f.user_id=u.id) runs FROM users u WHERE u.role='student' ORDER BY u.no"):
            place, p = rank.get(r['id'], (None, None))
            students.append({**dict(r), 'rank': place, 'scores': p['scores'] if p else {}, 'total': p['total'] if p else 0})
        waiting = c.execute("SELECT COUNT(*) FROM subs WHERE status='queued'").fetchone()[0]
        running = c.execute("SELECT COUNT(*) FROM subs WHERE status='running'").fetchone()[0]
        marks = {}
        for m in MODULES:
            last = c.execute("SELECT id, result, score FROM subs WHERE user_id=? AND module=? AND status='done' ORDER BY id DESC LIMIT 1", (u['id'], m)).fetchone()
            res = json.loads(last['result']) if last else None
            marks[m] = {'k': float(conf.get('k_' + m) or 1), 'mine': last and {'id': last['id'], 'metric': res['metric'], 'unit': res['unit'], 'score': last['score']}}
    try:
        alive = judge({'kind': 'ping'}, timeout=3)['event'] == 'done'
    except JudgeDown:
        alive = False
    return {'settings': {k: conf[k] for k in ('class_code', 'daily', 'open', 'bots', 'guest_names')}, 'students': students, 'queue': {'waiting': waiting, 'running': running, 'alive': alive}, 'marks': marks}


class Settings(BaseModel):
    daily: int | None = Field(None, ge=1, le=100)
    open: bool | None = None
    bots: bool | None = None
    guest_names: bool | None = None


@app.post('/api/teacher/settings')
def set_settings(x: Settings, u=Depends(teacher)):
    with db(write=True) as c:
        for k, v in x.model_dump(exclude_none=True).items():
            v = str(int(v))
            c.execute('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', (k, v))
            note(c, u, 'setting', f'{k}={v}')
    return {'ok': True}


class ClassCode(BaseModel):
    on: bool = True


@app.post('/api/teacher/class-code')
def class_code(x: ClassCode, u=Depends(teacher)):
    code = store.new_code() if x.on else ''
    with db(write=True) as c:
        c.execute('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', ('class_code', code))
        note(c, u, 'class-code', 'new' if code else 'closed')
    return {'code': code}


def find_student(c, user_id):
    r = c.execute("SELECT * FROM users WHERE id=? AND role='student'", (user_id,)).fetchone()
    if not r:
        raise HTTPException(404, '没有这个学生。')
    return r


@app.get('/api/teacher/student/{user_id}')
def student(user_id: int, u=Depends(teacher)):
    with db() as c:
        r = find_student(c, user_id)
        last = c.execute("SELECT created FROM audit WHERE user_id=? AND action='recovered' AND created>=? ORDER BY id DESC LIMIT 1", (user_id, r['created'])).fetchone()
        return {'id': r['id'], 'no': r['no'], 'name': r['name'], 'phone': r['phone'], 'disabled': bool(r['disabled']), 'created': r['created'], 'recovered': last and last['created'],
                'fills': [{'module': f['module'], 'values': json.loads(f['vals']), 'score': f['score'], 'times': f['times']} for f in c.execute('SELECT * FROM fills WHERE user_id=?', (user_id,))],
                'subs': [sub_view(s) for s in c.execute('SELECT * FROM subs WHERE user_id=? ORDER BY id DESC LIMIT 60', (user_id,))]}


class StudentEdit(BaseModel):
    no: str = Field(max_length=30)
    name: str = Field(max_length=20)
    phone: str | None = Field(None, max_length=30)     # 不传就不改，空着就清掉
    disabled: bool = False


@app.post('/api/teacher/student/{user_id}')
def edit_student(user_id: int, x: StudentEdit, u=Depends(teacher)):
    no, name = tidy_no(x.no), tidy_name(x.name)
    phone = tidy_phone(x.phone) if x.phone else x.phone
    try:
        with db(write=True) as c:
            r = find_student(c, user_id)
            c.execute('UPDATE users SET no=?, name=?, disabled=?, phone=? WHERE id=?', (no, name, int(x.disabled), r['phone'] if phone is None else phone, user_id))
            if x.disabled:
                c.execute('DELETE FROM sessions WHERE user_id=?', (user_id,))
                c.execute("UPDATE subs SET status='crash', error='账号停用了。', finished=? WHERE user_id=? AND status='queued'", (now(), user_id))
            note(c, u, 'student', f"{r['no']} {r['name']} -> {no} {name}{' 停用' if x.disabled else ''}")
    except sqlite3.IntegrityError as e:
        raise HTTPException(409, f"这个{'手机号' if 'phone' in str(e) else '学号'}已经有人用了。") from None
    return {'ok': True}


@app.post('/api/teacher/student/{user_id}/password')
def reset_password(user_id: int, u=Depends(teacher)):
    fresh = store.new_code(8)
    with hashing:
        stored = store.hash_password(fresh)
    with db(write=True) as c:
        r = find_student(c, user_id)
        c.execute('UPDATE users SET password=? WHERE id=?', (stored, user_id))
        c.execute('DELETE FROM sessions WHERE user_id=?', (user_id,))
        store.unlock(c, r['no'])
        note(c, u, 'reset-password', r['no'])
    return {'password': fresh}


class Mark(BaseModel):
    module: str
    mine: bool = True


@app.post('/api/teacher/mark')
def set_mark(x: Mark, u=Depends(teacher)):
    """用老师自己最近一次的成绩当 100 分，或者恢复成平台的参考程序；全班的函数成绩跟着重新换算。"""
    if x.module not in MODULES:
        raise HTTPException(422, '没有这个项目。')
    with db(write=True) as c:
        k = 1.0
        if x.mine:
            r = c.execute("SELECT result FROM subs WHERE user_id=? AND module=? AND status='done' ORDER BY id DESC LIMIT 1", (u['id'], x.module)).fetchone()
            res = json.loads(r['result']) if r else {}
            if res.get('raw') is None:
                raise HTTPException(400, '先用老师账号在这个项目里提交一次自己的函数，跑出成绩来。')
            a, b = res['level']
            k = res['raw'] / b
            if not (res['raw'] >= a + .03 if x.module == 'gomoku' else res['raw'] <= a * .95):
                raise HTTPException(400, '这个成绩和填空能拿到的差不多，当不了 100 分。')
        c.execute('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', ('k_' + x.module, repr(k)))
        for r in c.execute("SELECT id, result FROM subs WHERE module=? AND status='done'", (x.module,)).fetchall():
            res = json.loads(r['result'])
            if res.get('raw') is not None:
                c.execute('UPDATE subs SET score=? WHERE id=?', (points(x.module, res['raw'], res['level'], k), r['id']))
        rebuild_best(c, x.module)
        note(c, u, 'mark', f'{x.module} k={k:.4f}')
    return {'ok': True, 'k': k}


def rebuild_best(c, module):
    """换算之后，重新挑每个人的最好成绩（填空和函数里取高的）。名次按原来得到这个成绩的时间算。"""
    for b in c.execute('SELECT * FROM best WHERE module=?', (module,)).fetchall():
        f = c.execute('SELECT vals, score FROM fills WHERE user_id=? AND module=?', (b['user_id'], module)).fetchone()
        s = c.execute("SELECT id, score, finished FROM subs WHERE user_id=? AND module=? AND status='done' ORDER BY score DESC, id LIMIT 1", (b['user_id'], module)).fetchone()
        if s and (not f or s['score'] > f['score']):
            keep = b['trace'] if b['sub_id'] == s['id'] else None
            c.execute("UPDATE best SET score=?, kind='code', sub_id=?, vals=NULL, trace=?, reached=? WHERE user_id=? AND module=?", (s['score'], s['id'], keep, s['finished'], b['user_id'], module))
        elif f:
            keep = b['trace'] if b['kind'] == 'fill' else None
            c.execute("UPDATE best SET score=?, kind='fill', sub_id=NULL, vals=?, trace=? WHERE user_id=? AND module=?", (f['score'], f['vals'], keep, b['user_id'], module))


@app.get('/api/teacher/scores.csv')
def scores_csv(u=Depends(teacher)):
    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(['名次', '学号', '姓名', *[x for m in MODULES for x in (NAMES[m], NAMES[m] + '方式')], '总分', '运行次数', '提交函数次数', '最近一次提高成绩', '手机号'])

    def safe(s):
        if s.isdigit() and len(s) > 11:                 # 位数多的学号，Excel 会显示成 2.02E+11，写成文本就不会
            return f'="{s}"'
        return "'" + s if s.startswith(('=', '+', '-', '@')) else s        # 防止表格软件把姓名当公式
    with db() as c:
        counts = {r['id']: r for r in c.execute("SELECT u.id, u.no, u.name, u.disabled, u.phone, (SELECT COUNT(*) FROM subs s WHERE s.user_id=u.id) subs, "
                                                "(SELECT COALESCE(SUM(times),0) FROM fills f WHERE f.user_id=u.id) runs FROM users u WHERE u.role='student' ORDER BY u.no")}
        rows = store.ranking(c)
    for i, p in enumerate(rows):
        r = counts.pop(p['id'])
        cells = [x for m in MODULES for x in ((p['scores'][m][0], '函数' if p['scores'][m][1] == 'code' else '填空') if m in p['scores'] else ('', ''))]
        w.writerow([i + 1, safe(p['no']), safe(p['name']), *cells, p['total'], r['runs'], r['subs'], p['last'][:19].replace('T', ' '), safe(r['phone'])])
    for r in counts.values():
        w.writerow(['停用' if r['disabled'] else '', safe(r['no']), safe(r['name']), *[''] * 8, 0, r['runs'], r['subs'], '', safe(r['phone'])])
    name = f"scores-{datetime.now():%Y%m%d}.csv"
    return Response('\ufeff' + out.getvalue(), media_type='text/csv; charset=utf-8', headers={'Content-Disposition': f'attachment; filename="{name}"'})


# ---------- 静态文件 ----------
@app.get('/healthz')
def health():
    return {'ok': True, 'service': 'manufacturing-arena'}


TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
         '.json': 'application/json', '.wasm': 'application/wasm', '.zip': 'application/zip', '.py': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
         '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8'}


@app.get('/{path:path}')
def page(path: str, request: Request):
    if '\x00' in path:
        raise HTTPException(404, '没有这个页面。')
    f = (WEB / (path or 'index.html')).resolve()
    if WEB not in f.parents or f.suffix not in TYPES or not f.is_file():
        raise HTTPException(404, '没有这个页面。')
    headers = {'Cache-Control': 'public, max-age=31536000, immutable' if path.startswith('py-') else 'no-cache', 'Vary': 'Accept-Encoding'}
    if f.name == 'worker.js':
        # 学生代码在这个 Worker 里跑：只许它读运行环境的文件，碰不到账号和提交接口
        here = request.headers.get('host', '') + BASE
        headers['Content-Security-Policy'] = f"default-src 'none'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'; connect-src {here}py-0.29.4/ {here}engine/"
    kind, accept = TYPES[f.suffix], request.headers.get('accept-encoding', '')
    for coding, tail in (('br', '.br'), ('gzip', '.gz')):
        packed = f.with_name(f.name + tail)
        if re.search(rf'\b{coding}\b', accept) and packed.is_file() and packed.stat().st_mtime >= f.stat().st_mtime:
            f, headers['Content-Encoding'] = packed, coding
            break
    info = f.stat()
    headers['ETag'] = f'"{info.st_mtime_ns:x}-{info.st_size:x}"'
    if request.headers.get('if-none-match', '').removeprefix('W/') == headers['ETag']:
        return Response(status_code=304, headers=headers)
    return FileResponse(f, media_type=kind, headers=headers)
