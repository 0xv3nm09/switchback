/**
 * The archive index (FR-26, FR-41). `archive:index` is a sorted set,
 * member = puzzle date, score = epoch day — newest first on read.
 * `post:<date>` remembers the post that carries each board.
 */

import { redis } from '@devvit/web/server';

import { daysBetween, todayUtc } from '../../shared/dates.js';

const INDEX = 'archive:index';
const postKeyFor = (date: string): string => `post:${date}`;

export async function addArchiveEntry(date: string, postId: string): Promise<boolean> {
  try {
    const epochDay = daysBetween('1970-01-01', date);
    await redis.zAdd(INDEX, { member: date, score: epochDay });
    await redis.set(postKeyFor(date), postId);
    return true;
  } catch {
    return false;
  }
}

/** Dates newest first. */
export async function listArchive(limit = 120): Promise<string[]> {
  try {
    const rows = await redis.zRange(INDEX, 0, limit - 1, { by: 'rank', reverse: true });
    return rows.map((r) => r.member);
  } catch {
    return [];
  }
}

export async function postIdFor(date: string): Promise<string | null> {
  try {
    return (await redis.get(postKeyFor(date))) ?? null;
  } catch {
    return null;
  }
}

/** True when the archive already has an entry for the date — the daily
 * publisher is idempotent against double-fires. */
export async function hasArchiveEntry(date: string): Promise<boolean> {
  const id = await postIdFor(date);
  return id !== null;
}

/** The newest archive date on or before today — "the latest published day". */
export async function latestArchiveDate(): Promise<string | null> {
  const dates = await listArchive(1);
  return dates[0] ?? null;
}

export async function isArchived(date: string): Promise<boolean> {
  return date <= todayUtc() && (await hasArchiveEntry(date));
}
