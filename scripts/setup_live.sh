#!/bin/bash
# Puts the live site's settings on Vercel from .env.local, so sign-up codes, SMS and the AI keys work there. You run it yourself:
#   bash scripts/setup_live.sh          Telegram codes and every AI, NASA and email key, then a new deployment
#   bash scripts/setup_live.sh --sms    also asks for an Android phone's SMSGate user and password (docs/PRODUCTION.md)
# No value is printed, and none is put on a command line: each goes to the Vercel CLI on standard input.
set -euo pipefail
cd "$(dirname "$0")/.."
command -v vercel >/dev/null || { echo "Install the Vercel CLI first: npm i -g vercel"; exit 1; }
[ -f .vercel/project.json ] || { echo "Link this folder first: vercel link"; exit 1; }
HAVE="$(vercel env ls production 2>/dev/null | awk '{print $1}')"
valueOf() { sed -n "s/^$1=//p" .env.local 2>/dev/null | tail -1 | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/" | tr -d '\r\n'; }
put() { # name; the value comes on standard input
  if grep -qx "$1" <<<"$HAVE"; then vercel env update "$1" production --yes >/dev/null 2>&1; else vercel env add "$1" production >/dev/null 2>&1; fi && echo "  set: $1" || { echo "  FAILED: $1"; FAILED=1; }
}
FAILED=0
for name in TELEGRAM_BOT_USERNAME AGROS_N8N_BOT_SECRET GEMINI_API_KEYS NASA_API_KEY ANTHROPIC_API_KEY HF_TOKEN GROQ_API_KEY RESEND_API_KEY OTP_EMAIL_FROM; do
  v="$(valueOf "$name")"
  if [ -n "$v" ]; then printf '%s' "$v" | put "$name"; else echo "  not in .env.local, left alone: $name"; fi
done
if [ "${1:-}" = "--sms" ]; then
  echo "SMSGate app on the Android phone > Cloud server on > it shows a user name and a password."
  read -r -p "User name: " u; read -r -s -p "Password (not shown): " p; echo
  [ -n "$u" ] && [ -n "$p" ] || { echo "Both are needed; SMS was left alone."; exit 1; }
  printf '%s' 'https://api.sms-gate.app/3rdparty/v1/messages' | put SMS_GATE_URL
  printf '%s' "$u" | put SMS_GATE_USER; printf '%s' "$p" | put SMS_GATE_PASSWORD; unset p
fi
[ "$FAILED" = 0 ] || { echo "Something was not set; nothing was deployed."; exit 1; }
SITE=https://agroscongress.vercel.app
LAST="$(vercel ls --prod 2>/dev/null | grep -Eo 'https://[^ ]+\.vercel\.app' | head -1)"
echo "Deploying again so the settings count (about 4 minutes)…"
vercel redeploy "$LAST" --target production >/dev/null
echo "Codes can now go by: $(curl -fsS "$SITE/api/accounts?channels=1")"
