import { describe, expect, it } from 'vitest';

import { currentStreakFromBits, bitIndexFor, parseBits } from '../src/server/store/streak-bits.js';
import { dayOfYearIndex, addDays } from '../src/shared/dates.js';

/** Helper: a set of solved dates → bit arrays for the two years. */
function bitsFor(year: number, solvedDates: string[]): { bits: boolean[]; prevBits: boolean[] } {
  const size = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 366 : 365;
  const bits = new Array<boolean>(size).fill(false);
  for (const d of solvedDates) {
    if (d.startsWith(String(year))) bits[dayOfYearIndex(d)] = true;
  }
  const prevSize = (year - 1) % 4 === 0 ? 366 : 365;
  const prevBits = new Array<boolean>(prevSize).fill(false);
  for (const d of solvedDates) {
    if (d.startsWith(String(year - 1))) prevBits[dayOfYearIndex(d)] = true;
  }
  return { bits, prevBits };
}

describe('streak bitfield indices', () => {
  it('indexes Jan 1 as bit 0', () => {
    expect(bitIndexFor('2026-01-01')).toBe(0);
    expect(dayOfYearIndex('2026-12-31')).toBe(364); // 2026 is not a leap year
    expect(dayOfYearIndex('2028-12-31')).toBe(365); // 2028 is a leap year
  });
});

describe('current streak walk (FR-22 / T-22)', () => {
  it('counts a same-day solve as a streak of 1', () => {
    const { bits, prevBits } = bitsFor(2026, ['2026-03-10']);
    expect(currentStreakFromBits(bits, prevBits, dayOfYearIndex('2026-03-10'))).toBe(1);
  });

  it('counts consecutive days', () => {
    const { bits, prevBits } = bitsFor(2026, ['2026-03-08', '2026-03-09', '2026-03-10']);
    expect(currentStreakFromBits(bits, prevBits, dayOfYearIndex('2026-03-10'))).toBe(3);
  });

  it('a solve after UTC midnight counts for the PREVIOUS puzzle date', () => {
    // Solved 2026-03-09's board late; it is now 2026-03-10 UTC and today's
    // board is unsolved — the streak is alive until the day passes.
    const { bits, prevBits } = bitsFor(2026, ['2026-03-09']);
    expect(currentStreakFromBits(bits, prevBits, dayOfYearIndex('2026-03-10'))).toBe(1);
  });

  it('a missed day breaks the streak', () => {
    const { bits, prevBits } = bitsFor(2026, ['2026-03-07', '2026-03-09']);
    expect(currentStreakFromBits(bits, prevBits, dayOfYearIndex('2026-03-09'))).toBe(1);
  });

  it('a broken streak resumes from 1', () => {
    const { bits, prevBits } = bitsFor(2026, ['2026-03-01', '2026-03-02', '2026-03-10']);
    expect(currentStreakFromBits(bits, prevBits, dayOfYearIndex('2026-03-10'))).toBe(1);
  });

  it('an archive solve of an old board extends nothing it should not (T-22)', () => {
    // Solved two weeks ago and today, gap between: streak = 1.
    const { bits, prevBits } = bitsFor(2026, ['2026-02-24', '2026-03-10']);
    expect(currentStreakFromBits(bits, prevBits, dayOfYearIndex('2026-03-10'))).toBe(1);
  });

  it('walks across the UTC year boundary (Dec 31 → Jan 1)', () => {
    const { bits, prevBits } = bitsFor(2027, ['2026-12-30', '2026-12-31', '2027-01-01']);
    expect(currentStreakFromBits(bits, prevBits, dayOfYearIndex('2027-01-01'))).toBe(3);
  });

  it('the grace day does not cross a broken year boundary', () => {
    // Last solve Dec 31 2026; nothing since; asOf Jan 3 2027 — two days
    // missed, streak dead.
    const { bits, prevBits } = bitsFor(2027, ['2026-12-31']);
    expect(currentStreakFromBits(bits, prevBits, dayOfYearIndex('2027-01-03'))).toBe(0);
  });

  it('a long streak spanning the year boundary counts every day', () => {
    const dates: string[] = [];
    let d = '2026-12-25';
    for (let i = 0; i < 12; i++) {
      dates.push(d);
      d = addDays(d, 1);
    }
    // ends 2027-01-05
    const { bits, prevBits } = bitsFor(2027, dates);
    expect(currentStreakFromBits(bits, prevBits, dayOfYearIndex('2027-01-05'))).toBe(12);
  });
});

describe('parseBits — the Redis bitfield decode seam', () => {
  it('decodes 0xFF as eight consecutive solved days', () => {
    // Eight consecutive solved days is 0xFF — the exact pattern the audit
    // warned a UTF-8 string decode would corrupt.
    const bits = parseBits([0xff], 8);
    expect(bits).toEqual([true, true, true, true, true, true, true, true]);
  });

  it('decodes MSB-first bit order within each byte', () => {
    expect(parseBits([0b10000000], 8)[0]).toBe(true);
    expect(parseBits([0b00000001], 8)[7]).toBe(true);
    expect(parseBits([0b00000001], 8)[0]).toBe(false);
  });

  it('decodes across byte boundaries', () => {
    // bits 7 and 8 set = bytes 0b00000001, 0b10000000
    const bits = parseBits([0b00000001, 0b10000000], 16);
    expect(bits[7]).toBe(true);
    expect(bits[8]).toBe(true);
    expect(bits[0]).toBe(false);
    expect(bits[15]).toBe(false);
  });

  it('treats a missing buffer as all-unsolved', () => {
    expect(parseBits([], 10)).toEqual(new Array(10).fill(false));
  });

  it('matches what markSolved writes via bitfield set u1', () => {
    // Write pattern equivalent: day index 9 set → byte 1 (0b01000000).
    const bytes = new Uint8Array(2);
    bytes[9 >> 3] = 1 << (7 - (9 & 7));
    const bits = parseBits(bytes, 16);
    expect(bits[9]).toBe(true);
    expect(currentStreakFromBits(bits, new Array(365).fill(false), 9)).toBe(1);
  });
});
