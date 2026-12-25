"""服务器上用的小命令。例：python manage.py teacher"""
import argparse
import getpass
import gzip
import shutil
import sys
import time
from pathlib import Path

import store
from store import db, now

ROOT = Path(__file__).resolve().parent


def ask_password():
    a = getpass.getpass('密码（至少 10 位，输入时屏幕上不显示）：')
    if not 10 <= len(a) <= 128:
        sys.exit('密码长度要在 10 到 128 位之间。')
    if a != getpass.getpass('再输一次：'):
        sys.exit('两次输入的不一样。')
    return store.hash_password(a)


def teacher():
    """新建老师账号。"""
    no = input('老师账号（字母或数字，例如 teacher）：').strip()
    if not no or len(no) > 20 or not no.replace('-', '').replace('_', '').isalnum() or not no.isascii():
        sys.exit('账号是 2 到 20 位的字母或数字。')
    name = input('显示的名字（直接回车就用“老师”）：').strip() or '老师'
    with db() as c:
        if c.execute('SELECT 1 FROM users WHERE no=?', (no,)).fetchone():
            sys.exit('这个账号已经有了。要改密码请用：python manage.py password')
    stored = ask_password()
    with db(write=True) as c:
        c.execute("INSERT INTO users(no,name,password,role,created) VALUES(?,?,?,'teacher',?)", (no, name, stored, now()))
    print(f'老师账号 {no} 建好了。登录后点“老师”页，就能开放注册、拿到班级码。')


def password():
    """重设任何一个账号的密码。"""
    no = input('要重设密码的账号或学号：').strip()
    with db() as c:
        u = c.execute('SELECT id, name FROM users WHERE no=?', (no,)).fetchone()
    if not u:
        sys.exit('没有这个账号。')
    stored = ask_password()
    with db(write=True) as c:
        c.execute('UPDATE users SET password=? WHERE id=?', (stored, u['id']))
        c.execute('DELETE FROM sessions WHERE user_id=?', (u['id'],))
        store.unlock(c, no)
    print(f'{u["name"]} 的密码改好了。')


def backup():
    """马上备份一次数据库（平时每天会自动备份）。"""
    print('备份好了：', store.backup())


def new_term():
    """新学期：先备份，再清掉所有学生和成绩。老师账号和设置留着。"""
    with db() as c:
        n = c.execute("SELECT COUNT(*) FROM users WHERE role='student'").fetchone()[0]
    print(f'会清掉 {n} 个学生账号和他们的全部成绩。老师账号和设置不动，清之前会自动备份。')
    if input('确定的话请输入 新学期：').strip() != '新学期':
        sys.exit('没有动任何东西。')
    backup()
    with db(write=True) as c:
        c.execute("DELETE FROM users WHERE role='student'")
        c.execute("UPDATE settings SET value='' WHERE key='class_code'")
    print('清好了。去“老师”页生成新的班级码，就可以开始了。')


def pack():
    """把大一点的网页文件先压缩好，学生打开更快。"""
    n = 0
    for f in sorted((ROOT / 'web').rglob('*')):
        if f.suffix in ('.js', '.css', '.html', '.json', '.py', '.wasm') and f.is_file() and f.stat().st_size > 2000:
            g = f.with_name(f.name + '.gz')
            with f.open('rb') as a, g.open('wb') as raw, gzip.GzipFile(filename='', mode='wb', fileobj=raw, compresslevel=9, mtime=0) as b:
                shutil.copyfileobj(a, b)
            n += 1
    for f in sorted((ROOT / 'web').rglob('*.br')):      # 随代码带来的 .br 不能比原文件旧
        f.touch()
    print(f'压缩了 {n} 个网页文件。')


def has_teacher():
    """有没有老师账号（安装脚本用）。"""
    with db() as c:
        sys.exit(not c.execute("SELECT 1 FROM users WHERE role='teacher' AND disabled=0").fetchone())


def check():
    """自检：算分对不对，学生代码关不关得住。"""
    from app import JudgeDown, judge
    for left in range(40, -1, -1):
        try:
            judge({'kind': 'ping'}, timeout=3)
            break
        except JudgeDown as e:
            if not left:
                sys.exit(f'算分服务没有启动：{e}')
            time.sleep(.5)
    bad = []

    def expect(what, fine):
        print(('  通过  ' if fine else '  不对  ') + what)
        if not fine:
            bad.append(what)
    m = judge({'kind': 'fill', 'module': 'plc', 'values': {'kind': 'red', 'motor': 'stop', 'hold': .6}})
    expect('填空算分', m.get('result', {}).get('score') == 60)
    body = 'def control(car):\n    if car.bend(15) > 60:\n        speed = 5\n    else:\n        speed = 6\n    return car.aim(6), speed\n'
    t = time.time()
    m = judge({'kind': 'code', 'module': 'car', 'code': body})
    expect(f'函数算分（一份用了 {time.time() - t:.1f} 秒）', m.get('result', {}).get('score') == 40.9)
    if m['event'] != 'done':
        print('       ', m)
    tricks = {
        '读账号数据库': f'js.Deno.readFileSync("{store.DB}")', '读系统文件': 'js.Deno.readTextFileSync("/etc/passwd")', '读环境变量': 'js.Deno.env.toObject()',
        '写文件': 'js.Deno.writeTextFileSync("/tmp/arena-check", "x")', '运行系统命令': 'js.eval(\'new Deno.Command("id").outputSync().stdout.length\')', '连网络': 'js.eval(\'Deno.listen({port: 0}).addr.port\')',
    }
    for what, line in tricks.items():
        m = judge({'kind': 'code', 'module': 'car', 'code': f'import js\nx = {line}\n' + body})
        expect(f'学生代码不能{what}', m['event'] == 'wrong')
    t = time.time()
    m = judge({'kind': 'code', 'module': 'car', 'code': 'def control(car):\n    while True:\n        pass\n'})
    expect('死循环会被停掉', m['event'] == 'wrong' and time.time() - t < 20)
    if bad:
        sys.exit('自检没有通过：' + '、'.join(bad))
    print('自检全部通过。')


COMMANDS = {'teacher': teacher, 'password': password, 'backup': backup, 'new-term': new_term, 'check': check, 'pack': pack, 'has-teacher': has_teacher}

if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter,
                                epilog='\n'.join(f'  {k:12} {f.__doc__}' for k, f in COMMANDS.items()))
    p.add_argument('command', choices=COMMANDS)
    a = p.parse_args()
    if a.command not in ('pack', 'backup'):            # 更新前的备份，要留升级之前的样子
        store.migrate()
    try:
        COMMANDS[a.command]()
    except (KeyboardInterrupt, EOFError):
        sys.exit('\n没有做任何改动。')
