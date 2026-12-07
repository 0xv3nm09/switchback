# Decision records

Significant decisions, newest last. Format: context → decision →
consequences. The research file this record set descends from
(`reddit-game-of-day-idea-research.md`) is referenced by the workbook but
not present on disk — the decisions it backed are restated here so nothing
load-bearing lives only in an absent file.

---

## D-001 — Devvit Web 0.15.3, React, TypeScript 6, Vite 8, Hono

**Context:** the template's tested combination; npm `latest` moved ahead
(TS 7, newer minors).
**Decision:** pin exact versions, commit the lockfile, never track `next`.
**Consequences:** the 0.15.4 `@devvit/analytics` module is knowingly left
unwired until the baseline is playtested (fail-case 13 — a platform bump
mid-build is the bigger risk). Recorded in the README Known gaps.

## D-002 — The engine is pure TypeScript with zero dependencies

**Context:** the content engine must be provable at scale and reviewable by
a judge without any platform.
**Decision:** `src/puzzle/` imports nothing from `@devvit/*`, the server or
the client (lint-enforced); solvers carry termination budgets.
**Consequences:** the 1,000-board uniqueness/deducibility gate runs in CI
and in a browser-free preview; every dependency is a failure surface we did
not take.

## D-003 — Hints teach; they never place a piece

**Context:** the genre's most common complaint is hints that either spoil
the puzzle or point at what you already did.
**Decision:** the hint is the next decidable constraint **and why** it is
decidable, rendered from the human-style solver; the board is unchanged
after a hint.
**Consequences:** hints required a solver that reasons like a person (the
four-rule deductive engine), which also became the difficulty grader — one
component powering FR-11, FR-27 and FR-28.

## D-004 — Inline is playable, not a splash

**Context:** judges score from the demo link; a splash screen adds a click
between a judge and the game, and Reddit has said splashes are not judged.
**Decision:** the `default` entrypoint is the playable board; the expanded
view lands on a home hero with the board directly beneath.
**Consequences:** the inline first screen must carry the whole proposition
(fail-case 14) — the tagline and contextual cue do that; zero-reading
onboarding (FR-40) is a hard constraint on every copy edit.

## D-005 — Colour carries no meaning in the puzzle

**Context:** accessibility is named by the brief; players of comparable
games report colour-only state as a failure.
**Decision:** three count states differ by shape and weight (plain numeral /
filled struck pill / outlined pill with raised dot); greyscale readability
is a test, not a hope.
**Consequences:** every new visual state must pass the greyscale check —
practice, flawless and preview chips included.

## D-006 — Server-authoritative scoring, structural

**Context:** the client is untrusted.
**Decision:** `PublicBoard = Omit<Board, 'solution' | 'minDeductionSteps'>`;
the client never imports solver code (lint-enforced); verify merges
authoritative givens server-side and recomputes time from a server-stamped
first tap.
**Consequences:** any scoring feature must be built server-side; client
convenience data (yesterday's route) only leaves the server after the day
has expired.

## D-007 — Practice boards score nothing

**Context:** practice tiers protect the judged first impression from
weekday luck (v4.2 A2), but the streak and leaderboard count the day's own
board.
**Decision:** practice solves use separate cache/start keys, skip the
leaderboard write and skip the streak bit.
**Consequences:** the practice result card is honestly marked not-recorded;
the daily solve remains the only path to rank and streak.

## D-008 — The share text publishes the route, post-solve

**Context:** the shareable result (A1) shows the route as art; for a daily
puzzle that means the solution shape is public once shared.
**Decision:** ship it as designed (the trade every daily puzzle makes when
it publishes yesterday's answer), with the stats line honest (hints, streak).
**Consequences:** a fast replicator could score well on the same day's
leaderboard; accepted because the shape-to-tap mapping still costs a full
play, and the social reach outweighs a spoofed time on a fresh subreddit.
Revisit if the leaderboard becomes competitive at scale.

## D-009 — No audio, no push notifications, no player-authored boards in v1

**Context:** audio reintroduces mute/visibility obligations for no scored
gain; pushes are gated behind a beta; player-authored boards cannot be
judged in an empty subreddit.
**Decision:** cut all three; player-authored boards stay the roadmap head.
**Consequences:** FR-06 is trivially true; the roadmap section in the README
carries them.

## D-010 — Git private until the owner flips it (flip executed Dec 7)

**Context:** the public repository link is optional in the rules (rule 43);
judges score from the demo link; provenance (rule 34) is satisfied by the
local history.
**Decision:** private through the build; pushed to
`github.com/0xv3nm09/switchback` (private) on Nov 20; made **public on
Dec 7** on the owner's instruction, after a final secrets/personal-info
scan. The link may now go on the Devpost form.
**Consequences:** the Nov 15 commits carry the laptop-default git identity
(`Muhammad Omaid <v3nm@Muhammads-Laptop.local>`) — history was NOT
rewritten to scrub it (hash churn + tag breakage on submission day outweigh
a self-published name on an owner-public repo); all commits after Nov 15
use the noreply identity.

## D-011 — Flair deferred; snoovatars recorded as an open one-hour add

**Context:** the brief lists flair and snoovatars as bonus Reddit-native
features.
**Decision:** flair needs a new `asUser` scope (permission-review surface)
— deferred with reason; snoovatars (available on the client context) are a
small, real add if wanted.
**Consequences:** rule 31's bonus is partially claimed: comments, streaks
and journeys are in; flair/snoovatars are recorded, not built.
