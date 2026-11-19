import { Hono } from 'hono';

import type { StartResponse } from '../../shared/api.js';
import { context } from '@devvit/web/server';

import { setStartIfAbsent } from '../store/start.js';
import { requestPuzzleDate } from '../util.js';

/**
 * POST /api/start — stamps the first committed tap (§5.3). SET NX, so only
 * the player's first tap of the day records; completion time is measured
 * from this server timestamp (T-18, fail-case 9).
 */
export const startRoutes = new Hono();

startRoutes.post('/start', async (c) => {
  const userId = context.userId;
  if (!userId) return c.json({ recorded: false } satisfies StartResponse);
  const body = await c.req
    .json<{ practice?: number; date?: string }>()
    .catch(() => ({}) as { practice?: number; date?: string });
  const practice = body.practice === 6 || body.practice === 7 || body.practice === 8 ? body.practice : undefined;
  const date = requestPuzzleDate(body.date);
  const recorded = await setStartIfAbsent(userId, date, practice);
  return c.json({ recorded } satisfies StartResponse);
});
