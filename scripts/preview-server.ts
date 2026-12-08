/**
 * The local preview server — the whole game playable WITHOUT Reddit.
 *
 *   npm run preview            (builds first, then serves on :5175)
 *
 * Serves dist/client statically and implements /api/* against IN-MEMORY
 * stores backed by the REAL puzzle code: the actual generator produces the
 * boards, the actual validators decide solves, the actual deductive solver
 * answers hints and chains. Redis is replaced by Maps; the streak bitfield
 * uses the same pure walk as production (store/streak-bits.ts).
 *
 * This is a dev harness. It never runs on the platform and never invents
 * player data except where explicitly labelled Preview Bots (?sample=1).
 */

import { createServer as httpCreateServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { addDays, isPuzzleDate, tierForDate, todayUtc } from '../src/shared/dates.js';
import { routePathsFor } from '../src/shared/geometry.js';
import type { YesterdayResponse } from '../src/shared/api.js';
import type { Board, Placement, SubmittedMark } from '../src/shared/types.js';
import { generateBoard, stripSolution } from '../src/puzzle/generator.js';
import { isValidRoute, matchesCounts } from '../src/puzzle/validate.js';
import { nextStep, solveDeductively, type DeductionStep } from '../src/puzzle/solver-deductive.js';
import { currentStreakFromBits } from '../src/server/store/streak-bits.js';
import { parsePreview } from '../src/client/lib/preview.js';

const PORT = 5175;
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist/client');

// --- In-memory stores (the Redis stand-ins) -------------------------------

const boards = new Map<string, Board>();
const chains = new Map<string, DeductionStep[]>();
const starts = new Map<string, number>(); // `${user}|${date}` → first-tap ms
const leaderboard = new Map<string, Array<{ userId: string; timeMs: number }>>();
const solvedBits = new Map<string, Set<string>>(); // `${user}|${year}` → solved dates
const archive: string[] = [];

const PREVIEW_USER = 't2_preview';
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

// --- Store behaviour (mirrors src/server/store/*) -------------------------

function difficultyOf(size: number): Board['difficulty'] {
  if (size === 6) return 'easy';
  if (size === 7) return 'medium';
  return 'hard';
}

function getOrGenerateBoard(date: string, practice?: number): Board {
  const key = practice ? `${date}:p${practice}` : date;
  const cached = boards.get(key);
  if (cached) return cached;
  const tier = tierForDate(date);
  const size = practice ?? tier.size;
  const board = generateBoard({
    date,
    size,
    targetDifficulty: practice ? difficultyOf(size) : tier.difficulty,
  });
  boards.set(key, board);
  chains.set(key, solveDeductively(stripSolution(board)).steps);
  return board;
}

function markSolved(user: string, date: string): void {
  const key = `${user}|${date.slice(0, 4)}`;
  const set = solvedBits.get(key) ?? new Set<string>();
  set.add(date);
  solvedBits.set(key, set);
}

function dayIndex(date: string): number {
  const jan1 = Date.UTC(Number(date.slice(0, 4)), 0, 1);
  return Math.round((Date.parse(`${date}T00:00:00Z`) - jan1) / 86_400_000);
}

function currentStreak(user: string, asOf: string): number {
  const year = Number(asOf.slice(0, 4));
  const leap = (y: number): number => (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365);
  const toBits = (dates: string[], n: number): boolean[] => {
    const bits = new Array<boolean>(n).fill(false);
    for (const d of dates) bits[dayIndex(d)] = true;
    return bits;
  };
  const cur = [...(solvedBits.get(`${user}|${year}`) ?? new Set<string>())];
  const prev = [...(solvedBits.get(`${user}|${year - 1}`) ?? new Set<string>())];
  return currentStreakFromBits(toBits(cur, leap(year)), toBits(prev, leap(year - 1)), dayIndex(asOf));
}

function hasSolved(user: string, date: string): boolean {
  return solvedBits.get(`${user}|${date.slice(0, 4)}`)?.has(date) ?? false;
}

function mergedPlacements(board: Board, placements: Placement[]): Placement[] {
  const givenCells = new Set(board.givens.map((g) => `${g.cell.r},${g.cell.c}`));
  const merged = board.givens.map((g) => ({ cell: g.cell, piece: g.piece }));
  for (const p of placements) {
    if (givenCells.has(`${p.cell.r},${p.cell.c}`)) continue;
    merged.push({ cell: p.cell, piece: p.piece });
  }
  return merged;
}

function minSolveMs(board: Board): number {
  return 3_000 + 120 * board.minDeductionSteps;
}

// --- Preview state seeding (harness only) ---------------------------------

function seedState(board: Board, state: string | null): SubmittedMark[] | undefined {
  if (!state) return undefined;
  const marks: SubmittedMark[] = [];
  const key = (r: number, c: number): string => `${r},${c}`;
  const pathCells = new Set(board.solution.map((p) => key(p.cell.r, p.cell.c)));
  // Givens never carry player marks — they render from board.givens and the
  // commit gate counts only decided non-given squares (FR-17).
  const givenCells = new Set(board.givens.map((g) => key(g.cell.r, g.cell.c)));
  const allBlocked = (): void => {
    for (let r = 0; r < board.size; r++)
      for (let c = 0; c < board.size; c++)
        if (!pathCells.has(key(r, c)) && !givenCells.has(key(r, c)))
          marks.push({ cell: { r, c }, mark: { kind: 'blocked' } });
  };

  if (state === 'wrong') {
    // Full board, every square decided, one corrupted piece → the DR-02 response.
    allBlocked();
    const sol = board.solution.map((p) => ({ ...p }));
    const swap: Record<string, Board['solution'][number]['piece']> = { NE: 'ES', ES: 'SW', SW: 'WN', WN: 'NE', H: 'V', V: 'H' };
    // Corrupt a NON-GIVEN piece — given cells render from board.givens, so a
    // swapped given would silently revert to the true solution.
    const idx = sol.findIndex((p) => swap[p.piece] !== undefined && !givenCells.has(key(p.cell.r, p.cell.c)));
    if (idx >= 0) sol[idx] = { ...sol[idx], piece: swap[sol[idx].piece] };
    for (const p of sol)
      if (!givenCells.has(key(p.cell.r, p.cell.c)))
        marks.push({ cell: p.cell, mark: { kind: 'piece', piece: p.piece } });
    return marks;
  }

  if (state === 'solved' || state === 'result') {
    allBlocked();
    for (const p of board.solution)
      if (!givenCells.has(key(p.cell.r, p.cell.c)))
        marks.push({ cell: p.cell, mark: { kind: 'piece', piece: p.piece } });
    return marks;
  }

  if (state === 'midplay') {
    // The first ~45% of the route placed, two X marks, and one off-path
    // piece pushing an already-satisfied line into the over state.
    const take = Math.max(4, Math.floor(board.solution.length * 0.45));
    const placed = board.solution.slice(0, take);
    for (const p of placed) marks.push({ cell: p.cell, mark: { kind: 'piece', piece: p.piece } });
    const rows = new Array<number>(board.size).fill(0);
    for (const p of placed) rows[p.cell.r] += 1;
    const taken = new Set(placed.map((p) => key(p.cell.r, p.cell.c)));
    let blocked = 0;
    for (let r = 0; r < board.size && blocked < 2; r++)
      for (let c = 0; c < board.size && blocked < 2; c++)
        if (!pathCells.has(key(r, c)) && !taken.has(key(r, c)) && !givenCells.has(key(r, c))) {
          marks.push({ cell: { r, c }, mark: { kind: 'blocked' } });
          blocked += 1;
        }
    for (let r = 0; r < board.size; r++) {
      if (rows[r] !== board.rowCounts[r]) continue;
      for (let c = 0; c < board.size; c++) {
        if (pathCells.has(key(r, c)) || taken.has(key(r, c)) || givenCells.has(key(r, c)) || marks.some((m) => m.cell.r === r && m.cell.c === c)) continue;
        marks.push({ cell: { r, c }, mark: { kind: 'piece', piece: 'H' } });
        return marks;
      }
    }
    return marks;
  }
  return undefined;
}

// --- API handlers ---------------------------------------------------------

function json(res: ServerResponse, body: unknown, status = 200): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => resolve(data));
  });
}

