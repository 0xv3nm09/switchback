import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { createRoot } from 'react-dom/client';

import { requestExpandedMode } from '@devvit/web/client';
import { safeContext } from './lib/context.js';
import { parsePreview, type PreviewConfig } from './lib/preview.js';

import type { LeaderboardResponse } from '../shared/api.js';
import { api } from './lib/api.js';
import { telemetry } from './lib/telemetry.js';
import { Empty } from './components/Empty.js';
import './tokens.css';
import './board.css';

/** S-05: today's verified solves by time, the player's row highlighted,
 * designed zero-state (FR-42), no fabricated rows (FR-43). */
function LeaderboardApp(): JSX.Element {
  const [preview] = useState<PreviewConfig>(() => parsePreview(location.search));
  const pd = safeContext().postData;
  const date = typeof pd?.date === 'string' ? pd.date : '';
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      const res = await api.leaderboard(date || 'today', preview);
      setData(res);
      setLoading(false);
      telemetry.appReady();
    })();
  }, [date, preview]);

  return (
    <div className="sb-root sb-frame">
      <div className="sb-header">
        <span className="sb-title">Leaderboard</span>
        {preview.enabled ? <span className="sb-badge sb-badge--preview">preview</span> : null}
        <span className="sb-label">{data?.date ?? date}</span>
        <span className="sb-actions">
          <button
            type="button"
            className="sb-button"
            onClick={(e) => requestExpandedMode(e.nativeEvent, 'game', { title: "Today's board" })}
          >
            Back to the board
          </button>
        </span>
      </div>

      {loading ? (
        <Empty title="Counting the day's solves…" />
      ) : !data || data.entries.length === 0 ? (
        <Empty
          title="No verified solves yet today."
          body="The first finisher claims rank 1. Times are measured from your first tap to a verified solve, on the server."
        />
      ) : (
        <div className="sb-list">
          {data.entries.map((e) => (
            <div key={e.rank} className={`sb-row${e.isYou ? ' sb-row--you' : ''}`}>
              <span>{e.rank}</span>
              <span>{e.username}</span>
              <span>{formatMs(e.timeMs)}</span>
            </div>
          ))}
          {data.you && data.you.rank > 25 ? (
            <div className="sb-row sb-row--you">
              <span>{data.you.rank}</span>
              <span>{data.username ?? 'you'}</span>
              <span>{formatMs(data.you.timeMs)}</span>
            </div>
          ) : null}
        </div>
      )}
      <p className="sb-cue">
        {data?.entries.length ?? 0} of the day's solves shown. Times are server-measured; replays keep your first time.
      </p>
    </div>
  );
}

function formatMs(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<LeaderboardApp />);
