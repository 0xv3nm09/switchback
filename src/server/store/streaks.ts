/**
 * The streak store (FR-22). One bitfield per user per year:
 * `streak:<userId>:<year>`, bit index = day-of-year, 0 = Jan 1. Indexed by
 * PUZZLE DATE in UTC — never by request arrival or a client clock.
 *
 * Read as a string range and parsed locally: one read per year, no per-day
 * Redis calls.
 */

import { redis } from '@devvit/web/server';
import type { BitfieldCommand } from '@devvit/redis';

import { addDays, dayOfYearIndex, yearOf } from '../../shared/dates.js';
import type { PuzzleDate } from '../../shared/dates.js';
import { currentStreakFromBits } from './streak-bits.js';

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

function parseBits(raw: string, size: number): boolean[] {
  const bits = new Array<boolean>(size).fill(false);
  for (let i = 0; i < size && i < raw.length * 8; i++) {
    const byte = raw.charCodeAt(i >> 3) ?? 0;
    bits[i] = ((byte >> (7 - (i & 7))) & 1) === 1;
  }
  return bits;
}

async function yearBits(userId: string, year: number, size: number): Promise<boolean[]> {
  try {
    const raw = await redis.getRange(keyFor(userId, year), 0, Math.ceil(size / 8) - 1);
    return parseBits(raw ?? '', size);
  } catch {
    return new Array<boolean>(size).fill(false);
  }
}

function daysInYear(year: number): number {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 366 : 365;
}

/** Current streak as of a puzzle date, walking backward (T-22). */
export async function currentStreak(userId: string, asOf: PuzzleDate): Promise<number> {
  const year = yearOf(asOf);
  const bits = await yearBits(userId, year, daysInYear(year));
  const prevBits = await yearBits(userId, year - 1, daysInYear(year - 1));
  return currentStreakFromBits(bits, prevBits, dayOfYearIndex(asOf));
}

/** Has the user a verified solve recorded for this puzzle date? */
export async function hasSolved(userId: string, puzzleDate: PuzzleDate): Promise<boolean> {
  const bits = await yearBits(userId, yearOf(puzzleDate), daysInYear(yearOf(puzzleDate)));
  return bits[dayOfYearIndex(puzzleDate)];
}

/** The most recent solved puzzle date on or before `asOf`, or null. */
export async function lastSolvedOnOrBefore(userId: string, asOf: PuzzleDate): Promise<PuzzleDate | null> {
  for (let d = asOf; d >= addDays(asOf, -60); d = addDays(d, -1)) {
    if (await hasSolved(userId, d)) return d;
  }
  return null;
}
