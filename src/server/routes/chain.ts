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
  const practiceRaw = Number(c.req.query('practice'));
  const practice = practiceRaw === 6 || practiceRaw === 7 || practiceRaw === 8 ? practiceRaw : undefined;
  const cached = await getChain(date, practice);
  if (cached) return c.json({ steps: cached } satisfies ChainResponse);

  const board = await loadBoard(date, practice);
  if (!board) return c.json({ steps: [] } satisfies ChainResponse);
  const steps = solveDeductively(publicOf(board)).steps;
  // Awaited — same reasoning as prebuild (🔴 audit 4): a fire-and-forget
  // write can be torn down with the request, and the compute already ran.
  await setChain(date, steps, practice);
  return c.json({ steps } satisfies ChainResponse);
});
