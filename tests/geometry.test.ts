import { describe, expect, it } from 'vitest';

import {
  CELL,
  COL_PILL_CY,
  PAD_BOTTOM,
  PAD_LEFT,
  PAD_RIGHT,
  PAD_TOP,
  piecePath,
  routePathsFor,
  rowPillCx,
  svgViewBox,
} from '../src/shared/geometry.js';

/**
 * Regression cover for audit v18.2 §3: the column count pill's over-state dot
 * rises above the pill's own box, and at the original padding it fell outside
 * the viewBox entirely — so FR-16's third colour-free cue never rendered on
 * the column axis. These assertions fail if anyone retunes the padding without
 * re-checking the dot.
 */

const PILL_H = 26;
const DOT_RISE = 7;
const DOT_R = 4;

/** Mirrors CountPill's own layout in components/Board.tsx. */
function pillExtents(centreY: number) {
  const boxTop = centreY - PILL_H / 2;
  const dotCy = boxTop - DOT_RISE;
  return {
    boxTop,
    boxBottom: boxTop + PILL_H,
    dotTop: dotCy - DOT_R,
  };
}

describe('column count pills fit inside the board viewBox', () => {
  const viewBoxTop = -PAD_TOP;
  const e = pillExtents(COL_PILL_CY);

  it('does not clip the pill box', () => {
    expect(e.boxTop).toBeGreaterThan(viewBoxTop);
  });

  it('does not clip the raised over-state dot (FR-16 cue #3)', () => {
    expect(e.dotTop).toBeGreaterThan(viewBoxTop);
  });

  it('leaves the pill clear of row 0', () => {
    expect(e.boxBottom).toBeLessThan(0);
  });

  it('pins PAD_TOP to what the pill and dot actually need', () => {
    // Enlarging PAD_TOP alone used to move the pill up with it, gaining
    // nothing. PAD_TOP is now derived, so this records the real headroom.
    expect(e.dotTop - viewBoxTop).toBeGreaterThanOrEqual(4);
  });
});

describe('row count pills were never clipped, and still are not', () => {
  for (const size of [6, 8, 10]) {
    it(`fits on both axes at ${size}×${size}`, () => {
      const e = pillExtents(0 * CELL + CELL / 2);
      expect(e.dotTop).toBeGreaterThan(-PAD_TOP);
      const widest = 40; // two-digit pill
      expect(rowPillCx(size) + widest / 2).toBeLessThanOrEqual(size * CELL + PAD_RIGHT);
    });
  }
});

describe('routePathsFor is display-only (audit v18.1 §3A)', () => {
  it('emits one drawn path per placement, with no cell or piece structure', () => {
    const paths = routePathsFor([
      { cell: { r: 0, c: 0 }, piece: 'H' },
      { cell: { r: 1, c: 2 }, piece: 'NE' },
    ]);
    expect(paths).toHaveLength(2);
    for (const d of paths) expect(d).toMatch(/^M [\d.]+ [\d.]+( L [\d.]+ [\d.]+)+$/);
    expect(JSON.stringify(paths)).not.toMatch(/piece|cell|"r"|"c"/);
  });

  it('agrees with piecePath for the same cell', () => {
    expect(routePathsFor([{ cell: { r: 3, c: 4 }, piece: 'SW' }])[0]).toBe(
      piecePath('SW', 4 * CELL, 3 * CELL),
    );
  });
});

describe('svgViewBox', () => {
  it('derives entirely from the pad constants', () => {
    expect(svgViewBox(6)).toBe(
      `${-PAD_LEFT} ${-PAD_TOP} ${6 * CELL + PAD_LEFT + PAD_RIGHT} ${6 * CELL + PAD_TOP + PAD_BOTTOM}`,
    );
  });
});
