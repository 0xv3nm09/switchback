/**
 * The streak store (FR-22). One bitfield per user per year:
 * `streak:<userId>:<year>`, bit index = day-of-year, 0 = Jan 1. Indexed by
 * PUZZLE DATE in UTC — never by request arrival or a client clock.
 *
 * Read as raw BYTES via getBuffer and decoded locally
 * (streak-bits.parseBits): one read per year, no per-day Redis calls, and
 * no string-encoding assumption on the bitfield round-trip.
 */

import { redis } from '@devvit/web/server';
import type { BitfieldCommand } from '@devvit/redis';

import { dayOfYearIndex, yearOf } from '../../shared/dates.js';
import type { PuzzleDate } from '../../shared/dates.js';
import { currentStreakFromBits, parseBits } from './streak-bits.js';

const keyFor = (userId: string, year: number): string => `streak:${userId}:${year}`;

/** Sets the solved bit for a puzzle date. Returns false when the write
 * fails (storage quota) — the caller degrades honestly (DR-04). */
export async function markSolved(userId: string, puzzleDate: PuzzleDate): Promise<boolean> {
  try {
    const idx = dayOfYearIndex(puzzleDate);
    const cmd: BitfieldCommand = ['set', 'u1', `#${idx}`, 1];
    await redis.bitfield(keyFor(userId, yearOf(puzzleDate)), ...cmd);
    return true;
  } catch {
    return false;
  }
}

async function yearBits(userId: string, year: number, size: number): Promise<boolean[]> {
  try {
    const buf = await redis.getBuffer(keyFor(userId, year));
    return parseBits(buf ?? new Uint8Array(0), size);
  } catch {
    return new Array<boolean>(size).fill(false);
  }
}

function daysInYear(year: number): number {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 366 : 365;
}

/** Current streak as of a puzzle date, walking backward (T-22). The
 * previous year's bits are only read near the year boundary — one Redis
 * read the rest of the year. */
export async function currentStreak(userId: string, asOf: PuzzleDate): Promise<number> {
  const year = yearOf(asOf);
  const doy = dayOfYearIndex(asOf);
  const bits = await yearBits(userId, year, daysInYear(year));
  const prevBits = doy < 60 ? await yearBits(userId, year - 1, daysInYear(year - 1)) : [];
  return currentStreakFromBits(bits, prevBits, doy);
}

/** Has the user a verified solve recorded for this puzzle date? */
export async function hasSolved(userId: string, puzzleDate: PuzzleDate): Promise<boolean> {
  const bits = await yearBits(userId, yearOf(puzzleDate), daysInYear(yearOf(puzzleDate)));
  return bits[dayOfYearIndex(puzzleDate)];
}
