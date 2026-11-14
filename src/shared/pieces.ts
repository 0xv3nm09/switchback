import type { Cell, Piece, PortMask } from './types.js';

/**
 * Piece ↔ port-mask mapping and neighbour compatibility.
 *
 * Ports: N=1, E=2, S=4, W=8. A piece joins exactly two sides:
 *   H  = W|E  (10)   V  = N|S  (5)
 *   NE = N|E  (3)    ES = E|S  (6)
 *   SW = S|W  (12)   WN = W|N  (9)
 *
 * Directions are laid out so `dirBit(d)` and the deltas below agree.
 */
export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;

export const PIECES: readonly Piece[] = ['H', 'V', 'NE', 'ES', 'SW', 'WN'] as const;

/** Canonical cycle order (FR-14): H, V, NE, ES, SW, WN. */
export const CANONICAL_PIECES: readonly Piece[] = PIECES;

export const PIECE_PORTS: Record<Piece, PortMask> = {
  H: W | E, // 10
  V: N | S, // 5
  NE: N | E, // 3
  ES: E | S, // 6
  SW: S | W, // 12
  WN: W | N, // 9
};

export const PORT_PIECE: Record<PortMask, Piece> = {
  [W | E]: 'H',
  [N | S]: 'V',
  [N | E]: 'NE',
  [E | S]: 'ES',
  [S | W]: 'SW',
  [W | N]: 'WN',
};

export const DIR_DELTAS: Record<number, { dr: number; dc: number }> = {
  [N]: { dr: -1, dc: 0 },
  [E]: { dr: 0, dc: 1 },
  [S]: { dr: 1, dc: 0 },
  [W]: { dr: 0, dc: -1 },
};

export function dirBit(d: 'N' | 'E' | 'S' | 'W'): PortMask {
  return { N: 1, E: 2, S: 4, W: 8 }[d];
}

export function opposite(dir: PortMask): PortMask {
  switch (dir) {
    case N:
      return S;
    case S:
      return N;
    case E:
      return W;
    case W:
      return E;
    default:
      return 0;
  }
}

export function step(cell: Cell, dir: PortMask): Cell {
  const d = DIR_DELTAS[dir];
  return { r: cell.r + d.dr, c: cell.c + d.dc };
}

export function inGrid(size: number, cell: Cell): boolean {
  return cell.r >= 0 && cell.r < size && cell.c >= 0 && cell.c < size;
}

export function cellKey(cell: Cell): string {
  return `${cell.r},${cell.c}`;
}

export function parseKey(key: string): Cell {
  const [r, c] = key.split(',').map(Number);
  return { r: r ?? 0, c: c ?? 0 };
}

/** True if `piece` at `cell` has a port facing `dir`. */
export function faces(piece: Piece, dir: PortMask): boolean {
  return (PIECE_PORTS[piece] & dir) !== 0;
}

export type NeighbourState =
  | 'offgrid'
  | 'undecided'
  | 'empty'
  | 'blocked'
  | { kind: 'track'; piece?: Piece };

/**
 * Is `piece` compatible at `cell` given the current knowledge of its four
 * neighbours? Used by the client's tap-cycle (FR-14: never offer a piece
 * contradicting a neighbour's ports) and by the deductive solver.
 *
 * A piece is compatible when:
 *  - every port of the piece faces a neighbour that could accept it
 *    (undecided, or track with a possibly-facing port), and
 *  - every non-port side faces a neighbour that cannot require a connection
 *    (undecided, empty, blocked, or track without a port facing us),
 *  - no port faces off-grid (only the two terminal off-ports may).
 */
export function compatiblePieces(
  size: number,
  cell: Cell,
  neighbours: (dir: PortMask) => NeighbourState,
  /** The terminal off-ports this cell may use, if it is a terminal. */
  offGridPorts: PortMask = 0,
): Piece[] {
  const out: Piece[] = [];
  for (const piece of CANONICAL_PIECES) {
    if (pieceFits(size, cell, piece, neighbours, offGridPorts)) out.push(piece);
  }
  return out;
}

function pieceFits(
  size: number,
  cell: Cell,
  piece: Piece,
  neighbours: (dir: PortMask) => NeighbourState,
  offGridPorts: PortMask,
): boolean {
  const ports = PIECE_PORTS[piece];
  for (const dir of [N, E, S, W] as const) {
    const hasPort = (ports & dir) !== 0;
    const nb = neighbours(dir);

    if (hasPort) {
      if (nb === 'offgrid') {
        // Only a terminal's own off-port may point off the grid.
        if ((offGridPorts & dir) === 0) return false;
        continue;
      }
      if (nb === 'empty' || nb === 'blocked') return false;
      if (typeof nb === 'object') {
        // A placed track piece: must face us back.
        if (nb.piece !== undefined && (PIECE_PORTS[nb.piece] & opposite(dir)) === 0) return false;
        // track with unknown piece: might face us — provisionally OK.
      }
      // undecided: OK provisionally.
    } else {
      if (typeof nb === 'object' && nb.piece !== undefined && (PIECE_PORTS[nb.piece] & opposite(dir)) !== 0)
        return false;
      // A neighbour with an unknown piece could still turn out to face us —
      // we cannot rule the piece out yet.
    }
  }
  void size;
  void cell;
  return true;
}
