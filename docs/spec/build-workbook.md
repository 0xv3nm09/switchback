# Switchback — Build Workbook

**For:** Reddit's Game of the Day Hackathon · submission deadline **Tue Dec 8 2026, 6:00pm PT**
**Platform:** Devvit Web on Devvit **0.15.3** · React + Canvas/SVG · TypeScript
**Builder:** solo, full runway (~24 days from Nov 14)
**Companion files:** [`switchback-implementation.md`](./switchback-implementation.md) (dependencies, API usage, signatures, repo tree) · [`tokens.css`](./tokens.css) (design system)
**Decision record:** [`reddit-game-of-day-idea-research.md`](./reddit-game-of-day-idea-research.md) — why this game, and what the judges reward

---

## How to read this file

**§3 Requirements is the spec. If any other page disagrees with it, §3 wins.** Everything in §1–2 is context; §4–9 is design detail that must stay consistent with §3; §10–13 is execution.

- [1. Overview](#1-overview)
- [2. Definitions](#2-definitions)
- [3. Requirements](#3-requirements--the-spec)
- [4. Scope](#4-scope)
- [5. Architecture](#5-architecture)
- [6. The content engine](#6-the-content-engine-generator--solvers)
- [7. Interaction and screens](#7-interaction-and-screens)
- [8. Use cases and traceability](#8-use-cases-and-traceability)
- [9. Dry runs](#9-dry-runs)
- [10. Fail-case catalog](#10-fail-case-catalog)
- [11. Conditional checks](#11-conditional-checks)
- [12. Build plan](#12-build-plan--nov-14-to-dec-8)
- [13. Evaluation](#13-evaluation)
- [14. Demo video script](#14-demo-video-script)

---

## 1. Overview

**Switchback is a daily transit-routing puzzle that runs inside a Reddit post.** Each day every player gets the same board: a grid with two terminals fixed on the border, a count beside every row and column saying how many cells of that line carry track, and a few pieces already laid. You tap cells to lay one continuous line from terminal to terminal that satisfies every count. Every board has exactly one solution and is reachable by pure deduction — never a guess. When you commit, the line resolves into a finished route and a train runs it end to end.

It is complete and satisfying for one player alone. The Reddit layer sits on top and adds rather than carries: a daily post created on a schedule, a verified streak, a leaderboard for the day, a result card built to be screenshotted, and one comment prompt.

**The underlying logical rules are the Train Tracks newspaper puzzle genre** — a public puzzle type with no single owner, in the same category as nonograms and crosswords, both of which Reddit itself cites as Devvit exemplars. We implement the rules from published algorithm descriptions, we do not copy any existing implementation's code or UI, and we never use the name "Train Tracks". The research file §9 has the full reasoning; §2 of this file has the compliance constraint that follows from it.

**What makes it ours, and why each piece is in scope:**

| Element | Why it exists |
|---|---|
| Transit-diagram visual language | Gives the game an identity that isn't generic components — the single most common way a competent entry dies here |
| The train run on commit | The signature moment: win condition, result card and video opening shot in one |
| A hint that names the next *decidable constraint* | The #1 complaint across this genre is hints that either spoil the puzzle or point at what you already did. Nobody ships this |
| Solver-measured difficulty | "Legible, fair, solvable, well-calibrated" is the brief's own language |
| Colour-free board | Accessible contrast is in the brief; players of comparable games complain they can't distinguish colours even with colourblind modes |
| Deduction-chain replay | Turns a loss into a lesson, and kills the "I don't know why that worked" failure |
| Tap-only interaction | Not a preference — a platform requirement for inline play (§3 FR-02) |

---

## 2. Definitions

Exact meanings for every load-bearing term. Where a value crosses a zone boundary or is stored, the wire format is given.

| Term | Definition |
|---|---|
| **Board** | The puzzle for one day. Immutable once published. `{ date, size, terminals, counts, givens, solution }` |
| **Puzzle date** | The UTC calendar date of the board, `YYYY-MM-DD`. **Derived from the Reddit post's creation time in UTC, never from the client clock.** This is the anti-cheat and correctness anchor for both streaks and leaderboards |
| **Cell** | One grid square, addressed `{r, c}` zero-indexed from top-left |
| **Piece** | A track segment joining exactly two of a cell's four sides. Six kinds: `H` `V` `NE` `ES` `SW` `WN`, named for the sides joined |
| **Port mask** | A cell's open sides as a 4-bit integer: N=1, E=2, S=4, W=8. `H` = 10, `V` = 5, `NE` = 3, `ES` = 6, `SW` = 12, `WN` = 9 |
| **Empty** | A cell with no piece and no player mark |
| **Blocked (`X`)** | A player's mark meaning "no track here". A deduction aid only — never submitted, never scored |
| **Given** | A piece pre-placed on the board. Immutable; the player cannot change or clear it |
| **Terminal** | One of exactly two border cells whose piece points off the grid edge. Both are always givens. Entry is in the left column, exit in the bottom row |
| **Count** | For each row and column, the number of cells in that line that carry track in the solution. Shown beside the line |
| **Line** | A row or a column, together with its count |
| **Route** | A set of placed pieces forming a single unbroken path between the two terminals with no branch and no loop |
| **Solved** | The player's placements form a valid route **and** every row and column count is matched exactly. Binary — there is no partial credit |
| **Deduction step** | One inference a human-style solver can make from the current board without guessing. The unit of both difficulty and hints |
| **Difficulty** | Measured by the solver, not by how many givens there are. `easy` = 0 lookahead steps needed; `medium` = 1–4; `hard` = 5+ |
| **Lookahead step** | A one-cell "if this were track, would it contradict?" trial, used when direct deduction stalls |
| **Completion time** | Milliseconds from the player's first committed tap on today's board to a verified solve. Server-computed. The leaderboard score — lower is better |
| **Streak day** | A bit in the player's year bitfield. Index `0` = Jan 1. Set when the server verifies a solve, indexed by **puzzle date**, not by when the request arrived |
| **Current streak** | Consecutive set streak-day bits walking backward from the most recent puzzle date |

**Compliance constraint carried from the research.** Devvit Rules — which the Polish criterion explicitly requires compliance with — prohibit copycat and clone apps, and require apps to be original, to not copy code, UI, images or logos from other apps, and to not cause confusion with an existing app. So our differentiation is **not optional polish, it is a compliance requirement**:

- The name, wordmark, palette, typography, board presentation and all copy are ours.
- The generator and both solvers are written from published algorithm *descriptions*. **No code is copied from any reference repository.** If any third-party code is ever reused, its licence must be checked and recorded first.
- Nothing in the app, README, submission text or video refers to any newspaper's puzzle or any existing app by name.

---

## 3. Requirements — the spec

Numbered requirements with a pass condition and a test ID. **This section is authoritative.**

### Platform compliance (the Stage-1 gate)

| ID | Requirement | Pass condition | Test |
|---|---|---|---|
| **FR-01** | The app runs on Devvit Web with an Interactive Post, configured entirely in `devvit.json` | `devvit playtest` renders the post on desktop, iOS and Android | T-01 |
| **FR-02** | Inline play accepts **tap/click only**. No drag, no wheel capture, no gesture handling | No `preventDefault` on `wheel`/`touchmove`/pointer events; no `touch-action: none` or `overscroll-behavior: none` on `html`, `body` or the app root; feed scrolls past the post on web, iOS and Android | T-02 |
| **FR-03** | Inline content fits the inline viewport with no internal scrolling | Board, counts, controls and status all visible at the narrowest supported width without scroll | T-03 |
| **FR-04** | Inline initial content is interactive in under 1 second, Lighthouse mobile > 80 | Measured per the documented Lighthouse procedure on the inline web view | T-04 |
| **FR-05** | Expanded mode is entered only by explicit user action, via `requestExpandedMode()` called synchronously from a trusted click | No auto-expand, no auto-close; a clearly labelled control triggers it | T-05 |
| **FR-06** | The app ships no audio in v1 | No audio elements. (Removes the mute-button and visibility-change obligations entirely) | T-06 |
| **FR-07** | A root `README.md` written for a non-developer: overview under 1000 words covering what it does, who it's for and operational notes, plus configure/deploy/interact instructions | Present, specific, not a template | T-07 |
| **FR-08** | Old-reddit text fallback is set so the post degrades legibly | Fallback text renders where web views are unsupported | T-08 |

### The puzzle

| ID | Requirement | Pass condition | Test |
|---|---|---|---|
| **FR-10** | Every published board has **exactly one** solution | Exhaustive solver counts solutions, stops at 2, and reports 1 for 1,000 consecutive generated boards | T-10 |
| **FR-11** | Every published board is solvable by deduction alone within its declared difficulty tier | The human-style solver reaches the solution using only steps permitted by the tier | T-11 |
| **FR-12** | No published board has an empty row or column count of `0` for every line, and none is discarded-shape | Every board has at least one non-zero count per axis and passes shape validation | T-12 |
| **FR-13** | All players get the same board for a given puzzle date | Board is derived deterministically from the date seed and cached; two fetches return identical bytes | T-13 |
| **FR-14** | Tapping a cell cycles only through pieces compatible with its current neighbours, plus `empty` and `X` | Cycle order is deterministic and never offers a piece that contradicts an adjacent placed piece's ports | T-14 |
| **FR-15** | Given pieces cannot be modified or cleared | Tapping a given is a no-op with a brief non-blocking cue | T-15 |
| **FR-16** | Counts give live feedback: neutral while under, satisfied when exact, over-limit when exceeded | All three states visually distinct **without relying on colour alone** | T-16 |
| **FR-17** | Commit is only offered when every cell is decided (no `empty` remaining in candidate positions) | Commit control disabled with a reason until then | T-17 |
| **FR-18** | Solve verification is **server-side**. The client never decides correctness | Client-forged "solved" payloads are rejected | T-18 |

### Daily content and the Reddit layer

| ID | Requirement | Pass condition | Test |
|---|---|---|---|
| **FR-20** | A scheduled job publishes one new board post per day at a fixed UTC time | Cron task in `devvit.json`; post appears; job survives redeploy | T-20 |
| **FR-21** | Boards for upcoming days are pre-generated and cached, never generated inside a player request | Player request path performs no generation; p99 board fetch under 300ms | T-21 |
| **FR-22** | A verified solve sets the player's streak bit for the **puzzle date**, and current streak is computed by walking backward | Streak correct across date boundaries, late solves, and replays of past boards | T-22 |
| **FR-23** | A per-day leaderboard ranks verified solves by completion time ascending, capped to a displayed length | Sorted set correct; cap enforced; rank shown to the player | T-23 |
| **FR-24** | One clear end state: a result card with the finished route, time, streak, rank and exactly one next step | No second end screen, no stacked modals | T-24 |
| **FR-25** | The result card offers a comment prompt and a subreddit follow, both opt-in and user-initiated | No action taken on the player's behalf without a tap | T-25 |
| **FR-26** | Past boards are playable from an archive, and archive plays never affect the day's leaderboard | Archive solves excluded from `lb:<date>` for other dates | T-26 |
| **FR-27** | A hint names the next decidable constraint and why it is decidable. It never places a piece | Hint text references a specific line and its arithmetic; board state unchanged after a hint | T-27 |
| **FR-28** | The result card can replay the deduction chain for the board | Chain is the human-style solver's step list, rendered in order | T-28 |
| **FR-29** | Journeys telemetry is instrumented per the documented event model, firing on commitment only | Events emitted on `touchend`/`mouseup`-equivalent commits; `App.Ready`, `Journey.Start`, `Journey.Progress`, `Journey.End` present | T-29 |
| **FR-30** | **Streaks and leaderboards do not depend on Journeys.** Both are computed from our own Redis state | Disabling telemetry changes no gameplay, streak or rank behaviour | T-30 |

### Cold start — a functional requirement, not polish

| ID | Requirement | Pass condition | Test |
|---|---|---|---|
| **FR-40** | A first-time player reaches meaningful play with **zero reading** — no tutorial screen, no wall of text | First tap is possible immediately; the rule is taught by a contextual cue on the board | T-40 |
| **FR-41** | The demo subreddit shows a populated archive of genuinely playable past boards on judging day | Archive lists real boards for every date since the cron started | T-41 |
| **FR-42** | Leaderboard and streak displays render correctly and attractively when **empty or near-empty** | Zero-state is designed, not a blank panel or a crash | T-42 |
| **FR-43** | **No fabricated player data, ever.** No invented usernames, scores, ranks or comment counts | Every leaderboard entry traces to a real verified solve | T-43 |
| **FR-44** | A logged-out visitor can play the board and see the result, without a score being recorded | Play works; scoring and streak are gated on a logged-in user with a clear, non-nagging explanation | T-44 |

**FR-43 is non-negotiable and overrides any temptation from FR-41/42.** The honest way to make the demo subreddit look alive is to start the daily cron in week one so a real archive accumulates, and to invite real players via r/Devvit Feedback Friday. A seeded *board* archive is real content, because boards are deterministic from their date. Seeded *players* would be a fabrication presented to judges as real play, and we do not do it.

---

## 4. Scope

### In v1

The daily board, tap-to-cycle play, live count feedback, the commit-and-run-the-train resolution, the result card with time/streak/rank, the constraint-naming hint, the deduction-chain replay, a per-day leaderboard, verified streaks, the past-board archive, inline play plus an expanded view, Journeys instrumentation, three difficulty tiers by board size, the README and the demo subreddit.

### Explicitly not in v1

| Cut | Why, and where it goes |
|---|---|
| Audio | Kills a whole class of inline-compliance obligations for no scored benefit (FR-06) |
| Push notifications | Experimental and gated behind a beta application. Out of reach in 24 days |
| Player-authored boards | The UGC flywheel is real but it cannot be judged in an empty subreddit — the exact trap the research identified. Roadmap |
| Multiplayer or realtime | No scored criterion rewards it here |
| Weekly mega-board, seasons, city packs | Roadmap. Shown in the README as direction, not built |
| Payments | Not supported in Devvit Web, and irrelevant |
| Blob storage for share images | Experimental and not publicly enabled. The result card is captured by the player's own screenshot instead |
| Anything needing an external server | Outbound HTTP needs per-domain allowlisting and devs are visibly waiting on approvals. Everything runs in the Devvit server runtime |

---

## 5. Architecture

### 5.1 Zone diagram

Four ownership boundaries. Every edge carries its real protocol and payload. Dashed edges are platform-managed; the control plane contains no model and no network egress.

```mermaid
flowchart TB
  subgraph Z1["ZONE 1 — Redditor &amp; post surface"]
    direction LR
    Z1NOTE["Owns: the player's attention and their Reddit identity"]
    FEED["Reddit feed<br/>inline web view<br/>tap/click only<br/>must not trap scroll"]
    EXP["Expanded mode<br/>larger board<br/>user-initiated only"]
    OLD["old.reddit / unsupported<br/>text fallback"]
  end

  subgraph Z2["ZONE 2 — Client (ours)"]
    direction LR
    Z2NOTE["Owns: rendering and input. Owns no truth."]
    UI["React 19 + SVG board<br/>tokens.css<br/>tap-to-cycle only"]
    LOCAL["In-memory board state<br/>candidate pieces, X marks<br/>no correctness decision"]
    TEL["@devvit/analytics<br/>client/reddit<br/>fires on commit only"]
  end

  subgraph Z3["ZONE 3 — Devvit server (ours) — deterministic control plane"]
    direction LR
    Z3NOTE["Owns: all truth. No LLM. No network egress."]
    API["Hono on @devvit/web/server<br/>routes under /api/"]
    GEN["generator<br/>path → counts → clue-strip"]
    SOLVE["solvers<br/>exhaustive (uniqueness)<br/>deductive (grade + hints)"]
    VERIFY["verify<br/>authoritative solve check<br/>computes completion time"]
    CRON["/internal/scheduler/*<br/>daily post + board prebuild"]
  end

  subgraph Z4["ZONE 4 — Reddit platform services"]
    direction LR
    Z4NOTE["Existing systems. We call them; we do not own them."]
    REDIS["Redis (per-subreddit)<br/>boards, leaderboards,<br/>streak bitfields<br/>100MB unpublished cap"]
    SCHED["Scheduler<br/>max 10 recurring jobs"]
    RAPI["Reddit API<br/>submitCustomPost, comments, follow"]
    JOUR["Journeys telemetry<br/>allowlist-gated"]
  end

  FEED -->|"HTTPS GET /api/board/today → Board JSON (no solution)"| API
  FEED -->|"HTTPS POST /api/verify → {placements, boardId} → {solved, timeMs, rank, streak}"| API
  EXP -->|"same /api/ surface"| API
  UI --> LOCAL
  LOCAL -->|"commit (touchend/mouseup)"| TEL
  TEL -.->|"telemetry events + x-devvit-journey-id"| API
  API --> VERIFY
  API --> SOLVE
  CRON --> GEN
  GEN -->|"zAdd / set — board cache"| REDIS
  VERIFY -->|"zAdd lb:date, bitfield streak:user:year"| REDIS
  VERIFY -.->|"endJourney {complete, game{win,score}}"| JOUR
  CRON -.->|"cron tick"| SCHED
  CRON -->|"submitCustomPost{entry, postData}"| RAPI
  API -->|"follow / comment — only on user tap"| RAPI
  FEED -.-> OLD

  classDef platform fill:#f4f4f5,stroke:#71717a,stroke-dasharray:4 3,color:#27272a
  classDef note fill:none,stroke:none,color:#52525b,font-style:italic
  class REDIS,SCHED,RAPI,JOUR platform
  class Z1NOTE,Z2NOTE,Z3NOTE,Z4NOTE note
```

**Legend.** Solid edge = our code initiates. Dashed edge = platform-managed or best-effort. A dashed box is an existing system we do not own.

**Trust boundaries.** The only personal data crossing a boundary is the Reddit user ID, which the platform supplies in `context` — we never store a username, and Journeys fields carry no PII by rule. The client is untrusted: it holds no solution and its correctness claims are ignored (FR-18).

**Deterministic control plane.** Zone 3 contains no model, no randomness outside the seeded PRNG, and no outbound network calls. Every scored fact — solved, time, rank, streak — is computed there.

**Dependency-down behaviour.** If Redis writes fail, the solve still resolves visually and the player is told their score could not be recorded, rather than being shown a false rank. If the scheduler misses a tick, the board fetch falls through to deterministic generation-by-date from cache-miss, so the day is never empty. If Journeys drops events, nothing user-visible changes (FR-30).

**Cross-cutting facts.** All timestamps UTC. Server endpoints under `/api/`; internal endpoints under `/internal/`. Max request 30s, payload 4MB, response 10MB. Server bundle must be CommonJS. Redis: 5MB request cap, 100MB storage while unpublished, no plain sets or lists, no pipelining.

### 5.2 Game-loop state machine

```mermaid
stateDiagram-v2
  [*] --> Loading: inline view mounts
  Loading --> Ready: board fetched, App.Ready fired
  Loading --> Degraded: fetch failed
  Degraded --> Ready: retry succeeds

  Ready --> Playing: first cell tap (Journey.Start)
  note right of Ready
    Zero reading required.
    Contextual cue on the board
    teaches the rule (FR-40).
  end note

  Playing --> Playing: tap cycles a cell (FR-14)
  Playing --> Playing: hint names next constraint (FR-27)
  Playing --> Committable: all candidate cells decided (FR-17)
  Committable --> Playing: player edits again
  Committable --> Verifying: Commit tapped

  Verifying --> Resolved: server says solved
  Verifying --> Playing: server says not solved, counts flagged
  Verifying --> Degraded: server unreachable

  Resolved --> Result: train runs the route
  note right of Result
    One end state only (FR-24):
    route, time, streak, rank,
    one next step.
  end note

  Result --> Chain: replay deduction chain (FR-28)
  Chain --> Result
  Result --> Archive: play a past board
  Archive --> Playing: archive board loaded (no leaderboard write)
  Result --> [*]: player scrolls on
```

### 5.3 Request lifecycle — a solve, including the unhappy path

```mermaid
sequenceDiagram
  autonumber
  participant P as Player (Zone 1)
  participant C as Client (Zone 2)
  participant S as Server (Zone 3)
  participant R as Redis (Zone 4)
  participant J as Journeys (Zone 4)

  P->>C: opens feed, post renders inline
  C->>S: GET /api/board/today
  S->>R: get board:<date>
  alt cache hit
    R-->>S: Board (with solution)
    S-->>C: Board minus solution + counts + givens
  else cache miss
    S->>S: generate deterministically from date seed
    S->>R: set board:<date>
    S-->>C: Board minus solution
  end
  C->>J: App.Ready
  P->>C: taps first cell
  C->>J: Journey.Start
  P->>C: taps cells (local only, no round trips)
  P->>C: taps Commit
  C->>S: POST /api/verify {boardId, placements}

  alt placements wrong
    S-->>C: {solved:false, offendingLines:[...]}
    C-->>P: counts flagged, board untouched, no penalty
  else placements correct
    S->>S: validate route, match counts, compute timeMs
    S->>R: zAdd lb:<date> timeMs userId
    S->>R: bitfield SET streak:<userId>:<year> dayIndex 1
    R-->>S: rank + streak
    S->>J: endJourney {complete:true, game:{win:true, score:timeMs}}
    S-->>C: {solved:true, timeMs, rank, streak}
    C-->>P: train runs the route, then the result card
  end

  alt Redis write fails
    S-->>C: {solved:true, recorded:false}
    C-->>P: route resolves, "couldn't save your time" — never a false rank
  end
```

---

## 6. The content engine (generator + solvers)

The hard, defensible part. Three components, all pure TypeScript in Zone 3, no dependencies.

### 6.1 Generator

Deterministic from the puzzle date so FR-13 holds by construction.

1. **Seed** a PRNG from the puzzle date (FNV-1a hash of `YYYY-MM-DD` → mulberry32).
2. **Draw a random self-avoiding path** between an entry cell in the left column and an exit cell in the bottom row, targeting 35–70% cell coverage. On 8×8 that is roughly 40 of 64 cells.
3. **Derive the counts** by tallying track cells per row and column. **Discard and reseed** if any row or column tally is degenerate per FR-12.
4. **Give the two terminal pieces.** Then strip clues greedily: start with every track cell as a given and remove them in seeded-random order, keeping each removal only while the board remains uniquely solvable.
5. **Prove uniqueness** with the exhaustive solver, which counts solutions and stops at two. Reject anything that is not exactly one (FR-10).
6. **Grade** with the deductive solver. If the result falls outside the target tier, adjust — add a given back where the logic stalls — and re-grade.
7. **Persist** `board:<date>` in Redis with the solution, and serve clients the board *without* it.

### 6.2 Exhaustive solver — for uniqueness only

A CSP backtracker: most-constrained-cell ordering, forward checking on port compatibility, pruning when a row or column count is exceeded, and pruning on connectivity and premature cycles. Returns `unsolvable | unique | multiple` plus the first solution, with a `countSolutions(limit)` that stops at 2. Never used in a player request.

### 6.3 Deductive solver — the product differentiator

Solves the way a person does, and this is what powers both difficulty grading and hints. Rules in escalating order:

1. **Count saturation** — a line whose count equals its placed track cells: every other cell in it is blocked. A line whose count equals its remaining undecided cells: all of them are track.
2. **Port propagation** — a placed piece has exactly two open sides, so the two neighbouring cells it points at must carry track.
3. **Connectivity** — no closed loop may form, and the run from the entry may meet the run from the exit only once every track cell is accounted for.
4. **Lookahead** — one-cell "if this were track, does it contradict?" trials at a loose end, used only when 1–3 stall.

**Difficulty = how many lookahead steps are required.** `easy` 0, `medium` 1–4, `hard` 5+.

**The hint (FR-27)** is the next step this solver would take, rendered as the reason rather than the move: *"Row 4 needs 3 and has exactly 3 undecided cells left."* It names a line and its arithmetic. It never places a piece, and the board is unchanged after a hint. This is the direct answer to the genre's most common complaint.

**The deduction chain (FR-28)** is the full ordered step list for the board, replayed on the result card.

### 6.4 Difficulty by day

| Tier | Grid | Cadence |
|---|---|---|
| easy | 6×6 | Mondays, and every board in the first week after launch |
| medium | 7×7 | Tue–Fri, Sun |
| hard | 8×8 | Saturdays |

6×6 is the inline-legible ceiling on the narrowest phones; 8×8 is the expanded-mode ceiling. Difficulty comes from constraint density, not grid size, so a 6×6 can still be hard if needed.

---

## 7. Interaction and screens

### 7.1 The tap-to-cycle interaction — why, and exactly how

The classic version of this puzzle is played by dragging. **We cannot drag.** Inline apps may accept tap and click only, and must not capture wheel or touch-move input or interfere with feed scrolling. Drag-to-lay would be a rejection.

Tap-to-cycle is better here anyway: it makes the blocked-cell mark a first-class state, which is how the puzzle is actually reasoned about.

**Cycle order for an undecided cell**, deterministic (FR-14):

```
empty → X (blocked) → [pieces compatible with current neighbours, in canonical order H,V,NE,ES,SW,WN] → empty
```

Only compatible pieces are offered — a piece contradicting an adjacent placed piece's ports never appears in the cycle. Tapping a given is a no-op with a brief cue (FR-15). There is no long-press, no double-tap, no swipe.

### 7.2 Count feedback without colour

Three states, each distinguished by **shape and weight as well as tone**, so the board is readable in greyscale and by colourblind players (FR-16):

| State | Treatment |
|---|---|
| Under | Plain numeral, normal weight |
| Satisfied | Numeral in a filled pill, with a struck underline |
| Over | Numeral in an outlined pill with a doubled border and a raised dot |

### 7.3 Screens

| ID | Screen | Mode | Contents |
|---|---|---|---|
| **S-01** | Board | inline + expanded | Grid, counts, givens, hint control, commit control, today's date, streak pip. Nothing else — clutter removed during play per the brief |
| **S-02** | Train run | both | 4–6s resolve: pieces settle, then the train traverses terminal to terminal |
| **S-03** | Result card | both | Finished route, completion time, streak, rank, one next step. Single end state |
| **S-04** | Deduction chain | expanded | Ordered replay of the solver's reasoning |
| **S-05** | Leaderboard | expanded | Today's verified solves by time, with the player's row highlighted. Designed zero-state |
| **S-06** | Archive | expanded | Past boards by date with per-board solved marks |
| **S-07** | Text fallback | old.reddit | Plain-text description and a link |

Entry points in `devvit.json`: `default` (S-01, `inline: true`), `game` (S-01 expanded), `leaderboard` (S-05), `archive` (S-06).

### 7.4 Design system

Ships as [`tokens.css`](./tokens.css) — a real file, not a description. Transit-diagram grammar: a restrained palette with measured light/dark contrast, one geometric sans at a four-step scale, 4px spacing base, 44px minimum tap targets, thick strokes with 45°/90° angles only, and motion defaults tuned so the train run reads as deliberate rather than slow.

---

## 8. Use cases and traceability

**"Built in v1" and "Shown in the video" are separate columns and must never be conflated.**

| ID | Use case | Player | Relies on | Screens | Built in v1 | Shown in video | Test |
|---|---|---|---|---|---|---|---|
| **UC-01** | First-time visitor plays today's board from the feed without reading anything | Cold redditor scrolling past | FR-01,02,03,04,40 | S-01 | Yes | Yes | T-40 |
| **UC-02** | Player solves and sees the train run | Any | FR-17,18,24 | S-01,02,03 | Yes | **Yes — the signature beat** | T-18 |
| **UC-03** | Player commits a wrong route and is shown which lines are off, with no penalty | Any | FR-16,18 | S-01 | Yes | Yes (briefly) | T-18 |
| **UC-04** | Stuck player takes a hint and gets a reason, not an answer | Any | FR-27 | S-01 | Yes | Yes | T-27 |
| **UC-05** | Player reviews the deduction chain after solving | Curious solver | FR-28 | S-03,04 | Yes | No | T-28 |
| **UC-06** | Returning player's streak increments | Logged-in regular | FR-22 | S-03 | Yes | Yes | T-22 |
| **UC-07** | Player checks today's leaderboard and their rank | Competitive | FR-23 | S-05 | Yes | No | T-23 |
| **UC-08** | Player plays a past board from the archive | New arrival catching up | FR-26 | S-06 | Yes | No | T-26 |
| **UC-09** | Logged-out visitor plays without a recorded score | Lurker | FR-44 | S-01,03 | Yes | No | T-44 |
| **UC-10** | A new board appears each day on schedule | All | FR-20,21 | — | Yes | Yes (archive shot) | T-20 |
| **UC-11** | Player comments or follows from the result card | Engaged | FR-25 | S-03 | Yes | No | T-25 |
| **UC-12** | Player on old.reddit sees a legible fallback | Old-reddit user | FR-08 | S-07 | Yes | No | T-08 |

### Reverse traceability — every requirement has a use case and a test

| FR | Use cases | Test |
|---|---|---|
| FR-01…08 | UC-01, UC-12 | T-01…T-08 |
| FR-10…13 | UC-01, UC-02, UC-10 | T-10…T-13 |
| FR-14…17 | UC-01, UC-02, UC-03 | T-14…T-17 |
| FR-18 | UC-02, UC-03 | T-18 |
| FR-20,21 | UC-10 | T-20, T-21 |
| FR-22 | UC-06 | T-22 |
| FR-23 | UC-07 | T-23 |
| FR-24,25 | UC-02, UC-11 | T-24, T-25 |
| FR-26 | UC-08 | T-26 |
| FR-27,28 | UC-04, UC-05 | T-27, T-28 |
| FR-29,30 | all | T-29, T-30 |
| FR-40…44 | UC-01, UC-09 | T-40…T-44 |

**Session-wide requirements** applying to every use case regardless of flow: FR-02 (tap-only), FR-03 (fits viewport), FR-18 (server-authoritative), FR-43 (no fabricated data).

---

## 9. Dry runs

### DR-01 — Cold first play (happy path, UC-01 → UC-02)

1. A redditor scrolls the feed. The post renders inline: a 7×7 grid, counts down the right and across the top, two terminal stubs on the left column and bottom row, three given pieces. No tutorial, no modal.
2. The contextual cue sits under the board in one short line: *tap a square to lay track*. That is the entire instruction.
3. They tap an empty cell adjacent to the entry terminal. It cycles to `X`. They tap again; it offers `WN` — the only piece compatible with the terminal's east-facing port and the cell's neighbours.
4. `Journey.Start` fires on that first committed tap. Nothing is sent to the server; all editing is local.
5. Row 1's count is 2. They place a second piece in row 1. The numeral moves to its satisfied pill with a struck underline. No colour is required to read it.
6. They over-fill column 3. Its numeral switches to the over-limit treatment — outlined, doubled border, raised dot.
7. They correct it. Every candidate cell is now decided, so Commit enables (FR-17).
8. Commit. `POST /api/verify` with `{boardId, placements}`. The server validates the route, matches counts, computes `timeMs`, writes the leaderboard entry and streak bit, and returns `{solved: true, timeMs, rank, streak}`.
9. **S-02:** pieces settle into a finished route; a train runs from entry to exit, stopping nowhere, taking about five seconds.
10. **S-03:** the result card — the route, `1m 47s`, `streak 1`, `rank 12 of 31 today`, and one next step: *see how it could have been reasoned*.

### DR-02 — Wrong commit (unhappy path, UC-03)

1. Player fills the board; two pieces form a short closed loop in the corner, which still satisfies both of their lines' counts.
2. Commit. The server rejects: the route is not a single path between terminals.
3. Response `{solved: false, offendingLines: [...], reason: "not-a-single-route"}`.
4. The client flags the offending lines and marks the loop region. **Nothing is cleared. No attempt is consumed. No penalty.** The player keeps their work and edits on.
5. No `Journey.End` fires — the session has not concluded.

### DR-03 — Hint while stuck (UC-04)

1. Player stalls with eleven cells undecided.
2. They tap Hint. The server runs the deductive solver from the player's current state and returns the next step it would take — *not* the next piece.
3. Text: *"Column 5 needs 4 and already has 4 — the rest of that column is empty."*
4. The board is unchanged (FR-27). The player applies the reasoning themselves, which is the whole point.

### DR-04 — Redis write failure (dependency-down, FR-43 adjacent)

1. Player solves correctly. Verification succeeds. The leaderboard `zAdd` fails — storage quota on the unpublished app.
2. The server returns `{solved: true, recorded: false}`.
3. The train still runs. The result card shows the route and the time, and in place of a rank says plainly that the time could not be saved.
4. **No rank is invented.** A false rank would be both a lie to the player and a fabrication in front of judges.

### DR-05 — Logged-out visitor (UC-09)

1. A logged-out redditor opens the post. The board renders and is fully playable.
2. They solve it. The train runs. The result card shows the route and the time.
3. Where streak and rank would be, one quiet line notes that signing in records them. No modal, no nag, no blocked play.

---

## 10. Fail-case catalog

| # | Failure mode | How it's detected | Mitigation, chosen in advance |
|---|---|---|---|
| 1 | **Inline post renders only the preview and never loads** — a reported platform behaviour on mobile feeds | Manual check on real iOS and Android devices, daily during the build | Expanded mode is fully playable, and the first screen is legible and inviting even if the interactive layer never mounts. Never make the inline layer the only path |
| 2 | **Inline rejected as a scroll trap** | Review checklist in T-02: wheel over every part of the app, swipe on mobile, inspect CSS | Tap-only by design (FR-02). No `touch-action: none`, no `overscroll-behavior: none`, no `preventDefault` on wheel or touchmove, no internal scroll container |
| 3 | **Generator produces a non-unique board** | Exhaustive solver gate in the generation pipeline; T-10 over 1,000 boards | Board is never published until uniqueness is proven. On failure, reseed. Hard fallback: a pre-vetted bank of ~40 hand-checked boards, enough to outlast judging |
| 4 | **Generation exceeds the request budget** | p99 timing in T-21 | Generation never happens in a player request — pre-built on a cron and cached. Player path is a Redis read |
| 5 | **Scheduler misses a tick or is lost on redeploy** | Daily check that today's post exists | Cron tasks in `devvit.json` are rescheduled on install and upgrade. Board fetch falls through to deterministic generate-by-date on cache miss, so the day is never empty. Max 10 recurring jobs — we use 2 |
| 6 | **Redis storage quota exceeded** — 100MB while unpublished, and writes can fail | Write-failure path exercised in T-43 | Boards stored compactly; leaderboards capped by rank with `zRemRangeByRank`; TTLs on temporary keys; scheduled cleanup. On write failure, degrade honestly per DR-04 |
| 7 | **Journeys events silently dropped** — telemetry is allowlist-gated and requires review approval, which conflicts with the hackathon's instruction not to publish | Receipt status inspected in T-29 | **Instrumented but never load-bearing (FR-30).** Streaks and leaderboards run on our own Redis state. Expect dropped receipts and do not design around the dashboard |
| 8 | **Client forges a solve** | T-18 sends a forged payload | Server-authoritative verification (FR-18). The client never receives the solution |
| 9 | **Leaderboard gamed with impossible times** — the exact problem the devs of comparable games have publicly described | Outlier check on verified times | Completion time is server-computed from first committed tap to verified solve, both server-stamped. Times below a floor derived from the board's minimum deduction steps are rejected |
| 10 | **Streak wrong across timezones** | T-22 across date boundaries | Streak day is derived from the **puzzle date in UTC**, taken from the post's creation time — never from the client clock |
| 11 | **Mobile web-view message passing breaks** — a reported class of failure on Android | Real-device testing | Devvit Web uses `fetch` to `/api/` rather than `postMessage`, which avoids this class entirely. Verified on a physical Android device |
| 12 | **`devvit.json` migration breakage** — migrating from `devvit.yaml` has produced a persistent read-only modal on mobile | n/a | Start on `devvit.json`. Never migrate mid-build. `devvit.yaml` support was removed in 0.15.0 anyway |
| 13 | **Devvit ships a breaking change mid-hackathon** — 0.15.3 landed Nov 9 and `-next` builds are shipping daily | CI install check | Pin exact versions, commit the lockfile, and do not run `devvit update app` after the first gate passes unless a gate forces it |
| 14 | **Judge never clicks through** | n/a | The inline first screen must carry the whole proposition: what the game is, that it's today's board, and one tap to start |
| 15 | **Nothing is fixable after the deadline** — submissions can't be changed, and one dev reported their hackathon subreddit soft-locked during judging | n/a | Treat Dec 5 as the real freeze. Final 72 hours are verification only, no features |

---

## 11. Conditional checks

Each has a date, a pass rule and a pre-chosen fallback. Carried from the research file and updated with what the live docs settled.

| # | Check | By | Pass rule | Fallback |
|---|---|---|---|---|
| 1 | App uploads; post renders on desktop, iOS, Android | **Nov 17** | Renders on all three | Stop everything — this is the Stage-1 gate |
| 2 | Inline mode passes the scroll-trap checklist on all three platforms | **Nov 19** | Feed scrolls naturally over the app everywhere | Shrink the board; if still failing, inline becomes a static first screen and play moves to expanded |
| 3 | Lighthouse mobile > 80 and interactive under 1s inline | **Nov 21** | Both met | Strip to inline SVG with no runtime deps; defer the archive and leaderboard bundles |
| 4 | Generator: 1,000 boards, 100% uniquely solvable, all tiers graded | **Nov 22** | 100% | Hand-vetted bank of ~40 boards |
| 5 | Journeys emits a valid receipt | **Nov 21** | `JOURNEY_RECEIPT_VALID` | Expected to fail given the allowlist/review conflict. Keep the instrumentation, note it honestly in the README, rely on Redis. **Not a blocker** |
| 6 | Daily cron fires and creates the post; survives a redeploy | **Nov 20** | Post appears two days running | Create the post from a moderator menu action as a manual backstop |
| 7 | Demo subreddit live: public, under 200 members, archive accumulating | **Nov 18** | Post live, cron running | Create manually. **Never fabricate history** |
| 8 | Streak correct across a UTC date boundary | **Nov 25** | Correct for late solves and archive plays | Simplify to solve-count if the bitfield walk is wrong under time pressure |
| 9 | Current Developer Funds terms and Pakistan payout eligibility | **Dec 1** | Documented either way | Post-hackathon planning only. Does **not** affect the prize, which pays by wire against a W-8BEN |

---

## 12. Build plan — Nov 14 to Dec 8

Platform gates sit in week one, deliberately ahead of the features that depend on them. **Dec 5 is the freeze; the last 72 hours are verification only.**

### Week 1 — Nov 14–20 · Prove the platform, not the game

| Day | Work | Gate |
|---|---|---|
| Nov 14 | `devvit.json` from scratch on 0.15.3. Scaffold client/server with the Devvit Vite plugin. Create the demo subreddit, public, under 200 members | |
| Nov 15 | Hello-world inline post. Render on desktop, iOS, Android | **C1** |
| Nov 16 | Hono server on `@devvit/web/server`, `/api/board/today` returning a hardcoded board. Client renders an SVG grid from it | |
| Nov 17 | Tap-to-cycle on a static board. Scroll-trap checklist, first pass, all three platforms | **C1 ✓** |
| Nov 18 | Daily cron task; post creation via `submitCustomPost`. Archive key structure | **C7** |
| Nov 19 | Scroll-trap checklist, full pass. Count feedback states | **C2** |
| Nov 20 | Verify cron survived a redeploy. Journeys wiring + receipt inspection | **C6** |

### Week 2 — Nov 21–27 · The content engine

| Day | Work | Gate |
|---|---|---|
| Nov 21 | Exhaustive solver + uniqueness counting. Lighthouse pass | **C3, C5** |
| Nov 22 | Generator: path → counts → clue-strip. 1,000-board uniqueness run | **C4** |
| Nov 23 | Deductive solver: count saturation, port propagation, connectivity |
| Nov 24 | Lookahead rule; difficulty grading; tier calibration across sizes |
| Nov 25 | Server-authoritative verification. Streak bitfield + UTC date boundary tests | **C8** |
| Nov 26 | Leaderboard sorted set, rank, cap, zero-state |
| Nov 27 | Hint endpoint from the deductive solver — the differentiator |

### Week 3 — Nov 28–Dec 4 · Make it a product

| Day | Work |
|---|---|
| Nov 28 | Train-run animation. This is the signature moment — budget a full day |
| Nov 29 | Result card: route, time, streak, rank, one next step |
| Nov 30 | Deduction-chain replay |
| Dec 1 | Apply `tokens.css` properly. Visual identity pass. Contrast measurement, light and dark |
| Dec 2 | Archive screen; expanded-mode entry points; leaderboard screen |
| Dec 3 | Logged-out path; old.reddit text fallback; cold-start cue; README first draft |
| Dec 4 | Post to r/Devvit **Feedback Friday** for real playtesters. Real feedback and real leaderboard entries |

### Week 4 — Dec 5–8 · Freeze and verify

| Day | Work |
|---|---|
| **Dec 5 — FREEZE** | No new features. Full T-01…T-44 pass. Fix only what the suite breaks on |
| Dec 6 | Record the video. Multiple takes. Default path only — no flags |
| Dec 7 | README final. Devpost submission fields. Independent verification pass: does the real engine fire, not a stub? Does the signature beat work with no special flag? Do tests prove what their names claim? |
| Dec 8 | Submit with hours to spare, not minutes. Then the Feedback Award survey |

**Slack:** roughly three days of genuine buffer sit inside weeks 2–3. Spend them on the train run and the visual identity, which carry 50% of the rubric, not on new mechanics.

---

## 13. Evaluation

Numbered scenarios. T-IDs match §3 and §8.

### Platform (the Stage-1 gate)
- **T-01** Post renders inline on desktop web, iOS app, Android app.
- **T-02** Scroll-trap checklist: mouse-wheel over every part of the inline app; swipe over it on iOS and Android; confirm the feed moves naturally; grep the CSS for `touch-action: none` and `overscroll-behavior: none`; confirm no `preventDefault` on wheel, touchmove or arrow keys.
- **T-03** Board, counts, controls and status all visible at the narrowest supported width with no internal scroll.
- **T-04** Lighthouse mobile > 80 via the documented procedure; interactive under 1s.
- **T-05** Expanded mode cannot be entered without a tap; cannot auto-close.
- **T-06** No audio elements anywhere in the bundle.
- **T-07** README read by someone non-technical who can then explain what the game is.
- **T-08** Old-reddit fallback renders legibly.

### Puzzle correctness
- **T-10** 1,000 generated boards: every one has exactly one solution.
- **T-11** Every board solvable within its declared tier by the deductive solver alone.
- **T-12** No degenerate boards published.
- **T-13** Two fetches of the same date return byte-identical boards; two different users see the same board.
- **T-14** Cycle never offers a piece incompatible with a placed neighbour; order is deterministic.
- **T-15** Tapping a given changes nothing.
- **T-16** All three count states distinguishable in a greyscale screenshot.
- **T-17** Commit disabled until every candidate cell is decided, with a stated reason.
- **T-18** A forged `{solved:true}` payload is rejected. A valid solve with tampered `timeMs` is recomputed server-side.

### Daily layer
- **T-20** Cron creates a post two consecutive days, and survives a redeploy.
- **T-21** Player board fetch performs no generation; p99 under 300ms.
- **T-22** Streak correct for: same-day solve, a solve after UTC midnight for the previous puzzle date, an archive solve of a board from two weeks ago, and a broken streak resuming.
- **T-23** Leaderboard ordering ascending by time; rank correct; cap enforced; player's own row highlighted.
- **T-24** Exactly one end state; no stacked modals.
- **T-25** No comment and no follow occurs without an explicit tap.
- **T-26** An archive solve does not write to another date's leaderboard.
- **T-27** Hint names a line and its arithmetic; board state byte-identical before and after.
- **T-28** Deduction chain renders in solver order and ends at the solution.
- **T-29** Journeys events fire only on commitment, never on `mousedown`/`touchstart`; receipt status recorded.
- **T-30** With telemetry disabled, streak and rank behaviour is unchanged.

### Cold start
- **T-40** A first-time player with no instructions reaches a first correct placement. Run this on a real person who has never seen the game — if they hesitate, the cue is wrong.
- **T-41** Archive populated with real boards for every date since the cron started.
- **T-42** Leaderboard and streak panels render well with zero and with one entry.
- **T-43** Simulated Redis write failure produces the honest degraded result card, never a fabricated rank.
- **T-44** Logged-out play works end to end with no score recorded and no nag.

### Rubric self-check — run Dec 5, shore up the weakest
| Criterion | 25% each | Evidence we can point at |
|---|---|---|
| Delightful UX | Zero-reading onboarding, tap-only, the train run, one clean end state | T-40, T-04, S-02 |
| Polish | Devvit Rules compliant, inline-compliant, launch-quality visuals, real README | T-02, T-07, C2, C3 |
| Reddit-y | Daily post in a community, leaderboard, streaks, comment prompt, follow, archive — and a game that suits r/puzzles and the transit-map crowd | UC-06,07,11 |
| Daily Content | Deterministic daily generator that never runs dry, three tiers, archive | T-10, T-13, §6 |

---

## 14. Demo video script

**Hard limits:** under 60 seconds. Judges are not required to watch past one minute, and the video is optional in the rules — which means a chunk of the field will skip it, and it is the only channel we fully control. Everything on the **default path, no flags**.

| Beat | Time | What's on screen | Criterion it serves | UC |
|---|---|---|---|---|
| 1 | 0:00–0:05 | Reddit feed scrolling. The post appears and the board is *already there*, playable, no click | Delightful UX, Reddit-y | UC-01 |
| 2 | 0:05–0:12 | A finger taps three cells. Counts tick to satisfied. No instructions shown or needed | Delightful UX | UC-01 |
| 3 | 0:12–0:20 | Hint tapped. Text appears: *"Column 5 needs 4 and already has 4."* Board does not change | Delightful UX, Polish | UC-04 |
| 4 | 0:20–0:28 | A wrong commit. Two lines flag. Nothing is cleared, nothing is lost | Polish | UC-03 |
| 5 | 0:28–0:30 | Corrected. Commit. | | UC-02 |
| 6 | **0:30–0:38** | **The train runs the route.** Hold on it. This is the beat they remember | Delightful UX | **UC-02** |
| 7 | 0:38–0:45 | Result card: time, streak 4, rank. One next step | Polish, Reddit-y | UC-02, UC-06 |
| 8 | 0:45–0:52 | Archive scrubbing through two weeks of past boards — fresh content, every day, provably | Daily Content | UC-08, UC-10 |
| 9 | 0:52–0:58 | Same board on a phone, one-handed. Subreddit name on screen | Polish, Reddit-y | UC-01 |

**Rules for the cut:** no voiceover selling it — let the thing play. No claim of novelty. The train run is the only beat allowed more than 8 seconds. If a beat needs explaining, cut the beat.
