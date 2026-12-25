"""测试用的学生代码。只含入门写法，不含高分解法。"""
CAR = '''def control(car):
    turn = abs(car.curve(2, 10))
    speed = min(20, 400 / max(turn, 8))
    return car.aim(7), speed
'''
PLC = '''def scan(io, m):
    if io.estop:
        m.step = 0
        return 0, False
    if m.step == 0 and io.part and io.red: m.step = 1
    if m.step == 1 and io.out:  m.step = 2
    if m.step == 2 and io.home: m.step = 0
    if m.step or not io.home:   return 0, m.step == 1
    return 1.2, False
'''
ARM = '''Z = 70

def plan(points, blocks):
    path, here, left = [(0, 0, Z)], (0, 0), list(points)
    while left:
        name = min(left, key=lambda n: dist(here, points[n]))
        left.remove(name)
        here = x, y = points[name]
        path += [(x, y, Z), (x, y, 10), (x, y, Z)]
    return path + [(0, 0, Z)]
'''
GOMOKU = '''SCORE = {'活四': 10000, '冲四': 700, '活三': 600, '眠三': 100, '活二': 100, '眠二': 10}

def choose_move(board):
    best, where = -1, (7, 7)
    for r, c in spots(board):
        score = point(board, r, c, 1, SCORE) + 0.7 * point(board, r, c, -1, SCORE)
        if score > best:
            best, where = score, (r, c)
    return where
'''
GOOD = {'car': CAR, 'plc': PLC, 'arm': ARM, 'gomoku': GOMOKU}
