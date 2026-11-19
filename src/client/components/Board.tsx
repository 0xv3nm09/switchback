import type { JSX } from 'react';
import { PIECE_PORTS, N, E, S, W, compatiblePieces } from '../../shared/pieces.js';
import type { NeighbourState } from '../../shared/pieces.js';
import type { Cell, Mark, Piece, PublicBoard } from '../../shared/types.js';
import type { DeductionStep } from '../../shared/types.js';
import type { VerifyResponse } from '../../shared/api.js';

/**
 * The board (S-01): grid, counts, givens, tap-to-cycle. Tap/click ONLY
 * (FR-02) — handlers are onClick, which fires on release, so scroll
 * gestures never place track and the feed scrolls past naturally.
 */
export const CELL = 100;
export const PAD_LEFT = 48; // entry stub + terminus
export const PAD_TOP = 46; // column-count pill row
export const PAD_RIGHT = 48; // row-count pill column
export const PAD_BOTTOM = 46; // exit stub + terminus

export function cellOrigin(size: number, cell: { r: number; c: number }): { x: number; y: number } {
  return { x: cell.c * CELL, y: cell.r * CELL };
}

export function svgViewBox(size: number): string {
  const w = size * CELL + PAD_LEFT + PAD_RIGHT;
  const h = size * CELL + PAD_TOP + PAD_BOTTOM;
  return `${-PAD_LEFT} ${-PAD_TOP} ${w} ${h}`;
}

/** The track path of a piece inside its cell (top-left corner x,y). */
export function piecePath(piece: Piece, x: number, y: number): string {
  const cx = x + CELL / 2;
  const cy = y + CELL / 2;
  switch (piece) {
    case 'H':
      return `M ${x} ${cy} L ${x + CELL} ${cy}`;
    case 'V':
      return `M ${cx} ${y} L ${cx} ${y + CELL}`;
    case 'NE':
      return `M ${cx} ${y} L ${cx} ${cy} L ${x + CELL} ${cy}`;
    case 'ES':
      return `M ${x + CELL} ${cy} L ${cx} ${cy} L ${cx} ${y + CELL}`;
    case 'SW':
      return `M ${cx} ${y + CELL} L ${cx} ${cy} L ${x} ${cy}`;
    case 'WN':
      return `M ${x} ${cy} L ${cx} ${cy} L ${cx} ${y}`;
  }
}

export type MarkMap = Map<string, Mark>;

export const keyOf = (r: number, c: number): string => `${r},${c}`;
export const cellOf = (key: string): { r: number; c: number } => {
  const [r, c] = key.split(',').map(Number);
  return { r: r ?? 0, c: c ?? 0 };
};

/**
 * The tap cycle (FR-14): empty → X → compatible pieces in canonical order →
 * empty. Compatibility consults the CURRENT marks, so a piece that would
 * contradict a placed neighbour's ports is never offered (T-14).
 */
export function nextInCycle(
  board: PublicBoard,
  marks: MarkMap,
  cell: { r: number; c: number },
): Mark {
  const key = keyOf(cell.r, cell.c);
  const current: Mark = marks.get(key) ?? { kind: 'empty' };
  const givenMap = new Map<string, Piece>(board.givens.map((g) => [keyOf(g.cell.r, g.cell.c), g.piece]));
  const neighbourState = (dir: number): NeighbourState => {
    const dr = dir === N ? -1 : dir === S ? 1 : 0;
    const dc = dir === W ? -1 : dir === E ? 1 : 0;
    const r = cell.r + dr;
    const c = cell.c + dc;
    if (r < 0 || r >= board.size || c < 0 || c >= board.size) return 'offgrid';
    const gp = givenMap.get(keyOf(r, c));
    if (gp) return { kind: 'track', piece: gp };
    const m = marks.get(keyOf(r, c));
    if (!m || m.kind === 'empty') return 'undecided'; // not decided yet — permissive
    if (m.kind === 'blocked') return 'blocked';
    return { kind: 'track', piece: m.piece };
  };

  if (current.kind === 'empty') return { kind: 'blocked' };
  if (current.kind === 'blocked') {
    const options = compatiblePieces(board.size, cell, neighbourState, 0);
    return options.length > 0 ? { kind: 'piece', piece: options[0] as Piece } : { kind: 'empty' };
  }
  // current is a piece — offer the next compatible piece, or wrap to empty.
  const options = compatiblePieces(board.size, cell, neighbourState, 0);
  const idx = options.indexOf(current.piece);
  if (idx >= 0 && idx + 1 < options.length) return { kind: 'piece', piece: options[idx + 1] as Piece };
  return { kind: 'empty' };
}

