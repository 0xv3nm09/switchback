# Submission runbook — the account-gated sequence, in order

The repo side is complete; this file tracks the account-gated surface that
actually gets judged.
**Archive depth is the one resource that cannot be recovered — the earlier
the cron runs, the more real history judging day shows (FR-41, FR-43).**

**Status Dec 7, VERIFIED PUBLIC from outside (agent probe, signed-out
browser):**

| Link | Status |
|---|---|
| App listing — [developers.reddit.com/apps/switchback-daily](https://developers.reddit.com/apps/switchback-daily) | ✅ live, v0.0.4 (uploaded, private — publishing deliberately not requested) |
| Demo subreddit — [reddit.com/r/switchback_daily](https://www.reddit.com/r/switchback_daily/) | ✅ **Public** (sidebar confirms), created Dec 7, under 200 members |
| Today's post — [Switchback — 2026-12-07](https://www.reddit.com/r/switchback_daily/comments/1yex677/switchback_20261207/) | ✅ live, board playable inline signed-out (probe screenshot held) |
| Repository — [github.com/0xv3nm09/switchback](https://github.com/0xv3nm09/switchback) | ✅ public since Dec 7 (optional rule-43 link) |

The old Devvit-created playtest sub (`switchback_daily_dev2`) remains
private and is irrelevant — the demo surface is `r/switchback_daily`.
Rules 32/33 (installs, runs on intended platform) closed by the on-device
pass. Video recorded (0:58, real phone gameplay) and the Devpost form submitted Dec 8. Remaining: the feedback survey.

---

## Phase 1 — prove it ships (do first, ~1 hour + devices)

1. `npm install -g devvit@0.15.3` then `devvit login`.
2. Create the test subreddit `r/switchback_dev` — **public, under 200
   members** (rule 42). Alternative if a private subreddit is preferred:
   install the `devvit-dev-bot` app (auto-admin-join) so judges can reach a
   private test subreddit.
3. `devvit playtest r/switchback_dev` — then open the post on **desktop,
   iOS, Android** and run the T-01/T-02 checklist
   ([`docs/visual-qa.md`](./visual-qa.md) §3): post renders inline
   everywhere; feed scrolls naturally over it; nothing traps the wheel or
   the swipe.
4. **Bitfield round-trip** (v4.2 audit issue 3, step 1): solve seeded dates
   across 10 consecutive days for a test user, read the streak back, assert
   **10**.
5. Gate: if the post renders everywhere → continue. If not, this is the
   Stage-1 stop-everything moment (timeline v2.1, Phase 1).

## Phase 2 — start the clock (~30 minutes)

6. `devvit upload` — ships a private version. **Do NOT submit for
   publishing** (rule: "wait until after the hackathon concludes to publish").
7. ~~Capture the app listing link~~ — DONE Dec 3: `developers.reddit.com/apps/switchback-daily` (rule 40 ✅).
8. Trigger the first post: app-install trigger or the moderator menu item
   ("Switchback: publish today's board"). Confirm the cron at 13:07 UTC
   creates tomorrow's post, and that it **survives a redeploy** (fail-case 5).
9. From here on, archive depth accrues daily — check the post is live once
   a day (the moderator menu item is the manual backstop).

## Phase 3 — the Devpost form (fields in submission order)

| Field | What goes in |
|---|---|
| App listing link | the URL from step 7 |
| Demo post link | the daily post permalink in `r/switchback_dev` |
| Text description | the draft below (rule 38) — keep it consistent with the README |
| Video (optional) | workbook §14 script, ≤ 60s, phone + desktop footage, **hosted on YouTube or Vimeo** (rule 39), default path only, no flags |
| Code repository (optional) | **PUBLIC since Dec 7**: `github.com/0xv3nm09/switchback` — the link may now be added to the Devpost form (rule 43). Secrets-scanned and personal-info-scanned before flipping |
| Testing instructions | "Open the demo post — the board is playable inline. Tap squares to lay track; commit when every square is decided. Expanded view = home page + leaderboard + archive." |

10. Complete the **developer satisfaction survey** during the Feedback
    Period — the material is [`docs/FEEDBACK.md`](./FEEDBACK.md) (rule 44).
11. Engage in r/Devvit / the Devvit Discord during the submission period if
    aiming at the **Devvit Helpers** prize (rule 25).

## Phase 4 — verification and submission

12. **Dec 5 — freeze.** No new features. Full T-01…T-44 pass.
13. **Dec 6 — video.** Multiple takes. The train run gets its 8 seconds.
14. **Dec 7 — README final, Devpost fields final, tag `v1.0-submission`.**
    Re-read the rules page (rule 92) and diff against
    [`docs/COMPLIANCE.md`](./COMPLIANCE.md).
15. **Dec 8 daytime (your time)** — submit with hours to spare. The wall is
    Dec 9, 7:00am PKT.
16. After Dec 8: leave the subreddit free and open until judging ends
    (rule 49); no submission edits (rule 55).

---

## Devpost description draft (rule 38)

> **Switchback — a daily transit-routing puzzle, playable inside the post.**
>
> Every day, one new puzzle for everyone on Reddit. A grid, two terminals,
> and a number beside every row and column: lay one continuous line of
> track from the entrance to the exit that satisfies every count. Squares
> cycle with a tap; counts fill in as you satisfy them; a wrong route is
> never punished — the offending lines are named and nothing is cleared.
>
> Every board has exactly one solution, proven by a solver before it is
> published, and is reachable by pure deduction — the hint names the next
> decidable constraint and why it is decidable, instead of spoiling the
> move. Commit a correct route and the line settles into finished track
> while a train runs it from end to end.
>
> Your solve is timed server-side, ranked against the day, and builds a
> streak. Past boards stay playable in the archive; a flawless solve (no
> hints, no wrong commits) earns its own badge; the result copies as
> spoiler-free text art for the comments.
>
> Built on Devvit Web with Interactive Posts; plays inline in the feed on
> iOS, Android and web, with no reading required to start.

## Ambiguity clarification template (rule 93)

> Subject: Clarification request — Game of the Day Hackathon
> Entrant: <name> · Submission: Switchback
> Question: <the ambiguity, stated precisely, with the rule number>
> Requested by: <date> (before the Dec 8 deadline per rule 93)

Candidates worth raising if they matter at submission time: (a) whether the
demo subreddit may use `devvit-dev-bot` while remaining private (rule 42
offers both paths, but judges' access behaviour is worth confirming); (b)
whether the app listing must be *publicly visible* or merely exist at the
URL, given rule 12's wait-to-publish guidance.
