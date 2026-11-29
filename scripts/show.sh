#!/usr/bin/env bash
# Switch the devnet show: bash scripts/show.sh live | replay | stop   (DEMO, test SOL only)
#   live   = Louisiana DOTD live cameras (needs outbound ssh for the tunnel)
#   replay = pre-recorded world clips counted offline
# Stops whatever show is running first. Logs: $HOME/../crossline-logs or ./crossline-logs
set -u
cd "$(dirname "$0")/.."
LOGS="${CROSSLINE_LOGS:-/c/Users/hasan/crossline-logs}"
mkdir -p "$LOGS"
# A private RPC (e.g. Helius devnet) from the gitignored .env, if set; otherwise the public devnet RPC.
if [ -f .env ] && grep -q "^RPC_URL=" .env; then export "$(grep -m1 "^RPC_URL=" .env)"; fi
stop() {
  powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { (\$_.Name -eq 'node.exe' -and \$_.CommandLine -match 'live-video|replay-show|bots') -or \$_.Name -eq 'ssh.exe' } | ForEach-Object { Stop-Process -Id \$_.ProcessId -Force -ErrorAction SilentlyContinue }" > /dev/null 2>&1
  sleep 2
}
case "${1:-}" in
  stop) stop; echo "show stopped" ;;
  live)
    stop
    (CLUSTER=devnet YOLOX_MODEL=${YOLOX_MODEL:-tiny} YOLOX_THREADS=${YOLOX_THREADS:-6} VIDEO_FPS=${VIDEO_FPS:-8} nohup npm -w oracle run live:video -- --publish --tunnel ssh > "$LOGS/oracle.log" 2>&1 &)
    sleep 3
    (CLUSTER=devnet nohup npm -w oracle run bots -- --count 2 > "$LOGS/bots.log" 2>&1 &)
    echo "live show started (log $LOGS/oracle.log)" ;;
  replay)
    stop
    (CLUSTER=devnet nohup npm -w oracle run replay:show > "$LOGS/replay.log" 2>&1 &)
    sleep 3
    (CLUSTER=devnet nohup npm -w oracle run bots -- --count 2 > "$LOGS/bots.log" 2>&1 &)
    echo "replay show started (log $LOGS/replay.log)" ;;
  *) echo "usage: bash scripts/show.sh live|replay|stop" ;;
esac
