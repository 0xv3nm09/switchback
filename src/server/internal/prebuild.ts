import type { TaskRequest, TaskResponse } from '@devvit/web/server';

import { addDays, tierForDate, todayUtc } from '../../shared/dates.js';
import { getBoard, getOrGenerateBoard, setChain } from '../store/boards.js';
import { solveDeductively } from '../../puzzle/solver-deductive.js';
import { publicOf } from '../util.js';

/**
 * Pre-generate upcoming boards (FR-21): today and tomorrow, idempotent.
 * Runs off the player request path entirely — the request path is a Redis
 * read with a deterministic generate-on-miss as the safety net (fail-case 5).
 */
export async function prebuildBoards(c: { req: { json: <T>() => Promise<T> } }): Promise<Response> {
  await c.req.json<TaskRequest>();
  const today = todayUtc();
  for (const date of [today, addDays(today, 1)]) {
    const tier = tierForDate(date);
    const existing = await getBoard(date);
    if (existing) continue;
    const board = await getOrGenerateBoard(date, tier);
    void setChain(date, solveDeductively(publicOf(board)).steps);
  }
  return Response.json({ status: 'ok' } satisfies TaskResponse);
}
