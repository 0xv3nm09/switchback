# Evidence map

Judging criteria on the left, what Switchback actually does in the middle, and
on the right the file, command or screen where you can check it yourself.
Nothing here asks to be taken on trust.

Statuses: `✅` done and checkable · `⚠️` partial, with the gap named · `❌` not started.

---

## Delightful UX

> *Experiences should be built with exciting layouts and themes. While apps do not need to be perfect, it should be easy and fun to uncover what the app has to offer.*

| What Switchback does | Status | Check it |
|---|---|---|
| The solve resolves into a **train run** along your own route — a moment, not a "correct!" toast | ✅ | `TrainRun` in [`src/client/components/Board.tsx`](../src/client/components/Board.tsx); visible on any solve |
| A transit-diagram identity built from nine colour tokens and a four-step type scale, no illustrator | ✅ | [`src/client/tokens.css`](../src/client/tokens.css) — the scale carries "resist adding a fifth" next to it |
| **Colour carries no meaning.** The three count states differ by shape and weight, so the board reads in greyscale and for colourblind players | ✅ | `CountPill` in [`Board.tsx`](../src/client/components/Board.tsx); the measured poster at [`docs/screenshots/poster.png`](screenshots/poster.png) shows filled + struck pills |
| Contrast measured, not asserted — AA in both themes, with the one deliberate sub-AA hairline justified in place | ✅ | the table at the top of [`tokens.css`](../src/client/tokens.css) |
| The board is a `role="group"` of labelled cell buttons, keyboard-operable, with a visible focus ring | ✅ | [`Board.tsx`](../src/client/components/Board.tsx) `role`/`aria-label`; `.sb-hit:focus-visible` in [`board.css`](../src/client/board.css) |
| `prefers-reduced-motion` honoured **without hiding the outcome** — the route still resolves, the train still arrives | ✅ | the media query at the foot of [`tokens.css`](../src/client/tokens.css) |
| Designed zero-states everywhere; a blank panel reads as a crash | ✅ | [`src/client/components/Empty.tsx`](../src/client/components/Empty.tsx) and its callers |
| **Reset clears a board you have tangled** — two-step, so one stray tap cannot wipe a long solve; self-disarming after 4s; hidden until there is something to clear. Added after the author got stuck mid-solve and found the only way out was reloading the page | ✅ | `onReset` in [`BoardApp.tsx`](../src/client/components/BoardApp.tsx); ten behaviours checked against a running build by [`scripts/verify-reset.mts`](../scripts/verify-reset.mts) |
| Tap targets clear 44px at 6×6 inline and at every tier in expanded mode; 7×7 and 8×8 measure ~41px and ~36px in the narrowest inline viewport | ⚠️ over WCAG 2.5.8's 24px, under the 44px guideline | the measured table in [`tokens.css`](../src/client/tokens.css) |

## Polish

> *Your submission should be as close to publishable as possible and compliant with Devvit Rules. Judges should be able to understand everything we need to know by interacting with example posts.*

| What Switchback does | Status | Check it |
|---|---|---|
| **1,000 boards generated and verified** — every one uniquely solvable and solvable by deduction alone, zero failures | ✅ | [`evidence/generator-latest.json`](../evidence/generator-latest.json) · re-run with `npm run gen:verify -- 1000` |
| 71 tests across 6 suites, covering validation, the deductive solver, streak bitfields, leaderboard logic, share text and board geometry | ✅ | `npm test` · [`tests/`](../tests) |
| CI runs lint, typecheck and the full suite on every push | ✅ | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) |
| Compliance checked line by line against the numbered Devvit and hackathon rules | ✅ | [`docs/COMPLIANCE.md`](COMPLIANCE.md) |
| **Inline-mode constraints respected structurally**: tap only, no drag, no `touch-action`, no `overscroll-behavior`, no overflow container, no fixed viewport height | ✅ | [`board.css`](../src/client/board.css) — the forbidden properties are named in comments so they are not reintroduced |
| Failures are reported honestly rather than swallowed — every unrecorded solve carries a reason | ✅ | `NotRecordedReason` in [`src/shared/types.ts`](../src/shared/types.ts); `notRecordedBecause` in [`routes/verify.ts`](../src/server/routes/verify.ts) |
| Build problems and platform friction written up during the build, not after | ✅ | [`docs/FEEDBACK.md`](FEEDBACK.md) |
| Rules are reachable in the **inline** view without expanding first | ✅ | the instruction line above the board in [`BoardApp.tsx`](../src/client/components/BoardApp.tsx); the longer "How to play" stays in the expanded view |

