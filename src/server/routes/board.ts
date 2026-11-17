import { Hono } from 'hono';

import { context } from '@devvit/web/server';

import type { BoardResponse } from '../../shared/api.js';
import { isPuzzleDate, todayUtc } from '../../shared/dates.js';
import { getOrGenerateBoard } from '../store/boards.js';
import { currentStreak, hasSolved } from '../store/streaks.js';
import { loadBoard, postPuzzleDate, publicOf, tierOfDate } from '../util.js';

/**
 * GET /api/board/:date — the board for today or an archive date, without
 * its solution (FR-18). Cache-first; the miss path generates deterministically
 * from the date so the day is never empty (fail-case 5).
 */
export const boardRoutes = new Hono();

boardRoutes.get('/board/:date{[0-9-]{10}|today}', async (c) => {
  const param = c.req.param('date');
  const postDate = postPuzzleDate();
  const date = param && param !== 'today' && isPuzzleDate(param) && param <= todayUtc() ? param : postDate;
  // ?practice=6|7|8 — same date, other tier, outside leaderboard and streak.
  const practiceRaw = Number(c.req.query('practice'));
  const practice = practiceRaw === 6 || practiceRaw === 7 || practiceRaw === 8 ? practiceRaw : undefined;
  const mode: 'today' | 'archive' | 'practice' = practice
    ? 'practice'
    : date === postDate
      ? 'today'
      : 'archive';

  const tier = tierOfDate(date);
  const board = await loadBoard(date, practice).then((b) => b ?? getOrGenerateBoard(date, tier, practice));

  const userId = context.userId;
  const streak = userId ? await currentStreak(userId, todayUtc()) : null;
  const solvedAlready = userId ? await hasSolved(userId, date) : false;

  const body: BoardResponse = {
    board: publicOf(board),
    mode,
    streak,
    solvedAlready,
    today: todayUtc(),
  };
  return c.json(body);
});
