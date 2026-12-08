# Compliance — Reddit's Game of the Day Hackathon

**Sources, read Nov 18 2026; re-verified Dec 7 2026 (rule 92 pass):** the challenge page
(`redditgameofday2026.devpost.com`) and the Official Rules
(`redditgameofday2026.devpost.com/rules`, 102 numbered rules). The rules may
change at any time (rule 92) — **re-read the rules page before submitting**
and before the ambiguity window closes (rule 93: raise clarifications in
writing **before** the deadline).

Positioning: Switchback competes for **Best Daily Game ($15,000)**,
**Honorable Mentions ($1,000 × 10)**, the **Feedback Award ($200 × 5, individuals)**
and the **Devvit Helpers prize ($500 × 6, individuals)**. It is **not** a
Best Ported Daily Game candidate — that category requires owning the
original app/IP being ported, and Switchback is an original implementation
of a public puzzle genre.

Status key: ✅ done · 🔜 account-gated (needs `devvit login`/upload) · 📋
form/survey field · ⚠️ monitored.

---

## Project requirements

| Rule | Requirement | Status | Evidence |
|---|---|---|---|
| 27 | "Create a new daily game for the users of Reddit using our Developer Platform" | ✅ | Daily deterministic board + scheduler-published post (`devvit.json` → `scheduler.tasks`) |
| 28 | Use Devvit Web | ✅ | `@devvit/web` 0.15.3, React client, Hono server |
| 29 | Use Interactive Posts | ✅ | `post.entrypoints` (4 entries), `default` inline-playable |
| 30 | "Daily Game" = bite-sized daily loop, variety, replayability, integrated into Reddit | ✅ | One board/day, three tiers, streaks, archive, leaderboard, comment/follow prompts |
| 31 | Bonus: Reddit-native features (journeys, flair, comments, snoovatars, streaks) | ✅ partial | comments ✓, streaks ✓, journeys instrumented (façade); flair deferred (needs a new `asUser` scope — decision D-011); snoovatars considered (context exposes `snoovatar` — leaderboard avatars are a one-hour add if wanted) |
| 32 | Must install, run consistently, function as depicted | ✅ | preview harness + visual QA receipts offline; **on-device pass Dec 7** — installed from the App Directory, post renders, tap cycle and route formation confirmed on a phone |
| 33 | Must run on the intended platform | ✅ | verified Dec 7 on desktop web (signed out and in) and in the Reddit mobile app, scrolled to in a feed — inline post renders, the feed still scrolls over it, taps place track |
| 34 | Newly created or significantly updated after Nov 11; explain significant updates | ✅ | git history starts Nov 14 (5+ commits), `CHANGELOG.md` is the dated explanation, `docs/records/` carries the full planning/review trail |
| 35 | Projects that won previous Reddit hackathons ineligible | ✅ | new project, no prior wins |
| 36 | Third-party SDKs/APIs authorised under their terms | ✅ | runtime deps only: `@devvit/*` (BSD-3), hono (MIT), react (MIT); no third-party assets or data |

## Submission requirements

