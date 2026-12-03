# Developer Platform feedback — Switchback build log

Project: Switchback, a daily transit-routing puzzle on Devvit Web 0.15.3,
built for the Game of the Day Hackathon (submission window Nov 11 – Dec 8,
2026). Everything below was hit first-hand during the build, on macOS
(darwin arm64, Node 26). Dated; each entry states the issue, the impact, the
workaround we shipped, and what would have prevented it.

Nine issues, grouped by where they bite:

| # | Where | One line |
|---|---|---|
| [1](#1-the-vite-plugin-drops-the-shared-css-chunk-from-one-entrypoints-html--the-post-ships-unstyled) | Build | A post can ship completely unstyled with a green build |
| [2](#2-the-client-context-object-is-undefined-outside-the-webview-host) | Client | `context` is undefined outside the webview host |
| [3](#3-journeys-is-documented-but-the-client-module-is-not-in-the-public-npm-surface) | Analytics | Journeys is documented ahead of its public npm surface |
| [4](#4-the-devvit-vite-plugin-rejects-every-command-except-vite-build) | Build | The plugin rejects every command except `vite build` |
| [5](#5-npm-11-blocks-esbuilds-postinstall-by-default) | Toolchain | npm 11 blocks esbuild's postinstall by default |
| [6](#6-the-only-documented-way-to-authenticate-also-scaffolds-a-new-project-over-you) | Onboarding | The only documented way to log in also scaffolds over you |
| [7](#7-devvitjson-schema-errors-print-the-regex-not-the-expected-form) | CLI | Schema errors print the regex, not the expected form |
| [8](#8-devvit-upload-rewrote-the-projects-licence) | CLI | `devvit upload` rewrote the project's licence |
| [9](#9-upload-warnings-describe-the-symptom-not-the-cause) | CLI | Warnings whose suggested action cannot resolve them |

**Issues 6 to 9 were all hit in a single hour**, on the day of our first
upload — the onboarding path and the first-upload path are where this platform
costs a new developer the most time.

---

## 1. The Vite plugin drops the shared CSS chunk from one entrypoint's HTML — the post ships unstyled

**Nov 14 2026 · `@devvit/start/vite` 0.15.3**

- **Issue.** With three `post.entrypoints` and CSS imported from the entry
  TSX, the plugin's per-entry HTML generation emitted a stylesheet link for
  the board entrypoint that contained only the layout chunk — the shared
  tokens chunk (`:root` variables) was attached to the leaderboard/archive
  pages and omitted from the board page. The page loaded, mounted, and
  computed default styles (`Times`, transparent backgrounds). A second
  wrinkle: two entrypoints (`default`, `game`) pointing at the same HTML
  file clobber each other's generated output.
- **Impact.** The post renders completely unstyled on the platform. Nothing
  errors — the build succeeds, the app mounts, the CSS file exists in
  `dist/` — it is only the generated `<link>` that is missing. This is
  exactly the "unstyled generic components" failure the hackathon brief
  penalises, and it would have shipped silently.
- **Workaround.** `cssCodeSplit: false` via the plugin's client environment
  options (one complete stylesheet linked by every page), plus one HTML file
  per entrypoint so no two entries write the same file. Both are in
  `vite.config.ts` / `devvit.json`, commented.
- **Suggestion.** Emit all of an entry's CSS chunk links into the generated
  HTML, and fail the build (or warn loudly) when an entrypoint HTML would
  link no stylesheet at all. A post that mounts unstyled is worse than a
  build that fails.

## 2. The client `context` object is undefined outside the webview host

**Nov 14 2026 · `@devvit/client` 0.15.3**

- **Issue.** `context` is `globalThis.devvit?.context` — a plain undefined
  read outside the Reddit host. Reading `context.userId` during render
  throws, which blank-mounts the whole view.
- **Impact.** Any component that touches identity crashes when the bundle
  runs in a plain browser — which makes local UI iteration (vite preview,
  static hosting, storybook-style harnesses) impossible without guards, and
  the failure is a blank screen rather than a console hint.
- **Workaround.** One guarded accessor (`safeContext()`) returning
  undefined-safe defaults; anonymous defaults keep the game playable (the
  logged-out path is a functional requirement anyway, FR-44).
- **Suggestion.** Export a documented "outside host" contract — either a
  context that resolves with all-undefined fields off-platform, or a
  `isHosted()` helper. Blank-mounting on a missing identity is the kind of
  crash a first-time developer can spend an hour on.

## 3. Journeys is documented but the client module is not in the public npm surface

**Nov 14 2026 · `@devvit/web` 0.15.3**

- **Issue.** The Journeys event model (App.Ready, Journey.Start/Progress/End,
  commitment-only firing, `journeyId` handling) is documented as
  `@devvit/analytics/client/reddit` — that package/subpath does not exist in
  the published 0.15.3 npm tree. Separately, telemetry is allowlist-gated
  and activates only after app review, while this hackathon explicitly asks
  entrants **not** to submit for publishing. Those two requirements cannot
  both be satisfied.
- **Impact.** We ship a telemetry façade with the correct call sites
  (commitment-triggered, no PII) that is a deliberate no-op until the module
  becomes available. Streaks and leaderboards deliberately run on our own
  Redis state so nothing user-visible depends on the events (by design).
- **Suggestion.** Either publish the analytics module surface for
  hackathon entrants or document clearly, in the getting-started docs, that
  Journeys emits nothing for unpublished apps — the current state reads as a
  working integration until you test receipts.
- **Update (Nov 18).** 0.15.4 now ships `@devvit/analytics` (client, server,
  and an undocumented test helper). Wiring is deferred until the pinned
  0.15.3 baseline is playtested on devices — a platform bump four days of
  build-time before the freeze is its own risk (fail-case 13).

## 4. The devvit Vite plugin rejects every command except `vite build`

**Nov 14 2026 · `@devvit/start/vite` 0.15.3**

- **Issue.** The plugin throws for any Vite invocation that is not
  `build`, including `vite` (dev server) and vitest runs that pick up
  `vite.config.ts`.
- **Impact.** The local loop must go through `devvit playtest` or a hand
  rolled static server; a `vite.config.ts` shared with vitest needs a
  separate config file (ours: `vitest.config.ts`).
- **Workaround.** Separate vitest config; `npm run preview` serves the built
  output with an in-memory API harness.
- **Suggestion.** Document the plugin's command contract at the top of the
  template README — a developer's first `vite dev` failing with a stack
  trace reads as breakage, not as a design decision.

## 5. npm 11 blocks esbuild's postinstall by default

**Nov 14 2026 · npm 11.19.1**

- **Issue.** Installing the pinned toolchain on npm ≥ 11 surfaces
  `npm warn install-scripts esbuild … postinstall` — the native binary is
  not fetched until the package is approved via `npm install-scripts
  approve`.
- **Impact.** First build on a fresh machine fails or falls back
  unexpectedly; the warning is easy to miss among install noise.
- **Workaround.** Approve the packages once per machine.
- **Suggestion.** Ship an `npm-scripts` approval note in the templates, or
  vendor the binary resolution so esbuild does not need a postinstall at all.

## 6. The only documented way to authenticate also scaffolds a new project over you

**Dec 3 2026 · `developers.reddit.com/new`, CLI 0.15.3**

![The template picker at developers.reddit.com/new: four web templates — React, Three.js, Vibe Coding and Bare — each one creating a new project folder. There is no option for "I already have an app".](screenshots/feedback-devvit-new.png)

- **Issue.** Every quickstart — the main one, Unity, GameMaker, Mod Tool —
  opens with "Go to developers.reddit.com/new and choose the *X* template."
  That page is also where a first-time developer authenticates: the wizard
  writes the token to `~/.devvit/token` as step one, then fetches a template,
  writes it to a new directory and runs `npm install`. The three actions are
  welded together. A developer who already has a project and simply needs a
  token lands on a template picker with no "I already have an app" door.
- **Impact.** We burned most of an hour on this on the day we uploaded, with
  five days left. The reasonable-looking move — pick the template closest to
  your stack — scaffolds a second, empty project beside three weeks of work.
  `npx devvit login` does exactly what is needed and nothing else, but it is
  documented in the FAQ rather than in any quickstart, so it is only findable
  if you already know it exists.
- **Workaround.** `npx devvit login`, then `npx devvit upload` from the
  existing project.
- **Suggestion.** Add a sentence to the quickstarts: *"Already have a project?
  Run `npx devvit login` instead."* Or give `/new` a fifth card — "Connect an
  existing project" — that authenticates and stops. The cost of the current
  design is highest for exactly the developers you least want to lose: the
  ones who already built something.

## 7. `devvit.json` schema errors print the regex, not the expected form

**Dec 3 2026 · CLI 0.15.3**

- **Issue.** `dev.subreddit` set to `"r/switchback_dev"` fails the upload with:

  ```
  Error: dev.subreddit does not match pattern "^[a-zA-Z0-9][a-zA-Z0-9_]*$"
  ```

  The value is wrong only because of the `r/` prefix — the form every Reddit
  surface displays, and the form the `devvit playtest r/sub` CLI argument
  itself accepts. The message gives a character class and leaves the developer
  to work out that the leading `r/` is what broke it.
- **Impact.** Minor in isolation; it lands at the worst moment, because the
  first thing it blocks is your first upload.
- **Workaround.** Drop the prefix: `"switchback_dev"`.
- **Suggestion.** Say what was expected rather than what was matched against —
  *"dev.subreddit should be the bare name, without the r/ prefix (got
  'r/switchback_dev', expected 'switchback_dev')"*. Better still, accept the
  prefix and strip it: the CLI already accepts `r/` in the same position.

## 8. `devvit upload` rewrote the project's licence

**Dec 3 2026 · CLI 0.15.3**

- **Issue.** The first `devvit upload` renamed the app (expected — our name was
  taken) and rewrote `package.json` to match. It also inserted
  `"license": "BSD-3-Clause"` into a project whose `LICENSE` file, README and
  compliance doc all say MIT. We did not ask for a licence, and did not have
  one in `package.json` for it to preserve.
- **Impact.** The repository then asserted two different licences in two
  places. We caught it in review; a submission that did not would have shipped
  a licence conflict into judging, and `BSD-3-Clause` is Devvit's own licence,
  so the provenance looks deliberate rather than accidental.
- **Workaround.** Set it back to `MIT` and keep it in the diff review.
- **Suggestion.** Never write a `license` field the developer did not set. If
  a value is genuinely required for packaging, default it to `UNLICENSED` or
  read the repository's `LICENSE` file — a licence is a legal statement, not a
  packaging default.

## 9. Upload warnings describe the symptom, not the cause

**Dec 3 2026 · CLI 0.15.3**

- **Issue.** A successful first upload ended with:

  ```
  Warning: We couldn't find the default playtest subreddit for switchback-daily,
  but one will be created during your next `devvit upload` or `devvit playtest`.
  Warning: We couldn't install your app to the new playtest subreddit, but you
  can still do so manually.
  ```

  Both warnings had one cause: `dev.subreddit` named a subreddit that did not
  exist, and an explicit value overrides the auto-generated playtest subreddit.
  Neither warning mentions `dev.subreddit`, so the stated remedy — run it again
  — would have reproduced the same two warnings indefinitely.
- **Impact.** A developer following the advice loops. The real fix (remove or
  correct `dev.subreddit`) is in the playtest documentation, two pages away
  from the message.
- **Suggestion.** Name the field: *"`dev.subreddit` is set to 'switchback_dev',
  which does not exist or you do not moderate. Remove it to use an
  auto-created playtest subreddit, or create that subreddit first."* A warning
  whose suggested action cannot resolve it is worse than no warning.
