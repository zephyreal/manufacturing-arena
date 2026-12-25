"""数据库：一个 SQLite 文件，放在 DATA_DIR。"""
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

DATA = Path(os.environ.get('DATA_DIR') or Path(__file__).parent / 'data')
DB = DATA / 'arena.sqlite3'
MODULES = ('gomoku', 'car', 'plc', 'arm')
DEFAULTS = {'class_code': '', 'daily': '10', 'open': '1', 'bots': '1', 'guest_names': '0'}

SCHEMA = '''
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, no TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student', disabled INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires REAL NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fills(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, module TEXT NOT NULL, vals TEXT NOT NULL,
  score REAL NOT NULL, times INTEGER NOT NULL DEFAULT 1, updated TEXT NOT NULL, PRIMARY KEY(user_id, module));
CREATE TABLE IF NOT EXISTS subs(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, module TEXT NOT NULL,
  code TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', tries INTEGER NOT NULL DEFAULT 0,
  score REAL, result TEXT, error TEXT, line INTEGER, created TEXT NOT NULL, finished TEXT);
CREATE INDEX IF NOT EXISTS subs_queue ON subs(status, id);
CREATE INDEX IF NOT EXISTS subs_user ON subs(user_id, module, id);
CREATE TABLE IF NOT EXISTS best(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, module TEXT NOT NULL, score REAL NOT NULL,
  kind TEXT NOT NULL, sub_id INTEGER, vals TEXT, trace TEXT, reached TEXT NOT NULL, PRIMARY KEY(user_id, module));
CREATE TABLE IF NOT EXISTS drafts(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, module TEXT NOT NULL, code TEXT NOT NULL,
  updated TEXT NOT NULL, PRIMARY KEY(user_id, module));
CREATE TABLE IF NOT EXISTS throttle(bucket TEXT NOT NULL, stamp REAL NOT NULL);
CREATE INDEX IF NOT EXISTS throttle_i ON throttle(bucket, stamp);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, user_id INTEGER, action TEXT NOT NULL, target TEXT NOT NULL, created TEXT NOT NULL);
'''


@contextmanager
def db(write=False):
    c = sqlite3.connect(DB, timeout=20, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.execute('PRAGMA foreign_keys=ON')
    try:
        c.execute('BEGIN IMMEDIATE' if write else 'BEGIN')
        yield c
        c.execute('COMMIT')
    except BaseException:
        if c.in_transaction:
            c.execute('ROLLBACK')
        raise
    finally:
        c.close()


def migrate():
    DATA.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(DB, timeout=20)
    try:
        c.executescript(SCHEMA)
        c.execute('BEGIN IMMEDIATE')
        # 第一版的账号没有手机号，补上这一列
        if 'phone' not in {r[1] for r in c.execute('PRAGMA table_info(users)')}:
            c.execute("ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''")
        c.execute("CREATE UNIQUE INDEX IF NOT EXISTS users_phone ON users(phone) WHERE phone<>''")
        for k, v in DEFAULTS.items():
            c.execute('INSERT OR IGNORE INTO settings VALUES(?,?)', (k, v))
        c.commit()
    finally:
        c.close()


def recover():
    """网站启动时调用：上次停机时算到一半的，重新排队。"""
    with db(write=True) as c:
        c.execute("UPDATE subs SET status='queued' WHERE status='running'")


def unlock(c, no):
    """重设密码以后，清掉这个账号输错的记录。"""
    c.execute('DELETE FROM throttle WHERE bucket IN (?,?) OR substr(bucket, 1, ?)=?', (f'login:{no}', f'recover:{no}', len(f'login:{no}@'), f'login:{no}@'))


def backup(keep=10):
    """备份数据库，网站开着也能备份。只留最近 10 份。"""
    folder = DATA / 'backups'
    folder.mkdir(parents=True, exist_ok=True)
    f = folder / f'arena-{datetime.now():%Y%m%d-%H%M%S}.sqlite3'
    src, dst = sqlite3.connect(DB, timeout=20), sqlite3.connect(f)
    try:
        with dst:
            src.backup(dst)
    finally:
        src.close()
        dst.close()
    f.chmod(0o600)
    for old in sorted(folder.glob('arena-*.sqlite3'))[:-keep]:
        old.unlink()
    return f


def now():
    return datetime.now().isoformat(timespec='milliseconds')


def hash_password(password):
    salt = secrets.token_bytes(16)
    return salt.hex() + ':' + hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1).hex()


def check_password(password, stored):
    salt, want = stored.split(':')
    return hmac.compare_digest(want, hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1).hex())


NOBODY = hash_password(secrets.token_hex(8))           # 账号不存在时也照样算一遍，让两种失败看起来一样


def new_code(n=6):
    """班级码和临时密码：去掉容易看混的字母数字。"""
    return ''.join(secrets.choice('ABCDEFGHJKMNPQRSTUVWXYZ23456789') for _ in range(n))


def settings(c):
    return {**DEFAULTS, **{r['key']: r['value'] for r in c.execute('SELECT key, value FROM settings')}}


def keep_best(c, user_id, module, score, kind, *, sub_id=None, vals=None, trace=None):
    """只在更高分时更新。返回是否刷新了最好成绩。"""
    old = c.execute('SELECT score FROM best WHERE user_id=? AND module=?', (user_id, module)).fetchone()
    if old and score <= old['score']:
        return False
    c.execute('INSERT INTO best(user_id,module,score,kind,sub_id,vals,trace,reached) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(user_id,module) DO UPDATE SET '
              'score=excluded.score,kind=excluded.kind,sub_id=excluded.sub_id,vals=excluded.vals,trace=excluded.trace,reached=excluded.reached',
              (user_id, module, score, kind, sub_id, json.dumps(vals) if vals is not None else None, json.dumps(trace, separators=(',', ':')) if trace else None, now()))
    return True


def ranking(c):
    """按总分排，同分的先到先得。"""
    people = {}
    for r in c.execute("SELECT u.id, u.no, u.name, b.module, b.score, b.kind, b.reached FROM users u JOIN best b ON b.user_id=u.id WHERE u.role='student' AND u.disabled=0"):
        p = people.setdefault(r['id'], {'id': r['id'], 'no': r['no'], 'name': r['name'], 'scores': {}, 'reached': {}})
        p['scores'][r['module']] = [r['score'], r['kind']]
        p['reached'][r['module']] = r['reached']
    for p in people.values():
        p['total'] = round(sum(s for s, _ in p['scores'].values()), 1)
        p['last'] = max(p['reached'].values())
    return sorted(people.values(), key=lambda p: (-p['total'], p['last']))
