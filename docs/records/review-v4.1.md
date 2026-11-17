# Switchback — review

**Version:** v4.1 · **Date:** Nov 17 2026 · **Reviewed:** `switchback/` @ `4887e3f`
**Previous:** `REPO-SPEC.md` v1.2 (Nov 14 audit) · `switchback-timeline.md` v2.1 (Nov 15)
**Deadline:** Dec 8 2026 6:00pm PT = **Wed Dec 9, 7:00 AM PKT** · **21 days remaining**

---

## Verdict

**The code is in excellent shape. The calendar is not.**

You closed 8 of the 10 audit gaps in 27 minutes on Nov 14 — three commits between 18:09 and 18:36. Everything I asked for in the repo is there, and some of it is better than what I specified.

**Then nothing happened for three days.** The newest non-build file in the tree is dated Nov 14 13:36. Nov 15, 16 and 17 produced no changes. Phase 1 of the timeline — the entire *prove it ships and start the clock* phase — has not started.

That matters more than any code finding below, for one reason: archive depth is the only resource on this project that cannot be recovered. Three boards are gone permanently.

---

## What landed, verified by running it

| Check | Result |
|---|---|
| **Typecheck** | ✅ clean |
| **Lint** | ✅ **clean** — the 3 unused-var errors are fixed |
| **Test suite** | ✅ **46/46 pass** (was 36) on fresh Linux deps, 7.4s |
| **Git** | ✅ initialised, 3 commits, clean working tree, specific commit subjects |
| **Stray file** | ✅ heapsnapshot deleted, `*.heapsnapshot` in `.gitignore` before the first commit — so it never entered history |
| **1,000-board gate** | ✅ **1000/1000, zero failures.** `evidence/generator-latest.json`, 1083s across 7 workers, p50 55ms / p95 6541ms |
| **Receipt is genuine** | ✅ tier split 143 easy / 714 medium / 143 hard sums to 1000 and matches the Mon/Sat cadence over 1000 days exactly — internally consistent, not fabricated |
| **Law 1 (no hand-typed numbers)** | ✅ `scripts/render-results.ts` exists; `docs/RESULTS.md` is rendered from the JSON |
| **CI asserts the guarantee** | ✅ typecheck + lint + test + `gen:verify 200`, and uploads `generator-ci.json` as an artifact. This is the law-7 bar, cleared properly |
| **`docs/FEEDBACK.md`** | ✅ 5 substantive dated entries, each issue → impact → workaround → suggestion |
| **`docs/ARCHITECTURE.md`** | ✅ present, 6.9 KB |
| **`REPO-SPEC.md`** | ✅ committed into the repo |

### Better than specified

- **`leaderboard-logic.ts` extracted as pure functions** so rank, cap and upsert are testable without Redis. The 10 new tests cover precisely the untested surface I flagged: ascending order, 1-based rank, ties keeping insertion order, the cap sorting *before* evicting, and — the one that matters — **`upsertKeepFirst` proving a replay never overwrites your first time**. That closes fail-case 9 (leaderboard gaming) with a test rather than a comment.
- **`FEEDBACK.md` entry 1 caught a bug in my spec.** My `devvit.json` had `default` and `game` both pointing at `board.html`; you found that two entrypoints sharing one HTML file clobber each other's generated output, *and* that the Vite plugin dropped the shared CSS chunk so the post would have shipped completely unstyled with no error anywhere. That is exactly the "unstyled generic components" failure the brief penalises, it would have shipped silently, and you caught it before it mattered. Good catch.

### Still open from the audit

| Gap | Status |
|---|---|
| `docs/DIAGRAMS.md` | missing — the three validated Mermaid diagrams are still only in the workbook, outside the repo |
| `Makefile` | missing — npm scripts cover it; drop it with a stated reason in `REPO-SPEC.md` §2 and close the row |
| `v1.0-submission` tag | not yet — correct, that's a Dec 7 task |

---

## New finding: Devvit 0.15.4 shipped on Nov 16, and it changes the Journeys decision

