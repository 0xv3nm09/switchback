# REPO-SPEC — Switchback

**Project:** Switchback — a daily transit-routing puzzle that runs inside a Reddit post
**Tier:** **T1 Showcase, trimmed** — justified below
**Brief:** [Reddit's Game of the Day Hackathon](https://redditgameofday2026.devpost.com/) · [official rules](https://redditgameofday2026.devpost.com/rules)
**Deadline:** Tue **Dec 8 2026, 6:00pm PT**
**Positioning:** A daily grid puzzle with exactly one solution, where the hint names the next decidable constraint instead of placing a piece — and solving it runs a train along the line you drew.

**Audit performed:** Nov 14 2026. Every status below was produced by running the repo, not by reading it. Where a check could not be run, it says so.

### Why T1 *trimmed*

This is a judged submission, so T1 applies. But the **judged surface is the Reddit demo post, not this repo** — the rules make the repo link optional and state that judges score from the demo link. Rows are dropped with reasons rather than cargo-culted:

| Dropped row | Reason |
|---|---|
| `docs/<SPONSOR>.md` | No sponsor tool in this hackathon — no Phaser/GameMaker/Kiro partner this round |
| `docs/MODEL_CARD.md`, `SYSTEM_CARD.md` | **No model in the loop.** The whole engine is deterministic TypeScript. A model card for a project with no model is padding |
| `eval_cases/` + `eval_results/` | No LLM benchmark. The content-engine gate (`gen:verify`) is the equivalent and gets `evidence/` instead |
| `.github/workflows/pages.yml`, `index.html` | The demo lives in a Reddit post, which outlives the event by itself. A Pages snapshot adds nothing a judge would open |
| `THIRD-PARTY-NOTICES.md` | Nothing is bundled that requires attribution — verify before dropping for good (`npm ls --omit=dev`) |

---

## 1. Hard requirements → status → evidence

Lifted verbatim from the brief. Nothing paraphrased into something easier.

| # | Requirement (from brief) | Status | Satisfied by | Verify with |
|---|---|---|---|---|
| R1 | "create a new daily game for the users of Reddit using our Developer Platform" | ✅ | Daily deterministic board + scheduler-published post | `cat devvit.json` → `scheduler.tasks.publish-daily-board` |
| R2 | "Developers should use Devvit Web" | ✅ | `@devvit/web` 0.15.3, Hono server, client/server split | `node -e "console.log(require('./node_modules/@devvit/web/package.json').version)"` → `0.15.3` |
| R3 | "using our Interactive Posts feature" | ✅ | `post.entrypoints` with 4 entries, `default` inline | `devvit.json` §post |
| R4 | "Games must be built on Devvit Web and be compliant with our Devvit Rules" | ⚠️ **unverified on-device** — compliance reviewed statically; not yet playtested on iOS/Android | `src/` + `devvit.json` | `devvit playtest r/switchback_dev` then open on phone |
| R5 | "Include a detailed README.md in the root directory of your app that describes the game and how to play" | ✅ | `README.md`, 70 lines, non-developer audience, "How to play" §3 | `head -20 README.md` |
| R6 | App listing link (`developers.reddit.com/apps/{name}`) | ❌ not started — requires `devvit upload` | — | — |
| R7 | Demo post in a **public subreddit with fewer than 200 members** | ❌ not started | — | — |
| R8 | "[Optional] Link to public repository" | ⚠️ **blocked — this is not a git repository** | — | `git rev-parse --is-inside-work-tree` → fails |
| R9 | Optional demo video, under 1 minute | ❌ not started | — | — |
| R10 | "[Optional] Developer Platform feedback" survey (Feedback Award, $200 ×5) | ❌ not started | — | — |
| R11 | "Projects must be either newly created by the Entrant or… significantly updated after the start of the Hackathon Submission Period" | ⚠️ **no provable record** — see Gap 1. The work *is* new, but nothing in the tree demonstrates it | — | `git log` (none exists) |
| R12 | "PLEASE DO NOT SUBMIT YOUR APP FOR PUBLISHING" | ✅ | `package.json` exposes `upload`, never `publish` | `grep publish package.json` → only `upload` |
| R13 | Use only materials the entrant has rights to | ✅ | Public puzzle genre, no third-party code copied, MIT licence present, no asset dependencies | `ls LICENSE`; no vendored code in `src/` |

---

## 2. Required-file manifest

| Path | Status | Why it exists | Acceptance criterion |
|---|---|---|---|
| `README.md` | **present** | The only document most readers open — and a hard Devvit Rules requirement | Non-developer audience, "How to play", known limitations. ✅ Meets the Devvit Rules bar. Does **not** follow the house §4 showcase blueprint — correct call here, since the judged surface is the post |
| `LICENSE` | **present** | MIT at root so GitHub detects it | 1080 bytes, MIT ✅ |
| `.gitignore` | **present** | No secrets, no build output | Covers `node_modules/`, `dist/`, `.tsc/`, `.env`, `dashboard.html`. ⚠️ **misses `*.heapsnapshot`** — one is in the tree |
| `.env.example` | **present** | A reader configures without asking you | Documents `DEVVIT_SUBREDDIT` and states plainly that the project holds no secrets ✅ |
| `devvit.json` | **present** | The app contract | Matches the spec exactly; shape verified against `reddit/devvit-template-react` ✅ |
| `Makefile` | **missing** | One obvious command per intent | npm scripts cover it; a Makefile would be a thin alias layer. **Drop with reason**, or add 4 targets |
| `.github/workflows/ci.yml` | **missing** | A green badge that means something — and law 7, CI asserts the guarantee | **Gap 3.** `gen:verify` is exactly the guarantee assertion and nothing runs it |
| `docs/ARCHITECTURE.md` | **missing** | How it works, with file references | **Gap 7.** The content exists in `switchback-build-workbook.md` — but that file sits *outside* the repo |
| `docs/EVIDENCE.md` | **missing** | Criteria → proof | Judging is from the post, so lower value here than usual. Fold into `RESULTS.md` |
| `docs/RESULTS.md` | **missing** | The measured outcome | **Gap 4.** Needed: the gate's expected-vs-got, rendered from JSON |
| `docs/FEEDBACK.md` | **missing** | Sponsors score it and almost nobody writes it | **Gap 2.** There is a **$200 ×5 Feedback Award** this round |
| `docs/RUN-GUIDE.md` | **partial** | Zero to running | `README.md §Install and run` + `docs/visual-qa.md` cover it between them |
| `docs/visual-qa.md` | **present** | Three-layer UI test plan | Genuinely good, and unusual to find. Layer 1 needs no Reddit account ✅ |
| `docs/DIAGRAMS.md` | **missing** | Mermaid, renders on GitHub | Three validated diagrams exist in the workbook outside the repo — move them in |
| `evidence/` | **missing** | Raw machine artifacts the docs render from | **Gap 4.** `gen:verify` should write `evidence/generator-latest.json` |
| `docs/screenshots/` | **missing** | `cover.png`, `poster.png`, claimed UI states | Only matters if the repo becomes a judged surface |
| `scripts/verify-generator.ts` | **present** | The T-10 gate | Exists, documented, parallelised across workers ✅ — but produces no committed artifact |
| `scripts/preview-server.ts` | **present** | Zero-key path (law 2) — the whole game with no Reddit account | **Exemplary.** `npm run preview` on :5175, real generator/validator/solver behind in-memory stores |
| `scripts/generate-dashboard.ts` | **present** | Builds `dashboard.html` | Output is gitignored ✅. ⚠️ 2 lint errors live here |

---

## 3. What was verified, and how

Every line below is a command I ran against this tree on Nov 14 2026.

| Check | Result | Command |
|---|---|---|
| **Typecheck** | ✅ **clean**, no errors | `npm run typecheck` (`tsc --build`) |
| **Lint** | ❌ **3 errors** — all unused vars: `scripts/generate-dashboard.ts:226` (`sparkline`), `:323` (`today`), `src/client/components/BoardApp.tsx:8` (`PREVIEW_USER`) | `npm run lint` |
| **Test suite** | ✅ **36/36 pass** across 3 files, 5.53s | `vitest run` on fresh Linux deps |
| **Tests prove what they claim** | ✅ **yes** — spot-audited. "rejects a forged solution (T-18)", "a solve after UTC midnight counts for the PREVIOUS puzzle date", "names a constraint without changing the board", "never places a piece", "walks across the UTC year boundary" all carry real assertions | read + run |
| **Board uniqueness (independent)** | ✅ **60/60 unique, 60/60 deduction-solvable** — 60 consecutive dates from 2026-11-16 across all three tiers, checked with the repo's own exhaustive solver via a script I wrote separately from theirs | independent sample |
| **Board uniqueness (full gate)** | ⚠️ **not completed** — `gen:verify 1000` ran 17+ min in a 2-core container without finishing. **Run it on the Mac**, where it takes minutes | `npm run gen:verify` |
| **Build output** | ✅ present and fresh — `dist/server/index.cjs` 1.54 MB, 4 client HTML entries, built 12:41 | `ls -la dist/` |
| **Pinned versions actually installed** | ✅ **exact match** — devvit/@devvit/web/@devvit/start 0.15.3, react 19.3.1, vite 8.3.7, typescript 6.0.3, hono 4.13.17 | `node -e` version probe |
| **FR-18 server-authoritative** | ✅ **structural.** `PublicBoard = Omit<Board, 'solution' \| 'minDeductionSteps'>`; `src/client/` contains **zero** solver imports; `verify.ts` merges givens server-side and recomputes the time from a server-stamped first tap | `grep -rn "solver-\|solution" src/client/` |
| **FR-02 tap-only** | ✅ all **16** client handlers are `onClick`. No drag, no wheel, no touchmove listeners. `touch-action: auto` set explicitly. The single `preventDefault` is on a keyboard Enter/Space handler, which is correct | grep + read `Board.tsx:238-258` |
| **FR-43 no fabricated data** | ✅ **verified against the built artifact.** `src/server/` has zero references to `preview`/`sample`/`identity`; all mock logic is confined to `scripts/preview-server.ts`; the shipped `dist/server/index.cjs` contains **0** occurrences of `Preview Bots`, `t2_preview`, `previewMarks`, `sample=1`. Identity comes only from `context.userId` — not client-supplied | `grep -c` on the bundle |
| **Secrets** | ✅ none. No keys, tokens or bearer strings anywhere in `src/`, `scripts/` or configs | regex scan |
| **Traceability** | ✅ **33/33 FR ids and 33/33 T ids** from the workbook are referenced in code | `grep -ohE "FR-[0-9]{2}"` |
| **Git** | ❌ **not a git repository** | `git rev-parse` |

---

## 4. Gap list, ranked by what a reviewer notices first

### 1. Not a git repository — fix today
There is no `.git`. Consequences, in order of severity: **R11** (the rules require the project be new or significantly updated after Nov 11, and history is the only evidence), **R8** (the optional public repo link is unavailable), no tagged submission state, and no recovery if an edit goes wrong four days from the deadline with no undo.

```
git init && git add -A && git commit -m "switchback: daily transit-routing puzzle on Devvit Web — engine, server, client, tests"
```
Then commit in small increments from here, and tag `v1.0-submission` on Dec 7.

### 2. No `docs/FEEDBACK.md` — and there is money attached
The brief carries a **Feedback Award, $200 × 5**, awarded to *individuals* rather than projects, which appears to stack on top of a project prize. The house standard calls this doc the cheapest credibility in a repo. You have already hit real platform friction worth writing up — the darwin-only native bindings, the `devvit.yaml` removal in 0.15.0, the Journeys allowlist conflicting with "do not publish". Write it **during** the build, dated, with each issue → its fix. Then complete the survey (R10).

### 3. No CI, and `gen:verify` is the guarantee nothing asserts
Law 7: a badge that proves formatting proves nothing. Here the core invariant is "every published board has exactly one solution" and there is already a script that checks it — it simply never runs automatically. A workflow that runs `typecheck`, `lint`, `test` and `gen:verify 200` on push would make the central claim continuously true rather than true once on a laptop.

### 4. No `evidence/` and no `docs/RESULTS.md` — the gate leaves no receipt
Law 1: every claim has a receipt. `README.md:42` describes the gate as "1,000 boards: unique, deduction-solvable in tier, non-degenerate, deterministic" — accurate as a description of the command, but **nothing in the tree proves it ever passed**. Make `verify-generator.ts` write `evidence/generator-latest.json` (`generated_at`, `count`, `all_ok`, per-tier counts, `p50_duration_s`, failures) and render `docs/RESULTS.md` from it with a script. Then the number on the page is the number from the run.

### 5. Lint is red
Three unused-variable errors. Two minutes of work, and a red lint is the kind of thing a judge who opens the repo notices immediately.

### 6. Stray file in the tree, and `.gitignore` misses it
`Heap.20261114.064133.52425.0.001.heapsnapshot` — 0 bytes, a profiler leftover. Delete it and add `*.heapsnapshot` to `.gitignore` **before** the first commit, so it never enters history.

### 7. The architecture docs live outside the repo
`switchback-build-workbook.md`, `switchback-implementation.md` and the hero diagrams sit in the parent folder. A reviewer cloning the repo gets none of it. Move a trimmed `docs/ARCHITECTURE.md` and `docs/DIAGRAMS.md` in — the three Mermaid diagrams are already validated and render on GitHub with no build step.

### 8. The preview harness ships inside the client bundle
`parsePreview` reads `window.location.search`, so appending `?preview=1` to a real post shows a PREVIEW chip. **Not a data-integrity problem** — the real server ignores every preview parameter, as verified above — but it is dead code in production and a cosmetic oddity a curious judge could trip over. Gate it out of the production build with a define, or accept it and say so in the README.

### 9. Two spec'd tests never written
`generator.uniqueness.test.ts` (T-10) is covered by `gen:verify` instead, which is a reasonable substitution — but see Gap 3, nothing runs it. `leaderboard.test.ts` (T-23) has no coverage at all: ordering, the rank calculation, and the `zRemRangeByRank` cap are untested, and the cap is the part that interacts with the 100 MB unpublished-app storage limit.

### 10. `reddit tokens.css` in the parent folder is a stale fork
328 lines, against 370 in the live `src/client/tokens.css`. Delete the parent copy so there is one source of truth.

---

## 5. The honest ⚠️ (law 3)

Pick one and diagnose it under a `## Known gaps — documented not hidden` heading. The strongest candidate is already half-written in `README.md §Telemetry`:

> **Journeys telemetry is instrumented but expected to emit nothing.** Devvit Journeys is GA, but its event stream is gated by a server-side allowlist that only opens after app review — and this hackathon explicitly asks entrants *not* to submit for publishing. Those two requirements cannot both be satisfied. The instrumentation is present and correct (commitment-triggered, no PII, the documented event model); streaks and leaderboards deliberately depend on our own Redis state instead, so nothing user-visible breaks when the events are dropped.

That is a real constraint, correctly handled, and stating it reads as rigour rather than an excuse.

---

## 6. Verification checklist

- [x] Typecheck clean
- [ ] **Lint clean** — 3 errors (Gap 5)
- [x] Test suite passes — 36/36
- [x] Tests assert what their names claim
- [x] Board uniqueness verified independently (60/60)
- [ ] **Full 1,000-board gate recorded** — run on the Mac (Gap 4)
- [x] Zero-key path works — `npm run preview`, no Reddit account
- [x] No secrets in the tree
- [x] No fabricated player data, verified against the shipped bundle
- [x] Server-authoritative verification, structurally enforced
- [x] Tap-only, no scroll traps
- [ ] **Git repository initialised** (Gap 1)
- [ ] **CI asserts the core guarantee** (Gap 3)
- [ ] **Every README number traces to an artifact** (Gap 4)
- [ ] **`⚠️` present and diagnosed** (§5)
- [ ] No stray artifact in the tree (Gap 6)
- [ ] Playtested on iOS and Android (R4)
- [ ] App uploaded, demo post live in a <200-member public subreddit (R6, R7)

---

## 7. The single highest-value thing to do next

**`git init`, commit, and write `docs/FEEDBACK.md` in the same sitting.**

Git first because it is the only thing on this list that gets *harder* every hour — R11 asks you to show the project was built inside the submission window, and right now 4,285 lines of good work have no provenance and no undo. FEEDBACK second because it is the only gap with cash directly attached, it takes under an hour, and you have already collected the material by hitting real platform friction.

Everything else on the list is a day-three or day-four task. Those two are today's.
