/**
 * The wire types of Switchback. Shared by client and server — this module
 * must never import anything platform-specific (lint-enforced).
 */

/** A track segment joining exactly two of a cell's four sides. */
export type Piece = 'H' | 'V' | 'NE' | 'ES' | 'SW' | 'WN';

/** A cell's open sides as a 4-bit integer: N=1, E=2, S=4, W=8. */
export type PortMask = number;

/** One grid square, addressed {r, c} zero-indexed from top-left. */
export type Cell = { r: number; c: number };

/** A player's decision for one cell. Blocked (X) is a deduction aid only —
 * it is never submitted as track and never scored. */
export type Mark = { kind: 'empty' } | { kind: 'blocked' } | { kind: 'piece'; piece: Piece };

export type Difficulty = 'easy' | 'medium' | 'hard';

/** What the SERVER holds. Never serialized to a client (FR-18). */
export type Board = {
  /** `${date}:${size}` */
  boardId: string;
  /** YYYY-MM-DD, UTC puzzle date */
  date: string;
  /** 6 | 7 | 8 */
  size: number;
  difficulty: Difficulty;
  /** Left column. Its piece always carries the W (off-grid) port. */
  entry: Cell;
  /** Bottom row. Its piece always carries the S (off-grid) port. */
  exit: Cell;
  /** Track cells per row, indexed by row. */
  rowCounts: number[];
  /** Track cells per column, indexed by column. */
  colCounts: number[];
  /** Pre-placed pieces. Immutable to the player (FR-15). Always includes both terminals. */
  givens: Array<{ cell: Cell; piece: Piece }>;
  /** SERVER ONLY. The unique solution, as piece placements. */
  solution: Array<{ cell: Cell; piece: Piece }>;
  /** Deduction steps the human-style solver needed — the floor for the
   * anti-cheat completion-time check (fail-case 9). */
  minDeductionSteps: number;
};

/** What the CLIENT receives. Structurally cannot contain the solution. */
export type PublicBoard = Omit<Board, 'solution' | 'minDeductionSteps'>;

/** One placement as submitted to /api/verify. Cells carrying givens are
 * ignored server-side — the authoritative given is merged instead. */
export type Placement = { cell: Cell; piece: Piece };

/** A player mark as submitted to /api/hint: the solver runs from the
 * player's current state. */
export type SubmittedMark = { cell: Cell; mark: Mark };

/**
 * One human-style deduction step. The wire form of both the hint (FR-27)
 * and the deduction-chain replay (FR-28). `because` is a human-readable
 * reason and never names a piece.
 */
export type DeductionStep = {
  rule: 'count-saturation' | 'port-propagation' | 'connectivity' | 'lookahead';
  line?: { axis: 'row' | 'col'; index: number; count: number; remaining: number };
  cells: Cell[];
  /** What the step decided for `cells` — the chain replay's moves. */
  effect: 'blocked' | 'track';
  because: string;
};

/** Why a leaderboard write did not happen. Always told honestly (FR-43, DR-04). */
export type NotRecordedReason = 'anonymous' | 'no-start' | 'below-floor' | 'archive' | 'practice' | 'storage-failed';
