#!/usr/bin/env bash
# Runs the Codex task specs listed in collab/queue.txt one after another, so
# work continues even when the lead is unavailable. Finished ids are appended
# to collab/queue.done and skipped next time.
cd "$(dirname "$0")/.."
touch collab/queue.done
while read -r id model effort; do
  [ -z "$id" ] && continue
  case "$id" in \#*) continue ;; esac
  grep -qx "$id" collab/queue.done && continue
  echo "== $(date +%H:%M) running $id"
  TIMEOUT="${TIMEOUT:-3600}" bash collab/run-codex.sh "$id" "${model:-gpt-6.2-sol}" "${effort:-medium}" | tail -5
  echo "$id" >> collab/queue.done
done < collab/queue.txt