export type CountState = 'under' | 'satisfied' | 'over';

export function countState(count: number, placed: number): CountState {
  if (placed === count) return 'satisfied';
  if (placed > count) return 'over';
  return 'under';
}

/** Track tally per row/column: givens plus the player's piece marks. */
export function tallies(board: PublicBoard, marks: MarkMap): { rows: number[]; cols: number[] } {
  const rows = new Array<number>(board.size).fill(0);
  const cols = new Array<number>(board.size).fill(0);
  for (const g of board.givens) {
    rows[g.cell.r] += 1;
    cols[g.cell.c] += 1;
  }
  for (const [key, m] of marks) {
    if (m.kind !== 'piece') continue;
    const cell = cellOf(key);
    rows[cell.r] += 1;
    cols[cell.c] += 1;
  }
  return { rows, cols };
}

/**
 * The ordered route polyline through the player's verified placements —
 * the client draws its OWN route; the server never sent a solution (FR-18).
 */
export function routePolyline(board: PublicBoard, marks: MarkMap): string | null {
  const pieces = new Map<string, Piece>();
  for (const g of board.givens) pieces.set(keyOf(g.cell.r, g.cell.c), g.piece);
  for (const [key, m] of marks) {
    if (m.kind === 'piece' && m.piece) pieces.set(key, m.piece);
  }

  const entryKey = keyOf(board.entry.r, board.entry.c);
  const exitKey = keyOf(board.exit.r, board.exit.c);
  if (!pieces.has(entryKey) || !pieces.has(exitKey)) return null;

  const centre = (cell: { r: number; c: number }): { x: number; y: number } => {
    const o = cellOrigin(board.size, cell);
    return { x: o.x + CELL / 2, y: o.y + CELL / 2 };
  };

  const stepCell = (cell: { r: number; c: number }, dir: number): { r: number; c: number } | null => {
    const dr = dir === N ? -1 : dir === S ? 1 : 0;
    const dc = dir === W ? -1 : dir === E ? 1 : 0;
    const r = cell.r + dr;
    const c = cell.c + dc;
    if (r < 0 || r >= board.size || c < 0 || c >= board.size) return null;
    return { r, c };
  };

  // Walk from the entry along connected ports.
  const points: Array<{ x: number; y: number }> = [];
  const entryOrigin = cellOrigin(board.size, board.entry);
  points.push({ x: entryOrigin.x - PAD_LEFT + 2, y: entryOrigin.y + CELL / 2 }); // stub start
  let cur: { r: number; c: number } | null = board.entry;
  let comeFrom: number | null = W;
  const visited = new Set<string>();
  let guard = 0;
  while (cur && guard++ < board.size * board.size + 2) {
    const key = keyOf(cur.r, cur.c);
    if (visited.has(key)) return null; // loop — should not happen post-verify
    visited.add(key);
    const p = centre(cur);
    points.push(p);
    const piece = pieces.get(key);
    if (!piece) return null;
    const ports = PIECE_PORTS[piece];
    const off = key === entryKey ? W : key === exitKey ? S : 0;
    let nextDir: number | null = null;
    for (const d of [N, E, S, W]) {
      if ((ports & d) === 0) continue;
      if (d === off) continue;
      if (comeFrom !== null && d === comeFrom) continue;
      nextDir = d;
      break;
    }
    if (nextDir === null) {
      if (key === exitKey) break;
      return null;
    }
    const nxt = stepCell(cur, nextDir);
    if (!nxt) return null;
    comeFrom = nextDir === N ? S : nextDir === S ? N : nextDir === E ? W : E;
    cur = nxt;
  }
  const exitOrigin = cellOrigin(board.size, board.exit);
  points.push({ x: exitOrigin.x + CELL / 2, y: exitOrigin.y + PAD_BOTTOM - 2 }); // stub end
  return points.map((p) => `${p.x},${p.y}`).join(' ');
}

export interface BoardProps {
  board: PublicBoard;
  marks: MarkMap;
  onTapCell: (cell: { r: number; c: number }) => void;
  /** Cells flashing from an immutable-given tap (FR-15). */
  flashes: Set<string>;
  /** The verified route polyline, drawn resolved during the train run. */
  resolvedRoute: string | null;
}

