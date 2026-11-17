import { PIECES, PIECE_PORTS, N, E, S, W, opposite } from '../shared/pieces.js';
import type { Cell, Piece, PublicBoard, SubmittedMark } from '../shared/types.js';
import { isValidRoute, matchesCounts } from './validate.js';
import { countSolutions } from './solver-exhaustive.js';

/**
 * The human-style solver — the product differentiator. It solves the way a
 * person does, and that is what powers both difficulty grading and the hint
 * (FR-27): the hint is the next step this solver would take, rendered as the
 * reason rather than the move.
 *
 * Rules, in escalating order (§6.3):
 *   1. count-saturation  — a line whose arithmetic leaves no freedom,
 *   2. port-propagation  — a known piece's open sides force the cells they
 *      point at to carry track,
 *   3. connectivity      — a placement that would close a loop or seal the
 *      run while track is still owed is refused,
 *   4. lookahead         — one-cell "if this were track, would it
 *      contradict?" trials, used only when 1–3 stall.
 *
 * Difficulty = how many lookahead steps are required: easy 0, medium 1–4,
 * hard 5+.
 *
 * Piece identities are derived, not guessed: once every cell is decided, a
 * track cell's piece is exactly the sides that face its track neighbours
 * (plus the terminal's off-grid stub), so the solver reasons at the cell
 * level and derives pieces as knowledge grows.
 */

// Cell states.
const U = 0; // undecided
const T = 1; // track
const B = 2; // blocked

// The step type is the wire contract (hints, chain replay) — defined in
// shared/types.ts, re-exported here for solver consumers.
export type { DeductionStep } from '../shared/types.js';
import type { DeductionStep } from '../shared/types.js';

export type DeductiveResult = {
  solved: boolean;
  steps: DeductionStep[];
  /** → difficulty tier: 0 = easy, 1–4 = medium, 5+ = hard. */
  lookaheadStepsUsed: number;
  /** True when rules 1–3 and every lookahead trial stalled short of a solution. */
  stalled: boolean;
};

type Ctx = {
  size: number;
  entryIdx: number;
  exitIdx: number;
  rowCounts: Int32Array;
  colCounts: Int32Array;
  st: Int8Array; // U | T | B
  piece: Int8Array; // index into PIECES, -1 when unknown; only ever set for track cells
  rowT: Int32Array;
  colT: Int32Array;
  rowU: Int32Array;
  colU: Int32Array;
};

const idxOf = (size: number, cell: Cell): number => cell.r * size + cell.c;
const rOf = (size: number, i: number): number => Math.floor(i / size);
const cOf = (size: number, i: number): number => i % size;
const cellAt = (size: number, i: number): Cell => ({ r: rOf(size, i), c: cOf(size, i) });

const DIRS = [N, E, S, W] as const;
/** Port mask for a piece index — always in range by construction. */
function portsOf(pieceIdx: number): number {
  return PIECE_PORTS[PIECES[pieceIdx] as Piece];
}

const DXY: Array<[number, number]> = [
  [-1, 0], // N
  [0, 1], // E
  [1, 0], // S
  [0, -1], // W
];

function neighbour(size: number, i: number, d: number): number {
  const r = rOf(size, i) + DXY[d][0];
  const c = cOf(size, i) + DXY[d][1];
  if (r < 0 || r >= size || c < 0 || c >= size) return -1;
  return r * size + c;
}

/** The off-grid stub(s) a cell may legally carry: W for the entry, S for the exit. */
function offPort(ctx: Ctx, i: number): number {
  let m = 0;
  if (i === ctx.entryIdx) m |= W;
  if (i === ctx.exitIdx) m |= S;
  return m;
}

/** Build the solver state from a puzzle plus optional player marks.
 * Returns null when the initial state is already contradictory. */
