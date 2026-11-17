# Switchback — Implementation Detail

Companion to [`switchback-build-workbook.md`](./switchback-build-workbook.md). **The workbook's §3 Requirements is the spec; if this page disagrees with it, the workbook wins.** This page is the part a developer builds from directly: pinned dependencies, the exact API touchpoints, module contracts, the repo tree, and the commands to run and deploy.

**Everything here was verified on Nov 14 2026** against the npm registry and the official docs and templates, not from memory. Versions in this ecosystem go stale fast — the platform moved from 0.13.x to **0.15.3** between this project's research and build phases, and `-next` builds are publishing daily.

---

## 1. Platform state, as verified

| Fact | Value | Why it matters |
|---|---|---|
| Current Devvit release | **0.15.3** (published Nov 9 2026, npm `latest`) | Two minor versions newer than the docs reachable by search. Pin it |
| Prerelease cadence | `0.15.4-next-*` builds publishing daily, latest Nov 13 | Do not track `next`. Pin exact and commit the lockfile |
| `devvit@1.0.0` on npm | A deprecated 2022 squat, unrelated | Never resolve to it. Pin exact versions |
| **`devvit.yaml` support** | **Removed in 0.15.0** | Start on `devvit.json`. Never migrate mid-build |
| `blocks` + `@devvit/public-api` | Supported but **deprecated** | Use `@devvit/web`. Ignore community advice recommending Blocks for styling freedom |
| `reddit.getWikiPage()` | Signature changed in 0.15.0 | Not used by us; noted so nobody reintroduces the old form |
| Inline web views | **Default**, not experimental. "All Devvit web view apps load in inline mode by default" | The board can be playable in the feed. This is the single biggest judging advantage available |
| Journeys | GA since 0.13.7 (Jul 7 2026), **but telemetry is allowlist-gated and only emits after app review approval** | The hackathon says not to publish. Instrument it; never depend on it. Workbook FR-30 |
| Push notifications / streak PNs | Experimental, requires applying to a beta program | Out of scope |
| Blob storage | Experimental; the `blob` permission field is "reserved… not yet publicly available" | Out of scope. Do not set `permissions.blob` |
| Payments | Not supported in Devvit Web | Irrelevant |

---

## 2. Dependencies — pinned

Taken from the **official `reddit/devvit-template-react` template**, which is the tested combination. Exact pins, no carets, with `package-lock.json` committed.

```json title="package.json"
{
  "name": "switchback",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "dev": "devvit playtest",
    "build": "vite build",
    "typecheck": "tsc --build",
    "lint": "eslint .",
    "test": "vitest run",
    "test:watch": "vitest",
    "gen:verify": "node --import tsx scripts/verify-generator.ts",
    "upload": "devvit upload"
  },
  "dependencies": {
    "@devvit/start": "0.15.3",
    "@devvit/web": "0.15.3",
    "@hono/node-server": "2.1.6",
    "devvit": "0.15.3",
    "hono": "4.13.17",
    "react": "19.3.1",
    "react-dom": "19.3.1"
  },
  "devDependencies": {
    "@types/node": "24.19.2",
    "@types/react": "19.3.0",
    "@types/react-dom": "19.3.0",
    "@vitejs/plugin-react": "6.3.0",
    "eslint": "10.14.0",
    "@eslint/js": "10.0.1",
    "typescript-eslint": "8.72.2",
    "prettier": "3.9.10",
    "tsx": "4.20.3",
    "typescript": "6.0.3",
    "vite": "8.3.7",
    "vitest": "5.1.0"
  }
}
```

### Decisions, each with the rejected alternative

