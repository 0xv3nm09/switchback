# Visual QA — how to test the UI and game visuals

Three layers, cheapest first. Everything here runs without a Reddit account
except the last layer, which needs one.

---

## 1. Local preview — the whole game, no Reddit

```
npm run preview
```

Builds the client and serves it on **http://localhost:5175** with the real
game logic behind in-memory stores: the actual generator produces the boards,
the actual validators decide solves, the actual deductive solver answers
hints and chains. Streaks use the same pure bit-walk as production. Redis
and Reddit identity are replaced by a preview user.

Seeded UI states (each carries a visible **PREVIEW** chip so nobody mistakes
a harness for real play):

| URL | Shows |
|---|---|
| `/` | The inline first screen — playable immediately, zero reading (FR-40) |
| `/board.html?preview=1&mode=expanded` | The expanded home page: hero, record badges, navigation cards |
| `…&state=midplay` | Half-played board — under / satisfied / over counts, X marks |
| `…&state=wrong` | Full board with a corrupted route → commit → the DR-02 offending-lines response |
| `…&state=solved` | The true solution seeded → commit gate enabled, one tap from the train |
| `…&state=result` | Auto-commits → train run → result card on the recorded path (rank, streak) |
| `/leaderboard.html?preview=1` | Leaderboard zero-state, then your local solves |
| `/leaderboard.html?preview=1&sample=1` | Populated view — sample rows are labelled **Preview Bots** (FR-43: never shipped as real) |
| `/archive.html?preview=1` | Archive grid + pips; tap a day to play it in archive mode |
| any + `&anon=1` | The logged-out visitor flow (FR-44) |

Theme: cycles auto → light → dark with the **Theme** toggle on the cockpit,
or force with `document.documentElement.dataset.sbTheme = 'light'`.

**Per-state eyeball checklist:** counts distinguishable without colour (shape
+ weight, greyscale-safe) · tap targets ≥ 44px · givens flash but never
change · commit disabled with a reason until every square is decided ·
wrong commit names the offence and clears nothing · train runs the route on
the default path with no flags · result card shows exactly one next step ·
reduced-motion honoured (`Emulate CSS media feature prefers-reduced-motion`
in devtools) · light and dark both read cleanly.

## 2. Automated logic tests

```
npm run typecheck && npm run lint && npm test
```

36 tests cover the visual logic: route verdicts, count states, tap-cycle
compatibility, streak UTC boundaries, hint phrasing. UI states themselves are
eyeballed via §1 — the presets make each one a single URL.

## 3. On-device — the Stage-1 platform gate

`npm run preview` cannot see the Reddit shell. The workbook's T-01…T-04 need
real devices:

```
devvit login
devvit playtest r/<your_dev_subreddit>
```

Then, per the workbook (§13):

- **T-01** — post renders inline on desktop web, iOS app, Android app.
- **T-02 — the scroll-trap checklist**: mouse-wheel over every part of the
  inline app; swipe over it on iOS and Android; the feed must move naturally;
  grep CSS for `touch-action: none` / `overscroll-behavior: none` (there are
  none — the board is `touch-action: auto` on purpose); confirm no
  `preventDefault` on wheel/touchmove anywhere in `src/client`.
- **T-03** — at the narrowest supported width, board, counts, cue and
  controls are all visible with no internal scrolling (verify with devtools
  device emulation at 320–390px too).
- **T-04** — Lighthouse mobile > 80 on the inline view; interactive under 1s.

Also eyeball on device: the expanded-mode entry (`Full board` → home page),
leaderboard/archive entrypoints, and the train run at real refresh rates.

**Bitfield round-trip (v4.2 audit, issue 3):** the streak store now decodes
raw bytes (`getBuffer` + pure `parseBits`), which removes the encoding
assumption by construction — but prove it once against real Redis during
playtest: set 10 consecutive solved days for a test user (solve ten seeded
practice/archive dates), then read the streak back and assert **10**.

---

**Notes**

- The preview harness is param-gated and labelled; real players on Reddit
  never enter it, and the shipped server never sets `previewMarks` (FR-43).
- `?preview=1&mode=expanded` also works against `dist/client` served by any
  static server, but the API mocks need `npm run preview` for board data.
- Full visual regression = screenshot each preset URL before and after a
  change and compare. The state list above is the canonical set.
