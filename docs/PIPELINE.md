# Pipeline

Three upstream projects, wired into one loop. Nothing is vendored — each is installed
or run separately, so upstream updates don't require changes here.

```
  research/notes/ ──┐
  research/raw/  ───┤
                    ▼
         graphify build research            ← tree-sitter + semantic pass, local
                    │
                    ├──► graphify-out/graph.json    queried by /script
                    ├──► graphify-out/GRAPH_REPORT.md
                    └──► graphify export obsidian --dir research/vault
                                    │
                                    ▼
                         research/vault/  (+ graph.canvas)
                                    │
                    obsidian-claude-code-mcp  ← plugin runs inside Obsidian,
                                    │            serves the vault over MCP
                                    ▼
                         Claude Code  ──►  /script <topic>
                                    │
                                    ▼
                    scripts/kurzgesagt-style/NN-<slug>.md
```

The seam that makes this work: **graphify can export its graph as an Obsidian vault**
(`graphify export obsidian`, plus a `graph.canvas` map), and **the Obsidian plugin
serves a vault back over MCP**. So the graph and your notes are one artifact, editable
by hand in Obsidian and queryable by the agent — not two copies drifting apart.

## Setup

### 1. graphify

```bash
uv tool install graphifyy      # or: pipx install graphifyy
graphify install               # registers the /graphify skill with Claude Code
```

Then build the graph:

```bash
bin/research-graph.sh --full   # first run
bin/research-graph.sh          # incremental, after adding notes
```

Outputs land in `graphify-out/` (gitignored) and `research/vault/`.

Useful directly:

```bash
graphify query "tidal braking: numbers and timeline"
graphify explain "angular momentum transfer"
graphify path "the Moon" "day length"
graphify add https://example.com/paper.pdf --author "Name"   # fetch into research/raw
```

### 2. Obsidian plugin (optional, for live vault access)

Desktop-only. Install `obsidian-claude-code-mcp` in Obsidian, open `research/vault/`
as a vault, and enable the plugin. It listens on `localhost:22360`.

`.mcp.json` in this repo already points at it. Claude Code picks it up automatically;
the connection just fails closed when Obsidian isn't running, which is fine — `/script`
falls back to reading `graph.json` and `research/notes/` directly.

Without Obsidian you lose live editing and nothing else. The graph still works.

### 3. Karpathy guidelines

Already inlined into `CLAUDE.md`, retargeted from code to scripts, so there's nothing
to install. To use the upstream skill for actual code work in this repo as well:

```bash
git clone https://github.com/multica-ai/andrej-karpathy-skills
cp -r andrej-karpathy-skills/skills/karpathy-guidelines .claude/skills/
```

## Adding research

1. Drop sources in `research/raw/` (or `graphify add <url>`)
2. Write your own notes in `research/notes/`, one topic per file
3. `bin/research-graph.sh`
4. `/script <topic>`

Notes are what the graph is actually good at connecting — raw PDFs give it text, but
your notes give it the claims. The cross-topic connections that make a video surprising
usually surface in `GRAPH_REPORT.md` rather than from a query you thought to ask.
