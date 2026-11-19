# Records index

Everything in `docs/records/` and `docs/spec/` is an archived copy of the
project's planning and review suite, which lives outside the repository in
the project records folder. The copies are the **in-repo record** — the
canonical originals stay outside; if they change, re-copy and re-commit.

| Copy | Original | Dated | What it is |
|---|---|---|---|
| [`REPO-SPEC.md`](../../REPO-SPEC.md) (repo root) | same file | Nov 14 (v1.2) | The house-standard audit that started the record suite — requirements→status→evidence, file manifest, ranked gaps |
| [`spec/build-workbook.md`](../spec/build-workbook.md) | `switchback-build-workbook.md` | Nov 14 | The AUTHORITATIVE spec — §3 Requirements (44 FRs) wins over every other document; architecture, use cases, dry runs, fail cases, evaluation |
| [`spec/implementation.md`](../spec/implementation.md) | `switchback-implementation.md` | Nov 14 | Pinned dependencies, per-integration API usage, module contracts, repo tree |
| [`records/deliverables-changelog.md`](./deliverables-changelog.md) | `switchback-changelog.md` | Nov 17 (v4.2) | The deliverables index and day-by-day log — versioning convention `v<day>.<revision>`, day 0 = Nov 13 |
| [`records/review-v4.1.md`](./records/review-v4.1.md) | `switchback-review-v4.1.md` | Nov 17 (v4.1) | Checkpoint review — what landed, verified by running it; the calendar verdict |
| [`records/code-audit-v4.2.md`](./records/code-audit-v4.2.md) | `switchback-code-audit-v4.2.md` | Nov 17 (v4.2) | Line-level audit — 4 🔴, 7 🟡, 3 ⚪, 12 enhancements, feature tiers. **Executed Nov 17–18** (commits `0d5756e`, `730787a`, `429902f`) |
| [`records/timeline.md`](./records/timeline.md) | `switchback-timeline.md` | Nov 15 (v2.1) | The 4-phase plan to Dec 8; **supersedes** workbook §12 |

## Referenced but absent

- `reddit-game-of-day-idea-research.md` — the research/decision record the
  workbook cites. Not present on disk as of Nov 18; the decision it records
  (why Train Tracks-style daily routing, why the transit identity) is
  summarised in [`docs/DECISIONS.md`](../DECISIONS.md).

## Status caveat when reading the copies

These records describe the tree at their review date. The v4.1 review's
"nothing happened for three days" verdict and the v4.2 audit's 🔴 findings
were **acted on** — see [`docs/RESULTS.md`](../RESULTS.md),
[`CHANGELOG.md`](../../CHANGELOG.md) and the git log for what happened
after. The archive-depth warning in the timeline is the one finding that
stays urgent until the daily cron is actually running on the platform.
