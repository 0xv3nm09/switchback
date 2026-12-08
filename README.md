# Switchback — a daily transit-routing puzzle for Reddit

[![CI](https://github.com/0xv3nm09/switchback/actions/workflows/ci.yml/badge.svg)](https://github.com/0xv3nm09/switchback/actions/workflows/ci.yml)
[![play live](https://img.shields.io/badge/play-live%20on%20Reddit-ff4500)](https://www.reddit.com/r/switchback_daily/)
![boards verified](https://img.shields.io/badge/boards%20verified%20unique-1%2C000-2ea44f)
![solutions sent to client](https://img.shields.io/badge/solutions%20sent%20to%20client-0-2ea44f)
![license](https://img.shields.io/badge/license-MIT-blue)

![Switchback cover: the daily transit puzzle for Reddit, shown in the dark theme. Lay one continuous track from entrance to exit; the numbers say how many pieces each row and column holds; exactly one solution, proven before it ships. One board a day, everyone plays the same one. 1,000 boards verified unique, 0 solutions ever sent to the client, AA contrast in both themes, tap-only input that works inline. Beside the text, a finished 7x7 board: a coral entrance stub on the left edge, a continuous pale track winding through thirty-three squares, a coral exit stub at the bottom, and every row and column count shown as a filled green pill with its numeral struck through.](https://raw.githubusercontent.com/0xv3nm09/switchback/master/docs/screenshots/poster-dark.png)

**Play the current board:** **[r/switchback_daily](https://www.reddit.com/r/switchback_daily/)** — a new board is posted every day at 13:07 UTC; the top post is always today's. ([the 2026-12-07 board](https://www.reddit.com/r/switchback_daily/comments/1yex677/switchback_20261207/), if you want a fixed one)
**App listing:** [developers.reddit.com/apps/switchback-daily](https://developers.reddit.com/apps/switchback-daily)

**Docs:** [Evidence map](https://github.com/0xv3nm09/switchback/blob/master/docs/EVIDENCE.md) (criteria → proof) · [Diagrams](https://github.com/0xv3nm09/switchback/blob/master/docs/DIAGRAMS.md) · [Architecture](https://github.com/0xv3nm09/switchback/blob/master/docs/ARCHITECTURE.md) · [Compliance](https://github.com/0xv3nm09/switchback/blob/master/docs/COMPLIANCE.md) · [Build feedback](https://github.com/0xv3nm09/switchback/blob/master/docs/FEEDBACK.md) (12 platform issues, with repros) · [Results](https://github.com/0xv3nm09/switchback/blob/master/docs/RESULTS.md)

---

## For judges — 60 seconds

1. **[Open r/switchback_daily](https://www.reddit.com/r/switchback_daily/)** and click the top post — that is always the current day's board. It is playable right there in the feed, with no tap needed to start and no account required.
2. **Tap any square.** It cycles empty → X → the track pieces that actually fit the neighbours. Only legal pieces are ever offered, so you cannot paint yourself into nonsense.
3. **Watch a row count fill in** as you satisfy it, and a column count grow an outline if you overshoot. No colour is doing that work — it is shape and weight, so it reads in greyscale.
4. **Commit a finished route.** The line settles and a train runs it end to end. That is the whole game.
5. If you want the long version: tap **Full board** for the home screen with the leaderboard, the archive, practice sizes, and the rules.

Nothing is gated behind an account. Signing in only makes a solve count toward the leaderboard and your streak.

## What it is

Switchback is a daily puzzle that runs inside a Reddit post. Each day, every player gets the same board: a grid with two fixed terminals — an entrance on the left edge, an exit at the bottom — and a number beside every row and column saying how many cells of that line carry track. A few pieces are pre-laid. You tap squares to cycle them between empty, marked-empty, and a piece of track, laying one continuous line from the entrance to the exit that matches every count exactly.

Every board has exactly one solution, and it can always be reached by pure reasoning — never a guess. When you commit a correct route, the line settles into a finished track and a train runs it from end to end. Then you get your time, your streak, and your rank for the day. The feed view is playable the moment it appears; opening the full board lands on a home screen with your record, today's leaderboard, the archive, and how to play — with the board right beneath it.

## Who it is for

People who like a short daily logic puzzle — the same crowd that does a crossword or a nonogram with their morning coffee — and Reddit communities that want a small, fair, daily ritual. No account is needed to play; signing in lets a solve count toward the day's leaderboard and your streak.

## How to play

![A 7x7 Switchback board as it is presented: a warm paper grid with hairline rules, a red entrance stub on the left edge and a red exit stub at the bottom, seven pre-laid track pieces on hatched squares, and a plain numeral beside every row and column giving its track count.](https://raw.githubusercontent.com/0xv3nm09/switchback/master/docs/screenshots/board-unsolved.png)

![The same board solved: one continuous black track runs from the red entrance to the red exit through thirty-three squares, and every row and column count has become a filled green pill with the numeral struck through, showing the constraint is satisfied.](https://raw.githubusercontent.com/0xv3nm09/switchback/master/docs/screenshots/board-solved.png)

*The same board, before and after. Rendered straight from the live generator by `npm run art` — not a mock-up.*

1. Tap a square. It cycles: empty → marked-empty (an X, a deduction aid) → track pieces. Only pieces that fit the neighbouring track are ever offered.
2. The numbers are your constraint: a row or column's count is satisfied when exactly that many squares in the line carry track. Satisfied counts fill in; over-filled counts get an outline. The board is fully readable without colour.
3. When every square is decided, commit. A wrong route costs nothing — the offending lines are named, nothing is cleared, and you edit on.
4. Stuck? The hint names the next decidable constraint and why it is decidable ("Column 5 needs 4 and already has 4 — the rest stays empty"). It never places a piece.

## How it works

![Two scheduled jobs and the client-server split. At 02:23 UTC a seeded generator lays a route, derives the counts and strips clues while a CSP solver proves the board still has exactly one solution. At 13:07 UTC the day's post is published, idempotently, graded by a human-style deductive solver. The server holds the full board; the client is sent PublicBoard, which is the board type with the solution and difficulty-grading fields removed, and draws its own route from the player's taps. Submitted placements go back to the server for validation. The guarantee is structural: the solution is removed by the type, so no code path can leak it.](https://raw.githubusercontent.com/0xv3nm09/switchback/master/docs/diagrams/how-it-works.svg)

### Who may be believed, and about what

Four zones, drawn by who owns the code rather than by where it runs. Only one
boundary carries weight: **Zone 1 to Zone 2**. The client runs on the player's
device, so everything it sends is a claim to be re-checked, never a result to be
trusted — which is why a modified client can be wrong, or lying, without moving
a single score.

![Four trust zones. Zone 0 is Reddit: the player's feed, the inline post at regular height and the expanded view, none of it ours. Zone 1 is the client, untrusted, running on the player's device across four entry points; it holds PublicBoard and never a solution, and everything it sends is input rather than evidence. Zone 2 is the server, trusted: a Hono CommonJS bundle serving player-facing /api routes and scheduler-only /internal routes under a 30 second, 4MB in and 10MB out budget, where scoring happens in /api/verify and nowhere else. Zone 3 is Reddit's platform stores: Devvit Redis holding the cached board, the leaderboard sorted set, the streak bitfield and the archive index, the Reddit API scoped to subscribe and submit-comment, and Journeys carrying milestones only. The boundary that matters is Zone 1 to Zone 2.](https://raw.githubusercontent.com/0xv3nm09/switchback/master/docs/diagrams/zones.svg)

The labels carry real infrastructure rather than categories: the CommonJS server
bundle Devvit requires, the `/internal/.+` endpoint rule that puts the scheduler
out of a player's reach, the exact Redis key shapes — including the streak
bitfield at one bit per day of the year — and the two Reddit scopes the app
actually asks for, `SUBSCRIBE_TO_SUBREDDIT` and `SUBMIT_COMMENT`, both only on
something the player pressed.

### One solve, end to end

![A sequence across four lanes: Player, Client, Server and Redis. The player opens the post and the board is already playable. The client fetches the board and receives PublicBoard, whose type has no solution field. On the first tap the client posts to /api/start and the server stamps the start time, so the clock is never the client's. After the player's taps the client posts the placements to /api/verify, where the givens are re-merged, the route re-walked and every row and column count re-checked against the server's own copy. The server writes the leaderboard entry, streak bit and archive index to Redis, then returns the time, rank and streak, or an honest reason the solve was not recorded.](https://raw.githubusercontent.com/0xv3nm09/switchback/master/docs/diagrams/solve-sequence.svg)

Three things in that sequence are load-bearing:

- **The clock belongs to the server.** `/api/start` stamps `t0` on the first tap,
  so a solve cannot be back-dated and a client-reported duration is never read.
- **Validation happens once, in one place.** `/api/verify` re-merges the givens,
  re-walks the whole route and re-checks every row and column against the
  server's own copy of the board. No other endpoint can record a result.
- **A refusal is explained.** When a solve is not recorded — not signed in, no
  server start, a time below the physical floor, the store unavailable — the
  response carries the reason, and the card shows it instead of a wrong rank.

## What's new each day

Boards are generated by a deterministic engine seeded from the UTC date, cached before the day starts, and proven to have exactly one solution before publishing. Difficulty follows a weekly cadence: 6×6 boards on Mondays, 7×7 Tuesday through Friday and Sunday, 8×8 on Saturdays. Past boards stay playable in the archive; archive solves never touch a day's leaderboard but do count toward streaks.

## Streaks and the leaderboard

A verified solve sets a bit for that puzzle date in your streak record; the streak is the run of consecutive days ending now. Completion time is measured on the server, from your first tap to the verified solve — client-reported times are never trusted, and impossible times are rejected. Replays keep your first time. If the score store is unavailable, the card says so plainly instead of showing a wrong rank.

## Accessibility

Colour carries no meaning in the puzzle: the three count states are distinguished by shape and weight (plain numeral / filled struck-through pill / outlined pill with a raised dot), so the board reads in greyscale and for colourblind players. Contrast is measured against WCAG AA in both light and dark themes, the board honours the system reduce-motion setting, and every cell is keyboard-operable and exposed to assistive technology with a row/column label. Tap targets clear 44px on the 6×6 tier inline and on every tier in expanded mode; the 7×7 and 8×8 tiers measure ~41px and ~36px in the narrowest inline viewport, which clears WCAG 2.5.8 but not the 44px guideline — the numbers and the method are in [`src/client/tokens.css`](./src/client/tokens.css).

## Install and run

```
npm install -g devvit@0.15.3
devvit login
npm ci
npm run build
devvit playtest r/your_dev_subreddit
```

`devvit playtest` renders the post on desktop, iOS and Android. **`npm run preview` plays the full game locally in a browser with no Reddit account and no credentials** — real generator, real verification, in-memory stores, with seeded UI states for visual QA (see [docs/visual-qa.md](https://github.com/0xv3nm09/switchback/blob/master/docs/visual-qa.md)). That is the zero-key path: a reviewer can exercise everything without signing in to anything. `npm run gen:verify` runs the content-engine gate (1,000 boards: unique, deduction-solvable in tier, non-degenerate, deterministic — the committed run is 1,000/1,000 with no failures). `npm run typecheck && npm run lint && npm test` runs the rest of the suite: **71 tests across 6 files**, all green in CI on every push. `devvit upload` ships a version without publishing it.

## How it's built

Four zones. The client renders and collects taps; it holds no truth and cannot solve the board (it never receives the solution). The Devvit server owns every scored fact: the Hono API under `/api/`, the generator and solvers as pure TypeScript under `src/puzzle/`, and Redis storage confined to `src/server/store/`. Reddit platform services — the scheduler, posts, comments — are called, not owned. Lint rules enforce the boundaries: `src/puzzle` imports no platform code, the client imports no solver, and only the store touches Redis.

## The content engine

Generation: a seeded random self-avoiding path draws the route, row and column counts are derived from it, clues are stripped one at a time while an exhaustive solver proves the board still has exactly one solution, and a human-style deductive solver grades difficulty by counting how many one-cell trials a solution needs (easy 0, medium 1–4, hard 5+). Boards grading outside their tier get clues added back where the logic stalls. The same seed always yields the same board.

## Telemetry

Journeys instrumentation is wired through a single façade that fires only on committed taps, and the app's scoring never depends on it. Journeys event delivery is allowlist-gated and activates after app review; on an unpublished app the events are expected to be dropped, which changes nothing for players.

## Known gaps — documented not hidden

**Journeys telemetry is instrumented but expected to emit nothing.** Devvit
Journeys is GA, but its event stream is gated by a server-side allowlist
that only opens after app review — and this hackathon explicitly asks
entrants *not* to submit for publishing. Those two requirements cannot both
be satisfied. The instrumentation is present and correct (commitment-only
firing, no PII, the documented event model); streaks and leaderboards
deliberately depend on our own Redis state instead, so nothing user-visible
breaks when the events are dropped. (0.15.4 shipped the missing
`@devvit/analytics` module on Nov 16 — wiring it is deferred until this
0.15.3 baseline is playtested on devices, since a platform bump mid-build
is its own risk.)

**The local preview harness is compiled into the client bundle.** Appending
`?preview=1` to a post URL shows a PREVIEW chip and seeded UI states. This
is inert on the platform — the shipped server ignores every preview
parameter and the shipped bundle contains no preview data paths (verified
against the built artifact) — but it is dead code in production, kept
because it makes the whole game QA-able in a browser. See
[docs/visual-qa.md](https://github.com/0xv3nm09/switchback/blob/master/docs/visual-qa.md).

## Known limitations

- The daily schedule assumes one subreddit installation; the cron publishes at 13:07 UTC with a moderator menu item as a manual backstop.
- Leaderboards show the top 25 (capped at 250 stored); older entries beyond the cap are trimmed.
- The hint runs the deductive solver per request; on a very full board it can take up to a few seconds.
- No audio, no push notifications, no player-authored boards — all deliberate v1 cuts.

## Roadmap

**Deliberately not in v1, and why.** *Per-move undo* — the tap cycle is empty →
blocked → each compatible piece → empty, so a single mis-tap is recoverable by
tapping on; a real undo stack is the right fix and wants its own interaction
model rather than a rushed one. That argument covers one square and not a board
you have made a mess of, which is the case that actually comes up — so **Reset**
ships: two-step (tap, then "tap again to clear"), self-disarming, and hidden
until there is something to clear. *A visible timer during play* — the solve is server-timed and the
result card shows it; a running clock on a calm deduction puzzle adds pressure
the genre does not want, so the choice is to rank on time without displaying it.
Both are decisions, not oversights, and both are revisitable.

**Next.** Player-authored boards with a review queue, a weekly mega-board,
seasonal streak badges, and city-themed transit palettes.

## Project records

Start with the [**evidence map**](https://github.com/0xv3nm09/switchback/blob/master/docs/EVIDENCE.md) — every judging criterion
mapped to what the app does and the file or screen where you can check it.
Rules compliance, submission runbook, decision records, changelog and the
archived planning/review suite live in
[`docs/`](https://github.com/0xv3nm09/switchback/blob/master/docs/COMPLIANCE.md) — start at
[`docs/COMPLIANCE.md`](https://github.com/0xv3nm09/switchback/blob/master/docs/COMPLIANCE.md) and
[`docs/SUBMISSION.md`](https://github.com/0xv3nm09/switchback/blob/master/docs/SUBMISSION.md).

## Licence

MIT — see [LICENSE](./LICENSE).
