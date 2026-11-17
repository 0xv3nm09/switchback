# Switchback — deliverables index & changelog

**Version:** v4.2 · **Updated:** Nov 17 2026

Versioning: `v<day>.<revision>`, where project day one = **0**. Day 0 is Nov 13 2026 (first deliverable). A second revision on the same day increments the revision; the next day starts at revision 1.

| Day | Date |
|---|---|
| 0 | Nov 13 2026 |
| 1 | Nov 14 |
| 2 | Nov 15 |
| 3 | Nov 16 |
| 4 | Nov 17 |

---

## Current deliverables

| Version | File | What it is | Status |
|---|---|---|---|
| v1.1 | `reddit-game-of-day-idea-research.md` | Phase 1–2: the field, the saturation map, five candidates, the locked pick, and §9 the researched mechanic decision | current |
| v1.1 | `switchback-build-workbook.md` | Phase 3 spec: 44 numbered requirements, architecture, diagrams, use cases, dry runs, fail cases, evaluation | current — §12 build plan **superseded by the timeline** |
| v1.1 | `switchback-implementation.md` | Pinned deps, per-integration API usage, module contracts, repo tree, run/deploy, hardening pass | current — `@devvit/analytics` note **outdated**, see review v4.1 |
| v1.1 | `tokens.css` | Design system; measured contrast, light and dark | current — live copy is `switchback/src/client/tokens.css` (370 lines) |
| v1.2 | `switchback/REPO-SPEC.md` | House-standard audit: requirements→status→evidence, file manifest, ranked gaps | current — 8 of 10 gaps now closed |
| v2.1 | `switchback-timeline.md` | 4-phase plan to Dec 8, with the two calendar-bound constraints | current — **Phase 1 not started** |
| v4.1 | `switchback-review-v4.1.md` | Checkpoint review: what landed, what I verified by running it, the 0.15.4 finding, re-ranked gaps | current |
| v4.2 | `switchback-code-audit-v4.2.md` | Line-level code audit: 14 issues ranked by severity, 12 enhancements, 9 feature proposals in 3 tiers | current |
| v4.2 | `switchback-changelog.md` | This index | current |

---

## Log

### v4.2 — Nov 17
- **Line-level code audit** of all 53 source files (244 KB). Read the server, puzzle engine and client; ran static scans for determinism hazards, type escapes, unbounded loops, accessibility and fetch safety.
- **Confirmed strong**: zero `as any` / `@ts-ignore` / non-null assertions in 4,566 lines; determinism intact (no unseeded randomness or wall-clock in the generation path); both solvers carry termination budgets; secret-keeping is structural; `on-install` prebuilds *and* publishes.
- **4 issues flagged 🔴**: `/api/comment` posts a solve claim without verifying a solve; no duplicate-comment guard; the streak bitfield's Redis encoding seam is untested and may corrupt past 8 consecutive days; `void setChain` may never persist.
- **7 🟡 and 3 ⚪** covering fetch timeouts, loading-state copy, start-key TTL, stale telemetry counters, a missing `aria-live`, dead code doing 61 Redis round-trips, and preview paths still in the client bundle.
- **Feature proposals**: shareable text result grid (Tier A1, highest value not yet built), "try another tier" to protect the first impression against weekday luck (A2), yesterday's solution on the result card (A3).

### v4.1 — Nov 17
- **Review of `4887e3f`.** Verified by running: typecheck clean, lint clean, **46/46 tests** (up from 36), 1,000-board receipt genuine and internally consistent, `RESULTS.md` genuinely rendered from JSON.
- **8 of 10 audit gaps closed** in three commits on Nov 14. Remaining: `docs/DIAGRAMS.md`, `Makefile` (droppable with a reason).
- **New finding: Devvit 0.15.4 shipped Nov 16**, including `@devvit/analytics` with the `client/reddit` and `server/reddit` subpaths — plus an undocumented `server/reddit/test` helper. The Journeys façade can become a real integration. Decision and sequencing in the review.
- **`docs/FEEDBACK.md` entry 3 is now stale** — accurate Nov 14, resolved by the Nov 16 release.
- **Flagged: nothing changed in the repo for three days, and Phase 1 never started.** Archive depth down from 24 boards to 21.

### v2.1 — Nov 15
- `switchback-timeline.md` written, superseding the workbook's build plan, which assumed a standing start.
- Established the two calendar-bound constraints: the never-performed device playtest (Stage-1 gate) and archive depth (unrecoverable per day).
- Deadline pinned: **Wed Dec 9, 7:00 AM PKT**.

### v1.2 — Nov 14
- `REPO-SPEC.md`: full house-standard audit of the built repo. Verified FR-18 structurally, FR-02 tap-only, FR-43 against the *shipped bundle*. Ten gaps ranked; git absence first.
- 1,000-board gate could not be completed in the cloud container (2 cores, killed mid-run); 60/60 independent sample passed.

### v1.1 — Nov 14
- Phase 3 built: workbook, implementation detail, `tokens.css`. Mermaid diagrams validated by rendering. Contrast ratios computed, not asserted.
- Platform verified against source: **0.15.3** (not the 0.13.x search surfaces), inline mode is **tap/click only** (no drag), Blocks deprecated, official template uses **Hono + TypeScript 6.0.3**.
- Idea research §9 added: mechanic decision resolved — Train Tracks logical core, fully reskinned, name not used.

### v0.2 — Nov 13
- Phase 2: clone check passed, platform gates recorded, conditional-go checks dated. Switchback locked; Four Seconds kept as backup; port lane dropped (no owned game IP).

### v0.1 — Nov 13
- Phase 0–1: brief classified, five candidates researched and scored, Switchback recommended.
- Key strategic finding: judges score from a demo post in a <200-member subreddit and need not play — so the winning shape is a single-player-complete puzzle, community layered on top.

---

## Open decisions

| # | Decision | Needed by |
|---|---|---|
| 1 | Bump `@devvit/*` 0.15.3 → 0.15.4 to make Journeys real, or keep the no-op façade | After Phase 1 baseline, ~Nov 19 |
| 2 | Drop `Makefile` with a stated reason, or add 4 targets | Before Dec 5 freeze |
| 3 | Which single `⚠️` is the honest disclosed gap (draft in `REPO-SPEC.md` §5) | Before Dec 7 README final |
| 4 | Which Tier A features to build (code audit v4.2 Part 3) | After the first successful playtest |
| 5 | Keep the Mon-easy/Sat-hard cadence, or neutralise weekday luck for judging week (A2) | Before Dec 5 freeze |
