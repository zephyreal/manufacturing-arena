import csv, io, threading, time
import pytest
from fastapi.testclient import TestClient
from samples import ARM, CAR, GOOD, PLC

H = {'X-App-Request': '1'}


@pytest.fixture(scope='module')
def site(judge_service):
    import app, store
    store.migrate()
    with store.db(write=True) as c:
        c.execute("INSERT INTO users(no,name,password,role,created) VALUES('teacher','王老师',?,'teacher','2026-01-01T00:00:00.000')", (store.hash_password('teacher-pass-1'),))
    with TestClient(app.app) as c:
        yield Site(app, c)


class Site:
    def __init__(self, app, main):
        self.app, self.main, self.n = app, main, 0

    def open(self):
        return TestClient(self.app.app, headers=H)

    def teacher(self):
        c = self.open()
        assert c.post('/api/login', json={'no': 'teacher', 'password': 'teacher-pass-1'}).status_code == 200
        return c

    def student(self, name='张三丰', no=None):
        t = self.teacher()
        code = t.get('/api/teacher/overview').json()['settings']['class_code'] or t.post('/api/teacher/class-code', json={}).json()['code']
        self.n += 1
        c = self.open()
        c.no = no or f'2026{self.n:04d}'
        r = c.post('/api/register', json={'no': c.no, 'name': name, 'password': 'student-pass', 'code': ' ' + code.lower() + ' '})
        assert r.status_code == 200, r.text
        return c


def wait(c, sub_id, seconds=90):
    end = time.time() + seconds
    while time.time() < end:
        r = c.get(f'/api/submission/{sub_id}').json()
        if r['status'] not in ('queued', 'running'):
            return r
        time.sleep(.1)
    raise AssertionError(r)


def send(c, module, code):
    r = c.post('/api/submit', json={'module': module, 'code': code})
    assert r.status_code == 200, r.text
    return wait(c, r.json()['id'])


def test_visitor_can_look_but_not_submit(site):
    c = site.open()
    s = c.get('/api/state').json()
    assert s['me'] is None and 'mine' not in s
    assert [r['name'] for r in s['board']][0] == '参考程序' and sum(bool(r.get('bot')) for r in s['board']) == 8
    for path, body in (('/api/fill', {'module': 'plc', 'values': {}}), ('/api/submit', {'module': 'plc', 'code': 'x'}), ('/api/password', {'old': 'a', 'new': 'b'})):
        assert c.post(path, json=body).status_code == 401
    assert c.put('/api/draft', json={'module': 'plc', 'code': 'x'}).status_code == 401
    for path in ('/api/teacher/overview', '/api/teacher/scores.csv', '/api/code/1', '/api/history/car'):
        assert c.get(path).status_code == 401
    assert c.get('/api/ghost?score=0').json()['trace']['done']


def test_cross_site_requests_are_refused(site):
    plain = TestClient(site.app.app)
    assert plain.post('/api/login', json={'no': 'teacher', 'password': 'x'}).status_code == 403
    assert plain.post('/api/login', json={'no': 'teacher', 'password': 'x'}, headers={**H, 'Origin': 'https://evil.example'}).status_code == 403
    assert plain.post('/api/login', json={'no': 'teacher', 'password': 'x' * 100}, headers={**H, 'Origin': 'http://testserver'}).status_code == 401
    assert plain.post('/api/login', content=b'x' * 300_000, headers=H).status_code == 413


