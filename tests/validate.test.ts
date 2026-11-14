import { describe, expect, it } from 'vitest';

import {
  CANONICAL_PIECES,
  PIECE_PORTS,
  compatiblePieces,
  E,
  N,
  S,
  W,
} from '../src/shared/pieces.js';
import type { Cell, Piece, PublicBoard } from '../src/shared/types.js';
import { countSolutions, classify } from '../src/puzzle/solver-exhaustive.js';
import { generateBoard, stripSolution } from '../src/puzzle/generator.js';
import { isSolved, isValidRoute, matchesCounts } from '../src/puzzle/validate.js';

const size = 6;
const entry: Cell = { r: 2, c: 0 };
const exit: Cell = { r: 5, c: 3 };

/**
 * A simple valid route: the W stub enters at (2,0), runs south to (4,0),
 * east to (4,2), south to (5,2), east to the exit's S stub at (5,3).
 */
const route: Array<{ cell: Cell; piece: Piece }> = [
  { cell: { r: 2, c: 0 }, piece: 'SW' }, // W stub + south
  { cell: { r: 3, c: 0 }, piece: 'V' },
  { cell: { r: 4, c: 0 }, piece: 'NE' }, // north + east
  { cell: { r: 4, c: 1 }, piece: 'H' },
  { cell: { r: 4, c: 2 }, piece: 'SW' }, // west + south
  { cell: { r: 5, c: 2 }, piece: 'NE' }, // north + east
  { cell: exit, piece: 'SW' }, // west + S stub
];
const rowCountOk = [0, 0, 1, 1, 3, 2];
const colCountOk = [3, 1, 2, 1, 0, 0];

function pub(partial: Partial<PublicBoard>): PublicBoard {
  return {
    boardId: 'test',
    date: '2026-01-01',
    size,
    difficulty: 'easy',
    entry,
    exit,
    rowCounts: partial.rowCounts ?? rowCountOk,
    colCounts: partial.colCounts ?? colCountOk,
    givens: partial.givens ?? [
      { cell: entry, piece: 'SW' },
      { cell: exit, piece: 'SW' },
    ],
    ...partial,
  };
}

describe('port masks', () => {
  it('matches the workbook table: H=10, V=5, NE=3, ES=6, SW=12, WN=9', () => {
    expect(PIECE_PORTS.H).toBe(W | E);
    expect(PIECE_PORTS.V).toBe(N | S);
    expect(PIECE_PORTS.NE).toBe(N | E);
    expect(PIECE_PORTS.ES).toBe(E | S);
    expect(PIECE_PORTS.SW).toBe(S | W);
    expect(PIECE_PORTS.WN).toBe(W | N);
  });

  it('cycles pieces in canonical order (FR-14)', () => {
    expect(CANONICAL_PIECES).toEqual(['H', 'V', 'NE', 'ES', 'SW', 'WN']);
  });
});

describe('compatiblePieces — the tap cycle never offers a contradicting piece (T-14)', () => {
  const neighbours =
    (grid: Map<string, Piece>, cell: Cell) =>
    (dir: number): 'offgrid' | 'undecided' | 'empty' | 'blocked' | { kind: 'track'; piece: Piece } => {
      const dr = dir === N ? -1 : dir === S ? 1 : 0;
      const dc = dir === W ? -1 : dir === E ? 1 : 0;
      const r = cell.r + dr;
      const c = cell.c + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) return 'offgrid';
      const piece = grid.get(`${r},${c}`);
      return piece ? { kind: 'track', piece } : 'undecided';
    };

  it('offers only pieces facing a placed neighbour', () => {
    // An interior cell with an east neighbour whose W port faces us: only
    // E-porting pieces fit.
    const grid = new Map<string, Piece>([['1,2', 'H']]);
    const options = compatiblePieces(size, { r: 1, c: 1 }, neighbours(grid, { r: 1, c: 1 }));
    expect(options).toEqual(['H', 'NE', 'ES']); // all and only E-porting pieces
  });

  it('rejects pieces whose spare side would leave the neighbour dangling', () => {
    // The south neighbour is a V: its north port points at us, so a piece
    // WITHOUT a south port would leave it dangling.
    const options = compatiblePieces(size, { r: 1, c: 1 }, (dir) =>
      dir === S ? { kind: 'track', piece: 'V' as Piece } : 'undecided',
    );
    expect(options).toEqual(['V', 'ES', 'SW']);
  });

  it('offers no piece whose port would dangle toward a decided-empty cell', () => {
    // Cell (2,0) sits in the entry column: west is off-grid (its stub is
    // legal), east and south are decided empty, north undecided. Only the
    // W-stub piece pointing north survives; H, ES and SW all dangle.
    const options = compatiblePieces(
      size,
      { r: 2, c: 0 },
      (dir) => (dir === W ? 'offgrid' : dir === N ? 'undecided' : 'empty'),
      W,
    );
    expect(options).toEqual(['WN']);
  });

  it('offers nothing when every in-grid neighbour is decided empty', () => {
    const options = compatiblePieces(size, { r: 2, c: 0 }, (dir) => (dir === W ? 'offgrid' : 'empty'), W);
    expect(options).toEqual([]);
  });
});

