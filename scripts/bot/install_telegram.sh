#!/bin/bash
# Agros Bot on this Mac: the Telegram bot and a local n8n that runs its timetable, both kept running by launchd.
#   bash scripts/bot/install_telegram.sh            install or update, then start
#   bash scripts/bot/install_telegram.sh --remove   stop both and remove them from launchd (data is kept)
# Needs TELEGRAM_BOT_TOKEN in .env.local and n8n in ~/.agros-n8n (npm install n8n there). Guide: docs/TELEGRAM_BOT.md
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
N8N="$HOME/.agros-n8n"
AGENTS="$HOME/Library/LaunchAgents"
DOMAIN="gui/$(id -u)"
NODE="$(command -v node)"

stop() { launchctl bootout "$DOMAIN/$1" 2>/dev/null || true; }
if [ "${1:-}" = "--remove" ]; then
  for l in com.agros.telegrambot com.agros.n8n; do stop "$l"; rm -f "$AGENTS/$l.plist"; done
  echo "Stopped and removed. Subscriptions stay in .agros-bot/, n8n's data in $N8N."; exit 0
fi

grep -q '^TELEGRAM_BOT_TOKEN=.' "$ROOT/.env.local" || { echo "TELEGRAM_BOT_TOKEN is missing from .env.local"; exit 1; }
[ -x "$N8N/node_modules/.bin/n8n" ] || { echo "n8n is missing: install it in $N8N"; exit 1; }
umask 077
if ! grep -q '^AGROS_N8N_BOT_SECRET=.' "$ROOT/.env.local"; then
  [ -z "$(tail -c1 "$ROOT/.env.local")" ] || echo >> "$ROOT/.env.local"
  echo "AGROS_N8N_BOT_SECRET=$(openssl rand -hex 32)" >> "$ROOT/.env.local"
fi
# sign-up codes by Telegram (api/_otp.js) need the bot's public name; the token goes to curl on stdin, not in the process list
if ! grep -q '^TELEGRAM_BOT_USERNAME=.' "$ROOT/.env.local"; then
  TOKEN="$(sed -n 's/^TELEGRAM_BOT_TOKEN=//p' "$ROOT/.env.local" | tr -d "\"'")"
  NAME="$(printf 'url = "https://api.telegram.org/bot%s/getMe"\n' "$TOKEN" | curl -fsS -K - | sed -n 's/.*"username":"\([A-Za-z0-9_]*\)".*/\1/p')"
  [ -z "$NAME" ] || echo "TELEGRAM_BOT_USERNAME=$NAME" >> "$ROOT/.env.local"
fi
# the app's own bridge (api/_n8n.js, served by npm run dev) sends approved events to this n8n, unless you chose another
if ! grep -q '^N8N_WEBHOOK_URL=.' "$ROOT/.env.local"; then
  echo "N8N_WEBHOOK_URL=http://127.0.0.1:5678/webhook/agros" >> "$ROOT/.env.local"
fi
if ! grep -q '^N8N_WEBHOOK_SECRET=.' "$ROOT/.env.local"; then
  echo "N8N_WEBHOOK_SECRET=$(openssl rand -hex 32)" >> "$ROOT/.env.local"
fi

# n8n answers on this computer only, and sends no usage data
cat > "$N8N/n8n.env" <<EOF
N8N_USER_FOLDER=$N8N
N8N_LISTEN_ADDRESS=127.0.0.1
N8N_HOST=localhost
N8N_PORT=5678
N8N_DIAGNOSTICS_ENABLED=false
N8N_PERSONALIZATION_ENABLED=false
GENERIC_TIMEZONE=Asia/Dhaka
EOF

plist() { # label, working folder, log, then the command
  local label="$1" dir="$2" log="$3"; shift 3
  { echo '<?xml version="1.0" encoding="UTF-8"?>'
    echo '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
    echo "<plist version=\"1.0\"><dict><key>Label</key><string>$label</string><key>ProgramArguments</key><array>"
    for a in "$@"; do echo "<string>$a</string>"; done
    echo "</array><key>WorkingDirectory</key><string>$dir</string>"
    echo "<key>EnvironmentVariables</key><dict><key>PATH</key><string>$(dirname "$NODE"):/usr/bin:/bin:/usr/sbin:/sbin</string><key>HOME</key><string>$HOME</string></dict>"
    echo "<key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>30</integer>"
    echo "<key>StandardOutPath</key><string>$log</string><key>StandardErrorPath</key><string>$log</string></dict></plist>"
  } > "$AGENTS/$label.plist"
}
mkdir -p "$AGENTS" "$ROOT/.agros-bot"
stop com.agros.telegrambot; stop com.agros.n8n; sleep 2

# the workflows with their secrets go to a private temporary folder, never to the repo
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
n8n() { "$NODE" --env-file="$N8N/n8n.env" "$N8N/node_modules/n8n/bin/n8n" "$@"; }
for w in agros_telegram_daily:agrosTelegramDaily agros_events:agrosEvents agros_watch:agrosWatch; do
  "$NODE" --env-file="$ROOT/.env.local" -e '
    const fs = require("fs");
    fs.writeFileSync(process.argv[2], fs.readFileSync(process.argv[1], "utf8").replace(/__(\w+?)__/g, (_, k) => process.env[k]));
  ' "$ROOT/workflows/n8n/${w%%:*}.json" "$TMP/${w%%:*}.json"
  n8n import:workflow --input="$TMP/${w%%:*}.json"
  n8n publish:workflow --id="${w##*:}" || n8n update:workflow --id="${w##*:}" --active=true
done

plist com.agros.telegrambot "$ROOT" "$ROOT/.agros-bot/bot.log" "$NODE" --env-file="$ROOT/.env.local" "$ROOT/scripts/bot/telegram_bot.mjs"
plist com.agros.n8n "$N8N" "$N8N/n8n.log" "$NODE" --env-file="$N8N/n8n.env" "$N8N/node_modules/n8n/bin/n8n" start
launchctl bootstrap "$DOMAIN" "$AGENTS/com.agros.telegrambot.plist"
launchctl bootstrap "$DOMAIN" "$AGENTS/com.agros.n8n.plist"
echo "Started. n8n: http://localhost:5678   bot log: .agros-bot/bot.log"
