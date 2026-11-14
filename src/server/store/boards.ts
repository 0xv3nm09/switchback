/**
 * Board storage. `board:<date>` holds the full Board including the solution
 * — server only, never serialized to a client (FR-18). `chain:<date>` holds
 * the deduction chain so the result card never re-solves in a request.
 */

import { redis } from '@devvit/web/server';

import type { Board } from '../../shared/types.js';
import type { DeductionStep } from '../../shared/types.js';
import { generateBoard } from '../../puzzle/generator.js';

const keyFor = (date: string): string => `board:${date}`;
const chainKeyFor = (date: string): string => `chain:${date}`;

export async function getBoard(date: string): Promise<Board | null> {
  try {
    const raw = await redis.get(keyFor(date));
    return raw ? (JSON.parse(raw) as Board) : null;
  } catch {
    return null;
  }
}

/** Stores a board. Returns false when the write fails (quota) — the caller
 * falls back to deterministic generation per request, so the day is never
 * empty (fail-case 5). */
export async function setBoard(date: string, board: Board): Promise<boolean> {
  try {
    await redis.set(keyFor(date), JSON.stringify(board));
    return true;
  } catch {
    return false;
  }
}

/** Board from cache, or generated deterministically from the date and
 * re-cached. The player request path stays a Redis read on the happy path
 * (FR-21); the miss path is the safety net (fail-case 5). */
export async function getOrGenerateBoard(
  date: string,
  tier: { difficulty: Board['difficulty']; size: number },
): Promise<Board> {
  const cached = await getBoard(date);
  if (cached) return cached;
  const board = generateBoard({ date, size: tier.size, targetDifficulty: tier.difficulty });
  await setBoard(date, board);
  return board;
}

export async function getChain(date: string): Promise<DeductionStep[] | null> {
  try {
    const raw = await redis.get(chainKeyFor(date));
    return raw ? (JSON.parse(raw) as DeductionStep[]) : null;
  } catch {
    return null;
  }
}

export async function setChain(date: string, steps: DeductionStep[]): Promise<boolean> {
  try {
    await redis.set(chainKeyFor(date), JSON.stringify(steps));
    return true;
  } catch {
    return false;
  }
}
