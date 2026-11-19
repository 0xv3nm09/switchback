import { Hono } from 'hono';

import { context, reddit } from '@devvit/web/server';

import type { LeaderboardEntry, LeaderboardResponse } from '../../shared/api.js';
import { isPuzzleDate, todayUtc } from '../../shared/dates.js';
import { rankOf, storedTime, topN, totalFor } from '../store/leaderboard.js';
import { postPuzzleDate } from '../util.js';

/**
 * GET /api/leaderboard/:date — the day's verified solves by time, the
 * player's row highlighted. Zero entries render as a designed zero-state on
 * the client (FR-42). Usernames are fetched live and never stored (§5.1
 * trust boundaries). No fabricated rows, ever (FR-43).
 */
export const leaderboardRoutes = new Hono();

leaderboardRoutes.get('/leaderboard/:date{[0-9-]{10}|today}', async (c) => {
  const param = c.req.param('date');
  const date = param && param !== 'today' && isPuzzleDate(param) ? param : postPuzzleDate();

  const userId = context.userId;
  const username = context.username ?? null;

  const rows = await topN(date, 25);
  void totalFor;

  const entries: LeaderboardEntry[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    let name = `u/${row.userId}`;
    try {
      const user = await reddit.getUserById(row.userId as `t2_${string}`);
      if (user?.username) name = user.username;
    } catch {
      // keep the id-form fallback; never fabricate a name (FR-43)
    }
    entries.push({
      rank: i + 1,
      username: name,
      timeMs: row.timeMs,
      isYou: row.userId === userId,
    });
  }

  let you: LeaderboardResponse['you'] = null;
  if (userId) {
    const r = await rankOf(date, userId);
    if (r) {
      // The stored record is the truth — entries only cover the displayed
      // top 25, so a rank outside it used to display a zero-second time
      // (🟡 review M4).
      const stored = await storedTime(date, userId);
      you = { rank: r.rank, timeMs: stored ?? 0 };
    }
  }

  const body: LeaderboardResponse = { date, entries, you, username };
  void todayUtc;
  return c.json(body);
});
