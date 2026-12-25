import os, signal, subprocess, sys, tempfile, time
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
BOX = Path(tempfile.mkdtemp(prefix='arena-test-'))
os.environ.update(DATA_DIR=str(BOX / 'data'), JUDGE_SOCKET=str(BOX / 'judge.sock'))


class Judge:
    """真的算分服务，可以关掉再打开。"""
    def __init__(self):
        self.p = None

    def start(self):
        (BOX / 'seed').write_text('424242')
        self.p = subprocess.Popen([sys.executable, str(ROOT / 'judge.py'), '--socket', os.environ['JUDGE_SOCKET']],
                                  env={**os.environ, 'JUDGE_SEED_FILE': str(BOX / 'seed'), 'DENO_DIR': str(BOX / 'deno')}, stdout=subprocess.DEVNULL)
        for _ in range(100):
            if os.path.exists(os.environ['JUDGE_SOCKET']):
                return
            time.sleep(.05)

    def stop(self):
        if self.p:
            self.p.send_signal(signal.SIGKILL)
            self.p.wait()
            Path(os.environ['JUDGE_SOCKET']).unlink(missing_ok=True)
            self.p = None


@pytest.fixture(scope='session')
def judge_service():
    j = Judge()
    j.start()
    yield j
    j.stop()


H = {'X-App-Request': '1'}


@pytest.fixture(scope='session')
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
        c.phone = f'138{self.n:08d}'
        r = c.post('/api/register', json={'no': c.no, 'name': name, 'phone': c.phone, 'password': 'student-pass', 'code': ' ' + code.lower() + ' '})
        assert r.status_code == 200, r.text
        return c
