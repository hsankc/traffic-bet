#!/usr/bin/env bash
# Usage: bash collab/run-codex.sh <TASK_ID> [model] [effort]
# Sends collab/tasks/<TASK_ID>.md to Codex and prints only its final message.
set -u
cd "$(dirname "$0")/.."
id="$1"; model="${2:-gpt-6.2-sol}"; effort="${3:-medium}"
spec="collab/tasks/$id.md"
[ -f "$spec" ] || { echo "spec not found: $spec"; exit 2; }
mkdir -p collab/logs
pre=""; [ "${SEARCH:-0}" = "1" ] && pre="--search"   # SEARCH=1 turns on live web search
timeout "${TIMEOUT:-1500}" codex $pre exec -C . -s workspace-write -m "$model" -c "model_reasoning_effort=\"$effort\"" \
  -o "collab/logs/$id.last.md" - < "$spec" > "collab/logs/$id.log" 2>&1
code=$?
echo "codex exit=$code (model=$model, effort=$effort)"
cat "collab/logs/$id.last.md" 2>/dev/null || tail -n 30 "collab/logs/$id.log"
exit $code