export function Board({ board, marks, onTapCell, flashes, resolvedRoute }: BoardProps): JSX.Element {
  const size = board.size;
  const { rows, cols } = tallies(board, marks);
  const given = new Set(board.givens.map((g) => keyOf(g.cell.r, g.cell.c)));

  const cells: JSX.Element[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const key = keyOf(r, c);
      const { x, y } = cellOrigin(size, { r, c });
      const isGiven = given.has(key);
      const mark = isGiven ? ({ kind: 'piece', piece: board.givens.find((g) => g.cell.r === r && g.cell.c === c)?.piece } as Mark) : marks.get(key) ?? { kind: 'empty' };
      const flash = flashes.has(key) ? ' sb-flash' : '';

      if (isGiven) {
        cells.push(<rect key={`h${key}`} className={`sb-given-hatch${flash}`} x={x + 3} y={y + 3} width={CELL - 6} height={CELL - 6} rx={6} />);
      }
      if (mark.kind === 'piece' && mark.piece) {
        const piece = mark.piece;
        const isTerminal = key === keyOf(board.entry.r, board.entry.c) || key === keyOf(board.exit.r, board.exit.c);
        cells.push(
          <path
            key={`p${key}`}
            className={`sb-track${isTerminal ? ' sb-track--terminal' : ''}`}
            d={piecePath(piece, x, y)}
          />,
        );
      }
      if (mark.kind === 'blocked') {
        const inset = 30;
        cells.push(
          <g key={`x${key}`} className="sb-blocked">
            <line x1={x + inset} y1={y + inset} x2={x + CELL - inset} y2={y + CELL - inset} />
            <line x1={x + CELL - inset} y1={y + inset} x2={x + inset} y2={y + CELL - inset} />
          </g>,
        );
      }

      // Tap target (FR-14, FR-15). Keyboard-operable for accessibility.
      // Fixed tiles respond with the gentle flash cue only (FR-15) — the
      // tap handler routes them there without changing the tile (🟡 review L6).
      cells.push(
        <rect
          key={`hit${key}`}
          className={`sb-hit${isGiven ? ' sb-hit--given' : ''}${flash ? ' sb-flash' : ''}`}
          x={x}
          y={y}
          width={CELL}
          height={CELL}
          onClick={() => onTapCell({ r, c })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onTapCell({ r, c });
            }
          }}
          tabIndex={0}
          role="button"
          aria-label={`row ${r + 1} column ${c + 1}${isGiven ? ', fixed track' : mark.kind === 'empty' ? ', empty' : mark.kind === 'blocked' ? ', marked empty' : ', track'}`}
        />,
      );
    }
  }

  // Terminal stubs — the red signal line off the grid edge.
  const entryO = cellOrigin(size, board.entry);
  const exitO = cellOrigin(size, board.exit);
  const stubs = (
    <g className="sb-track sb-track--terminal">
      <line x1={entryO.x} y1={entryO.y + CELL / 2} x2={entryO.x - PAD_LEFT + 4} y2={entryO.y + CELL / 2} />
      <circle cx={entryO.x - PAD_LEFT + 6} cy={entryO.y + CELL / 2} r={7} />
      <line x1={exitO.x + CELL / 2} y1={exitO.y + CELL} x2={exitO.x + CELL / 2} y2={exitO.y + PAD_BOTTOM - 4} />
      <circle cx={exitO.x + CELL / 2} cy={exitO.y + PAD_BOTTOM - 6} r={7} />
    </g>
  );

  // Grid rules — decorative hairlines, never load-bearing (tokens.css).
  const rules: JSX.Element[] = [];
  for (let i = 1; i < size; i++) {
    rules.push(<line key={`rv${i}`} x1={i * CELL} y1={0} x2={i * CELL} y2={size * CELL} stroke="var(--sb-rule)" strokeWidth={1.5} />);
    rules.push(<line key={`rh${i}`} x1={0} y1={i * CELL} x2={size * CELL} y2={i * CELL} stroke="var(--sb-rule)" strokeWidth={1.5} />);
  }

  // Count pills, top and right (FR-16: shape + weight, not colour alone).
  const pills: JSX.Element[] = [];
  for (let c = 0; c < size; c++) {
    pills.push(
      <CountPill key={`c${c}`} x={c * CELL + CELL / 2} y={-PAD_TOP + 12} state={countState(board.colCounts[c] ?? 0, cols[c] ?? 0)} count={board.colCounts[c] ?? 0} />,
    );
  }
  for (let r = 0; r < size; r++) {
    pills.push(
      <CountPill key={`r${r}`} x={size * CELL + PAD_RIGHT - 24} y={r * CELL + CELL / 2} state={countState(board.rowCounts[r] ?? 0, rows[r] ?? 0)} count={board.rowCounts[r] ?? 0} />,
    );
  }

  return (
    <svg
      className="sb-grid"
      viewBox={svgViewBox(size)}
      role="img"
      aria-label={`daily board, ${size} by ${size}`}
    >
      <defs>
        <pattern id="sb-hatch" width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={8} height={8} fill="transparent" />
          <line x1={0} y1={0} x2={0} y2={8} stroke="var(--sb-ink)" strokeWidth={2} opacity={0.18} />
        </pattern>
      </defs>
      {rules}
      {cells}
      {stubs}
      {pills}
      {resolvedRoute ? (
        <g className="sb-route-settle">
          <path className="sb-resolved sb-track sb-track--terminal" d={`M ${resolvedRoute.split(' ').join(' L ')}`} fill="none" />
        </g>
      ) : null}
      {resolvedRoute ? <TrainRun route={resolvedRoute} /> : null}
    </svg>
  );
}

