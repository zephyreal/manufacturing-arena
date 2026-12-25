"""算分服务。

只接本机套接字上的活，不接触数据库、账号和网络。每份学生代码都在一个新的隔离进程里运行：
裁判进程（平台代码）和学生进程分开，互相看不到，中间只由这里递一行行的 JSON。
"""
import argparse
import json
import os
import select
import signal
import socketserver
import subprocess
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DENO = os.environ.get('DENO') or str(Path(sys.prefix) / 'bin' / 'deno')
CACHE = os.environ.get('DENO_DIR') or '/tmp/arena-deno'
MODULES = ('gomoku', 'car', 'plc', 'arm')
START_S, ASK_S, TOTAL_S, FOE_S = 40, 3.0, 200, 60      # 启动、每次回答、整份、陪练思考，单位秒
BUDGET_MS = 90_000                                     # 五子棋：学生这边一共能想多久
MEMORY = int(os.environ.get('JUDGE_MEMORY_MB', '450')) * 1024 * 1024
code_lane = threading.Semaphore(int(os.environ.get('JUDGE_JOBS', '1')))
fill_lane = threading.Semaphore(2)


class Stop(Exception):
    """学生代码的问题，要告诉学生。"""
    def __init__(self, message, line=None):
        super().__init__(message)
        self.line = line


class Process:
    def __init__(self, script, reads, memory=None):
        args = [DENO, 'run', '--quiet', '--no-prompt', '--no-remote', '--no-npm', '--no-config', '--no-lock', '--unstable-detect-cjs',
                '--allow-read=' + ','.join(str(ROOT / r) for r in reads), '--v8-flags=--max-old-space-size=256', str(ROOT / 'box' / script)]
        self.p = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, start_new_session=True, cwd='/',
                                  env={'DENO_DIR': CACHE, 'NO_COLOR': '1', 'LANG': 'C.UTF-8', 'DENO_NO_UPDATE_CHECK': '1'})
        try:                                            # 内存不够时，先结束它而不是网站
            Path(f'/proc/{self.p.pid}/oom_score_adj').write_text('1000')
        except OSError:
            pass
        self.held, self.fd, self.memory, self.fat = b'', self.p.stdout.fileno(), memory, False
        if memory:
            threading.Thread(target=self._watch, daemon=True).start()

    def _watch(self):
        page = os.sysconf('SC_PAGE_SIZE')
        while self.p.poll() is None:
            try:
                if int(Path(f'/proc/{self.p.pid}/statm').read_text().split()[1]) * page > self.memory:
                    self.fat = True
                    return self.kill()
            except (OSError, IndexError, ValueError):
                return
            time.sleep(.05)

    def send(self, line: bytes):
        try:
            self.p.stdin.write(line)
            self.p.stdin.flush()
        except (BrokenPipeError, ValueError):
            pass

    def line(self, seconds):
        """读一行；超时返回 None，进程结束返回 b''。"""
        end = time.monotonic() + seconds
        while True:
            i = self.held.find(b'\n')
            if i >= 0:
                out, self.held = self.held[:i + 1], self.held[i + 1:]
                return out
            left = end - time.monotonic()
            if left <= 0:
                return None
            if select.select([self.fd], [], [], left)[0]:
                got = os.read(self.fd, 65536)
                if not got:
                    return b''
                self.held += got
                if len(self.held) > 2_000_000:
                    return b''

    def kill(self):
        try:
            os.killpg(self.p.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError):
            pass

    def close(self):
        self.kill()
        self.p.wait()
        for f in (self.p.stdin, self.p.stdout):
            try:
                f.close()
            except OSError:
                pass


def referee(job):
    p = Process('referee.mjs', ('box', 'web/engine'))
    p.send((json.dumps(job) + '\n').encode())
    return p


def run_fill(job, tell):
    with fill_lane:
        ref = referee({'kind': 'fill', 'module': job['module'], 'values': job['values']})
        try:
            got = ref.line(30)
            msg = json.loads(got) if got else {}
            if 'done' not in msg:
                raise RuntimeError(msg.get('crash') or '裁判没有回应')
            return msg['done']
        finally:
            ref.close()


