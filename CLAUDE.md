# Faceless-YT

A faceless YouTube channel built as a repo: research becomes a knowledge graph,
the graph becomes a script, the script becomes a video.

## Layout

```
research/
  raw/            fetched sources (gitignored — re-fetch, don't commit)
  notes/          your own notes, one topic per file, markdown
scripts/
  kurzgesagt-style/
    00-channel-analysis.md   the format spec — voice, act structure, title rules
    NN-<slug>.md             finished narration scripts
bin/
  research-graph.sh          refresh the knowledge graph (initial build: /graphify .)
  wordcount.sh               narration word count for a script
docs/
  PIPELINE.md                how the three upstream tools wire together
```

`scripts/kurzgesagt-style/00-channel-analysis.md` is **the style contract**. It is not
background reading — the act structure, word budget, and voice rules in it are the
spec every script is checked against.

## The pipeline

Three external projects do the heavy lifting. None are vendored here; all are
installed or run separately. See `docs/PIPELINE.md` for setup.

| Tool | Role |
|---|---|
| [graphify](https://github.com/Graphify-Labs/graphify) | turns `research/` into a queryable knowledge graph, and exports it as an Obsidian vault |
| [obsidian-claude-code-mcp](https://github.com/iansinnott/obsidian-claude-code-mcp) | serves that vault back to Claude Code over MCP |
| [andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) | the behavioral rules below |

Run `/script <topic>` to go from graph to draft.

## Working rules

Adapted from [andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills)
(MIT), retargeted from code to scripts. The original four principles, applied here:

### 1. Think before writing

Don't assume, don't hide confusion, surface tradeoffs.

- A topic that doesn't have a real mechanism and a real twist is not a video. Say so
  before writing 1,600 words.
- If the research contradicts itself, name the contradiction. Don't silently pick the
  more dramatic number.
- If a framing is more interesting than the one asked for, propose it. Push back.

### 2. Simplicity first

- One mechanism per video, explained once, with one analogy. Not three.
- No subplot that doesn't feed the twist.
- If a passage needs a second read to parse, it fails out loud in narration. Rewrite it.
- Cut any sentence that only restates the previous one.

### 3. Surgical changes

When editing an existing script:

- Change the beat you were asked to change. Leave adjacent beats alone.
- Don't "improve" `[VISUAL]` lines you weren't asked about.
- Match the voice already on the page, even where you'd phrase it differently.
- Notice a factual problem elsewhere? Flag it. Don't silently rewrite it.

### 4. Verifiable success criteria

Every script is checkable against the style contract, not vibes:

- Narration word count within ±10% of the runtime target at 155 wpm
- Every act present, in order, at roughly the beat times in the contract
- Hook is three beats: ordinary statement → violent reframe → contract
- The twist re-scales the dread rather than resolving it
- Closing 60s is second person
- Every load-bearing number traces to a note in `research/notes/`

Check these explicitly before calling a draft done. "Reads well" is not a criterion.

## Facts

This channel's brand rests on being right. Every number, date, and mechanism in a
script must trace to something in `research/notes/`. If it doesn't, mark it `[UNVERIFIED]`
inline rather than shipping it clean — an unmarked wrong number costs more than a
visible gap.
