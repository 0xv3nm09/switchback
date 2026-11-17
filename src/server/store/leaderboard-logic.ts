/**
 * Pure leaderboard mechanics (T-23) — ordering, rank, and the storage cap.
 * Split from store/leaderboard.ts so the arithmetic is testable without the
 * Redis client. The store owns I/O; this owns the maths.
 */

export type LeaderboardRow = { userId: string; timeMs: number };

/** 1-based rank in ascending-time order, or null when absent. Sorts
 * internally (stably — ties keep insertion order), so callers can pass rows
 * in any order. */
export function rankInRows(
  rows: LeaderboardRow[],
  userId: string,
): { rank: number; total: number } | null {
  const sorted = [...rows].sort((a, b) => a.timeMs - b.timeMs);
  const idx = sorted.findIndex((r) => r.userId === userId);
  if (idx < 0) return null;
  return { rank: idx + 1, total: sorted.length };
}

/**
 * Insert a solve, keeping the player's FIRST time on replay (fail-case 9):
 * a replay never overwrites the recorded score. Returns the new rows (sorted
 * ascending — the display order) and whether a write actually happened.
 */
export function upsertKeepFirst(
  rows: LeaderboardRow[],
  userId: string,
  timeMs: number,
  keep: number,
): { rows: LeaderboardRow[]; recorded: boolean } {
  const sorted = [...rows].sort((a, b) => a.timeMs - b.timeMs);
  if (sorted.some((r) => r.userId === userId)) return { rows: sorted, recorded: false };
  sorted.push({ userId, timeMs });
  sorted.sort((a, b) => a.timeMs - b.timeMs);
  return { rows: capRows(sorted, keep), recorded: true };
}

/**
 * Keep the fastest `keep` rows. The cap guards the unpublished app's
 * 100 MB Redis storage (fail-case 6).
 */
export function capRows(rows: LeaderboardRow[], keep: number): LeaderboardRow[] {
  return [...rows].sort((a, b) => a.timeMs - b.timeMs).slice(0, Math.max(0, keep));
}

/** Median solve time from an unsorted set of times, or undefined when empty. */
export function medianOf(times: number[]): number | undefined {
  if (times.length === 0) return undefined;
  const sorted = [...times].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}
