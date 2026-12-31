#!/usr/bin/env bash
# 工坊自愈：已经活着就不动，死了就拉起来。跑一次一条命令，不用记 pid。
cd "$(dirname "$0")/.." || exit 1
if curl -s -o /dev/null --max-time 2 http://127.0.0.1:8780/state; then
  echo "工坊已在 8780 上活着"
  exit 0
fi
setsid nohup python3 orchestra/daemon.py --port 8780 > orchestra/daemon.log 2>&1 < /dev/null &
disown
for i in 1 2 3 4 5; do
  sleep 1
  curl -s -o /dev/null --max-time 2 http://127.0.0.1:8780/state && { echo "工坊已拉起"; exit 0; }
done
echo "拉不起来，看 orchestra/daemon.log"; exit 1
