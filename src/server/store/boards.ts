/**
 * Board storage. `board:<date>` holds the full Board including the solution
 * — server only, never serialized to a client (FR-18). `chain:<date>` holds
 * the deduction chain so the result card never re-solves in a request.
 */

import { redis } from '@devvit/web/server';

import type { Board } from '../../shared/types.js';
import type { DeductionStep } from '../../shared/types.js';
import { generateBoard } from '../../puzzle/generator.js';

/** Practice boards (same date, other tier) cache beside the day's real
 * board so they can never collide with it. */
const keyFor = (date: string, practice?: number): string =>
  practice ? `board:${date}:p${practice}` : `board:${date}`;
// Practice chains carry their own suffix — viewing a practice chain must
// never overwrite the daily puzzle's cached reasoning (🔴 review H2).
const chainKeyFor = (date: string, practice?: number): string =>
  practice ? `chain:${date}:p${practice}` : `chain:${date}`;

/** Difficulty for a practice size (the §6.4 cadence maps size → tier). */
export function difficultyOf(size: number): Board['difficulty'] {
  if (size === 6) return 'easy';
  if (size === 7) return 'medium';
  return 'hard';
}

export async function getBoard(date: string, practice?: number): Promise<Board | null> {
  try {
    const raw = await redis.get(keyFor(date, practice));
    return raw ? (JSON.parse(raw) as Board) : null;
  } catch {
    return null;
  }
}

/** Stores a board. Returns false when the write fails (quota) — the caller
 * falls back to deterministic generation per request, so the day is never
 * empty (fail-case 5). */
export async function setBoard(date: string, board: Board, practice?: number): Promise<boolean> {
  try {
    await redis.set(keyFor(date, practice), JSON.stringify(board));
    return true;
  } catch {
    return false;
  }
}

/** Board from cache, or generated deterministically from the date and
 * re-cached. The player request path stays a Redis read on the happy path
 * (FR-21); the miss path is the safety net (fail-case 5). `practice` selects
 * a same-date different-tier board with its own cache slot. */
export async function getOrGenerateBoard(
  date: string,
  tier: { difficulty: Board['difficulty']; size: number },
  practice?: number,
): Promise<Board> {
  const cached = await getBoard(date, practice);
  if (cached) return cached;
  const size = practice ?? tier.size;
  const board = generateBoard({
    date,
    size,
    targetDifficulty: practice ? difficultyOf(size) : tier.difficulty,
  });
  await setBoard(date, board, practice);
  return board;
}

export async function getChain(date: string, practice?: number): Promise<DeductionStep[] | null> {
  try {
    const raw = await redis.get(chainKeyFor(date, practice));
    return raw ? (JSON.parse(raw) as DeductionStep[]) : null;
  } catch {
    return null;
  }
}

export async function setChain(date: string, steps: DeductionStep[], practice?: number): Promise<boolean> {
  try {
    await redis.set(chainKeyFor(date, practice), JSON.stringify(steps));
    return true;
  } catch {
    return false;
  }
}
