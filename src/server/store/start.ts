/**
 * The first-committed-tap timestamp (§5.3, fail-case 9). `start:<userId>:<date>`
 * with SET NX — atomic first-write-wins — and a 48h TTL (key design §6.1).
 */

import { redis } from '@devvit/web/server';

const keyFor = (userId: string, date: string): string => `start:${userId}:${date}`;
const TTL_MS = 48 * 60 * 60 * 1000;

/** Records the first committed tap. True when this call set it; false when
 * a start already exists or the write fails. */
export async function setStartIfAbsent(userId: string, date: string): Promise<boolean> {
  try {
    const reply = await redis.set(keyFor(userId, date), String(Date.now()), {
      nx: true,
      expiration: new Date(Date.now() + TTL_MS),
    });
    return reply === 'OK';
  } catch {
    return false;
  }
}

/** The first-tap timestamp, or null. */
export async function getStart(userId: string, date: string): Promise<number | null> {
  try {
    const raw = await redis.get(keyFor(userId, date));
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}
