import { Hono } from 'hono';

import type { HintRequest, HintResponse } from '../../shared/api.js';
import { nextStep } from '../../puzzle/solver-deductive.js';
import { loadBoard, publicOf, requestPuzzleDate } from '../util.js';

/**
 * POST /api/hint — the differentiator (FR-27). The deductive solver runs
 * from the PLAYER'S current state on the server; the client can neither
 * solve the board nor receive the solution. The hint names the next
 * decidable constraint and why it is decidable; the board is unchanged.
 */
export const hintRoutes = new Hono();

hintRoutes.post('/hint', async (c) => {
  const { marks, date: explicit, practice } = await c.req.json<HintRequest>();
  const date = requestPuzzleDate(explicit);
  const board = await loadBoard(date, practice);
  if (!board) return c.json({ hint: null } satisfies HintResponse);

  const hint = nextStep(publicOf(board), marks ?? []);
  return c.json({ hint } satisfies HintResponse);
});
