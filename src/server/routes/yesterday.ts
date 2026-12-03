import { Hono } from 'hono';

import type { YesterdayResponse } from '../../shared/api.js';
import { addDays, tierForDate } from '../../shared/dates.js';
import { getOrGenerateBoard } from '../store/boards.js';
import { topN } from '../store/leaderboard.js';
import { routePathsFor } from '../../shared/geometry.js';
import { loadBoard, postPuzzleDate } from '../util.js';

/**
 * GET /api/yesterday — yesterday's finished route and its median solve time
 * for the result card (A3). Yesterday's puzzle is expired, so publishing its
 * route is the same trade every daily puzzle makes when it prints yesterday's
 * answer.
 *
 * It ships as DRAWN PATH STRINGS, never placements. Yesterday's board stays
 * playable in the archive and an archive solve sets a streak bit, so handing
 * the client `Array<{cell,piece}>` here would have let anyone fetch the answer
 * and post it straight to /api/verify for a free streak day. A picture cannot
 * be submitted. (The streak bit additionally requires a verified, floor-
 * clearing time — see routes/verify.ts.)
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
    routePaths: routePathsFor(board.solution),
    entry: board.entry,
    exit: board.exit,
    ...(medianMs !== undefined ? { medianMs, solvers: times.length } : {}),
  };
  return c.json(body);
});
