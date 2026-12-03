/**
 * Puzzle-date handling. UTC only — never a client clock, never local time.
 * The puzzle date is derived from the Reddit post's creation time (FR-22's
 * anchor); these helpers convert and compare such dates.
 */

export type PuzzleDate = string; // YYYY-MM-DD

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isPuzzleDate(value: string): value is PuzzleDate {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** UTC date string for a timestamp. */
export function puzzleDateOf(timestampMs: number): PuzzleDate {
  return new Date(timestampMs).toISOString().slice(0, 10);
}

/** Today's UTC date — server clock only. */
export function todayUtc(): PuzzleDate {
  return puzzleDateOf(Date.now());
}

function utcMidnight(date: PuzzleDate): number {
  return new Date(`${date}T00:00:00Z`).getTime();
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: PuzzleDate, to: PuzzleDate): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / 86_400_000);
}

export function addDays(date: PuzzleDate, days: number): PuzzleDate {
  return puzzleDateOf(utcMidnight(date) + days * 86_400_000);
}

/** 0 = Jan 1 (streak bitfield index). */
export function dayOfYearIndex(date: PuzzleDate): number {
  const jan1 = utcMidnight(`${date.slice(0, 4)}-01-01`);
  return daysBetween(puzzleDateOf(jan1), date);
}

export function yearOf(date: PuzzleDate): number {
  return Number(date.slice(0, 4));
}

/** UTC weekday: 0 = Sunday … 6 = Saturday. */
export function weekdayUtc(date: PuzzleDate): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** Difficulty tier cadence (§6.4): easy 6×6 Mondays; medium 7×7 Tue–Fri and
 * Sun; hard 8×8 Saturdays. These three are the only tiers the game ships, and
 * practice uses the same sizes. (An earlier plan softened the first week after
 * launch to easy boards; that was never built, so this cadence applies from
 * day one.) */
export function tierForDate(date: PuzzleDate): { difficulty: 'easy' | 'medium' | 'hard'; size: number } {
  const wd = weekdayUtc(date);
  if (wd === 1) return { difficulty: 'easy', size: 6 };
  if (wd === 6) return { difficulty: 'hard', size: 8 };
  return { difficulty: 'medium', size: 7 };
}
