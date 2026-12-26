"""注册时填的手机号，以及忘了密码时用学号加手机号换新密码。"""
import csv, io, os, sqlite3, subprocess, sys, threading
import pytest
from conftest import ROOT


def find(t, no):
    return next(x for x in t.get('/api/teacher/overview').json()['students'] if x['no'] == no)


def login(site, no, password): 
    return site.open().post('/api/login', json={'no': no, 'password': password}).status_code


def later():
    """假装过了一个多小时。"""
    import store
    with store.db(write=True) as c:
        c.execute('UPDATE throttle SET stamp=stamp-3700')


def test_register_needs_a_phone(site):
    code = site.teacher().post('/api/teacher/class-code', json={}).json()['code']
    c, body = site.open(), {'no': '20267001', 'name': '赵一', 'phone': '13700007001', 'password': 'student-pass', 'code': code}
    assert c.post('/api/register', json={k: v for k, v in body.items() if k != 'phone'}).status_code == 422
    for bad in ('', ' ', '12345', '1380013800', '138001380000', '23800138000', 'abc', '+86', '１３８'):
        assert '手机号不对' in c.post('/api/register', json={**body, 'phone': bad}).json()['detail'], bad
    assert c.post('/api/register', json={**body, 'phone': '＋８６ 137－0000－7001'}).status_code == 200
    assert c.get('/api/state').json()['me']['phone'] == '137****7001'
    assert login(site, '13700007001', 'student-pass') == 401                     # 登录只认学号


def test_phone_stays_private(site):
    s, other, t = site.student('钱二'), site.student('孙三'), site.teacher()
    for who in (site.open(), other, s):
        assert s.phone not in who.get('/api/state').text                          # 连自己也只看到一半
    assert t.get(f"/api/teacher/student/{find(t, s.no)['id']}").json()['phone'] == s.phone
    assert s.no in t.get('/api/teacher/scores.csv').text and s.phone not in t.get('/api/teacher/scores.csv').text      # 成绩表常会发到群里
    assert t.get('/api/state').json()['me']['phone'] == ''


@pytest.mark.parametrize('typed', ['{}', '+86 {}', ' {} '])
def test_recover_with_both_numbers(site, typed):
    s, c = site.student('王八一'), site.open()
    body = {'no': f' {s.no} ', 'phone': typed.format(s.phone), 'password': 'brand-new-pass'}
    assert '至少 8 位' in c.post('/api/recover', json={**body, 'password': 'short'}).json()['detail']
    assert '手机号不对' in c.post('/api/recover', json={**body, 'phone': '138'}).json()['detail']
    r = c.post('/api/recover', json=body)
    assert r.status_code == 200, r.text
    assert c.get('/api/state').json()['me']['no'] == s.no                          # 改完顺便登录
    assert s.get('/api/state').json()['me'] is None                                # 别处的登录全部失效
    assert login(site, s.no, 'student-pass') == 401 and login(site, s.no, 'brand-new-pass') == 200


def test_one_number_is_not_enough(site):
    s, other = site.student('冯九'), site.student('陈十')
    tries = [{'no': s.no, 'phone': other.phone}, {'no': other.no, 'phone': s.phone}, {'no': 'nobody', 'phone': s.phone}, {'no': s.phone, 'phone': s.phone}, {'no': s.no, 'phone': '19912345678'}]
    said = [site.open().post('/api/recover', json={**x, 'password': 'hacker-pass'}) for x in tries]
    assert {r.status_code for r in said} == {400} and len({r.text for r in said}) == 1          # 看不出是哪个不对
    assert login(site, s.no, 'student-pass') == login(site, other.no, 'student-pass') == 200


def test_account_without_phone_and_teacher_are_out(site):
    s, t = site.student('卫青'), site.teacher()
    assert t.post(f"/api/teacher/student/{find(t, s.no)['id']}", json={'no': s.no, 'name': '卫青', 'phone': ''}).status_code == 200
    assert t.post('/api/phone', json={'phone': '13300003300', 'password': 'teacher-pass-1'}).status_code == 200
    for body in ({'no': s.no, 'phone': ''}, {'no': s.no, 'phone': s.phone}, {'no': 'teacher', 'phone': '13300003300'}):
        assert site.open().post('/api/recover', json={**body, 'password': 'hacker-pass'}).status_code == 400
    assert login(site, 'teacher', 'teacher-pass-1') == 200


