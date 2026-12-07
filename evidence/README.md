# evidence/

Raw machine artifacts. Every number in `docs/RESULTS.md` and in the README's
results section is read from a file in this directory — none is typed by hand.

## Regenerate everything

```bash
npm run gen:verify -- 1000     # writes evidence/generator-latest.json
npm run results                # renders docs/RESULTS.md from it
```

A 1,000-board pass takes roughly 17 minutes across 7 workers. `npm run gen:verify -- 200`
is the CI-sized run and finishes in about two minutes.

## What each file proves

| File | What it proves |
|---|---|
| `generator-latest.json` | A 1,000-board pass of the T-10 gate against the shipped engine. For every board: exactly one solution (FR-10), solvable by deduction alone inside its declared tier (FR-11), no degenerate line arithmetic (FR-12), byte-identical on regeneration from the same date (FR-13, sampled), and the stored solution validates. `all_ok: true` with `failures: []` is the whole claim. |
| `generator-ci.json` | **Not committed.** CI runs the same gate at 200 boards on every push and uploads this as a workflow artifact. Deliberately gitignored: a receipt that regenerates on every push would churn the history and say nothing the committed 1,000-board run doesn't already say. |

The committed receipt is the one to read. The CI receipt exists so the
guarantee is asserted continuously rather than once on a laptop — that is the
point of running it in CI, not of storing it.

## How to verify independently

Nothing here asks for trust. Each of these is a check a sceptic runs without
help, and without a Reddit account:

1. **Re-run the gate.** `npm run gen:verify -- 1000` on a clean clone. It exits
   non-zero on any failure, so a zero exit is the claim. Compare `per_tier`
   counts with the committed file — the tier mix is determined by the calendar,
   not by the run, so 143 / 714 / 143 should reproduce exactly for the same
   `start_date`.

2. **Check the tier mix by hand.** `src/shared/dates.ts` rotates easy 6×6 on
   Mondays, hard 8×8 on Saturdays, medium 7×7 on the other five days. Over 1,000
   consecutive days from 2026-11-16 that is 143 Mondays, 143 Saturdays and 714
   of everything else. The receipt's `per_tier` is that arithmetic, so it is
   falsifiable with a calendar.

3. **Confirm determinism yourself.** `npx tsx scripts/walkthrough.ts 2019-07-04`
   twice. Same grid both times, on any machine. Boards are seeded from the date
   alone — there is no stored board and no randomness outside the seed.

4. **Confirm the solution never reaches the client.** The wire type is
   `PublicBoard = Omit<Board, 'solution' | 'minDeductionSteps'>`
   (`src/shared/types.ts`). It is not a filter that could be forgotten — a route
   that tried to send the solution would not typecheck, so `npm run typecheck`
   is the proof. Then `grep -rn "solution" src/server/routes/` and check the two
   real uses:

   - `verify.ts` never reads the stored solution. It validates the submitted
     route with `isValidRoute` + `matchesCounts` from `src/puzzle/validate.ts`.
     That is equivalent to comparing against the answer *because* the gate
     proves every board has exactly one — which is why the uniqueness receipt
     above is load-bearing and not a vanity metric.
   - `yesterday.ts` sends `routePaths` — drawn SVG path strings, not piece
     placements — and only for a date that has already closed.

5. **Watch the gate fail.** Weaken any assertion in
   `src/puzzle/validate.ts` and re-run `npm run gen:verify -- 50`. A gate that
   cannot fail proves nothing; this one exits non-zero.

## Known gaps — documented not hidden

`p95_gen_ms` is 6,217 ms against a `p50_gen_ms` of 68 ms. The tail is the hard
8×8 tier, where the uniqueness proof occasionally backtracks hard. It does not
affect play — boards are prebuilt by a scheduled job at 02:23 UTC, hours before
the 13:07 UTC publish — but the generator is not fast enough to build an 8×8 on
demand inside a request, and the architecture depends on that prebuild. It is a
real constraint, not a tuning oversight.
