# 学生函数用到的小工具，以及把报错翻译成中文。浏览器和服务器用的是同一份。
import ast, difflib, math

FILE = '你的代码'


class Wrong(Exception):
    """学生代码返回的东西不对。"""


class Note:
    """给 PLC 用的小本子：m.step = 1 就记住了；没写过的都是 0。"""
    def __getattr__(self, name):
        if name.startswith('__'):
            raise AttributeError(name)
        return 0


class View:
    """只读的一组量，用点号取。名字写错会提示有哪些可用。"""
    def __init__(self, what, **values):
        self.__dict__['_what'] = what
        self.__dict__.update(values)

    def __getattr__(self, name):
        if name.startswith('__'):
            raise AttributeError(name)
        have = '、'.join(k for k in self.__dict__ if not k.startswith('_'))
        raise Wrong(f'{self._what}{" " if self._what.isascii() else ""}里没有 {name}。可以用的有：{have}。')

    def __repr__(self):
        return self._what + '(' + ', '.join(f'{k}={v:.2f}' if isinstance(v, float) else f'{k}={v}' for k, v in self.__dict__.items() if not k.startswith('_')) + ')'


class Car(View):
    def aim(self, ahead, side=0):
        return _tools.aim(ahead, side)

    def curve(self, a, b):
        return _tools.curve(a, b)

    def bend(self, d):
        return _tools.bend(d)


# ---- 五子棋 ----
_SHAPE = {(4, 2): '活四', (4, 1): '冲四', (3, 2): '活三', (3, 1): '眠三', (2, 2): '活二', (2, 1): '眠二'}


def spots(board):
    """有棋子的附近（两格以内）的空位，离棋盘中心近的排在前面。"""
    found = set()
    for r in range(15):
        for c in range(15):
            if board[r][c]:
                for y in range(max(0, r - 2), min(15, r + 3)):
                    for x in range(max(0, c - 2), min(15, c + 3)):
                        if board[y][x] == 0:
                            found.add((abs(y - 7) + abs(x - 7), y, x))
    return [(y, x) for _, y, x in sorted(found)] or [(7, 7)]


def point(board, r, c, who, SCORE):
    """who（1 是我，-1 是对手）下在 (r, c)，按棋型表值多少分。连成五子的分特别高。"""
    total = 0
    for dr, dc in ((0, 1), (1, 0), (1, 1), (1, -1)):
        n, ends = 1, 0
        for s in (1, -1):
            y, x = r + s * dr, c + s * dc
            while 0 <= y < 15 and 0 <= x < 15 and board[y][x] == who:
                n += 1
                y += s * dr
                x += s * dc
            if 0 <= y < 15 and 0 <= x < 15 and board[y][x] == 0:
                ends += 1
        if n >= 5:
            return 1e9 if who == 1 else 1e7
        if ends and n >= 2:
            total += SCORE.get(_SHAPE[(n, ends)], 0)
    return total


class Game:
    """能试下、能悔棋的棋盘。一开始轮到你下。"""
    def __init__(self, board):
        self._g = _tools.game([v for row in board for v in row])

    def best(self, n=8):
        return self._g.best(n).to_py()

    def play(self, r, c):
        if not self._g.play(int(r), int(c)):
            raise Wrong(f'game.play({r}, {c})：那里不能下。')

    def undo(self):
        if not self._g.undo():
            raise Wrong('game.undo()：已经没有可以悔的棋了。')

    def score(self):
        return self._g.score()

    @property
    def over(self):
        return self._g.over


# ---- 机械臂 ----
def dist(a, b):
    """两点之间的直线距离。"""
    return math.dist(tuple(a)[:2], tuple(b)[:2])


def height(a, b, blocks):
    """从 a 直着平移到 b，至少要抬多高才不会撞到夹具。"""
    z = 20
    for k in blocks:
        lo, hi = 0.0, 1.0
        for p, q, u, v in ((a[0], b[0], k.x1 - 5, k.x2 + 5), (a[1], b[1], k.y1 - 5, k.y2 + 5)):
            d = q - p
            if abs(d) < 1e-9:
                if p <= u or p >= v:
                    lo, hi = 1.0, 0.0
                continue
            s, t = sorted(((u - p) / d, (v - p) / d))
            lo, hi = max(lo, s), min(hi, t)
        if lo < hi:
            z = max(z, k.h)
    return z


