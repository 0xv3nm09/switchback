# Results — measured, not claimed

**Receipt:** `evidence/generator-latest.json`, generated `2026-11-14T13:29:20.674Z`
by `npm run gen:verify -- 1000` on 7 workers. Every number
below is rendered from that file — regenerate both with
`npm run gen:verify -- 1000 && npm run results`.

**Outcome: PASS** — 1000 consecutive daily
boards from 2026-11-16, across all three published tiers.

| Check | Guarantee | Result |
|---|---|---|
| Uniqueness (FR-10 / T-10) | every board has exactly one solution | pass — exhaustive solver, stop-at-2 count |
| Deducibility (FR-11 / T-11) | solvable by deduction within its tier | pass — human-style solver incl. one-cell trials |
| Shape (FR-12 / T-12) | no degenerate line arithmetic | pass |
| Determinism (FR-13 / T-13) | regeneration is byte-identical | pass — sampled every 10th board |

| Tier | Unique + in-tier |
|---|---|
| easy | 143 / 143 |
| medium | 714 / 714 |
| hard | 143 / 143 |

Generation time: p50 **55 ms**, p95 **6541 ms** per
board; wall clock 1083s across 7 workers.

_No failures._

## What each check runs

The gate (`scripts/verify-generator.ts`) generates each board with the
shipped engine, then — with the repo's own exhaustive solver — counts
solutions with a stop-at-2 limit, re-solves with the shipped deductive
solver and asserts the grade lands inside the tier's lookahead band, checks
line arithmetic is non-degenerate, and regenerates a sample to prove
byte-identity. CI runs a 200-board slice on every push
(`.github/workflows/ci.yml`); this file carries the full-run receipt.

## Third-party footprint

Runtime dependencies (what actually ships in the server bundle):
`@devvit/*` (BSD-3-Clause), `hono` + `@hono/node-server` (MIT),
`react` + `react-dom` (MIT). No third-party assets are bundled; the
puzzle genre is public domain and every line of the engine was written for
this project. See `docs/FEEDBACK.md` for the platform friction encountered
while building.
