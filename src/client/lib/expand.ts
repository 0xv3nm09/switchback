import { requestExpandedMode } from '@devvit/web/client';

/**
 * Ask the Devvit host to open an expanded view.
 *
 * `requestExpandedMode` needs the `devvit` global, which exists only inside a
 * Devvit webview. Outside it — `npm run preview`, the zero-key path the README
 * sends reviewers down — the bare call throws `devvit is not defined` and the
 * button silently does nothing.
 *
 * BoardApp already guards `addWebViewModeListener` this way, with a comment
 * about being outside the Devvit host; the expand calls were simply missed.
 * Here the fallback also *works*: each view has its own HTML entry, so the
 * preview navigates to it rather than just swallowing the error.
 */
export function expandTo(
  event: MouseEvent,
  view: 'game' | 'leaderboard' | 'archive',
  options: { title: string },
): void {
  try {
    requestExpandedMode(event, view, options);
  } catch {
    // Not in a Devvit webview. Each expanded view is a real page in the
    // preview build, so go there directly.
    if (typeof window !== 'undefined') window.location.href = `/${view}.html`;
  }
}
