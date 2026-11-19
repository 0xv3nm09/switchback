# Changelog

Versioning follows the project convention `v<day>.<revision>` — project day
0 = Nov 13 2026, day one of each new calendar day starts at revision 1
(full deliverables index: [`docs/records/deliverables-changelog.md`](./docs/records/deliverables-changelog.md)).
Commit history is the fine-grained record; this file is the readable one.

## [Unreleased] — v4.2 audit executed + competition records

### Fixed
- `/api/comment` gated on the streak bitfield — it can no longer state a
  solve that did not happen (FR-43), and `comment`/`follow` are idempotent
  per user per day with 7-day keys (no thread spam).
- Streak bitfield reads decode raw bytes (`redis.getBuffer` + pure
  `parseBits`, tested) — the previous string decode corrupted every byte
  ≥ 0x80, i.e. exactly the players with 8+ day streaks. Dead
  `lastSolvedOnOrBefore` removed; `currentStreak` skips the previous-year
  read except near Jan 1.
- `setChain` awaited everywhere (`ensureBoardCached`) — a fire-and-forget
  write could silently remove the deduction chain (FR-28), including the
  same pattern in `chain.ts`'s fallback path.
- A missing board now answers `no-board` instead of blaming the player's
  arithmetic; anonymous times are labelled approximate; the cue paragraph
  is an aria-live region (assertive on error); fetches abort after 8s;
  loading is no longer dressed up as an error, with a retry button; the
  first-tap key TTL is 7 days; telemetry progress only moves forward.

### Added
- **Practice tiers** — `try another tier` buttons: same date, other size,
  own cache keys, outside the day's leaderboard and streak entirely.
- **Shareable result** — spoiler-labelled route art (box-drawing glyphs,
  tested renderer) with an honest stats line, one tap to copy.
- **Yesterday's board** on the result card — published route + median solve
  time; the solution leaves the server only after the day has expired.
- **Flawless badge** — solved with no hints and no wrong commits.
- **Pinned daily comment** — the post's own comment (archive pointer +
  yesterday's median) posted once per publish, measured numbers only.

### Docs / records
- Competition compliance: [`docs/COMPLIANCE.md`](./docs/COMPLIANCE.md) —
  the 102 numbered Official Rules mapped to status and evidence.
- Submission runbook: [`docs/SUBMISSION.md`](./docs/SUBMISSION.md) — the
  account-gated sequence, Devpost fields, description draft, calendar.
- Record suite archived in-repo: `docs/records/` (REPO-SPEC v1.2, review
  v4.1, code audit v4.2, deliverables changelog v4.2, timeline v2.1) and
  `docs/spec/` (build workbook + implementation doc, verbatim).
- Decision records: [`docs/DECISIONS.md`](./docs/DECISIONS.md).

### Verified
- Full 1,000-board gate receipt (easy 143/143, medium 714/714, hard
  143/143, zero failures) — `docs/RESULTS.md` rendered from the evidence
  JSON; CI asserts a 200-board slice on every push.
- End-to-end review pass: per-file read, pattern sweeps clean (no type
  escapes, no wall-clock in the generation path, no scroll traps), reduced
  motion confirmed to reach the train, 58/58 tests.

## [1.0.0] — planned submission state (Dec 7 tag `v1.0-submission`)

Everything above, plus the account-gated sequence completed:
playtested on desktop/iOS/Android, app uploaded, demo post live in a public
subreddit under 200 members, Devpost form submitted, video hosted, survey
completed. See [`docs/SUBMISSION.md`](./docs/SUBMISSION.md).

## [0.2.0] — Nov 15 2026

- REPO-SPEC audit executed: git initialised with clean provenance, lint
  cleaned, strays removed, CI added, evidence receipts + RESULTS.md,
  leaderboard mechanics extracted and tested (46 tests), FEEDBACK.md,
  ARCHITECTURE.md with diagrams.

## [0.1.0] — Nov 14 2026

- Initial implementation: content engine (seeded generator, exhaustive CSP
  solver, deductive solver), Hono server, React client, preview harness,
  design tokens, 36 tests.

## [Unreleased] — records on private git

- Repo pushed to `github.com/0xv3nm09/switchback` (**private**) for review —
  rule 43's repository link is optional and stays off the Devpost form until
  the owner makes the repo public. CI (typecheck, lint, tests, 200-board
  uniqueness slice) runs on every push.
