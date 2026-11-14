# Architecture

Four ownership boundaries. Every edge carries its protocol and payload; the
control plane holds no model and makes no network egress.

```mermaid
flowchart TB
  subgraph Z1["ZONE 1 — Redditor & post surface"]
    FEED["Reddit feed — inline web view<br/>tap/click only, must not trap scroll"]
    EXP["Expanded mode — user-initiated only"]
    OLD["old.reddit — text fallback"]
  end

  subgraph Z2["ZONE 2 — Client (ours)"]
    UI["React 19 + SVG board<br/>tokens.css · tap-to-cycle"]
    LOCAL["In-memory marks<br/>no correctness decision"]
  end

  subgraph Z3["ZONE 3 — Devvit server (ours) — deterministic control plane"]
    API["Hono on @devvit/web/server<br/>routes under /api/"]
    GEN["generator — path → counts → clue strip"]
    SOLVE["solvers — exhaustive (uniqueness)<br/>deductive (grade + hints)"]
    VERIFY["verify — authoritative solve check"]
    CRON["/internal/scheduler/*"]
  end

  subgraph Z4["ZONE 4 — Reddit platform services"]
    REDIS["Redis — boards, leaderboards, streak bitfields"]
    SCHED["Scheduler"]
    RAPI["Reddit API — submitCustomPost, comments, follow"]
  end

  FEED -->|"GET /api/board → Board JSON, no solution"| API
  FEED -->|"POST /api/verify → placements"| API
  EXP -->|"same /api/ surface"| API
  UI --> LOCAL
  API --> VERIFY
  API --> SOLVE
  CRON --> GEN
  GEN -->|"set board:date"| REDIS
  VERIFY -->|"zAdd lb:date · streak bitfield"| REDIS
  CRON -->|"submitCustomPost"| RAPI
  FEED -.-> OLD
```

Solid edges are code we own initiating; the dashed edge is platform-rendered.
Redis, Scheduler and the Reddit API are existing systems we call, not own.

**Trust boundaries.** The client is untrusted: it never receives the
solution (`PublicBoard = Omit<Board, 'solution' | 'minDeductionSteps'>`),
holds no solver code, and its correctness claims are ignored —
`src/server/routes/verify.ts` merges the authoritative givens with the
submitted placements and recomputes everything server-side. The only
personal data crossing a boundary is the Reddit user id, supplied by the
platform; usernames are fetched live for display and never stored.

**Deterministic control plane.** Zone 3 contains no model, no randomness
outside the seeded PRNG, and no outbound calls. Every scored fact — solved,
time, rank, streak — is computed there from server clocks: the puzzle date
from the post's `postData` (stamped from the server's UTC clock at publish),
the completion time from a server-stamped first tap.

**Dependency-down behaviour.** If Redis writes fail, the solve still
resolves visually and the card says the score could not be saved — never a
fabricated rank. If the scheduler misses a tick, the board fetch falls
through to deterministic generation-by-date, so the day is never empty.
Telemetry is expected to be dropped on an unpublished app; nothing
user-visible depends on it.

## Zone rules (lint-enforced, `eslint.config.js`)

| Module | Must not import | Why |
|---|---|---|
| `src/shared/**` | `@devvit/*`, server, client, puzzle | Usable on both sides |
| `src/puzzle/**` | `@devvit/*`, server, client | Pure core — CI runs it with no platform |
| `src/client/**` | `src/puzzle/solver-*`, `src/server/**`, `@devvit/web/server` | The client must never be able to solve the board |
| everything except `src/server/store/**` | Redis | One module owns storage |

## The content engine (`src/puzzle/`)

1. **Seed** — FNV-1a of the UTC date → mulberry32. Same date in,
   byte-identical board out.
2. **Path** — randomised self-avoiding walk, entrance (left column) to exit
   (bottom row), 35–70% coverage, shape sanity (FR-12).
3. **Counts** — row/column tallies derived from the path.
4. **Clue strip** — clues removed one at a time while the exhaustive solver
   (`solver-exhaustive.ts`, a domain-propagating CSP with snapshot undo)
   still counts exactly one solution (FR-10).
5. **Grade** — the deductive solver (`solver-deductive.ts`) solves the way a
   person does: line arithmetic, port propagation, then one-cell trials
   answered exactly by the CSP oracle. Difficulty = trials needed (easy 0,
   medium 1–4, hard 5+); clues walk down from the full set until the tier
   band fits (FR-11).
6. **Cache** — board + deduction chain stored before the post exists; the
   player path is a Redis read (FR-21).

The engine is pure TypeScript with zero dependencies, which is what makes
the 1,000-board verification gate runnable in CI with no platform.

## Storage keys (`src/server/store/`)

```
board:<date>        string   full Board incl. solution — server only
chain:<date>        string   deduction chain, cached at prebuild
lb:<date>           zset     member=userId, score=timeMs ascending, capped 250
streak:<user>:<yr>  bitfield bit index = day-of-year (0 = Jan 1), UTC puzzle date
start:<user>:<date> string   first-committed-tap stamp, TTL 48h, SET NX
archive:index       zset     member=date, score=epoch day
post:<date>         string   the post carrying each board
```

## Request lifecycle — a solve, including the unhappy paths

```mermaid
sequenceDiagram
  autonumber
  participant P as Player
  participant C as Client
  participant S as Server
  participant R as Redis

  P->>C: opens feed, post renders inline (playable, zero reading)
  C->>S: GET /api/board
  S->>R: get board:date (cache hit on the happy path)
  S-->>C: Board minus solution + streak + identity state
  P->>C: taps first square (committed on release)
  C->>S: POST /api/start (server stamps the completion-time anchor)
  P->>C: taps squares — local only, no round trips
  P->>C: taps Commit (enabled only when every square is decided)
  C->>S: POST /api/verify {placements}
  alt placements wrong
    S-->>C: {solved:false, reason, offendingLines}
    C-->>P: lines named, nothing cleared, no penalty (DR-02)
  else placements correct
    S->>S: validate route + counts, time = now − start (T-18)
    S->>R: zAdd lb:date · streak bitfield SET
    S-->>C: {solved:true, timeMs, rank, streak}
    C-->>P: route settles red, train runs, result card (DR-01)
  end
  alt Redis write fails
    S-->>C: {solved:true, recorded:false}
    C-->>P: honest card — never a fabricated rank (DR-04)
  end
```

## Game-loop state machine

```mermaid
stateDiagram-v2
  [*] --> Loading
  Loading --> Ready: board fetched
  Loading --> Degraded: fetch failed
  Ready --> Playing: first committed tap (Journey.Start + /api/start)
  Playing --> Playing: tap cycles a square (FR-14) · hint names a constraint (FR-27)
  Playing --> Committable: every square decided (FR-17)
  Committable --> Verifying: Commit tapped
  Verifying --> Playing: wrong route — lines named, nothing cleared (DR-02)
  Verifying --> Resolved: server says solved (FR-18)
  Resolved --> Result: train runs the route (S-02) → card (S-03)
  Result --> Chain: replay the deduction chain (FR-28)
  Result --> [*]
```