def test_register_rules(site):
    c, t = site.open(), site.teacher()
    body = {'no': '20269001', 'name': '李四', 'password': 'student-pass', 'code': 'ABCDEF'}
    t.post('/api/teacher/class-code', json={'on': False})
    assert '还没有开放' in c.post('/api/register', json=body).json()['detail']
    code = t.post('/api/teacher/class-code', json={}).json()['code']
    assert len(code) == 6
    assert '班级码不对' in c.post('/api/register', json=body).json()['detail']
    assert '至少 8 位' in c.post('/api/register', json={**body, 'code': code, 'password': 'short'}).json()['detail']
    assert '学号' in c.post('/api/register', json={**body, 'code': code, 'no': '../../x'}).json()['detail']
    assert '姓名' in c.post('/api/register', json={**body, 'code': code, 'name': ' \u202e '}).json()['detail']
    r = c.post('/api/register', json={**body, 'code': code})
    assert r.status_code == 200 and 'httponly' in r.headers['set-cookie'].lower() and 'samesite=strict' in r.headers['set-cookie'].lower()
    assert c.get('/api/state').json()['me'] == {'no': '20269001', 'name': '李四', 'role': 'student'}
    assert '已经注册' in site.open().post('/api/register', json={**body, 'code': code}).json()['detail']
    # 改密码：旧的登录全部失效，自己这边继续能用
    other = site.open()
    assert other.post('/api/login', json={'no': '20269001', 'password': 'student-pass'}).status_code == 200
    assert c.post('/api/password', json={'old': 'wrong', 'new': 'another-pass'}).status_code == 403
    assert c.post('/api/password', json={'old': 'student-pass', 'new': 'another-pass'}).status_code == 200
    assert c.get('/api/state').json()['me'] and other.get('/api/state').json()['me'] is None
    c.post('/api/logout')
    assert c.get('/api/state').json()['me'] is None


def test_wrong_passwords_are_slowed_down(site):
    s = site.student('钱多多')
    c = site.open()
    codes = [c.post('/api/login', json={'no': s.no, 'password': 'guess'}).status_code for _ in range(12)]
    assert codes[:10] == [401] * 10 and codes[10:] == [429] * 2
    assert c.post('/api/login', json={'no': 'nobody', 'password': 'guess'}).json()['detail'] == '学号或密码不对。'
    t = site.teacher()
    me = next(x for x in t.get('/api/teacher/overview').json()['students'] if x['no'] == s.no)
    fresh = t.post(f'/api/teacher/student/{me["id"]}/password').json()['password']
    assert c.post('/api/login', json={'no': s.no, 'password': fresh}).status_code == 200


def test_fill_counts_and_keeps_the_best(site):
    c = site.student('孙小美')
    good, poor = {'kind': 'red', 'motor': 'stop', 'hold': .6}, {'kind': 'all', 'motor': 'run', 'hold': 1}
    assert c.post('/api/fill', json={'module': 'plc', 'values': good}).json() == {'score': 60, 'up': True}
    r = c.post('/api/fill', json={'module': 'plc', 'values': poor}).json()
    assert r['score'] < 60 and not r['up']
    s = c.get('/api/state').json()
    assert s['mine']['plc']['best'] == [60, 'fill'] and s['mine']['plc']['fill']['values'] == good
    me = next(r for r in s['board'] if r.get('me'))
    assert me['total'] == 60 and me['name'] == '孙小美'
    anon = [r['name'] for r in site.open().get('/api/state').json()['board']]
    assert '孙＊＊' in anon and '孙小美' not in anon
    for bad in ({}, {**good, 'hold': 99}, {**good, 'hold': 'x'}, {**good, 'hold': True}, {**good, 'kind': 'blue'}, {**good, 'hold': 1e999}):
        try:
            assert c.post('/api/fill', json={'module': 'plc', 'values': bad}).status_code == 422, bad
        except ValueError:      # 无穷大在 JSON 里本来就发不出去
            pass
    assert c.post('/api/fill', json={'module': 'x', 'values': good}).status_code == 422
    assert c.post('/api/fill', json={'module': 'arm', 'values': {'order': 'AABCD', 'z': 15, 'go': '0'}}).status_code == 422


def test_code_goes_on_the_board(site):
    c = site.student('周正')
    c.post('/api/fill', json={'module': 'car', 'values': {'look': 6, 'straight': 6, 'corner': 5}})
    r = send(c, 'car', CAR)
    assert r['status'] == 'done' and r['score'] == 65.3 and r['best'] and r['left'] == 9 and r['result']['metric'] == 24.97
    s = c.get('/api/state').json()
    assert s['mine']['car']['best'] == [65.3, 'code'] and s['mine']['car']['draft'] == CAR
    # 影子车：给排在后面的人看
    assert c.get('/api/ghost?score=64').json()['name'] == '参考程序'            # 不会追自己
    other = site.student('吴越')
    g = other.get('/api/ghost?score=64').json()
    assert g['name'] == '周正' and g['trace']['done'] and len(g['trace']['frames']) > 100
    assert site.open().get('/api/ghost?score=64').json()['name'] == '周＊'
    # 报错不算次数，也不影响最好成绩
    r = send(c, 'car', 'def control(car):\n    return car.aim(6), 5 +\n')
    assert r['status'] == 'wrong' and r['line'] == 2 and r['left'] == 9
    # 别人看不到代码
    sid = c.get('/api/history/car').json()[-1]['id']
    assert c.get(f'/api/code/{sid}').json()['code'] == CAR
    for path in (f'/api/code/{sid}', f'/api/submission/{sid}'):
        assert other.get(path).status_code == 404
        assert site.teacher().get(path).status_code == 200


