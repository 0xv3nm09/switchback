import { PORT_PIECE, S, W } from '../shared/pieces.js';
import type { Board, Cell, Difficulty, Piece, PublicBoard } from '../shared/types.js';
import { mulberry32, seedFor, shuffled, randInt } from './rng.js';
import { countSolutions } from './solver-exhaustive.js';
import { solveDeductively, tierBudget } from './solver-deductive.js';

/**
 * The content engine (§6.1). Deterministic for a given date: same date in,
 * byte-identical board out (FR-13). Pure — imports nothing from @devvit/*,
 * which is what makes the 1,000-board verification gate runnable in CI.
 *
 * Pipeline: seeded PRNG → random self-avoiding path from the entry (left
 * column) to the exit (bottom row) → row/column counts → terminal givens →
 * greedy clue strip, keeping each removal only while the board stays
 * uniquely solvable → deductive grade; a board grading harder than its tier
 * gets clues added back where the logic stalls (FR-10, FR-11, FR-12).
 */

export class GeneratorExhausted extends Error {
  constructor(date: string, attempts: number) {
    super(`generator exhausted for ${date} after ${attempts} attempts`);
    this.name = 'GeneratorExhausted';
  }
}

export function generateBoard(input: {
  date: string;
  size: number;
  targetDifficulty: Difficulty;
  maxAttempts?: number; // default 200
  /** Optional per-attempt reporting for tooling; never affects the result. */
  onAttempt?: (info: { attempt: number; outcome: 'no-candidate' | 'rejected' | 'accepted'; ms: number }) => void;
}): Board {
  const { date, size, targetDifficulty } = input;
  const maxAttempts = input.maxAttempts ?? 200;
  const rng = mulberry32(seedFor(date, size, targetDifficulty));

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const t0 = Date.now();
    const candidate = tryCandidate(rng, size);
    if (!candidate) {
      input.onAttempt?.({ attempt, outcome: 'no-candidate', ms: Date.now() - t0 });
      continue;
    }
    const stripped = stripClues(rng, candidate);
    const graded = gradeToTier(candidate, stripped, targetDifficulty);
    const ms = Date.now() - t0;
    if (graded) {
      input.onAttempt?.({ attempt, outcome: 'accepted', ms });
      return assemble(date, size, targetDifficulty, candidate, graded.givens, graded.steps);
    }
    input.onAttempt?.({ attempt, outcome: 'rejected', ms });
  }
  throw new GeneratorExhausted(date, maxAttempts);
}

/** The client-facing view of a board — the solution never leaves the server. */
export function stripSolution(board: Board): PublicBoard {
  const { solution: _solution, minDeductionSteps: _min, ...pub } = board;
  void _solution;
  void _min;
  return pub;
}

// ---------------------------------------------------------------------------
// Candidate: terminals + self-avoiding path + counts
// ---------------------------------------------------------------------------

type Candidate = {
  size: number;
  entry: Cell;
  exit: Cell;
  path: Cell[];
  /** Piece per path cell, in path order. */
  pieces: Piece[];
  rowCounts: number[];
  colCounts: number[];
};

type Clue = { cell: Cell; piece: Piece };

export function tryCandidate(rng: () => number, size: number): Candidate | null {
  for (let layout = 0; layout < 8; layout++) {
    const entry: Cell = { r: randInt(rng, size), c: 0 };
    const exit: Cell = { r: size - 1, c: randInt(rng, size) };
    if (entry.r === exit.r && entry.c === exit.c) continue; // terminals must differ

    for (let walk = 0; walk < 40; walk++) {
      const path = walkPath(rng, size, entry, exit);
      if (!path) continue;
      const counts = tally(path, size);
      if (!shapeIsSane(path, counts, size)) continue;
      return {
        size,
        entry,
        exit,
        path,
        pieces: piecesForPath(path),
        rowCounts: counts.rows,
        colCounts: counts.cols,
      };
    }
  }
  return null;
}

/**
 * Randomised depth-first self-avoiding walk from entry to exit. Under a
 * fresh shuffle of neighbour orders the first complete path found is a
 * random self-avoiding path; draws are retried until the shape is sane. A
 * deterministic visit budget aborts an unlucky shuffle (unbounded
 * backtracking on a grid is exponential) — the draw simply fails and the
 * next one starts.
 */
const WALK_VISIT_BUDGET = 3000;
const WALK_BUDGET_EXCEEDED = Symbol('walk-budget-exceeded');