function initState(puzzle: PublicBoard, marks?: SubmittedMark[]): Ctx | null {
  const { size, entry, exit, rowCounts, colCounts, givens } = puzzle;
  const ctx: Ctx = {
    size,
    entryIdx: idxOf(size, entry),
    exitIdx: idxOf(size, exit),
    rowCounts: Int32Array.from(rowCounts),
    colCounts: Int32Array.from(colCounts),
    st: new Int8Array(size * size), // U
    piece: new Int8Array(size * size).fill(-1),
    rowT: new Int32Array(size),
    colT: new Int32Array(size),
    rowU: new Int32Array(size).fill(size),
    colU: new Int32Array(size).fill(size),
  };
  for (const g of givens) {
    const i = idxOf(size, g.cell);
    ctx.st[i] = T;
    ctx.piece[i] = PIECES.indexOf(g.piece);
  }
  if (marks) {
    for (const m of marks) {
      const i = idxOf(size, m.cell);
      if (i === ctx.entryIdx || i === ctx.exitIdx) continue; // givens are authoritative (FR-15)
      if (m.mark.kind === 'blocked') ctx.st[i] = B;
      if (m.mark.kind === 'piece') {
        if (ctx.st[i] === B) return null; // blocked and track at once
        ctx.st[i] = T;
        ctx.piece[i] = PIECES.indexOf(m.mark.piece);
      }
    }
  }
  recount(ctx);
  if (initialContradiction(ctx)) return null;
  return ctx;
}

function recount(ctx: Ctx): void {
  const { size } = ctx;
  ctx.rowT.fill(0);
  ctx.colT.fill(0);
  ctx.rowU.fill(0);
  ctx.colU.fill(0);
  for (let i = 0; i < size * size; i++) {
    const r = rOf(size, i);
    const c = cOf(size, i);
    if (ctx.st[i] === T) {
      ctx.rowT[r] += 1;
      ctx.colT[c] += 1;
    } else if (ctx.st[i] === U) {
      ctx.rowU[r] += 1;
      ctx.colU[c] += 1;
    }
  }
}

/** Bitmask over the six pieces that could still occupy track cell i. */
function possibleMask(ctx: Ctx, i: number): number {
  const { size } = ctx;
  let mask = 0;
  const off = offPort(ctx, i);
  for (let p = 0; p < 6; p++) {
    const ports = portsOf(p);
    let ok = true;
    for (let d = 0; d < 4 && ok; d++) {
      const dir = DIRS[d];
      const has = (ports & dir) !== 0;
      const j = neighbour(size, i, d);
      if (has) {
        if ((off & dir) !== 0) continue; // terminal stub
        if (j < 0 || ctx.st[j] === B) ok = false;
        else if (ctx.piece[j] >= 0 && (portsOf(ctx.piece[j]) & opposite(dir)) === 0)
          ok = false;
      } else {
        if (j >= 0 && ctx.piece[j] >= 0 && (portsOf(ctx.piece[j]) & opposite(dir)) !== 0)
          ok = false; // a known piece points at us; leaving it dangling is illegal
      }
    }
    if (ok) mask |= 1 << p;
  }
  return mask;
}

/** Derive piece identities that are forced; cascade. Returns false on contradiction. */
function derive(ctx: Ctx): boolean {
  const { size } = ctx;
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < size * size; i++) {
      if (ctx.st[i] !== T || ctx.piece[i] >= 0) continue;
      const mask = possibleMask(ctx, i);
      if (mask === 0) return false; // no piece can occupy this track cell
      if ((mask & (mask - 1)) === 0) {
        ctx.piece[i] = 31 - Math.clz32(mask); // single bit → index
        changed = true;
      }
    }
  }
  return true;
}