| Layer | Chosen | Rejected | Why |
|---|---|---|---|
| Server framework | **Hono 4.13.17** + `@hono/node-server` | Express 5.3.0 | Hono is what the official React template ships and the docs list first. Express is documented and works, but the template is the tested path and Hono is lighter — fewer bytes in a runtime with a 30s request ceiling |
| Language | **TypeScript 6.0.3** | TypeScript 7.0.2 (npm `latest`) | 0.15.3 added only *initial* TS 7 support, and only the *bare* template adopts it. The React template pins 6.0.3. A 24-day build is the wrong place to debug a brand-new compiler |
| Bundler | **Vite 8.3.7** + `@devvit/start/vite` | Rollup by hand; esbuild | The `devvit()` plugin infers client build inputs from `devvit.json` entrypoints and handles the CJS server build. Pinned to the template's exact version, not npm's 8.3.8 |
| UI | **React 19.3.1** | Vanilla DOM; Preact | Template-standard, and the board is a small component tree. Vanilla would be marginally faster to first paint but costs state-management clarity |
| Board rendering | **Inline SVG** | Canvas 2D | The board is ≤64 cells of straight and curved strokes. SVG gives crisp scaling, free hit-testing per cell, CSS-driven theming from `tokens.css`, and `offset-path` for the train run. Canvas would mean hand-rolled hit-testing and no CSS theming |
| Styling | **Plain CSS + `tokens.css`** | Tailwind 4.3.5 (in the template) | We already have a design system as a token file. Dropping Tailwind removes a build dependency and a class-soup failure mode, and the brief penalises "unstyled generic components" — bespoke CSS is the point |
| Tests | **Vitest 5.1.0** | Jest | Shares the Vite pipeline; no second transform config |
| Generator/solver deps | **none** | A CSP or SAT library | Pure TypeScript, a few hundred lines, no dependency. Every dependency is a failure surface |

---

## 3. `devvit.json` — complete

Schema: `https://developers.reddit.com/schema/config-file.v1.json`. The CLI validates against it before playtest, upload and publish. **JSON only — no comments, no trailing commas.**

```json title="devvit.json"
{
  "$schema": "https://developers.reddit.com/schema/config-file.v1.json",
  "name": "switchback",
  "post": {
    "dir": "dist/client",
    "entrypoints": {
      "default": {
        "entry": "board.html",
        "inline": true,
        "height": "regular"
      },
      "game": {
        "entry": "board.html",
        "height": "tall"
      },
      "leaderboard": {
        "entry": "leaderboard.html",
        "height": "tall"
      },
      "archive": {
        "entry": "archive.html",
        "height": "tall"
      }
    }
  },
  "server": {
    "dir": "dist/server",
    "entry": "index.cjs"
  },
  "permissions": {
    "redis": true,
    "journeys": true,
    "reddit": {
      "enable": true,
      "scope": "user",
      "asUser": ["SUBSCRIBE_TO_SUBREDDIT", "SUBMIT_COMMENT"]
    }
  },
  "scheduler": {
    "tasks": {
      "publish-daily-board": {
        "endpoint": "/internal/scheduler/publish-daily-board",
        "cron": "7 13 * * *"
      },
      "prebuild-boards": {
        "endpoint": "/internal/scheduler/prebuild-boards",
        "cron": "23 2 * * *"
      }
    }
  },
  "menu": {
    "items": [
      {
        "label": "Switchback: publish today's board",
        "description": "Manual backstop if the daily job did not fire",
        "location": "subreddit",
        "forUserType": "moderator",
        "endpoint": "/internal/menu/publish-now"
      }
    ]
  },
  "triggers": {
    "onAppInstall": "/internal/triggers/on-app-install"
  },
  "scripts": {
    "dev": "vite build --watch",
    "build": "vite build"
  },
  "dev": {
    "subreddit": "r/switchback_dev"
  }
}
```

**Notes that matter:**

- `default` is the **playable board with `inline: true`** — not a splash screen. The template ships `splash.html` as its default; we deliberately diverge, because a judge who can play without clicking is the whole advantage. Reddit has also said in a prior hackathon that splash screens would not be judged.
- `default` uses `height: "regular"` to respect post boundaries inline; `game` uses `"tall"` for the expanded view. Both point at the same `board.html`.
- `permissions.redis` and `permissions.journeys` must both be `true`. `media`, `payments`, `realtime`, `http` and `blob` stay off — **do not set `permissions.blob`**, it is reserved and not publicly available.
- `asUser` is the minimum: `SUBSCRIBE_TO_SUBREDDIT` for the follow prompt, `SUBMIT_COMMENT` for the comment prompt. Both only ever fire on a user tap (FR-25).
- Cron minutes are deliberately off-the-hour (`:07`, `:23`) to avoid the top-of-hour scheduling crowd. Times are UTC.
- **Scheduler limits:** 10 live recurring actions per installation — we use 2. `runJob()` allows 60 creations/min and 60 deliveries/min.
- Validation will reject: a missing `name`, missing both `post` and `server`, `triggers` without `server`, internal endpoints not starting with `/internal/`, and files referenced but absent.

