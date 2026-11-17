import { useEffect, useState } from 'react';
import type { JSX } from 'react';

import type { DeductionStep, Piece } from '../../shared/types.js';
import type { VerifyResponse, YesterdayResponse } from '../../shared/api.js';
import { api } from '../lib/api.js';
import { routeToShareText } from '../../shared/share-text.js';
import { DeductionChain } from './DeductionChain.js';
import { Empty } from './Empty.js';
import { MiniRoute } from './Board.js';

/**
 * The result card (S-03, FR-24): route (drawn beneath, on the board), time,
 * streak, rank, and ONE next step — see how it could have been reasoned.
 * Opt-in Reddit actions (comment, follow) sit beneath, quiet (FR-25). When
 * a score could not be recorded, the card says so plainly — a fabricated
 * rank is a lie (DR-04, FR-43). For an anonymous player: one quiet line,
 * no nag, play fully intact (FR-44, DR-05) — and their time is labelled
 * approximate, because it is client-measured (🟡 audit 6).
 */
export function ResultCard({
  result,
  clientTimeMs,
  date,
  board,
  placements,
  hintsUsed,
  streak,
  practice,
  onReplayBoard,
}: {
  result: VerifyResponse;
  clientTimeMs: number;
  date: string;
  board: { size: number; difficulty: string; date: string; entry: { r: number; c: number }; exit: { r: number; c: number } };
  placements: Array<{ cell: { r: number; c: number }; piece: Piece }>;
  hintsUsed: number;
  streak: number | null;
  practice: number | null;
  onReplayBoard: () => void;
}): JSX.Element {
  const [chain, setChain] = useState<DeductionStep[] | null>(null);
  const [chainLoading, setChainLoading] = useState(false);
  const [followed, setFollowed] = useState(false);
  const [commented, setCommented] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [yesterday, setYesterday] = useState<YesterdayResponse | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await api.yesterday();
      if (res) setYesterday(res);
    })();
  }, []);

  const timeMs = result.timeMs ?? clientTimeMs;
  const timeLabel = formatMs(timeMs);
  const approximate = result.notRecordedBecause === 'anonymous';
  const flawless = hintsUsed === 0;

  const shareText = (): string =>
    routeToShareText({
      date: board.date,
      size: board.size,
      difficulty: board.difficulty,
      timeLabel,
      ...(streak !== null ? { streak } : {}),
      hints: hintsUsed,
      placements,
      entry: board.entry,
      exit: board.exit,
    });

  const copyResult = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(shareText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const loadChain = async (): Promise<void> => {
    setChainLoading(true);
    const res = await api.chain(date, undefined, practice ?? undefined);
    setChain(res?.steps ?? []);
    setChainLoading(false);
  };

  const notRecordedLine = (): string => {
    switch (result.notRecordedBecause) {
      case 'anonymous':
        return 'Sign in to record your time officially.';
      case 'no-start':
        return 'Your time could not be verified this round — nothing was recorded.';
      case 'below-floor':
        return 'That time was too fast to verify — it was not recorded.';
      case 'archive':
        return 'Archive play never touches the daily leaderboard — but the solve counts toward your streak.';
      case 'practice':
        return 'Practice boards don\'t count toward the day\'s leaderboard or streak.';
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
        {flawless ? (
          <span className="sb-badge sb-badge--solved" style={{ marginLeft: 'var(--sb-space-2)' }}>
            flawless — no hints
          </span>
        ) : null}
        <div className="sb-resultgrid" style={{ marginTop: 'var(--sb-space-3)' }}>
          <div className="sb-stat">
            <span className="sb-label">time{approximate ? ' (approx.)' : ''}</span>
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
        <button type="button" className="sb-button" style={{ marginTop: 'var(--sb-space-3)' }} onClick={() => void copyResult()}>
          {copied ? 'Copied — paste it anywhere' : 'Copy result to share'}
        </button>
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

      {yesterday ? (
        <div className="sb-next">
          <span className="sb-label">yesterday's board — {yesterday.date}</span>
          <MiniRoute
            size={yesterday.size}
            placements={yesterday.solution}
            entry={yesterday.solution[0]?.cell ?? { r: 0, c: 0 }}
            exit={yesterday.solution[yesterday.solution.length - 1]?.cell ?? { r: 0, c: 0 }}
          />
          <p className="sb-cue" style={{ margin: 0 }}>
            {yesterday.medianMs !== undefined
              ? `median solve: ${formatMs(yesterday.medianMs)} across ${yesterday.solvers} verified ${yesterday.solvers === 1 ? 'solve' : 'solves'}. Playable in the archive.`
              : 'No verified solves recorded that day. Playable in the archive.'}
          </p>
        </div>
      ) : null}

      <div className="sb-redditrow">
        <button
          type="button"
          className="sb-button"
          disabled={commented}
          onClick={() => {
            setCommented(true);
            void (async () => {
              const res = await api.comment();
              if (!res?.ok) {
                setCommented(false);
                setCommentError(res?.error ?? 'could not comment right now');
              }
            })();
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
            void (async () => {
              const res = await api.follow();
              if (!res?.ok) {
                setFollowed(false);
                setCommentError(res?.error ?? 'could not follow right now');
              }
            })();
          }}
        >
          {followed ? 'Following' : 'Follow the subreddit'}
        </button>
        <button type="button" className="sb-button" onClick={onReplayBoard}>
          Play again
        </button>
      </div>
      {commentError ? <p className="sb-cue sb-cue--error" style={{ margin: 0 }}>{commentError}</p> : null}
    </div>
  );
}

function formatMs(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}
