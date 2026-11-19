import type {
  ArchiveResponse,
  BoardResponse,
  ChainResponse,
  EngagementResponse,
  HintResponse,
  LeaderboardResponse,
  StartResponse,
  VerifyRequest,
  VerifyResponse,
  YesterdayResponse,
} from '../../shared/api.js';
import type { Placement, SubmittedMark } from '../../shared/types.js';
import { previewQuery, type PreviewConfig } from './preview.js';

const NO_PREVIEW: PreviewConfig = {
  enabled: false,
  mode: null,
  state: null,
  sample: false,
  anonymous: false,
};

/**
 * Thin fetch wrappers for /api/. Devvit Web calls the server with plain
 * fetch — no postMessage, which sidesteps the Android message-passing
 * failure class (fail-case 11). Every wrapper degrades to `null` rather
 * than throwing; the UI designs for the degraded state. Each call is an
 * 8s-aborted fetch (🟡 audit 7): a stalled server spins no spinner forever.
 */
const TIMEOUT_MS = 8000;

async function request<T>(path: string, init?: RequestInit): Promise<T | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(path, { ...init, signal: ctl.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function withPreview(path: string, preview?: PreviewConfig): string {
  const q = previewQuery(preview ?? NO_PREVIEW);
  if (!q) return path;
  return path + (path.includes('?') ? `&${q}` : `?${q}`);
}

/** Joins query segments with the right separator — the separator is decided
 * HERE, once, never by the caller (🔴 review: `&practice=` was appended to a
 * path that had no `?` yet, so practice boards 404'd outside the harness). */
function withQuery(path: string, ...segments: Array<string | undefined>): string {
  const joined = segments.filter(Boolean).join('&');
  if (!joined) return path;
  return path + (path.includes('?') ? `&${joined}` : `?${joined}`);
}

async function get<T>(path: string, preview?: PreviewConfig): Promise<T | null> {
  return request<T>(withPreview(path, preview));
}

async function post<T>(path: string, body?: unknown, preview?: PreviewConfig): Promise<T | null> {
  return request<T>(withPreview(path, preview), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
}

export const api = {
  board: (date: string, preview?: PreviewConfig, practice?: number): Promise<BoardResponse | null> =>
    get<BoardResponse>(
      withQuery(`/api/board/${encodeURIComponent(date)}`, previewQuery(preview ?? NO_PREVIEW), practice ? `practice=${practice}` : undefined),
    ),

  start: (preview?: PreviewConfig, practice?: number, date?: string): Promise<StartResponse | null> =>
    post<StartResponse>(
      '/api/start',
      { ...(practice ? { practice } : {}), ...(date ? { date } : {}) },
      preview,
    ),

  verify: (req: VerifyRequest, preview?: PreviewConfig): Promise<VerifyResponse | null> =>
    post<VerifyResponse>('/api/verify', req, preview),

  hint: (
    marks: SubmittedMark[],
    date?: string,
    preview?: PreviewConfig,
    practice?: number,
  ): Promise<HintResponse | null> =>
    post<HintResponse>(
      '/api/hint',
      { marks, ...(date ? { date } : {}), ...(practice ? { practice } : {}) },
      preview,
    ),

  chain: (date?: string, preview?: PreviewConfig, practice?: number): Promise<ChainResponse | null> =>
    get<ChainResponse>(
      withQuery(`/api/chain`, date ? `date=${encodeURIComponent(date)}` : undefined, previewQuery(preview ?? NO_PREVIEW), practice ? `practice=${practice}` : undefined),
    ),

  leaderboard: (date: string, preview?: PreviewConfig): Promise<LeaderboardResponse | null> =>
    get<LeaderboardResponse>(withPreview(`/api/leaderboard/${encodeURIComponent(date)}`, preview)),

  archive: (preview?: PreviewConfig): Promise<ArchiveResponse | null> =>
    get<ArchiveResponse>(withPreview('/api/archive', preview)),

  follow: (preview?: PreviewConfig): Promise<EngagementResponse | null> =>
    post<EngagementResponse>('/api/follow', undefined, preview),

  comment: (preview?: PreviewConfig): Promise<EngagementResponse | null> =>
    post<EngagementResponse>('/api/comment', undefined, preview),

  yesterday: (preview?: PreviewConfig): Promise<YesterdayResponse | null> =>
    get<YesterdayResponse>(withPreview('/api/yesterday', preview)),
};

/** Placements are the piece marks only — blocked and empty are aids, never
 * submitted (§2). */
export function placementsOf(
  marks: Map<string, { kind: string; piece?: string }>,
  toCell: (key: string) => { r: number; c: number },
): Placement[] {
  const out: Placement[] = [];
  for (const [key, mark] of marks) {
    if (mark.kind === 'piece' && mark.piece) {
      out.push({ cell: toCell(key), piece: mark.piece as Placement['piece'] });
    }
  }
  return out;
}