```ts title="vite.config.ts"
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devvit } from '@devvit/start/vite';

export default defineConfig({
  plugins: [react(), devvit()],
});
```

The `devvit()` plugin infers client inputs from `post.entrypoints` and produces the CommonJS server bundle. **ES module server output is not supported by the Devvit Web runtime** — if the server bundle ever emits ESM, the app will not run.

---

## 4. Repo structure

```
switchback/
├── devvit.json
├── vite.config.ts
├── tsconfig.json                  # project references only
├── tools/
│   ├── tsconfig.client.json
│   ├── tsconfig.server.json
│   └── tsconfig.shared.json
├── package.json
├── package-lock.json              # committed
├── README.md                      # Devvit Rules requirement — see §8
├── LICENSE                        # MIT
├── .env.example                   # no real keys, ever
├── .gitignore
├── src/
│   ├── shared/                    # imported by BOTH client and server
│   │   ├── types.ts               # Board, Piece, Cell, Placement, PortMask
│   │   ├── pieces.ts              # piece ↔ port-mask mapping, compatibility
│   │   └── dates.ts               # puzzle-date ↔ day-index, UTC only
│   ├── puzzle/                    # PURE LOGIC — the defensible core
│   │   ├── rng.ts                 # FNV-1a + mulberry32, seeded by date
│   │   ├── generator.ts           # path → counts → clue-strip → grade
│   │   ├── solver-exhaustive.ts   # uniqueness: classify(), countSolutions()
│   │   ├── solver-deductive.ts    # human-style steps; powers hints + grading
│   │   └── validate.ts            # isValidRoute(), matchesCounts()
│   ├── server/
│   │   ├── index.ts               # Hono app, route registration, createServer
│   │   ├── routes/
│   │   │   ├── board.ts           # GET /api/board/:date
│   │   │   ├── verify.ts          # POST /api/verify   ← the only scoring path
│   │   │   ├── hint.ts            # POST /api/hint
│   │   │   ├── leaderboard.ts     # GET /api/leaderboard/:date
│   │   │   └── archive.ts         # GET /api/archive
│   │   ├── internal/
│   │   │   ├── publish-daily.ts   # /internal/scheduler/publish-daily-board
│   │   │   ├── prebuild.ts        # /internal/scheduler/prebuild-boards
│   │   │   ├── publish-now.ts     # /internal/menu/publish-now
│   │   │   └── on-install.ts      # /internal/triggers/on-app-install
│   │   └── store/                 # THE ONLY PLACE THAT TOUCHES REDIS
│   │       ├── boards.ts
│   │       ├── leaderboard.ts
│   │       └── streaks.ts
│   └── client/
│       ├── board.html
│       ├── leaderboard.html
│       ├── archive.html
│       ├── main.tsx
│       ├── tokens.css             # the design system
│       ├── components/
│       │   ├── Board.tsx          # SVG grid, tap-to-cycle
│       │   ├── Count.tsx          # three states, shape + weight not colour
│       │   ├── TrainRun.tsx       # the signature moment
│       │   ├── ResultCard.tsx
│       │   ├── DeductionChain.tsx
│       │   └── Empty.tsx          # designed zero-states
│       └── lib/
│           ├── api.ts             # fetch wrappers for /api/*
│           └── telemetry.ts       # Journeys, commitment-triggered only
├── tests/
│   ├── generator.uniqueness.test.ts   # T-10, 1,000 boards
│   ├── solver.deductive.test.ts       # T-11
│   ├── validate.test.ts               # T-14, T-18
│   ├── streaks.boundary.test.ts       # T-22, UTC boundaries
│   └── leaderboard.test.ts            # T-23
└── scripts/
    └── verify-generator.ts        # the 1,000-board gate, run in CI
```

### Must-not-import rules — enforced by lint on day one

