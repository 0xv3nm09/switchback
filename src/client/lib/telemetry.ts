/**
 * Journeys telemetry façade (FR-29, FR-30).
 *
 * HONEST STATUS, stated plainly (the README says the same): the Journeys
 * client module (`@devvit/analytics/client/reddit`) is not part of the
 * public 0.15.3 npm surface — the telemetry plugin exists on the platform
 * but is allowlist-gated and activated after app review, which the
 * hackathon asks us not to seek. So this façade is the instrumentation
 * seam: every call site is already commitment-only (tap `click` events,
 * never `mousedown`/`touchstart`), `Journey.Start` fires on the first
 * explicit user tap, no PII is passed, and NOTHING in the app depends on
 * it (FR-30) — streaks and leaderboards are computed from our own Redis
 * state. When the module becomes available, `emit` forwards to it and
 * nothing else changes.
 */

type Event = 'App.Ready' | 'Journey.Start' | 'Journey.Progress' | 'Journey.Interaction' | 'Journey.End';

function emit(event: Event, payload?: Record<string, number>): void {
  // Deliberate no-op today. See the note above and README §Telemetry.
  void event;
  void payload;
}

export const telemetry = {
  /** View finished loading. Fires once on mount. */
  appReady: (): void => emit('App.Ready'),
  /** First committed cell tap — an explicit user action (never on load). */
  journeyStart: (): void => emit('Journey.Start'),
  /** p in 0.0–1.0; fired on committed cell decisions, in coarse steps. */
  progress: (p: number): void => emit('Journey.Progress', { progress: p }),
  /** The player took a hint. */
  hintTaken: (): void => emit('Journey.Interaction'),
  /** The session concluded on the result card. */
  journeyEnd: (win: boolean, scoreMs?: number): void =>
    emit('Journey.End', win && scoreMs !== undefined ? { win: 1, score: scoreMs } : { win: win ? 1 : 0 }),
};