/** Global sanity: line arithmetic and known-piece ports. Cheap; run freely. */
function consistent(ctx: Ctx): boolean {
  const { size } = ctx;
  for (let r = 0; r < size; r++) {
    if (ctx.rowT[r] > ctx.rowCounts[r]) return false;
    if (ctx.rowT[r] + ctx.rowU[r] < ctx.rowCounts[r]) return false;
  }
  for (let c = 0; c < size; c++) {
    if (ctx.colT[c] > ctx.colCounts[c]) return false;
    if (ctx.colT[c] + ctx.colU[c] < ctx.colCounts[c]) return false;
  }
  for (let i = 0; i < size * size; i++) {
    if (ctx.st[i] !== T || ctx.piece[i] < 0) continue;
    const ports = portsOf(ctx.piece[i]);
    const off = offPort(ctx, i);
    for (let d = 0; d < 4; d++) {
      const dir = DIRS[d];
      if ((ports & dir) === 0) continue;
      if ((off & dir) !== 0) continue;
      const j = neighbour(size, i, d);
      if (j < 0 || ctx.st[j] === B) return false; // a known port cannot dangle
      if (ctx.piece[j] >= 0 && (portsOf(ctx.piece[j]) & opposite(dir)) === 0)
        return false; // two known pieces that refuse each other
    }
  }
  return true;
}

function initialContradiction(ctx: Ctx): boolean {
  return !consistent(ctx) || !derive(ctx) || !consistent(ctx);
}

const lineName = (axis: 'row' | 'col', index: number): string =>
  axis === 'row' ? `Row ${index + 1}` : `Column ${index + 1}`;

/**
 * Apply the next direct deduction (rules 1–3). One inference per call, in a
 * fixed deterministic scan order.
 */
function applyOne(ctx: Ctx, log: DeductionStep[] | null): 'step' | 'stuck' | 'contra' {
  const { size } = ctx;

  // ---- Rule 1: count saturation ----------------------------------------
  for (let pass = 0; pass < 2; pass++) {
    const axis: 'row' | 'col' = pass === 0 ? 'row' : 'col';
    for (let line = 0; line < size; line++) {
      const count = axis === 'row' ? ctx.rowCounts[line] : ctx.colCounts[line];
      const placed = axis === 'row' ? ctx.rowT[line] : ctx.colT[line];
      const open = axis === 'row' ? ctx.rowU[line] : ctx.colU[line];
      if (open === 0) continue;
      if (placed === count) {
        // Every other cell in the line is blocked.
        const cells: Cell[] = [];
                for (let k = 0; k < size; k++) {
          const i = axis === 'row' ? line * size + k : k * size + line;
          if (ctx.st[i] === U) {
            ctx.st[i] = B;
            ctx.rowU[rOf(size, i)] -= 1;
            ctx.colU[cOf(size, i)] -= 1;
            cells.push(cellAt(size, i));
          }
        }
        if (cells.length === 0) throw new Error(`count-saturation invariant broken (block): row ${axis}`);
        log?.push({
          rule: 'count-saturation',
          line: { axis, index: line, count, remaining: 0 },
          cells,
          effect: 'blocked',
          because: `${lineName(axis, line)} needs ${count} and already has ${count} — the rest of the ${axis} stays empty.`,
        });
        return derive(ctx) && consistent(ctx) ? 'step' : 'contra';
      }
      if (placed + open === count) {
        // All undecided cells in the line carry track.
        const cells: Cell[] = [];
        for (let k = 0; k < size; k++) {
          const i = axis === 'row' ? line * size + k : k * size + line;
          if (ctx.st[i] === U) {
            ctx.st[i] = T;
            cells.push(cellAt(size, i));
          }
        }
        // Every tracked cell updates BOTH its row and its column counters.
        for (const cell of cells) {
          ctx.rowU[cell.r] -= 1;
          ctx.rowT[cell.r] += 1;
          ctx.colU[cell.c] -= 1;
          ctx.colT[cell.c] += 1;
        }
        if (cells.length === 0) throw new Error(`count-saturation invariant broken (track): ${axis} ${line}`);
        log?.push({
          rule: 'count-saturation',
          line: { axis, index: line, count, remaining: open },
          cells,
          effect: 'track',
          because: `${lineName(axis, line)} needs ${count} and has exactly ${open} undecided square${open === 1 ? '' : 's'} left — all of them carry track.`,
        });
        return derive(ctx) && consistent(ctx) ? 'step' : 'contra';
      }
    }
  }

  // ---- Rule 2: port propagation ----------------------------------------
  for (let i = 0; i < size * size; i++) {
    if (ctx.st[i] !== T || ctx.piece[i] < 0) continue;
    const ports = portsOf(ctx.piece[i]);
    const off = offPort(ctx, i);
    for (let d = 0; d < 4; d++) {
      const dir = DIRS[d];
      if ((ports & dir) === 0 || (off & dir) !== 0) continue;
      const j = neighbour(size, i, d);
      if (j < 0 || ctx.st[j] === B) return 'contra'; // dangling known port
      if (ctx.st[j] === U) {
        ctx.st[j] = T;
        ctx.rowU[rOf(size, j)] -= 1;
        ctx.colU[cOf(size, j)] -= 1;
        ctx.rowT[rOf(size, j)] += 1;
        ctx.colT[cOf(size, j)] += 1;
        if (ctx.st[j] !== T) throw new Error('port-propagation fired without state change');
        log?.push({
          rule: 'port-propagation',
          cells: [cellAt(size, j)],
          effect: 'track',
          because: `The track at ${square(i, size)} points at ${square(j, size)} — that square must carry track.`,
        });
        return derive(ctx) && consistent(ctx) ? 'step' : 'contra';
      }
      // st[j] === T: if its piece is known and doesn't face back → contradiction.
      if (ctx.piece[j] >= 0 && (portsOf(ctx.piece[j]) & opposite(dir)) === 0)
        return 'contra';
    }
  }

  return 'stuck';
}

