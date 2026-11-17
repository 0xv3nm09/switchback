import { describe, expect, it } from 'vitest';

import { capRows, rankInRows, upsertKeepFirst, type LeaderboardRow } from '../src/server/store/leaderboard-logic.js';

const rows = (times: Array<[string, number]>): LeaderboardRow[] =>
  times.map(([userId, timeMs]) => ({ userId, timeMs }));

describe('rankInRows (T-23)', () => {
  it('ranks ascending by time, 1-based', () => {
    const r = rankInRows(rows([['a', 90_000], ['b', 30_000], ['c', 60_000]]), 'c');
    expect(r).toEqual({ rank: 2, total: 3 });
  });

  it('returns null for a user not on the board', () => {
    expect(rankInRows(rows([['a', 30_000]]), 'missing')).toBeNull();
  });

  it('handles an empty board', () => {
    expect(rankInRows([], 'a')).toBeNull();
  });

  it('keeps insertion order for ties (stable sort)', () => {
    const r = rankInRows(rows([['a', 30_000], ['b', 30_000]]), 'b');
    expect(r).toEqual({ rank: 2, total: 2 });
  });
});

describe('upsertKeepFirst (fail-case 9: replays keep the first time)', () => {
  it('inserts a new solve sorted ascending', () => {
    const { rows: out, recorded } = upsertKeepFirst(rows([['a', 60_000]]), 'b', 30_000, 250);
    expect(recorded).toBe(true);
    expect(out.map((r) => r.userId)).toEqual(['b', 'a']);
  });

  it('keeps the FIRST time on replay, never overwrites', () => {
    const before = rows([['a', 60_000], ['b', 30_000]]);
    const { rows: out, recorded } = upsertKeepFirst(before, 'b', 10_000, 250);
    expect(recorded).toBe(false); // no second write
    expect(out.find((r) => r.userId === 'b')?.timeMs).toBe(30_000);
    expect(out).toHaveLength(2);
  });

  it('does not mutate the input rows', () => {
    const before = rows([['a', 60_000]]);
    upsertKeepFirst(before, 'b', 30_000, 250);
    expect(before).toHaveLength(1);
  });
});

describe('capRows (the 100 MB unpublished-storage guard, fail-case 6)', () => {
  it('keeps the fastest `keep` rows', () => {
    const big = rows(Array.from({ length: 300 }, (_, i) => [`u${300 - i}`, (300 - i) * 1000]));
    const out = capRows(big, 250);
    expect(out).toHaveLength(250);
    expect(out[0]?.timeMs).toBe(1000); // fastest kept
    expect(out[249]?.timeMs).toBe(250_000); // 250th fastest
  });

  it('leaves small boards untouched', () => {
    const small = rows([['a', 30_000]]);
    expect(capRows(small, 250)).toHaveLength(1);
  });

  it('sorts before capping so an unsorted insert cannot evict the wrong row', () => {
    const unsorted = rows([['slow', 500_000], ['fast', 1_000], ['mid', 2_000]]);
    const out = capRows(unsorted, 2);
    expect(out.map((r) => r.userId)).toEqual(['fast', 'mid']);
  });
});

import { medianOf } from '../src/server/store/leaderboard-logic.js';

describe('medianOf (B3 pinned comment / A3 yesterday)', () => {
  it('returns the middle value for odd counts', () => {
    expect(medianOf([30_000, 10_000, 90_000])).toBe(30_000);
  });

  it('averages the middle pair for even counts', () => {
    expect(medianOf([10_000, 30_000])).toBe(20_000);
    expect(medianOf([10_000, 20_000, 40_000, 80_000])).toBe(30_000);
  });

  it('is undefined for an empty set', () => {
    expect(medianOf([])).toBeUndefined();
  });
});
