#!/usr/bin/env bash
# 卸载。账号和成绩都留着，重新安装就能接着用。
set -euo pipefail
DOMAIN=${DOMAIN:-aizzh.cn}
[[ $EUID -eq 0 ]] || { echo '请用 root 运行'; exit 1; }
HERE=$(cd "$(dirname "$0")" && pwd)
WORK=$(mktemp -d /tmp/arena-remove.XXXXXX)
nginx -T >"$WORK/dump" 2>/dev/null
CONF=$(python3 "$HERE/nginx_route.py" remove "$WORK" "$DOMAIN" /arena/ 0) || { echo "$CONF"; exit 1; }
if [[ -f $WORK/new ]]; then
  COPY=$(mktemp /root/nginx-with-arena.XXXXXX); cp -p "$CONF" "$COPY"; cat "$WORK/new" > "$CONF"
  if nginx -t -q; then systemctl reload nginx; echo "nginx 里的那一段去掉了（备份在 $COPY）。"; else cat "$COPY" > "$CONF"; echo 'nginx 配置没改成，已经恢复'; exit 1; fi
fi
systemctl disable -q --now manufacturing-arena manufacturing-arena-judge 2>/dev/null || true
rm -f /etc/systemd/system/manufacturing-arena.service /etc/systemd/system/manufacturing-arena-judge.service
systemctl daemon-reload
rm -rf /opt/manufacturing-arena /var/cache/manufacturing-arena-judge
echo '卸载好了。账号和成绩还在 /var/lib/manufacturing-arena，重新安装就能接着用。'
