#!/bin/bash
# Puts your own service keys into .env.local, one question each. Run it yourself:   npm run add:keys
# What you paste is not shown and not printed; Enter alone skips a service and keeps what is there. Then every key is tested.
set -euo pipefail
cd "$(dirname "$0")/.."
touch .env.local; chmod 600 .env.local
git check-ignore -q .env.local || { echo ".env.local is not ignored by git; stopping."; exit 1; }
save() { # name; the value comes on standard input, so it never stands on a command line
  NAME="$1" node -e '
    const fs = require("fs"), n = process.env.NAME, v = fs.readFileSync(0, "utf8").trim();
    if (!v || /[\r\n]/.test(v)) process.exit(1);
    const rest = fs.readFileSync(".env.local", "utf8").split("\n").filter((l) => !l.startsWith(n + "=")).join("\n").replace(/\n+$/, "");
    fs.writeFileSync(".env.local", (rest ? rest + "\n" : "") + n + "=" + v + "\n");'
}
ask() { # name, what it is, where to make it
  local v; printf '\n%s\n  %s\n' "$2" "$3"; read -r -s -p "  Paste it (not shown), or Enter to skip: " v; echo
  if [ -n "$v" ]; then printf '%s' "$v" | save "$1" && echo "  saved"; else echo "  skipped"; fi
}
ask ANTHROPIC_API_KEY "Claude (needs credit on the account)" "https://platform.claude.com/settings/keys"
ask HF_TOKEN "Hugging Face (a token allowed to call Inference Providers)" "https://huggingface.co/settings/tokens"
ask GROQ_API_KEY "Groq (free allowance)" "https://console.groq.com/keys"
ask CLOUDFLARE_ACCOUNT_ID "Cloudflare account id, for the open models Qwen, GLM and GPT-OSS (free daily allowance, no card)" "https://dash.cloudflare.com > Workers AI > Use REST API"
ask CLOUDFLARE_AI_TOKEN "Cloudflare Workers AI token" "the same page"
ask RESEND_API_KEY "Resend, for codes by email" "https://resend.com/api-keys"
ask OTP_EMAIL_FROM "The address those emails come from (its domain must be verified in Resend)" "https://resend.com/domains"
ask EARTHDATA_TOKEN "NASA Earthdata token, for the monthly satellite rain check (free)" "https://urs.earthdata.nasa.gov (Generate Token)"
ask SMS_GATE_USER "SMS through an Android phone: the user name in the SMSGate app, Cloud server on" "https://sms-gate.app"
ask SMS_GATE_PASSWORD "The password the same app shows" "the same screen"
ask SMS_ALLOW_ONLY "While testing: the only phone number that may get an SMS (yours)" "like 01XXXXXXXXX; test it with: npm run sms:test -- 01XXXXXXXXX"
if grep -q '^SMS_GATE_USER=.' .env.local && ! grep -q '^SMS_GATE_URL=.' .env.local; then printf '%s' 'https://api.sms-gate.app/3rdparty/v1/messages' | save SMS_GATE_URL; fi
echo; echo "Testing every key…"; npm run -s check:keys
