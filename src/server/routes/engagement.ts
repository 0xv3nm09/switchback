import { Hono } from 'hono';

import { context, redis, reddit } from '@devvit/web/server';

import type { EngagementResponse } from '../../shared/api.js';
import { storedTime } from '../store/leaderboard.js';
import { hasSolved } from '../store/streaks.js';
import { formatMs, postPuzzleDate } from '../util.js';

/**
 * Opt-in Reddit actions (FR-25). Both fire ONLY on an explicit user tap —
 * the client calls these from click handlers, and the asUser scopes
 * (SUBSCRIBE_TO_SUBREDDIT, SUBMIT_COMMENT) are declared in devvit.json.
 *
 * Two hard rules here beyond FR-25:
 *  - a comment may only state a solve that the streak bitfield can prove
 *    (FR-43 by another door: no unearned claims, ever);
 *  - both actions are idempotent per user per day — repeat taps never spam
 *    the daily thread (Devvit Rules treat spam as a review issue).
 */
export const engagementRoutes = new Hono();

/** Follow the subreddit. One tap, no prompts on the player's behalf. */
engagementRoutes.post('/follow', async (c) => {
  try {
    const userId = context.userId;
    if (!userId) return c.json({ ok: false, error: 'sign in to follow' } satisfies EngagementResponse);
    const key = `followed:${userId}:${postPuzzleDate()}`;
    if (await redis.get(key)) return c.json({ ok: true } satisfies EngagementResponse);
    await reddit.subscribeToCurrentSubreddit();
    await redis.set(key, '1', { expiration: new Date(Date.now() + 7 * 86_400_000) });
    return c.json({ ok: true } satisfies EngagementResponse);
  } catch (e) {
    console.error(`follow failed: ${e instanceof Error ? e.stack : String(e)}`);
    return c.json({ ok: false, error: 'could not follow right now' } satisfies EngagementResponse);
  }
});

/**
 * Comment on the post. Gated on the streak bitfield — the authoritative
 * record of a verified solve — so the comment can only ever state a real
 * fact, composed SERVER-SIDE from the player's verified leaderboard entry,
 * never from client-provided numbers (FR-43).
 */
engagementRoutes.post('/comment', async (c) => {
  try {
    const userId = context.userId;
    if (!userId) return c.json({ ok: false, error: 'sign in to comment' } satisfies EngagementResponse);
    const date = postPuzzleDate();
    if (!(await hasSolved(userId, date))) {
      return c.json({ ok: false, error: 'solve today\'s board first' } satisfies EngagementResponse);
    }
    const key = `commented:${userId}:${date}`;
    if (await redis.get(key)) return c.json({ ok: true } satisfies EngagementResponse);
    if (!context.postId) return c.json({ ok: false, error: 'no post context' } satisfies EngagementResponse);
    const timeMs = await storedTime(date, userId);
    const text =
      timeMs !== null
        ? `I solved today's board in ${formatMs(timeMs)}. 🚂`
        : 'I solved today\'s board. 🚂';
    await reddit.submitComment({ id: context.postId, text });
    await redis.set(key, '1', { expiration: new Date(Date.now() + 7 * 86_400_000) });
    return c.json({ ok: true } satisfies EngagementResponse);
  } catch (e) {
    console.error(`comment failed: ${e instanceof Error ? e.stack : String(e)}`);
    return c.json({ ok: false, error: 'could not comment right now' } satisfies EngagementResponse);
  }
});
