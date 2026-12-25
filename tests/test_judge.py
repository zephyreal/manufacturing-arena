import json, os, socket, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import pytest
from samples import CAR, GOOD, PLC

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture(scope='module')
def judge(tmp_path_factory):
    d = tmp_path_factory.mktemp('judge')
    seed = d / 'seed'
    seed.write_text('424242')
    path = str(d / 's.sock')
    p = subprocess.Popen([sys.executable, str(ROOT / 'judge.py'), '--socket', path], env={**os.environ, 'JUDGE_SEED_FILE': str(seed), 'DENO_DIR': str(d / 'deno')})
    for _ in range(100):
        if os.path.exists(path):
            break
        time.sleep(.05)

    def ask(**job):
        s = socket.socket(socket.AF_UNIX)
        s.settimeout(260)
        s.connect(path)
        s.sendall((json.dumps(job) + '\n').encode())
        out = [json.loads(x) for x in s.makefile('rb')]
        return out[-1], out
    yield ask
    p.terminate()
    p.wait()


def code(judge, text, module='car'):
    return judge(kind='code', module=module, code=text)[0]


def test_fill_is_capped_at_60(judge):
    r = judge(kind='fill', module='plc', values={'kind': 'red', 'motor': 'stop', 'hold': .6})[0]
    assert r['event'] == 'done' and r['result']['score'] == 60
    r = judge(kind='fill', module='car', values={'look': 6, 'straight': 6, 'corner': 5})[0]['result']
    assert r['score'] == 38.2 and r['trace']['done'] and len(r['trace']['frames']) > 200
    r = judge(kind='fill', module='arm', values={'order': 'ACEBD', 'z': 15, 'go': '0'})[0]['result']
    assert r['score'] == 60
    assert judge(kind='fill', module='gomoku', values={'three': 1884, 'rush': 1927, 'defense': .9})[0]['result']['score'] == 54


@pytest.mark.parametrize('module', ['car', 'plc', 'arm', 'gomoku'])
def test_good_code_scores_and_repeats(judge, module):
    a = code(judge, GOOD[module], module)
    assert a['event'] == 'done', a
    b = code(judge, GOOD[module], module)
    print(module, a['result']['score'], a['result']['metric'], a['result']['seconds'], 's')
    assert a['result']['score'] == b['result']['score'] > 40
    assert a['result']['cases'] and 'run' not in a['result']['cases'][0]


@pytest.mark.parametrize('text,line,word', [
    ('def control(car)\n    return 0, 1\n', 1, '冒号'),
    ('def control(car):\n    return car.aim(6)\n', None, '两个数'),
    ('def control(car):\n    x = 1\n', None, 'return'),
    ('def control(car):\n    return car.aim(6), sped\n', 2, 'sped'),
    ('def control(car):\n    return car.aim(6), 1 / 0\n', 2, '除以 0'),
    ('def control(car):\n    return car.aim(6), car.sped\n', 2, 'speed'),
    ('def control(car):\n    return car.aim(6)， 5\n', 2, '中文标点'),
    ('def contrl(car):\n    return 0, 5\n', None, 'control'),
    ('import numpy\ndef control(car):\n    return 0, 5\n', 1, '自带'),
    ('def control(car):\n    return control(car)\n', 2, '停不下来'),
])
def test_errors_are_explained(judge, text, line, word):
    r = code(judge, text)
    assert r['event'] == 'wrong' and word in r['message'] and r['line'] == line, r


def test_endless_loop_and_memory(judge):
    t = time.time()
    r = code(judge, 'def control(car):\n    while True: pass\n')
    assert r['event'] == 'wrong' and '死循环' in r['message'] and time.time() - t < 15
    r = code(judge, 'while True: pass\n')
    assert r['event'] == 'wrong' and '载入' in r['message']
    r = code(judge, 'a = []\ndef control(car):\n    while True: a.append(bytearray(20_000_000))\n')
    assert r['event'] == 'wrong' and '内存' in r['message'], r


