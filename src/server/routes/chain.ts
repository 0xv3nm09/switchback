import { Hono } from 'hono';

import type { ChainResponse } from '../../shared/api.js';
import { solveDeductively } from '../../puzzle/solver-deductive.js';
import { getChain, setChain } from '../store/boards.js';
import { loadBoard, publicOf, requestPuzzleDate } from '../util.js';

/**
 * GET /api/chain — the full deduction chain for the board (FR-28), served
 * from the prebuild cache when available.
 */
export const chainRoutes = new Hono();

chainRoutes.get('/chain', async (c) => {
  const date = requestPuzzleDate(c.req.query('date'));
  const cached = await getChain(date);
  if (cached) return c.json({ steps: cached } satisfies ChainResponse);

  const board = await loadBoard(date);
  if (!board) return c.json({ steps: [] } satisfies ChainResponse);
  const steps = solveDeductively(publicOf(board)).steps;
  void setChain(date, steps); // best effort cache for next time
  return c.json({ steps } satisfies ChainResponse);
});