# ---- 载入和调用 ----
WANT = {
    'gomoku': ('choose_move', 1, 'def choose_move(board):'),
    'car': ('control', 1, 'def control(car):'),
    'plc': ('scan', 2, 'def scan(io, m):'),
    'arm': ('plan', 2, 'def plan(points, blocks):'),
}
TOOLS = {'gomoku': dict(spots=spots, point=point, Game=Game), 'car': {}, 'plc': {}, 'arm': dict(dist=dist, height=height)}
_now = {}


def _names(code):
    """代码里用到过的名字，拼错时拿来提醒。"""
    found = {*code.co_names, *code.co_varnames, *code.co_cellvars}
    for c in code.co_consts:
        if hasattr(c, 'co_names'):
            found |= _names(c)
    return found


def load(module, code):
    name, args, sample = WANT[module]
    space = {'__name__': '__student__', 'math': math, **TOOLS[module]}
    _now.update(module=module, names=set())
    made = compile(code, FILE, 'exec')
    _now['names'] = _names(made)
    exec(made, space)
    f = space.get(name)
    if not callable(f):
        raise Wrong(f'没有找到函数 {name}。请保留这一行：{sample}')
    _now.update(f=f, module=module, note=Note())


def _number(v, what):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
        raise Wrong(f'{what}应该是一个数，现在得到的是 {_show(v)}。')
    return float(v)


def _show(v):
    s = repr(v)
    return s if len(s) < 60 else s[:57] + '...'


def _pair(v, need):
    if not isinstance(v, (tuple, list)) or len(v) != 2:
        raise Wrong(f'{need}现在返回的是 {_show(v)}。' + ('是不是忘了写 return？' if v is None else ''))
    return v


def ask(msg):
    m = _now['module']
    f = _now['f']
    if m == 'car':
        out = _pair(f(Car('car', **msg)), 'control 要返回两个数：方向盘角度和车速，例如 return car.aim(6), 8。')
        return [_number(out[0], '方向盘角度'), _number(out[1], '车速')]
    if m == 'plc':
        if msg['new']:
            _now['note'] = Note()
        out = _pair(f(View('io', **msg['io']), _now['note']), 'scan 要返回两个值：皮带速度和要不要推，例如 return 1.2, False。')
        return [_number(out[0], '皮带速度'), bool(out[1])]
    if m == 'gomoku':
        b = msg['board']
        out = _pair(f([b[i:i + 15] for i in range(0, 225, 15)]), 'choose_move 要返回两个数：第几行、第几列，例如 return 7, 7。')
        r, c = (_number(v, w) for v, w in zip(out, ('行', '列')))
        if r != int(r) or c != int(c) or not (0 <= r < 15 and 0 <= c < 15):
            raise Wrong(f'返回的位置 {_show(tuple(out))} 不在棋盘上，行和列都是 0 到 14 的整数。')
        return [int(r), int(c)]
    points = {k: tuple(v) for k, v in msg['points'].items()}
    out = f(points, [View('夹具', **b) for b in msg['blocks']])
    if not isinstance(out, (list, tuple)) or not out:
        raise Wrong(f'plan 要返回一串坐标，例如 [(20, 24, 70), (20, 24, 10)]。现在返回的是 {_show(out)}。' + ('是不是忘了写 return？' if out is None else ''))
    if len(out) > 400:
        raise Wrong(f'路线一共 {len(out)} 个点，太多了，最多 400 个。')
    path = []
    for i, p in enumerate(out):
        if not isinstance(p, (tuple, list)) or len(p) != 3:
            raise Wrong(f'路线里第 {i + 1} 个点应该是 (x, y, z)，现在是 {_show(p)}。')
        q = [_number(v, f'第 {i + 1} 个点的 {n}') for v, n in zip(p, 'xyz')]
        for v, n, top in zip(q, 'xyz', (120, 120, 80)):
            if v < -1e-9 or v > top + 1e-9:
                raise Wrong(f'路线里第 {i + 1} 个点的 {n} 是 {v:g}，超出了 0 到 {top} 的范围。')
        if q[2] < 10 - 1e-9:
            raise Wrong(f'路线里第 {i + 1} 个点的 z 是 {q[2]:g}，太低了，按到按钮是 10。')
        path.append(q)
    return path


