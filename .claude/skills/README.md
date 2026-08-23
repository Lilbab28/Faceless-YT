# Skills

Everything in this directory loads automatically in any Claude Code session opened
in this repo — no setup, no re-uploading. Commit a skill here and it travels with
the repo, for you and anyone who clones it.

| Skill | Invoke | Source |
|---|---|---|
| `script` | `/script <topic>` | this repo |
| `karpathy-guidelines` | `/karpathy-guidelines`, or applied automatically when writing code | vendored from [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) (MIT) |

`karpathy-guidelines` is vendored unmodified. Its principles are *also* restated in
`CLAUDE.md`, retargeted from code to script writing — the skill governs code work in
this repo, `CLAUDE.md` governs the writing.

## Not vendored: graphify

`/graphify` is not committed here because it ships with the CLI and needs the binary
anyway. It installs itself globally, once per machine:

```bash
uv tool install graphifyy      # or: pipx install graphifyy
graphify install               # registers /graphify with Claude Code
```

After that it is available in every project, not just this one.

## Scopes

- **`.claude/skills/` (here)** — committed, travels with the repo, works on any machine
  that clones it. Prefer this.
- **`~/.claude/skills/`** — every project on one machine, but local only and not backed
  up. Good for personal tooling, wrong for anything the repo depends on.
