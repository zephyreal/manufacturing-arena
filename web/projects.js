// ===== 四个项目的文字、空格和函数说明 =====
const num=(id,label,v,min,max,size)=>({id,label,v:String(v),size,read(t){const n=Number(t.trim());if(t.trim()===''||!Number.isFinite(n)||n<min||n>max)throw Error(`${label}请填 ${min} 到 ${max} 之间的数。`);return n}});
const choose=(id,label,v,options)=>({id,label,v,options,read:t=>t});

const PROJECTS={
 gomoku:{name:'五子棋机器人',tab:'五子棋',ability:'会想',door:'填棋型分值，机械臂替你落子',
  task:'填 3 个数，让机器人和 5 个陪练下 20 盘。赢一盘 3 分，平一盘 1.5 分。',file:'agent.py',lang:'Python',
  code:["SCORE['活三'] = {three}   # 两头都空的三连","SCORE['冲四'] = {rush}   # 差一子的四连","DEFENSE = {defense}          # 防守比进攻重要几倍","","def score_point(attack, defense):","    return attack + DEFENSE * defense"],
  holes:[num('three','活三',100,0,99999,6),num('rush','冲四',100,0,99999,6),num('defense','防守系数',1.1,0,10,4)],
  hint:'先把活三和冲四调大十倍看看：对手的活三放着不管，下一步就堵不住了。防守系数大于 1 更爱堵，平局会变多；小于 1 更爱进攻。',
  word:['打分选优','给每个能下的位置打分，选分最高的。排产时先做哪张单、加工时选哪把刀，用的是同一个办法。'],
  read:[['foe','对手','—'],['hand','手数','0'],['role','你执','黑']],
  // k 是老师定的 100 分标准和参考程序的比值，没改过就是 1
  fn:{task:k=>`写一个函数，决定下一步下在哪里。正式算分要和 8 个陪练下 48 盘，其中 3 个强陪练会往后多看几步。胜率 60% 得 60 分，胜率 ${Math.round(85*k)}% 得 100 分。`,
   given:[['board[r][c]','第 r 行第 c 列：1 是我的棋子，-1 是对手的，0 是空的。行和列都从 0 数到 14。']],
   back:['r, c','下在第几行、第几列。'],
   tools:[['spots(board)','棋子附近两格以内的空位，一串 (r, c)。'],['point(board, r, c, who, SCORE)','who 下在这里，按棋型表能得多少分。who 写 1 是我，写 -1 是对手。'],
    ['game = Game(board)','一个可以试下的棋盘，先轮到我下。'],['game.best(8)','挑出 8 个比较好的位置。'],['game.play(r, c)','试着下一步，然后轮到另一方。'],['game.undo()','悔一步棋。'],['game.score()','现在的局面，对马上要下的那一方有多好。'],['game.over','有人连成五子了吗。']],
   words:[['board','棋盘，1 我 -1 对手 0 空'],['spots','附近的空位'],['point','按棋型表打分'],['Game','可以试下的棋盘'],['game.best','挑几个好位置'],['game.play','试着下一步'],['game.undo','悔一步'],['game.score','局面对该下的一方有多好'],['game.over','有人赢了吗'],['SCORE','棋型表'],['return','返回 r, c']],
   ideas:[['替对手也想一步','我下一步，再看看对手会怎么回。挑一个就算他回得最好，我也不难受的位置。',"def choose_move(board):\n    game = Game(board)\n    best, where = -1e18, (7, 7)\n    for r, c in game.best(10):         # 我下在这里\n        game.play(r, c)\n        if game.over:                  # 连成五子，赢了\n            return r, c\n        worst = 1e18\n        for y, x in game.best(6):      # 对手会挑我最难受的回\n            game.play(y, x)\n            worst = min(worst, game.score())\n            game.undo()\n        game.undo()\n        if worst > best:\n            best, where = worst, (r, c)\n    return where"],
    ['再多看几步','对手回完我再下，我下完他再回……让函数自己调用自己，看得越远越厉害。'],['看得快，才能看得远','每一层只看最好的几个位置，省下来的时间可以多看一层。每步最多 3 秒，一份正式算分一共能想 90 秒。']]}},
 car:{name:'无人车竞赛',tab:'无人车',ability:'会开',door:'填前视距离和车速，和影子车比快',
  task:'填 3 个数，让车不出界跑完一圈，越快分越高。浅蓝色是排在你前一名的影子车。',file:'agent.py',lang:'Python',
  code:['LOOKAHEAD = {look}       # 盯住前方几米','STRAIGHT_SPEED = {straight}  # 直道，米/秒','CORNER_SPEED = {corner}    # 弯道，米/秒','','if car.bend(15) > 60:','    speed = CORNER_SPEED','else:','    speed = STRAIGHT_SPEED'],
  holes:[num('look','前视距离',6,1,20,4),num('straight','直道速度',6,1,30,4),num('corner','弯道速度',5,1,30,4)],
  hint:'先只提高直道速度，看用时怎么变。出界了就看红叉在哪个弯：把弯道速度降一点，或者让车看得远一点。每次只改一个数。',
  word:['反馈控制','看一眼偏差，修正一次，再看再修。这辆车每 0.15 秒做一次，机床的伺服轴一秒要做上千次。'],
  read:[['v','车速','0 米/秒'],['t','用时','0 秒'],['p','进度','0%']],
  fn:{task:k=>`写一个函数，每 0.15 秒运行一次，决定前轮打多少度、车开多快。还是跑一圈 Track02，跑进 ${(17.3*k).toFixed(1)} 秒得 100 分。`,
   given:[['car.speed','现在的车速，米/秒。'],['car.offset','离赛道中线几米，偏左为正。'],['car.heading','车头和赛道方向差几度，朝左为正。'],['car.progress','跑了多少，从 0 到 1。'],['car.time','用了几秒。']],
   back:['角度, 车速','前轮转角（朝左为正，最多 30 度）和想要的车速。'],
   tools:[['car.aim(6)','想开到前方 6 米处，前轮该打几度。'],['car.aim(6, 1)','同上，但目标点往左偏 1 米，写 -1 就往右偏。'],['car.curve(2, 10)','前方 2 到 10 米一共拐多少度，左拐为正。'],['car.bend(15)','前方 15 米以内弯有多急，左右都算正。']],
   words:[['car.speed','现在的车速'],['car.offset','离中线几米，左正'],['car.heading','车头偏几度，左正'],['car.progress','跑了多少 0~1'],['car.time','用了几秒'],['car.aim','开到前方几米处该打几度'],['car.curve','前方一段拐多少度，左正'],['car.bend','前方弯有多急'],['return','返回 角度, 车速']],
   ideas:[['弯急就慢，弯缓就快','不用只分直道和弯道两档。先量一量前面的弯，再算车速。',"def control(car):\n    turn = abs(car.curve(2, 10))\n    speed = min(20, 400 / max(turn, 8))\n    return car.aim(7), speed"],
    ['看多远跟着车速变','开得快就看远一点，开得慢就看近一点。'],['走赛车线','进弯前靠外侧，弯中间贴内侧，路变直了就能开得更快。试试 car.aim 的第二个数。']]}},
 plc:{name:'PLC 分拣',tab:'PLC 分拣',ability:'会守规矩',door:'补全控制逻辑，红件推走绿件放行',
  task:'12 个工件：红件推进剔除箱，绿件放行。推杆没收回之前，输送带不许转。第 18 秒会来一次急停。',file:'分拣.scl',lang:'SCL',
  code:['IF 急停 THEN','    电机 := 停;  推杆 := 缩回;','ELSIF 工件到位 AND {kind} THEN','    推杆 := 伸出 {hold} 秒;','    电机 := {motor};   // 推杆收回之前','ELSE','    电机 := 转;','END_IF;'],
  holes:[choose('kind','推哪种工件','all',[['all','任何工件'],['red','是红件'],['green','是绿件']]),num('hold','推杆伸出时间',1,.2,5,4),choose('motor','推杆收回之前电机','stop',[['stop','停'],['run','转']])],
  hint:'只有红件该推。推杆从缩回到伸到底要 0.6 秒：太短推不下去，太长大家都在等它。分数里，分对占六成，守互锁占两成，快慢占两成。',
  word:['互锁','条件没满足，就不许动作。推杆没收回，输送带就不能转，这是设备不撞坏、人不受伤的底线。'],
  read:[['t','用时','0 秒'],['ok','分对','0 / 12'],['m','输送带','停'],['u','违规','0 次']],
  fn:{task:k=>`写一个函数，每 0.2 秒运行一次，读传感器，决定皮带多快、推杆推不推。连跑 5 种工况，一共 60 个工件。总用时 ${Math.round(134*k)} 秒得 100 分，分错一件或违规一次加 5 秒。`,
   given:[['io.part','工件停在推杆正前方了吗。'],['io.red','颜色传感器看到的是红色吗。'],['io.near','工件快到推杆前面了吗。'],['io.home','推杆完全收回了吗。'],['io.out','推杆完全伸出了吗。'],['io.estop','急停按下了吗。'],['io.t','现在是第几秒。'],['m','小本子。写 m.step = 1，下次运行还记得。没写过的都是 0。']],
   back:['皮带速度, 推不推','速度从 0 到 2.4，True 是推出去，False 是收回来。'],
   tools:[['不能违反的规矩','推杆没收回，皮带必须停。急停按下，皮带和推杆都要停。'],['5 种工况','正常、气压低（推杆慢一半）、颜色抖动（头两次可能看错）、来料乱、急停三次。']],
   words:[['io.part','工件到位'],['io.red','是红色'],['io.near','工件快到了'],['io.home','推杆收回了'],['io.out','推杆伸到底了'],['io.estop','急停按下了'],['io.t','第几秒'],['m.step','记住做到哪一步'],['m.timer','记住时间'],['return','返回 皮带速度, 推不推']],
   ideas:[['推到底马上收','示例里是数时间，推到底了还在等。改成看传感器：伸到底就收。',"def scan(io, m):\n    if io.estop:\n        m.step = 0\n        return 0, False\n    if m.step == 0 and io.part and io.red:\n        m.step = 1\n    if m.step == 1 and io.out:       # 推到底了，马上收\n        m.step = 2\n    if m.step == 2 and io.home:\n        m.step = 0\n    if m.step == 1:\n        return 0, True               # 接着推\n    if m.step == 2 or not io.home:\n        return 0, False              # 等推杆收回来\n    return 1.2, False"],
    ['皮带该快就快','皮带最快能到 2.4。工件还远的时候开快，快到了再慢下来，别冲过头。'],['颜色看不准，就多看几次','颜色抖动时，头两次读数可能是错的。']]}},
 arm:{name:'机械臂运动控制',tab:'机械臂',ability:'会动手',door:'填 G 代码，绕开夹具点完 5 个点',
  task:'让夹爪点完 A 到 E 五个点再回原点，越快分越高。撞到夹具立刻停机。',file:'点位.nc',lang:'G 代码',
  code:['G90           ; 绝对坐标','G0 Z{z}       ; 抬到这么高再走','; 依次去 {order}','G{go} X.. Y..   ; 平移到下一个点','G1 Z10 F1200  ; 压下去','G0 Z[z]        ; 抬起来，去下一个点'],
  holes:[num('z','抬起高度',70,15,80,4),{id:'order',label:'顺序',v:'ABCDE',size:7,read(t){const s=t.toUpperCase().replace(/[^A-Z]/g,'');if([...s].sort().join('')!=='ABCDE')throw Error('顺序请把 A、B、C、D、E 各写一次，例如 ACBED。');return s}},choose('go','平移指令','1',[['1','1 慢走'],['0','0 快移']])],
  hint:'G0 是快速移动，G1 按 F 给的速度慢慢走。两个夹具一个高 28、一个高 52：要么抬过去，要么绕过去。绕开了，就不用抬那么高。',
  word:['空行程','不干活的移动都是空行程。抬得越高、绕得越远，浪费越多。G0 用来赶路，G1 用来干活。'],
  read:[['x','坐标','0, 0, 20'],['t','用时','0 秒'],['n','已点','0 / 5']],
  fn:{task:k=>`写一个函数安排路线：从原点出发，按完 8 个按钮再回来，不能撞夹具。会换 5 张不同的图纸，总用时越短分越高，追平${k===1?'参考程序':'老师的程序'}得 100 分。`,
   given:[["points['A']",'A 按钮的位置 (x, y)。一共 8 个，A 到 H。'],['blocks','夹具，一串。每个有 b.x1、b.x2、b.y1、b.y2 和高度 b.h，离它不到 5 也算撞。']],
   back:['一串 (x, y, z)','机械臂依次直线走过去。z = 10 就是按下，按之前要先在 20 以上。最后会自动回原点。'],
   tools:[['dist(a, b)','两个位置之间的距离。'],['height(a, b, blocks)','从 a 平移到 b，最少要抬多高才不会撞。'],['速度','每秒走 80，按下去的最后 10 每秒走 20。范围是 120 × 120 × 80。']],
   words:[['points','8 个按钮的位置'],['blocks','夹具'],['dist','两点距离'],['height','最少抬多高'],['path','路线'],['path.append','加一个点'],['return','返回一串 (x, y, z)']],
   ideas:[['每次去最近的那个','按 A 到 H 的顺序走，会来回跑很多冤枉路。',"def plan(points, blocks):\n    path, here, left = [(0, 0, Z)], (0, 0), list(points)\n    while left:\n        name = min(left, key=lambda n: dist(here, points[n]))\n        left.remove(name)\n        here = x, y = points[name]\n        path.append((x, y, Z))\n        path.append((x, y, 10))\n        path.append((x, y, Z))\n    path.append((0, 0, Z))\n    return path"],
    ['抬到够用就行','不用每次都抬到 70。height 会告诉你这一段最低能多低。'],['换个顺序可能更短','8 个按钮有 40320 种走法，每次去最近的不一定最好。试试交换两个按钮的先后，变短了就留下。']]}}
};
const IDS=Object.keys(PROJECTS);
for(const id of IDS)PROJECTS[id].id=id;