These make the architecture testable and legible to a judge reading the repo. Add them as `eslint` `no-restricted-imports` zones in week one, not at the end.

| Module | Must not import | Why |
|---|---|---|
| `src/puzzle/**` | anything from `@devvit/*`, `src/server/**`, `src/client/**` | The generator and solvers are pure functions over plain data. This is what makes 1,000-board verification runnable in CI with no platform, and it keeps the core portable |
| `src/shared/**` | anything from `@devvit/*` | Shared types must be usable on both sides |
| `src/client/**` | `src/puzzle/solver-*`, `src/server/**` | **The client must never be able to solve the board.** It does not receive the solution and cannot derive it |
| everything except `src/server/store/**` | `@devvit/web/server`'s `redis` | One module owns storage. Makes quota failures and key design auditable in one place |
| everything except `src/server/index.ts` and `src/server/internal/**` | `reddit` from `@devvit/web/server` | One place creates posts and takes user actions |

---

## 5. Server — Hono on `@devvit/web/server`

All player routes under `/api/`; all platform-invoked routes under `/internal/`.

```ts title="src/server/index.ts"
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort } from '@devvit/web/server';
import { createTelemetryRouter } from '@devvit/analytics/server/reddit';

import { boardRoutes } from './routes/board.js';
import { verifyRoutes } from './routes/verify.js';
import { hintRoutes } from './routes/hint.js';
import { leaderboardRoutes } from './routes/leaderboard.js';
import { archiveRoutes } from './routes/archive.js';
import { internalRoutes } from './internal/index.js';

const app = new Hono();

// Journeys route adapters — required for the client-side event API to work.
app.use(createTelemetryRouter());

app.route('/api', boardRoutes);
app.route('/api', verifyRoutes);
app.route('/api', hintRoutes);
app.route('/api', leaderboardRoutes);
app.route('/api', archiveRoutes);
app.route('/internal', internalRoutes);

const port = getServerPort();
const server = createServer(serve({ fetch: app.fetch, port }));
server.on('error', (err) => console.error(`server error; ${err.stack}`));
```

**Runtime ceilings to design against:** 30s max request, 4MB max payload, 10MB max response, HTML/CSS/JS only, server bundle must be CommonJS. No request of ours should approach any of these — board JSON is a couple of kilobytes.

### Module contracts

Signatures only — the split between what code owns and what the player's client is allowed to know. No implementations here.

```ts title="src/shared/types.ts"
export type Piece = 'H' | 'V' | 'NE' | 'ES' | 'SW' | 'WN';
export type PortMask = number;              // N=1 E=2 S=4 W=8
export type Cell = { r: number; c: number };
export type Mark = { kind: 'empty' } | { kind: 'blocked' } | { kind: 'piece'; piece: Piece };
export type Difficulty = 'easy' | 'medium' | 'hard';

/** What the SERVER holds. Never serialized to a client. */
export type Board = {
  boardId: string;                          // `${date}:${size}`
  date: string;                             // YYYY-MM-DD, UTC puzzle date
  size: number;                             // 6 | 7 | 8
  difficulty: Difficulty;
  entry: Cell;                              // left column
  exit: Cell;                               // bottom row
  rowCounts: number[];
  colCounts: number[];
  givens: Array<{ cell: Cell; piece: Piece }>;
  solution: Array<{ cell: Cell; piece: Piece }>;   // SERVER ONLY
  minDeductionSteps: number;                // floor for the anti-cheat time check
};

/** What the CLIENT receives. Structurally cannot contain the solution. */
export type PublicBoard = Omit<Board, 'solution' | 'minDeductionSteps'>;
```

```ts title="src/puzzle/generator.ts"
/**
 * Deterministic for a given date: same date in, byte-identical board out (FR-13).
 * Pure. Imports nothing from @devvit/*.
 * Throws GeneratorExhausted if it cannot produce a unique board within maxAttempts.
 */
export function generateBoard(input: {
  date: string;
  size: number;
  targetDifficulty: Difficulty;
  maxAttempts?: number;                     // default 200
}): Board;
```

