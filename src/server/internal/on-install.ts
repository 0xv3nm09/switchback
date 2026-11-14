import type { TaskRequest, TaskResponse } from '@devvit/web/server';

import { prebuildBoards } from './prebuild.js';
import { publishBoardForDate } from './publish-daily.js';
import { todayUtc } from '../../shared/dates.js';

/**
 * POST /internal/triggers/on-app-install — first boot: prebuild today's
 * board and publish the first post immediately, so the subreddit has a
 * playable board and the archive starts accumulating from day one (FR-41,
 * conditional check 7).
 */
export async function onAppInstall(c: { req: { json: <T>() => Promise<T> } }): Promise<Response> {
  await c.req.json<TaskRequest>();
  try {
    await prebuildBoards(c);
  } catch {
    // Board generation failing must not block installation.
  }
  try {
    await publishBoardForDate(todayUtc());
  } catch {
    // The moderator menu item is the manual backstop (fail-case 5).
  }
  return Response.json({ status: 'ok' } satisfies TaskResponse);
}