def test_students_cannot_use_teacher_pages(site):
    c = site.student('郑和')
    me = site.teacher().get('/api/teacher/overview').json()['students'][0]['id']
    for path in ('overview', 'scores.csv', f'student/{me}'):
        assert c.get('/api/teacher/' + path).status_code == 403
    for path, body in (('settings', {'daily': 99}), ('class-code', {}), (f'student/{me}', {'no': '1', 'name': 'x'}), (f'student/{me}/password', {}), ('mark', {'module': 'car'})):
        assert c.post('/api/teacher/' + path, json=body).status_code == 403


def test_daily_limit_and_one_at_a_time(site):
    c, t = site.student('冯巩'), site.teacher()
    t.post('/api/teacher/settings', json={'daily': 2})
    slow = 'def scan(io, m):\n    for i in range(200000): pass\n    return 1.2, False\n'
    a = c.post('/api/submit', json={'module': 'plc', 'code': slow})
    assert a.status_code == 200
    assert c.post('/api/submit', json={'module': 'car', 'code': CAR}).status_code == 409
    wait(c, a.json()['id'])
    assert send(c, 'plc', PLC)['left'] == 0
    r = c.post('/api/submit', json={'module': 'plc', 'code': PLC})
    assert r.status_code == 429 and '明天再来' in r.json()['detail']
    assert send(c, 'car', CAR)['status'] == 'done'                               # 每个项目分开数
    t.post('/api/teacher/settings', json={'daily': 10, 'open': False})
    assert '暂停' in c.post('/api/submit', json={'module': 'arm', 'code': ARM}).json()['detail']
    t.post('/api/teacher/settings', json={'open': True})
    assert c.post('/api/submit', json={'module': 'arm', 'code': 'x' * 50_000}).status_code == 413
    assert c.post('/api/submit', json={'module': 'arm', 'code': '  \n'}).status_code == 400


def test_teacher_changes_the_100_point_level(site):
    c, t = site.student('陈东'), site.teacher()
    before = send(c, 'plc', PLC)['score']
    assert '先用老师账号' in t.post('/api/teacher/mark', json={'module': 'plc'}).json()['detail']
    assert send(t, 'plc', PLC.replace('1.2, False', '1.1, False'))['status'] == 'done'
    assert '当不了 100 分' in t.post('/api/teacher/mark', json={'module': 'plc'}).json()['detail']
    # 老师交一份更快的：皮带开快一点
    fast = send(t, 'plc', PLC.replace('1.2, False', '1.3, False'))
    print('老师的成绩', fast['result']['metric'], fast['score'])
    r = t.post('/api/teacher/mark', json={'module': 'plc'})
    assert r.status_code == 200, r.text
    s = c.get('/api/state').json()
    after = s['mine']['plc']['best'][0]
    assert after > before and s['k']['plc'] == r.json()['k'] > 1
    assert t.get('/api/teacher/overview').json()['marks']['plc']['mine']['score'] == 100
    assert send(c, 'plc', PLC)['score'] == after                                  # 新交的也按新标准
    t.post('/api/teacher/mark', json={'module': 'plc', 'mine': False})
    assert c.get('/api/state').json()['mine']['plc']['best'][0] == before
    assert '王老师' not in [r['name'] for r in c.get('/api/state').json()['board']]