```ts title="src/puzzle/solver-exhaustive.ts"
/** Uniqueness only. Never called in a player request. */
export function classify(puzzle: PublicBoard): 'unsolvable' | 'unique' | 'multiple';
export function countSolutions(puzzle: PublicBoard, limit: number): number;  // stops at limit
```

```ts title="src/puzzle/solver-deductive.ts"
export type DeductionStep = {
  rule: 'count-saturation' | 'port-propagation' | 'connectivity' | 'lookahead';
  line?: { axis: 'row' | 'col'; index: number; count: number; remaining: number };
  cells: Cell[];
  /** Human-readable REASON. Never names a piece. Powers the hint (FR-27). */
  because: string;
};

/** Grades difficulty and produces the full chain for the result card (FR-28). */
export function solveDeductively(puzzle: PublicBoard): {
  solved: boolean;
  steps: DeductionStep[];
  lookaheadStepsUsed: number;               // → difficulty tier
};

/** The hint. Runs from the PLAYER'S current state and returns ONE step. */
export function nextStep(
  puzzle: PublicBoard,
  placements: Array<{ cell: Cell; mark: Mark }>,
): DeductionStep | null;
```

```ts title="src/puzzle/validate.ts"
/** Pure, authoritative. The only definition of "solved" (FR-18). */
export function isValidRoute(
  size: number, entry: Cell, exit: Cell,
  placements: Array<{ cell: Cell; piece: Piece }>,
): { ok: true } | { ok: false; reason: 'branch' | 'loop' | 'disconnected' | 'bad-terminal' };

export function matchesCounts(
  rowCounts: number[], colCounts: number[],
  placements: Array<{ cell: Cell; piece: Piece }>,
): { ok: true } | { ok: false; offendingLines: Array<{ axis: 'row' | 'col'; index: number }> };
```

```ts title="src/server/store/streaks.ts"
/**
 * One bitfield per user per year: `streak:<userId>:<year>`, bit index = day-of-year,
 * 0 = Jan 1. Indexed by PUZZLE DATE in UTC, never by request arrival or client clock.
 * This mirrors the approach Reddit documents for streaks in its own daily games.
 */
export async function markSolved(userId: string, puzzleDate: string): Promise<void>;
export async function currentStreak(userId: string, asOfPuzzleDate: string): Promise<number>;
```

```ts title="src/server/store/leaderboard.ts"
/** Sorted set `lb:<date>`, score = completion ms ASCENDING (lower is better). */
export async function recordSolve(date: string, userId: string, timeMs: number): Promise<void>;
export async function rankOf(date: string, userId: string): Promise<{ rank: number; total: number } | null>;
export async function topN(date: string, n: number): Promise<Array<{ userId: string; timeMs: number }>>;
/** Cap the set to what we display, with zRemRangeByRank. Run from the daily cron. */
export async function trim(date: string, keep: number): Promise<void>;
```

---

## 6. Per-integration API usage, with gotchas

### 6.1 Redis — `redis` from `@devvit/web/server`

**Supports** strings, hashes, sorted sets, numbers, bitfields, transactions. **Does not support plain sets or lists, and does not support pipelining.**

| Limit | Value | Our design response |
|---|---|---|
| Storage, **unpublished** app | **100 MB per installation** | We stay unpublished for the hackathon. Boards stored compactly; leaderboards trimmed by rank; TTLs on temp keys |
| Storage, published | 5 GB | Not applicable to us |
| Request size | 5 MB | Board JSON is ~2 KB |
| Throughput | 40,000 commands/sec per installation | No per-cell Redis calls. One read per board, one write per solve |
| Transactions | 20 concurrent blocks, 5s execution timeout | We use one `watch` block for the first-tap timestamp. Always `exec`, `discard` or `unwatch` |
| `zRange` BYSCORE/BYLEX | `LIMIT` capped at **1000 per call** | Leaderboard pages are 25 |

> **Doc inconsistency, noted:** the Redis page's prose says 30 concurrent transaction blocks while its limits table says 20. We design to **20**, the stricter figure.

**Key design:**

```
board:<YYYY-MM-DD>              string   full Board incl. solution (server only)
lb:<YYYY-MM-DD>                 zset     member=userId, score=timeMs (ascending)
streak:<userId>:<YYYY>          bitfield one bit per day-of-year
start:<userId>:<YYYY-MM-DD>     string   first-committed-tap timestamp, TTL 48h
archive:index                   zset     member=date, score=epoch day
```

