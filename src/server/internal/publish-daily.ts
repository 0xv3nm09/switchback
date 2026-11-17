import { context, reddit } from '@devvit/web/server';
import type { TaskRequest, TaskResponse } from '@devvit/web/server';

import { tierForDate, todayUtc } from '../../shared/dates.js';
import { addArchiveEntry, hasArchiveEntry } from '../store/archive.js';
import { getChain, getOrGenerateBoard, setChain } from '../store/boards.js';
import { solveDeductively } from '../../puzzle/solver-deductive.js';
import { publicOf } from '../util.js';

/**
 * Publish one board post for a UTC date. Idempotent: a date already in the
 * archive index is skipped, so a double-fired cron cannot duplicate posts.
 * The board is generated (and cached) BEFORE the post exists — a player
 * opening the post finds a warm cache (FR-21).
 */
export async function publishBoardForDate(date: string, titleDate = date): Promise<void> {
  if (await hasArchiveEntry(date)) return;

  const tier = tierForDate(date);
  const board = await getOrGenerateBoard(date, tier);
  // Cache the deduction chain so /api/chain never re-solves in a request.
  // Awaited: the cron has the budget, and a dropped write silently removes
  // the result card's teaching moment (🔴 audit 4).
  if (!(await getChain(date))) {
    await setChain(date, solveDeductively(publicOf(board)).steps);
  }

  const post = await reddit.submitCustomPost({
    subredditName: context.subredditName,
    title: `Switchback — ${titleDate}`,
    entry: 'default',
    // FR-08: the old.reddit / no-web-view fallback renders a legible
    // invitation instead of nothing.
    textFallback: {
      text: `Switchback — a daily transit-routing puzzle. Tap squares to lay one continuous line of track from the left-hand entrance to the bottom exit, matching every row and column count. Playable in the Reddit app on iOS, Android and web.`,
    },
    postData: { date },
  });
  await addArchiveEntry(date, post.id);
}

/** The scheduled daily post (FR-20). The date comes from the SERVER clock. */
export async function publishDailyBoard(c: { req: { json: <T>() => Promise<T> } }): Promise<Response> {
  await c.req.json<TaskRequest>();
  await publishBoardForDate(todayUtc());
  return Response.json({ status: 'ok' } satisfies TaskResponse);
}
