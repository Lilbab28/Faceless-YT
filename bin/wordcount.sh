#!/usr/bin/env bash
# Count narration words in a script — excludes [VISUAL] direction, headers,
# the meta block, and horizontal rules. This is the number the style contract
# budgets against (155 wpm).
#
#   bin/wordcount.sh scripts/kurzgesagt-style/01-the-moon-is-leaving.md

set -euo pipefail
[ $# -eq 1 ] || { echo "usage: $0 <script.md>" >&2; exit 1; }

python3 - "$1" <<'PY'
import sys

path = sys.argv[1]
narration = []
for line in open(path):
    s = line.strip()
    if not s or s.startswith(('#', '**', '---', '|', '>')):
        continue
    if '[VISUAL]' in s:
        continue
    narration.append(s)

words = len(' '.join(narration).split())
print(f"{words} narration words  ({words/155:.1f} min at 155 wpm)")
PY