**Write-failure handling is mandatory, not defensive.** The docs state plainly that write operations can fail when an installation hits storage limits, and that unpublished apps have the lower limit, so you may hit it during playtesting. Every `store/` write returns success/failure and the caller degrades honestly — never a fabricated rank (workbook DR-04, FR-43).

### 6.2 Scheduler — `scheduler` from `@devvit/web/server`

Tasks declared in `devvit.json` with an endpoint matching `/internal/.+`. Handlers take `TaskRequest` and return `TaskResponse`.

```ts title="src/server/internal/publish-daily.ts"
import type { TaskRequest, TaskResponse } from '@devvit/web/server';
import { reddit, context } from '@devvit/web/server';

export async function publishDailyBoard(c: Context) {
  await c.req.json<TaskRequest>();
  const post = await reddit.submitCustomPost({
    subredditName: context.subredditName!,
    title: `Switchback — ${todayUtc()}`,
    entry: 'default',                       // must match a key in post.entrypoints
    postData: { date: todayUtc() },         // small state only
  });
  await setArchiveEntry(todayUtc(), post.id);
  return c.json<TaskResponse>({ status: 'ok' }, 200);
}
```

**Gotchas:**
- Config-declared `cron` jobs are **rescheduled on install and upgrade**; runtime jobs created with `runJob()` keep their stored schedule until cancelled. Since 0.14.6 runtime jobs survive deployments.
- There is **no update-in-place** for a runtime schedule — `cancelJob(jobId)` then `runJob()` again.
- In 0.14.8, removing the last `cron` task from `devvit.json` does **not** cancel previously configured jobs. Cancel obsolete jobs explicitly.
- **Max 10 live recurring actions** per installation. We use 2.
- The puzzle date for the post must come from the server's UTC clock at publish time, and every downstream consumer derives it from the **post's creation date**, never from a client.

### 6.3 Journeys — `@devvit/analytics`

Instrument it, describe it in the README, and **do not depend on it** (FR-30).

```ts title="src/client/lib/telemetry.ts"
import { telemetry } from '@devvit/analytics/client/reddit';

export const onAppReady   = () => telemetry.appReady();
export const onFirstTap   = () => telemetry.startJourney();                  // explicit user action only
export const onProgress   = (p: number) =>
  telemetry.progress({ progress: p, action: 'cells_decided' });               // p in 0.0–1.0
export const onHintTaken  = () => telemetry.interaction({ action: 'hint_taken' });
```

**Hard rules from the docs, each of which we must honour:**
- **Fire on final commitment only** — `mouseup`/`touchend` equivalents, never `mousedown`/`touchstart`. Our tap-to-cycle already commits on release.
- **`Journey.Start` must be an explicit user action.** Never fire it on app load or to record a view. Ours fires on the first cell tap.
- **No PII** in `action` or `actionDetails`.
- **Devvit Web only.**
- **Journey maps must be reviewed and approved before activation, and telemetry is restricted by a server-side allowlist** — non-allowlisted apps get a dropped-event message. Since the hackathon tells entrants not to submit for publishing, **expect events to be dropped** and say so plainly in the README rather than implying a working analytics story.
- The client manages `journeyId` in `sessionStorage`; we never pass it manually. `progress()` or `interaction()` before a start auto-starts a journey — which is why `Journey.Start` must be deliberate.

### 6.4 Reddit API — `reddit` from `@devvit/web/server`

Used in exactly three places: `submitCustomPost` for the daily board, a comment on user tap, and a subreddit follow on user tap. Both user actions require the `asUser` permissions declared in §3 and happen **only** on an explicit tap (FR-25).

### 6.5 Client effects — `@devvit/web/client`

```ts
import { requestExpandedMode, navigateTo } from '@devvit/web/client';

// MUST be called synchronously from a trusted click (FR-05).
const openBigBoard = (e: React.MouseEvent<HTMLButtonElement>) => {
  requestExpandedMode(e.nativeEvent, 'game', { title: "Today's board" });
};
```

