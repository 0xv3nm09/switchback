import { PIECE_PORTS, W, S, N, E, opposite, step, cellKey } from '../shared/pieces.js';
import type { Cell, Piece, Placement } from '../shared/types.js';

/**
 * Pure, authoritative definitions of "solved" (FR-18). The server decides;
 * the client may import these for live feedback but its verdict is never
 * trusted.
 */

export type RouteVerdict =
  | { ok: true }
  | { ok: false; reason: 'branch' | 'loop' | 'disconnected' | 'bad-terminal' };

/**
 * Is this set of placements a single unbroken path from the entry terminal
 * to the exit terminal, with no branch and no loop?
 *
 * Terminals: the entry cell sits in the left column with a W port off-grid;
 * the exit cell sits in the bottom row with an S port off-grid.
 */
export function isValidRoute(
  size: number,
  entry: Cell,
  exit: Cell,
  placements: Array<{ cell: Cell; piece: Piece }>,
): RouteVerdict {
  const grid = new Map<string, Piece>();
  for (const p of placements) grid.set(cellKey(p.cell), p.piece);

  // --- Terminals must be present, in place, and pointing off-grid. ---
  const entryPiece = grid.get(cellKey(entry));
  const exitPiece = grid.get(cellKey(exit));
  if (
    entryPiece === undefined ||
    exitPiece === undefined ||
    entry.c !== 0 ||
    exit.r !== size - 1 ||
    (PIECE_PORTS[entryPiece] & W) === 0 ||
    (PIECE_PORTS[exitPiece] & S) === 0
  ) {
    return { ok: false, reason: 'bad-terminal' };
  }

  const terminalOffPort = new Map<string, number>([
    [cellKey(entry), W],
    [cellKey(exit), S],
  ]);

  // --- Every port must be matched by the facing neighbour, or be the
  // terminal's own off-port. ---
  for (const [key, piece] of grid) {
    const cell = parseCell(key);
    const ports = PIECE_PORTS[piece];
    const offPort = terminalOffPort.get(key) ?? 0;
    for (const dir of [N, E, S, W] as const) {
      if ((ports & dir) === 0) continue;
      if (dir === offPort) continue; // deliberate off-grid stub
      const nb = step(cell, dir);
      const nbKey = cellKey(nb);
      const nbInGrid = nb.r >= 0 && nb.r < size && nb.c >= 0 && nb.c < size;
      const nbPiece = grid.get(nbKey);
      if (!nbInGrid || nbPiece === undefined) return { ok: false, reason: 'disconnected' };
      if ((PIECE_PORTS[nbPiece] & opposite(dir)) === 0) return { ok: false, reason: 'branch' };
    }
  }

  // --- Components. Union-find over matched connections. ---
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root) ?? root;
    let cur = x;
    while (parent.get(cur) !== cur) {
      const next = parent.get(cur) ?? cur;
      parent.set(cur, root);
      cur = next;
    }
    return root;
  };
  for (const key of grid.keys()) parent.set(key, key);
  for (const [key, piece] of grid) {
    const cell = parseCell(key);
    const offPort = terminalOffPort.get(key) ?? 0;
    for (const dir of [N, E, S, W] as const) {
      if ((PIECE_PORTS[piece] & dir) === 0) continue;
      if (dir === offPort) continue;
      const nbKey = cellKey(step(cell, dir));
      if (!grid.has(nbKey)) continue;
      const a = find(key);
      const b = find(nbKey);
      if (a !== b) parent.set(a, b);
    }
  }

  const components = new Map<string, { cells: number; hasBothTerminals: boolean; closed: boolean }>();
  for (const key of grid.keys()) {
    const root = find(key);
    const comp = components.get(root) ?? { cells: 0, hasBothTerminals: false, closed: true };
    comp.cells += 1;
    if (key === cellKey(entry) || key === cellKey(exit)) comp.hasBothTerminals = true;
    components.set(root, comp);
  }

  // A component is "closed" when every one of its ports is matched
  // neighbour-to-neighbour (no dangling end). A closed component that does
  // not contain both terminals is a loop (or a stray ring) — reject.
  for (const [key, piece] of grid) {
    const cell = parseCell(key);
    const offPort = terminalOffPort.get(key) ?? 0;
    for (const dir of [N, E, S, W] as const) {
      if ((PIECE_PORTS[piece] & dir) === 0) continue;
      if (dir === offPort) continue;
      const nbKey = cellKey(step(cell, dir));
      if (grid.has(nbKey)) continue; // matched — checked above, so still open here means dangling
      const root = find(key);
      const comp = components.get(root);
      if (comp) comp.closed = false;
    }
  }

  for (const comp of components.values()) {
    if (comp.closed && !comp.hasBothTerminals) return { ok: false, reason: 'loop' };
  }

  if (components.size !== 1) return { ok: false, reason: 'disconnected' };

  const only = components.values().next().value;
  if (!only || !only.hasBothTerminals) return { ok: false, reason: 'bad-terminal' };

  return { ok: true };
}

export type CountsVerdict =
  | { ok: true }
  | { ok: false; offendingLines: Array<{ axis: 'row' | 'col'; index: number }> };

/**
 * Does the placement tally match every row and column count exactly?
 */
export function matchesCounts(
  rowCounts: number[],
  colCounts: number[],
  placements: Array<{ cell: Cell; piece: Piece }>,
): CountsVerdict {
  const rows = new Array<number>(rowCounts.length).fill(0);
  const cols = new Array<number>(colCounts.length).fill(0);
  for (const p of placements) {
    rows[p.cell.r] += 1;
    cols[p.cell.c] += 1;
  }
  const offending: Array<{ axis: 'row' | 'col'; index: number }> = [];
  for (let r = 0; r < rowCounts.length; r++) {
    if (rows[r] !== rowCounts[r]) offending.push({ axis: 'row', index: r });
  }
  for (let c = 0; c < colCounts.length; c++) {
    if (cols[c] !== colCounts[c]) offending.push({ axis: 'col', index: c });
  }
  return offending.length === 0 ? { ok: true } : { ok: false, offendingLines: offending };
}

function parseCell(key: string): Cell {
  const [r, c] = key.split(',').map(Number);
  return { r: r ?? 0, c: c ?? 0 };
}

/** Convenience: is this a fully solved placement set? Both checks. */
export function isSolved(
  size: number,
  entry: Cell,
  exit: Cell,
  rowCounts: number[],
  colCounts: number[],
  placements: Placement[],
): boolean {
  return (
    isValidRoute(size, entry, exit, placements).ok && matchesCounts(rowCounts, colCounts, placements).ok
  );
}
