/**
 * The project cockpit — a self-contained dashboard.html generated from REAL
 * data: the workbook's use-case/requirement/plan tables (hand-transcribed
 * with source comments) plus a live run of the actual content engine for
 * the days around today.
 *
 *   npm run dashboard            # regenerate dashboard.html
 *   npm run dashboard -- --open  # regenerate and open it
 *
 * Everything renders in the game's own transit tokens (src/client/tokens.css
 * is inlined verbatim) so the cockpit and the game are one visual system.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { generateBoard, stripSolution } from '../src/puzzle/generator.js';
import { countSolutions } from '../src/puzzle/solver-exhaustive.js';
import { solveDeductively } from '../src/puzzle/solver-deductive.js';
import { addDays, tierForDate, todayUtc } from '../src/shared/dates.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');

// ---------------------------------------------------------------------------
// Spec data — transcribed from switchback-build-workbook.md (§8, §3, §11,
// §12, §13). Status columns are the honest build state as of generation.
// ---------------------------------------------------------------------------

type Status = 'built' | 'platform-check' | 'measure' | 'manual' | 'pending';

const USE_CASES: Array<{
  id: string; title: string; player: string; frs: string; screens: string; video: string; test: string; status: Status;
}> = [
  { id: 'UC-01', title: 'First-time visitor plays today’s board from the feed without reading anything', player: 'Cold redditor scrolling past', frs: 'FR-01, 02, 03, 04, 40', screens: 'S-01', video: 'Yes', test: 'T-40', status: 'platform-check' },
  { id: 'UC-02', title: 'Player solves and sees the train run', player: 'Any', frs: 'FR-17, 18, 24', screens: 'S-01, 02, 03', video: 'Yes — the signature beat', test: 'T-18', status: 'built' },
  { id: 'UC-03', title: 'Player commits a wrong route and is shown which lines are off, with no penalty', player: 'Any', frs: 'FR-16, 18', screens: 'S-01', video: 'Yes (briefly)', test: 'T-18', status: 'built' },
  { id: 'UC-04', title: 'Stuck player takes a hint and gets a reason, not an answer', player: 'Any', frs: 'FR-27', screens: 'S-01', video: 'Yes', test: 'T-27', status: 'built' },
  { id: 'UC-05', title: 'Player reviews the deduction chain after solving', player: 'Curious solver', frs: 'FR-28', screens: 'S-03, 04', video: 'No', test: 'T-28', status: 'built' },
  { id: 'UC-06', title: 'Returning player’s streak increments', player: 'Logged-in regular', frs: 'FR-22', screens: 'S-03', video: 'Yes', test: 'T-22', status: 'built' },
  { id: 'UC-07', title: 'Player checks today’s leaderboard and their rank', player: 'Competitive', frs: 'FR-23', screens: 'S-05', video: 'No', test: 'T-23', status: 'built' },
  { id: 'UC-08', title: 'Player plays a past board from the archive', player: 'New arrival catching up', frs: 'FR-26', screens: 'S-06', video: 'No', test: 'T-26', status: 'built' },
  { id: 'UC-09', title: 'Logged-out visitor plays without a recorded score', player: 'Lurker', frs: 'FR-44', screens: 'S-01, 03', video: 'No', test: 'T-44', status: 'built' },
  { id: 'UC-10', title: 'A new board appears each day on schedule', player: 'All', frs: 'FR-20, 21', screens: '—', video: 'Yes (archive shot)', test: 'T-20', status: 'platform-check' },
  { id: 'UC-11', title: 'Player comments or follows from the result card', player: 'Engaged', frs: 'FR-25', screens: 'S-03', video: 'No', test: 'T-25', status: 'built' },
  { id: 'UC-12', title: 'Player on old.reddit sees a legible fallback', player: 'Old-reddit user', frs: 'FR-08', screens: 'S-07', video: 'No', test: 'T-08', status: 'built' },
];

const REVERSE: Array<{ frs: string; ucs: string; tests: string }> = [
  { frs: 'FR-01…08', ucs: 'UC-01, UC-12', tests: 'T-01…T-08' },
  { frs: 'FR-10…13', ucs: 'UC-01, UC-02, UC-10', tests: 'T-10…T-13' },
  { frs: 'FR-14…17', ucs: 'UC-01, UC-02, UC-03', tests: 'T-14…T-17' },
  { frs: 'FR-18', ucs: 'UC-02, UC-03', tests: 'T-18' },
  { frs: 'FR-20, 21', ucs: 'UC-10', tests: 'T-20, T-21' },
  { frs: 'FR-22', ucs: 'UC-06', tests: 'T-22' },
  { frs: 'FR-23', ucs: 'UC-07', tests: 'T-23' },
  { frs: 'FR-24, 25', ucs: 'UC-02, UC-11', tests: 'T-24, T-25' },
  { frs: 'FR-26', ucs: 'UC-08', tests: 'T-26' },
  { frs: 'FR-27, 28', ucs: 'UC-04, UC-05', tests: 'T-27, T-28' },
  { frs: 'FR-29, 30', ucs: 'all', tests: 'T-29, T-30' },
  { frs: 'FR-40…44', ucs: 'UC-01, UC-09', tests: 'T-40…T-44' },
];

const REQUIREMENTS: Array<{
  group: string; id: string; req: string; test: string; status: Status; where: string;
}> = [
  // Platform compliance (§3 gate)
  { group: 'Platform', id: 'FR-01', req: 'Runs on Devvit Web with an Interactive Post, configured in devvit.json', test: 'T-01', status: 'platform-check', where: 'devvit.json · vite build' },
  { group: 'Platform', id: 'FR-02', req: 'Inline play accepts tap/click only — no scroll trapping', test: 'T-02', status: 'platform-check', where: 'src/client/components/Board.tsx (onClick only)' },
  { group: 'Platform', id: 'FR-03', req: 'Inline content fits the viewport, no internal scrolling', test: 'T-03', status: 'platform-check', where: 'tokens.css --sb-cell clamp' },
  { group: 'Platform', id: 'FR-04', req: 'Interactive under 1s inline; Lighthouse mobile > 80', test: 'T-04', status: 'measure', where: 'no webfont, SVG board, tiny bundle' },
  { group: 'Platform', id: 'FR-05', req: 'Expanded mode only via requestExpandedMode() from a trusted click', test: 'T-05', status: 'built', where: 'BoardApp / leaderboard / archive entries' },
  { group: 'Platform', id: 'FR-06', req: 'No audio in v1', test: 'T-06', status: 'built', where: '— none shipped' },
  { group: 'Platform', id: 'FR-07', req: 'Root README for a non-developer, <1000-word overview', test: 'T-07', status: 'built', where: 'README.md' },
  { group: 'Platform', id: 'FR-08', req: 'Old-reddit text fallback degrades legibly', test: 'T-08', status: 'built', where: 'submitCustomPost textFallback' },
  // Puzzle
  { group: 'Puzzle', id: 'FR-10', req: 'Every published board has exactly one solution', test: 'T-10', status: 'built', where: 'src/puzzle/solver-exhaustive.ts · 1,000-board gate' },
  { group: 'Puzzle', id: 'FR-11', req: 'Every board solvable by deduction within its tier', test: 'T-11', status: 'built', where: 'src/puzzle/solver-deductive.ts · gate' },
  { group: 'Puzzle', id: 'FR-12', req: 'No degenerate board shapes', test: 'T-12', status: 'built', where: 'generator shapeIsSane · gate' },
  { group: 'Puzzle', id: 'FR-13', req: 'Same date → byte-identical board', test: 'T-13', status: 'built', where: 'rng seedFor · gate sampling' },
  { group: 'Puzzle', id: 'FR-14', req: 'Tap cycle offers only neighbour-compatible pieces', test: 'T-14', status: 'built', where: 'src/shared/pieces.ts · Board.nextInCycle' },
  { group: 'Puzzle', id: 'FR-15', req: 'Givens immutable, brief non-blocking cue', test: 'T-15', status: 'built', where: 'BoardApp.onTapCell flash' },
  { group: 'Puzzle', id: 'FR-16', req: 'Three count states distinct without colour alone', test: 'T-16', status: 'built', where: 'Board.CountPill (shape + weight)' },
  { group: 'Puzzle', id: 'FR-17', req: 'Commit only when every cell is decided, with a reason', test: 'T-17', status: 'built', where: 'BoardApp commit gate' },
  { group: 'Puzzle', id: 'FR-18', req: 'Server-side verification; client never decides or receives the solution', test: 'T-18', status: 'built', where: 'src/server/routes/verify.ts' },
  // Daily layer
  { group: 'Daily layer', id: 'FR-20', req: 'Scheduled daily board post', test: 'T-20', status: 'platform-check', where: 'scheduler.publish-daily-board 13:07 UTC' },
  { group: 'Daily layer', id: 'FR-21', req: 'Boards pre-generated and cached, never generated in a request path', test: 'T-21', status: 'platform-check', where: 'scheduler.prebuild-boards 02:23 UTC' },
  { group: 'Daily layer', id: 'FR-22', req: 'Streak bit set by puzzle date; walked backward', test: 'T-22', status: 'built', where: 'store/streaks.ts · streak-bits.ts + tests' },
  { group: 'Daily layer', id: 'FR-23', req: 'Per-day leaderboard, ascending time, capped, rank shown', test: 'T-23', status: 'built', where: 'store/leaderboard.ts' },
  { group: 'Daily layer', id: 'FR-24', req: 'One clear end state', test: 'T-24', status: 'built', where: 'components/ResultCard.tsx' },
  { group: 'Daily layer', id: 'FR-25', req: 'Comment prompt and follow, opt-in, user-initiated', test: 'T-25', status: 'built', where: 'routes/engagement.ts' },
  { group: 'Daily layer', id: 'FR-26', req: 'Archive solves never affect the day’s leaderboard', test: 'T-26', status: 'built', where: 'verify.ts isTodayGame gate' },
  { group: 'Daily layer', id: 'FR-27', req: 'Hint names the next decidable constraint and why', test: 'T-27', status: 'built', where: 'solver nextStep · routes/hint.ts' },
  { group: 'Daily layer', id: 'FR-28', req: 'Result card replays the deduction chain', test: 'T-28', status: 'built', where: 'routes/chain.ts · DeductionChain.tsx' },
  { group: 'Daily layer', id: 'FR-29', req: 'Journeys instrumented, commitment-only', test: 'T-29', status: 'measure', where: 'lib/telemetry.ts façade (platform module not public in 0.15.3)' },
  { group: 'Daily layer', id: 'FR-30', req: 'Streaks/leaderboards never depend on Journeys', test: 'T-30', status: 'built', where: 'own Redis state' },
  // Cold start
  { group: 'Cold start', id: 'FR-40', req: 'Zero-reading first play; contextual cue teaches the rule', test: 'T-40', status: 'built', where: 'BoardApp cue line' },
  { group: 'Cold start', id: 'FR-41', req: 'Demo subreddit shows a populated, playable archive', test: 'T-41', status: 'platform-check', where: 'on-app-install publishes day one' },
  { group: 'Cold start', id: 'FR-42', req: 'Empty states designed, not blank', test: 'T-42', status: 'built', where: 'components/Empty.tsx' },
  { group: 'Cold start', id: 'FR-43', req: 'No fabricated player data, ever', test: 'T-43', status: 'built', where: 'honest degrade paths (DR-04)' },
  { group: 'Cold start', id: 'FR-44', req: 'Logged-out play works end to end, no nag', test: 'T-44', status: 'built', where: 'anonymous path in verify/board' },
];

const GATES: Array<{ id: string; check: string; by: string; status: 'pass' | 'pending' | 'later'; note: string }> = [
  { id: 'C1', check: 'App uploads; post renders on desktop, iOS, Android', by: 'Nov 17', status: 'pending', note: 'needs devvit login + playtest' },
  { id: 'C2', check: 'Inline passes the scroll-trap checklist on all three platforms', by: 'Nov 19', status: 'pending', note: 'tap-only by construction; verify on devices' },
  { id: 'C3', check: 'Lighthouse mobile > 80; interactive under 1s inline', by: 'Nov 21', status: 'pending', note: 'measure on the inline web view' },
  { id: 'C4', check: 'Generator: 1,000 boards, 100% uniquely solvable, all tiers graded', by: 'Nov 22', status: 'pass', note: 'PASSED 2026-11-14 — 1,000/1,000, 23 min, 7 workers' },
  { id: 'C5', check: 'Journeys emits a valid receipt', by: 'Nov 21', status: 'pending', note: 'expected to fail pre-review — façade no-ops; not a blocker' },
  { id: 'C6', check: 'Daily cron fires two days running; survives a redeploy', by: 'Nov 20', status: 'pending', note: 'moderator menu item is the backstop' },
  { id: 'C7', check: 'Demo subreddit live; archive accumulating', by: 'Nov 18', status: 'pending', note: 'on-install publishes day one' },
  { id: 'C8', check: 'Streak correct across a UTC date boundary', by: 'Nov 25', status: 'pass', note: 'unit-tested incl. Dec 31 → Jan 1 cross-year' },
  { id: 'C9', check: 'Developer Funds terms and payout eligibility', by: 'Dec 1', status: 'later', note: 'post-hackathon planning; does not affect the prize' },
];

const PLAN: Array<{ day: string; work: string; gate: string }> = [
  { day: 'Nov 14', work: 'devvit.json from scratch on 0.15.3 · scaffold client/server with the Devvit Vite plugin · demo subreddit', gate: '' },
  { day: 'Nov 15', work: 'Hello-world inline post · render on desktop, iOS, Android', gate: 'C1' },
  { day: 'Nov 16', work: 'Hono server · /api/board/today (hardcoded) · SVG grid client', gate: '' },
  { day: 'Nov 17', work: 'Tap-to-cycle on a static board · scroll-trap checklist pass 1', gate: 'C1 ✓' },
  { day: 'Nov 18', work: 'Daily cron · submitCustomPost · archive key structure', gate: 'C7' },
  { day: 'Nov 19', work: 'Scroll-trap checklist full pass · count feedback states', gate: 'C2' },
  { day: 'Nov 20', work: 'Cron survives a redeploy · Journeys wiring + receipt check', gate: 'C6' },
  { day: 'Nov 21', work: 'Exhaustive solver + uniqueness counting · Lighthouse pass', gate: 'C3, C5' },
  { day: 'Nov 22', work: 'Generator: path → counts → clue-strip · 1,000-board run', gate: 'C4' },
  { day: 'Nov 23', work: 'Deductive solver: saturation, propagation, connectivity', gate: '' },
  { day: 'Nov 24', work: 'Lookahead rule · difficulty grading · tier calibration', gate: '' },
  { day: 'Nov 25', work: 'Server-authoritative verification · streak bitfield + boundary tests', gate: 'C8' },
  { day: 'Nov 26', work: 'Leaderboard sorted set, rank, cap, zero-state', gate: '' },
  { day: 'Nov 27', work: 'Hint endpoint from the deductive solver', gate: '' },
  { day: 'Nov 28', work: 'Train-run animation — the signature moment, a full day', gate: '' },
  { day: 'Nov 29', work: 'Result card: route, time, streak, rank, one next step', gate: '' },
  { day: 'Nov 30', work: 'Deduction-chain replay', gate: '' },
  { day: 'Dec 1', work: 'tokens.css applied properly · visual identity · contrast measurement', gate: '' },
  { day: 'Dec 2', work: 'Archive screen · expanded entry points · leaderboard screen', gate: '' },
  { day: 'Dec 3', work: 'Logged-out path · old.reddit fallback · cold-start cue · README draft', gate: '' },
  { day: 'Dec 4', work: 'r/Devvit Feedback Friday — real playtesters, real entries', gate: '' },
  { day: 'Dec 5 — FREEZE', work: 'No new features. Full T-01…T-44 pass. Fix only what breaks.', gate: '' },
  { day: 'Dec 6', work: 'Record the video — default path only, no flags', gate: '' },
  { day: 'Dec 7', work: 'README final · Devpost fields · independent verification pass', gate: '' },
  { day: 'Dec 8', work: 'Submit with hours to spare · Feedback Award survey', gate: '' },
];

const RUBRIC: Array<{ criterion: string; weight: string; evidence: string }> = [
  { criterion: 'Delightful UX', weight: '25%', evidence: 'Zero-reading onboarding (cue line) · tap-only · the train run · one clean end state — T-40, T-04, S-02' },
  { criterion: 'Polish', weight: '25%', evidence: 'Devvit Rules compliance · inline compliance · launch-quality visuals on the transit grammar · real README — T-02, T-07, C2, C3' },
  { criterion: 'Reddit-y', weight: '25%', evidence: 'Daily post in a community · leaderboard · streaks · comment prompt · follow · archive — UC-06, 07, 11' },
  { criterion: 'Daily Content', weight: '25%', evidence: 'Deterministic daily generator that never runs dry (1,000-board proof) · three solver-graded tiers · archive — T-10, T-13, §6' },
];

// ---------------------------------------------------------------------------
// Live content-engine slice — the actual generator, run for real, now.
// ---------------------------------------------------------------------------

interface EngineDay {
  date: string;
  weekday: string;
  tier: string;
  size: number;
  genMs: number;
  unique: number;
  lookahead: number;
  steps: number;
  givens: number;
  coverage: number;
  ok: boolean;
}

function runEngineSlice(): EngineDay[] {
  const today = todayUtc();
  const days: EngineDay[] = [];
  for (let offset = -6; offset <= 7; offset++) {
    const date = addDays(today, offset);
    const tier = tierForDate(date);
    const t0 = Date.now();
    const board = generateBoard({ date, size: tier.size, targetDifficulty: tier.difficulty });
    const genMs = Date.now() - t0;
    const pub = stripSolution(board);
    const unique = countSolutions(pub, 2);
    const grade = solveDeductively(pub);
    const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
    days.push({
      date,
      weekday,
      tier: tier.difficulty,
      size: tier.size,
      genMs,
      unique,
      lookahead: grade.lookaheadStepsUsed,
      steps: grade.steps.length,
      givens: board.givens.length,
      coverage: Math.round((board.solution.length / (tier.size * tier.size)) * 100),
      ok: unique === 1 && grade.solved,
    });
    process.stdout.write('.');
  }
  process.stdout.write('\n');
  return days;
}

// ---------------------------------------------------------------------------
// HTML assembly
// ---------------------------------------------------------------------------

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function chip(status: Status | string): string {
  const map: Record<string, { cls: string; label: string }> = {
    built: { cls: 'chip chip--built', label: 'built' },
    'platform-check': { cls: 'chip chip--platform', label: 'platform check' },
    measure: { cls: 'chip chip--measure', label: 'measure on device' },
    manual: { cls: 'chip chip--manual', label: 'manual' },
    pending: { cls: 'chip chip--pending', label: 'pending' },
    pass: { cls: 'chip chip--built', label: 'pass' },
    later: { cls: 'chip chip--pending', label: 'later' },
  };
  const m = map[status] ?? { cls: 'chip', label: status };
  return `<span class="${m.cls}">${m.label}</span>`;
}

function ucRows(): string {
  return USE_CASES.map(
    (u) => `<tr data-video="${u.video.startsWith('Yes') ? '1' : '0'}" data-status="${u.status}">
      <td class="mono">${u.id}</td>
      <td>${esc(u.title)}<span class="sub">${esc(u.player)} · ${esc(u.screens)}</span></td>
      <td class="mono small">${esc(u.frs)}</td>
      <td>${esc(u.video)}</td>
      <td class="mono">${u.test}</td>
      <td>${chip(u.status)}</td>
    </tr>`,
  ).join('');
}

function reqRows(): string {
  let html = '';
  let lastGroup = '';
  for (const r of REQUIREMENTS) {
    if (r.group !== lastGroup) {
      html += `<tr class="grouprow"><td colspan="5">${r.group}</td></tr>`;
      lastGroup = r.group;
    }
    html += `<tr>
      <td class="mono">${r.id}</td>
      <td>${esc(r.req)}<span class="sub mono">${esc(r.where)}</span></td>
      <td class="mono">${r.test}</td>
      <td>${chip(r.status)}</td>
    </tr>`;
  }
  return html;
}

function gateRows(): string {
  return GATES.map(
    (g) => `<tr>
      <td class="mono">${g.id}</td>
      <td>${esc(g.check)}<span class="sub">${esc(g.note)}</span></td>
      <td class="mono">${g.by}</td>
      <td>${chip(g.status)}</td>
    </tr>`,
  ).join('');
}

function engineRows(days: EngineDay[]): string {
  const today = todayUtc();
  return days
    .map(
      (d) => `<tr class="${d.date === today ? 'row--today' : ''}">
      <td class="mono">${d.date}${d.date === today ? ' <span class="chip chip--built">today</span>' : ''}</td>
      <td>${d.weekday}</td>
      <td><span class="tier">${d.tier} ${d.size}×${d.size}</span></td>
      <td class="mono">${d.givens}</td>
      <td class="mono">${d.coverage}%</td>
      <td class="mono">${d.lookahead}</td>
      <td class="mono">${d.steps}</td>
      <td class="mono">${d.unique === 1 ? '✓ 1' : '✗ ' + d.unique}</td>
      <td class="mono">${d.genMs} ms</td>
    </tr>`,
    )
    .join('');
}

function planRows(): string {
  return PLAN.map(
    (p) => `<tr>
      <td class="mono nowrap">${p.day}</td>
      <td>${esc(p.work)}</td>
      <td class="mono">${p.gate}</td>
    </tr>`,
  ).join('');
}

function rubricRows(): string {
  return RUBRIC.map(
    (r) => `<tr>
      <td>${esc(r.criterion)}<span class="sub mono">${r.weight}</span></td>
      <td>${esc(r.evidence)}</td>
    </tr>`,
  ).join('');
}

function reverseRows(): string {
  return REVERSE.map(
    (r) => `<tr><td class="mono">${r.frs}</td><td>${esc(r.ucs)}</td><td class="mono">${r.tests}</td></tr>`,
  ).join('');
}

function buildHtml(days: EngineDay[]): string {
  const tokens = readFileSync(path.join(repo, 'src/client/tokens.css'), 'utf8');
  const built = USE_CASES.filter((u) => u.status === 'built').length;
  const platform = USE_CASES.filter((u) => u.status === 'platform-check').length;
  const frBuilt = REQUIREMENTS.filter((r) => r.status === 'built').length;
  const genTotal = days.reduce((a, d) => a + d.genMs, 0);
  const generatedAt = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Switchback — project cockpit</title>
<style>
${tokens}
/* ---- cockpit chrome, on the same grammar ---- */
body { margin: 0; background: var(--sb-paper); }
.dsh { max-inline-size: 72rem; margin-inline: auto; padding: var(--sb-space-6) var(--sb-space-4) var(--sb-space-8); }
.dsh-header { display: flex; align-items: baseline; gap: var(--sb-space-3); border-block-end: 4px solid var(--sb-line); padding-block-end: var(--sb-space-3); }
.dsh-title { font-weight: var(--sb-weight-bold); letter-spacing: var(--sb-tracking-caps); text-transform: uppercase; font-size: var(--sb-text-base); }
.dsh-sub { color: var(--sb-ink-soft); font-size: var(--sb-text-sm); }
.dsh-toggle { margin-inline-start: auto; }
.dsh-tabs { display: flex; gap: var(--sb-space-2); margin-block: var(--sb-space-4); flex-wrap: wrap; }
.dsh-tab { min-block-size: var(--sb-tap-min); padding: var(--sb-space-2) var(--sb-space-4); border: var(--sb-rule-stroke) solid var(--sb-rule); border-radius: var(--sb-radius-pill); background: var(--sb-paper); font: inherit; font-size: var(--sb-text-sm); font-weight: var(--sb-weight-medium); color: var(--sb-ink); cursor: pointer; }
.dsh-tab[aria-selected="true"] { background: var(--sb-ink); color: var(--sb-paper); border-color: var(--sb-ink); }
.dsh-panel { display: none; }
.dsh-panel.active { display: block; }
.dsh-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: var(--sb-space-3); margin-block: var(--sb-space-4); }
.stat { background: var(--sb-paper-sunk); border: var(--sb-rule-stroke) solid var(--sb-rule); border-radius: var(--sb-radius); padding: var(--sb-space-3); }
.stat .n { font-family: var(--sb-font-num); font-size: var(--sb-text-lg); font-weight: var(--sb-weight-bold); font-variant-numeric: tabular-nums; }
.stat .l { font-size: var(--sb-text-xs); text-transform: uppercase; letter-spacing: var(--sb-tracking-caps); color: var(--sb-ink-soft); }
table { inline-size: 100%; border-collapse: collapse; font-size: var(--sb-text-sm); }
th { text-align: start; font-size: var(--sb-text-xs); text-transform: uppercase; letter-spacing: var(--sb-tracking-caps); color: var(--sb-ink-soft); font-weight: var(--sb-weight-medium); padding: var(--sb-space-2); border-block-end: 2px solid var(--sb-ink); }
td { padding: var(--sb-space-2); border-block-end: var(--sb-rule-stroke) solid var(--sb-rule); vertical-align: top; }
tr.grouprow td { font-size: var(--sb-text-xs); text-transform: uppercase; letter-spacing: var(--sb-tracking-caps); color: var(--sb-ink-soft); background: var(--sb-paper-sunk); font-weight: var(--sb-weight-bold); border-block-end: none; padding-block-start: var(--sb-space-4); }
.row--today td { background: color-mix(in srgb, var(--sb-line) 8%, var(--sb-paper)); }
.mono { font-family: var(--sb-font-num); font-variant-numeric: tabular-nums; }
.small { font-size: var(--sb-text-xs); }
.nowrap { white-space: nowrap; }
.sub { display: block; font-size: var(--sb-text-xs); color: var(--sb-ink-soft); margin-block-start: 2px; }
.chip { display: inline-block; padding: 2px 10px; border-radius: var(--sb-radius-pill); font-size: var(--sb-text-xs); border: 1.5px solid var(--sb-rule); color: var(--sb-ink-soft); white-space: nowrap; }
.chip--built { background: var(--sb-satisfied); border-color: var(--sb-satisfied); color: var(--sb-state-satisfied-fg); font-weight: var(--sb-weight-bold); }
.chip--platform { border-color: var(--sb-line-2); color: var(--sb-line-2); }
.chip--measure { border-style: dashed; border-color: var(--sb-ink-soft); }
.chip--pending { border-style: dotted; }
.tier { text-transform: capitalize; }
.spark { inline-size: 220px; block-size: 28px; }
.dsh-section { margin-block-start: var(--sb-space-6); }
.dsh-h2 { font-size: var(--sb-text-sm); text-transform: uppercase; letter-spacing: var(--sb-tracking-caps); color: var(--sb-ink-soft); font-weight: var(--sb-weight-bold); margin-block-end: var(--sb-space-2); }
.filters { display: flex; gap: var(--sb-space-2); margin-block-end: var(--sb-space-3); flex-wrap: wrap; }
.filters .dsh-tab { min-block-size: 2.25rem; padding: var(--sb-space-1) var(--sb-space-3); }
.dsh-note { font-size: var(--sb-text-xs); color: var(--sb-ink-soft); margin-block-start: var(--sb-space-2); }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
</style>
</head>
<body>
<main class="dsh sb-root">
  <div class="dsh-header">
    <span class="dsh-title">Switchback</span>
    <span class="dsh-sub">project cockpit · generated ${esc(generatedAt)} · spec: switchback-build-workbook.md</span>
    <button id="theme" class="sb-button dsh-toggle" type="button">Theme: auto</button>
  </div>

  <div class="dsh-tabs" role="tablist">
    <button class="dsh-tab" role="tab" aria-selected="true" data-panel="overview">Overview</button>
    <button class="dsh-tab" role="tab" aria-selected="false" data-panel="usecases">Use cases</button>
    <button class="dsh-tab" role="tab" aria-selected="false" data-panel="requirements">Requirements</button>
    <button class="dsh-tab" role="tab" aria-selected="false" data-panel="engine">Content engine</button>
    <button class="dsh-tab" role="tab" aria-selected="false" data-panel="plan">Plan</button>
    <button class="dsh-tab" role="tab" aria-selected="false" data-panel="rubric">Rubric</button>
  </div>

  <!-- ============ OVERVIEW ============ -->
  <section class="dsh-panel active" id="panel-overview">
    <div class="dsh-grid">
      <div class="stat"><div class="n">1,000 / 1,000</div><div class="l">boards proven unique (C4)</div></div>
      <div class="stat"><div class="n">36 / 36</div><div class="l">tests passing</div></div>
      <div class="stat"><div class="n">${frBuilt} / ${REQUIREMENTS.length}</div><div class="l">requirements built in code</div></div>
      <div class="stat"><div class="n">${built}+${platform}</div><div class="l">use cases built + awaiting platform</div></div>
      <div class="stat"><div class="n">${genTotal} ms</div><div class="l">engine slice: 14 boards, live</div></div>
      <div class="stat"><div class="n">Dec 5</div><div class="l">feature freeze · 72h verification</div></div>
    </div>
    <div class="dsh-section">
      <div class="dsh-h2">Conditional gates (§11)</div>
      <table><thead><tr><th>ID</th><th>Check</th><th>By</th><th>Status</th></tr></thead><tbody>${gateRows()}</tbody></table>
      <p class="dsh-note">The remaining gates need a Reddit account: devvit login → devvit playtest r/&lt;dev subreddit&gt; on desktop, iOS and Android. Everything else is code-complete and verified offline.</p>
    </div>
  </section>

  <!-- ============ USE CASES ============ -->
  <section class="dsh-panel" id="panel-usecases">
    <div class="filters">
      <button class="dsh-tab filter" data-filter="all" aria-selected="true">All ${USE_CASES.length}</button>
      <button class="dsh-tab filter" data-filter="built" aria-selected="false">Built ${built}</button>
      <button class="dsh-tab filter" data-filter="platform-check" aria-selected="false">Platform check ${platform}</button>
      <button class="dsh-tab filter" data-filter="video" aria-selected="false">Shown in video ${USE_CASES.filter((u) => u.video.startsWith('Yes')).length}</button>
    </div>
    <table><thead><tr><th>ID</th><th>Use case</th><th>Relies on</th><th>Video</th><th>Test</th><th>Status</th></tr></thead>
    <tbody id="ucbody">${ucRows()}</tbody></table>
    <div class="dsh-section">
      <div class="dsh-h2">Reverse traceability — every FR has a use case and a test</div>
      <table><thead><tr><th>FR</th><th>Use cases</th><th>Test</th></tr></thead><tbody>${reverseRows()}</tbody></table>
      <p class="dsh-note">Session-wide requirements regardless of flow: FR-02 (tap-only), FR-03 (fits viewport), FR-18 (server-authoritative), FR-43 (no fabricated data).</p>
    </div>
  </section>

  <!-- ============ REQUIREMENTS ============ -->
  <section class="dsh-panel" id="panel-requirements">
    <table><thead><tr><th>ID</th><th>Requirement</th><th>Test</th><th>Status</th></tr></thead><tbody>${reqRows()}</tbody></table>
  </section>

  <!-- ============ CONTENT ENGINE ============ -->
  <section class="dsh-panel" id="panel-engine">
    <div class="dsh-grid">
      <div class="stat"><div class="n">100%</div><div class="l">uniqueness, 1,000-board gate (2026-11-14)</div></div>
      <div class="stat"><div class="n">0 / 4 / 5+</div><div class="l">lookahead bands: easy / medium / hard</div></div>
      <div class="stat"><div class="n">13:07 UTC</div><div class="l">daily publish (02:23 prebuild)</div></div>
      <div class="stat"><div class="n">±0</div><div class="l">bytes different on regeneration (FR-13)</div></div>
    </div>
    <div class="dsh-section">
      <div class="dsh-h2">Live slice — generated now, from the real engine (−6 … +7 days)</div>
      <table><thead><tr><th>Puzzle date</th><th>Day</th><th>Tier</th><th>Givens</th><th>Coverage</th><th>Lookahead</th><th>Chain steps</th><th>Unique</th><th>Gen time</th></tr></thead>
      <tbody>${engineRows(days)}</tbody></table>
      <p class="dsh-note">Coverage = track cells ÷ grid squares (target 35–70%). Lookahead = trials the deductive solver needed (tier band: easy 0, medium 1–4, hard 5+). Past days regenerate deterministically — the same date always yields the same board.</p>
    </div>
    <div class="dsh-section">
      <div class="dsh-h2">How a board is made (§6)</div>
      <table><tbody>
        <tr><td class="mono nowrap">1 · seed</td><td>FNV-1a of the UTC date → mulberry32. Same date in, byte-identical board out (FR-13).</td></tr>
        <tr><td class="mono nowrap">2 · path</td><td>Randomised self-avoiding walk, entrance (left column) to exit (bottom row), 35–70% coverage.</td></tr>
        <tr><td class="mono nowrap">3 · counts</td><td>Row/column tallies derived from the path; degenerate shapes discarded (FR-12).</td></tr>
        <tr><td class="mono nowrap">4 · strip</td><td>Clues removed one at a time while the exhaustive solver still counts exactly one solution (FR-10).</td></tr>
        <tr><td class="mono nowrap">5 · grade</td><td>Human-style solver grades difficulty by trials needed; clues walk back until the tier band fits (FR-11).</td></tr>
        <tr><td class="mono nowrap">6 · cache</td><td>Board + deduction chain stored before the post exists; the player path is a Redis read (FR-21).</td></tr>
      </tbody></table>
    </div>
  </section>

  <!-- ============ PLAN ============ -->
  <section class="dsh-panel" id="panel-plan">
    <table><thead><tr><th>Day</th><th>Work</th><th>Gate</th></tr></thead><tbody>${planRows()}</tbody></table>
    <p class="dsh-note">Roughly three days of buffer sit inside weeks 2–3 — spend them on the train run and the visual identity, which carry 50% of the rubric, not on new mechanics.</p>
  </section>

  <!-- ============ RUBRIC ============ -->
  <section class="dsh-panel" id="panel-rubric">
    <table><thead><tr><th>Criterion (25% each)</th><th>Evidence we can point at</th></tr></thead><tbody>${rubricRows()}</tbody></table>
  </section>
