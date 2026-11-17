import type { TaskRequest, TaskResponse } from '@devvit/web/server';

import { addDays, tierForDate, todayUtc } from '../../shared/dates.js';
import { getChain, getOrGenerateBoard, setChain } from '../store/boards.js';
import { solveDeductively } from '../../puzzle/solver-deductive.js';
import { publicOf } from '../util.js';

/**
 * Ensure a board and its deduction chain are cached for a date (FR-21).
 * Idempotent and awaited — a fire-and-forget chain write can be torn down
 * with the invocation, and the chain is the most expensive thing to
 * recompute and the heart of the result card (🔴 audit 4).
 */
export async function ensureBoardCached(date: string): Promise<void> {
  const tier = tierForDate(date);
  const board = await getOrGenerateBoard(date, tier);
  if (!(await getChain(date))) {
    await setChain(date, solveDeductively(publicOf(board)).steps);
  }
}

/**
 * Pre-generate upcoming boards (FR-21): today and tomorrow, idempotent.
 * Runs off the player request path entirely — the request path is a Redis
 * read with a deterministic generate-on-miss as the safety net (fail-case 5).
 */
export async function prebuildBoards(c: { req: { json: <T>() => Promise<T> } }): Promise<Response> {
  await c.req.json<TaskRequest>();
  const today = todayUtc();
  for (const date of [today, addDays(today, 1)]) {
    await ensureBoardCached(date);
  }
  return Response.json({ status: 'ok' } satisfies TaskResponse);
}