describe('isValidRoute (T-18 ground truth)', () => {
  it('accepts a simple valid route', () => {
    expect(isValidRoute(size, entry, exit, route).ok).toBe(true);
  });

  it('rejects a closed ring away from the terminals (DR-02)', () => {
    const placements = [
      { cell: { r: 3, c: 0 }, piece: 'NE' as Piece },
      { cell: { r: 3, c: 1 }, piece: 'ES' as Piece },
      { cell: { r: 2, c: 1 }, piece: 'SW' as Piece },
      { cell: { r: 2, c: 0 }, piece: 'WN' as Piece },
    ];
    const v = isValidRoute(size, entry, exit, placements);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(['loop', 'disconnected', 'bad-terminal']).toContain(v.reason);
  });

  it('rejects a dangling port into an empty cell', () => {
    const placements = [
      { cell: entry, piece: 'SW' as Piece },
      { cell: { r: 3, c: 0 }, piece: 'NE' as Piece },
      { cell: exit, piece: 'SW' as Piece },
    ];
    const v = isValidRoute(size, entry, exit, placements);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(['disconnected', 'branch']).toContain(v.reason);
  });

  it('rejects a terminal that does not point off-grid', () => {
    const placements = [
      { cell: entry, piece: 'H' as Piece }, // no W stub
      { cell: exit, piece: 'SW' as Piece },
    ];
    expect(isValidRoute(size, entry, exit, placements).ok).toBe(false);
  });

  it('rejects two separate segments (disconnected)', () => {
    const placements = [
      ...route,
      { cell: { r: 0, c: 4 }, piece: 'H' as Piece },
      { cell: { r: 0, c: 5 }, piece: 'H' as Piece },
    ];
    const v = isValidRoute(size, entry, exit, placements);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toBe('disconnected');
  });
});

describe('matchesCounts (T-18)', () => {
  it('passes on exact tallies', () => {
    expect(matchesCounts(rowCountOk, colCountOk, route).ok).toBe(true);
  });

  it('flags the offending lines only', () => {
    const wrong: typeof rowCountOk = [...rowCountOk];
    wrong[2] = 3; // row 2 carries 1 track cell, not 3
    const v = matchesCounts(wrong, colCountOk, route);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.offendingLines).toEqual([{ axis: 'row', index: 2 }]);
  });
});

describe('exhaustive solver', () => {
  it('classifies an over-constrained board as unsolvable', () => {
    expect(classify(pub({ rowCounts: [0, 0, 5, 1, 3, 2] }))).toBe('unsolvable');
  });

  it('classifies a full-clue board as unique', () => {
    const b = pub({ givens: route.map((p) => ({ cell: p.cell, piece: p.piece })) });
    expect(classify(b)).toBe('unique');
  });

  it('counts at most `limit` solutions', () => {
    const b = pub({});
    expect(countSolutions(b, 1)).toBeLessThanOrEqual(1);
  });
});

describe('generator invariants', () => {
  it('produces a board whose unique solution is the stored one, deterministically (T-13)', () => {
    const a = generateBoard({ date: '2026-11-16', size: 6, targetDifficulty: 'easy' });
    const b = generateBoard({ date: '2026-11-16', size: 6, targetDifficulty: 'easy' });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(countSolutions(stripSolution(a), 2)).toBe(1);
    expect(isSolved(a.size, a.entry, a.exit, a.rowCounts, a.colCounts, a.solution)).toBe(true);
  });

  it('rejects a forged solution (T-18): a tampered route cannot also verify', () => {
    const board = generateBoard({ date: '2026-11-17', size: 7, targetDifficulty: 'medium' });
    const tampered = board.solution.map((p) => ({ ...p }));
    const i = tampered.findIndex((p) => p.piece === 'NE' || p.piece === 'ES' || p.piece === 'SW' || p.piece === 'WN');
    if (i >= 0 && tampered[i]) {
      const swap: Partial<Record<Piece, Piece>> = { NE: 'ES', ES: 'SW', SW: 'WN', WN: 'NE', H: 'V', V: 'H' };
      const cur = tampered[i].piece;
      const next = swap[cur];
      if (next && next !== cur) {
        tampered[i] = { ...tampered[i], piece: next };
        const ok =
          isValidRoute(board.size, board.entry, board.exit, tampered).ok &&
          matchesCounts(board.rowCounts, board.colCounts, tampered).ok;
        // A tampered route satisfying both checks would be a second solution —
        // uniqueness forbids that.
        expect(ok).toBe(false);
      }
    }
  });
});