| Rule | Requirement | Status | Evidence / next step |
|---|---|---|---|
| 38 | Text description explaining features and functionality | ✅ drafted | [`docs/SUBMISSION.md` §Devpost description](./SUBMISSION.md#devpost-description-draft-rule-38) — kept consistent with the README (fail-case: one source of truth) |
| 39 | Optional video ≤ 60s, footage on the intended device, hosted on YouTube/Vimeo/Facebook Video/Youku | ⚠️ partial | Recorded, 16.5s, well inside the limit — `scripts/record-demo.ts` drives the real bundle at a 390×844 touch viewport. **Gap: it is the local preview server, not Reddit**, so it does not show the game on the device it was built for. The demo post is the platform evidence; the video is supporting material and is labelled as preview footage wherever it is used. Upload to YouTube pending |
| 40 | Unique app link (`developers.reddit.com/apps/{name}`) | ✅ | live at `developers.reddit.com/apps/switchback-daily` (first upload Dec 3; v0.0.4 installed on r/switchback_daily Dec 8) |
| 41 | Detailed root README describing the game and how to play | ✅ | `README.md` (non-developer audience, how-to-play, limitations) |
| 42 | Demo post link: test subreddit + post running the game; subreddit **public** (< 200 members) or install `devvit-dev-bot` | ✅ | live: [r/switchback_daily](https://www.reddit.com/r/switchback_daily/) is **public**, under 200 members, app installed, [the 2026-12-07 post](https://www.reddit.com/r/switchback_daily/comments/1yex677/switchback_20261207/) verified rendering signed-out |
| 43 | Optional public code repository | ✅ | [github.com/0xv3nm09/switchback](https://github.com/0xv3nm09/switchback) — **public** Dec 8, MIT at root, CI green, About description/topics/homepage set |
| 44 | Developer satisfaction survey | 📋 | during the Feedback Period; material already written in [`docs/FEEDBACK.md`](./FEEDBACK.md) |
| 45 | Only materials you own or are licensed to use | ✅ | public puzzle genre, zero third-party assets, MIT licence |
| 46 | Original work; no IP violations; no malicious code | ✅ | engine written from public algorithm descriptions; dependency + secret scans clean |
| 47 | Third-party technical assistance stays your work product | ✅ | AI used as a tool; the engine is deterministic TypeScript with no model in the loop (which is also why there is no model card) |
| 48 | Multiple submissions must be substantially different | ✅ | single submission |
| 49 | Test post in a public subreddit < 200 members; project free and unrestricted for Sponsor/Judges until judging ends (Dec 16) | ✅ design | free, no paywall, no ads; judge access is the demo post itself |
| 51 | All materials in English | ✅ | everything is English |

## Challenge-page requirements beyond the numbered rules

| Item | Status | Notes |
|---|---|---|
| "AI shouldn't be obvious the moment we open your app" | ✅ | no AI in the loop; the brief's anti-AI-slop list (generic components, unstyled) is exactly what the transit design system and 44 FRs guard against |
| Fits the viewport · unique identity · accessible | ✅ | FR-03 inline fit; transit-diagram identity (not on-the-nose Reddit theming — the page explicitly says Reddit-y ≠ Snoo/karma aesthetics); FR-16 colour-free legibility, aria-live, reduced-motion, 44px targets |
| Not on the "don't want" list (space shooters, clones, simple platformers, collaborative storytelling, trivia) | ✅ | daily routing puzzle with solver-verified uniqueness and a hint that teaches |
| Standout six points (onboarding, visual craft, calibrated content, focused start, clear end states, journey instrumentation) | ✅ | contextual cue (FR-40), tokens contrast, solver-graded tiers, uncluttered S-01, one end state + streak/archive/comment loops, telemetry façade |
| Recommended: Devvit Journeys | ⚠️ documented | instrumented façade; allowlist-gated until review and the module shipped in 0.15.4 — see README "Known gaps" |

## Dates, calendar-bound items, and money

- Submission window: **Nov 11, 12:00pm PT → Dec 8, 6:00pm PT** (Dec 9, 7:00am PKT).
- Feedback Period = the same window; **Judging Dec 9 → Dec 16, 6:00pm PT**; winners ~Dec 17.
- The **demo subreddit must stay free and unrestricted until judging ends** (rule 49) — do not delete or lock it after Dec 8.
- **No submission changes after Dec 8** (rule 55) — only removals of infringing/personal material are permitted; the submission must remain substantively the same.
- Rule 69: one prize per project. Rules 74–76: affidavits within 10 business days; **W-8BEN** for non-US winners; prizes paid to individuals (Feedback/Helper) or the team representative.
- Rule 92/93: re-read the rules before submitting; ambiguities go through a written clarification request **before the deadline**.

## Devvit Rules (the Polish criterion's compliance factor)

The hackathon rules require compliance with "Reddit's Developer Terms,
Developer Documentation, and Devvit Rules" (rule 21). `developers.reddit.com/rules`
returned 404 on Nov 18 — there is no single indexed Devvit Rules page; the
operative requirements are spread across the developer docs and the
r/Devvit announcements ("basic devvit rules still apply"). What we code
against is recorded in-repo:

- Inline-compliance (tap-only, no scroll traps, fits the viewport) — FR-02/03 + the T-02 checklist in [`docs/visual-qa.md`](./visual-qa.md).
- App identity and accessibility — the transit design system, colour-free legibility, aria-live, reduced-motion.
- No spam mechanics — comment/follow are opt-in and idempotent; nothing posts on the player's behalf without a tap.
- Platform friction and findings — [`docs/FEEDBACK.md`](./FEEDBACK.md).

**Action before submitting (rule 21 / Polish criterion):** locate the current
Devvit Rules text (r/Devvit, the developer docs, or support) and diff it
against this file; flag anything new in SUBMISSION.md.

---

## Rule-92 re-check — Dec 7 2026

Re-fetched the Official Rules and diffed against this file. Verdict: **no
material change** — deadline (Dec 8, 6:00pm PT), judging window (Dec 9–16),
winners (~Dec 17), video rule (<1 min; YouTube/Vimeo/Facebook Video/Youku),
prize amounts and counts, the four judging criteria, free-access-until-
judging-ends, and no-changes-after-the-period are all unchanged.

Two wording deltas found and corrected above:
1. The private-subreddit fallback app is now named **`devvit-dev-bot`**
   (auto-admin-join) — earlier references to `dr-admin-approve` corrected.
2. The Official Rules document contains **no rule prohibiting publishing** —
   the wait-to-publish guidance lives on the challenge page only ("we would
   prefer that you wait…"). Switchback is uploaded but unpublished either
   way, so no action.
