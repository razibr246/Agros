#!/usr/bin/env bash
# The background jobs on the owner's Mac (launchd): the learning loop, the Telegram bot, the Kaggle queue, n8n and the
# job that keeps the Mac awake for them. Paused on 30 Dec 2026; nothing is deleted.
#   bash scripts/automation.sh status | pause | resume
# The GitHub schedules are paused in .github/workflows/{agros-bot,refresh-data,doctor-queue}.yml (commented "schedule:").
set -uo pipefail
JOBS=(learn telegrambot doctorqueue botawake n8n); ME="gui/$(id -u)"
for j in "${JOBS[@]}"; do
  id="com.agros.$j"; plist="$HOME/Library/LaunchAgents/$id.plist"
  case "${1:-status}" in
    pause)  launchctl disable "$ME/$id"; launchctl bootout "$ME/$id" 2>/dev/null ;;
    resume) launchctl enable "$ME/$id"; launchctl bootstrap "$ME" "$plist" 2>/dev/null ;;
    status) ;;
    *) echo "use: status | pause | resume"; exit 1 ;;
  esac
done
sleep 2
for j in "${JOBS[@]}"; do
  if launchctl print "$ME/com.agros.$j" >/dev/null 2>&1; then echo "on      com.agros.$j"; else echo "paused  com.agros.$j"; fi
done
