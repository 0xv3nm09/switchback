import { Hono } from 'hono';

import type { YesterdayResponse } from '../../shared/api.js';
import { addDays, tierForDate } from '../../shared/dates.js';
import { getOrGenerateBoard } from '../store/boards.js';
import { topN } from '../store/leaderboard.js';
import { loadBoard, postPuzzleDate } from '../util.js';

/**
 * GET /api/yesterday — yesterday's finished route and its median solve time
 * for the result card (A3). Yesterday's puzzle is expired, so its solution
 * is published history — the same trade every daily puzzle makes when it
 * prints yesterday's answer. Sending it never enables play (the archive is
 * the way to *play* past boards) and never touches scoring.
 */
export const yesterdayRoutes = new Hono();

yesterdayRoutes.get('/yesterday', async (c) => {
  const date = addDays(postPuzzleDate(), -1);
  const tier = tierForDate(date);
  const board = await loadBoard(date) ?? (await getOrGenerateBoard(date, tier));
  const times = (await topN(date, 500)).map((r) => r.timeMs).sort((a, b) => a - b);
  const medianMs = times.length > 0 ? times[Math.floor(times.length / 2)] : undefined;
  const body: YesterdayResponse = {
    date,
    difficulty: board.difficulty,
    size: board.size,
    solution: board.solution,
    ...(medianMs !== undefined ? { medianMs, solvers: times.length } : {}),
  };
  return c.json(body);
});