def test_edit_and_disable_student(site):
    c, t = site.student('=HYPERLINK("x")'), site.teacher()
    c.post('/api/fill', json={'module': 'plc', 'values': {'kind': 'red', 'motor': 'stop', 'hold': .7}})
    me = next(x for x in t.get('/api/teacher/overview').json()['students'] if x['no'] == c.no)
    text = t.get('/api/teacher/scores.csv')
    assert text.content.startswith('\ufeff'.encode()) and 'attachment' in text.headers['content-disposition']
    rows = list(csv.reader(io.StringIO(text.text.lstrip('\ufeff'))))
    row = next(r for r in rows if r[1] == c.no)
    assert row[2] == '\'=HYPERLINK("x")' and len(row) == len(rows[0]) and row[7:9] == ['60.0', '填空'], row
    assert t.post(f'/api/teacher/student/{me["id"]}', json={'no': 'teacher', 'name': '改名'}).status_code == 409
    assert t.post(f'/api/teacher/student/{me["id"]}', json={'no': c.no, 'name': '改名'}).status_code == 200
    assert c.get('/api/state').json()['me']['name'] == '改名'
    t.post(f'/api/teacher/student/{me["id"]}', json={'no': c.no, 'name': '改名', 'disabled': True})
    assert c.get('/api/state').json()['me'] is None
    assert '停用' in c.post('/api/login', json={'no': c.no, 'password': 'student-pass'}).json()['detail']
    assert '改名' not in [r['name'] for r in t.get('/api/state').json()['board']]
    d = t.get(f'/api/teacher/student/{me["id"]}').json()
    assert d['fills'][0]['module'] == 'plc' and d['disabled']


def test_board_settings(site):
    t, v = site.teacher(), site.open()
    t.post('/api/teacher/settings', json={'bots': False, 'guest_names': True})
    names = [r['name'] for r in v.get('/api/state').json()['board']]
    assert not [n for n in names if n.startswith('陪练')] and '孙小美' in names
    t.post('/api/teacher/settings', json={'bots': True, 'guest_names': False})
    assert t.post('/api/teacher/settings', json={'daily': 0}).status_code == 422


def test_judge_restart_loses_nothing(site, judge_service):
    c, t = site.student('褚时'), site.teacher()
    judge_service.stop()
    assert c.post('/api/fill', json={'module': 'plc', 'values': {'kind': 'red', 'motor': 'stop', 'hold': .93}}).status_code == 503
    sid = c.post('/api/submit', json={'module': 'arm', 'code': ARM}).json()['id']
    time.sleep(1.5)
    assert c.get(f'/api/submission/{sid}').json()['status'] == 'queued'
    assert not t.get('/api/teacher/overview').json()['queue']['alive']
    judge_service.start()
    r = wait(c, sid)
    assert r['status'] == 'done' and r['score'] > 45
    assert t.get('/api/teacher/overview').json()['queue']['alive']


def test_whole_class_at_once(site):
    people = [site.student(f'学生{i}') for i in range(16)]
    ids, start = [None] * 16, time.time()

    def go(i):
        m = ('car', 'plc', 'arm', 'gomoku')[i % 4]
        ids[i] = people[i].post('/api/submit', json={'module': m, 'code': GOOD[m]}).json()['id']
    threads = [threading.Thread(target=go, args=(i,)) for i in range(16)]
    [x.start() for x in threads]
    [x.join() for x in threads]
    ahead = people[15].get(f'/api/submission/{ids[15]}').json()
    done = [wait(people[i], ids[i], 200) for i in range(16)]
    assert all(r['status'] == 'done' for r in done)
    assert len({r['score'] for r in done}) == 4                                   # 同样的代码，分数一样
    print('16 份一起交，全部出分用了', round(time.time() - start, 1), '秒；最后一位看到前面还有', ahead.get('ahead'), '份')


def test_files(site):
    c = site.open()
    r = c.get('/py-0.29.4/pyodide.asm.wasm', headers={'Accept-Encoding': 'identity'})
    assert r.headers['content-type'] == 'application/wasm' and 'immutable' in r.headers['cache-control']
    w = c.get('/engine/referee.js')
    assert w.status_code == 200 and c.get('/engine/referee.js', headers={'If-None-Match': w.headers['etag']}).status_code == 304
    for path in ('/../app.py', '/%2e%2e/app.py', '/..%2fstore.py', '/engine/../../judge.py', '/engine', '/nope.js', '/.git/config', '/a%00b.js'):
        assert c.get(path).status_code == 404, path
    assert "frame-ancestors 'self'" in c.get('/engine/referee.js').headers['content-security-policy']