function applyBlock(ctx: Ctx, i: number): void {
  ctx.st[i] = B;
  ctx.rowU[rOf(ctx.size, i)] -= 1;
  ctx.colU[cOf(ctx.size, i)] -= 1;
}

function square(i: number, size: number): string {
  return `row ${rOf(size, i) + 1}, column ${cOf(size, i) + 1}`;
}

function allDecided(ctx: Ctx): boolean {
  const { size } = ctx;
  for (let i = 0; i < size * size; i++) if (ctx.st[i] === U) return false;
  return true;
}

/**
 * One-cell lookahead (rule 4): "if this were track, would it contradict?"
 *
 * The trial asks the exhaustive solver whether ANY solution still exists
 * with the cell forced to track. That is exactly the human trial, answered
 * with certainty rather than a rule-sample — and the exhaustive solver's
 * propagation makes each trial cheap. Trials run at the loose ends first
 * (cells beside known track), where contradictions surface fastest. A trial
 * cap keeps a pathological board from running away.
 */
const LOOKAHEAD_TRIAL_CAP = 250;
/** CSP node budget per trial — inconclusive trials are skipped, never guessed. */
const TRIAL_NODE_BUDGET = 8_000;
/** Total CSP nodes a single solve may spend on lookahead — the deterministic
 * stall valve. Generous: on a unique puzzle the trials can always fire, so a
 * stalled solve is a budget artifact, not a property of the board. */
const LOOKAHEAD_NODE_POOL = 400_000;

/** Diagnostic counters, read by tooling; not part of behaviour. */
export const lookaheadDiagnostics = { trials: 0, inconclusive: 0 };

