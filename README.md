# 四个项目一张榜

智能制造课程设计用的网站：五子棋机器人、无人车、PLC 分拣、机械臂四个项目，共用一张榜。

- **填空**：每个项目填 3 个空，点运行，看三维画面里的机器怎么动。最多 60 分。
- **写函数**：每个项目写一个 Python 函数，在网页里直接试跑，不用装任何东西。提交后由服务器正式算分，参考程序的水平是 100 分，超过它最多加到 120 分。
- 两种都做过，算高的那个。四项相加排名。

这个网站和写作平台、虚拟实验室互不相干：自己的程序、账号、数据库和端口。

## 安装和更新

服务器要求：Ubuntu 22.04 或 Debian 12 以上（Python 3.10 以上），已经有 nginx 和 HTTPS，空闲内存 450 MB 以上。

第一次安装和以后更新都用同一条命令，在服务器上用 root 运行：

```bash
( set -e
DIR=$(mktemp -d /root/arena-XXXXXX)
git clone --depth 1 https://github.com/zephyreal/manufacturing-arena.git "$DIR"
bash "$DIR/deploy/install.sh" )
```

脚本会做这些事，任何一步不对都会停下来并恢复原样：

1. 检查系统、内存、端口和现有的 nginx 配置。
2. 把程序放到 `/opt/manufacturing-arena`，数据放在 `/var/lib/manufacturing-arena`。更新前先备份数据库。
3. 启动两个服务：`manufacturing-arena`（网站）和 `manufacturing-arena-judge`（算分）。
4. 自检：跑一份学生代码，再试几种越权的写法，确认关得住。
5. 在 aizzh.cn 的 nginx 配置里加一段 `/arena/`，改之前先备份，改完确认能打开。
6. 第一次安装时，让您输入老师账号和密码。

要换路径或端口：`BASE=/kecheng/ PORT=8021 bash deploy/install.sh`。
卸载：`bash deploy/remove.sh`，账号和成绩会留着。

## 老师怎么用

登录后点“老师”页：

- **开放注册**，把班级码发到班级群。“复制通知”会连网址和步骤一起复制。
- 看每个学生的成绩、填过的数、提交过的代码，重置密码，改手机号，停用账号，导出成绩表（Excel 能直接打开）。
- 定每天能正式提交几次，默认每个项目 10 次。试跑不限次数，报错不算次数。
- **100 分的标准**：用老师账号提交自己的函数，再点“用我的成绩”，全班的函数成绩会重新换算。

学生注册时填学号、姓名、手机号、密码和班级码，以后用学号登录。忘了密码，在登录窗口点“忘了密码？”，学号和手机号都对就能自己换新密码；每个学号一小时最多试 5 次。手机号没填或者换了，由老师重置密码。

- 手机号只有老师能看到，学生自己也只看到前三位和后四位。一个手机号只能注册一个账号。导出的成绩表里没有手机号，可以放心发到班级群。
- 知道某个同学的学号和手机号，就能换掉他的密码。学生说密码被人改了，点“查看”能看到最近一次是什么时候换的；把他的手机号清空再重置密码，别人就换不了了。
- 老师账号不能这样找回，要用下面的命令重设。

服务器上还有几个命令，在 `/opt/manufacturing-arena/current` 目录里运行：

```bash
runuser -u manufacturing-arena -- env DATA_DIR=/var/lib/manufacturing-arena .venv/bin/python manage.py password   # 重设任何账号的密码
runuser -u manufacturing-arena -- env DATA_DIR=/var/lib/manufacturing-arena .venv/bin/python manage.py new-term   # 新学期：备份后清空学生
```

数据库每天自动备份一次，更新前也会备份，放在 `/var/lib/manufacturing-arena/backups`，留最近 10 份。

## 学生的函数

| 项目 | 函数 | 返回 | 考什么 |
| --- | --- | --- | --- |
| 五子棋 | `choose_move(board)` | `行, 列` | 和 8 个陪练下 48 盘，胜率 60% 得 60 分，85% 得 100 分 |
| 无人车 | `control(car)` | `角度, 车速` | Track02 跑一圈，26.4 秒得 60 分，17.3 秒得 100 分 |
| PLC 分拣 | `scan(io, m)` | `皮带速度, 推不推` | 5 种工况 60 个工件，203 秒得 60 分，134 秒得 100 分 |
| 机械臂 | `plan(points, blocks)` | 一串 `(x, y, z)` | 5 张随机图纸，每张 8 个按钮、4 个夹具 |

能用哪些现成的工具，网页上“能用的东西”里都写着。

试跑和正式算分用同一份裁判代码，只有题目不同。正式题目的种子在安装时随机生成，只放在服务器上，不在这个仓库里。

## 安全

学生的 Python 跑在 WebAssembly 里，外面再套几层：

- 浏览器里：放在单独的后台线程，连不上账号和提交接口，卡住了会自动停。
- 服务器上：每份代码一个新进程，没有读写文件、联网、执行命令的权限；算分服务用单独的系统账号，不能联网，也看不到数据库；超时、内存过大都会被停掉。
- 裁判和学生代码分开在两个进程里，学生改不了分数。

## 代码在哪

| 位置 | 内容 |
| --- | --- |
| `web/engine/` | 规则、裁判、学生函数的运行壳，浏览器和服务器共用 |
| `web/scene/` | 三维场景 |
| `web/projects.js` | 四个项目的文字、空格、示例和提示，要改说明就改这里 |
| `web/ui.js` `code.js` `account.js` `teacher.js` | 页面 |
| `app.py` `store.py` | 网站后端和数据库 |
| `judge.py` `box/` | 隔离算分 |
| `manage.py` `deploy/` | 管理命令、安装和卸载 |
| `tools/` | 重新打包 Python 运行环境和编辑器，平时用不到 |

## 测试

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt pytest httpx
node tests/test_engine.cjs
cd tests && ../.venv/bin/python -m pytest -q
```

## 用到的开源软件

Pyodide 0.29.4（MPL-2.0，标准库去掉了课上用不到的模块）、CPython 标准库（PSF）、three.js 0.160.1（MIT）、CodeMirror 6（MIT）、Deno（MIT）、FastAPI（MIT）、Uvicorn（BSD）。
