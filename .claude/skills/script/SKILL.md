---
name: script
description: "Draft or revise a Kurzgesagt-style narration script for this channel, grounded in the research knowledge graph. Use when asked to write a script, draft a video, turn a topic into an explainer, or revise an existing script in scripts/kurzgesagt-style/."
---

# /script

Turn a topic into a narration script that satisfies the style contract in
`scripts/kurzgesagt-style/00-channel-analysis.md`.

## Usage

```
/script <topic>              draft a new script
/script <topic> --outline    beats and word budget only, no prose
/script NN --revise "<what>" revise an existing script, surgically
```

## Step 1 — Ground it in the graph

Read `scripts/kurzgesagt-style/00-channel-analysis.md` first. It is the spec.

Then pull what's actually known about the topic. If `graphify-out/graph.json` exists,
query it rather than grepping `research/`:

```bash
graphify query "<topic>: mechanism, numbers, timeline"
graphify explain "<the central object>"
graphify path "<the object>" "<the consequence>"    # this often *is* the act structure
```

If there is no graph yet, read `research/notes/` directly and tell the user the graph
is stale — don't silently fall back and let them think it was graph-grounded.

If the Obsidian MCP server is connected, the vault is live: read notes through it so
edits made in Obsidian are picked up without a rebuild.

## Step 2 — Check the topic is a video

Before writing anything, confirm the topic has all four. State which it has.

1. **A familiar object** the viewer already believes something about
2. **One clean mechanism** — real physics/biology, explainable with a single analogy
3. **A deep past and a deep future** — the thing got this way, and it's still going
4. **A true twist** — a larger frame that re-scales the dread, factually, not manufactured

Missing #2 or #4 → say so and propose a reframing. Do not write 1,600 words on a topic
that has no twist; the ending will be preachy and the whole video fails on it.

## Step 3 — Budget the beats

At 155 wpm, runtime sets the word count. A 10:30 video is ~1,620 words.
Allocate against the act structure in the contract before writing prose:

```
HOOK        0:00–0:45   ~115w   ordinary → violent reframe → contract
ACT 1       0:45–3:00   ~350w   why you should care, made physical
ACT 2       3:00–5:00   ~310w   backstory / deep past
ACT 3       5:00–6:30   ~230w   the mechanism, one analogy
ACT 4       6:30–8:30   ~310w   escalation, dread peaks
TWIST       8:30–9:30   ~155w   zoom out, the dread was mis-scaled
RESOLUTION  9:30–10:30  ~155w   optimistic nihilism, second person
```

Scale proportionally for other runtimes.

## Step 4 — Write

Format matches `01-the-moon-is-leaving.md` exactly: a header block (format, runtime,
word count, tone), then acts as `## SECTION — NAME — M:SS`, narration as plain
paragraphs, direction as `` `[VISUAL] ...]` `` lines.

Voice rules, from the contract — these are hard constraints, not preferences:

- **Second person.** "Your day is getting longer," not "days get longer."
- **Short declaratives**, then one long sentence to breathe, then short again.
- **Every cosmic number converted to a body-scale object.** Never "a large distance."
- **Paragraph-initial "But"** is the gear change. Use it deliberately, not constantly.
- **Hedge once, not four times.** Precision lives in the sources, not the prose.
- **The last 60 seconds address the viewer** — stop describing the universe, talk to them.
- No channel intro, no "before we start." Logo sting lands after the hook.

Humor lives inside `[VISUAL]` lines. Never interrupt narration for a joke.

## Step 5 — Verify before delivering

Run these checks and report the results. Do not skip because it reads well.

```bash
bin/wordcount.sh scripts/kurzgesagt-style/NN-<slug>.md
```

It reports narration words and the implied runtime at 155 wpm, excluding `[VISUAL]`
direction and the meta block. Compare against the Step 3 budget.

- [ ] Word count within ±10% of budget
- [ ] All seven sections present, in order, timings monotonic
- [ ] Hook is exactly three beats and ends on a contract sentence
- [ ] Exactly one mechanism, explained once
- [ ] Twist re-scales the dread rather than resolving it
- [ ] Closing 60s is second person
- [ ] Every load-bearing number traces to `research/notes/` — anything that doesn't is
      marked `[UNVERIFIED]` inline

Report any check that fails. A flagged gap beats a clean-looking wrong number.

## Revising

`--revise` is surgical. Change the beat named, leave the rest alone — including
`[VISUAL]` lines you weren't asked about. Match the voice on the page. If you spot a
factual problem elsewhere, flag it in your reply; don't quietly rewrite it.

Re-run the Step 5 checks after any revision: word budget is the one that breaks silently.
