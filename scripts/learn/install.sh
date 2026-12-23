#!/usr/bin/env bash
# Runs Agros's learning loop (scripts/learn/agros_learn.mjs) every 30 minutes on this Mac.   Remove it: bash scripts/learn/install.sh --remove
set -eu
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; L=com.agros.learn; P="$HOME/Library/LaunchAgents/$L.plist"
launchctl bootout "gui/$(id -u)/$L" 2>/dev/null || true
if [ "${1:-}" = "--remove" ]; then rm -f "$P"; echo "removed $L"; exit 0; fi
mkdir -p "$ROOT/.cache/learn"
BIN="$(dirname "$(command -v node)"):$(dirname "$(command -v kaggle)"):$(dirname "$(command -v python3)"):/usr/bin:/bin:/usr/sbin:/sbin"
cat > "$P" <<X
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
 <key>Label</key><string>$L</string>
 <key>ProgramArguments</key><array><string>$(command -v node)</string><string>$ROOT/scripts/learn/agros_learn.mjs</string></array>
 <key>WorkingDirectory</key><string>$ROOT</string>
 <key>EnvironmentVariables</key><dict><key>PATH</key><string>$BIN</string><key>HOME</key><string>$HOME</string></dict>
 <key>StartInterval</key><integer>1800</integer>
 <key>LowPriorityIO</key><true/><key>Nice</key><integer>10</integer>
 <key>StandardOutPath</key><string>$ROOT/.cache/learn/run.log</string>
 <key>StandardErrorPath</key><string>$ROOT/.cache/learn/run.log</string>
</dict></plist>
X
launchctl bootstrap "gui/$(id -u)" "$P"; echo "installed $L: every 30 minutes; see: npm run learn:status"
