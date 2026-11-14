import { Hono } from 'hono';

import { context } from '@devvit/web/server';

import type { ArchiveResponse } from '../../shared/api.js';
import { todayUtc } from '../../shared/dates.js';
import { listArchive } from '../store/archive.js';
import { hasSolved } from '../store/streaks.js';

/**
 * GET /api/archive — past boards, newest first, with the player's solved
 * marks from their streak bitfield (FR-41, FR-42). Real dates only: the
 * index lists boards the daily job actually published (FR-43).
 */
export const archiveRoutes = new Hono();

archiveRoutes.get('/archive', async (c) => {
  const dates = await listArchive(120);
  const userId = context.userId;
  const entries = [];
  for (const date of dates) {
    entries.push({ date, solved: userId ? await hasSolved(userId, date) : false });
  }
  const body: ArchiveResponse = { today: todayUtc(), entries };
  return c.json(body);
});