def run_code(job, tell):
    with code_lane:
        tell({'event': 'start'})
        begin = time.monotonic()
        player = Process('player.mjs', ('box', 'web/engine', 'web/py-0.29.4'), MEMORY)
        ref = None

        def answer(seconds, late):
            got = player.line(seconds)
            if got is None:
                raise Stop(late)
            if not got:
                raise Stop('内存用得太多了，检查一下有没有越来越长的列表。' if player.fat else '程序中途停掉了，可能是内存用完或者递归太深。')
            try:
                msg = json.loads(got)
                assert isinstance(msg, dict)
            except (ValueError, AssertionError, RecursionError):
                raise Stop('程序的回答格式不对。') from None
            wrong = msg.get('wrong')
            if wrong:
                line = wrong.get('line') if isinstance(wrong, dict) else None
                raise Stop(str(wrong.get('message', ''))[:600] if isinstance(wrong, dict) else '运行出错了。', line if isinstance(line, int) else None)
            return msg

        try:
            if not player.line(START_S):
                raise RuntimeError('Python 环境没有启动')
            player.send((json.dumps({'module': job['module'], 'code': job['code']}) + '\n').encode())
            answer(ASK_S * 2, f'载入代码就花了 {ASK_S * 2:.0f} 秒以上，函数外面是不是有很长的循环？')
            seed = secret_seed()
            sets = {'gomoku': {'seed': seed, 'rounds': 3, 'budget': BUDGET_MS}, 'car': {'seed': 0}, 'plc': {'seed': seed}, 'arm': {'seed': seed}}
            ref = referee({'kind': 'code', 'module': job['module'], 'set': {**sets[job['module']], 'k': job.get('k') or 1}})
            while True:
                if time.monotonic() - begin > TOTAL_S:
                    raise Stop(f'整份算了超过 {TOTAL_S} 秒，太慢了。')
                got = ref.line(FOE_S)
                if not got:
                    raise RuntimeError('裁判没有回应')
                msg = json.loads(got)
                if 'ask' in msg:
                    player.send((json.dumps(msg['ask'], separators=(',', ':')) + '\n').encode())
                    ok = answer(ASK_S, f'有一次算了超过 {ASK_S:.0f} 秒，可能有死循环，或者算得太多了。')
                    ref.send((json.dumps({'ok': clean(job['module'], ok.get('ok'))}, separators=(',', ':')) + '\n').encode())
                elif 'tell' in msg:
                    tell({'event': 'progress', 'at': msg['tell'][0], 'of': msg['tell'][1]})
                elif 'done' in msg:
                    return {**msg['done'], 'seconds': round(time.monotonic() - begin, 1)}
                elif 'wrong' in msg:
                    raise Stop(msg['wrong']['message'])
                else:
                    raise RuntimeError(msg.get('crash') or '裁判异常')
        finally:
            player.close()
            if ref:
                ref.close()


def clean(module, v):
    """学生进程递回来的东西不可信：只放行规定形状的数字。"""
    def number(x, lo, hi):
        if isinstance(x, bool) or not isinstance(x, (int, float)) or not (lo <= x <= hi):
            raise Stop('程序的回答格式不对。')
        return x
    if not isinstance(v, list):
        raise Stop('程序的回答格式不对。')
    if module == 'gomoku' and len(v) == 2:
        return [int(number(x, 0, 14)) for x in v]
    if module == 'car' and len(v) in (2, 4):
        return [number(x, -1e9, 1e9) for x in v]
    if module == 'plc' and len(v) == 2:
        return [number(v[0], -1e9, 1e9), bool(v[1])]
    if module == 'arm' and 0 < len(v) <= 400 and all(isinstance(p, list) and len(p) == 3 for p in v):
        return [[number(p[0], -1, 121), number(p[1], -1, 121), number(p[2], 9.9, 81)] for p in v]
    raise Stop('程序的回答格式不对。')


def secret_seed():
    """正式考题的种子只在服务器上，安装时随机生成，不在代码库里。"""
    f = os.environ.get('JUDGE_SEED_FILE')
    return int(Path(f).read_text().strip()) if f else 97


class Handler(socketserver.StreamRequestHandler):
    def handle(self):
        lock = threading.Lock()

        def tell(o):
            with lock:
                self.wfile.write((json.dumps(o, ensure_ascii=False) + '\n').encode())
                self.wfile.flush()
        try:
            raw = self.rfile.readline(400_000)
            job = json.loads(raw)
            if job.get('kind') == 'ping':
                return tell({'event': 'done', 'result': {'deno': Path(DENO).exists()}})
            if job.get('module') not in MODULES:
                raise ValueError('module')
            result = (run_fill if job.get('kind') == 'fill' else run_code)(job, tell)
            tell({'event': 'done', 'result': result})
        except Stop as e:
            tell({'event': 'wrong', 'message': str(e), 'line': e.line})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:                          # 平台自己的问题：不算学生的错
            print('judge:', type(e).__name__, e, file=sys.stderr, flush=True)
            try:
                tell({'event': 'crash', 'message': f'{type(e).__name__}: {e}'[:300]})
            except OSError:
                pass


class Server(socketserver.ThreadingMixIn, socketserver.UnixStreamServer):
    daemon_threads = True
    request_queue_size = 64


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--socket', required=True)
    path = a.parse_args().socket
    if os.path.exists(path):
        os.unlink(path)
    os.makedirs(CACHE, exist_ok=True)
    old = os.umask(0o007)                               # 只有同组的网站进程能连
    server = Server(path, Handler)
    os.umask(old)
    print('judge ready', path, flush=True)
    server.serve_forever()


if __name__ == '__main__':
    main()
