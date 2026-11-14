import type {
  ArchiveResponse,
  BoardResponse,
  ChainResponse,
  HintResponse,
  LeaderboardResponse,
  StartResponse,
  VerifyRequest,
  VerifyResponse,
} from '../../shared/api.js';
import type { SubmittedMark } from '../../shared/types.js';
import { previewQuery, PREVIEW_USER, type PreviewConfig } from './preview.js';

const NO_PREVIEW: PreviewConfig = { enabled: false, mode: null, state: null, sample: false, anonymous: false };
import type { Placement } from '../../shared/types.js';

/**
 * Thin fetch wrappers for /api/. Devvit Web calls the server with plain
 * fetch — no postMessage, which sidesteps the Android message-passing
 * failure class (fail-case 11). Every wrapper degrades to `null` rather
 * than throwing; the UI designs for the degraded state.
 */

async function get<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function post<T>(path: string, body?: unknown, preview?: PreviewConfig): Promise<T | null> {
  try {
    const identity =
      preview?.enabled && !preview.anonymous ? { identity: PREVIEW_USER } : {};
    const q = previewQuery(preview ?? NO_PREVIEW);
    const res = await fetch(path + (q ? `?${q}` : ''), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...(body ?? {}), ...identity }),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const api = {
  board: (date: string, preview?: PreviewConfig): Promise<BoardResponse | null> => {
    const q = previewQuery(preview ?? NO_PREVIEW);
    return get(`/api/board/${encodeURIComponent(date)}${q ? `?${q}` : ''}`);
  },
  start: (preview?: PreviewConfig): Promise<StartResponse | null> => post('/api/start', undefined, preview),
  verify: (req: VerifyRequest, preview?: PreviewConfig): Promise<VerifyResponse | null> => post('/api/verify', req, preview),
  hint: (marks: SubmittedMark[], date?: string, preview?: PreviewConfig): Promise<HintResponse | null> =>
    post('/api/hint', { marks, ...(date ? { date } : {}) }, preview),
  chain: (date?: string, preview?: PreviewConfig): Promise<ChainResponse | null> => {
    const q = previewQuery(preview ?? NO_PREVIEW);
    return get(`/api/chain${date ? `?date=${encodeURIComponent(date)}` : ''}${q ? `${date ? '&' : '?'}${q}` : ''}`);
  },
  leaderboard: (date: string, preview?: PreviewConfig): Promise<LeaderboardResponse | null> => {
    const q = previewQuery(preview ?? NO_PREVIEW);
    return get(`/api/leaderboard/${encodeURIComponent(date)}${q ? `?${q}` : ''}`);
  },
  archive: (preview?: PreviewConfig): Promise<ArchiveResponse | null> => {
    const q = previewQuery(preview ?? NO_PREVIEW);
    return get(`/api/archive${q ? `?${q}` : ''}`);
  },
  follow: (preview?: PreviewConfig): Promise<{ ok: boolean } | null> => post('/api/follow', undefined, preview),
  comment: (preview?: PreviewConfig): Promise<{ ok: boolean } | null> => post('/api/comment', undefined, preview),
};

/** Placements are the piece marks only — blocked and empty are aids, never
 * submitted (§2). */
export function placementsOf(marks: Map<string, { kind: string; piece?: string }>, toCell: (key: string) => { r: number; c: number }): Placement[] {
  const out: Placement[] = [];
  for (const [key, mark] of marks) {
    if (mark.kind === 'piece' && mark.piece) {
      out.push({ cell: toCell(key), piece: mark.piece as Placement['piece'] });
    }
  }
  return out;
}
