import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { createRoot } from 'react-dom/client';

import { requestExpandedMode } from '@devvit/web/client';

import type { ArchiveResponse } from '../shared/api.js';
import { api } from './lib/api.js';
import { telemetry } from './lib/telemetry.js';
import { mountBoardApp } from './components/BoardApp.js';
import { parsePreview, type PreviewConfig } from './lib/preview.js';
import { Empty } from './components/Empty.js';
import './tokens.css';
import './board.css';

/**
 * S-06: past boards, newest first, with solved marks from the player's own
 * streak bitfield (FR-41, FR-42). Tapping a day plays that board here:
 * archive solves never touch the day's leaderboard (FR-26) but do set the
 * streak bit for that puzzle date (T-22). Real dates only — the index lists
 * what the daily job actually published (FR-43).
 */
function ArchiveApp(): JSX.Element {
  const [preview] = useState<PreviewConfig>(() => parsePreview(location.search));
  const [data, setData] = useState<ArchiveResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await api.archive(preview);
      setData(res);
      setLoading(false);
      telemetry.appReady();
    })();
  }, [preview]);

  if (playing) {
    return (
      <div className="sb-root sb-frame">
        <div className="sb-header">
          <span className="sb-title">Archive</span>
          <span className="sb-label">{playing}</span>
          <span className="sb-actions">
            <button type="button" className="sb-button" onClick={() => setPlaying(null)}>
              All dates
            </button>
          </span>
        </div>
        <div id="archive-board" />
        <ArchiveBoardHost date={playing} />
      </div>
    );
  }

  return (
    <div className="sb-root sb-frame">
      <div className="sb-header">
        <span className="sb-title">Archive</span>
        {preview.enabled ? <span className="sb-badge sb-badge--preview">preview</span> : null}
        <span className="sb-actions">
          <button
            type="button"
            className="sb-button"
            onClick={(e) => requestExpandedMode(e.nativeEvent, 'game', { title: "Today's board" })}
          >
            Today's board
          </button>
        </span>
      </div>
      {loading ? (
        <Empty title="Fetching the archive…" />
      ) : !data || data.entries.length === 0 ? (
        <Empty
          title="The archive is empty for now."
          body="One board is published each day; past boards stay playable here forever."
        />
      ) : (
        <div className="sb-archivegrid">
          {data.entries.map((e) => (
            <button
              key={e.date}
              type="button"
              className={`sb-day${e.solved ? ' sb-day--solved' : ''}${e.date === data.today ? ' sb-day--today' : ''}`}
              onClick={() => setPlaying(e.date)}
            >
              <span>{e.date}</span>
              <span className={`sb-pip${e.solved ? '' : ' sb-pip--unsolved'}`} aria-label={e.solved ? 'solved' : 'unsolved'} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Mounts the real board player for an archive date. Reuses BoardApp —
 * same play, same verify path; the server routes scoring by date. */
function ArchiveBoardHost({ date }: { date: string }): null {
  useEffect(() => {
    const el = document.getElementById('archive-board');
    if (el) mountBoardApp(el, date);
  }, [date]);
  return null;
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<ArchiveApp />);
