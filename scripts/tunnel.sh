#!/usr/bin/env bash
# Expose Agros local dev server (5173) or local Ollama agros-chakra (11434) via localtunnel, Serveo, Pinggy, cloudflared, or ngrok.
# Usage: bash scripts/tunnel.sh [localtunnel|serveo|pinggy|cloudflared|ngrok] [port]
set -euo pipefail

TOOL="${1:-localtunnel}"
PORT="${2:-5173}"

if [ "$TOOL" = "localtunnel" ]; then
  exec npx --no-install localtunnel --port "${PORT}"
elif [ "$TOOL" = "serveo" ]; then
  exec ssh -o StrictHostKeyChecking=accept-new -R "80:localhost:${PORT}" serveo.net
elif [ "$TOOL" = "pinggy" ]; then
  exec ssh -o StrictHostKeyChecking=accept-new -p 443 -R0:"localhost:${PORT}" a.pinggy.io
elif [ "$TOOL" = "cloudflared" ]; then
  if ! command -v cloudflared >/dev/null 2>&1; then
    echo "cloudflared not installed. Install on macOS with: brew install cloudflared" >&2
    exit 1
  fi
  exec cloudflared tunnel --url "http://127.0.0.1:${PORT}"
elif [ "$TOOL" = "ngrok" ]; then
  if ! command -v ngrok >/dev/null 2>&1; then
    echo "ngrok not installed. Install on macOS with: brew install ngrok/ngrok/ngrok" >&2
    exit 1
  fi
  exec ngrok http "${PORT}"
else
  echo "Unknown tool '$TOOL'. Use 'localtunnel', 'serveo', 'pinggy', 'cloudflared', or 'ngrok'." >&2
  exit 1
fi