def test_phone_cannot_be_guessed(site):
    s, t, got = site.student('楚天'), site.teacher(), []
    body = {'no': s.no, 'password': 'hacker-pass'}

    def go(i):
        got.append(site.open().post('/api/recover', json={**body, 'phone': f'1990000{i:04d}'}).status_code)
    T = [threading.Thread(target=go, args=(i,)) for i in range(16)]
    [x.start() for x in T]
    [x.join() for x in T]
    assert sorted(got) == [400] * 5 + [429] * 11                                   # 一起试也只有 5 次
    r = site.open().post('/api/recover', json={**body, 'phone': s.phone})
    assert r.status_code == 429 and '过一小时' in r.json()['detail']               # 对的也要等
    assert login(site, s.no, 'student-pass') == 200                                # 不影响正常登录
    later()
    assert site.open().post('/api/recover', json={**body, 'phone': s.phone}).status_code == 200
    # 老师重置密码，马上就能再试
    for i in range(6):
        go(i)
    assert got[-1] == 429
    t.post(f"/api/teacher/student/{find(t, s.no)['id']}/password")
    assert site.open().post('/api/recover', json={**body, 'phone': s.phone}).status_code == 200


def test_disabled_account(site):   
    s, t = site.student('魏征'), site.teacher()
    path, base = f"/api/teacher/student/{find(t, s.no)['id']}", {'no': s.no, 'name': '魏征'}
    t.post(path, json={**base, 'disabled': True})
    r = site.open().post('/api/recover', json={'no': s.no, 'phone': s.phone, 'password': 'brand-new-pass'})
    assert r.status_code == 403 and '停用' in r.json()['detail']
    t.post(path, json=base)
    assert login(site, s.no, 'student-pass') == 200


def test_change_phone_needs_the_password(site):
    s, other = site.student('李四光'), site.student('周五')
    body = {'phone': '13600006001', 'password': 'student-pass'}
    assert site.open().post('/api/phone', json=body).status_code == 401
    assert s.post('/api/phone', json={**body, 'password': 'wrong'}).status_code == 403
    assert '别的账号' in s.post('/api/phone', json={**body, 'phone': other.phone}).json()['detail']
    assert s.get('/api/state').json()['me']['phone'][-4:] == s.phone[-4:]
    assert s.post('/api/phone', json=body).status_code == 200
    assert s.get('/api/state').json()['me']['phone'] == '136****6001'
    new = {'no': s.no, 'password': 'brand-new-pass'}
    assert site.open().post('/api/recover', json={**new, 'phone': s.phone}).status_code == 400
    assert site.open().post('/api/recover', json={**new, 'phone': '13600006001'}).status_code == 200


def test_teacher_sees_and_edits(site):
    s, t = site.student('白起', no='202612345678'), site.teacher()
    path, base = f"/api/teacher/student/{find(t, s.no)['id']}", {'no': s.no, 'name': '白起'}
    assert t.get(path).json()['recovered'] is None and find(t, s.no)['phone'] == s.phone
    assert t.post(path, json=base).status_code == 200 and t.get(path).json()['phone'] == s.phone       # 没传就不动
    assert t.post(path, json={**base, 'phone': '135 0000 5001'}).status_code == 200
    assert '手机号不对' in t.post(path, json={**base, 'phone': '1'}).json()['detail']
    other = site.student('廉颇')
    assert '手机号已经有人用' in t.post(path, json={**base, 'phone': other.phone}).json()['detail']
    assert '学号已经有人用' in t.post(path, json={**base, 'no': other.no}).json()['detail']
    assert site.open().post('/api/recover', json={'no': s.no, 'phone': '13500005001', 'password': 'brand-new-pass'}).status_code == 200
    assert t.get(path).json()['recovered'][:4].isdigit()
    row = next(r for r in csv.reader(io.StringIO(t.get('/api/teacher/scores.csv').text.lstrip('\ufeff'))) if r[2] == '白起')
    assert row[1] == '="202612345678"'                   # 12 位学号，Excel 里不会变成 2.02E+11
    assert t.post(path, json={**base, 'phone': ''}).status_code == 200 and t.get(path).json()['phone'] == ''


def test_old_database_is_upgraded(tmp_path):
    """第一版的数据库没有手机号这一列，里面已经有人。"""
    c = sqlite3.connect(tmp_path / 'arena.sqlite3', isolation_level=None)
    c.execute('PRAGMA journal_mode=WAL')
    c.execute("CREATE TABLE users(id INTEGER PRIMARY KEY, no TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student', disabled INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL)")
    c.executemany('INSERT INTO users(no,name,password,created) VALUES(?,?,?,?)', [('1', '甲', 'x', ''), ('2', '乙', 'y', '')])
    # 更新的时候，网站和管理命令可能同时在升级
    T = [subprocess.Popen([sys.executable, '-c', 'import store; store.migrate(); store.migrate()'], cwd=ROOT, env={**os.environ, 'DATA_DIR': str(tmp_path)}) for _ in range(6)]
    assert [x.wait() for x in T] == [0] * 6
    assert c.execute('SELECT no,name,phone FROM users').fetchall() == [('1', '甲', ''), ('2', '乙', '')]
    c.execute("UPDATE users SET phone='13800138000' WHERE no='1'")
    with pytest.raises(sqlite3.IntegrityError):
        c.execute("UPDATE users SET phone='13800138000' WHERE no='2'")
    c.execute("INSERT INTO users(no,name,password,created) VALUES('3','丙','z','')")          # 换回第一版的程序，也还能注册
    c.close()
