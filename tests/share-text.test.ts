import { describe, expect, it } from 'vitest';

import { routeToShareText, dateLabel } from '../src/shared/share-text.js';
import type { Cell, Piece } from '../src/shared/types.js';

const size = 6;
const entry: Cell = { r: 2, c: 0 };
const exit: Cell = { r: 5, c: 3 };
const route: Array<{ cell: Cell; piece: Piece }> = [
  { cell: { r: 2, c: 0 }, piece: 'SW' }, // terminal
  { cell: { r: 3, c: 0 }, piece: 'V' },
  { cell: { r: 4, c: 0 }, piece: 'NE' },
  { cell: { r: 4, c: 1 }, piece: 'H' },
  { cell: { r: 4, c: 2 }, piece: 'SW' },
  { cell: { r: 5, c: 2 }, piece: 'NE' },
  { cell: exit, piece: 'SW' }, // terminal
];

describe('routeToShareText (A1)', () => {
  it('renders the route as box-drawing art with station terminals', () => {
    const text = routeToShareText({
      date: '2026-11-14',
      size,
      difficulty: 'hard',
      timeLabel: '1m 30s',
      streak: 4,
      hints: 0,
      placements: route,
      entry,
      exit,
    });
    expect(text).toBe(
      [
        'Switchback · Sat 14 Nov · hard 6×6 · 1m 30s',
        '······',
        '······',
        '●·····',
        '│·····',
        '╰─╮···',
        '··╰●··',
        'no hints · streak 4',
      ].join('\n'),
    );
  });

  it('counts hints honestly (FR-43)', () => {
    const text = routeToShareText({
      date: '2026-11-14',
      size,
      difficulty: 'hard',
      timeLabel: '2m 05s',
      hints: 2,
      placements: route,
      entry,
      exit,
    });
    expect(text.split('\n').at(-1)).toBe('2 hints');
  });

  it('omits the streak line when unknown', () => {
    const text = routeToShareText({
      date: '2026-11-14',
      size,
      difficulty: 'hard',
      timeLabel: '1m 30s',
      hints: 0,
      placements: route,
      entry,
      exit,
    });
    expect(text.split('\n').at(-1)).toBe('no hints');
  });
});

describe('dateLabel', () => {
  it('formats deterministic UTC labels', () => {
    expect(dateLabel('2026-11-14')).toBe('Sat 14 Nov');
    expect(dateLabel('2027-01-01')).toBe('Fri 1 Jan');
  });
});