function walkPath(rng: () => number, size: number, entry: Cell, exit: Cell): Cell[] | null {
  const entryIdx = entry.r * size + entry.c;
  const exitIdx = exit.r * size + exit.c;
  const visited = new Uint8Array(size * size);
  const path: number[] = [];
  let visits = 0;

  const dfs = (i: number): boolean => {
    if (++visits > WALK_VISIT_BUDGET) throw WALK_BUDGET_EXCEEDED;
    visited[i] = 1;
    path.push(i);
    if (i === exitIdx) return true;
    for (const d of shuffled([0, 1, 2, 3], rng)) {
      const r = Math.floor(i / size) + DELTAS[d][0];
      const c = (i % size) + DELTAS[d][1];
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const j = r * size + c;
      if (visited[j]) continue;
      if (dfs(j)) return true;
    }
    visited[i] = 0;
    path.pop();
    return false;
  };

  try {
    if (!dfs(entryIdx)) return null;
  } catch (e) {
    if (e !== WALK_BUDGET_EXCEEDED) throw e;
    return null;
  }
  return path.map((i) => ({ r: Math.floor(i / size), c: i % size }));
}

const DELTAS: Array<[number, number]> = [
  [-1, 0], // N
  [0, 1], // E
  [1, 0], // S
  [0, -1], // W
];

function tally(path: Cell[], size: number): { rows: number[]; cols: number[] } {
  const rows = new Array<number>(size).fill(0);
  const cols = new Array<number>(size).fill(0);
  for (const cell of path) {
    rows[cell.r] += 1;
    cols[cell.c] += 1;
  }
  return { rows, cols };
}

/**
 * FR-12: at least one non-zero count per axis (guaranteed — the entry and
 * exit lines always carry track), plus shape sanity: meaningful coverage, a
 * path that actually turns, and not too many empty lines.
 */
function shapeIsSane(path: Cell[], counts: { rows: number[]; cols: number[] }, size: number): boolean {
  const n2 = size * size;
  const minLen = Math.ceil(0.35 * n2);
  const maxLen = Math.floor(0.7 * n2);
  if (path.length < minLen || path.length > maxLen) return false;

  // The path must change direction at least twice — no bare staircases.
  let turns = 0;
  let lastDir = -1;
  for (let i = 1; i < path.length; i++) {
    const dr = path[i].r - path[i - 1].r;
    const dc = path[i].c - path[i - 1].c;
    const dir = dr === -1 ? 0 : dc === 1 ? 1 : dr === 1 ? 2 : 3;
    if (dir !== lastDir) {
      turns += 1;
      lastDir = dir;
    }
  }
  if (turns < 3) return false; // the first step counts as a change from -1

  // Not too many dead lines — a board where most lines are trivially zero
  // reads as discarded shape.
  const zeroLines =
    counts.rows.filter((n) => n === 0).length + counts.cols.filter((n) => n === 0).length;
  if (zeroLines > Math.floor(size / 2)) return false;

  return true;
}

function dirBetween(a: Cell, b: Cell): number {
  if (b.r === a.r - 1) return 0;
  if (b.c === a.c + 1) return 1;
  if (b.r === a.r + 1) return 2;
  if (b.c === a.c - 1) return 3;
  throw new Error(`cells not adjacent: ${a.r},${a.c} → ${b.r},${b.c}`);
}

function piecesForPath(path: Cell[]): Piece[] {
  const pieces: Piece[] = [];
  for (let i = 0; i < path.length; i++) {
    const cell = path[i];
    let mask: number;
    if (i === 0) {
      // Entry: W stub off-grid + the side facing the next cell.
      mask = W | (1 << dirBetween(cell, path[i + 1]));
    } else if (i === path.length - 1) {
      // Exit: the side facing the previous cell + S stub off-grid.
      mask = (1 << dirBetween(cell, path[i - 1])) | S;
    } else {
      mask = (1 << dirBetween(cell, path[i - 1])) | (1 << dirBetween(cell, path[i + 1]));
    }
    const piece = PORT_PIECE[mask];
    if (!piece) throw new Error(`no piece for port mask ${mask}`);
    pieces.push(piece);
  }
  return pieces;
}

// ---------------------------------------------------------------------------
// Clue strip — keep each removal only while the board stays unique (FR-10)
// ---------------------------------------------------------------------------

type Stripped = { givens: Clue[]; removed: Clue[] };

export function stripClues(rng: () => number, candidate: Candidate): Stripped {
  const { size, entry, exit, path, pieces } = candidate;
  const idx = (c: Cell): number => c.r * size + c.c;
  const pieceAt = new Map<number, Piece>();
  path.forEach((c, i) => pieceAt.set(idx(c), pieces[i]));

  const givens = new Set<number>(path.map(idx));
  const order = shuffled(
    path.slice(1, -1).map(idx), // never strip the terminals
    rng,
  );
  const removed: Clue[] = [];

  for (const k of order) {
    if (k === idx(entry) || k === idx(exit)) continue;
    givens.delete(k);
    if (countSolutions(toPuzzle(candidate, cluesOf(givens, pieceAt, size)), 2) !== 1) {
      givens.add(k); // restore — the board must stay unique
    } else {
      removed.push({ cell: { r: Math.floor(k / size), c: k % size }, piece: pieceAt.get(k)! });
    }
  }
  return { givens: cluesOf(givens, pieceAt, size), removed };
}

