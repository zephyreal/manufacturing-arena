#!/usr/bin/env bash
# 安装和更新用同一个脚本：
#   sudo bash deploy/install.sh
# 原有的写作网站和虚拟实验室不会被改动，只在 aizzh.cn 的 nginx 配置里加一段 /arena/。
set -Eeuo pipefail
DOMAIN=${DOMAIN:-aizzh.cn}          # 网站域名
BASE=${BASE:-/arena/}               # 放在哪个路径下，前后都带 /
PORT=${PORT:-8020}
SRC=$(cd "$(dirname "$0")/.." && pwd)

say(){ echo; echo "== $*"; }
die(){ echo "停下来了：$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die '请用 root 运行，例如 sudo bash deploy/install.sh'
[[ $BASE =~ ^/[a-z0-9-]+/$ ]] || die 'BASE 要写成 /arena/ 这样'
[[ $PORT =~ ^[0-9]{4,5}$ ]] || die 'PORT 要是一个端口号'
exec 9>/run/manufacturing-arena.lock; flock -n 9 || die '另一个安装正在进行'

say '1/6 检查这台服务器'
[[ -d /run/systemd/system ]] || die '需要 systemd'
python3 -c 'import sys; sys.exit(sys.version_info < (3, 10))' || die '需要 Python 3.10 或更高版本'
case $(uname -m) in x86_64|aarch64) ;; *) die "不支持的处理器：$(uname -m)";; esac
python3 - <<'PY' || die '系统太旧（glibc 要 2.28 以上，Ubuntu 20.04 或 Debian 10 以后都可以）'
import platform, sys
name, version = platform.libc_ver()
sys.exit(name == 'glibc' and tuple(map(int, version.split('.')[:2])) < (2, 28))
PY
FREE_DISK=$(df -Pm /opt | awk 'NR==2 {print $4}'); (( FREE_DISK > 600 )) || die "磁盘只剩 ${FREE_DISK} MB，至少要 600 MB"
FREE_MEM=$(awk '/MemAvailable/ {print int($2 / 1024)}' /proc/meminfo); SWAP=$(awk '/SwapTotal/ {print int($2 / 1024)}' /proc/meminfo)
echo "Python $(python3 -V | cut -d' ' -f2)，可用内存 ${FREE_MEM} MB，交换分区 ${SWAP} MB，可用磁盘 ${FREE_DISK} MB"
(( FREE_MEM + SWAP > 450 )) || die '可用内存不到 450 MB，算分会跑不起来。请先加内存，或者加一个 2 GB 的交换分区。'
command -v nginx >/dev/null || die '没有找到 nginx'
NEED=(); command -v curl >/dev/null || NEED+=(curl); python3 -c 'import ensurepip, venv' 2>/dev/null || NEED+=(python3-venv)
if (( ${#NEED[@]} )); then apt-get update -q && apt-get install -y -q "${NEED[@]}"; fi
if [[ ! -e /opt/manufacturing-arena/current ]]; then
  python3 -c "import socket, sys; sys.exit(socket.socket().connect_ex(('127.0.0.1', $PORT)) == 0)" || die "端口 $PORT 被别的程序占用了，可以换一个：PORT=8021 bash deploy/install.sh"
fi
WORK=$(mktemp -d /tmp/arena-install.XXXXXX); trap 'rm -rf -- "/tmp/arena-install.${WORK#/tmp/arena-install.}"' EXIT
nginx -T >"$WORK/dump" 2>"$WORK/nginx.log" || { cat "$WORK/nginx.log"; die 'nginx 现有的配置就有问题，先修好再装'; }
ROUTE=$(python3 "$SRC/deploy/nginx_route.py" add "$WORK" "$DOMAIN" "$BASE" "$PORT") || die "$ROUTE"

say '2/6 准备程序'
STAMP=$(date +%Y%m%d-%H%M%S)
NEW=/opt/manufacturing-arena/releases/$STAMP
VENV=venv-$( (python3 -V; cat "$SRC/requirements.txt") | sha256sum | cut -c1-10)
mkdir -p "$NEW"
tar -C "$SRC" --exclude=.git --exclude=tests --exclude=tools --exclude=__pycache__ --exclude=.pytest_cache --exclude=.venv --exclude=data --exclude='*.gz' -cf - . | tar -C "$NEW" --no-same-owner -xf -
if [[ ! -e /opt/manufacturing-arena/$VENV/ok ]]; then
  python3 -m venv --clear "/opt/manufacturing-arena/$VENV"
  PIP=/opt/manufacturing-arena/$VENV/bin/pip; GOT=
  fetch(){ "$PIP" install --disable-pip-version-check --timeout 30 --retries 1 "$@" -r "$NEW/requirements.txt"; }
  echo '下载运行环境，大约 50 MB，要等一两分钟……'
  # 服务器自己设过下载源就先用它，否则先走国内镜像，不通再换下一个
  if "$PIP" config list 2>/dev/null | grep index-url >/dev/null; then fetch && GOT=1; fi
  for index in https://pypi.tuna.tsinghua.edu.cn/simple https://mirrors.aliyun.com/pypi/simple https://pypi.org/simple; do
    [[ -n $GOT ]] || { echo "从 $index 下载"; fetch -i "$index" && GOT=1; }
  done
  [[ -n $GOT ]] || die '运行环境没有下载下来，检查一下网络再试'
  touch "/opt/manufacturing-arena/$VENV/ok"
fi
ln -s "/opt/manufacturing-arena/$VENV" "$NEW/.venv"
"$NEW/.venv/bin/python" "$NEW/manage.py" pack
chmod -R u=rwX,go=rX "$NEW"

say '3/6 准备账号和目录'
getent group manufacturing-arena >/dev/null || groupadd --system manufacturing-arena
id manufacturing-arena >/dev/null 2>&1 || useradd --system --gid manufacturing-arena --home-dir /var/lib/manufacturing-arena --no-create-home --shell /usr/sbin/nologin manufacturing-arena
id arena-judge >/dev/null 2>&1 || useradd --system --gid manufacturing-arena --home-dir /nonexistent --no-create-home --shell /usr/sbin/nologin arena-judge
install -d -m 700 -o manufacturing-arena -g manufacturing-arena /var/lib/manufacturing-arena
install -d -m 700 -o arena-judge -g manufacturing-arena /var/lib/manufacturing-arena-judge
# 正式考题的种子：只生成一次，以后更新也不变，否则以前的成绩就不能比了
SEED=/var/lib/manufacturing-arena-judge/seed
[[ -s $SEED ]] || python3 -c 'import secrets; print(secrets.randbelow(2**31 - 1000) + 1000)' > $SEED
chown arena-judge:manufacturing-arena $SEED; chmod 400 $SEED
manage(){ (cd "$NEW" && runuser -u manufacturing-arena -- env DATA_DIR=/var/lib/manufacturing-arena TZ=Asia/Shanghai JUDGE_SOCKET=/run/manufacturing-arena-judge/judge.sock PYTHONDONTWRITEBYTECODE=1 .venv/bin/python manage.py "$@"); }
OLD=$(readlink -f /opt/manufacturing-arena/current 2>/dev/null || true); [[ -f $OLD/app.py ]] || OLD=
if [[ -f /var/lib/manufacturing-arena/arena.sqlite3 ]]; then manage backup; fi

say '4/6 启动'
cd /etc/systemd/system
mkdir -p "$WORK/units"; for u in manufacturing-arena.service manufacturing-arena-judge.service; do [[ ! -f $u ]] || cp -p $u "$WORK/units/"; done
back(){                                        # 出了问题：恢复成更新之前的样子
  trap - ERR; set +e; echo; echo '没有成功，正在恢复……'
  journalctl -u manufacturing-arena -u manufacturing-arena-judge -n 25 --no-pager 2>/dev/null | cut -c1-220
  systemctl stop manufacturing-arena manufacturing-arena-judge
  if [[ -n $OLD ]]; then
    ln -sfn "$OLD" /opt/manufacturing-arena/current; cp -p "$WORK"/units/*.service /etc/systemd/system/; systemctl daemon-reload; systemctl start manufacturing-arena-judge manufacturing-arena
    if curl -fs --retry 20 --retry-connrefused --retry-delay 1 --max-time 5 "http://127.0.0.1:$PORT/healthz" >/dev/null; then echo '已经换回之前的版本，学生可以照常使用。'; else echo '之前的版本也没有起来，请把上面的内容发给我看看。'; fi
  else
    systemctl disable manufacturing-arena manufacturing-arena-judge 2>/dev/null
    rm -f /etc/systemd/system/manufacturing-arena.service /etc/systemd/system/manufacturing-arena-judge.service /opt/manufacturing-arena/current
    systemctl daemon-reload; echo '新装的服务已经撤掉，原来的网站没有动过。'
  fi
  if [[ -n ${NGINX_COPY:-} ]]; then cat "$NGINX_COPY" > "$ROUTE"; nginx -t -q && systemctl reload nginx; echo "nginx 配置已经恢复（备份在 $NGINX_COPY）。"; fi
  exit 1
}
trap back ERR
cat > manufacturing-arena-judge.service <<'UNIT'
[Unit]
Description=Manufacturing arena: scoring, isolated from the network and from accounts
[Service]
User=arena-judge
Group=manufacturing-arena
WorkingDirectory=/opt/manufacturing-arena/current
Environment=PYTHONDONTWRITEBYTECODE=1 JUDGE_SEED_FILE=/var/lib/manufacturing-arena-judge/seed DENO_DIR=/var/cache/manufacturing-arena-judge JUDGE_JOBS=1 JUDGE_MEMORY_MB=450
ExecStart=/opt/manufacturing-arena/current/.venv/bin/python judge.py --socket /run/manufacturing-arena-judge/judge.sock
RuntimeDirectory=manufacturing-arena-judge
RuntimeDirectoryMode=0750
CacheDirectory=manufacturing-arena-judge
Restart=always
RestartSec=2
Nice=5
MemoryMax=800M
TasksMax=256
OOMPolicy=continue
UMask=0077
PrivateNetwork=yes
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
RestrictNamespaces=yes
LockPersonality=yes
CapabilityBoundingSet=
InaccessiblePaths=-/var/lib/manufacturing-arena -/var/lib/writing-class -/var/lib/manufacturing-virtual-lab
[Install]
WantedBy=multi-user.target
UNIT
cat > manufacturing-arena.service <<UNIT
[Unit]
Description=Manufacturing arena: website
After=network.target manufacturing-arena-judge.service
Wants=manufacturing-arena-judge.service
[Service]
User=manufacturing-arena
Group=manufacturing-arena
WorkingDirectory=/opt/manufacturing-arena/current
Environment=TZ=Asia/Shanghai PYTHONDONTWRITEBYTECODE=1 DATA_DIR=/var/lib/manufacturing-arena BASE_PATH=$BASE JUDGE_SOCKET=/run/manufacturing-arena-judge/judge.sock
ExecStart=/opt/manufacturing-arena/current/.venv/bin/python -m uvicorn app:app --host 127.0.0.1 --port $PORT --proxy-headers --forwarded-allow-ips=127.0.0.1 --no-access-log --timeout-graceful-shutdown 5
Restart=always
RestartSec=2
MemoryMax=600M
UMask=0077
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=/var/lib/manufacturing-arena
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
CapabilityBoundingSet=
[Install]
WantedBy=multi-user.target
UNIT
ln -sfn "$NEW" /opt/manufacturing-arena/current
systemctl daemon-reload
systemctl enable -q manufacturing-arena-judge manufacturing-arena
systemctl restart manufacturing-arena-judge manufacturing-arena
curl -fs --retry 20 --retry-connrefused --retry-delay 1 --max-time 5 "http://127.0.0.1:$PORT/healthz" | grep manufacturing-arena >/dev/null

say '5/6 自检：跑一份学生代码，再试几种越权的写法'
manage check

say "6/6 接到 https://$DOMAIN$BASE"
look(){ curl -fsS --max-time 10 --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN$BASE$1"; }
if [[ -f $WORK/new ]]; then
  NGINX_COPY=$(mktemp /root/nginx-before-arena.XXXXXX); cp -p "$ROUTE" "$NGINX_COPY"; echo "nginx 配置先备份到 $NGINX_COPY"
  cat "$WORK/new" > "$ROUTE"; nginx -t -q; systemctl reload nginx; sleep 1
fi
look healthz | grep manufacturing-arena >/dev/null
look '' | grep '四个项目' >/dev/null
trap - ERR

# 旧版本只留最近两个，方便出问题时换回去
cd /opt/manufacturing-arena/releases
for old in $(ls -1d 20* | sort | head -n -3); do rm -rf -- "/opt/manufacturing-arena/releases/${old:?}"; done
cd /opt/manufacturing-arena
for v in venv-*; do ls -l releases/*/.venv | grep -q "/$v\$" || rm -rf -- "/opt/manufacturing-arena/${v:?}"; done

echo; echo "装好了：https://$DOMAIN$BASE"
if ! manage has-teacher; then
  echo; echo '最后一步：给自己建一个老师账号。密码只在这里输入，屏幕上不会显示。'
  manage teacher </dev/tty || echo '老师账号还没建成，把安装命令再运行一次就行，已经装好的部分不受影响。'
fi
