# Switchback — timeline to submission

**Written:** Nov 15 2026 · **Supersedes** the build plan in `switchback-build-workbook.md §12`, which assumed a standing start.

| | |
|---|---|
| **Submission deadline** | Tue **Dec 8 2026, 6:00pm PT** |
| **In your timezone (PKT, UTC+5)** | **Wed Dec 9, 7:00 AM** |
| **Time remaining** | **23 days** |
| Judging period | Dec 9 (12:00am PT) → Dec 16 (6:00pm PT) |
| Winners announced | on or around Dec 17, 3:00pm PT |
| Freeze date (self-imposed) | **Sat Dec 5** — last 72h are verification only |

> The deadline is 7 AM local. Do not plan to submit on the morning of Dec 9 — treat **Tue Dec 8 daytime** as the real wall.

---

## Where you actually stand

The code is roughly two weeks ahead of the original plan. The engine, server, client, 36 passing tests and a zero-key preview server all exist and work. What's missing isn't code.

**You have never confirmed the game renders in a Reddit post.** That is the Stage-1 pass/fail gate — "the Project reasonably fits the theme and reasonably applies the required APIs/SDKs" — and 4,285 lines currently rest on it being fine. It probably is. But it is the one unknown that can invalidate everything else, and it has been sitting unchecked while features were added on top.

**And one resource is strictly calendar-bound: archive depth.** FR-41 requires the demo subreddit to show a populated archive of genuinely playable past boards on judging day, and FR-43 forbids fabricating it. Every day the daily cron isn't running is one board you can never get back. Start it Nov 15 → ~24 real boards by Dec 8. Start it Dec 1 → 8. A judge scrubbing through three weeks of real daily history sees a live game; eight days looks like a prototype.

Those two facts set the order of everything below.

---

## Phase 1 · Nov 15–17 (Sun–Tue) — prove it ships, start the clock

Nothing else matters until this is done. No new features in this phase.

| Day | Work | Done when |
|---|---|---|
| **Sun Nov 15** | `git init`, commit everything, add `*.heapsnapshot` to `.gitignore` and delete the stray one first. Fix the 3 lint errors. Create the demo subreddit — **public, under 200 members**. | `git log` shows a commit; `npm run lint` is clean |
| **Sun Nov 15** | `devvit upload`. Install into the demo subreddit. Create a post. | A real Reddit post renders your board |
| **Mon Nov 16** | Open that post on **desktop, a real iPhone and a real Android device**. Not simulators. Walk the scroll-trap checklist: wheel over every part of the board, swipe over it on both phones, confirm the feed scrolls past naturally. | Renders and plays on all three; feed scrolls |
| **Mon Nov 16** | Confirm the daily cron fires and creates tomorrow's post. **This is the archive clock — get it running today.** | Two consecutive days of auto-posted boards |
| **Tue Nov 17** | Fix whatever Phase 1 broke. Redeploy, confirm the cron survived it. | Cron still firing after a redeploy |

**If the post doesn't render inline on mobile, stop and fix that before anything else.** The fallback is in the workbook: expanded-mode-only with a strong first screen.

---

## Phase 2 · Nov 18–22 (Wed–Sun) — close the audit gaps

From `REPO-SPEC.md`. These are cheap, and they're what a reviewer notices.

| Day | Work |
|---|---|
| **Wed Nov 18** | `docs/FEEDBACK.md`, written from what you already hit: darwin-only native bindings, `devvit.yaml` removed in 0.15.0, the Journeys allowlist contradicting "do not publish", anything Phase 1 surfaced. Dated entries, issue → fix. **$200 × 5 is attached to this.** |
| **Wed Nov 18** | Complete the developer satisfaction survey while the friction is fresh. That's R10 closed. |
| **Thu Nov 19** | `.github/workflows/ci.yml`: typecheck, lint, test, **and `gen:verify 200`**. CI that asserts the actual guarantee, not formatting. |
| **Fri Nov 20** | Run `npm run gen:verify` (full 1,000) on the Mac. Make it write `evidence/generator-latest.json`. Render `docs/RESULTS.md` from that JSON with a script. Now the README's numbers have receipts. |
| **Sat Nov 21** | Lighthouse mobile on the inline view — needs **> 80**, interactive under 1s. This is where a heavy bundle bites; `Empty.js` is 230 KB in your current build and worth a look. |
| **Sun Nov 22** | `docs/ARCHITECTURE.md` + `docs/DIAGRAMS.md` moved into the repo from the workbook. Delete the stale `reddit tokens.css` in the parent folder. Write `leaderboard.test.ts`. |

---

## Phase 3 · Nov 23–Dec 4 (Mon–Fri) — make it worth winning

Now the 50% of the rubric that is pure craft. Budget generously here; this is where the prize is decided.

| Window | Work |
|---|---|
| **Nov 23–25** | **The train run.** It is the signature moment, the result card and the video's opening shot. Give it three days and make it genuinely good. |
| **Nov 26** | Result card: route, time, streak, rank, one next step. One end state, no stacked modals. |
| **Fri Nov 27** | **Post to r/Devvit Feedback Friday.** Real playtesters, real feedback, real leaderboard entries — and it builds the Devvit Helpers record ($500 × 6). Early enough to act on what comes back. |
| **Nov 28–30** | Visual identity pass against `tokens.css`. Measure contrast in light and dark. Deduction-chain replay. Archive and leaderboard screens, including their zero-states. |
| **Dec 1–3** | Logged-out path, old-reddit text fallback, the cold-start cue (test it on a real person who has never seen the game — if they hesitate, the cue is wrong). README final pass. |
| **Fri Dec 4** | **Second Feedback Friday post.** Show what changed from the first round — that follow-through is what the community playbook rewards, and it reads well to Reddit staff. |

---

## Phase 4 · Dec 5–8 — freeze, verify, submit

| Day | Work |
|---|---|
| **Sat Dec 5 — FREEZE** | No new features. Full T-01…T-44 pass. Fix only what the suite breaks on. |
| **Sun Dec 6** | Record the video. Under 60 seconds, multiple takes, **default path only — no flags**. The train run gets its 8 seconds. |
| **Mon Dec 7** | Pre-submission hardening (`switchback-implementation.md §9`): does the real engine fire rather than a stub? Does the signature beat work cold with no query string? Do the tests prove what their names claim? Any route reachable that shouldn't be? Tag `v1.0-submission`. |
| **Tue Dec 8** | Fill the Devpost fields: app listing link, demo post link, repo link. Submit **in the morning, your time** — hours of margin, not minutes. |

---

## The three dates that actually matter

1. **Nov 15 — the cron starts.** Archive depth is the one thing money and effort cannot buy back later.
2. **Nov 16 — it renders on a real phone.** Until then, everything is unverified.
3. **Dec 5 — freeze.** Submissions cannot be changed after the deadline, and one developer reported their hackathon subreddit soft-locked during judging. Assume nothing is fixable after you submit.

## What slips, if something must

Cut in this order: the deduction-chain replay, then the archive screen polish, then the second Feedback Friday. **Never cut:** the device playtest, the daily cron, the train run, the video, or the README.