async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const q = url.searchParams;
  const preview = parsePreview(url.search);
  const state = q.get('state');
  const identity = preview.enabled && !preview.anonymous ? PREVIEW_USER : undefined;
  const today = todayUtc();
  const postDate = today;

  if (req.method === 'GET' && url.pathname.startsWith('/api/board/')) {
    const param = url.pathname.slice('/api/board/'.length);
    const date = param !== 'today' && isPuzzleDate(param) && param <= today ? param : postDate;
    const practiceRaw = Number(q.get('practice'));
    const practice = practiceRaw === 6 || practiceRaw === 7 || practiceRaw === 8 ? practiceRaw : undefined;
    const board = getOrGenerateBoard(date, practice);
    if (identity && (state === 'solved' || state === 'result') && !practice) {
      // Backdate the first tap so the seeded solve lands on the recorded
      // path (above the anti-cheat floor) instead of the no-start path —
      // for the FETCHED date, so archive replays verify too.
      const key = `${identity}|${date}`;
      if (!starts.has(key)) starts.set(key, Date.now() - 90_000);
    }
    json(res, {
      board: stripSolution(board),
      mode: practice ? 'practice' : date === postDate ? 'today' : 'archive',
      streak: identity ? currentStreak(identity, today) : null,
      solvedAlready: identity ? hasSolved(identity, date) : false,
      today,
      previewMarks: seedState(board, state),
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/start') {
    const body = JSON.parse((await readBody(req)) || '{}') as { identity?: string; practice?: number };
    const user = body.identity ?? identity;
    if (!user) return json(res, { recorded: false });
    const practiceRaw = Number(body.practice);
    const practice = practiceRaw === 6 || practiceRaw === 7 || practiceRaw === 8 ? practiceRaw : undefined;
    const key = `${user}|${postDate}${practice ? `:p${practice}` : ''}`;
    if (!starts.has(key)) starts.set(key, Date.now());
    json(res, { recorded: true });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/verify') {
    const body = JSON.parse((await readBody(req)) || '{}') as {
      placements?: Placement[]; elapsedMs?: number; date?: string; identity?: string; practice?: number;
    };
    const user = body.identity ?? identity;
    const date = body.date && isPuzzleDate(body.date) && body.date <= today ? body.date : postDate;
    const practiceRaw = Number(body.practice);
    const practice = practiceRaw === 6 || practiceRaw === 7 || practiceRaw === 8 ? practiceRaw : undefined;
    const board = getOrGenerateBoard(date, practice);
    const merged = mergedPlacements(board, body.placements ?? []);
    const route = isValidRoute(board.size, board.entry, board.exit, merged);
    if (!route.ok) return json(res, { solved: false, recorded: false, reason: route.reason });
    const counts = matchesCounts(board.rowCounts, board.colCounts, merged);
    if (!counts.ok)
      return json(res, { solved: false, recorded: false, reason: 'counts', offendingLines: counts.offendingLines });

    const isToday = date === postDate;
    let timeMs = body.elapsedMs;
    let recorded = false;
    let notRecordedBecause: string | undefined;
    let rank: number | undefined;
    let total: number | undefined;

    if (user) {
      const start = starts.get(`${user}|${date}${practice ? `:p${practice}` : ''}`);
      if (start !== undefined) timeMs = Math.max(0, Date.now() - start);
      else notRecordedBecause = 'no-start';
    } else {
      notRecordedBecause = 'anonymous';
    }

    if (user && isToday && !practice) {
      const rows = [...(leaderboard.get(date) ?? [])].sort((a, b) => a.timeMs - b.timeMs);
      const mine = rows.find((r) => r.userId === user);
      if (mine) {
        // Replays keep the first recorded time.
        timeMs = mine.timeMs;
        recorded = true;
        rank = rows.findIndex((r) => r.userId === user) + 1;
        total = rows.length;
      } else if (notRecordedBecause === undefined) {
        if (timeMs !== undefined && timeMs < minSolveMs(board)) notRecordedBecause = 'below-floor';
        else if (timeMs !== undefined) {
          rows.push({ userId: user, timeMs });
          rows.sort((a, b) => a.timeMs - b.timeMs);
          leaderboard.set(date, rows.slice(0, 250));
          recorded = true;
          rank = rows.findIndex((r) => r.userId === user) + 1;
          total = rows.length;
        }
      }
    } else if (!isToday && notRecordedBecause === undefined) {
      notRecordedBecause = practice ? 'practice' : 'archive';
    }

    let streak: number | undefined;
    if (user && !practice) {
      markSolved(user, date);
      streak = currentStreak(user, postDate);
    }

    json(res, {
      solved: true,
      recorded,
      ...(timeMs !== undefined ? { timeMs } : {}),
      ...(notRecordedBecause ? { notRecordedBecause } : {}),
      ...(rank !== undefined ? { rank } : {}),
      ...(total !== undefined ? { total } : {}),
      ...(streak !== undefined ? { streak } : {}),
      streakRecorded: true,
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/hint') {
    const body = JSON.parse((await readBody(req)) || '{}') as { marks?: SubmittedMark[]; date?: string; practice?: number };
    const date = body.date && isPuzzleDate(body.date) && body.date <= today ? body.date : postDate;
    const practiceRaw = Number(body.practice);
    const practice = practiceRaw === 6 || practiceRaw === 7 || practiceRaw === 8 ? practiceRaw : undefined;
    const board = getOrGenerateBoard(date, practice);
    json(res, { hint: nextStep(stripSolution(board), body.marks ?? []) });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/chain') {
    const date = q.get('date') ?? postDate;
    const practiceRaw = Number(q.get('practice'));
    const practice = practiceRaw === 6 || practiceRaw === 7 || practiceRaw === 8 ? practiceRaw : undefined;
    const board = getOrGenerateBoard(date, practice);
    const key = practice ? `${date}:p${practice}` : date;
    json(res, { steps: chains.get(key) ?? solveDeductively(stripSolution(board)).steps });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/yesterday') {
    const date = addDays(postDate, -1);
    const board = getOrGenerateBoard(date);
    const rows = [...(leaderboard.get(date) ?? [])].map((r) => r.timeMs).sort((a, b) => a - b);
    const medianMs = rows.length > 0 ? rows[Math.floor(rows.length / 2)] : undefined;
    // Annotated, not inferred. This mock sent `solution` long after the real
    // route moved to drawn paths; `json(res, body: unknown)` accepted it and
    // the result card blanked on Commit. The annotation is what makes a future
    // drift a compile error instead of a crash on the zero-key path.
    const body: YesterdayResponse = {
      date,
      difficulty: board.difficulty,
      size: board.size,
      routePaths: routePathsFor(board.solution),
      entry: board.entry,
      exit: board.exit,
      ...(medianMs !== undefined ? { medianMs, solvers: rows.length } : {}),
    };
    json(res, body);
    return;
  }

  if (req.method === 'GET' && url.pathname.startsWith('/api/leaderboard/')) {
    const date = url.pathname.slice('/api/leaderboard/'.length) || postDate;
    let rows = [...(leaderboard.get(date) ?? [])].sort((a, b) => a.timeMs - b.timeMs);
    if (preview.sample) {
      rows = [
        { userId: 'Preview Bot One', timeMs: 61_000 },
        { userId: 'Preview Bot Two', timeMs: 143_000 },
        { userId: 'Preview Bot Three', timeMs: 402_000 },
        ...rows,
      ];
    }
    const entries = rows.slice(0, 25).map((r, i) => ({
      rank: i + 1,
      username: r.userId.startsWith('t2_') ? 'you (preview)' : r.userId,
      timeMs: r.timeMs,
      isYou: r.userId === identity,
    }));
    const mineIdx = rows.findIndex((r) => r.userId === identity);
    json(res, {
      date,
      entries,
      you: identity && mineIdx >= 0 ? { rank: mineIdx + 1, timeMs: rows[mineIdx]?.timeMs ?? 0 } : null,
      username: identity ? 'you (preview)' : null,
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/archive') {
    if (archive.length === 0) {
      for (let i = 1; i <= 14; i++) archive.push(addDays(todayUtc(), -i));
      archive.push(todayUtc());
    }
    const entries = archive
      .slice()
      .sort()
      .reverse()
      .map((date, i) => ({
        date,
        solved: identity ? hasSolved(identity, date) || (preview.sample && i < 3) : false,
      }));
    json(res, { today: todayUtc(), entries });
    return;
  }

  if (req.method === 'POST' && (url.pathname === '/api/follow' || url.pathname === '/api/comment')) {
    json(res, { ok: true });
    return;
  }

  json(res, { error: 'not found' }, 404);
}

// --- Static files + server ------------------------------------------------

function readAsset(relative: string): { body: string; type: string } | null {
  const safe = path.normalize(relative).replace(/^(\.\.[/\\])+/, '');
  const full = path.join(DIST, safe);
  if (!full.startsWith(DIST) || !existsSync(full) || !path.extname(full)) return null;
  const ext = path.extname(full);
  if (!(ext in MIME)) return null;
  return { body: readFileSync(full, 'utf8'), type: MIME[ext] };
}

const server = httpCreateServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    const requested = url.pathname === '/' ? '/board.html' : url.pathname;
    const file = readAsset(requested);
    if (file === null) return json(res, { error: 'not found' }, 404);
    res.writeHead(200, { 'content-type': file.type });
    res.end(file.body);
  } catch (e) {
    json(res, { error: String(e) }, 500);
  }
});

server.listen(PORT, () => {
  const base = `http://localhost:${PORT}`;
  console.log(`Switchback preview — the real game, in-memory stores, no Reddit needed.

  inline board (zero-reading default)   ${base}/
  expanded home page                    ${base}/board.html?preview=1&mode=expanded
  half-played board (count states)      ${base}/board.html?preview=1&mode=expanded&state=midplay
  wrong commit → offending lines        ${base}/board.html?preview=1&mode=expanded&state=wrong
  full solution (commit gate enabled)   ${base}/board.html?preview=1&mode=expanded&state=solved
  train run + result card               ${base}/board.html?preview=1&mode=expanded&state=result
  leaderboard (empty → your solves)     ${base}/leaderboard.html?preview=1
  leaderboard with sample rows          ${base}/leaderboard.html?preview=1&sample=1
  archive                               ${base}/archive.html?preview=1
  logged-out visitor                    ${base}/board.html?preview=1&anon=1

Seeded states carry a PREVIEW chip; sample rows are labelled Preview Bots —
real players never see fabricated data (FR-43).`);
});
