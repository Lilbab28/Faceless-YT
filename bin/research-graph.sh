#!/usr/bin/env bash
# Build (or refresh) the knowledge graph over research/, and export it as an
# Obsidian vault so the notes and the graph are the same artifact.
#
#   bin/research-graph.sh            incremental update
#   bin/research-graph.sh --full     full rebuild
#
# Requires: uv tool install graphifyy   (or: pipx install graphifyy)

set -euo pipefail
cd "$(dirname "$0")/.."

VAULT="${FACELESS_VAULT:-research/vault}"

if ! command -v graphify >/dev/null 2>&1; then
  echo "graphify not found. Install it with:" >&2
  echo "  uv tool install graphifyy   # or: pipx install graphifyy" >&2
  exit 1
fi

if [ "${1:-}" = "--full" ]; then
  graphify build research
else
  graphify build research --update
fi

graphify export obsidian --dir "$VAULT"

echo
echo "Graph:  graphify-out/graph.json"
echo "Report: graphify-out/GRAPH_REPORT.md"
echo "Vault:  $VAULT/  (open as a vault in Obsidian; graph.canvas is the map)"