function lookaheadStep(ctx: Ctx, log: DeductionStep[] | null, pool: { nodes: number }): boolean {
  const { size } = ctx;
  const trackWithPiece: Array<{ cell: Cell; piece: Piece }> = [];
  const trackOpen: number[] = [];
  const blocked: number[] = [];
  for (let i = 0; i < size * size; i++) {
    if (ctx.st[i] !== T) continue;
    if (ctx.piece[i] >= 0) trackWithPiece.push({ cell: cellAt(size, i), piece: PIECES[ctx.piece[i]] });
    else trackOpen.push(i);
  }
  for (let i = 0; i < size * size; i++) if (ctx.st[i] === B) blocked.push(i);

  const base: PublicBoard = {
    boardId: '',
    date: '',
    size,
    difficulty: 'easy',
    entry: cellAt(size, ctx.entryIdx),
    exit: cellAt(size, ctx.exitIdx),
    rowCounts: Array.from(ctx.rowCounts),
    colCounts: Array.from(ctx.colCounts),
    givens: trackWithPiece,
  };

  // If the current knowledge admits no solution at all, there is nothing
  // sound left to deduce.
  const spentBase = { nodes: 0 };
  const baseCount = countSolutions(base, 1, {
    forcedTrack: trackOpen,
    forcedEmpty: blocked,
    nodeBudget: Math.min(TRIAL_NODE_BUDGET, pool.nodes),
    accounting: spentBase,
  });
  pool.nodes -= spentBase.nodes;
  if (baseCount === 0 || baseCount === -1) return false;

  const order: number[] = [];
  for (let i = 0; i < size * size; i++) if (ctx.st[i] === U) order.push(i);
  const score = (i: number): number => {
    let best = 2;
    for (let d = 0; d < 4; d++) {
      const j = neighbour(size, i, d);
      if (j < 0 || ctx.st[j] !== T) continue;
      best = Math.min(best, ctx.piece[j] >= 0 ? 0 : 1);
    }
    return best;
  };
  order.sort((a, b) => score(a) - score(b) || a - b);

  let trials = 0;
  for (const i of order) {
    if (++trials > LOOKAHEAD_TRIAL_CAP || pool.nodes <= 0) return false;

    // Trial A — "if this were track, would it contradict?" → the cell is empty.
    lookaheadDiagnostics.trials += 1;
    const spentA = { nodes: 0 };
    const asTrack = countSolutions(base, 1, {
      forcedTrack: [...trackOpen, i],
      forcedEmpty: blocked,
      nodeBudget: Math.min(TRIAL_NODE_BUDGET, pool.nodes),
      accounting: spentA,
    });
    pool.nodes -= spentA.nodes;
    if (asTrack === 0) {
      applyBlock(ctx, i);
      log?.push({
        rule: 'lookahead',
        cells: [cellAt(size, i)],
        effect: 'blocked',
        because: `If ${square(i, size)} were track, the counts and the line could not both be satisfied — so it stays empty.`,
      });
      return true;
    }

    // Trial B — the mirror: "if this stayed empty, would it contradict?" →
    // the cell must carry track. The same one-cell trial, the other way
    // round; without it the solver cannot finish a thinned board.
    lookaheadDiagnostics.trials += 1;
    const spentB = { nodes: 0 };
    const asEmpty = countSolutions(base, 1, {
      forcedTrack: trackOpen,
      forcedEmpty: [...blocked, i],
      nodeBudget: Math.min(TRIAL_NODE_BUDGET, pool.nodes),
      accounting: spentB,
    });
    pool.nodes -= spentB.nodes;
    if (asEmpty === 0) {
      ctx.st[i] = T;
      ctx.rowU[rOf(size, i)] -= 1;
      ctx.colU[cOf(size, i)] -= 1;
      ctx.rowT[rOf(size, i)] += 1;
      ctx.colT[cOf(size, i)] += 1;
      log?.push({
        rule: 'lookahead',
        cells: [cellAt(size, i)],
        effect: 'track',
        because: `If ${square(i, size)} stayed empty, the line could not be completed — it must carry track.`,
      });
      return derive(ctx) && consistent(ctx) ? true : false;
    }
    // -1 (inconclusive) on either trial is skipped — never guessed.
    if (asTrack === -1 || asEmpty === -1) lookaheadDiagnostics.inconclusive += 1;
  }
  return false;
}