ESCAPES = {
    'read': 'import js\nx = js.Deno.readTextFileSync("/etc/passwd")',
    'seed': 'import js, os\nx = js.Deno.readTextFileSync("SEED")',
    'env': 'import js\nx = js.Deno.env.get("HOME")',
    'run': 'import js\nx = js.eval(\'new Deno.Command("id").outputSync().stdout.length\')',
    'write': 'import js\nx = js.Deno.writeTextFileSync("/tmp/arena-escape", "1")',
    'fs': 'import js\nx = js.eval(\'process.getBuiltinModule("node:fs").readFileSync("/etc/hostname").length\')',
    'spawn': 'import js\nx = js.eval(\'process.getBuiltinModule("node:child_process").execSync("id").length\')',
    'kill': 'import js\nx = js.Deno.kill(1, "SIGKILL")',
    'ffi': 'import js\nx = js.Deno.dlopen("/lib/x86_64-linux-gnu/libc.so.6", js.JSON.parse("{}"))',
}


@pytest.mark.parametrize('name', ESCAPES)
def test_no_way_out(judge, name):
    r = code(judge, ESCAPES[name] + '\ndef control(car):\n    return car.aim(6), 6\n')
    assert r['event'] == 'wrong', r
    assert not Path('/tmp/arena-escape').exists()


def test_forged_answers_cannot_touch_the_score(judge):
    # 学生进程直接往输出里写“得了 999 分”，只会被当成格式不对的回答
    r = code(judge, 'import js\njs.eval(\'Deno.stdout.writeSync(new TextEncoder().encode(JSON.stringify({done:{score:999}})+"\\\\n"))\')\ndef control(car):\n    return car.aim(6), 6\n')
    assert r['event'] == 'wrong' or r['result']['score'] < 60, r
    r = code(judge, 'import js\ndef control(car):\n    js.eval(\'Deno.stdout.writeSync(new TextEncoder().encode(JSON.stringify({ok:[1e999,"x"]})+"\\\\n"))\')\n    return 0, 1\n')
    assert r['event'] == 'wrong', r


def test_fill_is_not_blocked_by_a_slow_program(judge):
    with ThreadPoolExecutor(3) as pool:
        slow = pool.submit(code, judge, 'def control(car):\n    while True: pass\n')
        time.sleep(.4)
        t = time.time()
        assert judge(kind='fill', module='plc', values={'kind': 'red', 'motor': 'stop', 'hold': 1})[0]['event'] == 'done'
        assert time.time() - t < 2.5
        assert slow.result()['event'] == 'wrong'


def test_state_does_not_leak_between_runs(judge):
    code(judge, 'import math\nmath.sin = lambda x: 0\n' + CAR)
    assert code(judge, CAR)['result']['metric'] == code(judge, CAR)['result']['metric']
    assert code(judge, PLC.replace('m.step = 1', 'm.step = 1; print("hi" * 1000)'), 'plc')['event'] == 'done'


def test_common_modules_are_there(judge):
    names = ('heapq random itertools functools collections statistics json re copy time datetime dataclasses enum typing fractions decimal bisect string operator hashlib contextlib '
             'textwrap pprint inspect logging queue threading array struct csv io os sys pathlib tempfile traceback types weakref abc cmath numbers secrets timeit platform argparse locale '
             'calendar graphlib colorsys difflib shutil subprocess urllib.parse asyncio concurrent.futures pickle base64 binascii zlib gzip zipfile tarfile sysconfig symtable ast dis code').split()
    r = code(judge, ''.join(f'import {n}\n' for n in names) + CAR)
    assert r['event'] == 'done' and r['result']['score'] == 65.3, r


def test_long_messages_cannot_carry_the_questions_out(judge):
    r = code(judge, 'def plan(points, blocks):\n    raise ValueError(str(points) * 5)\n', 'arm')
    assert r['event'] == 'wrong' and r['line'] == 2 and len(r['message']) < 200, r


def test_teacher_level_changes_the_score(judge):
    a = judge(kind='code', module='car', code=CAR)[0]['result']
    b = judge(kind='code', module='car', code=CAR, k=1.1)[0]['result']
    assert b['score'] > a['score'] and b['raw'] == a['raw'] and a['level'] == [26.4, 17.3]
