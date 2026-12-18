#!/usr/bin/env bash
# Verifies a bot or data-refresh run before it publishes: `npm test && npm run build`.
# When they fail on freshly generated data (for example a rebuilt Chakra knowledge base whose search falls one passage
# under the floor in src/engine/semanticSearch.test.js), it puts back the committed copy of one group of changed files
# at a time, most likely first, and checks again. So a run publishes every refreshed file that passes and never one
# that fails; no test floor is lowered. It exits 1 only when the committed code itself fails (a real bug to fix).
# What was kept back, and the failing tests, go to the run summary ($GITHUB_STEP_SUMMARY).
# Usage: bash scripts/bot/verify_or_keep.sh            (from the repository root, after the refresh steps)
set -u
LOG="$(mktemp)"
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/null}"

check() { npm test >"$LOG" 2>&1 && npm run build >>"$LOG" 2>&1; }
failing() { grep -E '^✖ ' "$LOG" | grep -v 'failing tests' | sort -u | head -10; }
clean() { [ -n "${CI:-}" ] && git clean -fdq -- "$@" 2>/dev/null; return 0; }   # CI only: never deletes untracked files on a laptop
changed() { git status --porcelain -- "$@" | grep -q .; }
note() { echo "$*"; echo "$*" >>"$SUMMARY"; }

if check; then note "Tests and build pass on the refreshed data: everything is kept."; exit 0; fi
note "Tests or build failed on the refreshed data:"; failing | tee -a "$SUMMARY"

# 1. groups that are made together and are most often the cause, kept back together
KEEP=(
  "src/data/models/chakra_knowledge_base.json src/data/models/chakra_embeddings.json"
  "src/data/water/glofas_cells.json src/data/water/glofas_history.json"
  "docs/EVIDENCE.md docs/evidence"
)
# 2. then every other folder with changes, one at a time
while IFS= read -r d; do KEEP+=("$d"); done < <(git status --porcelain | sed 's/^...//' | xargs -n1 dirname 2>/dev/null | sort -u)

for g in "${KEEP[@]}"; do
  # shellcheck disable=SC2086
  changed $g || continue
  # shellcheck disable=SC2086
  git checkout -- $g 2>/dev/null; clean $g
  note "Kept the committed copy of: $g"
  if check; then note "Tests and build pass now; the other refreshed files are kept."; exit 0; fi
done

# 3. nothing refreshed passes: publish nothing; the committed code is checked once more
git checkout -- . 2>/dev/null; clean src public services docs
if check; then note "No refreshed file could be kept; nothing is published this run."; exit 0; fi
note "The committed code itself fails its tests or build:"; failing | tee -a "$SUMMARY"; tail -40 "$LOG"
exit 1
