/**
 * Streak day indices and the backward walk (FR-22, §2). Pure — no Redis —
 * so the UTC-boundary behaviour is unit-testable (T-22).
 */

import { addDays, dayOfYearIndex, daysBetween, yearOf } from '../../shared/dates.js';
import type { PuzzleDate } from '../../shared/dates.js';

/**
 * Current streak from two year-bitfields. `bits` are the asOf year's bits,
 * `prevBits` the previous year's, indexed 0 = Jan 1.
 *
 * Walks backward from the most recent puzzle date. A streak is not broken
 * until the day passes: if the asOf day itself is unset, the walk starts at
 * the previous day (you have not missed it yet).
 */
export function currentStreakFromBits(
  bits: boolean[],
  prevBits: boolean[],
  asOfDoy: number,
): number {
  let streak = 0;
  let idx = asOfDoy;
  // Grace: an unset asOf day does not break the streak until the day passes.
  if (!bits[idx]) idx -= 1;
  while (idx >= 0) {
    if (!bits[idx]) return streak;
    streak += 1;
    idx -= 1;
  }
  // Cross the year boundary into the previous year, walking from Dec 31.
  let prevIdx = prevBits.length - 1;
  while (prevIdx >= 0) {
    if (!prevBits[prevIdx]) return streak;
    streak += 1;
    prevIdx -= 1;
  }
  return streak;
}

/** Consecutive solved days strictly between two dates, for tests and tools. */
export function daysCovered(from: PuzzleDate, to: PuzzleDate): number {
  return daysBetween(from, to);
}

/** The bitfield day index for a puzzle date (0 = Jan 1 of its year). */
export function bitIndexFor(date: PuzzleDate): number {
  return dayOfYearIndex(date);
}

/** True when a solve of `puzzleDate` belongs to a different year than `asOf`. */
export function crossesYear(puzzleDate: PuzzleDate, asOf: PuzzleDate): boolean {
  return yearOf(puzzleDate) !== yearOf(asOf);
}

/** The day before a puzzle date, UTC. */
export function previousDay(date: PuzzleDate): PuzzleDate {
  return addDays(date, -1);
}

/**
 * Decode a Redis-stored bitfield into per-day booleans. Input is BYTES (a
 * Buffer/Uint8Array), never a decoded string — bitfields are binary, and a
 * UTF-8 string decode shifts or destroys every byte >= 0x80 (eight
 * consecutive solved days is 0xFF, so this breaks exactly the best
 * streaks). Bit order is Redis's standard MSB-first within each byte, which
 * is what `bitfield set u1 #idx` writes.
 */
export function parseBits(bytes: ArrayLike<number>, size: number): boolean[] {
  const bits = new Array<boolean>(size).fill(false);
  for (let i = 0; i < size && i < bytes.length * 8; i++) {
    bits[i] = ((bytes[i >> 3] >> (7 - (i & 7))) & 1) === 1;
  }
  return bits;
}