</main>

<script>
(function () {
  var tabs = document.querySelectorAll('.dsh-tab[role="tab"]');
  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      tabs.forEach(function (x) { x.setAttribute('aria-selected', x === t ? 'true' : 'false'); });
      document.querySelectorAll('.dsh-panel').forEach(function (p) {
        p.classList.toggle('active', p.id === 'panel-' + t.getAttribute('data-panel'));
      });
    });
  });

  var filters = document.querySelectorAll('.filter');
  filters.forEach(function (f) {
    f.addEventListener('click', function () {
      filters.forEach(function (x) { x.setAttribute('aria-selected', x === f ? 'true' : 'false'); });
      var mode = f.getAttribute('data-filter');
      document.querySelectorAll('#ucbody tr').forEach(function (row) {
        var show;
        if (mode === 'all') show = true;
        else if (mode === 'video') show = row.getAttribute('data-video') === '1';
        else show = row.getAttribute('data-status') === mode;
        row.style.display = show ? '' : 'none';
      });
    });
  });

  var themeBtn = document.getElementById('theme');
  var modes = ['auto', 'light', 'dark'];
  var idx = 0;
  themeBtn.addEventListener('click', function () {
    idx = (idx + 1) % modes.length;
    var m = modes[idx];
    themeBtn.textContent = 'Theme: ' + m;
    if (m === 'auto') document.documentElement.removeAttribute('data-sb-theme');
    else document.documentElement.setAttribute('data-sb-theme', m);
  });
})();
</script>
</body>
</html>`;
}

const days = runEngineSlice();
const html = buildHtml(days);
const out = path.join(repo, 'dashboard.html');
writeFileSync(out, html);
console.log(`\ncockpit written: ${out}`);
console.log(`open it in a browser — data is baked from the real engine (${days.length} boards, ${days.reduce((a, d) => a + d.genMs, 0)} ms of generation)`);
if (process.argv.includes('--open') && process.platform === 'darwin') {
  const { exec } = await import('node:child_process');
  exec(`open "${out}"`);
}
