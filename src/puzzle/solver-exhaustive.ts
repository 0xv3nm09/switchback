import { PIECES, PIECE_PORTS, N, E, S, W, opposite } from '../shared/pieces.js';
import type { Piece, PublicBoard } from '../shared/types.js';
import { isValidRoute, matchesCounts } from './validate.js';

/**
 * Exhaustive CSP solver — uniqueness only, never a player request (FR-10).
 *
 * Counts assignments of pieces/empty to the undecided cells that satisfy:
 *   - every placed piece's ports are matched by the facing neighbour,
 *     except the two terminal off-grid stubs,
 *   - row and column track counts are exact,
 *   - the track forms a single path from entry to exit (no branch, no loop).
 *
 * The search is MRV over per-cell value domains (bit 0 = empty, bits 1–6 =
 * pieces) with full constraint propagation to a fixpoint after every
 * assignment:
 *   - port matching prunes neighbour domains in both directions,
 *   - line saturation forces undecided cells to empty or track,
 *   - forced singletons are assigned immediately and cascade,
 *   - union-find over placed pieces prunes closed rings and a terminal run
 *     sealing itself while counts still owe track.
 *
 * All propagation rules are sound — they never eliminate the true solution —
 * so the leaf count is exact. State is undone with per-depth snapshots.
 */

const UNDECIDED = -1;
const EMPTY = 0;

/** Sentinel thrown to unwind the search when the node budget is spent. */
const NODE_BUDGET_EXCEEDED = Symbol('node-budget-exceeded');

const EMPTY_BIT = 1;
const pieceBit = (p: number): number => 1 << (p + 1);
const ALL_VALUES = 0b1111111;

/** Mask of piece-bits whose ports include direction index d (N=0,E=1,S=2,W=3). */
const FACING: number[] = (() => {
  const dirs = [N, E, S, W];
  return dirs.map((dir) => {
    let m = 0;
    for (let p = 0; p < 6; p++) if ((PIECE_PORTS[PIECES[p]] & dir) !== 0) m |= pieceBit(p);
    return m;
  });
})();
const OPP = [2, 3, 0, 1]; // opposite direction index

const popcount = (v: number): number => {
  let c = 0;
  while (v) {
    v &= v - 1;
    c++;
  }
  return c;
};

/**
 * Count solutions, stopping at `limit`. With `opts.nodeBudget`, the search
 * gives up after that many nodes and returns -1 (INCONCLUSIVE — neither 0
 * nor a count). Callers that need an exact answer omit the budget; callers
 * using the solver as an oracle treat -1 as "no deduction available".
 */
