/**
 * The per-day leaderboard (FR-23). Sorted set `lb:<date>`, member = userId,
 * score = completion ms ascending (lower is better). Capped with
 * zRemRangeByRank so the set never grows without bound (fail-case 6).
 */

import { redis } from '@devvit/web/server';

const keyFor = (date: string): string => `lb:${date}`;
/** The displayed cap — the set is trimmed to this after every write. */
export const LEADERBOARD_CAP = 250;

export type LeaderboardRow = { userId: string; timeMs: number };

/** Records a verified time. Returns false when the write fails (DR-04). */
export async function recordSolve(date: string, userId: string, timeMs: number): Promise<boolean> {
  try {
    // First time wins: a replay must not overwrite the recorded score
    // (fail-case 9), so check before writing.
    const prior = await storedTime(date, userId);
    if (prior !== null) return true;
    await redis.zAdd(keyFor(date), { member: userId, score: timeMs });
    await trim(date, LEADERBOARD_CAP);
    return true;
  } catch {
    return false;
  }
}

/** The user's stored time if they are already on the board (replays keep
 * their first time). */
export async function storedTime(date: string, userId: string): Promise<number | null> {
  try {
    const score = await redis.zScore(keyFor(date), userId);
    return score === undefined ? null : score;
  } catch {
    return null;
  }
}

/** 1-based rank and total. Ascending score = better rank. */
export async function rankOf(
  date: string,
  userId: string,
): Promise<{ rank: number; total: number } | null> {
  try {
    const rows = await topN(date, LEADERBOARD_CAP);
    const idx = rows.findIndex((r) => r.userId === userId);
    if (idx < 0) return null;
    return { rank: idx + 1, total: rows.length };
  } catch {
    return null;
  }
}

export async function topN(date: string, n: number): Promise<LeaderboardRow[]> {
  try {
    const rows = await redis.zRange(keyFor(date), 0, n - 1, { by: 'rank' });
    return rows.map((r) => ({ userId: r.member, timeMs: r.score }));
  } catch {
    return [];
  }
}

export async function totalFor(date: string): Promise<number> {
  try {
    return await redis.zCard(keyFor(date));
  } catch {
    return 0;
  }
}

/** Keeps the best `keep` entries, removes the rest. */
export async function trim(date: string, keep: number): Promise<void> {
  try {
    await redis.zRemRangeByRank(keyFor(date), keep, -1);
  } catch {
    // A failed trim is harmless — the next successful write retries.
  }
}
