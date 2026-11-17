/**
 * The first-committed-tap timestamp (§5.3, fail-case 9). `start:<userId>:<date>`
 * with SET NX — atomic first-write-wins. TTL is 7 days: keys are ~20 bytes
 * against the 100 MB unpublished budget, and a 48h expiry silently penalised
 * a player who opened Monday's board and finished Wednesday (🟡 audit 9).
 * Practice boards carry their own key suffix.
 */

import { redis } from '@devvit/web/server';

const keyFor = (userId: string, date: string, practice?: number): string =>
  practice ? `start:${userId}:${date}:p${practice}` : `start:${userId}:${date}`;
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Records the first committed tap. True when this call set it; false when
 * a start already exists or the write fails. */
export async function setStartIfAbsent(
  userId: string,
  date: string,
  practice?: number,
): Promise<boolean> {
  try {
    const reply = await redis.set(keyFor(userId, date, practice), String(Date.now()), {
      nx: true,
      expiration: new Date(Date.now() + TTL_MS),
    });
    return reply === 'OK';
  } catch {
    return false;
  }
}

/** The first-tap timestamp, or null. */
export async function getStart(
  userId: string,
  date: string,
  practice?: number,
): Promise<number | null> {
  try {
    const raw = await redis.get(keyFor(userId, date, practice));
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}
