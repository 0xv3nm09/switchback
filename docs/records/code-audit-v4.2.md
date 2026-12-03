# Switchback — code audit, enhancements, feature proposals

**Version:** v4.2 · **Date:** Nov 17 2026 · **Reviewed:** `switchback/` @ `4887e3f`, 53 source files / 244,760 bytes
**Scope:** line-level read of the server, puzzle engine and client, plus static scans. Complements `switchback-review-v4.1.md` (repo state) and `REPO-SPEC.md` (requirements).

---

## Summary

The engineering discipline here is real, and it changes how the rest of this document should be read. Across 4,566 lines of TypeScript:

- **Zero `as any`, zero `@ts-ignore`, zero `@ts-expect-error`, zero non-null assertions.** For a 21-day hackathon build that is unusual.
- **Determinism is intact.** The only `Date.now()` calls in `src/puzzle/` are timing instrumentation for the `onAttempt` callback — nothing wall-clock or unseeded touches board generation. FR-13 holds by construction, not by hope.
- **Both solvers terminate under adversarial input.** `solveCtx` carries a 5,000-iteration guard, lookahead has a CSP node pool, and the exhaustive solver unwinds on a `NODE_BUDGET_EXCEEDED` sentinel. Nothing in the hint path can hang a request.
- **Secret-keeping is structural**, not conventional: `PublicBoard = Omit<Board, 'solution' | 'minDeductionSteps'>`.
- **Every store function wraps Redis in try/catch and returns a boolean**, so callers degrade honestly rather than throwing into a route.
- **`on-install` prebuilds *and* publishes**, so the first visitor after install doesn't pay the p95 6.5s cold-generation cost.
- **The comment text is composed server-side** from the stored leaderboard entry, never from client numbers.

So the findings below are not a rescue list. Most are polish, two are integrity bugs worth fixing this week, and one is an untested seam that could silently corrupt streaks.

**Severity key:** 🔴 fix before submission · 🟡 fix if time · ⚪ cleanliness

---

## Part 1 — Issues

### 🔴 1. `/api/comment` posts a solve claim without verifying a solve

`src/server/routes/engagement.ts:31-45`

```ts
const timeMs = context.userId ? await storedTime(date, context.userId) : null;
const text = timeMs !== null
  ? `I solved today's board in ${formatMs(timeMs)}. 🚂`
  : 'I solved today\'s board. 🚂';            // ← posted even if they never solved
