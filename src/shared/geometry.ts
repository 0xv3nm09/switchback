/**
 * Board geometry — the single source of truth for cell size, padding and the
 * SVG path of each track piece.
 *
 * It lives in `shared/` because the SERVER needs `piecePath` too: /api/yesterday
 * publishes yesterday's finished route as drawn path strings rather than as
 * placements, so the client receives a picture and never a submittable answer
 * (the same discipline as `PublicBoard` omitting `solution`).
 */

import type { Cell, Piece } from './types.js';

export const CELL = 100;
export const PAD_LEFT = 48; // entry stub + terminus
export const PAD_RIGHT = 48; // row-count pill column
export const PAD_BOTTOM = 46; // exit stub + terminus

/* ---- Column count pills, and why PAD_TOP is derived ----------------------
   The over-state pill carries a dot that rises ABOVE its own box (FR-16 shape
   cue #3). Originally the pill was placed at `-PAD_TOP + 12` with PAD_TOP 46,
   which put the pill 1 unit above the viewBox top and the dot ~12 units above
   it: the dot never rendered on column counts at all, so one of the three
   colour-free cues was silently missing on that axis.

   Enlarging PAD_TOP alone cannot fix it — the pill's own y was measured from
   PAD_TOP, so the pill moved up with the pad. The fix is to pin the pill a
   fixed gap above the grid and derive PAD_TOP from what the pill plus its dot
   actually need. Asserted in tests/geometry.test.ts. */
const PILL_H = 26;
const PILL_DOT_RISE = 7; // dot centre, above the pill box
const PILL_DOT_R = 4;
const PILL_GAP_TO_GRID = 10; // breathing room between pill and row 0
const PILL_HEADROOM = 4; // slack above the dot

export const PAD_TOP =
  PILL_GAP_TO_GRID + PILL_H + PILL_DOT_RISE + PILL_DOT_R + PILL_HEADROOM;

/** Centre-y of a column count pill. Pinned to the grid, not to PAD_TOP. */
export const COL_PILL_CY = -(PILL_GAP_TO_GRID + PILL_H / 2);

/** Centre-x of a row count pill. */
export const rowPillCx = (size: number): number => size * CELL + PAD_RIGHT - 24;

export function cellOrigin(cell: { r: number; c: number }): { x: number; y: number } {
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

/**
 * A finished route rendered as drawn path strings — the display-only form of a
 * solution. Deliberately lossy: there is no cell/piece structure to post back
 * to /api/verify, so publishing it cannot credit anybody's streak.
 */
export function routePathsFor(placements: Array<{ cell: Cell; piece: Piece }>): string[] {
  return placements.map(({ cell, piece }) => {
    const { x, y } = cellOrigin(cell);
    return piecePath(piece, x, y);
  });
}
