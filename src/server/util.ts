/**
 * Server-side helpers shared by the routes: puzzle-date resolution, board
 * loading, and the anti-cheat floor (fail-case 9). No Redis here — the
 * stores own that.
 */

import { context } from '@devvit/web/server';

import { isPuzzleDate, tierForDate, todayUtc } from '../shared/dates.js';
import type { PuzzleDate } from '../shared/dates.js';
import type { Board, Placement, PublicBoard } from '../shared/types.js';
import { stripSolution } from '../puzzle/generator.js';
import { getBoard } from './store/boards.js';

/**
 * The puzzle date of the current post (FR-22). The post's creation-time
 * date was stamped into postData at publish time by the server clock;
 * postData is the anchor. The client's clock is never consulted.
 */
export function postPuzzleDate(): PuzzleDate {
  const pd = context.postData?.date;
  if (typeof pd === 'string' && isPuzzleDate(pd)) return pd;
  return todayUtc();
}

/**
 * The puzzle date a request plays: an explicit archive date when valid and
 * past, otherwise the post's own date.
 */
export function requestPuzzleDate(explicit?: string): PuzzleDate {
  if (explicit && isPuzzleDate(explicit) && explicit <= todayUtc()) return explicit;
  return postPuzzleDate();
}

/** True when the request plays the post's own board (leaderboard-eligible). */
export function isTodayGame(explicit: string | undefined): boolean {
  if (!explicit) return true;
  return explicit === postPuzzleDate() || !isPuzzleDate(explicit);
}

export function tierOfDate(date: PuzzleDate): { difficulty: Board['difficulty']; size: number } {
  return tierForDate(date);
}

export async function loadBoard(date: PuzzleDate, practice?: number): Promise<Board | null> {
  return getBoard(date, practice);
}

export function publicOf(board: Board): PublicBoard {
  return stripSolution(board);
}

/** The player's authoritative board state: givens merged with submitted
 * placements. Placements on given cells are ignored (givens immutable,
 * FR-15) and non-piece marks are not track. */
export function mergedPlacements(board: Board, placements: Placement[]): Placement[] {
  const givenCells = new Set(board.givens.map((g) => `${g.cell.r},${g.cell.c}`));
  const merged = board.givens.map((g) => ({ cell: g.cell, piece: g.piece }));
  for (const p of placements) {
    if (givenCells.has(`${p.cell.r},${p.cell.c}`)) continue;
    merged.push({ cell: p.cell, piece: p.piece });
  }
  return merged;
}

/**
 * The anti-cheat floor (fail-case 9): a verified solve cannot credibly take
 * less time than a minimum derived from the board's deduction depth.
 * Deliberately conservative — a fast genuine player clears it.
 */
export function minSolveMs(board: Board): number {
  return 3_000 + 120 * board.minDeductionSteps;
}

export function formatMs(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}