```

If `storedTime` returns null — never solved, anonymous, archive play, or a storage failure — the route still posts **"I solved today's board."** Nothing checks that a solve happened. Anyone who can reach the endpoint can publish a false claim under their own name.

Two problems at once: it's a fabricated statement of fact (the thing FR-43 exists to prevent, arriving by a different door), and it's reachable without playing.

**Fix:** gate on the streak bit, which is the authoritative record of a verified solve.

```ts
if (!context.userId) return c.json({ ok: false, error: 'sign in to comment' });
if (!(await hasSolved(context.userId, date))) {
  return c.json({ ok: false, error: 'solve today\'s board first' });
}
```

`hasSolved` already exists in `store/streaks.ts` and needs no new state.

### 🔴 2. No duplicate-comment guard — repeat taps spam the post

`src/server/routes/engagement.ts:31`

Nothing prevents a player tapping Comment ten times and posting ten identical comments on the daily post. On a game whose whole premise is a shared daily thread, that degrades the comment section the brief wants you to cultivate — and Devvit Rules treat spam as a review issue.

**Fix:** one Redis key, checked and set in the same handler.

```ts
const key = `commented:${context.userId}:${date}`;
if (await redis.get(key)) return c.json({ ok: true });   // idempotent, no second post
await reddit.submitComment({ id: context.postId, text });
await redis.set(key, '1', { expiration: new Date(Date.now() + 7 * 864e5) });
```

Apply the same shape to `/follow` — subscribing twice is harmless, but the call is wasted.

### 🔴 3. The streak bitfield's Redis encoding seam is untested, and may corrupt past 8 consecutive days

`src/server/store/streaks.ts:32-48`

```ts
const raw = await redis.getRange(keyFor(userId, year), 0, Math.ceil(size / 8) - 1);
...
const byte = raw.charCodeAt(i >> 3) ?? 0;
```

Bits are written with `bitfield(['set','u1',`#${idx}`,1])` and read back by `charCodeAt` over a **string**. That round-trip is only safe if the client hands back a binary/Latin-1 string where one char is one byte. If the value is UTF-8 decoded, every byte ≥ `0x80` becomes a multi-byte sequence or `U+FFFD`, and the bit indices shift or vanish.

A byte reaches `0x80`+ as soon as a player has the right pattern of solves — **eight consecutive solved days is `0xFF`.** So this would not fail on day one; it would fail on the players with the best streaks, during judging week.

This is the sharpest finding in the audit because of *why* it survived: `tests/streaks.test.ts` is excellent — nine cases covering UTC midnight, year boundaries, broken and resumed streaks — but it tests `streak-bits.ts`, the **pure** bit-walk, by passing synthetic `boolean[]`. The encode/decode seam against real Redis is the one part of the streak path with no coverage, and it is the only part that can be wrong in a way the tests cannot see.

**Fix, in two steps.** First, during playtest, prove the round-trip: set 10 consecutive days for a test user, read the streak back, assert 10. Second, make the decode robust rather than assumed:

```ts
// Don't infer the encoding — read the bits with the API that owns them.
const cmds = Array.from({ length: size }, (_, i) => ['get', 'u1', `#${i}`]);
const bits = (await redis.bitfield(key, ...cmds.flat())).map((v) => v === 1);
```

If a single `bitfield` call with `size` sub-commands is too large, chunk it — still far fewer round-trips than per-day reads, and it removes the string-encoding assumption entirely.

Also: `raw.charCodeAt(...) ?? 0` is dead — `charCodeAt` returns `NaN`, never `undefined`, for an out-of-range index. `NaN >> n` is 0, so it degrades to `false` by accident rather than by design.

### 🔴 4. `void setChain(...)` may never persist — FR-28 degrades silently

`src/server/internal/prebuild.ts:21`

```ts
void setChain(date, solveDeductively(publicOf(board)).steps);
```

A deliberately un-awaited promise in a request-scoped handler. The response returns, the runtime is free to tear the invocation down, and the Redis write may never land. When it doesn't, the deduction chain is missing and the result card's teaching moment — the thing that differentiates this game — quietly isn't there.

The chain is also the most expensive thing to recompute, so the fallback is the worst path.

**Fix:** `await setChain(...)`. The cron has a 30s budget and this is one write.

### 🟡 5. A missing board reports `reason: 'counts'`

`src/server/routes/verify.ts:35`

```ts
if (!board) return c.json({ solved:false, recorded:false, reason:'counts' }, 404);
```

The client's error mapping (`BoardApp.tsx:159-168`) turns `'counts'` into *"Not solved yet — every count must match exactly."* So when the board can't be loaded, the player is told their arithmetic is wrong. Add a `'no-board'` reason and a matching message ("Today's board couldn't be loaded — try refreshing").

### 🟡 6. Anonymous players' times are client-supplied

`verify.ts:57` + `BoardApp.tsx:99`

`api.start()` is only called when `!anonymous`, so a logged-out player has no server-stamped start, and `timeMs` falls through as the client's own `elapsedMs` — then gets displayed on the result card. Nothing is *recorded*, so there's no leaderboard integrity issue, but a displayed number sourced from the client sits oddly beside FR-18.

**Fix:** either stamp a start for anonymous sessions keyed on `postId` + a session nonce, or label the figure "approximate" when `notRecordedBecause === 'anonymous'`.

### 🟡 7. No fetch timeout anywhere in the client

`src/client/lib/api.ts:24-49`

Every call is a bare `fetch` with no `AbortController`. If the server stalls, the spinner spins forever with no retry affordance — in a feed, where FR-04 asks for interactivity inside one second and a judge gives you a few seconds of patience.

**Fix:** an 8s abort and a visible retry.

```ts
const ctl = new AbortController();
const t = setTimeout(() => ctl.abort(), 8000);
try { return await fetch(path, { signal: ctl.signal }) /* … */ } finally { clearTimeout(t); }
```

### 🟡 8. The loading state wears the error state's words

`BoardApp.tsx:202-208`

While `board` is null — which includes the normal loading window — the UI renders:

> **Today's board is on its way.** Open the latest post in the subreddit to play.

A judge who is *already on the post* reads an instruction to go find the post. Split the two: a skeleton board for `phase === 'loading'`, and that copy only for a genuine miss.

### 🟡 9. The first-tap key expires in 48 hours

`src/server/store/start.ts:9`

A player who opens Monday's board, wanders off, and finishes Wednesday loses their start key and gets `no-start` → no recorded time. The keys are ~20 bytes. Raise the TTL to 7 days; it costs nothing against the 100 MB budget and removes a silent penalty for slow players.

### 🟡 10. `telemetry.progress` fires on a stale, non-monotonic count

`BoardApp.tsx:125-128`

```ts
if (boardResp && decisionCount % 10 === 9) { … }
```

`decisionCount` is memoised over `marks` and the handler closes over the pre-update value, so the number is one tap behind. Worse, cycling a cell back to `empty` *decreases* it, so `% 10 === 9` can fire repeatedly on the same boundary or skip it entirely.

Harmless today because `emit` is a no-op — but it becomes a real analytics defect the moment the real Journeys client is wired. Track progress off the post-update value and keep a `lastReported` ref so it only ever moves forward.

### 🟡 11. No `aria-live` region — hints and errors are silent to screen readers

`BoardApp.tsx:257`

The cue paragraph carries everything dynamic: the hint text, the wrong-commit explanation, the squares-remaining count. A scan of the whole client found no `aria-live`, `role="status"` or `role="alert"`.

The board itself is well done — per-cell `aria-label`s with row/column and state, `role="button"`, `tabIndex`, keyboard Enter/Space — and the brief names accessible contrast and legible text explicitly. This is a one-attribute fix that completes work already mostly done:

```tsx
<p className="sb-cue" aria-live="polite" role="status">
```

Use `aria-live="assertive"` for the wrong-commit case only.

### ⚪ 12. `lastSolvedOnOrBefore` is dead code that violates its own file's contract

`src/server/store/streaks.ts:69-74`

Never called anywhere. It also loops up to 61 days calling `hasSolved`, and **each call issues its own `getRange`** — up to 61 Redis round-trips. The file's own header says "one read per year, no per-day Redis calls", and the Redis docs warn against one call per item in hot loops.

Delete it. Left in place it's a trap: the next person to want "when did they last play" will call it.

### ⚪ 13. The client bundle still ships the preview identity path

`src/client/lib/api.ts:36-42`, `lib/preview.ts:57`

```ts
const identity = preview?.enabled && !preview.anonymous ? { identity: PREVIEW_USER } : {};
```

I verified in the v1.2 audit that the **server** ignores `identity` entirely and the shipped server bundle contains none of these strings — so this is inert and FR-43 holds. But the **client** bundle still contains `t2_preview` and the code to send a spoofed identity. A reviewer reading the bundle sees identity-spoofing machinery and has to work out that it's dead.

**Fix:** gate it behind a build-time define so production carries none of it.

```ts
if (import.meta.env.DEV) { /* preview paths */ }
```

### ⚪ 14. Minor

| Where | Note |
|---|---|
| `streaks.ts:55-59` | `currentStreak` always reads two year-keys. Mid-year the previous year is only needed within ~60 days of Jan 1 — skip the second read otherwise |
| `prebuild.ts:18-20` | `getBoard` then `getOrGenerateBoard` (which reads again) — one redundant read per date |
| `engagement.ts:22,43` | `String(e)` returned to the client; log server-side, return a generic message |
| `api.ts:14-15` | A `const` declared between two `import` statements. Legal, untidy |
| `boards.ts` | No TTL on `board:`/`chain:` keys. Harmless at 21 days; worth a scheduled trim before any real traffic |
| `solver-deductive.ts:490` | `__iters` with a "cannot happen" comment — keep the guard, lose the debug-style name |
| `telemetry.ts:6-9`, README §Telemetry | Both state `@devvit/analytics` isn't published. **Stale: 0.15.4 shipped it on Nov 16** |

---

## Part 2 — Enhancements to what already exists

Ordered by value per hour. The first six are all under an hour each.

| # | Change | Why |
|---|---|---|
| 1 | `aria-live="polite"` on the cue | Completes the accessibility story already 90% built (issue 11) |
| 2 | `await setChain` | Stops the differentiating feature failing silently (issue 4) |
| 3 | Gate `/comment` on `hasSolved` + idempotency key | Closes a false-claim and a spam vector (issues 1, 2) |
| 4 | `'no-board'` reason + message | Stops blaming the player for a server miss (issue 5) |
| 5 | Start-key TTL → 7 days | Removes a silent penalty for slow solvers (issue 9) |
| 6 | Delete `lastSolvedOnOrBefore` | Removes a 61-round-trip trap (issue 12) |
| 7 | Fetch timeout + retry affordance | The feed is an impatient surface (issue 7) |
| 8 | Split loading from error copy | First-impression bug on the judged surface (issue 8) |
| 9 | Bitfield round-trip test during playtest | The only way to catch issue 3 before judges do |
| 10 | Strip preview paths from the production bundle | Cleanliness a sharp reviewer will notice (issue 13) |
| 11 | Wire real Journeys on 0.15.4 | `@devvit/analytics@0.15.4` ships `client/reddit`, `server/reddit` **and an undocumented `server/reddit/test` helper** — so the integration can be tested, not just claimed. Sequence it after a known-good platform baseline |
| 12 | Verify `prefers-reduced-motion` reaches the train | `tokens.css` honours it; confirm `Board.tsx`'s resolve animation actually reads the token rather than hard-coding a duration |

---

## Part 3 — New features, ranked for 21 days

Every proposal respects the three constraints the research established: **single-player-complete** (no cold-start dependency), **tap-only** (inline compliance), and **no fabricated data**.

### Tier A — do these

**A1. A shareable text result (half a day). The highest-value feature not yet built.**

Wordle's entire growth mechanism was a spoiler-free text grid people pasted into social feeds. You have a better version available: the route itself is a picture made of characters.

```
Switchback · Mon 17 Nov · 7×7 · 1m 47s
╭─╮··╭─╮
│·╰──╯·│
╰──────╯   no hints · streak 4
```

Spoiler-free (shape without positions), one tap to copy, and it lands directly in the comment section the brief wants you to cultivate. It serves **Reddit-y** and **Daily Content** simultaneously, needs no new server state, and is the single cheapest thing on this list that could actually spread the game.

**A2. "Try another tier" on the board (2–3 hours). This one is about judging, not players.**

Your cadence is Monday easy, Saturday hard, everything else medium. **A judge sees exactly one tier — whichever weekday they open the post.** Judging runs Dec 9–16, so a judge arriving Dec 12 meets an 8×8 hard board as their first impression, and one arriving on a Monday meets a 6×6 and may conclude the game is slight.

The archive already makes every tier reachable, but it costs a click and a decision. Two buttons under the board — *try today's medium · try today's hard* — generating the same date at a different size, marked as practice and excluded from the leaderboard, removes that luck entirely. Cheap, and it directly protects the first impression on the only surface that gets judged.

**A3. Yesterday's solution on the result card (2 hours).**

Once you've solved today, show yesterday's finished route and its median time. Pure real data, no crowd required, and it gives the archive a reason to exist that a judge will actually notice. Returning players get a reason to come back that isn't just a streak counter.

### Tier B — if the schedule holds

**B1. Perfect-solve badge.** Solved with no hints and no wrong commits. Two booleans you already track; adds a mastery layer above raw speed, which is what keeps puzzle players past week one.

**B2. Streak flair.** The brief names flair explicitly as a bonus Reddit feature, and you already hold the streak. Needs a new `asUser` scope, so weigh it against the permission-review surface.

**B3. A pinned daily comment from the app.** The post's own top comment carrying the archive link and yesterday's median. Makes the comment section feel inhabited without inventing a single player.

> **What shipped (Dec 2):** the post's own *first* comment, not a pinned one.
> `reddit.submitComment` posts; pinning additionally needs the comment
> distinguished by an app account holding mod permissions in the subreddit. On a
> new post it is the only comment and so reads first, but sort order takes over
> once players reply. Recorded here rather than left as an overstated claim.

### Tier C — roadmap, say so in the README

**C1. Player-authored boards.** The real long-term flywheel, and correctly cut: it cannot be judged in an empty subreddit.
**C2. Weekly mega-board.** More content, little code — but it needs an audience first.
**C3. Top solver's route as a replay.** Strong once there are solvers; vacuous before.

### Explicitly do not build

Anything needing a crowd to be fun, audio (it reintroduces the whole mute/visibility obligation for no scored gain), a second game mode (it splits the polish that carries 50% of the rubric), or realtime multiplayer.

---

## Part 4 — The one thing that hasn't changed

None of the above is the priority. **The app has still never been uploaded, no post has ever rendered, no phone has ever opened it, and the daily cron has never run.** Four days of archive depth are now gone.

Fix issues 1–4, which are an hour's work between them, then upload. Everything else on this list is better decided after you have seen the thing run on the surface that gets judged.
