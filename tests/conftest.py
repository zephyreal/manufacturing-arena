import os, signal, subprocess, sys, tempfile, time
from pathlib import Path
import pytest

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
