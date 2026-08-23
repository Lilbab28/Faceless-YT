# Notes

One topic per file. These are the claims the graph connects and the scripts cite.

Front-matter is optional but makes graph edges much better:

```markdown
---
topic: tidal braking
sources:
  - https://example.com/paper
confidence: high
---

# Tidal braking

The Moon recedes at 3.8 cm/yr, measured by laser ranging off the Apollo retroreflectors.

Earth's rotation slows by ~2.3 ms/century as a result.
```

Rules that keep scripts honest:

- One claim per paragraph, with its number attached
- Note the measurement method, not just the value
- When sources disagree, record **both** numbers and say who says which — the
  disagreement itself is often the most interesting beat in a video
- Mark anything you couldn't verify as `confidence: low`; `/script` surfaces it as
  `[UNVERIFIED]` rather than shipping it clean
