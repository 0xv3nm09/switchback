import type { TaskRequest, TaskResponse } from '@devvit/web/server';

import { publishBoardForDate } from './publish-daily.js';
import { todayUtc } from '../../shared/dates.js';

/**
 * POST /internal/menu/publish-now — the moderator backstop if the daily job
 * missed a tick (fail-case 5, conditional check 6). Gated to moderators via
 * `forUserType` in devvit.json; idempotent like the cron.
 */
export async function publishNow(c: { req: { json: <T>() => Promise<T> } }): Promise<Response> {
  await c.req.json<TaskRequest>();
  await publishBoardForDate(todayUtc());
  return Response.json({ status: 'ok' } satisfies TaskResponse);
}