export function cluesOf(set: Set<number>, pieceAt: Map<number, Piece>, size: number): Clue[] {
  return [...set].map((k) => ({
    cell: { r: Math.floor(k / size), c: k % size },
    piece: pieceAt.get(k)!,
  }));
}

export function toPuzzle(candidate: Candidate, givens: Clue[]): PublicBoard {
  return {
    boardId: '',
    date: '',
    size: candidate.size,
    difficulty: 'easy',
    entry: candidate.entry,
    exit: candidate.exit,
    rowCounts: candidate.rowCounts,
    colCounts: candidate.colCounts,
    givens,
  };
}

// ---------------------------------------------------------------------------
// Grade to tier — start from the full clue set and remove clues while the
// board stays solvable within the tier's lookahead budget (FR-11)
// ---------------------------------------------------------------------------

type Graded = { givens: Clue[]; steps: number };

/**
 * Difficulty walks downward from a fully-clued board: every solve runs on a
 * heavily-given board — the cheap direction for the deductive solver — and
 * the published board is the leanest clue set that still grades inside the
 * tier. Supersets of the (uniqueness-proven) stripped set stay unique.
 */
export function gradeToTier(candidate: Candidate, stripped: Stripped, target: Difficulty): Graded | null {
  const budget = tierBudget(target);
  const { size } = candidate;
  const idxOf = (c: Cell): number => c.r * size + c.c;
  const pieceAt = new Map<number, Piece>();
  candidate.path.forEach((c, i) => pieceAt.set(idxOf(c), candidate.pieces[i]));

  const solve = (set: Set<number>): ReturnType<typeof solveDeductively> =>
    solveDeductively(toPuzzle(candidate, cluesOf(set, pieceAt, size)));

  const givens = new Set<number>(candidate.path.map(idxOf));
  // last-stripped comes back first
  const removals = [...stripped.removed].reverse().map((c) => idxOf(c.cell));
  // Stop the walk at the tier's ceiling: easy and medium take the leanest
  // board inside their band; hard takes the FIRST board reaching its floor
  // (5 trials), which keeps the published deduction chain readable.
  const stop = budget.max === Number.POSITIVE_INFINITY ? budget.min : budget.max;

  // The full board is trivially solvable; walk down while in budget.
  let res = solve(givens);
  let best: { set: Set<number>; steps: number; lookahead: number } | null = null;
  if (res.solved && res.lookaheadStepsUsed <= stop) {
    best = { set: new Set(givens), steps: res.steps.length, lookahead: res.lookaheadStepsUsed };
  }

  for (const k of removals) {
    givens.delete(k);
    res = solve(givens);
    if (!res.solved || res.lookaheadStepsUsed > stop) {
      givens.add(k); // crossed the budget — stop here
      break;
    }
    best = { set: new Set(givens), steps: res.steps.length, lookahead: res.lookaheadStepsUsed };
  }

  if (!best || best.lookahead < budget.min) return null; // too easy for the tier
  return { givens: cluesOf(best.set, pieceAt, size), steps: best.steps };
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

function assemble(
  date: string,
  size: number,
  difficulty: Difficulty,
  candidate: Candidate,
  givens: Clue[],
  minDeductionSteps: number,
): Board {
  // Defensive final proof: a superset of clues of a unique board is unique,
  // but the gate is cheap and the requirement absolute (FR-10).
  const n = countSolutions(toPuzzle(candidate, givens), 2);
  if (n !== 1) throw new Error(`uniqueness proof failed for ${date} (count ${n})`);

  const solution = candidate.path.map((cell, i) => ({ cell, piece: candidate.pieces[i] }));
  const givensSorted = [...givens].sort(
    (a, b) => a.cell.r - b.cell.r || a.cell.c - b.cell.c,
  );

  return {
    boardId: `${date}:${size}`,
    date,
    size,
    difficulty,
    entry: candidate.entry,
    exit: candidate.exit,
    rowCounts: [...candidate.rowCounts],
    colCounts: [...candidate.colCounts],
    givens: givensSorted,
    solution,
    minDeductionSteps,
  };
}

// ---------------------------------------------------------------------------
// Exported convenience for tests and tooling
// ---------------------------------------------------------------------------

/** Generate the board for a UTC puzzle date using the §6.4 cadence. */
export function generateBoardForDate(date: string, tier: { difficulty: Difficulty; size: number }): Board {
  return generateBoard({ date, size: tier.size, targetDifficulty: tier.difficulty });
}
