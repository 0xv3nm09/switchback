/**
 * Preview harness flag parsing — query params that force UI states for LOCAL
 * visual testing. Never set by the Reddit runtime, so real players never
 * enter these paths (and the shipped server never sets previewMarks).
 *
 *   ?preview=1        enable the harness (adds a visible PREVIEW chip)
 *   &mode=expanded    force the expanded home layout in a plain browser
 *   &state=midplay    seed a plausible half-played board (under/satisfied/over counts)
 *   &state=wrong      seed a full board with a corrupted route → commit shows the DR-02 response
 *   &state=solved     seed the full solution (commit gate enabled, one tap away)
 *   &state=result     seed + auto-commit → train run and result card immediately
 *   &sample=1         seed sample leaderboard/archive rows (labelled Preview Bots)
 *   &anon=1           simulate a logged-out visitor (FR-44)
 */

export type PreviewState = 'midplay' | 'wrong' | 'solved' | 'result';

export interface PreviewConfig {
  enabled: boolean;
  mode: 'inline' | 'expanded' | null;
  state: PreviewState | null;
  sample: boolean;
  anonymous: boolean;
}

const STATES: PreviewState[] = ['midplay', 'wrong', 'solved', 'result'];

export function parsePreview(search: string): PreviewConfig {
  try {
    const p = new URLSearchParams(search);
    const enabled = p.get('preview') === '1' || p.get('preview') === 'expanded' || STATES.some((s) => p.get('state') === s);
    const modeParam = p.get('mode');
    const stateParam = p.get('state') as PreviewState | null;
    return {
      enabled,
      mode: modeParam === 'expanded' || stateParam ? 'expanded' : modeParam === 'inline' ? 'inline' : null,
      state: enabled && stateParam && STATES.includes(stateParam) ? stateParam : null,
      sample: enabled && p.get('sample') === '1',
      anonymous: p.get('anon') === '1',
    };
  } catch {
    return { enabled: false, mode: null, state: null, sample: false, anonymous: false };
  }
}

/** Bare query params for API calls while previewing — callers join with
 * `?` or `&` depending on whether the path already carries a query. */
export function previewQuery(preview: PreviewConfig): string {
  if (!preview.enabled) return '';
  const p = new URLSearchParams();
  p.set('preview', '1');
  if (preview.state) p.set('state', preview.state);
  if (preview.sample) p.set('sample', '1');
  return p.toString();
}

/** The preview user the mock server attributes solves to. */
export const PREVIEW_USER = 't2_preview';
