import { useState } from 'react';
import type { JSX } from 'react';

import type { DeductionStep } from '../../shared/types.js';
import type { VerifyResponse } from '../../shared/api.js';
import { api } from '../lib/api.js';
import { DeductionChain } from './DeductionChain.js';
import { Empty } from './Empty.js';

/**
 * The result card (S-03, FR-24): route (drawn beneath, on the board), time,
 * streak, rank, and ONE next step — see how it could have been reasoned.
 * Opt-in Reddit actions (comment, follow) sit beneath, quiet (FR-25). When
 * a score could not be recorded, the card says so plainly — a fabricated
 * rank is a lie (DR-04, FR-43). For an anonymous player: one quiet line,
 * no nag, play fully intact (FR-44, DR-05).
 */
export function ResultCard({
  result,
  clientTimeMs,
  date,
  onReplayBoard,
}: {
  result: VerifyResponse;
  clientTimeMs: number;
  date: string;
  onReplayBoard: () => void;
}): JSX.Element {
  const [chain, setChain] = useState<DeductionStep[] | null>(null);
  const [chainLoading, setChainLoading] = useState(false);
  const [followed, setFollowed] = useState(false);
  const [commented, setCommented] = useState(false);

  const timeMs = result.timeMs ?? clientTimeMs;
  const timeLabel = formatMs(timeMs);

  const loadChain = async (): Promise<void> => {
    setChainLoading(true);
    const res = await api.chain(date);
    setChain(res?.steps ?? []);
    setChainLoading(false);
  };

  const notRecordedLine = (): string => {
    switch (result.notRecordedBecause) {
      case 'anonymous':
        return 'Sign in to record your time and streak.';
      case 'no-start':
        return 'Your time could not be verified this round — nothing was recorded.';
      case 'below-floor':
        return 'That time was too fast to verify — it was not recorded.';
      case 'archive':
        return 'Archive play never touches the daily leaderboard.';
      case 'storage-failed':
        return 'Your time could not be saved right now — no rank is shown rather than a wrong one.';
      default:
        return '';
    }
  };

  return (
    <div className="sb-cardwrap">
      <div className="sb-card">
        <div className="sb-label">solved</div>
        <div className="sb-resultgrid" style={{ marginTop: 'var(--sb-space-3)' }}>
          <div className="sb-stat">
            <span className="sb-label">time</span>
            <span className="sb-time">{timeLabel}</span>
          </div>
          <div className="sb-stat">
            <span className="sb-label">streak</span>
            <span className="sb-time">{result.streak ?? '—'}</span>
          </div>
          <div className="sb-stat">
            <span className="sb-label">rank</span>
            <span className="sb-time">
              {result.rank !== undefined ? `${result.rank} of ${result.total ?? '?'}` : '—'}
            </span>
          </div>
        </div>
        {!result.recorded ? (
          <p className="sb-cue" style={{ marginBottom: 0 }}>{notRecordedLine()}</p>
        ) : null}
        {result.streakRecorded === false && result.streak === undefined ? (
          <p className="sb-cue" style={{ marginBottom: 0 }}>Your streak could not be saved right now.</p>
        ) : null}
      </div>

      <div className="sb-next">
        <span className="sb-label">one next step</span>
        {chain === null ? (
          <button type="button" className="sb-button sb-button--primary" onClick={() => void loadChain()} disabled={chainLoading}>
            {chainLoading ? 'Reasoning…' : 'See how it could have been reasoned'}
          </button>
        ) : chain.length === 0 ? (
          <Empty title="No chain recorded for this board yet." />
        ) : (
          <DeductionChain steps={chain} />
        )}
      </div>

      <div className="sb-redditrow">
        <button
          type="button"
          className="sb-button"
          disabled={commented}
          onClick={() => {
            setCommented(true);
            void api.comment();
          }}
        >
          {commented ? 'Comment posted' : 'Post a comment'}
        </button>
        <button
          type="button"
          className="sb-button"
          disabled={followed}
          onClick={() => {
            setFollowed(true);
            void api.follow();
          }}
        >
          {followed ? 'Following' : 'Follow the subreddit'}
        </button>
        <button type="button" className="sb-button" onClick={onReplayBoard}>
          Play again
        </button>
      </div>
    </div>
  );
}

function formatMs(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}