export function countSolutions(
  puzzle: PublicBoard,
  limit: number,
  opts?: {
    forcedTrack?: number[];
    forcedEmpty?: number[];
    nodeBudget?: number;
    /** Receives the exact node count spent — deterministic, for pools. */
    accounting?: { nodes: number };
  },
): number {
  const { size, entry, exit, rowCounts, colCounts, givens } = puzzle;
  const n2 = size * size;
  const requiredTotal = rowCounts.reduce((a, b) => a + b, 0);

  // values: UNDECIDED | EMPTY | 1..6 (piece index + 1)
  const values = new Int8Array(n2).fill(UNDECIDED);
  const dom = new Int16Array(n2).fill(ALL_VALUES);
  const nb = new Int16Array(n2 * 4);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const i = r * size + c;
      nb[i * 4 + 0] = r > 0 ? i - size : -1;
      nb[i * 4 + 1] = c < size - 1 ? i + 1 : -1;
      nb[i * 4 + 2] = r < size - 1 ? i + size : -1;
      nb[i * 4 + 3] = c > 0 ? i - 1 : -1;
    }
  }
  const DIRS = [N, E, S, W];
  const offPort = new Int8Array(n2);
  offPort[entry.r * size + entry.c] |= W;
  offPort[exit.r * size + exit.c] |= S;

  const rowPlaced = new Int32Array(size);
  const colPlaced = new Int32Array(size);
  const rowOpen = new Int32Array(size).fill(size);
  const colOpen = new Int32Array(size).fill(size);

  // Union-find over placed pieces, per-root open ends and terminal bitmask.
  const parent = new Int32Array(n2).fill(-1);
  const sz = new Int32Array(n2);
  const openEnds = new Int32Array(n2);
  const term = new Int8Array(n2);
  let totalPlaced = 0;

  const find = (x: number): number => {
    while (parent[x] !== x) x = parent[x];
    return x;
  };


  const snap = () => ({
    values: values.slice(),
    dom: dom.slice(),
    rowPlaced: rowPlaced.slice(),
    colPlaced: colPlaced.slice(),
    rowOpen: rowOpen.slice(),
    colOpen: colOpen.slice(),
    parent: parent.slice(),
    sz: sz.slice(),
    openEnds: openEnds.slice(),
    term: term.slice(),
    totalPlaced,
  });
  type Snap = ReturnType<typeof snap>;
  const restore = (s: Snap): void => {
    values.set(s.values);
    dom.set(s.dom);
    rowPlaced.set(s.rowPlaced);
    colPlaced.set(s.colPlaced);
    rowOpen.set(s.rowOpen);
    colOpen.set(s.colOpen);
    parent.set(s.parent);
    sz.set(s.sz);
    openEnds.set(s.openEnds);
    term.set(s.term);
    totalPlaced = s.totalPlaced;
  };

  /**
   * Assign a settled value to an undecided cell (propagation or search).
   * Returns false on any constraint violation.
   */
  const assign = (i: number, val: number, queue: number[]): boolean => {
    // Already decided: idempotent when the value agrees, contradiction when
    // it does not. Propagation often settles a cell before its own given is
    // reached — the given must not double-count it.
    if (values[i] !== UNDECIDED) return values[i] === val;
    const r = Math.floor(i / size);
    const c = i % size;
    if (val === EMPTY) {
      values[i] = EMPTY;
      dom[i] = EMPTY_BIT;
      rowOpen[r] -= 1;
      colOpen[c] -= 1;
      // A placed piece pointing at us would now dangle.
      for (let d = 0; d < 4; d++) {
        const j = nb[i * 4 + d];
        if (j < 0) continue;
        if (values[j] > 0 && (PIECE_PORTS[PIECES[values[j] - 1]] & opposite(DIRS[d])) !== 0)
          return false;
      }
      if (rowPlaced[r] + rowOpen[r] < rowCounts[r]) return false;
      if (colPlaced[c] + colOpen[c] < colCounts[c]) return false;
      queueLine(r, c, queue);
      return true;
    }

    const piece = PIECES[val - 1];
    const ports = PIECE_PORTS[piece];
    values[i] = val;
    dom[i] = pieceBit(val - 1);
    rowPlaced[r] += 1;
    colPlaced[c] += 1;
    rowOpen[r] -= 1;
    colOpen[c] -= 1;
    totalPlaced += 1;
    if (rowPlaced[r] > rowCounts[r] || colPlaced[c] > colCounts[c]) return false;

    // Union-find: new component, absorb matched neighbours.
    parent[i] = i;
    sz[i] = 1;
    term[i] = i === entry.r * size + entry.c ? 1 : i === exit.r * size + exit.c ? 2 : 0;
    let open = 0;
    const matchedRoots = new Map<number, number>();
    for (let d = 0; d < 4; d++) {
      const dir = DIRS[d];
      if ((ports & dir) === 0) continue;
      if ((offPort[i] & dir) !== 0) continue; // terminal stub — never an open end
      const j = nb[i * 4 + d];
      if (j < 0) return false; // port out of grid
      const vj = values[j];
      if (vj === UNDECIDED) {
        // The facing neighbour must be track with a facing piece.
        dom[j] &= FACING[OPP[d]];
        if (dom[j] === 0) return false;
        queue.push(j);
        open += 1;
      } else if (vj > 0) {
        if ((PIECE_PORTS[PIECES[vj - 1]] & opposite(dir)) === 0) return false;
        const rj = find(j);
        matchedRoots.set(rj, (matchedRoots.get(rj) ?? 0) + 1);
      }
      // vj === EMPTY: port into a decided-empty cell — dangling.
      if (vj === EMPTY) return false;
    }
    let sumEnds = 0;
    let sumTerm = 0;
    let sumSize = 1;
    for (const [rj, endsIntoIt] of matchedRoots) {
      sumEnds += openEnds[rj] - endsIntoIt;
      sumTerm |= term[rj];
      sumSize += sz[rj];
      parent[rj] = i;
    }
    sz[i] = sumSize;
    term[i] |= sumTerm;
    openEnds[i] = sumEnds + open;

    const ends = openEnds[i];
    const hasT = term[i];
    if (ends === 0 && hasT === 0) return false; // closed ring
    if (ends === 0 && hasT !== 0 && totalPlaced < requiredTotal) return false; // sealed early

    // Propagate ports to undecided neighbours: non-port sides must not face us.
    for (let d = 0; d < 4; d++) {
      const dir = DIRS[d];
      if ((ports & dir) !== 0) continue;
      const j = nb[i * 4 + d];
      if (j < 0 || values[j] !== UNDECIDED) continue;
      dom[j] &= ~FACING[OPP[d]];
      if (dom[j] === 0) return false;
      queue.push(j);
    }

    queueLine(r, c, queue);
    return true;
  };

  /** Queue the row and column of a cell for saturation checks. */
  const queueLine = (r: number, c: number, queue: number[]): void => {
    for (let k = 0; k < size; k++) {
      queue.push(r * size + k);
      queue.push(k * size + c);
    }
  };

  /** Propagate to fixpoint. Returns false on contradiction. */
  const propagate = (): boolean => {
    const queue: number[] = [];
    for (let i = 0; i < n2; i++) queue.push(i); // initial full pass
    let head = 0;
    const queued = new Uint8Array(n2);
    const push = (i: number): void => {
      if (!queued[i]) {
        queued[i] = 1;
        queue.push(i);
      }
    };
    // Seed with initial line saturation.
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) push(r * size + c);

    const process = (i: number): boolean => {
      const r = Math.floor(i / size);
      const c = i % size;
      if (dom[i] === 0) return false;

      if (values[i] === UNDECIDED) {
        // Line saturation: the line's arithmetic restricts this cell.
        const placed = rowPlaced[r];
        const open = rowOpen[r];
        if (placed === rowCounts[r]) {
          dom[i] &= EMPTY_BIT;
          if (dom[i] === 0) return false;
        } else if (placed + open === rowCounts[r]) {
          dom[i] &= ~EMPTY_BIT;
          if (dom[i] === 0) return false;
        }
        const placedC = colPlaced[c];
        const openC = colOpen[c];
        if (placedC === colCounts[c]) {
          dom[i] &= EMPTY_BIT;
          if (dom[i] === 0) return false;
        } else if (placedC + openC === colCounts[c]) {
          dom[i] &= ~EMPTY_BIT;
          if (dom[i] === 0) return false;
        }
        // Forced singletons settle.
        if (dom[i] !== EMPTY_BIT && popcount(dom[i]) === 1) {
          const bit = dom[i];
          const p = 31 - Math.clz32(bit) - 1; // piece index
          queued[i] = 0;
          return assign(i, p + 1, queue);
        }
        if (dom[i] === EMPTY_BIT) {
          queued[i] = 0;
          return assign(i, EMPTY, queue);
        }
      }
      return true;
    };

    while (head < queue.length) {
      const i = queue[head++];
      queued[i] = 0;
      if (!process(i)) return false;
    }
    return true;
  };

  const finalValid = (): boolean => {
    const placements: Array<{ cell: { r: number; c: number }; piece: Piece }> = [];
    for (let i = 0; i < n2; i++) {
      if (values[i] > 0)
        placements.push({
          cell: { r: Math.floor(i / size), c: i % size },
          piece: PIECES[values[i] - 1],
        });
    }
    return (
      isValidRoute(size, entry, exit, placements).ok &&
      matchesCounts(rowCounts, colCounts, placements).ok
    );
  };

  // Place givens and propagate. A conflicting given set is unsolvable.
  for (const g of givens) {
    const i = g.cell.r * size + g.cell.c;
    const val = PIECES.indexOf(g.piece) + 1;
    const queue: number[] = [];
    if (!assign(i, val, queue) || !propagate()) return 0;
  }
  if (opts?.forcedTrack) {
    for (const i of opts.forcedTrack) {
      if (values[i] !== UNDECIDED) continue;
      dom[i] &= ~EMPTY_BIT; // must carry track, piece open
      if (dom[i] === 0) return 0;
    }
  }
  if (opts?.forcedEmpty) {
    for (const i of opts.forcedEmpty) {
      if (values[i] !== UNDECIDED) continue;
      dom[i] = EMPTY_BIT; // must stay empty
    }
  }
  if (!propagate()) return 0;

  let found = 0;
  let nodes = 0;

  const dfs = (): void => {
    nodes += 1;
    if (opts?.accounting) opts.accounting.nodes += 1;
    if (opts?.nodeBudget !== undefined && nodes > opts.nodeBudget) throw NODE_BUDGET_EXCEEDED;
    let best = -1;
    let bestCount = 8;
    let bestHasPlacedNb = false;
    for (let i = 0; i < n2; i++) {
      if (values[i] !== UNDECIDED) continue;
      const count = popcount(dom[i]);
      if (count === 0) return; // forward check
      const hasPlacedNb =
        (nb[i * 4] >= 0 && values[nb[i * 4]] !== UNDECIDED) ||
        (nb[i * 4 + 1] >= 0 && values[nb[i * 4 + 1]] !== UNDECIDED) ||
        (nb[i * 4 + 2] >= 0 && values[nb[i * 4 + 2]] !== UNDECIDED) ||
        (nb[i * 4 + 3] >= 0 && values[nb[i * 4 + 3]] !== UNDECIDED);
      if (count < bestCount || (count === bestCount && hasPlacedNb && !bestHasPlacedNb)) {
        best = i;
        bestCount = count;
        bestHasPlacedNb = hasPlacedNb;
      }
    }
    if (best < 0) {
      if (finalValid()) found += 1;
      return;
    }

    const snap0 = snap();
    // Value order: near placed track, pieces first; far away, empty first.
    const bits: number[] = [];
    for (let b = 0; b < 7; b++) if (dom[best] & (1 << b)) bits.push(1 << b);
    const emptyFirst = !bestHasPlacedNb;
    if (emptyFirst) bits.reverse();

    for (const bit of bits) {
      const val = bit === EMPTY_BIT ? EMPTY : 31 - Math.clz32(bit) - 1 + 1;
      const queue: number[] = [];
      if (assign(best, val, queue) && propagate()) {
        if (values.every((v) => v !== UNDECIDED)) {
          if (finalValid()) found += 1;
        } else {
          dfs();
        }
      }
      restore(snap0);
      if (found >= limit) return;
    }
  };

  try {
    dfs();
  } catch (e) {
    if (e === NODE_BUDGET_EXCEEDED) return -1;
    throw e;
  }
  return found;
}

export function classify(puzzle: PublicBoard): 'unsolvable' | 'unique' | 'multiple' {
  const n = countSolutions(puzzle, 2);
  if (n === 0) return 'unsolvable';
  if (n === 1) return 'unique';
  return 'multiple';
}
