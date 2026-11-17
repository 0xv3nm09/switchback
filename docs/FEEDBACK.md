# Developer Platform feedback — Switchback build log

Project: Switchback, a daily transit-routing puzzle on Devvit Web 0.15.3,
built for the Game of the Day Hackathon (submission window Nov 11 – Dec 8,
2026). Everything below was hit first-hand during the build, on macOS
(darwin arm64, Node 26). Dated; each entry states the issue, the impact, the
workaround we shipped, and what would have prevented it.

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
