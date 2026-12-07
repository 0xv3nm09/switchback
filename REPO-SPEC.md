# REPO-SPEC — Switchback

**Project:** Switchback — a daily transit-routing puzzle that runs inside a Reddit post
**Tier:** **T1 Showcase, trimmed** — justified below
**Brief:** [Reddit's Game of the Day Hackathon](https://redditgameofday2026.devpost.com/) · [official rules](https://redditgameofday2026.devpost.com/rules)
**Deadline:** Tue **Dec 8 2026, 6:00pm PT**
**Positioning:** A daily grid puzzle with exactly one solution, where the hint names the next decidable constraint instead of placing a piece — and solving it runs a train along the line you drew.

**Audit performed:** Nov 14 2026 (day 1). Every status was produced by running the repo, not by reading it. Where a check could not be run, it says so.

> **Closure pass: Dec 7 2026.** All ten gaps in §4 are now closed — see the
> closure table at the head of §4 for the receipt on each. §2, §3 and §6 carry
> current statuses; the original day-1 diagnoses are kept beneath each gap
> rather than deleted, because the gap list is the build order that was actually
> followed and the history is the evidence that it was. **Read §4's table first:
> the prose under each heading describes the problem as it stood on Nov 14, not
> today.**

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
| `.gitignore` | **present** | No secrets, no build output | Grouped and commented. Every `.env` variant ignored with `.env.example` re-admitted, a credential safety net (`*.pem`/`*.key`/`id_rsa*`), `__pycache__/` for the two Python scripts, logs, profiler output, editor and OS cruft. `git ls-files -i -c` returns empty and `git ls-files` shows zero credentials ✅ |
| `.env.example` | **present** | A reader configures without asking you | Documents `DEVVIT_SUBREDDIT` and states plainly that the project holds no secrets ✅ |
| `devvit.json` | **present** | The app contract | Matches the spec exactly; shape verified against `reddit/devvit-template-react` ✅ |
| `Makefile` | **dropped, with reason** | One obvious command per intent | npm scripts cover every intent (`dev`, `lint`, `typecheck`, `test`, `gen:verify`, `preview`, `results`). A Makefile here would be a thin alias layer over them ✅ |
| `.github/workflows/ci.yml` | **present** | A green badge that means something — and law 7, CI asserts the guarantee | Runs `typecheck`, `lint`, `test`, **and `gen:verify -- 200`** — the core guarantee, not just formatting ✅ |
| `docs/ARCHITECTURE.md` | **present** | How it works, with file references | Moved in from the workbook; `docs/spec/` carries the full build workbook and implementation notes ✅ |
| `docs/EVIDENCE.md` | **present** | Criteria → proof | Four judging criteria → what the app does → where to verify, plus `## Known gaps — documented not hidden` ✅ |
| `docs/RESULTS.md` | **present** | The measured outcome | Rendered from `evidence/generator-latest.json` by `npm run results` — no hand-typed figures ✅ |
| `docs/FEEDBACK.md` | **present** | Sponsors score it and almost nobody writes it | **12 issues** with an index table, each → its fix. The $200 ×5 Feedback Award is the reason this exists ✅ |
| `docs/RUN-GUIDE.md` | **partial** | Zero to running | `README.md §Install and run` + `docs/visual-qa.md` cover it between them |
| `docs/visual-qa.md` | **present** | Three-layer UI test plan | Genuinely good, and unusual to find. Layer 1 needs no Reddit account ✅ |
| `docs/DIAGRAMS.md` | **present** | Diagrams that render on GitHub with no build step | Indexes three generated diagrams, each light/dark, regenerable by `scripts/make-diagram.py` ✅ |
| `evidence/` | **present** | Raw machine artifacts the docs render from | `generator-latest.json` — 1,000 boards, `all_ok: true`, `failures: []`. `evidence/README.md` gives the regenerate command, a File→What-it-proves table, and five independent checks ✅ |
| `docs/screenshots/` | **present** | Poster, and the UI states the README claims | `poster.png`/`poster-dark.png`, solved and unsolved boards, plus the Devvit feedback capture ✅ |
| `scripts/verify-generator.ts` | **present** | The T-10 gate | Parallelised across workers, and now writes a committed receipt via `--evidence` ✅ |
| `scripts/preview-server.ts` | **present** | Zero-key path (law 2) — the whole game with no Reddit account | **Exemplary.** `npm run preview` on :5175, real generator/validator/solver behind in-memory stores |
| `scripts/generate-dashboard.ts` | **present** | Builds `dashboard.html` | Output is gitignored ✅. Lint clean — `npm run lint` exits 0 ✅ |
| `scripts/walkthrough.ts` | **present** | Prints a date's board and solution for local inspection | Defaults to the same pinned non-live date as `render-art.ts`, so a live day's answer cannot be rendered by accident ✅ |

---

## 3. What was verified, and how

Every line below is a command run against this tree on **Nov 14 2026**. It is kept
as the day-1 record. Three rows have since changed, and the current values are:

| Check | Nov 14 | Dec 7 | Command |
|---|---|---|---|
| **Lint** | ❌ 3 errors | ✅ **clean**, exits 0 | `npm run lint` |
| **Test suite** | ✅ 36/36 | ✅ **71/71** across 6 files, 6.4s | `npm test` |
| **Board uniqueness (full gate)** | ⚠️ not completed | ✅ **1000/1000**, `all_ok: true`, `failures: []`, 143/714/143 by tier | `npm run gen:verify -- 1000` |
| **Git** | ❌ not a repository | ✅ **33 commits**, Nov 14 → Dec 7, tagged `v1.0-submission` | `git rev-list --count HEAD` |

The day-1 table follows unchanged.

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

**All ten are closed.** This table is the current state; the prose under each
heading below is the day-1 diagnosis, kept because the ranking *was* the build
order and the history shows it was followed.

| # | Day-1 gap | Closed by |
|---|---|---|
| 1 | Not a git repository | 33 commits, Nov 14 → Dec 7, tagged `v1.0-submission` |
| 2 | No `docs/FEEDBACK.md` | 12 issues with an index table, each → its fix |
| 3 | No CI | `.github/workflows/ci.yml` — typecheck, lint, test **and `gen:verify -- 200`** |
| 4 | No `evidence/`, no `docs/RESULTS.md` | `evidence/generator-latest.json` (1000/1000) + `evidence/README.md`; `docs/RESULTS.md` rendered by `npm run results` |
| 5 | Lint is red | `npm run lint` exits 0 |
| 6 | Stray heapsnapshot, `.gitignore` misses it | Never entered history — `git log --all --diff-filter=A` finds no match. `*.heapsnapshot` ignored |
| 7 | Architecture docs outside the repo | `docs/ARCHITECTURE.md`, `docs/DIAGRAMS.md`, `docs/spec/` all in-tree |
| 8 | Preview harness in the client bundle | **Accepted and disclosed** — README "Known gaps", with the bundle verification. One of the two options this gap offered |
| 9 | Two spec'd tests never written | `tests/leaderboard.test.ts` written; T-10 covered by `gen:verify`, which CI now runs |
| 10 | Stale `tokens.css` fork in the parent folder | Outside the repo; one source of truth is `src/client/tokens.css` |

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

Current as of **Dec 7 2026**.

- [x] Typecheck clean
- [x] Lint clean — exits 0
- [x] Test suite passes — 71/71 across 6 files
- [x] Tests assert what their names claim
- [x] Board uniqueness verified independently (60/60)
- [x] Full 1,000-board gate recorded — `all_ok: true`, `failures: []`
- [x] Zero-key path works — `npm run preview`, no Reddit account
- [x] No secrets in the tree
- [x] No fabricated player data, verified against the shipped bundle
- [x] Server-authoritative verification, structurally enforced
- [x] Tap-only, no scroll traps
- [x] Git repository initialised — 33 commits, tagged
- [x] CI asserts the core guarantee — `gen:verify -- 200` on every push
- [x] Every README number traces to an artifact
- [x] `⚠️` present and diagnosed — README "Known gaps", two of them
- [x] No stray artifact in the tree
- [x] App uploaded (`switchback-daily` 0.0.3, private), demo post live in a public subreddit under 200 members (R6, R7)
- [ ] ⚠️ **Playtested on iOS *and* Android (R4)** — confirmed on one phone, in the Reddit app: install, render, tap cycle, route formation. The second platform is untested, and this is the one checklist line still open
- [ ] Demo video (optional, rule 39) — to be recorded on device
- [ ] Re-tag `v1.0-submission` at the final commit, or tag `v1.1-submission` — the tag currently sits 5 commits back at `bf8eb28`

---

## 7. The single highest-value thing to do next

**Day 1 (Nov 14) said:** `git init`, commit, and write `docs/FEEDBACK.md` in the same sitting — git first because it was the only item that got harder every hour (R11 asks you to show the project was built inside the submission window, and 4,285 lines of good work had no provenance and no undo), FEEDBACK second because it was the only gap with cash attached. **Both done.**

**Dec 7 says:** record the demo video, and submit.

Everything that can be built is built. The repo is clean, the gate has a receipt, the app is uploaded and the post is live and verified signed-out. What is left is not engineering:

1. **Record the video on device** (rule 39 — optional, but it is free marks and most entrants under-invest in it). Footage on the intended device beats a desktop capture.
2. **Submit the Devpost form**, with the repo link and the post permalink.
3. **Complete the feedback survey** (R10) from `docs/FEEDBACK.md` — $200 × 5, awarded to individuals.
4. **Move the tag** to the final commit so `v1.0-submission` means what it says.

The one honest open item is the second mobile platform (§6). It is disclosed rather than papered over, which is the right call — and it is the only line on the checklist that is not ticked.