Devvit Web uses `fetch` to `/api/` rather than `postMessage`, which sidesteps the class of Android message-passing failures reported on older web-view versions (workbook fail-case 11). Custom titles and calling `requestExpandedMode()` while already expanded both arrived in 0.15.

---

## 7. Run and deploy

```bash
# One-time
npm install -g devvit@0.15.3
devvit login

# Install exact, locked deps
npm ci

# Build once
npm run build

# Live playtest against the dev subreddit (watches and uploads)
devvit playtest r/switchback_dev
#   or: DEVVIT_SUBREDDIT=r/switchback_dev npm run dev

# Verify the content engine before any upload — the T-10 gate
npm run gen:verify          # 1,000 boards, must report 100% unique
npm run typecheck && npm run lint && npm test

# Upload a version (does NOT publish, which is what the hackathon wants)
devvit upload
```

**Do not run `devvit publish`.** The hackathon explicitly asks entrants not to submit for publishing; the app stays private and uploaded, which is enough to qualify. `devvit playtest`, `upload` and `publish` all validate `devvit.json` against the schema first.

**Do not run `devvit update app` after conditional check C1 passes** unless a gate forces it. `-next` builds are shipping daily and a mid-build platform bump is an unforced risk (workbook fail-case 13).

**Environment:** no secrets of any kind. `.env.example` exists only to document `DEVVIT_SUBREDDIT`. There are no API keys in this project, which is itself worth a line in the README — a sharp judge looks for leaked secrets.

---

## 8. README outline — a hard requirement

Devvit Rules require a descriptive root `README.md` and state that apps with a missing, empty, templated or vague README **will be rejected**. It must be written for a non-developer, with an overview of under 1000 words covering what the app does, who it is for and critical operational notes, plus instructions to configure, deploy and interact with the full feature set. The hackathon separately requires a detailed root README describing the game and how to play.

```markdown
# Switchback — a daily transit-routing puzzle for Reddit

## What it is                     # 2 short paragraphs, non-technical
## How to play                    # the rule in 3 sentences + one worked example image
## What's new each day            # the daily generator, the three tiers, the archive
## Streaks and the leaderboard    # how time is measured and why it's server-side
## Accessibility                  # colour-free board, 44px targets, measured contrast,
                                  #   prefers-reduced-motion honoured
## Install and run                # devvit CLI version, npm ci, playtest, upload
## How it's built                 # zone architecture in 5 lines + the must-not-import rules
## The content engine             # unique-solution generation and solver-graded difficulty
## Telemetry                      # Journeys instrumented; events are allowlist-gated and
                                  #   expected to be dropped on an unpublished app.
                                  #   Streaks/leaderboards do NOT depend on it.
## Known limitations              # say them plainly — judges trust specifics
## Roadmap                        # player-authored boards, weekly mega-board, seasons
## Licence                        # MIT
```

**Say the limitations out loud.** A README that names its own rough edges reads as launch-quality engineering; one that oversells reads as the thing the brief calls AI slop.

---

## 9. Pre-submission hardening — run Dec 7, before touching the form

A green test suite is not proof. Verify what a judge will actually hit:

1. **It really runs on the platform, not a stub.** Confirm the uploaded app serves the post — not a local dev build, not a mocked board. Check the real `/api/verify` path fires by watching server logs during a live solve.
2. **"Done" is actually done.** Independently re-check each FR marked complete. Sweeps miss the one route that didn't use the shared helper — for us, the likely miss is an endpoint that skips server-side verification, or an `/internal/` route reachable without the platform invoking it.
3. **The signature beat fires on the default path.** The train run must work with no flags, no query string, no debug mode — opening the post cold and solving must produce it.
4. **Tests prove what their names claim.** `streaks.boundary.test.ts` must actually assert the UTC-boundary case, not a same-day solve. A test named for a guarantee it doesn't check is worse than no test.
5. **No open admin or secret path.** `/internal/menu/publish-now` must be moderator-gated via `forUserType`. No secrets in the repo. No route that lets an anonymous caller publish a post or write a leaderboard entry.
6. **One source of truth.** The README, the Devpost description and the video must not disagree about what is built. Reconcile to one.

Fix what's small, re-run the suite, then commit — and leave the submission form until that is done.
