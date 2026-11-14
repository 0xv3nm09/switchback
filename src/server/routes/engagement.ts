import { Hono } from 'hono';

import { context, reddit } from '@devvit/web/server';

import type { EngagementResponse } from '../../shared/api.js';
import { storedTime } from '../store/leaderboard.js';
import { formatMs, postPuzzleDate } from '../util.js';

/**
 * Opt-in Reddit actions (FR-25). Both fire ONLY on an explicit user tap —
 * the client calls these from click handlers, and the asUser scopes
 * (SUBSCRIBE_TO_SUBREDDIT, SUBMIT_COMMENT) are declared in devvit.json.
 */
export const engagementRoutes = new Hono();

/** Follow the subreddit. One tap, no prompts on the player's behalf. */
engagementRoutes.post('/follow', async (c) => {
  try {
    await reddit.subscribeToCurrentSubreddit();
    return c.json({ ok: true } satisfies EngagementResponse);
  } catch (e) {
    return c.json({ ok: false, error: String(e) } satisfies EngagementResponse);
  }
});

/**
 * Comment on the post. The text is composed SERVER-SIDE from the player's
 * verified leaderboard entry — never from client-provided numbers — so the
 * comment states only real facts (FR-43).
 */
engagementRoutes.post('/comment', async (c) => {
  try {
    const date = postPuzzleDate();
    const timeMs = context.userId ? await storedTime(date, context.userId) : null;
    const text =
      timeMs !== null
        ? `I solved today's board in ${formatMs(timeMs)}. 🚂`
        : 'I solved today\'s board. 🚂';
    if (!context.postId) return c.json({ ok: false, error: 'no post context' } satisfies EngagementResponse);
    await reddit.submitComment({ id: context.postId, text });
    return c.json({ ok: true } satisfies EngagementResponse);
  } catch (e) {
    return c.json({ ok: false, error: String(e) } satisfies EngagementResponse);
  }
});