## Reddit-y

> *We want apps to have their own identity, be community-minded, and bring something fresh to the platform.*

| What Switchback does | Status | Check it |
|---|---|---|
| **Everyone gets the same board each day**, so the comment thread has a shared subject | ✅ | `generateBoardForDate` in [`src/puzzle/generator.ts`](../src/puzzle/generator.ts) — seeded by date, identical for every player |
| Result sharing is **spoiler-safe by construction**: the route art ships wrapped per row in Reddit spoiler markup, so a result can be pasted into the day's own thread without ruining it | ✅ | [`src/shared/share-text.ts`](../src/shared/share-text.ts); a test asserts no track glyph escapes onto an unwrapped line |
| One-tap commenting posts a stats-only line — never the route | ✅ | `/api/comment` in [`src/server/routes/engagement.ts`](../src/server/routes/engagement.ts) |
| The app's own daily comment carries the archive pointer and yesterday's **measured** median, or omits it rather than inventing one | ✅ | [`src/server/internal/publish-daily.ts`](../src/server/internal/publish-daily.ts) |
| A genre with its own identity on the platform — a routing puzzle, not another word or trivia game | ✅ | the poster, and any post |
| Players do not yet affect one another: no collective goal, no shared artifact | ⚠️ single-player by design — see [known gaps](#known-gaps--documented-not-hidden) | — |

## Daily Content

> *Does your app create recurring content, challenges, and intrigue?*

| What Switchback does | Status | Check it |
|---|---|---|
| A genuinely new board every day, published by a scheduled job and **idempotent** — a double fire cannot produce a double post | ✅ | `scheduler` in [`devvit.json`](../devvit.json); `hasArchiveEntry` guard in [`publish-daily.ts`](../src/server/internal/publish-daily.ts) |
| Difficulty rotates by date across three tiers, so the week has shape instead of being flat | ✅ | the tier table in [`src/shared/dates.ts`](../src/shared/dates.ts) |
| **Practice tiers (6×6, 7×7, 8×8)** mean a visitor arriving on a hard day still has something sized for them | ✅ | `/api/board?practice=` in [`routes/board.ts`](../src/server/routes/board.ts) |
| An archive of past boards, playable, with its own screen | ✅ | [`src/client/archive.tsx`](../src/client/archive.tsx) · `archive` entrypoint in [`devvit.json`](../devvit.json) |
| Streaks stored as one bitfield per user per year, indexed by the **puzzle's** UTC date from post creation — never the client clock | ✅ | [`src/server/store/streaks.ts`](../src/server/store/streaks.ts); round-trip tested in [`tests/streaks.test.ts`](../tests/streaks.test.ts) |
| Yesterday's finished route and its median solve time close the loop on the result card | ✅ | `/api/yesterday` in [`routes/yesterday.ts`](../src/server/routes/yesterday.ts) |
| A second job pre-builds tomorrow's board so no player ever waits on generation | ✅ | `prebuild-boards` in [`devvit.json`](../devvit.json) |
| Archive depth at judging | ⚠️ the app went live Dec 3, so the archive is days old, not weeks | the archive screen |

---

## The guarantee behind all of it

The client is never sent an answer, so it cannot leak one:

```ts
export type PublicBoard = Omit<Board, 'solution' | 'minDeductionSteps'>;
```

That single line is the mechanism. The board route sends `PublicBoard`. The hint
names the next constraint and why it is decidable, rather than placing a piece.
Yesterday's card receives **drawn SVG paths**, not placements, so the picture
cannot be posted back as a solve. Scoring happens only in `/api/verify`, against
the server's own copy.

![How a day works](diagrams/how-it-works.svg)

The trust boundaries and the exact solve sequence are in [DIAGRAMS.md](DIAGRAMS.md).

---

## Known gaps — documented not hidden

**It is a single-player puzzle.** Everyone solves the same board and compares
times, but nothing one player does changes another player's game. That was a
deliberate choice — the game had to be complete in one pair of hands — and it
is the honest limit of how community-minded this entry is.

**Tap targets below 44px on the larger tiers inline.** 7×7 and 8×8 measure
~41px and ~36px in the narrowest inline viewport. Over WCAG 2.5.8's 24px floor,
under the 44px guideline the design system sets for itself. Expanded mode clears
44px at every tier.

**The archive is young.** The app was uploaded on Dec 3, so judging sees days of
history rather than weeks. Judging runs Dec 9–16, so it keeps filling throughout.
