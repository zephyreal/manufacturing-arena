"""把 npm 上的 pyodide 0.29.4 整理成网站用的样子（只在升级 Pyodide 时才需要跑）。

  npm pack pyodide@0.29.4 && tar xzf pyodide-0.29.4.tgz && pip install brotli
  python tools/build_python.py package

标准库去掉联网、邮件、XML、测试工具这些课上用不到的模块，改成不压缩的 zip，再整体用 brotli 压缩：
学生第一次打开要下载的内容从 5.5 MB 降到 3 MB 多一点。
"""
import json
import shutil
import sys
import zipfile
from pathlib import Path

import brotli

DROP = {'_pyrepl', 'bdb.py', 'cProfile.py', 'cmd.py', 'configparser.py', 'ctypes', 'curses', 'dbm', 'doctest.py', 'ensurepip', 'filecmp.py', 'fileinput.py',
        'ftplib.py', 'getpass.py', 'html', 'http', 'imaplib.py', 'mailbox.py', 'mimetypes.py', 'modulefinder.py', 'multiprocessing', 'netrc.py', 'optparse.py',
        'pdb.py', 'pickletools.py', 'plistlib.py', 'poplib.py', 'profile.py', 'pstats.py', 'pyclbr.py', 'pydoc.py', 'pydoc_data', 'runpy.py', 'sched.py', 'smtplib.py', 'socketserver.py',
        'sqlite3', 'ssl.py', 'tabnanny.py', 'this.py', 'trace.py', 'tracemalloc.py', 'tty.py', 'pty.py', 'turtle.py', 'unittest', 'uuid.py', 'webbrowser.py', 'wsgiref', 'xml', 'xmlrpc', 'zipapp.py', 'zoneinfo'}
CODECS = {'__init__', 'aliases', 'ascii', 'charmap', 'cp437', 'gb18030', 'gb2312', 'gbk', 'idna', 'latin_1', 'punycode', 'raw_unicode_escape', 'unicode_escape',
          'utf_16', 'utf_16_be', 'utf_16_le', 'utf_32', 'utf_8', 'utf_8_sig'}
FILES = ('pyodide.js', 'pyodide.mjs', 'pyodide.asm.js', 'pyodide.asm.wasm')


def main(src):
    src, out = Path(src), Path(__file__).resolve().parents[1] / 'web' / 'py-0.29.4'
    out.mkdir(parents=True, exist_ok=True)
    for name in FILES:
        shutil.copyfile(src / name, out / name)
    lock = json.loads((src / 'pyodide-lock.json').read_text(encoding='utf-8'))
    lock['packages'] = {}                               # 课上不装第三方库，目录就不用下载了
    (out / 'pyodide-lock.json').write_text(json.dumps(lock), encoding='utf-8')
    with zipfile.ZipFile(src / 'python_stdlib.zip') as a, zipfile.ZipFile(out / 'python_stdlib.zip', 'w', zipfile.ZIP_STORED) as b:
        for i in a.infolist():
            top, _, rest = i.filename.partition('/')
            if top in DROP or (top == 'encodings' and rest and Path(rest).stem not in CODECS) or i.is_dir():
                continue
            b.writestr(zipfile.ZipInfo(i.filename, (2026, 1, 1, 0, 0, 0)), a.read(i))
    total = 0
    for name in ('pyodide.js', 'pyodide.asm.js', 'pyodide.asm.wasm', 'pyodide-lock.json', 'python_stdlib.zip'):
        packed = brotli.compress((out / name).read_bytes(), quality=11, lgwin=24)
        (out / (name + '.br')).write_bytes(packed)
        total += len(packed)
        print(f'{name:22}{(out / name).stat().st_size:>10,} -> {len(packed):>10,}')
    print(f'学生第一次打开要下载 {total / 1e6:.2f} MB')


if __name__ == '__main__':
    main(sys.argv[1])