// 写函数时一打开就能运行的示例，用学生自己填过的数
const f1=v=>String(Number(v));
const STARTER={
 gomoku:v=>`SCORE = {                      # 棋型表：连成这样值多少分
    '活四': 10000, '冲四': ${f1(v.rush)},
    '活三': ${f1(v.three)}, '眠三': 100,
    '活二': 100, '眠二': 10,
}
DEFENSE = ${f1(v.defense)}      # 防守比进攻重要几倍

def choose_move(board):
    best, where = -1, (7, 7)
    for r, c in spots(board):                      # 每个能下的位置
        attack = point(board, r, c, 1, SCORE)      # 我下在这里值多少
        defense = point(board, r, c, -1, SCORE)    # 对手下在这里值多少
        score = attack + DEFENSE * defense
        if score > best:
            best, where = score, (r, c)
    return where
`,
 car:v=>`def control(car):
    if car.bend(15) > 60:      # 前方 15 米以内有急弯
        speed = ${f1(v.corner)}
    else:
        speed = ${f1(v.straight)}
    return car.aim(${f1(v.look)}), speed   # 盯着前方 ${f1(v.look)} 米处开
`,
 plc:v=>`PUSH_TIME = ${f1(v.hold)}       # 推杆伸出几秒

def scan(io, m):
    if io.estop:                             # 急停：全停下来
        m.step = 0
        return 0, False
    if m.step == 0 and io.part and io.red:   # 红件到了，准备推
        m.step = 1
        m.timer = 0
    if m.step == 1:                          # 正在推
        m.timer += 0.2
        if m.timer <= PUSH_TIME + 0.001:
            return 0, True
        m.step = 2
    if m.step == 2 and io.home:              # 推杆收回来了
        m.step = 0
    if m.step == 0 and io.home:
        return 1.2, False                    # 皮带往前走
    return 0, False
`,
 arm:()=>`Z = 70       # 抬到这么高再平移

def plan(points, blocks):
    path = [(0, 0, Z)]
    for name in points:              # 按 A、B、C……的顺序
        x, y = points[name]
        path.append((x, y, Z))       # 平移到按钮上方
        path.append((x, y, 10))      # 按下去
        path.append((x, y, Z))       # 抬起来
    path.append((0, 0, Z))
    return path
`};
