import type { JSX } from 'react';

/**
 * Designed zero-states (FR-42) — a blank panel reads as a crash.
 */
export function Empty({ title, body }: { title: string; body?: string }): JSX.Element {
  return (
    <div className="sb-empty">
      <strong>{title}</strong>
      {body ? <p style={{ margin: '0.5rem 0 0' }}>{body}</p> : null}
    </div>
  );
}