# ---- 报错翻译 ----
_SYNTAX = [
    ("expected ':'", '这一行末尾少了英文的冒号'), ('was never closed', '括号没有配对，少了右边的括号'), ('unmatched', '多了一个右括号'),
    ('unterminated string', '引号没有配对'), ('expected an indented block', '上一行是冒号结尾，这一行要往里缩进 4 个空格'),
    ('unexpected indent', '这一行多缩进了'), ('unindent does not match', '这一行的缩进和上面对不齐'), ('inconsistent use of tabs', '缩进里混用了 Tab 和空格'),
    ('invalid character', '用了中文标点，换成英文的'), ('invalid non-printable', '有看不见的特殊字符，把这一行重新打一遍'),
    ('cannot assign to', '等号左边不能这样写。比较是否相等要用两个等号 =='), ("Maybe you meant '=='", '比较是否相等要用两个等号 =='),
    ('Perhaps you forgot a comma', '可能少了逗号'), ("'return' outside function", 'return 要写在函数里面，检查缩进'),
]


def explain(e):
    """返回 (第几行或 None, 中文说明)"""
    line = None
    if isinstance(e, SyntaxError):
        if e.filename == FILE:
            line = e.lineno
        msg = str(e.msg)
        for key, text in _SYNTAX:
            if key in msg:
                return line, text + '。'
        return line, f'这一行的写法 Python 看不懂（{msg}）。'
    tb = e.__traceback__
    while tb:
        if tb.tb_frame.f_code.co_filename == FILE:
            line = tb.tb_lineno
        tb = tb.tb_next
    raw = str(e)
    raw = raw if len(raw) < 160 else raw[:157] + '...'
    if isinstance(e, Wrong):
        return line, str(e)[:300]
    if isinstance(e, NameError):
        name = getattr(e, 'name', None) or ''
        known = {*TOOLS.get(_now.get('module'), {}), *_now.get('names', ()), 'math', 'range', 'len', 'abs', 'min', 'max', 'sorted', 'print', 'True', 'False', 'None', 'enumerate', 'round', 'sum'}
        near = [k for k in known if k.lower() == name.lower() and k != name] or difflib.get_close_matches(name, sorted(known - {name}), 1, .72)
        return line, f'没见过 {name} 这个名字，' + (f'是不是想写 {near[0]}？' if near else '是不是拼错了，或者还没有给它赋值？')
    if isinstance(e, ZeroDivisionError):
        return line, '除以 0 了。先判断一下，或者用 max(…, 1) 保证不为 0。'
    if isinstance(e, RecursionError):
        return line, '函数一直在调用自己，停不下来。检查一下什么时候该 return。'
    if isinstance(e, SystemExit):
        return line, '不用写 exit() 或 quit()，函数 return 就结束了。'
    if isinstance(e, MemoryError):
        return line, '内存用得太多了。'
    if isinstance(e, IndexError):
        return line, '下标超出范围了。列表有几个，下标就是 0 到几减 1。'
    if isinstance(e, KeyError):
        return line, f'字典里没有 {raw} 这一项。'
    if isinstance(e, AttributeError):
        return line, f'没有 {getattr(e, "name", "")} 这个属性或方法（{raw}）。'
    if isinstance(e, TypeError):
        if 'positional argument' in raw or 'unexpected keyword' in raw:
            return line, f'调用函数时参数个数不对（{raw}）。'
        if 'NoneType' in raw:
            return line, f'拿到的是空值 None，检查前面的函数有没有 return（{raw}）。'
        return line, f'类型不对，这两样东西不能这样用（{raw}）。'
    if isinstance(e, (ImportError, ModuleNotFoundError)):
        return line, f'这里只能用 Python 自带的库（{raw}）。'
    return line, f'{type(e).__name__}：{raw}'


def safe_load(module, code):
    try:
        load(module, code)
    except BaseException as e:
        return explain(e)


def safe_ask(msg):
    try:
        return True, ask(msg.to_py() if hasattr(msg, 'to_py') else msg)
    except BaseException as e:
        return False, explain(e)
