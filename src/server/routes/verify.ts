import { Hono } from 'hono';

import { context } from '@devvit/web/server';

import type { VerifyRequest, VerifyResponse } from '../../shared/api.js';
import type { NotRecordedReason } from '../../shared/types.js';
import { isValidRoute, matchesCounts } from '../../puzzle/validate.js';
import { getStart, setStartIfAbsent } from '../store/start.js';
import { currentStreak, markSolved } from '../store/streaks.js';
import { rankOf, recordSolve, storedTime, totalFor } from '../store/leaderboard.js';
import {
  isTodayGame,
  loadBoard,
  mergedPlacements,
  minSolveMs,
  postPuzzleDate,
  requestPuzzleDate,
} from '../util.js';

/**
 * POST /api/verify — the ONLY scoring path (FR-18). The server merges the
 * authoritative givens with the submitted placements, decides correctness,
 * computes the completion time from the server-stamped first tap, and
 * writes leaderboard and streak — degrading honestly on storage failure
 * (DR-04). Archive solves set the streak bit but never touch the day's
 * leaderboard (FR-26).
 */
export const verifyRoutes = new Hono();

verifyRoutes.post('/verify', async (c) => {
  const req = c.req.json<VerifyRequest>();
  const { placements, elapsedMs, date: explicit } = await req;
  const date = requestPuzzleDate(explicit);
  const board = await loadBoard(date);
  if (!board) return c.json({ solved: false, recorded: false, reason: 'counts' } satisfies VerifyResponse, 404);

  // --- Correctness: server-side, authoritative (FR-18 / T-18) ---
  const merged = mergedPlacements(board, placements);
  const route = isValidRoute(board.size, board.entry, board.exit, merged);
  if (!route.ok) {
    return c.json({ solved: false, recorded: false, reason: route.reason } satisfies VerifyResponse);
  }
  const counts = matchesCounts(board.rowCounts, board.colCounts, merged);
  if (!counts.ok) {
    return c.json({
      solved: false,
      recorded: false,
      reason: 'counts',
      offendingLines: counts.offendingLines,
    } satisfies VerifyResponse);
  }

  // --- Solved. Time, leaderboard, streak. ---
  const userId = context.userId;
  const today = isTodayGame(explicit);

  let timeMs = elapsedMs;
  let recorded = false;
  let notRecordedBecause: NotRecordedReason | undefined;
  let rank: number | undefined;
  let total: number | undefined;

  if (userId) {
    const start = await getStart(userId, date);
    if (start !== null) {
      timeMs = Math.max(0, Date.now() - start);
    } else {
      // No server-stamped first tap — the time cannot be trusted (T-18).
      notRecordedBecause = 'no-start';
      // Best effort: treat this verify as the first committed tap so later
      // replays of the same day still measure properly.
      await setStartIfAbsent(userId, date);
    }
  } else {
    notRecordedBecause = 'anonymous';
  }

  if (userId && today) {
    const prior = await storedTime(date, userId);
    if (prior !== null) {
      // Replays keep the first recorded time (fail-case 9).
      timeMs = prior;
      recorded = true;
      const r = await rankOf(date, userId);
      rank = r?.rank;
      total = r?.total;
    } else if (notRecordedBecause === undefined) {
      const floor = minSolveMs(board);
      if (timeMs !== undefined && timeMs < floor) {
        notRecordedBecause = 'below-floor';
      } else {
        const ok =
          timeMs !== undefined
            ? await recordSolve(date, userId, timeMs)
            : false;
        if (ok) {
          recorded = true;
          const r = await rankOf(date, userId);
          rank = r?.rank;
          total = (await totalFor(date)) ?? r?.total;
        } else {
          notRecordedBecause = 'storage-failed';
        }
      }
    }
  } else if (!today && notRecordedBecause === undefined) {
    notRecordedBecause = 'archive';
  }

  // --- Streak: every verified solve sets its puzzle-date bit (FR-22, T-22),
  // today or archive alike, leaderboard recorded or not. ---
  let streak: number | undefined;
  let streakRecorded = false;
  if (userId) {
    streakRecorded = await markSolved(userId, date);
    streak = await currentStreak(userId, postPuzzleDate());
  }

  const body: VerifyResponse = {
    solved: true,
    recorded,
    ...(timeMs !== undefined ? { timeMs } : {}),
    ...(notRecordedBecause !== undefined ? { notRecordedBecause } : {}),
    ...(rank !== undefined ? { rank } : {}),
    ...(total !== undefined ? { total } : {}),
    ...(streak !== undefined ? { streak } : {}),
    streakRecorded,
  };
  return c.json(body);
});