/** The signature moment (S-02): a train traverses the route, deliberately. */
function TrainRun({ route }: { route: string }): JSX.Element | null {
  const d = `M ${route.split(' ').join(' L ')}`;
  return <circle className="sb-train" r={11} style={{ offsetPath: `path('${d}')` }} />;
}

/** One count pill with the three shape-cued states (FR-16). */
function CountPill({ x, y, state, count }: { x: number; y: number; state: CountState; count: number }): JSX.Element {
  const w = count >= 10 ? 40 : 32;
  const h = 26;
  const cls = `sb-count-svg sb-count-svg--${state}`;
  return (
    <g className={cls} transform={`translate(${x - w / 2}, ${y - h / 2})`}>
      {state === 'satisfied' ? <rect width={w} height={h} rx={13} fill="var(--sb-satisfied)" /> : null}
      {state === 'over' ? <rect width={w} height={h} rx={13} fill="none" stroke="var(--sb-over)" strokeWidth={3.5} strokeDasharray="8 4" /> : null}
      {state === 'over' ? <circle cx={w / 2} cy={-7} r={4} fill="var(--sb-over)" /> : null}
      <text
        x={w / 2}
        y={h / 2}
        dominantBaseline="central"
        textAnchor="middle"
        fontFamily="var(--sb-font-num)"
        fontSize={19}
        fontWeight={state === 'under' ? 400 : 700}
        fill={state === 'satisfied' ? 'var(--sb-state-satisfied-fg)' : state === 'over' ? 'var(--sb-over)' : 'var(--sb-ink-soft)'}
        style={{ textDecoration: state === 'satisfied' ? 'line-through' : 'none' }}
      >
        {count}
      </text>
    </g>
  );
}

export type Hint = DeductionStep;
export type VerifyResult = VerifyResponse;

/**
 * A non-interactive miniature of a finished route (A3: yesterday's board on
 * the result card). No counts, no hit targets — a picture, not a puzzle.
 */
export function MiniRoute({
  size,
  placements,
  entry,
  exit,
}: {
  size: number;
  placements: Array<{ cell: Cell; piece: Piece }>;
  entry: Cell;
  exit: Cell;
}): JSX.Element {
  const paths = placements.map((p, i) => {
    const { x, y } = cellOrigin(size, p.cell);
    return <path key={i} className="sb-track" d={piecePath(p.piece, x, y)} />;
  });
  const entryO = cellOrigin(size, entry);
  const exitO = cellOrigin(size, exit);
  // Room for the entrance/exit stubs and signal dots so nothing clips
  // (🟡 review L7).
  const PAD = 30;
  return (
    <svg
      className="sb-grid"
      viewBox={`${-PAD} ${-PAD} ${size * CELL + PAD * 2} ${size * CELL + PAD * 2}`}
      role="img"
      aria-label={`finished route, ${size} by ${size}`}
    >
      {paths}
      <g className="sb-track sb-track--terminal">
        <line x1={entryO.x} y1={entryO.y + CELL / 2} x2={entryO.x - 18} y2={entryO.y + CELL / 2} />
        <circle cx={entryO.x - 20} cy={entryO.y + CELL / 2} r={6} />
        <line x1={exitO.x + CELL / 2} y1={exitO.y + CELL} x2={exitO.x + CELL / 2} y2={exitO.y + CELL + 18} />
        <circle cx={exitO.x + CELL / 2} cy={exitO.y + CELL + 20} r={6} />
      </g>
    </svg>
  );
}