Your `FEEDBACK.md` entry 3 says `@devvit/analytics/client/reddit` "does not exist in the published 0.15.3 npm tree". **That was accurate on Nov 14. It is no longer true.**

I checked the registry directly:

- **`devvit`, `@devvit/web`, `@devvit/start`, `@devvit/analytics` are all at `0.15.4`**, published **Nov 16 2026 16:43 UTC**.
- `@devvit/analytics@0.15.4` exports exactly the subpaths the docs describe: `./client/reddit`, `./server/reddit`, `./shared/reddit` — **plus `./server/reddit/test`**, a test helper that wasn't in the documentation.

So the real Journeys client now exists. That's a decision, and it cuts both ways:

**For bumping:** the brief names Journeys instrumentation as a standout feature ("Add eventing to your game with Devvit Journeys to reliably track users through game loops"). Right now FR-29 is satisfied by a deliberate no-op façade. With 0.15.4 it could be a real integration, with a test helper to prove it fires. You are 21 days out with a clean suite and working CI — this is the safest moment such a bump will ever have.

**Against:** fail-case 13 in the workbook says pin and don't bump mid-build, and that advice exists for good reason. A minor bump across four packages can move the Vite plugin, the server runtime and the entrypoint generation all at once — and entry 1 in your own feedback log is proof that the entrypoint/CSS generation is exactly where this toolchain is fragile.

**My read: bump, but do it as its own commit, immediately after Phase 1 is done, and not one day later.** Sequence it as: get the app uploaded and a post rendering on 0.15.3 first, so you have a known-good baseline on the platform. Then bump, re-run the suite, re-check the post on real devices, and keep the commit isolated so it can be reverted in one command. If the post breaks and you can't fix it inside a day, revert and keep the façade — the honest README note you already have is a perfectly respectable answer.

**Either way, `FEEDBACK.md` entry 3 needs updating.** Sponsors read that file, and a claim that a package doesn't exist when it shipped two days later is the kind of staleness that costs credibility. Rewriting it as "missing in 0.15.3 on Nov 14 → published in 0.15.4 on Nov 16, two days later" makes the entry *stronger*: it shows you tracked the platform rather than guessed.

### Minor

`FEEDBACK.md` says the build ran on "Node 26", while `package.json` declares `engines.node: ">=22"` and CI pins `node-version: 22`. If you're genuinely on 26 locally, CI isn't testing what you build on. Pick one and align the three.

---

## Gap list, re-ranked for the next 21 days

### 1. Phase 1 has not started — and it's now the whole risk on the project
Still not done, three days on: `devvit upload`, the demo subreddit (public, under 200 members), a live post, **the daily cron running**, and a playtest on a real iPhone and a real Android.

4,566 lines, 46 passing tests and a verified content engine still rest on the assumption that the game renders in a Reddit post. That is the Stage-1 pass/fail gate. Everything in the repo is currently unverified against the only surface that gets judged.

And the archive clock has been running without you. Start the cron tomorrow and you have 21 boards by Dec 8, not the 24 the timeline assumed. Every further day costs one more.

### 2. The 0.15.4 / Journeys decision
See above. Sequenced *after* a known-good baseline, not before.

### 3. `FEEDBACK.md` entry 3 is stale
Ten minutes. Do it when you make the 0.15.4 decision, either way.

### 4. `docs/DIAGRAMS.md`
Move the three validated Mermaid diagrams in from the workbook. They render on GitHub with no build step.

### 5. Node version inconsistency
Align `engines`, CI and your actual local version.

---

## The single highest-value thing to do next

**Upload the app and get a post rendering on a real phone — tomorrow, before anything else.**

Not the 0.15.4 bump, not the diagrams, not the stale feedback entry. Those are all safe to do later and none of them changes what you learn. Uploading does two irreversible things at once: it either confirms or destroys the assumption the whole build rests on, and it starts the archive clock that has already cost you three boards.

If the post renders and plays on iOS and Android, you are in a genuinely strong position with 21 days left. If it doesn't, you want to know that tomorrow and not in December.
