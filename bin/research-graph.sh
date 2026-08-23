#!/usr/bin/env bash
# Refresh the knowledge graph over this repo (research/ included), and export it as
# an Obsidian vault so the notes and the graph stay one artifact.
#
#   bin/research-graph.sh            incremental re-extract + vault export
#   bin/research-graph.sh --cluster  rerun clustering on the existing graph
#
# NOTE: there is no `graphify build` CLI command. The *initial* full build is
# agent-orchestrated — run `/graphify .` inside Claude Code once. After
# that, this script keeps the graph current without an LLM.
#
# Requires: uv tool install graphifyy && graphify install

set -euo pipefail
cd "$(dirname "$0")/.."

# Vault lives inside graphify-out/ on purpose: graphify excludes that directory
# from its own scan, so the export cannot be re-ingested on the next update.
VAULT="${FACELESS_VAULT:-graphify-out/obsidian}"

if ! command -v graphify >/dev/null 2>&1; then
  echo "graphify not found. Install it with:" >&2
  echo "  uv tool install graphifyy   # or: pipx install graphifyy" >&2
  echo "  graphify install            # registers the /graphify skill" >&2
  exit 1
fi

if [ ! -f graphify-out/graph.json ]; then
  echo "No graph yet at graphify-out/graph.json." >&2
  echo "Run the initial build inside Claude Code:  /graphify ." >&2
  exit 1
fi

if [ "${1:-}" = "--cluster" ]; then
  graphify cluster-only .
else
  graphify update .
fi

graphify export obsidian --dir "$VAULT"
graphify export html

echo
echo "Graph:  graphify-out/graph.json"
echo "Report: graphify-out/GRAPH_REPORT.md"
echo "HTML:   graphify-out/graph.html"
echo "Vault:  $VAULT/  (open as a vault in Obsidian; graph.canvas is the map)"