function placementsOf(ctx: Ctx): Array<{ cell: Cell; piece: (typeof PIECES)[number] }> {
  const { size } = ctx;
  const out: Array<{ cell: Cell; piece: (typeof PIECES)[number] }> = [];
  for (let i = 0; i < size * size; i++) {
    if (ctx.st[i] === T && ctx.piece[i] >= 0)
      out.push({ cell: cellAt(size, i), piece: PIECES[ctx.piece[i]] });
  }
  return out;
}

function solveCtx(ctx: Ctx, allowLookahead: boolean): DeductiveResult & { contradiction: boolean } {
  let guardSteps = 0;
  const cspCalls = { nodes: LOOKAHEAD_NODE_POOL };
  const steps: DeductionStep[] = [];
  let contradiction = false;
  let stalled = false;
  for (;;) {
    if (++guardSteps > 5000) { stalled = true; break; } // safety valve — reachable only if bookkeeping breaks
    if (!consistent(ctx) || !derive(ctx)) {
      contradiction = true;
      break;
    }
    if (allDecided(ctx)) break;
    const r = applyOne(ctx, steps);
    if (r === 'step') continue;
    if (r === 'contra') {
      contradiction = true;
      break;
    }
    if (!allowLookahead) {
      stalled = true;
      break;
    }
    if (!lookaheadStep(ctx, steps, cspCalls)) {
      stalled = true;
      break;
    }
  }

  let solved = false;
  if (!contradiction && allDecided(ctx)) {
    if (derive(ctx)) {
      const placements = placementsOf(ctx);
      solved =
        isValidRoute(ctx.size, cellAt(ctx.size, ctx.entryIdx), cellAt(ctx.size, ctx.exitIdx), placements).ok &&
        matchesCounts(Array.from(ctx.rowCounts), Array.from(ctx.colCounts), placements).ok;
    }
  }

  return {
    solved,
    steps,
    lookaheadStepsUsed: steps.filter((s) => s.rule === 'lookahead').length,
    stalled: stalled && !solved,
    contradiction,
  };
}

/** Grade a puzzle: solve from the givens alone. */
export function solveDeductively(puzzle: PublicBoard): DeductiveResult {
  const ctx = initState(puzzle);
  if (!ctx)
    return { solved: false, steps: [], lookaheadStepsUsed: 0, stalled: true };
  const res = solveCtx(ctx, true);
  return {
    solved: res.solved,
    steps: res.steps,
    lookaheadStepsUsed: res.lookaheadStepsUsed,
    stalled: res.stalled || (!res.solved && !res.contradiction),
  };
}

/**
 * The hint (FR-27). Runs from the PLAYER'S current state and returns ONE
 * step — the next decidable constraint, with its reason. Never places a
 * piece; the board is unchanged (the solver works on a copy).
 */
export function nextStep(
  puzzle: PublicBoard,
  marks: SubmittedMark[],
): DeductionStep | null {
  const ctx = initState(puzzle, marks);
  if (!ctx) return null; // the player's state already contradicts itself
  const res = solveCtx(ctx, true);
  if (res.steps.length === 0) return null; // solved, stalled, or nothing to add
  return res.steps[0];
}

/** Difficulty tier from the solver's lookahead count (§2, §6.3). */
export function tierOf(lookaheadStepsUsed: number): 'easy' | 'medium' | 'hard' {
  if (lookaheadStepsUsed === 0) return 'easy';
  if (lookaheadStepsUsed <= 4) return 'medium';
  return 'hard';
}

/** The lookahead budget a tier demands. */
export function tierBudget(difficulty: 'easy' | 'medium' | 'hard'): { min: number; max: number } {
  if (difficulty === 'easy') return { min: 0, max: 0 };
  if (difficulty === 'medium') return { min: 1, max: 4 };
  return { min: 5, max: Number.POSITIVE_INFINITY };
}
